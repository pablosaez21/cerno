import { describe, expect, it, vi } from "vitest";
import { analyzeGames, DEFAULT_SETTINGS, evalKey, gameKey, reviewSettings, type AnalyzedGame } from "../analyze";
import { EnginePool, type UciTransport } from "../engine";
import { eloLadder } from "../folio-data";
import { parseGameMoves } from "../game";
import { GRADE_RULES, gradeOf, isRecapture, wantsCheck, type GradeEvidence } from "../grades";
import { finishDecision } from "../peers";
import { peerFields } from "../profile";
import { buildSingleGame, SINGLE_VERSION, singleLadderTargets } from "../single-game";
import { fetchLichessGame, lichessGameId, singlePgn, type FetchFn } from "../sources";
import type { PositionEval, Score } from "../types";
import { gameAccuracy, THRESHOLDS, winPercentWhite } from "../winprob";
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

describe("the grade of a move", () => {
  // The engine's first choice of an open game, 20 points better than the second. Each case changes what it is about.
  const only: GradeEvidence = { book: false, loss: 0, top: true, winBefore: 60, winAfter: 60, bestGap: 20 };
  const grade = (e: Partial<GradeEvidence>) => gradeOf({ ...only, ...e });

  it("leaves pass 2's judgement alone whatever else is true of the move, and then the book", () => {
    for (const judgement of ["inaccuracy", "mistake", "blunder"] as const) {
      expect(grade({ judgement, book: true, sacrifice: 5 })).toBe(judgement);
    }
    expect(grade({ book: true, sacrifice: 5 })).toBe("book");
    expect(grade({ book: true, top: false, loss: 4.9 })).toBe("book");
  });

  it("calls brilliant a sound sacrifice with no other move as good, in a game not lost before nor after", () => {
    expect(grade({ sacrifice: 1, bestGap: 10 })).toBe("brilliant");
    expect(grade({ sacrifice: 3, bestGap: 10, winBefore: 25, winAfter: 35 })).toBe("brilliant");
    expect(grade({ sacrifice: 5, winBefore: 97, winAfter: 99 })).toBe("brilliant"); // everything else throws the win away
    expect(grade({ sacrifice: 0, bestGap: 10 })).toBe("best"); // nothing given up
    expect(grade({ bestGap: 10 })).toBe("best");
    expect(grade({ sacrifice: 5, bestGap: 9.9 })).toBe("best"); // another move does as well, as in a game already won
    expect(grade({ sacrifice: 5, winBefore: 24.9, winAfter: 36 })).not.toBe("brilliant");
    expect(grade({ sacrifice: 5, winBefore: 34, winAfter: 34.9 })).toBe("best"); // the last trick of a lost game
    expect(grade({ sacrifice: 5, loss: 2, top: false })).toBe("excellent"); // not sound
  });

  it("calls great the only good move, unless there was nothing to find", () => {
    expect(grade({ bestGap: 15 })).toBe("great");
    expect(grade({ bestGap: 14.9 })).toBe("best");
    expect(grade({ bestGap: undefined })).toBe("best"); // one legal move: the search has no second line
    expect(grade({ recapture: true })).toBe("best");
    expect(grade({ recapture: true, sacrifice: 2 })).toBe("brilliant");
    expect(grade({ winAfter: 34.9 })).toBe("best");
    expect(grade({ top: false, loss: 1.5 })).toBe("excellent"); // the only good move was another one
  });

  it("divides the rest by what they lose, and says nothing of a loss of 5 that nobody verified", () => {
    const rest = (loss: number) => grade({ top: false, loss, bestGap: undefined });
    expect([0, 0.9, 1, 2.4, 2.5, 4.9, 5, 5.9].map(rest)).toEqual(["best", "best", "excellent", "excellent", "good", "good", undefined, undefined]);
    expect(GRADE_RULES.good).toBe(THRESHOLDS.inaccuracy);
  });

  it("tells a recapture from any other capture", () => {
    const { plies } = parseGameMoves(singlePgn("1. e4 d5 2. exd5 Qxd5 3. Nc3 Qxg2 4. Bxg2 1-0"));
    expect(plies.map((p, i) => isRecapture(p, plies[i - 1]))).toEqual([false, false, false, true, false, false, true]);
  });
});

describe("a game with every grade", () => {
  const LEGAL = "1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6 5. Nxe5 Bxd1 6. Bxf7+ Ke7 7. Nd5# 1-0";
  // White's point of view, position by position, and the first choice there when it is not the move played.
  const SCORES: Score[] = [30, 30, 30, 30, 40, 40, 60, 20, 300, 300].map((cp) => ({ cp }));
  SCORES.push({ mate: 2 }, { mate: 1 }, { mate: 1 }, { mate: 0 });
  const FIRST: Record<number, string> = { 5: "g8f6", 6: "d2d4", 7: "g8f6", 9: "d6e5" };
  const SECOND = 60; // of the position before 5.Nxe5, where the queen can just go back

  const review = async () => {
    const game = { ...singlePgn(LEGAL), id: "legal" };
    const { startFen, plies } = parseGameMoves(game);
    const fens = [startFen, ...plies.map((p) => p.fenAfter)];
    const checked: [number, number][] = [];
    function transport(): UciTransport {
      let receive: (line: string) => void = () => {}, at = 0, pv = 1;
      return {
        onLine(f) { receive = f; },
        send(cmd) {
          if (cmd.startsWith("position fen ")) at = fens.indexOf(cmd.slice(13));
          if (cmd.startsWith("setoption name MultiPV")) pv = Number(cmd.split(" ").at(-1));
          if (cmd === "go nodes 250000") checked.push([at, pv]);
          const lines = cmd === "uci" ? ["uciok"] : cmd === "isready" ? ["readyok"] : [];
          if (cmd.startsWith("go")) {
            const sign = at % 2 ? -1 : 1, s = SCORES[at], first = FIRST[at] ?? plies[at]?.uci ?? "e2e4";
            const cp = "cp" in s ? s.cp : 0, score = "cp" in s ? `cp ${sign * s.cp}` : `mate ${sign * s.mate}`;
            lines.push(`info depth 9 multipv 1 score ${score} nodes 20 pv ${first}`);
            if (pv === 2) lines.push(`info depth 9 multipv 2 score cp ${at === 8 ? SECOND : sign * cp - 20} nodes 20 pv ${at === 8 ? "c4e2" : plies[at].uci}`);
            lines.push(`bestmove ${first}`);
          }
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
      const quiet = [...checked];
      const [a] = await analyzeGames([game], { pool, cache, bothSides: true });
      const first = checked.splice(0).sort(([x], [y]) => x - y);
      games.clear(); // the searches themselves are kept too, each under its own budget and number of lines
      const [again] = await analyzeGames([game], { pool, cache, bothSides: true });
      return { game, study, a, again, quiet, first, repeated: checked, keys: [...evals.keys()] };
    } finally { pool.stop(); }
  };

  it("searches a second move only where a good one could be great, and never in a study", async () => {
    const { game, study, a, again, quiet, first, repeated, keys } = await review();
    // Out of the book from 3…Bg4. Not 4.Nc3, which loses too much; not the blunders; not a game already won or a single legal move.
    expect(first).toEqual([[5, 2], [8, 2]]);
    expect(Object.keys(a.checks!)).toEqual(["6", "9"]);
    expect(quiet).toEqual([]);
    expect(study).not.toHaveProperty("checks");
    expect(repeated).toEqual([]);
    expect(again.checks).toEqual(a.checks);
    expect(keys.filter((k) => k.includes("|250000|2|"))).toHaveLength(2);
    // The study finds its games and evaluations where they were; the review does not take one saved without checks.
    expect(gameKey(DEFAULT_SETTINGS, game.id)).not.toContain("check");
    expect(gameKey(reviewSettings(), game.id)).not.toBe(gameKey({ ...reviewSettings(), checkNodes: undefined }, game.id));
    expect(evalKey(reviewSettings(), 500_000, 2, "x")).toBe(evalKey({ ...reviewSettings(), checkNodes: undefined }, 500_000, 2, "x"));
  });

  it("grades each move of both sides on that evidence, and counts them", async () => {
    const { a } = await review(), g = buildSingleGame(a);
    expect(SINGLE_VERSION).toBe(3);
    expect(g.plies.map((p) => p.grade)).toEqual([
      "book", "book", "book", "book", "book", "excellent", "good", "blunder", "brilliant", "blunder", "best", "best", "best",
    ]);
    expect(g.sides.white.grades).toEqual({ brilliant: 1, great: 0, best: 2, excellent: 0, good: 1, book: 3, inaccuracy: 0, mistake: 0, blunder: 0 });
    expect(g.sides.black.grades).toEqual({ brilliant: 0, great: 0, best: 1, excellent: 1, good: 0, book: 2, inaccuracy: 0, mistake: 0, blunder: 2 });
    for (const side of Object.values(g.sides)) expect(side.grades).toMatchObject(side.errors);
    // What the card of each one says.
    expect(g.plies[4].theory).toMatch(/Philidor/);
    expect(g.plies[4]).not.toHaveProperty("better");
    expect(g.plies[5]).toMatchObject({ better: "Nf6", loss: expect.closeTo(1.8, 1) });
    expect(g.plies[6]).toMatchObject({ better: "d4", loss: expect.closeTo(3.7, 1) });
    expect(g.plies[8]).toMatchObject({ san: "Nxe5", sacrifice: 5, bestGap: expect.closeTo(19.6, 1), line: { uci: ["f3e5"], san: ["Nxe5"] }, second: { san: ["Be2"] } });
    expect(g.plies[8].better).toBeUndefined();
    for (const i of [7, 9]) for (const k of ["loss", "bestGap", "line", "sacrifice"]) expect(g.plies[i][k as "loss"]).toBeUndefined();
  });

  it("changes the grade of the same move with its evidence", async () => {
    const { a } = await review();
    const lines = (first: number, second?: number, uci = "f3e5") => [[first, uci], ...(second === undefined ? [] : [[second, "c4e2"]])]
      .map(([cp, move]) => ({ score: { cp: cp as number }, pv: [move as string], depth: 9 }));
    // `before` and `after` 5.Nxe5, or 5.h3 in its place.
    const ninth = (first: number, second?: number, move = "Nxe5") => {
      const quiet = move === "h3", b = structuredClone(a), uci = quiet ? "h2h3" : "f3e5";
      if (quiet) b.parsed = parseGameMoves({ ...a.game, pgn: LEGAL.replace(/5\. Nxe5.*/, "5. h3 1-0") });
      b.checks = { 9: { lines: lines(first, second, uci), score: { cp: first }, nodes: 1 } };
      b.evals[8] = { ...b.evals[8], score: { cp: first }, lines: lines(first, undefined, uci) };
      b.evals[9] = { ...b.evals[9], score: { cp: first }, lines: lines(first, undefined, "d6e5") };
      if (quiet) b.evals.length = 10;
      return buildSingleGame(b).plies[8].grade;
    };
    expect(ninth(300, 60)).toBe("brilliant");
    expect(ninth(300, 60, "h3")).toBe("great"); // the same gap, nothing given up
    expect(ninth(200, 60, "h3")).toBe("best"); // 12 points: enough for a sacrifice only
    expect(ninth(200, 60)).toBe("brilliant");
    expect(ninth(900, 600)).toBe("best"); // already winning, and so does the second move
    expect(ninth(-300, -900)).toBe("best"); // still lost
    expect(ninth(300)).toBe("best"); // nothing else to play
  });

  it("asks for no search about the last try of a lost game, a recapture or a decided one", async () => {
    const { a } = await review(), { plies } = a.parsed;
    const wants = (ply: number, before: number, after = before, book = 5) => {
      const evals = a.evals.map((e) => ({ ...e }));
      evals[ply - 1] = { ...evals[ply - 1], score: { cp: before } };
      evals[ply] = { ...evals[ply], score: { cp: after } };
      return wantsCheck(evals, plies[ply - 1], plies[ply - 2], book);
    };
    expect(wants(7, 20)).toBe(true);
    expect(wants(7, 20, 20, 7)).toBe(false); // in the book
    expect(wants(7, 600)).toBe(false); // decided, and nothing given up
    expect(wants(9, 600)).toBe(true); // decided, but a queen is
    expect(wants(9, -300)).toBe(false);
    expect(wants(12, 20)).toBe(false); // 6…Ke7 is the only legal move
    const swap = parseGameMoves(singlePgn("1. e4 d5 2. exd5 Qxd5 1-0")).plies;
    const even = swap.map((p) => ({ lines: [{ score: { cp: 0 }, pv: [p.uci], depth: 9 }], score: { cp: 0 }, nodes: 1 }));
    expect(swap.map((p, i) => wantsCheck([...even, even[0]], p, swap[i - 1], 0))).toEqual([true, true, true, false]);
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

  it("computes game accuracy from same-budget before/after pairs when pass 1 and pass 2 disagree", () => {
    const a = singleFixture();
    // Pass 1 missed White's tactic before ply 5 (evals[4] = 0), while pass 2 saw +350 before and 0 after.
    a.deep[5] = {
      before: { lines: [{ score: { cp: 350 }, pv: ["d2d4"], depth: 18 }], score: { cp: 350 }, nodes: 500_000 },
      after: { lines: [{ score: { cp: 0 }, pv: ["d8d5"], depth: 18 }], score: { cp: 0 }, nodes: 500_000 },
    };
    delete a.deep[6];
    a.evals[5] = { lines: [{ score: { cp: 0 }, pv: ["d8d5"], depth: 14 }], score: { cp: 0 }, nodes: 60_000 };
    const g = buildSingleGame(a);
    const curve = a.evals.map((e, i) => winPercentWhite(a.deep[i]?.after.score ?? e.score));
    const pairs = a.parsed.plies.map((p): [number, number] => a.deep[p.ply]
      ? [winPercentWhite(a.deep[p.ply].before.score), winPercentWhite(a.deep[p.ply].after.score)]
      : [winPercentWhite(a.evals[p.ply - 1].score), winPercentWhite(a.evals[p.ply].score)]);
    // Naive curve sees 50 -> 50 at ply 5 and misses the 28-point blunder; same-budget deep pair scores the real drop.
    expect(g.sides.white.accuracy).toBeCloseTo(gameAccuracy(curve, pairs).white!, 1);
    expect(gameAccuracy(curve).white! - g.sides.white.accuracy!).toBeGreaterThan(15);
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
