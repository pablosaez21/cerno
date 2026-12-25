// Copies the Stockfish WASM builds (lite net, single-threaded) to public/engine, where the browser
// loads them as Web Workers: the npm package's, and ours with relaxed SIMD (engine/README.md).
// GPLv3: the license, and the changes of our build, travel with the engine.
import fs from "node:fs";
import path from "node:path";

const dest = path.resolve("public/engine");
fs.mkdirSync(dest, { recursive: true });
for (const file of [
  "node_modules/stockfish/bin/stockfish-19-lite-single.js",
  "node_modules/stockfish/bin/stockfish-19-lite-single.wasm",
  "node_modules/stockfish/Copying.txt",
  "engine/stockfish-19-lite-relaxed.js",
  "engine/stockfish-19-lite-relaxed.wasm",
  "engine/cerno.patch",
  "engine/README.md",
]) {
  fs.copyFileSync(path.resolve(file), path.join(dest, path.basename(file)));
}
console.log("engine copied to public/engine");
