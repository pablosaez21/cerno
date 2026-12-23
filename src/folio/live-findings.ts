// Findings of the games finished so far, rebuilt now and then for the wait screen, in a worker
// (findings-worker.ts): on the page's thread the rebuild took up to ~210 ms at 100 games, a stall
// every few seconds. Without the worker the same rebuild runs here, spaced by 25 times what it took.
import { DEFAULT_SETTINGS, type AnalyzedGame } from "@/core/analyze";
import { buildReport, type Finding } from "@/core/report";
import type { FindingsIn, FindingsOut } from "./findings-worker";

const EVERY_MS = 2000;

export class LiveFindings {
  private readonly games: AnalyzedGame[] = [];
  private worker: Worker | undefined;
  private busy = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private every = EVERY_MS;
  private stopped = false;

  constructor(
    private readonly user: string,
    private readonly onFindings: (findings: Finding[]) => void,
  ) {
    try {
      this.worker = new Worker("/findings-worker.js", { type: "module" });
    } catch {
      return;
    }
    this.worker.onmessage = (e: MessageEvent<FindingsOut>) => {
      this.busy = false;
      if (!this.stopped && e.data.findings) this.onFindings(e.data.findings);
    };
    this.worker.onerror = () => {
      this.worker?.terminate();
      this.worker = undefined;
      this.busy = false;
    };
  }

  add(game: AnalyzedGame): void {
    if (this.stopped) return;
    this.games.push(game);
    this.worker?.postMessage({ type: "game", game } satisfies FindingsIn);
    this.timer ??= setTimeout(() => this.rebuild(), this.every);
  }

  stop(): void {
    this.stopped = true;
    clearTimeout(this.timer);
    this.worker?.terminate();
  }

  private rebuild(): void {
    this.timer = undefined;
    if (this.worker) {
      if (this.busy) return;
      this.busy = true;
      this.worker.postMessage({ type: "build", user: this.user } satisfies FindingsIn);
      return;
    }
    const t0 = performance.now();
    try {
      this.onFindings(buildReport(this.games, this.user, DEFAULT_SETTINGS).findings);
    } catch {
      // A partial sample the report cannot take yet: wait for more games.
    }
    this.every = Math.max(EVERY_MS, 25 * (performance.now() - t0));
  }
}
