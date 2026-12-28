// One scoresheet, classified from each seat. No study, findings or recommendations.
import type { AnalyzedGame } from "./analyze";
import { slimError, type FolioElo, type FolioPly, type FolioPosition } from "./folio-data";
import { eloScale, outOfScope, type EloScale } from "./level";
import type { OpeningInfo, Phase, EndgameType } from "./phase";
import { ReportContext } from "./reporting/context";
import { errorRows } from "./reporting/rows";
import type { PeerInput } from "./reporting/types";
import { emptyCounts, isError, round } from "./reporting/util";
import type { SingleRecord } from "./sources";
import type { Color, GameRecord, GameResult, Score } from "./types";
import { THRESHOLDS, winPercentWhite, type Judgement } from "./winprob";

/** 2: no population fields where pass 1 took the judged move for a good one. Older saved reviews are read again. */
export const SINGLE_VERSION = 2;

interface SingleSide {
  accuracy?: number;
  errors: Record<Judgement, number>;
  decisivePly?: number;
  /** Plies in game order. Only confirmed mistakes and blunders with a solution. */
  exercises: number[];
}

export interface SinglePly extends FolioPly {
  color: Color;
  phase: Phase;
  endgameType?: EndgameType;
  score: Score;
  winBefore: number;
  winAfter: number;
  error?: FolioPosition;
}

export interface SingleGame extends Pick<GameRecord, "id" | "source" | "url" | "white" | "black" | "timeClass" | "endTime"> {
  version: number;
  color: Color;
  result?: GameResult;
  tc: GameRecord["timeControl"];
  opening: OpeningInfo;
  startFen: string;
  winCurve: number[];
  plies: SinglePly[];
  sides: Record<Color, SingleSide>;
  eloScale: EloScale;
  ladder?: FolioElo;
}

export function singleScope(game: GameRecord, clockBefore?: number) {
  return outOfScope({ timeClass: game.timeClass, ratingKnown: !!game.white.rating && !!game.black.rating, clockBefore });
}

export function buildSingleGame(a: AnalyzedGame, peers?: PeerInput): SingleGame {
  const game: SingleRecord = a.game;
  const { id, source, white, black, playerColor: color, timeControl: tc, timeClass, endTime } = game;
  const plies: SinglePly[] = [];
  const winCurve = [winPercentWhite(a.evals[0].score)];
  const side = (playerColor: Color) => {
    const result = playerColor === color || game.result === "draw" ? game.result : game.result === "win" ? "loss" : "win";
    // Reuse the report's judgement, SAN lines, clock tags and population fields.
    const ctx = new ReportContext([{ ...a, game: { ...game, playerColor, result } }], peers);
    const g = ctx.games[0];
    const errors = emptyCounts();
    const exercises: number[] = [];
    const judged = new Map(errorRows(ctx).map((e) => [e.ply, e]));
    for (const m of g.moves) {
      const p = a.parsed.plies[m.ply - 1];
      const score = a.deep[m.ply]?.after.score ?? a.evals[m.ply].score;
      winCurve[m.ply] = round(winPercentWhite(score), 1);
      const pl: SinglePly = {
        color: m.color, san: p.san, uci: p.uci, fen: p.fenAfter, clk: p.clockAfter, t: p.timeSpent,
        score, phase: m.phase, endgameType: m.endgameType, winBefore: round(m.winBefore, 1), winAfter: round(m.winAfter, 1),
      };
      const row = judged.get(m.ply);
      if (row) {
        const scope = singleScope(game, m.clockBefore);
        const decision = ctx.decisionByKey.get(`${id}#${m.ply}`);
        // Maia's "good moves" are rated with the pass-1 budget. Where that search took for good the very move pass 2
        // judges here, the share who "find a good move" would count the mistake itself: no figures, and so no ladder.
        const contradicted = !scope && !!decision && decision.playedLoss < THRESHOLDS.inaccuracy;
        if (scope || contradicted || !decision?.inScope) row.peer = undefined;
        row.outOfScope = scope ?? (row.peer ? undefined : "no_model");
        pl.error = slimError(row, source);
        if (contradicted) pl.error.outOfScope = "contradicted";
        pl.j = row.judgement[0] as FolioPly["j"];
        errors[row.judgement]++;
        if (isError(m) && m.best && pl.error.bestLine.length) exercises.push(m.ply);
      }
      plies[m.ply - 1] = pl;
    }
    const summary: SingleSide = {
      accuracy: g.accuracy === undefined ? undefined : round(g.accuracy, 1),
      errors, exercises, decisivePly: game.unknownResult ? undefined : g.decisivePly,
    };
    return { summary, opening: g.opening };
  };
  const w = side("white"), b = side("black");
  return {
    version: SINGLE_VERSION, id, source, white, black, color, result: game.unknownResult ? undefined : game.result,
    url: /^https?:\/\//i.test(game.url ?? "") ? game.url : undefined,
    tc, timeClass, endTime, opening: w.opening, startFen: a.parsed.startFen, winCurve, plies,
    sides: { white: w.summary, black: b.summary }, eloScale: eloScale(source),
  };
}

export function singleLadderTargets(g: SingleGame) {
  return g.plies.flatMap(({ error: e }) => e?.peer && e.judgement !== "inaccuracy"
    ? [{ gameId: g.id, ply: e.ply, why: "exercise" as const }] : []);
}
