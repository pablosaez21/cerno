// A small synthetic study, built by the real report code: White hangs a knight in the opening of every
// game, so there is a recommendation, exercises of the player's own and a band to take workbook exercises from.
import type { AnalyzedGame } from "../../analyze";
import { buildFolioData, type FolioData } from "../../folio-data";
import { parseGameMoves } from "../../game";
import { buildReport } from "../../report";
import type { GameRecord, PositionEval } from "../../types";
import { planFromFolio } from "../../workbook-plan";

const OPENINGS = ["h3 d5 2. Nc3 Nf6 3. Nxd5 Qxd5 4. e4 Qd8", "a3 d5 2. Nc3 c6 3. Nxd5 cxd5 4. e4 dxe4", "b3 d5 2. Nc3 e6 3. Nxd5 exd5 4. e4 dxe4", "g3 d5 2. Nc3 Nc6 3. Nxd5 Qxd5 4. e4 Qd8"];

function game(id: string, moves: string, timeClass: GameRecord["timeClass"]): AnalyzedGame {
  const record: GameRecord = {
    id, source: "chesscom", url: `https://example.test/${id}`, pgn: `[White "alice"]\n[Black "bob"]\n[Result "0-1"]\n\n1. ${moves} 0-1`,
    white: { name: "alice", rating: 1450 }, black: { name: "bob", rating: 1460 }, playerColor: "white", result: "loss", termination: "resignation", timeClass,
    timeControl: { base: 180, increment: 2 }, endTime: 1_700_000_000_000,
  };
  const parsed = parseGameMoves(record);
  const ev = (cp: number, pv: string[] = []): PositionEval => ({ lines: [{ score: { cp }, pv, depth: 10 }], score: { cp }, nodes: 1 });
  return {
    game: record, parsed, evals: [parsed.startFen, ...parsed.plies.map((p) => p.fenAfter)].map((_, i) => (i < 5 ? ev(0, ["a2a3"]) : ev(-250))),
    deep: { 5: { before: { lines: [{ score: { cp: 0 }, pv: ["d2d4"], depth: 18 }, { score: { cp: -20 }, pv: ["a2a3"], depth: 18 }], score: { cp: 0 }, nodes: 1 }, after: ev(-250, ["d8d5", "e2e4"]) } },
  };
}

/**
 * Three recommendations: the real one (hanging pieces) and two copies of it on the same positions under
 * other names, a second tactic and an ending, so the plan has a pick and a level-typical set to show.
 * `timeClass` bullet: a rating no conversion is declared for, so the study suggests no band.
 */
export function sampleStudy(timeClass: GameRecord["timeClass"] = "blitz"): FolioData {
  const games = OPENINGS.map((m, i) => game("g" + i, m, timeClass));
  const data = buildFolioData(buildReport(games, "alice"), games, []);
  const [f] = data.findings, [r] = data.recommendations;
  data.findings = [f, { ...f, id: "tactics:missed_mate", key: "missed_mate" }, { ...f, id: "endgames:rook", kind: "endgame_type", key: "rook", area: "endgames" }];
  data.recommendations = data.findings.map((x, i) => ({ ...r, rank: i + 1, findingId: x.id, basis: "level_typical" }));
  data.workbook = planFromFolio(data);
  return data;
}
