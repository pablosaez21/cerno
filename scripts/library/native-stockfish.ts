// Finds the native Stockfish for the offline scripts.
import fs from "node:fs";
import path from "node:path";

/**
 * `STOCKFISH`, or the first `stockfish` in PATH outside node_modules. npx and npm put
 * node_modules/.bin first, and the `stockfish` there is the npm package: a WASM build, whose lines
 * must not land in the cache of the native engine.
 */
export function nativeStockfish(env: Record<string, string | undefined> = process.env): string {
  if (env.STOCKFISH) return env.STOCKFISH;
  for (const dir of (env.PATH ?? "").split(path.delimiter)) {
    if (!dir || dir.split(path.sep).includes("node_modules")) continue;
    const file = path.join(dir, "stockfish");
    try {
      fs.accessSync(file, fs.constants.X_OK);
      return file;
    } catch {
      /* not here */
    }
  }
  throw new Error("Native Stockfish not found in PATH: install it (brew install stockfish) or set STOCKFISH=/path/to/stockfish");
}
