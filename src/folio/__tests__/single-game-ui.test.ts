import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SCORESHEET, singleFixture, singlePeers } from "@/core/__tests__/fixtures/single";
import { sampleStudy } from "@/core/__tests__/fixtures/study";
import { GRADES, type MoveGrade } from "@/core/grades";
import { buildSingleGame, type SingleGame, type SinglePly } from "@/core/single-game";
import { lichessGameId, singlePgn } from "@/core/sources";
import { eloLadder } from "@/core/folio-data";
import { FOLIO_SCRIPTS } from "../files";
import { El } from "./mini-dom";

const script = (name: string) => fs.readFileSync(path.resolve(__dirname, "../../../public/folio", name), "utf8");
interface Page { html: string; doors: string; after: (root: unknown) => void }
type BoardInput = { onMove: (from: string, to: string) => void };
interface BoardSpec { tone?: string; glyph?: { sq: string; text?: string; grade?: string }; pencil?: { from: string; to: string }[]; ink?: unknown[]; rings?: string[] }
function openPage(lang: string, game?: SingleGame, study = false, seat?: string) {
  function element() {
    return {
      innerHTML: "", style: {}, dataset: {}, value: "", hidden: false, getBoundingClientRect: () => ({ top: 0, bottom: 1, height: 1 }), onclick: () => {}, onsubmit: (() => {}) as (e: unknown) => void, replaceChildren() {}, oninput() {}, focus() {}, remove() {}, getAttribute: () => null, setAttribute() {}, removeAttribute() {},
      classList: { add() {}, toggle() {}, replace() {}, contains: () => false }, addEventListener() {},
      querySelector: (q: string) => at(q), querySelectorAll: (...args: [string]): unknown[] => (args.length ? [] : []),
    };
  }
  const keys = new Set<(e: unknown) => void>();
  const elements = new Map<string, ReturnType<typeof element>>();
  function at(q: string): ReturnType<typeof element> {
    if (!elements.has(q)) elements.set(q, element());
    return elements.get(q)!;
  }
  const session = new Map<string, string>();
  const location = { hash: "#/single", search: "?lang=" + lang, replace(hash: string) { this.hash = hash; } };
  const app: Record<string, unknown> = { prepareReview() {}, dropReview() {} };
  const ctx: Record<string, unknown> = {
    CERNO_SINGLE: game, CERNO_DATA: study ? sampleStudy() : null, CernoApp: app, URLSearchParams, AbortController, scrollTo() {}, innerWidth: 1280, innerHeight: 800,
    history: { replaceState: (_: unknown, __: string, url: string) => { F.address = url; location.hash = url; } }, setTimeout, clearTimeout,
    navigator: { language: lang }, location, addEventListener() {},
    document: { body: element(), documentElement: element(), getElementById: at, querySelector: () => null,
      get activeElement() { return El.focused; },
      addEventListener: (type: string, fn: (e: unknown) => void) => { if (type === "keydown") keys.add(fn); }, removeEventListener: (_: string, fn: (e: unknown) => void) => keys.delete(fn) },
    localStorage: { getItem: (key: string) => key === "cernod.singleSeat" && seat ? JSON.stringify(seat) : null },
    sessionStorage: {
      getItem: (key: string) => session.get(key) ?? null,
      setItem: (key: string, value: string) => void session.set(key, value),
      removeItem: (key: string) => void session.delete(key),
    },
    matchMedia: () => ({ matches: true, addEventListener() {} }),
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  const files = ["vendor/chess.min.js", "labels.js", "board-folio.js", "i18n.js", "model.js", "core.js", "icons.js", "views.js", "single.js", "wb-data.js", "workbook.js"];
  for (const f of FOLIO_SCRIPTS.filter((f) => files.includes(f))) vm.runInContext(script(f), ctx, { filename: f });
  const F = ctx.F as {
    lbl: (key: string) => string; render: () => void; chrome: (p: Page) => void;
    labelRows: (a: number[], b: number[], top: number, bottom: number) => [number, number]; chance: (p: number) => string;
    routes: [RegExp, (...args: string[]) => Page][]; boards: unknown[]; pending: Record<string, { orientation?: string; p: { orientation: string } }>; store: { get: (name: string) => unknown };
    cleanups: (() => void)[]; address?: string; coverState?: { user: string; n: number; src: string };
  };
  // Only the rendered board and DOM are replaced. Use the actual routes, notation,
  // trainer move handling, chess.js, inspector and figure builder.
  let input: BoardInput | null = null;
  const board = {
    orientation: "white", fen: "", pen: element(), flip() { this.orientation = this.orientation === "white" ? "black" : "white"; }, setFen(fen: string) { this.fen = fen; },
    input: (cfg: BoardInput | null) => { input = cfg; },
    squares: {} as Record<string, string>, spec: {} as BoardSpec,
    highlight(squares: Record<string, string>) { this.squares = squares; }, pencil(spec: BoardSpec) { this.spec = spec; },
    // A line stays on the board until the test ends it, or until the page stops it as the real board does.
    _lineToken: null as symbol | null, end: null as ((whole: boolean) => void) | null,
    playLine(fen: string, moves: string[]) {
      const token = this._lineToken = Symbol();
      this.fen = "line " + moves.join(" ");
      return new Promise<boolean>((r) => { this.end = (whole) => r(whole && this._lineToken === token); });
    },
    stopLine() { this._lineToken = null; },
  };
  F.boards.push(board);
  const page = (route: string) => {
    for (const [pattern, render] of F.routes) {
      const match = route.match(pattern);
      if (match) return render(...match.slice(1));
    }
    throw new Error("Missing route " + route);
  };
  // The same page as real elements, wired by its own script. Boards take the side the page asks for.
  const mount = (route: string) => {
    const p = page(route), root = new El("main");
    root.innerHTML = p.html;
    const dia = F.pending[root.querySelector("[data-dia]")!.dataset.dia];
    board.orientation = dia.orientation || dia.p.orientation;
    keys.clear();
    p.after(root);
    const $ = (q: string) => {
      const el = root.querySelector(q);
      if (!el) throw new Error("Not on the page: " + q);
      return el;
    };
    const press = (key: string, target: El = root) => keys.forEach((fn) => fn({ key, target, preventDefault() {} }));
    return { $, all: (q: string) => root.querySelectorAll(q), press, text: (q: string) => $(q).textContent.replace(/\s+/g, " ").trim() };
  };
  const dict = ctx.FOLIO_I18N as Record<string, Record<string, string>>;
  return { ctx, page, mount, board, at, F, dict, app, label: F.lbl, location, session, move: (uci: string) => input!.onMove(uci.slice(0, 2), uci.slice(2, 4)) };
}

describe("standalone single-game pages", () => {
  for (const lang of ["en", "es"]) {
    it("offers all three input paths, with no study required, in " + lang, () => {
      const { page, at, F, dict, location } = openPage(lang);
      F.store.get = () => ({ user: '"><img src=x>', src: "lichess" });
      const p = page("/single");
      expect(p).toMatchObject({ noDock: true, noRibbon: true, noHead: true, standalone: true, showWm: true });
      expect(p.html).toContain(dict[lang]["sg.title"]);
      expect(p.html).toContain('data-src="lichess" aria-pressed="true"');
      expect(p.html).toContain("&quot;&gt;&lt;img");
      expect(p.html).not.toContain("#/contents");
      F.chrome(p);
      expect(at("runhead").innerHTML).not.toContain("#/contents");
      expect(at("runhead").innerHTML).toContain('<a class="wm" href="#/">');
      expect(at("runhead").innerHTML.match(/class="doors"/g)).toHaveLength(1);
      expect(p.html).not.toMatch(/sg-head|sg-home|class="doors"|sg-columns|<textarea|data-side|sg-seat/);
      expect(p.html.match(/<form /g)).toHaveLength(1);
      expect(p.html).toContain('class="cover-form" data-recent');
      expect(p.html).toContain('class="cover-sites"');
      expect(p.html).toContain('class="cover-user"');
      expect(p.html).toContain('aria-expanded="false"');
      expect(p.html).toContain(lang === "es" ? "Pegar PGN o enlace" : "Paste PGN or link");
      expect(p.html).toContain(`class="btn primary">${lang === "es" ? "Buscar partidas" : "Find games"}`);
      expect(p.html).not.toContain('class="lede');
      expect(p.doors).toContain('data-door="single" aria-current="true"');
      expect(p.doors.match(/data-door=/g)).toHaveLength(3);
      expect(p.doors).toContain(lang === "es" ? ">Revisión<" : ">Review<");
      expect(p.doors).toContain(lang === "es" ? ">Ejercicios<" : ">Exercises<");
      expect(p.doors).not.toMatch(/Una partida|Single game|Cuaderno|Workbook/);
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
      location.hash = "#/single/train/1";
      const missing = page("/single/train/1");
      expect(missing.html).toContain("data-paste");
      missing.after(at("main"));
      expect(location.hash).toBe("#/single");
    });

    it("announces a username or a pasted game, and that the person left the form, but not that it opened, in " + lang, () => {
      const { page, at, F, app, location } = openPage(lang);
      const calls: unknown[] = [];
      app.prepareReview = (text = "username") => calls.push(text);
      app.dropReview = () => calls.push("left");
      const leave = () => F.cleanups.splice(0).forEach((fn) => fn());
      F.render = () => { leave(); page("/single").after(at("main")); };
      F.render();
      expect(calls).toEqual([]);
      for (const name of ["", "Bob"]) {
        at("[name=username]").value = name;
        at("[name=username]").oninput();
      }
      expect(calls.splice(0)).toEqual(["username"]);
      at(".cover-paste").onclick();
      at("#sg-pgn").value = SCORESHEET;
      at("#sg-pgn").oninput();
      F.render();
      expect(calls).toEqual([SCORESHEET]);
      location.hash = "#/workbook";
      leave();
      expect(calls).toEqual([SCORESHEET, "left"]);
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
      for (const c of ["white", "black"]) expect(html).toMatch(new RegExp(`data-seat="${c}"[^>]*>\\s*<span class="sg-name">[^\\n]*<span>${dict[lang][c]}</span>`));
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
      const { page, mount, at, F, dict, move } = openPage(lang, g, true);
      const review = page("/single");
      F.chrome(review);
      expect(at("runhead").innerHTML).toContain('href="#/contents"');
      expect(at("runhead").innerHTML).toContain(lang === "es" ? "Volver al estudio" : "Back to study");
      expect(review.html).not.toMatch(/#\/contents|sg-head|sg-home/);
      const seats = review.html.match(/<button type="button" class="sg-side"[\s\S]*?<\/button>/g)!;
      expect(seats).toHaveLength(2);
      expect(seats[0]).toContain("<span>&lt;img onerror=alert(1)&gt;</span>");
      expect(seats[1]).toContain("<span>Bob</span>");
      for (const seat of seats) {
        expect(seat).toContain("sg-seatmark");
        expect(seat).toContain("sg-tile");
        expect(seat).toContain("sg-accuracy");
      }
      for (const k of ["blunder", "mistake", "inaccuracy"] as const) {
        const row = review.html.match(new RegExp(`<tr class="g-${k}">[\\s\\S]*?</tr>`))![0];
        expect(row).toContain(dict[lang]["sg." + k]);
        expect([...row.matchAll(/<td class="num[^"]*">(\d+)<\/td>/g)].map((m) => +m[1])).toEqual([g.sides.white.errors[k], g.sides.black.errors[k]]);
      }
      expect([g.sides.white.errors.blunder, g.sides.white.errors.inaccuracy]).toEqual([1, 0]);
      expect(review.html).toContain("#/single/train/1");
      expect(review.html).not.toMatch(/<img|<script|javascript:|#\/finding|#\/card|undefined|NaN|sg\.\w/);
      expect(review.html).toContain("&lt;script&gt;");
      expect(review.html).not.toMatch(/class="var|class="dia-line"/);
      expect(review.html.match(/data-nav=/g)).toHaveLength(6);
      const { $, press, text } = mount("/single");
      for (let i = 0; i < 5; i++) press("ArrowRight");
      const inspect = text(".sg-inspect");
      expect(inspect).toContain(dict[lang]["sg.hanging_piece"]);
      expect(inspect).toContain("1450");
      expect(inspect).toContain("Lichess");
      expect(inspect).toContain(lang === "es" ? "de los jugadores de blitz de Lichess con un Elo equivalente a 1450" : "of Lichess blitz players at the equivalent of 1450");
      expect(inspect).toContain(lang === "es" ? "probabilidad de acierto del grupo" : "this group’s chance of a good move");
      expect(inspect).toContain(dict[lang]["sg.lowerBound"]);
      expect(dict[lang]["sg.lowerBound"]).toContain(lang === "es" ? "menos de 5 puntos" : "less than 5 win percentage points");
      expect(inspect).not.toMatch(/Chess.com|your rating then|tu Elo entonces|NaN|undefined|sg\.\w/);
      expect($(".sg-inspect").querySelector(".mfig")).toBeTruthy();
      $("[data-study]").click();
      expect(F.coverState).toMatchObject({ src: "lichess", user: a.game.white.name, n: 100 });

      const train = page("/single/train/1");
      expect(train).toMatchObject({ noDock: true, noRibbon: true, noHead: true, standalone: true });
      expect(train.html).toContain('href="#/single"');
      // The solution is not given away. Diagram ids count up, and the fourth one is called d4.
      expect(train.html.replace(/"(?:fig-)?d\d+"/g, "")).not.toMatch(/d4|mfig|#\/game\/|#\/exercises|sg\.\w/);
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
    expect(review.html).toMatch(/class="sg-end"><td colspan="3" class="num">0–1</);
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
    // "g." and the like are completed with a grade.
    const good = GRADES.slice(0, 6), ends: Record<string, string[]> = { "g.": good, "n.": good, "why.": [...good, "none", "equal"] };
    for (const m of script("single.js").matchAll(/sg\((?:[^()"]*\? k : )?"([\w.]+)"/g)) for (const end of ends[m[1]] ?? [""]) keys.add("sg." + m[1] + end);
    expect([...keys]).toEqual(expect.arrayContaining(["sg.g.book", "sg.n.brilliant", "sg.why.great", "sg.why.none"]));
    for (const k of keys) {
      expect(dict.en[k], k).toBeTruthy();
      expect(dict.es[k], k).toBeTruthy();
      expect(dict.en[k].match(/\{\w+\}/g)?.sort()).toEqual(dict.es[k].match(/\{\w+\}/g)?.sort());
    }
  });

  const lost = () => buildSingleGame(singleFixture(), singlePeers(singleFixture()));

  for (const lang of ["en", "es"]) {
    it("opens on the first position with the overview, and the first step opens the moves, in " + lang, () => {
      const { mount, board } = openPage(lang, lost());
      const { $, all, press, text } = mount("/single");
      const open = () => all("[data-tab]").filter((b) => b.attrs["aria-selected"] === "true").map((b) => b.dataset.tab);
      expect(open()).toEqual(["overview"]);
      expect([$("#sg-overview").hidden, $("#sg-moves").hidden]).toEqual([false, true]);
      expect(board.fen).toMatch(/^rnbqkbnr\/pppppppp\/8\/8\/8\/8\/PPPPPPPP\/RNBQKBNR w/);
      expect(all(".mv.cur")).toHaveLength(0);
      expect(["first", "prev", "next", "last"].map((k) => $(`[data-nav="${k}"]`).attrs["aria-disabled"])).toEqual(["true", "true", "false", "false"]);
      expect(all("[data-tab]").map((b) => b.textContent)).toEqual(lang === "es" ? ["Resumen", "Jugadas"] : ["Overview", "Moves"]);
      expect(text("[data-start]")).toBe(lang === "es" ? "Empezar revisión" : "Start review");
      expect(text("[data-practise]")).toBe(lang === "es" ? "Practica con blancas (1)" : "Practise as White (1)");
      expect(text(".sg-kicker")).toBe(lang === "es" ? "Practicar con" : "Practise as");
      expect($(".sg-seats").attrs["aria-labelledby"]).toBe($(".sg-kicker").attrs.id);
      expect(all(".sg-accuracy").map((e) => e.querySelector("small")!.textContent)).toEqual(Array(2).fill(lang === "es" ? "precisión" : "accuracy"));
      expect(text(".sg-bridge")).toContain(lang === "es" ? "últimas 100 partidas" : "last 100 games");

      $("[data-start]").click();
      expect(open()).toEqual(["moves"]);
      expect([$("#sg-overview").hidden, $("#sg-moves").hidden]).toEqual([true, false]);
      expect(all(".mv.cur").map((b) => b.dataset.ply)).toEqual(["1"]);
      expect(text(".sg-verdict")).toContain("1.h3");
      $('[data-tab="overview"]').click();
      expect(open()).toEqual(["overview"]);
      press("ArrowRight");
      expect(open()).toEqual(["moves"]);
      expect(all("[aria-current=\"true\"]").map((b) => b.dataset.ply)).toEqual(["2"]);
    });

    it("keeps Maia's curve closed under one line about the population in " + lang, async () => {
      const a = singleFixture("lichess"), peers = singlePeers(a), g = buildSingleGame(a, peers);
      g.ladder = await eloLadder([{ gameId: g.id, ply: 5, why: "exercise" }], [a], peers.decisions, {
        bothSides: true, model: peers.model, predict: async (q) => q.map(() => ({ policy: { d2d4: 0.8, c3d5: 0.2 }, wdl: [0, 1, 0] })),
      });
      const { $, all, press } = openPage(lang, g).mount("/single");
      expect(all(".sg-elo-drawer")).toHaveLength(0);
      for (let i = 0; i < 5; i++) press("ArrowRight");
      const drawer = $(".sg-elo-drawer");
      expect(drawer.tag).toBe("details");
      expect(drawer.getAttribute("open")).toBeNull();
      expect(all(".mfig")).toEqual(drawer.querySelectorAll(".mfig")); // the figure is nowhere else
      const line = drawer.querySelector("summary")!.textContent;
      expect(line).toMatch(lang === "es" ? /^Maia-3: el 80\s% de los jugadores de blitz de Lichess con un Elo equivalente a 1450 acierta aquí, entre las jugadas evaluadas\. Por Elo$/
        : /^Maia-3: 80% of Lichess blitz players at the equivalent of 1450 find a good move here, among evaluated moves\. By rating$/);
      press("ArrowLeft");
      expect(all(".sg-elo-drawer")).toHaveLength(0);
    });
  }

  it("moves the evaluation bar with the game, from White's side, and turns it with the board", () => {
    const g = lost();
    g.plies[6].score = { mate: -2 };
    const { mount, board } = openPage("en", g, false, "white");
    const { $, all, press, text } = mount("/single");
    const gauge = $(".sg-gauge");
    const read = () => [text(".sg-gauge"), gauge.dataset.bottom, gauge.dataset.leader, gauge.querySelector("i")!.style.transform];
    const fill = (at: number) => `scaleY(${g.winCurve[at] / 100})`;
    expect(gauge.attrs).toMatchObject({ role: "meter", "aria-label": "Stockfish evaluation", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": "50" });
    expect(read()).toEqual(["0.0", "white", "white", "scaleY(0.5)"]);
    press("End");
    expect(read()).toEqual(["M2", "white", "white", fill(7)]);
    press("Home");
    for (let i = 0; i < 5; i++) press("ArrowRight");
    expect(g.plies[4].score).toEqual({ cp: -250 });
    expect(g.winCurve[5]).toBeLessThan(50);
    expect(read()).toEqual(["−2.5", "white", "black", fill(5)]);
    expect(gauge.attrs["aria-valuenow"]).toBe(String(Math.round(g.winCurve[5])));
    expect(gauge.attrs["aria-valuetext"]).toContain("−2.5 · White");
    expect(text(".sg-eval")).toBe("−2.5");

    // White at the bottom: White's plate is the lower one. Turned, everything turns except whose advantage it is.
    expect(all(".sg-who").map((e) => e.textContent)).toEqual(["Bob 1550", "Alice 1450"]);
    press("f");
    expect(board.orientation).toBe("black");
    expect(read()).toEqual(["−2.5", "black", "black", fill(5)]);
    expect(all(".sg-who").map((e) => e.textContent)).toEqual(["Alice 1450", "Bob 1550"]);
    $('[data-nav="flip"]').click();
    expect(gauge.dataset.bottom).toBe("white");
  });

  it("steps with the arrows, Home, End and f, but not while typing", () => {
    const g = lost();
    const { $, all, press } = openPage("en", g).mount("/single");
    const at = () => +(all(".mv.cur")[0]?.dataset.ply || 0);
    press("ArrowLeft"); expect(at()).toBe(0);
    press("End"); expect(at()).toBe(g.plies.length);
    expect($('[data-nav="last"]').attrs["aria-disabled"]).toBe("true");
    press("ArrowRight"); expect(at()).toBe(g.plies.length);
    press("ArrowLeft"); expect(at()).toBe(g.plies.length - 1);
    press("Home"); expect(at()).toBe(0);
    press("ArrowRight", new El("input")); expect(at()).toBe(0);
    $('[data-nav="err"]').click(); expect(at()).toBe(5);
    $('[data-nav="last"]').click(); expect(at()).toBe(g.plies.length);
    $('.mv[data-ply="2"]').click(); expect(at()).toBe(2);
  });

  it("goes from the win graph to the move under the pointer, and only then leaves the overview", () => {
    const g = lost();
    const { $, all } = openPage("en", g).mount("/single");
    const graph = $("#sg-overview").querySelector("[data-wc]")!, at = () => all(".mv.cur").map((b) => b.dataset.ply);
    graph.emit("pointerdown", { clientX: (584 * 3) / g.plies.length, pointerId: 1 });
    expect(at()).toEqual(["3"]);
    expect($("#sg-overview").hidden).toBe(false);
    graph.emit("pointermove", { clientX: (584 * 4) / g.plies.length });
    expect(at()).toEqual(["4"]);
    graph.emit("pointerup");
    expect([$("#sg-overview").hidden, $("#sg-moves").hidden]).toEqual([true, false]);
    // A press on a mark is that mistake, whatever its exact position.
    const mark = graph.querySelector('[data-jump="5"]')!;
    mark.emit("pointerdown", { clientX: 0, pointerId: 1 });
    mark.emit("pointerup");
    expect(at()).toEqual(["5"]);
  });

  it("writes one row per move with White and Black in two columns and no variations", () => {
    const g = lost();
    const { $, all, press, text } = openPage("en", g).mount("/single");
    const rows = $(".sg-sheet").querySelectorAll("tr").filter((r) => !r.matches(".sg-end"));
    expect(rows).toHaveLength(Math.ceil(g.plies.length / 2));
    rows.forEach((row, i) => {
      expect(row.querySelector("th")!.textContent).toBe(`${i + 1}.`);
      expect(row.querySelectorAll("td")).toHaveLength(2);
      expect(row.querySelectorAll(".mv").map((b) => +b.dataset.ply)).toEqual([2 * i + 1, 2 * i + 2].filter((n) => n <= g.plies.length));
    });
    expect(all(".mv")).toHaveLength(g.plies.length);
    expect($(".sg-sheet").querySelectorAll(".var")).toHaveLength(0);
    // Only computed grades are marked: 2.Nc3 lost more than 5 points on the quick search alone and has none.
    expect(all(".mv").map((b) => b.className.replace("mv", "").trim())).toEqual(["g-book", "g-inaccuracy", "", "g-best", "g-blunder", "g-blunder", "g-best"]);
    expect(all(".mv").map((b) => b.querySelector(".gl")?.textContent)).toEqual([undefined, "?!", undefined, "", "??", "??", ""]);
    expect(all(".mv").map((b) => b.querySelector(".gl")?.querySelector("svg")?.attrs["aria-label"])).toEqual([undefined, undefined, undefined, "Best move", undefined, undefined, "Best move"]);
    expect($(".sg-review").textContent).not.toMatch(/brilliant|great|excellent/i);
    for (let i = 0; i < 5; i++) press("ArrowRight");
    expect(text(".sg-impact")).toMatch(/^3\.d4 was best White \d+% → \d+%$/);
    expect($(".sg-pv").hidden).toBe(true); // the line is written only while it is played on the board
  });

  /* ---------- the nine grades ---------- */
  // The fixture's 2…Nf6 with the evidence of another grade: the page must say it, and nothing more.
  const EVIDENCE: Record<MoveGrade | "none", Partial<SinglePly>> = {
    brilliant: { loss: 0, bestGap: 17.4, sacrifice: 4, line: { uci: ["g8f6", "e2e4"], san: ["Nf6", "e4"] }, second: { uci: ["e7e6"], san: ["e6"] } },
    great: { loss: 0, bestGap: 22.6, line: { uci: ["g8f6", "e2e4"], san: ["Nf6", "e4"] }, second: { uci: ["e7e6"], san: ["e6"] } },
    best: { loss: 0 }, excellent: { loss: 1.8, better: "e6" }, good: { loss: 3.7, better: "e6" }, book: { theory: "Clemenz Opening <b>" },
    inaccuracy: {}, mistake: {}, blunder: {}, none: { loss: 5.4, better: "e6" },
  };
  const praised = GRADES.slice(0, 6);
  const withGrade = (grade: MoveGrade | "none", more: Partial<SinglePly> = {}) => {
    const g = lost();
    Object.assign(g.plies[3], { grade: undefined, loss: undefined }, EVIDENCE[grade], grade === "none" ? {} : { grade }, more);
    return g;
  };
  const WHY: Record<string, Partial<Record<MoveGrade | "none", string>>> = {
    en: {
      brilliant: "Sound sacrifice: gives up material it could have kept. +17% over the second choice, 2…e6",
      great: "The only good move. +23% over the second choice, 2…e6", best: "Stockfish’s first choice.",
      excellent: "Almost the best, 2…e6. −1.8%", good: "Good, though 2…e6 was a little better. −3.7%", book: "Opening theory. Clemenz Opening <b>",
      none: "No grade. The quick search prefers 2…e6, and nothing deeper confirmed it. −5.4%",
    },
    es: {
      brilliant: "Sacrificio correcto: entrega material que podía conservar. +17 % sobre la segunda, 2…e6",
      great: "La única jugada buena. +23 % sobre la segunda, 2…e6", best: "La primera opción de Stockfish.",
      excellent: "Casi la mejor, 2…e6. −1,8 %", good: "Buena, aunque 2…e6 era algo mejor. −3,7 %", book: "Teoría de aperturas. Clemenz Opening <b>",
      none: "Sin calificar. La búsqueda rápida prefiere 2…e6, sin confirmación más profunda. −5,4 %",
    },
  };
  const LABEL: Record<string, string[]> = {
    en: ["Brilliant", "Great move", "Best move", "Excellent", "Good", "Book", "Inaccuracy", "Mistake", "Blunder"],
    es: ["Brillante", "Gran jugada", "Mejor jugada", "Excelente", "Buena", "Libro", "Imprecisión", "Error", "Error grave"],
  };

  for (const lang of ["en", "es"]) it("names each grade on its card with the evidence for it, in " + lang, () => {
    for (const grade of [...praised, "none"] as const) {
      const { $, all, press, text } = openPage(lang, withGrade(grade)).mount("/single");
      for (let i = 0; i < 4; i++) press("ArrowRight");
      expect(text(".sg-impact"), grade).toBe(WHY[lang][grade]);
      if (grade === "none") {
        expect([$(".sg-verdict").className, all(".gbadge").filter((b) => b.closest(".sg-verdict")).length, all(".sg-judg").length]).toEqual(["sg-verdict", 0, 0]);
        continue;
      }
      expect($(".sg-verdict").className).toBe("sg-verdict g-" + grade);
      expect($(".sg-verdict").querySelector(".gbadge"), grade).toBeTruthy();
      expect(text(".sg-judg")).toBe(LABEL[lang][GRADES.indexOf(grade)]);
      // A line only where the grade rests on one.
      expect(all("[data-line-kind]").map((b) => b.dataset.lineKind)).toEqual(grade === "brilliant" || grade === "great" ? ["line", "second"] : []);
    }
    const equal = openPage(lang, withGrade("best", { loss: 0.6, better: "e6" })).mount("/single");
    for (let i = 0; i < 4; i++) equal.press("ArrowRight");
    expect(equal.text(".sg-impact")).toBe(lang === "es" ? "Tan buena como la primera opción de Stockfish, 2…e6." : "As good as Stockfish’s first choice, 2…e6.");
    // The errors keep the name the rest of Cerno gives them.
    const { press, text } = openPage(lang, lost()).mount("/single");
    press("ArrowRight"); press("ArrowRight");
    expect(text(".sg-judg")).toBe(LABEL[lang][6]);
    for (let i = 0; i < 3; i++) press("ArrowRight");
    expect(text(".sg-judg")).toBe(LABEL[lang][8]);
  });

  it("replays the line of a great move and the one of the second choice, and marks only the first", () => {
    const { mount, board } = openPage("en", withGrade("great"));
    const { $, press, text } = mount("/single");
    for (let i = 0; i < 4; i++) press("ArrowRight");
    $('[data-line-kind="line"]').click();
    expect([board.fen, text(".sg-playing"), text(".sg-pv")]).toEqual(["line g8f6 e2e4", "Replaying how it goes on…", "2…f6! 3.e4"]);
    $('[data-line-kind="second"]').click();
    expect([board.fen, text(".sg-playing"), text(".sg-pv")]).toEqual(["line e7e6", "Replaying the second choice…", "2…e6"]);
    $('[data-tab="overview"]').click();
    expect([$(".sg-columns").classList.contains("is-replaying"), board._lineToken]).toEqual([false, null]);
  });

  it("marks the move on the board in the colour of its grade: badge and tinted squares, plus a green best-move arrow and no mystery rings on errors", () => {
    for (const grade of praised) {
      const { mount, board } = openPage("en", withGrade(grade)), { press } = mount("/single");
      for (let i = 0; i < 4; i++) press("ArrowRight");
      expect(board.squares).toEqual({ g8: "trail", f6: "tone" });
      expect(board.spec).toEqual({ tone: grade, glyph: { sq: "f6", grade } });
    }
    const { mount, board } = openPage("en", lost()), { press } = mount("/single");
    for (let i = 0; i < 5; i++) press("ArrowRight");
    expect(board.squares).toEqual({ c3: "trail", d5: "tone" });
    expect(board.spec).toMatchObject({
      tone: "blunder",
      glyph: { sq: "d5", grade: "blunder" },
      ink: [{ from: "d2", to: "d4", color: "var(--g-best)" }],
    });
    expect(board.spec.rings).toBeUndefined();
    expect(board.spec.pencil).toBeUndefined();
    // Without a grade, the last move as in the study.
    const bare = openPage("en", withGrade("none")), view = bare.mount("/single");
    for (let i = 0; i < 4; i++) view.press("ArrowRight");
    expect([bare.board.squares, bare.board.spec]).toEqual([{ g8: "last", f6: "last" }, {}]);
  });

  for (const lang of ["en", "es"]) it("spells out concrete tactical lines on the card, and omits them when no tactic was found, in " + lang, () => {
    // Allowed tactic (e.g. discovered attack losing the queen): shows the refutation moves right on the card.
    const allowed = lost(), eAllowed = allowed.plies[4].error!;
    eAllowed.tactic = { tag: "allowed_tactic", motifs: [], material: 5 };
    eAllowed.refutation = ["Bxh2+", "Kxh2", "Rxd1", "Rxd1", "Nf6"];
    const vAllowed = openPage(lang, allowed).mount("/single");
    for (let i = 0; i < 5; i++) vAllowed.press("ArrowRight");
    expect(vAllowed.text(".sg-reason")).toBe(lang === "es" ? "Permite 3…xh2+ 4.xh2 xd1 5.xd1 …" : "Allows 3…xh2+ 4.xh2 xd1 5.xd1 …");
    expect(vAllowed.$(".sg-bestmv").textContent).toBe("3.d4");
    vAllowed.$('[data-line-kind="ref"]').click();
    expect(vAllowed.$(".sg-reason").hidden).toBe(true);

    // Missed tactic: shows the missed best line.
    const missed = lost(), eMissed = missed.plies[4].error!;
    eMissed.tactic = { tag: "missed_tactic", motifs: ["fork"], material: 3 };
    eMissed.bestLine = ["Nxd5", "Bxd2", "Nxf6+", "gxf6"];
    const vMissed = openPage(lang, missed).mount("/single");
    for (let i = 0; i < 5; i++) vMissed.press("ArrowRight");
    expect(vMissed.text(".sg-reason")).toBe(lang === "es" ? "Mejor línea: 3.xd5 xd2 4.xf6+ gxf6" : "Best line: 3.xd5 xd2 4.xf6+ gxf6");

    // Positional / opening error without a computed tactic: no misleading "Allows" line.
    const quiet = lost(), eQuiet = quiet.plies[4].error!;
    delete eQuiet.tactic;
    eQuiet.category = "openings";
    eQuiet.refutation = ["Nf6", "O-O"];
    const vQuiet = openPage(lang, quiet).mount("/single");
    for (let i = 0; i < 5; i++) vQuiet.press("ArrowRight");
    expect(vQuiet.all(".sg-reason")).toHaveLength(0);
  });

  it("draws every badge on the token of its grade, the same on the board and on the page", () => {
    const { ctx } = openPage("en");
    const Board = ctx.CernoBoard as { badge: (grade: string) => string; prototype: { _glyph: (...a: unknown[]) => void } };
    (ctx.document as Record<string, unknown>).createElementNS = (_: string, tag: string) => new El(tag);
    const signs = { brilliant: "!!", great: "!", inaccuracy: "?!", mistake: "?", blunder: "??" } as Record<string, string>;
    const drawn = new Set<string>();
    for (const grade of GRADES) {
      const on = (el: El) => ({ fill: el.querySelector("circle")!.attrs.style.split(";")[0], sign: el.textContent, d: el.querySelector("path")?.attrs.d });
      const page = new El("div"), pen = new El("g");
      page.innerHTML = Board.badge(grade);
      Object.assign(pen, { appendChild: (el: El) => pen.append(el), style: {} });
      Board.prototype._glyph.call({ xy: () => [7, 0] }, pen, "h8", undefined, 0, false, grade);
      expect(on(page)).toMatchObject({ fill: `fill:var(--g-${grade})`, sign: signs[grade] ?? "" });
      expect(on(pen)).toEqual(on(page));
      expect(pen.children[0].attrs.transform).toBe("translate(776 24)"); // whole, on the corner square too
      drawn.add(on(page).sign + on(page).d);
    }
    expect(drawn.size).toBe(8); // excellent and good share the tick, in two colours
  });

  for (const lang of ["en", "es"]) it("counts the good moves of both sides over the errors, in " + lang, () => {
    const g = lost();
    const rows = (game: SingleGame) => openPage(lang, game).mount("/single").$(".sg-tallies").querySelector("tbody")!.querySelectorAll("tr")
      .map((r) => [r.className, ...r.querySelectorAll("td").map((td) => +td.textContent), r.querySelector("th")!.textContent.replace(/^[?!]+/, "")]); // the badge writes its sign
    const names = lang === "es" ? ["Brillantes", "Grandes jugadas", "Mejores", "Excelentes", "Buenas", "De libro", "Imprecisiones", "Errores", "Errores graves"]
      : ["Brilliant", "Great", "Best", "Excellent", "Good", "Book", "Inaccuracies", "Mistakes", "Blunders"];
    const row = (k: MoveGrade, game = g) => ["g-" + k, game.sides.white.grades[k], game.sides.black.grades[k], names[GRADES.indexOf(k)]];
    // The best moves and the errors are always there, at zero too; the rest, when somebody played one.
    expect(g.sides.white.grades.mistake + g.sides.black.grades.mistake).toBe(0);
    expect(rows(g)).toEqual((["best", "book", "inaccuracy", "mistake", "blunder"] as const).map((k) => row(k)));
    const full = lost();
    GRADES.forEach((k, i) => { full.sides.white.grades[k] = i; full.sides.black.grades[k] = 9 - i; });
    expect(rows(full)).toEqual(GRADES.map((k) => row(k, full)));
    const { all } = openPage(lang, full).mount("/single");
    expect(all(".gbadge").filter((b) => b.closest(".sg-tallies"))).toHaveLength(9);
    expect(all("td").filter((td) => td.matches(".none")).map((td) => td.textContent)).toEqual(["0"]);
  });

  it("writes signs, stars and colours on the scoresheet, and nothing on an ordinary move", () => { // the knight is drawn
    const cell = (grade: MoveGrade | "none") => {
      const mv = openPage("en", withGrade(grade)).mount("/single").all(".mv")[3];
      return [mv.className, mv.textContent, !!mv.querySelector(".gl")?.querySelector("svg")];
    };
    expect(([...GRADES, "none"] as const).map(cell)).toEqual([
      ["mv g-brilliant", "f6!!", false], ["mv g-great", "f6!", false], ["mv g-best", "f6", true],
      ["mv g-excellent", "f6", false], ["mv g-good", "f6", false], ["mv g-book", "f6", false],
      ["mv g-inaccuracy", "f6?!", false], ["mv g-mistake", "f6?", false], ["mv g-blunder", "f6??", false], ["mv", "f6", false],
    ]);
  });

  it("marks on both win curves the moves that turned the game, each in its colour, and on the study's only red", () => {
    const g = lost();
    g.plies[2].grade = "mistake"; g.plies[3].grade = "brilliant"; g.plies[6].grade = "great";
    const { all } = openPage("en", g).mount("/single");
    const marks = all("[data-jump]").map((m) => [+m.dataset.jump, m.querySelector("line")!.attrs.style.match(/stroke:([^;]+)/)![1]]);
    const turned = [[3, "mistake"], [4, "brilliant"], [5, "blunder"], [6, "blunder"], [7, "great"]].map(([ply, k]) => [ply, `var(--g-${k})`]);
    expect(marks).toEqual([...turned, ...turned]);
    const game = sampleStudy().games[0], study = openPage("en", undefined, true).page(`/game/${encodeURIComponent(game.id)}/0`).html;
    expect(study).toMatch(/data-jump/);
    expect(study).not.toMatch(/--g-|gbadge|class="[^"]*\bg-(?:best|book|blunder)/);
  });

  it("leaves the study's board as it was: its own marks, no grade and no colour", () => {
    const { mount, board } = openPage("en", undefined, true), study = sampleStudy();
    const game = study.games[0], error = study.errors.find((e) => e.gameId === game.id && e.judgement !== "inaccuracy")!;
    mount(`/game/${encodeURIComponent(game.id)}/${error.ply}`);
    const sq = error.played.uci.slice(2, 4);
    expect(board.squares).toEqual({ [error.played.uci.slice(0, 2)]: "last", [sq]: "last" });
    expect(board.spec.glyph).toEqual({ sq, text: { blunder: "??", mistake: "?" }[error.judgement as "blunder"] });
    expect(board.spec).not.toHaveProperty("tone");
  });

  describe("the palette", () => {
    const css = script("styles.css");
    const tokens = (block: string) => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]]));
    const themes = {
      light: tokens(css.match(/^:root, #pv-book \{([\s\S]*?)^\}/m)![1]),
      dark: tokens(css.match(/^:root\[data-theme="dark"\] \{([\s\S]*?)^\}/m)![1]),
      auto: tokens(css.match(/^@media \(prefers-color-scheme: dark\) \{\n {2}:root:not\(\[data-theme="light"\]\):not\(\[data-theme="dark"\]\) \{([\s\S]*?)^ {2}\}/m)![1]),
    };
    type RGB = number[];
    const light = (x: number) => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    const gamma = (x: number) => x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
    // sRGB from "#rrggbb" or "oklch(L C h)". Out of the gamut is an error: the browser would show another colour.
    const rgb = (value: string): RGB => {
      if (value[0] === "#") return [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16) / 255);
      const [L, C, h] = value.match(/[\d.]+/g)!.map(Number), a = C * Math.cos(h * Math.PI / 180), b = C * Math.sin(h * Math.PI / 180);
      const [l, m, s] = [L + 0.3963377774 * a + 0.2158037573 * b, L - 0.1055613458 * a - 0.0638541728 * b, L - 0.0894841775 * a - 1.291485548 * b].map((x) => x ** 3);
      const linear = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
      for (const x of linear) { expect(x, value).toBeGreaterThan(-0.003); expect(x, value).toBeLessThan(1.003); }
      return linear.map((x) => gamma(Math.min(1, Math.max(0, x))));
    };
    const Y = (c: RGB) => c.map(light).reduce((sum, x, i) => sum + x * [0.2126, 0.7152, 0.0722][i], 0);
    const contrast = (a: RGB, b: RGB) => { const [x, y] = [Y(a), Y(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

    it("is whole in the light, in a chosen night and in the system's, and both nights are the same", () => {
      for (const theme of Object.values(themes)) for (const k of GRADES) expect(theme["g-" + k], k).toBeTruthy();
      expect(themes.auto).toEqual(themes.dark);
      for (const k of GRADES) expect(css).toContain(`.g-${k} { --g: var(--g-${k}); }`);
    });

    for (const name of ["light", "dark"] as const) it("reads at 4.5:1 on the paper, on its own wash and inside its badge, by " + name, () => {
      const theme = themes[name], paper = rgb(theme.paper), wash = parseFloat(theme["g-wash"]) / 100;
      const colours = GRADES.map((k) => rgb(k === "blunder" ? theme.red : theme["g-" + k]));
      expect(theme["g-blunder"]).toBe("var(--red)");
      GRADES.forEach((k, i) => {
        const c = colours[i];
        expect(contrast(c, paper), k + " on paper and in its badge").toBeGreaterThanOrEqual(4.5);
        expect(contrast(c, paper.map((x, j) => c[j] * wash + x * (1 - wash))), k + " on its wash").toBeGreaterThanOrEqual(4.5);
      });
      expect(new Set(colours.map((c) => c.map((x) => x.toFixed(2)).join())).size).toBe(9);
    });
  });

  it("leaves the study's own game page as it was: five controls, its notes in the score, its address per move", () => {
    const { mount, F } = openPage("en", undefined, true);
    const game = sampleStudy().games[0];
    const { $, all, press } = mount(`/game/${encodeURIComponent(game.id)}/0`);
    expect(all("[data-nav]").map((b) => b.dataset.nav)).toEqual(["first", "prev", "next", "err", "flip"]);
    expect(all(".sg-gauge")).toHaveLength(0);
    press("ArrowRight");
    expect(all(".mv.cur").map((b) => b.dataset.ply)).toEqual(["1"]);
    expect($("[data-cur]")).toBeTruthy();
    // The study writes the better line in the score itself, after each of the player's mistakes; the one-game sheet does not.
    const wrong = sampleStudy().errors.filter((e) => e.gameId === game.id && e.judgement !== "inaccuracy");
    expect(wrong.length).toBeGreaterThan(0);
    const variations = $(".score").querySelectorAll(".var");
    expect(variations).toHaveLength(wrong.length);
    variations.forEach((v, i) => expect(v.textContent.replace(/\s+/g, " ").trim()).toMatch(new RegExp(`^\\(${wrong[i].moveNumber}\\.+.+!.*\\)$`)));
    expect(F.address).toBe(`#/game/${encodeURIComponent(game.id)}/1`);
  });

  it("changes whose mistakes are practised without leaving the page or rewriting the result", () => {
    const g = lost();
    const { mount, board } = openPage("en", g, false, "white");
    const { $, all, press } = mount("/single");
    press("ArrowRight");
    $('[data-tab="overview"]').click();
    $('[data-seat="black"]').click();
    expect(all("[data-seat]").map((b) => b.attrs["aria-pressed"])).toEqual(["false", "true"]);
    expect(board.orientation).toBe("black");
    expect($("#sg-overview").hidden).toBe(false);
    expect(all(".mv.cur").map((b) => b.dataset.ply)).toEqual(["1"]);
    expect($('[data-seat="white"]').querySelector(".sg-tile")!.classList.contains("loss")).toBe(true);
    for (const el of all("[data-practise]")) expect(el.textContent).toBe(`Practise as Black (${g.sides.black.exercises.length})`);
  });

  it("shows the clock each side had, and none when the game brings none", () => {
    const g = lost();
    const { $, all, press } = openPage("en", g, false, "white").mount("/single");
    const clocks = () => all(".sg-plate").map((p) => p.querySelector(".sg-clock")?.textContent);
    expect(clocks()).toEqual(["3:00", "3:00"]);
    expect($(".sg-clock.on").closest(".sg-plate")!.textContent).toContain("Alice");
    for (let i = 0; i < 3; i++) press("ArrowRight");
    expect(clocks()[1]).toBe("2:30");
    const bare = lost();
    bare.plies.forEach((p) => { delete p.clk; });
    expect(openPage("en", bare).mount("/single").all(".sg-clock")).toHaveLength(0);
  });

  describe("a line replayed on the board", () => {
    afterEach(() => { vi.useRealTimers(); });
    const open = (lang = "en") => {
      const g = lost(), page = openPage(lang, g, false, "white"), view = page.mount("/single");
      for (let i = 0; i < 5; i++) view.press("ArrowRight");
      const on = () => view.$(".sg-columns").classList.contains("is-replaying");
      const play = (kind: string) => view.$(`[data-line-kind="${kind}"]`).click();
      return { ...page, ...view, g, on, play };
    };

    for (const lang of ["en", "es"]) it("says so on the card and mutes the game's evaluation and clocks, in " + lang, () => {
      const { $, all, text, on, play, board } = open(lang);
      const gauge = text(".sg-gauge");
      expect([on(), $(".sg-playing").hidden, $(".sg-tags").hidden]).toEqual([false, true, false]);
      play("best");
      expect(board.fen).toMatch(/^line d2d4/);
      expect([on(), $(".sg-playing").hidden, $(".sg-tags").hidden, $(".sg-impact").hidden, $(".sg-pv").hidden]).toEqual([true, false, true, true, false]);
      expect(text(".sg-playing")).toBe(lang === "es" ? "Reproduciendo la mejor línea…" : "Replaying the best line…");
      expect(all("[data-line-kind]").map((b) => [b.attrs["aria-pressed"], b.querySelector("span")!.textContent])).toEqual([["true", "■"], ["false", "▷"]]);
      expect(text(".sg-gauge")).toBe(gauge); // the bar keeps the game's figure, muted by the stylesheet
      play("ref"); // the other line takes over
      expect(text(".sg-playing")).toBe(lang === "es" ? "Reproduciendo la respuesta…" : "Replaying the reply…");
      expect(all("[data-line-kind]").map((b) => b.attrs["aria-pressed"])).toEqual(["false", "true"]);
      expect(script("styles.css")).toMatch(/\.is-replaying :is\(\.sg-gauge, \.sg-clock, \.sg-eval\) \{ opacity: \.\d+;/);
    });

    it("stops at once, with the game back on the board, whenever the reader moves away from it", () => {
      const { $, on, play, board, g, press, all, location } = open();
      const leave: [string, () => void][] = [
        ["pressing its button again", () => play("best")],
        ["the overview tab", () => $('[data-tab="overview"]').click()],
        ["the moves tab", () => $('[data-tab="moves"]').click()],
        ["the flip button", () => $('[data-nav="flip"]').click()],
        ["the f key", () => press("f")],
        ["the side already chosen", () => $('[data-seat="white"]').click()],
        ["the other side", () => $('[data-seat="black"]').click()],
      ];
      for (const [name, go] of leave) {
        // From the overview the card is hidden, so this is the race of a line started just before the tab changed.
        play("best");
        expect([on(), board._lineToken], name).toEqual([true, expect.any(Symbol)]);
        go();
        expect([on(), board._lineToken, board.fen], name).toEqual([false, null, g.plies[4].fen]);
        expect(all(".mv.cur").map((b) => b.dataset.ply), name).toEqual(["5"]);
        expect([$(".sg-playing").hidden, $(".sg-impact").hidden], name).toEqual([true, false]);
      }
      play("ref");
      $("[data-another]").click();
      expect([on(), board._lineToken, board.fen, location.hash]).toEqual([false, null, g.plies[4].fen, "#/single/games"]);
    });

    it("returns to the searched games list via the back arrow and keeps it across reloads", async () => {
      const g = lost();
      const { page, at, F, app, session } = openPage("es");
      const list = [{
        opening: { eco: "A40", name: "Englund Gambit" },
        game: { result: "loss", playerColor: "white", white: { name: "pablosae", rating: 1554 }, black: { name: "RichWinkler", rating: 1549 }, timeControl: { base: 180, increment: 2 }, endTime: 0 },
      }];
      F.store.get = () => ({ user: "pablosae", src: "chesscom" });
      app.recentGames = async () => list;
      app.reviewSingle = async () => ({ review: g, saved: true });
      F.render = () => {};
      page("/single").after(at("main"));
      at(".cover-form").onsubmit({ preventDefault() {} });
      await new Promise((r) => setTimeout(r));
      expect(session.get("cerno.singleRecent")).toContain("RichWinkler");
      // Simulate picking the game: review opens on #/single with #/single/games pushed behind it, and a back arrow.
      const reviewPage = page("/single/games");
      expect(reviewPage.html).toContain("RichWinkler");
      // Reload in a fresh page context with the saved game and the same sessionStorage: clicking back shows the list immediately.
      const reloaded = openPage("es", g);
      reloaded.session.set("cerno.singleRecent", session.get("cerno.singleRecent")!);
      const view = reloaded.mount("/single");
      expect(view.$("[data-another]").className).toBe("sg-back");
      expect(view.text("[data-another]")).toBe("Partidas");
      view.$("[data-another]").click();
      expect(reloaded.location.hash).toBe("#/single/games");
      const backToList = reloaded.page("/single/games");
      expect(backToList.html).toContain("RichWinkler");
      expect(backToList.html).toContain("sg-recent");
      // The browser history entry recorded #/single/games before moving to #/single when an analysis finished.
      const fresh = openPage("es");
      fresh.F.store.get = () => ({ user: "pablosae", src: "chesscom" });
      fresh.app.recentGames = async () => list;
      fresh.app.reviewSingle = async () => ({ review: g, saved: true });
      fresh.F.render = () => {};
      const gameBtn = { dataset: { game: "0" }, onclick: () => {} };
      const pickerRoot = fresh.at("main");
      pickerRoot.querySelectorAll = (q: string) => q === "[data-game]" ? [gameBtn] : [];
      fresh.page("/single").after(pickerRoot);
      fresh.at(".cover-form").onsubmit({ preventDefault() {} });
      await new Promise((r) => setTimeout(r));
      fresh.page("/single").after(pickerRoot);
      gameBtn.onclick();
      await new Promise((r) => setTimeout(r));
      expect(fresh.F.address).toBe("#/single/games");
      expect(fresh.location.hash).toBe("#/single");
    });

    it("goes back to the game on its own at the end, and a line that was cancelled never does", async () => {
      vi.useFakeTimers();
      const { $, on, play, board, g, press } = open();
      play("best");
      $('[data-line-kind="best"]').focus();
      board.end!(true);
      await vi.advanceTimersByTimeAsync(899);
      expect([on(), board.fen.slice(0, 4)]).toEqual([true, "line"]); // time to look at the last position
      await vi.advanceTimersByTimeAsync(1);
      expect([on(), board.fen]).toEqual([false, g.plies[4].fen]);
      expect(El.focused).toBe($('[data-line-kind="best"]'));
      play("best");
      press("ArrowRight");
      board.end!(true);
      await vi.advanceTimersByTimeAsync(2000);
      expect([on(), board.fen]).toEqual([false, g.plies[5].fen]);
    });

    it("works the same in the trainer, with no mystery ring before or after a replay", () => {
      const { mount, board, g } = open();
      const { $ } = mount("/single/train/1");
      $("[data-reveal]").click();
      expect(board.spec).toMatchObject({
        tone: "blunder",
        ink: [{ from: "d2", to: "d4", color: "var(--g-best)" }],
        pencil: [{ from: "c3", to: "d5" }],
        glyph: { sq: "d5", grade: "blunder" },
      });
      expect(board.spec.rings).toBeUndefined();
      const on = () => $(".sg-columns").classList.contains("is-replaying");
      $('[data-line-kind="best"]').click();
      expect([on(), $(".sg-playing").hidden]).toEqual([true, false]);
      $('[data-line-kind="best"]').click();
      expect([on(), $(".sg-playing").hidden, board._lineToken, board.fen]).toEqual([false, true, null, g.plies[4].error!.fen]);
      expect(board.spec.rings).toBeUndefined();
    });
  });

  it("does not take a finger that scrolls the page for a move on the win graph", () => {
    const g = lost(), unit = 584 / g.plies.length;
    const { $, all, press } = openPage("en", g).mount("/single");
    const graph = $("#sg-overview").querySelector("[data-wc]")!;
    const at = () => +(all(".mv.cur")[0]?.dataset.ply || 0), overview = () => !$("#sg-overview").hidden;
    const touch = (type: string, x: number, y: number) => graph.emit(type, { clientX: x, clientY: y, pointerId: 1, pointerType: "touch" });
    press("ArrowRight"); press("ArrowRight");
    $('[data-tab="overview"]').click();
    // Down the page: nothing moves, before or after the browser takes the finger, and nothing is left pending.
    touch("pointerdown", unit * 6, 100);
    expect(at()).toBe(2);
    touch("pointermove", unit * 6 + 5, 130);
    touch("pointercancel", unit * 6 + 5, 130);
    expect([at(), overview()]).toEqual([2, true]);
    $('[data-nav="flip"]').click();
    expect([at(), overview()]).toEqual([2, true]);
    // The same when the page had nowhere to scroll and the finger is simply lifted.
    touch("pointerdown", unit * 6, 100); touch("pointermove", unit * 6, 140); touch("pointerup", unit * 6, 140);
    expect([at(), overview()]).toEqual([2, true]);
    // Sideways it is a scrub from the first clear move on; taken back by the browser, it undoes itself.
    touch("pointerdown", unit * 3, 100);
    touch("pointermove", unit * 3 + 8, 101);
    expect(at()).toBe(2);
    touch("pointermove", unit * 5, 110);
    expect([at(), overview()]).toEqual([5, true]);
    touch("pointercancel", unit * 5, 110);
    expect([at(), overview()]).toEqual([2, true]);
    $('[data-nav="flip"]').click();
    expect([at(), overview()]).toEqual([2, true]);
    // Let go, it goes to the move. So does a tap, on the curve or on a mark.
    touch("pointerdown", unit * 3, 100); touch("pointermove", unit * 6, 104); touch("pointerup", unit * 6, 104);
    expect([at(), overview()]).toEqual([6, false]);
    $('[data-tab="overview"]').click();
    touch("pointerdown", unit * 4, 100); touch("pointermove", unit * 4 + 3, 102); touch("pointerup", unit * 4 + 3, 102);
    expect([at(), overview()]).toEqual([4, false]);
    $('[data-tab="overview"]').click();
    const mark = graph.querySelector('[data-jump="5"]')!;
    mark.emit("pointerdown", { clientX: 0, clientY: 0, pointerId: 1, pointerType: "touch" });
    expect(at()).toBe(4);
    mark.emit("pointerup", { clientX: 0, clientY: 0 });
    expect([at(), overview()]).toEqual([5, false]);
  });

  it("brings the verdict out from under the pinned board on a phone, and only there", () => {
    const { ctx, mount } = openPage("en", lost());
    const scrolls: { top: number; behavior: string }[] = [];
    ctx.scrollBy = (o: { top: number; behavior: string }) => { scrolls.push(o); };
    const { $, press } = mount("/single");
    press("ArrowRight");
    const rect = (top: number, bottom: number) => () => ({ left: 0, top, bottom, height: bottom - top, width: 390 });
    $(".sg-stage").getBoundingClientRect = rect(52, 519);
    $(".sg-inspect").getBoundingClientRect = rect(300, 500); // scrolled down to the sheet
    press("ArrowRight");
    expect(scrolls).toEqual([]); // beside the board on a desktop
    ctx.innerWidth = 390;
    $('.mv[data-ply="5"]').click();
    expect(scrolls).toEqual([{ top: -219, behavior: "auto" }]);
    $(".sg-inspect").getBoundingClientRect = rect(519, 760);
    $('[data-nav="next"]').click();
    expect(scrolls).toHaveLength(1); // already in view
  });

  for (const lang of ["en", "es"]) it("says only what was looked at: the evaluated moves, small shares and unexplained losses, in " + lang, () => {
    const g = lost(), e = g.plies[4].error!;
    e.category = "strategy";
    delete e.tactic;
    e.peer!.pGood = 0.004;
    const { mount, dict, F } = openPage(lang, g);
    const { press, text } = mount("/single");
    for (let i = 0; i < 5; i++) press("ArrowRight");
    const card = text(".sg-inspect");
    expect(card).toContain(lang === "es" ? "Cerno no encontró una explicación táctica corta." : "Cerno found no short tactical explanation.");
    expect(card).toMatch(lang === "es" ? /el 0,4 % de los jugadores de blitz de Lichess .* entre las jugadas evaluadas\./ : /0\.4% of Lichess blitz players .*, among evaluated moves\./);
    expect([0, 0.004, 0.02, 0.5, 0.996, 1].map(F.chance).map((s) => s.replace(/\s/, ""))).toEqual(lang === "es" ? ["0%", "0,4%", "2%", "50%", "99,6%", "100%"] : ["0%", "0.4%", "2%", "50%", "99.6%", "100%"]);
    expect(dict[lang]["sg.populationAt"]).not.toMatch(/\b(you|your|tú|tu|tus)\b/i);
    // The reason a figure is withheld, in place of the figure.
    const muted = lost();
    delete muted.plies[4].error!.peer;
    muted.plies[4].error!.outOfScope = "contradicted";
    const other = openPage(lang, muted).mount("/single");
    for (let i = 0; i < 5; i++) other.press("ArrowRight");
    expect(other.text(".sg-inspect")).toContain(lang === "es" ? "Sin estimación de Maia-3. La búsqueda rápida" : "No Maia-3 estimate here. The quick search");
    expect(other.text(".sg-inspect")).not.toMatch(/%[^→]*Lichess/);
    expect(other.all(".sg-elo-drawer")).toHaveLength(0);
  });

  it("uses no text key that the dictionary lacks", () => {
    const { dict } = openPage("en");
    const keys = [...script("single.js").matchAll(/(?<![\w.])t\("([\w.]+)"/g)].map((m) => m[1]).filter((k) => !k.endsWith("."));
    expect(keys.length).toBeGreaterThan(10);
    for (const k of keys) for (const lang of ["en", "es"]) expect(dict[lang][k], lang + " " + k).toBeTruthy();
  });

  it("keeps the two series labels of the Maia chart apart, inside the plot and off the lines", () => {
    const { F } = openPage("en");
    const top = 50, bottom = 236, y = (v: number) => top + (1 - v) * (bottom - top);
    for (const [good, played] of [[0.87, 0.86], [1, 0], [0.98, 0.01], [0.09, 0.002], [0.5, 0.48], [0.04, 0.73], [0, 1], [0.003, 0.22]]) {
      const [gy, py] = F.labelRows([y(good), y(good)], [y(played), y(played)], top, bottom);
      expect(Math.abs(gy - py), `${good}/${played}`).toBeGreaterThanOrEqual(16);
      for (const v of [gy, py]) { expect(v).toBeGreaterThan(top + 10); expect(v).toBeLessThan(bottom); }
    }
  });

  it("applies every night rule to a chosen night and to the system's, the evaluation bar's included", () => {
    const css = script("styles.css");
    const night = [...css.matchAll(/^:root\[data-theme="dark"\](\S* [^{]*|\[[^{]*)\{([^}]*)\}/gm)].filter(([, s]) => s.trim());
    expect(night.map(([, s]) => s.trim()).join("\n")).toMatch(/\.cb:not[\s\S]*\.cb-sq\.d[\s\S]*\.dia-board[\s\S]*\.sg-gauge/);
    const auto = [...css.matchAll(/@media \(prefers-color-scheme: dark\) \{\n((?: {2}:root:not\(\[data-theme="light"\]\)[^\n]*\n)+)\}/g)].map((m) => m[1]).join("");
    for (const [, selector, body] of night) expect(auto).toContain(`  :root:not([data-theme="light"])${selector}{${body}}`);
    // --ink turns light in the dark: Black's end of the bar needs its own black there.
    const bar = night.find(([, s]) => s.includes(".sg-gauge"))![2];
    expect(bar).toMatch(/--black: oklch\(0\.1/);
    expect(bar).toMatch(/--frame: var\(--ink-detail\)/);
    // The half is not the theme's red, which fades into the White fill at night.
    expect(css).toMatch(/\.sg-gauge::after \{[^}]*border-top: 2px solid var\(--half\)/);
    expect(bar).not.toContain("--half");
  });

  it("eases the evaluation bar only where motion is allowed, by the page and by the system", () => {
    const css = script("styles.css");
    expect(css.match(/^\.sg-gauge i \{[^}]*\}/m)![0]).not.toContain("transition");
    expect(css.match(/[^\n]*\.sg-gauge i \{[^}]*transition[^\n]*/g)).toEqual(["@media (prefers-reduced-motion: no-preference) { html.mo .sg-gauge i { transition: transform 260ms ease-out; } }"]);
  });

  it("gives fingers room on a phone, and the way in before the figures", () => {
    const css = script("styles.css"), phone = css.slice(css.lastIndexOf("@media (max-width: 899px) {"));
    expect(phone).toMatch(/\.sg-go \{ order: -1;/);
    expect(phone).toMatch(/\.sg-replay button \{ min-height: 44px;/);
    expect(phone).toMatch(/\.sg-train \.dots a \{ width: 44px; height: 44px;/);
  });
});
