// Privacy-safe PostHog wrapper: cookieless (memory persistence), no autocapture,
// no session recording, no-op when NEXT_PUBLIC_POSTHOG_KEY is unset.
// Never send usernames, PGNs, game URLs or raw untrusted error text.
import posthog from "posthog-js";
import { EngineError } from "@/core/engine";

export const DEFAULT_POSTHOG_HOST = "https://eu.i.posthog.com";

export interface PostHogClient {
  init(key: string, config: Record<string, unknown>): void;
  capture(event: string, properties?: Record<string, unknown>): void;
}

const AREAS = new Set(["tactics", "strategy", "openings", "endgames"]);
/** Workbook (public/folio/workbook.js): its categories, how an exercise was reached, and the first answer. */
const WB_CATEGORIES = new Set(["attack", "defense", "endgame", "mixed", "strategy", "opening"]);
const WB_MODES = new Set(["first", "study", "review", "practice", "pass"]);
const WB_OUTCOMES = new Set(["right", "wrong", "revealed"]);
const WB_BANDS = new Set(["600-800", "800-1000", "1000-1200", "1200-1400", "1400-1600", "1600-1800", "1800-2000"]);
const STATIC_HASH_ROUTES = new Set([
  "card",
  "contents",
  "clock",
  "level",
  "analysing",
  "method",
  "errata",
  "settings",
  "exercises",
]);

/** Reduces any pathname + Folio hash to a low-cardinality route with no game IDs or untrusted text. */
export function normalizeRoute(pathname: string, hash: string): string {
  const cleanPath = (pathname || "/").split("?")[0].replace(/\/+$/, "") || "/";
  if (cleanPath !== "/") return cleanPath;
  const raw = (hash || "").replace(/^#/, "").split("?")[0].replace(/\/+$/, "");
  if (!raw || raw === "/") return "/";
  const withoutAnchor = raw.split("#")[0];
  const parts = withoutAnchor.replace(/^\/+/, "").split("/");
  const head = parts[0];
  if (!head) return "/";
  if (head === "cover") return "/#/cover";
  if (head === "preface") return "/#/preface";
  if (head === "appendix") return "/#/appendix";
  if (head === "typesetting" || head === "sift") return "/#/sift";
  if (head === "single") return parts[1] === "train" ? "/#/single/train" : "/#/single";
  if (head === "game") return "/#/game";
  if (head === "position") return "/#/position";
  if (head === "finding") return "/#/finding";
  if (head === "train") return "/#/train";
  if (head === "chapter") return parts[1] && AREAS.has(parts[1]) ? `/#/chapter/${parts[1]}` : "/#/chapter";
  if (head === "exercises") return parts[1] && AREAS.has(parts[1]) ? `/#/exercises/${parts[1]}` : "/#/exercises";
  if (head === "workbook") {
    if (parts[1] === "study") return "/#/workbook/study";
    if (!WB_BANDS.has(parts[1])) return "/#/workbook";
    const what = parts[2] === "review" || WB_CATEGORIES.has(parts[2]) ? `/${parts[2]}` : "";
    return `/#/workbook/${parts[1]}${what}`;
  }
  if (STATIC_HASH_ROUTES.has(head)) return `/#/${head}`;
  return "/#/other";
}

export type ErrorBucket = "cancelled" | "no_games" | "not_found" | "rate_limit" | "network" | "storage" | EngineError["reason"] | "other";

/** Coarse error category so raw error messages (which might mention a username) are never sent. */
export function classifyError(err: unknown): ErrorBucket {
  if (err instanceof EngineError) return err.reason;
  if (err instanceof DOMException && err.name === "QuotaExceededError") return "storage";
  if (err instanceof DOMException && err.name === "AbortError") return "cancelled";
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  if (msg.includes("abort") || msg.includes("cancel")) return "cancelled";
  if (msg.includes("no hay partidas") || msg.includes("no games")) return "no_games";
  if (msg.includes("404") || msg.includes("not found") || msg.includes("no existe")) return "not_found";
  if (msg.includes("429") || msg.includes("rate")) return "rate_limit";
  if (msg.includes("fetch") || msg.includes("network") || msg.includes("failed to fetch") || msg.includes("timeout")) return "network";
  return "other";
}

let activeClient: PostHogClient | undefined;
let initialized = false;
let lastRoute: string | undefined;

export interface InitOptions {
  key?: string;
  host?: string;
  client?: PostHogClient;
}

export function initAnalytics(opts: InitOptions = {}): boolean {
  if (initialized) return true;
  if (!opts.client && typeof window === "undefined") return false;
  const key = (opts.key ?? process.env.NEXT_PUBLIC_POSTHOG_KEY ?? "").trim();
  if (!key) return false;
  const host = (opts.host ?? process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "").trim() || DEFAULT_POSTHOG_HOST;
  const client: PostHogClient = opts.client ?? posthog;
  try {
    client.init(key, {
      api_host: host,
      persistence: "memory",
      person_profiles: "identified_only",
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: true,
      disable_session_recording: true,
      disable_surveys: true,
      disable_external_dependency_loading: true,
      advanced_disable_feature_flags_on_first_load: true,
    });
    activeClient = client;
    initialized = true;
    return true;
  } catch {
    return false;
  }
}

export function track(event: string, properties?: Record<string, unknown>): void {
  if (!initialized || !activeClient) return;
  try {
    activeClient.capture(event, properties);
  } catch {
    // Blocked by adblocker or unavailable: never affect the app.
  }
}

export function trackPageview(pathname?: string, hash?: string, origin?: string): void {
  if (!initialized || !activeClient) return;
  const p = pathname ?? (typeof window !== "undefined" ? window.location.pathname : "/");
  const h = hash ?? (typeof window !== "undefined" ? window.location.hash : "");
  const o = origin ?? (typeof window !== "undefined" ? window.location.origin : "");
  const route = normalizeRoute(p, h);
  if (route === lastRoute) return;
  lastRoute = route;
  track("$pageview", {
    route,
    ...(o ? { $current_url: `${o}${route}` } : {}),
  });
}

/** Allowlisted UI events that plain public/folio/ scripts can emit via window.CernoApp.track. */
export function trackFolioEvent(event: string, properties?: Record<string, unknown>): void {
  if (event === "exercise_completed") {
    const category = typeof properties?.category === "string" && AREAS.has(properties.category) ? properties.category : "other";
    const outcome = properties?.outcome === "solved" || properties?.outcome === "revealed" ? properties.outcome : undefined;
    if (!outcome) return;
    track("exercise_completed", { category, outcome });
  }
  if (event === "workbook_answered") {
    const allowed = (set: Set<string>, v: unknown) => (typeof v === "string" && set.has(v) ? v : undefined);
    const band = allowed(WB_BANDS, properties?.band);
    const category = allowed(WB_CATEGORIES, properties?.category);
    const outcome = allowed(WB_OUTCOMES, properties?.outcome);
    const mode = allowed(WB_MODES, properties?.mode);
    if (!band || !category || !outcome || !mode) return;
    track("workbook_answered", { band, category, outcome, mode });
  }
}

export function resetAnalyticsForTest(): void {
  activeClient = undefined;
  initialized = false;
  lastRoute = undefined;
}
