// Hand-entered textbook endgame ideas (facts about chess, no book's selection or prose).
// Each one is checked by the Lichess tablebase in select.ts and kept only if its verdict holds,
// few moves keep it (`endgameAcceptCap`) and Maia does not call it too easy for the band. One that most
// players of the band miss stays: it is there to be learnt.
// Each position belongs to one band (`band`), so nobody meets it twice on the way up: king and pawn
// below 1400, rook, minor-piece and queen endings above, and two finer king-and-pawn ideas from 1800
// (research report, endgame column of the band table; supervisor's list of 2026-12-22).
// Maia's mass on the right moves at that band's Elo is in the comment.
// The positions after kpk-3 were found by probing small families of king placements against the
// tablebase and keeping the ones where exactly one move keeps the result.
export interface ClassicEndgame {
  id: string;
  fen: string;
  theme: "opposition" | "key_squares" | "advanced_key" | "rook_pawn" | "square" | "rook_vs_pawn" | "knight_vs_pawn" | "vancura" | "wrong_bishop"
    | "mate_queen" | "mate_rook" | "mate_ladder" | "distant_opposition" | "philidor" | "queen_vs_pawn" | "lucena" | "queen_vs_pawn_draw" | "triangulation" | "shouldering";
  band: string;
}
/**
 * Themes whose point is the way, not the verdict: waiting or wandering also keeps the win (in Lucena 11 of 16
 * moves do), so right is the shortest win by the tablebase's distance to mate, or one move longer.
 */
export const isQuickestTheme = (theme: string) => theme === "lucena" || theme === "triangulation";
/** Judged by the distance to mate, not by the verdict; several per band, each a different task. */
export const isMateTheme = (theme: string) => theme.startsWith("mate_");
export const CLASSIC_ENDGAMES: ClassicEndgame[] = [
  // elementary mates, two to four moves from mate; picked from the full distance-to-mate tables of the three endings
  // (computed locally) among positions with at most six right first moves, half of them with Black to move
  { id: "c:mq-1", fen: "7k/8/8/5K2/Q7/8/8/8 w - - 0 1", theme: "mate_queen", band: "600-800" }, // mate in 2; 0.81
  { id: "c:mq-2", fen: "8/8/8/5q2/8/8/8/4k2K b - - 0 1", theme: "mate_queen", band: "600-800" }, // mate in 2; 0.63
  { id: "c:mq-3", fen: "6k1/8/8/6K1/8/3Q4/8/8 w - - 0 1", theme: "mate_queen", band: "600-800" }, // mate in 2; 0.49
  { id: "c:mr-1", fen: "8/8/7r/8/6k1/8/8/6K1 b - - 0 1", theme: "mate_rook", band: "600-800" }, // mate in 2; 0.61
  { id: "c:mr-2", fen: "7k/4K3/8/8/8/8/8/3R4 w - - 0 1", theme: "mate_rook", band: "600-800" }, // mate in 2; 0.48
  { id: "c:mr-3", fen: "8/8/8/8/8/8/3k2r1/1K6 b - - 0 1", theme: "mate_rook", band: "600-800" }, // mate in 3; 0.85
  { id: "c:ml-1", fen: "2k5/8/5R2/8/7R/8/8/6K1 w - - 0 1", theme: "mate_ladder", band: "600-800" }, // mate in 2; 0.89
  { id: "c:ml-2", fen: "8/1k2r3/8/r7/8/8/8/5K2 b - - 0 1", theme: "mate_ladder", band: "600-800" }, // mate in 2; 0.67
  { id: "c:ml-3", fen: "3k4/8/8/4R3/8/8/4K3/7R w - - 0 1", theme: "mate_ladder", band: "600-800" }, // mate in 2; 0.42
  { id: "c:mq-4", fen: "5k2/8/8/4K3/8/3Q4/8/8 w - - 0 1", theme: "mate_queen", band: "800-1000" }, // mate in 3; 0.65
  { id: "c:mq-5", fen: "5q2/8/8/2k5/8/8/8/3K4 b - - 0 1", theme: "mate_queen", band: "800-1000" }, // mate in 4; 0.50
  { id: "c:mq-6", fen: "3k4/7Q/7K/8/8/8/8/8 w - - 0 1", theme: "mate_queen", band: "800-1000" }, // mate in 4; 0.79
  { id: "c:mr-4", fen: "8/8/8/8/r3k3/8/8/7K b - - 0 1", theme: "mate_rook", band: "800-1000" }, // mate in 3; 0.81
  { id: "c:mr-5", fen: "5k2/4R3/8/4K3/8/8/8/8 w - - 0 1", theme: "mate_rook", band: "800-1000" }, // mate in 4; 0.42
  { id: "c:mr-6", fen: "8/8/8/8/7k/5r2/8/7K b - - 0 1", theme: "mate_rook", band: "800-1000" }, // mate in 3; 0.54
  { id: "c:ml-4", fen: "4k3/8/6R1/2R5/8/8/8/7K w - - 0 1", theme: "mate_ladder", band: "800-1000" }, // mate in 3; 0.72
  { id: "c:ml-5", fen: "k4r2/8/8/2r5/8/8/8/4K3 b - - 0 1", theme: "mate_ladder", band: "800-1000" }, // mate in 4; 0.41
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
  // the distant opposition: three squares between the kings, the attacker to move (Kd3; 0.78)
  { id: "c:do-1", fen: "8/3k4/8/8/8/8/2K2P2/8 w - - 0 1", theme: "distant_opposition", band: "1200-1400" },
  // Philidor: the rook stays on the defender's third rank until the pawn steps there (0.72)
  { id: "c:ph-1", fen: "3k4/R7/4r3/3KP3/8/8/8/8 b - - 0 1", theme: "philidor", band: "1400-1600" },
  // queen against a central pawn on the seventh: come closer with checks, the king arrives later (0.90)
  { id: "c:qp-1", fen: "3Q4/8/8/5K2/8/8/2kp4/8 w - - 0 1", theme: "queen_vs_pawn", band: "1400-1600" },
  // Lucena: the rook to its fourth rank, then the bridge (Rf4; 0.13)
  { id: "c:lu-1", fen: "3K4/3P2k1/8/8/8/8/2r5/5R2 w - - 0 1", theme: "lucena", band: "1600-1800" },
  // the bishop pawn holds against the queen: into the corner, taking the pawn is stalemate (Ka1; 0.09)
  { id: "c:qd-1", fen: "8/8/8/3K4/8/1Q6/2p5/1k6 b - - 0 1", theme: "queen_vs_pawn_draw", band: "1600-1800" },
  // triangulation: give the move back to the defender (Kc4 or Kd4; 0.03)
  { id: "c:tr-1", fen: "2k5/8/p1P5/P2K4/8/8/8/8 w - - 0 1", theme: "triangulation", band: "1800-2000" },
  // shouldering: of the three ways towards the pawn only one keeps the other king out (Kf5; 0.38)
  { id: "c:sh-1", fen: "8/1p6/6K1/8/8/7k/1P6/8 w - - 0 1", theme: "shouldering", band: "1800-2000" },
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
