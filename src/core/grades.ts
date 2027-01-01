// The nine grades of the one-game review. The three errors are the report's own pass-2 judgements; the rest say
// how good a move that is not one of them was, from Stockfish's searches and the opening dataset only.
import { positionFromFen } from "./chess";
import { sacrificeOf } from "./tactics";
import type { PlyRecord, PositionEval } from "./types";
import { THRESHOLDS, winPercentFor, type Judgement } from "./winprob";

export const GRADES = ["brilliant", "great", "best", "excellent", "good", "book", "inaccuracy", "mistake", "blunder"] as const;
export type MoveGrade = (typeof GRADES)[number];

/** Win % throughout. REPORT.md says what each one was measured on. */
export const GRADE_RULES = {
  /** Upper bounds of the loss: as good as the first choice, nearly, and good up to where an inaccuracy starts. */
  best: 1,
  excellent: 2.5,
  good: THRESHOLDS.inaccuracy,
  /** Brilliant and great moves lose less than this. */
  sound: 2,
  /** How much better than the second move they are. */
  brilliantGap: 10,
  greatGap: 15,
  /** They hold or win the game: no praise for the last try of a lost one. */
  holds: 35,
  brilliantFrom: 25,
  /** Above this the game is decided: the only move that keeps it so is not looked for. */
  decided: 85,
} as const;

export interface GradeEvidence {
  /** The pass-2 judgement. It always stands. */
  judgement?: Judgement;
  book: boolean;
  /** Win % lost against the first choice, and whether the move is that choice. */
  loss: number;
  top: boolean;
  winBefore: number;
  winAfter: number;
  /** Win % between the first and the second move. Undefined without a MultiPV search or with one legal move. */
  bestGap?: number;
  /** Pawns of material given up by choice (`sacrificeOf`). */
  sacrifice?: number;
  /** It takes back on the square of the capture just made. */
  recapture?: boolean;
}

/** Undefined: the quick search puts the loss at 5 or more and pass 2 did not look, so there is nothing to say. */
export function gradeOf(e: GradeEvidence): MoveGrade | undefined {
  if (e.judgement) return e.judgement;
  if (e.book) return "book";
  const only = (gap: number) => e.top && e.loss < GRADE_RULES.sound && e.winAfter >= GRADE_RULES.holds && e.bestGap !== undefined && e.bestGap >= gap;
  if ((e.sacrifice ?? 0) >= 1 && e.winBefore >= GRADE_RULES.brilliantFrom && only(GRADE_RULES.brilliantGap)) return "brilliant";
  if (!e.recapture && only(GRADE_RULES.greatGap)) return "great";
  if (e.top || e.loss < GRADE_RULES.best) return "best";
  if (e.loss < GRADE_RULES.excellent) return "excellent";
  return e.loss < GRADE_RULES.good ? "good" : undefined;
}

export function isRecapture(p: PlyRecord, previous?: PlyRecord): boolean {
  const to = p.uci.slice(2, 4);
  return !!previous && previous.san.includes("x") && p.san.includes("x") && previous.uci.slice(2, 4) === to;
}

export function hasChoice(fen: string): boolean {
  let n = 0;
  for (const dests of positionFromFen(fen).allDests().values()) if ((n += dests.size()) > 1) return true;
  return false;
}

/**
 * Whether a move that pass 2 will not verify is worth the MultiPV search that can make it great or brilliant:
 * out of the book, with something to choose, in a game it holds, and either a sacrifice or a good move of an open game.
 */
export function wantsCheck(evals: PositionEval[], p: PlyRecord, previous: PlyRecord | undefined, bookPlies: number): boolean {
  if (p.ply <= bookPlies) return false;
  const top = evals[p.ply - 1].lines[0]?.pv[0] === p.uci;
  const before = winPercentFor(evals[p.ply - 1].score, p.color);
  const after = Math.max(winPercentFor(evals[p.ply].score, p.color), top ? before : 0);
  if (after < GRADE_RULES.holds || !hasChoice(p.fenBefore)) return false;
  if ((top || before - after < GRADE_RULES.sound) && before <= GRADE_RULES.decided && !isRecapture(p, previous)) return true;
  return sacrificeOf(p.fenBefore, p.uci) >= 1;
}

/** What a MultiPV search of the position before a move says about it. `winAfter`: the value of the move played, as known without it. */
export function checkedMove(check: PositionEval, p: PlyRecord, winAfter: number): { top: boolean; loss: number; bestGap?: number } {
  const win = check.lines.map((l) => winPercentFor(l.score, p.color));
  const at = check.lines.findIndex((l) => l.pv[0] === p.uci);
  // Out of the two lines, the move is at best as good as the second.
  const loss = at < 0 ? win[0] - Math.min(winAfter, win[1] ?? win[0]) : win[0] - win[at];
  return { top: at === 0, loss: Math.max(0, loss), bestGap: win.length > 1 ? win[0] - win[1] : undefined };
}
