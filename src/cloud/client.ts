// Browser Supabase client singleton (PKCE flow, safe no-op when unconfigured).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cached: SupabaseClient | null | undefined;

export function supabaseConfig(): { url: string; key: string } | null {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
  const key = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "").trim();
  if (!url || !key) return null;
  return { url, key };
}

export function isCloudConfigured(): boolean {
  return supabaseConfig() !== null;
}

export function getSupabaseClient(): SupabaseClient | null {
  if (cached !== undefined) return cached;
  const cfg = supabaseConfig();
  if (!cfg || typeof window === "undefined") {
    cached = null;
    return null;
  }
  cached = createClient(cfg.url, cfg.key, {
    auth: {
      // PKCE returns `?code=...` in the query string instead of `#access_token=...`,
      // avoiding collisions with Folio's `#/...` hash router.
      flowType: "pkce",
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return cached;
}
