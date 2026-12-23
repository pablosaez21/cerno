// The written explanations of the exercise library (public/folio/library/why/): their format and
// the check every text passes before it ships. The prose is written by a language model from
// computed fact sheets (scripts/library/facts.ts); this module holds it to the board: every move it
// names must be one of the computed lines, and every "knight on f3" must be true in some position
// of those lines. It cannot judge the reasoning: that takes a reader. No browser APIs.
import type { Role } from "chessops/types";
import { parseSquare } from "chessops/util";
import { playLine, sanOf, fenOf } from "./chess";
import type { LibraryItem } from "./library";

export type WhyLang = "es" | "en";
/** One exercise as written: `moves[i]` explains move i of the shown line; `wrong` is keyed by SAN. */
export interface WhyDraft { idea: string; moves: string[]; wrong: Record<string, string> }
/** One exercise as served. `line`: the wrong move and what follows, to play it on the board. */
export interface WhyText { idea: string; moves: string[]; wrong: { san: string; line: string[]; text: string }[] }
export interface WhyFile { version: 1; band: string; lang: WhyLang; items: Record<string, WhyText> }
/** The computed lines a text may talk about, besides the shown one. */
export interface WhyLines { wrong: Record<string, string[]>; other: string[][]; pass?: { fen: string; line: string[] } }

export const WHY_MAX_WORDS = { idea: 55, move: 36, wrong: 40 } as const;
/** Moves in notation per text: beyond this it reads as a variation, not as an explanation. */
export const WHY_MAX_SAN = 2;
/** Words the texts must not use: the tool's own vocabulary and commentator's adjectives. */
export const WHY_BANNED: Record<WhyLang, RegExp> = {
  es: /—|–|[!¡]|%|\b(motor|stockfish|m[aá]quina|m[oó]dulo|ficha|tablebase|brillante|demoledor\w*|letal|elegante|crucial|(?<!casillas? )clave|imparable|magistral|devastador\w*|fulminante|contundente)\b/i,
  en: /—|–|!|%|\b(engine|stockfish|computer|tablebase|fact sheet|brilliant|crushing|deadly|elegant|crucial|unstoppable|masterful|devastating|key move|decisive blow)\b/i,
};

const ROLES: Record<WhyLang, Record<string, Role>> = {
  es: { rey: "king", dama: "queen", torre: "rook", alfil: "bishop", caballo: "knight", "peón": "pawn" },
  en: { king: "king", queen: "queen", rook: "rook", bishop: "bishop", knight: "knight", pawn: "pawn" },
};
/** "la torre de e1", "caballo negro en f6", "the rook on e1": a piece said to stand on a square. */
const STANDS: Record<WhyLang, RegExp> = {
  es: /\b(rey|dama|torre|alfil|caballo|peón)(?: (?:blanc[oa]|negr[oa]|rival|enemig[oa]|tuy[oa]|suy[oa]|pasad[oa]))? (?:de|en) ([a-h][1-8])\b/gi,
  en: /\b(king|queen|rook|bishop|knight|pawn) (?:on|from) ([a-h][1-8])\b/gi,
};
export const showLine = (it: LibraryItem) => (it.format === "line" ? it.line! : it.show);
const words = (s: string) => s.trim().split(/\s+/).length;

/** Everything wrong with one written exercise; empty when it can ship. */
export function checkWhy(it: LibraryItem, lines: WhyLines, d: WhyDraft, lang: WhyLang): string[] {
  const bad: string[] = [], shown = showLine(it);
  const walks = [{ fen: it.fen, line: shown }, ...[...Object.values(lines.wrong), ...lines.other].map((line) => ({ fen: it.fen, line })), ...(lines.pass ? [lines.pass] : [])];
  const sans = new Set<string>(), stands = new Set<string>();
  for (const w of walks) {
    const { positions } = playLine(w.fen, w.line);
    positions.forEach((p, i) => {
      for (const [s, pc] of p.board) stands.add(pc.role + s);
      if (w.line[i]) sans.add(sanOf(fenOf(p), w.line[i]) ?? "");
    });
  }
  for (const u of [...(it.accept ?? []), ...(it.fine ?? []), ...(it.options ?? [])]) sans.add(sanOf(it.fen, u) ?? "");

  if (!Array.isArray(d.moves) || !d.moves.length) return ["no moves"];
  if (it.format === "line" ? d.moves.length !== shown.length : d.moves.length > shown.length) bad.push(`${d.moves.length} moves explained, the line has ${shown.length}`);
  const want = Object.keys(lines.wrong).sort().join(" "), have = Object.keys(d.wrong ?? {}).sort().join(" ");
  if (want !== have) bad.push(`wrong moves: expected "${want}", got "${have}"`);

  const texts: [string, string, number][] = [["idea", d.idea, WHY_MAX_WORDS.idea], ...d.moves.map((t, i): [string, string, number] => [`move ${i + 1}`, t, WHY_MAX_WORDS.move]), ...Object.entries(d.wrong ?? {}).map(([k, t]): [string, string, number] => [`wrong ${k}`, t, WHY_MAX_WORDS.wrong])];
  for (const [where, text, max] of texts) {
    if (typeof text !== "string" || !text.trim()) { bad.push(`${where}: empty`); continue; }
    if (words(text) > max) bad.push(`${where}: ${words(text)} words`);
    const w = text.match(WHY_BANNED[lang]);
    if (w) bad.push(`${where}: "${w[0]}"`);
    const named = [...text.matchAll(/\[/g)].length;
    if (named > WHY_MAX_SAN) bad.push(`${where}: ${named} moves in notation`);
    if (/[<>&]/.test(text)) bad.push(`${where}: markup`);
    for (const m of text.matchAll(/\[([^\]]*)\]/g)) if (!sans.has(m[1])) bad.push(`${where}: [${m[1]}] is not in the computed lines`);
    for (const m of text.replace(/\[[^\]]*\]/g, "").matchAll(/(?<![\w])(?:[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|O-O(?:-O)?)[+#]?/g)) bad.push(`${where}: ${m[0]} without brackets`);
    for (const m of text.matchAll(STANDS[lang])) if (!stands.has(ROLES[lang][m[1].toLowerCase()] + parseSquare(m[2] as "a1"))) bad.push(`${where}: no ${m[0]}`);
  }
  return bad;
}

/** The served form of a checked draft. */
export function toWhyText(lines: WhyLines, d: WhyDraft): WhyText {
  return { idea: d.idea.trim(), moves: d.moves.map((x) => x.trim()), wrong: Object.entries(lines.wrong).map(([san, line]) => ({ san, line, text: d.wrong[san].trim() })) };
}
