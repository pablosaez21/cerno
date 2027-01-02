// The sync controller against an in-memory Supabase: two tables and a bucket, with the queries it makes. No network.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SavedStudy } from "@/folio/host";
import { createCloudController } from "../sync";

type Row = Record<string, unknown>;
const cloud = vi.hoisted(() => ({ uid: "", docs: [] as Row[], studies: [] as Row[], files: new Map<string, ArrayBuffer>(), failUpload: false }));

vi.mock("../client", () => {
  const ok = (data: unknown) => Promise.resolve({ data, error: null });
  const copy = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
  const mine = (rows: Row[]) => rows.filter((r) => r.uid === cloud.uid);
  const docs = {
    select: () => ok(copy(mine(cloud.docs))),
    insert: (row: Row) => ({ select: () => ({ single: () => { cloud.docs.push({ ...copy(row), uid: cloud.uid, rev: 1 }); return ok({ rev: 1 }); } }) }),
    update: (row: Row) => ({ eq: (_: string, scope: string) => ({ eq: (_: string, rev: number) => ({ select: () => {
      const old = mine(cloud.docs).find((r) => r.scope === scope && r.rev === rev);
      if (old) Object.assign(old, copy(row), { rev: rev + 1 });
      return ok(old ? [{ rev: rev + 1 }] : []);
    } }) }) }),
  };
  const studies = {
    select: () => ({ order: () => ({ limit: () => ok(copy(mine(cloud.studies).sort((a, b) => String(b.built_at).localeCompare(String(a.built_at))))) }) }),
    upsert: (row: Row) => {
      if (!mine(cloud.studies).some((r) => r.built_at === row.built_at)) cloud.studies.push({ ...copy(row), uid: cloud.uid });
      return ok(null);
    },
  };
  const client = {
    from: (table: string) => (table === "studies" ? studies : docs),
    storage: { from: () => ({
      upload: async (path: string, body: ArrayBuffer) => {
        if (cloud.failUpload) return { data: null, error: new TypeError("Failed to fetch") };
        cloud.files.set(path, body);
        return { data: {}, error: null };
      },
      download: async (path: string) => ({ data: cloud.files.has(path) ? new Blob([cloud.files.get(path)!]) : null, error: null }),
    }) },
    auth: {
      onAuthStateChange() {},
      getSession: () => ok({ session: { user: { id: cloud.uid, app_metadata: {} } } }),
      signOut: () => ok(null),
    },
  };
  return { supabaseConfig: () => null, isCloudConfigured: () => true, getSupabaseClient: () => client };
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

const study = (builtAt: number) => ({
  version: 2, elo: {},
  data: {
    meta: { builtAt, folioVersion: 2, contractVersion: 1 }, player: { name: "alice" }, sample: { games: 1 }, games: [], categories: {},
    errors: [1, 2].map((ply) => ({ gameId: "g", ply })), positions: {}, exercises: {},
  },
}) as unknown as SavedStudy;

/** One browser: its own localStorage and saved study. `visit` loads the page with that account signed in. */
function device(saved?: SavedStudy) {
  const local = storage();
  let controller: ReturnType<typeof createCloudController>;
  const enter = () => vi.stubGlobal("window", { localStorage: local, location: { search: "" }, addEventListener() {} });
  return {
    get study() { return saved; },
    get state() { return controller.state; },
    get controller() { return controller; },
    analyse: (next: SavedStudy) => { enter(); saved = next; return controller.notifyStudySaved(next); },
    solve: (ply: number) => local.setItem(`cernod.ex.g#${ply}`, '"solved"'),
    solved: () => [1, 2].filter((ply) => local.getItem(`cernod.ex.g#${ply}`) === '"solved"'),
    sync: () => { enter(); return controller.syncNow(); },
    async reset() { enter(); controller.notifyResetExercises(); await controller.syncNow(); },
    async visit(uid: string) {
      enter();
      cloud.uid = uid;
      controller = createCloudController({ readStudy: async () => saved, writeStudy: async (s) => { saved = s; }, clearDeviceData: async () => {} });
      await controller.init();
    },
  };
}
const exDoc = () => cloud.docs.find((r) => r.scope === "ex")!.data as { epoch: number; items: object };

beforeEach(() => Object.assign(cloud, { uid: "", docs: [], studies: [], files: new Map(), failUpload: false }));

describe("exercise progress after a reset", () => {
  it("survives on the other devices of the account, old and new", async () => {
    const phone = device(study(1000)), laptop = device(study(1000)), fresh = device(study(1000));
    await phone.visit("a");
    phone.solve(1);
    await phone.sync();
    await laptop.visit("a");
    expect(laptop.solved()).toEqual([1]);

    await phone.reset();
    await laptop.sync();
    expect(laptop.solved()).toEqual([]);

    laptop.solve(2);
    await laptop.sync();
    expect(laptop.solved()).toEqual([2]);
    expect(exDoc()).toMatchObject({ epoch: 1 });
    expect(Object.values(exDoc().items)).toEqual([2]);

    await fresh.visit("a");
    expect(fresh.solved()).toEqual([2]);
    fresh.solve(1);
    await fresh.sync();
    expect(fresh.solved()).toEqual([1, 2]);
    await phone.sync();
    expect(phone.solved()).toEqual([1, 2]);
  });
});

describe("study upload", () => {
  it("sends the file again after its upload failed, and only until it arrives", async () => {
    const phone = device(study(1000)), laptop = device();
    await phone.visit("a");
    cloud.failUpload = true;
    await phone.analyse(study(2000));
    expect(phone.state.status).toBe("error");
    await phone.sync();
    expect(phone.state.status).toBe("error");

    cloud.failUpload = false;
    await phone.visit("a"); // the page is loaded again
    expect(phone.state.status).toBe("synced");
    await laptop.visit("a");
    expect(laptop.study?.data.meta.builtAt).toBe(2000);

    cloud.files.clear();
    await phone.sync();
    await laptop.sync();
    expect(cloud.files.size).toBe(0);
  });

  it("reaches the new account after choosing to merge", async () => {
    const shared = device();
    await shared.visit("a");
    await shared.analyse(study(1000));
    await shared.controller.signOut();
    await shared.visit("b");
    expect(shared.state.status).toBe("needs_choice");
    await shared.controller.resolveConflict("merge");
    expect(shared.state.status).toBe("synced");
    expect([...cloud.files.keys()]).toEqual(["a/0.json.gz", "b/0.json.gz"]);
  });
});
