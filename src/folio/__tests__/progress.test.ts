import { describe, expect, it } from "vitest";
import { StageBoard } from "../progress";

describe("stages of a run", () => {
  it("does not count omitted Maia work toward progress before a Stockfish-only run", () => {
    const board = new StageBoard();
    board.skipWaiting("model", "maia", "cand", "ladder");
    expect(board.fraction()).toBe(0);
    board.set("pass1", "done");
    expect(board.fraction()).toBeCloseTo(0.37);
    board.set("pass2", "done");
    board.set("book", "done");
    expect(board.fraction()).toBe(1);
  });
  it("ends an overlapping stage only when it says so: its total is an estimate", () => {
    const b = new StageBoard();
    b.apply({ phase: "pass2", done: 10, total: 10, complete: false, cachedGames: 0 });
    expect(b.stages.pass2.state).toBe("run");
    b.apply({ phase: "pass2", done: 12, total: 12, complete: true, cachedGames: 0 });
    expect(b.stages.pass2.state).toBe("done");
  });

  it("keeps several stages running at once", () => {
    const b = new StageBoard();
    b.apply({ phase: "pass1", done: 5, total: 10, complete: false, cachedGames: 0 });
    b.apply({ phase: "peers-maia", done: 1, total: 10 });
    b.apply({ phase: "pass2", done: 1, total: 10, complete: false, cachedGames: 0 });
    expect(b.running()).toBe("pass1+pass2+maia");
  });

  it("never goes back when an estimated total grows, and ends at 1", () => {
    const b = new StageBoard();
    b.apply({ phase: "peers-candidates", done: 50, total: 100, complete: false });
    const before = b.fraction("webgpu");
    b.apply({ phase: "peers-candidates", done: 51, total: 400, complete: false });
    expect(b.fraction("webgpu")).toBe(before);
    b.skipWaiting("model", "pass1", "pass2", "maia", "ladder");
    b.set("cand", "done");
    b.set("book", "done");
    expect(b.fraction("webgpu")).toBeCloseTo(1, 9);
    expect(new StageBoard().fraction("wasm")).toBe(0);
  });
});
