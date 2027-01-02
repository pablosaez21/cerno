import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterAll, describe, expect, it } from "vitest";
import { cacheDir, engineCacheFile, maiaCache } from "../../../scripts/library/cache-files";
import { JsonlCache } from "../../../scripts/library/jsonl-cache";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "cerno-cache-"));
afterAll(() => fs.rmSync(root, { recursive: true }));

describe("library cache files", () => {
  it("live outside the temporary directories unless told otherwise", () => {
    expect(cacheDir({})).toBe(path.join(os.homedir(), ".cache", "cerno", "library"));
    expect(cacheDir({ CERNO_LIBRARY_CACHE: "/x" })).toBe("/x");
  });
  it("keep the results of each engine version and model apart", () => {
    expect(engineCacheFile("id name Stockfish 19\nuciok\n", "/c")).not.toBe(engineCacheFile("id name Stockfish 20\nuciok\n", "/c"));
    expect(() => engineCacheFile("uciok\n", "/c")).toThrow();
    expect(maiaCache("a/maia3-5m.onnx", "/c")).not.toBe(maiaCache("a/maia3-23m.onnx", "/c"));
  });
});

describe("JsonlCache", () => {
  it("keeps the lines of two processes that write the same file, and reads the old caches", () => {
    const shared = path.join(root, "shared.jsonl"), old = path.join(root, "old.jsonl");
    new JsonlCache<number>(old).set("old", 1);
    const a = new JsonlCache<number>(shared, [old]), b = new JsonlCache<number>(shared);
    expect(a.get("old")).toBe(1);
    a.set("a", 2);
    b.set("b", 3);
    a.set("c", 4);
    const again = new JsonlCache<number>(shared);
    expect(["a", "b", "c", "old"].map((k) => again.get(k))).toEqual([2, 3, 4, undefined]);
  });
  it("loses nothing when several processes write at once", async () => {
    const file = path.join(root, "busy.jsonl"), script = path.resolve("scripts/library/jsonl-cache.ts");
    const write = (who: number) => `import(${JSON.stringify(script)}).then(({ JsonlCache }) => {
      const c = new JsonlCache(${JSON.stringify(file)});
      for (let i = 0; i < 2000; i++) c.set("${who}-" + i, "ñ".repeat(200 + (i % 700)));
    })`;
    await Promise.all([0, 1, 2].map((who) => promisify(execFile)(process.execPath, ["--import", "tsx", "-e", write(who)])));
    const c = new JsonlCache<string>(file);
    for (const who of [0, 1, 2]) for (let i = 0; i < 2000; i++) expect(c.get(`${who}-${i}`)).toBe("ñ".repeat(200 + (i % 700)));
  });
  it("loses only the line a crash cut short", () => {
    const file = path.join(root, "torn.jsonl");
    fs.writeFileSync(file, '["a",1]\n["b",');
    const c = new JsonlCache<number>(file);
    c.set("c", 3);
    const again = new JsonlCache<number>(file);
    expect([again.get("a"), again.get("b"), again.get("c")]).toEqual([1, undefined, 3]);
  });
});
