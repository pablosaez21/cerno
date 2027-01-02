// Browser adapters: Stockfish in a Web Worker and an IndexedDB cache.
import type { AnalyzedGame } from "./analyze";
import { EngineError, type UciTransport } from "./engine";
import { engineBuild } from "./engine-build";
import type { EvalCache } from "./eval-cache";
import type { GameListStore } from "./game-lists";
import type { Decision } from "./peers";
import type { PositionEval } from "./types";

/** Silence after a worker vanishes must not stall the queue. A suspended page gets a fresh
 * deadline on return, since the browser may have stopped both the worker and its timers. */
export function workerDeadline(expired: () => void, ms = 90_000) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const reset = () => {
    clearTimeout(timer);
    if (typeof document === "undefined" || !document.hidden) timer = setTimeout(expired, ms);
  };
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", reset);
  reset();
  return {
    reset,
    stop() {
      clearTimeout(timer);
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", reset);
    },
  };
}

export function workerTransport(url = `/engine/stockfish-19-${engineBuild()}.js`): UciTransport {
  const worker = new Worker(url);
  let deadline: ReturnType<typeof workerDeadline> | undefined;
  let fail: (error: Error) => void = () => {};
  return {
    send(cmd) {
      if (cmd === "uci" || cmd === "isready" || cmd.startsWith("go ")) {
        deadline?.stop();
        deadline = workerDeadline(() => fail(new EngineError("engine_timeout", "Stockfish stopped answering")));
      }
      worker.postMessage(cmd);
    },
    onLine: (cb) => {
      worker.onmessage = (e: MessageEvent) => {
        const line = String(e.data);
        if (/^(uciok|readyok|bestmove)/.test(line)) deadline?.stop();
        cb(line);
      };
    },
    onError: (cb) => {
      fail = cb;
      worker.onerror = (e) => {
        e.preventDefault();
        cb(new EngineError("engine_worker", e.message || "Stockfish no ha podido arrancar"));
      };
      worker.onmessageerror = () => cb(new EngineError("engine_worker", "Stockfish worker message failed"));
    },
    terminate() {
      deadline?.stop();
      worker.terminate();
    },
  };
}

const DB_NAME = "cerno";
const DB_VERSION = 4;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("evals")) db.createObjectStore("evals");
      if (!db.objectStoreNames.contains("games")) db.createObjectStore("games");
      if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta");
      // Peer decision records, one entry per game (new store: other caches stay valid).
      if (!db.objectStoreNames.contains("peers")) db.createObjectStore("peers");
    };
    req.onsuccess = () => {
      // Another tab deletes or upgrades the database: it waits for every open connection to close.
      req.result.onversionchange = () => req.result.close();
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
  });
}

function request<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

/** Evaluations per write: one transaction per position would dominate the run time. */
const EVAL_BATCH = 200;
/** Game lists kept per source: up to 0.6 MB each for Lichess, a few kB for Chess.com. */
const GAME_LISTS = 8;

/**
 * The browser's cache. Evaluations are written in batches of EVAL_BATCH, and with each finished
 * game; call `flush()` when the analysis ends and `close()` when done with the cache.
 */
export class IdbCache implements EvalCache {
  /** Not written yet. */
  private pending = new Map<string, PositionEval>();
  /** Every batch on its way, one after another. Never rejects: a batch that fails (storage full) is dropped. */
  private flushing: Promise<void> = Promise.resolve();

  /** Writes started and not finished: closing waits for them. */
  private readonly writing = new Set<Promise<void>>();

  private constructor(private readonly db: IDBDatabase, private readonly bounded: boolean) {
    if (bounded && typeof document !== "undefined") document.addEventListener("visibilitychange", this.checkpoint);
  }

  private checkpoint = () => {
    if (document.hidden) void this.flush();
  };

  static async open(bounded = false): Promise<IdbCache | undefined> {
    try {
      return new IdbCache(await openDb(), bounded);
    } catch {
      return undefined; // Private mode or blocked storage: run without cache.
    }
  }

  async getEval(key: string): Promise<PositionEval | undefined> {
    return (await this.getEvals([key]))[0];
  }

  /** Sees every evaluation set before the call. */
  async getEvals(keys: string[]): Promise<(PositionEval | undefined)[]> {
    await this.flush();
    // A large study can issue tens of thousands of requests before pass 1. Bound the
    // outstanding requests on phones, still reading every key before submitting work.
    const results: (PositionEval | undefined)[] = [];
    const batch = this.bounded ? 512 : keys.length;
    for (let i = 0; i < keys.length; i += batch) {
      const store = this.db.transaction("evals").objectStore("evals");
      const values = await Promise.all(keys.slice(i, i + batch).map((k) => request<PositionEval | undefined>(store.get(k))));
      for (const value of values) results.push(value);
    }
    return results;
  }

  /** Keeps the evaluation for the next batch: the search that made it does not wait for the disk. */
  async setEval(key: string, ev: PositionEval): Promise<void> {
    this.pending.set(key, ev);
    if (this.pending.size >= EVAL_BATCH) void this.flush();
  }

  async getGame(key: string): Promise<AnalyzedGame | undefined> {
    return request(this.db.transaction("games").objectStore("games").get(key));
  }

  /** Some game was analysed here before. */
  async hasGames(): Promise<boolean> {
    return (await request(this.db.transaction("games").objectStore("games").getAllKeys(undefined, 1))).length > 0;
  }

  async setGame(key: string, game: AnalyzedGame): Promise<void> {
    // Its evaluations go to the disk around the same time: a page killed half way keeps most of what it searched.
    void this.flush();
    await this.put("games", [[key, game]]);
  }

  flush(): Promise<void> {
    if (!this.pending.size) return this.flushing;
    const batch = this.pending;
    this.pending = new Map();
    this.flushing = this.flushing.then(() => this.put("evals", batch)).catch(() => {});
    return this.flushing;
  }

  /** Ends the writes under way, saves what is pending and lets go of the database. */
  async close(): Promise<void> {
    if (this.bounded && typeof document !== "undefined") document.removeEventListener("visibilitychange", this.checkpoint);
    // At least once: a batch can be waiting its turn, neither pending nor being written.
    do {
      await this.flush();
      await Promise.allSettled(this.writing);
    } while (this.pending.size || this.writing.size);
    this.db.close();
  }

  private put(store: string, entries: Iterable<[string, unknown]>, then?: (store: IDBObjectStore) => Promise<void>): Promise<void> {
    const write = (async () => {
      const tx = this.db.transaction(store, "readwrite");
      const finished = done(tx);
      for (const [k, v] of entries) tx.objectStore(store).put(v, k);
      then?.(tx.objectStore(store)).catch(() => {}); // The transaction says how it ended.
      await finished;
    })();
    this.writing.add(write);
    const ended = () => void this.writing.delete(write);
    write.then(ended, ended);
    return write;
  }

  async getPeers(key: string): Promise<Decision[] | undefined> {
    return request(this.db.transaction("peers").objectStore("peers").get(key));
  }

  async setPeers(key: string, decisions: Decision[]): Promise<void> {
    await this.put("peers", [[key, decisions]]);
  }

  /** Small key-value store for the interface (last report, review answers). */
  async getMeta<T>(key: string): Promise<T | undefined> {
    return request(this.db.transaction("meta").objectStore("meta").get(key));
  }

  async setMeta(key: string, value: unknown): Promise<void> {
    await this.put("meta", [[key, value]]);
  }

  /** Game lists live among the small values; each write drops the expired ones of its source and the oldest over GAME_LISTS. */
  readonly gameLists: GameListStore = {
    get: (key) => this.getMeta(key),
    set: (key, value) => this.put("meta", [[key, value]], async (store) => {
      const prefix = key.slice(0, key.indexOf("|", key.indexOf("|") + 1) + 1);
      const range = IDBKeyRange.bound(prefix, `${prefix}\uffff`);
      const [keys, values] = await Promise.all([request(store.getAllKeys(range)), request<{ expires: number }[]>(store.getAll(range))]);
      const others = keys.map((k, i) => ({ k, expires: values[i].expires })).filter((e) => e.k !== key).sort((a, b) => b.expires - a.expires);
      others.forEach((e, i) => (i >= GAME_LISTS - 1 || e.expires <= Date.now()) && store.delete(e.k));
    }),
  };
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
