// What to do first in the workbook, from a study. No parallel table: the plan reads what the report
// already recommends (`report.recommendations`, ordered, each with its `basis`) and maps each
// recommended finding to one workbook category by a fixed rule (`categoryFor`), never a model.
// Without a mapped recommendation the band's default order stays. The band itself comes from the
// study's latest rating through a declared conversion; the player can always change it.
import { bandById, bandFor, categoriesFor, CHESSCOM_RAPID_TO_LICHESS_RAPID, defaultOrder, LIBRARY_BANDS, lichessRapidFor, lichessWindow, type Band, type LibraryCategory, type LibraryTag } from "./library";
import type { Profile, ProfileClass } from "./profile";
import type { EvidenceRef, Finding, LevelSummary, Recommendation, RecommendationBasis } from "./report";
import type { Source, TimeClass } from "./types";

/** Bump when the plan's shape or rules change, so saved studies recompute it on load. */
export const WORKBOOK_PLAN_VERSION = 3;

/** Tactic tags whose positions the defence category trains (the move allowed something). */
export const DEFENSE_TAGS: readonly string[] = ["hanging_piece", "allowed_tactic", "allowed_mate"];
/** Tactic tags whose positions the attack category trains (the move missed something). */
export const ATTACK_TAGS: readonly string[] = ["missed_capture", "missed_tactic", "missed_mate"];
/**
 * Profile classes that measure a workbook area but show no real between-player spread (V4,
 * `tau === null`) and did not replicate (V5): reported when weaker, never a personal pick.
 */
export const NO_SPREAD_AREAS: readonly { classId: string; category: LibraryCategory }[] = [
  { classId: "phase:endgame", category: "endgame" },
  { classId: "demand:forcing", category: "attack" },
];

/** Positions shown with each pick (the recommendation's own positions, first ones). */
export const WORKBOOK_EVIDENCE = 6;

/**
 * The fixed mapping from a recommended finding to a workbook category.
 * - `tactic_tag` hanging_piece, allowed_tactic, allowed_mate -> defence; missed_capture,
 *   missed_tactic, missed_mate -> attack.
 * - Opening findings (`profile_gap` phase:opening with a measured spread, `opening_line`,
 *   `repertoire_leak`) -> safe opening; in bands without it the page links to the report's
 *   repertoire fixes instead (`"repertoire"`).
 * - Endgame (`endgame_type`) and strategy (`strategy_errors`) findings are level-typical only: the
 *   profile classes that compare them with the opponents (`phase:endgame`, `demand:quiet`) are
 *   either without real spread or card-only, so they are never a personal pick (`"not_personal"`).
 * - A `profile_gap` whose class has `tau === null`, or `demand:quiet`, never maps (`"no_spread"`).
 * - Anything else has no workbook category (`undefined`).
 */
export function categoryFor(f: Pick<Finding, "kind" | "key" | "area">, tauOf: (classId: string) => number | null | undefined): LibraryCategory | "repertoire" | "not_personal" | "no_spread" | undefined {
  if (f.kind === "tactic_tag") return DEFENSE_TAGS.includes(f.key) ? "defense" : ATTACK_TAGS.includes(f.key) ? "attack" : undefined;
  if (f.kind === "profile_gap") {
    if (f.key === "demand:quiet" || tauOf(f.key) === null) return "no_spread";
    return f.key === "phase:opening" ? "opening" : undefined;
  }
  if (f.kind === "opening_line" || f.kind === "repertoire_leak") return "opening";
  if (f.kind === "endgame_type" || f.kind === "strategy_errors") return "not_personal";
  return undefined;
}

/** Computed tags of the exercises that train a tactic finding: on the solution in attack, on what the game's move allowed in defence. */
const FINDING_TAGS: Readonly<Record<string, readonly LibraryTag[]>> = {
  missed_mate: ["mate", "back_rank_mate"],
  missed_capture: ["free_piece"],
  missed_tactic: ["fork", "material", "promotion"],
  allowed_mate: ["mate", "back_rank_mate"],
  hanging_piece: ["free_piece"],
  allowed_tactic: ["fork", "material", "promotion"],
};
const ENDING_TAGS: Readonly<Record<string, readonly LibraryTag[]>> = { pawn: ["pawn_ending"], rook: ["rook_ending"], minor: ["minor_ending"], queen: ["queen_ending"] };

/** The workbook exercises that train one recommendation of the report: a category and, when they can be told apart, their tags. */
export interface WorkbookSet {
  rank: number;
  findingId: string;
  category: LibraryCategory;
  /** Which exercises go first; empty when the finding has no matching tag. */
  tags: readonly LibraryTag[];
}

/**
 * What the report's page offers next to a recommendation it already makes. Wider than the picks: it
 * claims nothing about the player, so endgame and strategy findings (level-typical) have their
 * exercises too; a class without real spread (`"no_spread"`) still has none.
 */
export function setFor(f: Pick<Finding, "id" | "kind" | "key" | "area">, rank: number, tauOf: (classId: string) => number | null | undefined): WorkbookSet | undefined {
  const cat = categoryFor(f, tauOf);
  if (cat === undefined || cat === "no_spread" || cat === "repertoire") return undefined;
  const category = cat !== "not_personal" ? cat : f.kind === "endgame_type" ? "endgame" : "strategy";
  const tags = (f.kind === "tactic_tag" ? FINDING_TAGS[f.key] : f.kind === "endgame_type" ? ENDING_TAGS[f.key] : undefined) ?? [];
  return { rank, findingId: f.id, category, tags };
}

export interface WorkbookPick {
  category: LibraryCategory;
  /** The report's recommendation rank (1 = first). */
  rank: number;
  findingId: string;
  kind: Finding["kind"];
  key: string;
  /** What the report says it rests on; absent when the study had no profile (no Maia). */
  basis?: RecommendationBasis;
  /** The recommendation's numbers (`Recommendation.reason`). */
  occurrences: number;
  games: number;
  gamesAnalysed: number;
  /** Win % lost per game analysed. */
  impact: number;
  /** Maia-3 population summary (Lichess blitz players of the same Elo), when in scope. */
  level?: LevelSummary;
  /** Profile gaps only: player minus opponents, Elo (a difference: no scale offset applies). */
  gap?: number;
  ci95?: [number, number];
  grade?: "A" | "B";
  detectableGap?: number;
  positions: EvidenceRef[];
}

/** A recommendation the plan does not turn into a pick, or a weaker area it may not recommend, with why. */
export interface WorkbookSkip {
  findingId?: string;
  classId?: string;
  category?: LibraryCategory;
  rank?: number;
  basis?: RecommendationBasis;
  /**
   * - no_spread: class without real between-player spread (`tau === null`) or card-only (`demand:quiet`).
   * - not_personal: endgame or strategy finding, typical of the level only.
   * - repertoire: an opening recommendation in a band without safe opening; the page links to its fixes.
   * - duplicate: a higher recommendation already chose the category.
   * - no_category: no workbook category trains it.
   */
  reason: "no_spread" | "not_personal" | "repertoire" | "duplicate" | "no_category";
  gap?: number;
  ci95?: [number, number];
  grade?: "A" | "B" | "C";
  decisions?: number;
}

export interface WorkbookBandGuess {
  id: string;
  /** The rating it comes from, on its own scale. */
  from: { value: number; source: Source; timeClass: TimeClass };
  /** chesscom_rapid: the band's own scale; the others go through ChessGoals' table (`BLITZ_TABLE`, `lichessRapidFor`). */
  via: "chesscom_rapid" | "lichess_rapid" | "chesscom_blitz" | "lichess_blitz";
  /** The Chess.com rapid estimate the band comes from. */
  value: number;
  /** Half the players fall outside about ± this many points of the estimate (ChessGoals); 0 on the band's own scale. */
  spread: number;
  /** The band's window on Lichess rapid, for players who play there. */
  lichessRapid: [number, number];
}

export interface WorkbookPlan {
  version: typeof WORKBOOK_PLAN_VERSION;
  band?: WorkbookBandGuess;
  /** Mapped recommendations in the report's order, one per category. Every band's categories; the page keeps the band's. */
  picks: WorkbookPick[];
  skipped: WorkbookSkip[];
  /** The exercises to offer beside each recommendation, in its order. The page keeps those whose category the band has. */
  sets: WorkbookSet[];
}

/**
 * ChessGoals rating comparison (July 2026, the same table as `CHESSCOM_RAPID_TO_LICHESS_RAPID`):
 * Chess.com blitz -> [Chess.com rapid, Lichess blitz]. Half the players fall outside about ±115
 * (Chess.com rapid) and ±70 (Lichess blitz) of these values.
 */
export const BLITZ_TABLE: [number, number, number][] = [
  [500, 815, 1090], [600, 905, 1160], [700, 995, 1225], [800, 1085, 1290], [900, 1170, 1360], [1000, 1255, 1425],
  [1100, 1340, 1490], [1200, 1420, 1555], [1300, 1500, 1620], [1400, 1580, 1685], [1500, 1655, 1755], [1600, 1730, 1820],
  [1700, 1800, 1885], [1800, 1870, 1950], [1900, 1935, 2015], [2000, 1995, 2080], [2100, 2055, 2145], [2200, 2110, 2210],
];
export const SPREAD = { chesscomRapid: 115, lichessRapid: 90, lichessBlitz: 70 } as const;

/** Linear interpolation over (x, y) pairs sorted by x, extrapolated from the end segments. */
function interp(pairs: [number, number][], x: number): number {
  let i = 0;
  while (i < pairs.length - 2 && x > pairs[i + 1][0]) i++;
  const [x0, y0] = pairs[i], [x1, y1] = pairs[i + 1];
  return Math.round(y0 + ((x - x0) * (y1 - y0)) / (x1 - x0));
}

/** Lichess rapid -> Chess.com rapid: ChessGoals' pairs read backwards. */
export function chesscomRapidFromLichess(lichessRapid: number): number {
  return interp(CHESSCOM_RAPID_TO_LICHESS_RAPID.map(([c, l]) => [l, c] as [number, number]), lichessRapid);
}
export function chesscomRapidFromBlitz(chesscomBlitz: number): number {
  return interp(BLITZ_TABLE.map(([b, r]) => [b, r] as [number, number]), chesscomBlitz);
}
export function chesscomRapidFromLichessBlitz(lichessBlitz: number): number {
  return interp(BLITZ_TABLE.map(([, r, l]) => [l, r] as [number, number]), lichessBlitz);
}

/** The scales a player can read the bands on: where they play and at what pace. */
export const WORKBOOK_SCALES = ["chesscom_rapid", "chesscom_blitz", "lichess_rapid", "lichess_blitz"] as const;
export type WorkbookScale = (typeof WORKBOOK_SCALES)[number];

/** A Chess.com rapid rating on another scale: the same ChessGoals tables, read the other way. */
export function fromChesscomRapid(chesscomRapid: number, scale: WorkbookScale): number {
  if (scale === "chesscom_rapid") return chesscomRapid;
  if (scale === "lichess_rapid") return lichessRapidFor(chesscomRapid);
  return interp(BLITZ_TABLE.map(([b, r, l]) => [r, scale === "chesscom_blitz" ? b : l] as [number, number]), chesscomRapid);
}

/** Converted edges are rounded to this: the table's own spread (±70 to ±115) makes finer figures meaningless. */
export const EDGE_STEP = 50;
/** The eight edges of the seven bands on a scale. The bands do not move: only the numbers they are read with. */
export function bandEdgesOn(scale: WorkbookScale): number[] {
  const edges = [...LIBRARY_BANDS.map((b) => b.lo), LIBRARY_BANDS[LIBRARY_BANDS.length - 1].hi];
  return edges.map((e) => (scale === "chesscom_rapid" ? e : Math.round(fromChesscomRapid(e, scale) / EDGE_STEP) * EDGE_STEP));
}

/** The band for a rating, or undefined when its time class has no declared conversion (bullet, daily, classical). */
export function guessBand(r: { value: number; source: Source; timeClass: TimeClass } | undefined): WorkbookBandGuess | undefined {
  if (!r || !Number.isFinite(r.value)) return undefined;
  const out = (via: WorkbookBandGuess["via"], value: number, spread: number): WorkbookBandGuess => {
    const b: Band = bandFor(value);
    return { id: b.id, from: { value: r.value, source: r.source, timeClass: r.timeClass }, via, value, spread, lichessRapid: lichessWindow(b) };
  };
  if (r.source === "chesscom" && r.timeClass === "rapid") return out("chesscom_rapid", r.value, 0);
  if (r.source === "lichess" && r.timeClass === "rapid") return out("lichess_rapid", chesscomRapidFromLichess(r.value), SPREAD.lichessRapid);
  if (r.source === "chesscom" && r.timeClass === "blitz") return out("chesscom_blitz", chesscomRapidFromBlitz(r.value), SPREAD.chesscomRapid);
  if (r.source === "lichess" && r.timeClass === "blitz") return out("lichess_blitz", chesscomRapidFromLichessBlitz(r.value), SPREAD.lichessBlitz);
  return undefined;
}

/** The latest rating of the player, preferring rapid games (the bands' own time class), then blitz. */
export function latestRating(games: { timeClass: string; source: Source; rating?: number; endTime?: number }[]): { value: number; source: Source; timeClass: TimeClass } | undefined {
  for (const tc of ["rapid", "blitz"]) {
    let best: { value: number; source: Source; timeClass: TimeClass; endTime: number } | undefined;
    for (const g of games) {
      if (g.timeClass !== tc || g.rating === undefined) continue;
      if (!best || (g.endTime ?? 0) > best.endTime) best = { value: g.rating, source: g.source, timeClass: tc as TimeClass, endTime: g.endTime ?? 0 };
    }
    if (best) return { value: best.value, source: best.source, timeClass: best.timeClass };
  }
  return undefined;
}

const GRADES = new Set(["A", "B"]);

/**
 * The plan from the report's recommendations. `bandId` decides whether an opening recommendation
 * becomes the safe-opening category or a link to the repertoire fixes; without a band it counts as
 * safe opening only where some band has it, i.e. it is kept as a pick and the page filters it.
 */
export function workbookPlan(
  input: { recommendations?: Recommendation[]; findings?: Finding[]; profile?: Profile },
  rating: { value: number; source: Source; timeClass: TimeClass } | undefined,
): WorkbookPlan {
  const plan: WorkbookPlan = { version: WORKBOOK_PLAN_VERSION, picks: [], skipped: [], sets: [] };
  const band = guessBand(rating);
  if (band) plan.band = band;
  const classes = new Map<string, ProfileClass>((input.profile?.classes ?? []).map((c) => [c.id, c]));
  const tauOf = (id: string) => (classes.has(id) ? classes.get(id)!.tau : undefined);
  const findings = new Map((input.findings ?? []).map((f) => [f.id, f]));
  const withOpening = band ? categoriesFor(bandById(band.id)).includes("opening") : true;
  for (const r of [...(input.recommendations ?? [])].sort((a, b) => a.rank - b.rank)) {
    const f = findings.get(r.findingId);
    if (!f) continue;
    const base = { findingId: f.id, rank: r.rank, basis: r.basis };
    const set = setFor(f, r.rank, tauOf);
    if (set) plan.sets.push(set);
    const cat = categoryFor(f, tauOf);
    if (cat === undefined) { plan.skipped.push({ ...base, reason: "no_category" }); continue; }
    if (cat === "no_spread" || cat === "not_personal") { plan.skipped.push({ ...base, reason: cat, ...(f.kind === "profile_gap" ? { classId: f.key } : {}) }); continue; }
    if (cat === "opening" && !withOpening) { plan.skipped.push({ ...base, category: "opening", reason: "repertoire" }); continue; }
    if (cat === "repertoire") continue;
    if (plan.picks.some((p) => p.category === cat)) { plan.skipped.push({ ...base, category: cat, reason: "duplicate" }); continue; }
    const gapNums =
      f.kind === "profile_gap" && GRADES.has(String(f.params.grade))
        ? { gap: Number(f.params.gap), ci95: [Number(f.params.ciLow), Number(f.params.ciHigh)] as [number, number], grade: f.params.grade as "A" | "B", ...(f.params.detectableGap !== undefined ? { detectableGap: Number(f.params.detectableGap) } : {}) }
        : {};
    plan.picks.push({
      category: cat,
      rank: r.rank,
      findingId: f.id,
      kind: f.kind,
      key: f.key,
      ...(r.basis ? { basis: r.basis } : {}),
      occurrences: r.reason.occurrences,
      games: r.reason.games,
      gamesAnalysed: r.reason.gamesAnalysed,
      impact: r.reason.impact,
      ...(r.reason.level ? { level: r.reason.level } : {}),
      ...gapNums,
      positions: (r.prescription.positions.length ? r.prescription.positions : f.evidence).slice(0, WORKBOOK_EVIDENCE),
    });
  }
  // Weaker areas the workbook may not recommend: say so instead of staying silent.
  for (const a of NO_SPREAD_AREAS) {
    const c = classes.get(a.classId);
    if (!c || c.insufficient || c.tau !== null || c.direction !== "weaker" || !c.grade || !GRADES.has(c.grade)) continue;
    if (plan.skipped.some((s) => s.classId === a.classId)) continue;
    plan.skipped.push({ classId: a.classId, category: a.category, reason: "no_spread", gap: c.gap, ci95: c.ci95, grade: c.grade, decisions: c.decisions });
  }
  return plan;
}

/** The order of a band's categories with a plan: mapped recommendations first (those the band has), then the default order. */
export function planOrder(bandId: string, plan: WorkbookPlan | undefined): LibraryCategory[] {
  const b = bandById(bandId);
  const has = new Set(categoriesFor(b));
  const first = (plan?.picks ?? []).map((p) => p.category).filter((c) => has.has(c));
  return [...first, ...defaultOrder(b).filter((c) => has.has(c) && !first.includes(c))];
}

/** Structural subset of FolioData the plan needs (also for saved studies, recomputed on load). */
export interface FolioPlanInput {
  eloScale?: { shown: Source };
  profile?: Profile;
  findings?: Finding[];
  recommendations?: Recommendation[];
  games: { timeClass: string; color: "white" | "black"; white: { rating?: number }; black: { rating?: number }; endTime?: number }[];
}

export function planFromFolio(data: FolioPlanInput): WorkbookPlan {
  const source: Source = data.eloScale?.shown ?? "pgn";
  const rating = latestRating(data.games.map((g) => ({ timeClass: g.timeClass, source, rating: (g.color === "white" ? g.white : g.black).rating, endTime: g.endTime })));
  return workbookPlan({ recommendations: data.recommendations, findings: data.findings, profile: data.profile }, rating);
}
