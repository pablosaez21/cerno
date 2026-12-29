import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, evalKey, reviewSettings, type AnalyzedGame, type EvalCache } from "../analyze";
import { EnginePool, type UciTransport } from "../engine";
import { parseGameMoves } from "../game";
import { maiaLegalMoves, type MaiaPrediction } from "../maia";
import { EvalBoard } from "../eval-cache";
import { evaluatePeers, PeerStage, predictPeers } from "../peer-analysis";
import type { GameRecord, PositionEval } from "../types";

/** Engine that answers every search with +0.20 for the side to move. */
function fakeTransport(log: string[]): UciTransport {
  let cb: (l: string) => void = () => {};
  return {
    send(cmd) {
      log.push(cmd);
      const out = cmd === "uci" ? ["uciok"] : cmd === "isready" ? ["readyok"] : cmd.startsWith("go") ? ["info depth 5 multipv 1 score cp 20 nodes 10 pv e2e4", "bestmove e2e4"] : [];
      queueMicrotask(() => out.forEach((l) => cb(l)));
    },
    onLine(f) {
      cb = f;
    },
    terminate() {},
  };
}

class MemCache implements EvalCache {
  evals = new Map<string, PositionEval>();
  async getEval(k: string) { return this.evals.get(k); }
  async setEval(k: string, v: PositionEval) { this.evals.set(k, v); }
  async getGame() { return undefined; }
  async setGame() {}
}

/** Uniform Maia: every legal move equally likely. */
const uniform = async (qs: { fens: string[] }[]): Promise<MaiaPrediction[]> =>
  qs.map((q) => {
    const legal = maiaLegalMoves(q.fens[q.fens.length - 1]);
    return { policy: Object.fromEntries(legal.map((m) => [m.uci, 1 / legal.length])), wdl: [0.3, 0.1, 0.6] };
  });

function analyzedGame(): AnalyzedGame {
  const game: GameRecord = {
    id: "g001", source: "chesscom", pgn: `[White "a"]\n[Black "b"]\n[Result "1-0"]\n\n1. e4 {[%clk 0:03:00]} e5 {[%clk 0:00:20]} 2. Nf3 {[%clk 0:02:58]} Nc6 {[%clk 0:00:19]} 1-0`,
    white: { name: "a", rating: 1500 }, black: { name: "b", rating: 1500 }, playerColor: "white", result: "win", termination: "resignation",
    timeClass: "blitz", timeControl: { base: 180, increment: 2 },
  };
  const parsed = parseGameMoves(game);
  const ev = (cp: number, best: string): PositionEval => ({ lines: [{ score: { cp }, pv: [best], depth: 10 }], score: { cp }, nodes: 1 });
  const evals = [ev(30, "e2e4"), ev(25, "e7e5"), ev(30, "g1f3"), ev(20, "b8c6"), ev(30, "f1b5")];
  return { game, parsed, evals, deep: {} };
}

describe("peer analysis", () => {
  it("only splits a game's population searches for standalone review, independently of worker count", async () => {
    const games = [analyzedGame()];
    const sk = await predictPeers(games, { predict: uniform });
    const run = async (workers: number, settings = DEFAULT_SETTINGS) => {
      const log: string[] = [];
      const pool = new EnginePool(() => fakeTransport(log), workers);
      await pool.start();
      try {
        const decisions = await evaluatePeers(sk, games, { pool, settings });
        const tasks = log.filter((cmd) => cmd === "ucinewgame").length;
        const positions = log.filter((cmd) => cmd.startsWith("position fen ")).sort();
        return { decisions, tasks, positions };
      } finally { pool.stop(); }
    };
    const study = await run(3);
    const review = await run(3, reviewSettings());
    expect(study.tasks).toBe(1);
    expect(review.tasks).toBeGreaterThan(1);
    expect(review.positions).toEqual(study.positions);
    expect(review).toEqual(await run(1, reviewSettings()));
  });

  it("builds decisions for both sides, keeps fast moves out of scope, and reuses cached searches", async () => {
    const games = [analyzedGame()];
    const sk = await predictPeers(games, { predict: uniform });
    expect(sk).toHaveLength(4);
    expect(sk.every((s) => s.preds.length === 5)).toBe(true);
    // Chess.com ratings are moved to Maia's scale.
    expect(sk[0].elo).toBe(1860);

    const log: string[] = [];
    const pool = new EnginePool(() => fakeTransport(log), 1);
    await pool.start();
    const cache = new MemCache();
    const first = await evaluatePeers(sk, games, { pool, cache, settings: DEFAULT_SETTINGS });
    const searches = log.filter((c) => c.startsWith("go")).length;
    expect(first.map((d) => d.mover)).toEqual(["player", "opponent", "player", "opponent"]);
    // Black starts with the base time; after 1...e5 it has 20 s, so 2...Nc6 is out of scope.
    expect(first.map((d) => d.inScope)).toEqual([true, true, true, false]);
    // Engine best takes the position's own eval; the played move takes the next position's eval.
    expect(first[0].win[first[0].moves.indexOf("e2e4")]).toBeCloseTo(first[0].winPosition, 9);
    expect(searches).toBeGreaterThan(0);

    await evaluatePeers(sk, games, { pool, cache, settings: DEFAULT_SETTINGS });
    expect(log.filter((c) => c.startsWith("go")).length).toBe(searches);
    pool.stop();
  });

  it("searches the same positions for each game in whatever order the games arrive", async () => {
    // The same moves in both: everything the second game needs belongs to the first.
    const a = analyzedGame();
    const b: AnalyzedGame = { ...analyzedGame(), game: { ...a.game, id: "g002" } };
    const sk = await predictPeers([a, b], { predict: uniform });
    const run = async (order: AnalyzedGame[]) => {
      const log: string[] = [];
      const pool = new EnginePool(() => fakeTransport(log), 1);
      await pool.start();
      const board = new EvalBoard();
      a.evals.forEach((ev, i) => board.set(evalKey(DEFAULT_SETTINGS, DEFAULT_SETTINGS.pass1Nodes, 1, i ? a.parsed.plies[i - 1].fenAfter : a.parsed.startFen), ev));
      const finished: string[] = [];
      const stage = new PeerStage(["g001", "g002"], { pool, cache: new MemCache(), board, settings: DEFAULT_SETTINGS, onDecisions: (id) => finished.push(id) });
      for (const g of order) {
        stage.addSkeletons(g.game.id, sk.filter((s) => s.gameId === g.game.id));
        await new Promise((r) => setTimeout(r, 5));
        stage.addEvals(g.game.id, g.evals);
      }
      const decisions = await stage.decisions();
      pool.stop();
      return { decisions, finished, searches: log.filter((c) => c.startsWith("position")) };
    };
    const forward = await run([a, b]);
    const backward = await run([b, a]);
    expect(forward.searches.length).toBeGreaterThan(0);
    expect(new Set(forward.searches).size).toBe(forward.searches.length);
    expect(backward).toEqual(forward);
    expect(forward.decisions.map((d) => d.gameId)).toEqual([...Array(4).fill("g001"), ...Array(4).fill("g002")]);
  });

  it("does not say it has ended while a game is still to be planned", async () => {
    const a = analyzedGame();
    const b: AnalyzedGame = { ...analyzedGame(), game: { ...a.game, id: "g002" } };
    const pool = new EnginePool(() => fakeTransport([]), 1);
    await pool.start();
    const seen: boolean[] = [];
    // Both games at once, and the first one has nothing to search.
    const stage = new PeerStage(["g001", "g002"], { pool, board: new EvalBoard(), settings: DEFAULT_SETTINGS, onProgress: (p) => seen.push(p.complete) });
    stage.addEvals("g001", a.evals);
    stage.addEvals("g002", b.evals);
    stage.addSkeletons("g001", []);
    stage.addSkeletons("g002", await predictPeers([b], { predict: uniform }));
    expect(await stage.decisions()).toHaveLength(4);
    pool.stop();
    expect(seen.filter(Boolean)).toHaveLength(1);
    expect(seen.at(-1)).toBe(true);
  });

  it("gives each game's predictions as soon as its last batch is back", async () => {
    const games = [analyzedGame(), { ...analyzedGame(), game: { ...analyzedGame().game, id: "g002" } }];
    const events: string[] = [];
    // 8 moves x 5 levels in batches of 15: the first game (20 queries) ends in the second batch.
    const all = await predictPeers(games, {
      predict: async (q) => (events.push("batch"), uniform(q)),
      batchSize: 15,
      onGame: (id, sk) => events.push(`${id}:${sk.length}`),
    });
    expect(events).toEqual(["batch", "batch", "g001:4", "batch", "g002:4"]);
    expect(all.map((s) => s.ply)).toEqual([1, 2, 3, 4, 1, 2, 3, 4]);
  });
});
