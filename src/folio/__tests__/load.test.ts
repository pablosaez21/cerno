import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { folioUrls } from "../../../scripts/folio-urls.mjs";
import { FOLIO_SCRIPTS, FOLIO_STYLES } from "../files";
import { loadFonts, loadScripts } from "../load";

interface Tag { tag: string; rel?: string; href?: string; src?: string; async?: boolean; onload?: () => void; onerror?: () => void }

/** A page that records the elements added to it, in order. */
function fakePage(refetch: () => Promise<Response> = () => Promise.reject(new TypeError("offline"))) {
  const added: Tag[] = [];
  const box = { appendChild: (el: Tag) => void added.push(el) };
  const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(refetch);
  vi.stubGlobal("document", { createElement: (tag: string): Tag => ({ tag }), head: box, body: box });
  vi.stubGlobal("fetch", fetch);
  return { added, fetch, of: (tag: string) => added.filter((e) => e.tag === tag) };
}
const settle = () => new Promise((r) => setTimeout(r));
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("loadScripts", () => {
  it("requests every script at once and runs none until all have arrived", async () => {
    const page = fakePage();
    const done = loadScripts(["a.js", "b.js", "c.js"]);
    expect(page.of("link").map((l) => l.href)).toEqual(["a.js", "b.js", "c.js"]);
    const [a, b, c] = page.of("link");
    c.onload!(); a.onload!();
    await settle();
    expect(page.of("script")).toEqual([]);
    b.onload!();
    await settle();
    expect(page.of("script").map((s) => [s.src, s.async])).toEqual([["a.js", false], ["b.js", false], ["c.js", false]]);
    page.of("script").forEach((s) => s.onload!());
    await done;
    expect(page.fetch).not.toHaveBeenCalled();
  });

  it("asks again once for a script that fails, and still runs it in its place", async () => {
    const page = fakePage(() => Promise.resolve(new Response("window.B = 1")));
    const done = loadScripts(["a.js", "b.js", "c.js"]);
    const [a, b, c] = page.of("link");
    a.onload!(); c.onload!(); b.onerror!();
    await settle();
    expect(page.fetch.mock.calls).toEqual([["b.js", { cache: "reload" }]]);
    const scripts = page.of("script");
    expect([scripts[0].src, scripts[2].src]).toEqual(["a.js", "c.js"]);
    expect(await (await import("node:buffer")).resolveObjectURL(scripts[1].src!)!.text()).toBe("window.B = 1");
    scripts.forEach((s) => s.onload!());
    await done;
  });

  it.each([["the network fails", () => Promise.reject(new TypeError("offline"))], ["it is not there", () => Promise.resolve(new Response("", { status: 404 }))]])("gives up after one retry when %s, and runs nothing", async (_, refetch) => {
    const page = fakePage(refetch);
    const done = loadScripts(["a.js", "b.js"]);
    const [a, b] = page.of("link");
    a.onload!(); b.onerror!();
    await expect(done).rejects.toThrow("No se pudo cargar b.js");
    expect(page.fetch).toHaveBeenCalledTimes(1);
    expect(page.of("script")).toEqual([]);
  });
});

describe("loadFonts", () => {
  it("resolves when the fonts are declared, when they fail, and when they never answer", async () => {
    vi.useFakeTimers();
    const page = fakePage();
    const loads = ["ok", "broken", "hung"].map((f) => loadFonts(f, 3000));
    page.added[0].onload!();
    page.added[1].onerror!();
    await Promise.all(loads.slice(0, 2));
    let waiting = true;
    void loads[2].then(() => (waiting = false));
    await vi.advanceTimersByTimeAsync(2999);
    expect(waiting).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(waiting).toBe(false);
  });
});

describe("versioned files", () => {
  const ROOT = path.resolve(__dirname, "../../..");
  /** An exported app with one script and one stylesheet, whose page loads `urls`. */
  function exported(files: Record<string, string>, urls?: string[]) {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), "cerno-out-"));
    for (const [f, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(out, "folio", f)), { recursive: true });
      fs.writeFileSync(path.join(out, "folio", f), text);
    }
    fs.writeFileSync(path.join(out, "index.html"), (urls ?? Object.values(folioUrls(path.join(out, "folio")))).map((u) => `<link href="${u}"/>`).join(""));
    return out;
  }
  const version = (out: string) => execFileSync(process.execPath, [path.join(ROOT, "scripts/version-folio.mjs"), out], { stdio: "pipe" });

  it("gives every script and stylesheet the page loads a URL in the folder Vercel caches for good", () => {
    const urls = folioUrls(path.join(ROOT, "public/folio"));
    expect(Object.keys(urls).sort()).toEqual([...FOLIO_SCRIPTS, ...FOLIO_STYLES].sort());
    for (const u of Object.values(urls)) expect(u).toMatch(/^\/_next\/static\/media\/folio\/.+\.[0-9a-f]{16}\.(js|css)$/);
  });

  it("changes the URL of a file when its content changes, and only that one", () => {
    const a = folioUrls(path.join(exported({ "a.js": "1", "vendor/b.js": "1" }), "folio"));
    const b = folioUrls(path.join(exported({ "a.js": "2", "vendor/b.js": "1" }), "folio"));
    expect(b["a.js"]).not.toBe(a["a.js"]);
    expect(b["vendor/b.js"]).toBe(a["vendor/b.js"]);
  });

  it("writes each file under its URL, byte for byte, and keeps the plain copy", () => {
    const files = { "a.js": "var a = 'é';\n", "s.css": "a{background:url(/folio/x.svg)}b{mask:url(\"data:image/svg+xml;base64,AA\")}" };
    const out = exported(files);
    version(out);
    for (const [f, url] of Object.entries(folioUrls(path.join(out, "folio")))) {
      expect(fs.readFileSync(path.join(out, url), "utf8")).toBe(files[f as keyof typeof files]);
      expect(fs.existsSync(path.join(out, "folio", f))).toBe(true);
    }
  });

  it("fails the build if the page asks for other content, or a stylesheet has a relative url()", () => {
    expect(() => version(exported({ "a.js": "new" }, ["/_next/static/media/folio/a.0000000000000000.js"]))).toThrow(/index\.html does not load/);
    expect(() => version(exported({ "s.css": "a{background:url(brands/x.svg)}" }))).toThrow(/relative url/);
  });
});
