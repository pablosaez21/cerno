// Distance to mate for queen, rook or two rooks (with their king) against the bare king, computed here by
// value iteration over every placement: a mate tree needs hundreds of positions, too many to ask the public
// tablebase for politely. select.ts checks every textbook root against the Lichess tablebase.
import { Chess } from "chessops/chess";
import { parseFen } from "chessops/fen";
import { makeUci } from "chessops/util";
import { fenOf, playLine } from "../../src/core/chess";

const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];
const near = (a: number, b: number) => Math.abs((a & 7) - (b & 7)) <= 1 && Math.abs((a >> 3) - (b >> 3)) <= 1;
// RAYS[s][d]: squares from s in direction d
const RAYS = Array.from({ length: 64 }, (_, s) => DX.map((dx, d) => {
  const out: number[] = [];
  for (let x = (s & 7) + dx, y = (s >> 3) + DY[d]; x >= 0 && x < 8 && y >= 0 && y < 8; x += dx, y += DY[d]) out.push(y * 8 + x);
  return out;
}));
const KING = Array.from({ length: 64 }, (_, s) => RAYS[s].flatMap((r) => r.slice(0, 1)));

type Kind = "q" | "r" | "rr";
const tables = new Map<Kind, { W: Int8Array; B: Int8Array }>();
/** W: moves to mate, the strong side to move; B: 1 + moves to mate, the bare king to move (1 = mated); 0 = not within `max`. */
function table(kind: Kind, max: number) {
  const hit = tables.get(kind);
  if (hit) return hit;
  const two = kind === "rr", dirs = kind === "q" ? 8 : 4, nb = two ? 64 : 1;
  const ix = (K: number, k: number, a: number, b: number) => ((K * 64 + k) * 64 + a) * nb + (two ? b : 0);
  const W = new Int8Array(64 ** 3 * nb), B = new Int8Array(64 ** 3 * nb);
  const hits = (s: number, t: number, x: number, y: number) => {
    for (let d = 0; d < dirs; d++) for (const q of RAYS[s][d]) { if (q === t) return true; if (q === x || q === y) break; }
    return false;
  };
  // the bare king does not block (it is the one moving); a piece standing on `t` is the one captured
  const attacked = (K: number, t: number, a: number, b: number) =>
    near(K, t) || (a !== t && hits(a, t, K, two && b !== t ? b : -1)) || (two && b !== t && hits(b, t, K, a !== t ? a : -1));
  const each = (f: (K: number, k: number, a: number, b: number, i: number) => void) => {
    for (let K = 0; K < 64; K++) for (let k = 0; k < 64; k++) {
      if (near(K, k)) continue;
      for (let a = 0; a < 64; a++) {
        if (a === K || a === k) continue;
        if (!two) f(K, k, a, 0, ix(K, k, a, 0));
        else for (let b = 0; b < 64; b++) if (b !== K && b !== k && b !== a) f(K, k, a, b, ix(K, k, a, b));
      }
    }
  };
  for (let it = 1; it <= max; it++) {
    each((K, k, a, b, i) => {
      if (B[i]) return;
      let any = false, worst = 0;
      for (const q of KING[k]) {
        if (q === K || attacked(K, q, a, b)) continue;
        any = true;
        if (q === a || (two && q === b)) return;
        const v = W[ix(K, q, a, b)];
        if (!v) return;
        if (v > worst) worst = v;
      }
      if (!any && !attacked(K, k, a, b)) return; // stalemate
      if (worst + 1 === it) B[i] = it;
    });
    each((K, k, a, b, i) => {
      if (W[i] || attacked(K, k, a, b)) return;
      for (const q of KING[K]) if (q !== a && (!two || q !== b) && q !== k && !near(q, k) && B[ix(q, k, a, b)] === it) { W[i] = it; return; }
      for (let p = 0; p < (two ? 2 : 1); p++) {
        const s = p ? b : a, o = p ? a : two ? b : -1;
        for (let d = 0; d < dirs; d++) for (const q of RAYS[s][d]) {
          if (q === K || q === k || q === o) break;
          if (B[p ? ix(K, k, a, q) : ix(K, k, q, b)] === it) { W[i] = it; return; }
        }
      }
    });
  }
  const out = { W, B };
  tables.set(kind, out);
  return out;
}

/** The longest mate looked for: the textbook positions are at most four moves away and one more is allowed at each step. */
const MAX_MATE = 6;
function lookup(fen: string): { bare: boolean; n: number } | undefined {
  const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
  const strong = pos.board.white.size() > 1 ? "white" : "black";
  const flip = (s: number) => (strong === "white" ? s : s ^ 56);
  const K = flip(pos.board.kingOf(strong)!), k = flip(pos.board.kingOf(strong === "white" ? "black" : "white")!);
  const heavy = [...pos.board.queen, ...pos.board.rook];
  if (pos.board.occupied.size() !== heavy.length + 2 || !heavy.length) return undefined; // the piece is gone
  const kind: Kind = pos.board.queen.size() ? "q" : heavy.length === 2 ? "rr" : "r";
  const t = table(kind, MAX_MATE), [a, b] = heavy.map(flip);
  const i = kind === "rr" ? ((K * 64 + k) * 64 + a) * 64 + b : (K * 64 + k) * 64 + a;
  const bare = pos.turn !== strong;
  return { bare, n: (bare ? t.B : t.W)[i] };
}
/** Every move of the strong side with the length of the mate after it (1 = it mates); undefined: it lets the win go; Infinity: longer than the table. */
export function mateMoves(fen: string): { uci: string; mate: number | undefined }[] {
  const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
  const out: { uci: string; mate: number | undefined }[] = [];
  for (const [from, dests] of pos.allDests()) for (const to of dests) {
    const uci = makeUci({ from, to });
    const next = playLine(fen, [uci]).positions[1];
    const v = lookup(fenOf(next))!.n;
    const drops = next.isStalemate() || [...next.allDests()].some(([, ds]) => [...ds].some((q) => next.board.get(q)));
    // two rooks: losing one still wins with the other, but not by this mate; it counts as letting it go
    out.push({ uci, mate: v || (drops ? undefined : Infinity) });
  }
  return out.sort((x, y) => (x.mate ?? 1e9) - (y.mate ?? 1e9) || (x.uci < y.uci ? -1 : 1));
}
/** The bare king's longest defence, or undefined if it is mated. */
export function longestDefence(fen: string): string | undefined {
  const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap();
  let best: { uci: string; n: number } | undefined;
  for (const [from, dests] of pos.allDests()) for (const to of dests) {
    const uci = makeUci({ from, to });
    const n = lookup(fenOf(playLine(fen, [uci]).positions[1]))?.n || Infinity;
    if (!best || n > best.n || (n === best.n && uci < best.uci)) best = { uci, n };
  }
  return best?.uci;
}
