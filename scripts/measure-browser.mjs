// Hito 0 in a real browser: runs /lab against a username with an empty cache
// and prints the timings the page reports.
// Usage: node scripts/measure-browser.mjs <chesscom-user> [games] [baseUrl]
// Or after npm run build: node scripts/measure-browser.mjs --single game.pgn
import { chromium } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { resolve, sep } from "node:path";

const [user, games = "100", base = "http://localhost:4173"] = process.argv.slice(2);
// HEADED=1 uses the real GPU for Maia-3 (headless Chromium only has a software WebGPU adapter).
const browser = await chromium.launch({ headless: !process.env.HEADED, args: ["--enable-unsafe-webgpu"] });
const page = await (await browser.newContext()).newPage();
page.on("pageerror", (e) => console.error("pageerror", e.message));
try {
  if (user === "--single") await measureSingle();
  else await measureStudy();
} finally {
  await browser.close();
}

async function measureSingle() {
  // Cold browser context, local export only. Include worker and model startup
  // and the time it takes to save and display the result.
  const root = resolve("out");
  await page.context().route("**/*", (route) => {
    const { host, pathname } = new URL(route.request().url());
    const file = resolve(root, pathname === "/" ? "index.html" : decodeURIComponent(pathname.slice(1)));
    if (host !== "cerno.test" || !file.startsWith(root + sep) || !existsSync(file)) return route.abort();
    return route.fulfill({ path: file, contentType: file.endsWith(".mjs") ? "text/javascript" : undefined });
  });
  await page.goto("https://cerno.test/#/single");
  await page.locator(".sg-picker .cover-paste").click();
  await page.locator("#sg-pgn").fill(readFileSync(games, "utf8"));
  const start = Date.now();
  await page.locator("[data-paste] .btn").click();
  await page.locator(".sg-summary, .formerr").first().waitFor({ timeout: 120_000 });
  const elapsedMs = Date.now() - start;
  if (await page.locator(".formerr").count()) throw new Error(await page.locator(".formerr").innerText());
  await page.reload();
  await page.locator(".sg-summary").waitFor();
  const stats = await page.evaluate(() => ({
    hardwareConcurrency: navigator.hardwareConcurrency,
    plies: window.CERNO_SINGLE.plies.length,
    populationEstimates: window.CERNO_SINGLE.plies.filter((p) => p.error?.peer).length,
    ladders: Object.keys(window.CERNO_SINGLE.ladder?.positions ?? {}).length,
  }));
  console.log({ ...stats, elapsedMs });
}

async function measureStudy() {
  await page.goto(`${base}/lab`);
  console.log("hardwareConcurrency", await page.evaluate(() => navigator.hardwareConcurrency));
  await page.getByLabel("Usuario").fill(user);
  await page.getByLabel("Partidas").fill(games);
  await page.getByRole("button", { name: "Analizar" }).click();
  const t0 = Date.now();
  const timer = setInterval(async () => console.error(Math.round((Date.now() - t0) / 1000) + "s", await page.getByTestId("progress").textContent()), 30000);
  await page.getByTestId("timings").waitFor({ timeout: 30 * 60 * 1000 });
  clearInterval(timer);
  console.log(await page.getByTestId("timings").textContent());
}
