// public/folio/library/index.json: every band (built or not, how many positions) and its edges on
// each scale a player can read them on. Run by select.ts after a band is built, or on its own:
//   npx tsx scripts/library/write-index.ts
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { LIBRARY_BANDS, type LibraryBandFile } from "../../src/core/library";
import { bandEdgesOn, WORKBOOK_SCALES } from "../../src/core/workbook-plan";

export function writeIndex(dir = path.join("public/folio/library")): string {
  const bands = LIBRARY_BANDS.map((b) => {
    const f = path.join(dir, `${b.id}.json`), built = fs.existsSync(f);
    const n = built ? Object.values((JSON.parse(fs.readFileSync(f, "utf8")) as LibraryBandFile).categories).flat().length : 0;
    return { id: b.id, lo: b.lo, hi: b.hi, built, n };
  });
  const scales = Object.fromEntries(WORKBOOK_SCALES.map((s) => [s, bandEdgesOn(s)]));
  const dest = path.join(dir, "index.json");
  fs.writeFileSync(dest, JSON.stringify({ version: 1, bands, scales }));
  return dest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log("->", writeIndex());
