// When the one-game form downloads Maia ahead, and when it must not. Only the network is simulated.
import { afterEach, describe, expect, it, vi } from "vitest";
import { SCORESHEET } from "@/core/__tests__/fixtures/single";
import { prefetching, stopPrefetch } from "@/core/maia-files";
import { gamesToReview, prepareReview } from "../single";

const DESKTOP = { userAgent: "Macintosh", deviceMemory: 8 };
/** Downloads that never end: `prefetching()` tells whether one is under way. */
function page(nav: object, games?: string) {
  const asked: string[] = [];
  vi.stubGlobal("navigator", nav);
  vi.stubGlobal("caches", undefined);
  vi.stubGlobal("fetch", (url: string) => {
    if (!String(url).startsWith("https://lichess.org/")) {
      asked.push(url);
      return new Promise(() => {});
    }
    return games === undefined ? Promise.reject(new TypeError("offline")) : Promise.resolve(new Response(games));
  });
  return asked;
}
const game = (speed: string) => JSON.stringify({
  id: "local123", variant: "standard", speed, status: "resign", winner: "black", createdAt: 1, lastMoveAt: 2, pgn: SCORESHEET, moves: "h3 d5",
  players: { white: { user: { name: "Alice" }, rating: 1450 }, black: { user: { name: "Bob" }, rating: 1550 } },
});
afterEach(() => {
  stopPrefetch();
  vi.unstubAllGlobals();
});

describe("downloading Maia while the person chooses a game", () => {
  it("asks for the model and its runtime at once", async () => {
    const asked = page(DESKTOP);
    prepareReview();
    await vi.waitFor(() => expect(asked).toEqual(expect.arrayContaining(["/models/maia3-5m.onnx", "/ort/ort-wasm-simd-threaded.asyncify.wasm"])));
  });

  it.each([
    ["data saver", { ...DESKTOP, connection: { saveData: true, effectiveType: "4g" } }],
    ["2g", { ...DESKTOP, connection: { effectiveType: "2g" } }],
    ["slow 2g", { ...DESKTOP, connection: { effectiveType: "slow-2g" } }],
    ["a device without Maia", { userAgent: "iPhone" }],
    ["a phone with little memory", { userAgent: "Android", deviceMemory: 4 }],
  ])("does not with %s", (_, nav) => {
    const asked = page(nav);
    prepareReview();
    prepareReview(SCORESHEET);
    expect(prefetching()).toBe(false);
    expect(asked).toEqual([]);
  });

  it("only for a pasted game that would use Maia", () => {
    page({ ...DESKTOP, connection: { effectiveType: "4g" } });
    for (const text of ["", "1. e4 e5", "hello", SCORESHEET.replace("180+2", "900+10"), "https://www.chess.com/game/live/1", "https://lichess.org/abc"]) {
      prepareReview(text);
      expect(prefetching(), text).toBe(false);
    }
    for (const text of [SCORESHEET, "https://lichess.org/abcd1234"]) {
      prepareReview(text);
      expect(prefetching(), text).toBe(true);
      stopPrefetch();
    }
  });

  it("starts with the search and stops when no game found would use it", async () => {
    for (const [answer, blocked, after] of [[game("blitz"), false, true], [game("rapid"), false, false], ["", false, false], [undefined, false, false], [game("blitz"), true, false]] as const) {
      page(DESKTOP, answer);
      const search = gamesToReview(blocked, "lichess", "Bob");
      expect(prefetching()).toBe(!blocked);
      await search.catch(() => {});
      expect(prefetching()).toBe(after);
      stopPrefetch();
    }
  });
});
