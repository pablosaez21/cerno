// Analysing the same games again: what an earlier run stored is not computed twice, and nothing
// starts for it. Real pipeline, Stockfish (Node) and IndexedDB (fake-indexeddb); Maia is a fixed
// policy that depends on the backend and the batch, so figures taken from the wrong place show.
import { readFileSync } from "node:fs";
import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nodeTransport } from "../../../scripts/node-engine";
import { replayTransport, type Recording } from "@/core/__tests__/fixtures/replay-engine";
import { maiaLegalMoves, type MaiaPrediction } from "@/core/maia";

const recording: Recording = new Map();
const seen = { engines: 0, loads: 0, queries: 0, log: [] as string[] };
const maia: { backend: "webgpu" | "wasm"; missing: boolean } = { backend: "webgpu", missing: false };

vi.mock("@/core/browser", async (original) => ({
  ...(await original<typeof import("@/core/browser")>()),
  workerTransport: (url: string) => {
    seen.engines++;
    seen.log.push("engine");
    const build = url.includes("lite-single") ? "lite-single" : "lite-relaxed";
    return replayTransport(nodeTransport(build), build, recording);
  },
}));

vi.mock("@/core/maia-browser", async (original) => {
  class MaiaClient {
    readonly backend = maia.backend;
    static async load() {
      seen.loads++;
      seen.log.push("maia");
      if (maia.missing) throw new Error("no model");
      return new MaiaClient();
    }
    async predict(qs: { fens: string[]; eloSelf: number }[]): Promise<MaiaPrediction[]> {
      seen.queries += qs.length;
      const p = (this.backend === "webgpu" ? 0.6 : 0.5) + (qs.length % 7) / 100;
      return qs.map((q) => {
        const legal = maiaLegalMoves(q.fens[q.fens.length - 1]).slice(0, 3);
        return { policy: Object.fromEntries(legal.map((m, i) => [m.uci, [p, 0.9 - p, 0.1][i]])), wdl: [0.3, 0.1, 0.6] };
      });
    }
    async release() {}
    terminate() {}
  }
  return { ...(await original<typeof import("@/core/maia-browser")>()), MaiaClient };
});

const { runAnalysis } = await import("../run");
const { LADDERS_KEPT, LADDERS_KEY, LadderStore } = await import("../ladder-store");
const { IdbCache } = await import("@/core/browser");
const { MAIA_MODELS, ORT_VERSION } = await import("@/core/maia-browser");
const { THRESHOLDS } = await import("@/core/winprob");

const pgn = (white: string, black: string, result: string, date: string, moves: string, tc = "180") =>
  `[Event "t"]\n[Site "x"]\n[Date "${date}"]\n[White "${white}"]\n[Black "${black}"]\n[Result "${result}"]\n[WhiteElo "1500"]\n[BlackElo "1520"]\n[TimeControl "${tc}"]\n\n${moves} ${result}\n`;
const LONG = "1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8";
const SHORT = "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3#";
const A = pgn("b", "p", "1-0", "2026.01.02", LONG);
const B = pgn("p", "b", "0-1", "2026.01.01", SHORT);

async function run(text = `${A}\n${B}`, player = "p") {
  Object.assign(seen, { engines: 0, loads: 0, queries: 0, log: [] });
  const { peers, ladder, timings, analyzed } = await runAnalysis({
    source: { kind: "pgn", text, player }, max: 10, timeClasses: [], workers: 2,
    ladder: (games) => games.flatMap((g) => [2, 4].map((ply) => ({ gameId: g.game.id, ply, why: "exercise" as const }))),
  }, (p) => p.phase === "fetch" && p.done && seen.log.push("fetched"));
  return { result: { analyzed, peers, ladder }, peers, ladder, timings, ...seen };
}

const device = (gpu: boolean, extra = {}) =>
  vi.stubGlobal("navigator", { userAgent: "desktop", hardwareConcurrency: 4, ...(gpu && { gpu: { requestAdapter: async () => ({}) } }), ...extra });
/** `gpu` is whether the page sees one; Maia can still end on WASM. */
const on = (backend: "webgpu" | "wasm", gpu = backend === "webgpu") => {
  maia.backend = backend;
  device(gpu);
};
const nothing = { engines: 0, loads: 0, queries: 0 };

beforeEach(() => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  maia.missing = false;
  on("webgpu");
});

describe("analysing the same games again", () => {
  it.each(["webgpu", "wasm"] as const)("starts nothing and gives the first run's result (%s)", async (backend) => {
    on(backend);
    const first = await run();
    expect(first.queries).toBeGreaterThan(0);
    expect(first.peers!.decisions.length).toBeGreaterThan(0);
    expect(first.ladder).toBeDefined();
    const again = await run();
    expect(again).toMatchObject(nothing);
    expect(again.result).toEqual(first.result);
    expect(again.timings.maia).toMatchObject({ backend: "stored", mode: backend === "webgpu" ? "full" : "reduced" });
  }, 60_000);

  it.each(["webgpu", "wasm"] as const)("keeps the level data when the model is missing and nothing needs it (%s)", async (backend) => {
    on(backend);
    const first = await run();
    maia.missing = true;
    expect((await run()).result).toEqual(first.result);
    // Only the ladder to ask for: it is lost, the comparison is not.
    const cache = (await IdbCache.open())!;
    await cache.setMeta(LADDERS_KEY, undefined);
    await cache.close();
    const noLadder = await run();
    expect(noLadder.loads).toBe(1);
    expect(noLadder.peers).toEqual(first.peers);
    expect(noLadder.ladder).toBeUndefined();
  }, 60_000);

  it("computes every decision when WebGPU is back, whatever reduced mode stored", async () => {
    const full = await run();
    vi.stubGlobal("indexedDB", new IDBFactory());
    on("wasm");
    const reduced = await run();
    expect(reduced.peers!.mode).toBe("reduced");
    on("webgpu");
    const back = await run();
    // Not the same win %: the candidates the reduced run searched are in the evaluation cache.
    const moves = (r: typeof back) => r.peers!.decisions.map((d) => [d.gameId, d.ply, d.mover, d.p]);
    expect(back.peers!.mode).toBe("full");
    expect(back.queries).toBe(full.queries);
    expect(moves(back)).toEqual(moves(full));
    const again = await run();
    expect(again).toMatchObject(nothing);
    expect(again.result).toEqual(back.result);
  }, 60_000);

  it("loads Maia to know the mode when the GPU is there but may not run it", async () => {
    on("wasm", true);
    const first = await run();
    const again = await run();
    expect(again).toMatchObject({ loads: 1, queries: 0 });
    expect(again.result).toEqual(first.result);
    expect(again.timings.maia).toMatchObject({ backend: "wasm", mode: "reduced" });
  }, 60_000);

  it("repeats the full report on a device that lost WebGPU, and is reduced once a game is new", async () => {
    const fullA = await run(A);
    on("wasm");
    const lost = await run(A);
    expect(lost).toMatchObject(nothing);
    expect(lost.result).toEqual(fullA.result);
    const mixed = await run();
    expect(mixed.peers!.mode).toBe("reduced");
    const again = await run();
    expect(again).toMatchObject(nothing);
    expect(again.result).toEqual(mixed.result);
  }, 60_000);

  it("asks Maia only about the new game without WebGPU", async () => {
    on("wasm");
    const both = await run();
    vi.stubGlobal("indexedDB", new IDBFactory());
    await run(A);
    const ladder = 2 * 2 * 21;
    const added = await run();
    expect(added.queries).toBeLessThan(both.queries);
    expect(added.queries).toBeGreaterThan(ladder);
    expect(added.result).toEqual(both.result);
  }, 60_000);

  it("does not take one side's judged moves for the other's", async () => {
    on("wasm");
    await run();
    const rival = await run(undefined, "b");
    expect(rival.queries).toBeGreaterThan(0);
    vi.stubGlobal("indexedDB", new IDBFactory());
    expect((await run(undefined, "b")).peers).toEqual(rival.peers);
  }, 60_000);

  it("judges again when the thresholds change", async () => {
    on("wasm");
    const first = await run();
    const was = THRESHOLDS.inaccuracy;
    try {
      Object.assign(THRESHOLDS, { inaccuracy: 9 });
      const stricter = await run();
      expect(stricter.queries).toBeGreaterThan(0);
      expect(stricter.peers!.decisions.length).toBeLessThan(first.peers!.decisions.length);
    } finally {
      Object.assign(THRESHOLDS, { inaccuracy: was });
    }
  }, 60_000);

  it.each(["webgpu", "wasm"] as const)("needs no model either when no game can be compared (%s)", async (backend) => {
    on(backend);
    const rapid = pgn("p", "b", "0-1", "2026.01.01", SHORT, "600");
    const first = await run(rapid);
    expect(first.peers).toMatchObject({ decisions: [], mode: backend === "webgpu" ? "full" : "reduced" });
    const again = await run(rapid);
    expect(again).toMatchObject(nothing);
    expect(again.result).toEqual(first.result);
  }, 60_000);

  it("starts nothing on a phone that compares in turns", async () => {
    device(true, { userAgent: "Android", deviceMemory: 8 });
    const first = await run();
    expect(first.loads).toBe(2);
    const again = await run();
    expect(again).toMatchObject(nothing);
    expect(again.result).toEqual(first.result);
  }, 60_000);
});

describe("starting the engines and the model", () => {
  it("does not wait for the games in a browser with nothing stored, and does in one with some", async () => {
    vi.stubGlobal("fetch", async () => {
      await new Promise((r) => setTimeout(r, 100));
      return new Response("");
    });
    const empty = async () => {
      Object.assign(seen, { log: [] });
      await runAnalysis({ source: { kind: "lichess", username: "p" }, max: 1, timeClasses: [], workers: 1 }, () => {}).catch(() => {});
    };
    await empty();
    expect(seen.log).toEqual(["engine", "maia"]);
    await run(A);
    Object.assign(seen, { engines: 0 });
    await empty();
    expect(seen.engines).toBe(0);
    // A new game among the stored ones is work.
    expect((await run()).log).toEqual(["fetched", "engine", "engine", "maia"]);
  }, 60_000);
});

describe("stored ladders", () => {
  const ladder = (n: number) => ({ meta: { model: "m", population: "", maiaElos: [n], note: "" }, positions: {} });
  const model = MAIA_MODELS["maia3-5m"];

  it("only match the same model file, backend and input, and only the last ones stay", async () => {
    const cache = (await IdbCache.open())!;
    const store = new LadderStore(cache, model);
    await store.set("webgpu", "0", ladder(0));
    expect(await store.get("webgpu", "0")).toEqual(ladder(0));
    expect(await store.get("wasm", "0")).toBeUndefined();
    expect(await store.get("webgpu", "1")).toBeUndefined();
    expect(await new LadderStore(cache, { ...model, sha256: "other" }).get("webgpu", "0")).toBeUndefined();
    for (let i = 1; i <= LADDERS_KEPT; i++) await store.set("webgpu", String(i), ladder(i));
    await store.set("webgpu", String(LADDERS_KEPT), ladder(LADDERS_KEPT));
    expect(await cache.getMeta<unknown[]>(LADDERS_KEY)).toHaveLength(LADDERS_KEPT);
    expect(await store.get("webgpu", "0")).toBeUndefined();
    expect(await store.get("webgpu", "1")).toEqual(ladder(1));
    await cache.close();
  });

  it("read as empty from storage that fails", async () => {
    const broken = { getMeta: async () => { throw new Error("blocked"); }, setMeta: async () => { throw new Error("full"); } };
    const store = new LadderStore(broken, model);
    await store.set("wasm", "0", ladder(0));
    expect(await store.get("wasm", "0")).toBeUndefined();
  });

  it("are identified by the installed onnxruntime-web", () => {
    expect(ORT_VERSION).toBe(JSON.parse(readFileSync("node_modules/onnxruntime-web/package.json", "utf8")).version);
  });
});
