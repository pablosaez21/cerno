// The written explanations: the check that holds them to the board, and the shipped files.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { playLine } from "../chess";
import { LIBRARY_BANDS, type LibraryBandFile, type LibraryItem } from "../library";
import { checkWhy, toWhyText, WHY_MAX_WORDS, type WhyDraft, type WhyFile, type WhyLang, type WhyLines } from "../why";

// White mates on the back rank: 1.Ra8#
const item = { id: "x", format: "line", fen: "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1", line: ["a1a8"], show: [] } as unknown as LibraryItem;
const lines: WhyLines = { wrong: { "Ra7": ["a1a7", "g7g6"] }, other: [] };
const good: WhyDraft = {
  idea: "El rey negro no puede salir de la última fila: sus peones le tapan el paso.",
  moves: ["La torre de a1 sube a a8 y da mate, porque la torre en a8 ataca toda la fila."],
  wrong: { "Ra7": "La torre se queda en a7 y el negro abre una salida con [g6]." },
};
const check = (d: Partial<WhyDraft>, lang: WhyLang = "es") => checkWhy(item, lines, { ...good, ...d }, lang);

describe("the check of a written explanation", () => {
  it("passes a text that is true on the board", () => expect(check({})).toEqual([]));
  it("catches a piece that never stands on that square, in both languages", () => {
    expect(check({ idea: "El caballo de f3 ayuda." })).toEqual(["idea: no caballo de f3"]);
    expect(check({ idea: "The rook on b1 helps." }, "en")).toEqual(["idea: no rook on b1"]);
  });
  it("catches a move outside the computed lines, and one written without brackets", () => {
    expect(check({ idea: "También gana [Rb1]." })).toEqual(["idea: [Rb1] is not in the computed lines"]);
    expect(check({ idea: "También gana Ra8# aquí." })).toEqual(["idea: Ra8# without brackets"]);
  });
  it("catches a text that is too long, chains moves or uses the tool's words", () => {
    expect(check({ moves: [Array(WHY_MAX_WORDS.move + 1).fill("va").join(" ")] })).toEqual([`move 1: ${WHY_MAX_WORDS.move + 1} words`]);
    expect(check({ idea: "Sigue [Ra7], [g6] y [Ra8#]." })).toEqual(["idea: 3 moves in notation"]);
    expect(check({ idea: "El motor prefiere la torre." })).toEqual(['idea: "motor"']);
  });
  it("needs a text for every move and for every wrong move", () => {
    expect(check({ moves: ["Mate.", "Y otra."] })).toEqual(["2 moves explained, the line has 1"]);
    expect(check({ moves: [] })).toEqual(["no moves"]);
    expect(check({ wrong: {} })).toEqual(['wrong moves: expected "Ra7", got ""']);
    expect(check({ idea: " " })).toEqual(["idea: empty"]);
  });
  it("serves the wrong move with its line, to play it on the board", () =>
    expect(toWhyText(lines, good).wrong).toEqual([{ san: "Ra7", line: ["a1a7", "g7g6"], text: good.wrong.Ra7 }]));
});

describe("the shipped explanations", () => {
  const dir = path.join(process.cwd(), "public/folio/library");
  const read = <T,>(f: string) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as T;
  for (const { id: band } of LIBRARY_BANDS) {
    it(`${band}: every exercise is explained move by move in both languages`, () => {
      const items = Object.values(read<LibraryBandFile>(`${band}.json`).categories).flatMap((x) => x ?? []);
      const computed = JSON.parse(fs.readFileSync(path.join(process.cwd(), `scripts/library/why-lines/${band}.json`), "utf8")) as Record<string, WhyLines>;
      for (const lang of ["es", "en"] as const) {
        const file = read<WhyFile>(`why/${band}.${lang}.json`);
        expect([file.version, file.band, file.lang]).toEqual([1, band, lang]);
        expect(Object.keys(file.items).sort()).toEqual(items.map((x) => x.id).sort());
        for (const x of items) {
          const w = file.items[x.id];
          expect(checkWhy(x, computed[x.id], { ...w, wrong: Object.fromEntries(w.wrong.map((y) => [y.san, y.text])) }, lang), `${x.id} ${lang}`).toEqual([]);
          for (const y of w.wrong) expect(playLine(x.fen, y.line).positions.length, `${x.id} ${y.san}`).toBe(y.line.length + 1);
        }
      }
    });
  }
});
