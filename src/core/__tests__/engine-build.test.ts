// Our Stockfish build (engine/) must be the npm one, only faster: same tree, same lines. The cache
// and the reports of both are shared because of this.
import { expect, it } from "vitest";
import { nodeTransport } from "../../../scripts/node-engine";
import { BASE_BUILD, engineBuild, FAST_BUILD } from "../engine-build";

const FENS = [
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
  "r2q1rk1/pp2bppp/2n1pn2/2pp4/3P4/2PBPN2/PP1N1PPP/R2QK2R w KQ - 0 9",
  "r1b2rk1/1pq1bppp/p1nppn2/8/3NP3/2N1B3/PPPQBPPP/R4RK1 b - - 0 11",
  "r4rk1/1b2qppp/p2p1n2/1pn1p3/4P3/1BN2N1P/PPP2PP1/R2QR1K1 w - - 2 14",
  "3r2k1/pp3pp1/2p1b2p/4P3/2P5/1P3N1P/P4PP1/3R2K1 w - - 0 24",
  "8/5pk1/6p1/3P4/2P5/6P1/5PK1/8 w - - 0 40",
  "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1",
];

/** Every line of a fixed list of searches, without what depends on the clock. */
async function searches(build: string): Promise<string[]> {
  const engine = nodeTransport(build);
  const lines: string[] = [];
  const until = (prefix: string, ...cmds: string[]) =>
    new Promise<void>((resolve) => {
      engine.onLine((l) => {
        if (l.startsWith("info ") || l.startsWith("bestmove")) lines.push(l.replace(/ (time|nps|hashfull) \d+/g, ""));
        if (l.startsWith(prefix)) resolve();
      });
      cmds.forEach((c) => engine.send(c));
    });
  await until("uciok", "uci");
  for (const multiPv of [1, 2]) {
    await until("readyok", "setoption name Hash value 16", `setoption name MultiPV value ${multiPv}`, "ucinewgame", "isready");
    for (const fen of FENS) await until("bestmove", `position fen ${fen}`, "go nodes 60000");
  }
  engine.terminate();
  return lines;
}

it("searches exactly like the npm build", async () => {
  expect(engineBuild()).toBe(FAST_BUILD); // Node has relaxed SIMD.
  const [ours, npm] = await Promise.all([searches(FAST_BUILD), searches(BASE_BUILD)]);
  expect(ours.length).toBeGreaterThan(200);
  expect(ours).toEqual(npm);
}, 60_000);
