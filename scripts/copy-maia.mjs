// Puts the onnxruntime-web runtime in public/ort and the Maia-3 models in
// public/models. Models come from MAIA_MODEL_DIR (local export) or from
// MAIA_MODEL_BASE_URL (default: the GitHub release of this repo); each file is
// checked against its pinned SHA-256. Only the 5M model is published.
// A missing model is not fatal: the report is built without level fields.
import crypto from "node:crypto";
import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";

const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

// The workers are bundled here, not by Next: Turbopack emits `new URL("x.ts")` as a raw asset.
await build({
  entryPoints: [
    "src/core/maia-worker.ts",
    // The wait screen's live findings, off the page's thread (src/folio/findings-worker.ts).
    "src/folio/findings-worker.ts",
  ],
  bundle: true,
  format: "esm",
  target: "es2022",
  outdir: "public",
  entryNames: "[name]",
  logLevel: "warning",
  minify: true,
});
// Only the runtime the worker asks for: the package has four, and the other three are 62 MB that
// no page loads. Files of earlier builds go too.
const ort = path.resolve("node_modules/onnxruntime-web/dist");
const used = new Set(fs.readFileSync("public/maia-worker.js", "utf8").match(/ort-wasm-simd-threaded[\w.]*\.(?:mjs|wasm)/g));
for (const ext of [".mjs", ".wasm"]) if (![...used].some((f) => f.endsWith(ext))) throw new Error(`maia: the worker names no ${ext} runtime`);
// The worker downloads the runtime itself and checks it against a pin (src/core/maia-files.ts).
const pins = fs.readFileSync("src/core/maia-files.ts", "utf8");
for (const f of used) {
  if (!f.endsWith(".wasm")) continue;
  const hash = sha(fs.readFileSync(path.join(ort, f)));
  if (!pins.includes(f) || !pins.includes(hash)) throw new Error(`maia: MAIA_RUNTIME in src/core/maia-files.ts must name ${f} with SHA-256 ${hash}`);
}
fs.rmSync("public/ort", { recursive: true, force: true });
fs.mkdirSync("public/ort", { recursive: true });
for (const f of used) fs.copyFileSync(path.join(ort, f), path.join("public/ort", f));

const MODELS = {
  "maia3-5m.onnx": "26c8e5ac570b008abe91fa5744de533a45658baa2e8ad1cf57f1ed2543b887b6",
  "maia3-23m.onnx": "4e33890fea9f813d44d0d38e9d01f9da725311469152eaa5f80e4d77ffeaf04b",
};
fs.mkdirSync("public/models", { recursive: true });
for (const [name, hash] of Object.entries(MODELS)) {
  const dest = path.join("public/models", name);
  if (fs.existsSync(dest) && sha(fs.readFileSync(dest)) === hash) continue;
  let buf;
  if (process.env.MAIA_MODEL_DIR && fs.existsSync(path.join(process.env.MAIA_MODEL_DIR, name))) buf = fs.readFileSync(path.join(process.env.MAIA_MODEL_DIR, name));
  else {
    const base = process.env.MAIA_MODEL_BASE_URL ?? "https://github.com/pablosaez21/cerno/releases/download/maia3-onnx-v1";
    const res = await fetch(`${base}/${name}`).catch(() => undefined);
    if (res?.ok) buf = Buffer.from(await res.arrayBuffer());
  }
  if (!buf) {
    console.warn(
      name === "maia3-5m.onnx"
        ? `maia: ${name} not available, reports will be built without level metrics`
        : `maia: ${name} not available (optional, only for the /lab benchmark)`,
    );
    continue;
  }
  if (sha(buf) !== hash) throw new Error(`maia: ${name} has the wrong SHA-256`);
  fs.writeFileSync(dest, buf);
  console.log(`maia: ${name} ready`);
}
