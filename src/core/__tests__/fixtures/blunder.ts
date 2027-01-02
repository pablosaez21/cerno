import type { AnalyzedGame } from "../../analyze";
import { parseGameMoves } from "../../game";
import type { GameRecord, PositionEval } from "../../types";

/** An analysed game where the player (White) hangs a knight at `ply`: evals are 0 before it and -250 after. */
export function blunderGame(id: string, moves: string, { ply = 5, best = ["d2d4"], refutation = ["d8d5", "e2e4"], ...o }: Partial<GameRecord> & { ply?: number; best?: string[]; refutation?: string[] } = {}): AnalyzedGame {
  const game: GameRecord = {
    id, source: "chesscom", pgn: `[White "alice"]\n[Black "bob"]\n[Result "0-1"]\n\n${moves} 0-1`,
    white: { name: "alice", rating: 1450 }, black: { name: "bob", rating: 1460 }, playerColor: "white", result: "loss", termination: "resignation", timeClass: "blitz", ...o,
  };
  const parsed = parseGameMoves(game);
  const ev = (cp: number, pv: string[] = []): PositionEval => ({ lines: [{ score: { cp }, pv, depth: 10 }], score: { cp }, nodes: 1 });
  return {
    game, parsed, evals: [parsed.startFen, ...parsed.plies.map((p) => p.fenAfter)].map((_, i) => (i < ply ? ev(0, ["a2a3"]) : ev(-250))),
    deep: { [ply]: { before: { lines: [{ score: { cp: 0 }, pv: best, depth: 18 }, { score: { cp: -20 }, pv: ["a2a3"], depth: 18 }], score: { cp: 0 }, nodes: 1 }, after: ev(-250, refutation) } },
  };
}
