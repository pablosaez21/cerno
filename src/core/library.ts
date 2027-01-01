// The fixed exercise library: a few positions per Elo band and category, chosen and
// verified offline (scripts/library/), served as static JSON (public/folio/library/).
// This module holds the bands, the item format, the answer check and the computed
// motif rules. No browser APIs: it runs in the build scripts, in tests and in the page.
import { Chess } from "chessops/chess";
import { makeSquare, parseSquare } from "chessops/util";
import { SquareSet } from "chessops/squareSet";
import { attacks, pawnAttacks } from "chessops/attacks";
import type { Role, Square } from "chessops/types";
import { fenOf, materialBalance, playLine, positionFromFen } from "./chess";
import { settledBalance } from "./tactics";

/** Band edges are Chess.com rapid ratings (Pablo, 2026-12-20). */
export interface Band {
  id: string;
  lo: number;
  hi: number;
  /** Regime from the research report: 1 one move, 2 two and three moves, 3 time starts to help, 4 defence, conversion and quiet moves. */
  regime: 1 | 2 | 3 | 4;
  /** The fifth category: safe opening up to 1200, strategy from 1200. */
  fifth: "opening" | "strategy";
}

export const LIBRARY_BANDS: Band[] = [
  { id: "600-800", lo: 600, hi: 800, regime: 1, fifth: "opening" },
  { id: "800-1000", lo: 800, hi: 1000, regime: 2, fifth: "opening" },
  { id: "1000-1200", lo: 1000, hi: 1200, regime: 2, fifth: "opening" },
  { id: "1200-1400", lo: 1200, hi: 1400, regime: 3, fifth: "strategy" },
  { id: "1400-1600", lo: 1400, hi: 1600, regime: 3, fifth: "strategy" },
  { id: "1600-1800", lo: 1600, hi: 1800, regime: 4, fifth: "strategy" },
  { id: "1800-2000", lo: 1800, hi: 2000, regime: 4, fifth: "strategy" },
];

export function bandById(id: string): Band {
  const b = LIBRARY_BANDS.find((x) => x.id === id);
  if (!b) throw new Error(`unknown band ${id}`);
  return b;
}

/** The band a Chess.com rapid rating falls in (edges belong to the upper band); clipped to the ends. */
export function bandFor(chesscomRapid: number): Band {
  for (const b of LIBRARY_BANDS) if (chesscomRapid < b.hi) return b;
  return LIBRARY_BANDS[LIBRARY_BANDS.length - 1];
}

/**
 * Chess.com rapid -> Lichess rapid. ChessGoals rating comparison (July 2026, ~20,000
 * self-selected profiles): the pairs below; half the players fall outside about ±90 to ±115
 * of them. Linear between pairs; below 815 the first segment is extrapolated (no data there).
 * Used only to pick which Lichess games feed a band, never to label a user.
 */
export const CHESSCOM_RAPID_TO_LICHESS_RAPID: [number, number][] = [
  [815, 1290],
  [995, 1425],
  [1255, 1615],
  [1420, 1740],
  [1580, 1850],
  [1730, 1960],
  [1995, 2165],
];

export function lichessRapidFor(chesscomRapid: number): number {
  const t = CHESSCOM_RAPID_TO_LICHESS_RAPID;
  let i = 0;
  while (i < t.length - 2 && chesscomRapid > t[i + 1][0]) i++;
  const [x0, y0] = t[i], [x1, y1] = t[i + 1];
  return Math.round(y0 + ((chesscomRapid - x0) * (y1 - y0)) / (x1 - x0));
}

/** Lichess rapid window whose games feed a band: both players inside it. */
export function lichessWindow(b: Band): [number, number] {
  return [lichessRapidFor(b.lo), lichessRapidFor(b.hi)];
}

/**
 * Hypothesis H1 (declared, to be calibrated): the Lichess puzzle ratings that feed a band's
 * attack set run from 300 below the Lichess rapid rating of the band's lower edge to 50 above
 * its upper edge. Why: by Glicko a puzzle about 250-310 points below a rating is solved 80-85%
 * of the time, and the target success here is 70-80% (research report, "Lo que hay que calcular").
 * There is no published conversion from Chess.com rapid to Lichess puzzle rating; Maia's
 * difficulty measure (pRight at the band's Elo) is what keeps or drops each puzzle in the end.
 */
export const PUZZLE_WINDOW_BELOW = 300;
export const PUZZLE_WINDOW_ABOVE = 50;
export function puzzleWindow(b: Band): [number, number] {
  const [lo, hi] = lichessWindow(b);
  return [lo - PUZZLE_WINDOW_BELOW, hi + PUZZLE_WINDOW_ABOVE];
}

/**
 * A puzzle belongs to one band only: the one whose puzzle window has its middle nearest to the
 * puzzle's rating (the lower one on a tie). The windows are 500 points wide and overlap by two
 * thirds, so without this rule neighbouring bands shared up to 9 of their 40 puzzles and a player
 * moving up met them again. Positions from games need no rule beyond the edge: the game windows
 * touch without overlapping, and a game on the edge belongs to the upper band.
 */
export function bandForPuzzle(rating: number): Band {
  const middle = (b: Band) => { const [lo, hi] = puzzleWindow(b); return (lo + hi) / 2; };
  return LIBRARY_BANDS.reduce((a, b) => (Math.abs(middle(b) - rating) < Math.abs(middle(a) - rating) ? b : a));
}
export function bandForGame(elo: number, eloOppo: number): Band {
  const mean = (elo + eloOppo) / 2;
  return LIBRARY_BANDS.find((b) => mean < lichessWindow(b)[1]) ?? LIBRARY_BANDS[LIBRARY_BANDS.length - 1];
}

/**
 * Maia-3's Elo for a band's difficulty measure: the Lichess rapid rating of the band's centre,
 * rounded to 50. Maia-3 models Lichess blitz players; for this range Cerno's measured
 * Chess.com->Lichess offset (+360, level.ts) gives the same number within 20 points.
 */
export function maiaEloFor(b: Band): number {
  return Math.round(lichessRapidFor((b.lo + b.hi) / 2) / 50) * 50;
}

/**
 * A move is accepted when its win % is within this many points of the best move's: below
 * Lichess's inaccuracy threshold (5), the same line Cerno uses for a "good" candidate.
 */
export const ACCEPT_TOLERANCE = 5;

export const LIBRARY_CATEGORIES = ["attack", "defense", "endgame", "mixed", "strategy", "opening"] as const;
export type LibraryCategory = (typeof LIBRARY_CATEGORIES)[number];

/** "No clue" (mixed) starts at Chess.com rapid 1000 (research report: introduced in 1000-1200). */
export const MIXED_FROM = 1000;

export function categoriesFor(b: Band): LibraryCategory[] {
  return b.lo >= MIXED_FROM ? ["attack", "defense", "endgame", "mixed", b.fifth] : ["attack", "defense", "endgame", b.fifth];
}

/**
 * Regimes 1 and 2 (bands below 1200): the theme is shown before answering and a series is
 * meant to be repeated until it is mastered: at least `share` of its positions right at the first
 * move within `seconds` (research report: Heisman's criterion, 85% in 10-15 s; an opinion, not a finding).
 */
export const MASTERY = { share: 0.85, seconds: 15 } as const;
export const showsTheme = (b: Band) => b.hi <= 1200;

/**
 * How a move is judged.
 * - "line": a forced line; every move of the solver must be the line's move (or, for the last
 *   move, any move that mates). Opponent replies are played automatically.
 * - "accept": one move; any move in `accept` is right (each within the declared tolerance of the best).
 * - "choice": pick one of `options` (letters on the board); `answer` is right.
 */
export type LibraryFormat = "line" | "accept" | "choice";

/** Computed motif or theme of an item. Each has a rule in this file or in the build script; none comes from Lichess's voted themes. */
export type LibraryTag =
  | "mate" // the line ends in checkmate
  | "fork" // a piece attacks two pieces worth more than it, or undefended (tactics.ts rule)
  | "free_piece" // the first move captures a piece left undefended or worth more than the capturer
  | "back_rank_mate"
  | "promotion" // the line promotes a pawn
  | "material" // the line wins 2+ pawns of material by force, without a more specific tag
  | "threat" // defence: if the side to move passed, the opponent would win 2+ pawns or mate
  | "trap" // defence: no threat now, but the natural move loses
  | "nothing" // no tactic for either side: a sound quiet move is the answer
  | "weak_f7" // safe opening: the opponent's line after the natural move hits f7 (f2 for White) in its first four plies
  | "open_file" // strategy: the move puts a rook on an open or half-open file (what the move does, not why it is best)
  | "outpost" // strategy: a knight or bishop to a square in the opponent's half, defended by a pawn, that no enemy pawn can attack
  | "worst_piece" // strategy: the move gives the side's least mobile piece 3+ more squares
  | "hold" // endgame: the position is drawn with best play and most moves lose
  | "convert" // endgame: the position is won and few moves keep the win
  | "pawn_ending"
  | "rook_ending"
  | "minor_ending"
  | "queen_ending";

export interface LibraryItem {
  id: string;
  category: LibraryCategory;
  fen: string;
  format: LibraryFormat;
  /** "line": solver and replies alternate, starting with the solver. */
  line?: string[];
  /** "accept": every acceptable first move (UCI), best first. */
  accept?: string[];
  /** "choice": two or three moves (UCI); `answer` is the right one. */
  options?: string[];
  answer?: string;
  /** Line shown after answering (UCI, starts with the best move). */
  show: string[];
  tags: LibraryTag[];
  /** Win % for the side to move after each accepted / offered move (engine or tablebase), best first. */
  evals?: Record<string, number>;
  /** The move a band player actually played here (games only): the one to avoid. */
  played?: string;
  /** Where it comes from: a Lichess puzzle id or a Lichess game id + ply. */
  source:
    | { kind: "puzzle"; id: string; rating: number; game?: string }
    | { kind: "game"; id: string; ply: number; elo: number; eloOppo: number }
    | { kind: "classic"; theme: string };
  /** Difficulty evidence: Maia-3's probability that Lichess blitz players at the band's Elo find a right first move (population, not the user). */
  maia?: { elo: number; pRight: number };
  /** For "line": product over the solver's moves. */
  maiaLine?: number;
  /** Endgames: the tablebase verdict before the move, for the side to move. */
  verdict?: "win" | "draw" | "loss";
  /** What the move played in the game allowed (engine line after it) and its computed tags. */
  refutation?: string[];
  refutationTags?: LibraryTag[];
  /** Legal moves in the position (to say "2 moves of 31 hold"). */
  legal?: number;
  /**
   * "accept" items from games: moves outside `accept` that lose less than `LOSS_THRESHOLD` win %
   * (not among the good ones, but they lose nothing much). Every other legal move loses at least
   * `LOSS_THRESHOLD`. Absent when that was not computed: then a wrong move is only "wrong".
   */
  near?: string[];
  /** Moves outside `accept` that lose less than `FINE_THRESHOLD`: right, with a note showing the best (defence, safe opening, no clue). */
  fine?: string[];
  /** Win % of the best move before moving (deep search), for items held to `HOLD_WINDOW`. */
  bestWin?: number;
  /** Losing moves -> the engine line after them (opponent first, up to 5 plies). */
  refute?: Record<string, string[]>;
  /**
   * Endgames: the decisions after the first one, from the tablebase. Key = `fenKey()` of a position
   * with the solver to move; `ok` keeps the verdict, `reply` is the defence the tablebase rates most
   * tenacious after each `ok` move (absent: the exercise ends there).
   */
  tree?: Record<string, EndgameNode>;
  /** Won endings judged by the way (Lucena, triangulation): right is the shortest win or `MATE_SLACK` moves longer. */
  quickest?: true;
  /** Elementary mates: the shortest mate, in moves of the solver (tablebase distance to mate). */
  mateIn?: number;
  /** Strategy: what the answer does, computed (the worst piece's mobility before and after). */
  mobility?: [number, number];
}

export interface EndgameNode {
  ok: string[];
  /**
   * Elementary mates (`mateIn`) and endings judged by the way (`quickest`): the moves that let the win go (stalemate, a piece lost). A move in
   * neither list still wins, only slower than `MATE_SLACK` allows.
   */
  spoils?: string[];
  reply?: Record<string, string>;
}

/** The first four FEN fields: what decides the position. */
export const fenKey = (fen: string) => fen.split(" ").slice(0, 4).join(" ");

export interface LibraryBandFile {
  version: 1;
  band: string;
  /** Category order without a player card (defaultOrder). */
  order?: LibraryCategory[];
  built: string;
  sources: { puzzles?: string; games?: string; tablebase?: string; engine: string; maia?: string };
  filters: Record<string, string | number>;
  categories: Partial<Record<LibraryCategory, LibraryItem[]>>;
  /** Categories left out of this band, with the reason (no evidence to fill them honestly). */
  omitted?: Partial<Record<LibraryCategory, string>>;
}

/** Positions per series. Regimes 3 and 4 work in series of 8 to 12 (research report); one size keeps the interface simple. */
export const SERIES_SIZE = 10;

/**
 * Positions per category and band (research report: 24 to 40). Strategy is filled only when at
 * least `strategyMin` positions pass every check; otherwise the band says it is left out.
 */
export const TARGET_SIZE: Record<Band["regime"], { attack: number; defense: number; endgame: number; mixed: number; strategy: number; strategyMin: number; opening: number }> = {
  1: { attack: 30, defense: 30, endgame: 20, mixed: 0, strategy: 0, strategyMin: 0, opening: 20 },
  2: { attack: 30, defense: 30, endgame: 20, mixed: 30, strategy: 0, strategyMin: 0, opening: 20 },
  3: { attack: 30, defense: 30, endgame: 20, mixed: 30, strategy: 20, strategyMin: 12, opening: 0 },
  4: { attack: 30, defense: 30, endgame: 20, mixed: 30, strategy: 20, strategyMin: 12, opening: 0 },
};

/**
 * Hypothesis H2 (declared, to be calibrated with real first-try results): a position enters a
 * band's set when Maia-3, at the band's Elo, gives a right answer (the whole line for
 * "line" items) a probability between `min` and `max`. The research report's target success for
 * 1200-1600 is 70-80% and Maia models fast blitz moves, so it underestimates a solver who
 * thinks: the window is wide and leans low. Choice items (strategy) use Maia's share of the
 * right option among the three, and need the right option `choiceGap` win % above each other at depth.
 */
export const DIFFICULTY = { min: 0.3, max: 0.92, choiceMin: 0.15, choiceMax: 0.8, choiceGap: 8 } as const;

/**
 * Inside that window positions are not taken in arrival order: each category aims at targets
 * spread evenly from `easy` to `hard` (Maia's pRight; choice items from `choiceEasy` to
 * `choiceHard`), and the closest candidate that passes every check fills each target. The middle,
 * 0.65, sits a little under the report's 70-80% target success because Maia's blitz moves
 * underestimate a solver who thinks. Series run from easy to hard: series 1 is the easiest.
 */
export const DIFFICULTY_TARGET = { easy: 0.85, hard: 0.45, choiceEasy: 0.7, choiceHard: 0.25 } as const;

/** A move that loses this much win % (or more) "loses": the mistake threshold of the report. */
export const LOSS_THRESHOLD = 15;

/**
 * Defence, safe opening and "no clue" items from games ask not to give anything away, not to find
 * the engine's move: a move that loses less than this (win %) also counts as right, with a note
 * showing the best one. 10 is Lichess's mistake line on this scale (its winning-chances drop of
 * 0.2 on -1..1; 5 = inaccuracy = `ACCEPT_TOLERANCE`, 15 = blunder = `LOSS_THRESHOLD`). Measured on
 * the built 1000-1200 and 1200-1400 sets: 10 changes 34 of 80 defence and opening positions
 * (8: 27, 12: 41) and turns 9 of them into "almost anything holds" (8: 4, 12: 16).
 */
export const FINE_THRESHOLD = 10;
/** Such an item is dropped when right moves (accepted + fine) are more than this share of the legal moves. */
export const FINE_SHARE_MAX = 1 / 3;
/**
 * Win % of the best move for those items: neither lost (where "give nothing away" asks for the
 * least bad move) nor won with room to spare. About -1.6 to +3.6 pawns. Measured: 14 of 80 built
 * defence and opening positions fell outside; the qualified pools keep 90% of their rows (quick search).
 */
export const HOLD_WINDOW: readonly [number, number] = [35, 80];

/**
 * Endgames: at most this many moves may keep the tablebase verdict, so the position asks for a
 * decision. Measured on 1200-1400: with the earlier 30% rule a queen ending accepted 8 of 33 moves.
 */
export function endgameAcceptCap(legal: number): number {
  return Math.min(3, Math.max(1, Math.floor(legal * 0.25)));
}

/**
 * Elementary mates (queen, rook or two rooks against the bare king): nearly every move wins, so the
 * verdict judges nothing. Right is the shortest mate or up to this many moves longer.
 */
export const MATE_SLACK = 1;
/** At most this many first moves may be right in an elementary mate, and at most a quarter of the legal ones. */
export const MATE_ACCEPT_MAX = 6;
export function mateAcceptCap(legal: number): number {
  return Math.min(MATE_ACCEPT_MAX, Math.max(1, Math.floor(legal * 0.25)));
}
/** Endgames of the bands below this one: at least half are textbook positions or pawn endings, and at most `LOW_QUEEN_MAX` queen endings come from games. */
export const LOW_ENDGAME_BELOW = 1000;
export const LOW_QUEEN_MAX = 2;

/**
 * Strategy: the alternatives offered are 8 to `STRATEGY_MAX_GAP` win % worse than the answer. A
 * gap of 20-25 is nearly always tactical (supervisor's review of 1200-1400, position 8), so the
 * ceiling sits at the mistake threshold.
 */
export const STRATEGY_MAX_GAP = LOSS_THRESHOLD;

/**
 * Order of the categories without a player card, from the error frequencies by band (research
 * report): defence and safe opening first up to 1200, defence and "no clue" first from 1200 to
 * 1600, defence, endgames and strategy above.
 */
export function defaultOrder(b: Band): LibraryCategory[] {
  if (b.hi <= 1200) return ["defense", "opening", "attack", "endgame", "mixed"];
  if (b.hi <= 1600) return ["defense", "mixed", "attack", "endgame", "strategy"];
  return ["defense", "endgame", "strategy", "mixed", "attack"];
}

/**
 * "right" ends the exercise; "continue": right, and the opponent replies; "near": not among the
 * good moves but loses less than `LOSS_THRESHOLD`; in an elementary mate,
 * still winning but slower; "loses": loses `LOSS_THRESHOLD` or more (endgames: changes the
 * tablebase verdict); "wrong": not the answer, with nothing more known; "off": a
 * choice item ignores moves that are not among its options.
 */
export type MoveVerdict = "right" | "fine" | "continue" | "near" | "loses" | "wrong" | "off";

/**
 * Judges the solver's move `uci` at step `step` (0 = first move). Endgames with a `tree` also need
 * the current `fen`. The interface mirrors this rule in public/folio/wb-judge.js; a test runs both
 * on every built position so they cannot drift apart.
 */
export function judgeMove(item: LibraryItem, uci: string, step = 0, fen?: string): MoveVerdict {
  const u = normUci(uci);
  const has = (xs: string[] | undefined) => (xs ?? []).some((a) => normUci(a) === u);
  if (item.format === "choice") return normUci(item.answer ?? "") === u ? "right" : has(item.options) ? "wrong" : "off";
  if (item.format === "accept") {
    if (item.tree) {
      const node = item.tree[fenKey(fen ?? item.fen)];
      if (!node) return "wrong";
      if (!has(node.ok)) return node.spoils && !has(node.spoils) ? "near" : "loses";
      return node.reply && Object.keys(node.reply).some((k) => normUci(k) === u) ? "continue" : "right";
    }
    if (has(item.accept)) return "right";
    if (has(item.fine)) return "fine";
    if (!item.near) return "wrong";
    return has(item.near) ? "near" : "loses";
  }
  const line = item.line ?? [];
  const k = step * 2;
  if (k >= line.length) return "wrong";
  const last = k >= line.length - 1;
  if (normUci(line[k]) === u) return last ? "right" : "continue";
  // On the last move any mate is right (Lichess's rule for alternative mates).
  if (last && isMateAfter(fenAtStep(item, step), u)) return "right";
  return "wrong";
}

/** The opponent's reply after a "continue". */
export function replyTo(item: LibraryItem, uci: string, step = 0, fen?: string): string | undefined {
  const u = normUci(uci);
  if (item.format === "line") return (item.line ?? [])[step * 2 + 1];
  const node = item.tree?.[fenKey(fen ?? item.fen)];
  const k = Object.keys(node?.reply ?? {}).find((x) => normUci(x) === u);
  return k ? node!.reply![k] : undefined;
}

/** FEN before the solver's `step`-th move. */
export function fenAtStep(item: LibraryItem, step: number): string {
  const { positions } = playLine(item.fen, (item.line ?? []).slice(0, step * 2));
  return fenOf(positions[positions.length - 1]);
}

export function normUci(u: string): string {
  // Promotions to a queen may arrive without the letter from a board.
  return u.length === 4 ? u : u.slice(0, 5).toLowerCase();
}

export function isMateAfter(fen: string, uci: string): boolean {
  const { positions, moves } = playLine(fen, [uci]);
  if (!moves.length) return false;
  return positions[positions.length - 1].isCheckmate();
}

/** Number of solver moves in a line item. */
export function solverMoves(item: LibraryItem): number {
  return item.format === "line" ? Math.ceil((item.line ?? []).length / 2) : 1;
}

/* ---------- computed strategy themes (rules, not votes) ---------- */

const FILES = 8;
function fileOf(sq: Square) {
  return sq % FILES;
}
function rankOf(sq: Square) {
  return Math.floor(sq / FILES);
}

/** "open": no pawns on the file; "half": no own pawns, some enemy pawns; "closed" otherwise. */
export function fileState(pos: Chess, file: number, color: "white" | "black"): "open" | "half" | "closed" {
  let own = false, enemy = false;
  for (const sq of pos.board.pawn) {
    if (fileOf(sq) !== file) continue;
    if (pos.board.white.has(sq) === (color === "white")) own = true;
    else enemy = true;
  }
  return !own && !enemy ? "open" : !own ? "half" : "closed";
}

/** A rook moves onto an open or half-open file it was not on. */
export function isOpenFileMove(fen: string, uci: string): boolean {
  const pos = positionFromFen(fen);
  const from = parseSquare(uci.slice(0, 2)), to = parseSquare(uci.slice(2, 4));
  if (from === undefined || to === undefined) return false;
  const p = pos.board.get(from);
  if (!p || p.role !== "rook") return false;
  if (fileOf(from) === fileOf(to)) return false;
  return fileState(pos, fileOf(to), p.color) !== "closed" && fileState(pos, fileOf(from), p.color) === "closed";
}

/** A knight or bishop lands on a square in the opponent's half, defended by an own pawn, that no enemy pawn can ever attack. */
export function isOutpostMove(fen: string, uci: string): boolean {
  const pos = positionFromFen(fen);
  const from = parseSquare(uci.slice(0, 2)), to = parseSquare(uci.slice(2, 4));
  if (from === undefined || to === undefined) return false;
  const p = pos.board.get(from);
  if (!p || (p.role !== "knight" && p.role !== "bishop")) return false;
  if (pos.board.get(to)) return false; // a capture is not a manoeuvre
  const white = p.color === "white";
  const r = rankOf(to);
  if (white ? r < 4 : r > 3) return false;
  const ownPawns = pos.board.pawn.intersect(white ? pos.board.white : pos.board.black);
  const enemyPawns = pos.board.pawn.intersect(white ? pos.board.black : pos.board.white);
  // defended by an own pawn
  if (!pawnAttacks(white ? "black" : "white", to).intersects(ownPawns)) return false;
  // no enemy pawn on an adjacent file that could still advance to attack it
  for (const sq of enemyPawns) {
    const df = Math.abs(fileOf(sq) - fileOf(to));
    if (df !== 1) continue;
    // an enemy (black) pawn attacks downwards: it must be on a higher rank than the target
    if (white ? rankOf(sq) > r : rankOf(sq) < r) return false;
  }
  return true;
}

/** Squares a piece can move to (pseudo-legal), not counting squares attacked by lower-value enemy pawns. */
export function mobility(pos: Chess, sq: Square): number {
  const p = pos.board.get(sq);
  if (!p || p.role === "king" || p.role === "pawn") return 0;
  const own = p.color === "white" ? pos.board.white : pos.board.black;
  const enemyPawns = pos.board.pawn.diff(own);
  let pawnCovered = SquareSet.empty();
  for (const e of enemyPawns) pawnCovered = pawnCovered.union(pawnAttacks(p.color === "white" ? "black" : "white", e));
  return attacks(p, sq, pos.board.occupied).diff(own).diff(pawnCovered).size();
}

const IMPROVABLE: Role[] = ["knight", "bishop", "rook", "queen"];

/** The move improves the side's least mobile piece (knight, bishop, rook or queen) by 3 or more squares of mobility. */
export function isWorstPieceMove(fen: string, uci: string): boolean {
  const g = worstPieceGain(fen, uci);
  return !!g && g[1] - g[0] >= 3;
}

/** Mobility of the moving piece before and after, when it is the side's least mobile piece; null otherwise. */
export function worstPieceGain(fen: string, uci: string): [number, number] | null {
  const pos = positionFromFen(fen);
  const from = parseSquare(uci.slice(0, 2));
  if (from === undefined) return null;
  const p = pos.board.get(from);
  if (!p || !IMPROVABLE.includes(p.role)) return null;
  const own = p.color === "white" ? pos.board.white : pos.board.black;
  let worst = Infinity;
  for (const sq of own) {
    const q = pos.board.get(sq)!;
    if (!IMPROVABLE.includes(q.role)) continue;
    worst = Math.min(worst, mobility(pos, sq));
  }
  const before = mobility(pos, from);
  if (before !== worst) return null;
  const { positions } = playLine(fen, [uci]);
  const after = positions[positions.length - 1];
  const to = parseSquare(uci.slice(2, 4))!;
  // mobility is measured for the mover's side: attacks ignore whose turn it is
  return [before, mobility(after, to)];
}

const VALUE: Record<Role, number> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 100 };

/**
 * A strategy answer must be a free choice: not a capture, not a check, and the moving piece is not
 * attacked by an enemy piece worth the same or less, nor attacked and undefended (then the move is
 * a forced retreat, not a manoeuvre).
 */
/**
 * Safe opening: the opponent's moves in the first four plies of the refutation (after the natural
 * move) land on the mover's f7 (f2 for White). Only the opponent's plies count: the mover's own king
 * or piece going to that square is not an attack on it.
 */
export function hitsWeakF(refutation: readonly string[], mover: "white" | "black"): boolean {
  const sq = mover === "white" ? "f2" : "f7";
  return refutation.slice(0, 4).some((u, i) => i % 2 === 0 && u.slice(2, 4) === sq);
}

/**
 * An ending solved by taking a loose piece trains nothing about the ending. True when the move takes a
 * knight, bishop, rook or queen and no legal reply takes back; a trade into another ending is technique.
 */
export function takesFreePiece(fen: string, uci: string): boolean {
  const { positions, moves } = playLine(fen, [uci]);
  if (!moves.length) return false;
  const to = parseSquare(uci.slice(2, 4))!;
  const taken = positions[0].board.get(to);
  if (!taken || taken.role === "pawn" || taken.color === positions[0].turn) return false;
  for (const [, dests] of positions[1].allDests()) if (dests.has(to)) return false;
  return true;
}

/**
 * Defence and safe opening ask not to give anything away; a best move that attacks is another
 * exercise. It attacks when it gives check, threatens mate on the next move, or wins two pawns or
 * more along its line. A plain capture does not count: it is often the defence itself (a recapture,
 * or taking the piece that threatens).
 */
export function attackingMove(fen: string, uci: string, line: readonly string[]): "check" | "mate_threat" | "wins" | undefined {
  const { positions, moves } = playLine(fen, [uci]);
  if (!moves.length) return undefined;
  if (positions[1].isCheck()) return "check";
  const side = positions[0].turn;
  if (settledBalance(fen, [...line], side).balance - materialBalance(positions[0], side) >= 2) return "wins";
  // the same side to move again: does any move mate?
  const f = fenOf(positions[1]).split(" ");
  f[1] = f[1] === "w" ? "b" : "w";
  f[3] = "-";
  const again = positionFromFen(f.join(" "));
  for (const [from, dests] of again.allDests()) for (const to of dests) {
    const next = again.clone();
    const last = again.board.get(from)?.role === "pawn" && (to >> 3 === 0 || to >> 3 === 7);
    next.play({ from, to, promotion: last ? "queen" : undefined });
    if (next.isCheckmate()) return "mate_threat";
  }
  return undefined;
}

export function isFreeQuietMove(fen: string, uci: string): boolean {
  const pos = positionFromFen(fen);
  const from = parseSquare(uci.slice(0, 2)), to = parseSquare(uci.slice(2, 4));
  if (from === undefined || to === undefined) return false;
  const p = pos.board.get(from);
  if (!p || pos.board.get(to) || (p.role === "pawn" && pos.epSquare === to) || pos.isCheck()) return false;
  const { positions, moves } = playLine(fen, [uci]);
  if (!moves.length || positions[1].isCheck()) return false;
  const enemy = p.color === "white" ? pos.board.black : pos.board.white;
  const own = p.color === "white" ? pos.board.white : pos.board.black;
  const occ = pos.board.occupied;
  let attacked = false;
  for (const sq of enemy) {
    const e = pos.board.get(sq)!;
    const hits = e.role === "pawn" ? pawnAttacks(e.color, sq).has(from) : attacks(e, sq, occ).has(from);
    if (!hits) continue;
    attacked = true;
    if (VALUE[e.role] <= VALUE[p.role]) return false;
  }
  if (attacked) {
    let defended = false;
    for (const sq of own) {
      if (sq === from) continue;
      const o = pos.board.get(sq)!;
      if (o.role === "pawn" ? pawnAttacks(o.color, sq).has(from) : attacks(o, sq, occ).has(from)) defended = true;
    }
    if (!defended) return false;
  }
  return true;
}

export function strategyTags(fen: string, uci: string): LibraryTag[] {
  const tags: LibraryTag[] = [];
  if (isOpenFileMove(fen, uci)) tags.push("open_file");
  if (isOutpostMove(fen, uci)) tags.push("outpost");
  if (isWorstPieceMove(fen, uci)) tags.push("worst_piece");
  return tags;
}

export function squareName(sq: Square): string {
  return makeSquare(sq);
}
