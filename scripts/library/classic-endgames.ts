// Hand-entered textbook endgame ideas (facts about chess, no book's selection or prose).
// Each one is checked by the Lichess tablebase in select.ts and kept only if its verdict holds,
// few moves keep it (`endgameAcceptCap`) and Maia puts it inside the band's difficulty window.
// Each position belongs to one band (`band`), so nobody meets it twice on the way up: king and pawn
// below 1400, rook and minor-piece endings above (research report, endgame column of the band table).
// Maia's mass on the right moves at that band's Elo is in the comment.
// The positions after kpk-3 were found by probing small families of king placements against the
// tablebase and keeping the ones where exactly one move keeps the result.
export interface ClassicEndgame {
  id: string;
  fen: string;
  theme: "opposition" | "key_squares" | "advanced_key" | "rook_pawn" | "square" | "rook_vs_pawn" | "knight_vs_pawn" | "vancura" | "wrong_bishop";
  band: string;
}
export const CLASSIC_ENDGAMES: ClassicEndgame[] = [
  // the square of the pawn, the other king too far to help (0.75, 0.76)
  { id: "c:sq-1", fen: "8/8/8/8/2P5/7k/8/7K b - - 0 1", theme: "square", band: "600-800" },
  { id: "c:sq-2", fen: "8/8/6K1/1p6/8/8/8/7k w - - 0 1", theme: "square", band: "800-1000" },
  // king and pawn against king: take the opposition so the king reaches a key square (Kd3; 0.37)
  { id: "c:kpk-1", fen: "8/8/8/3k4/8/2K5/3P4/8 w - - 0 1", theme: "opposition", band: "800-1000" },
  // the defender keeps the distant opposition (Kf7; 0.47)
  { id: "c:kpk-3", fen: "8/4k3/8/5K2/4P3/8/8/8 b - - 0 1", theme: "key_squares", band: "1000-1200" },
  // a pawn on the fifth rank: the king goes round to a key square in front of it (Kf5, 0.62; Kf6, 0.80)
  { id: "c:kpk-5", fen: "8/2k5/8/4P3/4K3/8/8/8 w - - 0 1", theme: "advanced_key", band: "1000-1200" },
  { id: "c:kpk-6", fen: "4k3/8/8/4P1K1/8/8/8/8 w - - 0 1", theme: "advanced_key", band: "1200-1400" },
  // the rook pawn: the attacking king must shut the defender out of the corner (Kc6; 0.82)
  { id: "c:kpk-7", fen: "8/4k3/8/3K4/P7/8/8/8 w - - 0 1", theme: "rook_pawn", band: "1200-1400" },
  // knight against pawn: the knight reaches the queening square with a check (Nd3+; 0.81)
  { id: "c:np-2", fen: "8/8/8/8/1k3N2/6K1/1p6/8 w - - 0 1", theme: "knight_vs_pawn", band: "1200-1400" },
  // rook against pawn: bring the king first (Kd2; 0.59)
  { id: "c:rp-1", fen: "8/8/8/8/8/1k6/1p6/4K2R w - - 0 1", theme: "rook_vs_pawn", band: "1400-1600" },
  // rook and rook pawn: check from the side as soon as the king comes near (Rf5+; 0.55, 0.42, 0.54)
  { id: "c:vc-1", fen: "R7/6k1/P4r2/1K6/8/8/8/8 b - - 0 1", theme: "vancura", band: "1400-1600" },
  { id: "c:vc-2", fen: "R7/7k/P4r2/1K6/8/8/8/8 b - - 0 1", theme: "vancura", band: "1600-1800" },
  { id: "c:vc-3", fen: "R7/P5k1/5r2/1K6/8/8/8/8 b - - 0 1", theme: "vancura", band: "1800-2000" },
  // rook pawn with the bishop of the wrong colour: the king reaches the corner (0.59, 0.32)
  { id: "c:wb-1", fen: "8/3k4/8/P7/2K5/4B3/8/8 b - - 0 1", theme: "wrong_bishop", band: "1600-1800" },
  { id: "c:wb-2", fen: "8/8/3k4/P7/1K6/4B3/8/8 b - - 0 1", theme: "wrong_bishop", band: "1800-2000" },
];
