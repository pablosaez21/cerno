/**
 * The game on the cover's column: Morphy's "Opera game" (Paris 1858) read by the native Stockfish.
 *   npx tsx scripts/opera.ts        writes public/folio/opera.js
 * Every move keeps White's win% after it, its judgement by the report's own thresholds and, when it
 * is an error, the engine's move. Needs `stockfish` in the PATH; the page only reads the result.
 */
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Chess } from "chessops/chess";
import { parseSan } from "chessops/san";
import { fenOf } from "../src/core/chess";
import { judge } from "../src/core/winprob";
import { EnginePoolNative } from "./library/tools";

const NODES = 4_000_000;
const MOVES = "e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#".split(" ");

async function main() {
  const pos = Chess.default();
  const fens = [fenOf(pos), ...MOVES.map((san) => (pos.play(parseSan(pos, san)!), fenOf(pos)))];
  const pool = new EnginePoolNative(path.join(tmpdir(), `opera-${NODES}.jsonl`), 6);
  const lines = await Promise.all(fens.slice(0, -1).map((fen) => pool.analyse(fen, { multipv: 1, nodes: NODES })));
  // what the engine weighs at each point: shown as passing strokes, never as a verdict
  const tries = await Promise.all(fens.slice(0, -1).map((fen) => pool.analyse(fen, { multipv: 3, nodes: NODES / 4 })));
  const white = lines.map((l, i) => (i % 2 ? 100 - l[0].win : l[0].win)).concat(100); // the last move is mate
  const plies = MOVES.map((san, i) => {
    const loss = (white[i] - white[i + 1]) * (i % 2 ? -1 : 1), j = judge(loss);
    return { san, white: Math.round(white[i + 1] * 10) / 10, loss: Math.max(0, Math.round(loss * 10) / 10), tries: [...new Set(tries[i].map((l) => l.uci))], ...(j ? { judge: j, best: lines[i][0].uci } : {}) };
  });
  writeFileSync(
    "public/folio/opera.js",
    `/* Written by scripts/opera.ts (Stockfish, ${NODES / 1e6} M nodes a position). Do not edit by hand.\n * white: White's win% after the move; loss: what it cost the player;\n * judge, best: the report's thresholds and the engine's move; tries: the three moves the engine liked most (${NODES / 4e6} M nodes). */\nwindow.FOLIO_OPERA = [\n${plies.map((p) => "  " + JSON.stringify(p)).join(",\n")},\n];\n`,
  );
  process.exit(0);
}
void main();
