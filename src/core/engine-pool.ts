// A fixed set of single-threaded engines fed from one priority queue.
import { abortError } from "./async";
import { EngineError, EngineRunner, type AnalyseRequest, type UciTransport } from "./uci";
import type { PositionEval } from "./types";

/**
 * Searches after which an engine is replaced by a fresh one, between two tasks. Stockfish WASM in
 * WebKit grows by ~17 MB every 100 searches of 60k nodes (one engine, Playwright WebKit, macOS
 * `footprint`; not in Node), and a fresh engine stops the growth: 3 engines went 271 → 423 MB in
 * 400 searches each, then held at 211–220 MB for 600 more after the swap. On an iPhone the growth
 * alone gets the page killed in a long analysis. Each task starts with `ucinewgame`, so a fresh
 * engine gives the same results (pool-size.test.ts); a swap costs one engine start.
 */
export const RECYCLE_AFTER = 300;

/** Times a task is started again, on a fresh engine, when its engine dies. */
const RETRIES = 1;

/** Searches that run in order on one engine, after a `ucinewgame`: they share the hash. */
export interface EngineTask {
  requests: AnalyseRequest[];
  /** Higher first. Default 0. */
  priority?: number;
  /**
   * Heavier first within a priority, so that no long task is left alone at the end with the other
   * engines idle. Default 0: in the order submitted.
   */
  weight?: number;
  /** Each result as soon as it is ready. The next search waits for it if it returns a promise. */
  onResult?: (req: AnalyseRequest, ev: PositionEval) => void | Promise<void>;
  /** On abort the task leaves the queue, gives no more results and rejects with an AbortError. */
  signal?: AbortSignal;
}

interface Queued {
  task: EngineTask;
  seq: number;
  tries: number;
  /** Results already given to `onResult` (a retried task runs again from its start). */
  delivered: number;
  /** Resolved, rejected or aborted: whatever its engine still does is ignored. */
  settled: boolean;
  settle: (e?: Error) => void;
}

/**
 * What an evaluation depends on: its position and node budget, and the searches before it in the
 * same task (they leave entries in the hash). Not on which engine runs the task, when, or what runs
 * next to it: nodes are fixed, each engine is single-threaded and every task starts with
 * `ucinewgame`. So priorities, worker counts, the limit and engine swaps never change a result
 * (pool-size.test.ts); splitting, merging or reordering the requests of a task does.
 *
 * `setLimit(n)` caps how many engines search at once, between two searches: an engine over the cap
 * keeps its task and waits for a turn.
 */
export class EnginePool {
  private readonly runners: (EngineRunner | undefined)[] = [];
  private readonly queue: Queued[] = [];
  private readonly running = new Set<Queued>();
  private readonly idle = new Set<number>();
  private seq = 0;
  /** Why the pool takes no more work, once it does not. */
  private ended: Error | undefined;
  private cap: number;
  private searching = 0;
  private waiting: (() => void)[] = [];
  /** Nodes searched so far (for the time estimate; never read by the analysis). */
  nodes = 0;
  /** Engines started so far, swaps included. */
  started = 0;
  private busyMs = 0;
  private busySince: number | undefined;
  private fallbackSlot?: number;
  private recoveryError?: EngineError["reason"];
  private lazy = false;

  constructor(
    private readonly createTransport: () => UciTransport,
    readonly size: number,
    private readonly hashMb = 16,
    private readonly recycleAfter = RECYCLE_AFTER,
    /** After a worker fails, drain the other slots and replay on one conservative engine. */
    private readonly fallback?: () => UciTransport,
  ) {
    this.cap = size;
  }

  get recovered(): boolean {
    return this.fallbackSlot !== undefined;
  }

  get recoveryReason(): EngineError["reason"] | undefined {
    return this.recoveryError;
  }

  /** Do not allocate a single engine for a cache hit. The first submitted task starts
   * the pool and, like all queued tasks, receives any startup error. */
  startOnDemand(): this {
    this.lazy = true;
    return this;
  }

  /** Starts the engines; each one takes work as soon as it is ready. Rejects if none can start. */
  async start(): Promise<void> {
    this.lazy = false;
    const up = await Promise.allSettled(Array.from({ length: this.size }, (_, slot) => this.open(slot)));
    const failed = up.find((r) => r.status === "rejected");
    if (this.ended) {
      if (failed && this.recovered) throw this.ended;
      return;
    }
    if (failed && up.every((r) => r.status === "rejected")) {
      const e = failed.reason as Error;
      this.close(e);
      throw e;
    }
  }

  /** Queues a task. Resolves when every result was handled; rejects if it cannot finish, on abort or when the pool stops. */
  submit(task: EngineTask): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const onAbort = () => item.settle(abortError());
      const item: Queued = {
        task,
        seq: this.seq++,
        tries: 0,
        delivered: 0,
        settled: false,
        settle: (e) => {
          if (item.settled) return;
          item.settled = true;
          task.signal?.removeEventListener("abort", onAbort);
          const i = this.queue.indexOf(item);
          if (i >= 0) this.queue.splice(i, 1);
          if (e) reject(e);
          else resolve();
        },
      };
      if (this.ended || task.signal?.aborted) return item.settle(this.ended ?? abortError());
      task.signal?.addEventListener("abort", onAbort, { once: true });
      this.queue.push(item);
      if (this.lazy) void this.start().catch(() => {});
      this.pump();
    });
  }

  /**
   * Runs every task in order and waits for them; `onResult` fires per position as soon as it is
   * ready. On abort it returns at once and the searches left are dropped.
   */
  async run<T>(
    tasks: T[],
    requestsOf: (task: T) => AnalyseRequest[],
    onResult: (task: T, req: AnalyseRequest, ev: PositionEval) => void | Promise<void>,
    signal?: AbortSignal,
  ): Promise<void> {
    try {
      await Promise.all(tasks.map((t) => this.submit({ requests: requestsOf(t), signal, onResult: (req, ev) => onResult(t, req, ev) })));
    } catch (e) {
      if (!signal?.aborted) throw e;
    }
  }

  /** Engines that may search at once (1..size). */
  get limit(): number {
    return this.cap;
  }

  setLimit(n: number): void {
    this.cap = this.recovered ? 1 : Math.max(1, Math.min(this.size, Math.round(n)));
    this.wake();
  }

  /** Milliseconds with at least one engine searching: with `nodes`, the real speed of a run. */
  get activeMs(): number {
    return this.busyMs + (this.busySince === undefined ? 0 : performance.now() - this.busySince);
  }

  /** Terminates the engines; everything queued or running rejects with an AbortError. */
  stop(): void {
    this.close(abortError());
  }

  private close(e: Error): void {
    if (this.ended) return;
    this.ended = e;
    for (const item of [...this.queue, ...this.running]) item.settle(e);
    this.runners.forEach((r) => r?.terminate());
    this.runners.length = 0;
    this.idle.clear();
    // Engines waiting for a turn go on and find the pool ended.
    this.waiting.splice(0).forEach((go) => {
      this.enter();
      go();
    });
  }

  private recover(slot: number, reason: EngineError["reason"]): void {
    if (!this.fallback || this.recovered || this.ended) return;
    this.fallbackSlot = slot;
    this.recoveryError = reason;
    this.setLimit(1);
    for (const i of this.idle) {
      this.runners[i]?.terminate();
      this.runners[i] = undefined;
    }
    this.idle.clear();
    // Busy slots finish their current task, preserving the hash and all delivered results.
  }

  private retired(slot: number): boolean {
    return this.recovered && this.fallbackSlot !== slot;
  }

  private async open(slot: number): Promise<void> {
    if (this.ended || this.retired(slot)) return;
    let r: EngineRunner | undefined;
    try {
      r = new EngineRunner(this.recovered ? this.fallback!() : this.createTransport());
      this.started++;
      this.runners[slot] = r;
      await r.init(this.hashMb);
    } catch (e) {
      // close() already terminated even the slots still waiting for uciok.
      if (this.ended) return;
      r?.terminate();
      if (this.runners[slot] === r) this.runners[slot] = undefined;
      if (this.retired(slot)) return;
      if (this.fallback && !this.recovered) {
        this.recover(slot, e instanceof EngineError && e.reason === "engine_timeout" ? e.reason : "engine_start");
        return this.open(slot);
      }
      const error = e instanceof EngineError ? e : new EngineError("engine_start", e instanceof Error ? e.message : "Stockfish failed to start", e);
      if (this.recovered) this.close(error);
      throw error;
    }
    if (this.ended) return;
    if (this.retired(slot)) {
      this.runners[slot] = undefined;
      return r.terminate();
    }
    this.idle.add(slot);
    this.pump();
  }

  /** Hands the next tasks to the free engines. */
  private pump(): void {
    for (const slot of [...this.idle].sort((a, b) => a - b)) {
      const item = this.take();
      if (!item) return;
      this.idle.delete(slot);
      this.running.add(item);
      void this.work(slot, item);
    }
  }

  private take(): Queued | undefined {
    let best = -1;
    for (let i = 0; i < this.queue.length; i++) if (best < 0 || before(this.queue[i], this.queue[best])) best = i;
    return best < 0 ? undefined : this.queue.splice(best, 1)[0];
  }

  private async work(slot: number, item: Queued): Promise<void> {
    const runner = this.runners[slot]!;
    // `onResult` threw: the task's problem, not the engine's.
    let thrown: Error | undefined;
    const failure = await this.execute(runner, item).catch((e: Error) => {
      thrown = e;
    });
    this.running.delete(item);
    if (failure) this.recover(slot, failure.reason);
    if (!failure) item.settle(thrown);
    else if (item.tries++ >= RETRIES) item.settle(failure);
    else if (!item.settled) {
      // For whichever engine is free: this one may not come back.
      this.queue.push(item);
      this.pump();
    }
    if (this.ended) return;
    if (!failure && !this.retired(slot) && runner.searches < this.recycleAfter) {
      this.idle.add(slot);
      this.pump();
      return;
    }
    runner.terminate();
    this.runners[slot] = undefined;
    try {
      await this.open(slot);
    } catch (e) {
      // This engine does not come back. The others go on; without any, nothing can finish.
      if (!this.runners.some(Boolean)) this.close(e as Error);
    }
  }

  /** Engine failures can be retried. Exceptions from the result handler must propagate. */
  private async execute(runner: EngineRunner, item: Queued): Promise<EngineError | void> {
    const failure = (e: unknown) => e instanceof EngineError ? e : new EngineError("engine_worker", "Stockfish stopped answering", e);
    try {
      await runner.newGame();
    } catch (e) {
      return failure(e);
    }
    for (let i = 0; i < item.task.requests.length; i++) {
      if (item.settled) return;
      const req = item.task.requests[i];
      await this.acquire();
      let ev: PositionEval;
      try {
        if (item.settled) return;
        ev = await runner.analyse(req);
      } catch (e) {
        return failure(e);
      } finally {
        this.release();
      }
      this.nodes += ev.nodes;
      if (i < item.delivered || item.settled) continue;
      item.delivered = i + 1;
      await item.task.onResult?.(req, ev);
    }
  }

  private enter(): void {
    if (this.searching++ === 0) this.busySince = performance.now();
  }

  private wake(): void {
    while (this.searching < this.cap && this.waiting.length) {
      this.enter();
      this.waiting.shift()!();
    }
  }

  private acquire(): Promise<void> | void {
    if (this.searching < this.cap) return this.enter();
    return new Promise((resolve) => this.waiting.push(resolve));
  }

  private release(): void {
    if (--this.searching === 0 && this.busySince !== undefined) {
      this.busyMs += performance.now() - this.busySince;
      this.busySince = undefined;
    }
    this.wake();
  }
}

/** Order of the queue: priority, then weight, then as submitted. */
function before(a: Queued, b: Queued): boolean {
  const p = (b.task.priority ?? 0) - (a.task.priority ?? 0);
  if (p) return p < 0;
  const w = (b.task.weight ?? 0) - (a.task.weight ?? 0);
  if (w) return w < 0;
  return a.seq < b.seq;
}
