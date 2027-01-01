// After npm run build: node scripts/mobile-smoke.mjs [--long] [--metal]. All requests stay local.
// These browser contexts exercise the real exported workers, not an OS memory limit.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import { chromium, devices, webkit } from "@playwright/test";

const root = resolve("out");
const pgn = `[Event "Offline"]
[Site "Local"]
[White "Alice"]
[Black "Bob"]
[WhiteElo "1450"]
[BlackElo "1550"]
[TimeControl "180+2"]
[Date "2026.01.01"]
[Result "0-1"]

1. h3 d5 2. Nc3 Nf6 3. Nxd5 h6 4. e4 0-1`;

// A varied local sample long enough to recycle the engines several times, without
// downloading anyone's games or changing the production search budgets.
function sample(count) {
  if (count === 1) return pgn;
  const lines = [..."abcde"].flatMap(letter => readFileSync(`data/openings/${letter}.tsv`, "utf8")
    .split("\n").map(row => row.split("\t")[2]).filter(line => line?.includes("10. ")));
  const games = Array.from({ length: count - 1 }, (_, i) =>
    pgn.slice(0, pgn.indexOf("\n\n")) + "\n\n" + lines[Math.floor(i * lines.length / count)] + " 0-1");
  return [pgn, ...games].join("\n\n");
}

async function smoke(name, engine, device, memory, fault, count = 1) {
  const metal = process.argv.includes("--metal") && engine === chromium;
  const browser = await engine.launch(metal ? { channel: "chromium", args: ["--enable-unsafe-webgpu", "--use-angle=metal", "--enable-gpu"] } : {});
  const errors = [];
  try {
    const context = await browser.newContext({ ...devices[device] });
    await context.route("**/*", (route) => {
      const { host, pathname } = new URL(route.request().url());
      if (host === "lichess.org" && pathname === "/api/games/user/Alice") {
        return route.fulfill({ headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify({
          id: "local1", variant: "standard", speed: "blitz", status: "resign", winner: "black", pgn,
          players: { white: { user: { name: "Alice" }, rating: 1450 }, black: { user: { name: "Bob" }, rating: 1550 } },
        }) });
      }
      const file = resolve(root, pathname === "/" ? "index.html" : decodeURIComponent(pathname.slice(1)));
      if (host !== "cerno.test" || !file.startsWith(root + sep) || !existsSync(file)) return route.abort();
      if (fault === "model" && pathname.startsWith("/models/")) return route.fulfill({ status: 404 });
      if (fault === "worker" && pathname.endsWith("-relaxed.js")) {
        return route.fulfill({ contentType: "text/javascript", body: 'throw new Error("worker startup fault")' });
      }
      if (fault === "pass2" && pathname.endsWith("-relaxed.js")) {
        const trap = 'self.addEventListener("message", e => { if (e.data === "go nodes 500000") { e.stopImmediatePropagation(); throw new Error("deep search fault"); } });';
        return route.fulfill({ contentType: "text/javascript", body: trap + "\n" + readFileSync(file, "utf8") });
      }
      return route.fulfill({ path: file, contentType: file.endsWith(".mjs") ? "text/javascript" : undefined });
    });
    await context.addInitScript(({ memory }) => {
      Object.defineProperty(navigator, "hardwareConcurrency", { value: 8 });
      Object.defineProperty(navigator, "deviceMemory", { value: memory });
      const active = new Set();
      const stats = window.lifecycle = { peak: 0, overlap: false, models: 0, active: 0, builds: [] };
      window.Worker = class extends Worker {
        constructor(url, options) {
          super(url, options);
          this.engine = url.includes("/engine/");
          this.maia = url.includes("/maia-worker");
          if (this.maia) stats.models++;
          if (this.engine) stats.builds.push(url);
          active.add(this);
          stats.active = active.size;
          const engines = [...active].filter(w => w.engine).length;
          stats.peak = Math.max(stats.peak, engines);
          if (engines && [...active].some(w => w.maia)) stats.overlap = true;
        }
        terminate() {
          active.delete(this);
          stats.active = active.size;
          super.terminate();
        }
      };
    }, { memory });
    const page = await context.newPage();
    page.on("pageerror", e => errors.push(e.message));
    page.on("crash", () => errors.push("page crash"));
    await page.goto("https://cerno.test/");
    await page.locator("#coverForm").waitFor();
    const mobile = !!device;
    const restricted = device === "iPhone 15 Pro" || memory <= 4;
    assert.equal(await page.locator("#cn .pick-v").innerText(), restricted ? "25" : mobile ? "50" : "100");
    if (fault === "pass2") await page.locator('[data-src="lichess"]').click();
    else await page.locator(".cover-paste").click();
    await page.locator("#cu").fill("Alice");
    if (fault !== "pass2") await page.locator("#pgn").fill(sample(count));
    await page.locator("#coverForm [type=submit]").click();
    await page.waitForFunction(() => ["done", "cancelled", "error", "crashed"].includes(window.CernoApp.live.status), null, { timeout: count === 1 ? 120_000 : 600_000 });
    const result = await page.evaluate(() => ({
      status: window.CernoApp.live.status, error: window.CernoApp.live.error, mark: sessionStorage.getItem("cerno.run"),
      stats: window.lifecycle, timings: window.__cernoRun?.timings,
    }));
    console.log(name, JSON.stringify(result));
    assert.equal(result.status, "done", result.error);
    assert.equal(result.mark, null);
    assert.equal(result.stats.active, 0);
    assert.equal(result.timings.games, count);
    if (count > 1) assert.ok(result.stats.builds.length > result.stats.peak * 2);
    assert.ok(result.timings.nodes > 0);
    if (mobile) {
      assert.equal(result.stats.overlap, false);
      assert.ok(result.stats.peak <= (restricted ? 1 : 2));
    }
    if (restricted) assert.equal(result.stats.models, 0);
    if (metal && !restricted && !fault) assert.equal(result.timings.maia.backend, "webgpu");
    if (!mobile) assert.equal(result.stats.overlap, true);
    if (fault === "worker" || fault === "pass2") {
      assert.ok(result.stats.builds.some(b => b.endsWith("-single.js")));
      assert.equal(result.timings.engineRecovered, true);
    }
    if (fault === "pass2") {
      // Simulate the session mark left by a discarded page without triggering pagehide.
      // The next load consumes it exactly once. A resume refetches the same offline game.
      await page.addInitScript(() => {
        if (sessionStorage.getItem("tested")) return;
        sessionStorage.setItem("tested", "1");
        sessionStorage.setItem("cerno.run", JSON.stringify({
          startedAt: Date.now() - 15000, stage: "stockfish", hidden: true,
          input: { user: "Alice", src: "lichess", n: 50, load: "full", timeClasses: ["blitz"] },
        }));
      });
    }
    await page.reload();
    await page.waitForFunction(() => window.CernoApp && window.CERNO_DATA);
    const saved = await page.evaluate(() => ({
      games: window.CERNO_DATA.games.length, errors: window.CERNO_DATA.errors.length,
      level: !!window.CERNO_DATA.level, profile: !!window.CERNO_DATA.profile, curves: Object.keys(window.CERNO_ELO.positions).length,
    }));
    console.log(name, "saved", saved);
    assert.equal(saved.games, count);
    assert.ok(saved.errors > 0);
    assert.equal(saved.level, !restricted && !fault);
    if (metal && count >= 30) assert.equal(saved.profile, true);
    if (saved.level) assert.ok(saved.curves > 0);
    else assert.equal(saved.curves, 0);
    if (fault === "pass2") {
      await page.locator("[data-resume]").click();
      await page.waitForFunction(() => window.CernoApp.live.status !== "running");
      const resumed = await page.evaluate(() => ({
        status: window.CernoApp.live.status, mark: sessionStorage.getItem("cerno.run"),
        stats: window.lifecycle, timings: window.__cernoRun?.timings,
      }));
      console.log("resumed", JSON.stringify(resumed));
      assert.equal(resumed.status, "done");
      assert.equal(resumed.mark, null);
      assert.equal(resumed.timings.workers, 1);
      assert.equal(resumed.timings.cachedGames, 1);
      assert.equal(resumed.timings.nodes, 0);
      assert.equal(resumed.stats.peak, 0);
      assert.equal(resumed.stats.models, 0);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

if (process.argv.includes("--long")) {
  await Promise.all([
    smoke("iOS 25", webkit, "iPhone 15 Pro", undefined, undefined, 25),
    smoke("Android 50", chromium, "Pixel 7", 8, undefined, 50),
  ]);
} else {
  await smoke("iOS", webkit, "iPhone 15 Pro");
  await smoke("Android", chromium, "Pixel 7", 8);
  await smoke("Android low RAM", chromium, "Pixel 7", 4);
  await smoke("Android worker failure", chromium, "Pixel 7", 8, "worker");
  await smoke("Android pass 2 failure", chromium, "Pixel 7", 8, "pass2");
  await smoke("Android model missing", chromium, "Pixel 7", 8, "model");
  await smoke("Desktop", chromium, undefined, 8);
}
