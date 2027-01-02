// The games with a store must be the games without one. Simulated APIs, no network.
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchGames } from "@/folio/run";
import { IdbCache } from "../browser";
import { CHESSCOM_LIFE, LICHESS_LIFE, type GameListStore } from "../game-lists";
import { fetchChesscomGames, fetchLichessGames, type FetchFn } from "../sources";
import type { TimeClass } from "../types";

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 10, 20);

/** Copies on the way in and out, as IndexedDB does. */
function memory() {
  const data = new Map<string, unknown>();
  const store: GameListStore = {
    get: async (k) => structuredClone(data.get(k)),
    set: async (k, v) => void data.set(k, structuredClone(v)),
  };
  return { data, store };
}
const broken: GameListStore = { get: async () => Promise.reject(new Error("unreadable")), set: async () => Promise.reject(new DOMException("full", "QuotaExceededError")) };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const at = (t: number) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(t);
};
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Chess.com lists", () => {
  type Game = Record<string, unknown>;
  const game = (id: string, time_class: string, more: Game = {}): Game => ({
    url: `https://x/${id}`, uuid: id, pgn: "1. e4", time_class, time_control: "600", rules: "chess", end_time: 1,
    white: { username: "alice", result: "win" }, black: { username: "bob", result: "resigned" }, ...more,
  });
  /** `months`: "2026/09" → games. `drop`: the request that fails. */
  function server(months: Record<string, Game[]>) {
    const s = { months, calls: [] as string[], drop: "" };
    const fetchFn: FetchFn = async (url) => {
      s.calls.push(url.slice(-8).replace(/^\//, ""));
      if (s.drop && url.endsWith(s.drop)) throw new TypeError("Failed to fetch");
      if (url.endsWith("/archives")) return json({ archives: Object.keys(s.months).sort().map((m) => `https://api.chess.com/pub/player/alice/games/${m}`) });
      return json({ games: s.months[url.slice(-7)] });
    };
    return Object.assign(s, { fetchFn });
  }
  const history = () => server({
    "2026/06": [game("r6", "rapid"), game("b6", "blitz")],
    "2026/07": [game("b7", "blitz")],
    "2026/08": [game("v8", "rapid", { rules: "chess960" })],
    "2026/09": [game("b9", "blitz")],
    "2026/10": [game("b10", "blitz")],
    "2026/11": [game("b11", "blitz")],
  });
  const run = (s: ReturnType<typeof server>, lists: GameListStore | undefined, timeClasses?: TimeClass[], max = 10) => {
    s.calls.length = 0;
    return fetchChesscomGames("Alice", { max, timeClasses, fetchFn: s.fetchFn, lists });
  };

  it("skips the closed months without the class and asks again for the ones that have it", async () => {
    at(NOW);
    const s = history();
    const { store } = memory();
    const first = await run(s, store, ["rapid"]);
    expect(s.calls).toEqual(["archives", "2026/11", "2026/10", "2026/09", "2026/08", "2026/07", "2026/06"]);
    expect(await run(s, store, ["rapid"])).toEqual(first);
    expect(s.calls).toEqual(["archives", "2026/11", "2026/08", "2026/06"]);
    // A review ordered later adds accuracies, which the report shows.
    s.months["2026/06"][0].accuracies = { white: 80, black: 70 };
    const reviewed = await run(s, store, ["rapid"]);
    expect(reviewed[0].sourceAccuracy).toEqual({ player: 80, opponent: 70 });
    expect(reviewed).toEqual(await run(s, undefined, ["rapid"]));
  });

  it("serves every filter and maximum from the same facts", async () => {
    at(NOW);
    const s = history();
    const { store } = memory();
    await run(s, store, ["rapid"]);
    const filters: (TimeClass[] | undefined)[] = [["blitz"], ["rapid"], ["blitz", "rapid"], ["daily"], ["bullet"], undefined, []];
    for (const classes of filters) for (const max of [1, 2, 3, 10]) expect(await run(s, store, classes, max)).toEqual(await run(s, undefined, classes, max));
    await run(s, store, undefined);
    expect(s.calls).toHaveLength(7); // Without a filter every month counts.
  });

  it("keeps nothing of the newest month, or of one that ended less than three days ago", async () => {
    const s = history();
    const { data, store } = memory();
    at(Date.UTC(2026, 10, 2));
    await run(s, store, ["rapid"]);
    expect(Object.keys((data.get("game-list-v1|chesscom|alice") as { months: object }).months).sort()).toEqual(["2026/06", "2026/07", "2026/08", "2026/09"]);
    s.months["2026/10"].push(game("late", "rapid"));
    s.months["2026/11"].push(game("new", "rapid"));
    expect((await run(s, store, ["rapid"])).map((g) => g.id)).toEqual(["chesscom:new", "chesscom:late", "chesscom:r6"]);
  });

  it("goes on after a dropped connection without asking again for what it knows", async () => {
    at(NOW);
    const s = history();
    const { store } = memory();
    s.drop = "2026/07";
    await expect(run(s, store, ["rapid"])).rejects.toThrow("Failed to fetch");
    s.drop = "";
    const games = await run(s, store, ["rapid"]);
    expect(s.calls).toEqual(["archives", "2026/11", "2026/08", "2026/07", "2026/06"]);
    expect(games).toEqual(await run(s, undefined, ["rapid"]));
  });

  it("starts again after 30 days, with the clock moved, or when a known month is no longer listed", async () => {
    const s = history();
    const { store } = memory();
    at(NOW);
    await run(s, store, ["rapid"]);
    for (const t of [NOW + CHESSCOM_LIFE + 1, NOW - HOUR]) {
      at(t);
      await run(s, { ...store, set: async () => {} }, ["rapid"]);
      expect(s.calls).toHaveLength(7);
    }
    at(NOW);
    delete s.months["2026/07"];
    await run(s, store, ["rapid"]);
    expect(s.calls).toHaveLength(6);
  });

  it("does not believe an empty month, and works with a store that fails", async () => {
    at(NOW);
    const s = history();
    const { store } = memory();
    const real = s.months["2026/07"];
    s.months["2026/07"] = [];
    await run(s, store, ["rapid"]);
    s.months["2026/07"] = [...real, game("r7", "rapid")];
    expect((await run(s, store, ["rapid"])).map((g) => g.id)).toEqual(["chesscom:r7", "chesscom:r6"]);
    expect(await run(s, broken, ["rapid"])).toEqual(await run(s, undefined, ["rapid"]));
  });
});

describe("Lichess lists", () => {
  interface Played { id: string; createdAt: number; lastMoveAt: number; speed: string; variant?: string; status?: string; name?: string }
  /** `byLastMove`: the search index, which sorts and limits by last move; otherwise the database. */
  function server(games: Played[]) {
    const s = { games, now: NOW, byLastMove: false, calls: [] as { since: number; sent: number }[] };
    const fetchFn: FetchFn = async (url) => {
      const q = new URL(url).searchParams;
      const since = Number(q.get("since") ?? 0);
      const perfs = q.get("perfType")?.split(",");
      const sort = s.byLastMove ? "lastMoveAt" : "createdAt";
      const sent = s.games
        .filter((g) => g.lastMoveAt <= s.now && g[sort] >= since && (!perfs || perfs.includes(g.speed)))
        .sort((a, b) => b[sort] - a[sort])
        .slice(0, Number(q.get("max")))
        .filter((g) => !since || g.createdAt >= since);
      s.calls.push({ since, sent: sent.length });
      return new Response(sent.map((g) => JSON.stringify({
        variant: "standard", status: "mate", winner: "white", pgn: `1. e4 {${g.id}}`, ...g,
        players: { white: { user: { name: "Alice" }, rating: 1500 }, black: { user: { name: g.name ?? "Bob" } } },
      }) + "\n").join(""));
    };
    return Object.assign(s, { fetchFn });
  }
  const run = (s: ReturnType<typeof server>, lists: GameListStore | undefined, max: number, timeClasses: TimeClass[] | undefined = ["blitz", "rapid"]) => {
    s.calls.length = 0;
    return fetchLichessGames("alice", { max, timeClasses, fetchFn: s.fetchFn, lists });
  };
  const played = (i: number, more: Partial<Played> = {}): Played => ({ id: `g${i}`, createdAt: NOW - i * 8 * HOUR, lastMoveAt: NOW - i * 8 * HOUR + 600_000, speed: "blitz", ...more });
  const many = (n: number, from = 1) => Array.from({ length: n }, (_, i) => played(i + from));

  it("asks only for the recent games and gives the full list", async () => {
    at(NOW);
    const s = server(many(40));
    const { store } = memory();
    const first = await run(s, store, 20);
    expect(s.calls).toEqual([{ since: 0, sent: 29 }]);
    expect(await run(s, store, 20)).toEqual(first);
    expect(s.calls).toHaveLength(1);
    expect(s.calls[0].sent).toBe(2);
    s.games.push(played(0, { lastMoveAt: NOW }));
    const games = await run(s, store, 20);
    expect(s.calls[0].sent).toBe(3);
    expect(games[0].id).toBe("lichess:g0");
    expect(games).toEqual(await run(s, undefined, 20));
  });

  it("sees a game that was being played during the first download", async () => {
    at(NOW);
    const s = server([...many(40), played(1.5, { lastMoveAt: NOW + HOUR, speed: "rapid" })]);
    const { store } = memory();
    await run(s, store, 20);
    s.now += 2 * HOUR;
    const games = await run(s, store, 20);
    expect(games.map((g) => g.id)).toContain("lichess:g1.5");
    expect(games).toEqual(await run(s, undefined, 20));
  });

  it("fetches everything for classes whose games can last for days, and without a filter", async () => {
    at(NOW);
    const s = server(many(40).map((g, i) => (i % 2 ? g : { ...g, speed: "correspondence" })));
    const { data, store } = memory();
    for (const classes of [["daily"], ["blitz", "daily"], ["classical"], []] as TimeClass[][]) {
      for (let i = 0; i < 2; i++) {
        await run(s, store, 5, classes);
        expect(s.calls.map((c) => c.since)).toEqual([0]);
      }
    }
    expect(data.size).toBe(0);
  });

  it("keeps filters apart and fetches everything when more games are asked for than stored", async () => {
    at(NOW);
    const s = server(many(80).map((g, i) => (i % 3 ? g : { ...g, speed: "rapid" })));
    const { store } = memory();
    await run(s, store, 10);
    for (const [max, classes] of [[30, ["blitz", "rapid"]], [8, ["rapid"]], [8, ["blitz"]], [20, ["rapid", "blitz"]], [60, ["rapid"]]] as [number, TimeClass[]][]) {
      expect(await run(s, store, max, classes)).toEqual(await run(s, undefined, max, classes));
    }
    await run(s, store, 30);
    expect(s.calls[0].since).toBeGreaterThan(0);
  });

  it("fetches everything when a stored game comes back changed or is gone, and after a day", async () => {
    at(NOW);
    const s = server(many(40));
    const { store } = memory();
    const full = async () => {
      const games = await run(s, store, 20);
      expect(s.calls.at(-1)!.since).toBe(0);
      expect(games).toEqual(await run(s, undefined, 20));
    };
    await full();
    s.games[0].name = "Ghost";
    await full();
    s.games.shift();
    await full();
    at(NOW + LICHESS_LIFE + 1);
    await full();
  });

  it("keeps the earlier list when the connection drops, with the error as it was", async () => {
    at(NOW);
    const s = server(many(40));
    const { store } = memory();
    const first = await run(s, store, 20);
    const cut: FetchFn = async () => new Response(new ReadableStream({ start: (c) => (c.enqueue(new TextEncoder().encode('{"id":')), c.error(new TypeError("network error"))) }));
    await expect(fetchLichessGames("alice", { max: 20, timeClasses: ["blitz", "rapid"], fetchFn: cut, lists: store })).rejects.toThrow("network error");
    expect(await run(s, store, 20)).toEqual(first);
    expect(s.calls[0].sent).toBe(2);
    await expect(fetchLichessGames("alice", { max: 20, timeClasses: ["blitz", "rapid"], fetchFn: async () => json({}, 429), lists: store })).rejects.toMatchObject({ code: "rate_limited" });
    expect(await run(s, broken, 20)).toEqual(first);
  });

  it("equals the full answer over random histories, sorted either way by the server", async () => {
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const filters: TimeClass[][] = [["blitz"], ["rapid"], ["blitz", "rapid"], ["bullet", "blitz", "rapid"]];
    let partial = 0;
    for (let round = 0; round < 60; round++) {
      // Overlapping games (simultaneous displays), variants, games without moves, and bursts of play.
      const dense = random() < 0.3;
      let t = NOW + 3 * 24 * HOUR;
      const games = Array.from({ length: 150 }, (_, i): Played => {
        t -= Math.ceil(random() * (random() < 0.5 ? 0.3 : 12) * HOUR) + (dense ? 0 : 6 * HOUR);
        return {
          id: `r${i}`, createdAt: t, lastMoveAt: t + Math.ceil(random() * 6 * HOUR), speed: ["bullet", "blitz", "rapid"][Math.floor(random() * 3)],
          ...(random() < 0.05 && { variant: "fromPosition" }), ...(random() < 0.05 && { status: "noStart" }),
        };
      });
      const s = server(games);
      const { store } = memory();
      for (let step = 0; step < 6; step++) {
        s.now = NOW + step * 11 * HOUR;
        at(s.now);
        s.byLastMove = random() < 0.5;
        const classes = filters[Math.floor(random() * filters.length)];
        const max = [5, 10, 25][Math.floor(random() * 3)];
        const games = await run(s, store, max, classes);
        if (s.calls.length === 1 && s.calls[0].since) partial++;
        expect(games).toEqual(await run(s, undefined, max, classes));
      }
    }
    expect(partial).toBeGreaterThan(20);
  });
});

describe("game lists in IndexedDB", () => {
  const entry = (expires: number) => ({ expires, rows: [] });

  it("keeps eight per source, drops the expired ones and leaves the other values alone", async () => {
    vi.stubGlobal("indexedDB", new IDBFactory());
    vi.stubGlobal("IDBKeyRange", IDBKeyRange);
    const cache = (await IdbCache.open())!;
    await cache.setMeta("folio", "study");
    await cache.gameLists.set("game-list-v1|chesscom|x", entry(Date.now() + 1e6));
    await cache.gameLists.set("game-list-v1|lichess|gone|blitz", entry(Date.now() - 1));
    for (let i = 0; i < 10; i++) await cache.gameLists.set(`game-list-v1|lichess|u${i}|blitz`, entry(Date.now() + 1e6 + i));
    const has = async (k: string) => !!(await cache.getMeta(k));
    expect(await has("folio")).toBe(true);
    expect(await has("game-list-v1|chesscom|x")).toBe(true);
    expect(await has("game-list-v1|lichess|gone|blitz")).toBe(false);
    expect(await Promise.all(Array.from({ length: 10 }, (_, i) => has(`game-list-v1|lichess|u${i}|blitz`)))).toEqual([false, false, ...Array(8).fill(true)]);
    await cache.close();
  });

  it("is used by the analysis and works the same without storage", async () => {
    at(NOW);
    vi.stubGlobal("indexedDB", new IDBFactory());
    vi.stubGlobal("IDBKeyRange", IDBKeyRange);
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      calls.push(url);
      if (url.endsWith("/archives")) return json({ archives: ["https://a/2026/08", "https://a/2026/09", "https://a/2026/11"] });
      return json({ games: [{ url, uuid: url, pgn: "1. e4", time_class: url.endsWith("08") ? "rapid" : "blitz", rules: "chess", white: { username: "alice", result: "win" }, black: { username: "b", result: "resigned" } }] });
    });
    const input = { source: { kind: "chesscom" as const, username: "alice" }, max: 5, timeClasses: ["rapid" as const] };
    const first = await fetchGames(input);
    expect(first).toHaveLength(1);
    expect(calls).toHaveLength(4);
    expect(await fetchGames(input)).toEqual(first);
    expect(calls.slice(4).map((u) => u.slice(-7))).toEqual(["rchives", "2026/11", "2026/08"]);
    vi.stubGlobal("indexedDB", undefined);
    expect(await fetchGames(input)).toEqual(first);
    expect(calls).toHaveLength(11);
  });
});
