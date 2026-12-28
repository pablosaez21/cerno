import { describe, expect, it, vi } from "vitest";
import { analyzeGames, DEFAULT_SETTINGS, evalKey, gameKey, reviewSettings, type AnalyzedGame } from "../analyze";
import { EnginePool, type UciTransport } from "../engine";
import { eloLadder } from "../folio-data";
import { parseGameMoves } from "../game";
import { finishDecision } from "../peers";
import { peerFields } from "../profile";
import { buildSingleGame, singleLadderTargets } from "../single-game";
import { fetchLichessGame, lichessGameId, singlePgn, type FetchFn } from "../sources";
import type { PositionEval } from "../types";
import { gameAccuracy, winPercentWhite } from "../winprob";
import { SCORESHEET, singleFixture, singlePeers } from "./fixtures/single";

describe("two-colour verification", () => {
  it("uses 500k nodes on both sides, with its own deep games and evaluations", async () => {
    const game = singlePgn("1. e4 e5 2. Nf3 Nc6 1-0");
    const { startFen, plies } = parseGameMoves(game);
    const fens = [startFen, ...plies.map((p) => p.fenAfter)];
    const log: [number, number, number][] = [];
    // Side to move always has a big advantage, hence every move goes to pass 2.
    function transport(): UciTransport {
      let receive: (line: string) => void = () => {}, fen = "", pv = 1;
      return {
        onLine(f) { receive = f; },
        send(cmd) {
          if (cmd.startsWith("position fen ")) fen = cmd.slice(13);
          if (cmd.startsWith("setoption name MultiPV")) pv = Number(cmd.split(" ").at(-1));
          if (cmd.startsWith("go nodes ")) log.push([fens.indexOf(fen), Number(cmd.slice(9)), pv]);
          const lines = cmd === "uci" ? ["uciok"] : cmd === "isready" ? ["readyok"] : cmd.startsWith("go")
            ? ["info depth 5 multipv 1 score cp 300 nodes 20 pv d2d4", "bestmove d2d4"] : [];
          queueMicrotask(() => lines.forEach(receive));
        },
        terminate() {},
      };
    }
    const games = new Map<string, AnalyzedGame>(), evals = new Map<string, PositionEval>();
    const cache = {
      getGame: async (k: string) => games.get(k), setGame: async (k: string, a: AnalyzedGame) => void games.set(k, a),
      getEval: async (k: string) => evals.get(k), setEval: async (k: string, a: PositionEval) => void evals.set(k, a),
    };
    const pool = new EnginePool(transport, 3);
    await pool.start();
    try {
      const [study] = await analyzeGames([game], { pool, cache });
      expect(Object.keys(study.deep)).toEqual(["1", "3"]);
      log.length = 0;
      const [review] = await analyzeGames([game], { pool, cache, bothSides: true });
      expect(Object.keys(review.deep)).toEqual(["1", "2", "3", "4"]);
      expect(log.filter(([, nodes]) => nodes === 500_000)).toHaveLength(8);
      for (let i = 0; i < plies.length; i++) {
        expect(log).toContainEqual([i, 500_000, 2]);
        expect(log).toContainEqual([i + 1, 500_000, 1]);
      }
      expect(games.size).toBe(2);
      expect(games.get(gameKey(DEFAULT_SETTINGS, game.id))).toBe(study);
      expect(games.get(gameKey(reviewSettings(), game.id))).toBe(review);
      expect(evals.get(evalKey(DEFAULT_SETTINGS, 60_000, 1, startFen))).toBe(study.evals[0]);
      log.length = 0;
      expect((await analyzeGames([game], { pool, cache }))[0].deep).toBe(study.deep);
      expect((await analyzeGames([{ ...game, playerColor: "black" }], { pool, cache, bothSides: true }))[0].deep).toBe(review.deep);
      expect(log).toEqual([]);
      // Two pasted scoresheets can have identical headers but different moves.
      const [changed] = await analyzeGames([{ ...game, pgn: "1. d4 d5 1-0" }], { pool, cache, bothSides: true });
      expect(changed.parsed.plies.map((p) => p.san)).toEqual(["d4", "d5"]);
    } finally { pool.stop(); }
  });
});

describe("one game, both perspectives", () => {
  it("keeps the deep win curve, per-colour accuracy, evidence, counts and exercises without Maia", () => {
    const a = singleFixture(), g = buildSingleGame(a);
    const curve = a.evals.map((e, i) => winPercentWhite(a.deep[i]?.after.score ?? e.score));
    expect(g.winCurve).toEqual(curve.map((w) => Math.round(w * 10) / 10));
    for (const c of ["white", "black"] as const) expect(g.sides[c].accuracy).toBeCloseTo(gameAccuracy(curve)[c]!, 1);
    expect(g.sides.white).toMatchObject({ decisivePly: 5, exercises: [5], errors: { blunder: 1, mistake: 0, inaccuracy: 0 } });
    expect(g.sides.black).toMatchObject({ exercises: [6], errors: { blunder: 1, mistake: 0, inaccuracy: 1 } });
    expect(g.sides.black.decisivePly).toBeUndefined();
    expect(g.plies[4].error).toMatchObject({ color: "white", phase: "opening", category: "tactics", tactic: { tag: "hanging_piece" }, refutation: ["Qxd5", "e4"], outOfScope: "no_model" });
    expect(g.plies[5].error).toMatchObject({ color: "black", bestLine: ["Qxd5", "e4"], tactic: { tag: "missed_capture" } });
    expect(singleLadderTargets(g)).toEqual([]);
    expect(g).not.toHaveProperty("findings");
    expect(g).not.toHaveProperty("profile");
    const reversed = buildSingleGame({ ...a, game: { ...a.game, playerColor: "black", result: "win" } });
    expect(reversed.sides).toEqual(g.sides);
  });

  for (const source of ["chesscom", "lichess", "pgn"] as const) it("shows both population estimates and both ladders on " + source + "’s scale", async () => {
    const a = singleFixture(source), peers = singlePeers(a), g = buildSingleGame(a, peers);
    const offset = source === "chesscom" ? 360 : 0;
    expect(g.eloScale).toMatchObject({ shown: source, maiaOffset: offset });
    const [white, black] = [g.plies[4].error!, g.plies[5].error!];
    expect(white.peer).toMatchObject({ elo: 1450, maiaEloSelf: 1450 + offset, maiaEloOppo: 1550 + offset, pPlayed: 0.2, pGood: 0.8, level: "below_level" });
    expect(black.peer).toMatchObject({ elo: 1550, maiaEloSelf: 1550 + offset, maiaEloOppo: 1450 + offset, pPlayed: 0.8, pGood: 0.2, level: "hard" });
    expect(white.peer!.avoidableLoss).toBeCloseTo(white.loss * 0.8, 1);
    expect(g.plies[1].error!.peer).toBeDefined(); // inaccuracy, no ladder
    const targets = singleLadderTargets(g);
    expect(targets.map((t) => t.ply)).toEqual([5, 6]);
    // The opponent's evaluated set must take precedence over a different deep line too.
    a.deep[6].before.lines = [];
    const ladder = await eloLadder(targets, [a], peers.decisions, {
      bothSides: true, model: peers.model, predict: async (queries) => queries.map(() => ({ policy: { d8d5: 0.75, d2d4: 0.25 }, wdl: [0, 1, 0] })),
    });
    for (const { ply } of targets) {
      const { curve } = ladder.positions[g.id + "#" + ply];
      expect(curve).toHaveLength(21);
      expect(curve[0]).toMatchObject({ elo: 600 - offset, maiaElo: 600, pGood: ply === 5 ? 0.25 : 0.75 });
      expect(curve[20].elo).toBe(2600 - offset);
    }
  });

  it("gives no population figures where the quick search took the verified mistake for a good move", () => {
    const a = singleFixture("lichess");
    // White's 3.Nxd5: a blunder in pass 2 (it loses about 21 points), worth `win` against 50 in the pass-1 candidates.
    const review = (win: number, inSet = true) => {
      const peers = singlePeers(a);
      peers.decisions = peers.decisions.map((d) => d.ply === 5 ? finishDecision({ ...d, win: [50, win], inSet: [true, inSet] }) : d);
      const g = buildSingleGame(a, peers);
      return { g, error: g.plies[4].error!, decision: peers.decisions.find((d) => d.ply === 5)! };
    };
    const { g, error, decision } = review(46);
    expect(decision.observed).toBe(0);
    expect(peerFields(decision, error.loss, "maia3-5m")).toMatchObject({ pGood: 1, level: "below_level" }); // the mistake itself counted as a find
    expect(error).toMatchObject({ judgement: "blunder", outOfScope: "contradicted" });
    expect(error.peer).toBeUndefined();
    expect(singleLadderTargets(g).map((t) => t.ply)).toEqual([6]); // the rest of the game keeps its figures
    expect(g.plies[5].error!.peer).toBeDefined();
    expect(g.sides).toEqual(buildSingleGame(a).sides); // still judged, counted and practised
    // Not among Maia's candidates, but as good as the best of them: the yardstick is just as wrong.
    expect(review(46, false).error).toMatchObject({ outOfScope: "contradicted" });
    // Losing exactly 5 is an inaccuracy already for pass 1: nothing contradicts pass 2 and the figures stand.
    expect(review(45).error).toMatchObject({ peer: { pGood: 0.8, pPlayed: 0.2 } });
    expect(review(45).error.outOfScope).toBeUndefined();
    // Too little time is said first.
    a.parsed.plies[2].clockAfter = 9;
    expect(review(46).error.outOfScope).toBe("clock");
  });

  it("withholds out-of-scope population fields even if decisions were supplied", () => {
    const a = singleFixture(), peers = singlePeers(a);
    a.parsed.plies[2].clockAfter = 9;
    const g = buildSingleGame(a, peers);
    expect(g.plies[4].error).toMatchObject({ outOfScope: "clock", clockTags: ["time_trouble"] });
    expect(g.plies[4].error!.peer).toBeUndefined();
    expect(singleLadderTargets(g).map((t) => t.ply)).toEqual([6]);
    a.game.timeClass = "rapid";
    expect(buildSingleGame(a, peers).plies[5].error!.outOfScope).toBe("time_class");
    a.game.timeClass = "blitz";
    delete a.game.black.rating;
    const missing = buildSingleGame(a, peers);
    expect(missing.plies[4].error!.outOfScope).toBe("no_rating");
    expect(singleLadderTargets(missing)).toEqual([]);
    expect(missing.sides).toEqual(g.sides);
  });
});

describe("single game sources", () => {
  it("uses the first readable scoresheet, not the newest, and matches a name before falling back to colour", () => {
    const text = "1. Qh5 1-0\n\n" + SCORESHEET + "\n\n" + SCORESHEET.replace("Alice", "Later").replace("01.01", "06.01");
    const g = singlePgn(text, "BOB");
    expect(g).toMatchObject({ white: { name: "Alice", rating: 1450 }, playerColor: "black", result: "win" });
    expect(g.pgn).not.toContain("Later");
    expect(parseGameMoves(g).plies[2].clockAfter).toBe(150);
    expect(singlePgn("1.e4 e5 *", "", "black")).toMatchObject({ playerColor: "black", unknownResult: true });
    expect(() => singlePgn("No chess here")).toThrow("invalid_pgn");
  });
  it("uses only the public id in Lichess exports and requests clocks without evals", async () => {
    const fetchFn = vi.fn<FetchFn>(async () => new Response(SCORESHEET));
    const signal = new AbortController().signal;
    expect(lichessGameId("https://lichess.org/A1c2D3e4/black#18")).toBe("A1c2D3e4");
    const g = await fetchLichessGame("https://lichess.org/A1c2D3e4abcd?foo=bar#5", { fetchFn, signal, username: "bob" });
    expect(fetchFn).toHaveBeenCalledWith("https://lichess.org/game/export/A1c2D3e4?clocks=true&evals=false", { headers: { Accept: "application/x-chess-pgn" }, signal });
    expect(g).toMatchObject({ id: "lichess:A1c2D3e4", url: "https://lichess.org/A1c2D3e4", source: "lichess", playerColor: "black" });
  });
  it("rejects foreign, malformed and Chess.com links before any request and handles HTTP errors", async () => {
    const fetchFn = vi.fn<FetchFn>(async () => new Response("", { status: 429 }));
    for (const u of ["https://lichess.org.evil/abc12345", "https://lichess.org/study/abc12345", "https://lichess.org/abc", "javascript:alert(1)"]) {
      await expect(fetchLichessGame(u, { fetchFn })).rejects.toMatchObject({ code: "invalid_url" });
    }
    await expect(fetchLichessGame("https://www.chess.com/game/live/1", { fetchFn })).rejects.toMatchObject({ code: "chesscom_url" });
    expect(fetchFn).not.toHaveBeenCalled();
    await expect(fetchLichessGame("https://lichess.org/abc12345", { fetchFn })).rejects.toMatchObject({ code: "rate_limited" });
  });
});
