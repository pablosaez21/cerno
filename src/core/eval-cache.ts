// Evaluations: the cache that outlives a run and the board of the ones a run is producing.
import type { AnalyzedGame } from "./analyze";
import { deferred, type Deferred } from "./async";
import type { PositionEval } from "./types";

/** Where evaluations and finished games are kept between runs (IndexedDB, a file, memory). */
export interface EvalCache {
  getEval(key: string): Promise<PositionEval | undefined>;
  /** Many at once, in the order of `keys`: one transaction instead of thousands. */
  getEvals?(keys: string[]): Promise<(PositionEval | undefined)[]>;
  setEval(key: string, ev: PositionEval): Promise<void>;
  getGame(key: string): Promise<AnalyzedGame | undefined>;
  setGame(key: string, game: AnalyzedGame): Promise<void>;
}

/** The cached evaluations of `keys` (repeated ones read once). A cache that fails reads as empty. */
export async function readEvals(cache: EvalCache | undefined, keys: Iterable<string>): Promise<Map<string, PositionEval>> {
  const out = new Map<string, PositionEval>();
  const list = [...new Set(keys)];
  if (!cache || !list.length) return out;
  try {
    const found = cache.getEvals ? await cache.getEvals(list) : await Promise.all(list.map((k) => cache.getEval(k)));
    found.forEach((ev, i) => ev && out.set(list[i], ev));
  } catch {
    // Unreadable storage costs searches, not the analysis.
  }
  return out;
}

/** Cache writes of a run: nobody waits for them one by one, and a failed one (storage full) is not an error. */
export class CacheWrites {
  private readonly pending = new Set<Promise<void>>();

  add(write: Promise<void> | undefined): void {
    if (!write) return;
    const p: Promise<void> = write.catch(() => {}).finally(() => this.pending.delete(p));
    this.pending.add(p);
  }

  async settled(): Promise<void> {
    while (this.pending.size) await Promise.all(this.pending);
  }
}

/**
 * The pass-1 evaluations of a run, by cache key: known, or expected because some game's task
 * searches them. The candidate stage asks here first, so no position is searched twice and which
 * one searches it does not depend on timing.
 */
export class EvalBoard {
  private readonly known = new Map<string, PositionEval>();
  private readonly expected = new Map<string, Deferred<PositionEval>>();

  /** Someone will `set` this key. */
  expect(key: string): void {
    if (!this.known.has(key) && !this.expected.has(key)) this.expected.set(key, deferred());
  }

  has(key: string): boolean {
    return this.known.has(key) || this.expected.has(key);
  }

  get(key: string): PositionEval | undefined {
    return this.known.get(key);
  }

  set(key: string, ev: PositionEval): void {
    this.known.set(key, ev);
    this.expected.get(key)?.resolve(ev);
    this.expected.delete(key);
  }

  /** The evaluation, once it is there. Only for keys the board `has`. */
  async wait(key: string): Promise<PositionEval> {
    const ev = this.known.get(key) ?? (await this.expected.get(key)?.promise);
    if (!ev) throw new Error(`no evaluation is coming for ${key}`);
    return ev;
  }
}
