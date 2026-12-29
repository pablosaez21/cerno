// End-to-end verification script against local Supabase Docker stack (`npx supabase start`).
// Tests real Auth, PostgREST RLS, column-level GRANT anti-spoofing, PT429 cooldown,
// 30-row studies cap, Storage bucket RLS (upload/upsert/download/deny), and GDPR deletion.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { gzipJson, toArrayBuffer } from "../src/cloud/gzip";

function loadLocalStatus(): { API_URL: string; PUBLISHABLE_KEY: string; SECRET_KEY: string } {
  const out = execFileSync("npx", ["supabase", "status", "--output", "json"], { encoding: "utf8" });
  const parsed = JSON.parse(out) as Record<string, string>;
  return {
    API_URL: parsed.API_URL,
    PUBLISHABLE_KEY: parsed.PUBLISHABLE_KEY,
    SECRET_KEY: parsed.SECRET_KEY,
  };
}

const localStatus =
  process.env.SUPABASE_LOCAL_URL &&
  process.env.SUPABASE_LOCAL_PUBLISHABLE_KEY &&
  process.env.SUPABASE_LOCAL_SECRET_KEY
    ? {
        API_URL: process.env.SUPABASE_LOCAL_URL,
        PUBLISHABLE_KEY: process.env.SUPABASE_LOCAL_PUBLISHABLE_KEY,
        SECRET_KEY: process.env.SUPABASE_LOCAL_SECRET_KEY,
      }
    : loadLocalStatus();

const URL = localStatus.API_URL;
const PUBLISHABLE_KEY = localStatus.PUBLISHABLE_KEY;
const SERVICE_KEY = localStatus.SECRET_KEY;

const makeClient = (key = PUBLISHABLE_KEY) =>
  createClient(URL, key, { auth: { persistSession: false, autoRefreshToken: false } });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function createAuthedUser(
  admin: SupabaseClient,
  label: string,
): Promise<{ client: SupabaseClient; id: string; email: string }> {
  const email = `${label}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}@example.test`;
  const password = "TestPassword!2026#Cerno";
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  assert.ifError(createErr);
  assert.ok(created.user?.id);

  const client = makeClient();
  const { error: signErr } = await client.auth.signInWithPassword({ email, password });
  assert.ifError(signErr);
  return { client, id: created.user.id, email };
}

async function main() {
  const admin = makeClient(SERVICE_KEY);
  const anon = makeClient();

  console.log("1. Checking anon has zero access to tables and delete_my_account...");
  {
    const r1 = await anon.from("sync_docs").select("*");
    assert.ok(r1.error, "anon SELECT on sync_docs must fail");
    const r2 = await anon.from("studies").select("*");
    assert.ok(r2.error, "anon SELECT on studies must fail");
    const r3 = await anon.rpc("delete_my_account");
    assert.ok(r3.error, "anon RPC delete_my_account must fail");
  }

  const userA = await createAuthedUser(admin, "userA");
  const userB = await createAuthedUser(admin, "userB");
  console.log(`   Created User A (${userA.id}) and User B (${userB.id})`);

  try {
    console.log("2. Testing sync_docs insert, anti-spoofing, RLS isolation, PT429 cooldown, and rev...");
    {
      // Anti-spoofing: sending user_id or rev must fail due to column-level grants.
      const spoofUid = await userA.client
        .from("sync_docs")
        .insert({ user_id: userB.id, scope: "prefs", data: { v: 1 } } as never);
      assert.ok(spoofUid.error, "spoofing user_id must fail");

      const spoofRev = await userA.client
        .from("sync_docs")
        .insert({ scope: "prefs", rev: 99, data: { v: 1 } } as never);
      assert.ok(spoofRev.error, "spoofing rev must fail");

      // Invalid scope & oversized payload rejected by CHECK constraints.
      const badScope = await userA.client
        .from("sync_docs")
        .insert({ scope: "wb:9999-10000", data: { v: 1 } });
      assert.ok(badScope.error, "invalid scope must fail");

      const bigPrefs = await userA.client
        .from("sync_docs")
        .insert({ scope: "prefs", data: { v: 1, pad: "x".repeat(5000) } });
      assert.ok(bigPrefs.error, "oversized prefs (>4KB) must fail");

      // Valid insert by A.
      const ins = await userA.client
        .from("sync_docs")
        .insert({ scope: "prefs", data: { v: 1, lang: "es" } })
        .select("scope, rev, data")
        .single();
      assert.ifError(ins.error);
      assert.equal(ins.data.rev, 1);

      // Immediate update must hit PT429 cooldown.
      const fast = await userA.client
        .from("sync_docs")
        .update({ data: { v: 1, lang: "en" } })
        .eq("scope", "prefs")
        .eq("rev", 1)
        .select("rev");
      assert.ok(fast.error, "immediate update within 2s must fail with PT429");
      assert.equal(fast.error.code, "PT429");

      // Wait >2s -> update succeeds and increments rev to 2.
      await sleep(2200);
      const upd = await userA.client
        .from("sync_docs")
        .update({ data: { v: 1, lang: "en" } })
        .eq("scope", "prefs")
        .eq("rev", 1)
        .select("rev");
      assert.ifError(upd.error);
      assert.equal(upd.data?.length, 1);
      assert.equal(upd.data?.[0].rev, 2);

      // Stale rev=1 optimistic concurrency check returns 0 rows.
      await sleep(2200);
      const stale = await userA.client
        .from("sync_docs")
        .update({ data: { v: 1, lang: "es" } })
        .eq("scope", "prefs")
        .eq("rev", 1)
        .select("rev");
      assert.ifError(stale.error);
      assert.equal(stale.data?.length, 0, "stale rev must match 0 rows");

      // User B sees 0 rows and cannot update A's row.
      const bRead = await userB.client.from("sync_docs").select("*");
      assert.ifError(bRead.error);
      assert.equal(bRead.data?.length, 0, "User B must not see User A sync_docs");

      const bUpd = await userB.client
        .from("sync_docs")
        .update({ data: { v: 1, lang: "hacked" } })
        .eq("scope", "prefs")
        .select("rev");
      assert.ifError(bUpd.error);
      assert.equal(bUpd.data?.length, 0, "User B must not update User A sync_docs");
    }

    console.log("3. Testing studies history, 30-row cap, and Storage bucket RLS...");
    {
      const gz1 = await gzipJson({ version: 2, n: 1 });
      const gz2 = await gzipJson({ version: 2, n: 2 });

      // Upload BEFORE creating a studies row must be REJECTED by Storage RLS!
      const preUp = await userA.client.storage
        .from("studies")
        .upload(`${userA.id}/0.json.gz`, toArrayBuffer(gz1.bytes), {
          upsert: true,
          contentType: "application/gzip",
        });
      assert.ok(preUp.error, "Storage upload without owning studies row must fail");

      // Insert 32 studies -> trigger must keep latest 30.
      const baseMs = Date.now() - 100_000;
      for (let i = 0; i < 32; i++) {
        const res = await userA.client.from("studies").insert({
          built_at: new Date(baseMs + i * 1000).toISOString(),
          source: "chesscom",
          player: "pablo",
          folio_version: 2,
          summary: { v: 1, i },
          blob_slot: i === 31 ? 0 : null,
          blob_bytes: i === 31 ? gz1.bytes.byteLength : null,
          blob_sha256: i === 31 ? gz1.sha256 : null,
        });
        assert.ifError(res.error);
      }
      const listA = await userA.client.from("studies").select("built_at, blob_slot");
      assert.ifError(listA.error);
      assert.equal(listA.data?.length, 30, "studies trigger must keep exactly 30 newest rows");

      // Idempotent duplicate upsert (the exact call uploadStudy makes) must succeed without error.
      const dupUpsert = await userA.client
        .from("studies")
        .upsert(
          {
            built_at: new Date(baseMs + 31 * 1000).toISOString(),
            source: "chesscom",
            player: "pablo",
            folio_version: 2,
            summary: { v: 1, i: 31 },
            blob_slot: 0,
            blob_bytes: gz1.bytes.byteLength,
            blob_sha256: gz1.sha256,
          },
          { onConflict: "user_id,built_at", ignoreDuplicates: true },
        );
      assert.ifError(dupUpsert.error);

      // User B sees 0 studies.
      const listB = await userB.client.from("studies").select("*");
      assert.ifError(listB.error);
      assert.equal(listB.data?.length, 0, "User B must not see User A studies");

      // User A uploads to <uidA>/0.json.gz -> succeeds!
      const up1 = await userA.client.storage
        .from("studies")
        .upload(`${userA.id}/0.json.gz`, toArrayBuffer(gz1.bytes), {
          upsert: true,
          contentType: "application/gzip",
          cacheControl: "0",
        });
      assert.ifError(up1.error);

      // User A overwrites <uidA>/0.json.gz with upsert: true -> succeeds!
      const up2 = await userA.client.storage
        .from("studies")
        .upload(`${userA.id}/0.json.gz`, toArrayBuffer(gz2.bytes), {
          upsert: true,
          contentType: "application/gzip",
          cacheControl: "0",
        });
      assert.ifError(up2.error);

      // User A downloads <uidA>/0.json.gz -> matches gz2!
      const dl = await userA.client.storage.from("studies").download(`${userA.id}/0.json.gz`);
      assert.ifError(dl.error);
      const dlBytes = new Uint8Array(await dl.data.arrayBuffer());
      assert.deepEqual(dlBytes, gz2.bytes);

      // User A tries invalid slot <uidA>/1.json.gz -> REJECTED!
      const badSlot = await userA.client.storage
        .from("studies")
        .upload(`${userA.id}/1.json.gz`, toArrayBuffer(gz2.bytes), {
          upsert: true,
          contentType: "application/gzip",
        });
      assert.ok(badSlot.error, "upload to undeclared slot 1 must fail");

      // User A tries wrong MIME -> REJECTED!
      const badMime = await userA.client.storage
        .from("studies")
        .upload(`${userA.id}/0.json.gz`, new TextEncoder().encode("hello").buffer, {
          upsert: true,
          contentType: "text/plain",
        });
      assert.ok(badMime.error, "wrong MIME type must fail");

      // User B tries downloading or deleting User A's file -> REJECTED / no effect!
      const bDl = await userB.client.storage.from("studies").download(`${userA.id}/0.json.gz`);
      assert.ok(bDl.error, "User B must not download User A study blob");

      const bUp = await userB.client.storage
        .from("studies")
        .upload(`${userA.id}/0.json.gz`, toArrayBuffer(gz1.bytes), {
          upsert: true,
          contentType: "application/gzip",
        });
      assert.ok(bUp.error, "User B must not overwrite User A study blob");

      // Still intact for User A.
      const dlAfter = await userA.client.storage.from("studies").download(`${userA.id}/0.json.gz`);
      assert.ifError(dlAfter.error);
      assert.deepEqual(new Uint8Array(await dlAfter.data.arrayBuffer()), gz2.bytes);
    }

    console.log("4. Testing GDPR account deletion flow (409 while file exists -> remove -> 200)...");
    {
      // Calling delete_my_account while file exists MUST return PT409!
      const earlyDel = await userA.client.rpc("delete_my_account");
      assert.ok(earlyDel.error, "delete_my_account must refuse while storage file exists");
      assert.equal(earlyDel.error.code, "PT409");

      // Step 1: delete studies rows -> immediately blocks new uploads.
      const delStudies = await userA.client.from("studies").delete().eq("user_id", userA.id);
      assert.ifError(delStudies.error);

      const gz3 = await gzipJson({ version: 2, n: 3 });
      const blockedUp = await userA.client.storage
        .from("studies")
        .upload(`${userA.id}/0.json.gz`, toArrayBuffer(gz3.bytes), {
          upsert: true,
          contentType: "application/gzip",
        });
      assert.ok(blockedUp.error, "upload must be blocked after studies rows deleted");

      // Step 2: list + remove via Storage API still succeeds.
      const { data: files, error: listErr } = await userA.client.storage.from("studies").list(userA.id);
      assert.ifError(listErr);
      assert.equal(files?.length, 1);
      const { error: rmErr } = await userA.client.storage
        .from("studies")
        .remove(files.map((f) => `${userA.id}/${f.name}`));
      assert.ifError(rmErr);

      // Step 3: delete_my_account succeeds and cascades everything!
      const okDel = await userA.client.rpc("delete_my_account");
      assert.ifError(okDel.error);

      // Verify auth.users row is gone and sync_docs cascaded.
      const checkAuth = await admin.auth.admin.getUserById(userA.id);
      assert.ok(checkAuth.error || !checkAuth.data.user, "User A must be deleted from auth.users");
      const checkDocs = await admin.from("sync_docs").select("*").eq("user_id", userA.id);
      assert.equal(checkDocs.data?.length ?? 0, 0, "User A sync_docs must cascade delete");

      // User B is completely intact!
      const bCheck = await admin.auth.admin.getUserById(userB.id);
      assert.equal(bCheck.data.user?.id, userB.id);
    }

    console.log("ALL LOCAL SUPABASE SECURITY & SCHEMA CHECKS PASSED!");
  } finally {
    // Cleanup User B
    await admin.auth.admin.deleteUser(userB.id).catch(() => {});
  }
}

main().catch((err) => {
  console.error("VERIFICATION FAILED:", err);
  process.exit(1);
});
