// The stages of a run as the wait screen shows them, and how far along the whole run is.
// Stages overlap (run.ts), so each one says by itself when it has ended.
import type { RunProgress } from "./run";

export type StageState = "wait" | "run" | "done" | "skip";
export const STAGES = ["fetch", "model", "pass1", "pass2", "maia", "cand", "ladder", "book"] as const;
export type StageKey = (typeof STAGES)[number];
export interface Stage {
  state: StageState;
  done: number;
  total: number;
}

/** Share of a first run's time per stage, WebGPU: Stockfish's nodes per stage in 100 games (293, 501
 *  and 609 M), since Maia runs on the GPU meanwhile, and ~1.5 % for the ladder. */
const WEIGHTS: Partial<Record<StageKey, number>> = { pass1: 0.21, pass2: 0.35, cand: 0.42, ladder: 0.015, book: 0.005 };
/** Without WebGPU (30 games, 100 s): only judged moves get candidates, Maia overlaps Stockfish on the
 *  processor, and the ladder is a stretch of its own (23 s). */
const WEIGHTS_WASM: Partial<Record<StageKey, number>> = { pass1: 0.23, pass2: 0.4, cand: 0.11, ladder: 0.25, book: 0.01 };

const PHASES: Partial<Record<RunProgress["phase"], StageKey>> = {
  "maia-download": "model",
  pass1: "pass1",
  pass2: "pass2",
  "peers-maia": "maia",
  "peers-candidates": "cand",
  ladder: "ladder",
};

export class StageBoard {
  readonly stages: Record<StageKey, Stage> = Object.fromEntries(STAGES.map((k) => [k, { state: "wait", done: 0, total: 0 }])) as Record<StageKey, Stage>;
  private reached = 0;

  set(k: StageKey, state: StageState, done = 0, total = 0): void {
    this.stages[k] = { state, done, total };
  }

  apply(p: RunProgress): void {
    if (p.phase === "fetch") {
      if (p.done && p.done === p.total) this.set("fetch", "done", p.done);
      else this.set("fetch", "run");
      return;
    }
    const k = PHASES[p.phase];
    if (!k) return;
    // `total` can be an estimate that `done` reaches before the end: those stages say when they are complete.
    const ended = "complete" in p ? p.complete : p.done >= p.total;
    this.set(k, ended ? "done" : "run", p.done, p.total);
  }

  /** Stages that never started did not have anything to do. */
  skipWaiting(...keys: StageKey[]): void {
    for (const k of keys) if (this.stages[k].state === "wait") this.set(k, "skip");
  }

  /** What is running now, joined ("pass1+maia"). */
  running(): string {
    return STAGES.filter((k) => this.stages[k].state === "run").join("+");
  }

  /** 0..1, by where the time goes. It never goes back, though the estimated totals can grow. */
  fraction(backend?: "webgpu" | "wasm"): number {
    // With no model there are no candidates or ladder. Counting skipped stages as
    // work already done would put a Stockfish-only run at 44% before fetching games.
    const weights = this.stages.maia.state === "skip" ? { pass1: 0.37, pass2: 0.62, book: 0.01 } : backend === "wasm" ? WEIGHTS_WASM : WEIGHTS;
    const share = ({ state, done, total }: Stage) => (state === "done" || state === "skip" ? 1 : total ? Math.min(1, done / total) : 0);
    const now = Object.entries(weights).reduce((a, [k, w]) => a + w * share(this.stages[k as StageKey]), 0);
    return (this.reached = Math.max(this.reached, now));
  }
}
