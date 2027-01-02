// Where the exercise-library scripts keep what is expensive to compute or download: engine lines,
// tablebase answers and Maia policies. One folder for every band, worktree and session, outside
// the temporary directories that the system empties. Everything here can be computed again: to free
// the space, delete the folder.
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";

const slug = (s: string) => s.trim().replace(/[^A-Za-z0-9.]+/g, "-");

export function cacheDir(env: Record<string, string | undefined> = process.env): string {
  return env.CERNO_LIBRARY_CACHE || path.join(os.homedir(), ".cache", "cerno", "library");
}

/** One file per engine version: another Stockfish gives other lines for the same nodes. */
export function engineCacheFile(uciOutput: string, dir = cacheDir()): string {
  const name = /^id name (.+)$/m.exec(uciOutput)?.[1];
  if (!name) throw new Error("the engine did not say its name");
  return path.join(dir, `engine-${slug(name)}.jsonl`);
}
/** Asks the engine its name. The WASM builds need stdin open while they start, hence the wait. */
export function engineCache(bin: string): string {
  const ask = (wait: number) => spawnSync("sh", ["-c", `(echo uci; sleep ${wait}; echo quit) | "$0"`, bin], { encoding: "utf8", timeout: 15_000 }).stdout ?? "";
  const quick = ask(0);
  return engineCacheFile(/^id name /m.test(quick) ? quick : ask(4));
}

export const tablebaseCache = (dir = cacheDir()) => path.join(dir, "tablebase.jsonl");
/** One file per model file name. */
export const maiaCache = (model: string, dir = cacheDir()) => path.join(dir, `maia-${slug(path.basename(model, ".onnx"))}.jsonl`);
