// Phones. Measured in WebKit (Playwright, scripts/measure-memory.mjs): each Stockfish worker takes
// ~70 MB, while Maia-3's runtime (onnxruntime-web) takes ~0.6–0.9 GB once loaded and peaks at
// 1.4–1.8 GB per batch on WebGPU, whatever the batch size (32 to 256). On an iPhone the page then
// can die even with Stockfish stopped. Do not start ORT on iOS, including non-Safari browsers.

export interface DeviceInfo {
  userAgent: string;
  maxTouchPoints?: number;
  /** navigator.deviceMemory (GB), where the browser gives it (not Safari). */
  deviceMemory?: number;
  userAgentData?: { mobile?: boolean; platform?: string };
}

export function isIOS(d: DeviceInfo): boolean {
  return /iPhone|iPad|iPod/i.test(d.userAgent) || (/Macintosh/i.test(d.userAgent) && (d.maxTouchPoints ?? 0) > 1);
}

/** A phone or tablet, or any device that says it has 4 GB or less. iPadOS reports a Mac with touch. */
export function isSmallDevice(d: DeviceInfo): boolean {
  if (isIOS(d) || /Android|Mobile/i.test(d.userAgent) || d.userAgentData?.mobile || d.userAgentData?.platform === "Android") return true;
  return d.deviceMemory !== undefined && d.deviceMemory <= 4;
}

/** Hard allocation limits, including calibration and full load. The CPU brake alone leaves
 * every WASM heap resident. A mobile browser with unknown RAM gets the conservative plan. */
export function devicePlan(d: DeviceInfo, recovering = false) {
  const small = isSmallDevice(d);
  const restricted = small && (recovering || isIOS(d) || !(d.deviceMemory && d.deviceMemory > 4));
  return {
    small,
    maxWorkers: restricted ? 1 : small ? 2 : 12,
    maia: restricted ? "off" : small ? "serial" : "parallel",
    defaultGames: restricted ? 25 : small ? 50 : 100,
  } as const;
}

/** Last observed work, not an OS crash diagnosis. Older marks only had stockfish and maia. */
export type RunStage = "fetch" | "stockfish" | "maia" | "candidates" | "ladder" | "report";

export interface RunMark<I> {
  input: I;
  stage: RunStage;
  startedAt: number;
  hidden?: boolean;
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const RUN_KEY = "cerno.run";
const NO_MAIA_KEY = "cerno.noMaia";

/**
 * The run in progress, in sessionStorage: it survives the reload Safari does after killing the
 * page, and a new tab starts clean. Cleared when the run ends and on `pagehide` (a reload or a
 * navigation the person chose), which a killed page never fires.
 */
export function markRun<I>(store: Store | undefined, input: I, startedAt: number): void {
  write(store, RUN_KEY, JSON.stringify({ input, stage: "stockfish", startedAt } satisfies RunMark<I>));
}

export function markStage(store: Store | undefined, stage: RunStage, hidden?: boolean): void {
  const m = readMark<unknown>(store);
  if (m && (m.stage !== stage || m.hidden !== hidden)) write(store, RUN_KEY, JSON.stringify({ ...m, stage, hidden }));
}

export function clearRun(store: Store | undefined): void {
  try {
    store?.removeItem(RUN_KEY);
  } catch {
    // Storage blocked: nothing was saved.
  }
}

/** The run the page was doing when it died, once: reading it clears it. */
export function takeCrash<I>(store: Store | undefined): RunMark<I> | undefined {
  const m = readMark<I>(store);
  clearRun(store);
  return m;
}

/** A page disappeared with Maia active on this device: skip it on later runs (localStorage). */
export function maiaBlocked(store: Store | undefined): boolean {
  try {
    return store?.getItem(NO_MAIA_KEY) === "1";
  } catch {
    return false;
  }
}

export function blockMaia(store: Store | undefined): void {
  write(store, NO_MAIA_KEY, "1");
}

export function unblockMaia(store: Store | undefined): void {
  try {
    store?.removeItem(NO_MAIA_KEY);
  } catch {
    // Storage blocked: nothing was saved.
  }
}

function readMark<I>(store: Store | undefined): RunMark<I> | undefined {
  try {
    const m = JSON.parse(store?.getItem(RUN_KEY) ?? "null") as RunMark<I> | null;
    return m && m.input && Number.isFinite(m.startedAt) && ["fetch", "stockfish", "maia", "candidates", "ladder", "report"].includes(m.stage) ? m : undefined;
  } catch {
    return undefined;
  }
}

function write(store: Store | undefined, key: string, value: string): void {
  try {
    store?.setItem(key, value);
  } catch {
    // Storage blocked or full: the page just won't know after a reload.
  }
}
