// What to train: the rule table (never a language model) and which findings become recommendations.
import type { GamePattern } from "../classify";
import type { EndgameType } from "../phase";
import type { Profile } from "../profile";
import type { Motif, TacticTag } from "../tactics";
import { ONE_MOVE_BLUNDER_PRIORITY_IMPACT, RECOMMENDATION_MAX_OVERLAP } from "./constants";
import type { ReportContext } from "./context";
import type { Finding, FindingKind, Prescription, Recommendation, RecommendationBasis } from "./types";
import { keyOf } from "./util";

/** Findings of the peer profile (version 3). */
const PROFILE_KINDS = new Set<FindingKind>(["profile_gap", "style_trait", "repertoire_leak"]);
const ONE_MOVE_BLUNDER_TAGS = new Set<TacticTag>(["hanging_piece", "missed_capture", "allowed_mate", "missed_mate"]);

const ENDGAME_THEMES: Record<EndgameType, string[]> = {
  pawn: ["pawnEndgame"],
  rook: ["rookEndgame"],
  minor: ["bishopEndgame", "knightEndgame"],
  queen: ["queenEndgame"],
  rook_minor: ["rookEndgame", "endgame"],
  mixed: ["endgame"],
};

/** Rule table: finding -> training. */
export function prescribe(f: Finding): Prescription {
  const base = { area: f.area, positions: f.evidence.slice(0, 10), params: {} as Prescription["params"] };
  const motif = (m: Motif) => Number(f.params[m] ?? 0) * 2 >= f.occurrences;
  switch (f.kind) {
    case "tactic_tag": {
      const tag = f.key as TacticTag;
      const backRank = motif("back_rank_mate") ? ["backRankMate"] : [];
      const fork = motif("fork") ? ["fork"] : [];
      const table: Record<TacticTag, Pick<Prescription, "methods" | "themes">> = {
        hanging_piece: { methods: ["blunder_check", "puzzles", "own_positions"], themes: ["hangingPiece"] },
        missed_capture: { methods: ["puzzles", "own_positions"], themes: ["hangingPiece"] },
        allowed_mate: { methods: ["blunder_check", "puzzles", "own_positions"], themes: ["mateIn1", "mateIn2", ...backRank] },
        missed_mate: { methods: ["puzzles", "own_positions"], themes: ["mateIn1", "mateIn2", ...backRank] },
        allowed_tactic: { methods: ["blunder_check", "puzzles", "own_positions"], themes: fork.length ? fork : ["mix"] },
        missed_tactic: { methods: ["puzzles", "own_positions"], themes: fork.length ? fork : ["mix"] },
      };
      return { ...base, ...table[tag] };
    }
    case "repeated_mistake":
      return { ...base, methods: ["repertoire_fix"], themes: [], params: { fen: String(f.params.fen), played: String(f.params.played), best: f.params.best as string | undefined } };
    case "opening_line":
      return { ...base, methods: ["repertoire_study", "review_games"], themes: [], params: { family: String(f.params.family), color: String(f.params.color) } };
    case "endgame_type":
      return { ...base, methods: ["endgame_theory", "own_positions"], themes: ENDGAME_THEMES[f.key as EndgameType] };
    case "strategy_errors":
      return { ...base, methods: ["review_games", "own_positions"], themes: [] };
    case "game_pattern": {
      const p = f.key as GamePattern;
      if (p === "winning_endgame_not_converted" || p === "advantage_not_converted") return { ...base, methods: ["convert_advantage", "review_games"], themes: p === "winning_endgame_not_converted" ? ["endgame"] : [] };
      if (p === "equal_endgame_lost") return { ...base, methods: ["defend_endgames", "endgame_theory"], themes: ["endgame"] };
      if (p === "lost_on_time") return { ...base, methods: ["time_management"], themes: [] };
      if (p === "lost_with_time_left") return { ...base, methods: ["slow_down_critical"], themes: [] };
      return { ...base, methods: ["review_games"], themes: [] };
    }
    case "clock":
      return { ...base, methods: f.key === "fast_critical" ? ["slow_down_critical"] : ["time_management"], themes: [] };
    case "style_trait":
      return { ...base, methods: ["own_positions", "review_games"], themes: [], params: { attribute: f.key } };
    case "repertoire_leak":
      return { ...base, methods: ["repertoire_fix"], themes: [], params: { fen: String(f.params.fen), played: String(f.params.played), best: f.params.best as string | undefined, favouritePlus400: f.params.favouritePlus400 as string | undefined } };
    case "profile_gap": {
      // Section 6 of the plan: one entry per profile class.
      const table: Record<string, Pick<Prescription, "methods" | "themes">> = {
        "phase:opening": { methods: ["repertoire_fix", "repertoire_study"], themes: [] },
        "phase:middlegame": { methods: ["own_positions", "review_games"], themes: [] },
        "phase:endgame": { methods: ["endgame_theory", "play_vs_maia"], themes: ["endgame"] },
        "standing:ahead": { methods: ["convert_advantage", "play_vs_maia"], themes: [] },
        "standing:behind": { methods: ["defend_endgames", "play_vs_maia"], themes: [] },
        "standing:level": { methods: ["blunder_check", "own_positions"], themes: [] },
        "demand:forcing": { methods: ["puzzles", "own_positions"], themes: ["mix"] },
        "demand:pawn": { methods: ["own_positions", "review_games"], themes: [] },
        "demand:piece": { methods: ["own_positions", "review_games"], themes: [] },
        "choice:one_good": { methods: ["puzzles"], themes: ["mix"] },
        "choice:several_good": { methods: ["own_positions"], themes: [] },
        "clock:>=60": { methods: ["own_positions"], themes: [] },
        "clock:30-60": { methods: ["time_management", "own_positions"], themes: [] },
        "clock:<30": { methods: ["time_management", "puzzles"], themes: ["short"] },
      };
      return { ...base, ...(table[f.key] ?? { methods: ["own_positions"], themes: [] }), params: { class: f.key, gap: f.params.gap as number, grade: f.params.grade as string } };
    }
  }
}

/** Classes too broad to train (about 90% of all decisions): never recommendation targets. */
const TOO_BROAD = new Set(["choice:several_good", "clock:>=60"]);

/**
 * Plan 3.12: per family, the weakest class graded A or B (choice:several_good
 * excluded: too broad to train; classes without real between-player spread in
 * V4 excluded); grade A before B, then by z ascending.
 */
export function profileTargets(classes: { id: string; family: string; insufficient?: boolean; direction?: string; grade?: string; z?: number; tau?: number | null }[]): string[] {
  const out: { id: string; grade: string; z: number }[] = [];
  for (const family of ["phase", "standing", "demand", "choice", "clock"]) {
    const c = classes
      // tau === null: external players show no real between-player spread in this class (V4).
      .filter((x) => x.family === family && !TOO_BROAD.has(x.id) && !x.insufficient && x.tau !== null && x.direction === "weaker" && (x.grade === "A" || x.grade === "B"))
      .sort((a, b) => a.z! - b.z!)[0];
    if (c) out.push({ id: c.id, grade: c.grade!, z: c.z! });
  }
  return out.sort((a, b) => (a.grade === b.grade ? a.z - b.z : a.grade === "A" ? -1 : 1)).map((x) => x.id);
}

/**
 * Orders candidate findings for version-3 recommendations:
 * 1. Confirmed (grade A) profile gaps vs opponents.
 * 2. Heavy 1-move tactical blunders (hanging pieces, missed free captures, short mates)
 *    with impact >= ONE_MOVE_BLUNDER_PRIORITY_IMPACT.
 * 3. Suggestive (grade B) profile gaps vs opponents.
 * 4. Remaining level-typical findings ordered by next-level avoidable loss per game (then impact).
 */
export function orderV3Recommendations(findings: Finding[], targetIds: string[], gamesAnalysed: number): Finding[] {
  const targets = targetIds
    .map((id) => findings.find((x) => x.id === `profile:${id}`))
    .filter((f): f is Finding => !!f);
  const confirmed = targets.filter((f) => f.params.grade === "A");
  const suggestive = targets.filter((f) => f.params.grade !== "A");
  const perGameNext = (f: Finding) => (f.level?.nextLevelLoss ?? 0) / Math.max(1, gamesAnalysed);
  const heavyOneMove = findings
    .filter((f) => f.kind === "tactic_tag" && ONE_MOVE_BLUNDER_TAGS.has(f.key as TacticTag) && f.impact >= ONE_MOVE_BLUNDER_PRIORITY_IMPACT)
    .sort((a, b) => perGameNext(b) - perGameNext(a) || b.impact - a.impact);
  const heavyIds = new Set(heavyOneMove.map((f) => f.id));
  const fill = findings
    .filter((f) => !PROFILE_KINDS.has(f.kind) && !heavyIds.has(f.id))
    .sort((a, b) => perGameNext(b) - perGameNext(a) || b.impact - a.impact);
  return [...confirmed, ...heavyOneMove, ...suggestive, ...fill];
}

/** The recommendations of the report, and the other two orders kept for comparison (`rankings`). */
export function recommendations(ctx: ReportContext, findings: Finding[], profile: Profile | undefined): { chosen: Recommendation[]; legacy: Recommendation[]; byAvoidableLoss?: { findings: Finding[]; recommendations: Recommendation[] } } {
  const { games, peers, decisionByKey } = ctx;
  const N = games.length;
  const oppElo = median((peers?.decisions ?? []).filter((d) => d.mover === "opponent").map((d) => d.elo));
  const attachProfileExtras = (rec: Recommendation, f: Finding) => {
    const cls = f.key;
    if (cls === "phase:opening" && profile) {
      const fixes = profile.repertoire.flatMap((n) => n.moves.filter((m) => m.leak).flatMap((m) => m.evidence.slice(0, 1)));
      rec.prescription.positions = [...fixes, ...rec.prescription.positions].slice(0, 10);
      rec.prescription.params.repertoireFixes = fixes.length;
    }
    if (rec.prescription.methods.includes("play_vs_maia") && peers) {
      const goal: "win" | "draw" = cls === "standing:behind" ? "draw" : "win";
      rec.prescription.drills = f.evidence.slice(0, 10).map((e) => {
        const d = decisionByKey.get(keyOf(e))!;
        return { fen: d.fen, side: d.color, goal, maiaElo: oppElo, sourceGameId: e.gameId, ply: e.ply };
      });
    }
  };
  const basisOf = (f: Finding): RecommendationBasis | undefined =>
    !profile ? undefined : f.kind === "profile_gap" ? (f.params.grade === "A" ? "confirmed_vs_opponents" : "suggestive_vs_opponents") : "level_typical";
  /** The first three of `ordered`, skipping heavy overlaps. */
  const recommend = (ordered: Finding[]): Recommendation[] => {
    const out: Recommendation[] = [];
    const used: Set<string>[] = [];
    for (const f of ordered) {
      if (out.length >= 3) break;
      const keys = new Set(f.evidence.map(keyOf));
      const overlaps = used.some((u) => [...keys].filter((k) => u.has(k)).length / keys.size > RECOMMENDATION_MAX_OVERLAP);
      if (overlaps) continue;
      used.push(keys);
      out.push({
        rank: out.length + 1,
        findingId: f.id,
        prescription: prescribe(f),
        reason: { occurrences: f.occurrences, games: f.games, winLoss: f.winLoss, impact: f.impact, gamesAnalysed: N, level: f.level },
        basis: basisOf(f),
      });
      if (f.kind === "profile_gap") attachProfileExtras(out[out.length - 1], f);
    }
    return out;
  };
  const legacy = recommend(findings.filter((f) => !PROFILE_KINDS.has(f.kind)));
  const byAvoidable = peers && [...findings].filter((f) => f.level).sort((a, b) => b.level!.avoidableLoss - a.level!.avoidableLoss);
  return {
    chosen: profile ? recommend(orderV3Recommendations(findings, profileTargets([...profile.classes, ...profile.clock.classes]), N)) : legacy,
    legacy,
    byAvoidableLoss: byAvoidable && { findings: byAvoidable, recommendations: recommend(byAvoidable) },
  };
}

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;
