import fs from "node:fs";
import path from "node:path";

/** Append-only JSON-lines cache: survives crashes, loads fast. */
export class JsonlCache<T> {
  private map = new Map<string, T>();
  private fd: number;
  /** `also`: other cache files to read from (never written). */
  constructor(file: string, also: string[] = []) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    for (const f of [...also, file])
      if (fs.existsSync(f)) for (const line of fs.readFileSync(f, "utf8").split("\n")) {
        if (!line) continue;
        try {
          const [k, v] = JSON.parse(line);
          this.map.set(k, v);
        } catch {
          /* torn last line */
        }
      }
    // a crash may have cut the last line: end it, so the next one is not lost with it
    const torn = fs.existsSync(file) && fs.statSync(file).size > 0 && !fs.readFileSync(file, "utf8").endsWith("\n");
    this.fd = fs.openSync(file, "a");
    if (torn) fs.writeSync(this.fd, "\n");
  }
  get(k: string) {
    return this.map.get(k);
  }
  set(k: string, v: T) {
    this.map.set(k, v);
    fs.writeSync(this.fd, JSON.stringify([k, v]) + "\n");
  }
}
