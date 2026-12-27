import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { singleFixture, singlePeers } from "@/core/__tests__/fixtures/single";
import { sampleStudy } from "@/core/__tests__/fixtures/study";
import { buildSingleGame, type SingleGame } from "@/core/single-game";
import { eloLadder } from "@/core/folio-data";
import { FOLIO_SCRIPTS } from "../host";

const script = (name: string) => fs.readFileSync(path.resolve(__dirname, "../../../public/folio", name), "utf8");
interface Page { html: string; doors: string; after: (root: unknown) => void }
type BoardInput = { onMove: (from: string, to: string) => void };
function openPage(lang: string, game?: SingleGame, study = false, seat?: string) {
  function element() {
    return {
      innerHTML: "", style: {}, dataset: {}, value: "", hidden: false, getBoundingClientRect: () => ({ top: 0, bottom: 1, height: 1 }), onclick: () => {}, onsubmit: (() => {}) as (e: unknown) => void, replaceChildren() {}, elements: { username: {} }, setAttribute() {}, removeAttribute() {},
      classList: { add() {}, toggle() {}, replace() {}, contains: () => false }, addEventListener() {},
      querySelector: (q: string) => at(q), querySelectorAll: () => [],
    };
  }
  const elements = new Map<string, ReturnType<typeof element>>();
  function at(q: string): ReturnType<typeof element> {
    if (!elements.has(q)) elements.set(q, element());
    return elements.get(q)!;
  }
  const location = { hash: "#/single", search: "?lang=" + lang, replace(hash: string) { this.hash = hash; } };
  const app: Record<string, unknown> = {};
  const ctx: Record<string, unknown> = {
    CERNO_SINGLE: game, CERNO_DATA: study ? sampleStudy() : null, CernoApp: app, URLSearchParams, AbortController, scrollTo() {}, setTimeout, clearTimeout,
    navigator: { language: lang }, location, addEventListener() {},
    document: { documentElement: element(), getElementById: at, addEventListener() {}, removeEventListener() {}, querySelector: () => null },
    localStorage: { getItem: (key: string) => key === "cernod.singleSeat" && seat ? JSON.stringify(seat) : null },
    matchMedia: () => ({ matches: true, addEventListener() {} }),
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  const files = ["vendor/chess.min.js", "labels.js", "board-folio.js", "i18n.js", "model.js", "core.js", "icons.js", "views.js", "single.js", "wb-data.js", "workbook.js"];
  for (const f of FOLIO_SCRIPTS.filter((f) => files.includes(f))) vm.runInContext(script(f), ctx, { filename: f });
  const F = ctx.F as {
    lbl: (key: string) => string; render: () => void;
    routes: [RegExp, (...args: string[]) => Page][]; boards: unknown[]; store: { get: (name: string) => unknown };
    coverState?: { user: string; n: number; src: string };
  };
  // Only the rendered board and DOM are replaced. Use the actual routes, notation,
  // trainer move handling, chess.js, inspector and figure builder.
  let input: BoardInput | null = null;
  F.boards.push({ input: (cfg: BoardInput | null) => { input = cfg; }, stopLine() {}, setFen() {}, highlight() {}, pencil() {} });
  const page = (route: string) => {
    for (const [pattern, render] of F.routes) {
      const match = route.match(pattern);
      if (match) return render(...match.slice(1));
    }
    throw new Error("Missing route " + route);
  };
  const dict = ctx.FOLIO_I18N as Record<string, Record<string, string>>;
  return { page, at, F, dict, app, label: F.lbl, location, move: (uci: string) => input!.onMove(uci.slice(0, 2), uci.slice(2, 4)) };
}

describe("standalone single-game pages", () => {
  for (const lang of ["en", "es"]) {
    it("offers all three input paths, with no study required, in " + lang, () => {
      const { page, at, F, dict, location } = openPage(lang);
      F.store.get = () => ({ user: '"><img src=x>', src: "lichess" });
      const p = page("/single");
      expect(p).toMatchObject({ noDock: true, noRibbon: true, noHead: true, standalone: true });
      expect(p.html).toContain(dict[lang]["sg.title"]);
      expect(p.html).toContain('data-src="lichess" aria-pressed="true"');
      expect(p.html).toContain("&quot;&gt;&lt;img");
      expect(p.html).not.toContain("#/contents");
      expect(p.html).toContain("https://lichess.org/");
      expect(p.html).toContain("<textarea");
      expect(p.html).toContain('data-side="black"');
      expect(p.doors).toContain('data-door="single" aria-current="true"');
      expect(p.doors.match(/data-door=/g)).toHaveLength(3);
      location.hash = "#/single/train/1";
      const missing = page("/single/train/1");
      expect(missing.html).toContain("data-paste");
      missing.after(at("main"));
      expect(location.hash).toBe("#/single");
    });

    it("uses the reviewed game's scale, exercise, links and both colours in " + lang, async () => {
      const a = singleFixture("lichess"), peers = singlePeers(a);
      a.game.white.name = "<img onerror=alert(1)>";
      a.game.url = "javascript:alert(1)";
      const g = buildSingleGame(a, peers);
      g.opening.name = "<script>unsafe()</script>";
      g.ladder = await eloLadder([{ gameId: g.id, ply: 5, why: "exercise" }], [a], peers.decisions, {
        bothSides: true, model: peers.model, predict: async (q) => q.map(() => ({ policy: { d2d4: 0.8, c3d5: 0.2 }, wdl: [0, 1, 0] })),
      });
      const { page, at, F, dict, move } = openPage(lang, g, true);
      const review = page("/single");
      expect(review.html).toContain("#/contents");
      expect(review.html).toContain("#/single/train/1");
      expect(review.html).not.toMatch(/<img|<script|javascript:|#\/finding|#\/card|undefined|NaN|sg\.\w/);
      expect(review.html).toContain("&lt;script&gt;");
      expect(review.html.match(/class="var"/g)).toHaveLength(2);
      expect(review.html.match(/data-nav=/g)).toHaveLength(5);
      review.after(at("main"));
      const inspect = at(".sg-inspect").innerHTML;
      expect(inspect).toContain(dict[lang]["sg.hanging_piece"]);
      expect(inspect).toContain("1450");
      expect(inspect).toContain("Lichess");
      expect(inspect).not.toMatch(/Chess.com|your rating then|tu Elo entonces|NaN|undefined|sg\.\w/);
      expect(inspect).toContain("mfig");
      at("[data-study]").onclick();
      expect(F.coverState).toMatchObject({ src: "lichess", user: a.game.white.name, n: 100 });

      const train = page("/single/train/1");
      expect(train).toMatchObject({ noDock: true, noRibbon: true, noHead: true, standalone: true });
      expect(train.html).toContain('href="#/single"');
      expect(train.html).not.toMatch(/d4|mfig|#\/game\/|#\/exercises|sg\.\w/);
      train.after(at("main"));
      move("d2d4");
      expect(at(".ex-msg").innerHTML).toContain("d4");
      expect(at(".sg-inspect").innerHTML).toContain("mfig");
      expect(at("[data-reveal]").hidden).toBe(true);
    });
  }

  for (const lang of ["en", "es"]) {
    it("marks each recent game with its result and colour, in words too, in " + lang, async () => {
      const { page, at, F, dict, app, label } = openPage(lang);
      F.store.get = () => ({ user: "Alice", src: "lichess" });
      const entry = (result: string, playerColor: string, name: string) => ({
        opening: { eco: "C41", name: "<b>Philidor</b>" },
        game: { result, playerColor, white: { name, rating: 1500 }, black: { name, rating: 1500 }, timeControl: { base: 180, increment: 2 }, endTime: 0 },
      });
      const list = [entry("win", "white", "<img src=x>"), entry("draw", "black", "Bob"), entry("loss", "black", "Carol"), entry("loss", "white", "Dan")];
      app.recentGames = async () => list;
      F.render = () => {}; // The page is read from its route below; there is no DOM to swap.
      page("/single").after(at("main"));
      at("[data-recent]").onsubmit({ preventDefault() {} });
      await new Promise((r) => setTimeout(r));
      const html = page("/single").html;
      const rows = html.match(/<button class="sg-row"[\s\S]*?<\/button>/g)!;
      expect(rows).toHaveLength(4);
      rows.forEach((row, i) => {
        const { result, playerColor } = list[i].game;
        expect(row).toContain(`class="sg-tile ${result}" aria-hidden="true">${{ win: "1", draw: "½", loss: "0" }[result]}<`);
        expect(row).toContain(`<span class="vh">${label("result." + result)}. </span>`);
        expect(row).toContain(`class="sg-pawn ${playerColor}"`);
        expect(row).toContain(`<span class="vh">${dict[lang][playerColor]}. </span>`);
      });
      expect(html).toContain(`<b class="num">2</b> ${dict[lang]["app.losses"]}`);
      expect(html).toContain(`<b class="num">1</b> ${label("result.win").toLowerCase()}`);
      expect(html).not.toMatch(/<img|<b>Philidor|undefined|NaN/);
    });
  }

  it("reloads the selected colour's trainer and leaves the original game result intact", () => {
    const g = buildSingleGame(singleFixture());
    const { page, at, move } = openPage("en", g, false, "black");
    const review = page("/single");
    expect(review.html).toContain('data-seat="black" aria-pressed="true"');
    expect(review.html).toContain("0–1");
    // White lost: its hatched 0 stays with White although Black is selected.
    expect(review.html).toMatch(/data-seat="white"[\s\S]*sg-tile loss[\s\S]*data-seat="black"[\s\S]*sg-tile win/);
    const trainer = page("/single/train/1");
    trainer.after(at("main"));
    move("d8d5");
    expect(at(".ex-msg").innerHTML).toContain("xd5");
    expect(at(".sg-inspect").innerHTML).toContain("No Maia-3 estimate");
  });

  it("defines every literal single-page key in both languages and keeps placeholders identical", () => {
    const { dict } = openPage("es");
    const keys = new Set([...Object.keys(dict.es), ...Object.keys(dict.en)].filter((k) => k.startsWith("sg.") || k.startsWith("cover.door.")));
    for (const m of script("single.js").matchAll(/sg\("([\w.]+)"/g)) keys.add("sg." + m[1]);
    for (const k of keys) {
      expect(dict.en[k], k).toBeTruthy();
      expect(dict.es[k], k).toBeTruthy();
      expect(dict.en[k].match(/\{\w+\}/g)?.sort()).toEqual(dict.es[k].match(/\{\w+\}/g)?.sort());
    }
  });
});
