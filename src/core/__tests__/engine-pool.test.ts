// The queue of the engine pool, with scripted engines: order, engines that die, abort and stop.
// That none of this changes a result is checked with the real engine in pool-size.test.ts.
import { describe, expect, it } from "vitest";
import { EnginePool, type UciTransport } from "../engine";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 ";
/** A search told apart by its move number. */
const req = (n: number) => ({ fen: START + n, nodes: 10, multiPv: 1 });

interface Script {
  /** Move numbers searched, in order, by every engine. */
  log: number[];
  engines: number;
  /** Engine (1 = first started) and search on which it dies. */
  dies?: (engine: number, n: number) => boolean;
  /** Search that never answers. */
  hangs?: number;
  failStart?: boolean;
}

function transport(s: Script): UciTransport {
  let line: (l: string) => void = () => {};
  let error: (e: Error) => void = () => {};
  const me = ++s.engines;
  let n = 0;
  return {
    send(cmd) {
      if (cmd.startsWith("position fen ")) s.log.push((n = Number(cmd.split(" ").at(-1))));
      queueMicrotask(() => {
        if (s.failStart) error(new Error("no engine"));
        else if (cmd === "uci") line("uciok");
        else if (cmd === "isready") line("readyok");
        else if (cmd.startsWith("go") && s.dies?.(me, n)) error(new Error("wasm trap"));
        else if (cmd.startsWith("go") && n !== s.hangs) ["info depth 1 multipv 1 score cp 1 nodes 10 pv e2e4", "bestmove e2e4"].forEach((l) => line(l));
      });
    },
    onLine: (f) => void (line = f),
    onError: (f) => void (error = f),
    terminate() {},
  };
}

const script = (s: Partial<Script> = {}): Script => ({ log: [], engines: 0, ...s });

describe("engine pool", () => {
  it("allocates a lazy pool once for simultaneous submissions, never for a cache hit", async () => {
    const s = script();
    const pool = new EnginePool(() => transport(s), 2).startOnDemand();
    expect(s.engines).toBe(0);
    await Promise.all([1, 2, 3].map(n => pool.submit({ requests: [req(n)] })));
    expect(s.engines).toBe(2);
    expect(s.log.sort()).toEqual([1, 2, 3]);
    pool.stop();
  });

  it("terminates exactly once when stopped while the UCI handshake is pending", async () => {
    let terminated = 0;
    const pool = new EnginePool(() => ({ send() {}, onLine() {}, terminate() { terminated++; } }), 1);
    const starting = pool.start();
    pool.stop();
    await starting;
    expect(terminated).toBe(1);
  });

  it("falls back to one engine on allocation failure, even with work queued before startup", async () => {
    const base = script();
    const pool = new EnginePool(() => { throw new RangeError("allocation"); }, 2, 16, 100, () => transport(base));
    const task = pool.submit({ requests: [req(1)] });
    await pool.start();
    await task;
    pool.setLimit(2);
    expect(pool.limit).toBe(1);
    expect(base.engines).toBe(1);
    expect(pool.recoveryReason).toBe("engine_start");
    expect(base.log).toEqual([1]);
    pool.stop();
  });

  it("replays an interrupted task on the conservative build and retires other slots", async () => {
    const fast = script({ dies: (_engine, n) => n === 2 });
    const base = script();
    const pool = new EnginePool(() => transport(fast), 2, 16, 100, () => transport(base));
    await pool.start();
    const delivered: string[] = [];
    await pool.submit({ requests: [req(1), req(2), req(3)], onResult: (r) => void delivered.push(r.fen) });
    await pool.submit({ requests: [req(4)] });
    expect(pool.recovered).toBe(true);
    expect(pool.recoveryReason).toBe("engine_worker");
    expect(fast.log).toEqual([1, 2]);
    expect(base.log).toEqual([1, 2, 3, 4]);
    expect(delivered).toEqual([1, 2, 3].map(n => START + n));
    pool.stop();
  });

  it("rejects all work after a failed fallback instead of retrying indefinitely", async () => {
    const s = script({ failStart: true });
    const pool = new EnginePool(() => transport(s), 2, 16, 100, () => transport(s));
    const task = pool.submit({ requests: [req(1)] });
    await Promise.all([expect(pool.start()).rejects.toMatchObject({ reason: "engine_start" }), expect(task).rejects.toThrow("no engine")]);
    expect(s.engines).toBe(3);
    await expect(pool.submit({ requests: [req(2)] })).rejects.toMatchObject({ reason: "engine_start" });
  });

  it("does not mistake a result callback error for an engine failure", async () => {
    const s = script();
    const pool = new EnginePool(() => transport(s), 1, 16, 100, () => transport(s));
    await pool.start();
    await expect(pool.submit({ requests: [req(1)], onResult() { throw new Error("consumer"); } })).rejects.toThrow("consumer");
    expect(pool.recovered).toBe(false);
    pool.stop();
  });

  it("takes the highest priority first, then the heaviest, then the first submitted", async () => {
    const s = script();
    const pool = new EnginePool(() => transport(s), 1);
    const all = [
      pool.submit({ requests: [req(1)], priority: 0, weight: 1 }),
      pool.submit({ requests: [req(2)], priority: 0, weight: 5 }),
      pool.submit({ requests: [req(3)], priority: 2 }),
      pool.submit({ requests: [req(4)], priority: 2 }),
    ];
    await pool.start();
    await Promise.all(all);
    pool.stop();
    expect(s.log).toEqual([3, 4, 2, 1]);
  });

  it("runs a task again from its start on a fresh engine when its engine dies, without repeating results", async () => {
    const s = script({ dies: (engine, n) => engine === 1 && n === 2 });
    const pool = new EnginePool(() => transport(s), 1);
    await pool.start();
    const got: string[] = [];
    await pool.submit({ requests: [req(1), req(2), req(3)], onResult: (r) => void got.push(r.fen) });
    pool.stop();
    // From the start, because the earlier searches of a task are part of the result of the later ones.
    expect(s.log).toEqual([1, 2, 1, 2, 3]);
    expect(got).toEqual([1, 2, 3].map((n) => START + n));
  });

  it("gives up on a task that kills two engines, and goes on with the others", async () => {
    const s = script({ dies: (_e, n) => n === 2 });
    const pool = new EnginePool(() => transport(s), 1);
    await pool.start();
    const bad = pool.submit({ requests: [req(2)] });
    const good = pool.submit({ requests: [req(3)] });
    await expect(bad).rejects.toThrow("stopped answering");
    await good;
    pool.stop();
  });

  it("hands the task of a dead engine to a free one, even if the dead one cannot start again", async () => {
    const s = script({ dies: (engine, n) => engine === 1 && n === 1 });
    let made = 0;
    const pool = new EnginePool(() => transport(++made > 2 ? { ...s, failStart: true } : s), 2);
    await pool.start();
    await pool.submit({ requests: [req(1)] });
    pool.stop();
    expect(s.log).toEqual([1, 1]);
  });

  it("rejects a task that is on its second engine with an AbortError when the pool stops", async () => {
    const s = script({ dies: (engine) => engine === 1, hangs: 1 });
    const pool = new EnginePool(() => transport(s), 2);
    await pool.start();
    const task = pool.submit({ requests: [req(1)] });
    while (s.log.length < 2) await new Promise((r) => setTimeout(r, 1));
    pool.stop();
    await expect(task).rejects.toMatchObject({ name: "AbortError" });
  });

  it("rejects what is queued when no engine can start", async () => {
    const pool = new EnginePool(() => transport(script({ failStart: true })), 2);
    const task = pool.submit({ requests: [req(1)] });
    task.catch(() => {});
    await expect(pool.start()).rejects.toThrow("no engine");
    await expect(task).rejects.toThrow("no engine");
    // The reason, not an AbortError: the page would say the person cancelled.
    await expect(pool.submit({ requests: [req(2)] })).rejects.toThrow("no engine");
  });

  it("settles running and queued tasks at once on abort, and on stop", async () => {
    const s = script({ hangs: 1 });
    const pool = new EnginePool(() => transport(s), 1);
    await pool.start();
    const ctl = new AbortController();
    const running = pool.submit({ requests: [req(1)], signal: ctl.signal });
    const queued = pool.submit({ requests: [req(2)], signal: ctl.signal });
    const other = pool.submit({ requests: [req(3)] });
    while (!s.log.length) await new Promise((r) => setTimeout(r, 1));
    ctl.abort();
    await expect(running).rejects.toMatchObject({ name: "AbortError" });
    await expect(queued).rejects.toMatchObject({ name: "AbortError" });
    pool.stop();
    await expect(other).rejects.toMatchObject({ name: "AbortError" });
    await expect(pool.submit({ requests: [req(4)] })).rejects.toMatchObject({ name: "AbortError" });
  });
});
