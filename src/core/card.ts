// Player card: the page before the preface. Who the player is on five style axes
// (attack, trading, pieces, caution, pace) against players at their level / opponents,
// a player type scored from the style traits, performance highlights vs opponents (A/B only),
// and where the points go. No new statistic: every value comes from the report's profile.
// The interface writes the words (public/folio/card.js); here are only data and rules.
import type { AnalyzedGame } from "./analyze";
import type { Category } from "./classify";
import type { PairedStat, Profile, ProfileClass } from "./profile";
import type { Report } from "./report";
import { STYLE_TRAIT_Z, type StyleAttribute, type StyleTrait } from "./style";
import type { Color, GameResult, Source, TimeClass } from "./types";

/** Bump when the card's shape changes so saved studies can refresh it on load. */
export const CARD_VERSION = 2;

/** The five style axes of the pentagon, in drawing order (clockwise from the top). */
export const CARD_AXES = ["attack", "trades", "pieces", "caution", "pace"] as const;
export type CardAxisId = (typeof CARD_AXES)[number];
export type StyleAxisId = Exclude<CardAxisId, "pace">;

/** Performance classes surfaced in the card's prose and links when graded A or B. */
export const CARD_PERFORMANCE_AXES = ["phase:opening", "phase:middlegame", "phase:endgame", "demand:forcing", "demand:quiet"] as const;
export type CardPerformanceId = (typeof CARD_PERFORMANCE_AXES)[number];

/** Style and pace axis thresholds: |z| >= 3 confirmed (step ±2), >= 2 suggestive (step ±1). */
export const CARD_CONFIRMED_Z = STYLE_TRAIT_Z;
export const CARD_SUGGESTIVE_Z = 2;
/** Minimum games with clock data for the pace axis. */
export const CARD_MIN_CLOCK_GAMES = 10;
/** The sentence names where the points go only when one category takes this share or more. */
export const CARD_MAIN_LOSS = 0.4;
/** At most this many style traits in the sentence. */
export const CARD_MAX_TRAITS = 3;

export type CardAxisState = "confirmed" | "suggestive" | "neutral" | "insufficient" | "missing";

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
  /** confirmed = |z| >= 3, suggestive = |z| >= 2, neutral = within noise, insufficient = not enough data, missing = not computed. */
  state: CardAxisState;
  /** Outwards ("high") = more of this axis than level/opponents; inwards ("low") = less. */
  direction?: "high" | "low";
  /** Where the vertex sits: 0 on the reference line, ±1 for suggestive, ±2 for confirmed. */
  step: -2 | -1 | 0 | 1 | 2;
  /** Signed composite z-score along the axis (>0 = outwards/high, <0 = inwards/low). */
  z?: number;
  /** Top supporting metrics (sorted by |z|), for the tap explanation and numbers drawer. */
  drivers: CardAxisDriver[];
  /** Games with data (used on pace when insufficient). */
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

export type BoardPlayerTypeId = "attacker" | "simplifier" | "manoeuvrer" | "pawn_stormer" | "structural" | "cautious" | "active_king";
export type PlayerTypeId = BoardPlayerTypeId | "instinctive" | "deliberate" | "balanced";

/**
 * Disjoint partition of all 15 style attributes across the four board axes.
 * Sign +1 pulls the vertex outwards ("high"); -1 pulls it inwards ("low").
 */
export const STYLE_AXIS_COMPONENTS: Record<StyleAxisId, readonly [StyleAttribute, 1 | -1][]> = {
  attack: [["check", 1], ["advance", 1], ["king_side_pawn_move", 1]],
  trades: [["equal_trade", 1], ["queen_trade", 1], ["capture", 1]],
  pieces: [["knight_move", 1], ["bishop_move", 1], ["rook_move", 1], ["queen_move", 1], ["pawn_move", -1]],
  caution: [["retreat", 1], ["castling", 1], ["to_attacked_square", -1], ["king_move", -1]],
};

/** Clock metrics for the pace axis. Sign +1 = faster than opponents (outwards). */
export const PACE_AXIS_COMPONENTS: readonly [string, 1 | -1][] = [
  ["share_moves_under_1_5s", 1],
  ["time_per_move_opening", -1],
  ["time_per_move_middlegame", -1],
  ["time_per_move_endgame", -1],
];

const BOARD_TYPE_ORDER: readonly BoardPlayerTypeId[] = [
  "attacker",
  "simplifier",
  "manoeuvrer",
  "pawn_stormer",
  "structural",
  "cautious",
  "active_king",
];

type TraitWeights = Partial<Record<BoardPlayerTypeId, number>>;

/**
 * Scoring weights for every (attribute, more/less) trait. Every one of the 30 possible
 * traits contributes positive weight to at least one board type, so any player with at
 * least one confirmed trait always receives a clear archetype.
 */
export const PLAYER_TYPE_WEIGHTS: Record<StyleAttribute, { more: TraitWeights; less: TraitWeights }> = {
  check: { more: { attacker: 1.2 }, less: { cautious: 0.8 } },
  to_attacked_square: { more: { attacker: 1.1 }, less: { cautious: 1.1 } },
  advance: { more: { attacker: 1.0 }, less: { cautious: 0.9 } },
  king_side_pawn_move: { more: { pawn_stormer: 1.4, attacker: 0.6 }, less: { cautious: 0.8 } },
  equal_trade: { more: { simplifier: 1.3 }, less: { manoeuvrer: 1.1 } },
  queen_trade: { more: { simplifier: 1.3 }, less: { manoeuvrer: 0.9 } },
  capture: { more: { simplifier: 0.9, attacker: 0.4 }, less: { manoeuvrer: 1.0 } },
  pawn_move: { more: { structural: 1.3 }, less: { manoeuvrer: 1.1 } },
  knight_move: { more: { manoeuvrer: 1.0 }, less: { structural: 0.6 } },
  bishop_move: { more: { manoeuvrer: 1.0 }, less: { structural: 0.6 } },
  rook_move: { more: { manoeuvrer: 0.9 }, less: { structural: 0.6 } },
  queen_move: { more: { attacker: 0.7, manoeuvrer: 0.6 }, less: { simplifier: 0.6 } },
  retreat: { more: { cautious: 1.2, manoeuvrer: 0.5 }, less: { attacker: 0.8 } },
  castling: { more: { cautious: 1.2 }, less: { active_king: 0.8, attacker: 0.5 } },
  king_move: { more: { active_king: 1.4 }, less: { cautious: 0.7 } },
};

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
    /** Absent only when neither style nor pace was computed. */
    type?: PlayerTypeId;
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
function resolveAxisScore(entries: { signedZ: number; driver: CardAxisDriver }[], id: CardAxisId): CardAxis {
  if (!entries.length) return { id, state: "missing", step: 0, drivers: [] };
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
  if (abs >= CARD_CONFIRMED_Z) {
    return { id, state: "confirmed", direction: dir, step: dir === "high" ? 2 : -2, z: r2(score), drivers: pickDrivers(true) };
  }
  if (abs >= CARD_SUGGESTIVE_Z) {
    return { id, state: "suggestive", direction: dir, step: dir === "high" ? 1 : -1, z: r2(score), drivers: pickDrivers(true) };
  }
  return { id, state: "neutral", step: 0, z: r2(score), drivers: pickDrivers(false) };
}

function styleAxis(id: StyleAxisId, byAttr: Map<StyleAttribute, StyleTrait>): CardAxis {
  const entries: { signedZ: number; driver: CardAxisDriver }[] = [];
  for (const [attr, sign] of STYLE_AXIS_COMPONENTS[id]) {
    const t = byAttr.get(attr);
    if (!t) continue;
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
  return resolveAxisScore(entries, id);
}

function paceAxis(paired: PairedStat[]): CardAxis {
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
  if (!entries.length) return { id: "pace", state: "insufficient", step: 0, drivers: [], games: maxGames };
  return { ...resolveAxisScore(entries, "pace"), games: maxGames };
}

/** Classifies the player from confirmed style traits and pace; never returns undefined when style is present. */
export function classifyPlayerType(traits: CardTrait[], pace: "faster" | "slower" | undefined, hasStyle: boolean): PlayerTypeId | undefined {
  if (!hasStyle && !pace) return undefined;
  if (!traits.length) {
    if (pace === "faster") return "instinctive";
    if (pace === "slower") return "deliberate";
    return "balanced";
  }
  const scores: Record<BoardPlayerTypeId, number> = {
    attacker: 0,
    simplifier: 0,
    manoeuvrer: 0,
    pawn_stormer: 0,
    structural: 0,
    cautious: 0,
    active_king: 0,
  };
  for (const t of traits) {
    const w = PLAYER_TYPE_WEIGHTS[t.attribute][t.more ? "more" : "less"];
    const mag = Math.abs(t.zControlled);
    for (const [k, weight] of Object.entries(w) as [BoardPlayerTypeId, number][]) {
      scores[k] += weight * mag;
    }
  }
  let best: BoardPlayerTypeId = BOARD_TYPE_ORDER[0];
  for (const id of BOARD_TYPE_ORDER) if (scores[id] > scores[best]) best = id;
  return scores[best] > 0 ? best : "balanced";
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
  const pace = paceAxis(P.clock?.paired ?? []);
  const axes: CardAxis[] = [
    styleAxis("attack", byAttr),
    styleAxis("trades", byAttr),
    styleAxis("pieces", byAttr),
    styleAxis("caution", byAttr),
    pace,
  ];
  const traits: CardTrait[] = P.style
    .filter(isEffectiveTrait)
    .map((t) => ({ attribute: t.attribute, more: t.controlled > 0, zControlled: t.zControlled }));
  const paceDir: "faster" | "slower" | undefined =
    pace.state === "confirmed" ? (pace.direction === "high" ? "faster" : "slower") : undefined;
  return {
    axes,
    type: classifyPlayerType(traits, paceDir, P.style.length > 0),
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
