// After `next build`: puts the interface's scripts and stylesheets in out/ under their hashed URLs
// (scripts/folio-urls.mjs). The plain copies in out/folio/ stay, for pages opened before a deploy.
import fs from "node:fs";
import path from "node:path";
import { folioUrls } from "./folio-urls.mjs";

const out = path.resolve(process.argv[2] ?? "out");
const html = fs.readFileSync(path.join(out, "index.html"), "utf8");
const urls = Object.entries(folioUrls(path.join(out, "folio")));
for (const [file, url] of urls) {
  const from = path.join(out, "folio", file);
  // A file that changed after the page was built would leave the page asking for a URL that is not there.
  if (!html.includes(`"${url}"`)) throw new Error(`folio: index.html does not load ${url}`);
  // The copy is in another folder: a relative url() in it would point nowhere.
  if (file.endsWith(".css") && /url\((?!["']?(?:data:|\/|#))/.test(fs.readFileSync(from, "utf8"))) throw new Error(`folio: ${file} has a relative url()`);
  const to = path.join(out, url);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}
console.log(`folio: ${urls.length} files versioned`);
