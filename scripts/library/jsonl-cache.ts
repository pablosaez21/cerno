import fs from "node:fs";
import path from "node:path";
import { StringDecoder } from "node:string_decoder";

/** The lines of a file, read in pieces: the whole file may not fit in one string. */
function* linesOf(file: string): Generator<string> {
  const fd = fs.openSync(file, "r");
  try {
    const piece = Buffer.allocUnsafe(1 << 20), decoder = new StringDecoder("utf8");
    let rest = "";
    for (let n; (n = fs.readSync(fd, piece)) > 0; ) {
      const lines = (rest + decoder.write(piece.subarray(0, n))).split("\n");
      rest = lines.pop()!;
      yield* lines;
    }
    yield rest + decoder.end();
  } finally {
    fs.closeSync(fd);
  }
}

/** Append-only JSON-lines cache: survives crashes, loads fast. Several processes can write the same file. */
export class JsonlCache<T> {
  private map = new Map<string, T>();
  private fd: number;
  /** `also`: other cache files to read from (never written). */
  constructor(file: string, also: string[] = []) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    for (const f of [...also, file])
      if (fs.existsSync(f)) for (const line of linesOf(f)) {
        if (!line) continue;
        try {
          const [k, v] = JSON.parse(line);
          this.map.set(k, v);
        } catch {
          /* a line cut by a crash */
        }
      }
    this.fd = fs.openSync(file, "a+");
    // a crash may have cut the last line: end it, so the next one is not lost with it
    const size = fs.fstatSync(this.fd).size, last = Buffer.alloc(1);
    if (size && fs.readSync(this.fd, last, 0, 1, size - 1) && last.toString() !== "\n") fs.writeSync(this.fd, "\n");
  }
  get(k: string) {
    return this.map.get(k);
  }
  set(k: string, v: T) {
    this.map.set(k, v);
    fs.writeSync(this.fd, JSON.stringify([k, v]) + "\n");
  }
}
