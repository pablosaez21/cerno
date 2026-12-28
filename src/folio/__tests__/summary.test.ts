import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

// Load the same dictionaries (including the study and player card entries) as the page.
const context = { window: { F: { M: {}, route() {} } } };
for (const script of ["labels", "i18n", "cerno", "card"]) {
  runInNewContext(readFileSync(resolve(__dirname, "../../../public/folio", script + ".js"), "utf8"), context);
}
const copy = runInNewContext("window.FOLIO_I18N", context);

describe("study summaries", () => {
  it("keeps the player, count and last game date together, including undated PGNs", () => {
    expect(copy.es["cover.last"]({ user: "alice", n: 12, date: "3 mar 2026" }))
      .toBe("Incluye 12 partidas de alice hasta el 3 mar 2026.");
    expect(copy.en["cover.last"]({ user: "alice", n: 1 })).toBe("It covers 1 game by alice.");
    expect(copy.es["cover.last"]({ user: "alice", n: 1 })).toBe("Incluye 1 partida de alice.");
  });

  it("includes the time classes and record even when the site and dates are unavailable", () => {
    const tc = copy.es["tc.line"]({ blitz: 4, rapid: 1 });
    expect(copy.es["toc.meta"]({ tc, record: "+3 =1 −1" }))
      .toBe("Jugaste 4 partidas blitz y 1 partida rápida con un balance de +3 =1 −1.");
    expect(copy.en["toc.meta"]({ tc: "5 blitz games", site: "Lichess", dates: "3 Mar 2026" }))
      .toBe("You played 5 blitz games on Lichess (3 Mar 2026).");
  });

  it("keeps the counts and detectable gap in the player card sentences", () => {
    expect(copy.es["pc.record.blitz"]({ n: 5, of: " (8 en total)", w: 3, d: 1, l: 1 }))
      .toBe("En 5 partidas de blitz (8 en total), ganaste 3, empataste 1 y perdiste 1.");
    expect(copy.en["pc.numsPerf"]({ n: 42, grade: "B", det: 90 }))
      .toBe("These 42 moves give a grade of B and can detect a gap as small as 90 Elo.");
  });
});
