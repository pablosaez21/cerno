// Stage 4 of the exercise library: re-checks every answer of a band file with the repo's own
// engine (Stockfish 19 WASM, the one the app runs) at twice the app's pass-2 budget, and drops
// the positions where it disagrees. Endgames are judged by the tablebase, which is exact: an
// engine disagreement there is reported, not acted on.
// Usage: npx tsx scripts/library/verify.ts <band> [--dry]
import fs from "node:fs";
import path from "node:path";
import { DEFAULT_SETTINGS } from "../../src/core/analyze";
import { fenOf, playLine } from "../../src/core/chess";
import { EnginePool } from "../../src/core/engine";
import { isMateAfter, LOSS_THRESHOLD, type LibraryBandFile, type LibraryItem } from "../../src/core/library";
import { winPercentFor } from "../../src/core/winprob";
import type { PositionEval } from "../../src/core/types";
import { nodeTransport } from "../node-engine";

const [bandId, flag] = process.argv.slice(2);
const dry = flag === "--dry";
const file = path.join("public/folio/library", `${bandId}.json`);
const data = JSON.parse(fs.readFileSync(file, "utf8")) as LibraryBandFile;
const NODES = DEFAULT_SETTINGS.pass2Nodes * 2;
const pool = new EnginePool(() => nodeTransport(), Number(process.env.WORKERS ?? 8), 64);
await pool.start();

async function evalOf(fen: string, multiPv = 1): Promise<PositionEval> {
  let out!: PositionEval;
  await pool.run([fen], () => [{ fen, nodes: NODES, multiPv }], (_t, _r, ev) => void (out = ev));
  return out;
}
const turn = (fen: string) => (fen.split(" ")[1] === "w" ? "white" : "black");
const fineDemoted: string[] = [];

async function check(it: LibraryItem): Promise<string | undefined> {
  if (it.format === "line") {
    let cur = it.fen;
    const line = it.line!;
    for (let k = 0; k < line.length; k += 2) {
      const ev = await evalOf(cur);
      const best = ev.lines[0]?.pv[0];
      const last = k >= line.length - 1;
      if (best !== line[k] && !(last && best && isMateAfter(cur, best))) return `step ${k / 2 + 1}: engine plays ${best}, line ${line[k]}`;
      cur = fenOf(playLine(cur, line.slice(k, k + 2)).positions.at(-1)!);
    }
    return undefined;
  }
  if (it.format === "accept") {
    const ev = await evalOf(it.fen);
    const best = ev.lines[0]?.pv[0];
    if (!(best && it.accept!.includes(best))) return `engine plays ${best}, not in accept (${it.accept!.join(" ")})`;
    // "fine" moves count as right: none may be a blunder for this engine either (else it is only "near")
    if (it.fine?.length) {
      const side = turn(it.fen), bestWin = winPercentFor(ev.score, side);
      for (const u of [...it.fine]) {
        const after = await evalOf(fenOf(playLine(it.fen, [u]).positions[1]));
        if (bestWin - winPercentFor(after.score, side) >= LOSS_THRESHOLD) {
          it.fine = it.fine.filter((x) => x !== u); it.near = [...(it.near ?? []), u]; fineDemoted.push(`${it.id} ${u}`);
        }
      }
    }
    return undefined;
  }
  // choice: the answer must score best among the options
  const side = turn(it.fen);
  const wins: Record<string, number> = {};
  for (const o of it.options!) {
    const after = fenOf(playLine(it.fen, [o]).positions[1]);
    const ev = await evalOf(after);
    wins[o] = winPercentFor(ev.score, side);
  }
  const top = Object.entries(wins).sort((a, b) => b[1] - a[1])[0][0];
  return top === it.answer ? undefined : `engine prefers ${top} (${JSON.stringify(wins)})`;
}

const summary: Record<string, { checked: number; agree: number; dropped: string[]; tbDisagree: number }> = {};
for (const [cat, items] of Object.entries(data.categories)) {
  const s = (summary[cat] = { checked: 0, agree: 0, dropped: [] as string[], tbDisagree: 0 });
  const keep: LibraryItem[] = [];
  for (const it of items!) {
    s.checked++;
    const why = await check(it);
    if (!why) { s.agree++; keep.push(it); continue; }
    if (it.category === "endgame") { s.tbDisagree++; keep.push(it); console.error(`endgame ${it.id}: ${why} (tablebase kept)`); continue; }
    s.dropped.push(it.id);
    console.error(`drop ${cat} ${it.id}: ${why}`);
  }
  (data.categories as Record<string, LibraryItem[]>)[cat] = keep;
}
pool.stop();
data.sources.engine += `; verify.ts: ${Object.values(summary).reduce((a, s) => a + s.agree, 0)}/${Object.values(summary).reduce((a, s) => a + s.checked, 0)} agree at ${NODES} nodes`;
if (!dry) fs.writeFileSync(file, JSON.stringify(data));
console.log(JSON.stringify({ ...summary, fineDemoted }, null, 1));
process.exit(0);
