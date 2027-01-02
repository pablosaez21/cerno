// Two-pass engine analysis of a set of games.
//   Pass 1: every distinct position once, with a small node budget. The eval
//           after a move is the eval before the next one.
//   Pass 2: the player's costly moves (both colours in a single review), with
//           a larger budget and MultiPV, before and after the move. A single
//           review also checks its good moves here: was there a second one?
// The passes overlap: a game goes to pass 2 as soon as its own pass 1 ends, so no engine waits
// for the slowest game. What each task searches, and in which order, never depends on timing.
import { positionKey } from "./chess";
import { abortError, deferred, untilAbort } from "./async";
import type { AnalyseRequest, EnginePool, EngineTask } from "./engine";
import { CacheWrites, EvalBoard, readEvals, type EvalCache } from "./eval-cache";
import { parseGameMoves, type ParsedGame } from "./game";
import { wantsCheck } from "./grades";
import { openingOf } from "./phase";
import type { GameRecord, PlyRecord, PositionEval } from "./types";
import { winPercentFor } from "./winprob";

export type { EvalCache } from "./eval-cache";

export interface AnalysisSettings {
  pass1Nodes: number;
  pass2Nodes: number;
  multiPv: number;
  /** Pass-1 loss (win %) from which a player move is re-analysed. */
  candidateLoss: number;
  /** Identifies engine + net. Part of the cache key. */
  engineId: string;
  /** Standalone review only. Fixed search batches within a game, instead of one task per game. */
  singleGame?: true;
  /** Standalone review only. Nodes of the MultiPV search that tells a great or brilliant move from a good one. */
  checkNodes?: number;
}

export const DEFAULT_SETTINGS: AnalysisSettings = {
  pass1Nodes: 60_000,
  // 500k nodes: 400k passed the 10-game reference (V8) but kept only 84% of the
  // mistake/blunder labels of the 100 reference games (plan gate: 97%), so it stays.
  // MultiPV 2: only the gap between the first and second move is used (lever L1).
  pass2Nodes: 500_000,
  multiPv: 2,
  // Pass-1 loss from which a player move is re-analysed. 6 instead of 4 re-analyses
  // 587 moves instead of 799 on the reference player's 100 games and keeps 330 of
  // 332 verified mistakes+blunders and all 222 blunders (planner's pilot, V8 re-run).
  candidateLoss: 6,
  engineId: "sf19-lite",
};

/** Bump when the stored shape of AnalyzedGame changes. */
export const ANALYSIS_VERSION = 1;

export interface DeepEval {
  before: PositionEval;
  after: PositionEval;
}

export interface AnalyzedGame {
  game: GameRecord;
  parsed: ParsedGame;
  /** Pass-1 eval per position: index 0 = start, i = after ply i. */
  evals: PositionEval[];
  /** Pass-2 evals keyed by ply. */
  deep: Record<number, DeepEval>;
  /** Standalone review only: the position before each good move that pass 2 does not verify, with MultiPV. */
  checks?: Record<number, PositionEval>;
}

export interface Progress {
  phase: "pass1" | "pass2" | "done";
  done: number;
  /** In pass 2, an estimate until every game has gone through pass 1 (the passes overlap). */
  total: number;
  /** The phase has ended (`done >= total` alone does not say it while `total` is an estimate). */
  complete: boolean;
  /** Games served from cache without engine work. */
  cachedGames: number;
}

/**
 * One game finished a pass: 1 = every position has its pass-1 eval (`deep` still empty);
 * 2 = the game is complete, exactly as `analyzeGames` will return it. Cached games arrive
 * as pass 2 at once. For live views only: the analysis never depends on it, and an error
 * thrown by the listener is ignored.
 */
export interface GameDone {
  pass: 1 | 2;
  game: AnalyzedGame;
}

// Each task starts with a fresh engine hash. A different partition can change the
// evaluation, so even the position cache is separate from the study's.
const engineKey = (s: AnalysisSettings) => s.singleGame ? `single-v1:${s.engineId}` : s.engineId;
export const evalKey = (s: AnalysisSettings, nodes: number, multiPv: number, fen: string) =>
  `${engineKey(s)}|${nodes}|${multiPv}|${positionKey(fen)}`;
export const gameKey = (s: AnalysisSettings, id: string) =>
  `${ANALYSIS_VERSION}|${engineKey(s)}|${s.pass1Nodes}|${s.pass2Nodes}|${s.multiPv}|${s.candidateLoss}|${s.checkNodes ? `check-v1:${s.checkNodes}|` : ""}${id}`;

/** Order of the engine queue: what other work waits for goes first. */
export const PRIORITY = { pass1: 2, pass2: 1, candidates: 0 } as const;

export interface AnalyzeDeps {
  pool: EnginePool;
  /** Standalone review only. Both colours, independent parallel searches and cache. */
  bothSides?: boolean;
  cache?: EvalCache;
  settings?: AnalysisSettings;
  onProgress?: (p: Progress) => void;
  onGame?: (e: GameDone) => void;
  /** Some game has no cached analysis. Called once, before reading the evaluations it could reuse: time to start the engines. */
  onPending?: () => void;
  /** Each game when every position has its pass-1 eval, cached games included: the candidate stage starts from here. */
  onEvals?: (game: AnalyzedGame) => void;
  /** Filled with the pass-1 evaluations of the run, for the stages that run alongside. */
  board?: EvalBoard;
  /** Games already parsed, by id. */
  parsed?: Map<string, ParsedGame>;
  signal?: AbortSignal;
}

/** A game without a cached analysis, on its way through the passes. */
interface Pending {
  game: GameRecord;
  parsed: ParsedGame;
  /** Position i = after ply i, as in AnalyzedGame.evals. */
  fens: string[];
  keys: string[];
  /** Positions without an eval yet. */
  missing: number;
}

/** 250k nodes over two lines: measured in REPORT.md, "One-game review". */
export const reviewSettings = (s = DEFAULT_SETTINGS): AnalysisSettings => ({ ...s, singleGame: true, checkNodes: 250_000 });

/** Split short and deep searches across workers without tying results to the number of cores. */
export async function submitSearches(pool: EnginePool, settings: AnalysisSettings, task: EngineTask): Promise<void> {
  if (!settings.singleGame) return pool.submit(task);
  const size = task.priority === PRIORITY.pass2 ? 1 : 5;
  const batches = [];
  for (let i = 0; i < task.requests.length; i += size) {
    batches.push(pool.submit({ ...task, requests: task.requests.slice(i, i + size) }));
  }
  await Promise.all(batches);
}

export function candidateLoss(evals: PositionEval[], p: PlyRecord): number {
  return winPercentFor(evals[p.ply - 1].score, p.color) - winPercentFor(evals[p.ply].score, p.color);
}

/** The two pass-2 searches of a player move: the position before it (MultiPV) and after it. */
function deepRequests(s: AnalysisSettings, p: PlyRecord): { before: AnalyseRequest; after: AnalyseRequest } {
  return { before: { fen: p.fenBefore, nodes: s.pass2Nodes, multiPv: s.multiPv }, after: { fen: p.fenAfter, nodes: s.pass2Nodes, multiPv: 1 } };
}

const checkRequest = (s: AnalysisSettings, p: PlyRecord): AnalyseRequest => ({ fen: p.fenBefore, nodes: s.checkNodes!, multiPv: 2 });

export async function analyzeGames(games: GameRecord[], deps: AnalyzeDeps): Promise<AnalyzedGame[]> {
  const { pool, cache, signal, board = new EvalBoard() } = deps;
  const s = deps.bothSides ? reviewSettings(deps.settings) : deps.settings ?? DEFAULT_SETTINGS;
  const bothSides = s.singleGame;
  const eligible = (game: GameRecord) => (p: PlyRecord) => bothSides || p.color === game.playerColor;
  const writes = new CacheWrites();
  const reqKey = (r: AnalyseRequest) => evalKey(s, r.nodes, r.multiPv, r.fen);
  const tell = (pass: 1 | 2, game: AnalyzedGame) => {
    try {
      deps.onGame?.({ pass, game });
    } catch {
      // A live view must not stop the analysis.
    }
  };

  // ---- What is already known
  const results = new Map<string, AnalyzedGame>();
  const pending: Pending[] = [];
  const stored = await Promise.all(games.map((g) => cache?.getGame(gameKey(s, g.id)).catch(() => undefined)));
  games.forEach((game, i) => {
    const hit = stored[i];
    // The deep evals are the moves of one side: the same game seen from the other player is another analysis.
    if (hit && (bothSides ? hit.game.pgn === game.pgn : hit.game.playerColor === game.playerColor)) {
      results.set(game.id, { ...hit, game });
      return;
    }
    let parsed: ParsedGame;
    try {
      parsed = deps.parsed?.get(game.id) ?? parseGameMoves(game);
    } catch {
      return; // Unreadable PGN: skipped, reported by the caller as missing.
    }
    if (!parsed.plies.length) return;
    const fens = [parsed.startFen, ...parsed.plies.map((x) => x.fenAfter)];
    pending.push({ game, parsed, fens, keys: fens.map((f) => evalKey(s, s.pass1Nodes, 1, f)), missing: 0 });
  });
  const cachedGames = results.size;
  if (pending.length) deps.onPending?.();
  // Every eval this run could reuse is read now, before it writes any: what a task searches must
  // not depend on which other task finished first.
  const known = await readEvals(
    cache,
    pending.flatMap((p) => [...p.keys, ...p.parsed.plies.filter(eligible(p.game)).flatMap((x) => [...Object.values(deepRequests(s, x)), ...(s.checkNodes ? [checkRequest(s, x)] : [])].map(reqKey))]),
  );
  if (signal?.aborted) throw abortError();
  for (const g of results.values()) {
    [g.parsed.startFen, ...g.parsed.plies.map((x) => x.fenAfter)].forEach((f, i) => board.set(evalKey(s, s.pass1Nodes, 1, f), g.evals[i]));
  }

  // ---- Pass 1. Each distinct position is searched once, by the first game that has it (9% of the
  // positions of 100 games repeat across games), and given to every game with that position.
  const waiting = new Map<string, Pending[]>();
  const tasks1: AnalyseRequest[][] = pending.map((p) => {
    const mine: AnalyseRequest[] = [];
    p.keys.forEach((k, i) => {
      const hit = known.get(k);
      if (hit) return board.set(k, hit);
      if (board.get(k)) return;
      p.missing++;
      const others = waiting.get(k);
      if (others) return void others.push(p);
      waiting.set(k, [p]);
      board.expect(k);
      mine.push({ fen: p.fens[i], nodes: s.pass1Nodes, multiPv: 1 });
    });
    return mine;
  });
  const total1 = waiting.size;
  let done1 = 0;
  const report1 = () => deps.onProgress?.({ phase: "pass1", done: done1, total: total1, complete: done1 === total1, cachedGames });

  // ---- Pass 2, per game.
  let planned2 = 0;
  let plannedGames = 0;
  let done2 = 0;
  const report2 = () => {
    const all = plannedGames === pending.length;
    const total = all || !plannedGames ? planned2 : Math.max(done2 + 1, Math.round((planned2 * pending.length) / plannedGames));
    deps.onProgress?.({ phase: "pass2", done: done2, total, complete: all && done2 === planned2, cachedGames });
  };
  const failed = deferred<never>();
  const submit = (requests: AnalyseRequest[], priority: number, weight: number, onResult: (req: AnalyseRequest, ev: PositionEval) => void) =>
    submitSearches(pool, s, { requests, priority, weight, signal, onResult }).catch(failed.reject);

  const complete = pending.map((p) => ({ p, ...deferred<void>() }));
  const startPass2 = ({ p, resolve }: (typeof complete)[number]) => {
    const evals = p.keys.map((k) => board.get(k)!);
    const partial: AnalyzedGame = { game: p.game, parsed: p.parsed, evals, deep: {} };
    tell(1, { ...partial, evals: [...evals] });
    deps.onEvals?.(partial);
    const deep: Record<number, Partial<DeepEval>> = {};
    const requests: AnalyseRequest[] = [];
    const place = new Map<AnalyseRequest, (ev: PositionEval) => void>();
    const checks: Record<number, PositionEval> | undefined = s.checkNodes ? {} : undefined;
    const toCheck: PlyRecord[] = [];
    const bookPlies = checks ? openingOf(p.parsed.plies).bookPlies : 0;
    for (const ply of p.parsed.plies.filter(eligible(p.game))) {
      if (candidateLoss(evals, ply) < s.candidateLoss) {
        if (checks && wantsCheck(evals, ply, p.parsed.plies[ply.ply - 2], bookPlies)) toCheck.push(ply);
        continue;
      }
      const d: Partial<DeepEval> = (deep[ply.ply] = {});
      for (const [side, req] of Object.entries(deepRequests(s, ply)) as ["before" | "after", AnalyseRequest][]) {
        d[side] = known.get(reqKey(req));
        if (d[side]) continue;
        requests.push(req);
        place.set(req, (ev) => (d[side] = ev));
      }
    }
    // After the verified moves, which Maia's figures wait for.
    for (const ply of toCheck) {
      const req = checkRequest(s, ply), hit = known.get(reqKey(req));
      if (hit) checks![ply.ply] = hit;
      else {
        requests.push(req);
        place.set(req, (ev) => (checks![ply.ply] = ev));
      }
    }
    plannedGames++;
    planned2 += requests.length;
    let left = requests.length;
    const finish = () => {
      const g: AnalyzedGame = { game: p.game, parsed: p.parsed, evals, deep: deep as Record<number, DeepEval>, ...(checks && { checks }) };
      results.set(p.game.id, g);
      writes.add(cache?.setGame(gameKey(s, p.game.id), g));
      tell(2, g);
      resolve();
    };
    if (!left) finish();
    else {
      void submit(requests, PRIORITY.pass2, left, (req, ev) => {
        place.get(req)!(ev);
        writes.add(cache?.setEval(reqKey(req), ev));
        done2++;
        if (--left === 0) finish();
        report2();
      });
    }
    report2();
  };

  const run = async () => {
    report1();
    // Only now, with the board knowing every position pass 1 will search: the next stage asks it.
    for (const g of [...results.values()]) {
      tell(2, g);
      deps.onEvals?.(g);
    }
    const byGame = new Map(complete.map((c) => [c.p, c]));
    for (const c of complete) if (!c.p.missing) startPass2(c);
    for (const requests of tasks1) {
      if (!requests.length) continue;
      void submit(requests, PRIORITY.pass1, 0, (req, ev) => {
        const k = reqKey(req);
        board.set(k, ev);
        writes.add(cache?.setEval(k, ev));
        done1++;
        report1();
        for (const p of waiting.get(k)!) if (--p.missing === 0) startPass2(byGame.get(p)!);
      });
    }
    if (!pending.length) report2();
    await Promise.race([Promise.all(complete.map((c) => c.promise)), failed.promise]);
  };
  await untilAbort(run(), signal);
  await writes.settled();
  deps.onProgress?.({ phase: "done", done: 1, total: 1, complete: true, cachedGames });
  return games.map((g) => results.get(g.id)).filter((g): g is AnalyzedGame => !!g);
}
