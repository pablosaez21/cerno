// Peer profile, orchestration: decision records for every move of both sides.
//  predictPeers: Maia-3 at five Elo levels (needs only the parsed games).
//  PeerStage: Stockfish on the candidate moves at the pass-1 budget, game by game as each one gets
//  its pass-1 evals and its predictions; evaluatePeers runs it when both are already there.
import { evalKey, PRIORITY, submitSearches, type AnalysisSettings, type AnalyzedGame } from "./analyze";
import { abortError, deferred, untilAbort, type Deferred } from "./async";
import { fenOf, parseStdUci, positionFromFen } from "./chess";
import type { EnginePool } from "./engine";
import { CacheWrites, EvalBoard, readEvals, type EvalCache } from "./eval-cache";
import { eloForMaia, MAIA_MIN_CLOCK } from "./level";
import type { MaiaPrediction } from "./maia";
import type { MaiaQuery } from "./maia-ort";
import { openingOf, phasesOf, type Phase } from "./phase";
import { candidateSet, finishDecision, PEER_ELO_DELTAS, type Decision } from "./peers";
import { styleAttr } from "./style";
import type { Color, PositionEval } from "./types";
import { winPercentFor } from "./winprob";

export interface PeerSkeleton {
  gameId: string;
  ply: number;
  mover: "player" | "opponent";
  color: Color;
  moveNumber: number;
  phase: Phase;
  clockBefore?: number;
  timeSpent?: number;
  inScope: boolean;
  elo: number;
  eloOpp: number;
  fen: string;
  fens: string[];
  played: string;
  /** Maia predictions at each PEER_ELO_DELTAS level. */
  preds: MaiaPrediction[];
}

/** What a skeleton is before Maia answers. */
export type PeerMove = Omit<PeerSkeleton, "preds">;

export interface PredictDeps {
  predict: (queries: MaiaQuery[]) => Promise<MaiaPrediction[]>;
  batchSize?: number;
  /** The skeletons of each game as soon as its last batch is back, in order. */
  onGame?: (gameId: string, skeletons: PeerSkeleton[]) => void;
  onProgress?: (p: { phase: "peers-maia"; done: number; total: number }) => void;
  signal?: AbortSignal;
}

/** Blitz games with both ratings known; every move of both sides. */
export function peerMoves(games: Pick<AnalyzedGame, "game" | "parsed">[]): PeerMove[] {
  const out: PeerMove[] = [];
  for (const { game, parsed } of games) {
    if (game.timeClass !== "blitz") continue;
    const eloW = eloForMaia(game.white.rating, game.source);
    const eloB = eloForMaia(game.black.rating, game.source);
    if (eloW === undefined || eloB === undefined || parsed.plies.length < 2) continue;
    const fens = [parsed.startFen, ...parsed.plies.map((p) => p.fenAfter)];
    const phases = phasesOf(parsed.startFen, parsed.plies, openingOf(parsed.plies).bookPlies);
    const last: Record<Color, number | undefined> = { white: game.timeControl?.base, black: game.timeControl?.base };
    for (const p of parsed.plies) {
      const before = last[p.color];
      if (p.clockAfter !== undefined) last[p.color] = p.clockAfter;
      const white = p.color === "white";
      out.push({
        gameId: game.id,
        ply: p.ply,
        mover: p.color === game.playerColor ? "player" : "opponent",
        color: p.color,
        moveNumber: p.moveNumber,
        phase: phases[p.ply - 1],
        clockBefore: before,
        timeSpent: p.timeSpent,
        inScope: before === undefined || before >= MAIA_MIN_CLOCK,
        elo: white ? eloW : eloB,
        eloOpp: white ? eloB : eloW,
        fen: p.fenBefore,
        fens: fens.slice(Math.max(0, p.ply - 8), p.ply),
        played: p.uci,
      });
    }
  }
  return out;
}

/**
 * Maia's predictions for `moves`, five Elo levels each. Batches are cut from the whole list, across
 * games: on WebGPU the batch a query travels in changes its probabilities slightly (MAIA_BATCH in
 * src/folio/run.ts), so the same moves must always make the same batches.
 */
export async function predictMoves(moves: PeerMove[], deps: PredictDeps): Promise<PeerSkeleton[]> {
  const batch = deps.batchSize ?? 256;
  const L = PEER_ELO_DELTAS.length;
  const queries: MaiaQuery[] = moves.flatMap((s) => PEER_ELO_DELTAS.map((d) => ({ fens: s.fens, eloSelf: s.elo + d, eloOppo: s.eloOpp })));
  const preds: MaiaPrediction[] = [];
  const out: PeerSkeleton[] = [];
  let game: PeerSkeleton[] = [];
  for (let i = 0; i < queries.length; i += batch) {
    if (deps.signal?.aborted) throw abortError();
    preds.push(...(await deps.predict(queries.slice(i, i + batch))));
    deps.onProgress?.({ phase: "peers-maia", done: Math.min(i + batch, queries.length), total: queries.length });
    while (out.length < moves.length && preds.length >= (out.length + 1) * L) {
      const k = out.length;
      const s: PeerSkeleton = { ...moves[k], preds: preds.slice(k * L, (k + 1) * L) };
      out.push(s);
      game.push(s);
      if (moves[k + 1]?.gameId !== s.gameId) {
        deps.onGame?.(s.gameId, game);
        game = [];
      }
    }
  }
  return out;
}

export const predictPeers = (games: AnalyzedGame[], deps: PredictDeps): Promise<PeerSkeleton[]> => predictMoves(peerMoves(games), deps);

export interface PeerStageDeps {
  pool: EnginePool;
  cache?: EvalCache;
  settings: AnalysisSettings;
  /** Pass-1 evaluations of the run (analyzeGames fills it). A position there is never searched again. */
  board: EvalBoard;
  onProgress?: (p: { phase: "peers-candidates"; done: number; total: number; complete: boolean }) => void;
  /** The decisions of each game once its searches are in. */
  onDecisions?: (gameId: string, decisions: Decision[]) => void;
  signal?: AbortSignal;
}

/** One decision waiting for the evals of its candidate moves. */
interface Plan {
  sk: PeerSkeleton;
  best: string;
  winPos: number;
  moves: string[];
  inSet: boolean[];
  /** Win % after each move, or the position (FEN) whose eval gives it. */
  win: (number | string)[];
}

interface StageGame {
  id: string;
  evals?: PositionEval[];
  skeletons?: PeerSkeleton[];
  decisions?: Decision[];
}

/**
 * Candidate searches of the peer profile. A position several games need is searched once, by the
 * first of them in `gameIds` order: games are planned strictly in that order, each as soon as it
 * and the ones before it have their pass-1 evals and predictions. So the searches of each game are
 * always the same ones, whatever finishes first.
 *
 * Positions count as the same with their whole FEN here, and without the move counters in pass 1
 * and the cache (evalKey). It repeats about one search in a thousand, and gives the figures the
 * reports have always had: which searches a task makes is part of their result (EnginePool).
 */
export class PeerStage {
  private readonly games: StageGame[];
  private readonly byId: Map<string, StageGame>;
  /** Next game to plan. */
  private cursor = 0;
  /** Planning reads the cache, so one game's plan waits for the previous one's. */
  private planning: Promise<void> = Promise.resolve();
  /** Candidate evaluations found or being searched, by FEN. */
  private readonly candidates = new Map<string, Deferred<PositionEval>>();
  /** Keys this run searches for its candidates: from then on the cache's entry may be from this run. */
  private readonly searched = new Set<string>();
  private readonly writes = new CacheWrites();
  private readonly finished = deferred<Decision[]>();
  /** Games planned, and the searches they need. */
  private plannedGames = 0;
  private planned = 0;
  private done = 0;
  private open: number;

  /** @param gameIds The games that will get both `addEvals` and `addSkeletons`. */
  constructor(
    gameIds: string[],
    private readonly deps: PeerStageDeps,
  ) {
    this.games = gameIds.map((id) => ({ id }));
    this.byId = new Map(this.games.map((g) => [g.id, g]));
    this.open = this.games.length;
    if (!this.open) this.finished.resolve([]);
  }

  /** The decisions of every game, in `gameIds` order. */
  decisions(): Promise<Decision[]> {
    return untilAbort(this.finished.promise, this.deps.signal);
  }

  /** The pass-1 evals of a game. Games outside `gameIds` are ignored. */
  addEvals(id: string, evals: PositionEval[]): void {
    const g = this.byId.get(id);
    if (!g) return;
    g.evals = evals;
    this.advance();
  }

  addSkeletons(id: string, skeletons: PeerSkeleton[]): void {
    const g = this.byId.get(id);
    if (!g) return;
    g.skeletons = skeletons;
    this.advance();
  }

  private advance(): void {
    for (let g = this.games[this.cursor]; g?.evals && g.skeletons; g = this.games[++this.cursor]) {
      const ready = g as Required<StageGame>;
      this.planning = this.planning.then(() => this.start(ready));
      this.planning.catch((e: Error) => this.finished.reject(e));
    }
  }

  private async start(g: Required<StageGame>): Promise<void> {
    const { deps } = this;
    const s = deps.settings;
    const keyOf = (fen: string) => evalKey(s, s.pass1Nodes, 1, fen);
    const plans = g.skeletons.map((sk) => plan(sk, g.evals)).filter((p) => p !== undefined);
    // The first game that needs a position owns it.
    const mine = [...new Set(plans.flatMap(pendingFens))].filter((fen) => !this.candidates.has(fen) && !deps.board.has(keyOf(fen)));
    for (const fen of mine) this.candidates.set(fen, deferred());
    // Only what was stored before this run: what the run itself stores depends on timing.
    const cached = await readEvals(deps.cache, mine.map(keyOf).filter((k) => !this.searched.has(k)));
    if (deps.signal?.aborted) return;
    const search: string[] = [];
    for (const fen of mine) {
      const hit = cached.get(keyOf(fen));
      if (hit) this.candidates.get(fen)!.resolve(hit);
      else search.push(fen);
    }
    // Two FENs can share a key (they differ in the move counters): the first one is stored, not the last to end.
    const store = new Map<string, string>();
    for (const fen of search) {
      const key = keyOf(fen);
      if (!this.searched.has(key)) store.set(fen, key);
      this.searched.add(key);
    }
    this.plannedGames++;
    this.planned += search.length;
    if (search.length) {
      submitSearches(deps.pool, s, {
        requests: search.map((fen) => ({ fen, nodes: s.pass1Nodes, multiPv: 1 })),
        priority: PRIORITY.candidates,
        weight: search.length,
        signal: deps.signal,
        onResult: ({ fen }, ev) => {
          const key = store.get(fen);
          if (key) this.writes.add(deps.cache?.setEval(key, ev));
          this.candidates.get(fen)!.resolve(ev);
          this.done++;
          this.report();
        },
      }).catch(this.finished.reject);
    }
    this.report();
    // Not awaited: the next game is planned meanwhile, and a pool slot is never held waiting.
    this.finish(g, plans).catch((e: Error) => this.finished.reject(e));
  }

  private async finish(g: Required<StageGame>, plans: Plan[]): Promise<void> {
    const { board, settings: s } = this.deps;
    const fens = [...new Set(plans.flatMap(pendingFens))];
    const evals = await Promise.all(fens.map((fen) => this.candidates.get(fen)?.promise ?? board.wait(evalKey(s, s.pass1Nodes, 1, fen))));
    const evalOf = new Map(fens.map((fen, i) => [fen, evals[i]]));
    g.decisions = plans.map((p) => decide(p, (fen) => winPercentFor(evalOf.get(fen)!.score, p.sk.color)));
    // The compact decision has everything the report needs. Drop five full move policies
    // per position before the next game or the ladder allocates another model.
    g.skeletons = [];
    this.deps.onDecisions?.(g.id, g.decisions);
    if (--this.open > 0) return;
    await this.writes.settled();
    this.finished.resolve(this.games.flatMap((x) => x.decisions!));
  }

  private report(): void {
    const all = this.plannedGames === this.games.length;
    const total = all ? this.planned : Math.max(this.done + 1, Math.round((this.planned * this.games.length) / this.plannedGames));
    this.deps.onProgress?.({ phase: "peers-candidates", done: this.done, total, complete: all && this.done === this.planned });
  }
}

/** The candidate moves of a decision and where the value of each one comes from. */
function plan(sk: PeerSkeleton, evals: PositionEval[]): Plan | undefined {
  const before = evals[sk.ply - 1];
  const best = before?.lines[0]?.pv[0];
  if (!best) return undefined; // No engine line: nothing to compare against.
  const winPos = winPercentFor(before.score, sk.color);
  const set = candidateSet(sk.preds, best);
  const moves = set.includes(sk.played) ? set : [...set, sk.played];
  const pos = positionFromFen(sk.fen);
  const win = moves.map((m) => {
    // The best move's value is the position's own eval, and the played move's the next position's: no extra search.
    if (m === best) return winPos;
    if (m === sk.played && evals[sk.ply]) return winPercentFor(evals[sk.ply].score, sk.color);
    const after = pos.clone();
    after.play(parseStdUci(pos, m)!);
    return fenOf(after);
  });
  return { sk, best, winPos, moves, inSet: moves.map((m) => set.includes(m)), win };
}

/** The positions a plan waits for. */
const pendingFens = (p: Plan): string[] => p.win.filter((w) => typeof w === "string");

function decide(p: Plan, winOf: (fen: string) => number): Decision {
  const { sk } = p;
  const d = finishDecision({
    gameId: sk.gameId,
    ply: sk.ply,
    mover: sk.mover,
    color: sk.color,
    moveNumber: sk.moveNumber,
    phase: sk.phase,
    clockBefore: sk.clockBefore,
    timeSpent: sk.timeSpent,
    inScope: sk.inScope,
    elo: sk.elo,
    eloOpp: sk.eloOpp,
    fen: sk.fen,
    played: sk.played,
    engineBest: p.best,
    moves: p.moves,
    inSet: p.inSet,
    p: sk.preds.map((pred) => p.moves.map((m) => pred.policy[m] ?? 0)),
    mass: sk.preds.map((pred) => p.moves.reduce((a, m, i) => a + (p.inSet[i] ? (pred.policy[m] ?? 0) : 0), 0)),
    win: p.win.map((w) => (typeof w === "number" ? w : winOf(w))),
    winPosition: p.winPos,
  });
  d.attr = styleAttr(sk.fen, sk.played, sk.moveNumber, sk.preds);
  return d;
}

/** Decision records from the skeletons and the pass-1 evals of each game, both already complete. */
export async function evaluatePeers(skeletons: PeerSkeleton[], games: AnalyzedGame[], deps: Omit<PeerStageDeps, "board"> & { board?: EvalBoard }): Promise<Decision[]> {
  const s = deps.settings;
  const board = deps.board ?? new EvalBoard();
  if (!deps.board) for (const g of games) [g.parsed.startFen, ...g.parsed.plies.map((p) => p.fenAfter)].forEach((f, i) => g.evals[i] && board.set(evalKey(s, s.pass1Nodes, 1, f), g.evals[i]));
  const byGame = new Map<string, PeerSkeleton[]>();
  for (const sk of skeletons) byGame.set(sk.gameId, [...(byGame.get(sk.gameId) ?? []), sk]);
  const stage = new PeerStage([...byGame.keys()], { ...deps, board });
  for (const g of games) stage.addEvals(g.game.id, g.evals);
  for (const [id, sks] of byGame) stage.addSkeletons(id, sks);
  return stage.decisions();
}
