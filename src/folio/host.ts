// Hosts the Folio interface (plain scripts in public/folio/) inside the Next page.
// It loads the saved study, injects the scripts in order, and exposes
// `window.CernoApp`: start an analysis, follow its progress, open the result.
import { DEFAULT_SETTINGS } from "@/core/analyze";
import { IdbCache } from "@/core/browser";
import { forgetMaiaFiles, stopPrefetch } from "@/core/maia-files";
import { CARD_VERSION, cardFromFolio } from "@/core/card";
import { planFromFolio, WORKBOOK_PLAN_VERSION } from "@/core/workbook-plan";
import { buildFolioData, FOLIO_DATA_VERSION, ladderTargets, type FolioData, type FolioElo } from "@/core/folio-data";
import { buildReport, type Report } from "@/core/report";
import type { TimeClass } from "@/core/types";
import { defaultPoolSize, type EnginePool, type LoadMode } from "@/core/engine";
import { clearLocalCloudAndProgress } from "@/cloud/local-store";
import { createCloudController, type CloudController } from "@/cloud/sync";
import { classifyError, initAnalytics, track, trackFolioEvent } from "./analytics";
import { keepScreenAwake } from "./awake";
import { calibrateRamp } from "./calibrate";
import { Diag } from "./diag";
import { selectedBuild } from "./engines";
import { liveDone, livePass1, type LiveGame } from "./live";
import { LiveFindings } from "./live-findings";
import { blockMaia, clearRun, devicePlan, maiaBlocked, markRun, markStage, takeCrash, unblockMaia, type RunStage } from "./mobile";
import { calibrated, current, DEFAULT_LOAD, estimates, formatSecs, learn, workersFor, type Pace } from "./pace";
import { hasPressure, watchPressure } from "./pressure";
import { StageBoard, type Stage } from "./progress";
import { gamesToReview, prepareReview, readSingle, reviewSingle } from "./single";
import { runAnalysis, type RunProgress, type SourceInput } from "./run";

export const FOLIO_KEY = "folio";
/** Load order matters: each script reads the globals the previous ones set. */
export const FOLIO_SCRIPTS = ["vendor/chess.min.js", "labels.js", "board-folio.js", "i18n.js", "model.js", "core.js", "icons.js", "motion.js", "views.js", "train.js", "single.js", "wb-judge.js", "wb-data.js", "wb-art.js", "wb-scene.js", "turk.js", "opera.js", "column.js", "workbook.js", "sieve.js", "cerno.js", "card.js", "ascii.js", "export.js", "account.js"];

export interface SavedStudy {
  version: number;
  data: FolioData;
  elo: FolioElo;
}

export interface LiveState {
  /** "crashed": a previous run left a marker. Its cause is unknown. */
  status: "idle" | "running" | "done" | "cancelled" | "error" | "crashed";
  /** After "crashed": where the run was, and whether it can be resumed (not a pasted PGN: its text is not kept). */
  crash?: { stage: RunStage; resumable: boolean };
  max?: number;
  games?: number;
  backend?: "webgpu" | "wasm";
  small?: boolean;
  startedAt: number;
  endedAt?: number;
  /** 0..1, weighted by where the time goes (StageBoard). */
  progress: number;
  stages: Record<string, Stage>;
  error?: string;
  /** Stockfish workers in use. */
  workers?: number;
  /** Engines searching at once when the brake has taken some away (CPU pressure). */
  limit?: number;
  /** Game ids in the order played (oldest first): one square each on the wait's grid. */
  grid?: string[];
  /** Per game: what the wait shows of it so far. */
  byId: Record<string, LiveGame>;
  /** Findings of the games finished so far (rebuilt every few seconds), then of the study. */
  findings?: FolioData["findings"];
  /** The finished study, for the wait's last frame (level marks, the costliest mistake, what to train). */
  final?: Pick<FolioData, "findings" | "recommendations" | "errors"> & { exercises: number };
}

export interface StartInput {
  src: "chesscom" | "lichess" | "pgn";
  user: string;
  n: number;
  timeClasses: string[];
  pgn?: string;
  load?: LoadMode;
}

const PACE_KEY = "cerno.pace";
function readPace(): Pace | undefined {
  try {
    const p = JSON.parse(localStorage.getItem(PACE_KEY) ?? "null") as Pace | null;
    return p && p.calib && p.run ? p : undefined;
  } catch {
    return undefined;
  }
}
function savePace(p: Pace | undefined) {
  try {
    if (p) localStorage.setItem(PACE_KEY, JSON.stringify(p));
  } catch {
    // Storage blocked: the estimate is measured again next time.
  }
}

const storage = (k: "sessionStorage" | "localStorage"): Storage | undefined => {
  try {
    return window[k];
  } catch {
    return undefined;
  }
};

const EMPTY_ELO: FolioElo = { meta: { model: "", population: "", maiaElos: [], note: "" }, positions: {} };
function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.async = false;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`No se pudo cargar ${src}`));
    document.body.appendChild(s);
  });
}

export async function readStudy(): Promise<SavedStudy | undefined> {
  const cache = await IdbCache.open();
  const saved = await cache?.getMeta<SavedStudy>(FOLIO_KEY).finally(() => cache.close());
  if (!saved || saved.version !== FOLIO_DATA_VERSION) return undefined;
  if (saved.data && (!saved.data.card || saved.data.card.version !== CARD_VERSION)) {
    saved.data.card = cardFromFolio(saved.data);
  }
  if (saved.data && saved.data.workbook?.version !== WORKBOOK_PLAN_VERSION) saved.data.workbook = planFromFolio(saved.data);
  return saved;
}

async function writeStudy(study: SavedStudy): Promise<void> {
  const cache = await IdbCache.open();
  try {
    await cache?.setMeta(FOLIO_KEY, study);
  } finally {
    void cache?.close();
  }
}

export async function bootFolio(base = "folio/"): Promise<void> {
  initAnalytics();
  const w = window as unknown as Record<string, unknown>;
  const [saved, single] = await Promise.all([readStudy(), readSingle()]);
  w.CERNO_SINGLE = single ?? null;
  w.CERNO_DATA = saved?.data ?? null;
  w.CERNO_ELO = saved?.elo ?? EMPTY_ELO;
  const app = createApp();
  w.CernoApp = app;
  // A run the browser killed: open on the page that explains it, wherever the reload landed.
  if (app.live.status === "crashed") location.hash = "#/analysing";
  for (const s of FOLIO_SCRIPTS) await loadScript(base + s);
  const F = w.F as { render: () => void };
  window.addEventListener("hashchange", () => F.render());
  F.render();
  // Start optional cloud sync after initial paint so it never blocks loading.
  void app.cloud.init();
}

function createApp() {
  const listeners = new Set<() => void>();
  let abort: AbortController | undefined;
  /** The run the page shows. One that was replaced keeps ending in the background and must not touch it. */
  let shown = 0;
  let board = new StageBoard();
  let calibrating: { abort: AbortController; done: Promise<boolean> } | undefined;
  let diag: Diag | undefined;
  const cores = () => navigator.hardwareConcurrency || 0;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const crashed = takeCrash<StartInput>(storage("sessionStorage"));
  const recovering = !!crashed && crashed.stage !== "fetch";
  const plan = devicePlan(nav, recovering);
  const { small, maxWorkers, maia, defaultGames } = plan;
  const live: LiveState = { status: "idle", startedAt: 0, progress: 0, stages: {}, byId: {}, small };
  const interruptedMaia = crashed?.stage === "maia" || crashed?.stage === "ladder";
  if (crashed) {
    if (interruptedMaia) blockMaia(storage("localStorage"));
    Object.assign(live, { status: "crashed", max: crashed.input.n, startedAt: crashed.startedAt, crash: { stage: crashed.stage, resumable: crashed.input.src !== "pgn" } });
    track("analysis_crashed", {
      stage: crashed.stage, small_device: small,
      hidden: typeof crashed.hidden === "boolean" ? crashed.hidden : undefined,
      discarded: (document as Document & { wasDiscarded?: boolean }).wasDiscarded,
    });
  }
  // A reload or a navigation the person chose is not a crash; a killed page never fires this.
  window.addEventListener("pagehide", () => clearRun(storage("sessionStorage")));
  const emit = () => listeners.forEach((fn) => fn());
  const refresh = () => {
    live.stages = board.stages;
    live.progress = board.fraction(live.backend);
    emit();
  };

  const onProgress = (p: RunProgress) => {
    if (p.phase === "fetch" && p.done && p.done === p.total) live.games = p.done;
    if (p.phase === "maia-download" && p.backend) live.backend = p.backend;
    board.apply(p);
    refresh();
  };

  async function run(input: StartInput, resumed = false): Promise<void> {
    abort?.abort();
    const ctl = (abort = new AbortController());
    const id = ++shown;
    const isShown = () => id === shown;
    // A calibration still running would share the processor with the analysis: drop it.
    calibrating?.abort.abort();
    const load = input.load ?? DEFAULT_LOAD;
    const workers = workersFor(load, readPace(), cores(), maxWorkers);
    const skipReason = interruptedMaia || maiaBlocked(storage("localStorage")) ? "blocked"
      : maia === "off" ? "device_limit" : undefined;
    const level = !skipReason;
    Object.assign(live, { status: "running", crash: undefined, max: input.n, games: undefined, backend: undefined, startedAt: Date.now(), endedAt: undefined, progress: 0, stages: {}, error: undefined, workers: undefined, limit: undefined, grid: undefined, byId: {}, findings: undefined, final: undefined });
    track("analysis_started", {
      source: input.src,
      requested_games: input.n,
      time_classes: input.timeClasses,
      load,
      workers,
      engine_build: selectedBuild(plan),
      maia_policy: skipReason ?? maia,
      small_device: small,
      resumed_from_crash: resumed,
    });
    lastInput = input;
    // The pasted PGN is not kept: it can be large, and a resume asks for it again.
    markRun(storage("sessionStorage"), { ...input, pgn: undefined }, live.startedAt);
    let activeStage: RunStage = "fetch";
    const updateMark = () => {
      if (isShown()) markStage(storage("sessionStorage"), activeStage, document.hidden);
    };
    updateMark();
    document.addEventListener("visibilitychange", updateMark);
    const releaseWakeLock = small ? keepScreenAwake() : undefined;
    diag?.stop();
    lastTimings = undefined;
    const runDiag = (diag = new Diag({ userAgent: nav.userAgent, cores: cores(), memoryGb: nav.deviceMemory, load, workers, maiaAfter: small && level, pressureApi: hasPressure() }, phaseNow));
    runDiag.start();
    let pool: EnginePool | undefined;
    // The brake only in the default mode: "full" is for a computer left alone.
    const unwatch = watchPressure({
      max: load === "soft" ? workers : undefined,
      onState: (s) => runDiag.pressureState(s),
      onLimit: (n) => {
        if (!isShown()) return;
        pool?.setLimit(n);
        runDiag.limit(n);
        live.limit = n < workers ? n : undefined;
        emit();
      },
    });
    const findings = new LiveFindings(input.user, (f) => {
      if (!isShown()) return;
      live.findings = f;
      emit();
    });
    board = new StageBoard();
    if (!level) board.skipWaiting("model", "maia", "cand", "ladder");
    board.set("fetch", "run");
    refresh();
    const source: SourceInput = input.src === "pgn" ? { kind: "pgn", text: input.pgn ?? "", player: input.user } : { kind: input.src, username: input.user };
    let report: Report | undefined;
    let data: FolioData | undefined;
    try {
      const res = await runAnalysis(
        {
          source,
          max: input.n,
          timeClasses: input.timeClasses as TimeClass[],
          workers,
          level,
          recovering,
          onStage: (stage) => {
            activeStage = stage;
            updateMark();
          },
          onPool: (p) => {
            pool = p;
            if (isShown() && live.limit) p.setLimit(live.limit);
          },
          onBase: () => { if (small) findings.stop(); },
          onGames: (games, workers) => {
            if (!isShown()) return;
            live.workers = workers;
            runDiag.info.games = games.length;
            // fetched newest first, numbered in the order played
            games.forEach((g, i) => (live.byId[g.id] = { id: g.id, no: games.length - i, result: g.result, state: "q" }));
            live.grid = games.map((g) => g.id).reverse();
            emit();
          },
          onGame: ({ pass, game }) => {
            if (!isShown()) return;
            const lg = live.byId[game.game.id];
            if (!lg) return;
            if (pass === 1) Object.assign(lg, livePass1(game), { state: "c" });
            else {
              Object.assign(lg, liveDone(game), { state: "d" });
              findings.add(game);
            }
            emit();
          },
          // Build the report once to select the positions for the ladder.
          ladder: (analyzed, peers) => {
            report = buildReport(analyzed, input.user, DEFAULT_SETTINGS, peers);
            data = buildFolioData(report, analyzed, peers?.decisions ?? []);
            return ladderTargets(data);
          },
        },
        (p) => {
          if (!isShown()) return;
          if (p.phase === "maia-download" && p.backend) runDiag.info.backend = p.backend;
          onProgress(p);
        },
        ctl.signal,
      );
      if (!isShown()) return;
      lastTimings = res.timings;
      if (!res.analyzed.length) throw new Error(input.src === "pgn" ? "No hay partidas legibles en ese PGN." : "No hay partidas con esos filtros.");
      // Without Maia its stages did not run, or not to the end.
      if (!res.peers) for (const k of ["model", "maia", "cand", "ladder"] as const) board.set(k, "skip");
      board.skipWaiting("model", "pass1", "pass2", "maia", "cand", "ladder");
      board.set("book", "run");
      refresh();
      if (!report || !data) {
        report = buildReport(res.analyzed, input.user, DEFAULT_SETTINGS, res.peers);
        data = buildFolioData(report, res.analyzed, res.peers?.decisions ?? []);
      }
      findings.stop();
      live.findings = data.findings;
      live.final = { findings: data.findings, recommendations: data.recommendations, errors: data.errors, exercises: Object.values(data.exercises).flat().length };
      const study: SavedStudy = { version: FOLIO_DATA_VERSION, data, elo: res.ladder ?? EMPTY_ELO };
      const cache = await IdbCache.open();
      try {
        // Cancelled or replaced at the last moment: the saved study stays as it was.
        ctl.signal.throwIfAborted();
        await cache?.setMeta(FOLIO_KEY, study);
      } finally {
        void cache?.close();
      }
      if (!isShown()) return;
      board.set("book", "done");
      live.status = "done";
      live.endedAt = Date.now();
      (window as unknown as { __cernoRun: unknown }).__cernoRun = { timings: res.timings };
      void cloud.notifyStudySaved(study);
      const t = res.timings;
      const comparison = t.maia && "error" in t.maia ? (live.backend ? "comparison_failed" : "load_failed")
        : res.peers ? "complete" : t.engineRecovered ? "engine_recovery" : "no_eligible_games";
      track("analysis_completed", {
        source: input.src,
        games: res.analyzed.length,
        cached_games: t.cachedGames,
        duration_sec: Math.round((live.endedAt - live.startedAt) / 1000),
        has_maia: Boolean(data.level),
        has_profile: Boolean(data.profile),
        backend: live.backend ?? "none",
        engine_recovered: t.engineRecovered,
        engine_recovery_reason: t.engineRecoveryReason,
        engine_searched: t.nodes > 0,
        maia_outcome: skipReason ?? comparison,
        small_device: small,
      });
      if (!t.engineRecovered) savePace(learn(readPace(), cores(), { workers: t.workers, nodes: t.nodes, stockfishMs: t.searchMs, freshGames: t.games - t.cachedGames }));
    } catch (e) {
      if (!isShown()) return;
      const stage = phaseNow();
      const reason = classifyError(e);
      live.status = reason === "cancelled" ? "cancelled" : "error";
      live.endedAt = Date.now();
      live.error = reason === "cancelled" ? undefined : e instanceof Error ? e.message : String(e);
      track(reason === "cancelled" ? "analysis_cancelled" : "analysis_failed", {
        source: input.src,
        stage,
        reason,
        duration_sec: Math.round((live.endedAt - live.startedAt) / 1000),
        small_device: small,
      });
    } finally {
      document.removeEventListener("visibilitychange", updateMark);
      releaseWakeLock?.();
      if (isShown()) clearRun(storage("sessionStorage"));
      findings.stop();
      unwatch();
      runDiag.stop();
    }
    refresh();
  }
  let lastTimings: object | undefined;
  let lastInput: StartInput | undefined = crashed?.input;
  // What is running now, for the diagnostic: the stages in "run", joined ("pass1+maia").
  const phaseNow = () => {
    if (live.status !== "running") return live.status;
    return board.running() || "start";
  };

  async function wipeLocalDevice(): Promise<void> {
    abort?.abort();
    calibrating?.abort.abort();
    const clearProgress = () => {
      const local = storage("localStorage");
      if (local) clearLocalCloudAndProgress(local);
    };
    clearProgress();
    await forgetMaiaFiles();
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase("cerno");
      req.onsuccess = req.onerror = () => resolve();
      // Blocked by a connection that is still writing or by an old tab: it is deleted once that
      // one closes, but the page does not wait for it forever.
      req.onblocked = () => setTimeout(resolve, 3000);
    });
    clearProgress(); // Again: what a sync in flight wrote meanwhile.
    unblockMaia(storage("localStorage"));
    location.hash = "#/";
    location.reload();
  }

  const cloud: CloudController = createCloudController({
    readStudy,
    writeStudy,
    clearDeviceData: wipeLocalDevice,
    onPrefsApplied: (prefs) => {
      const w = window as unknown as { F?: { state?: Record<string, unknown>; applySettings?: () => void } };
      if (!w.F?.state) return;
      for (const k of ["lang", "theme", "pieces", "board", "notation", "motion"] as const) if (prefs[k]) w.F.state[k] = prefs[k];
      w.F.applySettings?.();
    },
    onStudyDownloaded: () => {
      const w = window as unknown as { CERNO_DATA?: unknown; F?: { toast?: (m: string) => void; t?: (k: string) => string } };
      // If this device had no study yet, load the synced study immediately; otherwise notify discreetly.
      if (!w.CERNO_DATA) {
        location.hash = "#/contents";
        location.reload();
      } else if (w.F?.toast && w.F?.t) {
        w.F.toast(w.F.t("acct.studySyncedToast"));
      }
    },
  });

  const stockfishOnly = () => maia === "off" || interruptedMaia || maiaBlocked(storage("localStorage"));
  // A study under way downloads Maia for itself.
  const noPrefetch = () => stockfishOnly() || live.status === "running";

  return {
    live,
    defaultGames,
    get stockfishOnly() {
      return stockfishOnly();
    },
    recentGames: (source: "lichess" | "chesscom", user: string, signal?: AbortSignal) => gamesToReview(noPrefetch(), source, user, signal),
    /** A username typed in the form, or a game pasted there. */
    prepareReview(text?: string) {
      if (!noPrefetch()) prepareReview(text);
    },
    /** The person left the form. */
    dropReview: stopPrefetch,
    reviewSingle(input: Parameters<typeof reviewSingle>[0], progress: Parameters<typeof reviewSingle>[1], signal: AbortSignal) {
      calibrating?.abort.abort();
      const release = small ? keepScreenAwake() : undefined;
      return reviewSingle(input, progress, signal, { small, blocked: stockfishOnly(), workers: defaultPoolSize(cores(), maxWorkers) }).finally(release);
    },
    cloud,
    onChange(fn: () => void) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    start(input: StartInput) {
      void run(input);
    },
    cancel() {
      abort?.abort();
    },
    /** After a crash: the same analysis again. What Stockfish finished is in the cache; Maia is
     *  left out if it was Maia that did not fit (see the crash handling above). */
    resume() {
      if (lastInput && lastInput.src !== "pgn") void run(lastInput, true);
    },
    /** Workers per load mode for n new games, and the time estimate of the default one (none for
     *  "full": it is not a faster option to pick, it is for a computer left alone). */
    loads(n: number) {
      const est = estimates(readPace(), cores(), n, maia !== "off" && !("gpu" in navigator), maxWorkers);
      return {
        initial: DEFAULT_LOAD,
        soft: { ...est.soft, text: est.soft.secs === undefined ? "" : formatSecs(est.soft.secs) },
        full: { ...est.full, text: "" },
      };
    },
    /** Measures this device once (a few seconds of Stockfish, 1, 2, 3… workers until they slow down).
     *  Resolves true when new figures were stored. */
    calibrate(): Promise<boolean> {
      if (maxWorkers === 1) return Promise.resolve(false);
      const pace = readPace();
      if (current(pace, cores())?.ramp) return Promise.resolve(false);
      if (live.status === "running") return Promise.resolve(false);
      if (calibrating) return calibrating.done;
      const ctl = new AbortController();
      const done = calibrateRamp(defaultPoolSize(cores(), maxWorkers), ctl.signal)
        .then((nps) => {
          if (!nps) return false;
          savePace(calibrated(readPace(), cores(), nps, true));
          return true;
        })
        .catch(() => false)
        .finally(() => (calibrating = undefined));
      calibrating = { abort: ctl, done };
      return done;
    },
    /** The last analysis on this device, as text for the clipboard. Nothing is sent anywhere. */
    diagnostic(): string {
      if (!diag) return "";
      return diag.text({ status: live.status, error: live.error, timings: lastTimings });
    },
    /** Reload so every script starts again from the new study, on its contents or its exercises. */
    openStudy(hash = "#/contents") {
      track("study_opened");
      location.hash = hash;
      location.reload();
    },
    track(event: string, properties?: Record<string, unknown>) {
      trackFolioEvent(event, properties);
    },
    async forget() {
      // Sign out locally first so forgetting this browser never touches cloud data or re-pulls it.
      await cloud.signOut(false);
      await wipeLocalDevice();
    },
  };
}
