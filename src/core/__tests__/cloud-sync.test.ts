import { describe, expect, it } from "vitest";
import {
  canWriteDoc,
  enforceStudyExCap,
  extractStudyExerciseKeys,
  extractStudySummary,
  hashExerciseKey,
  isSyncScope,
  MAX_EX_BYTES,
  MAX_SUMMARY_BYTES,
  mergePrefs,
  mergeStudyExercises,
  mergeWorkbookBand,
  sameJson,
  sanitizePrefs,
  sanitizeWorkbookBandDoc,
  sha256Hex,
  SYNC_SCHEMA_VERSION,
  utf8Bytes,
  type PrefsDoc,
  type StudyExDoc,
  type WorkbookBandDoc,
} from "../cloud-sync";
import type { FolioData } from "../folio-data";

describe("sha256Hex & hashExerciseKey", () => {
  it("matches NIST SHA-256 test vectors", () => {
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(sha256Hex(new Uint8Array([0x61, 0x62, 0x63]))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("hashes untrusted PGN keys with null bytes into fixed safe identifiers", () => {
    const k = hashExerciseKey("pgn:Evil\u0000Name vs Player#42");
    expect(k).toMatch(/^h:[0-9a-f]{16}$/);
    expect(k).not.toContain("\u0000");
    expect(hashExerciseKey("chesscom:123#10")).toBe(hashExerciseKey("chesscom:123#10"));
    expect(hashExerciseKey("chesscom:123#10")).not.toBe(hashExerciseKey("chesscom:123#11"));
  });
});

describe("scope and version guards", () => {
  it("validates allowed sync scopes", () => {
    expect(isSyncScope("prefs")).toBe(true);
    expect(isSyncScope("ex")).toBe(true);
    expect(isSyncScope("wb:600-800")).toBe(true);
    expect(isSyncScope("wb:1800-2000")).toBe(true);
    expect(isSyncScope("wb:2000-2200")).toBe(false);
    expect(isSyncScope("other")).toBe(false);
  });

  it("blocks writing over newer schema versions", () => {
    expect(canWriteDoc(null)).toBe(true);
    expect(canWriteDoc({ v: SYNC_SCHEMA_VERSION })).toBe(true);
    expect(canWriteDoc({ v: SYNC_SCHEMA_VERSION + 1 })).toBe(false);
  });
});

describe("sameJson", () => {
  it("ignores the order of object keys at any depth, and nothing else", () => {
    expect(sameJson({ v: 1, a: { x: 1, y: [1, { p: 1, q: 2 }] } }, { a: { y: [1, { q: 2, p: 1 }], x: 1 }, v: 1 })).toBe(true);
    expect(sameJson({ a: 1, b: 2 }, { a: 1 })).toBe(false);
    expect(sameJson({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(sameJson({ a: 1 }, { b: 1 })).toBe(false);
    expect(sameJson({ a: { x: 1 } }, { a: { x: 2 } })).toBe(false);
  });

  it("keeps arrays ordered and apart from objects", () => {
    expect(sameJson([1, 2], [1, 2])).toBe(true);
    expect(sameJson([1, 2], [2, 1])).toBe(false);
    expect(sameJson([1], [1, 2])).toBe(false);
    expect(sameJson([], {})).toBe(false);
    expect(sameJson({ 0: "a" }, ["a"])).toBe(false);
  });

  it("treats undefined as absent, but null, types and inherited names as different", () => {
    expect(sameJson({ a: 1, b: undefined }, { a: 1 })).toBe(true);
    expect(sameJson({ a: undefined }, { b: undefined })).toBe(true);
    expect(sameJson({ a: undefined, b: 1 }, { a: 1, b: 1 })).toBe(false);
    expect(sameJson({ a: null }, {})).toBe(false);
    expect(sameJson({ a: null }, { a: {} })).toBe(false);
    expect(sameJson({ a: 1 }, { a: "1" })).toBe(false);
    expect(sameJson({ a: 0 }, { a: false })).toBe(false);
    expect(sameJson(JSON.parse('{"__proto__":{}}'), { a: {} })).toBe(false);
    expect(sameJson(null, null)).toBe(true);
    expect(sameJson(null, {})).toBe(false);
  });
});

describe("prefs sanitization and 3-way merge", () => {
  it("strips invalid values, null bytes, and unsupported fields", () => {
    const clean = sanitizePrefs({
      v: 99,
      lang: "es",
      theme: "dark",
      pieces: "merida",
      board: "pencil",
      notation: "fig",
      motion: "reduced",
      speed: 8,
      wbBand: "1200-1400",
      wbScale: "chesscom_rapid",
      chesscomUser: "  pablo\u000021  ",
      lichessUser: "x".repeat(100),
      lastInput: { src: "chesscom", user: "pablo", n: 100, tc: { blitz: true, rapid: false } },
    });
    expect(clean.v).toBe(SYNC_SCHEMA_VERSION);
    expect(clean.chesscomUser).toBe("pablo21");
    expect(clean.lichessUser).toHaveLength(64);
    expect(clean.lastInput).toEqual({ src: "chesscom", user: "pablo", n: 100, tc: { blitz: true, rapid: false } });
  });

  it("applies 3-way field merge cleanly", () => {
    const base: PrefsDoc = { v: 1, lang: "es", theme: "light", pieces: "merida" };
    const local: PrefsDoc = { v: 1, lang: "es", theme: "dark", pieces: "merida" }; // user toggled theme locally
    const remote: PrefsDoc = { v: 1, lang: "en", theme: "light", pieces: "cburnett" }; // another device changed lang & pieces
    expect(mergePrefs(base, local, remote)).toEqual({
      v: 1,
      lang: "en",
      theme: "dark",
      pieces: "cburnett",
    });
  });

  it("prefers remote on first login when no base exists, keeping local-only fields", () => {
    const local: PrefsDoc = { v: 1, lang: "es", theme: "dark", chesscomUser: "pablo" };
    const remote: PrefsDoc = { v: 1, lang: "en", theme: "light" };
    expect(mergePrefs(null, local, remote)).toEqual({
      v: 1,
      lang: "en",
      theme: "light",
      chesscomUser: "pablo",
    });
  });
});

describe("study exercises merge", () => {
  const k1 = hashExerciseKey("g1#10");
  const k2 = hashExerciseKey("g1#20");
  const k3 = hashExerciseKey("g1#30");

  it("merges monotonically within the same epoch (solved beats revealed)", () => {
    const local: StudyExDoc = { v: 1, epoch: 0, items: { [k1]: 2, [k2]: 1 } };
    const remote: StudyExDoc = { v: 1, epoch: 0, items: { [k1]: 1, [k2]: 2, [k3]: 1 } };
    expect(mergeStudyExercises(local, remote)).toEqual({
      v: 1,
      epoch: 0,
      items: { [k1]: 2, [k2]: 2, [k3]: 1 },
    });
  });

  it("higher reset epoch discards older-epoch exercises (no resurrection)", () => {
    const offlineDevice: StudyExDoc = { v: 1, epoch: 1, items: { [k1]: 2, [k2]: 2 } };
    const resetCloud: StudyExDoc = { v: 1, epoch: 2, items: { [k3]: 1 } };
    expect(mergeStudyExercises(offlineDevice, resetCloud)).toEqual({
      v: 1,
      epoch: 2,
      items: { [k3]: 1 },
    });
    expect(mergeStudyExercises(resetCloud, offlineDevice)).toEqual({
      v: 1,
      epoch: 2,
      items: { [k3]: 1 },
    });
  });

  it("trims non-active keys first when exceeding byte budget", () => {
    const items: Record<string, 1 | 2> = {};
    const active = new Set<string>();
    for (let i = 0; i < 150; i++) {
      const k = hashExerciseKey(`active#${i}`);
      items[k] = 1;
      active.add(k);
    }
    for (let i = 0; i < 3000; i++) {
      items[hashExerciseKey(`old#${i}`)] = 2;
    }
    const capped = enforceStudyExCap({ v: 1, epoch: 0, items }, active, MAX_EX_BYTES);
    expect(utf8Bytes(JSON.stringify(capped))).toBeLessThanOrEqual(MAX_EX_BYTES);
    for (const k of active) expect(capped.items[k]).toBe(1);
  });
});

describe("workbook band merge", () => {
  it("keeps remote first attempt immutable, lets done dominate review, and unions mastered", () => {
    const local: WorkbookBandDoc = {
      v: 1,
      first: {
        a1: ["wrong", "Nf3"],
        a2: ["right", "Qh5+"],
      },
      review: {
        a1: { due: 2000, ok: 1 },
        b1: { due: 1000, ok: 0 },
        c1: "done",
      },
      mastered: ["attack:1"],
    };
    const remote: WorkbookBandDoc = {
      v: 1,
      first: {
        a1: ["right", "Bxf7+"], // already accepted by cloud -> wins
        b1: ["revealed"],
      },
      review: {
        a1: { due: 1500, ok: 0 }, // older due than local -> local wins
        b1: "done", // cleared in cloud -> dominates
        c1: { due: 9999, ok: 1 }, // local cleared -> done dominates
      },
      mastered: ["defense:2", "attack:1"],
    };
    const merged = mergeWorkbookBand(local, remote);
    expect(merged.first).toEqual({
      a1: ["right", "Bxf7+"],
      a2: ["right", "Qh5+"],
      b1: ["revealed"],
    });
    expect(merged.review).toEqual({
      a1: { due: 2000, ok: 1 },
      b1: "done",
      c1: "done",
    });
    expect(merged.mastered).toEqual(["attack:1", "defense:2"]);
  });

  it("sanitizes invalid workbook ids and mastered tags", () => {
    const doc = sanitizeWorkbookBandDoc({
      first: { "bad key!": ["right"], "ok-1": ["wrong", "e4\u0000"] },
      review: { "ok-1": { due: -5, ok: 0 }, "ok-2": "done" },
      mastered: ["attack:1", "INVALID"],
    });
    expect(doc.first).toEqual({ "ok-1": ["wrong", "e4"] });
    expect(doc.review).toEqual({ "ok-2": "done" });
    expect(doc.mastered).toEqual(["attack:1"]);
  });
});

describe("extractStudySummary & extractStudyExerciseKeys", () => {
  it("builds a compact summary preserving intervals, grades, detectable gaps, and eloScale", () => {
    const fakeData = {
      meta: { source: "chesscom", contractVersion: 3, folioVersion: 2, builtAt: 1700000000000 },
      eloScale: { shown: "chesscom", maiaOffset: 360 },
      player: { name: "pablo", sources: ["chesscom"] },
      sample: {
        games: 50,
        playerMoves: 1600,
        byTimeClass: { blitz: 50 },
        results: { win: 25, draw: 5, loss: 20 },
        from: 1699000000000,
        to: 1700000000000,
      },
      card: {
        version: 4,
        player: "pablo",
        rating: { value: 1420, timeClass: "blitz", source: "chesscom" },
        record: { games: 50, win: 25, draw: 5, loss: 20, timeClass: "blitz", totalGames: 50 },
        profile: {
          type: { specialty: "phase:endgame", temper: "aggressive" },
          axes: [
            {
              id: "phase:endgame",
              kind: "performance",
              state: "confirmed",
              direction: "high",
              position: 0.4,
              band: [0.15, 0.65],
              gap: 120,
              ci95: [45, 195],
              grade: "A",
              detectableGap: 68,
              decisions: 210,
              drivers: [],
            },
          ],
          shape: [],
          traits: [],
          performance: [],
        },
      },
      categories: {} as FolioData["categories"],
      findings: [{ id: "f1", key: "tactics", area: "tactics", evidence: ["g1#10", "g2#14"] }],
      recommendations: [{ rank: 1, findingId: "f1", area: "tactics" }],
      exercises: { tactics: [{ gameId: "g1", ply: 10 }] },
      errors: [{ gameId: "g2", ply: 14 }],
      positions: { "g3#8": { gameId: "g3", ply: 8 } },
    } as unknown as FolioData;

    const summary = extractStudySummary(fakeData);
    expect(utf8Bytes(JSON.stringify(summary))).toBeLessThanOrEqual(MAX_SUMMARY_BYTES);
    expect(summary.eloScale).toEqual({ shown: "chesscom", maiaOffset: 360 });
    expect(summary.card?.axes[0]).toMatchObject({
      gap: 120,
      ci95: [45, 195],
      grade: "A",
      detectableGap: 68,
    });
    expect(summary.findings[0].evidenceCount).toBe(2);

    const keys = extractStudyExerciseKeys(fakeData);
    expect(keys).toEqual(expect.arrayContaining(["g1#10", "g2#14", "g3#8"]));
  });
});
