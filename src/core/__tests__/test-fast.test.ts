import fs from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

/** `npm run test:fast` leaves out the files that start the real engine, and no others. */
it("test:fast skips exactly the test files that run Stockfish", () => {
  const withEngine = (fs.readdirSync("src", { recursive: true }) as string[])
    .map((f) => path.posix.join("src", f.split(path.sep).join("/")))
    .filter((f) => f.endsWith(".test.ts") && /import .*\/scripts\/node-engine"/.test(fs.readFileSync(f, "utf8")));
  const script: string = JSON.parse(fs.readFileSync("package.json", "utf8")).scripts["test:fast"];
  const skipped = [...script.matchAll(/--exclude (\S+)/g)].map((m) => m[1]);
  expect(withEngine.length).toBeGreaterThan(0);
  expect(skipped.sort()).toEqual(withEngine.sort());
});
