// UCI: parsing of Stockfish's output and the driver of one engine. The transport (Web Worker in
// the browser, worker_threads in Node scripts) is injected through `UciTransport`.
import { positionFromFen } from "./chess";
import type { EngineLine, PositionEval, Score } from "./types";

/** Safe to count by reason. The underlying error may contain a URL or move. */
export class EngineError extends Error {
  constructor(readonly reason: "engine_start" | "engine_worker" | "engine_timeout" | "engine_output", message: string, cause?: unknown) {
    super(message, { cause });
  }
}

export interface UciTransport {
  send(cmd: string): void;
  onLine(cb: (line: string) => void): void;
  /** The engine died (its script did not load, WASM trap, out of memory). Optional: scripted engines never do. */
  onError?(cb: (e: Error) => void): void;
  terminate(): void;
}

export interface AnalyseRequest {
  fen: string;
  nodes: number;
  multiPv: number;
}

/** Parses one `info` line. Returns undefined for lines without a usable score. */
export function parseInfo(line: string): { multipv: number; depth: number; score: Score; pv: string[]; nodes?: number } | undefined {
  if (!line.startsWith("info ") || !line.includes(" score ") || !line.includes(" pv ")) return undefined;
  if (line.includes(" lowerbound") || line.includes(" upperbound")) return undefined;
  const t = line.split(" ");
  let depth = 0;
  let multipv = 1;
  let score: Score | undefined;
  let nodes: number | undefined;
  let pv: string[] = [];
  for (let i = 1; i < t.length; i++) {
    switch (t[i]) {
      case "depth":
        depth = Number(t[++i]);
        break;
      case "multipv":
        multipv = Number(t[++i]);
        break;
      case "nodes":
        nodes = Number(t[++i]);
        break;
      case "score": {
        const kind = t[++i];
        const value = Number(t[++i]);
        score = kind === "mate" ? { mate: value } : { cp: value };
        break;
      }
      case "pv":
        pv = t.slice(i + 1);
        i = t.length;
        break;
    }
  }
  if (!score) return undefined;
  return { multipv, depth, score, pv, nodes };
}

/** Engine scores are from the side to move; convert to White's point of view. */
export function toWhitePov(score: Score, whiteToMove: boolean): Score {
  if (whiteToMove) return score;
  return "mate" in score ? { mate: -score.mate } : { cp: -score.cp };
}

/** Checkmate, stalemate and dead positions need no engine. */
export function terminalEval(fen: string): PositionEval | undefined {
  const pos = positionFromFen(fen);
  if (pos.isCheckmate()) {
    // Side to move is mated. Encode as mate in 0 with the winner's sign (±0 is not usable).
    const score: Score = { mate: pos.turn === "white" ? -1 : 1 };
    return { lines: [], score, nodes: 0, terminal: true };
  }
  if (pos.isStalemate() || pos.isInsufficientMaterial()) {
    return { lines: [], score: { cp: 0 }, nodes: 0, terminal: true };
  }
  return undefined;
}

/** Drives one engine: a command, then the lines it answers with. */
export class EngineRunner {
  private wait: { prefix: string; lines: string[]; resolve: (lines: string[]) => void; reject: (e: Error) => void } | undefined;
  private failure: Error | undefined;
  private currentMultiPv = 1;
  /** Searches run on this engine (terminal positions do not reach it). */
  searches = 0;

  constructor(private readonly transport: UciTransport) {
    transport.onLine((line) => {
      const w = this.wait;
      if (!w) return;
      w.lines.push(line);
      if (!line.startsWith(w.prefix)) return;
      this.wait = undefined;
      w.resolve(w.lines);
    });
    transport.onError?.((e) => this.fail(e));
  }

  /** Settles what the engine was asked: a dead or terminated engine never answers. */
  private fail(e: Error): void {
    this.failure ??= e;
    const w = this.wait;
    this.wait = undefined;
    w?.reject(this.failure);
  }

  private command(prefix: string, ...commands: string[]): Promise<string[]> {
    if (this.failure) return Promise.reject(this.failure);
    return new Promise((resolve, reject) => {
      this.wait = { prefix, lines: [], resolve, reject };
      // Even postMessage can throw synchronously. Reject the same promise the caller awaits.
      try {
        for (const command of commands) this.transport.send(command);
      } catch (e) {
        this.fail(e as Error);
      }
    });
  }

  async init(hashMb = 32): Promise<void> {
    await this.command("uciok", "uci");
    await this.command("readyok", `setoption name Hash value ${hashMb}`, "setoption name UCI_AnalyseMode value true", "isready");
  }

  async newGame(): Promise<void> {
    await this.command("readyok", "ucinewgame", "isready");
  }

  async analyse(req: AnalyseRequest): Promise<PositionEval> {
    const terminal = terminalEval(req.fen);
    if (terminal) return terminal;
    if (req.multiPv !== this.currentMultiPv) {
      this.transport.send(`setoption name MultiPV value ${req.multiPv}`);
      this.currentMultiPv = req.multiPv;
    }
    const whiteToMove = req.fen.split(" ")[1] === "w";
    this.searches++;
    const lines = await this.command("bestmove", `position fen ${req.fen}`, `go nodes ${req.nodes}`);
    const byPv = new Map<number, EngineLine>();
    let nodes = 0;
    for (const line of lines) {
      const info = parseInfo(line);
      if (!info) continue;
      if (info.nodes) nodes = info.nodes;
      const prev = byPv.get(info.multipv);
      if (!prev || info.depth >= prev.depth) {
        byPv.set(info.multipv, { score: toWhitePov(info.score, whiteToMove), pv: info.pv, depth: info.depth });
      }
    }
    const ordered = [...byPv.entries()].sort((a, b) => a[0] - b[0]).map(([, l]) => l);
    if (!ordered.length) {
      // Retry an incomplete search. A made-up zero would enter the cache as a real evaluation.
      throw new EngineError("engine_output", "Stockfish returned no evaluation");
    }
    return { lines: ordered, score: ordered[0].score, nodes };
  }

  terminate(): void {
    this.transport.terminate();
    this.fail(new Error("engine terminated"));
  }
}
