import { describe, expect, it } from "vitest";
import { parseGameMoves } from "../game";
import { divide, endgameStart, endgameType, openingOf, phasesOf } from "../phase";

const pgn = (moves: string) => `[Event "t"]\n[Result "*"]\n\n${moves} *`;

describe("opening detection", () => {
  it("names the deepest known position and counts book plies", () => {
    const { plies } = parseGameMoves({ pgn: pgn("1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. h4") });
    const o = openingOf(plies);
    expect(o.name).toMatch(/^Ruy Lopez/);
    expect(o.family).toBe("Ruy Lopez");
    expect(o.eco).toMatch(/^C/);
    expect(o.bookPlies).toBe(6);
  });

  it("returns no name when the first move is unknown", () => {
    const { plies } = parseGameMoves({ pgn: pgn("1. e4 e5") });
    expect(openingOf(plies).bookPlies).toBe(2);
  });
});

describe("endgame detection (Lichess Divider)", () => {
  it("does not mark the start position as endgame", () => {
    expect(endgameStart(["rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"])).toBeUndefined();
  });

  it("starts the endgame at 6 or fewer major and minor pieces", () => {
    const fens = [
      "r3k2r/ppp2ppp/2n1bn2/8/8/2N1BN2/PPP2PPP/R3K2R w KQkq - 0 12", // 10 pieces -> middlegame
      "r3k2r/ppp2ppp/4b3/8/8/4B3/PPP2PPP/R3K2R w KQkq - 0 13", // 6 pieces -> endgame
    ];
    expect(endgameStart(fens)).toBe(1);
  });

  it("classifies endgame types by material", () => {
    expect(endgameType("8/5k2/8/3p4/3P4/8/5K2/8 w - - 0 1")).toBe("pawn");
    expect(endgameType("8/5k2/8/3p4/3P4/8/r4K2/R7 w - - 0 1")).toBe("rook");
    expect(endgameType("8/5k2/2n5/3p4/3P4/2B5/5K2/8 w - - 0 1")).toBe("minor");
    expect(endgameType("8/5k2/2n5/3p4/3P4/8/r4K2/R7 w - - 0 1")).toBe("rook_minor");
    expect(endgameType("8/5k2/8/3p4/3P4/8/q4K2/Q7 w - - 0 1")).toBe("queen");
  });

  it("uses the mixedness trigger immediately after 5...a5 (141 to 151)", () => {
    const { startFen, plies } = parseGameMoves({ pgn: pgn("1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. h4 h5 5. a4 a5 6. b3 b6 7. c3 Rb8 8. d3 Ra8 9. g3 g6 10. Ke2 Ke7 11. Ke1 Ke8") });
    const phases = phasesOf(startFen, plies);
    expect(phases).toEqual([...Array(10).fill("opening"), ...Array(12).fill("middlegame")]);
  });
});

describe("position-based boundaries", () => {
  it("starts the middle phase after development, before move ten, even on a known line", () => {
    const { startFen, plies } = parseGameMoves({ pgn: pgn("1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. Nc3 Nf6 5. d3 d6 6. Bg5 Be6 7. Qd2 Qd7") });
    expect(phasesOf(startFen, plies)).toEqual([...Array(13).fill("opening"), "middlegame"]);
  });

  it("does not expire an undeveloped opening at a fixed ply", () => {
    const { startFen, plies } = parseGameMoves({ pgn: pgn("1. h3 h6 2. a3 a6 3. Nf3 Nf6 4. Ng1 Ng8 5. b3 b6 6. g3 g6 7. Nc3 Nc6 8. Nb1 Nb8 9. e3 e6 10. Ne2 Ne7 11. Ng1 Ng8") });
    expect(phasesOf(startFen, plies)).toEqual(Array(22).fill("opening"));
  });

  it("keeps transitions permanent, including a direct start in a final", () => {
    const start = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    const middle = "r3k2r/ppp2ppp/2n1bn2/8/8/2N1BN2/PPP2PPP/R3K2R w KQkq - 0 12";
    const end = "r3k2r/ppp2ppp/4b3/8/8/4B3/PPP2PPP/R3K2R w KQkq - 0 13";
    expect(divide([start, middle, start, end, middle])).toEqual({ middle: 1, end: 3 });
    expect(divide([end, middle])).toEqual({ middle: undefined, end: 0 });
  });
});
