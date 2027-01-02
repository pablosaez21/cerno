// The download, resume and keep logic is real; only the network and the Cache API are simulated.
import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetMaiaFiles, joinPrefetch, keepOnly, loadPinned, MAIA_RUNTIME, prefetching, prefetchMaia, stopPrefetch } from "../maia-files";

const body = crypto.randomBytes(3 << 20);
const sha = (b: Uint8Array) => crypto.createHash("sha256").update(b).digest("hex");
const file = { url: "/models/test.onnx", sha256: sha(body), bytes: body.length };
const key = `https://cerno.test${file.url}?sha256=${file.sha256}`;

type Answer = (range: string | null, signal?: AbortSignal | null) => Response;
/** The bytes in chunks, then a clean end or a dropped connection. */
function bytes(data: Uint8Array, init?: ResponseInit, dropAt?: number) {
  let at = 0;
  return new Response(new ReadableStream({
    pull(c) {
      const end = Math.min(at + 300_000, dropAt ?? data.length);
      if (at < end) c.enqueue(new Uint8Array(data.subarray(at, end)));
      else if (dropAt === undefined) c.close();
      else c.error(new TypeError("network error"));
      at = end;
    },
  }), init);
}
const rest = (range: string, data: Uint8Array = body, dropAt?: number) => {
  const from = +/^bytes=(\d+)-$/.exec(range)![1];
  return bytes(data.subarray(from), { status: 206, headers: { "Content-Range": `bytes ${from}-${data.length - 1}/${data.length}` } }, dropAt);
};
const drop = 2 << 20;

let asked: (string | null)[];
function network(...answers: Answer[]) {
  asked = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    if (url !== file.url) return new Response(null, { status: 404 });
    const range = new Headers(init.headers).get("Range");
    asked.push(range);
    const answer = answers[asked.length - 1];
    if (!answer) throw new TypeError("offline");
    return answer(range, init.signal);
  });
}

let stores: Map<string, Map<string, Uint8Array>>;
function storage(full = false) {
  stores = new Map();
  const abs = (r: string | { url: string }) => new URL(typeof r === "string" ? r : r.url, "https://cerno.test").href;
  vi.stubGlobal("caches", {
    async open(name: string) {
      const store = stores.get(name) ?? new Map<string, Uint8Array>();
      stores.set(name, store);
      return {
        match: async (r: string) => store.has(abs(r)) ? new Response(new Uint8Array(store.get(abs(r))!)) : undefined,
        async put(r: string, res: Response) {
          const data = new Uint8Array(await res.arrayBuffer());
          if (full) throw new DOMException("full", "QuotaExceededError");
          store.set(abs(r), data);
        },
        delete: async (r: string | { url: string }) => store.delete(abs(r)),
        keys: async () => [...store.keys()].map((url) => ({ url })),
      };
    },
    delete: async (name: string) => stores.delete(name),
  });
}
const kept = () => [...(stores.get("cerno-maia")?.keys() ?? [])];
const load = async () => sha(await loadPinned(file, () => {}));

/** The waits between retries, fast. */
let clock: ReturnType<typeof setInterval>;
beforeEach(() => {
  vi.stubGlobal("location", { href: "https://cerno.test/" });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  clock = setInterval(() => vi.advanceTimersByTime(500), 1);
  storage();
});
afterEach(() => {
  clearInterval(clock);
  stopPrefetch();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Maia's files", () => {
  it("asks only for the rest after a dropped connection, and keeps the file for the next run", async () => {
    network(() => bytes(body, {}, drop), (r) => rest(r!, body, 500_000), (r) => rest(r!));
    const progress: number[] = [];
    expect(sha(await loadPinned(file, (n) => progress.push(n)))).toBe(file.sha256);
    expect(asked).toEqual([null, `bytes=${drop}-`, `bytes=${drop + 500_000}-`]);
    expect(progress).toEqual([...progress].sort((a, b) => a - b));
    expect(progress.at(-1)).toBe(file.bytes);
    await vi.waitFor(() => expect(kept()).toEqual([key]));
    network();
    expect(await load()).toBe(file.sha256);
    expect(asked).toEqual([]);
  });

  it.each([
    ["the whole file", (() => bytes(body)) as Answer, 2],
    ["a range of the compressed file", ((r) => {
      const res = rest(r!);
      res.headers.set("Content-Encoding", "br");
      return res;
    }) as Answer, 3],
    ["a range of a file of another size", ((r) => rest(r!, body.subarray(0, body.length - 1))) as Answer, 3],
    ["no range", (() => new Response(null, { status: 416 })) as Answer, 3],
  ])("downloads the file whole when the server answers with %s", async (_, answer, requests) => {
    network(() => bytes(body, {}, drop), answer, () => bytes(body));
    let signs = 0;
    expect(sha(await loadPinned(file, () => signs++))).toBe(file.sha256);
    // Bytes it already had still count as signs of life for the load deadline.
    expect(signs).toBeGreaterThanOrEqual(Math.floor((drop + body.length) / 300_000));
    expect(asked).toHaveLength(requests);
    if (requests === 3) expect(asked[2]).toBeNull();
  });

  it("starts again in one piece when the joined bytes are not the pinned file", async () => {
    const other = crypto.randomBytes(body.length);
    for (const second of [(r) => rest(r!), () => bytes(body)] as Answer[]) {
      storage();
      network(() => bytes(other, {}, drop), second, () => bytes(body));
      expect(await load()).toBe(file.sha256);
      expect(asked).toEqual([null, `bytes=${drop}-`, null]);
    }
  });

  it("rejects a wrong file and keeps nothing", async () => {
    network(() => bytes(crypto.randomBytes(body.length)));
    await expect(load()).rejects.toThrow("SHA-256");
    network(() => bytes(Buffer.concat([body, body])));
    await expect(load()).rejects.toThrow("wrong size");
    network(() => new Response(null, { status: 404 }));
    await expect(load()).rejects.toThrow("HTTP 404");
    expect(asked).toHaveLength(1);
    expect(kept()).toEqual([]);
  });

  it("gives up after a few retries without progress", async () => {
    network(() => bytes(body, {}, drop));
    await expect(load()).rejects.toThrow("offline");
    expect(asked).toHaveLength(6);
  });

  it("does not trust a damaged copy, and works with a full or missing storage", async () => {
    await (await caches.open("cerno-maia")).put(key, new Response("damaged"));
    network(() => bytes(body));
    expect(await load()).toBe(file.sha256);
    await vi.waitFor(() => expect(stores.get("cerno-maia")!.get(key)!.length).toBe(file.bytes));
    storage(true);
    network(() => bytes(body));
    expect(await load()).toBe(file.sha256);
    vi.stubGlobal("caches", undefined);
    network(() => bytes(body));
    expect(await load()).toBe(file.sha256);
    await keepOnly([file]);
    await forgetMaiaFiles();
  });

  it("removes other versions, and everything when the browser is forgotten", async () => {
    const cache = await caches.open("cerno-maia");
    for (const k of [key, "/models/test.onnx?sha256=old", "/ort/old.wasm?sha256=x"]) await cache.put(k, new Response("x"));
    await keepOnly([file, MAIA_RUNTIME]);
    expect(kept()).toEqual([key]);
    await forgetMaiaFiles();
    expect(stores.size).toBe(0);
  });

  it("prefetches to storage once, resuming, and a load joins it", async () => {
    network(() => bytes(body, {}, drop), (r) => rest(r!));
    prefetchMaia(file);
    prefetchMaia(file);
    const progress: number[] = [];
    await joinPrefetch(file, (n) => progress.push(n));
    expect(progress.at(-1)).toBe(file.bytes);
    expect(prefetching()).toBe(false);
    expect(asked).toHaveLength(2);
    expect(kept()).toEqual([key]);
    expect(await load()).toBe(file.sha256);
    expect(asked).toHaveLength(2);
  });

  it("drops a prefetch that is cancelled or falls silent, keeping nothing half done", async () => {
    const silent: Answer = (_, signal) => new Response(new ReadableStream({
      start(c) {
        c.enqueue(new Uint8Array(1000));
        signal!.addEventListener("abort", () => c.error(signal!.reason));
      },
    }));
    network(silent, silent);
    prefetchMaia(file);
    await vi.waitFor(() => expect(asked).toHaveLength(1));
    stopPrefetch();
    expect(prefetching()).toBe(false);

    clearInterval(clock);
    prefetchMaia(file);
    const joined = joinPrefetch(file);
    await vi.advanceTimersByTimeAsync(89_000);
    expect(prefetching()).toBe(true);
    await vi.advanceTimersByTimeAsync(2_000);
    await joined;
    expect(prefetching()).toBe(false);
    expect(asked).toHaveLength(2);
    expect(kept()).toEqual([]);
  });
});
