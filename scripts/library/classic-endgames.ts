// Hand-entered textbook endgame themes (facts about chess, no book's selection or prose).
// Each one is checked by the Lichess tablebase in select.ts and kept only if its verdict holds and
// few moves keep it (the same rule as the game endgames). `bands` lists where the theme belongs.
export interface ClassicEndgame {
  id: string;
  fen: string;
  theme: "opposition" | "key_squares" | "square" | "rook_vs_pawn" | "knight_vs_pawn";
  bands: string[];
}
const LOW = ["600-800", "800-1000", "1000-1200", "1200-1400"];
const MID = ["1000-1200", "1200-1400", "1400-1600"];
export const CLASSIC_ENDGAMES: ClassicEndgame[] = [
  // king and pawn against king: take the opposition so the king reaches a key square
  { id: "c:kpk-1", fen: "8/8/8/3k4/8/2K5/3P4/8 w - - 0 1", theme: "opposition", bands: LOW },
  { id: "c:kpk-2", fen: "8/8/8/2k5/8/1K6/2P5/8 w - - 0 1", theme: "opposition", bands: LOW },
  // the defender keeps the distant opposition
  { id: "c:kpk-3", fen: "8/4k3/8/5K2/4P3/8/8/8 b - - 0 1", theme: "key_squares", bands: LOW },
  { id: "c:kpk-4", fen: "8/3k4/8/2K5/3P4/8/8/8 b - - 0 1", theme: "key_squares", bands: LOW },
  // the square of the pawn (the other king too far to help)
  { id: "c:sq-1", fen: "8/8/8/8/2P5/7k/8/7K b - - 0 1", theme: "square", bands: LOW },
  { id: "c:sq-2", fen: "8/8/6K1/1p6/8/8/8/7k w - - 0 1", theme: "square", bands: LOW },
  // rook against pawn: bring the king, or check first
  { id: "c:rp-1", fen: "8/8/8/8/8/1k6/1p6/4K2R w - - 0 1", theme: "rook_vs_pawn", bands: MID },
  { id: "c:rp-2", fen: "8/8/8/8/8/2k5/1p6/4K2R w - - 0 1", theme: "rook_vs_pawn", bands: MID },
  // knight against pawn: the knight reaches the queening square with tempo
  { id: "c:np-1", fen: "8/8/8/8/2k5/8/1p6/5NK1 w - - 0 1", theme: "knight_vs_pawn", bands: MID },
];
