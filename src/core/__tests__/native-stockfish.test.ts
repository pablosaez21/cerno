import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { nativeStockfish } from "../../../scripts/library/native-stockfish";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "cerno-stockfish-"));
afterAll(() => fs.rmSync(root, { recursive: true }));
const bin = (dir: string) => {
  const d = path.join(root, dir);
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, "stockfish"), "", { mode: 0o755 });
  return d;
};

describe("nativeStockfish", () => {
  const npm = bin("repo/node_modules/.bin"), native = bin("native");

  it("skips the npm WASM build that npx puts first in PATH", () => {
    expect(nativeStockfish({ PATH: [npm, native].join(path.delimiter) })).toBe(path.join(native, "stockfish"));
  });
  it("fails, instead of running the WASM build, when there is no native one", () => {
    expect(() => nativeStockfish({ PATH: npm })).toThrow(/Native Stockfish not found/);
  });
  it("obeys STOCKFISH", () => {
    expect(nativeStockfish({ PATH: native, STOCKFISH: "/x/sf" })).toBe("/x/sf");
  });
});
