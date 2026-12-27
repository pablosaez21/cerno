// After npm run build, run node scripts/check-cover.mjs. Serve every asset from the
// static export in memory through Playwright, with no server or external requests.
import { statSync } from "node:fs";
import { join } from "node:path";
import { chromium, expect, webkit } from "@playwright/test";

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    for (const width of [320, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, locale: "es-ES", reducedMotion: "reduce" });
      page.setDefaultTimeout(5000);
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("**/*", (route) => {
        const url = new URL(route.request().url());
        const path = join("out", url.pathname === "/" ? "index.html" : url.pathname);
        if (url.origin !== "https://cerno.test" || !statSync(path, { throwIfNoEntry: false })?.isFile()) return route.abort();
        return route.fulfill({ path });
      });
      // A calibrated machine with two different pool sizes and an estimate.
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "hardwareConcurrency", { value: 10 });
        localStorage.setItem("cerno.pace", JSON.stringify({ version: 2, cores: 10, ramp: true, calib: {}, run: { 3: 4010000 } }));
      });
      await page.goto("https://cerno.test/?lang=es");
      const form = page.locator("#coverForm");
      const submit = form.locator("[type=submit]");
      const soft = form.locator("[data-load=soft]");
      const full = form.locator("[data-load=full]");
      const selected = async (mode) => {
        await expect(form.locator("[data-load][aria-pressed=true]")).toHaveCount(1);
        await expect(mode).toHaveAttribute("aria-pressed", "true");
        await expect(form.locator("[data-load] svg")).toHaveCount(1);
        await expect(mode.locator("svg")).toBeVisible();
      };
      await selected(soft);
      expect(await form.evaluate((f) => f.scrollWidth <= f.clientWidth)).toBe(true);
      const ring = await soft.locator("svg").boundingBox();
      expect(ring.x + ring.width).toBeLessThan((await full.boundingBox()).x);
      await submit.click();
      await expect(form.locator("#cu")).toBeFocused();
      await expect(page.locator(".formerr")).toBeVisible();
      await form.locator("#cu").fill("alice");
      await form.locator("[data-src=lichess]").click();
      await expect(form.locator("[data-src=lichess]")).toHaveAttribute("aria-pressed", "true");
      await form.locator(".tcs label", { hasText: "Blitz" }).click();
      await form.locator(".tcs label", { hasText: "Rápidas" }).click();
      await expect(form.locator(".tcs :checked")).toHaveValue("rapid");
      await expect(page.locator(".formerr")).toBeVisible();
      const estimate = soft.locator(".est");
      await expect(estimate).not.toBeEmpty();
      const before = await estimate.textContent();
      await form.locator("#cn").click();
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("Enter");
      await expect(form.locator("[name=n]")).toHaveValue("200");
      await expect(estimate).not.toHaveText(before);

      const paste = form.locator("[data-src=pgn]");
      const pgn = form.locator("#pgn");
      await paste.click();
      await expect(form.locator(".tcs")).toBeHidden();
      expect(await form.evaluate((f) => new FormData(f).getAll("tc"))).toEqual([]);
      await submit.click();
      await expect(pgn).toBeFocused();
      await expect(page.locator(".formerr")).toBeVisible();
      const game = '[White "alice"]\n1. e4 {<b>comment</b>} e5 *';
      await pgn.fill(game);
      await full.click();
      await selected(soft);
      await page.keyboard.press("Escape");
      await expect(page.locator("dialog.xp-ask")).toHaveCount(0);
      await selected(soft);
      await full.click();
      await page.locator("dialog button[value=yes]").click();
      await selected(full);
      await paste.click();
      await expect(form.locator("[data-src=lichess]")).toHaveAttribute("aria-pressed", "true");
      await expect(form.locator(".tcs :checked")).toHaveValue("rapid");
      await soft.click();
      await selected(soft);
      await paste.click();
      await expect(pgn).toHaveValue(game);
      await expect(form.locator("#cu")).toHaveValue("alice");
      const drop = (name) => pgn.evaluate((field, filename) => {
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(new File(["1. d4 d5 *"], filename));
        field.dispatchEvent(new DragEvent("drop", { dataTransfer, cancelable: true }));
      }, name);
      await drop("game.txt");
      await expect(page.locator(".formerr")).toBeVisible();
      await expect(pgn).toHaveValue(game);
      await drop("game.pgn");
      await expect(pgn).toHaveValue("1. d4 d5 *");
      await expect(page.locator(".formerr")).toBeHidden();
      expect(errors).toEqual([]);
      await page.close();
      console.log(`ok  ${engine.name()} · ${width}px`);
    }
  } finally {
    await browser.close();
  }
}
