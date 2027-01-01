// Runs the full pipeline in the browser: games, Stockfish, Maia-3, peer comparison, Elo ladder.
// On desktop the stages overlap: each game goes from pass 1 to pass 2 and to
// its candidate searches as soon as its own data is there. Stockfish runs on the CPU workers and,
// with WebGPU, Maia on the GPU (full mode: every move of both sides). Without WebGPU Maia runs on
// one more CPU worker and only the player's judged moves are compared (reduced mode: no profile).
import { abortError, deferred, untilAbort, type Deferred } from "@/core/async";
import { analyzeGames, DEFAULT_SETTINGS, gameKey, type AnalyzedGame, type GameDone, type Progress } from "@/core/analyze";
import { IdbCache } from "@/core/browser";
import { classifyGame } from "@/core/classify";
import { defaultPoolSize, type EnginePool } from "@/core/engine";
import { CacheWrites, EvalBoard } from "@/core/eval-cache";
import { eloLadder, type FolioElo } from "@/core/folio-data";
import { parseGameMoves, type ParsedGame } from "@/core/game";
import { MAIA_MODELS, MaiaClient } from "@/core/maia-browser";
import { peerMoves, PeerStage, predictMoves, type PeerMove } from "@/core/peer-analysis";
import type { Decision } from "@/core/peers";
import type { PeerInput } from "@/core/report";
import { fetchChesscomGames, fetchLichessGames, readPgnFile } from "@/core/sources";
import type { GameRecord, TimeClass } from "@/core/types";
import { browserPool } from "./engines";
import { devicePlan, type RunStage } from "./mobile";

/** Maia queries per GPU or WASM call. Part of the result, not only of the speed: the same queries in
 *  batches of 64 or 32 give other probabilities (all 3,000 of a sample differed, by up to 0.005, on
 *  WebGPU, Apple M5), so changing it changes the report. */
export const MAIA_BATCH = 256;

/** v2 stores phases from the board divider. Keep the underlying engine evaluations. */
export const PEER_VERSION = 2;

const MODEL = MAIA_MODELS["maia3-5m"];

export type SourceInput =
  | { kind: "chesscom"; username: string }
  | { kind: "lichess"; username: string }
  | { kind: "pgn"; text: string; player: string };

export interface RunInput {
  source: SourceInput;
  max: number;
  timeClasses: TimeClass[];
  workers?: number;
  /** The engine pool once it exists, to change how many engines search at once (the brake). */
  onPool?: (pool: EnginePool) => void;
  /** Run Maia-3. Default true. */
  level?: boolean;
  /** Load Maia-3 only once the Stockfish passes end, instead of alongside them (phones: both at once
   *  do not fit in memory, see mobile.ts). Same queries and batches, so the same report. */
  maiaAfterStockfish?: boolean;
  recovering?: boolean;
  onStage?: (stage: RunStage) => void;
  /** The games to analyse, once downloaded (for live views). */
  onGames?: (games: GameRecord[], workers: number) => void;
  /** Each game after pass 1 and when complete (for live views; see GameDone). */
  onGame?: (e: GameDone) => void;
  /** Called when the Stockfish passes end, before the peer profile is complete. */
  onBase?: (analyzed: AnalyzedGame[], elapsedMs: number) => void;
  /** Positions that get Maia's Elo ladder, chosen from the finished analysis. */
  ladder?: (analyzed: AnalyzedGame[], peers: PeerInput | undefined) => { gameId: string; ply: number; why: "exercise" | "evidence" }[];
}

export interface RunTimings {
  fetchMs: number;
  /** From the games to the end of Stockfish passes 1 and 2. The next stages overlap it. */
  analysisMs: number;
  /** From the first Maia-3 batch to the last. */
  maiaMs?: number;
  /** From the end of the passes to the last candidate search. */
  candidatesMs?: number;
  /** Maia's Elo ladder for the shown positions. */
  ladderMs?: number;
  totalMs: number;
  /** When the base report (without the profile) was ready. */
  baseReadyMs?: number;
  workers: number;
  /** Stockfish nodes searched in every stage, and the time with some engine searching (for the time estimate). */
  nodes: number;
  searchMs: number;
  games: number;
  cachedGames: number;
  engineRecovered: boolean;
  engineRecoveryReason?: EnginePool["recoveryReason"];
  maia?: { backend: string; model: string; bytes: number; mode: "full" | "reduced" } | { error: string };
}

export type RunProgress =
  | Progress
  /** `total` is an estimate until every game is planned; `complete` says when the stage has ended. */
  | { phase: "peers-candidates"; done: number; total: number; complete: boolean }
  /** In reduced mode "peers-maia" counts games; in full mode, queries. */
  | { phase: "fetch" | "maia-download" | "peers-maia" | "ladder"; done: number; total: number; backend?: "webgpu" | "wasm" };

export async function fetchGames(input: RunInput, signal?: AbortSignal): Promise<GameRecord[]> {
  const opts = { max: input.max, timeClasses: input.timeClasses, signal };
  if (input.source.kind === "chesscom") return fetchChesscomGames(input.source.username, opts);
  if (input.source.kind === "lichess") return fetchLichessGames(input.source.username, opts);
  return readPgnFile(input.source.text, input.source.player, opts);
}

const peerKey = (id: string) => `${PEER_VERSION}|${MODEL.id}|${gameKey(DEFAULT_SETTINGS, id)}`;

/** Decisions stored by an earlier run, which may have been the other player's: sides are relabelled. */
function decisionsFor(game: GameRecord, stored: Decision[]): Decision[] {
  return stored.map((d) => ({ ...d, mover: d.color === game.playerColor ? "player" : "opponent" }));
}

export interface RunResult {
  games: GameRecord[];
  analyzed: AnalyzedGame[];
  peers?: PeerInput;
  ladder?: FolioElo;
  timings: RunTimings;
}

export async function runAnalysis(input: RunInput, onProgress: (p: RunProgress) => void, signal?: AbortSignal): Promise<RunResult> {
  const t0 = performance.now();
  const since = (t: number) => Math.round(performance.now() - t);
  // Ends whatever the run started, whichever way it ends.
  const ctl = new AbortController();
  const onAbort = () => ctl.abort();
  if (signal?.aborted) throw abortError();
  signal?.addEventListener("abort", onAbort, { once: true });

  const plan = devicePlan(navigator, input.recovering);
  const serial = plan.small || !!input.maiaAfterStockfish;
  const pool = browserPool(input.workers ?? defaultPoolSize(navigator.hardwareConcurrency), plan);
  const workers = pool.size;
  // The serial candidate pool allocates no workers until Maia has exited.
  const candidates = serial ? browserPool(workers, plan).startOnDemand() : pool;
  let client: MaiaClient | undefined;
  let cache: IdbCache | undefined;
  try {
    input.onPool?.(pool);
    // On phones avoid any engine heap during fetch or a fully cached rerun.
    if (serial) pool.startOnDemand();
    else void pool.start().catch(() => {});
    const loadMaia = (ladder = false) => {
      if (serial) input.onStage?.(ladder ? "ladder" : "maia");
      const loading = MaiaClient.load(MODEL, {
        signal: ctl.signal, singleThread: serial,
        onProgress: ladder ? undefined : (loaded, total) => onProgress({ phase: "maia-download", done: loaded, total: total ?? MODEL.bytes }),
      });
      loading.catch(() => {}); // Whoever awaits it handles it, later.
      return loading;
    };
    const withMaia = plan.maia !== "off" && input.level !== false;
    const maiaEarly = withMaia && !serial ? loadMaia() : undefined;

    onProgress({ phase: "fetch", done: 0, total: input.max });
    const games = await fetchGames(input, ctl.signal);
    ctl.signal.throwIfAborted();
    input.onStage?.("stockfish");
    input.onGames?.(games, workers);
    onProgress({ phase: "fetch", done: games.length, total: games.length });
    const t1 = performance.now();
    const fetchMs = Math.round(t1 - t0);
    cache = await IdbCache.open(plan.small);

    const parsed = new Map<string, ParsedGame>();
    for (const g of games) {
      try {
        parsed.set(g.id, parseGameMoves(g));
      } catch {
        // Unreadable PGN: analyzeGames skips it too.
      }
    }

    // Decisions by game: the stored ones now, the others as the run makes them.
    const decisions = new Map<string, Decision[]>();
    if (withMaia) {
      const stored = await Promise.all(games.map((g) => cache?.getPeers(peerKey(g.id)).catch(() => undefined)));
      games.forEach((g, i) => stored[i] && decisions.set(g.id, decisionsFor(g, stored[i])));
    }
    const moves = new Map<string, PeerMove[]>();
    for (const game of withMaia ? games : []) {
      const p = parsed.get(game.id);
      const ms = p && !decisions.has(game.id) ? peerMoves([{ game, parsed: p }]) : [];
      if (ms.length) moves.set(game.id, ms);
    }

    const board = new EvalBoard();
    const writes = new CacheWrites();
    const peersCtl = new AbortController();
    ctl.signal.addEventListener("abort", () => peersCtl.abort(), { once: true });
    let full = false;
    const stage = new PeerStage([...moves.keys()], {
      pool: candidates,
      cache,
      board,
      settings: DEFAULT_SETTINGS,
      signal: peersCtl.signal,
      onProgress,
      onDecisions: (id, ds) => {
        decisions.set(id, ds);
        // The reduced mode's are only the judged moves: a later run with WebGPU needs all of them.
        if (full) writes.add(cache?.setPeers(peerKey(id), ds));
      },
    });

    const complete = new Map<string, Deferred<AnalyzedGame>>([...moves.keys()].map((id) => [id, deferred()]));
    let cachedGames = 0;
    let analysisMs = 0;
    const analysis = analyzeGames(games, {
      pool,
      cache,
      board,
      parsed,
      settings: DEFAULT_SETTINGS,
      signal: ctl.signal,
      onEvals: serial ? undefined : (g) => stage.addEvals(g.game.id, g.evals),
      onGame: (e) => {
        if (e.pass === 2) complete.get(e.game.game.id)?.resolve(e.game);
        input.onGame?.(e);
      },
      onProgress: (p) => {
        cachedGames = p.cachedGames;
        onProgress(p);
      },
    }).then(async (analyzed) => {
      analysisMs = since(t1);
      if (serial) {
        pool.stop();
        await cache?.flush();
        ctl.signal.throwIfAborted();
      }
      input.onBase?.(analyzed, since(t0));
      return analyzed;
    });

    let maiaMs: number | undefined;
    const comparePeers = async () => {
      if (!withMaia) return;
      const base = serial ? await analysis : undefined;
      if (base && (pool.recovered || (!moves.size && !decisions.size))) return;
      ctl.signal.throwIfAborted();
      const maia = (client = await (maiaEarly ?? loadMaia()));
      full = maia.backend === "webgpu";
      onProgress({ phase: "maia-download", done: MODEL.bytes, total: MODEL.bytes, backend: maia.backend });
      const deps = { predict: (q: Parameters<MaiaClient["predict"]>[0]) => maia.predict(q), batchSize: MAIA_BATCH, signal: peersCtl.signal };
      const tm = performance.now();
      if (full) {
        await predictMoves([...moves.values()].flat(), { ...deps, onProgress, onGame: (id, sk) => stage.addSkeletons(id, sk) });
      } else {
        // Each game as soon as it is complete, in its own batches: they are the same ones in whatever order games finish.
        let done = 0;
        const compare = async ([id, ms]: [string, PeerMove[]]) => {
          const game = await untilAbort(complete.get(id)!.promise, peersCtl.signal);
          const judged = new Set(classifyGame(game).moves.filter((m) => m.judgement).map((m) => m.ply));
          stage.addSkeletons(id, await predictMoves(ms.filter((m) => judged.has(m.ply)), deps));
          onProgress({ phase: "peers-maia", done: ++done, total: moves.size });
        };
        if (serial) {
          // Avoid queueing a cloned request for every game in the worker at once.
          for (const entry of moves) await compare(entry);
        } else await Promise.all([...moves].map(compare));
      }
      maiaMs = since(tm);
      if (base && moves.size) {
        await maia.release();
        ctl.signal.throwIfAborted();
        input.onStage?.("candidates");
        input.onPool?.(candidates);
        for (const g of base) stage.addEvals(g.game.id, g.evals);
      }
      await stage.decisions();
    };
    // Maia is an addition: without it, or if it breaks half way, the report is made from Stockfish alone.
    let maiaError: Error | undefined;
    const comparison = comparePeers().catch((e: Error) => {
      if (ctl.signal.aborted) throw abortError();
      maiaError = e;
      // The other games' comparisons stop too, and Maia's processor or GPU goes back to Stockfish.
      peersCtl.abort();
      client?.terminate();
    });
    const [analyzed] = await Promise.all([analysis, comparison]);
    ctl.signal.throwIfAborted();
    candidates.stop();
    input.onStage?.("report");
    const maia = maiaError ? undefined : client;

    const candidatesMs = maia && Math.max(0, since(t1) - analysisMs);
    const peers: PeerInput | undefined = maia && { decisions: games.flatMap((g) => decisions.get(g.id) ?? []), model: MODEL.id, mode: full ? "full" : "reduced" };
    let ladder: FolioElo | undefined;
    let ladderMs: number | undefined;
    if (maia && input.ladder) {
      const tl = performance.now();
      const targets = input.ladder(analyzed, peers);
      try {
        if (targets.length && !candidates.recovered) {
          if (serial && !moves.size) input.onStage?.("ladder");
          const predictor = serial && moves.size ? (client = await loadMaia(true)) : maia;
          ladder = await eloLadder(targets, analyzed, peers!.decisions, {
            predict: (q) => predictor.predict(q),
            model: MODEL.id,
            signal: ctl.signal,
            onProgress: (done, total) => onProgress({ phase: "ladder", done, total }),
          });
        }
      } catch {
        // The study is complete without the ladder: a Maia that dies here must not cost all of it.
        if (ctl.signal.aborted) throw abortError();
      }
      ladderMs = since(tl);
    }
    await client?.release();
    if (serial && ladderMs !== undefined) input.onStage?.("report");
    await writes.settled();
    await cache?.flush();
    ctl.signal.throwIfAborted();
    return {
      games,
      analyzed,
      peers,
      ladder,
      timings: {
        fetchMs,
        analysisMs,
        maiaMs,
        candidatesMs,
        ladderMs,
        totalMs: since(t0),
        baseReadyMs: fetchMs + analysisMs,
        workers,
        nodes: pool.nodes + (serial ? candidates.nodes : 0),
        searchMs: Math.round(pool.activeMs + (serial ? candidates.activeMs : 0)),
        engineRecovered: pool.recovered || candidates.recovered,
        engineRecoveryReason: pool.recoveryReason ?? candidates.recoveryReason,
        games: games.length,
        cachedGames,
        maia: maia ? { backend: maia.backend, model: MODEL.id, bytes: MODEL.bytes, mode: full ? "full" : "reduced" } : maiaError && { error: maiaError.message },
      },
    };
  } finally {
    signal?.removeEventListener("abort", onAbort);
    ctl.abort();
    pool.stop();
    if (serial) candidates.stop();
    client?.terminate();
    // Not awaited: the page goes on while the last writes of a cancelled run end.
    void cache?.close();
  }
}
