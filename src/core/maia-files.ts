// Maia's two big files, the model and the onnxruntime-web binary that runs it: download, resume, keep.
// The page (prefetch) and the Maia worker (load) share the copies through the Cache API. Nothing kept
// is trusted: the worker checks every file against its pinned SHA-256 before using it.

import { untilAbort } from "./async";
import { workerDeadline } from "./browser";

export interface PinnedFile {
  url: string;
  sha256: string;
  /** Decoded size: Content-Length is the compressed one, or absent. */
  bytes: number;
}

/** onnxruntime-web 1.31.1. scripts/copy-maia.mjs stops the build if the installed one is another. */
export const MAIA_RUNTIME: PinnedFile = { url: "/ort/ort-wasm-simd-threaded.asyncify.wasm", sha256: "ca319e9539cd0f1e291cf56074760121eaf39650f5dbf84b6e52c07f4b2944ec", bytes: 28747738 };

const CACHE = "cerno-maia";
const keyOf = (f: PinnedFile) => `${f.url}?sha256=${f.sha256}`;

/** Undefined in private modes, insecure contexts and with blocked storage: everything works without it. */
async function openCache(): Promise<Cache | undefined> {
  try {
    return await caches.open(CACHE);
  } catch {
    return undefined;
  }
}

/** Retries in a row without a new MiB. Their waits add up to 15.5 s, under the 90 s load deadline. */
const RETRIES = 5;
const RETRY_MS = 500;
const MIB = 1 << 20;

/** The server answered, and a retry would get the same. */
class Refused extends Error {}

/** Only the rest of the decoded file, at the pinned size: a range of the compressed one has another total. */
const isRest = (res: Response, from: number, f: PinnedFile) =>
  res.status === 206 && !res.headers.get("content-encoding") && res.headers.get("content-range") === `bytes ${from}-${f.bytes - 1}/${f.bytes}`;

function pause(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve) => {
    const end = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", end);
      resolve();
    };
    const timer = setTimeout(end, ms);
    signal?.addEventListener("abort", end, { once: true });
  });
}

/**
 * The file's bytes in order, once each. After a dropped connection it asks only for what is missing;
 * if the answer is not exactly that, it downloads the whole file and skips what it already gave
 * (empty chunks: the download is alive).
 */
async function* download(f: PinnedFile, opts: { signal?: AbortSignal; ranges?: boolean; onJoin?: () => void } = {}) {
  const { signal } = opts;
  let { ranges = true } = opts;
  let given = 0, mark = 0, failures = 0;
  while (given < f.bytes) {
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    try {
      const resume = ranges && given > 0;
      const res = await fetch(f.url, { signal, ...(resume && { headers: { Range: `bytes=${given}-` } }) });
      const rest = resume && isRest(res, given, f);
      if (resume && !rest && res.status !== 200) {
        ranges = false;
        void res.body?.cancel().catch(() => {});
        continue;
      }
      if (!res.ok || !res.body) throw new Refused(`${f.url}: HTTP ${res.status}`);
      if (given) opts.onJoin?.();
      let skip = rest ? 0 : given;
      reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = value.subarray(Math.min(skip, value.length));
        skip -= value.length - chunk.length;
        if (given + chunk.length > f.bytes) throw new Refused(`${f.url}: wrong size`);
        given += chunk.length;
        yield chunk;
      }
      if (given < f.bytes) throw new Error(`${f.url}: incomplete download`);
    } catch (e) {
      if (e instanceof Refused || signal?.aborted) throw e;
      if (given - mark >= MIB) {
        mark = given;
        failures = 0;
      }
      if (++failures > RETRIES) throw e;
      await pause(RETRY_MS * 2 ** (failures - 1), signal);
    } finally {
      void reader?.cancel().catch(() => {});
    }
  }
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The file, checked: the copy kept by an earlier run or a prefetch, or a new download. */
export async function loadPinned(f: PinnedFile, onProgress: (loaded: number) => void): Promise<Uint8Array<ArrayBuffer>> {
  const cache = await openCache();
  const kept = await cache?.match(keyOf(f)).then((r) => r?.arrayBuffer()).catch(() => undefined);
  if (kept) {
    const bytes = new Uint8Array(kept);
    if ((await sha256Hex(bytes)) === f.sha256) {
      onProgress(f.bytes);
      return bytes;
    }
    await cache?.delete(keyOf(f)).catch(() => {});
  }
  // Fills the final buffer directly, without a second copy in stream chunks.
  const bytes = new Uint8Array(f.bytes);
  for (let ranges = true; ; ranges = false) {
    let loaded = 0, joined = false;
    for await (const chunk of download(f, { ranges, onJoin: () => (joined = true) })) {
      bytes.set(chunk, loaded);
      onProgress((loaded += chunk.length));
    }
    const hash = await sha256Hex(bytes);
    if (hash === f.sha256) break;
    // A file put together from two answers can mix two versions of it. In one piece it is just wrong.
    if (!joined) throw new Error(`${f.url}: wrong SHA-256 ${hash}`);
  }
  // Nobody waits for the disk, and a full one costs nothing now.
  void cache?.put(keyOf(f), new Response(bytes)).catch(() => {});
  return bytes;
}

/** Other versions, and files no longer used, go. */
export async function keepOnly(files: PinnedFile[]): Promise<void> {
  const keep = new Set(files.map((f) => new URL(keyOf(f), location.href).href));
  const cache = await openCache();
  for (const r of (await cache?.keys().catch(() => [])) ?? []) if (!keep.has(r.url)) await cache?.delete(r).catch(() => {});
}

interface Prefetch {
  model: PinnedFile;
  ctl: AbortController;
  done: Promise<unknown>;
  loaded: number;
  total: number;
  onProgress?: () => void;
}
let prefetch: Prefetch | undefined;
export const prefetching = () => !!prefetch;

/**
 * Downloads Maia's files before they are needed, straight to the browser's storage: no worker, and
 * no copy in the page's memory. Without the Cache API the HTTP cache keeps them, if it takes them.
 */
export function prefetchMaia(model: PinnedFile): void {
  if (prefetch) return;
  const files = [model, MAIA_RUNTIME];
  const p: Prefetch = { model, ctl: new AbortController(), done: Promise.resolve(), loaded: 0, total: model.bytes + MAIA_RUNTIME.bytes };
  const { signal } = p.ctl;
  const add = (n: number) => {
    p.loaded += n;
    p.onProgress?.();
  };
  const get = async (f: PinnedFile) => {
    const cache = await openCache();
    if (await cache?.match(keyOf(f))) return add(f.bytes);
    const chunks = download(f, { signal });
    if (!cache) {
      for await (const chunk of chunks) add(chunk.length);
      return;
    }
    await cache.put(keyOf(f), new Response(new ReadableStream<Uint8Array>({
      async pull(c) {
        let size = 0;
        while (!size) {
          const { done, value } = await chunks.next();
          if (done) return c.close();
          add((size = value.length));
          if (size) c.enqueue(value);
        }
      },
      async cancel() {
        await chunks.return(undefined);
      },
    })));
  };
  const small = ["/maia-worker.js", MAIA_RUNTIME.url.replace(/wasm$/, "mjs")].map((url) => fetch(url, { signal }).then((r) => r.arrayBuffer()));
  // A failure is for the load to find out: it tries again and reports it.
  p.done = Promise.allSettled([...files.map(get), ...small]).then(() => {
    if (prefetch === p) prefetch = undefined;
  });
  prefetch = p;
}

export function stopPrefetch(): void {
  prefetch?.ctl.abort();
  prefetch = undefined;
}

/** Waits for the prefetch under way, if any: a load would download the same bytes again. One that falls silent is dropped. */
export async function joinPrefetch(model: PinnedFile, onProgress?: (loaded: number, total: number) => void, signal?: AbortSignal): Promise<void> {
  const p = prefetch;
  if (p?.model.sha256 !== model.sha256) return;
  const deadline = workerDeadline(stopPrefetch);
  p.onProgress = () => {
    deadline.reset();
    onProgress?.(p.loaded, p.total);
  };
  try {
    await untilAbort(p.done, signal);
  } finally {
    deadline.stop();
    p.onProgress = undefined;
  }
}

/** For "forget this browser". */
export async function forgetMaiaFiles(): Promise<void> {
  stopPrefetch();
  try {
    await caches.delete(CACHE);
  } catch {
    // No Cache API or blocked storage: nothing was kept.
  }
}
