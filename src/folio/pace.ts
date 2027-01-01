// Worker count and time estimate for each load mode, shown on the cover before an analysis.
// Both are measurements on this device, not fixed figures: a few seconds of Stockfish give the
// nodes per second with 1, 2, 3… workers (efficiency cores make that far from linear), which picks
// the default count (softPoolSize); every finished analysis replaces the estimate's speed with the
// one it really had.
import { poolSizeFor, type LoadMode } from "@/core/engine";

/** Load mode selected on the cover until the user picks one. */
export const DEFAULT_LOAD: LoadMode = "soft";

/** Stockfish nodes per new game, all stages (passes 1 and 2, peer candidates): 1,403 M in 100 blitz
 *  games. A finished analysis replaces it with the user's own. */
export const NODES_PER_GAME = 14_000_000;
/** The same without WebGPU, where only the judged moves get candidates: 280 M in 30 games. */
export const NODES_PER_GAME_NO_GPU = 9_300_000;
/** What is left of a run without Stockfish searching (engine start, ladder, report): 6.3 s with 3
 *  workers and 7 s with 9, 100 games, Apple M5, Chromium. */
export const FIXED_S = 7;
/** Without WebGPU, Maia overlaps Stockfish except for the Elo ladder, on the processor: 27 s for 30
 *  games (1,827 queries, 9 engines, Apple M5). 100 games ask for 2,940 queries, not three times as
 *  many, hence the cap. Scaled by this device's speed. */
export const LADDER_CPU_S_PER_GAME = 0.9;
export const LADDER_CPU_MAX_S = 43;
/** Nodes per second and worker in that run. */
const REF_NPS_PER_WORKER = 470_000;
/** A whole analysis runs slower than the short calibration (engines sharing power with Maia's GPU
 *  work, heat, idle workers at the end): 0.62 and 0.70 of it in two runs with 3 workers, 100 games,
 *  Apple M5, Chromium. Used until this device has finished an analysis of its own. */
export const CALIB_EFFICIENCY = 0.68;

/** Bump when the engine or the pipeline changes speed: figures from before it are measured again. */
export const PACE_VERSION = 2;

export interface Pace {
  version: number;
  /** navigator.hardwareConcurrency when measured: a different count means another machine or setting. */
  cores: number;
  /** Nodes per second with N workers (keyed by N) in the short calibration. */
  calib: Record<number, number>;
  /** Set once the calibration has gone from 1 worker up to where they slow down (calibrateRamp). */
  ramp?: boolean;
  /** Nodes per second with N workers over a whole analysis (tails, Maia alongside, the page drawing). */
  run: Record<number, number>;
  /** Stockfish nodes per new game in this user's last analysis. */
  nodesPerGame?: number;
}

export interface ModeEstimate {
  workers: number;
  /** Seconds for `games` new games; undefined until measured. */
  secs?: number;
}

export function estimateSecs(games: number, nps: number, nodesPerGame?: number, maiaOnCpu = false, workers = 1): number {
  const nodes = games * (nodesPerGame ?? (maiaOnCpu ? NODES_PER_GAME_NO_GPU : NODES_PER_GAME));
  const ladder = maiaOnCpu ? Math.min(games * LADDER_CPU_S_PER_GAME, LADDER_CPU_MAX_S) * (REF_NPS_PER_WORKER / (nps / workers)) : 0;
  return FIXED_S + nodes / nps + ladder;
}

/** Speed with N workers: a whole analysis with N if there was one, else the calibration
 *  corrected by how far whole analyses fell from it on this device. */
export function npsFor(pace: Pace, workers: number): number | undefined {
  if (pace.run[workers]) return pace.run[workers];
  const c = pace.calib[workers];
  if (!c) return undefined;
  const ratios = Object.keys(pace.run).filter((k) => pace.calib[+k]).map((k) => pace.run[+k] / pace.calib[+k]);
  return c * (ratios.length ? ratios.reduce((a, b) => a + b, 0) / ratios.length : CALIB_EFFICIENCY);
}

export function estimates(pace: Pace | undefined, cores: number | undefined, games: number, maiaOnCpu = false, cap = 12): Record<LoadMode, ModeEstimate> {
  const out = {} as Record<LoadMode, ModeEstimate>;
  for (const mode of ["soft", "full"] as LoadMode[]) {
    const mine = current(pace, cores);
    const workers = poolSizeFor(mode, cores, mine?.ramp ? mine.calib : undefined, cap);
    const nps = mine ? npsFor(mine, workers) : undefined;
    out[mode] = { workers, secs: nps ? estimateSecs(games, nps, mine?.nodesPerGame, maiaOnCpu, workers) : undefined };
  }
  return out;
}

/** Figures measured with this version on this machine; undefined if there are none. */
export const current = (pace: Pace | undefined, cores: number | undefined): Pace | undefined => (pace?.version === PACE_VERSION && pace.cores === cores ? pace : undefined);

const fresh = (pace: Pace | undefined, cores: number): Pace => current(pace, cores) ?? { version: PACE_VERSION, cores, calib: {}, run: {} };

export function calibrated(pace: Pace | undefined, cores: number, nps: Record<number, number>, ramp = false): Pace {
  const base = fresh(pace, cores);
  // A new ramp replaces the old figures: mixing two sessions would bend the curve that picks the count.
  return { ...base, calib: ramp ? nps : { ...base.calib, ...nps }, ramp: ramp || base.ramp };
}

/** Worker count for a load mode on this device, from its calibration when there is one. */
export function workersFor(mode: LoadMode, pace: Pace | undefined, cores: number, cap = 12): number {
  const mine = current(pace, cores);
  return poolSizeFor(mode, cores, mine?.ramp ? mine.calib : undefined, cap);
}

/** What an analysis teaches: its real speed, if enough new games were searched to trust it. */
export function learn(pace: Pace | undefined, cores: number, run: { workers: number; nodes: number; stockfishMs: number; freshGames: number }): Pace | undefined {
  if (run.freshGames < 10 || run.stockfishMs <= 0 || run.nodes <= 0) return pace;
  const base = fresh(pace, cores);
  return { ...base, run: { ...base.run, [run.workers]: Math.round(run.nodes / (run.stockfishMs / 1000)) }, nodesPerGame: Math.round(run.nodes / run.freshGames) };
}

/** "~6 min", "~40 s": rounded, since it is an estimate. */
export function formatSecs(s: number): string {
  if (s < 60) return `~${Math.max(10, Math.round(s / 10) * 10)} s`;
  return `~${Math.round(s / 60)} min`;
}
