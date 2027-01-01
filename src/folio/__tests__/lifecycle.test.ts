import { IDBFactory } from "fake-indexeddb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IdbCache, workerTransport } from "@/core/browser";
import { EngineRunner } from "@/core/engine";
import { MAIA_MODELS, MaiaClient } from "@/core/maia-browser";
import { keepScreenAwake } from "../awake";
import { Diag } from "../diag";
import { browserPool } from "../engines";
import { devicePlan } from "../mobile";
import { watchPressure } from "../pressure";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function visibility() {
  const page = Object.assign(new EventTarget(), { hidden: false });
  vi.stubGlobal("document", page);
  return (hidden: boolean) => {
    page.hidden = hidden;
    page.dispatchEvent(new Event("visibilitychange"));
  };
}

describe("phone lifecycle", () => {
  it("releases the wake lock on hide and disposal, reacquires on return and handles late grants", async () => {
    const hide = visibility();
    const release = vi.fn(async () => {});
    const request = vi.fn(async () => ({ release }));
    vi.stubGlobal("navigator", { wakeLock: { request } });
    const stop = keepScreenAwake();
    await Promise.resolve();
    hide(true);
    expect(release).toHaveBeenCalledOnce();
    hide(false);
    stop();
    await Promise.resolve();
    hide(false);
    expect(request).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenCalledWith("screen");
    expect(release).toHaveBeenCalledTimes(2);
  });

  it("keeps running when a power-saving policy denies access to optional APIs", async () => {
    visibility();
    vi.stubGlobal("navigator", { wakeLock: { request: async () => { throw new Error("denied"); } } });
    vi.stubGlobal("PressureObserver", class { constructor() { throw new Error("denied"); } });
    const stop = keepScreenAwake();
    const end = watchPressure({ max: 2 });
    await Promise.resolve();
    stop();
    end();
  });

  it("accounts for background time even without animation frames", () => {
    vi.useFakeTimers();
    const hide = visibility();
    vi.stubGlobal("requestAnimationFrame", () => 1);
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    const diag = new Diag({ userAgent: "test", cores: 4, workers: 1, load: "soft", pressureApi: false }, () => "fetch");
    diag.start();
    hide(true);
    vi.advanceTimersByTime(6000);
    hide(false);
    vi.advanceTimersByTime(1000);
    hide(true);
    vi.advanceTimersByTime(3000);
    diag.stop();
    expect(diag.hiddenMs).toBe(9000);
  });

  it("checkpoints a partial batch on hide and reads large batches in order", async () => {
    const hide = visibility();
    vi.stubGlobal("indexedDB", new IDBFactory());
    const writer = (await IdbCache.open(true))!;
    const reader = (await IdbCache.open(true))!;
    try {
      const ev = { score: { cp: 42 }, nodes: 100, lines: [] };
      await writer.setEval("513", ev);
      expect(await reader.getEval("513")).toBeUndefined();
      hide(true);
      const keys = Array.from({ length: 1025 }, (_, i) => String(i));
      const values = await reader.getEvals(keys);
      expect(values).toHaveLength(keys.length);
      expect(values[513]).toEqual(ev);
      expect(values.filter(Boolean)).toHaveLength(1);
    } finally {
      await writer.close();
      await reader.close();
    }
  });
});

// Only the Worker boundary is simulated. The adapters, timers, queue and cancellation are real.
class TestWorker {
  static workers: TestWorker[] = [];
  sent: unknown[] = [];
  onmessage?: (e: { data: unknown }) => void;
  onmessageerror?: () => void;
  terminated = false;
  constructor(readonly url: string) { TestWorker.workers.push(this); }
  postMessage(msg: unknown) {
    this.sent.push(msg);
    if (msg === "uci" || msg === "isready") this.reply(msg === "uci" ? "uciok" : "readyok");
  }
  reply(data: unknown) { this.onmessage?.({ data }); }
  terminate() { this.terminated = true; }
}
const model = MAIA_MODELS["maia3-5m"];
function workers() {
  TestWorker.workers = [];
  vi.stubGlobal("Worker", TestWorker);
  return TestWorker.workers;
}

describe("worker lifetimes", () => {
  it("caps real browser pools even with explicit high counts, with the same hash per engine", async () => {
    const made = workers();
    for (const [ua, memory, count] of [["Android", 8, 2], ["iPhone", 8, 1], ["Android", 4, 1], ["Macintosh", 8, 9]] as const) {
      made.length = 0;
      const pool = browserPool(9, devicePlan({ userAgent: ua, deviceMemory: memory }));
      await pool.start();
      expect(made).toHaveLength(count);
      for (const w of made) {
        expect(w.url).toMatch(count === 1 ? /lite-single\.js$/ : /lite-relaxed\.js$/);
        expect(w.sent).toContain("setoption name Hash value 16");
      }
      pool.stop();
      expect(made.every(w => w.terminated)).toBe(true);
    }
  });

  it("only times out a silent engine after foreground time, and clears the watchdog", async () => {
    vi.useFakeTimers();
    const hide = visibility();
    const made = workers();
    const runner = new EngineRunner(workerTransport());
    await runner.init(16);
    const task = runner.analyse({ fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", nodes: 500000, multiPv: 2 });
    hide(true);
    vi.advanceTimersByTime(120_000);
    expect(vi.getTimerCount()).toBe(0);
    hide(false);
    const check = expect(task).rejects.toMatchObject({ reason: "engine_timeout" });
    vi.advanceTimersByTime(90_000);
    await check;
    runner.terminate();
    expect(made[0].terminated).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("awaits the ORT release acknowledgment and terminates an unresponsive worker too", async () => {
    vi.useFakeTimers();
    const made = workers();
    for (const responds of [true, false]) {
      const loaded = MaiaClient.load(model, { singleThread: true });
      const worker = made.at(-1)!;
      expect(worker.sent[0]).toMatchObject({ type: "init", bytes: model.bytes, sha256: model.sha256, singleThread: true });
      worker.reply({ type: "ready", backend: "wasm" });
      const maia = await loaded;
      const closed = maia.release();
      expect(worker.sent[1]).toEqual({ type: "release" });
      expect(worker.terminated).toBe(false);
      if (responds) worker.reply({ type: "released" });
      else vi.advanceTimersByTime(1000);
      await closed;
      expect(worker.terminated).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
    }
  });

  it("settles dead loads, lost responses and aborts even after the ready message", async () => {
    vi.useFakeTimers();
    const made = workers();
    const stalled = MaiaClient.load(model);
    vi.advanceTimersByTime(90_000);
    await expect(stalled).rejects.toThrow("load timeout");
    for (const reason of ["abort", "message", "silence"]) {
      const ctl = new AbortController();
      const loading = MaiaClient.load(model, { signal: ctl.signal });
      const worker = made.at(-1)!;
      worker.reply({ type: "ready", backend: "webgpu" });
      const maia = await loading;
      const pending = maia.predict([]);
      if (reason === "abort") ctl.abort();
      else if (reason === "message") worker.onmessageerror!();
      else vi.advanceTimersByTime(90_000);
      await expect(pending).rejects.toThrow();
      expect(vi.getTimerCount()).toBe(0);
    }
    expect(made.every(w => w.terminated)).toBe(true);
  });

  it("rejects an incomplete inference batch rather than waiting on a missing game", async () => {
    const made = workers();
    const loading = MaiaClient.load(model);
    made[0].reply({ type: "ready", backend: "webgpu" });
    const client = await loading;
    const prediction = client.predict([{ fens: [], eloSelf: 1500, eloOppo: 1500 }]);
    made[0].reply({ type: "result", id: 0, predictions: [] });
    await expect(prediction).rejects.toThrow("Incomplete Maia");
    client.terminate();
  });
});
