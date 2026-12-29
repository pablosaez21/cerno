// Pure local-first cloud synchronization contract, sanitization, hashing, and merge rules.
// Kept free of DOM, localStorage, network, and Supabase imports so it runs in Node tests and browsers.
import type { FolioData } from "./folio-data";
import type { EloScale } from "./level";

export const SYNC_SCHEMA_VERSION = 1;

export const WORKBOOK_BANDS = [
  "600-800",
  "800-1000",
  "1000-1200",
  "1200-1400",
  "1400-1600",
  "1600-1800",
  "1800-2000",
] as const;

export type WorkbookBand = (typeof WORKBOOK_BANDS)[number];
export type SyncScope = "prefs" | "ex" | `wb:${WorkbookBand}`;

export const MAX_PREFS_BYTES = 4096;
export const MAX_EX_BYTES = 65536;
export const MAX_WB_BYTES = 32768;
export const MAX_SUMMARY_BYTES = 24576;
export const MAX_STUDY_BLOB_BYTES = 1048576;
export const MAX_STUDY_UNCOMPRESSED_BYTES = 12 * 1024 * 1024;

export type LangCode = "en" | "es";
export type ThemeMode = "light" | "dark" | "auto";
export type BoardStyle = "print" | "grey" | "pencil" | "wood";
export type NotationMode = "fig" | "letters";
export type MotionMode = "auto" | "reduced";
export type StudySource = "chesscom" | "lichess" | "pgn";

export interface SavedLastInput {
  src: StudySource;
  user: string;
  n: number;
  tc: Record<string, boolean>;
}

export interface PrefsDoc {
  v: number;
  lang?: LangCode;
  theme?: ThemeMode;
  pieces?: string;
  board?: BoardStyle;
  notation?: NotationMode;
  motion?: MotionMode;
  speed?: number;
  wbBand?: WorkbookBand | null;
  wbScale?: string | null;
  chesscomUser?: string | null;
  lichessUser?: string | null;
  lastInput?: SavedLastInput | null;
}

/** 1 = revealed, 2 = solved ("solved" dominates "revealed"). */
export type ExStateCode = 1 | 2;

export interface StudyExDoc {
  v: number;
  /** Monotonic reset counter. Higher epoch discards all lower-epoch items. */
  epoch: number;
  /** Map of hashed exercise key ("h:<16-hex>") -> 1 (revealed) | 2 (solved). */
  items: Record<string, ExStateCode>;
}

export type WbAttemptCode = "right" | "wrong" | "revealed";

export interface WbReviewEntry {
  due: number;
  ok: number;
}

export interface WorkbookBandDoc {
  v: number;
  /** First attempt per exercise id: [result] or [result, san]. Immutable once set. */
  first: Record<string, [WbAttemptCode] | [WbAttemptCode, string]>;
  /** Spaced-repetition review state. "done" means cleared (REVIEW_DONE consecutive hits). */
  review: Record<string, WbReviewEntry | "done">;
  /** Mastered series keys "<category>:<seriesNumber>", sorted unique. */
  mastered: string[];
}

export interface StudySummary {
  v: 1;
  folioVersion: number;
  contractVersion: number;
  builtAt: number;
  eloScale: EloScale;
  sample: FolioData["sample"];
  card?: {
    version: number;
    rating?: NonNullable<FolioData["card"]>["rating"];
    record: NonNullable<FolioData["card"]>["record"];
    type?: NonNullable<NonNullable<FolioData["card"]>["profile"]>["type"];
    axes: Array<{
      id: string;
      kind: "performance" | "style";
      state: string;
      direction?: "high" | "low";
      position: number;
      band?: [number, number];
      gap?: number;
      ci95?: [number, number];
      grade?: "A" | "B" | "C";
      detectableGap?: number;
      decisions?: number;
      z?: number;
    }>;
    performance?: NonNullable<NonNullable<FolioData["card"]>["profile"]>["performance"];
    mainLoss?: NonNullable<FolioData["card"]>["mainLoss"];
  };
  categories: FolioData["categories"];
  findings: Array<{
    id: string;
    key: string;
    area: string;
    severity?: string;
    count?: number;
    evidenceCount: number;
    metrics?: Record<string, unknown>;
  }>;
  recommendations: Array<{
    rank: number;
    findingId: string;
    area?: string;
  }>;
  level?: FolioData["level"];
}

/* ---------- Pure synchronous SHA-256 (FIPS 180-4) ---------- */

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

export function sha256Hex(input: string | Uint8Array): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  const bitLen = bytes.length * 8;
  const paddedLen = (((bytes.length + 9 + 63) >> 6) << 6);
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  view.setUint32(paddedLen - 8, hi, false);
  view.setUint32(paddedLen - 4, lo, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let off = 0; off < paddedLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((x) => x.toString(16).padStart(8, "0"))
    .join("");
}

/**
 * Deterministic, bounded, Postgres-safe key for a study exercise (`gameId#ply`).
 * Prevents untrusted PGN headers/names or `\u0000` bytes from entering JSONB.
 */
export function hashExerciseKey(rawKey: string): string {
  return "h:" + sha256Hex(rawKey).slice(0, 16);
}

export function utf8Bytes(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function isWorkbookBand(v: unknown): v is WorkbookBand {
  return typeof v === "string" && (WORKBOOK_BANDS as readonly string[]).includes(v);
}

export function isSyncScope(v: unknown): v is SyncScope {
  if (v === "prefs" || v === "ex") return true;
  if (typeof v === "string" && v.startsWith("wb:")) return isWorkbookBand(v.slice(3));
  return false;
}

/** Never overwrite a cloud document created by a newer client schema version. */
export function canWriteDoc(doc: { v?: unknown } | null | undefined): boolean {
  if (!doc || typeof doc !== "object") return true;
  return typeof doc.v !== "number" || doc.v <= SYNC_SCHEMA_VERSION;
}

/* ---------- Sanitization helpers ---------- */

function cleanText(v: unknown, maxLen: number): string | undefined {
  if (typeof v !== "string") return undefined;
  const s = v.replace(/\u0000/g, "").trim();
  if (!s) return undefined;
  return s.slice(0, maxLen);
}

const LANGS = new Set<LangCode>(["en", "es"]);
const THEMES = new Set<ThemeMode>(["light", "dark", "auto"]);
const BOARDS = new Set<BoardStyle>(["print", "grey", "pencil", "wood"]);
const NOTATIONS = new Set<NotationMode>(["fig", "letters"]);
const MOTIONS = new Set<MotionMode>(["auto", "reduced"]);
const PIECES = new Set(["merida", "cburnett", "mpchess", "kiwen-suwi", "chessnut", "fantasy", "shapes"]);
const SCALES = new Set(["chesscom_rapid", "chesscom_blitz", "lichess_rapid", "lichess_blitz"]);
const SPEEDS = new Set([4, 8, 16]);
const SOURCES = new Set<StudySource>(["chesscom", "lichess", "pgn"]);

export function sanitizePrefs(raw: Partial<PrefsDoc> | null | undefined): PrefsDoc {
  const out: PrefsDoc = { v: SYNC_SCHEMA_VERSION };
  if (!raw || typeof raw !== "object") return out;
  if (raw.lang && LANGS.has(raw.lang)) out.lang = raw.lang;
  if (raw.theme && THEMES.has(raw.theme)) out.theme = raw.theme;
  if (typeof raw.pieces === "string" && PIECES.has(raw.pieces)) out.pieces = raw.pieces;
  if (raw.board && BOARDS.has(raw.board)) out.board = raw.board;
  if (raw.notation && NOTATIONS.has(raw.notation)) out.notation = raw.notation;
  if (raw.motion && MOTIONS.has(raw.motion)) out.motion = raw.motion;
  if (typeof raw.speed === "number" && SPEEDS.has(raw.speed)) out.speed = raw.speed;
  if (raw.wbBand === null) out.wbBand = null;
  else if (isWorkbookBand(raw.wbBand)) out.wbBand = raw.wbBand;
  if (raw.wbScale === null) out.wbScale = null;
  else if (typeof raw.wbScale === "string" && SCALES.has(raw.wbScale)) out.wbScale = raw.wbScale;
  if (raw.chesscomUser === null) out.chesscomUser = null;
  else {
    const u = cleanText(raw.chesscomUser, 64);
    if (u) out.chesscomUser = u;
  }
  if (raw.lichessUser === null) out.lichessUser = null;
  else {
    const u = cleanText(raw.lichessUser, 64);
    if (u) out.lichessUser = u;
  }
  if (raw.lastInput === null) {
    out.lastInput = null;
  } else if (raw.lastInput && typeof raw.lastInput === "object") {
    const li = raw.lastInput;
    const src = SOURCES.has(li.src) ? li.src : undefined;
    const user = cleanText(li.user, 64) ?? "";
    const n = typeof li.n === "number" && Number.isFinite(li.n) ? Math.max(1, Math.min(500, Math.round(li.n))) : 50;
    const tc: Record<string, boolean> = {};
    if (li.tc && typeof li.tc === "object") {
      for (const k of ["bullet", "blitz", "rapid", "classical", "daily"]) {
        if (typeof li.tc[k] === "boolean") tc[k] = li.tc[k];
      }
    }
    if (src) out.lastInput = { src, user, n, tc };
  }
  return out;
}

/* ---------- 3-way merge for preferences ---------- */

const PREF_KEYS: Array<Exclude<keyof PrefsDoc, "v">> = [
  "lang",
  "theme",
  "pieces",
  "board",
  "notation",
  "motion",
  "speed",
  "wbBand",
  "wbScale",
  "chesscomUser",
  "lichessUser",
  "lastInput",
];

function equalJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/**
 * Field-level 3-way merge:
 * - If a field changed locally since `base` (the last synced snapshot), local wins.
 * - Otherwise remote wins (falling back to local if remote omits it).
 * When `base` is null (first sync on login), remote wins for fields both set,
 * while local-only fields are preserved.
 */
export function mergePrefs(
  base: PrefsDoc | null | undefined,
  localRaw: PrefsDoc | null | undefined,
  remoteRaw: PrefsDoc | null | undefined,
): PrefsDoc {
  const b = base ? sanitizePrefs(base) : null;
  const l = sanitizePrefs(localRaw);
  const r = sanitizePrefs(remoteRaw);
  const out: PrefsDoc = { v: SYNC_SCHEMA_VERSION };

  for (const k of PREF_KEYS) {
    const lv = l[k];
    const rv = r[k];
    if (b) {
      const bv = b[k];
      const localChanged = !equalJson(lv, bv);
      const val = localChanged ? lv : rv !== undefined ? rv : lv;
      if (val !== undefined) (out as unknown as Record<string, unknown>)[k] = val;
    } else {
      const val = rv !== undefined ? rv : lv;
      if (val !== undefined) (out as unknown as Record<string, unknown>)[k] = val;
    }
  }
  return sanitizePrefs(out);
}

/* ---------- Study exercises merge (`ex`) ---------- */

export function sanitizeStudyExDoc(raw: Partial<StudyExDoc> | null | undefined): StudyExDoc {
  const epoch =
    raw && typeof raw.epoch === "number" && Number.isInteger(raw.epoch) && raw.epoch >= 0
      ? raw.epoch
      : 0;
  const items: Record<string, ExStateCode> = {};
  if (raw?.items && typeof raw.items === "object") {
    for (const [k, v] of Object.entries(raw.items)) {
      if (/^h:[0-9a-f]{16}$/.test(k) && (v === 1 || v === 2)) {
        items[k] = v;
      }
    }
  }
  return { v: SYNC_SCHEMA_VERSION, epoch, items };
}

/**
 * Merges study exercise progress:
 * - Higher `epoch` (from Reset exercises) completely supersedes lower `epoch`.
 * - Equal `epoch`: monotonic `max()` per hashed key (2=solved dominates 1=revealed).
 * - If serialized size exceeds MAX_EX_BYTES, drops keys outside `activeHashedKeys` first.
 */
export function mergeStudyExercises(
  localRaw: StudyExDoc | null | undefined,
  remoteRaw: StudyExDoc | null | undefined,
  activeHashedKeys?: ReadonlySet<string>,
): StudyExDoc {
  const l = sanitizeStudyExDoc(localRaw);
  const r = sanitizeStudyExDoc(remoteRaw);

  let merged: StudyExDoc;
  if (l.epoch > r.epoch) {
    merged = { v: SYNC_SCHEMA_VERSION, epoch: l.epoch, items: { ...l.items } };
  } else if (r.epoch > l.epoch) {
    merged = { v: SYNC_SCHEMA_VERSION, epoch: r.epoch, items: { ...r.items } };
  } else {
    const items: Record<string, ExStateCode> = { ...r.items };
    for (const [k, v] of Object.entries(l.items)) {
      items[k] = items[k] === 2 || v === 2 ? 2 : 1;
    }
    merged = { v: SYNC_SCHEMA_VERSION, epoch: l.epoch, items };
  }

  return enforceStudyExCap(merged, activeHashedKeys);
}

export function enforceStudyExCap(
  doc: StudyExDoc,
  activeHashedKeys?: ReadonlySet<string>,
  maxBytes = MAX_EX_BYTES,
): StudyExDoc {
  if (utf8Bytes(JSON.stringify(doc)) <= maxBytes) return doc;
  const keep: Record<string, ExStateCode> = {};
  const other: [string, ExStateCode][] = [];
  for (const [k, v] of Object.entries(doc.items)) {
    if (activeHashedKeys?.has(k)) keep[k] = v;
    else other.push([k, v]);
  }
  // Keep solved entries over revealed if we still need to trim
  other.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const result: StudyExDoc = { v: doc.v, epoch: doc.epoch, items: { ...keep } };
  // If even active keys somehow overflow, trim active keys too
  if (utf8Bytes(JSON.stringify(result)) > maxBytes) {
    const entries = Object.entries(result.items);
    result.items = {};
    for (const [k, v] of entries) {
      result.items[k] = v;
      if (utf8Bytes(JSON.stringify(result)) > maxBytes) {
        delete result.items[k];
        break;
      }
    }
    return result;
  }
  for (const [k, v] of other) {
    result.items[k] = v;
    if (utf8Bytes(JSON.stringify(result)) > maxBytes) {
      delete result.items[k];
      break;
    }
  }
  return result;
}

/** Collects every raw exercise key referenced by a study so hashed cloud keys can be hydrated locally. */
export function extractStudyExerciseKeys(data: FolioData | null | undefined): string[] {
  if (!data) return [];
  const keys = new Set<string>();
  const addPos = (p: { gameId?: string; ply?: number }) => {
    if (p.gameId && typeof p.ply === "number") keys.add(`${p.gameId}#${p.ply}`);
  };
  for (const e of data.errors ?? []) addPos(e);
  for (const [k, p] of Object.entries(data.positions ?? {})) {
    keys.add(k);
    addPos(p);
  }
  for (const list of Object.values(data.exercises ?? {})) {
    for (const item of list ?? []) {
      const rec = item as { id?: string; key?: string; gameId?: string; ply?: number };
      if (rec.id) keys.add(rec.id);
      if (rec.key) keys.add(rec.key);
      addPos(rec);
    }
  }
  return [...keys];
}

/* ---------- Workbook band merge (`wb:<band>`) ---------- */

const WB_ATTEMPTS = new Set<WbAttemptCode>(["right", "wrong", "revealed"]);

export function sanitizeWorkbookBandDoc(raw: Partial<WorkbookBandDoc> | null | undefined): WorkbookBandDoc {
  const first: WorkbookBandDoc["first"] = {};
  if (raw?.first && typeof raw.first === "object") {
    for (const [id, entry] of Object.entries(raw.first)) {
      if (!/^[a-zA-Z0-9._:-]{1,64}$/.test(id) || !Array.isArray(entry) || entry.length < 1) continue;
      const res = entry[0];
      if (typeof res !== "string" || !WB_ATTEMPTS.has(res as WbAttemptCode)) continue;
      const san = cleanText(entry[1], 16);
      first[id] = san ? [res as WbAttemptCode, san] : [res as WbAttemptCode];
    }
  }

  const review: WorkbookBandDoc["review"] = {};
  if (raw?.review && typeof raw.review === "object") {
    for (const [id, entry] of Object.entries(raw.review)) {
      if (!/^[a-zA-Z0-9._:-]{1,64}$/.test(id)) continue;
      if (entry === "done") {
        review[id] = "done";
      } else if (entry && typeof entry === "object") {
        const due = (entry as WbReviewEntry).due;
        const ok = (entry as WbReviewEntry).ok;
        if (typeof due === "number" && Number.isFinite(due) && due > 0 && typeof ok === "number" && Number.isInteger(ok) && ok >= 0 && ok <= 10) {
          review[id] = { due: Math.round(due), ok };
        }
      }
    }
  }

  const masteredSet = new Set<string>();
  if (Array.isArray(raw?.mastered)) {
    for (const m of raw.mastered) {
      if (typeof m === "string" && /^[a-z]+:[0-9]{1,3}$/.test(m)) masteredSet.add(m);
    }
  }

  return { v: SYNC_SCHEMA_VERSION, first, review, mastered: [...masteredSet].sort() };
}

/**
 * Merges one workbook band:
 * - `first`: immutable first attempt (remote wins if both recorded; local fills missing).
 * - `review`: "done" dominates forever; otherwise later `due` wins (tie-break: higher `ok`).
 * - `mastered`: monotonic set union.
 */
export function mergeWorkbookBand(
  localRaw: WorkbookBandDoc | null | undefined,
  remoteRaw: WorkbookBandDoc | null | undefined,
): WorkbookBandDoc {
  const l = sanitizeWorkbookBandDoc(localRaw);
  const r = sanitizeWorkbookBandDoc(remoteRaw);

  const first: WorkbookBandDoc["first"] = { ...l.first };
  for (const [id, entry] of Object.entries(r.first)) {
    first[id] = entry;
  }

  const review: WorkbookBandDoc["review"] = { ...l.review };
  for (const [id, rv] of Object.entries(r.review)) {
    const lv = review[id];
    if (lv === undefined) {
      review[id] = rv;
    } else if (lv === "done" || rv === "done") {
      review[id] = "done";
    } else if (rv.due > lv.due || (rv.due === lv.due && rv.ok >= lv.ok)) {
      review[id] = rv;
    }
  }

  const mastered = [...new Set([...l.mastered, ...r.mastered])].sort();
  return { v: SYNC_SCHEMA_VERSION, first, review, mastered };
}

/* ---------- Historical study summary (`studies.summary`) ---------- */

export function extractStudySummary(data: FolioData): StudySummary {
  const card = data.card
    ? {
        version: data.card.version,
        rating: data.card.rating,
        record: data.card.record,
        ...(data.card.profile?.type ? { type: data.card.profile.type } : {}),
        axes: (data.card.profile?.axes ?? []).map((a) => ({
          id: a.id,
          kind: a.kind,
          state: a.state,
          ...(a.direction !== undefined ? { direction: a.direction } : {}),
          position: a.position,
          ...(a.band !== undefined ? { band: a.band } : {}),
          ...(a.gap !== undefined ? { gap: a.gap } : {}),
          ...(a.ci95 !== undefined ? { ci95: a.ci95 } : {}),
          ...(a.grade !== undefined ? { grade: a.grade } : {}),
          ...(a.detectableGap !== undefined ? { detectableGap: a.detectableGap } : {}),
          ...(a.decisions !== undefined ? { decisions: a.decisions } : {}),
          ...(a.z !== undefined ? { z: a.z } : {}),
        })),
        ...(data.card.profile?.performance ? { performance: data.card.profile.performance } : {}),
        ...(data.card.mainLoss ? { mainLoss: data.card.mainLoss } : {}),
      }
    : undefined;

  const findings = (data.findings ?? []).slice(0, 12).map((f) => {
    const rec = f as unknown as Record<string, unknown>;
    const evidence = Array.isArray(rec.evidence) ? rec.evidence.length : 0;
    return {
      id: String(rec.id ?? ""),
      key: String(rec.key ?? ""),
      area: String(rec.area ?? ""),
      ...(typeof rec.severity === "string" ? { severity: rec.severity } : {}),
      ...(typeof rec.count === "number" ? { count: rec.count } : {}),
      evidenceCount: evidence,
      ...(rec.metrics && typeof rec.metrics === "object" ? { metrics: rec.metrics as Record<string, unknown> } : {}),
    };
  });

  const recommendations = (data.recommendations ?? []).slice(0, 6).map((r) => {
    const rec = r as unknown as Record<string, unknown>;
    return {
      rank: Number(rec.rank ?? 0),
      findingId: String(rec.findingId ?? ""),
      ...(typeof rec.area === "string" ? { area: rec.area } : {}),
    };
  });

  const summary: StudySummary = {
    v: 1,
    folioVersion: data.meta.folioVersion,
    contractVersion: data.meta.contractVersion,
    builtAt: data.meta.builtAt,
    eloScale: data.eloScale,
    sample: data.sample,
    ...(card ? { card } : {}),
    categories: data.categories,
    findings,
    recommendations,
    ...(data.level ? { level: data.level } : {}),
  };

  if (utf8Bytes(JSON.stringify(summary)) <= MAX_SUMMARY_BYTES) return summary;

  // Trim optional verbose metrics on findings if a huge study ever approaches 24 KB.
  summary.findings = summary.findings.map(({ id, key, area, severity, count, evidenceCount }) => ({
    id,
    key,
    area,
    ...(severity ? { severity } : {}),
    ...(count !== undefined ? { count } : {}),
    evidenceCount,
  }));
  return summary;
}

export function studySourceOf(data: FolioData): StudySource {
  const s = data.player?.sources?.[0] ?? data.meta?.source;
  if (s === "chesscom" || s === "lichess" || s === "pgn") return s;
  return "pgn";
}

export function studyPlayerOf(data: FolioData): string {
  const name = cleanText(data.player?.name, 80);
  return name || "player";
}
