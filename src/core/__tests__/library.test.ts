import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { fenOf, playLine, positionFromFen, toStdUci } from "../chess";
import { CLASSIC_ENDGAMES, isMateTheme, isQuickestTheme } from "../../../scripts/library/classic-endgames";
import { longestDefence, mateMoves } from "../../../scripts/library/mate-tables";
import {
  attackingMove,
  takesFreePiece,
  LOW_ENDGAME_BELOW,
  LOW_QUEEN_MAX,
  MATE_SLACK,
  mateAcceptCap,
  bandForGame,
  bandForPuzzle,
  FINE_SHARE_MAX,
  FINE_THRESHOLD,
  hitsWeakF,
  HOLD_WINDOW,
  LOSS_THRESHOLD,
  ACCEPT_TOLERANCE,
  bandFor,
  bandById,
  categoriesFor,
  CHESSCOM_RAPID_TO_LICHESS_RAPID,
  defaultOrder,
  DIFFICULTY,
  endgameAcceptCap,
  isFreeQuietMove,
  isOpenFileMove,
  isOutpostMove,
  isWorstPieceMove,
  MASTERY,
  MIXED_FROM,
  showsTheme,
  STRATEGY_MAX_GAP,
  worstPieceGain,
  fenKey,
  judgeMove,
  replyTo,
  LIBRARY_BANDS,
  lichessRapidFor,
  lichessWindow,
  maiaEloFor,
  puzzleWindow,
  SERIES_SIZE,
  TARGET_SIZE,
  type LibraryBandFile,
  type LibraryItem,
} from "../library";

describe("bands", () => {
  it("cover 600 to 2000 Chess.com rapid in seven contiguous bands of 200", () => {
    expect(LIBRARY_BANDS).toHaveLength(7);
    expect(LIBRARY_BANDS[0].lo).toBe(600);
    expect(LIBRARY_BANDS.at(-1)!.hi).toBe(2000);
    for (let i = 1; i < LIBRARY_BANDS.length; i++) expect(LIBRARY_BANDS[i].lo).toBe(LIBRARY_BANDS[i - 1].hi);
    for (const b of LIBRARY_BANDS) expect(b.hi - b.lo).toBe(200);
  });
  it("place a rating in its band; edges go up; ends are clipped", () => {
    expect(bandFor(1199).id).toBe("1000-1200");
    expect(bandFor(1200).id).toBe("1200-1400");
    expect(bandFor(300).id).toBe("600-800");
    expect(bandFor(2400).id).toBe("1800-2000");
  });
  it("regime cuts at 800, 1200 and 1600; strategy from 1200", () => {
    expect(LIBRARY_BANDS.map((b) => b.regime)).toEqual([1, 2, 2, 3, 3, 4, 4]);
    expect(categoriesFor(bandById("1000-1200"))).toContain("opening");
    expect(categoriesFor(bandById("1200-1400"))).toEqual(["attack", "defense", "endgame", "mixed", "strategy"]);
  });
  it("no clue starts at 1000; the theme is shown and series are mastered below 1200", () => {
    expect(MIXED_FROM).toBe(1000);
    expect(categoriesFor(bandById("800-1000"))).toEqual(["attack", "defense", "endgame", "opening"]);
    expect(categoriesFor(bandById("1000-1200"))).toEqual(["attack", "defense", "endgame", "mixed", "opening"]);
    expect(LIBRARY_BANDS.filter(showsTheme).map((b) => b.id)).toEqual(["600-800", "800-1000", "1000-1200"]);
    expect(MASTERY).toEqual({ share: 0.85, seconds: 15 });
  });
  it("endgames: at most three moves and a quarter of the legal moves keep the verdict", () => {
    expect(endgameAcceptCap(4)).toBe(1);
    expect(endgameAcceptCap(9)).toBe(2);
    expect(endgameAcceptCap(14)).toBe(3);
    // the 1200-1400 queen ending that accepted 8 of 33 moves
    expect(endgameAcceptCap(33)).toBe(3);
  });
  it("map Chess.com rapid to Lichess rapid through the ChessGoals pairs", () => {
    for (const [c, l] of CHESSCOM_RAPID_TO_LICHESS_RAPID) expect(lichessRapidFor(c)).toBe(l);
    expect(lichessWindow(bandById("1200-1400"))).toEqual([1575, 1725]);
    expect(maiaEloFor(bandById("1200-1400"))).toBe(1650);
    // monotone, also where it extrapolates below 815
    const xs = LIBRARY_BANDS.flatMap((b) => [b.lo, b.hi]);
    for (let i = 1; i < xs.length; i++) expect(lichessRapidFor(xs[i])).toBeGreaterThanOrEqual(lichessRapidFor(xs[i - 1]));
  });
  it("puzzle window is the declared hypothesis H1", () => {
    expect(puzzleWindow(bandById("1200-1400"))).toEqual([1275, 1775]);
  });
  it("order puts defence first in every band", () => {
    for (const b of LIBRARY_BANDS) expect(defaultOrder(b)[0]).toBe("defense");
    expect(defaultOrder(bandById("1200-1400"))).toEqual(["defense", "mixed", "attack", "endgame", "strategy"]);
  });
});

const base = { id: "t", category: "attack" as const, show: [], tags: [], source: { kind: "puzzle" as const, id: "x", rating: 1500 } };

describe("each position belongs to one band", () => {
  it("a puzzle goes to the band whose window has its middle nearest", () => {
    // middles of the windows: 1079, 1229, 1377, 1525, 1670, 1814.5, 1966.5
    expect(bandForPuzzle(700).id).toBe("600-800");
    expect(bandForPuzzle(1291).id).toBe("800-1000");
    expect(bandForPuzzle(1326).id).toBe("1000-1200");
    expect(bandForPuzzle(1563).id).toBe("1200-1400"); // p:0n6Hp, once in three bands
    expect(bandForPuzzle(1650).id).toBe("1400-1600");
    expect(bandForPuzzle(1451).id).toBe("1000-1200"); // a tie goes to the lower band
    expect(bandForPuzzle(2500).id).toBe("1800-2000");
  });
  it("a game goes to the band of its players' mean rating, the edge to the upper one", () => {
    expect(bandForGame(1500, 1510).id).toBe("1000-1200");
    expect(bandForGame(1575, 1575).id).toBe("1200-1400");
    expect(bandForGame(2169, 2169).id).toBe("1800-2000");
  });
  it("each textbook ending has one band; from 1400 king and pawn only for the two finer ideas of 1800-2000", () => {
    expect(new Set(CLASSIC_ENDGAMES.map((c) => c.id)).size).toBe(CLASSIC_ENDGAMES.length);
    expect(new Set(CLASSIC_ENDGAMES.map((c) => c.fen)).size).toBe(CLASSIC_ENDGAMES.length);
    for (const c of CLASSIC_ENDGAMES) if (bandById(c.band).lo >= 1400 && !["triangulation", "shouldering"].includes(c.theme)) expect(c.fen.split(" ")[0], c.id).toMatch(/[qrnb]/i);
    for (const c of CLASSIC_ENDGAMES) if (isMateTheme(c.theme)) expect(bandById(c.band).lo, c.id).toBeLessThan(LOW_ENDGAME_BELOW);
  });
});

const MATE_THREAT = { fen: "3r1rk1/2p2p2/p5pp/1p2n3/1P6/P1P3Nq/2B1QP2/R4RK1 b - - 1 32", move: "e5g4" };
describe("a best move that attacks is not a defence", () => {
  it("own mate threat: ...Ng4 with the queen on h3 (g:DmY0i911:64)", () => {
    expect(attackingMove(MATE_THREAT.fen, MATE_THREAT.move, [MATE_THREAT.move])).toBe("mate_threat");
  });
  it("check, and two pawns or more won along the line", () => {
    expect(attackingMove("4k3/8/8/8/8/8/4P3/R3K3 w - - 0 1", "a1a8", ["a1a8"])).toBe("check");
    expect(attackingMove("4k3/8/8/3r4/8/2N5/8/4K3 w - - 0 1", "c3d5", ["c3d5"])).toBe("wins");
  });
  it("a recapture or an even trade is still a defence", () => {
    expect(attackingMove("4k3/2p5/3p4/8/8/8/3PP3/4K3 w - - 0 1", "e2e4", ["e2e4", "d6d5", "e4d5"])).toBeUndefined();
    expect(attackingMove("4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1", "e4d5", ["e4d5"])).toBeUndefined();
  });
});

describe("elementary mates", () => {
  // queen and rook only: the two-rook table takes half a minute and is checked when the library is built
  const single = CLASSIC_ENDGAMES.filter((c) => c.theme === "mate_queen" || c.theme === "mate_rook");
  it("distance to mate: known positions, stalemate and a lost piece let the win go", () => {
    expect(mateMoves("7k/8/6K1/8/8/8/8/R7 w - - 0 1")[0]).toEqual({ uci: "a1a8", mate: 1 });
    // Qf7 stalemates the king on h8; Qg7 mates
    const q = mateMoves("7k/8/6K1/8/5Q2/8/8/8 w - - 0 1");
    expect(q.find((m) => m.uci === "f4f7")!.mate).toBeUndefined();
    expect(q[0].mate).toBe(1);
    expect(mateMoves("6k1/8/8/6K1/8/3Q4/8/8 w - - 0 1").filter((m) => m.mate === undefined).map((m) => m.uci)).toEqual(["d3h7"]);
    expect(longestDefence("R6k/8/6K1/8/8/8/8/8 b - - 0 1")).toBeUndefined();
  });
  it("every queen and rook position: two to four moves from mate, few right first moves", () => {
    expect(single.length).toBeGreaterThanOrEqual(12);
    for (const c of single) {
      const moves = mateMoves(c.fen), best = moves[0].mate!;
      expect(best, c.id).toBeGreaterThanOrEqual(2);
      expect(best, c.id).toBeLessThanOrEqual(4);
      expect(moves.filter((m) => m.mate !== undefined && m.mate <= best + MATE_SLACK).length, c.id).toBeLessThanOrEqual(mateAcceptCap(moves.length));
    }
  });
  it("a slower win is near, letting the win go loses", () => {
    const fen = "6k1/8/8/6K1/8/3Q4/8/8 w - - 0 1";
    const e: LibraryItem = { ...base, category: "endgame", fen, format: "accept", accept: ["g5g6"], mateIn: 2, tree: { [fenKey(fen)]: { ok: ["g5g6"], spoils: ["d3h7"] } } };
    expect(judgeMove(e, "g5g6", 0, fen)).toBe("right");
    expect(judgeMove(e, "d3a3", 0, fen)).toBe("near");
    expect(judgeMove(e, "d3h7", 0, fen)).toBe("loses");
  });
});

describe("an ending is not a loose piece", () => {
  it("a rook nobody defends (g:K0DuzRjH:87)", () => {
    expect(takesFreePiece("r7/7p/1K6/6p1/8/5P1k/8/R7 w - - 0 44", "a1a8")).toBe(true);
  });
  it("a trade into a pawn ending is technique (g:ZDQovZVG:94), and so is taking a pawn or a quiet move", () => {
    expect(takesFreePiece("8/8/8/2kp4/R3r3/PK6/8/8 b - - 0 47", "e4a4")).toBe(false);
    expect(takesFreePiece("5rk1/8/6pK/R7/6P1/8/5P2/8 w - - 0 49", "h6g6")).toBe(false);
    expect(takesFreePiece("5rk1/8/6pK/R7/6P1/8/5P2/8 w - - 0 49", "a5a6")).toBe(false);
  });
});

describe("hold rule (defence, safe opening, no clue)", () => {
  it("fine sits between Lichess's inaccuracy and blunder lines, and the window is neither lost nor won", () => {
    expect(ACCEPT_TOLERANCE).toBeLessThan(FINE_THRESHOLD);
    expect(FINE_THRESHOLD).toBeLessThan(LOSS_THRESHOLD);
    expect(FINE_THRESHOLD).toBe(10);
    expect(HOLD_WINDOW).toEqual([35, 80]);
    expect(FINE_SHARE_MAX).toBeCloseTo(1 / 3);
  });
  it("a fine move is right, a near one is not", () => {
    const it2: LibraryItem = { ...base, fen: "rnbqkb1r/pppp1ppp/5n2/4p3/3PP3/2N5/PPP2PPP/R1BQKBNR b KQkq - 2 3", format: "accept", accept: ["e5d4"], fine: ["d7d6", "f8d6"], near: ["d7d5", "b8c6"], refute: {} };
    expect(judgeMove(it2, "e5d4")).toBe("right");
    expect(judgeMove(it2, "d7d6")).toBe("fine");
    expect(judgeMove(it2, "b8c6")).toBe("near");
    expect(judgeMove(it2, "h7h5")).toBe("loses");
  });
  it("weak_f7 counts the opponent's plies only", () => {
    // 1000-1200 opening g:zoVFe1Y8: Nxd4? Qxd4 Qxd4 Nxd4 Kf2: the mover's own king going to f2 is not an attack on it
    expect(hitsWeakF(["d8d4", "d1d4", "c6d4", "e1f2"], "white")).toBe(false);
    expect(hitsWeakF(["c4f7", "e8f7", "f3e5", "f7e8"], "black")).toBe(true);
    expect(hitsWeakF(["a1a2", "b1b2", "c1c2", "d1d2", "e1f7"], "black")).toBe(false);
  });
});

describe("judgeMove", () => {
  it("line: any mate is right on the last move, other moves are wrong", () => {
    const it2: LibraryItem = { ...base, fen: "6k1/5ppp/8/8/8/8/8/RR4K1 w - - 0 1", format: "line", line: ["a1a8"] };
    expect(judgeMove(it2, "a1a8")).toBe("right");
    expect(judgeMove(it2, "b1b8")).toBe("right");
    expect(judgeMove(it2, "a1a7")).toBe("wrong");
  });
  it("line: a right move before the end continues", () => {
    const it2: LibraryItem = { ...base, fen: "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", format: "line", line: ["a1a7", "g8f8", "a7a8"] };
    expect(judgeMove(it2, "a1a7", 0)).toBe("continue");
    expect(judgeMove(it2, "a1a6", 0)).toBe("wrong");
    expect(judgeMove(it2, "a7a8", 1)).toBe("right");
  });
  it("accept and choice", () => {
    const a: LibraryItem = { ...base, category: "defense", fen: "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", format: "accept", accept: ["g1f1", "g1h1"] };
    expect(judgeMove(a, "g1h1")).toBe("right");
    expect(judgeMove(a, "a1a8")).toBe("wrong");
    const c: LibraryItem = { ...base, category: "strategy", fen: "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", format: "choice", options: ["a1a7", "a1d1", "g1f1"], answer: "a1d1" };
    expect(judgeMove(c, "a1d1")).toBe("right");
    expect(judgeMove(c, "a1a7")).toBe("wrong");
    expect(judgeMove(c, "g1h1")).toBe("off"); // not an option: ignored, not a miss
  });
  it("accept: near and loses only when every other move was classified", () => {
    const a: LibraryItem = { ...base, category: "defense", fen: "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", format: "accept", accept: ["g1f1"], near: ["g1h1"], refute: { a1a8: [] } };
    expect(judgeMove(a, "g1f1")).toBe("right");
    expect(judgeMove(a, "g1h1")).toBe("near");
    expect(judgeMove(a, "a1a2")).toBe("loses");
    expect(judgeMove({ ...a, near: undefined }, "a1a2")).toBe("wrong");
  });
  it("endgame tree: verdict-keeping moves continue or end, others change the verdict", () => {
    const fen = "8/8/8/3k4/8/2K5/3P4/8 w - - 0 1";
    const after = "8/8/8/2k5/8/3K4/3P4/8 w - - 2 2";
    const e: LibraryItem = { ...base, category: "endgame", fen, format: "accept", accept: ["c3d3"], tree: { [fenKey(fen)]: { ok: ["c3d3"], reply: { c3d3: "d5c5" } }, [fenKey(after)]: { ok: ["d3e4"] } } };
    expect(judgeMove(e, "c3d3", 0, fen)).toBe("continue");
    expect(replyTo(e, "c3d3", 0, fen)).toBe("d5c5");
    expect(judgeMove(e, "c3b3", 0, fen)).toBe("loses");
    expect(judgeMove(e, "d3e4", 1, after)).toBe("right");
  });
});

describe("strategy theme rules", () => {
  it("open file: a rook leaves a closed file for an open one", () => {
    const fen = "4k3/ppp2ppp/8/8/8/8/PPP2PPP/R3K3 w - - 0 1";
    expect(isOpenFileMove(fen, "a1d1")).toBe(true);
    expect(isOpenFileMove(fen, "a1b1")).toBe(false);
  });
  it("outpost: defended by a pawn, no enemy pawn can attack it", () => {
    expect(isOutpostMove("4k3/pp3ppp/3p4/8/4P3/2N5/PP3PPP/4K3 w - - 0 1", "c3d5")).toBe(true);
    // a black pawn on c7 can still come to c6
    expect(isOutpostMove("4k3/ppp2ppp/3p4/8/4P3/2N5/PP3PPP/4K3 w - - 0 1", "c3d5")).toBe(false);
    // own half
    expect(isOutpostMove("4k3/pp3ppp/3p4/8/4P3/2N5/PP3PPP/4K3 w - - 0 1", "c3e2")).toBe(false);
  });
  it("worst piece: the least mobile piece gains 3+ squares", () => {
    const fen = "4k3/8/8/8/8/8/8/N3K2R w - - 0 1";
    expect(isWorstPieceMove(fen, "a1b3")).toBe(true);
    expect(worstPieceGain(fen, "a1b3")).toEqual([2, 6]);
    expect(isWorstPieceMove(fen, "h1h5")).toBe(false);
  });
  it("a strategy answer is a free quiet move, not a forced retreat", () => {
    // the supervisor's 1200-1400 position 8: the bishop on f3 is attacked by the knight on e5
    const fen = "r2q1rk1/ppp2pb1/3p2pp/4n3/1Q2P3/2N2B2/PPP2PPP/R4RK1 w - - 0 1";
    expect(isFreeQuietMove(fen, "f3e2")).toBe(false);
    expect(isFreeQuietMove(fen, "a1d1")).toBe(true);
    expect(isFreeQuietMove(fen, "b4d6")).toBe(false); // capture
    expect(isFreeQuietMove("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2", "e5d6")).toBe(false);
    // attacked by a more valuable piece but defended: free
    expect(isFreeQuietMove("4k3/8/8/3q4/8/4N3/3P4/4K3 w - - 0 1", "e3c4")).toBe(true);
    // attacked by a more valuable piece and undefended: forced
    expect(isFreeQuietMove("4k3/8/8/8/8/3qN3/8/4K3 w - - 0 1", "e3c4")).toBe(false);
    expect(STRATEGY_MAX_GAP).toBe(15);
  });
});

/* ---------- the shipped data: every band file that exists ---------- */
const DIR = path.join(process.cwd(), "public/folio/library");
const files = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => /^\d+-\d+\.json$/.test(f)) : [];

function legalMoves(fen: string): string[] {
  const pos = positionFromFen(fen);
  const out: string[] = [];
  for (const [from, ds] of pos.allDests()) for (const to of ds) {
    const promo = pos.board.get(from)?.role === "pawn" && (to >> 3 === 7 || to >> 3 === 0);
    for (const p of promo ? (["queen", "knight", "rook", "bishop"] as const) : [undefined]) out.push(toStdUci(pos, { from, to, promotion: p }));
  }
  return out;
}

describe("library data", () => {
  it("no position is in two bands, textbook endings included", () => {
    const where = new Map<string, string>(), repeated: string[] = [];
    for (const f of files) {
      const data = JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")) as LibraryBandFile;
      for (const items of Object.values(data.categories)) for (const x of items!) for (const key of [x.id, x.fen.split(" ").slice(0, 4).join(" ")]) {
        const other = where.get(key);
        if (other && other !== data.band) repeated.push(`${x.id}: ${other} and ${data.band}`);
        where.set(key, data.band);
      }
    }
    expect(repeated).toEqual([]);
  });

  it("index lists the seven bands and marks the built ones", () => {
    const ix = JSON.parse(fs.readFileSync(path.join(DIR, "index.json"), "utf8")) as { bands: { id: string; built: boolean }[] };
    expect(ix.bands.map((b) => b.id)).toEqual(LIBRARY_BANDS.map((b) => b.id));
    for (const b of ix.bands) expect(b.built).toBe(files.includes(`${b.id}.json`));
    expect(files).toContain("1200-1400.json");
  });

  for (const f of files) {
    const data = JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")) as LibraryBandFile;
    const band = bandById(data.band);
    it(`${f}: declares its sources, filters and order`, () => {
      expect(data.version).toBe(1);
      expect(data.sources.engine).toMatch(/Stockfish/);
      expect(data.built).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(data.filters.acceptTolerance).toBe(ACCEPT_TOLERANCE);
      expect(data.filters.bestWinWindow).toBe(HOLD_WINDOW.join("-"));
      expect(data.filters.fineThreshold).toBe(FINE_THRESHOLD);
      for (const c of Object.keys(data.categories)) expect(categoriesFor(band)).toContain(c);
      expect(data.order?.every((c) => c in data.categories)).toBe(true);
    });
    it(`${f}: every position is legal and every answer is a legal move`, () => {
      const seen = new Set<string>(), fens = new Set<string>();
      for (const [cat, items] of Object.entries(data.categories)) {
        const T = TARGET_SIZE[band.regime][cat as keyof (typeof TARGET_SIZE)[1]];
        expect(items!.length).toBeLessThanOrEqual(T as number);
        for (const it2 of items!) {
          expect(seen.has(it2.id), it2.id).toBe(false);
          seen.add(it2.id);
          const key = it2.fen.split(" ").slice(0, 4).join(" ");
          expect(fens.has(key), `duplicate position ${it2.id}`).toBe(false);
          fens.add(key);
          expect(() => positionFromFen(it2.fen)).not.toThrow();
          if (it2.format === "line") {
            expect(it2.line!.length % 2).toBe(1);
            expect(playLine(it2.fen, it2.line!).moves).toHaveLength(it2.line!.length);
            expect(it2.source.kind).toBe("puzzle");
            // the board only promotes to a queen
            for (const u of it2.line!.filter((_, i) => i % 2 === 0)) expect(u.length === 4 || u[4] === "q", `${it2.id} ${u}`).toBe(true);
          } else if (it2.format === "accept") {
            expect(it2.accept!.some((a) => a.length === 4 || a[4] === "q"), `${it2.id}: no move the board can play`).toBe(true);
            for (const a of it2.accept!) expect(playLine(it2.fen, [a]).moves, `${it2.id} ${a}`).toHaveLength(1);
            if (it2.played) expect(it2.accept).not.toContain(it2.played);
            // the line shown as the solution starts with the move given as the solution
            expect(it2.show[0], it2.id).toBe(it2.accept![0]);
            if (cat === "endgame") {
              expect(["win", "draw"]).toContain(it2.verdict);
              expect(it2.accept!.length, `${it2.id}: too many moves keep it`).toBeLessThanOrEqual(it2.mateIn ? mateAcceptCap(it2.legal!) : endgameAcceptCap(it2.legal!));
              // near only where slower wins were told apart
              const slowable = it2.source.kind === "classic" && (isMateTheme(it2.source.theme) || isQuickestTheme(it2.source.theme));
              expect(!!(it2.mateIn || it2.quickest), it2.id).toBe(slowable);
              for (const n of Object.values(it2.tree!)) expect(!!n.spoils, it2.id).toBe(slowable);
            }
          } else {
            expect(it2.options!.length).toBe(3);
            expect(new Set(it2.options).size).toBe(3);
            expect(it2.options).toContain(it2.answer);
            for (const o of it2.options!) expect(playLine(it2.fen, [o]).moves).toHaveLength(1);
            for (const o of it2.options!) if (o !== it2.answer) {
              expect(it2.evals![it2.answer!] - it2.evals![o]).toBeGreaterThanOrEqual(DIFFICULTY.choiceGap);
              expect(it2.evals![it2.answer!] - it2.evals![o], `${it2.id}: a tactical gap`).toBeLessThanOrEqual(STRATEGY_MAX_GAP);
            }
            expect(isFreeQuietMove(it2.fen, it2.answer!), `${it2.id}: forced or forcing answer`).toBe(true);
            if (it2.tags.includes("worst_piece")) expect(it2.mobility).toEqual(worstPieceGain(it2.fen, it2.answer!));
          }
          expect(it2.show.length === 0 || playLine(it2.fen, it2.show).moves.length > 0).toBe(true);
          if (it2.maia && it2.format !== "choice") {
            // a textbook idea most players miss is there to be learnt: only the easy end applies (mates keep both)
            if (it2.source.kind !== "classic" || it2.mateIn) expect(it2.maia.pRight).toBeGreaterThanOrEqual(DIFFICULTY.min);
            expect(it2.maia.pRight).toBeLessThanOrEqual(DIFFICULTY.max);
          }
        }
      }
    });
    it(`${f}: every legal move of a classified position is accepted, fine, near or loses`, () => {
      for (const items of Object.values(data.categories)) for (const it2 of items!) {
        if (!it2.near) continue;
        const legal = new Set(legalMoves(it2.fen));
        const acc = new Set(it2.accept), fine = new Set(it2.fine ?? []), near = new Set(it2.near), lose = new Set(Object.keys(it2.refute ?? {}));
        for (const u of fine) expect(acc.has(u) || near.has(u) || lose.has(u), `${it2.id} ${u}`).toBe(false);
        for (const u of near) expect(acc.has(u) || lose.has(u), `${it2.id} ${u}`).toBe(false);
        for (const u of lose) expect(acc.has(u), `${it2.id} ${u}`).toBe(false);
        for (const u of legal) expect(acc.has(u) || fine.has(u) || near.has(u) || lose.has(u), `${it2.id}: ${u} not classified`).toBe(true);
      }
    });
    it(`${f}: endgame trees start at the position and only hold legal moves`, () => {
      for (const it2 of data.categories.endgame ?? []) {
        expect(it2.tree, it2.id).toBeDefined();
        expect(it2.tree![fenKey(it2.fen)].ok.sort()).toEqual([...it2.accept!].sort());
        for (const [k, node] of Object.entries(it2.tree!)) {
          const legal = new Set(legalMoves(`${k} 0 1`));
          for (const u of node.ok) expect(legal.has(u), `${it2.id} ${u}`).toBe(true);
          for (const [u, r] of Object.entries(node.reply ?? {})) {
            expect(node.ok).toContain(u);
            const after = fenOf(playLine(`${k} 0 1`, [u]).positions.at(-1)!);
            expect(new Set(legalMoves(after)).has(r), `${it2.id} reply ${r}`).toBe(true);
          }
        }
        expect(Object.keys(it2.tree!).length).toBeLessThanOrEqual(it2.mateIn ? 400 : 24);
      }
    });
    it(`${f}: the notes say how much of the dump each part comes from`, () => {
      expect(/first 1\.2 GB(; strategy, first 4 GB)?\)/.exec(data.sources.games ?? "")?.[1] !== undefined).toBe(!!data.categories.strategy);
    });
    it(`${f}: the app's engine re-checked every position that is not a tablebase one, and agreed`, () => {
      const n = Object.entries(data.categories).filter(([c]) => c !== "endgame").reduce((s, [, xs]) => s + xs!.length, 0);
      const [, agree, checked] = /verify\.ts: (\d+)\/(\d+) agree/.exec(JSON.stringify(data.sources)) ?? [];
      expect(+checked).toBeGreaterThanOrEqual(n);
      expect(agree).toBe(checked);
    });
    it(`${f}: series go from easy to hard, one position per game, no side over 60%`, () => {
      const games = new Set<string>();
      for (const [cat, items] of Object.entries(data.categories)) {
        const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
        // endgames: textbook positions first, then game positions; each part goes from easy to hard
        const parts = cat === "endgame" ? [items!.filter((x) => x.source.kind === "classic"), items!.filter((x) => x.source.kind !== "classic")] : [items!];
        if (cat === "endgame") expect(items!.slice(0, parts[0].length).every((x) => x.source.kind === "classic"), "classics first").toBe(true);
        for (const part of parts) {
          const q = part.map((x) => x.maia?.pRight ?? 0.5);
          for (let s = 1; s * SERIES_SIZE < q.length; s++) expect(mean(q.slice((s - 1) * SERIES_SIZE, s * SERIES_SIZE)), `${cat} series ${s}`).toBeGreaterThanOrEqual(mean(q.slice(s * SERIES_SIZE, (s + 1) * SERIES_SIZE)));
        }
        if (cat === "strategy") {
          const lost = items!.map((x) => Math.max(...Object.values(x.evals!)) < HOLD_WINDOW[0]);
          expect(lost, "nearly lost positions close the category").toEqual([...lost].sort((a, b) => +a - +b));
          for (const l of [false, true]) {
            const q = items!.filter((_, i) => lost[i] === l).map((x) => x.maia!.pRight);
            expect(q, "strategy runs strictly from easy to hard").toEqual([...q].sort((a, b) => b - a));
          }
        }
        if (cat === "endgame") {
          const themes = parts[0].map((x) => (x.source as { theme: string }).theme).filter((x) => !isMateTheme(x));
          expect(new Set(themes).size, "one textbook position per idea, mates aside").toBe(themes.length);
          for (const x of items!) for (const u of x.show) expect(u.length === 4 || u[4] === "q" || x.verdict === "win", `${x.id} shows ${u}`).toBe(true);
        }
        const white = items!.filter((x) => x.fen.split(" ")[1] === "w").length;
        // the quota is per pick list; mixed joins three of them, so it gets one position of slack each
        const slack = cat === "mixed" ? 3 : 0;
        expect(white, cat).toBeLessThanOrEqual(Math.ceil(items!.length * 0.6) + slack);
        expect(items!.length - white, cat).toBeLessThanOrEqual(Math.ceil(items!.length * 0.6) + slack);
        for (const it2 of items!) {
          const g = it2.source.kind === "game" ? it2.source.id : it2.source.kind === "puzzle" ? it2.source.game : undefined;
          if (!g) continue;
          expect(games.has(g), `${it2.id}: game ${g} used twice`).toBe(false);
          games.add(g);
        }
      }
    });
    it(`${f}: hold rule: best move inside the window, fine moves outside accept, right moves at most a third`, () => {
      for (const cat of ["defense", "opening", "mixed"]) for (const it2 of (data.categories as Record<string, LibraryItem[]>)[cat] ?? []) {
        if (it2.format !== "accept" || it2.source.kind !== "game") continue;
        expect(it2.bestWin, it2.id).toBeDefined();
        expect(it2.bestWin!, it2.id).toBeGreaterThanOrEqual(HOLD_WINDOW[0]);
        expect(it2.bestWin!, it2.id).toBeLessThanOrEqual(HOLD_WINDOW[1]);
        for (const u of it2.fine ?? []) { expect(it2.accept, it2.id).not.toContain(u); expect(it2.near ?? [], it2.id).not.toContain(u); }
        if (it2.played) expect([...(it2.accept ?? []), ...(it2.fine ?? [])], it2.id).not.toContain(it2.played);
        if (!it2.tags.includes("nothing")) expect(((it2.accept ?? []).length + (it2.fine ?? []).length) / it2.legal!, it2.id).toBeLessThanOrEqual(FINE_SHARE_MAX + 1e-9);
      }
    });
    it(`${f}: every puzzle is in the band nearest its rating, every game in its players' band`, () => {
      for (const items of Object.values(data.categories)) for (const it2 of items!) {
        if (it2.source.kind === "puzzle") expect(bandForPuzzle(it2.source.rating).id, it2.id).toBe(band.id);
        if (it2.source.kind === "game") expect(bandForGame(it2.source.elo, it2.source.eloOppo).id, it2.id).toBe(band.id);
      }
    });
    it(`${f}: no defence or safe opening whose best move attacks`, () => {
      for (const cat of ["defense", "opening"] as const) for (const it2 of data.categories[cat] ?? []) expect(attackingMove(it2.fen, it2.accept![0], it2.show), it2.id).toBeUndefined();
    });
    if (band.lo < LOW_ENDGAME_BELOW) it(`${f}: half the endings are textbook or pawn endings, with elementary mates and few queen endings from games`, () => {
      const xs = data.categories.endgame!;
      expect(xs.filter((x) => x.source.kind === "classic" || x.tags.includes("pawn_ending")).length).toBeGreaterThanOrEqual(xs.length / 2);
      expect(xs.filter((x) => x.source.kind === "game" && x.tags.includes("queen_ending")).length).toBeLessThanOrEqual(LOW_QUEEN_MAX);
      for (const theme of ["mate_queen", "mate_rook", "mate_ladder"]) expect(xs.some((x) => x.source.kind === "classic" && x.source.theme === theme), theme).toBe(true);
    });
    it(`${f}: no ending is solved by taking a loose piece`, () => {
      for (const it2 of data.categories.endgame ?? []) expect(it2.accept!.some((u) => takesFreePiece(it2.fen, u)), it2.id).toBe(false);
    });
    it(`${f}: weak_f7 only where the opponent's line hits f7 (f2)`, () => {
      for (const it2 of (data.categories as Record<string, LibraryItem[]>).opening ?? []) {
        expect(it2.tags.includes("weak_f7"), it2.id).toBe(hitsWeakF(it2.refutation ?? [], it2.fen.split(" ")[1] === "w" ? "white" : "black"));
      }
    });
    it.skipIf(band.regime > 2)(`${f}: below 1200 every position with its theme on show has a computed theme`, () => {
      for (const [cat, items] of Object.entries(data.categories)) if (cat !== "mixed")
        for (const it2 of items!) expect(it2.tags.some((t) => !t.endsWith("_ending")), it2.id).toBe(true);
    });
    it(`${f}: a mate in one has no other theme than the mate`, () => {
      for (const items of Object.values(data.categories)) for (const it2 of items!) if (it2.format === "line" && it2.line!.length === 1 && it2.tags.includes("mate"))
        expect(it2.tags.filter((t) => t !== "mate" && t !== "back_rank_mate"), it2.id).toEqual([]);
    });
    it(`${f}: tags come from the computed list`, () => {
      const known = new Set(["mate", "fork", "free_piece", "back_rank_mate", "promotion", "material", "threat", "trap", "nothing", "weak_f7", "open_file", "outpost", "worst_piece", "hold", "convert", "pawn_ending", "rook_ending", "minor_ending", "queen_ending"]);
      for (const items of Object.values(data.categories)) for (const it2 of items!) for (const t of [...it2.tags, ...(it2.refutationTags ?? [])]) expect(known.has(t), t).toBe(true);
    });
  }
});
