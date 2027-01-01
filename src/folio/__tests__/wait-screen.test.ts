import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import type { LiveState } from "../host";

const ROOT = path.resolve(__dirname, "../../..");

interface FakeEl {
  tag: string;
  attrs: Record<string, string>;
  dataset: Record<string, string>;
  className: string;
  hidden: boolean;
  textContent: string;
  innerHTML: string;
  style: Record<string, string>;
  children: FakeEl[];
  parentElement: FakeEl | null;
  firstChild: FakeEl | null;
  lastChild: FakeEl | null;
  classList: {
    contains: (c: string) => boolean;
    add: (c: string) => void;
    remove: (c: string) => void;
    toggle: (c: string, force?: boolean) => void;
  };
  addEventListener: (ev: string, fn: (...args: unknown[]) => void) => void;
  prepend: (el: FakeEl) => void;
  remove: () => void;
  querySelector: (sel: string) => FakeEl | null;
  querySelectorAll: (sel: string) => FakeEl[];
  getAttribute: (k: string) => string | null;
  offsetWidth: number;
}

function makeEl(tag: string, attrs: Record<string, string> = {}): FakeEl {
  const classes = new Set((attrs.class ?? "").split(/\s+/).filter(Boolean));
  const listeners = new Map<string, Array<(...args: unknown[]) => void>>();
  const dataset: Record<string, string> = {};
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith("data-")) {
      const camel = k.slice(5).replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
      dataset[camel] = v;
    }
  }
  const el: FakeEl = {
    tag,
    attrs,
    dataset,
    get className() {
      return [...classes].join(" ");
    },
    set className(v: string) {
      classes.clear();
      for (const c of String(v).split(/\s+/).filter(Boolean)) classes.add(c);
    },
    hidden: "hidden" in attrs,
    textContent: "",
    innerHTML: "",
    style: {},
    children: [],
    parentElement: null,
    get firstChild() {
      return el.children[0] ?? null;
    },
    get lastChild() {
      return el.children[el.children.length - 1] ?? null;
    },
    classList: {
      contains: (c) => classes.has(c),
      add: (c) => void classes.add(c),
      remove: (c) => void classes.delete(c),
      toggle: (c, force) => {
        if (force === undefined) {
          if (classes.has(c)) classes.delete(c);
          else classes.add(c);
        } else if (force) classes.add(c);
        else classes.delete(c);
      },
    },
    addEventListener: (ev, fn) => {
      const list = listeners.get(ev) ?? [];
      list.push(fn);
      listeners.set(ev, list);
    },
    ...( { dispatch: (ev: string) => { for (const fn of listeners.get(ev) ?? []) fn(); } } as object ),
    prepend: (child) => {
      child.parentElement = el;
      el.children.unshift(child);
    },
    remove: () => {
      if (!el.parentElement) return;
      const i = el.parentElement.children.indexOf(el);
      if (i >= 0) el.parentElement.children.splice(i, 1);
      el.parentElement = null;
    },
    querySelector: (sel) => el.querySelectorAll(sel)[0] ?? null,
    querySelectorAll: (sel) => {
      const out: FakeEl[] = [];
      const visit = (node: FakeEl) => {
        for (const ch of node.children) {
          if (matches(ch, sel)) out.push(ch);
          visit(ch);
        }
      };
      visit(el);
      return out;
    },
    getAttribute: (k) => (k in el.attrs ? el.attrs[k] : null),
    offsetWidth: 0,
  };
  return el;
}

function matches(el: FakeEl, sel: string): boolean {
  if (sel.startsWith(".")) return el.classList.contains(sel.slice(1));
  const attr = /^\[([a-z0-9-]+)(?:="([^"]*)")?\]$/i.exec(sel);
  if (attr) return attr[1] in el.attrs && (attr[2] === undefined || el.attrs[attr[1]] === attr[2]);
  return el.tag.toLowerCase() === sel.toLowerCase();
}

function mountWaitScreen(live: LiveState, lang: "es" | "en" = "es") {
  let listener: (() => void) | undefined;
  let leave: (() => void) | undefined;
  let cancelled = false;
  const navigated: string[] = [];
  const routes: { re: RegExp; fn: () => { html: string; after?: (root: FakeEl) => void } }[] = [];
  const I = {
    en: {
      "sv.c.games": "games read", "sv.c.moves": "your moves", "sv.c.judged": "cost ≥5 %", "sv.c.mist": "mistakes", "sv.c.pat": "patterns", "sv.c.train": "to train",
      "sv.s.dl": "Download", "sv.s.sf": "Stockfish 19", "sv.s.maia": "Maia-3 · GPU", "sv.s.pat": "Patterns", "sv.s.ex": "Exercises",
      "sv.t.dl": (p: { n: number }) => `Fetching ${p.n}`, "sv.t.sf": (p: { n: number }) => `Sifting ${p.n}`, "sv.t.pat": "Grouping",
      "sv.gwait": "the latest mistake appears here", "sv.found": "Found", "sv.cached": "cached",
      "sv.n.clean": "clean: nothing cost 5 %", "sv.n.worst": (p: { mv: string; l: string }) => `costly ${p.mv} (-${p.l}%)`,
      "sv.n.pat": (p: { f: string }) => `pattern: ${p.f}`, "sv.n.rec": (p: { r: string; f: string }) => `rec ${p.r}: ${p.f}`,
    } as Record<string, unknown>,
    es: {
      "sv.c.games": "partidas leídas", "sv.c.moves": "jugadas tuyas", "sv.c.judged": "cuestan ≥5 %", "sv.c.mist": "errores", "sv.c.pat": "patrones", "sv.c.train": "para entrenar",
      "sv.s.dl": "Descarga", "sv.s.sf": "Stockfish 19", "sv.s.maia": "Maia-3 · GPU", "sv.s.pat": "Patrones", "sv.s.ex": "Ejercicios",
      "sv.t.dl": (p: { n: number }) => `Descargando ${p.n}`, "sv.t.sf": (p: { n: number }) => `Cribando tus ${p.n} partidas.`, "sv.t.pat": "Agrupando",
      "sv.gwait": "aquí sale el último error", "sv.found": "Hallado", "sv.cached": "guardado",
      "sv.n.clean": "limpia: nada costó un 5 %", "sv.n.worst": (p: { mv: string; l: string }) => `cara ${p.mv} (-${p.l}%)`,
      "sv.n.pat": (p: { f: string }) => `patrón: ${p.f}`, "sv.n.rec": (p: { r: string; f: string }) => `rec ${p.r}: ${p.f}`,
    } as Record<string, unknown>,
    recTitle: { en: {}, es: {} },
  };
  const t = (k: string, p?: Record<string, unknown>) => {
    const v = I[lang][k];
    if (typeof v === "function") return (v as (x?: Record<string, unknown>) => string)(p);
    if (typeof v === "string") return p ? v.replace(/\{(\w+)\}/g, (_, key: string) => String(p[key] ?? "")) : v;
    return k;
  };
  const board = { setOrientation: () => {}, setFen: () => {}, highlight: () => {}, pencil: () => {} };
  const F = {
    state: { lang },
    M: { D: { recommendations: [] }, glyph: () => "?" },
    t,
    n: (x: number) => String(x),
    esc: (s: string) => s,
    reduced: () => true,
    boards: [board],
    clockFmt: (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`,
    diagram: () => "",
    blankGrid: () => "",
    gridLegend: () => "",
    why: () => "",
    swapIn: () => {},
    mvn: (_ply: number, san: string) => san,
    uciSan: (_fen: string, uci: string) => uci,
    pencilFor: () => ({}),
    capLine: (p: { played: { san: string } }) => p.played.san,
    findingTitle: (f: { id: string }) => f.id,
    go: (hash: string) => navigated.push(hash),
    route: (re: RegExp, fn: () => { html: string; after?: (root: FakeEl) => void }) => routes.push({ re, fn }),
    onLeave: (fn: () => void) => (leave = fn),
  };
  const document = {
    createElement: (tag: string) => makeEl(tag),
  };
  const ctx: Record<string, unknown> = {
    F,
    FOLIO_I18N: I,
    CERNO_LABELS: {},
    CernoBoard: { applyUci: (fen: string) => fen },
    CernoApp: {
      live,
      onChange: (fn: () => void) => {
        listener = fn;
        return () => (listener = undefined);
      },
      cancel: () => {
        cancelled = true;
        live.status = "cancelled";
        listener?.();
      },
      diagnostic: () => "diag text",
      openStudy: () => {},
    },
    document,
    navigator: {},
    matchMedia: () => ({ matches: true }),
    performance: { now: () => 5000 },
    Date: { now: () => live.startedAt + 40_000 },
    requestAnimationFrame: (fn: () => void) => {
      fn();
      return 1;
    },
    cancelAnimationFrame: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    setTimeout: () => 1,
    clearTimeout: () => {},
  };
  ctx.window = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, "public/folio/cerno.js"), "utf8"), ctx);

  const route = routes.find((r) => r.re.test("/analysing"))!;
  const view = route.fn();

  // Build minimal DOM matching the selectors cerno.js queries inside after(root).
  const root = makeEl("div");
  const append = (parent: FakeEl, child: FakeEl) => {
    child.parentElement = parent;
    parent.children.push(child);
    return child;
  };
  const lead = append(root, makeEl("h1", { "data-lead": "" }));
  append(root, makeEl("b", { "data-clk": "" }));
  append(root, makeEl("span", { "data-eta": "" }));
  const doneCta = append(root, makeEl("div", { class: "done-cta", hidden: "" }));
  const stages: Record<string, { li: FakeEl; mk: FakeEl; lb: FakeEl; ct: FakeEl }> = {};
  for (const k of ["dl", "sf", "maia", "pat", "ex"]) {
    const li = append(root, makeEl("li", { "data-st": k }));
    stages[k] = {
      li,
      mk: append(li, makeEl("span", { class: "mk" })),
      lb: append(li, makeEl("span", { "data-lb": "" })),
      ct: append(li, makeEl("span", { "data-ct": "" })),
    };
  }
  append(root, makeEl("span", { "data-why": "" }));
  const leaveBanner = append(root, makeEl("div", { class: "leave" }));
  append(root, makeEl("p", { "data-nogpu": "", hidden: "" }));
  const errBox = append(root, makeEl("div", { "data-err": "" }));
  const gw = append(root, makeEl("div", { class: "grid-wrap" }));
  let gwHtml = "";
  Object.defineProperty(gw, "innerHTML", {
    get: () => gwHtml,
    set: (v: string) => {
      gwHtml = v;
      gw.children = [];
      for (const m of v.matchAll(/data-id="([^"]+)"/g)) {
        const cell = append(gw, makeEl("span", { class: "cell", "data-id": m[1] }));
        const svgPath = makeEl("path");
        (svgPath as unknown as { setAttribute: (k: string, val: string) => void }).setAttribute = (k, val) => (svgPath.attrs[k] = val);
        append(cell, svgPath);
        append(cell, makeEl("span", { class: "pips" }));
      }
    },
  });
  append(root, makeEl("div", { "data-legend": "" }));
  const gcap = append(root, makeEl("span", { "data-gcap": "" }));
  const counters: Record<string, FakeEl> = {};
  for (const k of ["games", "moves", "judged", "mist", "pat", "train"]) {
    const box = append(root, makeEl("div", { class: "ctr", "data-k": k }));
    counters[k] = append(box, makeEl("b", { class: "num" }));
  }
  const feed = append(root, makeEl("ul", { class: "feed" }));
  const diag = append(root, makeEl("button", { "data-diag": "", hidden: "" }));
  const cancel = append(root, makeEl("button", { "data-cancel": "" }));
  append(root, makeEl("span", { class: "progressline" }));

  view.after?.(root);
  return {
    html: view.html,
    lead,
    stages,
    counters,
    feed,
    gcap,
    diag,
    cancel,
    doneCta,
    leaveBanner,
    errBox,
    navigated,
    isCancelled: () => cancelled,
    clickCancel: () => (cancel as unknown as { dispatch: (ev: string) => void }).dispatch("click"),
    redraw: () => listener?.(),
    cleanup: () => leave?.(),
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
    expect(ui.stages.maia.lb.textContent).toContain("no disponible");
    ui.cleanup();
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
      user: "pablosae",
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
    expect(ui.counters.games.textContent).toBe("89");
    expect(ui.counters.moves.textContent).toBe(String(84 * 30 + 5 * 20));
    expect(ui.stages.sf.ct.textContent).toBe("89/100");

    // Pass-2 metrics and training count stay dashed instead of showing bogus zeros during pass 1.
    expect(ui.counters.judged.textContent).toBe("–");
    expect(ui.counters.mist.textContent).toBe("–");
    expect(ui.counters.pat.textContent).toBe("–");
    expect(ui.counters.train.textContent).toBe("–");
    expect(ui.stages.pat.ct.textContent).toBe("–");

    // Clean-game notes are not spammed while pass 2 has not started verifying mistakes.
    expect(ui.feed.children).toHaveLength(0);
    expect(ui.gcap.textContent).toContain("primera pasada");

    // Headline reflects Stockfish pass 1 rather than being hijacked by parallel GPU Maia.
    expect(ui.lead.innerHTML).toBe("Cribando tus 100 partidas.");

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
    expect(ui.counters.games.textContent).toBe("100");
    expect(ui.stages.sf.ct.textContent).toBe("6/100");
    expect(ui.counters.judged.textContent).toBe("4");
    expect(ui.counters.mist.textContent).toBe("2");
    expect(ui.counters.pat.textContent).toBe("1");
    expect(ui.counters.train.textContent).toBe("–");
    expect(ui.lead.innerHTML).toContain("jugadas caras");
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
    expect(ui.counters.train.textContent).toBe("2");
    ui.cleanup();
  });

  it("shows copy diagnostics when an analysis stops with an error (EN strings)", () => {
    const live: LiveState = {
      status: "error",
      error: "Network error",
      user: "pablosae",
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
    expect(ui.lead.innerHTML).toBe("The analysis stopped.");
    // Subsequent redraws must not keep re-writing (and re-animating) the error box.
    let errWrites = 0;
    let errHtml = ui.errBox.innerHTML;
    Object.defineProperty(ui.errBox, "innerHTML", {
      get: () => errHtml,
      set: (v: string) => {
        errWrites++;
        errHtml = v;
      },
    });
    ui.redraw();
    expect(errWrites).toBe(0);
    ui.cleanup();
  });

  it("cancelling returns cleanly to the cover instead of showing a red error", () => {
    const live: LiveState = {
      status: "running",
      user: "pablosae",
      max: 50,
      startedAt: 1_000_000,
      progress: 0.2,
      stages: { fetch: { state: "done", done: 50, total: 50 }, pass1: { state: "run", done: 10, total: 50 } },
      byId: {},
    };
    const ui = mountWaitScreen(live, "es");
    ui.clickCancel();
    expect(ui.isCancelled()).toBe(true);
    expect(ui.navigated).toContain("#/");
    expect(ui.errBox.innerHTML).toBe("");
    ui.cleanup();

    // Re-visiting #/analysing after a cancel shows the calm idle view, never an error.
    const afterCancel = mountWaitScreen(live, "es");
    expect(afterCancel.html).not.toContain("formerr");
    afterCancel.cleanup();
  });
});
