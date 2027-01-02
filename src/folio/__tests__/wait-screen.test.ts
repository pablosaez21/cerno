import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import type { LiveState } from "../host";
import { El } from "./mini-dom";

const script = (name: string) => fs.readFileSync(path.resolve(__dirname, "../../../public/folio", name), "utf8");

/** A picture-in-picture window as the wait uses it: a document, its own timer, `close` and `pagehide`. */
function fakeMiniWindow() {
  const pct = new El("b"), left = new El("span"), bar = new El("i"), gone: (() => void)[] = [];
  const win = {
    closed: false, pct, left, bar,
    document: {
      title: "", documentElement: { lang: "", style: { setProperty() {} } }, head: { append() {} }, body: { innerHTML: "" },
      createElement: (tag: string) => new El(tag),
      querySelector: (q: string) => (q === "[data-pct]" ? pct : q === "[data-left]" ? left : bar),
    },
    setInterval: () => 1,
    addEventListener: (ev: string, fn: () => void) => ev === "pagehide" && gone.push(fn),
    close: () => { win.closed = true; gone.splice(0).forEach((fn) => fn()); },
  };
  return win;
}

function mountWaitScreen(live: LiveState, lang: "es" | "en" = "es", requestWindow?: () => Promise<unknown>) {
  const listeners = new Set<() => void>(), leaving: (() => void)[] = [];
  const emit = () => [...listeners].forEach((fn) => fn());
  let cancelled = false;
  const location = { hash: "#/analysing", search: "?lang=" + lang };
  const ctx: Record<string, unknown> = {
    CERNO_DATA: null, URLSearchParams, location, navigator: { language: lang }, addEventListener() {}, scrollTo() {}, innerWidth: 1280,
    document: { documentElement: new El("html"), body: new El("body"), createElement: (tag: string) => new El(tag), addEventListener() {}, getElementById: () => new El("div"), querySelector: () => null },
    matchMedia: () => ({ matches: true, addEventListener() {} }), performance: { now: () => 5000 }, Date: { now: () => live.startedAt + 40_000 },
    requestAnimationFrame: (fn: () => void) => { fn(); return 1; }, cancelAnimationFrame() {}, setInterval: () => 1, clearInterval() {}, setTimeout: () => 1, clearTimeout() {},
    CernoApp: {
      live,
      onChange: (fn: () => void) => { listeners.add(fn); return () => listeners.delete(fn); },
      cancel: () => { cancelled = true; live.status = "cancelled"; emit(); },
    },
    getComputedStyle: () => ({ getPropertyValue: () => "" }), MutationObserver: class { observe() {} disconnect() {} },
    ...(requestWindow && { documentPictureInPicture: { requestWindow } }),
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of ["labels.js", "board-folio.js", "i18n.js", "model.js", "core.js", "icons.js", "sieve.js", "cerno.js"]) vm.runInContext(script(f), ctx, { filename: f });
  const F = ctx.F as { routes: [RegExp, () => { html: string; after?: (root: El) => void }][]; boards: unknown[]; go: (hash: string) => void; swapIn: () => void; onLeave: (fn: () => void) => void };
  F.boards.push({ setOrientation() {}, setFen() {}, highlight() {}, pencil() {} });
  const navigated: string[] = [];
  F.swapIn = () => {};
  F.onLeave = (fn) => leaving.push(fn);
  F.go = (hash) => navigated.push(hash);
  const view = F.routes.find(([re]) => re.test("/analysing"))![1](), root = new El("main");
  root.innerHTML = view.html;
  view.after?.(root);
  const $ = (q: string) => root.querySelector(q)!;
  return {
    html: view.html, navigated, lead: $("[data-lead]"), feed: $(".feed"), gcap: $("[data-gcap]"), diag: $("[data-diag]"), cancel: $("[data-cancel]"),
    doneCta: $(".done-cta"), leaveBanner: $(".leave"), errBox: $("[data-err]"),
    stage: (k: string, q: string) => $(`[data-st="${k}"]`).querySelector(q)!.textContent,
    counter: (k: string) => $(`[data-k="${k}"]`).querySelector("b")!.textContent,
    isCancelled: () => cancelled, redraw: emit, cleanup: () => leaving.splice(0).forEach((fn) => fn()),
    miniBox: $("[data-minibox]"), miniHint: $("[data-minihint]"),
    /** Click, and let the browser's answer (a promise) arrive. */
    clickMini: async () => { $("[data-mini]").click(); await new Promise((ok) => setTimeout(ok)); },
  };
}

describe("analysing wait screen (#/analysing)", () => {
  it("explains an interruption without diagnosing an OOM and offers the right recovery", () => {
    const live: LiveState = {
      status: "crashed", startedAt: 1, progress: 0, stages: {}, byId: {},
      crash: { stage: "ladder", resumable: true },
    };
    const ladder = mountWaitScreen(live, "en");
    expect(ladder.html).toContain("Carry on without Maia");
    expect(ladder.html).not.toContain("out of memory");
    live.crash = { stage: "candidates", resumable: false };
    const pgn = mountWaitScreen(live, "es");
    expect(pgn.html).toContain("posiciones");
    expect(pgn.html).not.toContain("data-resume");
    expect(pgn.html).not.toContain("sin memoria");
  });

  it("shows a foreground reminder and skips the model stage from the start on restricted phones", () => {
    const live: LiveState = {
      status: "running", startedAt: 1, progress: 0, small: true, byId: {},
      stages: Object.fromEntries(["model", "maia", "cand", "ladder"].map(k => [k, { state: "skip", done: 0, total: 0 }])),
    };
    const ui = mountWaitScreen(live, "es");
    expect(ui.html).toContain("pantalla desbloqueada");
    expect(ui.stage("maia", "[data-lb]")).toContain("no disponible");
  });
  it("keeps copy diagnostics hidden while running and aligns right-side counters with pass 1", () => {
    const grid = Array.from({ length: 100 }, (_, i) => `g${i}`);
    const byId: LiveState["byId"] = {};
    // 84 games finished pass 1 (curves drawn, 30 moves each), 5 short clean games finished pass 2 early (20 moves each), 11 still queued.
    grid.forEach((id, i) => {
      if (i < 84) byId[id] = { id, no: i + 1, result: "win", state: "c", curve: [50, 52], playerMoves: 30 };
      else if (i < 89) byId[id] = { id, no: i + 1, result: "win", state: "d", curve: [50, 100], playerMoves: 20, judged: 0, mistakes: 0, note: { kind: "clean" } };
      else byId[id] = { id, no: i + 1, result: "loss", state: "q" };
    });
    const live: LiveState = {
      status: "running",
      max: 100,
      games: 100,
      workers: 9,
      backend: "webgpu",
      startedAt: 1_000_000,
      progress: 0.25,
      stages: {
        fetch: { state: "done", done: 100, total: 100 },
        pass1: { state: "run", done: 89, total: 100 },
        pass2: { state: "wait", done: 0, total: 0 },
        maia: { state: "run", done: 18944, total: 19195 },
      },
      grid,
      byId,
    };

    const ui = mountWaitScreen(live, "es");
    // Copy diagnostics is not shown before the run finishes or errors.
    expect(ui.html).toContain("data-diag hidden");
    expect(ui.diag.hidden).toBe(true);
    expect(ui.cancel.hidden).toBe(false);

    // Games read and player moves match the 89 curves drawn on the grid, not just the 5 clean games.
    expect(ui.counter("games")).toBe("89");
    expect(ui.counter("moves")).toBe(String(84 * 30 + 5 * 20));
    expect(ui.stage("sf", "[data-ct]")).toBe("89/100");

    // Pass-2 metrics and training count stay dashed instead of showing bogus zeros during pass 1.
    expect(ui.counter("judged")).toBe("–");
    expect(ui.counter("mist")).toBe("–");
    expect(ui.counter("pat")).toBe("–");
    expect(ui.counter("train")).toBe("–");
    expect(ui.stage("pat", "[data-ct]")).toBe("–");

    // Clean-game notes are not spammed while pass 2 has not started verifying mistakes.
    expect(ui.feed.children).toHaveLength(0);
    expect(ui.gcap.textContent).toContain("primera pasada");

    // Headline reflects Stockfish pass 1 rather than being hijacked by parallel GPU Maia.
    expect(ui.lead.textContent).toBe("Cribando tus 100 partidas.");

    // Transition into pass 2: verified games and mistakes appear, Stockfish counter switches to verified/G.
    live.stages.pass1 = { state: "done", done: 100, total: 100 };
    live.stages.pass2 = { state: "run", done: 10, total: 100 };
    for (let i = 89; i < 100; i++) byId[`g${i}`] = { id: `g${i}`, no: i + 1, result: "loss", state: "c", curve: [50, 20], playerMoves: 25 };
    byId.g0 = {
      id: "g0",
      no: 1,
      result: "loss",
      state: "d",
      curve: [50, 10],
      playerMoves: 30,
      judged: 4,
      mistakes: 2,
      worst: { ply: 12, color: "white", fen: "8/8/8/8/8/8/8/8 w - - 0 1", played: { uci: "e2e4", san: "e4" }, refutation: [], loss: 32, judgement: "blunder" },
      note: { kind: "worst", move: { ply: 12, color: "white", fen: "8/8/8/8/8/8/8/8 w - - 0 1", played: { uci: "e2e4", san: "e4" }, refutation: [], loss: 32, judgement: "blunder" } },
    };
    live.findings = [{ id: "tactics:hanging_piece" } as never];
    ui.redraw();

    expect(ui.diag.hidden).toBe(true);
    expect(ui.counter("games")).toBe("100");
    expect(ui.stage("sf", "[data-ct]")).toBe("6/100");
    expect(ui.counter("judged")).toBe("4");
    expect(ui.counter("mist")).toBe("2");
    expect(ui.counter("pat")).toBe("1");
    expect(ui.counter("train")).toBe("–");
    expect(ui.lead.textContent).toContain("jugadas caras");
    expect(ui.feed.children.length).toBeGreaterThan(0);

    // Finish: Copy diagnostics becomes visible and recommendations count populates.
    live.status = "done";
    live.endedAt = 1_120_000;
    live.stages.pass2 = { state: "done", done: 100, total: 100 };
    live.stages.maia = { state: "done", done: 19195, total: 19195 };
    live.stages.book = { state: "done", done: 1, total: 1 };
    live.final = { findings: [], recommendations: [{ rank: 1, findingId: "a" } as never, { rank: 2, findingId: "b" } as never], errors: [], exercises: 18 };
    ui.redraw();

    expect(ui.diag.hidden).toBe(false);
    expect(ui.cancel.hidden).toBe(true);
    expect(ui.doneCta.hidden).toBe(false);
    expect(ui.counter("train")).toBe("2");
  });

  it("shows copy diagnostics when an analysis stops with an error (EN strings)", () => {
    const live: LiveState = {
      status: "error",
      error: "Network error",
      max: 50,
      startedAt: 1_000_000,
      endedAt: 1_010_000,
      progress: 0.1,
      stages: { fetch: { state: "run", done: 0, total: 50 } },
      byId: {},
    };
    const ui = mountWaitScreen(live, "en");
    expect(ui.diag.hidden).toBe(false);
    expect(ui.cancel.hidden).toBe(true);
    expect(ui.leaveBanner.hidden).toBe(true);
    expect(ui.lead.textContent).toBe("The analysis stopped.");
    // Subsequent redraws must not keep re-writing (and re-animating) the error box.
    let errWrites = 0;
    const errHtml = "x";
    Object.defineProperty(ui.errBox, "innerHTML", {
      get: () => errHtml,
      set: () => { errWrites++; },
    });
    ui.redraw();
    expect(errWrites).toBe(0);
  });

  it("cancelling returns cleanly to the cover instead of showing a red error", () => {
    const live: LiveState = {
      status: "running",
      max: 50,
      startedAt: 1_000_000,
      progress: 0.2,
      stages: { fetch: { state: "done", done: 50, total: 50 }, pass1: { state: "run", done: 10, total: 50 } },
      byId: {},
    };
    const ui = mountWaitScreen(live, "es");
    ui.cancel.click();
    expect(ui.isCancelled()).toBe(true);
    expect(ui.navigated).toContain("#/");
    expect(ui.errBox.children).toHaveLength(0);

    // Re-visiting #/analysing after a cancel shows the calm idle view, never an error.
    const afterCancel = mountWaitScreen(live, "es");
    expect(afterCancel.html).toContain("No hay ningún análisis");
    expect(afterCancel.html).not.toContain("data-cancel");
  });
});

describe("small window of the wait (picture-in-picture)", () => {
  const running = (over: Partial<LiveState> = {}): LiveState => ({ status: "running", startedAt: 1_000_000, progress: 0.25, stages: {}, byId: {}, ...over });

  it("is offered only on a desktop whose browser has the API, and never opens by itself", () => {
    let asked = 0;
    const ask = async () => { asked++; return fakeMiniWindow(); };
    expect(mountWaitScreen(running(), "en", ask).miniBox.hidden).toBe(false);
    expect(mountWaitScreen(running(), "en").miniBox.hidden).toBe(true);
    expect(mountWaitScreen(running({ small: true }), "en", ask).miniBox.hidden).toBe(true);
    expect(mountWaitScreen(running({ status: "error", error: "x" }), "en", ask).miniBox.hidden).toBe(true);
    expect(asked).toBe(0);
  });

  it.each([["en", "25%", "About 2:00 left"], ["es", "25\u00a0%", "Quedan unos 2:00"]] as const)("shows progress and time left in %s", async (lang, pct, left) => {
    const win = fakeMiniWindow();
    const ui = mountWaitScreen(running(), lang, async () => win);
    await ui.clickMini();
    // 40 s for a quarter of the work: 120 s left.
    expect(win.pct.textContent).toBe(pct);
    expect(win.left.textContent).toBe(left);
    expect(win.bar.style.transform).toBe("scaleX(0.25)");
    expect(win.document.documentElement.lang).toBe(lang);
    expect(ui.miniBox.hidden).toBe(true);
  });

  it.each(["done", "error", "cancelled"] as const)("closes by itself when the analysis ends (%s), also after leaving the page", async (status) => {
    const win = fakeMiniWindow();
    const live = running();
    const ui = mountWaitScreen(live, "en", async () => win);
    await ui.clickMini();
    ui.cleanup();
    ui.redraw();
    expect(win.closed).toBe(false);
    live.status = status;
    ui.redraw();
    expect(win.closed).toBe(true);
  });

  it("closing it leaves the analysis running and offers it again", async () => {
    const win = fakeMiniWindow();
    const live = running();
    const ui = mountWaitScreen(live, "en", async () => win);
    await ui.clickMini();
    win.close();
    expect(live.status).toBe("running");
    expect(ui.isCancelled()).toBe(false);
    expect(ui.miniBox.hidden).toBe(false);
  });

  it("says so when the browser refuses, and the analysis goes on", async () => {
    const live = running();
    const ui = mountWaitScreen(live, "en", () => Promise.reject(new Error("NotAllowedError")));
    await ui.clickMini();
    expect(ui.miniHint.textContent).toBe("The browser did not open the window.");
    expect(ui.miniBox.hidden).toBe(false);
    expect(live.status).toBe("running");
  });

  it("closes a window that arrives after the analysis ended", async () => {
    const win = fakeMiniWindow();
    const live = running();
    const ui = mountWaitScreen(live, "en", async () => { live.status = "error"; return win; });
    await ui.clickMini();
    expect(win.closed).toBe(true);
  });
});
