import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { SCORESHEET, singleFixture, singlePeers } from "@/core/__tests__/fixtures/single";
import { sampleStudy } from "@/core/__tests__/fixtures/study";
import { buildSingleGame, type SingleGame } from "@/core/single-game";
import { lichessGameId, singlePgn } from "@/core/sources";
import { eloLadder } from "@/core/folio-data";
import { FOLIO_SCRIPTS } from "../host";

const script = (name: string) => fs.readFileSync(path.resolve(__dirname, "../../../public/folio", name), "utf8");
interface Page { html: string; doors: string; after: (root: unknown) => void }
type BoardInput = { onMove: (from: string, to: string) => void };
function openPage(lang: string, game?: SingleGame, study = false, seat?: string) {
  function element() {
    return {
      innerHTML: "", style: {}, dataset: {}, value: "", hidden: false, getBoundingClientRect: () => ({ top: 0, bottom: 1, height: 1 }), onclick: () => {}, onsubmit: (() => {}) as (e: unknown) => void, replaceChildren() {}, oninput() {}, focus() {}, remove() {}, getAttribute: () => null, setAttribute() {}, removeAttribute() {},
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
    document: { body: element(), documentElement: element(), getElementById: at, addEventListener() {}, removeEventListener() {}, querySelector: () => null },
    localStorage: { getItem: (key: string) => key === "cernod.singleSeat" && seat ? JSON.stringify(seat) : null },
    matchMedia: () => ({ matches: true, addEventListener() {} }),
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  const files = ["vendor/chess.min.js", "labels.js", "board-folio.js", "i18n.js", "model.js", "core.js", "icons.js", "views.js", "single.js", "wb-data.js", "workbook.js"];
  for (const f of FOLIO_SCRIPTS.filter((f) => files.includes(f))) vm.runInContext(script(f), ctx, { filename: f });
  const F = ctx.F as {
    lbl: (key: string) => string; render: () => void; chrome: (p: Page) => void;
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
      F.chrome(p);
      expect(at("runhead").innerHTML).not.toContain("#/contents");
      expect(at("runhead").innerHTML.match(/class="doors"/g)).toHaveLength(1);
      expect(p.html).not.toMatch(/sg-head|sg-home|class="doors"|sg-columns|<textarea|data-side|sg-seat/);
      expect(p.html.match(/<form /g)).toHaveLength(1);
      expect(p.html).toContain('class="cover-form" data-recent');
      expect(p.html).toContain('class="cover-sites"');
      expect(p.html).toContain('class="cover-user"');
      expect(p.html).toContain('aria-expanded="false"');
      expect(p.html).toContain(lang === "es" ? "Pegar PGN o enlace" : "Paste PGN or link");
      expect(p.html).toContain(`class="btn primary">${lang === "es" ? "Buscar partidas" : "Find games"}`);
      expect(p.html).toContain(lang === "es" ? "Stockfish 19 y Maia-3 en ambos bandos" : "Stockfish 19 and Maia-3 on both sides");
      expect(p.doors).toContain('data-door="single" aria-current="true"');
      expect(p.doors.match(/data-door=/g)).toHaveLength(3);
      F.render = () => {}; // Read the updated markup from the real route after each click.
      p.after(at("main"));
      at(".cover-paste").onclick();
      const paste = page("/single");
      expect(paste.html.match(/<form /g)).toHaveLength(1);
      expect(paste.html).toContain("https://lichess.org/");
      expect(paste.html).toContain("<textarea");
      expect(paste.html).toContain('aria-expanded="true"');
      expect(paste.html).toContain(lang === "es" ? "Cerrar" : "Close");
      expect(paste.html).toContain(`class="btn primary">${lang === "es" ? "Analizar" : "Analyse"}`);
      expect(paste.html).not.toMatch(/data-recent|cover-user|aria-pressed="true"|data-side|sg-seat|matching username|Si el usuario coincide/);
      expect(dict[lang]["sg.match"]).toBeUndefined();
      location.hash = "#/single/train/1";
      const missing = page("/single/train/1");
      expect(missing.html).toContain("data-paste");
      missing.after(at("main"));
      expect(location.hash).toBe("#/single");
    });

    it("keeps the name and PGN on toggle and passes the white fallback in " + lang, async () => {
      const { page, at, F, app, dict } = openPage(lang);
      const mount = () => page("/single").after(at("main"));
      F.render = mount;
      mount();
      at("[name=username]").value = "Bob";
      at("[name=username]").oninput();
      at(".cover-paste").onclick();
      at("#sg-pgn").value = SCORESHEET;
      at("#sg-pgn").oninput();
      at(".cover-paste").onclick();
      expect(page("/single").html).toContain('value="Bob"');
      at(".cover-paste").onclick();
      expect(page("/single").html).toContain("[Black &quot;Bob&quot;]");
      const inputs: { user: string; side: "white" | "black"; text: string }[] = [];
      app.reviewSingle = async (input: typeof inputs[number]) => {
        inputs.push(input);
        if (input.text.startsWith("https:")) lichessGameId(input.text);
        throw new Error("Offline");
      };
      for (const text of [SCORESHEET, "https://lichess.org/abcd1234", "https://www.chess.com/game/live/1"]) {
        at("#sg-pgn").value = text;
        at("#sg-pgn").oninput();
        at(".cover-form").onsubmit({ preventDefault() {} });
        await new Promise((r) => setTimeout(r));
        expect(inputs.at(-1)).toEqual({ user: "Bob", side: "white", text });
      }
      const input = inputs[0];
      expect(singlePgn(input.text, input.user, input.side).playerColor).toBe("black");
      expect(singlePgn(input.text, "SomeoneElse", input.side).playerColor).toBe("white");
      expect(page("/single").html).toContain(dict[lang]["sg.chesscom_url"]);
      expect(dict[lang]["sg.chesscom_url"]).not.toMatch(/above|arriba/);
      at(".cover-paste").onclick();
      expect(page("/single").html).not.toContain('role="alert"');
    });

    it("labels anonymous seats in " + lang, () => {
      const game = buildSingleGame(singleFixture());
      game.white.name = "?";
      game.black.name = " ";
      const { page, dict } = openPage(lang, game);
      const html = page("/single").html;
      for (const c of ["white", "black"]) expect(html).toContain(`class="sg-name">${dict[lang][c]}</span>`);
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
      F.chrome(review);
      expect(at("runhead").innerHTML).toContain('href="#/contents"');
      expect(at("runhead").innerHTML).toContain(lang === "es" ? "Volver al estudio" : "Back to study");
      expect(review.html).not.toMatch(/#\/contents|sg-head|sg-home/);
      const seats = review.html.match(/<button type="button" class="sg-side"[\s\S]*?<\/button>/g)!;
      expect(seats).toHaveLength(2);
      expect(seats[0]).toContain('class="sg-name">&lt;img onerror=alert(1)&gt;</span>');
      expect(seats[1]).toContain('class="sg-name">Bob</span>');
      expect(seats[0]).toContain(`<b class="num">1</b> ${F.lbl("judg.blunder")}`);
      expect(seats[0]).toContain(`<b class="num">0</b> ${dict[lang]["sg.inaccuracy"]}`);
      for (const seat of seats) {
        expect(seat).toContain("sg-marks");
        expect(seat).toContain("sg-accuracy");
        expect(seat).toContain("sg-counts");
      }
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
      expect(inspect).toContain(lang === "es" ? "Jugadores de blitz de Lichess con un Elo equivalente a 1450" : "Lichess blitz players at the equivalent of 1450");
      expect(inspect).toContain(lang === "es" ? "probabilidad de acierto del grupo" : "this group’s chance of a good move");
      expect(inspect).toContain(dict[lang]["sg.lowerBound"]);
      expect(dict[lang]["sg.lowerBound"]).toContain(lang === "es" ? "menos de 5 puntos" : "less than 5 win percentage points");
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
      at(".cover-form").onsubmit({ preventDefault() {} });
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
      expect(html.indexOf("sg-tally")).toBeLessThan(html.indexOf("sg-recent"));
      page("/single").after(at("main"));
      at(".cover-paste").onclick();
      const paste = page("/single");
      expect(paste.html).not.toMatch(/sg-tally|sg-recent|data-game=/);
      paste.after(at("main"));
      at(".cover-paste").onclick();
      const restored = page("/single");
      expect(restored.html).toBe(html);
      restored.after(at("main"));
      at("[name=username]").value = "AnotherPlayer";
      at("[name=username]").oninput();
      expect(page("/single").html).not.toMatch(/sg-tally|sg-recent|data-game=/);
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
