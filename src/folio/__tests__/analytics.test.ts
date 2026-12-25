import { afterEach, describe, expect, it, vi } from "vitest";
import {
  classifyError,
  DEFAULT_POSTHOG_HOST,
  initAnalytics,
  normalizeRoute,
  resetAnalyticsForTest,
  track,
  trackFolioEvent,
  trackPageview,
  type PostHogClient,
} from "../analytics";

function mockClient() {
  const init = vi.fn();
  const capture = vi.fn();
  const client: PostHogClient = { init, capture };
  return { client, init, capture };
}

afterEach(() => {
  resetAnalyticsForTest();
});

describe("normalizeRoute", () => {
  it("normalizes root and Folio static hash routes", () => {
    expect(normalizeRoute("/", "")).toBe("/");
    expect(normalizeRoute("/", "#")).toBe("/");
    expect(normalizeRoute("/", "#/")).toBe("/");
    expect(normalizeRoute("/", "#/card")).toBe("/#/card");
    expect(normalizeRoute("/", "#/contents")).toBe("/#/contents");
    expect(normalizeRoute("/", "#/level")).toBe("/#/level");
    expect(normalizeRoute("/", "#/analysing")).toBe("/#/analysing");
    expect(normalizeRoute("/", "#/exercises")).toBe("/#/exercises");
    expect(normalizeRoute("/", "#/preface#repertoire")).toBe("/#/preface");
    expect(normalizeRoute("/", "#/appendix/losses")).toBe("/#/appendix");
    expect(normalizeRoute("/", "#/typesetting/second?mode=new")).toBe("/#/sift");
  });

  it("strips game IDs, exercise indices and untrusted segments", () => {
    expect(normalizeRoute("/", "#/game/chesscom:123456/42")).toBe("/#/game");
    expect(normalizeRoute("/", "#/position/lichess:abc#17")).toBe("/#/position");
    expect(normalizeRoute("/", "#/finding/openings:line:Sicilian:black")).toBe("/#/finding");
    expect(normalizeRoute("/", "#/exercises/tactics/7")).toBe("/#/exercises/tactics");
    expect(normalizeRoute("/", "#/exercises/unknown-area/7")).toBe("/#/exercises");
    expect(normalizeRoute("/", "#/chapter/endgames#notes")).toBe("/#/chapter/endgames");
    expect(normalizeRoute("/", "#/train/1/4")).toBe("/#/train");
    expect(normalizeRoute("/", "#/untrusted/secret-username")).toBe("/#/other");
  });

  it("keeps non-root Next.js paths clean", () => {
    expect(normalizeRoute("/lab/", "")).toBe("/lab");
    expect(normalizeRoute("/review?x=1", "#/foo")).toBe("/review");
  });
});

describe("classifyError", () => {
  it("maps errors to coarse safe buckets without leaking raw text", () => {
    expect(classifyError(new DOMException("Aborted", "AbortError"))).toBe("cancelled");
    expect(classifyError(new Error("No hay partidas con esos filtros."))).toBe("no_games");
    expect(classifyError(new Error("User some_player 404 not found"))).toBe("not_found");
    expect(classifyError(new Error("HTTP 429 rate limit"))).toBe("rate_limit");
    expect(classifyError(new Error("TypeError: Failed to fetch"))).toBe("network");
    expect(classifyError(new Error("Unexpected internal failure"))).toBe("other");
  });
});

describe("initAnalytics & tracking", () => {
  it("is a complete no-op when no key is configured", () => {
    const { client, init, capture } = mockClient();
    expect(initAnalytics({ key: "", client })).toBe(false);
    track("analysis_started", { source: "chesscom" });
    trackPageview("/", "#/card", "https://cerno.pablosaez.dev");
    expect(init).not.toHaveBeenCalled();
    expect(capture).not.toHaveBeenCalled();
  });

  it("initializes PostHog in cookieless, privacy-safe mode with EU default host", () => {
    const { client, init } = mockClient();
    expect(initAnalytics({ key: "phc_test_key", client })).toBe(true);
    expect(init).toHaveBeenCalledTimes(1);
    expect(init).toHaveBeenCalledWith("phc_test_key", {
      api_host: DEFAULT_POSTHOG_HOST,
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
    // Idempotent on second call.
    expect(initAnalytics({ key: "phc_test_key", client })).toBe(true);
    expect(init).toHaveBeenCalledTimes(1);
  });

  it("respects a custom host when provided", () => {
    const { client, init } = mockClient();
    expect(initAnalytics({ key: "phc_test_key", host: "https://us.i.posthog.com", client })).toBe(true);
    expect(init).toHaveBeenCalledWith(
      "phc_test_key",
      expect.objectContaining({ api_host: "https://us.i.posthog.com" }),
    );
  });

  it("tracks normalized pageviews and deduplicates consecutive identical routes", () => {
    const { client, capture } = mockClient();
    initAnalytics({ key: "phc_test_key", client });

    trackPageview("/", "#/exercises/tactics/1", "https://cerno.pablosaez.dev");
    trackPageview("/", "#/exercises/tactics/2", "https://cerno.pablosaez.dev");
    trackPageview("/", "#/game/chesscom:999/14", "https://cerno.pablosaez.dev");

    expect(capture).toHaveBeenCalledTimes(2);
    expect(capture).toHaveBeenNthCalledWith(1, "$pageview", {
      route: "/#/exercises/tactics",
      $current_url: "https://cerno.pablosaez.dev/#/exercises/tactics",
    });
    expect(capture).toHaveBeenNthCalledWith(2, "$pageview", {
      route: "/#/game",
      $current_url: "https://cerno.pablosaez.dev/#/game",
    });
  });

  it("allowlists Folio script events and sanitizes their properties", () => {
    const { client, capture } = mockClient();
    initAnalytics({ key: "phc_test_key", client });

    trackFolioEvent("exercise_completed", { category: "tactics", outcome: "solved", extra: "ignored" });
    trackFolioEvent("exercise_completed", { category: "evil", outcome: "revealed" });
    trackFolioEvent("exercise_completed", { category: "tactics", outcome: "invalid" });
    trackFolioEvent("arbitrary_event", { foo: "bar" });

    expect(capture).toHaveBeenCalledTimes(2);
    expect(capture).toHaveBeenNthCalledWith(1, "exercise_completed", { category: "tactics", outcome: "solved" });
    expect(capture).toHaveBeenNthCalledWith(2, "exercise_completed", { category: "other", outcome: "revealed" });
  });

  it("swallows errors thrown by the underlying client (e.g. adblockers)", () => {
    const client: PostHogClient = {
      init: vi.fn(),
      capture: vi.fn(() => {
        throw new Error("blocked");
      }),
    };
    initAnalytics({ key: "phc_test_key", client });
    expect(() => track("analysis_started", { source: "lichess" })).not.toThrow();
  });
});
