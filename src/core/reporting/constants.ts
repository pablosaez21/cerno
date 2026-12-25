// Thresholds of the report. REPORT.md explains each one: they change together.
export const REPORT_VERSION = 3;

/** Minimum sample for a finding. */
export const MIN_SAMPLE = {
  /** Occurrences of a pattern (moves or games). */
  occurrences: 3,
  /** Distinct games those occurrences come from. */
  games: 3,
  /** Games with the same opening family and colour. */
  openingGames: 5,
  /** A repeated mistake needs the same position and move in this many games. */
  repeatedGames: 2,
} as const;

/** An opening line is weak when, on average per game, the player loses this much in the opening... */
export const OPENING_WEAK_LOSS_PER_GAME = 8;
/** ...or leaves the opening at or below this win %. Results alone never make a line weak. */
export const OPENING_WEAK_EXIT = 42;
/** Time trouble is a finding only if the error rate in trouble is this many times the normal rate. */
export const TIME_TROUBLE_RATE_RATIO = 1.5;
/** Max share of shared evidence between two recommendations. */
export const RECOMMENDATION_MAX_OVERLAP = 0.5;
/** One-move tactical blunders losing at least this many win % per game step ahead of suggestive (grade B) profile gaps. */
export const ONE_MOVE_BLUNDER_PRIORITY_IMPACT = 8;
export const EXERCISES_PER_CATEGORY = 25;
