// Stage 1 of the exercise library: candidate positions from Lichess's open game database.
// Reads a (possibly truncated) monthly dump, keeps rated rapid games whose two players are
// both inside a band's Lichess rapid window, and writes candidate positions as JSON lines.
// Lichess's own [%eval] comments are used only to pre-filter: every candidate is
// re-analysed later with our engine (analyse.ts), which decides.
//
// Usage: npx tsx scripts/library/scan-games.ts <dump.pgn.zst> <band> <out.jsonl>
//   e.g. scan-games.ts lichess_db_standard_rated_2026-11.pgn.zst 1200-1400 games-1200.jsonl
// The dump is CC0 (https://database.lichess.org/). It may be a byte-range prefix: the
// last, truncated game is dropped.
import { spawn } from "node:child_process";
import fs from "node:fs";
import readline from "node:readline";
import { parsePgn, parseComment, startingPosition, type PgnNodeData, type ChildNode } from "chessops/pgn";
import { parseSan } from "chessops/san";
import { fenOf, toStdUci } from "../../src/core/chess";
import { bandById, lichessWindow } from "../../src/core/library";
import { winPercentWhite } from "../../src/core/winprob";

const [dump, bandId, outFile] = process.argv.slice(2);
if (!dump || !bandId || !outFile) {
  console.error("usage: scan-games.ts <dump.pgn.zst> <band> <out.jsonl>");
  process.exit(1);
}
const band = bandById(bandId);
const [lo, hi] = lichessWindow(band);
const MAX_GAMES = Number(process.env.MAX_GAMES ?? Infinity);

const out = fs.createWriteStream(outFile);
const zstd = spawn("zstd", ["-dc", dump], { stdio: ["ignore", "pipe", "ignore"] });
const rl = readline.createInterface({ input: zstd.stdout, crlfDelay: Infinity });

let buf: string[] = [];
let inMoves = false;
let seen = 0, kept = 0, withEval = 0, written = 0;
const counts: Record<string, number> = {};

function header(name: string): string | undefined {
  for (const l of buf) if (l.startsWith(`[${name} "`)) return l.slice(name.length + 3, -2);
  return undefined;
}

type Ev = { cp?: number; mate?: number };
function whiteWin(e: Ev | undefined): number | undefined {
  if (!e) return undefined;
  return winPercentWhite(e.mate !== undefined ? { mate: e.mate } : { cp: e.cp! });
}

function emit(rec: Record<string, unknown>) {
  out.write(JSON.stringify(rec) + "\n");
  written++;
  counts[rec.kind as string] = (counts[rec.kind as string] ?? 0) + 1;
}

function pieces(fen: string): number {
  return fen.split(" ")[0].replace(/[^a-zA-Z]/g, "").length;
}

// Deterministic per-game sampler (no Math.random: the build must be reproducible).
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function processGame() {
  seen++;
  const event = header("Event") ?? "";
  if (!event.startsWith("Rated Rapid")) return;
  const we = Number(header("WhiteElo")), be = Number(header("BlackElo"));
  if (!(we >= lo && we <= hi && be >= lo && be <= hi)) return;
  const text = buf.join("\n");
  if (!text.includes("[%eval")) return;
  kept++;
  const game = parsePgn(text)[0];
  if (!game) return;
  const site = header("Site") ?? "";
  const gameId = site.split("/").pop() ?? "";
  const pos = startingPosition(game.headers).unwrap();
  const fens: string[] = [fenOf(pos as never)];
  let prevEval: Ev | undefined = { cp: 20 };
  let ply = 0;
  let node = game.moves;
  const rows: { ply: number; fenBefore: string; uci: string; san: string; evBefore?: Ev; evAfter?: Ev; clock?: number; capture: boolean; check: boolean; history: string[] }[] = [];
  let hasEval = false;
  while (node.children.length) {
    const child = node.children[0] as ChildNode<PgnNodeData>;
    const move = parseSan(pos, child.data.san);
    if (!move) break;
    ply++;
    const fenBefore = fens[fens.length - 1];
    const uci = toStdUci(pos as never, move);
    const capture = child.data.san.includes("x");
    pos.play(move);
    const after = fenOf(pos as never);
    let ev: Ev | undefined;
    let clock: number | undefined;
    for (const c of child.data.comments ?? []) {
      const pc = parseComment(c);
      if (pc.evaluation) {
        ev = "mate" in pc.evaluation && pc.evaluation.mate !== undefined ? { mate: pc.evaluation.mate } : { cp: Math.round((pc.evaluation as { pawns: number }).pawns * 100) };
        hasEval = true;
      }
      if (pc.clock !== undefined) clock = pc.clock;
    }
    rows.push({ ply, fenBefore, uci, san: child.data.san, evBefore: prevEval, evAfter: ev, clock, capture, check: child.data.san.includes("+") || child.data.san.includes("#"), history: fens.slice(-7) });
    fens.push(after);
    prevEval = ev;
    node = child;
  }
  if (!hasEval) return;
  withEval++;
  // Clock before the move = the mover's clock after his previous move.
  const clockBefore = (i: number) => (i >= 2 ? rows[i - 2].clock : undefined);
  const base = Number((header("TimeControl") ?? "0+0").split("+")[0]);
  const h = hash(gameId);
  // Up to four level positions per game (plies chosen by a hash of the game id).
  const span = Math.min(50, rows.length - 16);
  const quietPicks = new Set(rows.length > 30 ? [0, 1, 2, 3].map((k) => 14 + ((h >>> (k * 7)) % span)) : []);
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const white = r.ply % 2 === 1;
    const wb = whiteWin(r.evBefore), wa = whiteWin(r.evAfter);
    if (wb === undefined || wa === undefined) continue;
    const before = white ? wb : 100 - wb, after = white ? wa : 100 - wa;
    const loss = before - after;
    const clk = clockBefore(i);
    const enoughClock = clk === undefined || clk >= Math.max(60, base * 0.1);
    const rec = { gameId, ply: r.ply, fen: r.fenBefore, history: r.history, played: r.uci, san: r.san, winBefore: Math.round(before * 10) / 10, winAfter: Math.round(after * 10) / 10, clock: clk, base, elo: white ? we : be, eloOppo: white ? be : we };
    const n = pieces(r.fenBefore);
    // Endgames: up to 7 pieces (Lichess tablebase range). Errors and winning positions.
    if (n <= 7 && enoughClock) {
      if (loss >= 10 || before >= 80) emit({ kind: "endgame", ...rec });
      continue;
    }
    // Safe opening (bands below 1200): a band player's blunder in the first ten moves, position still in play.
    if (r.ply >= 6 && r.ply <= 20 && enoughClock && loss >= 15 && before >= 30 && before <= 85) emit({ kind: "opening", ...rec });
    if (r.ply < 12 || !enoughClock) continue;
    // A band player's blunder in a position still in play: defence candidate.
    if (loss >= 15 && before >= 30 && before <= 85) emit({ kind: "defense", ...rec });
    // A capture or check that cost 10+ in a level position: "nothing there" candidate.
    else if (loss >= 10 && (r.capture || r.check) && before >= 35 && before <= 70) emit({ kind: "quiet_trap", ...rec });
    // One level position per game, away from captures: strategy / quiet candidate.
    if (quietPicks.has(i) && before >= 30 && before <= 70 && !r.capture && !(i > 0 && rows[i - 1].capture) && !(i > 0 && rows[i - 1].check)) emit({ kind: "quiet", ...rec });
  }
}

rl.on("line", (line) => {
  if (line.startsWith("[Event ") && buf.length && inMoves) {
    try {
      processGame();
    } catch {
      /* malformed or truncated game */
    }
    buf = [];
    inMoves = false;
    if (seen % 500000 === 0) process.stderr.write(`seen ${seen} kept ${kept} written ${written}\n`);
    if (seen >= MAX_GAMES) {
      zstd.kill();
      rl.close();
    }
  }
  if (line.startsWith("1.") || line.startsWith("1...")) inMoves = true;
  buf.push(line);
});
rl.on("close", () => {
  // The last game may be truncated: it is dropped.
  out.end();
  console.error(`\nseen ${seen} band-rapid ${kept} with-eval ${withEval} written ${written}`, counts, `window [${lo}, ${hi}]`);
});
