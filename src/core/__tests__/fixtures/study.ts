// A small synthetic study, built by the real report code: White hangs a knight in the opening of every
// game, so there is a recommendation, exercises of the player's own and a band to take workbook exercises from.
import { buildFolioData, type FolioData } from "../../folio-data";
import { buildReport } from "../../report";
import type { GameRecord } from "../../types";
import { planFromFolio } from "../../workbook-plan";
import { blunderGame } from "./blunder";

const OPENINGS = ["h3 d5 2. Nc3 Nf6 3. Nxd5 Qxd5 4. e4 Qd8", "a3 d5 2. Nc3 c6 3. Nxd5 cxd5 4. e4 dxe4", "b3 d5 2. Nc3 e6 3. Nxd5 exd5 4. e4 dxe4", "g3 d5 2. Nc3 Nc6 3. Nxd5 Qxd5 4. e4 Qd8"];

const game = (id: string, moves: string, timeClass: GameRecord["timeClass"]) =>
  blunderGame(id, "1. " + moves, { timeClass, url: `https://example.test/${id}`, timeControl: { base: 180, increment: 2 }, endTime: 1_700_000_000_000 });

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
