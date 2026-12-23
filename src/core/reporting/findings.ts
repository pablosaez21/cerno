// Findings: patterns that repeat enough in the sample, each with the positions behind it.
import { positionKey } from "../chess";
import type { GamePattern, MoveAnalysis } from "../classify";
import type { Profile } from "../profile";
import { STYLE_ATTRIBUTES } from "../style";
import type { Motif } from "../tactics";
import { MIN_SAMPLE, OPENING_WEAK_EXIT, OPENING_WEAK_LOSS_PER_GAME, TIME_TROUBLE_RATE_RATIO } from "./constants";
import type { ReportContext } from "./context";
import type { Area, ClockStats, EvidenceRef, Finding, OpeningRow } from "./types";
import { isError, keyOf, ref, round, sum } from "./util";

/** Every finding of the sample, the most costly per game first. */
export function buildFindings(ctx: ReportContext, openings: OpeningRow[], clock: ClockStats, profile: Profile | undefined): Finding[] {
  const findings = [
    ...tacticTags(ctx),
    // Repertoire leaks replace the repeated-mistake findings.
    ...(profile ? [] : repeatedMistakes(ctx)),
    ...openingLines(ctx, openings),
    ...endgameTypes(ctx),
    ...strategyErrors(ctx),
    ...gamePatterns(ctx),
    ...clockMoves(ctx, clock),
    ...(profile ? [...profileGaps(ctx, profile), ...styleTraits(ctx, profile), ...repertoireLeaks(ctx, profile)] : []),
  ].sort((a, b) => b.impact - a.impact);
  for (const f of findings) f.level = ctx.levelSummary(f.evidence.map((e) => ctx.judgedByKey.get(keyOf(e))).filter((m): m is MoveAnalysis => !!m));
  return findings;
}

type FindingBase = Omit<Finding, "occurrences" | "games" | "winLoss" | "impact" | "evidence">;

/** The finding these moves make; none if they are fewer than the minimum sample. */
function fromMoves(ctx: ReportContext, base: FindingBase, ms: MoveAnalysis[], minGames: number = MIN_SAMPLE.games, minOcc: number = MIN_SAMPLE.occurrences): Finding[] {
  const games = new Set(ms.map((m) => m.gameId)).size;
  if (ms.length < minOcc || games < minGames) return [];
  const winLoss = sum(ms, (m) => m.loss);
  return [{ ...base, occurrences: ms.length, games, winLoss: round(winLoss, 1), impact: ctx.impactOf(winLoss), evidence: [...ms].sort((a, b) => b.loss - a.loss).map(ref) }];
}

function tacticTags(ctx: ReportContext): Finding[] {
  const tacticMoves = ctx.judged.filter((m) => m.category === "tactics" && m.tactic);
  return [...new Set(tacticMoves.map((m) => m.tactic!.tag))].flatMap((tag) => {
    const ms = tacticMoves.filter((m) => m.tactic!.tag === tag);
    const motifCount = (mo: Motif) => ms.filter((m) => m.tactic!.motifs.includes(mo)).length;
    const params: Finding["params"] = { fork: motifCount("fork"), back_rank_mate: motifCount("back_rank_mate") };
    if (tag === "allowed_mate" || tag === "missed_mate") params.mateIn1 = ms.filter((m) => m.tactic!.mateIn === 1).length;
    return fromMoves(ctx, { id: `tactics:${tag}`, area: "tactics", kind: "tactic_tag", key: tag, params }, ms);
  });
}

/** Same position, same move, several games. */
function repeatedMistakes(ctx: ReportContext): Finding[] {
  const groups = new Map<string, MoveAnalysis[]>();
  for (const m of ctx.judged.filter((x) => x.repeated)) {
    const k = `${positionKey(m.fenBefore)}|${m.played.uci}`;
    groups.set(k, [...(groups.get(k) ?? []), m]);
  }
  return [...groups].flatMap(([k, ms]) => {
    const first = ms[0];
    const params = { fen: first.fenBefore, played: first.played.san, best: first.best?.san, phase: first.phase };
    return fromMoves(ctx, { id: `repeated:${k}`, area: first.category!, kind: "repeated_mistake", key: first.played.uci, params }, ms, MIN_SAMPLE.repeatedGames, MIN_SAMPLE.repeatedGames);
  });
}

/** Opening lines that go badly. */
function openingLines(ctx: ReportContext, openings: OpeningRow[]): Finding[] {
  const out: Finding[] = [];
  for (const row of openings) {
    if (row.family === "?" || row.games < MIN_SAMPLE.openingGames) continue;
    const weakLoss = row.openingCategoryWinLoss / row.games >= OPENING_WEAK_LOSS_PER_GAME;
    const weakExit = row.avgWinAfterOpening !== undefined && row.avgWinAfterOpening <= OPENING_WEAK_EXIT;
    if (!weakLoss && !weakExit) continue;
    const gs = row.gameIds.map((id) => ctx.byId.get(id)!);
    const oms = gs.flatMap((g) => g.moves.filter((m) => m.judgement && m.category === "openings"));
    const exitDeficit = sum(gs, (g) => Math.max(0, 50 - (g.winAfterOpening ?? 50)));
    const winLoss = Math.max(row.openingCategoryWinLoss, exitDeficit);
    out.push({
      id: `openings:line:${row.family}:${row.color}`,
      area: "openings",
      kind: "opening_line",
      key: row.family,
      params: { family: row.family, color: row.color, score: row.score, avgWinAfterOpening: row.avgWinAfterOpening, weakLoss, weakExit },
      occurrences: row.games,
      games: row.games,
      winLoss: round(winLoss, 1),
      impact: ctx.impactOf(winLoss),
      evidence: oms.length ? [...oms].sort((a, b) => b.loss - a.loss).map(ref) : gs.map((g) => ({ gameId: g.game.id, ply: g.openingEnd })),
    });
  }
  return out;
}

function endgameTypes(ctx: ReportContext): Finding[] {
  const ms = ctx.judged.filter((m) => m.category === "endgames");
  return [...new Set(ms.map((m) => m.endgameType!))].flatMap((t) =>
    fromMoves(ctx, { id: `endgames:type:${t}`, area: "endgames", kind: "endgame_type", key: t, params: { endgameType: t } }, ms.filter((m) => m.endgameType === t)),
  );
}

/**
 * Middlegame errors with no short-term tactical refutation. The engine does not say why; only the
 * state of the position is reported.
 */
function strategyErrors(ctx: ReportContext): Finding[] {
  const ms = ctx.judged.filter((m) => m.category === "strategy" && isError(m));
  const params = {
    whenAhead: ms.filter((m) => m.winBefore >= 70).length,
    whenLevel: ms.filter((m) => m.winBefore > 30 && m.winBefore < 70).length,
    whenBehind: ms.filter((m) => m.winBefore <= 30).length,
  };
  return fromMoves(ctx, { id: "strategy:errors", area: "strategy", kind: "strategy_errors", key: "middlegame_no_tactic", params }, ms);
}

const PATTERN_AREA: Partial<Record<GamePattern, Area>> = {
  drift: "strategy",
  advantage_not_converted: "strategy",
  winning_endgame_not_converted: "endgames",
  equal_endgame_lost: "endgames",
  lost_on_time: "clock",
  lost_with_time_left: "clock",
};

function gamePatterns(ctx: ReportContext): Finding[] {
  const out: Finding[] = [];
  for (const [pattern, area] of Object.entries(PATTERN_AREA) as [GamePattern, Area][]) {
    const gs = ctx.gamesWith(pattern);
    if (gs.length < MIN_SAMPLE.games) continue;
    let winLoss = 0;
    const evidence: EvidenceRef[] = [];
    for (const g of gs) {
      const p = g.patterns.find((x) => x.pattern === pattern)!;
      if (pattern === "drift") winLoss += sum(g.moves, (m) => m.loss);
      else if (pattern === "advantage_not_converted" || pattern === "winning_endgame_not_converted") winLoss += p.value ?? 0;
      else if (pattern === "equal_endgame_lost") winLoss += sum(g.moves.filter((m) => m.phase === "endgame"), (m) => m.loss);
      else if (pattern === "lost_on_time") winLoss += g.moves.at(-1)?.winAfter ?? 0;
      else winLoss += g.moves.find((m) => m.ply === g.decisivePly)?.loss ?? 0;
      const evPly = p.ply ?? g.decisivePly ?? g.moves.at(-1)?.ply;
      if (evPly !== undefined) evidence.push({ gameId: g.game.id, ply: evPly });
    }
    out.push({ id: `${area}:pattern:${pattern}`, area, kind: "game_pattern", key: pattern, params: {}, occurrences: gs.length, games: gs.length, winLoss: round(winLoss, 1), impact: ctx.impactOf(winLoss), evidence });
  }
  return out;
}

/** Clock, per move. Time trouble only counts when it really raises the error rate. */
function clockMoves(ctx: ReportContext, { errorsPer100InTrouble, errorsPer100Normal }: ClockStats): Finding[] {
  const errors = ctx.judged.filter(isError);
  const ratio = errorsPer100InTrouble !== undefined && errorsPer100Normal ? errorsPer100InTrouble / errorsPer100Normal : undefined;
  return [
    ...(ratio !== undefined && ratio >= TIME_TROUBLE_RATE_RATIO
      ? fromMoves(ctx, { id: "clock:time_trouble", area: "clock", kind: "clock", key: "time_trouble", params: { errorsPer100InTrouble, errorsPer100Normal } }, errors.filter((m) => m.clockTags.includes("time_trouble")))
      : []),
    ...fromMoves(ctx, { id: "clock:fast_critical", area: "clock", kind: "clock", key: "fast_critical", params: {} }, errors.filter((m) => m.clockTags.includes("fast_critical"))),
  ];
}

/** Graded gaps against the opponents of the same games (version 3). */
function profileGaps(ctx: ReportContext, profile: Profile): Finding[] {
  return [...profile.classes, ...profile.clock.classes]
    .filter((c) => !c.insufficient && (c.grade === "A" || c.grade === "B"))
    .map((c) => {
      const winLoss = sum(c.evidence, (e) => ctx.decisionByKey.get(keyOf(e))?.playedLoss ?? 0);
      return {
        id: `profile:${c.id}`,
        area: "profile",
        kind: "profile_gap",
        key: c.id,
        params: { gap: c.gap, sd: c.sd, ciLow: c.ci95![0], ciHigh: c.ci95![1], z: c.z, grade: c.grade, direction: c.direction, detectableGap: c.detectableGap },
        occurrences: c.evidence.length,
        games: new Set(c.evidence.map((e) => e.gameId)).size,
        winLoss: round(winLoss, 1),
        impact: ctx.impactOf(winLoss),
        evidence: c.evidence,
      };
    });
}

function styleTraits(ctx: ReportContext, profile: Profile): Finding[] {
  const { decisions } = ctx.peers!;
  return profile.style
    .filter((t) => t.trait)
    .map((t) => {
      const attribute = STYLE_ATTRIBUTES.indexOf(t.attribute);
      const evidence = decisions
        .filter((d) => d.mover === "player" && d.inScope && d.attr?.observed[attribute] === (t.controlled < 0 ? 0 : 1) && d.playedLoss >= 5)
        .sort((a, b) => b.playedLoss - a.playedLoss)
        .slice(0, 20)
        .map(ref);
      return {
        id: `style:${t.attribute}`,
        area: "style",
        kind: "style_trait",
        key: t.attribute,
        params: { observed: t.observed, expected: t.expected, z: t.z, zOpponents: t.zOpponents, zControlled: t.zControlled, trend: round(t.expectedPlus400 - t.expectedMinus400, 4) },
        occurrences: t.decisions,
        games: profile.games,
        winLoss: 0,
        impact: 0,
        evidence: evidence.length ? evidence : [ref(decisions[0])],
      };
    });
}

function repertoireLeaks(ctx: ReportContext, profile: Profile): Finding[] {
  return profile.repertoire.flatMap((node) =>
    node.moves
      .filter((mv) => mv.leak)
      .map((mv) => {
        const winLoss = round(mv.meanLoss * mv.count, 1);
        return {
          id: `repertoire:${positionKey(node.fen)}|${mv.uci}`,
          area: "openings",
          kind: "repertoire_leak",
          key: mv.uci,
          params: { fen: node.fen, played: mv.san, best: node.engineBest.san, favouritePlus400: node.favouritePlus400.san, pMinus400: mv.pMinus400, p0: mv.p0, pPlus400: mv.pPlus400, habitBelowLevel: mv.habitBelowLevel },
          occurrences: mv.count,
          games: mv.count,
          winLoss,
          impact: ctx.impactOf(winLoss),
          evidence: mv.evidence,
        };
      }),
  );
}
