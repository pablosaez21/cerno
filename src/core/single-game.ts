// One scoresheet, classified from each seat. No study, findings or recommendations.
import type { AnalyzedGame } from "./analyze";
import type { MoveAnalysis } from "./classify";
import { slimError, type FolioElo, type FolioPly, type FolioPosition } from "./folio-data";
import { checkedMove, GRADES, gradeOf, isRecapture, type MoveGrade } from "./grades";
import { eloScale, outOfScope, type EloScale } from "./level";
import { openingOf, type OpeningInfo, type Phase, type EndgameType } from "./phase";
import { ReportContext } from "./reporting/context";
import { errorRows } from "./reporting/rows";
import type { PeerInput } from "./reporting/types";
import { emptyCounts, isError, round, sanLine } from "./reporting/util";
import type { SingleRecord } from "./sources";
import { sacrificeOf } from "./tactics";
import type { Color, GameRecord, GameResult, Score } from "./types";
import { THRESHOLDS, winPercentWhite, type Judgement } from "./winprob";

export type { MoveGrade } from "./grades";

/**
 * 2: no population fields where pass 1 took the judged move for a good one. 3: every move has its grade.
 * Older saved reviews are read again.
 */
export const SINGLE_VERSION = 3;

/** Moves of an engine line that the page replays. */
const LINE_MOVES = 7;

interface Line {
  uci: string[];
  san: string[];
}

interface SingleSide {
  accuracy?: number;
  errors: Record<Judgement, number>;
  /** Moves of each grade, the three errors included. */
  grades: Record<MoveGrade, number>;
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
  /** Missing only when the quick search puts the loss at 5 or more and nothing verified it (`gradeOf`). */
  grade?: MoveGrade;
  /** Win % lost against the first choice, on the search the grade comes from. Not for errors, which carry their own, nor the book. */
  loss?: number;
  /** The first choice (SAN), when the move played was another one. */
  better?: string;
  /** Name of the opening on the board after a book move. */
  theory?: string;
  /** Great and brilliant moves: win % over the second move, and the engine's lines after both. */
  bestGap?: number;
  line?: Line;
  second?: Line;
  /** Brilliant moves: pawns of material given up. */
  sacrifice?: number;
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

/** The grade of a move and only what its card says about it. */
function graded(a: AnalyzedGame, m: MoveAnalysis, bookPlies: number): Partial<SinglePly> {
  const { plies } = a.parsed, p = plies[m.ply - 1];
  const check = a.checks?.[m.ply], lines = (a.deep[m.ply]?.before ?? check)?.lines ?? a.evals[m.ply - 1].lines;
  const seen = check ? checkedMove(check, p, m.winAfter) : { top: m.best?.uci === p.uci, loss: m.loss, bestGap: m.bestGap };
  const evidence = { ...seen, judgement: m.judgement, book: m.ply <= bookPlies, winBefore: m.winBefore, winAfter: m.winAfter, recapture: isRecapture(p, plies[m.ply - 2]) };
  // The board work is only for a move that would be brilliant with a sacrifice.
  const sacrifice = gradeOf({ ...evidence, sacrifice: 1 }) === "brilliant" ? sacrificeOf(p.fenBefore, p.uci) : 0;
  const grade = gradeOf({ ...evidence, sacrifice });
  if (m.judgement) return { grade };
  if (grade === "book") return { grade, theory: openingOf(plies.slice(0, m.ply)).name };
  const line = (i: number): Line => {
    const uci = lines[i].pv.slice(0, LINE_MOVES), san = sanLine(p.fenBefore, uci);
    return { uci: uci.slice(0, san.length), san };
  };
  return {
    grade, loss: round(seen.loss, 1), better: seen.top ? undefined : line(0).san[0],
    ...((grade === "brilliant" || grade === "great") && { bestGap: round(seen.bestGap!, 1), line: line(0), second: line(1) }),
    ...(grade === "brilliant" && { sacrifice }),
  };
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
    const grades = Object.fromEntries(GRADES.map((k) => [k, 0])) as Record<MoveGrade, number>;
    const exercises: number[] = [];
    const judged = new Map(errorRows(ctx).map((e) => [e.ply, e]));
    for (const m of g.moves) {
      const p = a.parsed.plies[m.ply - 1];
      const score = a.deep[m.ply]?.after.score ?? a.evals[m.ply].score;
      winCurve[m.ply] = round(winPercentWhite(score), 1);
      const pl: SinglePly = {
        color: m.color, san: p.san, uci: p.uci, fen: p.fenAfter, clk: p.clockAfter, t: p.timeSpent,
        score, phase: m.phase, endgameType: m.endgameType, winBefore: round(m.winBefore, 1), winAfter: round(m.winAfter, 1),
        ...graded(a, m, g.opening.bookPlies),
      };
      if (pl.grade) grades[pl.grade]++;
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
      errors, grades, exercises, decisivePly: game.unknownResult ? undefined : g.decisivePly,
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
