import { positionFromFen, toStdUci } from "../chess";

/** Every legal move of a position (UCI), with the four promotions. */
export function legalMoves(fen: string): string[] {
  const pos = positionFromFen(fen);
  const out: string[] = [];
  for (const [from, ds] of pos.allDests()) for (const to of ds) {
    const promo = pos.board.get(from)?.role === "pawn" && (to >> 3 === 7 || to >> 3 === 0);
    for (const p of promo ? (["queen", "knight", "rook", "bishop"] as const) : [undefined]) out.push(toStdUci(pos, { from, to, promotion: p }));
  }
  return out;
}
