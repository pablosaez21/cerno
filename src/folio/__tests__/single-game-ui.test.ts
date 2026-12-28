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
import { El } from "./mini-dom";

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
  const keys = new Set<(e: unknown) => void>();
  const elements = new Map<string, ReturnType<typeof element>>();
  function at(q: string): ReturnType<typeof element> {
    if (!elements.has(q)) elements.set(q, element());
    return elements.get(q)!;
  }
  const location = { hash: "#/single", search: "?lang=" + lang, replace(hash: string) { this.hash = hash; } };
  const app: Record<string, unknown> = {};
  const ctx: Record<string, unknown> = {
    CERNO_SINGLE: game, CERNO_DATA: study ? sampleStudy() : null, CernoApp: app, URLSearchParams, AbortController, scrollTo() {}, innerWidth: 1280, innerHeight: 800, history: { replaceState: (_: unknown, __: string, url: string) => { F.address = url; } }, setTimeout, clearTimeout,
    navigator: { language: lang }, location, addEventListener() {},
    document: { body: element(), documentElement: element(), getElementById: at, querySelector: () => null,
      get activeElement() { return El.focused; },
      addEventListener: (type: string, fn: (e: unknown) => void) => { if (type === "keydown") keys.add(fn); }, removeEventListener: (_: string, fn: (e: unknown) => void) => keys.delete(fn) },
    localStorage: { getItem: (key: string) => key === "cernod.singleSeat" && seat ? JSON.stringify(seat) : null },
    matchMedia: () => ({ matches: true, addEventListener() {} }),
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  const files = ["vendor/chess.min.js", "labels.js", "board-folio.js", "i18n.js", "model.js", "core.js", "icons.js", "views.js", "single.js", "wb-data.js", "workbook.js"];
  for (const f of FOLIO_SCRIPTS.filter((f) => files.includes(f))) vm.runInContext(script(f), ctx, { filename: f });
  const F = ctx.F as {
    lbl: (key: string) => string; render: () => void; chrome: (p: Page) => void;
    routes: [RegExp, (...args: string[]) => Page][]; boards: unknown[]; pending: Record<string, { orientation?: string; p: { orientation: string } }>; store: { get: (name: string) => unknown };
    address?: string; coverState?: { user: string; n: number; src: string };
  };
  // Only the rendered board and DOM are replaced. Use the actual routes, notation,
  // trainer move handling, chess.js, inspector and figure builder.
  let input: BoardInput | null = null;
  const board = {
    orientation: "white", fen: "", pen: element(), flip() { this.orientation = this.orientation === "white" ? "black" : "white"; }, setFen(fen: string) { this.fen = fen; },
    input: (cfg: BoardInput | null) => { input = cfg; }, stopLine() {}, highlight() {}, pencil() {}, playLine: async () => false,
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
  return { page, mount, board, at, F, dict, app, label: F.lbl, location, move: (uci: string) => input!.onMove(uci.slice(0, 2), uci.slice(2, 4)) };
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
        const row = review.html.match(new RegExp(`<tr class="${k}">[\\s\\S]*?</tr>`))![0];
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
    for (const m of script("single.js").matchAll(/sg\("([\w.]+)"/g)) keys.add("sg." + m[1]);
    for (const k of keys) {
      expect(dict.en[k], k).toBeTruthy();
      expect(dict.es[k], k).toBeTruthy();
      expect(dict.en[k].match(/\{\w+\}/g)?.sort()).toEqual(dict.es[k].match(/\{\w+\}/g)?.sort());
    }
  });

  const lost = () => buildSingleGame(singleFixture(), singlePeers(singleFixture()));

  for (const lang of ["en", "es"]) {
    it("opens on the first position with the overview, and the first step opens the moves, in " + lang, () => {
      const { mount, board, dict } = openPage(lang, lost());
      const { $, all, press, text } = mount("/single");
      const open = () => all("[data-tab]").filter((b) => b.attrs["aria-selected"] === "true").map((b) => b.dataset.tab);
      expect(open()).toEqual(["overview"]);
      expect([$("#sg-overview").hidden, $("#sg-moves").hidden]).toEqual([false, true]);
      expect(board.fen).toMatch(/^rnbqkbnr\/pppppppp\/8\/8\/8\/8\/PPPPPPPP\/RNBQKBNR w/);
      expect(all(".mv.cur")).toHaveLength(0);
      expect(["first", "prev", "next", "last"].map((k) => $(`[data-nav="${k}"]`).attrs["aria-disabled"])).toEqual(["true", "true", "false", "false"]);
      expect(all("[data-tab]").map((b) => b.textContent)).toEqual(lang === "es" ? ["Resumen", "Jugadas"] : ["Overview", "Moves"]);
      expect(text("[data-start]")).toBe(lang === "es" ? "Empezar revisión" : "Start review");
      expect(text("[data-practise]")).toBe(dict[lang]["sg.practise"].replace("{n}", "1"));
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
      expect(line).toMatch(lang === "es" ? /^Maia-3: el 80\s% de los jugadores de blitz de Lichess con un Elo equivalente a 1450 acierta aquí\. Por Elo$/
        : /^Maia-3: 80% of Lichess blitz players at the equivalent of 1450 find a good move here\. By rating$/);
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
    // Only computed judgements are marked, and nothing is praised.
    const marked = $(".sg-sheet").querySelectorAll(".gl").map((e) => e.closest(".mv")!.dataset.ply + e.textContent);
    expect(marked).toEqual(g.plies.flatMap((p, i) => p.error?.judgement ? [i + 1 + { blunder: "??", mistake: "?", inaccuracy: "?!" }[p.error.judgement]] : []));
    expect($(".sg-review").textContent).not.toMatch(/brilliant|book move|great move|excellent/i);
    for (let i = 0; i < 5; i++) press("ArrowRight");
    expect(text(".sg-impact")).toMatch(/^3\.d4 was best White \d+% → \d+%$/);
    expect($(".sg-pv").hidden).toBe(true); // the line is written only while it is played on the board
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
    for (const el of all("[data-practise]")) expect(el.textContent).toContain(`(${g.sides.black.exercises.length})`);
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

  it("keeps the evaluation bar's colours apart from the paper in the dark theme, and still under reduced motion", () => {
    const css = script("styles.css");
    // --ink turns light in the dark: Black's end of the bar needs its own black there.
    const dark = css.match(/:root\[data-theme="dark"\] \.sg-gauge \{([^}]*)\}/)![1];
    expect(dark).toMatch(/--black: oklch\(0\.1/);
    expect(dark).toMatch(/--frame: var\(--ink-3\)/);
    expect(css).toMatch(/\.sg-gauge i \{[^}]*transition: transform 260ms ease-out/);
    expect(css).toMatch(/html\.rm \.sg-gauge i \{ transition: none; \}/);
  });
});
