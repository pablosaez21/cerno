// Where the exercise-library scripts keep what is expensive to compute or download: engine lines,
// tablebase answers and Maia policies. One folder for every band, worktree and session, outside
// the temporary directories that the system empties.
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
export const engineCache = (bin: string) => engineCacheFile(spawnSync(bin, { input: "uci\nquit\n", encoding: "utf8", timeout: 10_000 }).stdout ?? "");

export const tablebaseCache = (dir = cacheDir()) => path.join(dir, "tablebase.jsonl");
/** One file per model file name. */
export const maiaCache = (model: string, dir = cacheDir()) => path.join(dir, `maia-${slug(path.basename(model, ".onnx"))}.jsonl`);
