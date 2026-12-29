import { describe, expect, it } from "vitest";
import { findFork, isBackRankMate, sacrificeOf, settledBalance, tacticEvidence } from "../tactics";

// Each case gives the engine lines by hand: the labels must follow from them.
describe("tactic evidence", () => {
  it("hanging piece: the knight goes to an undefended square and the queen takes it", () => {
    const ev = tacticEvidence({
      fenBefore: "3q2k1/ppp2ppp/8/8/8/2N5/PPP2PPP/6K1 w - - 0 1",
      played: "c3d5",
      color: "white",
      bestLine: ["a2a3", "a7a6"],
      bestScore: { cp: 0 },
      refutation: ["d8d5", "a2a3", "a7a6"],
      afterScore: { cp: -300 },
    });
    expect(ev?.tag).toBe("hanging_piece");
    expect(ev?.material).toBe(3);
  });

  it("allowed tactic with a fork: Nc2+ hits king and rook", () => {
    const ev = tacticEvidence({
      fenBefore: "4k3/pp3ppp/8/8/1n6/8/PP3PPP/R3K3 w - - 0 1",
      played: "h2h3",
      color: "white",
      bestLine: ["e1d2", "e8e7"],
      bestScore: { cp: 0 },
      refutation: ["b4c2", "e1d2", "c2a1"],
      afterScore: { cp: -500 },
    });
    expect(ev?.tag).toBe("allowed_tactic");
    expect(ev?.motifs).toContain("fork");
  });

  it("missed capture: an undefended queen could be taken", () => {
    const ev = tacticEvidence({
      fenBefore: "6k1/ppp2ppp/8/3q4/8/2N5/PPP2PPP/6K1 w - - 0 1",
      played: "a2a3",
      color: "white",
      bestLine: ["c3d5", "a7a6"],
      bestScore: { cp: 900 },
      refutation: ["d5d8", "b2b3"],
      afterScore: { cp: 0 },
    });
    expect(ev?.tag).toBe("missed_capture");
  });

  it("missed back-rank mate", () => {
    const ev = tacticEvidence({
      fenBefore: "6k1/5ppp/1n6/8/8/8/5PPP/3R2K1 w - - 0 1",
      played: "h2h3",
      color: "white",
      bestLine: ["d1d8"],
      bestScore: { mate: 1 },
      refutation: ["b6d5"],
      afterScore: { cp: 200 },
    });
    expect(ev?.tag).toBe("missed_mate");
    expect(ev?.mateIn).toBe(1);
    expect(ev?.motifs).toContain("back_rank_mate");
  });

  it("allowed back-rank mate (player is Black)", () => {
    const ev = tacticEvidence({
      // The knight on c6 guards d8; moving it away allows Rd8#.
      fenBefore: "6k1/5ppp/2n5/8/8/8/5PPP/3R2K1 b - - 0 1",
      played: "c6a5",
      color: "black",
      bestLine: ["h7h6", "h2h3"],
      bestScore: { cp: 0 },
      refutation: ["d1d8"],
      afterScore: { mate: 1 },
    });
    expect(ev?.tag).toBe("allowed_mate");
    expect(ev?.motifs).toContain("back_rank_mate");
  });

  it("no label when no line wins material or mates", () => {
    const ev = tacticEvidence({
      fenBefore: "4k3/pp3ppp/8/8/8/8/PP3PPP/4K3 w - - 0 1",
      played: "e1d1",
      color: "white",
      bestLine: ["e1e2", "e8e7"],
      bestScore: { cp: 60 },
      refutation: ["e8d7", "d1e2"],
      afterScore: { cp: -60 },
    });
    expect(ev).toBeUndefined();
  });

  it("does not call a fair trade a hanging piece", () => {
    // White takes a defended knight with the bishop; Black recaptures: material is level.
    const ev = tacticEvidence({
      fenBefore: "4k3/ppp2ppp/2n5/8/8/5B2/PPP2PPP/4K3 w - - 0 1",
      played: "f3c6",
      color: "white",
      bestLine: ["a2a3", "a7a6"],
      bestScore: { cp: 0 },
      refutation: ["b7c6", "a2a3"],
      afterScore: { cp: -100 },
    });
    expect(ev).toBeUndefined();
  });

  it("hanging piece: a defended queen moved into a pawn capture is still a hanging piece", () => {
    // White plays Qd5 (defended by Rd1) where Black's c6 pawn takes it at once.
    const ev = tacticEvidence({
      fenBefore: "6k1/pp3ppp/2p5/8/3Q4/8/PPP2PPP/3R2K1 w - - 0 1",
      played: "d4d5",
      color: "white",
      bestLine: ["a2a3", "a7a6"],
      bestScore: { cp: 0 },
      refutation: ["c6d5", "d1d5", "a7a6"],
      afterScore: { cp: -800 },
    });
    expect(ev?.tag).toBe("hanging_piece");
    expect(ev?.material).toBe(8);
  });
});

describe("tactic evidence, cases from the blind review", () => {
  it("a pawn won by force is tactics", () => {
    // Black's e5 pawn is attacked by knight and rook, defended by the bishop: Nxe5 Bxe5 Rxe5+ wins it.
    const ev = tacticEvidence({
      fenBefore: "4k3/ppp2ppp/3b4/4p3/8/5N2/PPP2PPP/4RK2 w - - 0 1",
      played: "a2a3",
      color: "white",
      bestLine: ["f3e5", "d6e5", "e1e5"],
      bestScore: { cp: 120 },
      refutation: ["f7f6", "b2b3"],
      afterScore: { cp: 0 },
    });
    expect(ev).toBeDefined();
  });

  it("a hanging piece counts even when the best line also loses material later", () => {
    const ev = tacticEvidence({
      fenBefore: "3q2k1/ppp2ppp/8/8/8/2N5/PPP2PPP/6K1 w - - 0 1",
      played: "c3d5",
      color: "white",
      // Contrived best line that also drops a piece after the horizon starts.
      bestLine: ["c3e4", "d8d1", "g1f2", "d1c2", "e4d2", "c2d2"],
      bestScore: { cp: -50 },
      refutation: ["d8d5", "a2a3"],
      afterScore: { cp: -400 },
    });
    expect(ev?.tag).toBe("hanging_piece");
  });
});

describe("helpers", () => {
  it("does not read the balance in the middle of an exchange cut by the horizon", () => {
    // Queen trade on d3 starts at ply 2 with a horizon of 2: the recapture must be counted.
    const fen = "3qk3/8/8/8/8/3Q4/8/3RK3 b - - 0 1";
    const r = settledBalance(fen, ["d8d3", "d1d3"], "white", 1);
    expect(r.balance).toBe(5);
  });

  it("settled balance waits for the exchange to end", () => {
    // 1.Nxd5 Qxd5: balance after the sequence, not in the middle.
    const r = settledBalance("3q2k1/ppp2ppp/8/3p4/8/2N5/PPP2PPP/6K1 w - - 0 1", ["c3d5", "d8d5", "a2a3"], "white");
    // Start: White N + 6 pawns (9) vs Black Q + 7 pawns (16) = -7. After Nxd5 Qxd5: -9.
    expect(r.balance).toBe(-9);
    expect(r.plies).toBe(3);
  });

  it("finds a knight fork and rejects a fork on a square where the knight is lost", () => {
    expect(findFork("4k3/pp3ppp/8/8/1n6/7P/PP3PP1/R3K3 b - - 0 1", ["b4c2"], "black")).toBe(true);
    // Same fork, but the queen on d1 guards c2: the knight is lost there.
    expect(findFork("4k3/pp3ppp/8/8/1n6/7P/PP3PP1/R2QK3 b - - 0 1", ["b4c2"], "black")).toBe(false);
  });

  it("back-rank mate requires the king boxed by its own pieces", () => {
    expect(isBackRankMate("6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1", ["d1d8"])).toBe(true);
    expect(isBackRankMate("6k1/5p1p/6p1/8/8/8/5PPP/3R2K1 w - - 0 1", ["d1d8"])).toBe(false);
  });
});

describe("material given up by choice", () => {
  const cases: [string, string, string, number][] = [
    ["a queen offered for a mate (Légal)", "rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5", "f3e5", 5],
    ["the same bishop answered with a quiet move", "rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5", "h2h3", 0],
    ["a rook for a defended pawn", "3k4/8/2p5/3p4/8/3R4/8/4K3 w - - 0 1", "d3d5", 4],
    ["a free piece", "4k3/8/8/3r4/8/8/8/3RK3 w - - 0 1", "d1d5", 0],
    ["a trade of rooks", "4k3/8/2p5/3r4/8/8/8/3RK3 w - - 0 1", "d1d5", 0],
    ["a knight left where a pawn takes it", "4k3/8/8/8/1p6/N7/8/4K3 w - - 0 1", "e1e2", 3],
    ["the knight moved away", "4k3/8/8/8/1p6/N7/8/4K3 w - - 0 1", "a3c4", 0],
    ["a rook left to a knight, from a real game", "r3r1k1/5p2/4b2p/Pq1pp3/7Q/1Bn1P2P/P1P3PK/3R1R2 w - - 0 31", "f1f6", 4],
  ];
  it.each(cases)("%s", (_, fen, uci, pawns) => expect(sacrificeOf(fen, uci)).toBe(pawns));

  it("does not count a piece that was lost whatever was played", () => {
    // The bishop takes the knight in the corner; the pawn or the rook take it on its two squares.
    const cornered = "2r3k1/6b1/8/8/p7/8/8/N5K1 w - - 0 1";
    for (const uci of ["g1f1", "a1b3", "a1c2"]) expect(sacrificeOf(cornered, uci)).toBe(0);
    // Without the rook it could have gone to c2: now staying gives it up.
    expect(sacrificeOf(cornered.replace("2r3k1", "6k1"), "g1f1")).toBe(3);
  });
});
