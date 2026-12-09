import { describe, expect, it } from "vitest";
import type { AnalyzedGame } from "../analyze";
import { AGGRESSION_COMPONENTS, CARD_AXES, CARD_VERSION, cardFromFolio, classifyPlayerType, playerCard } from "../card";
import type { Report } from "../report";
import { STYLE_ATTRIBUTES, type StyleAttribute, type StyleTrait } from "../style";

const cls = (id: string, o: Record<string, unknown>) => ({
  id, family: id.split(":")[0], decisions: 600, opponentDecisions: 600, games: 90, cost: {}, nextLevel: { gainPerGame: 0, share: 0 }, evidence: [], ...o,
});
const graded = (id: string, gap: number, grade: "A" | "B" | "C") =>
  cls(id, { gap, grade, ci95: [gap - 150, gap + 150], ci80: [gap - 90, gap + 90], detectableGap: 230 });
const trait = (
  attribute: StyleAttribute,
  controlled: number,
  zControlled: number,
  opts: Partial<Pick<StyleTrait, "trait" | "z" | "zOpponents" | "observed" | "expected">> = {},
): StyleTrait =>
  ({
    attribute,
    decisions: 800,
    observed: opts.observed ?? 0.2 + controlled,
    expected: opts.expected ?? 0.2,
    expectedMinus400: 0.2,
    expectedPlus400: 0.2,
    z: opts.z,
    zOpponents: opts.zOpponents,
    zControlled,
    controlled,
    trait: opts.trait ?? Math.abs(zControlled) >= 3,
  }) as StyleTrait;
const allNeutralStyle = (overrides: StyleTrait[] = []): StyleTrait[] => {
  const byAttr = new Map(overrides.map((t) => [t.attribute, t]));
  return STYLE_ATTRIBUTES.map((a) => byAttr.get(a) ?? trait(a, 0, 0, { trait: false }));
};
const row = (id: string, timeClass: string, result: "win" | "draw" | "loss", source = "chesscom") =>
  ({ id, timeClass, result, source }) as Report["games"][number];
const analysed = (id: string, timeClass: string, endTime: number, rating: number, color: "white" | "black" = "white") =>
  ({
    game: {
      id, source: "chesscom", timeClass, endTime, playerColor: color,
      white: { name: "a", rating: color === "white" ? rating : 1500 },
      black: { name: "b", rating: color === "black" ? rating : 1500 },
    },
  }) as unknown as AnalyzedGame;
const cats = (tactics: number) => {
  const rest = (1 - tactics) / 3;
  return { tactics: { winLossShare: tactics }, strategy: { winLossShare: rest }, openings: { winLossShare: rest }, endgames: { winLossShare: rest } };
};
const paired = (id: string, mean: number, z: number, games = 80) => ({ id, games, mean, se: z ? Math.abs(mean / z) : 0.01, z });

function report(profile: Partial<NonNullable<Report["profile"]>> | undefined, tactics = 0.71, gameRows?: Report["games"]): Report {
  return {
    player: { name: "alice", sources: ["chesscom"] },
    categories: cats(tactics),
    games: gameRows ?? [row("g1", "blitz", "win"), row("g2", "blitz", "loss"), row("g3", "blitz", "draw"), row("g4", "rapid", "win")],
    profile: profile && { classes: [], combined: [], style: [], clock: { paired: [], classes: [] }, ...profile },
  } as unknown as Report;
}

describe("player card", () => {
  const games = [analysed("g1", "blitz", 100, 1440), analysed("g2", "blitz", 300, 1457, "black"), analysed("g4", "rapid", 900, 1600)];

  it("counts blitz games when present, tracks totalGames, and takes the latest blitz rating", () => {
    const c = playerCard(report(undefined), games);
    expect(c.version).toBe(CARD_VERSION);
    expect(c.record).toEqual({ games: 3, win: 1, draw: 1, loss: 1, timeClass: "blitz", totalGames: 4 });
    expect(c.rating).toEqual({ value: 1457, source: "chesscom", timeClass: "blitz", endTime: 300 });
    expect(c.profile).toBeUndefined();
    expect(c.mainLoss).toEqual({ area: "tactics", share: 0.71 });
    expect(c.player).toBe("alice");
  });

  it("falls back to all games and latest non-blitz rating when there are no blitz games", () => {
    const rapidGames = [analysed("r1", "rapid", 100, 1520), analysed("r2", "rapid", 500, 1590, "black")];
    const r = report(undefined, 0.5, [row("r1", "rapid", "win"), row("r2", "rapid", "loss")]);
    const c = playerCard(r, rapidGames);
    expect(c.record).toEqual({ games: 2, win: 1, draw: 0, loss: 1, timeClass: "all", totalGames: 2 });
    expect(c.rating).toEqual({ value: 1590, source: "chesscom", timeClass: "rapid", endTime: 500 });
  });

  it("names where the points go only when one category takes 40 % or more", () => {
    expect(playerCard(report(undefined, 0.35), games).mainLoss).toBeUndefined();
  });

  it("draws four performance axes at the estimated gap with its interval, and aggression from style", () => {
    const style = allNeutralStyle([trait("check", 0.03, 3.6), trait("pawn_move", -0.05, -3.8)]);
    const c = playerCard(report({
      style,
      classes: [
        graded("phase:opening", 180, "A"),
        graded("phase:middlegame", -25, "C"),
        graded("phase:endgame", -60, "C"),
        cls("demand:forcing", { insufficient: true, decisions: 90 }),
      ] as never,
      combined: [graded("demand:quiet", -286, "B")] as never,
    }), games);
    const axes = c.profile!.axes;
    expect(axes.map((a) => a.id)).toEqual([...CARD_AXES]);
    expect(axes.map((a) => [a.id, a.kind, a.state, a.direction, a.position, a.band])).toEqual([
      ["phase:opening", "performance", "confirmed", "high", 0.6, [0.1, 1]],
      ["demand:forcing", "performance", "insufficient", undefined, 0, undefined],
      // Grade C still shows where the estimate sits, with no direction word.
      ["phase:endgame", "performance", "unresolved", undefined, -0.2, [-0.7, 0.3]],
      ["aggression", "style", "confirmed", "high", 0.6, [0.273, 0.927]],
      ["demand:quiet", "performance", "suggestive", "low", -0.953, [-1, -0.453]],
    ]);
    expect(axes[0]).toMatchObject({ gap: 180, ci95: [30, 330], grade: "A", detectableGap: 230, decisions: 600 });
    expect(axes[3].drivers.map((d) => `${d.id}:${d.more}`)).toEqual(["check:true"]);
  });

  it("marks performance axes missing when the class was not computed", () => {
    const axes = playerCard(report({ style: allNeutralStyle() }), games).profile!.axes;
    expect(axes.filter((a) => a.kind === "performance").every((a) => a.state === "missing" && a.position === 0 && !a.band)).toBe(true);
    expect(axes.find((a) => a.id === "aggression")).toMatchObject({ state: "neutral", position: 0, band: [-0.327, 0.327] });
  });

  it("builds aggression from checks, captures, advances, attacked squares and king-side pawn pushes", () => {
    expect(AGGRESSION_COMPONENTS.map(([a, sign]) => `${a}:${sign}`)).toEqual([
      "check:1", "capture:1", "advance:1", "to_attacked_square:1", "king_side_pawn_move:1",
    ]);
    const restrained = playerCard(report({ style: allNeutralStyle([trait("advance", -0.02, -2.5, { trait: false })]) }), games)
      .profile!.axes.find((a) => a.id === "aggression")!;
    expect(restrained).toMatchObject({ state: "suggestive", direction: "low", position: -0.417 });
  });

  it("classifies a pawn-light knight-heavy player as manoeuvrer instead of no clear type", () => {
    const style = allNeutralStyle([
      trait("pawn_move", -0.05, -3.8),
      trait("knight_move", 0.03, 3.4),
    ]);
    const c = playerCard(report({ style }), games);
    expect(c.profile!.type).toBe("manoeuvrer");
    expect(c.profile!.traits.map((t) => `${t.attribute}:${t.more}`)).toEqual(["pawn_move:false", "knight_move:true"]);
  });

  it("assigns a clear board archetype to every single one of the 30 possible confirmed traits", () => {
    for (const attribute of STYLE_ATTRIBUTES) {
      for (const more of [true, false]) {
        const ty = classifyPlayerType([{ attribute, more, zControlled: more ? 3.5 : -3.5 }], undefined, true);
        expect(ty).toBeDefined();
        expect(ty).not.toBe("balanced");
        expect(ty).not.toBe("instinctive");
        expect(ty).not.toBe("deliberate");
      }
    }
  });

  it("drops fewer captures when fewer equal trades is present, and keeps at most three traits", () => {
    const style = allNeutralStyle([
      trait("pawn_move", -0.05, -4),
      trait("knight_move", 0.03, 3.5),
      trait("capture", -0.02, -3.4),
      trait("equal_trade", -0.02, -3.1),
      trait("rook_move", 0.01, 1, { trait: false }),
    ]);
    const c = playerCard(report({ style }), games);
    expect(c.profile!.type).toBe("manoeuvrer");
    expect(c.profile!.traits.map((t) => `${t.attribute}:${t.more}`)).toEqual(["pawn_move:false", "knight_move:true", "equal_trade:false"]);
  });

  it("damps opposing signals inside the aggression axis: deadlock settles to neutral, strong signal softens to suggestive", () => {
    const aggression = (style: StyleTrait[]) => playerCard(report({ style: allNeutralStyle(style) }), games).profile!.axes.find((a) => a.id === "aggression")!;
    // Deadlock: check (+3.4) vs capture (-3.2) -> score 3.4 - 1.6 = 1.8 (neutral).
    const deadlock = aggression([trait("check", 0.03, 3.4), trait("capture", -0.03, -3.2)]);
    expect(deadlock).toMatchObject({ state: "neutral", z: 1.8, position: 0.3 });
    expect(deadlock.direction).toBeUndefined();
    // Dominant with a minor caveat: advance (+4.0) vs to_attacked_square (-2.2) -> 4.0 - 1.1 = 2.9 (suggestive).
    expect(aggression([trait("advance", 0.05, 4.0), trait("to_attacked_square", -0.02, -2.2, { trait: false })]))
      .toMatchObject({ state: "suggestive", direction: "high", z: 2.9 });
  });

  it("ignores opponent-only style anomalies while keeping genuine traits under a shared platform offset", () => {
    const style = allNeutralStyle([
      // Opponent-only anomaly: player matches Maia (z=0.2), opponents drifted (zOpponents=-4.2) -> ignored.
      trait("check", 0.04, 3.8, { z: 0.2, zOpponents: -4.2, trait: false }),
      // Shared platform offset: opponents drifted (-3.5), player went way further (-8.0) -> kept!
      trait("pawn_move", -0.05, -4.2, { z: -8.0, zOpponents: -3.5, trait: false }),
    ]);
    const p = playerCard(report({ style }), games).profile!;
    expect(p.axes.find((a) => a.id === "aggression")!).toMatchObject({ state: "neutral", z: 0 });
    expect(p.traits.map((t) => t.attribute)).toEqual(["pawn_move"]);
    expect(p.type).toBe("manoeuvrer");
  });

  it("reads pace from instant moves and per-phase move times, and classifies pace-only players", () => {
    const fast = playerCard(report({
      style: allNeutralStyle(),
      clock: { paired: [paired("share_moves_under_1_5s", 0.04, 3.2)], classes: [] },
    }), games).profile!;
    expect(fast.pace).toBe("faster");
    expect(fast.type).toBe("instinctive");

    // Slower middlegame time per move (positive time_per_move_middlegame -> slower -> low / inwards).
    const slow = playerCard(report({
      style: allNeutralStyle(),
      clock: { paired: [paired("time_per_move_middlegame", 2.4, 3.5)], classes: [] },
    }), games).profile!;
    expect(slow.pace).toBe("slower");
    expect(slow.type).toBe("deliberate");

    // Mild pace (|z| = 2.4): balanced overall type, pace not confirmed.
    const mild = playerCard(report({
      style: allNeutralStyle(),
      clock: { paired: [paired("time_per_move_middlegame", -1.5, -2.4)], classes: [] },
    }), games).profile!;
    expect(mild.pace).toBeUndefined();
    expect(mild.type).toBe("balanced");
  });

  it("calls a measured style with no trait balanced, and leaves type out when neither style nor pace exists", () => {
    expect(playerCard(report({ style: allNeutralStyle() }), games).profile!.type).toBe("balanced");
    expect(playerCard(report({ style: [], clock: { paired: [], classes: [] } }), games).profile!.type).toBeUndefined();
  });

  it("surfaces only A and B performance classes in profile.performance, dropping C and insufficient", () => {
    const p = playerCard(report({
      style: allNeutralStyle(),
      classes: [
        graded("phase:opening", 180, "A"),
        graded("phase:middlegame", -25, "C"),
        graded("phase:endgame", -286, "B"),
        cls("demand:forcing", { insufficient: true, decisions: 90 }),
      ] as never,
      combined: [graded("demand:quiet", -300, "A")] as never,
    }), games).profile!;
    expect(p.performance.map((x) => [x.id, x.state, x.direction, x.gap])).toEqual([
      ["phase:opening", "confirmed", "stronger", 180],
      ["phase:endgame", "suggestive", "weaker", -286],
      ["demand:quiet", "confirmed", "weaker", -300],
    ]);
  });

  it("rebuilds the same v3 player card from saved FolioData via cardFromFolio", () => {
    const r = report({
      style: allNeutralStyle([trait("pawn_move", -0.05, -3.8), trait("knight_move", 0.03, 3.4)]),
      classes: [graded("phase:endgame", -286, "B")] as never,
      clock: { paired: [paired("share_moves_under_1_5s", 0.05, 3.1)], classes: [] },
    });
    const direct = playerCard(r, games);
    const rebuilt = cardFromFolio({
      player: r.player,
      eloScale: { shown: "chesscom" },
      categories: r.categories,
      profile: r.profile,
      games: [
        { timeClass: "blitz", result: "win", color: "white", white: { rating: 1440 }, black: { rating: 1500 }, endTime: 100 },
        { timeClass: "blitz", result: "loss", color: "black", white: { rating: 1500 }, black: { rating: 1457 }, endTime: 300 },
        { timeClass: "blitz", result: "draw", color: "white", white: {}, black: {}, endTime: undefined },
        { timeClass: "rapid", result: "win", color: "white", white: { rating: 1600 }, black: { rating: 1500 }, endTime: 900 },
      ],
    });
    expect(rebuilt).toEqual(direct);
  });
});
