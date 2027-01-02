// On a phone Maia-3 loads only after the Stockfish passes (src/folio/mobile.ts). This runs the real
// pipeline (runAnalysis, real Stockfish WASM in worker_threads, no network) both ways and checks
// that the order changes and the result does not. Only the browser adapters are replaced: the
// engine transport (Node instead of a Web Worker), the IndexedDB cache (none) and the Maia worker
// (a fixed policy, so only the order can differ).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nodeTransport } from "../../../scripts/node-engine";
import { replayTransport, type Recording } from "@/core/__tests__/fixtures/replay-engine";
import { maiaLegalMoves, type MaiaPrediction } from "@/core/maia";

const events: string[] = [];
/** Every test analyses the same two games: each position is searched once and then replayed. */
let recording: Recording = new Map();
afterEach(() => vi.unstubAllGlobals());
/** What the fake browser is like in each test. */
const fake: { backend: "webgpu" | "wasm"; failAt?: number; peers?: Map<string, unknown> } = { backend: "webgpu" };
beforeEach(() => {
  events.length = 0;
  Object.assign(fake, { backend: "webgpu", failAt: undefined, peers: undefined });
});

vi.mock("@/core/browser", () => ({
  workerTransport: (url: string) => {
    events.push("engine-load");
    const build = url.includes("lite-single") ? "lite-single" : "lite-relaxed";
    const worker = replayTransport(nodeTransport(build), build, recording);
    return { ...worker, terminate() {
      events.push("engine-end");
      worker.terminate();
    } };
  },
  // Only the peer decisions are kept, when a test asks for a cache.
  IdbCache: {
    open: async () =>
      fake.peers && {
        getEval: async () => undefined,
        setEval: async () => {},
        getGame: async () => undefined,
        hasGames: async () => false,
        setGame: async () => {},
        getPeers: async (k: string) => fake.peers!.get(k),
        setPeers: async (k: string, v: unknown) => void fake.peers!.set(k, v),
        flush: async () => {},
        close: async () => {},
      },
  },
}));

vi.mock("@/core/maia-browser", () => {
  class MaiaClient {
    readonly backend = fake.backend;
    private calls = 0;
    static async load() {
      events.push("maia-load");
      return new MaiaClient();
    }
    async predict(qs: { fens: string[] }[]): Promise<MaiaPrediction[]> {
      events.push("maia-predict");
      if (++this.calls === fake.failAt) throw new Error("device lost");
      return qs.map((q) => {
        const legal = maiaLegalMoves(q.fens[q.fens.length - 1]).slice(0, 3);
        return { policy: Object.fromEntries(legal.map((m, i) => [m.uci, [0.6, 0.3, 0.1][i] ?? 0])), wdl: [0.3, 0.1, 0.6] };
      });
    }
    async release() {
      this.terminate();
    }
    private ended = false;
    terminate() {
      if (this.ended) return;
      this.ended = true;
      events.push("maia-end");
    }
  }
  return { ORT_VERSION: "", MAIA_MODELS: { "maia3-5m": { id: "maia3-5m", url: "", sha256: "", bytes: 1 } }, MaiaClient };
});

const { runAnalysis } = await import("../run");
const { buildReport } = await import("@/core/report");
const { classifyGame } = await import("@/core/classify");
const { DEFAULT_SETTINGS } = await import("@/core/analyze");

const pgn = (white: string, black: string, result: string, date: string, moves: string) =>
  `[Event "t"]\n[Site "x"]\n[Date "${date}"]\n[White "${white}"]\n[Black "${black}"]\n[Result "${result}"]\n[WhiteElo "1500"]\n[BlackElo "1520"]\n[TimeControl "180"]\n\n${moves} ${result}\n`;
const PGN = [
  pgn("b", "p", "1-0", "2026.01.02", "1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8"),
  pgn("p", "b", "0-1", "2026.01.01", "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3#"),
].join("\n");

/** An Android phone that can run Maia: its plan is two engines and Maia after them. */
const PHONE = { userAgent: "Android", deviceMemory: 8, hardwareConcurrency: 12 };

async function run() {
  events.length = 0;
  const res = await runAnalysis(
    { source: { kind: "pgn", text: PGN, player: "p" }, max: 10, timeClasses: ["blitz"], workers: 2 },
    (p) => {
      if (p.phase === "pass2" && p.complete) events.push("pass2-done");
    },
  );
  return { res, order: [...events] };
}

describe("Maia after Stockfish (phones)", () => {
  it("loads Maia only once the Stockfish passes are done, and gives the same result", async () => {
    const along = await run();
    vi.stubGlobal("navigator", PHONE);
    // Both orders search for real: this is the test that compares them.
    recording = new Map();
    const after = await run();
    // Alongside, the model loads with the engines; after, not before pass 2 has ended.
    expect(along.order.indexOf("maia-load")).toBeLessThan(along.order.lastIndexOf("pass2-done"));
    expect(after.order.indexOf("maia-load")).toBeGreaterThan(after.order.lastIndexOf("pass2-done"));
    expect(after.order).toContain("maia-predict");
    expect(after.order.filter((e) => e.includes("engine") || e.includes("maia") && !e.includes("predict")))
      .toEqual(["engine-load", "engine-load", "engine-end", "engine-end", "maia-load", "maia-end", "engine-load", "engine-load", "engine-end", "engine-end"]);
    // Meaningful only if Maia and the peer stage had work.
    expect(along.res.peers?.decisions.length).toBeGreaterThan(0);
    expect(after.res.analyzed).toEqual(along.res.analyzed);
    expect(after.res.peers).toEqual(along.res.peers);
    const report = (r: typeof along.res) => buildReport(r.analyzed, "p", DEFAULT_SETTINGS, r.peers);
    expect(report(after.res)).toEqual(report(along.res));
  }, 120_000);

  it("leaves Maia out when asked (a device where it did not fit)", async () => {
    vi.stubGlobal("navigator", PHONE);
    events.length = 0;
    const res = await runAnalysis({ source: { kind: "pgn", text: PGN, player: "p" }, max: 10, timeClasses: ["blitz"], workers: 1, level: false }, () => {});
    expect(events).not.toContain("maia-load");
    expect(res.peers).toBeUndefined();
    expect(res.analyzed.length).toBe(2);
  }, 120_000);
});

const input = (player: string) => ({ source: { kind: "pgn" as const, text: PGN, player }, max: 10, timeClasses: ["blitz" as const], workers: 2 });

describe("peer comparison", () => {
  it("never allocates Maia on iOS, even if a run requests every engine and the model", async () => {
    vi.stubGlobal("navigator", { userAgent: "iPhone CriOS/151 Mobile", hardwareConcurrency: 8 });
    const res = await runAnalysis({ ...input("p"), workers: 12, level: true }, () => {});
    expect(events).toEqual(["engine-load", "engine-end"]);
    expect(res.timings.workers).toBe(1);
    const report = buildReport(res.analyzed, "p");
    expect(report.sample.games).toBe(2);
    expect(report.errors.length).toBeGreaterThan(0);
    expect(report.errors.every(e => !e.peer)).toBe(true);
    expect(report.level).toBeUndefined();
    expect(report.profile).toBeUndefined();
    expect(report.rankings).toBeUndefined();
  }, 60_000);

  it("stops candidate workers before reopening Maia for the ladder on capable Android devices", async () => {
    vi.stubGlobal("navigator", PHONE);
    const stages: string[] = [];
    const result = await runAnalysis({
      ...input("p"), workers: 11, onStage: (stage) => stages.push(stage),
      ladder: ([g]) => [{ gameId: g.game.id, ply: 2, why: "exercise" }],
    }, () => {});
    expect(result.timings.workers).toBe(2);
    expect(Object.keys(result.ladder!.positions)).toHaveLength(1);
    expect(stages).toEqual(["stockfish", "maia", "candidates", "report", "ladder", "report"]);
    expect(events.slice(-5)).toEqual(["engine-end", "engine-end", "maia-load", "maia-predict", "maia-end"]);
  }, 60_000);

  it("waits for a report built elsewhere, and a run cancelled meanwhile ends without the ladder", async () => {
    const ctl = new AbortController();
    const targets = [{ gameId: "", ply: 2, why: "exercise" as const }];
    const later = () => new Promise<void>((resolve) => setTimeout(resolve, 5));
    const whole = await runAnalysis({ ...input("p"), ladder: async ([g]) => (await later(), [{ ...targets[0], gameId: g.game.id }]) }, () => {});
    expect(Object.keys(whole.ladder!.positions)).toHaveLength(1);
    let predicted = 0;
    const cancelled = runAnalysis({ ...input("p"), ladder: async ([g]) => {
      await later();
      predicted = events.filter((e) => e === "maia-predict").length;
      ctl.abort();
      return [{ ...targets[0], gameId: g.game.id }];
    } }, () => {}, ctl.signal);
    await expect(cancelled).rejects.toMatchObject({ name: "AbortError" });
    expect(events.filter((e) => e === "maia-predict")).toHaveLength(predicted);
  }, 60_000);

  it("compares only the player's judged moves without WebGPU", async () => {
    fake.backend = "wasm";
    const res = await runAnalysis(input("p"), () => {});
    const judged = res.analyzed.flatMap((g) => classifyGame(g).moves.filter((m) => m.judgement).map((m) => `${g.game.id}#${m.ply}`));
    expect(res.peers!.mode).toBe("reduced");
    expect(judged.length).toBeGreaterThan(0);
    expect(res.peers!.decisions.map((d) => `${d.gameId}#${d.ply}`)).toEqual(judged);
    expect(res.peers!.decisions.every((d) => d.mover === "player")).toBe(true);
  }, 60_000);

  it("reports from Stockfish alone when Maia breaks half way", async () => {
    fake.failAt = 1;
    const res = await runAnalysis(input("p"), () => {});
    expect(res.peers).toBeUndefined();
    expect(res.analyzed).toHaveLength(2);
    expect(res.timings.maia).toEqual({ error: "device lost" });
  }, 60_000);

  it("reuses stored decisions, with the sides of whoever is being analysed", async () => {
    fake.peers = new Map();
    const first = await runAnalysis(input("p"), () => {});
    expect(fake.peers.size).toBe(2);
    events.length = 0;
    const again = await runAnalysis(input("p"), () => {});
    expect(events).not.toContain("maia-predict");
    expect(again.peers).toEqual(first.peers);
    const rival = await runAnalysis(input("b"), () => {});
    const swap = { player: "opponent", opponent: "player" } as const;
    expect(rival.peers!.decisions).toEqual(first.peers!.decisions.map((d) => ({ ...d, mover: swap[d.mover] })));
  }, 60_000);
});
