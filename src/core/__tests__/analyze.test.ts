import { describe, expect, it } from "vitest";
import { analyzeGames, DEFAULT_SETTINGS, gameKey, type AnalyzedGame, type GameDone, type Progress } from "../analyze";
import { EnginePool, type UciTransport } from "../engine";
import type { GameRecord } from "../types";

function fakeTransport(positions: string[]): UciTransport {
  let cb: (l: string) => void = () => {};
  return {
    send(cmd) {
      if (cmd.startsWith("position fen ")) positions.push(cmd.slice(13));
      const out = cmd === "uci" ? ["uciok"] : cmd === "isready" ? ["readyok"] : cmd.startsWith("go") ? ["info depth 5 multipv 1 score cp 10 nodes 10 pv e2e4", "bestmove e2e4"] : [];
      queueMicrotask(() => out.forEach((l) => cb(l)));
    },
    onLine(f) {
      cb = f;
    },
    terminate() {},
  };
}

const game = (id: string, moves: string): GameRecord => ({
  id, source: "pgn", pgn: `[White "a"]\n[Black "b"]\n[Result "1-0"]\n\n${moves} 1-0`, white: { name: "a" }, black: { name: "b" },
  playerColor: "white", result: "win", termination: "resignation", timeClass: "blitz",
});

describe("pass 1", () => {
  it("searches each distinct position once across games and gives it to every game", async () => {
    const searched: string[] = [];
    const pool = new EnginePool(() => fakeTransport(searched), 2);
    await pool.start();
    const out = await analyzeGames([game("g1", "1. e4 e5 2. Nf3"), game("g2", "1. e4 e5 2. Nc3")], { pool, settings: DEFAULT_SETTINGS });
    pool.stop();
    // Start, 1.e4, 1...e5 are shared: 3 shared + 1 + 1 distinct = 5 searches, not 8.
    expect(searched).toHaveLength(5);
    expect(new Set(searched).size).toBe(5);
    expect(out.every((g) => g.evals.length === 4 && g.evals.every(Boolean))).toBe(true);
  });
});

describe("onGame", () => {
  it("tells each game after pass 1 with every eval, then once complete, as returned", async () => {
    const pool = new EnginePool(() => fakeTransport([]), 2);
    await pool.start();
    const seen: GameDone[] = [];
    const out = await analyzeGames([game("g1", "1. e4 e5 2. Nf3"), game("g2", "1. e4 e5 2. Nc3")], { pool, settings: DEFAULT_SETTINGS, onGame: (e) => seen.push(e) });
    pool.stop();
    for (const g of out) {
      const mine = seen.filter((e) => e.game.game.id === g.game.id);
      expect(mine.map((e) => e.pass)).toEqual([1, 2]);
      expect(mine[0].game.evals).toHaveLength(4);
      expect(mine[0].game.evals.every(Boolean)).toBe(true);
      expect(mine[1].game).toBe(g);
    }
  });

  it("tells a game with pass-2 work once its deep evals are in", async () => {
    // Every position after 2.Nc3 looks lost for White, so that move goes to pass 2.
    const lossy = (): UciTransport => {
      let cb: (l: string) => void = () => {};
      let fen = "";
      return {
        send(cmd) {
          if (cmd.startsWith("position fen ")) fen = cmd.slice(13);
          const cp = fen.includes("2N5") ? 900 : 10;
          const out = cmd === "uci" ? ["uciok"] : cmd === "isready" ? ["readyok"] : cmd.startsWith("go") ? [`info depth 5 multipv 1 score cp ${cp} nodes 10 pv e7e5`, "bestmove e7e5"] : [];
          queueMicrotask(() => out.forEach((l) => cb(l)));
        },
        onLine(f) {
          cb = f;
        },
        terminate() {},
      };
    };
    const pool = new EnginePool(lossy, 2);
    await pool.start();
    const seen: GameDone[] = [];
    const out = await analyzeGames([game("g2", "1. e4 e5 2. Nc3")], { pool, settings: DEFAULT_SETTINGS, onGame: (e) => seen.push(e) });
    pool.stop();
    expect(Object.keys(out[0].deep)).toEqual(["3"]);
    expect(seen.map((e) => e.pass)).toEqual([1, 2]);
    expect(seen[1].game).toBe(out[0]);
    expect(seen[1].game.deep[3].before && seen[1].game.deep[3].after).toBeTruthy();
  });

  it("does not change the analysis: same result with or without a listener", async () => {
    const games = () => [game("g1", "1. e4 e5 2. Nf3"), game("g2", "1. e4 e5 2. Nc3")];
    const run = async (onGame?: (e: GameDone) => void) => {
      const pool = new EnginePool(() => fakeTransport([]), 2);
      await pool.start();
      const out = await analyzeGames(games(), { pool, settings: DEFAULT_SETTINGS, onGame });
      pool.stop();
      return out;
    };
    const plain = await run();
    const told = await run(() => {});
    expect(told).toEqual(plain);
  });

  it("ignores a listener that throws", async () => {
    const pool = new EnginePool(() => fakeTransport([]), 1);
    await pool.start();
    const out = await analyzeGames([game("g1", "1. e4 e5")], { pool, settings: DEFAULT_SETTINGS, onGame: () => { throw new Error("view broke"); } });
    pool.stop();
    expect(out).toHaveLength(1);
  });
});

/** Every position with White's knight on c3 looks lost for White: 2.Nc3 goes to pass 2. */
function knightLoses(log: { fen: string; nodes: number }[]): UciTransport {
  let cb: (l: string) => void = () => {};
  let fen = "";
  return {
    send(cmd) {
      if (cmd.startsWith("position fen ")) fen = cmd.slice(13);
      if (cmd.startsWith("go nodes ")) log.push({ fen, nodes: Number(cmd.slice(9)) });
      const cp = fen.includes("2N5") ? (fen.includes(" w ") ? -900 : 900) : 0;
      const out = cmd === "uci" ? ["uciok"] : cmd === "isready" ? ["readyok"] : cmd.startsWith("go") ? [`info depth 5 multipv 1 score cp ${cp} nodes 10 pv e7e5`, "bestmove e7e5"] : [];
      queueMicrotask(() => out.forEach((l) => cb(l)));
    },
    onLine: (f) => void (cb = f),
    terminate() {},
  };
}

describe("overlapping passes", () => {
  it("lets a finished game go to pass 2 while others are still in pass 1, and says when a pass has ended", async () => {
    const log: { fen: string; nodes: number }[] = [];
    const pool = new EnginePool(() => knightLoses(log), 2);
    await pool.start();
    const seen: Progress[] = [];
    const long = "1. d4 d5 2. c4 e6 3. Nf3 Nf6 4. g3 Be7 5. Bg2 O-O 6. O-O dxc4 7. Qc2 a6 8. a4 Bd7 9. Qxc4 Bc6";
    await analyzeGames([game("short", "1. e4 e5 2. Nc3"), game("long", long)], { pool, settings: DEFAULT_SETTINGS, onProgress: (p) => seen.push(p) });
    pool.stop();
    const firstDeep = log.findIndex((x) => x.nodes === DEFAULT_SETTINGS.pass2Nodes);
    expect(firstDeep).toBeGreaterThan(0);
    expect(log.slice(firstDeep).some((x) => x.nodes === DEFAULT_SETTINGS.pass1Nodes)).toBe(true);
    // The total of pass 2 is an estimate until the last game leaves pass 1: only `complete` ends it.
    const pass2 = seen.filter((p) => p.phase === "pass2");
    expect(pass2.filter((p) => p.complete)).toHaveLength(1);
    expect(pass2.at(-1)).toMatchObject({ done: 2, total: 2, complete: true });
    expect(seen.at(-1)!.phase).toBe("done");
  });

  it("stops at once on abort", async () => {
    const pool = new EnginePool(() => fakeTransport([]), 1);
    await pool.start();
    const ctl = new AbortController();
    const run = analyzeGames([game("g1", "1. e4 e5 2. Nf3")], { pool, settings: DEFAULT_SETTINGS, signal: ctl.signal, onProgress: (p) => p.done === 1 && ctl.abort() });
    await expect(run).rejects.toMatchObject({ name: "AbortError" });
    pool.stop();
  });
});

describe("cache", () => {
  const memory = () => {
    const games = new Map<string, AnalyzedGame>();
    return { games, getEval: async () => undefined, setEval: async () => {}, getGame: async (k: string) => games.get(k), setGame: async (k: string, g: AnalyzedGame) => void games.set(k, g) };
  };

  it("does not serve a game analysed for the other player: the deep evals are of one side", async () => {
    const cache = memory();
    const pool = new EnginePool(() => knightLoses([]), 1);
    await pool.start();
    const white = game("g", "1. e4 e5 2. Nc3 Nc6");
    const [asWhite] = await analyzeGames([white], { pool, cache, settings: DEFAULT_SETTINGS });
    expect(Object.keys(asWhite.deep)).toEqual(["3"]);
    const [asBlack] = await analyzeGames([{ ...white, playerColor: "black" }], { pool, cache, settings: DEFAULT_SETTINGS });
    expect(Object.keys(asBlack.deep)).toEqual([]);
    expect(cache.games.get(gameKey(DEFAULT_SETTINGS, "g"))!.game.playerColor).toBe("black");
    pool.stop();
  });

  it("finishes when the storage fails on every call", async () => {
    const broken = async () => { throw new Error("quota"); };
    const pool = new EnginePool(() => fakeTransport([]), 1);
    await pool.start();
    const out = await analyzeGames([game("g1", "1. e4 e5")], { pool, cache: { getEval: broken, setEval: broken, getGame: broken, setGame: broken }, settings: DEFAULT_SETTINGS });
    pool.stop();
    expect(out).toHaveLength(1);
  });
});
