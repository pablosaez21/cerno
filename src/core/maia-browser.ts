// Browser adapter for Maia-3: one dedicated worker, batched queries.
import { abortError } from "./async";
import { workerDeadline } from "./browser";
import type { MaiaPrediction } from "./maia";
import { joinPrefetch, prefetching, type PinnedFile } from "./maia-files";
import type { MaiaQuery } from "./maia-ort";
import type { MaiaWorkerIn, MaiaWorkerOut } from "./maia-worker";

export interface MaiaModelInfo extends PinnedFile {
  id: string;
}

/** Models exported from the official weights by scripts/maia/export.py. */
export const MAIA_MODELS: Record<"maia3-5m" | "maia3-23m", MaiaModelInfo> = {
  "maia3-5m": { id: "maia3-5m", url: "/models/maia3-5m.onnx", sha256: "26c8e5ac570b008abe91fa5744de533a45658baa2e8ad1cf57f1ed2543b887b6", bytes: 21_099_666 },
  "maia3-23m": { id: "maia3-23m", url: "/models/maia3-23m.onnx", sha256: "4e33890fea9f813d44d0d38e9d01f9da725311469152eaa5f80e4d77ffeaf04b", bytes: 91_146_431 },
};

/** onnxruntime-web's version: another one may give other probabilities, so it is part of what identifies a stored prediction. */
export const ORT_VERSION = "1.31.1";

export interface MaiaLoadOptions {
  preferWebGpu?: boolean;
  singleThread?: boolean;
  /** Bytes of the model and its runtime, together. */
  onProgress?: (loaded: number, total: number) => void;
  /** Owns the worker throughout loading, inference and release. */
  signal?: AbortSignal;
}

export class MaiaClient {
  private nextId = 0;
  private pending = new Map<number, { size: number; resolve: (p: MaiaPrediction[]) => void; reject: (e: Error) => void }>();
  private failure: Error | undefined;
  private deadline?: ReturnType<typeof workerDeadline>;
  private released?: () => void;
  private abort = () => this.terminate();

  private constructor(
    private readonly worker: Worker,
    readonly backend: "webgpu" | "wasm",
    readonly model: MaiaModelInfo,
    private readonly signal?: AbortSignal,
  ) {
    signal?.addEventListener("abort", this.abort, { once: true });
    worker.onmessage = (e: MessageEvent<MaiaWorkerOut>) => {
      const m = e.data;
      if (m.type === "result") {
        const request = this.settle(m.id);
        // A short batch would strand PeerStage waiting forever for the last game.
        if (request?.size === m.predictions?.length) request?.resolve(m.predictions);
        else request?.reject(new Error("Incomplete Maia prediction batch"));
      } else if (m.type === "error" && m.id !== undefined) this.settle(m.id)?.reject(new Error(m.message));
      else if (m.type === "released" || m.type === "error") this.terminate();
    };
    worker.onerror = (e) => {
      e.preventDefault();
      this.terminate(new Error(e.message || "el worker de Maia se ha parado"));
    };
    worker.onmessageerror = () => this.terminate(new Error("Maia worker message failed"));
  }

  private settle(id: number) {
    const p = this.pending.get(id);
    this.pending.delete(id);
    if (this.pending.size) this.deadline?.reset();
    else {
      this.deadline?.stop();
      this.deadline = undefined;
    }
    return p;
  }

  static async load(model: MaiaModelInfo, opts: MaiaLoadOptions = {}): Promise<MaiaClient> {
    if (opts.signal?.aborted) return Promise.reject(abortError());
    if (prefetching()) await joinPrefetch(model, opts.onProgress, opts.signal);
    // Built by scripts/copy-maia.mjs from src/core/maia-worker.ts.
    const worker = new Worker("/maia-worker.js", { type: "module" });
    return new Promise((resolve, reject) => {
      const giveUp = (e: Error) => {
        deadline.stop();
        opts.signal?.removeEventListener("abort", onAbort);
        worker.terminate();
        reject(e);
      };
      const onAbort = () => giveUp(abortError());
      const deadline = workerDeadline(() => giveUp(new Error("Maia load timeout")));
      opts.signal?.addEventListener("abort", onAbort, { once: true });
      worker.onmessage = (e: MessageEvent<MaiaWorkerOut>) => {
        const m = e.data;
        if (m.type === "progress") {
          deadline.reset();
          opts.onProgress?.(m.loaded, m.total);
        } else if (m.type === "ready") {
          deadline.stop();
          opts.signal?.removeEventListener("abort", onAbort);
          resolve(new MaiaClient(worker, m.backend, model, opts.signal));
        } else if (m.type === "error") giveUp(new Error(m.message));
      };
      worker.onerror = (e) => {
        e.preventDefault();
        giveUp(new Error(e.message || "no se pudo arrancar el worker de Maia"));
      };
      worker.onmessageerror = () => giveUp(new Error("Maia worker message failed"));
      const init: MaiaWorkerIn = { type: "init", modelUrl: model.url, sha256: model.sha256, bytes: model.bytes, preferWebGpu: opts.preferWebGpu ?? true, wasmPaths: "/ort/", singleThread: !!opts.singleThread };
      try {
        worker.postMessage(init);
      } catch (e) {
        giveUp(e as Error);
      }
    });
  }

  predict(queries: MaiaQuery[]): Promise<MaiaPrediction[]> {
    if (this.failure) return Promise.reject(this.failure);
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { size: queries.length, resolve, reject });
      this.deadline ??= workerDeadline(() => this.terminate(new Error("Maia prediction timeout")));
      const msg: MaiaWorkerIn = { type: "predict", id, queries };
      try {
        this.worker.postMessage(msg);
      } catch (e) {
        this.terminate(e as Error);
      }
    });
  }

  /** Normal shutdown gives ORT a chance to release GPU resources. A hung driver,
   * cancelled run or failed inference must never keep the page waiting. */
  async release(): Promise<void> {
    if (this.failure) return;
    if (this.pending.size) return this.terminate();
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => this.terminate(), 1000);
      this.released = () => {
        clearTimeout(timer);
        resolve();
      };
      try {
        this.worker.postMessage({ type: "release" } satisfies MaiaWorkerIn);
      } catch {
        this.terminate();
      }
    });
  }

  terminate(e = new Error("Maia terminada")): void {
    if (this.failure) return;
    this.failure = e;
    this.signal?.removeEventListener("abort", this.abort);
    this.deadline?.stop();
    this.worker.terminate();
    for (const p of this.pending.values()) p.reject(e);
    this.pending.clear();
    this.released?.();
  }
}
