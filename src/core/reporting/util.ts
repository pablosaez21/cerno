// Small helpers shared by the parts of the report.
import { fenOf, playLine, sanOf } from "../chess";
import type { MoveAnalysis } from "../classify";
import type { Judgement } from "../winprob";
import type { EvidenceRef } from "./types";

export const emptyCounts = (): Record<Judgement, number> => ({ inaccuracy: 0, mistake: 0, blunder: 0 });
export const isError = (m: MoveAnalysis) => m.judgement === "mistake" || m.judgement === "blunder";
export const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0);
/** A move, across the maps of the report. */
export const keyOf = (m: { gameId: string; ply: number }) => `${m.gameId}#${m.ply}`;
export const ref = (m: { gameId: string; ply: number }): EvidenceRef => ({ gameId: m.gameId, ply: m.ply });
export const round = (x: number, d = 2) => Math.round(x * 10 ** d) / 10 ** d;

export function sanLine(fen: string, ucis: string[]): string[] {
  const out: string[] = [];
  const { positions, moves } = playLine(fen, ucis);
  for (let i = 0; i < moves.length; i++) {
    const s = sanOf(fenOf(positions[i]), ucis[i]);
    if (!s) break;
    out.push(s);
  }
  return out;
}

export function afterFen(m: MoveAnalysis): string {
  const { positions } = playLine(m.fenBefore, [m.played.uci]);
  return fenOf(positions[positions.length - 1]);
}
