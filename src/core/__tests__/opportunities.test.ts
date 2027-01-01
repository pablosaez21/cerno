import { describe, expect, it } from "vitest";
import type { AnalyzedGame } from "../analyze";
import { parseGameMoves } from "../game";
import { detectOpportunity, skillEvidence } from "../opportunities";
import { finishDecision, PEER_ELO_DELTAS } from "../peers";
import type { GameRecord, PositionEval, Score } from "../types";

function evaluation(line: string, score: Score = { cp: 0 }): PositionEval {
  return { score, lines: [{ score, pv: line.split(" "), depth: 16 }], nodes: 60_000 };
}

function situation(fen: string, engineBest: string, other: string) {
  return { fen, phase: "middlegame" as const, engineBest, moves: [engineBest, other], inSet: [true, true], loss: [0, 3] };
}

describe("pre-move opportunities", () => {
  it("requires a complete mate for the mover, regardless of phase", () => {
    const d = situation("r3rk2/4Np2/5Qp1/1p6/p1q1P2P/P7/1PP2P2/1K1R2R1 w - - 3 29", "e7g6", "d1d2");
    const line = "e7g6 f8g8 f6h8";
    expect(detectOpportunity({ ...d, phase: "endgame" }, evaluation(line, { mate: 2 }))).toEqual({ skill: "tactics", theme: "mate" });
    expect(detectOpportunity(d, evaluation(line, { mate: -2 }))).toBeUndefined();
    expect(detectOpportunity(d, evaluation("e7g6 f8g8", { mate: 2 }))).toBeUndefined();
    expect(detectOpportunity(d, evaluation("e7g6", { mate: 1 }))).toBeUndefined();
  });

  it("requires a material gain and a concrete pattern, excluding recaptures and broken lines", () => {
    const fork = situation("r2q1rk1/pp3pp1/2p1p2p/4Pb2/2PP4/P2B4/5PPP/R2QK2R b KQ - 1 14", "d8d4", "f5d3");
    expect(detectOpportunity(fork, evaluation("d8d4 d3f5 d4e5 e1f1 e6f5 g2g3 e5e4 f1g1 b7b6 h2h3"))).toEqual({ skill: "tactics", theme: "fork" });
    const loose = situation("r2r2k1/pp3pp1/2p2n2/1q6/3pP2Q/5N1P/PPP2P2/2KR2R1 w - - 0 22", "h4f6", "f3d4");
    const line = evaluation("h4f6 g7g6 f3h4 d8d6 f6d6 b5h5 d6f6 h5h6 c1b1 a7a6");
    expect(detectOpportunity(loose, line)).toEqual({ skill: "tactics", theme: "free_piece" });
    expect(detectOpportunity(loose, line, "f6")).toBeUndefined();
    expect(detectOpportunity(loose, evaluation("h4f6"))).toBeUndefined();
    expect(detectOpportunity(loose, evaluation("h4f6 g7g6 f3h4 d8d6 f6d6 b5h5 d6f6 h5h6 c1b1 a7a3"))).toBeUndefined();
  });

  it("requires a positive positional theme and two viable quiet options in the middlegame", () => {
    const d = situation("3qk2r/1p2bppp/pnr1p3/7b/1P1P4/PQN2P2/4N1PP/R1B2RK1 b k - 2 15", "h5g6", "e8g8");
    const line = evaluation("h5g6 f1d1 b6d5 c1d2 g6d3 c3d5 d3c4 b3b2 e6d5 e2g3");
    expect(detectOpportunity(d, line)).toEqual({ skill: "strategy", theme: "worst_piece" });
    expect(detectOpportunity({ ...d, phase: "opening" }, line)).toBeUndefined();
    expect(detectOpportunity({ ...d, phase: "endgame" }, line)).toBeUndefined();
    expect(detectOpportunity({ ...d, inSet: [true, false] }, line)).toBeUndefined();
    expect(detectOpportunity({ ...d, loss: [0, 5] }, line)).toBeUndefined();
    expect(detectOpportunity({ ...d, loss: [5, 0] }, line)).toBeUndefined();
  });

  it("does not infer strategy from a quiet engine choice, a played blunder or an only move", () => {
    const d = situation("rn1qkbnr/pp3ppp/2p1p3/3p1b2/3P1B2/2N2N2/PPP1PPPP/R2QKB1R w KQkq - 0 5", "e2e3", "f3h4");
    expect(detectOpportunity(d, evaluation("e2e3 g8f6 f1d3 f5d3 d1d3 b8d7 e1g1 f8e7 h2h3 e8g8"))).toBeUndefined();
    const forced = situation("2r2r2/ppqb1pkp/2nbp3/8/4P1Q1/3BB3/PPP3P1/R4R1K b - - 1 19", "g7h8", "g7h8");
    expect(detectOpportunity(forced, evaluation("g7h8 e4e5 c6e5 e3d4 f7f5 g4g5 f8f7 a1e1 c8g8 g5f4"))).toBeUndefined();
  });
});

// White can mate, misses it and allows mate. Without Ng5, Qxh7+ needs a second move.
function matingGame(knight: boolean) {
  const fen = "2r3rk/pp3p1p/1b1p1PpQ/2qNp" + (knight ? "1N1" : "3") + "/4P1P1/2B2R2/PP5P/7K w - - 5 28";
  const game: GameRecord = {
    id: "g1", source: "pgn", pgn: `[SetUp "1"]\n[FEN "${fen}"]\n\n28. Rh3 Qg1# 0-1`,
    white: { name: "W" }, black: { name: "B" }, playerColor: "black", timeClass: "blitz", result: "win", termination: "checkmate",
  };
  const parsed = parseGameMoves(game);
  const evals = [knight ? evaluation("h6h7", { mate: 1 }) : evaluation("h6h7 h8h7 f3h3", { mate: 2 }), evaluation("c5g1", { mate: -1 })];
  const analyzed: AnalyzedGame = { game, parsed, evals, deep: {} };
  const decisions = parsed.plies.map((p, i) => {
    const engineBest = evals[i].lines[0].pv[0];
    return finishDecision({
      gameId: game.id, ply: p.ply, mover: i ? "player" : "opponent", color: p.color, moveNumber: 28,
      phase: "middlegame", inScope: true, elo: 1600, eloOpp: 1600, fen: p.fenBefore, played: p.uci,
      engineBest, moves: [engineBest, i ? "c5c6" : "f3h3"], inSet: [true, true],
      p: PEER_ELO_DELTAS.map(() => [0.6, 0.4]), mass: PEER_ELO_DELTAS.map(() => 1), win: [100, 0], winPosition: 100,
    });
  });
  return { analyzed, decisions };
}

describe("same-game skill evidence", () => {
  it("matches the two sides independently of who erred and keeps navigable pre-move references", () => {
    const { analyzed, decisions } = matingGame(true);
    const { tactics, strategy } = skillEvidence([analyzed], decisions);
    expect(tactics.positions).toMatchObject([{ ply: 1, mover: "opponent", error: true }, { ply: 2, mover: "player", error: false }]);
    expect(tactics.pairs).toEqual([[1, 0]]);
    expect(strategy.positions).toEqual([]);
    const flipped = decisions.map(d => ({ ...d, playedLoss: 100 - d.playedLoss }));
    expect(skillEvidence([analyzed], flipped).tactics.pairs).toEqual([[1, 0]]);
  });

  it("requires scope, matching game, phase, quality count and mate distance", () => {
    const { analyzed, decisions: [a, b] } = matingGame(true);
    expect(skillEvidence([analyzed], [a, { ...b, inScope: false }]).tactics.positions).toHaveLength(1);
    expect(skillEvidence([analyzed], [a, { ...b, fen: a.fen }]).tactics.positions).toHaveLength(1);
    expect(skillEvidence([analyzed], [a, { ...b, phase: "opening" }]).tactics.pairs).toEqual([]);
    expect(skillEvidence([analyzed], [a, { ...b, loss: [0, 1] }]).tactics.pairs).toEqual([]);
    const other = { ...analyzed, game: { ...analyzed.game, id: "g2" } };
    expect(skillEvidence([analyzed, other], [a, { ...b, gameId: "g2" }]).tactics.pairs).toEqual([]);
    const longer = matingGame(false);
    const evidence = skillEvidence([longer.analyzed], longer.decisions).tactics;
    expect(evidence.positions).toHaveLength(2);
    expect(evidence.pairs).toEqual([]);
  });
});
