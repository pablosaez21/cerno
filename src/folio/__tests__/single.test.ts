// Real pipeline and IndexedDB adapter, with local transport and model policies.
import { IDBFactory } from "fake-indexeddb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nodeTransport } from "../../../scripts/node-engine";
import { replayTransport, type Recording } from "@/core/__tests__/fixtures/replay-engine";
import { IdbCache } from "@/core/browser";
import { SCORESHEET } from "@/core/__tests__/fixtures/single";
import { maiaLegalMoves } from "@/core/maia";
import type { MaiaQuery } from "@/core/maia-ort";
import { initAnalytics, resetAnalyticsForTest } from "../analytics";
import { FOLIO_KEY } from "../host";
import { readSingle, recentGames, reviewSingle, SINGLE_KEY } from "../single";

const lifecycle: string[] = [];
/** The tests review the same game: each position is searched once and then replayed. */
const recording: Recording = new Map();
vi.mock("@/core/browser", async (original) => ({
  ...await original<typeof import("@/core/browser")>(),
  workerTransport() {
    const worker = replayTransport(nodeTransport(), "default", recording);
    lifecycle.push("engine");
    return { ...worker, terminate() {
      lifecycle.push("stop");
      worker.terminate();
    } };
  },
}));
const model = { loads: 0, missing: false };
vi.mock("@/core/maia-browser", async (original) => ({
  ...await original<typeof import("@/core/maia-browser")>(),
  MaiaClient: {
    async load() {
      model.loads++;
      lifecycle.push("model");
      if (model.missing) throw new Error("offline");
      return {
        terminate() {},
        async release() { lifecycle.push("release"); },
        async predict(queries: MaiaQuery[]) {
          return queries.map((q) => {
            const [a, b] = maiaLegalMoves(q.fens.at(-1)!);
            return { policy: b ? { [a.uci]: 0.75, [b.uci]: 0.25 } : { [a.uci]: 1 }, wdl: [0, 1, 0] };
          });
        },
      };
    },
  },
}));
afterEach(() => {
  lifecycle.length = 0;
  model.missing = false;
  model.loads = 0;
  resetAnalyticsForTest();
  vi.unstubAllGlobals();
});

describe("single-game browser session", () => {
  it("uses the same device limits for both the review and its ladder", async () => {
    vi.stubGlobal("indexedDB", new IDBFactory());
    const review = () => reviewSingle(
      { text: SCORESHEET, user: "Bob", side: "white" }, () => {}, new AbortController().signal,
      { small: false, blocked: false, workers: 8 },
    );
    vi.stubGlobal("navigator", { userAgent: "Android", deviceMemory: 8, hardwareConcurrency: 8 });
    expect((await review()).review.ladder).toBeDefined();
    expect(lifecycle).toEqual(["engine", "engine", "stop", "stop", "model", "release", "engine", "engine", "stop", "stop", "model", "release"]);
    lifecycle.length = 0;
    vi.stubGlobal("navigator", { userAgent: "iPhone", hardwareConcurrency: 8 });
    vi.stubGlobal("indexedDB", new IDBFactory());
    const ios = (await review()).review;
    expect(ios.ladder).toBeUndefined();
    expect(ios.plies.every(p => !p.error?.peer)).toBe(true);
    expect(lifecycle).toEqual(["engine", "stop"]);
    lifecycle.length = 0;
    expect((await review()).review).toEqual(ios);
    expect(lifecycle).toEqual([]);
  }, 60_000);

  it("can review an unfinished rapid game without storage or a model download", async () => {
    vi.stubGlobal("indexedDB", undefined);
    const text = SCORESHEET.replace("180+2", "600+0").replaceAll("0-1", "*");
    const { review, saved } = await reviewSingle({ text, user: "", side: "white" }, () => {}, new AbortController().signal,
      { small: false, blocked: false, workers: 3 });
    expect(saved).toBe(false);
    expect(await readSingle()).toBeUndefined();
    expect(model.loads).toBe(0);
    expect(review.result).toBeUndefined();
    for (const side of Object.values(review.sides)) {
      expect(side.decisivePly).toBeUndefined();
      expect(side.exercises.length).toBeGreaterThan(0);
      expect(review.plies[side.exercises[0] - 1].error?.outOfScope).toBe("time_class");
    }
  }, 60_000);

  it("saves only the single review, reloads it and survives cancellation and a missing model", async () => {
    vi.stubGlobal("indexedDB", new IDBFactory());
    const cache = (await IdbCache.open())!;
    const original = { version: 2, data: { player: "KeepThisStudy" }, elo: { positions: {} } };
    const capture = vi.fn();
    initAnalytics({ key: "test", client: { init() {}, capture } });
    try {
      await cache.setMeta(FOLIO_KEY, original);
      const opts = { small: false, blocked: false, workers: 3 };
      const input = { text: SCORESHEET, user: "Bob", side: "white" as const };
      const stages: string[] = [];
      const { review, saved } = await reviewSingle(input, (s) => stages.push(s), new AbortController().signal, opts);
      expect(saved).toBe(true);
      expect(stages).toEqual(expect.arrayContaining(["pass1", "pass2", "population", "ladder"]));
      expect(review.color).toBe("black");
      for (const c of ["white", "black"] as const) {
        expect(review.sides[c].exercises.length).toBeGreaterThan(0);
        const at = review.sides[c].exercises[0];
        expect(review.plies[at - 1].error?.peer).toBeDefined();
        expect(review.ladder?.positions[review.id + "#" + at].curve).toHaveLength(21);
      }
      expect(SINGLE_KEY).not.toBe(FOLIO_KEY);
      expect(await readSingle()).toEqual(review);
      expect(await cache.getMeta(FOLIO_KEY)).toEqual(original);

      const ctl = new AbortController();
      await expect(reviewSingle({ ...input, text: "1. d4 e6 2. c4 d5 *" }, (phase) => {
        if (phase === "pass1") ctl.abort();
      }, ctl.signal, opts)).rejects.toMatchObject({ name: "AbortError" });
      await expect(reviewSingle({ ...input, text: "https://lichess.org/abc12345" }, () => {}, new AbortController().signal, {
        ...opts, fetchFn: async () => { throw new Error("secret raw error from Alice"); },
      })).rejects.toThrow("secret raw error");
      expect(await readSingle()).toEqual(review);

      model.missing = true;
      const fallback = await reviewSingle(input, () => {}, new AbortController().signal, { ...opts, small: true });
      expect(fallback.review.sides).toEqual(review.sides);
      expect(fallback.review.ladder).toBeUndefined();
      expect(fallback.review.plies.every((p) => !p.error?.peer)).toBe(true);
      expect(await readSingle()).toEqual(fallback.review);
      expect(model.loads).toBe(2);
      await reviewSingle(input, () => {}, new AbortController().signal, { ...opts, blocked: true });
      expect(model.loads).toBe(2);
      expect(await cache.getMeta(FOLIO_KEY)).toEqual(original);
      expect(capture).toHaveBeenCalledWith("single_game_started", { method: "pgn" });
      expect(capture).toHaveBeenCalledWith("single_game_completed", { method: "pgn", has_maia: true });
      expect(capture).toHaveBeenCalledWith("single_game_failed", { method: "url", reason: "other" });
      expect(JSON.stringify(capture.mock.calls)).not.toMatch(/Bob|Alice|h3|White|abc12345|secret|raw error/);
    } finally { await cache.close(); }
  }, 60_000);

  it("returns ten playable recent games with openings from either archive", async () => {
    const ids = Array.from({ length: 12 }, (_, i) => String(i));
    const pgn = "1. e4 c5 2. Nf3 1-0";
    const json = (body: unknown) => new Response(JSON.stringify(body));
    const games = await recentGames("chesscom", "Alice", undefined, async (url) => url.endsWith("/archives") ? json({ archives: ["month"] }) : json({
      games: ids.map((uuid) => ({ uuid, pgn, rules: "chess", white: { username: "Alice", result: "win" }, black: { username: "Bob", result: "resigned" }, end_time: +uuid })),
    }));
    expect(games.map(({ game }) => game.id)).toEqual(ids.slice(2).reverse().map((id) => "chesscom:" + id));
    expect(games[0].opening.family).toMatch(/Sicilian/);
    const lichess = await recentGames("lichess", "Bob", undefined, async () => new Response(ids.map((id) => JSON.stringify({
      id, pgn, variant: "standard", speed: "blitz", status: "resign", winner: "white",
      players: { white: { user: { name: "Alice" }, rating: 1500 }, black: { user: { name: "Bob" }, rating: 1400 } },
    })).join("\n")));
    expect(lichess).toHaveLength(10);
    expect(lichess[0].game).toMatchObject({ playerColor: "black", result: "loss", white: { name: "Alice", rating: 1500 } });
  });
});
