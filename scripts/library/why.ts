// Checks the written explanations against the board (src/core/why.ts) and, when all of a band's
// texts pass, writes public/folio/library/why/<band>.<lang>.json, and next to this script the lines
// they were checked against (why-lines/<band>.json), so that the tests can check them again.
// Usage: npx tsx scripts/library/why.ts <facts dir> <band> <draft.json ...> [--check]
import fs from "node:fs";
import path from "node:path";
import type { LibraryBandFile } from "../../src/core/library";
import { checkWhy, toWhyText, type WhyDraft, type WhyFile, type WhyLang, type WhyLines } from "../../src/core/why";

const args = process.argv.slice(2), only = args.includes("--check");
const [dir, band, ...files] = args.filter((x) => x !== "--check");
const items = Object.values((JSON.parse(fs.readFileSync(`public/folio/library/${band}.json`, "utf8")) as LibraryBandFile).categories).flatMap((x) => x!);
const lines = JSON.parse(fs.readFileSync(path.join(dir, `${band}.lines.json`), "utf8")) as Record<string, WhyLines>;
const drafts: Record<string, Record<WhyLang, WhyDraft>> = Object.assign({}, ...files.map((f) => JSON.parse(fs.readFileSync(f, "utf8"))));

let bad = 0;
const opening = new Map<string, string[]>(), out = { es: {} as WhyFile["items"], en: {} as WhyFile["items"] };
for (const it of items) {
  const d = drafts[it.id];
  if (!d) { if (!only) { bad++; console.log(it.id, "missing"); } continue; }
  const list = (["es", "en"] as const).flatMap((l) => (d[l] ? checkWhy(it, lines[it.id], d[l], l).map((x) => `${l} ${x}`) : [`${l} missing`]));
  if (d.es?.moves?.length !== d.en?.moves?.length) list.push("es and en explain a different number of moves");
  if (list.length) { bad += list.length; console.log(it.id, "\n  " + list.join("\n  ")); continue; }
  for (const l of ["es", "en"] as const) {
    out[l][it.id] = toWhyText(lines[it.id], d[l]);
    const k = l + " " + d[l].idea.split(/\s+/).slice(0, 4).join(" ").toLowerCase();
    opening.set(k, [...(opening.get(k) ?? []), it.id]);
  }
}
for (const [k, ids] of opening) if (ids.length > 3) console.log(`repeated opening (${ids.length}): ${k}`);
console.log(`${band}: ${Object.keys(drafts).length} drafts, ${bad} problems`);
if (!only && !bad) {
  fs.mkdirSync("public/folio/library/why", { recursive: true });
  for (const l of ["es", "en"] as const) fs.writeFileSync(`public/folio/library/why/${band}.${l}.json`, JSON.stringify({ version: 1, band, lang: l, items: out[l] } satisfies WhyFile));
  fs.mkdirSync("scripts/library/why-lines", { recursive: true });
  fs.writeFileSync(`scripts/library/why-lines/${band}.json`, JSON.stringify(lines));
}
process.exitCode = bad ? 1 : 0;
