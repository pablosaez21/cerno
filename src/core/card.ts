// Player card: the page before the preface. The default chart uses phase
// rates, skill evidence and aggression. The optional Elo-adjusted view uses
// four performance axes and one style axis (aggression), a player type (the area
// that stands out from the player's own level, crossed with aggression), style traits,
// performance highlights (A/B only) and where the points go. Every value comes from the report's profile.
// The interface writes the words (public/folio/card.js); here are only data and rules.
import type { AnalyzedGame } from "./analyze";
import type { Category } from "./classify";
import type { PairedStat, Profile, ProfileClass } from "./profile";
import type { Report } from "./report";
import { benjaminiHochberg, BH_Q, normalCdf, POWER_FACTOR } from "./peer-stats";
import { STYLE_TRAIT_Z, type StyleAttribute, type StyleTrait } from "./style";
import type { Color, GameResult, Source, TimeClass } from "./types";

/** Bump when the card's shape changes so saved studies can refresh it on load. */
export const CARD_VERSION = 5;

/** Adjusted view only. Demand describes Stockfish's first move, never a chess skill. */
export const CARD_AXES = ["phase:opening", "demand:forcing", "phase:endgame", "aggression", "demand:quiet"] as const;
export type CardAxisId = (typeof CARD_AXES)[number];
export type CardPerformanceAxisId = Exclude<CardAxisId, "aggression">;

/** A performance vertex reaches the rim (or the centre) at this gap in Elo; the interval is clipped there. */
export const CARD_ELO_RIM = 300;
/** The aggression vertex reaches the rim (or the centre) at this controlled |z|. */
export const CARD_Z_RIM = 6;
/** Half-width of the aggression band in z units (95% interval). */
const Z95 = 1.96;

/** Performance classes surfaced in the card's prose and links when graded A or B. */
export const CARD_PERFORMANCE_AXES = ["phase:opening", "phase:middlegame", "phase:endgame", "demand:forcing", "demand:quiet"] as const;
export type CardPerformanceId = (typeof CARD_PERFORMANCE_AXES)[number];

/** Aggression and pace thresholds: |z| >= 3 confirmed (step ±2), >= 2 suggestive (step ±1). */
export const CARD_CONFIRMED_Z = STYLE_TRAIT_Z;
export const CARD_SUGGESTIVE_Z = 2;
/** Minimum games with clock data for the pace axis. */
export const CARD_MIN_CLOCK_GAMES = 10;
/** The sentence names where the points go only when one category takes this share or more. */
export const CARD_MAIN_LOSS = 0.4;
/** At most this many style traits in the sentence. */
export const CARD_MAX_TRAITS = 3;

/** confirmed = grade A or |z| >= 3; suggestive = grade B or |z| >= 2; unresolved = grade C (within noise, never "equal");
 * neutral = aggression |z| < 2; insufficient = under the minimum sample; missing = not computed. */
export type CardAxisState = "confirmed" | "suggestive" | "unresolved" | "neutral" | "insufficient" | "missing";

export interface CardAxisDriver {
  /** StyleAttribute or PairedStat id (e.g. "pawn_move", "share_moves_under_1_5s"). */
  id: string;
  /** True when the player does more of this raw metric than opponents / level. */
  more: boolean;
  /** Controlled z-score (raw sign of the metric). */
  z: number;
  /** Style attributes: observed and Maia-expected shares (0..1). */
  observed?: number;
  expected?: number;
  /** Clock metrics: player minus opponent mean (seconds, or share 0..1 for share_moves_under_1_5s). */
  mean?: number;
}

export interface CardAxis {
  id: CardAxisId;
  kind: "performance" | "style";
  state: CardAxisState;
  /** Only when confirmed or suggestive. Outwards ("high") = better than the opponents (performance) or more aggressive or faster (style). */
  direction?: "high" | "low";
  /** Where the vertex sits: 0 on the opponents' line, +1 at the rim, -1 at the centre (gap / CARD_ELO_RIM or z / CARD_Z_RIM, clipped). */
  position: number;
  /** The 95% interval on the same scale, clipped to [-1, 1]. Absent when insufficient or missing. */
  band?: [number, number];
  /** Performance: the class's gap vs the opponents (Elo), its 95% interval, grade, detectable gap and decisions. */
  gap?: number;
  ci95?: [number, number];
  grade?: "A" | "B" | "C";
  detectableGap?: number;
  decisions?: number;
  /** Style: signed composite z (>0 = more aggressive or faster) and its top supporting metrics. */
  z?: number;
  drivers: CardAxisDriver[];
}

/** Internal score of a style or clock composite. */
interface AxisScore {
  state: "confirmed" | "suggestive" | "neutral" | "insufficient" | "missing";
  direction?: "high" | "low";
  z?: number;
  drivers: CardAxisDriver[];
  games?: number;
}

export interface CardPerformance {
  id: CardPerformanceId;
  state: "confirmed" | "suggestive";
  direction: "weaker" | "stronger";
  gap: number;
  ci95: [number, number];
  grade: "A" | "B";
  detectableGap: number;
}

export interface CardTrait {
  attribute: StyleAttribute;
  more: boolean;
  zControlled: number;
}

/**
 * The player type: the area that stands out from the player's own level (`shape` grade A and
 * above), crossed with the aggression axis. `specialty: "none"` = every area was tested and none
 * stands out; `temper` is absent when aggression is neutral or not computed.
 */
export interface PlayerType {
  specialty: CardPerformanceAxisId | "none";
  temper?: "aggressive" | "restrained";
}

/** One area against the player's own overall gap. `paired` = same-bootstrap contrast; `independent` = older saved study, SDs added (covariance >= 0, so wider). */
export interface CardShape {
  id: CardPerformanceAxisId;
  state: "confirmed" | "suggestive" | "unresolved" | "insufficient";
  shape?: number;
  ci95?: [number, number];
  grade?: "A" | "B" | "C";
  z?: number;
  detectableShape?: number;
  method: "paired" | "independent";
}

/** Style attributes of the aggression axis; each pulls the vertex outwards when the player does more of it. */
export const AGGRESSION_COMPONENTS: readonly [StyleAttribute, 1 | -1][] = [
  ["check", 1],
  ["capture", 1],
  ["advance", 1],
  ["to_attacked_square", 1],
  ["king_side_pawn_move", 1],
];

/** Clock metrics for pace. Sign +1 = faster than opponents. */
export const PACE_AXIS_COMPONENTS: readonly [string, 1 | -1][] = [
  ["share_moves_under_1_5s", 1],
  ["time_per_move_opening", -1],
  ["time_per_move_middlegame", -1],
  ["time_per_move_endgame", -1],
];

export interface PlayerCard {
  version: typeof CARD_VERSION;
  player: string;
  /** Latest blitz rating when blitz games exist; else latest rating of any time class in the study. */
  rating?: { value: number; source: Source; timeClass: TimeClass; endTime?: number };
  /** Blitz games when any exist (the profile's sample); else all analysed games. */
  record: { games: number; win: number; draw: number; loss: number; timeClass: "blitz" | "all"; totalGames: number };
  /** Absent without a profile (no WebGPU, or under 30 blitz games). */
  profile?: {
    axes: CardAxis[];
    /** Pace is available in its own disclosure below the main comparison. */
    paceAxis: Omit<CardAxis, "id"> & { id: "pace" };
    /** Absent when no area could be compared with the player's own level. */
    type?: PlayerType;
    /** The four performance areas against the player's own overall gap, in CARD_AXES order. */
    shape: CardShape[];
    traits: CardTrait[];
    /** Confirmed faster or slower pace against the opponents (|z| >= 3 on the pace axis). */
    pace?: "faster" | "slower";
    /** Graded A or B performance classes vs opponents (only resolved signals). */
    performance: CardPerformance[];
  };
  /** The category that takes CARD_MAIN_LOSS or more of the win % lost, if any. */
  mainLoss?: { area: Category; share: number };
}

const r2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Whether a StyleTrait represents a real player deviation (not an opponent-only anomaly).
 * Re-checks full traits using the updated rule so already-saved studies benefit on load;
 * minimal fixtures without z/zOpponents fall back to `t.trait`.
 */
function isEffectiveTrait(t: StyleTrait): boolean {
  if (t.z === undefined || t.zOpponents === undefined) return t.trait;
  const sameDir = Math.sign(t.controlled) === Math.sign(t.z) && Math.abs(t.z) >= STYLE_TRAIT_Z;
  return Math.abs(t.zControlled) >= STYLE_TRAIT_Z && (Math.abs(t.zOpponents) < STYLE_TRAIT_Z || sameDir);
}

/** True when a style attribute's difference is driven only by opponents, not the player. */
function isOpponentOnly(t: StyleTrait): boolean {
  if (t.z === undefined || t.zOpponents === undefined) return false;
  if (Math.abs(t.zOpponents) < CARD_CONFIRMED_Z) return false;
  return !(Math.sign(t.controlled) === Math.sign(t.z) && Math.abs(t.z) >= CARD_SUGGESTIVE_Z);
}

/**
 * Combines signed z-scores on one axis without inflating significance by summing correlated
 * metrics: takes the strongest pull, damped by 0.5x of any opposing pull >= 2 so genuine
 * internal conflict settles near neutral while a dominant signal with a minor caveat survives.
 */
function resolveAxisScore(entries: { signedZ: number; driver: CardAxisDriver }[]): AxisScore {
  if (!entries.length) return { state: "missing", drivers: [] };
  let pos = 0;
  let neg = 0;
  for (const e of entries) {
    if (e.signedZ > pos) pos = e.signedZ;
    if (e.signedZ < neg) neg = e.signedZ;
  }
  const posWins = pos >= -neg;
  const dominant = posWins ? pos : neg;
  const opposing = posWins ? neg : pos;
  const score = Math.abs(opposing) >= CARD_SUGGESTIVE_Z ? dominant + 0.5 * opposing : dominant;
  const abs = Math.abs(score);
  const dir: "high" | "low" = score >= 0 ? "high" : "low";
  const pickDrivers = (onlyDir: boolean) => {
    const matching = onlyDir
      ? entries.filter((e) => (dir === "high" ? e.signedZ > 0 : e.signedZ < 0))
      : entries;
    const strong = matching.filter((e) => Math.abs(e.signedZ) >= 1.5);
    const list = strong.length ? strong : matching;
    return [...list].sort((a, b) => Math.abs(b.signedZ) - Math.abs(a.signedZ)).slice(0, 3).map((e) => e.driver);
  };
  if (abs >= CARD_CONFIRMED_Z) return { state: "confirmed", direction: dir, z: r2(score), drivers: pickDrivers(true) };
  if (abs >= CARD_SUGGESTIVE_Z) return { state: "suggestive", direction: dir, z: r2(score), drivers: pickDrivers(true) };
  return { state: "neutral", z: r2(score), drivers: pickDrivers(false) };
}

const clip = (x: number) => Math.max(-1, Math.min(1, x));
const r3 = (x: number) => Math.round(x * 1000) / 1000;

function aggressionAxis(byAttr: Map<StyleAttribute, StyleTrait>): CardAxis {
  const entries: { signedZ: number; driver: CardAxisDriver }[] = [];
  for (const [attr, sign] of AGGRESSION_COMPONENTS) {
    const t = byAttr.get(attr);
    if (!t || !t.decisions || t.opponentDecisions === 0) continue;
    const rawZ = isOpponentOnly(t) ? 0 : t.zControlled;
    entries.push({
      signedZ: sign * rawZ,
      driver: {
        id: attr,
        more: t.controlled >= 0,
        z: r2(rawZ),
        observed: t.observed,
        expected: t.expected,
      },
    });
  }
  return styleAxis("aggression", resolveAxisScore(entries));
}

function styleAxis<T extends "aggression" | "pace">(id: T, s: AxisScore) {
  const axis: Omit<CardAxis, "id"> & { id: T } = { id, kind: "style", state: s.state, position: 0, drivers: s.drivers };
  if (s.z === undefined) return axis;
  axis.z = s.z;
  if (s.direction) axis.direction = s.direction;
  axis.position = r3(clip(s.z / CARD_Z_RIM));
  axis.band = [r3(clip((s.z - Z95) / CARD_Z_RIM)), r3(clip((s.z + Z95) / CARD_Z_RIM))];
  return axis;
}

function performanceAxis(id: CardPerformanceAxisId, c: ProfileClass | undefined): CardAxis {
  if (!c) return { id, kind: "performance", state: "missing", position: 0, drivers: [] };
  if (c.insufficient || c.gap === undefined || !c.ci95 || !c.grade) {
    return { id, kind: "performance", state: "insufficient", position: 0, drivers: [], decisions: c.decisions };
  }
  const state = c.grade === "A" ? "confirmed" : c.grade === "B" ? "suggestive" : "unresolved";
  const axis: CardAxis = {
    id,
    kind: "performance",
    state,
    position: r3(clip(c.gap / CARD_ELO_RIM)),
    band: [r3(clip(c.ci95[0] / CARD_ELO_RIM)), r3(clip(c.ci95[1] / CARD_ELO_RIM))],
    gap: c.gap,
    ci95: c.ci95,
    grade: c.grade,
    detectableGap: c.detectableGap,
    decisions: c.decisions,
    drivers: [],
  };
  if (state !== "unresolved") axis.direction = c.gap >= 0 ? "high" : "low";
  return axis;
}

function paceScore(paired: PairedStat[]): AxisScore {
  const byId = new Map(paired.map((x) => [x.id, x]));
  const entries: { signedZ: number; driver: CardAxisDriver }[] = [];
  let maxGames = 0;
  for (const [metricId, sign] of PACE_AXIS_COMPONENTS) {
    const p = byId.get(metricId);
    if (!p) continue;
    if (p.games > maxGames) maxGames = p.games;
    if (p.games < CARD_MIN_CLOCK_GAMES || p.se <= 0) continue;
    entries.push({
      signedZ: sign * p.z,
      driver: { id: metricId, more: p.mean >= 0, z: r2(p.z), mean: p.mean },
    });
  }
  if (!entries.length) return { state: "insufficient", drivers: [], games: maxGames };
  return { ...resolveAxisScore(entries), games: maxGames };
}

const SHAPE_AXES = CARD_AXES.filter((id): id is CardPerformanceAxisId => id !== "aggression");
const Z80 = 1.2816;

/**
 * Shape of each area. New studies carry the paired bootstrap contrast (profile.shape); studies
 * saved before it get gap minus overall with the two SDs added (no covariance kept, and it is
 * positive for a subset of the same games, so this interval is wider, never narrower), graded
 * with the same Benjamini-Hochberg rule.
 */
export function cardShapes(P: Profile): CardShape[] {
  const stateOf = (g?: "A" | "B" | "C") => (g === "A" ? "confirmed" : g === "B" ? "suggestive" : "unresolved") as CardShape["state"];
  if (P.shape) {
    const byId = new Map(P.shape.map((x) => [x.id, x]));
    return SHAPE_AXES.map((id) => {
      const x = byId.get(id);
      if (!x || x.insufficient || x.shape === undefined || !x.grade) return { id, state: "insufficient", method: "paired" };
      return { id, state: stateOf(x.grade), shape: x.shape, ci95: x.ci95, grade: x.grade, z: x.z, detectableShape: x.detectableShape, method: "paired" };
    });
  }
  const byClass = new Map<string, ProfileClass>([...P.classes, ...(P.combined ?? [])].map((c) => [c.id, c]));
  const all = P.overall;
  const rows = SHAPE_AXES.map((id) => {
    const c = byClass.get(id);
    if (!c || !all || c.insufficient || all.insufficient || c.gap === undefined || all.gap === undefined || !c.sd || all.sd === undefined) return { id, p: NaN };
    const shape = c.gap - all.gap;
    const sd = Math.sqrt(c.sd ** 2 + all.sd ** 2);
    const z = shape / sd;
    return { id, shape, sd, z, p: 2 * (1 - normalCdf(Math.abs(z))), atEdge: !!(c.atEdge || all.atEdge) };
  });
  const tested = rows.filter((r) => Number.isFinite(r.p));
  const qs = benjaminiHochberg(tested.map((r) => r.p));
  return rows.map((r) => {
    const i = tested.indexOf(r);
    if (i < 0 || r.shape === undefined || r.sd === undefined || r.z === undefined) return { id: r.id, state: "insufficient", method: "independent" } as CardShape;
    const lo80 = r.shape - Z80 * r.sd, hi80 = r.shape + Z80 * r.sd;
    const grade = qs[i] <= BH_Q && !r.atEdge ? "A" : lo80 > 0 || hi80 < 0 ? "B" : "C";
    return {
      id: r.id,
      state: stateOf(grade),
      shape: Math.round(r.shape),
      ci95: [Math.round(r.shape - Z95 * r.sd), Math.round(r.shape + Z95 * r.sd)],
      grade,
      z: r2(r.z),
      detectableShape: Math.round(POWER_FACTOR * r.sd),
      method: "independent",
    };
  });
}

/** The type: the confirmed area furthest above the player's own level (largest z), and the aggression axis when confirmed or suggestive. */
export function classifyPlayerType(shapes: CardShape[], aggression: CardAxis | undefined): PlayerType | undefined {
  if (shapes.every((x) => x.state === "insufficient")) return undefined;
  const best = shapes.filter((x) => x.state === "confirmed" && (x.shape ?? 0) > 0).sort((a, b) => (b.z ?? 0) - (a.z ?? 0))[0];
  const type: PlayerType = { specialty: best ? best.id : "none" };
  if (aggression && (aggression.state === "confirmed" || aggression.state === "suggestive")) type.temper = aggression.direction === "high" ? "aggressive" : "restrained";
  return type;
}

/** Traits for the sentence: strongest first; "fewer captures" is dropped when "fewer equal trades" says it. */
function sentenceTraits(traits: CardTrait[]): CardTrait[] {
  let out = [...traits].sort((a, b) => Math.abs(b.zControlled) - Math.abs(a.zControlled));
  if (out.some((t) => t.attribute === "equal_trade" && !t.more)) out = out.filter((t) => !(t.attribute === "capture" && !t.more));
  return out.slice(0, CARD_MAX_TRAITS);
}

function performanceHighlights(P: Profile): CardPerformance[] {
  const byId = new Map<string, ProfileClass>([...P.classes, ...(P.combined ?? [])].map((c) => [c.id, c]));
  const out: CardPerformance[] = [];
  for (const id of CARD_PERFORMANCE_AXES) {
    const c = byId.get(id);
    if (!c || c.insufficient || (c.grade !== "A" && c.grade !== "B") || c.gap === undefined || !c.ci95) continue;
    out.push({
      id,
      state: c.grade === "A" ? "confirmed" : "suggestive",
      direction: c.gap < 0 ? "weaker" : "stronger",
      gap: c.gap,
      ci95: c.ci95,
      grade: c.grade,
      detectableGap: c.detectableGap ?? 0,
    });
  }
  return out;
}

function buildCardProfile(P: Profile): NonNullable<PlayerCard["profile"]> {
  const byAttr = new Map(P.style.map((t) => [t.attribute, t]));
  const byClass = new Map<string, ProfileClass>([...P.classes, ...(P.combined ?? [])].map((c) => [c.id, c]));
  const pace = paceScore(P.clock?.paired ?? []);
  const axes: CardAxis[] = CARD_AXES.map((id) => (id === "aggression" ? aggressionAxis(byAttr) : performanceAxis(id, byClass.get(id))));
  const traits: CardTrait[] = P.style
    .filter(isEffectiveTrait)
    .map((t) => ({ attribute: t.attribute, more: t.controlled > 0, zControlled: t.zControlled }));
  const paceDir: "faster" | "slower" | undefined =
    pace.state === "confirmed" ? (pace.direction === "high" ? "faster" : "slower") : undefined;
  const shape = cardShapes(P);
  return {
    axes,
    paceAxis: styleAxis("pace", pace),
    type: classifyPlayerType(shape, axes.find((a) => a.id === "aggression")),
    shape,
    traits: sentenceTraits(traits),
    pace: paceDir,
    performance: performanceHighlights(P),
  };
}

interface CardGameInput {
  timeClass: TimeClass;
  result: GameResult;
  source: Source;
  rating?: number;
  endTime?: number;
}

function buildCard(
  player: string,
  games: CardGameInput[],
  categories: Record<Category, { winLossShare: number }>,
  profile: Profile | undefined,
): PlayerCard {
  const blitz = games.filter((g) => g.timeClass === "blitz");
  const sample = blitz.length ? blitz : games;
  const record: PlayerCard["record"] = {
    games: sample.length,
    win: 0,
    draw: 0,
    loss: 0,
    timeClass: blitz.length ? "blitz" : "all",
    totalGames: games.length,
  };
  for (const g of sample) record[g.result]++;

  let rating: PlayerCard["rating"];
  for (const g of sample) {
    if (g.rating === undefined) continue;
    if (!rating || (g.endTime ?? 0) > (rating.endTime ?? 0)) {
      rating = { value: g.rating, source: g.source, timeClass: g.timeClass, endTime: g.endTime };
    }
  }
  const shares = (Object.entries(categories) as [Category, { winLossShare: number }][]).sort((a, b) => b[1].winLossShare - a[1].winLossShare);
  const top = shares[0];
  const card: PlayerCard = { version: CARD_VERSION, player, rating, record };
  if (top && top[1].winLossShare >= CARD_MAIN_LOSS) card.mainLoss = { area: top[0], share: top[1].winLossShare };
  if (profile) card.profile = buildCardProfile(profile);
  return card;
}

export function playerCard(report: Report, analyzed: AnalyzedGame[]): PlayerCard {
  const byId = new Map(analyzed.map((a) => [a.game.id, a.game]));
  const games: CardGameInput[] = report.games.map((g) => {
    const full = byId.get(g.id);
    const rating = full ? (full.playerColor === "white" ? full.white : full.black).rating : undefined;
    return { timeClass: g.timeClass, result: g.result, source: full?.source ?? g.source, rating, endTime: full?.endTime ?? g.endTime };
  });
  return buildCard(report.player.name, games, report.categories, report.profile);
}

/** Structural subset of FolioData needed to rebuild a card from a saved study in IndexedDB. */
export interface FolioCardInput {
  player: { name: string };
  eloScale?: { shown: Source };
  categories: Record<Category, { winLossShare: number }>;
  profile?: Profile;
  games: {
    timeClass: string;
    result: GameResult;
    color: Color;
    white: { rating?: number };
    black: { rating?: number };
    endTime?: number;
  }[];
}

/** Rebuilds the player card from saved FolioData (upgrades pre-v2 studies on load). */
export function cardFromFolio(data: FolioCardInput): PlayerCard {
  const source: Source = data.eloScale?.shown ?? "pgn";
  const games: CardGameInput[] = data.games.map((g) => ({
    timeClass: g.timeClass as TimeClass,
    result: g.result,
    source,
    rating: (g.color === "white" ? g.white : g.black).rating,
    endTime: g.endTime,
  }));
  return buildCard(data.player.name, games, data.categories, data.profile);
}
