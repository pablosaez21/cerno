// Browser adapters: Stockfish in a Web Worker and an IndexedDB cache.
import type { AnalyzedGame } from "./analyze";
import type { UciTransport } from "./engine";
import { engineBuild } from "./engine-build";
import type { EvalCache } from "./eval-cache";
import type { Decision } from "./peers";
import type { PositionEval } from "./types";

export function workerTransport(url = `/engine/stockfish-19-${engineBuild()}.js`): UciTransport {
  const worker = new Worker(url);
  return {
    send: (cmd) => worker.postMessage(cmd),
    onLine: (cb) => {
      worker.onmessage = (e: MessageEvent) => cb(String(e.data));
    },
    onError: (cb) => {
      worker.onerror = (e) => cb(new Error(e.message || "Stockfish no ha podido arrancar"));
    },
    terminate: () => worker.terminate(),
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

  private constructor(private readonly db: IDBDatabase) {}

  static async open(): Promise<IdbCache | undefined> {
    try {
      return new IdbCache(await openDb());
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
    const store = this.db.transaction("evals").objectStore("evals");
    return Promise.all(keys.map((k) => request<PositionEval | undefined>(store.get(k))));
  }

  /** Keeps the evaluation for the next batch: the search that made it does not wait for the disk. */
  async setEval(key: string, ev: PositionEval): Promise<void> {
    this.pending.set(key, ev);
    if (this.pending.size >= EVAL_BATCH) void this.flush();
  }

  async getGame(key: string): Promise<AnalyzedGame | undefined> {
    return request(this.db.transaction("games").objectStore("games").get(key));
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
    // At least once: a batch can be waiting its turn, neither pending nor being written.
    do {
      await this.flush();
      await Promise.allSettled(this.writing);
    } while (this.pending.size || this.writing.size);
    this.db.close();
  }

  private put(store: string, entries: Iterable<[string, unknown]>): Promise<void> {
    const write = (async () => {
      const tx = this.db.transaction(store, "readwrite");
      for (const [k, v] of entries) tx.objectStore(store).put(v, k);
      await done(tx);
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
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
