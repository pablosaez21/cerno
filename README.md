# Cerno

Cerno finds a chess player's weaknesses in their recent games: tactics, openings, endgames, strategy and the clock. Every conclusion links to the positions behind it, and the training recommendations come from fixed rules, not from a language model. It all runs in the browser, with no backend.

![Contents of the study of pablosae's last 100 games](docs/screenshots/contents.webp)

| | |
|---|---|
| ![Cover](docs/screenshots/cover.webp) | ![Analysis under way](docs/screenshots/wait.webp) |
| Pick the player, the source and how many games. | One square per game. Its win % curve appears once Stockfish has read it. |
| ![A finding](docs/screenshots/finding.webp) | ![The same finding at night](docs/screenshots/finding-night.webp) |
| A finding: each position with the mistake in red pencil, and how many players of each rating find a good move there (Maia-3). | The same page in the night theme. |
| ![An exercise](docs/screenshots/exercise.webp) | ![A game](docs/screenshots/game.webp) |
| Exercises come from the player's own mistakes. | Every game, move by move, with the engine's verdicts. |
| <img src="docs/screenshots/contents-mobile.webp" width="300" alt="Contents on a phone"> | <img src="docs/screenshots/finding-mobile.webp" width="300" alt="A finding on a phone"> |

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
```

`/` is the app, typeset as an annotated chess book: contents, one chapter per area, the chapter against your opponents, exercises, the games and the method. Its scripts and styles are plain files in `public/folio/`. `src/folio/host.ts` loads them (in a build, from copies whose URL has the hash of their content, `scripts/version-folio.mjs`), runs the analysis and saves the last study in IndexedDB. `src/core/folio-data.ts` turns the report into the data the interface reads and computes Maia's Elo ladder (17 ratings) for the positions it shows. «Export» (`public/folio/export.js`) gives the study as a PDF, laid out by the app itself on A4 landscape sheets (cover, contents with page numbers, running head and page numbers; the browser's print dialog saves it), or as Markdown for AI agents (same chapters, every diagram as FEN).

`/lab` is a debug page with the raw report and timings. `/review` shows 30 random errors from the last lab report so a player can mark whether each label is right.

Static build: `npm run build` writes `out/`, and `node scripts/serve-out.mjs` serves it.

## How it works

Games come from the public Chess.com and Lichess APIs or from a PGN file. Stockfish 19 (WASM, lite net) runs in Web Workers, with a faster build of our own where the browser has relaxed SIMD and the npm one elsewhere (same output; [engine/README.md](engine/README.md)). Maia-3 (5M, ONNX) runs in its own worker with onnxruntime-web, and results are cached in IndexedDB. Maia's model and runtime (24.5 MB compressed) download once, resume after a dropped connection, are checked against pinned hashes and stay in the Cache API (`src/core/maia-files.ts`). On the single-game form they start downloading when someone types a username, searches or pastes a game that would use Maia, never on merely opening it, with data saver or on 2G.

1. Fetch the last N games (`src/core/sources.ts`). A repeat asks only for what can have changed: Chess.com months known to have no game of the chosen time classes are skipped, and Lichess sends only the recent games (`src/core/game-lists.ts` says what is kept, for how long and when everything is fetched again).
2. Pass 1 searches every position once at 60k nodes. Pass 2 searches the player's moves that lose win probability at 500k nodes with MultiPV 2, before and after the move (`src/core/analyze.ts`).
3. Judge each move by the win probability it loses, with the Lichess formula and thresholds (`src/core/winprob.ts`). Find its phase (`src/core/phase.ts`) and tactical evidence (`src/core/tactics.ts`), and give it one category (`src/core/classify.ts`).
4. Compare the player with their opponents in the same games (`src/core/peer-analysis.ts`, `peers.ts`, `peer-stats.ts`, `profile.ts`, `style.ts`, `repertoire.ts`). Maia-3 models Lichess blitz players at five Elo levels, and Stockfish rates each candidate move. A weakness is a kind of position where the player's moves are worse than their opponents', after adjusting both for how hard the positions were. Each one has an interval and a grade (confirmed, suggestive, within noise), from a game bootstrap with Benjamini-Hochberg. The report adds style traits, recurring opening leaks with what stronger players choose there, and per-error numbers such as how often players 200 Elo higher find a good move.
5. Build the report: category stats, findings with evidence, three recommendations and exercises (`src/core/report.ts`, its parts in `src/core/reporting/`). The contract is in [REPORT.md](REPORT.md).

The steps overlap (`src/folio/run.ts`). A game goes to pass 2 as soon as its own positions have their pass-1 evaluations, and its candidate moves are searched once Maia has predicted it. Maia runs meanwhile, on the GPU with WebGPU and on one more CPU worker without it. The engines take everything from one queue (`src/core/engine-pool.ts`): pass 1 first, then pass 2, then candidates, and the longest task first within the last two, so none is left idle waiting for another stage. An evaluation depends only on its position, its nodes and the earlier searches of its own task, and those are fixed in game order before anything is timed, so the report is the same whatever finishes first.

The Maia-3 model is not in git. `npm run build` downloads `maia3-5m.onnx` (21 MB) from this repo's `maia3-onnx-v1` release and checks its SHA-256. `scripts/maia/export.py` rebuilds it from the official weights.

Measured on a fanless Apple M5 (10 cores, Maia on WebGPU), Chromium, empty cache, 100 blitz games with the full peer profile, on a machine already hot from earlier runs: 8 min 23 s with the default 3 Stockfish workers (12 min 13 s before the overlapping pipeline and the faster engine) and 5 min 57 s with 9 (8 min 30 s before), with the same study. The base report is ready at 5 min 18 s and 3 min 39 s. Heat matters: 10 games with 9 workers took 32 s cool and 46–51 s hot, so compare two versions only in alternate runs. A second run of the same games comes from the cache, without starting an engine or loading the model.

The analysis runs, by default, with a worker count measured on each device: the cover's calibration (`calibrateRamp` in `src/folio/calibrate.ts`, about 4 s) adds Stockfish workers one at a time until one adds less than half of what a lone worker reaches (efficiency cores, a core's second thread), and the default is one less than those fast workers, between a third and half of the cores (`softPoolSize` in `src/core/engine-load.ts`). On an Apple M5 (4 fast + 6 efficiency cores) that is 3; with 5, as before, the CPU reached the "serious" and "critical" pressure states, with 3 it stayed "nominal" (100 games, Chromium, `scripts/measure-stalls.mjs`) at 1.4 times the time. "Flat out" (all cores but one) stays as an explicit choice for a computer left alone, without a time estimate. Where the browser has the Compute Pressure API (Chrome 125+ on desktop), the default mode takes engines away while the whole system is under CPU pressure and gives them back after 20 calm seconds (`src/folio/pressure.ts`). The report is the same with any worker count, also when it changes mid-run (fixed nodes, one thread per engine, `ucinewgame` per game; `src/core/__tests__/pool-size.test.ts` checks it with the real engine). The wait screen's «Copiar diagnóstico» copies, without sending anything, the browser, cores, memory, engines, Maia's backend, the time, stalls and pressure states per phase. The live findings of the wait screen are rebuilt in a worker (`src/folio/findings-worker.ts`): on the page's thread they caused 22 stalls of up to 200 ms in pass 2 of 100 games, now none. Maia keeps its batches of 256 queries: the batch size is part of the result (64 or 32 changed every one of 3,000 predictions, by up to 0.005; `scripts/measure-maia-batch.mjs`). The time estimate is the calibration corrected by how much slower a whole analysis runs (about 0.68 of it on the M5), then replaced by the speed of the device's own last analysis (`src/folio/pace.ts`).

The [mobile policy](REPORT.md#level-maia-3) caps engine allocations even during calibration and at full load. iOS and low-memory devices build a Stockfish-only study. On other supported mobile devices, Stockfish and Maia take turns and the same search settings and Maia batches apply. Worker failures trigger a bounded retry with one baseline engine. A visible mobile run requests a screen wake lock where available and flushes pending evaluations when hidden. If a page disappears without clearing its session marker, opening it again offers to reuse the cached work. Pasted games must be supplied again. A marker left during Maia inference or the ladder disables Maia locally. Run `node scripts/mobile-smoke.mjs` after the static build to check the exported app in Playwright WebKit and Chromium with local fixtures.

Validation (measured, see REPORT.md): synthetic players with planted weaknesses (unbiased; 6.7% of null players get any discovery; power 0.87 for a -200 Elo middlegame gap), 16 external Lichess players (the overall gap correlates 0.38 with results beyond rating), and a holdout of the reference player's older games. `scripts/peers/` reproduces each one.

## Checks

```bash
npm test           # unit tests, no network
npm run test:fast  # the same without the four files that run the real engine: seconds
npm run typecheck
npm run lint
npx tsx scripts/bench.ts <chesscom-games.json> <user> [workers] [pass1Nodes] [pass2Nodes]
node scripts/measure-browser.mjs <chesscom-user> [games]   # needs the static server running
```

## License

AGPL-3.0-or-later. It ships Stockfish (GPLv3) and the Maia-3 model (AGPLv3). Opening names: [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0).
