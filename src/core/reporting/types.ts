// The report's shape. Contract: REPORT.md at the repository root.
import type { MIN_SAMPLE, REPORT_VERSION } from "./constants";
import type { Category, ClockTag, GamePattern } from "../classify";
import type { OutOfScope } from "../level";
import type { Decision } from "../peers";
import type { EndgameType, Phase } from "../phase";
import type { LevelTag, PeerFields, Profile } from "../profile";
import type { Motif, TacticTag } from "../tactics";
import type { Color, GameResult, Source, Termination, TimeClass } from "../types";
import type { Judgement, THRESHOLDS } from "../winprob";

export type { Category } from "../classify";

/** "profile": a gap against the opponents of the same games (version 3). */
export type Area = Category | "clock" | "profile" | "style";

export interface EvidenceRef {
  gameId: string;
  /** Ply of the player's move (or of the position) that supports the finding. */
  ply: number;
}

/** Level numbers (Maia-3) for a set of judged moves. Absent when Maia did not run. */
export interface LevelSummary {
  /** Judged moves inside Maia's scope (blitz, both ratings known). */
  inScope: number;
  /** Of those, how many most Lichess players of the same Elo would have avoided. */
  belowLevel: number;
  /** Of those, how many most players of that Elo would also have got wrong. */
  hard: number;
  /** Sum over in-scope moves of loss x pGood. */
  avoidableLoss: number;
  /** Of those, how many players 400 Elo higher find a good move clearly more often (learnability >= 0.10). */
  nextLevel: number;
  /** Sum over in-scope moves of loss x pGood at +200 Elo. */
  nextLevelLoss: number;
}

/** Peer data computed in the run: decision records of both sides. */
export interface PeerInput {
  decisions: Decision[];
  model: string;
  /** "full": every move of both sides (profile). "reduced": the player's judged moves only (no WebGPU). */
  mode: "full" | "reduced";
}

export interface LevelReport {
  model: string;
  /** The comparison population, always a population, never the player. */
  population: "lichess_blitz";
  /** Lichess Elo fed to Maia = source rating + this. */
  eloOffset: number;
  mode: "full" | "reduced";
  /** Mistakes and blunders in and out of Maia's scope. */
  scope: { errors: number; inScope: number; outOfScope: Partial<Record<OutOfScope, number>>; outOfScopeShare: number };
  /** Opponents' full-likelihood shift (about 0 when the Elo conversion fits these games). Full mode only. */
  opponentsTotalShift?: number;
  offsetWarning?: boolean;
}

export interface CategoryStats {
  /** Share of all win % lost in judged moves that falls in this category, 0..1. */
  winLossShare: number;
  /** Sum of win % lost in judged moves of this category. */
  winLoss: number;
  /** Mistakes + blunders per 100 player moves. */
  errorsPer100: number;
  counts: Record<Judgement, number>;
  /** Lost games (and draws from a winning position) whose decisive move is in this category. */
  decidedGames: number;
  level?: LevelSummary;
}

export interface ClockStats {
  /** Player moves made with the clock at or below the time-trouble limit. */
  movesInTimeTrouble: number;
  /** Mistakes + blunders per 100 moves, in and out of time trouble. */
  errorsPer100InTrouble?: number;
  errorsPer100Normal?: number;
  fastCriticalErrors: number;
  lostOnTime: number;
  lostWithTimeLeft: number;
  /** Games with clock data. */
  gamesWithClock: number;
}

export interface OpeningRow {
  family: string;
  color: Color;
  games: number;
  /** Points per game, 0..1. */
  score: number;
  /** Mean player win % when the opening phase ends. */
  avgWinAfterOpening?: number;
  /** Mean full move at which the game left the opening dataset. */
  avgBookExitMove?: number;
  /** Judged moves in the opening phase, and the win % they lost. */
  openingErrors: number;
  openingWinLoss: number;
  /** Same, only for moves whose category is "openings" (tactics excluded). */
  openingCategoryWinLoss: number;
  /** Most frequent full names within the family. */
  names: { eco?: string; name: string; games: number }[];
  gameIds: string[];
}

export type FindingKind =
  | "tactic_tag"
  | "repeated_mistake"
  | "opening_line"
  | "endgame_type"
  | "game_pattern"
  | "strategy_errors"
  | "clock"
  | "profile_gap"
  | "style_trait"
  | "repertoire_leak";

export interface Finding {
  /** Stable id, e.g. "tactics:hanging_piece", "openings:line:Sicilian Defense:black". */
  id: string;
  area: Area;
  kind: FindingKind;
  /** Kind-specific key: tactic tag, endgame type, pattern, clock tag, opening family. */
  key: string;
  params: Record<string, string | number | boolean | undefined>;
  /** Moves or games behind the finding. */
  occurrences: number;
  games: number;
  /** Win % lost behind the finding (sum). */
  winLoss: number;
  /** winLoss divided by games analysed: win % per game. Used for ranking. */
  impact: number;
  evidence: EvidenceRef[];
  level?: LevelSummary;
}

export type TrainingMethod =
  | "blunder_check" // habit: before moving, check what is left undefended and the opponent's checks and captures
  | "puzzles" // themed puzzles (Lichess themes in `themes`)
  | "own_positions" // solve the player's own error positions (report.exercises)
  | "repertoire_fix" // fix one concrete position of the repertoire
  | "repertoire_study" // study an opening line with one colour
  | "endgame_theory" // study and practise an endgame type
  | "convert_advantage" // play out winning positions from own games
  | "defend_endgames" // play out level endgames from own games
  | "review_games" // review own games with an engine, focused on the listed positions
  | "time_management" // keep time for the end: budget per move, no long thinks early
  | "slow_down_critical" // spend time in critical positions
  | "play_vs_maia"; // play out positions from own games against Maia-3 at the opponents' Elo

export interface Prescription {
  area: Area;
  methods: TrainingMethod[];
  /** Lichess puzzle themes, see https://lichess.org/training/themes */
  themes: string[];
  /** Positions to work on: the evidence ordered by loss. */
  positions: EvidenceRef[];
  params: Record<string, string | number | undefined>;
  /** Positions to play out against Maia-3 at the opponents' Elo (method play_vs_maia). */
  drills?: DrillSpec[];
}

export interface DrillSpec {
  fen: string;
  side: Color;
  goal: "win" | "draw";
  /** Lichess Elo for Maia-3: median of the opponents' Elo in these games. */
  maiaElo: number;
  sourceGameId: string;
  ply: number;
}

/** What a recommendation rests on. */
export type RecommendationBasis = "confirmed_vs_opponents" | "suggestive_vs_opponents" | "level_typical";

export interface Recommendation {
  rank: number;
  findingId: string;
  prescription: Prescription;
  /** "Because of this": the numbers behind the recommendation. */
  reason: { occurrences: number; games: number; winLoss: number; impact: number; gamesAnalysed: number; level?: LevelSummary };
  basis?: RecommendationBasis;
}

export interface Exercise {
  id: string;
  gameId: string;
  ply: number;
  category: Category;
  fen: string;
  /** Side to move = the player. */
  orientation: Color;
  /** Move played in the game (the one to avoid). */
  played: { uci: string; san: string };
  /** Solution line from the engine; the first move is the answer. */
  solution: { uci: string[]; san: string[] };
  loss: number;
  tags: string[];
  level?: LevelTag;
}

export interface ErrorRow {
  gameId: string;
  ply: number;
  moveNumber: number;
  color: Color;
  fen: string;
  played: { uci: string; san: string };
  best?: { uci: string; san: string };
  bestLine: { uci: string[]; san: string[] };
  refutation: { uci: string[]; san: string[] };
  winBefore: number;
  winAfter: number;
  loss: number;
  judgement: Judgement;
  bestGap?: number;
  phase: Phase;
  endgameType?: EndgameType;
  category: Category;
  tactic?: { tag: TacticTag; motifs: Motif[]; material?: number; mateIn?: number };
  clockTags: ClockTag[];
  repeated: boolean;
  clockBefore?: number;
  timeSpent?: number;
  opening?: { eco?: string; name?: string; family?: string };
  timeClass: TimeClass;
  /** Maia-3 comparison with Lichess blitz players of the same Elo. */
  peer?: PeerFields;
  /** Why Maia-3 says nothing about this move. */
  outOfScope?: OutOfScope;
}

export interface GameRow {
  id: string;
  source: Source;
  url?: string;
  /** Full game, for the viewer only. */
  pgn: string;
  white: string;
  black: string;
  playerColor: Color;
  result: GameResult;
  termination: Termination;
  timeClass: TimeClass;
  endTime?: number;
  opening: { eco?: string; name?: string; family?: string; bookPlies: number };
  openingEnd: number;
  winAfterOpening?: number;
  accuracy?: number;
  sourceAccuracy?: number;
  patterns: { pattern: GamePattern; ply?: number; value?: number }[];
  decisive?: { ply: number; category?: Category };
  playerMoves: number;
  errors: Record<Judgement, number>;
}

export interface Report {
  version: typeof REPORT_VERSION;
  player: { name: string; sources: Source[] };
  sample: {
    games: number;
    playerMoves: number;
    byTimeClass: Partial<Record<TimeClass, number>>;
    results: Record<GameResult, number>;
    from?: number;
    to?: number;
  };
  settings: {
    thresholds: typeof THRESHOLDS;
    engine: string;
    pass1Nodes: number;
    pass2Nodes: number;
    minSample: typeof MIN_SAMPLE;
  };
  categories: Record<Category, CategoryStats>;
  clock: ClockStats;
  openings: OpeningRow[];
  findings: Finding[];
  recommendations: Recommendation[];
  exercises: Record<Category, Exercise[]>;
  errors: ErrorRow[];
  games: GameRow[];
  /** Present when Maia-3 ran. */
  level?: LevelReport;
  /** Peer profile against the opponents of the same games (Maia-3 + Stockfish). Present in full mode with enough games. */
  profile?: Profile;
  /** Recurring opening moves that cost points, with what stronger players choose there. */
  repertoireFixes?: { fen: string; ply: number; played: string; count: number; meanLoss: number; favouritePlus400: string; engineBest: string; habitBelowLevel: boolean; evidence: EvidenceRef[] }[];
  /**
   * Alternative ordering by avoidable loss, shown next to the default one
   * until the player approves switching. Present when Maia-3 ran.
   */
  rankings?: { byAvoidableLoss: string[]; recommendationsByAvoidableLoss: Recommendation[]; legacyRecommendations: Recommendation[] };
}
