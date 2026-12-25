import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CHESSCOM_RAPID_TO_LICHESS_RAPID, LIBRARY_BANDS, type LibraryBandFile } from "../library";
import { CLASS_TAU } from "../peer-stats";
import type { Profile, ProfileClass } from "../profile";
import type { Finding, Recommendation, RecommendationBasis } from "../report";
import {
  ATTACK_TAGS,
  bandEdgesOn,
  categoryFor,
  DEFENSE_TAGS,
  EDGE_STEP,
  BLITZ_TABLE,
  chesscomRapidFromBlitz,
  chesscomRapidFromLichess,
  chesscomRapidFromLichessBlitz,
  guessBand,
  latestRating,
  planFromFolio,
  planOrder,
  WORKBOOK_EVIDENCE,
  WORKBOOK_SCALES,
  workbookPlan,
} from "../workbook-plan";

/** A profile class with only what the rules read; the rest of ClassStat is irrelevant here. */
function cls(id: string, o: Partial<ProfileClass>): ProfileClass {
  return {
    id, family: id.split(":")[0], decisions: 400, opponentDecisions: 400, games: 40,
    cost: { lossPerGame: 0, errorsPer100: 0, opponentsLossPerGame: 0, opponentsErrorsPer100: 0 },
    nextLevel: { gainPerGame: 0, share: 0 }, evidence: [], ...o,
  } as ProfileClass;
}
function profile(classes: ProfileClass[], combined: ProfileClass[] = []): Profile {
  return { classes, combined } as unknown as Profile;
}
/** Every primary class with its real V4 tau (`CLASS_TAU`), weaker with grade A. */
const allClasses = () => Object.entries(CLASS_TAU).map(([id, tau]) => cls(id, { tau, gap: -90, ci95: [-150, -30], grade: "A", direction: "weaker" }));
const ev = (n: number) => Array.from({ length: n }, (_, i) => ({ gameId: "g" + i, ply: 20 + i }));
function finding(kind: Finding["kind"], key: string, o: Partial<Finding> = {}): Finding {
  const id = kind === "tactic_tag" ? `tactics:${key}` : kind === "profile_gap" ? `profile:${key}` : `${kind}:${key}`;
  return { id, area: "tactics", kind, key, params: {}, occurrences: 7, games: 5, winLoss: 120, impact: 3, evidence: ev(8), ...o } as Finding;
}
function rec(f: Finding, rank: number, basis?: RecommendationBasis): Recommendation {
  return { rank, findingId: f.id, prescription: { area: f.area, methods: [], themes: [], positions: f.evidence.slice(0, 7), params: {} }, reason: { occurrences: f.occurrences, games: f.games, winLoss: f.winLoss, impact: f.impact, gamesAnalysed: 40 }, ...(basis ? { basis } : {}) };
}
/** A plan from findings recommended in this order. */
function planOf(fs: Finding[], o: { profile?: Profile; band?: number; basis?: RecommendationBasis } = {}) {
  const rating = o.band ? { value: o.band, source: "chesscom" as const, timeClass: "rapid" as const } : undefined;
  return workbookPlan({ findings: fs, recommendations: fs.map((f, i) => rec(f, i + 1, o.basis ?? "level_typical")), profile: o.profile ?? profile(allClasses()) }, rating);
}

describe("band from the study", () => {
  it("Chess.com rapid is the band's own scale", () => {
    const g = guessBand({ value: 1250, source: "chesscom", timeClass: "rapid" })!;
    expect(g).toMatchObject({ id: "1200-1400", via: "chesscom_rapid", value: 1250, spread: 0 });
    expect(g.lichessRapid).toEqual([1575, 1725]);
  });
  it("blitz and Lichess go through ChessGoals' table, with its spread", () => {
    for (const [b, r, l] of BLITZ_TABLE) {
      expect(chesscomRapidFromBlitz(b)).toBe(r);
      expect(chesscomRapidFromLichessBlitz(l)).toBe(r);
    }
    for (const [c, l] of CHESSCOM_RAPID_TO_LICHESS_RAPID) expect(chesscomRapidFromLichess(l)).toBe(c);
    // Chess.com blitz 1000 is about rapid 1255: band 1200-1400, not 1000-1200
    expect(guessBand({ value: 1000, source: "chesscom", timeClass: "blitz" })).toMatchObject({ id: "1200-1400", via: "chesscom_blitz", value: 1255, spread: 115 });
    expect(guessBand({ value: 1425, source: "lichess", timeClass: "blitz" })).toMatchObject({ id: "1200-1400", via: "lichess_blitz", value: 1255 });
    expect(guessBand({ value: 1615, source: "lichess", timeClass: "rapid" })).toMatchObject({ id: "1200-1400", via: "lichess_rapid" });
  });
  it("no band without a declared conversion", () => {
    expect(guessBand({ value: 1500, source: "chesscom", timeClass: "bullet" })).toBeUndefined();
    expect(guessBand({ value: 1500, source: "pgn", timeClass: "blitz" })).toBeUndefined();
    expect(guessBand(undefined)).toBeUndefined();
  });
  it("prefers the latest rapid rating, then the latest blitz", () => {
    const games = [
      { timeClass: "blitz", source: "chesscom" as const, rating: 1100, endTime: 9 },
      { timeClass: "rapid", source: "chesscom" as const, rating: 1300, endTime: 1 },
      { timeClass: "rapid", source: "chesscom" as const, rating: 1320, endTime: 2 },
    ];
    expect(latestRating(games)).toEqual({ value: 1320, source: "chesscom", timeClass: "rapid" });
    expect(latestRating(games.slice(0, 1))).toEqual({ value: 1100, source: "chesscom", timeClass: "blitz" });
  });
});

describe("the bands read on the player's own scale", () => {
  it("Chess.com rapid shows the bands as they are; the rest are converted and rounded", () => {
    expect(bandEdgesOn("chesscom_rapid")).toEqual([600, 800, 1000, 1200, 1400, 1600, 1800, 2000]);
    expect(bandEdgesOn("chesscom_blitz")).toEqual([250, 500, 700, 950, 1200, 1450, 1700, 2000]);
    expect(bandEdgesOn("lichess_rapid")).toEqual([1150, 1300, 1450, 1600, 1750, 1850, 2000, 2150]);
    expect(bandEdgesOn("lichess_blitz")).toEqual([900, 1100, 1250, 1400, 1550, 1700, 1900, 2100]);
    for (const s of WORKBOOK_SCALES) for (const e of bandEdgesOn(s)) expect(e % EDGE_STEP).toBe(0);
  });
  it("the middle of every band, on every scale, is the band a study with that rating would get", () => {
    for (const s of WORKBOOK_SCALES) {
      const [source, timeClass] = s.split("_") as ["chesscom" | "lichess", "rapid" | "blitz"], e = bandEdgesOn(s);
      LIBRARY_BANDS.forEach((b, i) => expect(guessBand({ value: (e[i] + e[i + 1]) / 2, source, timeClass })?.id, `${s} ${b.id}`).toBe(b.id));
    }
  });
  it("index.json carries the same edges and the real number of positions", () => {
    const dir = path.join(__dirname, "../../../public/folio/library");
    const read = (f: string) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    const ix = read("index.json") as { bands: { id: string; built: boolean; n: number }[]; scales: Record<string, number[]> };
    expect(ix.scales).toEqual(Object.fromEntries(WORKBOOK_SCALES.map((s) => [s, bandEdgesOn(s)])));
    for (const b of ix.bands.filter((x) => x.built)) expect(b.n, b.id).toBe(Object.values((read(`${b.id}.json`) as LibraryBandFile).categories).flat().length);
  });
});

describe("plan from the report's recommendations", () => {
  it("a class with tau === null, or demand:quiet, never becomes a pick", () => {
    const P = profile(allClasses(), [cls("demand:quiet", { gap: -200, ci95: [-260, -140], grade: "A", direction: "weaker" })]);
    const gaps = [...Object.keys(CLASS_TAU), "demand:quiet"].map((id) => finding("profile_gap", id, { area: "profile", params: { gap: -90, ciLow: -150, ciHigh: -30, grade: "A" } }));
    for (const band of [700, 900, 1100, 1300, 1500, 1900]) {
      const plan = planOf(gaps, { profile: P, band, basis: "confirmed_vs_opponents" });
      const picked = plan.picks.map((p) => p.key);
      for (const [id, tau] of Object.entries(CLASS_TAU)) if (tau === null) expect(picked).not.toContain(id);
      expect(picked).not.toContain("demand:quiet");
      for (const id of [...Object.keys(CLASS_TAU).filter((k) => CLASS_TAU[k] === null), "demand:quiet"]) {
        expect(plan.skipped.find((s) => s.findingId === `profile:${id}`)?.reason).toBe("no_spread");
      }
    }
  });
  it("weaker endgame or forcing classes are reported as skipped (no spread), never picked", () => {
    const plan = planOf([], { profile: profile(allClasses()) });
    expect(plan.picks).toEqual([]);
    expect(plan.skipped.filter((s) => s.reason === "no_spread").map((s) => [s.classId, s.category, s.grade])).toEqual([["phase:endgame", "endgame", "A"], ["demand:forcing", "attack", "A"]]);
  });
  for (const tag of DEFENSE_TAGS) {
    it(`${tag} -> defence`, () => {
      expect(categoryFor(finding("tactic_tag", tag), () => undefined)).toBe("defense");
      expect(planOf([finding("tactic_tag", tag)], { band: 1300 }).picks.map((p) => p.category)).toEqual(["defense"]);
    });
  }
  for (const tag of ATTACK_TAGS) {
    it(`${tag} -> attack`, () => {
      expect(categoryFor(finding("tactic_tag", tag), () => undefined)).toBe("attack");
      expect(planOf([finding("tactic_tag", tag)], { band: 1300 }).picks.map((p) => p.category)).toEqual(["attack"]);
    });
  }
  it("phase:opening -> safe opening below 1200, a link to the repertoire fixes from 1200", () => {
    const f = finding("profile_gap", "phase:opening", { area: "profile", params: { gap: -120, ciLow: -190, ciHigh: -50, grade: "A", detectableGap: 70 } });
    const low = planOf([f], { band: 900, basis: "confirmed_vs_opponents" });
    expect(low.picks[0]).toMatchObject({ category: "opening", basis: "confirmed_vs_opponents", gap: -120, ci95: [-190, -50], grade: "A", detectableGap: 70 });
    const high = planOf([f], { band: 1300, basis: "confirmed_vs_opponents" });
    expect(high.picks).toEqual([]);
    expect(high.skipped[0]).toMatchObject({ findingId: f.id, category: "opening", reason: "repertoire" });
  });
  it("repertoire_leak and opening_line -> safe opening", () => {
    for (const kind of ["repertoire_leak", "opening_line"] as const) {
      expect(categoryFor(finding(kind, "x", { area: "openings" }), () => undefined)).toBe("opening");
      expect(planOf([finding(kind, "x", { area: "openings" })], { band: 700 }).picks.map((p) => p.category)).toEqual(["opening"]);
    }
  });
  it("endgame and strategy findings are never a personal pick", () => {
    const fs = [finding("endgame_type", "rook", { area: "endgames" }), finding("strategy_errors", "errors", { area: "strategy" })];
    const plan = planOf(fs, { band: 1300 });
    expect(plan.picks).toEqual([]);
    expect(plan.skipped.filter((s) => s.findingId).map((s) => s.reason)).toEqual(["not_personal", "not_personal"]);
  });
  it("other profile classes with spread have no workbook category", () => {
    for (const id of ["phase:middlegame", "standing:behind", "demand:pawn", "choice:one_good"]) {
      expect(categoryFor(finding("profile_gap", id), (c) => CLASS_TAU[c])).toBeUndefined();
    }
  });
  it("keeps the report's order and numbers, one pick per category", () => {
    const fs = [finding("tactic_tag", "missed_capture"), finding("tactic_tag", "hanging_piece", { occurrences: 11, games: 8, impact: 9.5 }), finding("tactic_tag", "missed_tactic")];
    const plan = planOf(fs, { band: 1300 });
    expect(plan.picks.map((p) => [p.rank, p.category, p.basis])).toEqual([[1, "attack", "level_typical"], [2, "defense", "level_typical"]]);
    expect(plan.picks[1]).toMatchObject({ occurrences: 11, games: 8, impact: 9.5, gamesAnalysed: 40 });
    expect(plan.picks[1].positions).toHaveLength(WORKBOOK_EVIDENCE);
    expect(plan.picks[1].gap).toBeUndefined();
    expect(plan.skipped.find((s) => s.findingId === "tactics:missed_tactic")?.reason).toBe("duplicate");
  });
  it("order: picks the band has, then the band's default order", () => {
    const plan = planOf([finding("tactic_tag", "missed_mate"), finding("repertoire_leak", "x", { area: "openings" })]);
    expect(planOrder("1200-1400", plan)).toEqual(["attack", "defense", "mixed", "endgame", "strategy"]);
    expect(planOrder("800-1000", plan)).toEqual(["attack", "opening", "defense", "endgame"]);
    expect(planOrder("1200-1400", undefined)).toEqual(["defense", "mixed", "attack", "endgame", "strategy"]);
  });
  it("without recommendations there is no pick, only the band", () => {
    const plan = planFromFolio({ eloScale: { shown: "chesscom" }, games: [{ timeClass: "blitz", color: "white", white: { rating: 900 }, black: {}, endTime: 1 }] });
    expect(plan.picks).toEqual([]);
    expect(plan.band?.id).toBe("1000-1200");
  });
});

describe("exercises beside each recommendation", () => {
  it("every recommendation the workbook trains has its set, duplicates and level-typical ones too, and the picks stay as they were", () => {
    const fs = [finding("tactic_tag", "allowed_tactic"), finding("tactic_tag", "hanging_piece"), finding("strategy_errors", "errors"), finding("endgame_type", "rook"), finding("tactic_tag", "missed_mate")];
    const plan = planOf(fs, { band: 1500 });
    expect(plan.sets.map((s) => [s.rank, s.category, s.tags])).toEqual([
      [1, "defense", ["fork", "material", "promotion"]], [2, "defense", ["free_piece"]], [3, "strategy", []], [4, "endgame", ["rook_ending"]], [5, "attack", ["mate", "back_rank_mate"]],
    ]);
    expect(plan.picks.map((p) => p.category)).toEqual(["defense", "attack"]);
  });
  it("nothing is offered for a class without real spread or a finding the workbook does not train", () => {
    const plan = planOf([finding("profile_gap", "phase:endgame"), finding("profile_gap", "demand:quiet"), finding("clock", "fast_critical")], { band: 1500 });
    expect(plan.sets).toEqual([]);
  });
});
