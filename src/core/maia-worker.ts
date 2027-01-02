// Web Worker that loads Maia-3 and its runtime (maia-files.ts: progress and SHA-256 check) and runs it
// with onnxruntime-web: WebGPU when available, WASM otherwise.
import * as ort from "onnxruntime-web/webgpu";
import { keepOnly, loadPinned, MAIA_RUNTIME } from "./maia-files";
import { MaiaRunner, type MaiaQuery } from "./maia-ort";

export type MaiaWorkerIn =
  | { type: "init"; modelUrl: string; sha256: string; bytes: number; preferWebGpu: boolean; wasmPaths: string; singleThread: boolean }
  | { type: "release" }
  | { type: "predict"; id: number; queries: MaiaQuery[] };

export type MaiaWorkerOut =
  | { type: "progress"; loaded: number; total: number }
  | { type: "ready"; backend: "webgpu" | "wasm"; bytes: number }
  | { type: "released" }
  | { type: "error"; id?: number; message: string }
  | { type: "result"; id: number; predictions: Awaited<ReturnType<MaiaRunner["predict"]>> };

let runner: MaiaRunner | undefined;
const post = (m: MaiaWorkerOut) => (self as unknown as Worker).postMessage(m);

/** A real GPU adapter. Software adapters (SwiftShader) are far slower than WASM. */
async function hardwareGpu(): Promise<boolean> {
  const nav = navigator as unknown as { gpu?: { requestAdapter(): Promise<{ isFallbackAdapter?: boolean; info?: { architecture?: string } } | null> } };
  const adapter = await nav.gpu?.requestAdapter().catch(() => null);
  if (!adapter || adapter.isFallbackAdapter) return false;
  return adapter.info?.architecture !== "swiftshader";
}

/**
 * WebGPU alone, then WASM: given both, onnxruntime falls back by itself and says nothing, and the
 * run would take the CPU for a GPU (full mode, several times the time it promised).
 */
async function start(model: Uint8Array, gpu: boolean): Promise<"webgpu" | "wasm"> {
  if (gpu) {
    try {
      runner = await MaiaRunner.create(ort as never, model, ["webgpu"]);
      return "webgpu";
    } catch {
      // A GPU the driver or the browser cannot use for this model.
    }
  }
  runner = await MaiaRunner.create(ort as never, model, ["wasm"]);
  return "wasm";
}

self.onmessage = async (e: MessageEvent<MaiaWorkerIn>) => {
  const msg = e.data;
  try {
    if (msg.type === "init") {
      ort.env.wasm.proxy = false;
      if (msg.singleThread || !self.crossOriginIsolated) ort.env.wasm.numThreads = 1;
      // Both at once. onnxruntime would fetch its runtime only after the model, and in silence.
      const files = [{ url: msg.modelUrl, sha256: msg.sha256, bytes: msg.bytes }, MAIA_RUNTIME];
      const loaded = files.map(() => 0);
      const total = files.reduce((a, f) => a + f.bytes, 0);
      const load = (i: number) => loadPinned(files[i], (n) => {
        loaded[i] = n;
        post({ type: "progress", loaded: loaded[0] + loaded[1], total });
      });
      const [bytes, wasm] = await Promise.all([load(0), load(1).then((b) => URL.createObjectURL(new Blob([b], { type: "application/wasm" })))]);
      void keepOnly(files);
      ort.env.wasm.wasmPaths = { mjs: msg.wasmPaths + MAIA_RUNTIME.url.replace(/.*\/(.*)wasm$/, "$1mjs"), wasm };
      const backend = await start(bytes, msg.preferWebGpu && (await hardwareGpu()));
      URL.revokeObjectURL(wasm);
      post({ type: "ready", backend, bytes: bytes.length });
    } else if (msg.type === "release") {
      await runner?.release();
      runner = undefined;
      post({ type: "released" });
    } else if (msg.type === "predict") {
      if (!runner) throw new Error("Maia no está cargado");
      post({ type: "result", id: msg.id, predictions: await runner.predict(msg.queries) });
    }
  } catch (err) {
    post({ type: "error", id: msg.type === "predict" ? msg.id : undefined, message: err instanceof Error ? err.message : String(err) });
  }
};
