// Reads and writes Cerno's localStorage (`cernod.*`) and cloud sync metadata (`cerno.cloud.*`).
// Reads raw localStorage for `cernod.wb.rev.*` so `"null"` (completed review) stays distinct from absent.
import {
  hashExerciseKey,
  isWorkbookBand,
  sanitizePrefs,
  sanitizeStudyExDoc,
  sanitizeWorkbookBandDoc,
  SYNC_SCHEMA_VERSION,
  WORKBOOK_BANDS,
  type ExStateCode,
  type PrefsDoc,
  type StudyExDoc,
  type SyncScope,
  type WbAttemptCode,
  type WorkbookBand,
  type WorkbookBandDoc,
} from "@/core/cloud-sync";

const META_KEY = "cerno.cloud.meta";
const EX_CACHE_KEY = "cerno.cloud.exCache";
const HANDLES_KEY = "cerno.cloud.handles";

export interface CloudLocalMeta {
  ownerUid: string | null;
  exEpoch: number;
  basePrefs?: PrefsDoc;
  revs: Partial<Record<SyncScope, number>>;
  lastStudyBuiltAt?: number;
  lastStudySha256?: string;
  lastSyncedAt?: number;
}

export interface SavedHandles {
  chesscom?: string | null;
  lichess?: string | null;
}

function getJson<T>(storage: Storage, key: string): T | undefined {
  try {
    const raw = storage.getItem(key);
    if (raw === null) return undefined;
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

function setJson(storage: Storage, key: string, value: unknown): void {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage quota or private mode: ignore.
  }
}

export function readCloudMeta(storage: Storage): CloudLocalMeta {
  const raw = getJson<Partial<CloudLocalMeta>>(storage, META_KEY);
  return {
    ownerUid: typeof raw?.ownerUid === "string" ? raw.ownerUid : null,
    exEpoch: typeof raw?.exEpoch === "number" && Number.isInteger(raw.exEpoch) && raw.exEpoch >= 0 ? raw.exEpoch : 0,
    basePrefs: raw?.basePrefs ? sanitizePrefs(raw.basePrefs) : undefined,
    revs: raw?.revs && typeof raw.revs === "object" ? { ...raw.revs } : {},
    lastStudyBuiltAt: typeof raw?.lastStudyBuiltAt === "number" ? raw.lastStudyBuiltAt : undefined,
    lastStudySha256: typeof raw?.lastStudySha256 === "string" ? raw.lastStudySha256 : undefined,
    lastSyncedAt: typeof raw?.lastSyncedAt === "number" ? raw.lastSyncedAt : undefined,
  };
}

export function writeCloudMeta(storage: Storage, meta: CloudLocalMeta): void {
  setJson(storage, META_KEY, meta);
}

export function readSavedHandles(storage: Storage): SavedHandles {
  const raw = getJson<SavedHandles>(storage, HANDLES_KEY);
  return {
    chesscom: typeof raw?.chesscom === "string" ? raw.chesscom : raw?.chesscom === null ? null : undefined,
    lichess: typeof raw?.lichess === "string" ? raw.lichess : raw?.lichess === null ? null : undefined,
  };
}

export function writeSavedHandles(storage: Storage, handles: SavedHandles): void {
  setJson(storage, HANDLES_KEY, handles);
}

/* ---------- Preferences (`prefs`) ---------- */

export function readLocalPrefs(storage: Storage): PrefsDoc {
  const get = <T>(k: string) => getJson<T>(storage, "cernod." + k);
  const handles = readSavedHandles(storage);
  const lastRaw = get<{ src?: string; user?: string; n?: number; tc?: Record<string, boolean> }>("lastInput");

  // Infer chess handle convenience defaults from lastInput if not explicitly set yet.
  let chesscomUser = handles.chesscom;
  let lichessUser = handles.lichess;
  if (chesscomUser === undefined && lastRaw?.src === "chesscom" && lastRaw.user) chesscomUser = lastRaw.user;
  if (lichessUser === undefined && lastRaw?.src === "lichess" && lastRaw.user) lichessUser = lastRaw.user;

  return sanitizePrefs({
    v: SYNC_SCHEMA_VERSION,
    lang: get("lang"),
    theme: get("theme"),
    pieces: get("pieces"),
    board: get("board"),
    notation: get("notation"),
    motion: get("motion"),
    speed: get("speed"),
    wbBand: get("wb.band"),
    wbScale: get("wb.scale"),
    chesscomUser,
    lichessUser,
    lastInput: lastRaw
      ? {
          src: lastRaw.src as "chesscom" | "lichess" | "pgn",
          user: lastRaw.user ?? "",
          n: lastRaw.n ?? 50,
          tc: lastRaw.tc ?? {},
        }
      : undefined,
  });
}

export function writeLocalPrefs(storage: Storage, prefs: PrefsDoc): void {
  const clean = sanitizePrefs(prefs);
  const put = (k: string, v: unknown) => {
    if (v !== undefined) setJson(storage, "cernod." + k, v);
  };
  put("lang", clean.lang);
  put("theme", clean.theme);
  put("pieces", clean.pieces);
  put("board", clean.board);
  put("notation", clean.notation);
  put("motion", clean.motion);
  put("speed", clean.speed);
  if (clean.wbBand !== undefined) put("wb.band", clean.wbBand);
  if (clean.wbScale !== undefined) put("wb.scale", clean.wbScale);
  if (clean.chesscomUser !== undefined || clean.lichessUser !== undefined) {
    writeSavedHandles(storage, {
      chesscom: clean.chesscomUser ?? null,
      lichess: clean.lichessUser ?? null,
    });
  }
  if (clean.lastInput !== undefined) {
    if (clean.lastInput === null) {
      storage.removeItem("cernod.lastInput");
    } else {
      const existing = getJson<Record<string, unknown>>(storage, "cernod.lastInput");
      // Preserve device-local `load` if already present, never upload it.
      const merged = existing?.load ? { ...clean.lastInput, load: existing.load } : clean.lastInput;
      setJson(storage, "cernod.lastInput", merged);
    }
  }
}

/* ---------- Study exercises (`ex`) ---------- */

export function readLocalStudyEx(storage: Storage): StudyExDoc {
  const meta = readCloudMeta(storage);
  const cached = sanitizeStudyExDoc(getJson<StudyExDoc>(storage, EX_CACHE_KEY));
  const items: Record<string, ExStateCode> = cached.epoch === meta.exEpoch ? { ...cached.items } : {};

  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key || !key.startsWith("cernod.ex.")) continue;
    const rawId = key.slice("cernod.ex.".length);
    const val = getJson<string>(storage, key);
    if (val !== "solved" && val !== "revealed") continue;
    const hashed = hashExerciseKey(rawId);
    const code: ExStateCode = val === "solved" ? 2 : 1;
    items[hashed] = items[hashed] === 2 || code === 2 ? 2 : 1;
  }

  return sanitizeStudyExDoc({ v: SYNC_SCHEMA_VERSION, epoch: meta.exEpoch, items });
}

export function writeLocalStudyEx(
  storage: Storage,
  doc: StudyExDoc,
  activeRawKeys: readonly string[],
): void {
  const clean = sanitizeStudyExDoc(doc);
  const meta = readCloudMeta(storage);
  const epochChanged = clean.epoch !== meta.exEpoch;

  meta.exEpoch = clean.epoch;
  writeCloudMeta(storage, meta);
  setJson(storage, EX_CACHE_KEY, clean);

  if (epochChanged) {
    const toRemove: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k && k.startsWith("cernod.ex.")) toRemove.push(k);
    }
    for (const k of toRemove) storage.removeItem(k);
  }

  for (const rawKey of activeRawKeys) {
    const code = clean.items[hashExerciseKey(rawKey)];
    if (code === 2) setJson(storage, "cernod.ex." + rawKey, "solved");
    else if (code === 1) {
      const existing = getJson<string>(storage, "cernod.ex." + rawKey);
      if (existing !== "solved") setJson(storage, "cernod.ex." + rawKey, "revealed");
    }
  }
}

export function bumpLocalExEpoch(storage: Storage): StudyExDoc {
  const meta = readCloudMeta(storage);
  meta.exEpoch += 1;
  writeCloudMeta(storage, meta);
  const next: StudyExDoc = { v: SYNC_SCHEMA_VERSION, epoch: meta.exEpoch, items: {} };
  setJson(storage, EX_CACHE_KEY, next);
  const toRemove: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && k.startsWith("cernod.ex.")) toRemove.push(k);
  }
  for (const k of toRemove) storage.removeItem(k);
  return next;
}

/* ---------- Workbook bands (`wb:<band>`) ---------- */

export function readLocalWorkbookBand(storage: Storage, band: WorkbookBand): WorkbookBandDoc {
  const first: WorkbookBandDoc["first"] = {};
  const moves = new Map<string, string>();
  const review: WorkbookBandDoc["review"] = {};
  const mastered: string[] = [];

  const firstPrefix = `cernod.wb.${band}.`;
  const mvPrefix = `cernod.wb.mv.${band}.`;
  const revPrefix = `cernod.wb.rev.${band}.`;
  const mastPrefix = `cernod.wb.mastered.${band}.`;

  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key) continue;

    if (key.startsWith(mvPrefix)) {
      const id = key.slice(mvPrefix.length);
      const san = getJson<string>(storage, key);
      if (typeof san === "string" && san) moves.set(id, san);
    } else if (key.startsWith(revPrefix)) {
      const id = key.slice(revPrefix.length);
      // Read RAW string so `"null"` (completed review from WBData.reviewResult) is preserved as "done"!
      const raw = storage.getItem(key);
      if (raw === "null") {
        review[id] = "done";
      } else if (raw) {
        try {
          const parsed = JSON.parse(raw) as { due?: number; ok?: number } | null;
          if (parsed === null) review[id] = "done";
          else if (typeof parsed.due === "number" && typeof parsed.ok === "number") {
            review[id] = { due: parsed.due, ok: parsed.ok };
          }
        } catch {
          // Ignore corrupted entry
        }
      }
    } else if (key.startsWith(mastPrefix)) {
      const rest = key.slice(mastPrefix.length); // "<cat>.<series>"
      if (getJson<boolean>(storage, key) === true) {
        const dot = rest.lastIndexOf(".");
        if (dot > 0) mastered.push(`${rest.slice(0, dot)}:${rest.slice(dot + 1)}`);
      }
    } else if (key.startsWith(firstPrefix)) {
      const id = key.slice(firstPrefix.length);
      const v = getJson<string>(storage, key);
      if (v === "right" || v === "wrong" || v === "revealed") {
        first[id] = [v as WbAttemptCode];
      }
    }
  }

  for (const [id, entry] of Object.entries(first)) {
    const san = moves.get(id);
    if (san) first[id] = [entry[0], san];
  }

  return sanitizeWorkbookBandDoc({ v: SYNC_SCHEMA_VERSION, first, review, mastered });
}

export function writeLocalWorkbookBand(storage: Storage, band: WorkbookBand, doc: WorkbookBandDoc): void {
  const clean = sanitizeWorkbookBandDoc(doc);

  for (const [id, entry] of Object.entries(clean.first)) {
    setJson(storage, `cernod.wb.${band}.${id}`, entry[0]);
    if (entry[1]) setJson(storage, `cernod.wb.mv.${band}.${id}`, entry[1]);
  }

  for (const [id, rv] of Object.entries(clean.review)) {
    if (rv === "done") {
      storage.setItem(`cernod.wb.rev.${band}.${id}`, "null");
    } else {
      setJson(storage, `cernod.wb.rev.${band}.${id}`, rv);
    }
  }

  for (const m of clean.mastered) {
    const idx = m.lastIndexOf(":");
    if (idx > 0) {
      const cat = m.slice(0, idx);
      const s = m.slice(idx + 1);
      setJson(storage, `cernod.wb.mastered.${band}.${cat}.${s}`, true);
    }
  }
}

export function localWorkbookBandsWithData(storage: Storage): WorkbookBand[] {
  const found = new Set<WorkbookBand>();
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (!k || !k.startsWith("cernod.wb.")) continue;
    for (const band of WORKBOOK_BANDS) {
      if (
        k.startsWith(`cernod.wb.${band}.`) ||
        k.startsWith(`cernod.wb.rev.${band}.`) ||
        k.startsWith(`cernod.wb.mastered.${band}.`)
      ) {
        found.add(band);
      }
    }
  }
  return [...found];
}

export function scopeForLocalKey(keyWithoutPrefix: string): SyncScope | null {
  if (keyWithoutPrefix.startsWith("ex.")) return "ex";
  if (
    keyWithoutPrefix === "lang" ||
    keyWithoutPrefix === "theme" ||
    keyWithoutPrefix === "pieces" ||
    keyWithoutPrefix === "board" ||
    keyWithoutPrefix === "notation" ||
    keyWithoutPrefix === "motion" ||
    keyWithoutPrefix === "speed" ||
    keyWithoutPrefix === "wb.band" ||
    keyWithoutPrefix === "wb.scale" ||
    keyWithoutPrefix === "lastInput"
  ) {
    return "prefs";
  }
  if (keyWithoutPrefix.startsWith("wb.")) {
    // Ephemeral active pass / review snapshots stay local only.
    if (keyWithoutPrefix.startsWith("wb.pass.") || keyWithoutPrefix.startsWith("wb.revSnap.")) return null;
    const parts = keyWithoutPrefix.split(".");
    // wb.<band>.<id> OR wb.mv.<band>.<id> OR wb.rev.<band>.<id> OR wb.mastered.<band>.<cat>.<s>
    const candidate = parts[1] === "mv" || parts[1] === "rev" || parts[1] === "mastered" ? parts[2] : parts[1];
    if (isWorkbookBand(candidate)) return `wb:${candidate}`;
  }
  return null;
}

export function hasLocalProgress(storage: Storage): boolean {
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (!k) continue;
    if (k.startsWith("cernod.ex.")) return true;
    if (k.startsWith("cernod.wb.") && !k.startsWith("cernod.wb.band") && !k.startsWith("cernod.wb.scale")) {
      return true;
    }
  }
  return false;
}

/** Clears synced user progress/metadata from localStorage (leaves UI theme/lang intact unless requested). */
export function clearLocalCloudAndProgress(storage: Storage, clearPrefs = false): void {
  const toRemove: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (!k) continue;
    if (
      k.startsWith("cernod.ex.") ||
      k.startsWith("cernod.wb.") ||
      k === "cernod.lastInput" ||
      k.startsWith("cerno.cloud.")
    ) {
      toRemove.push(k);
    } else if (clearPrefs && k.startsWith("cernod.")) {
      toRemove.push(k);
    }
  }
  for (const k of toRemove) storage.removeItem(k);
}
