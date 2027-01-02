// The reports of a run, built in a worker (findings-worker.ts) so the page's thread stays free:
// - the findings of the games finished so far, rebuilt now and then for the wait screen. On the
//   page's thread the rebuild took up to ~210 ms at 100 games, a stall every few seconds. Without
//   the worker the same rebuild runs here, spaced by 25 times what it took;
// - the finished study. Without the worker it is built here, by the same code. Phones use it too: the
//   worker's memory goes with it, so the page's peak is lower (WebKit, 50 games: 165 MB, not 357).
import { DEFAULT_SETTINGS, type AnalyzedGame } from "@/core/analyze";
import { deferred, untilAbort, type Deferred } from "@/core/async";
import type { FolioData } from "@/core/folio-data";
import { buildReport, type Finding, type PeerInput } from "@/core/report";
import type { FindingsIn, FindingsOut } from "./findings-worker";
import { buildStudy } from "./study";

const EVERY_MS = 2000;
/** Once the study is asked for: how long a worker may take to load, and then to answer. */
export const START_MS = 2000;
export const ANSWER_MS = 60_000;
/** Peer decisions per message: each one is copied in a single task of the page. */
const SLICE = 1000;

/** Lets the page paint and answer clicks. Not a timer: those slow down to 1 s in a hidden tab. */
const breathe = () =>
  new Promise<void>((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(0);
  });

export class LiveFindings {
  private readonly games: AnalyzedGame[] = [];
  private worker: Worker | undefined;
  private ready = deferred<void>();
  private answer: Deferred<FolioData> | undefined;
  private busy = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private every = EVERY_MS;
  private stopped = false;

  constructor(
    private readonly user: string,
    private readonly onFindings: (findings: Finding[]) => void,
  ) {
    this.start();
  }

  add(game: AnalyzedGame): void {
    if (this.stopped) return;
    this.games.push(game);
    this.send({ type: "game", game });
    this.timer ??= setTimeout(() => this.rebuild(), this.every);
  }

  /** Ends the live findings and the worker, and whatever was being built in it. */
  stop(): void {
    this.stopped = true;
    clearTimeout(this.timer);
    this.fail("stopped");
  }

  /** The finished study. Ends the live findings. Rejects only if the run is aborted or the study cannot be built at all. */
  async study(analyzed: AnalyzedGame[], peers: PeerInput | undefined, signal: AbortSignal): Promise<FolioData> {
    signal.throwIfAborted();
    this.stopped = true;
    clearTimeout(this.timer);
    try {
      return await untilAbort(this.studyInWorker(analyzed, peers, signal), signal);
    } catch {
      // No worker, or it died, or its answer never came: below, on this thread.
      signal.throwIfAborted();
    } finally {
      this.stop();
    }
    return buildStudy(analyzed, this.user, peers);
  }

  private async studyInWorker(analyzed: AnalyzedGame[], peers: PeerInput | undefined, signal: AbortSignal): Promise<FolioData> {
    // Small devices stop the worker before Maia-3 loads: a new one starts with no games.
    const sent = new Map(this.worker ? this.games.map((g) => [g.game.id, g]) : []);
    if (!this.worker) this.start();
    const answer = (this.answer = deferred<FolioData>());
    const give = async (m: FindingsIn) => {
      this.send(m);
      await breathe();
      signal.throwIfAborted();
      if (!this.worker) await answer.promise; // It failed: this throws why.
    };
    let timer = setTimeout(() => this.fail("did not start"), START_MS);
    try {
      await this.ready.promise;
      clearTimeout(timer);
      timer = setTimeout(() => this.fail("no answer"), ANSWER_MS);
      // The study is made of these very objects: one the worker does not have, or has another copy of, goes now.
      for (const game of analyzed) if (sent.get(game.game.id) !== game) await give({ type: "game", game });
      for (let i = 0; peers && i < peers.decisions.length; i += SLICE) await give({ type: "decisions", decisions: peers.decisions.slice(i, i + SLICE) });
      this.send({ type: "study", user: this.user, ids: analyzed.map((g) => g.game.id), peers: peers && { model: peers.model, mode: peers.mode } });
      return await answer.promise;
    } finally {
      clearTimeout(timer);
    }
  }

  private start(): void {
    this.ready = deferred();
    let worker: Worker;
    try {
      worker = this.worker = new Worker("/findings-worker.js", { type: "module" });
    } catch {
      this.fail("could not start");
      return;
    }
    worker.onmessage = (e: MessageEvent<FindingsOut>) => {
      if (worker !== this.worker) return;
      const m = e.data;
      if (m.type === "ready") this.ready.resolve();
      else if (m.type === "study") this.answer?.resolve(m.data);
      else {
        this.busy = false;
        if (!this.stopped && m.findings) this.onFindings(m.findings);
      }
    };
    worker.onerror = worker.onmessageerror = () => {
      if (worker === this.worker) this.fail("failed");
    };
  }

  /** Drops the worker; whoever waits for it builds on this thread. */
  private fail(why: string): void {
    this.worker?.terminate();
    this.worker = undefined;
    this.busy = false;
    const e = new Error(`findings worker: ${why}`);
    this.ready.reject(e);
    this.answer?.reject(e);
  }

  private send(m: FindingsIn): void {
    this.worker?.postMessage(m);
  }

  private rebuild(): void {
    this.timer = undefined;
    if (this.worker) {
      if (this.busy) return;
      this.busy = true;
      this.send({ type: "build", user: this.user });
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
