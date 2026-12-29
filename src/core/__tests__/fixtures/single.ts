// White leaves the knight on d5. Black declines to take it.
import type { AnalyzedGame } from "../../analyze";
import { parseGameMoves } from "../../game";
import { peerMoves } from "../../peer-analysis";
import { finishDecision } from "../../peers";
import type { PeerInput } from "../../report";
import { singlePgn } from "../../sources";
import type { PositionEval, Source } from "../../types";

export const SCORESHEET = `[White "Alice"]
[Black "Bob"]
[WhiteElo "1450"]
[BlackElo "1550"]
[TimeControl "180+2"]
[Date "2026.01.01"]
[Result "0-1"]

1. h3 d5 2. Nc3 {[%clk 0:02:30]} Nf6 3. Nxd5 h6 4. e4 0-1`;

export function singleFixture(source: Source = "chesscom"): AnalyzedGame {
  const game = { ...singlePgn(SCORESHEET), source, id: "fixture" };
  const parsed = parseGameMoves(game);
  const ev = (cp: number, ...pv: string[]): PositionEval => ({ lines: [{ score: { cp }, pv, depth: 14 }], score: { cp }, nodes: 1 });
  const drops = [0, 0, 70, 0, 0, -250, 0, 0];
  return {
    game, parsed, evals: drops.map((cp) => ev(cp)),
    deep: {
      2: { before: ev(0, "e7e5"), after: ev(70, "b1c3") },
      5: { before: ev(0, "d2d4"), after: ev(-250, "d8d5", "e2e4") },
      6: { before: ev(-250, "d8d5", "e2e4"), after: ev(0, "d5c3") },
    },
  };
}

export function singlePeers(a: AnalyzedGame): PeerInput {
  const decisions = peerMoves([a]).filter((p) => a.deep[p.ply]).map((p) => {
    const best = a.deep[p.ply].before.lines[0].pv[0], good = p.color === "white" ? 0.8 : 0.2;
    return finishDecision({
      ...p, engineBest: best, moves: [best, p.played], inSet: [true, true],
      p: Array(5).fill([good, 1 - good]), mass: Array(5).fill(1), win: [50, 25], winPosition: 50,
    });
  });
  return { decisions, model: "maia3-5m", mode: "reduced" };
}
