// Hand-entered textbook endgame ideas (facts about chess, no book's selection or prose).
// Each one is checked by the Lichess tablebase in select.ts and kept only if its verdict holds,
// few moves keep it (`endgameAcceptCap`) and Maia puts it inside the band's difficulty window.
// A band takes at most one position per idea (`theme`): a second entry of the same idea is only a
// fallback for bands where the first falls outside the window. `bands` lists where the idea belongs
// (research report, endgame column of the band table).
// The positions after kpk-3 were found by probing small families of king placements against the
// tablebase and keeping the ones where exactly one move keeps the result.
export interface ClassicEndgame {
  id: string;
  fen: string;
  theme: "opposition" | "key_squares" | "advanced_key" | "rook_pawn" | "square" | "rook_vs_pawn" | "knight_vs_pawn";
  bands: string[];
}
const B = (...ids: string[]) => ids;
export const CLASSIC_ENDGAMES: ClassicEndgame[] = [
  // king and pawn against king: take the opposition so the king reaches a key square (Kd3)
  { id: "c:kpk-1", fen: "8/8/8/3k4/8/2K5/3P4/8 w - - 0 1", theme: "opposition", bands: B("800-1000", "1000-1200", "1200-1400") },
  // the defender keeps the distant opposition (Kf7)
  { id: "c:kpk-3", fen: "8/4k3/8/5K2/4P3/8/8/8 b - - 0 1", theme: "key_squares", bands: B("1000-1200", "1200-1400", "1400-1600") },
  // a pawn on the fifth rank: the king goes round to a key square in front of it (Kf5; fallback Kf6)
  { id: "c:kpk-5", fen: "8/2k5/8/4P3/4K3/8/8/8 w - - 0 1", theme: "advanced_key", bands: B("1000-1200", "1200-1400", "1400-1600") },
  { id: "c:kpk-6", fen: "4k3/8/8/4P1K1/8/8/8/8 w - - 0 1", theme: "advanced_key", bands: B("1000-1200", "1200-1400", "1400-1600") },
  // the rook pawn: the attacking king must shut the defender out of the corner (Kc6)
  { id: "c:kpk-7", fen: "8/4k3/8/3K4/P7/8/8/8 w - - 0 1", theme: "rook_pawn", bands: B("1000-1200", "1200-1400", "1400-1600") },
  // the square of the pawn (the other king too far to help)
  { id: "c:sq-1", fen: "8/8/8/8/2P5/7k/8/7K b - - 0 1", theme: "square", bands: B("600-800", "800-1000", "1000-1200") },
  { id: "c:sq-2", fen: "8/8/6K1/1p6/8/8/8/7k w - - 0 1", theme: "square", bands: B("600-800", "800-1000", "1000-1200") },
  // rook against pawn: bring the king, or check first
  { id: "c:rp-1", fen: "8/8/8/8/8/1k6/1p6/4K2R w - - 0 1", theme: "rook_vs_pawn", bands: B("1200-1400", "1400-1600", "1600-1800") },
  { id: "c:rp-2", fen: "8/8/8/8/8/2k5/1p6/4K2R w - - 0 1", theme: "rook_vs_pawn", bands: B("1200-1400", "1400-1600", "1600-1800") },
  // knight against pawn: the knight reaches the queening square with a check (Nd3+)
  { id: "c:np-2", fen: "8/8/8/8/1k3N2/6K1/1p6/8 w - - 0 1", theme: "knight_vs_pawn", bands: B("1200-1400", "1400-1600", "1600-1800") },
  { id: "c:np-1", fen: "8/8/8/8/2k5/8/1p6/5NK1 w - - 0 1", theme: "knight_vs_pawn", bands: B("1200-1400", "1400-1600", "1600-1800") },
];
