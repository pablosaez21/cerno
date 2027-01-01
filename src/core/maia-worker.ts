// Web Worker that downloads Maia-3 (with progress and SHA-256 check) and runs it
// with onnxruntime-web: WebGPU when available, WASM otherwise.
import * as ort from "onnxruntime-web/webgpu";
import { MaiaRunner, type MaiaQuery } from "./maia-ort";

export type MaiaWorkerIn =
  | { type: "init"; modelUrl: string; sha256: string; bytes: number; preferWebGpu: boolean; wasmPaths: string; singleThread: boolean }
  | { type: "release" }
  | { type: "predict"; id: number; queries: MaiaQuery[] };

export type MaiaWorkerOut =
  | { type: "progress"; loaded: number; total?: number }
  | { type: "ready"; backend: "webgpu" | "wasm"; bytes: number }
  | { type: "released" }
  | { type: "error"; id?: number; message: string }
  | { type: "result"; id: number; predictions: Awaited<ReturnType<MaiaRunner["predict"]>> };

let runner: MaiaRunner | undefined;
const post = (m: MaiaWorkerOut) => (self as unknown as Worker).postMessage(m);

async function download(url: string, total: number): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`descarga del modelo: HTTP ${res.status}`);
  const reader = res.body.getReader();
  // Content-Length may be compressed or absent. Use the pinned, decoded model size and
  // fill its final buffer directly, without retaining a second model in stream chunks.
  const bytes = new Uint8Array(total);
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (loaded + value.length > total) throw new Error("tamaño del modelo incorrecto");
    bytes.set(value, loaded);
    loaded += value.length;
    post({ type: "progress", loaded, total });
  }
  if (loaded !== total) throw new Error("descarga del modelo incompleta");
  return bytes;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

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
      ort.env.wasm.wasmPaths = msg.wasmPaths;
      ort.env.wasm.proxy = false;
      if (msg.singleThread || !self.crossOriginIsolated) ort.env.wasm.numThreads = 1;
      const bytes = await download(msg.modelUrl, msg.bytes);
      const hash = await sha256Hex(bytes);
      if (hash !== msg.sha256) throw new Error(`hash del modelo no coincide: ${hash}`);
      const backend = await start(bytes, msg.preferWebGpu && (await hardwareGpu()));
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
