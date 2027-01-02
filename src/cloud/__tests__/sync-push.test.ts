// How the sync controller pushes documents, against an in-memory `sync_docs` table that behaves like the real one:
// jsonb key order, `rev` on every update and one update per row every 2 seconds. No network.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hashExerciseKey, type StudyExDoc, type WorkbookBandDoc } from "@/core/cloud-sync";
import { readCloudMeta } from "../local-store";
import { createCloudController } from "../sync";

interface Row { scope: string; rev: number; data: Record<string, unknown>; updated: number }
type Op = "insert" | "update";
const cloud = vi.hoisted(() => ({
  docs: new Map<string, Row>(),
  writes: [] as string[],
  reads: 0,
  active: 0,
  peak: 0,
  /** Runs when a write reaches the server: may change the table, and "drop" or "lose reply" breaks the connection. */
  onWrite: undefined as ((op: Op, scope: string) => "drop" | "lose reply" | void) | undefined,
}));

/** Postgres orders jsonb object keys by length, then bytes. */
function jsonb<T>(v: T): T {
  if (Array.isArray(v)) return v.map(jsonb) as T;
  if (!v || typeof v !== "object") return v;
  return Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.length - b.length || (a < b ? -1 : 1)).map(([k, x]) => [k, jsonb(x)])) as T;
}
const stored = (data: object) => jsonb(JSON.parse(JSON.stringify(data)) as Record<string, unknown>);

vi.mock("../client", () => {
  const lost = { data: null, error: { message: "TypeError: Failed to fetch" } };
  const write = async (op: Op, scope: string, run: () => { data: unknown; error: unknown }) => {
    cloud.writes.push(`${op} ${scope}`);
    cloud.peak = Math.max(cloud.peak, ++cloud.active);
    await new Promise((r) => setTimeout(r, 20));
    cloud.active--;
    const fault = cloud.onWrite?.(op, scope);
    if (fault === "drop") return lost;
    const reply = run();
    return fault === "lose reply" ? lost : reply;
  };
  const read = (scope?: string) => {
    cloud.reads++;
    const rows = [...cloud.docs.values()].filter((r) => !scope || r.scope === scope);
    return structuredClone(rows.map(({ scope, rev, data }) => ({ scope, rev, data })));
  };
  const docs = {
    select: () => ({
      then: (ok: (v: unknown) => void) => ok({ data: read(), error: null }),
      eq: (_: string, scope: string) => ({ maybeSingle: async () => ({ data: read(scope)[0] ?? null, error: null }) }),
    }),
    insert: ({ scope, data }: Row) => ({ select: () => ({ single: () => write("insert", scope, () => {
      if (cloud.docs.has(scope)) return { data: null, error: { code: "23505", message: "duplicate key" } };
      cloud.docs.set(scope, { scope, rev: 1, data: stored(data), updated: Date.now() });
      return { data: { rev: 1 }, error: null };
    }) }) }),
    update: ({ data }: Row) => ({ eq: (_: string, scope: string) => ({ eq: (_: string, rev: number) => ({ select: () => write("update", scope, () => {
      const row = cloud.docs.get(scope);
      if (!row || row.rev !== rev) return { data: [], error: null };
      if (row.updated > Date.now() - 2000) return { data: null, error: { code: "PT429", message: "sync_too_fast" } };
      Object.assign(row, { rev: rev + 1, data: stored(data), updated: Date.now() });
      return { data: [{ rev: rev + 1 }], error: null };
    }) }) }) }),
  };
  const studies = { select: () => ({ order: () => ({ limit: async () => ({ data: [], error: null }) }) }) };
  const client = {
    from: (table: string) => (table === "studies" ? studies : docs),
    auth: {
      onAuthStateChange() {},
      getSession: async () => ({ data: { session: { user: { id: "u", app_metadata: {} } } }, error: null }),
    },
  };
  return { isCloudConfigured: () => true, getSupabaseClient: () => client };
});

function storage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (k) => void map.delete(k),
    setItem: (k, v) => void map.set(k, v),
  };
}

const BANDS = ["600-800", "800-1000", "1000-1200", "1200-1400", "1400-1600", "1600-1800", "1800-2000"];
const SCOPES = ["prefs", "ex", ...BANDS.map((b) => `wb:${b}`)];

/** A signed-in browser with data in every scope. */
function device(answers = 3) {
  const local = storage();
  local.setItem("cernod.theme", '"dark"');
  local.setItem("cernod.lastInput", '{"src":"lichess","user":"alice","n":100,"tc":{"rapid":true,"blitz":true}}');
  local.setItem("cerno.cloud.handles", '{"chesscom":null,"lichess":"alice"}');
  for (let i = 0; i < answers; i++) local.setItem(`cernod.ex.g${i}#3`, i % 3 ? '"solved"' : '"revealed"');
  for (const b of BANDS) {
    local.setItem(`cernod.wb.${b}.long-id-1`, '"right"');
    local.setItem(`cernod.wb.mv.${b}.long-id-1`, '"Nf3"');
    local.setItem(`cernod.wb.${b}.id2`, '"wrong"');
    local.setItem(`cernod.wb.rev.${b}.id2`, '{"ok":1,"due":1800000000000}');
  }
  const controller = createCloudController({ readStudy: async () => undefined, writeStudy: async () => {}, clearDeviceData: async () => {} });
  const run = async (start: () => Promise<void>) => {
    vi.stubGlobal("window", { localStorage: local, location: { search: "" }, addEventListener() {} });
    Object.assign(cloud, { writes: [], reads: 0, peak: 0 });
    const done = start();
    await vi.runAllTimersAsync();
    await done;
  };
  return {
    local,
    state: controller.state,
    meta: () => readCloudMeta(local),
    visit: () => run(controller.init),
    sync: () => run(controller.syncNow),
    solve: (key: string) => local.setItem(`cernod.ex.${key}`, '"solved"'),
    answer: (band: string, id: string) => local.setItem(`cernod.wb.${band}.${id}`, '"right"'),
  };
}
const items = () => (cloud.docs.get("ex")!.data as unknown as StudyExDoc).items;
const first = (band: string) => (cloud.docs.get(`wb:${band}`)!.data as unknown as WorkbookBandDoc).first;
const cooldown = () => vi.advanceTimersByTime(3000);

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(cloud, { docs: new Map(), onWrite: undefined });
});
afterEach(() => {
  expect(cloud.active).toBe(0);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("what a sync writes", () => {
  it("writes nothing when nothing changed, also with thousands of answers", async () => {
    const a = device(2500);
    await a.visit();
    expect(a.state.status).toBe("synced");
    expect(cloud.writes.sort()).toEqual(SCOPES.map((s) => `insert ${s}`).sort());
    expect(Object.keys(items())).toHaveLength(2500);

    await a.sync();
    expect(a.state.status).toBe("synced");
    expect(cloud.writes).toEqual([]);
    expect(cloud.reads).toBe(1);
  });

  it("writes only the document that changed", async () => {
    const a = device();
    await a.visit();
    cooldown();
    a.solve("new#1");
    await a.sync();
    expect(cloud.writes).toEqual(["update ex"]);
    expect(items()[hashExerciseKey("new#1")]).toBe(2);
  });

  it("pushes the documents at the same time", async () => {
    await device().visit();
    expect(cloud.peak).toBe(SCOPES.length);
  });

  it("waits for the cooldown of one document without holding back the others", async () => {
    const a = device();
    await a.visit();
    a.solve("new#1"); // within 2 seconds of the insert
    cloud.docs.get("wb:600-800")!.updated = 0;
    a.answer("600-800", "new");
    await a.sync();
    expect(a.state.status).toBe("synced");
    expect(cloud.writes).toEqual(["update ex", "update wb:600-800", "update ex"]);
    expect(items()[hashExerciseKey("new#1")]).toBe(2);
  });
});

describe("a connection that drops halfway through the pushes", () => {
  it("keeps what arrived and sends only the rest next time", async () => {
    const a = device();
    await a.visit();
    cooldown();
    a.local.setItem("cernod.theme", '"light"');
    a.solve("new#1");
    for (const b of BANDS) a.answer(b, "new");
    let arrived = 0;
    cloud.onWrite = () => (++arrived > 4 ? "drop" : undefined);
    await a.sync();
    expect(a.state.status).toBe("error");
    expect(a.state.error).toContain("Failed to fetch");
    const saved = SCOPES.filter((s) => cloud.docs.get(s)!.rev === 2);
    expect(saved).toHaveLength(4);
    expect(saved).toContain("prefs");
    expect(a.meta().basePrefs?.theme).toBe("light");

    cloud.onWrite = undefined;
    await a.sync(); // inside the cooldown of the four that arrived
    expect(a.state.status).toBe("synced");
    expect(cloud.writes.sort()).toEqual(SCOPES.filter((s) => !saved.includes(s)).map((s) => `update ${s}`).sort());
    expect(items()[hashExerciseKey("new#1")]).toBe(2);
    for (const b of BANDS) expect(first(b).new).toEqual(["right"]);
  });

  it("does not repeat a write that arrived but whose reply was lost", async () => {
    const a = device();
    await a.visit();
    cooldown();
    a.solve("new#1");
    cloud.onWrite = () => "lose reply";
    await a.sync();
    expect(a.state.status).toBe("error");
    expect(cloud.docs.get("ex")!.rev).toBe(2);

    cloud.onWrite = undefined;
    await a.sync();
    expect(a.state.status).toBe("synced");
    expect(cloud.writes).toEqual([]);
  });

  it("does not let one rejected document block the others", async () => {
    const a = device();
    cloud.onWrite = (_, scope) => (scope === "ex" ? "drop" : undefined);
    await a.visit();
    expect(a.state.status).toBe("error");
    expect([...cloud.docs.keys()].sort()).toEqual(SCOPES.filter((s) => s !== "ex").sort());
  });

  it("writes nothing to this browser after the user signed out", async () => {
    const a = device();
    cloud.onWrite = () => {
      a.state.user = undefined;
      a.local.removeItem("cerno.cloud.meta");
      return "drop";
    };
    await a.visit();
    expect(a.local.getItem("cerno.cloud.meta")).toBeNull();
  });
});

it("makes no request while offline", async () => {
  const a = device();
  await a.visit();
  a.solve("new#1");
  vi.stubGlobal("navigator", { onLine: false });
  await a.sync();
  expect(a.state.status).toBe("offline");
  expect([cloud.reads, cloud.writes.length]).toEqual([0, 0]);
  vi.stubGlobal("navigator", { onLine: true });
  await a.sync();
  expect(items()[hashExerciseKey("new#1")]).toBe(2);
});

it("merges with another device that writes several documents in the middle of the pushes", async () => {
  const a = device();
  await a.visit();
  cooldown();
  a.solve("mine#1");
  a.answer("600-800", "mine");
  a.answer("800-1000", "mine");
  const other = new Set(["ex", "wb:600-800"]);
  cloud.onWrite = (_, scope) => {
    if (!other.delete(scope)) return;
    const row = cloud.docs.get(scope)!;
    const data = structuredClone(row.data) as unknown as StudyExDoc & WorkbookBandDoc;
    if (scope === "ex") data.items[hashExerciseKey("theirs#1")] = 2;
    else data.first.theirs = ["wrong"];
    Object.assign(row, { rev: row.rev + 1, data: stored(data) });
  };
  await a.sync();
  expect(a.state.status).toBe("synced");
  expect(other.size).toBe(0);
  expect(items()).toMatchObject({ [hashExerciseKey("mine#1")]: 2, [hashExerciseKey("theirs#1")]: 2 });
  expect(first("600-800")).toMatchObject({ mine: ["right"], theirs: ["wrong"] });
  expect(first("800-1000").mine).toEqual(["right"]);
  expect(a.local.getItem("cernod.wb.600-800.theirs")).toBe('"wrong"');
  expect(["ex", "wb:600-800", "wb:800-1000", "prefs"].map((s) => cloud.docs.get(s)!.rev)).toEqual([3, 3, 2, 1]);
});
