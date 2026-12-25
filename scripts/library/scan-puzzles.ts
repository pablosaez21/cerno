// Stage 1 of the exercise library: attack candidates from the Lichess puzzle database (CC0).
// Quality filter (consensus of projects that reuse the file, see the research report):
// rating deviation <= 80, 500+ plays, popularity >= 90, minus the puzzles flagged as ending
// too early (gr-g/lichess-puzzle-checker list, optional). The rating window per band is a
// declared hypothesis (LIBRARY_PUZZLE_WINDOW in src/core/library.ts), refined later by Maia.
// Themes voted on Lichess are NOT kept: tags are recomputed by our own rules.
//
// Usage: npx tsx scripts/library/scan-puzzles.ts <lichess_db_puzzle.csv.zst> <band> <out.jsonl> [flagged-ids.txt]
import { spawn } from "node:child_process";
import fs from "node:fs";
import readline from "node:readline";
import { fenOf, playLine } from "../../src/core/chess";
import { bandById, puzzleWindow } from "../../src/core/library";

const [csv, bandId, outFile, flaggedFile] = process.argv.slice(2);
const band = bandById(bandId);
const [lo, hi] = puzzleWindow(band);
const flagged = new Set(flaggedFile && fs.existsSync(flaggedFile) ? fs.readFileSync(flaggedFile, "utf8").split(/\s+/).filter(Boolean) : []);
const PER_STRATUM = Number(process.env.PER_STRATUM ?? 160);

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

// Reservoir per stratum (solver moves x 100-point rating bucket), keyed by hash for reproducibility.
const strata = new Map<string, { h: number; rec: Record<string, unknown> }[]>();
let total = 0, passed = 0;
const zstd = spawn("zstd", ["-dc", csv], { stdio: ["ignore", "pipe", "ignore"] });
const rl = readline.createInterface({ input: zstd.stdout, crlfDelay: Infinity });
rl.on("line", (line) => {
  if (line.startsWith("PuzzleId")) return;
  total++;
  const [id, fen, movesS, ratingS, rdS, popS, playsS, themes] = line.split(",");
  const rating = Number(ratingS), rd = Number(rdS), pop = Number(popS), plays = Number(playsS);
  if (rd > 80 || plays < 500 || pop < 90 || rating < lo || rating > hi || flagged.has(id)) return;
  const moves = movesS.split(" ");
  const solver = Math.floor(moves.length / 2);
  if (solver < 1 || solver > 4) return;
  passed++;
  const pieces = fen.split(" ")[0].replace(/[^a-zA-Z]/g, "").length;
  const kind = pieces - (moves[0] && /x/.test(moves[0]) ? 1 : 0) <= 7 ? "endgame" : "attack";
  const key = `${kind}:${solver}:${Math.floor(rating / 100)}`;
  const h = hash(id);
  const list = strata.get(key) ?? [];
  const rec = { kind, id, rating, rd, pop, plays, preFen: fen, moves, lichessThemes: themes.split(" ") };
  if (list.length < PER_STRATUM) list.push({ h, rec });
  else {
    // keep the PER_STRATUM smallest hashes
    let maxI = 0;
    for (let i = 1; i < list.length; i++) if (list[i].h > list[maxI].h) maxI = i;
    if (h < list[maxI].h) list[maxI] = { h, rec };
  }
  strata.set(key, list);
});
rl.on("close", () => {
  const out = fs.createWriteStream(outFile);
  let n = 0;
  for (const list of strata.values())
    for (const { rec } of list) {
      // The puzzle starts after the opponent's move (moves[0]).
      const { positions, moves } = playLine(rec.preFen as string, [(rec.moves as string[])[0]]);
      if (!moves.length) continue;
      out.write(JSON.stringify({ ...rec, fen: fenOf(positions[1]), line: (rec.moves as string[]).slice(1) }) + "\n");
      n++;
    }
  out.end();
  console.error(`puzzles ${total}, passed filter ${passed}, written ${n} (window [${lo}, ${hi}], flagged list ${flagged.size})`);
});
