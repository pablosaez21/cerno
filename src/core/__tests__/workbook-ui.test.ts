// The workbook's interface scripts that hold rules (public/folio/wb-judge.js, wb-data.js), run in
// Node: the move judge must agree with judgeMove() on every built position, a band file that fails
// to load is an error state (never a crash), and missed positions come back on a fixed interval.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { Chess } from "chessops/chess";
import { parseSan } from "chessops/san";
import { fenOf, playLine, toStdUci } from "../chess";
import { fenKey, isMateAfter, judgeMove, replyTo, type LibraryBandFile, type LibraryItem } from "../library";
import { judge } from "../winprob";
import { legalMoves } from "./legal-moves";

const ROOT = path.join(__dirname, "../../..");
function load<T>(file: string, name: string): T {
  const ctx: Record<string, unknown> = {};
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, "public/folio", file), "utf8"), ctx);
  return ctx[name] as T;
}
type Judge = { judge: (it: LibraryItem, uci: string, step: number, fen: string, isMate: (f: string, u: string) => boolean) => string; reply: (it: LibraryItem, uci: string, step: number, fen: string) => string | undefined };
const UI = load<Judge>("wb-judge.js", "WBJudge");

/** Every legal move at every decision of an item, judged by both. */
function compare(it: LibraryItem): number {
  let n = 0;
  const at = (fen: string, step: number) => {
    for (const u of legalMoves(fen)) {
      const core = judgeMove(it, u, step, fen);
      expect(UI.judge(it, u, step, fen, isMateAfter), `${it.id} ${u} step ${step}`).toBe(core);
      if (core === "continue") expect(UI.reply(it, u, step, fen)).toBe(replyTo(it, u, step, fen));
      n++;
    }
  };
  if (it.format === "line") {
    for (let s = 0; s * 2 < (it.line ?? []).length; s++) at(fenOf(playLine(it.fen, (it.line ?? []).slice(0, s * 2)).positions.at(-1)!), s);
  } else if (it.tree) {
    for (const k of Object.keys(it.tree)) at(`${k} 0 1`, 0);
  } else at(it.fen, 0);
  return n;
}

describe("wb-judge.js mirrors judgeMove()", () => {
  it("on hand-made items of every format and verdict", () => {
    const base = { id: "x", category: "defense" as const, tags: [], show: [], source: { kind: "classic" as const, theme: "t" } };
    const fen = "4k3/8/8/8/8/8/4P3/R3K3 w - - 0 1";
    const items: LibraryItem[] = [
      { ...base, fen, format: "accept", accept: ["a1a8"], near: ["a1a7"] },
      { ...base, fen, format: "accept", accept: ["a1a8"] },
      { ...base, fen, format: "accept", accept: ["a1a8"], fine: ["a1a7", "a1a6"], near: ["e2e4"] },
      { ...base, fen, format: "choice", options: ["a1a8", "a1a7", "e2e4"], answer: "a1a8" },
      { ...base, fen: "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1", format: "line", line: ["a1a8"] },
      { ...base, fen: "k7/8/1K6/8/8/8/8/7R w - - 0 1", format: "line", line: ["h1h7", "a8b8", "h7h8"] },
      { ...base, category: "endgame", fen: "8/8/8/3k4/8/2K5/3P4/8 w - - 0 1", format: "accept", accept: ["c3d3"], tree: {
        [fenKey("8/8/8/3k4/8/2K5/3P4/8 w - - 0 1")]: { ok: ["c3d3"], reply: { c3d3: "d5c5" } },
        [fenKey("8/8/8/2k5/8/3K4/3P4/8 w - - 2 2")]: { ok: ["d3e4"] },
      } },
    ];
    const seen = new Set<string>();
    for (const it of items) {
      compare(it);
      for (const u of legalMoves(it.fen)) seen.add(judgeMove(it, u, 0, it.fen));
    }
    for (const v of ["right", "fine", "continue", "near", "loses", "wrong", "off"]) expect(seen, v).toContain(v);
  });

  const DIR = path.join(ROOT, "public/folio/library");
  for (const f of fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((x) => /^\d+-\d+\.json$/.test(x)) : []) {
    it(`on every position of ${f}`, () => {
      const data = JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")) as LibraryBandFile;
      let n = 0;
      for (const items of Object.values(data.categories)) for (const it of items!) n += compare(it);
      expect(n).toBeGreaterThan(0);
    });
  }
});

type Loader = { index: (cb?: () => void) => string; band: (id: string, cb?: () => void) => string; load: (id: string) => Promise<void>; retry: (id?: string) => void; why: (id: string, lang: string) => Promise<Record<string, unknown> | null>; S: { bands: Record<string, unknown> } };
type Data = {
  createLoader: (f: (url: string) => Promise<unknown>) => Loader;
  scheduleMiss: (s: Store, band: string, id: string, now: number) => void;
  reviewResult: (s: Store, band: string, id: string, ok: boolean, now: number) => void;
  due: (s: Store, file: unknown, now: number) => { id: string }[];
  REVIEW_DAYS: number; REVIEW_DONE: number; DAY: number;
  passStart: (s: Store, band: string, cat: string, k: number) => void;
  passRecord: (s: Store, band: string, cat: string, k: number, id: string, ok: boolean, secs: number) => void;
  passResult: (s: Store, band: string, cat: string, k: number, ids: string[]) => { n: number; answered: number; right: string[]; fast: number; need: number; mastered: boolean; ever: boolean };
  MASTERY: { share: number; seconds: number };
  howMany: (n: number, of: number) => string;
  hidesSource: (it: LibraryItem, low: boolean) => boolean;
  mixedKinds: (items: LibraryItem[]) => string[];
};
type Store = { get: (k: string, d: unknown) => unknown; set: (k: string, v: unknown) => void };
const mem = (): Store => { const m = new Map<string, unknown>(); return { get: (k, d) => (m.has(k) ? m.get(k) : d), set: (k, v) => void m.set(k, v) }; };
const D = load<Data>("wb-data.js", "WBData");
const settle = () => new Promise((r) => setTimeout(r, 0));

describe("wb-data.js loading", () => {
  it("a band file that fails to load is an error, and can be retried", async () => {
    let fail = true;
    const L = D.createLoader(async (url) => {
      if (url === "index.json") return { bands: [] };
      if (fail) throw new Error("HTTP 404");
      return { band: "1200-1400", categories: { attack: [{ id: "a" }] } };
    });
    expect(L.index()).toBe("loading");
    await settle();
    expect(L.index()).toBe("ready");
    expect(L.band("1200-1400")).toBe("loading");
    await settle();
    expect(L.band("1200-1400")).toBe("error");
    expect(L.band("1200-1400")).toBe("error"); // stays an error: no half-loaded state
    fail = false;
    L.retry("1200-1400");
    expect(L.band("1200-1400")).toBe("loading");
    await settle();
    expect(L.band("1200-1400")).toBe("ready");
  });
  it("a page that asks while the file is being fetched ahead is told when it arrives", async () => {
    let calls = 0;
    const told: string[] = [];
    const L = D.createLoader(async () => { calls++; return { band: "b", categories: {} }; });
    const ahead = L.load("b");
    expect(L.band("b", () => told.push("old page"))).toBe("loading");
    expect(L.band("b", () => told.push("page"))).toBe("loading");
    await ahead;
    expect([L.band("b"), calls, told]).toEqual(["ready", 1, ["page"]]);
    await L.load("b"); // already in memory
    expect(calls).toBe(1);
  });
  it("the explanations load once per band and language; without them the page gets null and can ask again", async () => {
    const urls: string[] = [];
    let fail = true;
    const L = D.createLoader(async (url) => { urls.push(url); if (fail) throw new Error("offline"); return { items: { a: { idea: "x" } } }; });
    expect(await L.why("b", "es")).toBeNull();
    fail = false;
    expect(await Promise.all([L.why("b", "es"), L.why("b", "es")])).toEqual([{ a: { idea: "x" } }, { a: { idea: "x" } }]);
    await L.why("b", "en");
    expect(urls).toEqual(["why/b.es.json", "why/b.es.json", "why/b.en.json"]);
  });
  it("choosing a band whose fetch failed tries it again", async () => {
    let fail = true;
    const L = D.createLoader(async () => { if (fail) throw new Error("offline"); return { band: "b", categories: {} }; });
    await L.load("b");
    expect(L.band("b")).toBe("error");
    fail = false;
    await L.load("b");
    expect(L.band("b")).toBe("ready");
  });
  it("a file that is not a band file is an error too", async () => {
    const L = D.createLoader(async () => ({ nope: true }));
    L.band("x");
    await settle();
    expect(L.band("x")).toBe("error");
  });
});

describe("wb-data.js review", () => {
  const file = { band: "b", categories: { attack: [{ id: "p1" }, { id: "p2" }], endgame: [{ id: "e1" }] } };
  it("a miss comes back after the interval, and leaves after two right answers in a row", () => {
    const s = mem(), t0 = 1_000_000, DAY = D.DAY;
    D.scheduleMiss(s, "b", "p2", t0);
    expect(D.due(s, file, t0 + (D.REVIEW_DAYS * DAY) - 1)).toEqual([]);
    expect(D.due(s, file, t0 + D.REVIEW_DAYS * DAY).map((x) => x.id)).toEqual(["p2"]);
    const t1 = t0 + D.REVIEW_DAYS * DAY;
    D.reviewResult(s, "b", "p2", false, t1);
    expect(D.due(s, file, t1 + D.REVIEW_DAYS * DAY).map((x) => x.id)).toEqual(["p2"]); // same interval again
    D.reviewResult(s, "b", "p2", true, t1 + D.REVIEW_DAYS * DAY);
    expect(D.due(s, file, Infinity)).toHaveLength(1);
    D.reviewResult(s, "b", "p2", true, t1 + 2 * D.REVIEW_DAYS * DAY);
    expect(D.REVIEW_DONE).toBe(2);
    expect(D.due(s, file, Infinity)).toHaveLength(0);
  });
  it("a second miss of the same position does not push it back", () => {
    const s = mem();
    D.scheduleMiss(s, "b", "e1", 0);
    D.scheduleMiss(s, "b", "e1", 5 * D.DAY);
    expect(D.due(s, file, D.REVIEW_DAYS * D.DAY).map((x) => x.id)).toEqual(["e1"]);
  });
});

describe("wb-data.js mastery (bands below 1200)", () => {
  const ids = Array.from({ length: 10 }, (_, i) => "x" + i);
  it("asks for 85% right within 15 s (REPORT.md)", () => {
    expect({ ...D.MASTERY }).toEqual({ share: 0.85, seconds: 15 });
  });
  it("a series is mastered with 9 of 10 right within 15 s in one pass, and stays marked", () => {
    const s = mem();
    ids.forEach((id, i) => D.passRecord(s, "600-800", "attack", 1, id, i !== 0, i === 1 ? 15.04 : 8));
    // one wrong and one right in 15.04 s (rounded to 15.0, inside): 9 fast
    expect(D.passResult(s, "600-800", "attack", 1, ids)).toMatchObject({ n: 10, answered: 10, fast: 9, need: 9, mastered: true });
    D.passStart(s, "600-800", "attack", 1);
    ids.forEach((id) => D.passRecord(s, "600-800", "attack", 1, id, true, 20));
    const r = D.passResult(s, "600-800", "attack", 1, ids);
    expect(r).toMatchObject({ fast: 0, mastered: false, ever: true });
  });
  it("only the first answer of a position counts in a pass, and a pass must be complete", () => {
    const s = mem();
    D.passRecord(s, "b", "c", 2, "x0", false, 3);
    D.passRecord(s, "b", "c", 2, "x0", true, 3);
    expect(D.passResult(s, "b", "c", 2, ids)).toMatchObject({ answered: 1, fast: 0, mastered: false });
  });
  it("a pass says which positions were right, fast or slow", () => {
    const s = mem();
    ids.forEach((id, i) => D.passRecord(s, "b", "c", 3, id, i > 1, i === 2 ? 40 : 3));
    const r = D.passResult(s, "b", "c", 3, ids);
    expect([...r.right]).toEqual(ids.slice(2));
    expect(r).toMatchObject({ answered: 10, fast: 7, mastered: false });
  });
});

describe("wb-data.js, the exercises beside a recommendation", () => {
  const DIR = path.join(ROOT, "public/folio/library");
  const D2 = D as unknown as { studySets: (f: LibraryBandFile, s: unknown[]) => Record<string, (LibraryBandFile["categories"]["attack"] & object)>; STUDY: { size: number; themed: number }; prepare: (f: unknown) => LibraryBandFile };
  const sets = [
    { rank: 1, category: "defense", tags: ["fork", "material", "promotion"] }, { rank: 2, category: "defense", tags: ["free_piece"] },
    { rank: 3, category: "attack", tags: ["mate", "back_rank_mate"] }, { rank: 4, category: "strategy", tags: [] },
  ];
  for (const f of fs.readdirSync(DIR).filter((x) => /^\d/.test(x))) it(`${f}: six each, theme first but never only the theme, easy to hard, none twice`, () => {
    const file = D2.prepare(JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")));
    const out = D2.studySets(file, sets);
    expect(Object.keys(out)).toEqual(file.categories.strategy?.length ? ["1", "2", "3", "4"] : ["1", "2", "3"]);
    const ids = Object.values(out).flat().map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const list of Object.values(out)) {
      expect(list).toHaveLength(D2.STUDY.size);
      const ks = list.map((x) => (x as unknown as { k: number }).k);
      expect(ks).toEqual([...ks].sort((a, b) => a - b));
    }
    expect(out[3].filter((x) => x.tags.some((g) => g === "mate" || g === "back_rank_mate")).length).toBeLessThanOrEqual(D2.STUDY.themed);
    expect(out[3].some((x) => x.tags.includes("mate"))).toBe(true);
    expect(out[1].some((x) => x.refutationTags?.some((g) => ["fork", "material", "promotion"].includes(g)))).toBe(true);
    expect(D2.studySets(file, sets)).toEqual(out);
  });
});

describe("workbook.js texts", () => {
  const src = fs.readFileSync(path.join(ROOT, "public/folio/workbook.js"), "utf8");
  const keys = (lang: string) => new Set([...src.matchAll(new RegExp(`Object\\.assign\\(I\\.${lang}, \\{([\\s\\S]*?)\\n  \\}\\);`, "g"))].flatMap((b) => [...b[1].matchAll(/"(wb\.[\w.:]+)":/g)].map((m) => m[1])));
  const EN = keys("en"), ES = keys("es");
  it("every text is in both languages", () => {
    expect(EN.size).toBeGreaterThan(150);
    expect([...EN].filter((k) => !ES.has(k))).toEqual([]);
    expect([...ES].filter((k) => !EN.has(k))).toEqual([]);
  });
  it("every category has its name and prompt", () => {
    for (const c of ["attack", "defense", "endgame", "mixed", "strategy", "opening"])
      for (const k of [`wb.cat.${c}`, c === "endgame" ? "wb.prompt.endgame.win" : `wb.prompt.${c}`]) expect(EN, k).toContain(k);
  });
  it("where the task is not to lose anything, the prompt says only who is to move", () => {
    for (const c of ["defense", "opening", "mixed"]) expect([...src.matchAll(new RegExp(`"wb\\.prompt\\.${c}": "([^"]*)"`, "g"))].map((m) => m[1]), c).toEqual(["{toPlay}.", "{toPlay}."]);
  });
  it("the picker credits ChessGoals on every scale but the bands' own", () => {
    expect(src).toContain('currentScale() === "chesscom_rapid" ? " off" : ""}" href="https://chessgoals.com/rating-comparison/"');
  });
  it("every text the code asks for by its full name exists", () => {
    const STORED = ["wb.band", "wb.scale"]; // what the page remembers, not texts
    const asked = new Set([...src.matchAll(/"(wb\.[\w.]*\w)"(?!:)/g)].map((m) => m[1]).filter((k) => !STORED.includes(k)));
    expect([...asked].filter((k) => !EN.has(k))).toEqual([]);
  });
});

describe("wb-data.js facts come from the band's items", () => {
  it("how many moves will do where there is nothing to find", () => {
    // counts of real positions: 21 of 29, 18 of 39, 8 of 45
    expect(D.howMany(21, 29)).toBe("most");
    expect(D.howMany(18, 39)).toBe("many");
    expect(D.howMany(8, 45)).toBe("several");
    expect(D.howMany(2, 3)).toBe("most");
    expect(D.howMany(1, 3)).toBe("many");
  });
  const item = (o: Record<string, unknown>) => ({ id: "x", fen: "8/8/8/8/8/8/8/8 w - - 0 7", category: "attack", format: "line", tags: [], ...o }) as unknown as LibraryItem;
  it("the source line waits when it would give the answer away", () => {
    const classic = item({ category: "endgame", source: { kind: "classic" } });
    expect(D.hidesSource(classic, false)).toBe(true);
    expect(D.hidesSource(classic, true)).toBe(false);
    expect(D.hidesSource(item({ category: "endgame", source: { kind: "game" } }), false)).toBe(false);
    expect(D.hidesSource(item({ category: "mixed", source: { kind: "puzzle" } }), true)).toBe(true);
  });
  it("mixed lists only the kinds present, always in the same order", () => {
    expect(D.mixedKinds([item({ tags: ["nothing"] }), item({ tags: ["mate"] })])).toEqual(["attack", "nothing"]);
    expect(D.mixedKinds([item({ tags: ["nothing"] }), item({ tags: ["trap"] }), item({ tags: ["threat"] }), item({ tags: [] })])).toEqual(["attack", "defense", "nothing"]);
    expect(D.mixedKinds([])).toEqual([]);
  });
});

describe("wb-scene.js", () => {
  type Piece = { type: string; white: boolean; x: number; z: number; radius: number; angle: number };
  const ctx: Record<string, unknown> = { F: {}, document: { createElement: () => ({ getContext: () => null }) } };
  ctx.window = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, "public/folio/wb-scene.js"), "utf8"), ctx);
  const scene = (ctx.F as { scene: { place: (fen: string, o: string) => Piece[]; mount: (el: unknown, p: unknown) => boolean } }).scene;
  const fen = "r3k3/8/8/3p4/8/8/PP6/4K2R b - - 0 1";
  it("puts every piece of the position on its own square, from either side", () => {
    const at = (o: string, type: string, white: boolean) => scene.place(fen, o).filter((p) => p.type === type && p.white === white).map((p) => [p.x, p.z]);
    expect(scene.place(fen, "white")).toHaveLength(7);
    expect(at("white", "R", true)).toEqual([[3.5, 3.5]]); // h1, near the viewer on the right
    expect(at("black", "R", true)).toEqual([[-3.5, -3.5]]);
    expect(at("white", "P", false)).toEqual([[-0.5, -0.5]]); // d5
  });
  it("pieces of a kind share an orbit without meeting", () => {
    const pawns = scene.place("8/pppppppp/8/8/8/8/PPPPPPPP/8 w - - 0 1", "white").map((p) => p.angle).sort((a, b) => a - b);
    for (let i = 1; i < pawns.length; i++) expect(pawns[i] - pawns[i - 1]).toBeCloseTo(Math.PI / 8);
  });
  it("on another position nobody jumps: kept pieces leave from where they are, the rest shrink away", () => {
    type Live = Piece & { height: number; speed: number; s: number; k: number; m: number; gone?: boolean };
    const { place, regroup, held } = (ctx.F as { scene: { place: (f: string, o: string) => Piece[]; regroup: (o: Live[], n: Piece[], T: number) => Live[]; held: (p: Live) => Live } }).scene;
    const T = 137.4;
    const spot = (p: Live) => { const h = held(p), a = h.angle + T * p.speed; return [h.radius * Math.cos(a), h.height, h.radius * Math.sin(a), h.x, h.z]; };
    const one = regroup([], place(fen, "white"), 0).map((p) => ({ ...p, m: 1, k: 1, s: 0.4 }));
    const two = regroup(one, place("4k3/8/8/3p4/8/8/P7/4K1NR w - - 0 1", "black"), T);
    const kept = two.filter((p) => !p.gone && p.k === 1), gone = two.filter((p) => p.gone), fresh = two.filter((p) => p.k === 0);
    expect([kept.length, gone.map((p) => p.type).sort(), fresh.map((p) => p.type)]).toEqual([5, ["P", "R"], ["N"]]);
    for (const p of kept) {
      const now = spot(p), was = one.filter((q) => q.type === p.type && q.white === p.white).map(spot);
      expect(p.s).toBe(0.4);
      expect(Math.min(...was.map((w) => Math.hypot(...w.map((v, i) => v - now[i]))))).toBeLessThan(1e-6);
      const end = held({ ...p, m: 1 });
      expect([end.x, end.z, end.radius]).toEqual([p.x, p.z, p.radius]);
    }
  });
  it("without WebGL2 it says so and leaves the page alone", () => {
    expect(scene.mount({}, { fen, orientation: "white" })).toBe(false);
  });
});

describe("wb-scene.js is built after the page is shown, a little each frame", () => {
  type Answer = boolean | "soon";
  const fen = "4k3/8/8/8/8/8/PP6/4K2R w - - 0 1", at = { fen, orientation: "white" };
  /** The scene on a graphics context that accepts everything; frames run when the test says so, and each look at the clock is 5 ms. */
  function stage(broken?: string) {
    const frames: (() => void)[] = [], leave: (() => void)[] = [], made = { contexts: 0, meshes: 0 };
    let clock = 0, reduced = false;
    const gl = new Proxy({}, { get: (_, k: string) => {
      if (k === k.toUpperCase()) return k;
      if (k === "getProgramParameter") return (_p: unknown, what: string) => (what === "ACTIVE_UNIFORMS" ? 0 : true);
      if (k === "getShaderParameter") return () => broken !== "shader";
      if (k === "isContextLost") return () => broken === "lost";
      if (k === "createVertexArray") return () => ++made.meshes;
      return () => ({});
    } });
    const swatch = { fillRect() {}, getImageData: () => ({ data: [0, 0, 0, 255] }) };
    class Watch { observe() {} }
    const ctx: Record<string, unknown> = {
      F: { reduced: () => reduced, onLeave: (f: () => void) => leave.push(f) }, console: { warn() {} }, performance: { now: () => (clock += 5) },
      requestAnimationFrame: (f: () => void) => frames.push(f), setTimeout: (f: () => void) => f(), matchMedia: () => ({ matches: false }),
      getComputedStyle: () => ({ getPropertyValue: () => "#000" }), MutationObserver: Watch, ResizeObserver: Watch, IntersectionObserver: Watch,
      document: { documentElement: {}, addEventListener() {}, createElement: () => ({ clientWidth: 0, addEventListener() {}, getContext: (k: string) => (k === "2d" ? swatch : (made.contexts++, broken === "none" ? null : gl)) }) },
    };
    ctx.window = ctx;
    for (const f of ["wb-scene.js", "turk.js"]) vm.runInNewContext(fs.readFileSync(path.join(ROOT, "public/folio", f), "utf8"), ctx);
    const scene = (ctx.F as { scene: { mount: (el: unknown, p: unknown, then: (a: Answer) => void) => Answer } }).scene;
    const box = () => { const el = { canvas: 0, closest: () => null, addEventListener() {}, matches: () => false, prepend: () => void el.canvas++ }; return el; };
    const run = (n = Infinity) => { let i = 0; while (i < n && frames.length) { frames.shift()!(); i++; } return i; };
    return { scene, box, made, run, frames, leave: () => leave.splice(0).forEach((f) => f()), still: () => void (reduced = true) };
  }

  it("does nothing heavy inside the page change, and then no more than a slice in a frame", () => {
    const { scene, box, made, run } = stage(), el = box(), said: Answer[] = [];
    expect(scene.mount(el, at, (a) => said.push(a))).toBe("soon");
    expect([made.meshes, el.canvas]).toEqual([0, 0]);
    let before = 0, n = 0;
    while (run(1)) { n++; expect(made.meshes - before).toBeLessThanOrEqual(3); before = made.meshes; } // 8 ms at 5 ms a look: two parts, and the board's slab
    expect(n).toBeGreaterThan(5);
    expect([said, el.canvas]).toEqual([[true], 1]);
    expect(scene.mount(box(), at, () => said.push("soon"))).toBe(true); // the next visit finds it built
    expect(said).toEqual([true]);
  });
  it("stops when the page is left and goes on where it was on the next visit", () => {
    const { scene, box, made, run, leave } = stage(), gone = box(), said: string[] = [];
    scene.mount(gone, at, () => said.push("first"));
    run(4); leave();
    const built = made.meshes;
    expect(built).toBeGreaterThan(0);
    run();
    expect([made.meshes, said, gone.canvas]).toEqual([built, [], 0]);
    const el = box();
    expect(scene.mount(el, at, () => said.push("second"))).toBe("soon");
    run();
    expect([said, el.canvas, gone.canvas, made.contexts]).toEqual([["second"], 1, 0, 1]);
    const whole = stage(); whole.scene.mount(whole.box(), at, () => {}); whole.run();
    expect(made.meshes).toBe(whole.made.meshes); // nothing built twice, nothing missing
  });
  it("another band chosen meanwhile takes the place of the first", () => {
    const { scene, box, run } = stage(), el = box(), said: string[] = [];
    scene.mount(el, at, () => said.push("old")); run(2);
    scene.mount(el, { fen: "4k3/8/8/8/8/8/8/4K3 w - - 0 1", orientation: "white" }, () => said.push("new")); run();
    expect([said, el.canvas]).toEqual([["new"], 1]);
  });
  it("with reduced motion it comes the same way and then draws no frame", () => {
    const { scene, box, run, frames, still } = stage(), el = box(), said: Answer[] = [];
    still();
    scene.mount(el, at, (a) => said.push(a)); run();
    expect([said, el.canvas, frames.length]).toEqual([[true], 1, 0]);
  });
  it("says at once that there is no WebGL2, and a scene that breaks half way leaves the diagram", () => {
    const none = stage("none");
    expect([none.scene.mount(none.box(), at, () => {}), none.frames.length]).toEqual([false, 0]);
    expect([none.scene.mount(none.box(), at, () => {}), none.made.contexts]).toEqual([false, 1]); // asked once
    for (const how of ["shader", "lost"]) {
      const { scene, box, run } = stage(how), el = box(), said: Answer[] = [];
      expect(scene.mount(el, at, (a) => said.push(a))).toBe("soon");
      run();
      expect([said, el.canvas, scene.mount(el, at, () => {})], how).toEqual([[false], 0, false]);
    }
  });
});

describe("turk.js, the machine under the board", () => {
  type Moment = { door: number; fright: number; hop: number };
  type Turk = { moment: (c: number) => Moment; tick: (c: number, dt: number, held: boolean) => number; pose: (T: number, m: Moment, look?: number[]) => [string, Float32Array, number][]; PARTS: Record<string, (m: number[]) => void>; TRAIN: { teeth: number; by: number }[]; CAUGHT: number; START_AT: number; LENGTH: number };
  const ctx: Record<string, unknown> = { F: {}, document: { createElement: () => ({ getContext: () => null }) } };
  ctx.window = ctx;
  for (const f of ["wb-scene.js", "turk.js"]) vm.runInNewContext(fs.readFileSync(path.join(ROOT, "public/folio", f), "utf8"), ctx);
  const turk = (ctx.F as { turk: Turk }).turk;
  const run = Array.from({ length: Math.ceil(turk.LENGTH * 60) }, (_, i) => turk.moment(i / 60));

  it("starts and ends shut, opens smoothly, and he is only startled once the door is open", () => {
    expect([run[0].door, turk.moment(turk.LENGTH).door]).toEqual([0, 0]);
    run.forEach((m, i) => { if (i) expect(Math.abs(m.door - run[i - 1].door)).toBeLessThan(0.05); });
    const first = run.findIndex((m) => m.fright > 0);
    expect(run[first].door).toBe(1);
    expect(run.slice(first - 40, first).every((m) => m.door === 1)).toBe(true); // a moment at his game first
    expect(turk.moment(turk.CAUGHT)).toMatchObject({ door: 1, fright: 1 });
  });
  it("he shows up now and then, not all the time, and the first time soon", () => {
    expect(run.filter((m) => m.door > 0).length / run.length).toBeLessThan(0.25);
    let c = turk.START_AT, t = 0;
    while (!turk.moment(c).door) { c = turk.tick(c, 1 / 60, false); t += 1 / 60; }
    expect(Math.round(t)).toBe(8);
  });
  it("pointed at, the door opens at once and he stays caught until left alone", () => {
    let c = turk.START_AT;
    for (let i = 0; i < 1200; i++) { const was = turk.moment(c).door; c = turk.tick(c, 1 / 60, true); expect(turk.moment(c).door).toBeGreaterThanOrEqual(was); }
    expect(turk.moment(c)).toMatchObject({ door: 1, fright: 1 });
    for (let i = 0; i < 60; i++) c = turk.tick(c, 1 / 60, false);
    expect(turk.moment(c).door).toBe(0);
  });
  it("draws him only while the door lets him be seen, and every part it places exists", () => {
    const names = (c: number) => turk.pose(12.3, turk.moment(c), [0.4, -0.2]).map(([k, m, size]) => { expect(turk.PARTS[k], k).toBeTypeOf("function"); expect([...m].every(Number.isFinite) && size > 0).toBe(true); return k; });
    expect(names(0)).not.toContain("head");
    for (const k of ["head", "wig", "mouth", "gasp"]) expect(names(turk.CAUGHT)).toContain(k);
    for (const [k, make] of Object.entries(turk.PARTS)) { const m: number[] = []; make(m); expect(m.length % 27, k).toBe(0); expect(m.length > 0 && m.every(Number.isFinite), k).toBe(true); }
  });
  it("the wheels mesh: neighbours turn against each other, as their teeth say", () => {
    turk.TRAIN.forEach((g, i) => { if (i) expect(g.by * g.teeth).toBeCloseTo(-turk.TRAIN[i - 1].by * turk.TRAIN[i - 1].teeth); });
  });
  it("the note links to an article in each language, on https", () => {
    const js = fs.readFileSync(path.join(ROOT, "public/folio/workbook.js"), "utf8");
    expect([...js.matchAll(/"wb\.turk\.url": "([^"]+)"/g)].map((m) => m[1])).toEqual([expect.stringMatching(/^https:\/\/www\.bbc\.com\/news\//), expect.stringMatching(/^https:\/\/www\.bbc\.com\/mundo\//)]);
  });
});

describe("column.js, the cover's game", () => {
  type Ply = { san: string; white: number; loss: number; tries: string[]; judge?: string; best?: string };
  const ctx: Record<string, unknown> = { F: {}, document: { createElement: () => ({ getContext: () => null }) }, console };
  ctx.window = ctx;
  for (const f of ["wb-scene.js", "opera.js", "column.js"]) vm.runInNewContext(fs.readFileSync(path.join(ROOT, "public/folio", f), "utf8"), ctx);
  const read = ctx.FOLIO_OPERA as Ply[];
  type Relief = { before: Uint8Array; after: Uint8Array; from: number[]; to: number[]; piece: number; glyph: string; best: number[] | null; tries: number[][] };
  type Moment = { carve: number; move: number; hand: number; ring: number; arrow: number; over: boolean };
  const column = (ctx.F as { column: { reliefs: (g: unknown, r: Ply[]) => Relief[]; moment: (r: Relief, t: number) => Moment; framing: (asp: number, far: number) => number; mount: (el: unknown, plain: (el: unknown) => void) => boolean } }).column;

  const pos = Chess.default(), startFen = fenOf(pos), plies: { san: string; uci: string; fen: string }[] = [], moves: string[][] = [];
  for (const { san } of read) {
    const m = parseSan(pos, san)!;
    moves.push(legalMoves(fenOf(pos)));
    const uci = toStdUci(pos, m);
    pos.play(m);
    plies.push({ san, uci, fen: fenOf(pos) });
  }
  const list = column.reliefs({ startFen, plies }, read);

  it("on a phone or a tablet the monument is seen whole all the time; on a desk the camera comes close to read", () => {
    for (const asp of [390 / 588, 340 / 560]) for (const far of [0, 0.4, 1]) expect(column.framing(asp, far)).toBe(1);
    expect([column.framing(1 / 1.08, 0), column.framing(1 / 1.08, 1)]).toEqual([0, 1]);
  });
  it("is the whole Opera game, with the report's own thresholds and legal corrections", () => {
    expect(pos.isCheckmate()).toBe(true);
    expect(read).toHaveLength(33);
    read.forEach((p, i) => {
      expect(p.judge).toBe(judge(p.loss));
      expect(!!p.best).toBe(!!p.judge);
      for (const u of [...p.tries, ...(p.best ? [p.best] : [])]) expect(moves[i]).toContain(u);
      if (i) expect(p.loss).toBeCloseTo(Math.max(0, (read[i - 1].white - p.white) * (i % 2 ? -1 : 1)), 0);
    });
  });
  it("carves each move on its board and marks only the errors", () => {
    const b5 = list[17];
    expect([b5.glyph, b5.from, b5.to, b5.piece]).toEqual(["??", [1, 6], [1, 4], 7]); // 9…b5, a black pawn
    expect([b5.before[6 * 8 + 1], b5.after[6 * 8 + 1], b5.after[4 * 8 + 1]]).toEqual([7, 0, 7]);
    list.forEach((r, i) => { expect(!!r.glyph).toBe(!!read[i].judge); if (i) expect([...r.before]).toEqual([...list[i - 1].after]); });
  });
  it("moves first, then corrects, and never corrects a good move", () => {
    const at = (r: Relief) => Array.from({ length: 900 }, (_, i) => column.moment(r, i / 100));
    for (const m of at(list[17])) { if (m.ring > 0) expect(m.move).toBe(1); if (m.arrow > 0) expect(m.ring).toBe(1); if (m.over) expect(m.arrow).toBe(1); }
    for (const m of at(list[8])) expect([m.ring, m.arrow]).toEqual([0, 0]);
  });
  it("brings the pencil only to correct, and never in a hurry", () => {
    const run = (r: Relief) => Array.from({ length: 900 }, (_, i) => column.moment(r, i / 100));
    for (const m of run(list[8])) expect(m.hand).toBe(0);
    const b5 = run(list[17]);
    for (const k of ["ring", "arrow"] as const) {
      const drawing = b5.filter((m) => m[k] > 0 && m[k] < 1);
      expect(drawing.length).toBeGreaterThan(100); // over a second a stroke
      for (const m of drawing) expect(m.hand).toBe(1); // on the board from the first point to the last
    }
    b5.forEach((m, i) => { if (i) expect(Math.abs(m.hand - b5[i - 1].hand)).toBeLessThan(0.02); if (m.over) expect(m.hand).toBe(0); });
  });
  it("without WebGL2 it prints the plain page instead", () => {
    let printed = 0;
    (ctx.F as { classicGame: unknown }).classicGame = () => ({ startFen, plies });
    expect(column.mount({ classList: { add() {}, remove() {} } }, () => printed++)).toBe(false);
    expect(printed).toBe(1);
  });
});

describe("core.js page changes", () => {
  /** core.js with the least of a page it needs: transitions run when the test says so. */
  function page() {
    const el = () => ({ innerHTML: "", style: {}, lang: "", classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, setAttribute() {}, removeAttribute() {}, querySelector: () => null, querySelectorAll: () => [] });
    const main = el(), queued: (() => void)[] = [], scrolls: number[] = [], on: Record<string, ((e: unknown) => void)[]> = {}, found: Record<string, unknown> = {};
    const listen = (k: string, f: (e: unknown) => void) => void (on[k] ||= []).push(f);
    const ctx: Record<string, unknown> = {
      FOLIO_MODEL: { empty: true }, FOLIO_I18N: { en: {}, es: {} }, CERNO_LABELS: {}, IntersectionObserver: class {},
      location: { hash: "#/", search: "" }, navigator: { language: "en" }, localStorage: { getItem: () => null, setItem() {} }, URLSearchParams,
      matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener: listen, scrollTo: (x: number | { top: number }, y: number) => scrolls.push(typeof x === "number" ? y : x.top), scrollY: 0, innerHeight: 900,
      document: { documentElement: el(), body: el(), addEventListener: listen, getElementById: () => main, querySelector: (q: string) => found[q] ?? null, querySelectorAll: () => [],
        startViewTransition: (fn: () => void) => { queued.push(fn); return { finished: Promise.resolve() }; } },
    };
    ctx.window = ctx;
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, "public/folio/core.js"), "utf8"), ctx);
    const F = ctx.F as Record<string, unknown> & { render: () => void; route: (re: RegExp, fn: () => { html: string }) => void };
    for (const k of ["chrome", "mountAll", "flushAfter", "footer"]) F[k] = () => {};
    F.motionOK = () => true;
    return { F, main, queued, scrolls, on, found, go: (h: string) => { (ctx.location as { hash: string }).hash = h; F.render(); } };
  }
  it("a page rendered again before its transition swaps is not overwritten by the older one", () => {
    const { F, main, queued, scrolls, go } = page();
    let ready = false;
    F.route(/^\/$/, () => ({ html: "cover" }));
    F.route(/^\/workbook$/, () => ({ html: ready ? "workbook" : "loading" }));
    F.render();
    expect(main.innerHTML).toBe("cover");
    go("#/workbook"); // queued: the browser swaps a frame later
    ready = true;
    scrolls.length = 0;
    F.render(); // the data arrived first
    queued.forEach((f) => f());
    expect(main.innerHTML).toBe("workbook");
    expect(scrolls).toEqual([0]); // a new page still starts at the top
  });
  it("the classic game is written as chess.js plays it", () => {
    const g = (page().F.classicGame as () => { startFen: string; plies: { san: string; uci: string; fen: string }[] })();
    const ctx: Record<string, unknown> = {};
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, "public/folio/vendor/chess.min.js"), "utf8"), ctx);
    const game = new (ctx.Chess as new () => { fen: () => string; move: (san: string) => { san: string; from: string; to: string; promotion?: string } })();
    expect(g.startFen).toBe(game.fen());
    const played = "e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#"
      .split(" ").map((san) => { const m = game.move(san); return { san: m.san, uci: m.from + m.to + (m.promotion ?? ""), fen: game.fen() }; });
    expect(g.plies.map((p) => ({ ...p }))).toEqual(played);
  });
  it("dates read as a new formatter writes them, in either language and every shape the pages use", () => {
    const { F } = page(), date = F.date as (ms: unknown, o?: Intl.DateTimeFormatOptions) => string;
    const shapes: (Intl.DateTimeFormatOptions | undefined)[] = [undefined, { day: "numeric", month: "short" }, { day: "numeric", month: "long" }, { hour: "2-digit", minute: "2-digit" }];
    for (let round = 0; round < 2; round++) for (const lang of ["en", "es"]) for (const o of shapes) for (const ms of [0, 1704067199000, 1719835200000, 1767225600000]) {
      (F.state as { lang: string }).lang = lang;
      expect(date(ms, o)).toBe(new Intl.DateTimeFormat(lang === "es" ? "es-ES" : "en-GB", o ?? { day: "numeric", month: "short", year: "numeric" }).format(new Date(ms)));
    }
    expect([date(null), date(undefined), date("x")]).toEqual(["", "", ""]);
  });
  it("the three doors navigate directly to study, review and exercises, and scroll to top on the active root", () => {
    const { F, scrolls, on } = page();
    F.t = (k: string) => k;
    const doors = F.doors as (active?: string) => string;
    const current = (a?: string) => /aria-current="true">([^<]*)/.exec(doors(a))![1];
    const went: string[] = [];
    F.go = (h: string) => went.push(h);
    const press = (door: string) => on.click.forEach((f) => f({ target: { closest: (q: string) => (q === "[data-door]" ? { dataset: { door } } : null) } }));
    expect(current()).toBe("cover.door.a");
    expect(current("single")).toBe("cover.door.single");
    expect(current("wb")).toBe("cover.door.b");
    press("top"); // already at #/: scrolls to top without reloading
    expect(scrolls).toEqual([0]);
    expect(went).toEqual([]);
    press("single");
    press("wb");
    expect(went).toEqual(["#/single", "#/workbook"]);
  });
});

describe("motion.js, the solution", () => {
  type Plan = { step: number; moves: number[]; key: number; notes: number[] };
  const classes = new Set(["mo"]), timers: (() => void)[] = [];
  const ctx: Record<string, unknown> = {
    F: { state: { lang: "en" } }, document: { documentElement: { classList: { contains: (c: string) => classes.has(c), add() {}, remove() {}, toggle() {} } }, addEventListener() {}, querySelectorAll: () => [] },
    IntersectionObserver: class {}, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), setTimeout: (f: () => void) => timers.push(f),
  };
  ctx.window = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, "public/folio/motion.js"), "utf8"), ctx);
  const solution = (ctx.F as { solution: { blank: string; plan: (m: number, n: number) => Plan; write: (el: unknown, text: string, still?: boolean) => void } }).solution;
  /** A box with one move and one note, counting what is done to it. */
  const box = () => {
    const node = () => ({ classList: { add: (c: string) => cls.push(c) }, style: { setProperty() {} } }), cls: string[] = [], move = node(), note = node();
    return { cls, dataset: {} as Record<string, string>, innerHTML: solution.blank, writes: 0, style: { setProperty() {} }, children: [node(), note], classList: { add: (c: string) => cls.push(c), remove() {} }, removeAttribute() {}, querySelectorAll: () => [move], querySelector: () => null, insertAdjacentHTML() {} };
  };
  it("says nothing before it is given: only blank lines", () => {
    expect(solution.blank.replace(/<[^>]*>/g, "").trim()).toBe("");
  });
  it("writes one move after another and is over in under two seconds, however long the line", () => {
    for (const n of [0, 1, 4, 8, 20]) {
      const p = solution.plan(n, 5);
      p.moves.forEach((d, i) => { if (i) expect(d - p.moves[i - 1]).toBe(p.step); }); // the pen never writes two at once
      if (n) expect(p.key).toBeGreaterThanOrEqual(p.moves[0] + p.step); // underlined once written
      expect(Math.max(...p.moves.map((d) => d + p.step), ...p.notes.map((d) => d + 420))).toBeLessThan(2000);
    }
  });
  it("is written once, and without acting it out when it was already known or motion is off", () => {
    const a = box();
    solution.write(a, "one"); solution.write(a, "two");
    expect([a.innerHTML, a.cls.filter((c) => c === "ink").length]).toEqual(["one", 1]);
    const b = box(); solution.write(b, "one", true);
    expect(b.cls).toEqual(["key"]);
    classes.delete("mo"); const c = box(); solution.write(c, "one");
    expect(c.cls).toEqual(["key"]);
  });
});

describe("wb-art.js, the piece that names a level", () => {
  it("is laid twice, engraved and in ink, and both are the same piece", () => {
    const F: Record<string, unknown> = { piecePath: () => "p" };
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, "public/folio/wb-art.js"), "utf8"), { window: { F } });
    const src = (h: string) => /src="p\/([wb])(\w)\.svg"/.exec(h)!.slice(1);
    const names = Array.from({ length: 7 }, (_, i) => [src((F.rankPiece as (i: number) => string)(i)), src((F.rankInk as (i: number) => string)(i))]);
    for (const [w, b] of names) expect([w[0], b[0], w[1]]).toEqual(["w", "b", b[1]]);
  });
});

describe("cerno.js, a study without a profile", () => {
  const src = fs.readFileSync(path.join(ROOT, "public/folio/cerno.js"), "utf8");
  const [en, es] = [...src.matchAll(/"lv\.none": (\(p\) => .*),\n/g)].map((m) => vm.runInNewContext(m[1]) as (p: object) => string);
  it("asks for more games only when they are really missing", () => {
    for (const f of [en, es]) {
      expect(f({ min: 30, blitz: 12 })).toMatch(/30.*12/);
      for (const blitz of [30, 96]) expect(f({ min: 30, blitz })).not.toMatch(/\d/);
      expect(f({ min: 30, blitz: 96, reduced: true })).toContain("WebGPU");
    }
  });
});
