import { describe, expect, it } from "vitest";
import { CHESSCOM_RAPID_TO_LICHESS_RAPID } from "../library";
import type { Profile, ProfileClass } from "../profile";
import {
  BLITZ_TABLE,
  chesscomRapidFromBlitz,
  chesscomRapidFromLichess,
  chesscomRapidFromLichessBlitz,
  guessBand,
  latestRating,
  planFromFolio,
  planOrder,
  WORKBOOK_EVIDENCE,
  WORKBOOK_RULES,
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
const ev = (n: number) => Array.from({ length: n }, (_, i) => ({ gameId: "g" + i, ply: 20 + i }));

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

describe("rule table", () => {
  it("fires only when the player is weaker than the opponents with grade A or B", () => {
    const P = profile([
      cls("choice:one_good", { gap: -80, ci95: [-140, -20], grade: "A", detectableGap: 40, evidence: ev(9) }),
      cls("demand:forcing", { gap: -45, ci95: [-110, 5], grade: "B", detectableGap: 50, evidence: ev(3) }),
      cls("phase:endgame", { gap: -30, ci95: [-100, 40], grade: "C" }),
      cls("phase:opening", { gap: 60, ci95: [20, 100], grade: "A" }),
    ], [cls("demand:quiet", { insufficient: true, decisions: 12 })]);
    const plan = workbookPlan(P, undefined);
    expect(plan.picks.map((p) => [p.category, p.grade, p.gap])).toEqual([["defense", "A", -80], ["attack", "B", -45]]);
    expect(plan.picks[0].evidence).toHaveLength(WORKBOOK_EVIDENCE);
    expect(plan.picks[0].ci95).toEqual([-140, -20]);
    expect(Object.fromEntries(plan.skipped.map((s) => [s.category, s.reason]))).toEqual({ endgame: "unresolved", opening: "not_weaker", strategy: "insufficient" });
  });
  it("grade A comes before B, then the larger gap", () => {
    const P = profile([
      cls("choice:one_good", { gap: -120, ci95: [-200, -10], grade: "B" }),
      cls("phase:endgame", { gap: -50, ci95: [-90, -10], grade: "A" }),
      cls("demand:forcing", { gap: -70, ci95: [-110, -30], grade: "A" }),
    ]);
    expect(workbookPlan(P, undefined).picks.map((p) => p.category)).toEqual(["attack", "endgame", "defense"]);
  });
  it("every rule reads a class the profile computes", () => {
    const ids = ["phase:opening", "phase:middlegame", "phase:endgame", "demand:forcing", "demand:pawn", "demand:piece", "choice:one_good", "choice:several_good", "demand:quiet"];
    for (const r of WORKBOOK_RULES) expect(ids).toContain(r.classId);
  });
  it("order: fired rules the band has, then the band's default order", () => {
    const plan = workbookPlan(profile([cls("phase:endgame", { gap: -60, ci95: [-100, -20], grade: "A" }), cls("phase:opening", { gap: -60, ci95: [-100, -20], grade: "A" })]), undefined);
    expect(planOrder("1200-1400", plan)).toEqual(["endgame", "defense", "mixed", "attack", "strategy"]);
    expect(planOrder("800-1000", plan)).toEqual(["endgame", "opening", "defense", "attack"]);
    expect(planOrder("1200-1400", undefined)).toEqual(["defense", "mixed", "attack", "endgame", "strategy"]);
  });
  it("without a profile there is no recommendation, only the band", () => {
    const plan = planFromFolio({ eloScale: { shown: "chesscom" }, games: [{ timeClass: "blitz", color: "white", white: { rating: 900 }, black: {}, endTime: 1 }] });
    expect(plan.picks).toEqual([]);
    expect(plan.band?.id).toBe("1000-1200");
  });
});
