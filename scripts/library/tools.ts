// Build-time tools for the exercise library: a pool of native Stockfish processes with an
// on-disk cache, the Lichess tablebase API with an on-disk cache, and Maia-3 in Node.
// Native Stockfish (same version as the repo's WASM build, full network) does the heavy
// search; verify.ts re-checks every final answer with the repo's own WASM engine.
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import * as ort from "onnxruntime-web";
import { MaiaRunner } from "../../src/core/maia-ort";
import { positionFromFen } from "../../src/core/chess";
import type { MaiaPrediction } from "../../src/core/maia";
import { winPercentFor } from "../../src/core/winprob";
import type { Score } from "../../src/core/types";

export interface Line {
  /** First move, standard UCI. */
  uci: string;
  /** Side-to-move point of view. */
  score: Score;
  /** Win % for the side to move (Lichess formula). */
  win: number;
  pv: string[];
  depth: number;
}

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
    this.fd = fs.openSync(file, "a");
  }
  get(k: string) {
    return this.map.get(k);
  }
  set(k: string, v: T) {
    this.map.set(k, v);
    fs.writeSync(this.fd, JSON.stringify([k, v]) + "\n");
  }
}

class Native {
  private proc: ChildProcessWithoutNullStreams;
  private buf = "";
  private waiter?: (line: string) => boolean;
  constructor(bin: string, hash: number) {
    this.proc = spawn(bin, [], { stdio: "pipe" });
    this.proc.stdout.on("data", (d: Buffer) => {
      this.buf += d.toString();
      let i: number;
      while ((i = this.buf.indexOf("\n")) >= 0) {
        const line = this.buf.slice(0, i).trim();
        this.buf = this.buf.slice(i + 1);
        if (this.waiter && this.waiter(line)) this.waiter = undefined;
      }
    });
    this.send("uci");
    this.send(`setoption name Threads value 1`);
    this.send(`setoption name Hash value ${hash}`);
  }
  send(c: string) {
    this.proc.stdin.write(c + "\n");
  }
  until(pred: (line: string) => boolean, onLine?: (l: string) => void): Promise<void> {
    return new Promise((res) => {
      this.waiter = (l) => {
        onLine?.(l);
        if (pred(l)) {
          res();
          return true;
        }
        return false;
      };
    });
  }
  async ready() {
    const p = this.until((l) => l === "readyok");
    this.send("isready");
    await p;
  }
  kill() {
    this.proc.kill();
  }
}

function parseInfo(l: string): { multipv: number; depth: number; score: Score; pv: string[] } | undefined {
  if (!l.startsWith("info ") || !l.includes(" pv ") || l.includes("bound")) return undefined;
  const t = l.split(" ");
  const at = (k: string) => t.indexOf(k);
  const depth = Number(t[at("depth") + 1]);
  const multipv = at("multipv") >= 0 ? Number(t[at("multipv") + 1]) : 1;
  const si = at("score");
  const score: Score = t[si + 1] === "mate" ? { mate: Number(t[si + 2]) } : { cp: Number(t[si + 2]) };
  return { multipv, depth, score, pv: t.slice(at("pv") + 1) };
}

export class EnginePoolNative {
  private idle: Native[] = [];
  private queue: ((e: Native) => void)[] = [];
  private cache: JsonlCache<Line[]>;
  constructor(cacheFile: string, size = Number(process.env.WORKERS ?? 9), bin = process.env.STOCKFISH ?? "stockfish") {
    // ENGINE_CACHE_ALSO: caches of the other bands (a puzzle may have been searched for a neighbour)
    this.cache = new JsonlCache(cacheFile, (process.env.ENGINE_CACHE_ALSO ?? "").split(",").filter(Boolean));
    for (let i = 0; i < size; i++) this.idle.push(new Native(bin, 64));
  }
  private take(): Promise<Native> {
    const e = this.idle.pop();
    if (e) return Promise.resolve(e);
    return new Promise((r) => this.queue.push(r));
  }
  private give(e: Native) {
    const q = this.queue.shift();
    if (q) q(e);
    else this.idle.push(e);
  }
  /** Lines sorted best first. `moves`: restrict the search (searchmoves). */
  async analyse(fen: string, opts: { multipv: number; nodes: number; moves?: string[] }): Promise<Line[]> {
    const key = `${fen}|${opts.multipv}|${opts.nodes}|${(opts.moves ?? []).join(",")}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const e = await this.take();
    try {
      await e.ready();
      e.send("ucinewgame");
      e.send(`setoption name MultiPV value ${opts.multipv}`);
      e.send(`position fen ${fen}`);
      const lines = new Map<number, { depth: number; score: Score; pv: string[] }>();
      const done = e.until(
        (l) => l.startsWith("bestmove"),
        (l) => {
          const i = parseInfo(l);
          if (i) lines.set(i.multipv, i);
        },
      );
      e.send(`go nodes ${opts.nodes}${opts.moves?.length ? " searchmoves " + opts.moves.join(" ") : ""}`);
      await done;
      const turn = fen.split(" ")[1] === "w" ? "white" : "black";
      const out: Line[] = [...lines.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([, v]) => ({ uci: v.pv[0], score: v.score, win: round1(winPercentFor(toWhite(v.score, turn), turn)), pv: v.pv.slice(0, 16), depth: v.depth }));
      this.cache.set(key, out);
      return out;
    } finally {
      this.give(e);
    }
  }
  stop() {
    for (const e of this.idle) e.kill();
  }
}

function toWhite(s: Score, turn: "white" | "black"): Score {
  if (turn === "white") return s;
  return "mate" in s && s.mate !== undefined ? { mate: -s.mate } : { cp: -(s as { cp: number }).cp };
}
const round1 = (x: number) => Math.round(x * 10) / 10;

/* ---------- Lichess tablebase (build time only) ---------- */
export interface TbMove {
  uci: string;
  /** Category for the side to move AFTER the move (the opponent). */
  category: string;
  dtm?: number | null;
}
export interface TbResult {
  /** Distance to mate in plies, when the server has it (five pieces or fewer). */
  dtm?: number;
  category: string;
  moves: TbMove[];
}

export class Tablebase {
  private cache: JsonlCache<TbResult>;
  private last = 0;
  private gate: Promise<void> = Promise.resolve();
  constructor(cacheFile: string, private readonly minGapMs = 700) {
    this.cache = new JsonlCache(cacheFile);
  }
  async probe(fen: string): Promise<TbResult> {
    const hit = this.cache.get(fen);
    if (hit) return hit;
    for (let attempt = 0; ; attempt++) {
      // one request at a time, minGapMs apart, however many callers wait
      const turn = this.gate.then(async () => {
        const wait = this.last + this.minGapMs - Date.now();
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        this.last = Date.now();
      });
      this.gate = turn;
      await turn;
      const res = await fetch(`https://tablebase.lichess.ovh/standard?fen=${encodeURIComponent(fen)}`, { headers: { "User-Agent": "cerno-library-build" } }).catch((e: unknown) => e as Error);
      if (res instanceof Error) {
        // a dropped connection must not lose an hour of selection
        if (attempt >= 5) throw res;
        await new Promise((r) => setTimeout(r, 5000));
        continue;
      }
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 60_000));
        continue;
      }
      if (!res.ok) {
        if (attempt < 3) {
          await new Promise((r) => setTimeout(r, 2000));
          continue;
        }
        throw new Error(`tablebase ${res.status} for ${fen}`);
      }
      const j = (await res.json()) as { category: string; dtm?: number; moves: TbMove[] };
      const out: TbResult = { category: j.category, dtm: j.dtm, moves: j.moves.map((m) => ({ uci: m.uci, category: m.category, dtm: m.dtm })) };
      this.cache.set(fen, out);
      return out;
    }
  }
}

/** Practical verdict for online play (50-move rule applies): cursed wins and blessed losses are draws. */
export function practical(category: string): "win" | "draw" | "loss" | "unknown" {
  if (category === "win") return "win";
  if (category === "loss") return "loss";
  if (category === "draw" || category === "cursed-win" || category === "blessed-loss") return "draw";
  return "unknown";
}
export function flip(v: "win" | "draw" | "loss" | "unknown") {
  return v === "win" ? "loss" : v === "loss" ? "win" : v;
}

/* ---------- Maia-3 in Node ---------- */
export class Maia {
  private constructor(private readonly runner: MaiaRunner, private cache: JsonlCache<Record<string, number>>) {}
  static async create(model: string, cacheFile: string) {
    const runner = await MaiaRunner.create(ort, fs.readFileSync(model));
    return new Maia(runner, new JsonlCache(cacheFile));
  }
  /** Policy (top moves to 99.5% mass) for Lichess blitz players at `elo` (both sides). */
  async policy(history: string[], elo: number): Promise<Record<string, number>> {
    const key = `${history.slice(-8).join("/")}|${elo}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const [p]: MaiaPrediction[] = await this.runner.predict([{ fens: history.slice(-8), eloSelf: elo, eloOppo: elo }]);
    const ranked = Object.entries(p.policy).sort((a, b) => b[1] - a[1]);
    const out: Record<string, number> = {};
    let acc = 0;
    for (const [u, q] of ranked) {
      out[u] = Math.round(q * 10000) / 10000;
      acc += q;
      if (acc >= 0.995) break;
    }
    this.cache.set(key, out);
    return out;
  }
}

/* ---------- shared by the scripts of the library ---------- */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
export function legalCount(fen: string): number {
  let n = 0;
  for (const [, dests] of positionFromFen(fen).allDests()) n += dests.size();
  return n;
}
/** Regime 1 (600-800): one-move tactics, a quarter of two-move ones; above: two moves or more, a quarter of one-move ones. */
export function fitsRegime(regime: number, id: string, line: string[]): boolean {
  const n = Math.ceil(line.length / 2), quarter = hash(id) % 4 === 0;
  return regime >= 2 ? n >= 2 || quarter : n === 1 || (n === 2 && quarter);
}
