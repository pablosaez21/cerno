#!/bin/sh
# Rebuilds engine/stockfish-19-lite-relaxed.{js,wasm}: Stockfish.js at a fixed commit plus
# cerno.patch, with the compiler its npm package is built with. Needs emscripten 6.0.9 active
# (`source emsdk_env.sh`). Usage: engine/build.sh [work dir]
set -eu
COMMIT=df3a24345abbd633dd0b420f19ca911544196ba5
EMCC=6.0.9
here=$(cd "$(dirname "$0")" && pwd)
work=${1:-$(mktemp -d)}

emcc --version | head -1 | grep -qF " $EMCC " || { echo "emscripten $EMCC needed" >&2; exit 1; }
git init -q "$work/stockfish.js"
cd "$work/stockfish.js"
git fetch -q --depth 1 https://github.com/nmrugg/stockfish.js "$COMMIT"
git checkout -q FETCH_HEAD
git apply "$here/cerno.patch"
# The nets are downloaded by the build, which checks their hash.
node build.js --lite --single-threaded -f
for ext in js wasm; do cp "src/stockfish-19-lite-single.$ext" "$here/stockfish-19-lite-relaxed.$ext"; done
chmod 644 "$here"/stockfish-19-lite-relaxed.*
shasum -a 256 "$here"/stockfish-19-lite-relaxed.*
