// Prints the peer profile of a decisions file.
// Usage: npx tsx scripts/peers/profile.ts <decisions.jsonl>
import fs from "node:fs";
import { profileStats, type ClassStat } from "../../src/core/peer-stats";
import type { Decision } from "../../src/core/peers";

export function readDecisions(file: string): Decision[] {
  return fs.readFileSync(file, "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as Decision);
}

const decisions = readDecisions(process.argv[2]);
const prof = profileStats(decisions);
if (!prof) {
  console.log("not enough games for a profile");
  process.exit(0);
}
const rows = [prof.overall, ...prof.classes];
const fmt = (c: ClassStat) =>
  c.insufficient
    ? `${c.id.padEnd(22)} ${String(c.decisions).padStart(5)} ${String(c.opponentDecisions).padStart(5)} | insufficient`
    : `${c.id.padEnd(22)} ${String(c.decisions).padStart(5)} ${String(c.opponentDecisions).padStart(5)} | ${String(c.player).padStart(5)} ${String(c.opponents).padStart(5)} ${String(c.gap).padStart(5)} ${String(c.sd).padStart(4)} ${c.z!.toFixed(2).padStart(6)} ${c.p!.toFixed(4)} ${c.q?.toFixed(4) ?? "  -   "} ${c.grade ?? "-"} | 80% [${c.ci80}] 95% [${c.ci95}] | MDE ${c.detectableGap} | style ${c.style?.gap} | loss/g ${c.cost.lossPerGame} ${c.cost.opponentsLossPerGame}`;
console.log("class                      nP    nR | player opp  gap   sd      z      p      q   g");
for (const c of [...rows, ...prof.secondary, ...prof.clock]) console.log(fmt(c));
