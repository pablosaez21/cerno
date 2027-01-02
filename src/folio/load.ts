// Loads the interface's scripts and fonts without letting one slow or failed request stop the rest.

const failed = (src: string) => new Error(`No se pudo cargar ${src}`);

/** Downloads a script without running it, and asks once more if it fails. Resolves to the URL to run. */
function download(src: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "script";
    link.href = src;
    link.onload = () => resolve(src);
    // "reload" goes past whatever the browser's cache holds for this URL and replaces it. What arrives
    // is run as a blob: Chromium gives a script the preload that failed if it has the same URL.
    link.onerror = () => void fetch(src, { cache: "reload" })
      .then((r) => (r.ok ? r.blob() : Promise.reject(r)))
      .then((body) => resolve(URL.createObjectURL(body)))
      .catch(() => reject(failed(src)));
    document.head.appendChild(link);
  });
}

function run(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.async = false; // in the order they were added
    s.onload = () => resolve();
    s.onerror = () => reject(failed(src));
    document.body.appendChild(s);
  });
}

/** Requests every script at once and runs them in order. None runs before all have arrived: a script
 *  that is asked for again must still run before the ones that read its globals. */
export async function loadScripts(urls: string[]): Promise<void> {
  await Promise.all((await Promise.all(urls.map(download))).map(run));
}

/** Adds the font stylesheet without blocking the page, which shows its fallback fonts meanwhile.
 *  Resolves once the fonts are declared, or can be given up on: a failure, or `wait` ms. */
export function loadFonts(href: string, wait = 3000): Promise<void> {
  return new Promise((resolve) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.onload = link.onerror = () => resolve();
    setTimeout(resolve, wait);
    document.head.appendChild(link);
  });
}
