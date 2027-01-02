// The report's lists: exercises, judged errors and games.
import { CATEGORIES, type Category, type MoveAnalysis } from "../classify";
import { settledBalance } from "../tactics";
import { EXERCISES_PER_CATEGORY } from "./constants";
import type { ReportContext } from "./context";
import type { ErrorRow, Exercise, GameRow } from "./types";
import { afterFen, emptyCounts, isError, round, sanLine } from "./util";

/**
 * The player's own mistakes to solve. With Maia, ordered by the loss players 200 Elo higher avoid
 * (loss x pGood at +200); without it, by loss.
 */
export function exercisesOf(ctx: ReportContext): Record<Category, Exercise[]> {
  const { judged, peers } = ctx;
  const exercises = Object.fromEntries(CATEGORIES.map((c) => [c, [] as Exercise[]])) as Record<Category, Exercise[]>;
  const order = (m: MoveAnalysis) => ctx.peerOf(m)?.nextLevelLoss ?? (peers ? -1 : m.loss);
  for (const m of [...judged].sort((a, b) => order(b) - order(a) || b.loss - a.loss)) {
    if (!isError(m) || !m.best || !m.bestLine.length) continue;
    const list = exercises[m.category!];
    if (list.length >= EXERCISES_PER_CATEGORY) continue;
    const plies = m.tactic ? Math.max(1, settledBalance(m.fenBefore, m.bestLine, m.color).plies) : 3;
    const uci = m.bestLine.slice(0, Math.min(plies, 9));
    list.push({
      id: `${m.gameId}#${m.ply}`,
      gameId: m.gameId,
      ply: m.ply,
      category: m.category!,
      fen: m.fenBefore,
      orientation: m.color,
      played: m.played,
      solution: { uci, san: sanLine(m.fenBefore, uci) },
      loss: round(m.loss, 1),
      tags: [...(m.tactic ? [m.tactic.tag, ...m.tactic.motifs] : []), ...(m.endgameType ? [`endgame_${m.endgameType}`] : []), ...m.clockTags],
      level: ctx.peerOf(m)?.level,
    });
  }
  return exercises;
}

export function errorRows(ctx: ReportContext): ErrorRow[] {
  const { judged, byId } = ctx;
  return judged.map((m) => {
    const g = byId.get(m.gameId)!;
    return {
      gameId: m.gameId,
      ply: m.ply,
      moveNumber: m.moveNumber,
      color: m.color,
      fen: m.fenBefore,
      played: m.played,
      best: m.best,
      bestLine: { uci: m.bestLine, san: sanLine(m.fenBefore, m.bestLine) },
      refutation: { uci: m.refutation, san: sanLine(afterFen(m), m.refutation) },
      winBefore: round(m.winBefore, 1),
      winAfter: round(m.winAfter, 1),
      loss: round(m.loss, 1),
      judgement: m.judgement!,
      bestGap: m.bestGap === undefined ? undefined : round(m.bestGap, 1),
      phase: m.phase,
      endgameType: m.endgameType,
      category: m.category!,
      tactic: m.tactic ? { tag: m.tactic.tag, motifs: m.tactic.motifs, material: m.tactic.material, mateIn: m.tactic.mateIn } : undefined,
      clockTags: m.clockTags,
      repeated: !!m.repeated,
      clockBefore: m.clockBefore,
      timeSpent: m.timeSpent,
      opening: { eco: g.opening.eco, name: g.opening.name, family: g.opening.family },
      timeClass: g.game.timeClass,
      peer: ctx.peerOf(m),
      outOfScope: ctx.outOfScopeOf(m),
    };
  });
}

export function gameRows({ games }: ReportContext, decisiveCategory: Map<string, Category | undefined>): GameRow[] {
  return games.map((g) => {
    const errs = emptyCounts();
    g.moves.forEach((m) => m.judgement && errs[m.judgement]++);
    return {
      id: g.game.id,
      source: g.game.source,
      url: g.game.url,
      pgn: g.game.pgn,
      white: g.game.white.name,
      black: g.game.black.name,
      playerColor: g.game.playerColor,
      result: g.game.result,
      termination: g.game.termination,
      timeClass: g.game.timeClass,
      endTime: g.game.endTime,
      opening: g.opening,
      openingEnd: g.openingEnd,
      winAfterOpening: g.winAfterOpening === undefined ? undefined : round(g.winAfterOpening, 1),
      accuracy: g.accuracy === undefined ? undefined : round(g.accuracy, 1),
      sourceAccuracy: g.game.sourceAccuracy?.player,
      patterns: g.patterns,
      decisive: g.decisivePly === undefined ? undefined : { ply: g.decisivePly, category: decisiveCategory.get(g.game.id) },
      playerMoves: g.moves.length,
      errors: errs,
    };
  });
}
