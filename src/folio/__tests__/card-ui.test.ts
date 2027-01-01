import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import type { CardAxis } from "@/core/card";
import { El } from "./mini-dom";

function axes(): CardAxis[] {
  return [
    { id: "phase:opening", kind: "performance", state: "confirmed", direction: "low", gap: -200, position: -0.667, band: [-1, -0.2], ci95: [-339, -60], grade: "A", decisions: 580, detectableGap: 198, drivers: [] },
    { id: "demand:forcing", kind: "performance", state: "unresolved", gap: -90, position: -0.3, band: [-1, 0.5], ci95: [-330, 150], grade: "C", decisions: 390, detectableGap: 342, drivers: [] },
    { id: "phase:endgame", kind: "performance", state: "insufficient", position: 0, decisions: 149, drivers: [] },
    { id: "aggression", kind: "style", state: "confirmed", direction: "low", position: -0.75, drivers: [] },
    { id: "demand:quiet", kind: "performance", state: "suggestive", direction: "high", position: 0.3, band: [-0.1, 0.7], gap: 90, ci95: [-30, 210], grade: "B", decisions: 1050, detectableGap: 172, drivers: [] },
  ];
}

function reader(lang: string, data: object) {
  const context = {
    FOLIO_MODEL: { D: data, findingById: {}, sections: {}, gameById: { "game:1": { no: 3, plies: [{}, {}, {}] } } },
    navigator: { language: lang }, location: { search: "" }, URLSearchParams, matchMedia: () => ({ matches: true, addEventListener() {} }),
    document: { documentElement: new El("html"), addEventListener() {} }, addEventListener() {},
  };
  runInNewContext("globalThis.window = globalThis", context);
  for (const script of ["labels", "i18n", "core", "icons", "cerno", "card"]) {
    runInNewContext(readFileSync(resolve(__dirname, "../../../public/folio", script + ".js"), "utf8"), context);
  }
  const F = runInNewContext("F", context);
  return {
    page(path: string) {
      const route = F.routes.find(([re]: [RegExp]) => re.test(path))[1]();
      const root = new El("main");
      root.innerHTML = route.html;
      route.after?.(root);
      return root;
    },
    claim: F.claim,
  };
}

function openCard(lang: string, rows = axes(), games: number | null = 58) {
  const record = { win: 30, draw: 2, loss: 26, games: 58, timeClass: "blitz", totalGames: 100 };
  const card = { player: "alice", record, profile: rows.length ? { axes: rows } : undefined };
  return reader(lang, { card, profile: games ? { games } : undefined }).page("/card");
}

function radii(chart: El) {
  const points = chart.querySelector(".pc-riv")!.getAttribute("points")!.split(/[ ,]+/).map(Number);
  expect(points).toHaveLength(10);
  return Array.from({ length: 5 }, (_, i) => Math.hypot(points[i * 2] - 400, points[i * 2 + 1] - 335));
}

function radius(chart: El, id: string) {
  const point = chart.querySelector(`[data-point="${id}"]`)!;
  return Math.hypot(Number(point.getAttribute("cx")) - 400, Number(point.getAttribute("cy")) - 335);
}

describe("player card comparison", () => {
  it("keeps the original five axes, independent middlegame rates and ungraded skill examples", () => {
    const row = (id: string, you: number, them: number) => ({
      id, games: 40, decisions: 400, opponentDecisions: 500,
      cost: { errorsPer100: you, opponentsErrorsPer100: them },
    });
    const profile = {
      games: 58,
      classes: [
        { ...row("phase:opening", 6.63, 6.46), insufficient: true, decisions: 603, opponentDecisions: 604,
          observed: { errors: 40, opponentErrors: 39, delta: -0.18, ci95: [-2.24, 1.95], detectableGap: 3.1, grade: "C" } },
        row("demand:forcing", 10.49, 13.45),
        { ...row("phase:endgame", 8.05, 8.37), games: 14, decisions: 149, insufficient: true },
        row("phase:middlegame", 16.36, 17.52),
      ],
      combined: [row("demand:quiet", 11.50, 11.65)],
      style: [{ attribute: "to_attacked_square", observed: 0.2616, opponentObserved: 0.3509, expected: 0.3233, opponentExpected: 0.3606, decisions: 1426, opponentDecisions: 1630 }],
      clock: { paired: [{ id: "share_moves_under_1_5s", games: 58, playerMean: 0.3098, opponentMean: 0.2564, mean: 0.05, z: 2.87 }] },
      skills: {
        tactics: { positions: [{ gameId: "game:1", ply: 3, mover: "player", theme: "fork" }], pairs: [] },
        strategy: { positions: [
          { gameId: "game:1", ply: 1, mover: "player", theme: "open_file" },
          { gameId: "game:1", ply: 2, mover: "opponent", theme: "open_file" },
        ], pairs: [[0, 1]] },
      },
    };
    const rows = axes();
    rows[3].drivers = [{ id: "to_attacked_square", z: -4.52, more: false }];
    const paceAxis = { id: "pace", kind: "style", position: 0.478, state: "suggestive", direction: "high", z: 2.87,
      drivers: [{ id: "share_moves_under_1_5s", z: 2.87, more: true }] };
    const card = { player: "alice", record: { games: 58, timeClass: "blitz", totalGames: 100, win: 30, draw: 2, loss: 26 }, profile: { axes: rows, paceAxis } };
    const page = reader("es", { card, profile }).page("/card");
    const direct = page.querySelector(".pc-direct")!;
    expect(direct.closest("details")).toBeNull();
    expect(page.querySelector(".pc-pent")).toBe(direct.querySelector(".pc-pent"));
    expect(direct.querySelectorAll(".pc-lb").map(el => el.textContent)).toEqual(["Apertura", "Táctica", "Finales", "Agresividad", "Estrategia"]);
    expect(direct.querySelectorAll(".pc-status").map(el => el.textContent)).toEqual(["0,18 más", "Sin validar", "Faltan datos", "Más contenido", "Sin validar"]);
    expect(direct.querySelectorAll(".pc-dot")).toHaveLength(2);
    expect(direct.querySelectorAll(".pc-gap")).toHaveLength(2);
    expect(direct.querySelectorAll(".pc-peer")).toHaveLength(2);
    expect(direct.querySelectorAll(".pc-n")).toHaveLength(0);
    expect(direct.querySelectorAll(".pc-edge")).toHaveLength(0);
    expect(direct.querySelector('[data-point="phase:endgame"]')).toBeNull();
    expect(direct.querySelector(".pc-you")).toBeNull();
    expect(direct.querySelectorAll(".pc-band")).toHaveLength(1);
    const rivals = radii(direct);
    expect(radius(direct, "phase:opening")).toBeLessThan(rivals[0]);
    expect(direct.querySelector('[data-axis="phase:middlegame"]')).toBeNull();
    expect(direct.querySelector('[data-axis="pace"]')).toBeNull();
    expect(radius(direct, "aggression")).toBeLessThan(rivals[3]);
    expect(direct.querySelector('[data-point="skill:tactics"]')).toBeNull();
    expect(direct.querySelector('[data-point="skill:strategy"]')).toBeNull();
    expect(direct.querySelectorAll("[data-point]")).toHaveLength(2);
    const tap = () => direct.querySelector("[data-tap]")!.textContent;
    const comparison = (root = direct.querySelector("[data-tap]")!) => root.querySelectorAll(".pc-pair-row").map(row => row.querySelector("b")!.textContent);
    expect(tap()).toContain("Juegas de forma más contenida");
    expect(tap()).toContain("Jugadas a casillas atacadas");
    expect(comparison()).toEqual(["26,16\u00a0%", "35,09\u00a0%"]);
    expect(tap()).toContain("jugadores de blitz de Lichess");
    expect(tap()).toContain("32,33\u00a0% en tus posiciones");
    expect(tap()).toContain("36,06\u00a0% en las de tus rivales");
    const pace = page.querySelector("details.pc-pace")!;
    expect(pace.getAttribute("open")).toBeNull();
    expect(pace.textContent).toContain("no bastan para afirmar quién jugó más rápido");
    expect(comparison(pace)).toEqual(["30,98\u00a0%", "25,64\u00a0%"]);
    expect(pace.textContent).toContain("58 partidas con reloj");
    const middle = direct.querySelector(".pc-middle")!;
    expect(middle.closest("details")).toBeNull();
    expect(middle.textContent).toContain("Medio juego.");
    expect(middle.textContent).toContain("16,36 errores y tus rivales, 17,52");
    expect(middle.textContent).toContain("1,16 menos");
    expect(comparison(middle)).toEqual(["16,36", "17,52"]);
    direct.querySelector('[data-point="phase:opening"]')!.click();
    expect(comparison()).toEqual(["6,63", "6,46"]);
    expect(tap()).toContain("40 errores en 603 jugadas");
    expect(tap()).toContain("−2,24 a +1,95");
    expect(tap()).toContain("grado C");
    expect(tap()).toContain("3,10");
    expect(tap()).toContain("no distinguen una ventaja clara");
    direct.querySelector('[data-axis="skill:tactics"]')!.click();
    const tactics = direct.querySelector("[data-tap]")!;
    expect(tactics.textContent).toContain("Falta validar");
    expect(tactics.textContent).toContain("Ataque doble");
    expect(tactics.querySelector(".pc-examples")!.querySelector("a")!.getAttribute("href")).toBe("#/game/game%3A1/2");
    expect(tactics.textContent).not.toContain("10,49");
    direct.querySelector('[data-axis="skill:strategy"]')!.emit("keydown", { key: "Enter" });
    const strategy = direct.querySelector("[data-tap]")!;
    expect(strategy.textContent).toContain("Falta validar");
    expect(strategy.textContent).not.toContain("11,50");
    expect(strategy.textContent).toContain("Un par cumple los criterios");
    expect(strategy.querySelector(".pc-examples")!.querySelectorAll("a").map(link => link.getAttribute("href"))).toEqual(["#/game/game%3A1/0", "#/game/game%3A1/1"]);
    direct.querySelector('[data-axis="phase:endgame"]')!.emit("keydown", { key: "Enter" });
    expect(tap()).toContain("Hay 149 jugadas tuyas en 14 partidas");
    expect(tap()).not.toContain("8,05");
    expect(direct.querySelector(".pc-middle")).toBe(middle);
    expect(comparison(middle)).toEqual(["16,36", "17,52"]);
    direct.querySelector("[data-ref]")!.click();
    expect(tap()).toContain("El borde rayado representa a tus rivales");
    expect(tap()).toContain("antes de redondear");
    const adjusted = page.querySelector(".pc-adjusted")!;
    expect(adjusted.closest("details")!.getAttribute("open")).toBeNull();
    expect(adjusted.querySelectorAll(".pc-lb").map(el => el.textContent)).toEqual(["Apertura", "Jaque o captura", "Finales", "Agresividad", "Otras jugadas"]);
    expect(adjusted.querySelector('[data-axis="aggression"]')).not.toBeNull();
    adjusted.querySelector('[data-axis="phase:opening"]')!.click();
    expect(adjusted.querySelector("[data-tap]")!.textContent).toContain("−200 Elo");
    expect(tap()).toContain("El borde rayado representa a tus rivales");
  });

  it("draws higher error rates inside even for a winning player, with ties on the line and no estimate for absent rates", () => {
    const card = { player: "bob", record: { games: 50, timeClass: "blitz", totalGames: 50, win: 40, draw: 0, loss: 10 }, profile: { axes: axes() } };
    const profile = { games: 50, classes: [
      { id: "phase:opening", decisions: 200, opponentDecisions: 300, cost: { errorsPer100: 19, opponentsErrorsPer100: 10 } },
      { id: "demand:forcing", decisions: 300, opponentDecisions: 300, cost: { errorsPer100: 0, opponentsErrorsPer100: 0 } },
      { id: "phase:middlegame", decisions: 300, opponentDecisions: 300, cost: { errorsPer100: 0, opponentsErrorsPer100: 0 } },
      { id: "phase:endgame", decisions: 150, opponentDecisions: 0, cost: { errorsPer100: 4, opponentsErrorsPer100: 0 } },
    ] };
    const direct = reader("en", { card, profile }).page("/card").querySelector(".pc-direct")!;
    expect(direct.querySelectorAll(".pc-status").map(el => el.textContent)).toEqual(["9.00 more", "Not computed", "Too little data", "More restrained", "Not computed"]);
    const rivals = radii(direct);
    expect(radius(direct, "phase:opening")).toBeLessThan(rivals[0]);
    expect(radius(direct, "phase:opening")).toBeGreaterThan(0);
    expect(direct.querySelector(".pc-middle")!.textContent).toContain("Same rate");
    direct.querySelector('[data-axis="skill:strategy"]')!.click();
    expect(direct.querySelector("[data-tap]")!.textContent).toContain("Not computed");
    expect(direct.querySelector(".pc-examples")).toBeNull();
    expect(direct.querySelector(".pc-old")!.textContent).toContain("previous phase boundaries");
    expect(direct.querySelector('[data-point="skill:tactics"]')).toBeNull();
    expect(direct.textContent).not.toContain("Elo");
    expect(reader("en", { card, profile: { games: 50, classes: [] } }).page("/card").querySelector(".pc-direct")).toBeNull();
  });

  it("does not use Maia as opponent data and never draws a pace score without clocks", () => {
    const rows = axes();
    rows[3].drivers = [{ id: "check", z: -4.5, more: false, observed: 0.03, expected: 0.10 }];
    const card = { player: "eve", profile: { axes: rows, paceAxis: { id: "pace", kind: "style", state: "insufficient", position: 0, drivers: [] } } };
    const profile = { games: 40, classes: [{ id: "phase:opening", decisions: 400, opponentDecisions: 380, cost: { errorsPer100: 6, opponentsErrorsPer100: 6 } }],
      style: [{ attribute: "check", observed: 0.03, expected: 0.10 }] };
    const page = reader("en", { card, profile }).page("/card");
    const direct = page.querySelector(".pc-direct")!;
    expect(direct.querySelector(".pc-pair")).toBeNull();
    expect(direct.querySelector(".pc-middle")).toBeNull();
    expect(radius(direct, "phase:opening")).toBeCloseTo(radii(direct)[0], 1);
    expect(direct.querySelector('[data-point="pace"]')).toBeNull();
    expect(direct.querySelectorAll(".pc-edge")).toHaveLength(0);
    expect(page.querySelector(".pc-pace")!.textContent).toContain("clock data for both players");
  });

  it("keeps the middlegame interval below the five axes and never joins through an unrated skill", () => {
    const card = { player: "eve", profile: { axes: axes() } };
    const middle = { id: "phase:middlegame", decisions: 674, opponentDecisions: 775, cost: { errorsPer100: 16.02, opponentsErrorsPer100: 17.68 },
      observed: { errors: 108, opponentErrors: 137, delta: 1.65, ci95: [-1.79, 5.02], detectableGap: 4.86, grade: "C" } };
    const end = { id: "phase:endgame", decisions: 200, opponentDecisions: 200, cost: { errorsPer100: 5, opponentsErrorsPer100: 9 } };
    const profile = { games: 58, classes: [middle, end] };
    const direct = reader("es", { card, profile }).page("/card").querySelector(".pc-direct")!;
    expect(direct.querySelectorAll(".pc-edge")).toHaveLength(1);
    expect(radius(direct, "phase:endgame")).toBeGreaterThan(radii(direct)[2]);
    const section = direct.querySelector(".pc-middle")!;
    expect(section.textContent).toContain("1,65 menos");
    expect(section.textContent).toContain("no distinguen una ventaja clara");
    expect(section.querySelector("details")!.textContent).toContain("108 errores en 674 jugadas");
    expect(section.textContent).toContain("−1,79 a +5,02");
    expect(section.textContent).toContain("grado C");
    expect(section.textContent).toContain("4,86");
    const small = reader("es", { card, profile: { ...profile, classes: [{ ...middle, observed: undefined, decisions: 149, games: 14, insufficient: true }, end] } }).page("/card");
    expect(small.querySelector(".pc-middle")!.textContent).toContain("Hay 149 jugadas tuyas en 14 partidas");
    expect(small.querySelector(".pc-middle")!.querySelector(".pc-pair")).toBeNull();
  });

  it("uses the actual game results and the two reported error rates even when the adjusted estimate points the other way", () => {
    const [opening, , endgame] = axes();
    const counts = { decisions: 580, opponentDecisions: 580, cost: { errorsPer100: 5.86, opponentsErrorsPer100: 6.21 } };
    const profile = {
      games: 58,
      overall: { ...opening, id: "all", decisions: 1426, opponentDecisions: 1630, cost: { errorsPer100: 11.22, opponentsErrorsPer100: 12.09 } },
      classes: [{ ...opening, ...counts }, { ...endgame, ...counts, insufficient: true, decisions: 149 }],
      clock: { classes: [] },
    };
    const card = {
      player: "alice", record: { win: 30, draw: 2, loss: 26, games: 58, timeClass: "blitz", totalGames: 100 },
      profile: { axes: axes(), performance: [{ ...opening, direction: "weaker" }] },
    };
    const app = reader("es", { card, profile, sample: { games: 100, results: { win: 56, draw: 5, loss: 39 } } });
    for (const path of ["/card", "/level"]) {
      const page = app.page(path);
      const result = page.querySelector(".vs-score")!;
      const errors = page.querySelector(".vs-errors")!;
      const model = page.querySelector("details.vs-model")!;
      expect(model.getAttribute("open")).toBeNull();
      expect(result.closest(".vs-model")).toBeNull();
      expect(errors.closest(".vs-model")).toBeNull();
      expect(result.querySelectorAll("td").filter(el => !el.getAttribute("colspan")).map(el => el.textContent.trim()))
        .toEqual(["56\u00a0%", "5\u00a0%", "39\u00a0%", "51,7\u00a0%", "3,4\u00a0%", "44,8\u00a0%"]);
      expect(errors.querySelectorAll("td").map(el => el.textContent)).toEqual(["11,22", "12,09", "5,86", "6,21", "5,86", "6,21"]);
      expect(errors.textContent).toContain("1426 jugadas tuyas y 1630 de tus rivales");
      expect(errors.textContent).toContain("Final *");
      expect(errors.textContent).toContain("Faltan partidas o jugadas para comparar");
      expect(errors.textContent).not.toContain("Elo");
      expect(page.textContent).not.toMatch(/Por debajo|ventaja clara a favor|Por donde haces agua|Elo a favor de tus rivales/);
      if (path === "/card") expect(model.querySelector(".pc-status")!.textContent).toBe("−200 Elo");
      else expect(model.querySelector(".lv-table")!.textContent).toContain("-200");
    }
  });

  it("does not turn a winning record into fewer errors and uses the same denominator for draws", () => {
    const record = { win: 24, draw: 8, loss: 8, games: 40, timeClass: "blitz", totalGames: 40 };
    const card = { player: "bob", record, profile: { axes: axes() } };
    const overall = { decisions: 400, opponentDecisions: 350, cost: { errorsPer100: 14.5, opponentsErrorsPer100: 8 } };
    const profile = { games: 38, overall, classes: [{ id: "phase:opening", decisions: 45, opponentDecisions: 0, cost: overall.cost }] };
    const page = reader("en", { card, profile, sample: { games: 40, results: record } }).page("/card");
    expect(page.querySelectorAll(".vs-strip")).toHaveLength(1);
    expect(page.querySelector(".vs-score")!.textContent).toContain("60%20%20%");
    expect(page.querySelector(".vs-errors")!.querySelectorAll("td").map(el => el.textContent)).toEqual(["14.50", "8.00"]);
    expect(page.querySelector(".vs-errors")!.textContent).toContain("38 blitz games");
    expect(page.querySelector(".vs-errors")!.textContent).not.toContain("Opening");
  });

  it("keeps a drawn record and omits unavailable rates on a study without a profile", () => {
    const card = { player: "eve", record: { timeClass: "all", win: 0, draw: 8, loss: 0, games: 8, totalGames: 8 } };
    const page = reader("es", { card }).page("/card");
    expect(page.querySelector(".vs-score")!.textContent).toContain("0\u00a0%100\u00a0%0\u00a0%");
    expect(page.querySelector(".vs-errors")).toBeNull();
    expect(page.querySelector(".vs-model")).toBeNull();
    expect(openCard("es").querySelector(".vs-errors")).toBeNull();
  });

  it("separates all results, blitz results and eligible games, without repeating a blitz-only record", () => {
    const sample = { games: 80, results: { win: 50, draw: 5, loss: 25 } };
    const record = { win: 17, draw: 3, loss: 20, games: 40, timeClass: "blitz", totalGames: 80 };
    const card = { player: "bob", record, profile: { axes: axes() } };
    const page = reader("es", { sample, card, profile: { games: 36 } }).page("/card");
    expect(page.querySelector(".pc-who")!.querySelectorAll(".num").map(el => el.textContent)).toEqual([
      "En 80 partidas ganaste 50, empataste 5 y perdiste 25.",
      "En 40 partidas de blitz, ganaste 17, empataste 3 y perdiste 20.",
    ]);
    expect(page.querySelector(".pc-guide")!.textContent).toContain("36 de 80 partidas");
    const only = { ...card, record: { ...record, totalGames: 40 } };
    const blitz = reader("en", { sample: { games: 40, results: record }, card: only, profile: { games: 40 } }).page("/card");
    expect(blitz.querySelector(".pc-who")!.querySelectorAll(".num")).toHaveLength(1);
    expect(blitz.querySelector(".pc-guide")!.textContent).toContain("40 blitz games");
  });

  it("distinguishes a negative estimate, inconclusive evidence, missing data and style at a glance", () => {
    const page = openCard("es");
    const guide = page.querySelector(".pc-guide")!.textContent;
    expect(guide).toContain("Blitz · 58 de 100 partidas");
    expect(guide).toContain("Dejamos fuera el resultado y las jugadas con menos de 30 segundos");
    expect(page.querySelectorAll(".pc-status").map(el => el.textContent))
      .toEqual(["−200 Elo", "Sin conclusión", "Faltan datos", "Solo estilo", "Indicio"]);
    expect(page.querySelector(".pc-key")!.textContent).toMatch(/Sin conclusión\s+Sin estimación/);
    expect(page.querySelector('[data-axis="aggression"]')!.getAttribute("aria-label")).toContain("solo estilo, más contenido");
    expect(page.querySelectorAll(".pc-edge.pc-nd")).toHaveLength(3);
    const tap = () => page.querySelector("[data-tap]")!.textContent;
    page.querySelector('[data-axis="demand:forcing"]')!.click();
    expect(tap()).toContain("no bastan para distinguir los dos ajustes");
    expect(tap()).toContain("−90 Elo (intervalo del 95 % de −330 a +150)");
    expect(tap()).toContain("nota C y detecta diferencias a partir de 342 Elo");
    expect(tap()).not.toMatch(/peor|mejor que|favorece/);
    page.querySelector('[data-axis="phase:endgame"]')!.emit("keydown", { key: "Enter" });
    expect(tap()).toContain("Faltan partidas o jugadas");
    expect(tap()).not.toContain("Elo");
    page.querySelector('[data-axis="phase:opening"]')!.click();
    expect(tap()).toContain("El ajuste de tus rivales es mayor (−200 Elo");
    expect(tap()).toContain("El libro identifica el nombre de la apertura");
  });

  it("uses the profile sample, keeps tentative wording and explains an uncomputed axis in English", () => {
    const rows = axes();
    rows[2].state = "missing";
    const page = openCard("en", rows, 51);
    expect(page.querySelector(".pc-guide")!.textContent).toContain("Blitz · 51 of 100 games");
    expect(page.querySelector(".pc-who")!.textContent).toContain("58 blitz games");
    expect(page.querySelectorAll(".pc-status").map(el => el.textContent))
      .toEqual(["−200 Elo", "Inconclusive", "Not computed", "Style only", "Tentative"]);
    page.querySelector('[data-axis="demand:quiet"]')!.click();
    expect(page.querySelector(".pc-tap")!.textContent).toContain("We need more games to confirm it");
    page.querySelector('[data-axis="phase:endgame"]')!.click();
    expect(page.querySelector(".pc-tap")!.textContent).toContain("Not computed");
  });

  it("keeps the reference open on the first click after focus and restores the selected explanation", () => {
    const page = openCard("es");
    const ref = page.querySelector("[data-ref]")!;
    const original = page.querySelector(".pc-tap")!.textContent;
    ref.emit("pointerover", { pointerType: "mouse" });
    ref.emit("focusin");
    ref.click();
    expect(page.querySelector(".pc-refnote")!.textContent).toContain("Un punto pequeño, dentro o fuera, indica una diferencia incierta");
    ref.click();
    expect(page.querySelector(".pc-tap")!.textContent).toBe(original);
    ref.emit("keydown", { key: " " });
    expect(page.querySelector(".pc-refnote")!.textContent).toContain("Un rombo");
    ref.emit("keydown", { key: "Escape" });
    expect(page.querySelector(".pc-tap")!.textContent).toBe(original);
  });

  it("omits a sample count on older cards without it and the entire chart without a profile", () => {
    expect(openCard("en", axes(), null).querySelector(".pc-guide")!.textContent).toContain("Blitz only");
    expect(openCard("es", [], null).querySelector(".pc-fig")).toBeNull();
  });
});

describe("comparison chapter", () => {
  const [opening, tactics, , , strategy] = axes();
  const profile = {
    games: 45, overall: tactics, classes: [opening, tactics], combined: [strategy],
    clock: { classes: [{ id: "clock:<30", insufficient: true, decisions: 20 }] },
  };

  it("uses the reported non-check, non-capture estimate, sample, uncertainty and detectable gaps", () => {
    const page = reader("es", { sample: { games: 75 }, profile }).page("/level");
    expect(page.textContent).toContain("45 partidas de blitz de un total de 75");
    expect(page.textContent).toContain("La diferencia entre los dos ajustes no es concluyente.");
    expect(page.textContent).toContain("-90 Elo (intervalo del 95 % de -330 a +150, grado C)");
    expect(page.textContent).toContain("La diferencia mínima detectable es de 342 Elo.");
    const rows = page.querySelector(".lv-table")!.querySelector("tbody")!.querySelectorAll("tr");
    expect(rows.map(r => r.querySelector("td")!.textContent)).toEqual(["Apertura", "Jaque o captura", "Sin jaque ni captura"]);
    expect(rows.map(r => r.className)).toEqual(["hot", "", ""]);
    expect(rows[2].querySelectorAll("td").map(el => el.textContent)).toEqual(["Sin jaque ni captura", "+90", "-30 a +210", "B", "1050"]);
    expect(page.textContent).toContain("Sin jaque ni captura 172 Elo");
    expect(page.textContent).toContain("también incluye las jugadas con menos de 30 segundos");
    expect(profile.classes).toHaveLength(2);
  });

  it("supports saved studies without the combined class and retains tentative wording on findings", () => {
    const app = reader("en", { profile: { ...profile, combined: undefined, overall: opening } });
    const page = app.page("/level");
    expect(page.textContent).not.toContain("Strategy");
    expect(page.textContent).not.toContain("No check or capture");
    expect(page.textContent).toContain("Your opponents’ adjustment is higher than yours.");
    const claim = app.claim({ kind: "profile_gap", key: opening.id, params: { gap: -120, ciLow: -242, ciHigh: 2, grade: "B", detectableGap: 175 } });
    expect(claim).toContain("Your opponents’ adjustment may be higher. More games are needed");
    expect(claim).toContain("-120 Elo (95% interval from -242 to +2, grade B)");
    expect(claim).toContain("175 Elo");
    expect(claim).not.toContain("clear advantage");
  });

  it("states which adjustment is higher only when the report supports it", () => {
    const app = reader("es", { profile: { ...profile, overall: strategy } });
    expect(app.page("/level").textContent).toContain("Tu ajuste podría ser mayor. Faltan partidas para confirmarlo.");
    const params = { grade: "A", gap: 140, ciLow: 45, ciHigh: 235, detectableGap: 135 };
    const finding = { kind: "profile_gap", key: tactics.id, params };
    expect(app.claim(finding)).toContain("Tu ajuste es mayor que el de tus rivales.");
    expect(app.claim({ ...finding, params: { ...params, ciHigh: undefined } })).toContain("Faltan partidas o jugadas para comparar.");
  });
});
