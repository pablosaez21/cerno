// Exploratory evidence for the card, independent of the move the human played.
// Both colours use the same pass-1 lines. Pass 2 only revisits selected errors
// of one colour, so using it here would select on the outcome.
import type { AnalyzedGame } from "./analyze";
import { materialBalance, opposite, parseStdUci, playLine, positionFromFen } from "./chess";
import { hasChoice } from "./grades";
import { attackingMove, isFreeQuietMove, strategyTags, takesFreePiece } from "./library";
import type { Decision } from "./peers";
import { isBookPosition, type Phase } from "./phase";
import { exchangeOn, findFork, MATERIAL_SWING, settledBalance, SHORT_MATE, TACTIC_HORIZON } from "./tactics";
import type { PositionEval } from "./types";
import { THRESHOLDS } from "./winprob";

export type Skill = "tactics" | "strategy";
type Theme = "mate" | "fork" | "free_piece" | "open_file" | "outpost" | "worst_piece";
type Signal = { skill: Skill; theme: Theme };
type Situation = Pick<Decision, "fen" | "phase" | "engineBest" | "moves" | "inSet" | "loss">;

interface Opportunity {
  gameId: string;
  ply: number;
  phase: Phase;
  theme: Theme;
  mover: Decision["mover"];
  best: string;
  error: boolean;
}

export interface SkillEvidence {
  // A matched pair indexes two entries in positions, player first. Neither
  // raw counts nor small groups warrant a skill rating.
  positions: Opportunity[];
  pairs: [number, number][];
}

/** Conservative veto for positional themes. Give the opponent the move.
 * Test every legal immediate mate, promotion and profitable capture. */
function immediateThreat(fen: string): boolean {
  const pos = positionFromFen(fen);
  pos.turn = opposite(pos.turn);
  pos.epSquare = undefined;
  for (const [from, dests] of pos.allDests()) {
    for (const to of dests) {
      if (pos.board.pawn.has(from) && (to < 8 || to >= 56)) return true;
      if (pos.board[opposite(pos.turn)].has(to) && exchangeOn(pos, to) > 0) return true;
      const next = pos.clone();
      next.play({ from, to });
      if (next.isCheckmate()) return true;
    }
  }
  return false;
}

/** Only pre-move evidence. The extra played move outside S never supplies a choice. */
export function detectOpportunity(d: Situation, before: PositionEval, lastCapture?: string): Signal | undefined {
  const { fen, engineBest: best } = d;
  const pv = before.lines[0]?.pv;
  const i = d.moves.indexOf(best);
  if (!pv?.length || pv[0] !== best || !d.inSet[i] || !(d.loss[i] < THRESHOLDS.inaccuracy) || !hasChoice(fen)) return;
  const pos = positionFromFen(fen);
  const side = pos.turn;
  if (!parseStdUci(pos, best)) return;
  if ("mate" in before.score) {
    const n = Math.abs(before.score.mate);
    if (!n || n > SHORT_MATE || (before.score.mate > 0) !== (side === "white")) return;
    const line = playLine(fen, pv.slice(0, 2 * n - 1));
    if (line.moves.length === 2 * n - 1 && line.positions.at(-1)!.isCheckmate()) return { skill: "tactics", theme: "mate" };
    return;
  }
  // The cut must not count an exchange that began on the previous ply as a win.
  if (best.slice(2, 4) === lastCapture || pv.length < TACTIC_HORIZON) return;
  const settled = settledBalance(fen, pv, side);
  if (settled.plies < TACTIC_HORIZON) return;
  const gain = settled.balance - materialBalance(pos, side);
  if (gain >= MATERIAL_SWING) {
    if (takesFreePiece(fen, best)) return { skill: "tactics", theme: "free_piece" };
    if (findFork(fen, pv, side)) return { skill: "tactics", theme: "fork" };
    return;
  }
  if (gain !== 0 || d.phase !== "middlegame" || isBookPosition(fen) || best.length !== 4 || !isFreeQuietMove(fen, best)) return;
  const [theme] = strategyTags(fen, best);
  if (theme !== "open_file" && theme !== "outpost" && theme !== "worst_piece") return;
  const choice = d.moves.some((m, j) => m !== best && d.inSet[j] && d.loss[j] < THRESHOLDS.inaccuracy &&
    m.length === 4 && parseStdUci(pos, m) && isFreeQuietMove(fen, m));
  if (!choice || immediateThreat(fen) || attackingMove(fen, best, pv) || findFork(fen, pv, side)) return;
  return { skill: "strategy", theme };
}

export function skillEvidence(games: AnalyzedGame[], decisions: Decision[]): Record<Skill, SkillEvidence> {
  const byId = new Map(games.map(g => [g.game.id, g]));
  const result: Record<Skill, SkillEvidence> = { tactics: { positions: [], pairs: [] }, strategy: { positions: [], pairs: [] } };
  const groups = new Map<string, { skill: Skill; player: number[]; opponent: number[] }>();
  for (const d of decisions) {
    if (!d.inScope) continue;
    const g = byId.get(d.gameId);
    if (!g || g.parsed.plies[d.ply - 1]?.fenBefore !== d.fen) continue;
    const before = g.evals[d.ply - 1];
    if (!before) continue;
    const prev = g.parsed.plies[d.ply - 2];
    const signal = detectOpportunity(d, before, prev?.san.includes("x") ? prev.uci.slice(2, 4) : undefined);
    if (!signal) continue;
    const { skill, theme } = signal;
    const { gameId, ply, phase, mover } = d;
    const index = result[skill].positions.push({ gameId, ply, phase, mover, theme, best: d.engineBest, error: d.playedLoss >= THRESHOLDS.mistake }) - 1;
    // Match on the same game, phase, concrete theme and number of sound candidate moves.
    const options = d.inSet.filter((inSet, j) => inSet && d.loss[j] < THRESHOLDS.inaccuracy).length;
    const distance = "mate" in before.score ? Math.abs(before.score.mate) : undefined;
    const key = JSON.stringify([gameId, phase, theme, options, distance]);
    const group = groups.get(key) ?? { skill, player: [], opponent: [] };
    group[mover].push(index);
    groups.set(key, group);
  }
  for (const { skill, player, opponent } of groups.values()) {
    const { positions, pairs } = result[skill];
    const byPly = (a: number, b: number) => positions[a].ply - positions[b].ply;
    player.sort(byPly);
    opponent.sort(byPly);
    for (let i = 0; i < Math.min(player.length, opponent.length); i++) pairs.push([player[i], opponent[i]]);
  }
  return result;
}
