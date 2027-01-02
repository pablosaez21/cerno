import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnalyzedGame } from "@/core/analyze";
import { parseGameMoves } from "@/core/game";
import { finishDecision } from "@/core/peers";
import type { PeerInput } from "@/core/report";
import type { GameRecord, PositionEval } from "@/core/types";
import { ANSWER_MS, LiveFindings, START_MS } from "../live-findings";
import { buildStudy } from "../study";

const NOW = 1_800_000_000_000;

// Synthetic games: White hangs a knight on ply 5 (same shape as folio-data.test.ts).
function game(id: string, moves: string): AnalyzedGame {
  const record: GameRecord = {
    id, source: "chesscom", url: `https://example.test/${id}`, pgn: `[White "alice"]\n[Black "bob"]\n[Result "0-1"]\n\n${moves} 0-1`,
    white: { name: "alice", rating: 1450 }, black: { name: "bob", rating: 1460 }, playerColor: "white", result: "loss", termination: "resignation", timeClass: "blitz",
    timeControl: { base: 180, increment: 2 }, endTime: 1_700_000_000_000,
  };
  const parsed = parseGameMoves(record);
  const ev = (cp: number, pv: string[] = []): PositionEval => ({ lines: [{ score: { cp }, pv, depth: 10 }], score: { cp }, nodes: 1 });
  return {
    game: record, parsed, evals: [parsed.startFen, ...parsed.plies].map((_, i) => (i < 5 ? ev(0, ["a2a3"]) : ev(-250))),
    deep: { 5: { before: { lines: [{ score: { cp: 0 }, pv: ["d2d4"], depth: 18 }, { score: { cp: -20 }, pv: ["a2a3"], depth: 18 }], score: { cp: 0 }, nodes: 1 }, after: ev(-250, ["d8d5", "e2e4"]) } },
  };
}
const games = [
  game("C", "1. h3 d5 2. Nc3 Nf6 3. Nxd5 Qxd5 4. e4 Qd8"),
  game("D", "1. a3 d5 2. Nc3 c6 3. Nxd5 cxd5 4. e4 dxe4"),
  game("E", "1. b3 d5 2. Nc3 e6 3. Nxd5 exd5 4. e4 dxe4"),
  game("F", "1. g3 d5 2. Nc3 Nc6 3. Nxd5 Qxd5 4. e4 Qd8"),
];
// More than one message's worth, in an order that matters to the sums.
const peers: PeerInput = {
  model: "maia3-5m", mode: "full",
  decisions: Array.from({ length: 2500 }, (_, i) => {
    const g = games[i % 4], p = g.parsed.plies[4], good = 0.3 + (i % 97) / 200;
    return finishDecision({
      gameId: g.game.id, ply: 5, mover: i % 3 ? "player" : "opponent", color: p.color, moveNumber: p.moveNumber, phase: "opening", inScope: true, elo: 1810, eloOpp: 1820,
      fen: p.fenBefore, played: p.uci, engineBest: "d2d4", moves: ["d2d4", p.uci], inSet: [true, true],
      p: Array.from({ length: 5 }, (_, k) => [good + k / 100, 0.95 - good - k / 100]), mass: Array(5).fill(0.95), win: [50, 28], winPosition: 50,
    });
  }),
};

// Only the Worker boundary is simulated (copies both ways, asynchronous): the code inside is findings-worker.ts.
type Mode = "ok" | "missing" | "throws" | "silent";
let mode: Mode;
let workers: BoundaryWorker[];
class BoundaryWorker {
  onmessage?: (e: { data: unknown }) => void;
  onmessageerror?: () => void;
  onerror?: () => void;
  terminated = false;
  sent: { type: string }[] = [];
  readonly inbox: Promise<(e: { data: unknown }) => void>;
  constructor() {
    workers.push(this);
    const reply = (data: unknown) => {
      const copy = structuredClone(data);
      setImmediate(() => !this.terminated && this.onmessage?.({ data: copy }));
    };
    this.inbox = (async () => {
      if (mode === "missing") {
        setImmediate(() => this.onerror?.());
        return () => {};
      }
      const scope = { postMessage: reply } as { postMessage: typeof reply; onmessage?: (e: { data: unknown }) => void };
      vi.stubGlobal("self", scope);
      vi.resetModules();
      await import("../findings-worker");
      return scope.onmessage!;
    })();
  }
  postMessage(m: { type: string }) {
    this.sent.push(m);
    const data = structuredClone(m);
    void this.inbox.then((handle) => {
      if (this.terminated) return;
      if (data.type === "study" && mode === "silent") return;
      if (data.type === "study" && mode === "throws") return this.onerror?.();
      handle({ data });
    });
  }
  terminate() { this.terminated = true; }
}
const count = (w: BoundaryWorker, type: string) => w.sent.filter((m) => m.type === type).length;

beforeEach(() => {
  mode = "ok";
  workers = [];
  vi.stubGlobal("Worker", BoundaryWorker);
  vi.spyOn(Date, "now").mockReturnValue(NOW);
});
afterEach(async () => {
  vi.useRealTimers();
  await Promise.all(workers.map((w) => w.inbox)); // Each loads its code with its own globals.
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const live = () => new LiveFindings("alice", () => {});
const signal = () => new AbortController().signal;

describe("the finished study", () => {
  for (const [name, p] of [["with Maia-3", peers], ["without", undefined]] as const) {
    const expected = () => JSON.stringify(buildStudy(games, "alice", p));

    it(`is the same from the worker as on the page's thread, ${name}`, async () => {
      const f = live();
      // Finished in another order, with a game the study leaves out and another copy of one it has; the last one never sent.
      for (const g of [games[2], game("X", "1. e4 e5"), { ...games[1], evals: [] }, games[0]]) f.add(g);
      const data = await f.study(games, p, signal());
      expect(JSON.stringify(data)).toBe(expected());
      expect(data.games).toHaveLength(4);
      // Only what the worker lacked was copied again: D's real object and F.
      expect(count(workers[0], "game")).toBe(4 + 2);
      expect(workers).toHaveLength(1);
      expect(workers[0].terminated).toBe(true);
    });

    it(`starts a worker again after stop(), as small devices do, ${name}`, async () => {
      const f = live();
      games.forEach((g) => f.add(g));
      f.stop();
      expect(workers[0].terminated).toBe(true);
      expect(JSON.stringify(await f.study(games, p, signal()))).toBe(expected());
      expect(workers).toHaveLength(2);
      expect(count(workers[1], "game")).toBe(4);
      expect(workers[1].terminated).toBe(true);
    });

    for (const broken of ["missing", "throws"] as const) {
      it(`is built on the page's thread if the worker is ${broken}, ${name}`, async () => {
        mode = broken;
        const f = live();
        games.forEach((g) => f.add(g));
        expect(JSON.stringify(await f.study(games, p, signal()))).toBe(expected());
        expect(workers.every((w) => w.terminated)).toBe(true);
      });
    }
  }

  it("is built on the page's thread where workers cannot be created", async () => {
    vi.stubGlobal("Worker", class { constructor() { throw new Error("blocked"); } });
    expect(JSON.stringify(await live().study(games, peers, signal()))).toBe(JSON.stringify(buildStudy(games, "alice", peers)));
  });

  it("does not wait forever for a worker that never loads or never answers", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const expected = JSON.stringify(buildStudy(games, "alice", undefined));
    mode = "silent";
    const f = live();
    const study = f.study(games, undefined, signal());
    await vi.waitFor(() => expect(count(workers[0], "study")).toBe(1));
    vi.advanceTimersByTime(ANSWER_MS);
    expect(JSON.stringify(await study)).toBe(expected);

    vi.stubGlobal("Worker", class { postMessage() {} terminate() {} });
    const stalled = live().study(games, undefined, signal());
    vi.advanceTimersByTime(START_MS);
    expect(JSON.stringify(await stalled)).toBe(expected);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives no study once cancelled, and ends the worker", async () => {
    mode = "silent";
    const ctl = new AbortController();
    const study = live().study(games, peers, ctl.signal);
    await vi.waitFor(() => expect(count(workers[0], "study")).toBe(1));
    ctl.abort();
    await expect(study).rejects.toMatchObject({ name: "AbortError" });
    expect(workers[0].terminated).toBe(true);

    const late = live();
    await expect(late.study(games, peers, ctl.signal)).rejects.toMatchObject({ name: "AbortError" });
    late.stop();
  });
});
