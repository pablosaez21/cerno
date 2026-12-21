// What to do first in the workbook, from a study. A rule table, never a language model: each
// rule reads one profile class (the player against the opponents of the same games, with its 95%
// interval, grade and detectable gap) and points to one workbook category. A rule fires only when
// the class has enough decisions and the player is weaker than the opponents with grade A or B.
// Without a fired rule the band's default order stays. The band itself comes from the study's
// latest rating through a declared conversion; the player can always change it.
import { bandById, bandFor, categoriesFor, CHESSCOM_RAPID_TO_LICHESS_RAPID, defaultOrder, lichessWindow, type Band, type LibraryCategory } from "./library";
import type { Profile, ProfileClass } from "./profile";
import type { Source, TimeClass } from "./types";

/** Bump when the plan's shape or rules change, so saved studies recompute it on load. */
export const WORKBOOK_PLAN_VERSION = 1;

/**
 * The rule table. `reads` says in words what the class measures (REPORT.md, "Workbook plan").
 * - defense: positions with a single good move (`choice:one_good`): the workbook's defence asks
 *   for the move that holds where the natural one loses.
 * - attack: positions whose best move is a capture or a check (`demand:forcing`).
 * - endgame: endgame phase (`phase:endgame`).
 * - opening: opening phase (`phase:opening`), only in bands below 1200 (safe opening).
 * - strategy: positions whose best move is quiet (`demand:quiet`), only from 1200.
 * "No clue" has no class of its own: it is never recommended, it stays in the default order.
 */
export const WORKBOOK_RULES: readonly { category: LibraryCategory; classId: string }[] = [
  { category: "defense", classId: "choice:one_good" },
  { category: "attack", classId: "demand:forcing" },
  { category: "endgame", classId: "phase:endgame" },
  { category: "opening", classId: "phase:opening" },
  { category: "strategy", classId: "demand:quiet" },
];

/** Positions shown with each recommendation (the class's own evidence, first ones). */
export const WORKBOOK_EVIDENCE = 6;

export interface WorkbookPick {
  category: LibraryCategory;
  classId: string;
  /** Player minus opponents, Elo (negative = weaker). A difference: no scale offset applies. */
  gap: number;
  ci95: [number, number];
  grade: "A" | "B";
  detectableGap?: number;
  decisions: number;
  evidence: { gameId: string; ply: number }[];
}

/** Why a rule did not fire: too few decisions, a grade C gap, or the player is not weaker there. */
export interface WorkbookSkip {
  category: LibraryCategory;
  classId: string;
  reason: "insufficient" | "unresolved" | "not_weaker" | "missing";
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
  /** Fired rules, strongest first (grade A before B, then larger gap). Every band's categories; the page keeps the band's. */
  picks: WorkbookPick[];
  skipped: WorkbookSkip[];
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

function judge(rule: (typeof WORKBOOK_RULES)[number], c: ProfileClass | undefined): WorkbookPick | WorkbookSkip {
  const base = { category: rule.category, classId: rule.classId };
  if (!c) return { ...base, reason: "missing" };
  if (c.insufficient || c.gap === undefined || !c.ci95 || !c.grade) return { ...base, reason: "insufficient", decisions: c.decisions };
  const nums = { gap: c.gap, ci95: c.ci95, grade: c.grade, decisions: c.decisions };
  if (c.grade === "C") return { ...base, reason: "unresolved", ...nums };
  if (c.gap >= 0) return { ...base, reason: "not_weaker", ...nums };
  return { ...base, gap: c.gap, ci95: c.ci95, grade: c.grade, detectableGap: c.detectableGap, decisions: c.decisions, evidence: (c.evidence ?? []).slice(0, WORKBOOK_EVIDENCE) };
}

export function workbookPlan(profile: Profile | undefined, rating: { value: number; source: Source; timeClass: TimeClass } | undefined): WorkbookPlan {
  const plan: WorkbookPlan = { version: WORKBOOK_PLAN_VERSION, picks: [], skipped: [] };
  const band = guessBand(rating);
  if (band) plan.band = band;
  if (!profile) return plan;
  const byId = new Map<string, ProfileClass>([...profile.classes, ...(profile.combined ?? [])].map((c) => [c.id, c]));
  for (const rule of WORKBOOK_RULES) {
    const r = judge(rule, byId.get(rule.classId));
    if ("reason" in r) plan.skipped.push(r);
    else plan.picks.push(r);
  }
  plan.picks.sort((a, b) => (a.grade === b.grade ? a.gap - b.gap : a.grade === "A" ? -1 : 1));
  return plan;
}

/** The order of a band's categories with a plan: fired rules first (those the band has), then the default order. */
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
  games: { timeClass: string; color: "white" | "black"; white: { rating?: number }; black: { rating?: number }; endTime?: number }[];
}

export function planFromFolio(data: FolioPlanInput): WorkbookPlan {
  const source: Source = data.eloScale?.shown ?? "pgn";
  const rating = latestRating(data.games.map((g) => ({ timeClass: g.timeClass, source, rating: (g.color === "white" ? g.white : g.black).rating, endTime: g.endTime })));
  return workbookPlan(data.profile, rating);
}
