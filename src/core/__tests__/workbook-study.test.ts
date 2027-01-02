// The workbook and the study are two places: the real interface scripts, run in Node with a saved study,
// must keep #/workbook out of the study's frame and put the recommended exercises inside the study.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import type { FolioData } from "../folio-data";
import { sampleStudy } from "./fixtures/study";

const UI = path.join(__dirname, "../../../public/folio");
const SCRIPTS = ["vendor/chess.min.js", "labels.js", "board-folio.js", "i18n.js", "model.js", "core.js", "icons.js", "views.js", "train.js", "wb-judge.js", "wb-data.js", "wb-art.js", "workbook.js", "sieve.js", "cerno.js", "account.js"];
type Page = { html: string; noDock?: boolean; noRibbon?: boolean; noHead?: boolean; standalone?: boolean; nav?: string; ribbon?: string };
type Folio = { render: () => void; state: { lang: string }; store: { set: (k: string, v: unknown) => void }; routes: [RegExp, (...a: string[]) => Page][]; chrome: (m: Page) => void; footer: (m: Page) => void; t: (k: string, p?: object) => string; solution: { blank: string } };

/** The interface with this study saved (or none); library files come from disk, or fail when `offline`. */
function app(study: FolioData | null, lang = "en", offline = false) {
  const els: Record<string, ReturnType<typeof el>> = {};
  function el() {
    const classes = new Set<string>();
    return {
      innerHTML: "", textContent: "", style: { setProperty() {} } as Record<string, unknown>, dataset: {}, classes, offsetWidth: 0, lastElementChild: null,
      classList: { add: (c: string) => void classes.add(c), remove: (c: string) => void classes.delete(c), contains: (c: string) => classes.has(c), toggle: (c: string, on?: boolean) => void (on ?? !classes.has(c) ? classes.add(c) : classes.delete(c)) },
      setAttribute() {}, removeAttribute() {}, getAttribute: () => null, addEventListener() {}, appendChild() {}, querySelector: (): unknown => el(), querySelectorAll: () => [],
    };
  }
  const body = el(), replaced: string[] = [];
  const ctx: Record<string, unknown> = {
    CERNO_DATA: study && JSON.parse(JSON.stringify(study)), CERNO_ELO: null, console, URLSearchParams, setTimeout, clearTimeout, setInterval, clearInterval,
    location: { hash: "#/", search: "?lang=" + lang, replace: (h: string) => replaced.push(h) }, navigator: { language: "en" }, localStorage: { getItem: () => null, setItem() {} },
    CernoApp: {
      live: { status: "running", startedAt: 1, stages: {}, byId: {} },
      loads: () => ({ initial: "soft", soft: { workers: 1, text: "" }, full: { workers: 1, text: "" } }),
      cloud: { state: { enabled: true, status: "synced", user: { id: "u1", email: "alice@example.com" }, handles: {}, history: [] }, onChange() {} },
    },
    matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {}, scrollY: 0, innerHeight: 900,
    document: { documentElement: el(), body, addEventListener() {}, createElement: el, getElementById: (id: string) => (els[id] ||= el()), querySelector: () => null, querySelectorAll: () => [] },
    fetch: async (url: string) => (offline ? { ok: false, status: 503 } : { ok: true, json: async () => JSON.parse(fs.readFileSync(path.join(UI, url.replace(/^folio\//, "")), "utf8")) }),
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of SCRIPTS) vm.runInContext(fs.readFileSync(path.join(UI, f), "utf8"), ctx, { filename: f });
  const F = ctx.F as Folio;
  // choices made on the page are kept for this visit only
  const kept = new Map<string, unknown>();
  Object.assign(F.store, { get: (k: string, d: unknown) => (kept.has(k) ? kept.get(k) : d), set: (k: string, v: unknown) => void kept.set(k, v) });
  F.solution = { blank: "" }; // motion.js needs a real page
  F.render = () => {}; // files that arrive ask for the page again; here `open` does
  const ask = (p: string) => { for (const [re, fn] of F.routes) { const m = p.match(re); if (m) return fn(...m.slice(1)); } throw new Error("no route " + p); };
  /** The page once its files have arrived, with the frame drawn round it. */
  const open = async (p: string) => {
    for (let i = 0; i < 4; i++) { ask(p); await new Promise((r) => setTimeout(r, 0)); }
    const page = ask(p);
    F.chrome(page);
    F.footer(page);
    return page;
  };
  return { F, open, body, els, replaced };
}
const hrefs = (html: string) => [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
const BAND = "1600-1800"; // blitz 1450 on Chess.com
const study = sampleStudy();

describe("the workbook is a page of its own", () => {
  const PAGES = ["/workbook", `/workbook/${BAND}/defense/1`, `/workbook/${BAND}/defense/done/1`];
  for (const lang of ["en", "es"]) for (const p of PAGES) it(`${p} (${lang}) never wears the study's frame`, async () => {
    const { F, open, body, els } = app(study, lang);
    const page = await open(p);
    expect(page).toMatchObject({ noRibbon: true, noDock: true, noHead: true, standalone: true, showWm: true });
    expect([...body.classes].sort()).toEqual(p === "/workbook" ? ["has-doors", "has-head", "no-dock", "no-ribbon"] : ["has-head", "no-dock", "no-ribbon"]);
    expect(els.deskhead.style.display).toBe("none");
    expect(page.nav ?? page.ribbon).toBeUndefined();
    // unified branded running head: the cover link, one way back to the study, and the three doors on the front page
    expect(page.html).not.toContain("wb-top");
    expect(page.html).not.toContain("wb-mobile-doors");
    expect(els.runhead.classes.has("branded-head")).toBe(true);
    expect(els.runhead.innerHTML).toContain('<a class="wm" href="#/">');
    expect(els.runhead.innerHTML).toContain(F.t("wb.toStudy"));
    expect(hrefs(els.runhead.innerHTML).filter((h) => h === "#/contents")).toHaveLength(1);
    expect(els.runhead.innerHTML.includes('class="doors"')).toBe(p === "/workbook");
    // nor does it close with the study's ex libris
    expect(els.colophon.innerHTML).toContain("Morphy");
    expect(els.colophon.innerHTML).not.toContain("alice");
  });

  it("the front page is the picker and the exercises, the same with a study as without one", async () => {
    const mine = app(study), none = app(null);
    none.F.store.set("wb.band", BAND);
    none.F.store.set("wb.scale", "chesscom_blitz");
    const a = (await mine.open("/workbook")).html, b = (await none.open("/workbook")).html;
    expect(a).toContain('data-pick-band="1600-1800"');
    expect([...a.matchAll(/data-cat="(\w+)"/g)].map((m) => m[1])).toEqual(["defense", "endgame", "strategy", "mixed", "attack"]);
    expect(b).not.toContain(mine.F.t("wb.toStudy"));
    expect(mine.els.runhead.innerHTML).toContain(mine.F.t("wb.toStudy"));
    expect(none.els.runhead.innerHTML).not.toContain(mine.F.t("wb.toStudy"));
    // uids of the diagrams aside, the workbook body is identical with or without a study
    const plain = (h: string) => h.replace(/\bd\d+\b/g, "d");
    expect(plain(a)).toBe(plain(b));
  });

  it("the cover stays focused on the study with the three doors in the running head", async () => {
    const { open, body, els } = app(null, "es");
    const page = await open("/");
    expect([...body.classes].sort()).toEqual(["has-doors", "no-dock", "no-ribbon"]);
    expect(els.runhead.classes.has("branded-head")).toBe(false);
    expect(els.runhead.innerHTML).not.toContain('class="wm"');
    expect(els.runhead.innerHTML).toContain('data-door="top" aria-current="true"');
    expect(els.runhead.innerHTML).toContain('data-door="single"');
    expect(els.runhead.innerHTML).toContain('data-door="wb"');
    expect(page.html).not.toContain("wb-door");
    expect(page.html).not.toContain("cover-also");
  });

  for (const p of ["/account", "/profile"]) it(`${p} stays standalone without the study ribbon even when a study exists`, async () => {
    const { open, body, els } = app(study, "es");
    const page = await open(p);
    expect(page).toMatchObject({ noRibbon: true, noDock: true, noHead: true, standalone: true, showWm: true, hasAccount: true });
    expect([...body.classes].sort()).toEqual(["has-doors", "has-head", "no-dock", "no-ribbon"]);
    expect(els.deskhead.style.display).toBe("none");
    expect(els.runhead.classes.has("branded-head")).toBe(true);
    expect(els.runhead.innerHTML).toContain('<a class="wm" href="#/">');
    expect(els.runhead.innerHTML).toContain('class="doors"');
    expect(els.runhead.innerHTML).toContain('href="#/contents"');
  });

  it("the study's menu and dock lead to its exercises, never to the workbook", async () => {
    const { open, els, body } = app(study);
    await open("/exercises");
    expect([...body.classes]).toEqual([]);
    for (const nav of [els.ribbon, els.dock]) {
      expect(hrefs(nav.innerHTML)).toContain("#/exercises");
      expect(hrefs(nav.innerHTML).filter((h) => h.startsWith("#/workbook"))).toEqual([]);
    }
  });
});

describe("the study recommends workbook exercises beside the player's own", () => {
  const WORDS = { en: ["Exercises for your level", "Exercises from your mistakes", "Open all exercises", "Typical of your level"], es: ["Ejercicios para tu nivel", "Ejercicios con tus errores", "Ver todos los ejercicios", "Típico de tu nivel"] };
  for (const lang of ["en", "es"] as const) it(`#/exercises has both kinds (${lang})`, async () => {
    const { open } = app(study, lang);
    const page = await open("/exercises");
    const [rec, own, whole, basis] = WORDS[lang];
    expect(page).toMatchObject({ nav: "exercises", ribbon: "exercises" });
    expect(page.standalone).toBeUndefined();
    expect(page.html.indexOf(rec)).toBeGreaterThan(-1);
    expect(page.html.indexOf(own)).toBeGreaterThan(page.html.indexOf(rec));
    const links = hrefs(page.html);
    for (const r of [1, 2, 3]) {
      expect(links.filter((h) => new RegExp(`^#/workbook/study/${r}/[1-6]$`).test(h)).length).toBeGreaterThanOrEqual(6);
      expect(links).toContain(`#/preface#rec${r}`); // what it is for
      expect(links).toContain(`#/train/${r}/1`);
    }
    expect(links).toContain("#/exercises/tactics/1");
    // each says what it rests on, and shows the positions
    expect(page.html.split(basis).length - 1).toBeGreaterThanOrEqual(3);
    expect(links.filter((h) => h.startsWith("#/game/"))).toHaveLength(3 * 4);
    // the whole workbook is one link, not its front page
    expect(links.filter((h) => h === "#/workbook")).toHaveLength(1);
    expect(page.html).toContain(whole);
    expect(page.html).not.toMatch(/class="(?:wbp|wbh)\b|undefined|NaN|wb\.\w/);
  });

  for (const lang of ["en", "es"]) it(`the preface offers both under each recommendation (${lang})`, async () => {
    const { F, open } = app(study, lang);
    const { html } = await open("/preface");
    for (const r of [1, 2, 3]) for (const h of [`#/train/${r}/1`, `#/workbook/study/${r}/1`]) expect(hrefs(html)).toContain(h);
    expect(html.split(F.t("wb.study", { n: 6 })).length - 1).toBeGreaterThanOrEqual(3);
    expect(hrefs(html)).toContain("#/exercises");
  });

  it("a recommended exercise stays in the study, and so do its result and its ways out", async () => {
    const { open, body, els } = app(study);
    for (const p of ["/workbook/study/1/6", "/workbook/study/1/done"]) {
      const page = await open(p);
      expect(page).toMatchObject({ nav: "exercises", ribbon: "exercises" });
      expect([...body.classes]).toEqual([]);
      expect(page.html).not.toContain("wb-top");
      expect(hrefs(page.html)).toEqual(expect.arrayContaining(["#/exercises", "#/preface#rec1"]));
      expect(hrefs(page.html)).not.toContain("#/workbook");
      expect(els.colophon.innerHTML).toContain("alice");
    }
    expect(hrefs((await open("/workbook/study/1/6")).html)).toContain("#/workbook/study/1/done");
    expect(hrefs((await open("/workbook/study/1/done")).html)).toContain("#/workbook/study/2/1"); // the next recommendation
  });

  it("a recommendation without exercises goes back to the list", async () => {
    const { open, replaced } = app(study);
    await open("/workbook/study/9/1");
    expect(new Set(replaced)).toEqual(new Set(["#/exercises"]));
  });

  it("without a band it asks for the rating, and shows the exercises once chosen", async () => {
    const { F, open } = app(sampleStudy("bullet"));
    const before = (await open("/exercises")).html;
    expect(before).toContain(F.t("wb.recs.band"));
    expect(before).toContain("#/exercises/tactics/1");
    expect(before).not.toContain("#/workbook/study/");
    F.store.set("wb.band", "1200-1400");
    expect((await open("/exercises")).html).toContain("#/workbook/study/1/1");
  });

  it("if the workbook cannot be loaded it says so with a retry, and the player's own exercises stay", async () => {
    const { F, open } = app(study, "es", true);
    const { html } = await open("/exercises");
    expect(html).toContain(F.t("wb.loadErr"));
    expect(html).toContain("data-wb-retry");
    expect(html).toContain("#/exercises/tactics/1");
  });

  for (const lang of ["en", "es"]) it(`the analysis ends offering the study and its exercises (${lang})`, async () => {
    const cta = /<div class="done-cta" hidden>(.*?)<\/div>/.exec((await app(study, lang).open("/analysing")).html)![1];
    expect(hrefs(cta)).toEqual(["#/contents", "#/exercises"]);
    expect(cta).not.toContain("lvx.");
  });
});

describe("games from a pasted PGN", () => {
  const withIds = (...ids: string[]) => {
    const data = JSON.parse(JSON.stringify(study)) as FolioData;
    ids.forEach((id, i) => { data.games[i].id = id; });
    return data;
  };
  const opens = (data: FolioData, route: string) => app(data).open(route).then((page) => page.html);

  it("writes the id escaped in the games list and the grid", async () => {
    const html = await opens(withIds('pgn:x:alice:bob" data-injected="1:0', 'pgn:x:alice:"><b data-injected>:1'), "/appendix");
    expect(html).toContain("data-id=\"pgn:x:alice:bob&quot; data-injected=&quot;1:0\"");
    expect(html).toContain("data-gid=\"pgn:x:alice:bob&quot; data-injected=&quot;1:0\"");
    expect(html).not.toMatch(/" data-injected|<b data-injected/);
  });

  it("opens a game whose id holds the URL of its site, with and without a ply", async () => {
    const lichess = "pgn:https://lichess.org/abcd1234:2026.12.01:10:00:00:alice:bob:0", live = "chesscom:https://www.chess.com/game/live/123456";
    const data = withIds(lichess, live, "chesscom:plain");
    for (const id of [lichess, live, "chesscom:plain"]) for (const ply of ["", "/3"]) {
      expect(await opens(data, `/game/${id}${ply}`), id + ply).toContain('class="players"');
    }
    expect(await opens(data, "/game/unknown/3")).not.toContain('class="players"');
  });
});
