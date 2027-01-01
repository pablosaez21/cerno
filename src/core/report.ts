// Builds the typed report consumed by the interface. No final texts: every
// field is data, and every finding points to the positions that support it.
// Contract: REPORT.md at the repository root. The parts are in ./reporting/.
import { DEFAULT_SETTINGS, type AnalysisSettings, type AnalyzedGame } from "./analyze";
import { CHESSCOM_TO_LICHESS_OFFSET, type OutOfScope } from "./level";
import { skillEvidence } from "./opportunities";
import { buildProfile, OFFSET_WARNING, opponentsTotalShift } from "./profile";
import { MIN_SAMPLE, REPORT_VERSION } from "./reporting/constants";
import { ReportContext } from "./reporting/context";
import { buildFindings } from "./reporting/findings";
import { recommendations } from "./reporting/recommend";
import { errorRows, exercisesOf, gameRows } from "./reporting/rows";
import { categoryStats, clockStats, decisiveCategories, openingRows } from "./reporting/stats";
import type { LevelReport, PeerInput, Report } from "./reporting/types";
import { isError, keyOf, round } from "./reporting/util";
import type { TimeClass } from "./types";
import { THRESHOLDS } from "./winprob";

export * from "./reporting/constants";
export { orderV3Recommendations, prescribe, profileTargets } from "./reporting/recommend";
export type * from "./reporting/types";
export { sanLine } from "./reporting/util";

export function buildReport(analyzed: AnalyzedGame[], playerName: string, settings: AnalysisSettings = DEFAULT_SETTINGS, peers?: PeerInput): Report {
  const ctx = new ReportContext(analyzed, peers);
  const { games, judged } = ctx;
  const decisiveCategory = decisiveCategories(ctx);
  const clock = clockStats(ctx);
  const openings = openingRows(ctx);
  const points = new Map(games.map((g) => [g.game.id, g.game.result === "win" ? 1 : g.game.result === "draw" ? 0.5 : 0]));
  const judgedLoss = new Map(judged.map((m) => [keyOf(m), m.loss]));
  const profile = peers?.mode === "full" ? buildProfile(peers.decisions, new Set(judgedLoss.keys()), { points, judgedLoss }) : undefined;
  if (profile && peers) profile.skills = skillEvidence(analyzed, peers.decisions);
  const findings = buildFindings(ctx, openings, clock, profile);
  const training = recommendations(ctx, findings, profile);
  const { byAvoidableLoss } = training;

  const byTimeClass: Partial<Record<TimeClass, number>> = {};
  games.forEach((g) => (byTimeClass[g.game.timeClass] = (byTimeClass[g.game.timeClass] ?? 0) + 1));
  const ends = games.map((g) => g.game.endTime).filter((x): x is number => x !== undefined);

  return {
    version: REPORT_VERSION,
    player: { name: playerName, sources: [...new Set(games.map((g) => g.game.source))] },
    sample: {
      games: games.length,
      playerMoves: ctx.allMoves.length,
      byTimeClass,
      results: {
        win: games.filter((g) => g.game.result === "win").length,
        draw: games.filter((g) => g.game.result === "draw").length,
        loss: games.filter((g) => g.game.result === "loss").length,
      },
      from: ends.length ? Math.min(...ends) : undefined,
      to: ends.length ? Math.max(...ends) : undefined,
    },
    settings: {
      thresholds: THRESHOLDS,
      engine: settings.engineId,
      pass1Nodes: settings.pass1Nodes,
      pass2Nodes: settings.pass2Nodes,
      minSample: MIN_SAMPLE,
    },
    categories: categoryStats(ctx, decisiveCategory),
    clock,
    openings,
    findings,
    recommendations: training.chosen,
    exercises: exercisesOf(ctx),
    errors: errorRows(ctx),
    games: gameRows(ctx, decisiveCategory),
    level: peers && levelReport(ctx, peers),
    profile,
    repertoireFixes: profile?.repertoire.flatMap((n) => n.moves.filter((m) => m.leak).map((m) => ({ fen: n.fen, ply: n.ply, played: m.san, count: m.count, meanLoss: m.meanLoss, favouritePlus400: n.favouritePlus400.san, engineBest: n.engineBest.san, habitBelowLevel: m.habitBelowLevel, evidence: m.evidence }))),
    rankings: byAvoidableLoss && {
      byAvoidableLoss: byAvoidableLoss.findings.map((f) => f.id),
      recommendationsByAvoidableLoss: byAvoidableLoss.recommendations,
      legacyRecommendations: training.legacy,
    },
  };
}

function levelReport(ctx: ReportContext, peers: PeerInput): LevelReport {
  const errors = ctx.judged.filter(isError);
  const outOfScope: Partial<Record<OutOfScope, number>> = {};
  let inScope = 0;
  for (const m of errors) {
    const o = ctx.outOfScopeOf(m);
    if (o) outOfScope[o] = (outOfScope[o] ?? 0) + 1;
    else if (ctx.peerOf(m)) inScope++;
  }
  const shift = peers.mode === "full" ? opponentsTotalShift(peers.decisions) : undefined;
  return {
    model: peers.model,
    population: "lichess_blitz",
    eloOffset: ctx.games.some((g) => g.game.source === "chesscom") ? CHESSCOM_TO_LICHESS_OFFSET : 0,
    mode: peers.mode,
    scope: { errors: errors.length, inScope, outOfScope, outOfScopeShare: round((errors.length - inScope) / Math.max(1, errors.length), 3) },
    opponentsTotalShift: shift,
    offsetWarning: shift === undefined ? undefined : Math.abs(shift) > OFFSET_WARNING,
  };
}
