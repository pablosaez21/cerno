import { describe, expect, it } from "vitest";
import { hashExerciseKey } from "@/core/cloud-sync";
import { FOLIO_DATA_VERSION } from "@/core/folio-data";
import { gunzipJson, gzipJson, validateSavedStudy } from "../gzip";
import {
  bumpLocalExEpoch,
  clearLocalCloudAndProgress,
  readLocalPrefs,
  readLocalStudyEx,
  readLocalWorkbookBand,
  scopeForLocalKey,
  writeLocalPrefs,
  writeLocalStudyEx,
  writeLocalWorkbookBand,
} from "../local-store";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    key: (i: number) => [...map.keys()][i] ?? null,
    removeItem: (k: string) => {
      map.delete(k);
    },
    setItem: (k: string, v: string) => {
      map.set(k, String(v));
    },
  };
}

describe("gzipJson & gunzipJson", () => {
  it("round-trips JSON with a valid 64-char sha256 hex digest", async () => {
    const payload = { version: FOLIO_DATA_VERSION, hello: "cerno", arr: [1, 2, 3] };
    const { bytes, sha256 } = await gzipJson(payload);
    expect(bytes.byteLength).toBeGreaterThan(0);
    expect(sha256).toMatch(/^[0-9a-f]{64}$/);
    const back = await gunzipJson<typeof payload>(bytes);
    expect(back).toEqual(payload);
  });

  it("rejects payloads exceeding the uncompressed size limit", async () => {
    const big = { text: "a".repeat(50_000) };
    const { bytes } = await gzipJson(big);
    await expect(gunzipJson(bytes, 1024)).rejects.toThrow(/maximum allowed uncompressed size/i);
  });

  it("validates SavedStudy shape strictly", () => {
    expect(validateSavedStudy(null)).toBeUndefined();
    expect(validateSavedStudy({ version: 999 })).toBeUndefined();
    const ok = validateSavedStudy({
      version: FOLIO_DATA_VERSION,
      data: {
        meta: { builtAt: 1700000000000 },
        player: { name: "pablo" },
        sample: { games: 10 },
        games: [],
        errors: [],
      },
      elo: { meta: {}, positions: {} },
    });
    expect(ok).toBeDefined();
  });
});

describe("local-store serialization", () => {
  it("distinguishes completed workbook reviews (\"null\") from absent reviews", () => {
    const s = memoryStorage();
    s.setItem("cernod.wb.1200-1400.p1", JSON.stringify("wrong"));
    s.setItem("cernod.wb.mv.1200-1400.p1", JSON.stringify("Nf3"));
    s.setItem("cernod.wb.rev.1200-1400.p1", "null"); // cleared after REVIEW_DONE hits
    s.setItem("cernod.wb.rev.1200-1400.p2", JSON.stringify({ due: 123456, ok: 1 }));
    s.setItem("cernod.wb.mastered.1200-1400.attack.1", JSON.stringify(true));

    const doc = readLocalWorkbookBand(s, "1200-1400");
    expect(doc.first).toEqual({ p1: ["wrong", "Nf3"] });
    expect(doc.review).toEqual({ p1: "done", p2: { due: 123456, ok: 1 } });
    expect(doc.mastered).toEqual(["attack:1"]);

    const s2 = memoryStorage();
    writeLocalWorkbookBand(s2, "1200-1400", doc);
    expect(s2.getItem("cernod.wb.rev.1200-1400.p1")).toBe("null");
    expect(readLocalWorkbookBand(s2, "1200-1400")).toEqual(doc);
  });

  it("hydrates hashed study exercise keys back to local cernod.ex.* and honors reset epochs", () => {
    const s = memoryStorage();
    s.setItem("cernod.ex.chesscom:99#12", JSON.stringify("solved"));
    const doc = readLocalStudyEx(s);
    const h = hashExerciseKey("chesscom:99#12");
    expect(doc.items[h]).toBe(2);

    const s2 = memoryStorage();
    writeLocalStudyEx(s2, doc, ["chesscom:99#12"]);
    expect(s2.getItem("cernod.ex.chesscom:99#12")).toBe(JSON.stringify("solved"));

    const reset = bumpLocalExEpoch(s2);
    expect(reset.epoch).toBe(1);
    expect(reset.items).toEqual({});
    expect(s2.getItem("cernod.ex.chesscom:99#12")).toBeNull();
  });

  it("maps localStorage keys to sync scopes and ignores ephemeral/device-only keys", () => {
    expect(scopeForLocalKey("theme")).toBe("prefs");
    expect(scopeForLocalKey("ex.g1#10")).toBe("ex");
    expect(scopeForLocalKey("wb.1200-1400.p1")).toBe("wb:1200-1400");
    expect(scopeForLocalKey("wb.rev.800-1000.p2")).toBe("wb:800-1000");
    expect(scopeForLocalKey("wb.mastered.600-800.attack.1")).toBe("wb:600-800");
    expect(scopeForLocalKey("wb.pass.600-800.attack.1")).toBeNull();
    expect(scopeForLocalKey("wb.revSnap.600-800")).toBeNull();
  });

  it("preserves device-local lastInput.load when applying cloud prefs and cleans up on clear", () => {
    const s = memoryStorage();
    s.setItem("cernod.lastInput", JSON.stringify({ src: "chesscom", user: "old", n: 50, tc: { blitz: true }, load: "full" }));
    writeLocalPrefs(s, {
      v: 1,
      lang: "es",
      chesscomUser: "pablo",
      lastInput: { src: "chesscom", user: "pablo", n: 100, tc: { blitz: true } },
    });
    expect(JSON.parse(s.getItem("cernod.lastInput")!).load).toBe("full");
    expect(readLocalPrefs(s).chesscomUser).toBe("pablo");

    clearLocalCloudAndProgress(s, false);
    expect(s.getItem("cernod.lang")).toBe(JSON.stringify("es"));
    expect(s.getItem("cernod.lastInput")).toBeNull();
  });
});
