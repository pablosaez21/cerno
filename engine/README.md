# Stockfish build with relaxed SIMD

`stockfish-19-lite-relaxed.{js,wasm}` is [Stockfish.js 19](https://github.com/nmrugg/stockfish.js) (lite net, single-threaded) at commit `df3a2434` with `cerno.patch` applied. It searches the same tree and prints the same lines as the npm build (`stockfish-19-lite-single`), faster. `src/core/engine-build.ts` picks it where the browser has relaxed SIMD; Safari gets the npm build.

What the patch changes:

- `-mrelaxed-simd`: Stockfish already has a path for the dot product of these instructions, which map to one ARM or VNNI instruction. Its inputs are 0 to 127, the range where every processor must give the same result. `-ffp-contract=off` keeps relaxed multiply-adds, which round differently per processor, out of the build.
- Two accumulator chains in the sparse layer, as Stockfish does for AVX-VNNI: the dot product has latency 3 and one chain waits for it.
- No Asyncify, and no pause every 45 ms to read a `stop` that Cerno never sends: searches end by nodes. **This build cannot be stopped in the middle of a search**; terminate its worker.

Speed of one engine, 60,000 nodes per position, same output in every line (Apple M5):

| | npm build | this build |
| --- | --- | --- |
| Node 24, 196 positions of 14 games | 1,321 kn/s | 1,801 kn/s (×1.36) |
| Chromium 151, 80 positions | 1,437 kn/s | 2,399 kn/s (×1.67) |

Tried and left out: three chains (no faster than two), profile-guided optimisation (under 1 %), and a build without relaxed SIMD for Safari (WebKit 26.5: ×1.02 over npm).

`build.sh` rebuilds both files with emscripten 6.0.9; two builds in different folders gave the same bytes.

## License

GPLv3, like Stockfish and Stockfish.js. The source is that commit plus `cerno.patch`. `scripts/copy-engine.mjs` publishes the patch and the license next to the engine.
