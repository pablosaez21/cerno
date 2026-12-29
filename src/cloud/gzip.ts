// Native gzip compression/decompression with hard uncompressed size limits and SavedStudy validation.
import { MAX_STUDY_UNCOMPRESSED_BYTES, sha256Hex } from "@/core/cloud-sync";
import { FOLIO_DATA_VERSION } from "@/core/folio-data";
import type { SavedStudy } from "@/folio/host";

async function readStreamWithLimit(
  stream: ReadableStream<Uint8Array>,
  maxBytes: number,
): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel("decompression_limit_exceeded");
        throw new Error("Study file exceeds maximum allowed uncompressed size");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

export async function gzipJson(value: unknown): Promise<{ bytes: Uint8Array; sha256: string }> {
  const raw = new TextEncoder().encode(JSON.stringify(value));
  const cs = new CompressionStream("gzip");
  const writer = cs.writable.getWriter();
  const writeDone = writer.write(raw).then(() => writer.close());
  writeDone.catch(() => {});
  const bytes = await readStreamWithLimit(cs.readable, MAX_STUDY_UNCOMPRESSED_BYTES);
  await writeDone;
  return { bytes, sha256: sha256Hex(bytes) };
}

export async function gunzipJson<T>(
  bytes: Uint8Array,
  maxUncompressed = MAX_STUDY_UNCOMPRESSED_BYTES,
): Promise<T> {
  const ds = new DecompressionStream("gzip");
  const writer = ds.writable.getWriter();
  // Copy into a standalone ArrayBuffer so TypeScript/Streams accept it cleanly across DOM/Node libs.
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const writeDone = writer.write(copy).then(() => writer.close());
  writeDone.catch(() => {});
  const raw = await readStreamWithLimit(ds.readable, maxUncompressed);
  await writeDone;
  return JSON.parse(new TextDecoder().decode(raw)) as T;
}

/** Validates an untrusted SavedStudy downloaded from cloud Storage before storing it in IndexedDB. */
export function validateSavedStudy(raw: unknown): SavedStudy | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const s = raw as Partial<SavedStudy>;
  if (s.version !== FOLIO_DATA_VERSION) return undefined;
  if (!s.data || typeof s.data !== "object") return undefined;
  if (!s.elo || typeof s.elo !== "object") return undefined;
  const d = s.data as unknown as Record<string, unknown>;
  const meta = d.meta as Record<string, unknown> | undefined;
  const player = d.player as Record<string, unknown> | undefined;
  const sample = d.sample as Record<string, unknown> | undefined;
  if (!meta || typeof meta.builtAt !== "number" || !Number.isFinite(meta.builtAt)) return undefined;
  if (!player || typeof player.name !== "string") return undefined;
  if (!sample || typeof sample.games !== "number") return undefined;
  if (!Array.isArray(d.games) || !Array.isArray(d.errors)) return undefined;
  return s as SavedStudy;
}

export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const ab = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(ab).set(bytes);
  return ab;
}
