// Local-first cloud synchronization controller backed by Supabase Auth, Postgres, and Storage.
import { IdbCache } from "@/core/browser";
import {
  canWriteDoc,
  extractStudyExerciseKeys,
  extractStudySummary,
  hashExerciseKey,
  isSyncScope,
  MAX_STUDY_BLOB_BYTES,
  mergePrefs,
  mergeStudyExercises,
  mergeWorkbookBand,
  sameJson,
  studyPlayerOf,
  studySourceOf,
  WORKBOOK_BANDS,
  type PrefsDoc,
  type StudyExDoc,
  type StudySummary,
  type SyncScope,
  type WorkbookBand,
  type WorkbookBandDoc,
} from "@/core/cloud-sync";
import { FOLIO_DATA_VERSION } from "@/core/folio-data";
import type { SavedStudy } from "@/folio/host";
import { getSupabaseClient, isCloudConfigured } from "./client";
import { gunzipJson, gzipJson, toArrayBuffer, validateSavedStudy } from "./gzip";
import {
  bumpLocalExEpoch,
  clearLocalCloudAndProgress,
  hasLocalProgress,
  localWorkbookBandsWithData,
  readCloudMeta,
  readLocalPrefs,
  readLocalStudyEx,
  readLocalWorkbookBand,
  readSavedHandles,
  scopeForLocalKey,
  writeCloudMeta,
  writeLocalPrefs,
  writeLocalStudyEx,
  writeLocalWorkbookBand,
  writeSavedHandles,
} from "./local-store";

export type CloudStatus =
  | "disabled"
  | "loading"
  | "signed_out"
  | "needs_choice"
  | "syncing"
  | "synced"
  | "offline"
  | "error";

export interface CloudStudyRow {
  built_at: string;
  source: "chesscom" | "lichess" | "pgn";
  player: string;
  folio_version: number;
  summary: StudySummary;
  blob_slot: number | null;
}

export interface CloudState {
  enabled: boolean;
  status: CloudStatus;
  user?: { id: string; email?: string; provider?: string };
  handles: { chesscom?: string; lichess?: string };
  studies: CloudStudyRow[];
  lastSyncedAt?: number;
  error?: string;
  conflict?: boolean;
}

interface SyncDocRow {
  scope: string;
  rev: number;
  data: Record<string, unknown>;
}

export interface CloudDeps {
  readStudy: () => Promise<SavedStudy | undefined>;
  writeStudy: (study: SavedStudy) => Promise<void>;
  clearDeviceData: () => Promise<void>;
  onPrefsApplied?: (prefs: PrefsDoc) => void;
  onStudyDownloaded?: (study: SavedStudy) => void;
}

const DEBOUNCE_MS = 6000;
const COOLDOWN_RETRY_MS = 2200;

function getLocalStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

const isOffline = () => navigator.onLine === false;
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

function isRateLimitError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === "PT429" || String(err.message ?? "").includes("sync_too_fast");
}

function isDuplicateError(err: { code?: string } | null | undefined): boolean {
  return err?.code === "23505";
}

function formatError(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (e && typeof e === "object" && "message" in e) return String((e as { message: unknown }).message);
  return String(e);
}

export function createCloudController(deps: CloudDeps) {
  const listeners = new Set<() => void>();
  const enabled = isCloudConfigured();
  const storage = getLocalStorage();
  const initialHandles = storage ? readSavedHandles(storage) : {};

  const state: CloudState = {
    enabled,
    status: enabled ? "loading" : "disabled",
    handles: {
      chesscom: initialHandles.chesscom ?? undefined,
      lichess: initialHandles.lichess ?? undefined,
    },
    studies: [],
  };

  let dirtyScopes = new Set<SyncScope>();
  let debounceTimer: ReturnType<typeof setTimeout> | undefined;
  let syncingPromise: Promise<void> | undefined;
  let initialized = false;
  let handledUid: string | null = null;

  const emit = () => {
    listeners.forEach((fn) => {
      try {
        fn();
      } catch {
        // Listener errors must never break sync.
      }
    });
  };

  const refreshHandlesFromStorage = () => {
    const s = getLocalStorage();
    if (!s) return;
    const h = readSavedHandles(s);
    state.handles = {
      chesscom: h.chesscom ?? undefined,
      lichess: h.lichess ?? undefined,
    };
  };

  async function init(): Promise<void> {
    if (initialized || !enabled) return;
    initialized = true;
    const sb = getSupabaseClient();
    if (!sb) {
      state.status = "disabled";
      emit();
      return;
    }

    sb.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        state.user = {
          id: session.user.id,
          email: session.user.email ?? undefined,
          provider: String(session.user.app_metadata?.provider ?? "email"),
        };
        if (event === "SIGNED_IN" || event === "INITIAL_SESSION") {
          if (handledUid !== session.user.id) {
            handledUid = session.user.id;
            void handleSignedIn(session.user.id);
          }
        }
      } else {
        handledUid = null;
        state.user = undefined;
        state.studies = [];
        state.conflict = undefined;
        state.status = "signed_out";
        state.error = undefined;
        emit();
      }
    });

    // Clean PKCE `?code=...` from URL after Supabase processes it (keeps hash route clean).
    const { data, error } = await sb.auth.getSession();
    if (error) {
      state.status = "error";
      state.error = error.message;
      emit();
      return;
    }
    if (window.location.search.includes("code=")) {
      const cleanUrl = window.location.pathname + window.location.hash;
      window.history.replaceState({}, "", cleanUrl);
    }

    if (data.session?.user) {
      state.user = {
        id: data.session.user.id,
        email: data.session.user.email ?? undefined,
        provider: String(data.session.user.app_metadata?.provider ?? "email"),
      };
      if (handledUid !== data.session.user.id) {
        handledUid = data.session.user.id;
        await handleSignedIn(data.session.user.id);
      }
    } else {
      state.status = "signed_out";
      emit();
    }

    window.addEventListener("online", () => {
      if (state.user && (state.status === "offline" || dirtyScopes.size > 0)) {
        void syncNow();
      }
    });
    window.addEventListener("offline", () => {
      if (state.user) {
        state.status = "offline";
        emit();
      }
    });
    window.addEventListener("pagehide", () => {
      if (state.user && dirtyScopes.size > 0) {
        void syncNow();
      }
    });
  }

  async function handleSignedIn(uid: string): Promise<void> {
    const s = getLocalStorage();
    if (!s) {
      await syncNow();
      return;
    }
    const meta = readCloudMeta(s);
    const localStudy = await deps.readStudy();

    // Different account already owns the data in this browser -> ask before merging.
    if (meta.ownerUid && meta.ownerUid !== uid && (localStudy || hasLocalProgress(s))) {
      state.status = "needs_choice";
      state.conflict = true;
      emit();
      return;
    }

    // Anonymous local data or same account -> claim ownership and sync cleanly.
    if (meta.ownerUid !== uid) {
      meta.ownerUid = uid;
      writeCloudMeta(s, meta);
    }
    state.conflict = undefined;
    state.status = "loading";
    await syncNow();
  }

  async function resolveConflict(choice: "merge" | "use_cloud"): Promise<void> {
    if (!state.user) return;
    const s = getLocalStorage();
    if (choice === "use_cloud") {
      if (s) clearLocalCloudAndProgress(s);
      const cache = await IdbCache.open();
      try {
        await cache?.setMeta("folio", undefined);
      } finally {
        void cache?.close();
      }
    }
    if (s) {
      const meta = readCloudMeta(s);
      meta.ownerUid = state.user.id;
      // The last upload went to the previous account.
      meta.lastStudyBuiltAt = undefined;
      writeCloudMeta(s, meta);
    }
    state.conflict = undefined;
    state.status = "loading";
    await syncNow();
  }

  const listStudies = () =>
    getSupabaseClient()!
      .from("studies")
      .select("built_at, source, player, folio_version, summary, blob_slot")
      .order("built_at", { ascending: false })
      .limit(30);

  async function fetchDoc(scope: SyncScope): Promise<SyncDocRow | undefined> {
    const { data } = await getSupabaseClient()!.from("sync_docs").select("scope, rev, data").eq("scope", scope).maybeSingle();
    return (data as SyncDocRow | null) ?? undefined;
  }

  async function pushDocWithRetry(
    scope: SyncScope,
    initialRemote: SyncDocRow | undefined,
    computeMerged: (remoteData: Record<string, unknown> | null) => Record<string, unknown>,
  ): Promise<Record<string, unknown> | null> {
    const sb = getSupabaseClient();
    if (!sb) return null;

    let remote = initialRemote;
    for (let attempt = 0; attempt < 4; attempt++) {
      if (remote && !canWriteDoc(remote.data)) {
        // Cloud schema is newer than this browser tab: read-only guard.
        return null;
      }
      const merged = computeMerged(remote ? remote.data : null);

      // Avoid pointless writes if remote already matches merged.
      if (remote && sameJson(remote.data, merged)) {
        return merged;
      }

      if (!remote) {
        const { data, error } = await sb
          .from("sync_docs")
          .insert({ scope, data: merged })
          .select("rev")
          .single();
        if (!error && data) {
          return merged;
        }
        if (isDuplicateError(error)) {
          remote = await fetchDoc(scope);
          continue;
        }
        throw error;
      } else {
        const { data, error } = await sb
          .from("sync_docs")
          .update({ data: merged })
          .eq("scope", scope)
          .eq("rev", remote.rev)
          .select("rev");
        if (error) {
          if (isRateLimitError(error) && attempt < 3) {
            await delay(COOLDOWN_RETRY_MS);
            continue;
          }
          throw error;
        }
        if (data && data.length > 0) {
          return merged;
        }
        // Empty result = optimistic concurrency conflict: another device bumped `rev`.
        remote = await fetchDoc(scope);
      }
    }
    return null;
  }

  async function uploadStudy(study: SavedStudy): Promise<void> {
    const sb = getSupabaseClient();
    const s = getLocalStorage();
    if (!sb || !state.user) return;
    const uid = state.user.id;
    const builtAtMs = study.data.meta.builtAt;
    const builtAtIso = new Date(builtAtMs).toISOString();

    const { bytes, sha256 } = await gzipJson(study);
    const fitsBlob = bytes.byteLength <= MAX_STUDY_BLOB_BYTES;
    const summary = extractStudySummary(study.data);

    const row = {
      built_at: builtAtIso,
      source: studySourceOf(study.data),
      player: studyPlayerOf(study.data),
      folio_version: study.version,
      summary,
      blob_slot: fitsBlob ? 0 : null,
      blob_bytes: fitsBlob ? bytes.byteLength : null,
      blob_sha256: fitsBlob ? sha256 : null,
    };

    const { error: rowErr } = await sb
      .from("studies")
      .upsert(row, { onConflict: "user_id,built_at", ignoreDuplicates: true });
    if (rowErr) throw rowErr;

    if (fitsBlob) {
      const { error: upErr } = await sb.storage
        .from("studies")
        .upload(`${uid}/0.json.gz`, toArrayBuffer(bytes), {
          upsert: true,
          contentType: "application/gzip",
          cacheControl: "0",
        });
      if (upErr) throw upErr;
      if (s) {
        const meta = readCloudMeta(s);
        meta.lastStudyBuiltAt = builtAtMs;
        writeCloudMeta(s, meta);
      }
    }
  }

  async function downloadActiveStudy(row: CloudStudyRow): Promise<SavedStudy | undefined> {
    const sb = getSupabaseClient();
    const s = getLocalStorage();
    if (!sb || !state.user || row.blob_slot === null) return undefined;
    if (row.folio_version !== FOLIO_DATA_VERSION) return undefined;

    const { data, error } = await sb.storage
      .from("studies")
      .download(`${state.user.id}/${row.blob_slot}.json.gz`);
    if (error || !data) return undefined;

    const bytes = new Uint8Array(await data.arrayBuffer());
    const parsed = validateSavedStudy(await gunzipJson(bytes));
    if (!parsed) return undefined;

    // Consistency check: downloaded blob must match the row's built_at (within 1s for ISO rounding).
    const expectedMs = Date.parse(row.built_at);
    if (Math.abs(parsed.data.meta.builtAt - expectedMs) > 1000) return undefined;

    await deps.writeStudy(parsed);
    if (s) {
      const meta = readCloudMeta(s);
      meta.lastStudyBuiltAt = parsed.data.meta.builtAt;
      writeCloudMeta(s, meta);
    }
    return parsed;
  }

  async function runSync(): Promise<void> {
    const sb = getSupabaseClient();
    const s = getLocalStorage();
    if (!sb || !s || !state.user || state.status === "needs_choice") return;
    if (isOffline()) {
      state.status = "offline";
      emit();
      return;
    }

    state.status = "syncing";
    state.error = undefined;
    emit();

    const meta = readCloudMeta(s);
    const pending = new Set(dirtyScopes);
    dirtyScopes = new Set();

    try {
      // 1. Fetch remote docs and studies in parallel.
      const [docsRes, studiesRes] = await Promise.all([
        sb.from("sync_docs").select("scope, rev, data"),
        listStudies(),
      ]);

      if (docsRes.error) throw docsRes.error;
      if (studiesRes.error) throw studiesRes.error;

      const remoteDocs = new Map<SyncScope, SyncDocRow>();
      for (const row of (docsRes.data ?? []) as SyncDocRow[]) {
        if (isSyncScope(row.scope)) remoteDocs.set(row.scope, row);
      }
      const remoteStudies = (studiesRes.data ?? []) as CloudStudyRow[];
      state.studies = remoteStudies;

      // 2. Sync active study blob first (so we know the active exercise keys for `ex` hydration).
      let activeStudy = await deps.readStudy();
      const latestRemoteBlob = remoteStudies.find((r) => r.blob_slot === 0);
      const localBuiltAt = activeStudy?.data.meta.builtAt ?? 0;
      const remoteBuiltAt = latestRemoteBlob ? Date.parse(latestRemoteBlob.built_at) : 0;

      if (latestRemoteBlob && (!activeStudy || remoteBuiltAt > localBuiltAt)) {
        const downloaded = await downloadActiveStudy(latestRemoteBlob);
        if (downloaded) {
          activeStudy = downloaded;
          deps.onStudyDownloaded?.(downloaded);
        }
      } else if (
        activeStudy &&
        localBuiltAt >= remoteBuiltAt &&
        meta.lastStudyBuiltAt !== localBuiltAt
      ) {
        // The row goes in before its file, so a row of this same study does not prove that the file arrived.
        await uploadStudy(activeStudy);
        // Refresh study list so UI shows the newly saved study immediately.
        const refreshed = await listStudies();
        if (!refreshed.error && refreshed.data) {
          state.studies = refreshed.data as CloudStudyRow[];
        }
      }

      const activeRawKeys = extractStudyExerciseKeys(activeStudy?.data);
      const activeHashedKeys = new Set(activeRawKeys.map(hashExerciseKey));

      // Each scope is its own row with its own `rev` and cooldown, so all of them are pushed at once (9 at most).
      // One that fails does not stop the others, and only it stays dirty.
      const uid = state.user.id;
      const pushes: Promise<void>[] = [];
      const errors: unknown[] = [];
      const syncDoc = <T extends object>(scope: SyncScope, merge: (remote: T | null) => T, apply: (merged: T) => void) => {
        const push = async () => {
          try {
            const merged = await pushDocWithRetry(
              scope,
              remoteDocs.get(scope),
              (r) => merge(r as T | null) as Record<string, unknown>,
            );
            if (merged) {
              apply(merged as T);
              pending.delete(scope);
            }
          } catch (e) {
            pending.add(scope);
            errors.push(e);
          }
        };
        pushes.push(push());
      };

      // 3. Merge & push `prefs`.
      const localPrefs = readLocalPrefs(s);
      syncDoc<PrefsDoc>("prefs", (r) => mergePrefs(meta.basePrefs, localPrefs, r), (finalPrefs) => {
        writeLocalPrefs(s, finalPrefs);
        meta.basePrefs = finalPrefs;
        refreshHandlesFromStorage();
        deps.onPrefsApplied?.(finalPrefs);
      });

      // 4. Merge & push study exercises (`ex`).
      const localEx = readLocalStudyEx(s);
      if (Object.keys(localEx.items).length > 0 || localEx.epoch > 0 || remoteDocs.has("ex") || pending.has("ex")) {
        syncDoc<StudyExDoc>("ex", (r) => mergeStudyExercises(localEx, r, activeHashedKeys), (ex) =>
          writeLocalStudyEx(s, ex, activeRawKeys));
      }

      // 5. Merge & push workbook bands (`wb:<band>`) that exist locally or remotely.
      const bandsToSync = new Set<WorkbookBand>(localWorkbookBandsWithData(s));
      for (const scope of remoteDocs.keys()) {
        if (scope.startsWith("wb:")) bandsToSync.add(scope.slice(3) as WorkbookBand);
      }
      for (const scope of pending) {
        if (scope.startsWith("wb:")) bandsToSync.add(scope.slice(3) as WorkbookBand);
      }
      for (const band of WORKBOOK_BANDS) {
        if (!bandsToSync.has(band)) continue;
        const localBand = readLocalWorkbookBand(s, band);
        syncDoc<WorkbookBandDoc>(`wb:${band}`, (r) => mergeWorkbookBand(localBand, r), (wb) =>
          writeLocalWorkbookBand(s, band, wb));
      }

      await Promise.all(pushes);
      if (errors.length > 0) {
        // Preferences that did arrive are the base of the next merge, unless the user signed out meanwhile.
        if (state.user?.id === uid) writeCloudMeta(s, { ...readCloudMeta(s), basePrefs: meta.basePrefs });
        throw errors[0];
      }

      // `exEpoch` and the last study were stored during this sync: the copy read at its start would undo them.
      writeCloudMeta(s, {
        ...readCloudMeta(s),
        ownerUid: state.user.id,
        basePrefs: meta.basePrefs,
      });
      state.lastSyncedAt = Date.now();
      state.status = "synced";
      state.error = undefined;
    } catch (e) {
      // Restore dirty scopes so the next sync retries cleanly.
      for (const sc of pending) dirtyScopes.add(sc);
      state.status = isOffline() ? "offline" : "error";
      state.error = formatError(e);
    }
    emit();
  }

  function syncNow(): Promise<void> {
    if (!state.user || !enabled) return Promise.resolve();
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = undefined;
    }
    if (!syncingPromise) {
      syncingPromise = runSync().finally(() => {
        syncingPromise = undefined;
      });
    }
    return syncingPromise;
  }

  function scheduleSync(scope?: SyncScope): void {
    if (!state.user || !enabled || state.status === "needs_choice") return;
    if (scope) dirtyScopes.add(scope);
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = undefined;
      void syncNow();
    }, DEBOUNCE_MS);
  }

  return {
    state,
    init,
    onChange(fn: () => void) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    async signInWithGoogle(): Promise<void> {
      const sb = getSupabaseClient();
      if (!sb) throw new Error("Cloud sync is not configured");
      const redirectTo = window.location.origin + window.location.pathname;
      const { error } = await sb.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo },
      });
      if (error) throw error;
    },
    async sendEmailOtp(email: string): Promise<void> {
      const sb = getSupabaseClient();
      if (!sb) throw new Error("Cloud sync is not configured");
      const clean = email.trim();
      if (!clean) throw new Error("Email required");
      const emailRedirectTo =
        typeof window !== "undefined" ? window.location.origin + window.location.pathname : undefined;
      const { error } = await sb.auth.signInWithOtp({
        email: clean,
        options: { shouldCreateUser: true, emailRedirectTo },
      });
      if (error) throw error;
    },
    async verifyEmailOtp(email: string, token: string): Promise<void> {
      const sb = getSupabaseClient();
      if (!sb) throw new Error("Cloud sync is not configured");
      const { error } = await sb.auth.verifyOtp({
        email: email.trim(),
        token: token.replace(/\s+/g, ""),
        type: "email",
      });
      if (error) throw error;
    },
    resolveConflict,
    syncNow,
    notifyStoreWrite(keyWithoutPrefix: string): void {
      const scope = scopeForLocalKey(keyWithoutPrefix);
      if (scope) scheduleSync(scope);
    },
    notifyResetExercises(): void {
      const s = getLocalStorage();
      if (s) bumpLocalExEpoch(s);
      dirtyScopes.add("ex");
      if (state.user) void syncNow();
    },
    async notifyStudySaved(study: SavedStudy): Promise<void> {
      if (!state.user || !enabled || state.status === "needs_choice") return;
      try {
        await uploadStudy(study);
        await syncNow();
      } catch (e) {
        state.status = "error";
        state.error = formatError(e);
        emit();
      }
    },
    async saveHandles(handles: { chesscom?: string | null; lichess?: string | null }): Promise<void> {
      const s = getLocalStorage();
      if (!s) return;
      const next = {
        chesscom: handles.chesscom !== undefined ? (handles.chesscom?.trim() || null) : (readSavedHandles(s).chesscom ?? null),
        lichess: handles.lichess !== undefined ? (handles.lichess?.trim() || null) : (readSavedHandles(s).lichess ?? null),
      };
      writeSavedHandles(s, next);
      refreshHandlesFromStorage();
      emit();
      if (state.user) {
        dirtyScopes.add("prefs");
        await syncNow();
      }
    },
    async signOut(clearDevice = false): Promise<void> {
      const sb = getSupabaseClient();
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = undefined;
      }
      if (sb) {
        await sb.auth.signOut({ scope: "local" });
      }
      handledUid = null;
      state.user = undefined;
      state.studies = [];
      state.conflict = undefined;
      state.status = enabled ? "signed_out" : "disabled";
      state.error = undefined;
      emit();
      if (clearDevice) await deps.clearDeviceData();
    },
    async deleteAccount(): Promise<void> {
      const sb = getSupabaseClient();
      if (!sb || !state.user) throw new Error("Not signed in");
      const uid = state.user.id;
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = undefined;
      }

      // Step 1: Delete own studies rows -> RLS immediately blocks any new Storage uploads.
      const { error: delStudiesErr } = await sb.from("studies").delete().eq("user_id", uid);
      if (delStudiesErr) throw delStudiesErr;

      // Step 2: List and remove all Storage files under `<uid>/` via Storage API.
      const removeFolder = async () => {
        const { data: files, error: listErr } = await sb.storage.from("studies").list(uid, { limit: 100 });
        if (listErr) throw listErr;
        if (files && files.length > 0) {
          const paths = files.map((f) => `${uid}/${f.name}`);
          const { error: rmErr } = await sb.storage.from("studies").remove(paths);
          if (rmErr) throw rmErr;
        }
      };
      await removeFolder();

      // Step 3: Call delete_my_account() RPC (returns PT409 if any file still exists).
      let { error: rpcErr } = await sb.rpc("delete_my_account");
      if (rpcErr && (rpcErr.code === "PT409" || String(rpcErr.message).includes("storage_not_empty"))) {
        await removeFolder();
        ({ error: rpcErr } = await sb.rpc("delete_my_account"));
      }
      if (rpcErr) throw rpcErr;

      // Step 4: Sign out locally and wipe device data.
      await sb.auth.signOut({ scope: "local" });
      handledUid = null;
      state.user = undefined;
      state.studies = [];
      state.conflict = undefined;
      state.status = "signed_out";
      emit();
      await deps.clearDeviceData();
    },
  };
}

export type CloudController = ReturnType<typeof createCloudController>;
