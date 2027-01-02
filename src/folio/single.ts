// The one-game session owns its workers, cancellation and saved page. It never
// enters the study's live state, peer cache, recovery marker or storage slot.
import { analyzeGames, candidateLoss, reviewSettings, type AnalyzedGame } from "@/core/analyze";
import { untilAbort } from "@/core/async";
import { IdbCache } from "@/core/browser";
import { defaultPoolSize } from "@/core/engine";
import { eloLadder } from "@/core/folio-data";
import { parseGameMoves } from "@/core/game";
import { MAIA_MODELS, MaiaClient } from "@/core/maia-browser";
import { prefetchMaia, stopPrefetch } from "@/core/maia-files";
import { evaluatePeers, peerMoves, predictMoves } from "@/core/peer-analysis";
import { openingOf } from "@/core/phase";
import type { PeerInput } from "@/core/report";
import { buildSingleGame, SINGLE_VERSION, singleLadderTargets, singleScope, type SingleGame } from "@/core/single-game";
import { fetchChesscomGames, fetchLichessGame, fetchLichessGames, lichessGameId, SingleInputError, singlePgn, type FetchFn, type SingleRecord } from "@/core/sources";
import type { Color, GameRecord } from "@/core/types";
import { classifyError, track } from "./analytics";
import { browserPlan, browserPool } from "./engines";
import { MAIA_BATCH } from "./run";

export const SINGLE_KEY = "single_game";
const model = MAIA_MODELS["maia3-5m"];

export async function readSingle(): Promise<SingleGame | undefined> {
  const cache = await IdbCache.open();
  const saved = await cache?.getMeta<SingleGame>(SINGLE_KEY).catch(() => undefined).finally(() => cache.close());
  return saved?.version === SINGLE_VERSION ? saved : undefined;
}

export async function recentGames(source: "lichess" | "chesscom", user: string, signal?: AbortSignal, fetchFn?: FetchFn) {
  const fetchGames = source === "lichess" ? fetchLichessGames : fetchChesscomGames;
  const games = await fetchGames(user.trim(), { max: 10, signal, fetchFn });
  return games.flatMap((game) => {
    try {
      const { plies } = parseGameMoves(game);
      return plies.length ? [{ game, opening: openingOf(plies) }] : [];
    } catch {
      return [];
    }
  });
}

/**
 * Someone is about to review a game: Maia's files start downloading while they choose it. Not for
 * merely opening the form: it is some 24 MB, once per browser. Given a pasted text, only for a
 * review that would use Maia.
 */
export function prepareReview(text?: string): void {
  const { connection: net } = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };
  if (net?.saveData || /2g$/.test(net?.effectiveType ?? "") || browserPlan().maia === "off") return;
  if (text !== undefined) {
    try {
      if (/^https?:\/\//i.test(text.trim())) lichessGameId(text);
      else if (singleScope(singlePgn(text))) return;
    } catch {
      return; // Not a game yet.
    }
  }
  prefetchMaia(model);
}

/** The same search, downloading Maia meanwhile unless none of the games would use it. */
export async function gamesToReview(blocked: boolean, source: "lichess" | "chesscom", user: string, signal?: AbortSignal) {
  if (!blocked) prepareReview();
  try {
    const list = await recentGames(source, user, signal);
    if (list.every(({ game }) => singleScope(game))) stopPrefetch();
    return list;
  } catch (e) {
    stopPrefetch();
    throw e;
  }
}

type SingleInput = { game: GameRecord } | { text: string; user: string; side: Color };
type Progress = (phase: "fetch" | "pass1" | "pass2" | "population" | "ladder", fraction: number) => void;

export async function reviewSingle(
  input: SingleInput,
  onProgress: Progress,
  signal: AbortSignal,
  opts: { small: boolean; blocked: boolean; workers?: number; fetchFn?: FetchFn },
): Promise<{ review: SingleGame; saved: boolean }> {
  const method = "game" in input ? "recent" : /^https?:\/\//i.test(input.text.trim()) ? "url" : "pgn";
  track("single_game_started", { method });
  signal.addEventListener("abort", stopPrefetch, { once: true });
  try {
    signal.throwIfAborted();
    onProgress("fetch", 0);
    const game = "game" in input ? input.game : method === "url"
      ? await fetchLichessGame(input.text, { username: input.user, side: input.side, signal, fetchFn: opts.fetchFn })
      : singlePgn(input.text, input.user, input.side);
    signal.throwIfAborted();
    const plan = browserPlan();
    const small = opts.small || plan.small;
    const cache = await IdbCache.open(small);
    try {
      signal.throwIfAborted();
      const workers = Math.min(opts.workers ?? defaultPoolSize(navigator.hardwareConcurrency), small ? 2 : 12);
      const review = await runSingle(game, workers, cache, small, opts.blocked || plan.maia === "off", signal, onProgress);
      signal.throwIfAborted();
      // Storage can be full or disabled. Keep the finished page in this tab.
      const saved = !!cache && await cache.setMeta(SINGLE_KEY, review).then(() => true, () => false);
      track("single_game_completed", { method, has_maia: review.plies.some((p) => !!p.error?.peer) });
      return { review, saved };
    } finally {
      void cache?.close();
    }
  } catch (e) {
    stopPrefetch();
    track("single_game_failed", { method, reason: e instanceof SingleInputError ? e.code : classifyError(e) });
    throw e;
  }
}

async function runSingle(game: SingleRecord, workers: number, cache: IdbCache | undefined, small: boolean, blocked: boolean, signal: AbortSignal, progress: Progress) {
  const pool = browserPool(workers);
  const candidates = small ? browserPool(workers).startOnDemand() : pool;
  const settings = reviewSettings();
  const ctl = new AbortController();
  const stop = () => ctl.abort();
  signal.addEventListener("abort", stop, { once: true });
  let client: MaiaClient | undefined;
  const load = async () => {
    try {
      const maia = await MaiaClient.load(model, { signal: ctl.signal, singleThread: small });
      if (ctl.signal.aborted) maia.terminate();
      else client = maia;
      return client;
    } catch {
      return undefined;
    }
  };
  const enabled = !blocked && !singleScope(game);
  if (!enabled) stopPrefetch();
  // Start loading during pass 1 on desktops. Low-memory devices defer Maia.
  const loading = enabled && !small ? load() : undefined;
  const compare = async (a: AnalyzedGame): Promise<PeerInput | undefined> => {
    const moves = peerMoves([a]).filter((m) => m.inScope && candidateLoss(a.evals, a.parsed.plies[m.ply - 1]) >= settings.candidateLoss);
    if (!moves.length) return;
    const maia = await (loading ?? load());
    if (!maia) return;
    const sk = await predictMoves(moves, { predict: (q) => maia.predict(q), batchSize: MAIA_BATCH, signal });
    if (small) {
      await maia.release();
      client = undefined;
      signal.throwIfAborted();
    }
    const decisions = await evaluatePeers(sk, [a], { pool: candidates, settings, cache, signal });
    return { decisions, model: model.id, mode: "reduced" };
  };
  try {
    if (small) pool.startOnDemand();
    else void pool.start().catch(() => {}); // The submitted tasks report startup failure.
    let comparison: Promise<PeerInput | undefined> | undefined;
    const [a] = await analyzeGames([game], {
      pool, cache, signal, bothSides: true,
      // Once pass 1 has identified candidates, run Maia alongside deep verification.
      onEvals: (partial) => {
        if (enabled && !small) comparison = compare(partial).catch(() => undefined);
      },
      onProgress: ({ phase, done, total }) => {
        const f = total ? done / total : 1;
        if (phase === "pass1") progress(phase, 0.04 + 0.3 * f);
        if (phase === "pass2") progress(phase, 0.34 + 0.54 * f);
      },
    });
    if (!a) throw new SingleInputError("invalid_pgn");
    if (small) pool.stop();
    const compareNow = enabled && !pool.recovered;
    if (compareNow) progress("population", 0.88);
    const peers = compareNow ? await untilAbort(comparison ?? compare(a).catch(() => undefined), signal) : undefined;
    if (small) candidates.stop();
    const review = buildSingleGame(a, peers);
    const targets = singleLadderTargets(review);
    const maia = small && peers && targets.length && !candidates.recovered ? await load() : client;
    if (targets.length && maia && peers) {
      progress("ladder", 0.92);
      review.ladder = await untilAbort(eloLadder(targets, [a], peers.decisions, {
        bothSides: true, model: model.id, predict: (q) => maia.predict(q), signal, batchSize: MAIA_BATCH,
        onProgress: (done, total) => progress("ladder", 0.92 + 0.07 * done / total),
      }).catch(() => undefined), signal);
    }
    await client?.release();
    return review;
  } finally {
    signal.removeEventListener("abort", stop);
    ctl.abort();
    pool.stop();
    if (small) candidates.stop();
    client?.terminate();
  }
}
