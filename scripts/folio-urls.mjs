// The URL of each interface script and stylesheet in a production build. It carries the hash of the
// file's content, so it can be cached for good: other content always has another URL. The folder is
// the one Next uses for its own hashed files: Vercel sends "immutable" for it, and only when the
// file exists (a 404 there is not cached).
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export function folioUrls(dir = "public/folio") {
  const files = fs.readdirSync(dir, { recursive: true }).map((f) => String(f).split(path.sep).join("/")).filter((f) => /\.(js|css)$/.test(f)).sort();
  return Object.fromEntries(files.map((file) => {
    const hash = crypto.createHash("sha256").update(fs.readFileSync(path.join(dir, file))).digest("hex").slice(0, 16);
    return [file, `/_next/static/media/folio/${file.replace(/(\.\w+)$/, `.${hash}$1`)}`];
  }));
}
