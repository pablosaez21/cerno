// Aggregates of the sample: losses per category, the clock and the openings played.
import { CATEGORIES, timeTroubleLimit, type Category, type GameAnalysis, type MoveAnalysis } from "../classify";
import type { Color } from "../types";
import type { ReportContext } from "./context";
import type { CategoryStats, ClockStats, OpeningRow } from "./types";
import { emptyCounts, isError, round, sum } from "./util";

/** Category of the move that decided each game that has one. */
export function decisiveCategories({ games }: ReportContext): Map<string, Category | undefined> {
  const decisiveCategory = new Map<string, Category | undefined>();
  for (const g of games) {
    if (g.decisivePly === undefined) continue;
    decisiveCategory.set(g.game.id, g.moves.find((m) => m.ply === g.decisivePly)?.category);
  }
  return decisiveCategory;
}

export function categoryStats(ctx: ReportContext, decisiveCategory: Map<string, Category | undefined>): Record<Category, CategoryStats> {
  const { judged, allMoves } = ctx;
  const totalJudgedLoss = sum(judged, (m) => m.loss) || 1;
  return Object.fromEntries(
    CATEGORIES.map((c) => {
      const ms = judged.filter((m) => m.category === c);
      const counts = emptyCounts();
      ms.forEach((m) => counts[m.judgement!]++);
      const stats: CategoryStats = {
        winLossShare: round(sum(ms, (m) => m.loss) / totalJudgedLoss, 3),
        winLoss: round(sum(ms, (m) => m.loss), 1),
        errorsPer100: round(((counts.mistake + counts.blunder) / Math.max(1, allMoves.length)) * 100),
        counts,
        decidedGames: [...decisiveCategory.values()].filter((x) => x === c).length,
        level: ctx.levelSummary(ms),
      };
      return [c, stats];
    }),
  ) as Record<Category, CategoryStats>;
}

export function clockStats(ctx: ReportContext): ClockStats {
  const { allMoves, byId, judged } = ctx;
  const withClock = allMoves.filter((m) => m.clockBefore !== undefined);
  const inTrouble = new Set(withClock.filter((m) => m.clockBefore! <= timeTroubleLimit(byId.get(m.gameId)!.game.timeControl?.base)));
  const normal = withClock.filter((m) => !inTrouble.has(m));
  const per100 = (ms: MoveAnalysis[]) => (ms.length ? round((ms.filter(isError).length / ms.length) * 100) : undefined);
  return {
    movesInTimeTrouble: inTrouble.size,
    errorsPer100InTrouble: per100([...inTrouble]),
    errorsPer100Normal: per100(normal),
    fastCriticalErrors: judged.filter((m) => m.clockTags.includes("fast_critical")).length,
    lostOnTime: ctx.gamesWith("lost_on_time").length,
    lostWithTimeLeft: ctx.gamesWith("lost_with_time_left").length,
    gamesWithClock: new Set(withClock.map((m) => m.gameId)).size,
  };
}

export function openingRows({ games }: ReportContext): OpeningRow[] {
  const openingGroups = new Map<string, GameAnalysis[]>();
  for (const g of games) {
    const k = `${g.opening.family ?? "?"}|${g.game.playerColor}`;
    openingGroups.set(k, [...(openingGroups.get(k) ?? []), g]);
  }
  return [...openingGroups.entries()]
    .map(([k, gs]) => {
      const [family, color] = k.split("|") as [string, Color];
      const oms = gs.flatMap((g) => g.moves.filter((m) => m.judgement && m.phase === "opening"));
      const names = new Map<string, { eco?: string; name: string; games: number }>();
      for (const g of gs) {
        const n = g.opening.name ?? "?";
        names.set(n, { eco: g.opening.eco, name: n, games: (names.get(n)?.games ?? 0) + 1 });
      }
      const exits = gs.map((g) => g.winAfterOpening).filter((x): x is number => x !== undefined);
      return {
        family,
        color,
        games: gs.length,
        score: round(sum(gs, (g) => (g.game.result === "win" ? 1 : g.game.result === "draw" ? 0.5 : 0)) / gs.length),
        avgWinAfterOpening: exits.length ? round(sum(exits, (x) => x) / exits.length, 1) : undefined,
        avgBookExitMove: round(sum(gs, (g) => Math.ceil(g.opening.bookPlies / 2)) / gs.length, 1),
        openingErrors: oms.length,
        openingWinLoss: round(sum(oms, (m) => m.loss), 1),
        openingCategoryWinLoss: round(sum(oms.filter((m) => m.category === "openings"), (m) => m.loss), 1),
        names: [...names.values()].sort((a, b) => b.games - a.games).slice(0, 5),
        gameIds: gs.map((g) => g.game.id),
      };
    })
    .sort((a, b) => b.games - a.games);
}
