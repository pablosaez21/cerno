// Fact sheets for the written explanations (public/folio/library/why/): for every exercise, what
// each move of its line does, what the opponent threatens, what the tempting wrong moves lose and
// what else the opponent could answer. Everything here is computed (rules on the board, native
// Stockfish, the band file); the writer may only say what its sheet says, and why.ts checks it.
// Usage: npx tsx scripts/library/facts.ts <out dir> [band ...]     (engine results: see cache-files.ts)
import fs from "node:fs";
import path from "node:path";
import "../background";
import { attacks } from "chessops/attacks";
import type { Chess } from "chessops/chess";
import type { NormalMove, Role, Square } from "chessops/types";
import { makeSquare } from "chessops/util";
import { fenOf, materialBalance, opposite, PIECE_VALUE, playLine, positionFromFen, sanOf, toStdUci } from "../../src/core/chess";
import { LIBRARY_BANDS, type LibraryBandFile, type LibraryItem } from "../../src/core/library";
import { attackersOf } from "../../src/core/tactics";
import type { Color } from "../../src/core/types";
import type { WhyLines } from "../../src/core/why";
import { EnginePoolNative, type Line } from "./tools";

const [out, ...only] = process.argv.slice(2);
const NODES = Number(process.env.NODES ?? 130_000); // side lines only: the answers were verified far deeper
const pool = new EnginePoolNative(path.join(out, "engine.jsonl"), Number(process.env.WORKERS ?? 6));

const NAME: Record<Role, string> = { pawn: "peón", knight: "caballo", bishop: "alfil", rook: "torre", queen: "dama", king: "rey" };
const SIDE: Record<Color, string> = { white: "blancas", black: "negras" };
const at = (p: Chess, s: Square) => `${NAME[p.board.get(s)!.role]} de ${makeSquare(s)}`;

function pieces(p: Chess, c: Color): string {
  const order: Role[] = ["king", "queen", "rook", "bishop", "knight", "pawn"];
  return order.map((r) => [r, [...p.board.pieces(c, r)].map(makeSquare)] as const).filter(([, s]) => s.length).map(([r, s]) => `${NAME[r]} ${s.join(" ")}`).join(", ");
}
/** Pieces of `c` (no king) attacked and either undefended or attacked by something cheaper. */
function loose(p: Chess, c: Color): string[] {
  const res: string[] = [];
  for (const s of p.board[c]) {
    const pc = p.board.get(s)!;
    if (pc.role === "king") continue;
    const by = attackersOf(p, s, opposite(c));
    if (!by.length) continue;
    const defended = attackersOf(p, s, c).length > 0;
    const cheaper = by.some((a) => p.board.get(a)!.role !== "king" && PIECE_VALUE[p.board.get(a)!.role] < PIECE_VALUE[pc.role]);
    if (!defended || cheaper) res.push(`${at(p, s)} (lo ataca ${by.map((a) => at(p, a)).join(" y ")}${defended ? "; está defendido, pero vale más que quien lo ataca" : "; no lo defiende nadie"})`);
  }
  return res;
}
/** What one move does, in words, from the board alone. */
function describe(before: Chess, after: Chess, m: NormalMove): string[] {
  const me = before.turn, foe = opposite(me), pc = before.board.get(m.from)!, res: string[] = [];
  const std = toStdUci(before, m), to = after.board.get(m.to)?.color === me && pc.role !== "king" ? m.to : ([...after.board.pieces(me, "king")][0] as Square);
  const target = before.board.get(m.to);
  if (pc.role === "king" && target?.color === me) return [std[2] === "g" ? "enroque corto" : "enroque largo"];
  const ep = pc.role === "pawn" && !target && makeSquare(m.from)[0] !== makeSquare(m.to)[0];
  res.push(`${NAME[pc.role]} de ${makeSquare(m.from)} a ${makeSquare(m.to)}${target ? `, captura ${NAME[target.role]}` : ep ? ", captura un peón al paso" : ""}${m.promotion ? `, corona ${NAME[m.promotion]}` : ""}`);
  if (after.isCheckmate()) return [...res, `ES JAQUE MATE. ${mateWhy(after)}`];
  if (after.isStalemate()) return [...res, "ES AHOGADO (tablas)"];
  if (after.isCheck()) {
    const k = [...after.board.pieces(foe, "king")][0] as Square, by = attackersOf(after, k, me);
    let n = 0;
    for (const [, d] of after.allDests()) n += d.size();
    res.push(`jaque${by.some((s) => s !== to) ? (by.length > 1 ? " doble" : " a la descubierta") : ""} (lo da ${by.map((s) => at(after, s)).join(" y ")}); el rival tiene ${n} ${n === 1 ? "única respuesta legal" : "respuestas legales"}`);
  }
  const hits = [...attacks(after.board.get(to)!, to, after.board.occupied)].filter((s) => after.board.get(s)?.color === foe && after.board.get(s)!.role !== "king" && (after.board.get(s)!.role !== "pawn" || !attackersOf(after, s, foe).length));
  if (hits.length) res.push(`desde ahí ataca: ${hits.map((s) => at(after, s) + (attackersOf(after, s, foe).length ? " (defendido)" : " (sin defensa)")).join(", ")}`);
  const guards = [...attacks(after.board.get(to)!, to, after.board.occupied)].filter((s) => after.board.get(s)?.color === me && after.board.get(s)!.role !== "king" && attackersOf(before, s, foe).length);
  if (guards.length) res.push(`defiende: ${guards.map((s) => at(after, s)).join(", ")}`);
  // lines opened for the pieces behind
  for (const s of after.board[me]) {
    const r = after.board.get(s)!;
    if (s === to || !["bishop", "rook", "queen"].includes(r.role)) continue;
    const b = before.board.get(s);
    if (!b || b.role !== r.role) continue;
    const was = attacks(b, s, before.board.occupied), now = attacks(r, s, after.board.occupied);
    const opened = [...now].filter((x) => !was.has(x) && x !== m.from && after.board.get(x)?.color === foe && after.board.get(x)!.role !== "king");
    if (opened.length) res.push(`abre línea: ${at(after, s)} pasa a atacar ${opened.map((x) => at(after, x)).join(", ")}`);
  }
  return res;
}
/** Why it is mate: who gives check, who guards that piece, and what keeps the king from each square. */
function mateWhy(p: Chess): string {
  const foe = p.turn, me = opposite(foe), k = [...p.board.pieces(foe, "king")][0] as Square, by = attackersOf(p, k, me);
  const without = p.board.occupied.without(k);
  const cells = [...attacks({ role: "king", color: foe }, k, p.board.occupied)].map((s) => {
    const q = p.board.get(s);
    if (q?.color === foe) return `${makeSquare(s)}: la ocupa su ${NAME[q.role]}`;
    return `${makeSquare(s)}: la controla ${attackersOf(p, s, me, without).filter((a) => a !== s).map((a) => at(p, a)).join(" y ")}`;
  });
  return `Da jaque: ${by.map((s) => at(p, s) + (attackersOf(p, s, me).length ? ` (protegida por ${attackersOf(p, s, me).map((a) => at(p, a)).join(" y ")})` : "")).join(" y ")}. Casillas del rey de ${makeSquare(k)}: ${cells.join("; ")}`;
}
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);
function walk(fen: string, ucis: string[], me: Color, max = 8) {
  const { positions, moves } = playLine(fen, ucis.slice(0, max)), base = materialBalance(positions[0], me);
  return moves.map((m, i) => ({
    n: i + 1, side: SIDE[positions[i].turn], san: sanOf(fenOf(positions[i]), ucis[i])!, does: describe(positions[i], positions[i + 1], m as NormalMove),
    material: signed(materialBalance(positions[i + 1], me) - base), pos: positions[i + 1],
  }));
}
/** A line in one string: "Qxf7+ (dama de h5 a f7, captura peón; jaque ...) Kd8 ... | material +3". */
function short(fen: string, ucis: string[], me: Color, max = 6): string {
  const w = walk(fen, ucis, me, max);
  return w.map((x) => `${x.san} [${x.side}: ${x.does.filter((d) => !d.startsWith("defiende")).join("; ")}]`).join("  ") + `  => material para quien resuelve: ${w.length ? w[w.length - 1].material : "0"}`;
}
const pct = (l: Line) => ("mate" in l.score && l.score.mate !== undefined ? (l.score.mate > 0 ? `da mate en ${l.score.mate}` : `le dan mate en ${-l.score.mate}`) : `${Math.round(l.win)}% de opciones`);

/** The same lines as moves, for the checker: what the writer was allowed to talk about. */
const lines: Record<string, WhyLines> = {};

async function sheet(it: LibraryItem, category: string) {
  const start = positionFromFen(it.fen), me = start.turn;
  const line = it.format === "line" ? it.line! : it.show;
  const answer = it.format === "line" ? line[0] : it.format === "choice" ? it.answer! : it.accept![0];
  const legal: string[] = [];
  for (const [from, d] of start.allDests()) for (const to of d) legal.push(toStdUci(start, { from, to }));
  const endgame = category === "endgame";
  const steps = walk(it.fen, line, me);
  const known: WhyLines = (lines[it.id] = { wrong: {}, other: [] });

  // what the opponent would do if it were their move
  let threat: string | undefined;
  if (!start.isCheck() && !endgame) {
    const f = it.fen.split(" ");
    f[1] = f[1] === "w" ? "b" : "w"; f[3] = "-";
    try {
      const [l] = await pool.analyse(f.join(" "), { multipv: 1, nodes: NODES });
      if (l) known.pass = { fen: f.join(" "), line: l.pv.slice(0, 5) };
      if (l) threat = `${short(f.join(" "), l.pv, me, 5)}  (el rival quedaría con ${pct(l)})`;
    } catch { /* the pass leaves an illegal position */ }
  }
  // tempting wrong moves; a mate that is not the solution's (promoting to a rook) is not wrong
  const wrong: Record<string, string> = {};
  const add = (u: string, l: string[], note = "") => { const s = sanOf(it.fen, u); if (s && !s.endsWith("#") && !wrong[s]) { wrong[s] = short(it.fen, [u, ...l], me) + note; known.wrong[s] = [u, ...l].slice(0, 6); } };
  if (it.played && it.refutation?.length) add(it.played, it.refutation, "  (es la jugada que se hizo en la partida)");
  if (it.format === "choice") for (const o of it.options!) if (o !== answer) { const [l] = await pool.analyse(it.fen, { multipv: 1, nodes: NODES, moves: [o] }); if (l) add(o, l.pv.slice(1), `  (${pct(l)}; la buena, ${Math.round(it.evals![answer])}%)`); }
  if (it.format !== "choice") {
    const good = new Set([...(it.accept ?? [answer]), ...(it.fine ?? []), ...(it.near ?? [])]);
    const top = await pool.analyse(it.fen, { multipv: endgame ? 12 : 4, nodes: NODES * 2 });
    for (const l of top.filter((x) => !good.has(x.uci)).slice(0, it.played ? 1 : 2)) add(l.uci, l.pv.slice(1), `  (${pct(l)})`);
  }
  // what else the opponent could answer on the way
  const other: Record<string, string> = {};
  if (!endgame || it.mateIn) for (let i = 0; i + 1 < steps.length && i < (it.format === "line" ? 5 : 1); i += 2) {
    const fen = fenOf(steps[i].pos);
    if (steps[i].does.some((d) => d.includes("única respuesta"))) continue;
    const alt = (await pool.analyse(fen, { multipv: 3, nodes: NODES })).filter((l) => l.uci !== line[i + 1]).slice(0, 2);
    known.other.push(...alt.map((l) => [...line.slice(0, i + 1), ...l.pv.slice(0, 4)]));
    if (alt.length) other[`en vez de ${steps[i + 1].n}. ${steps[i + 1].san}`] = alt.map((l) => short(fen, l.pv, me, 4)).join("   ///   ");
  }
  return {
    id: it.id, category, tags: it.tags, theme: it.source.kind === "classic" ? it.source.theme : undefined,
    toMove: SIDE[me], white: pieces(start, "white"), black: pieces(start, "black"), fen: it.fen,
    inCheck: start.isCheck() || undefined, materialNow: `${signed(materialBalance(start, me))} para quien resuelve`,
    looseMine: loose(start, me), looseTheirs: loose(start, opposite(me)),
    verdict: it.verdict && { win: "ganada con juego exacto", draw: "tablas con juego exacto", loss: "perdida" }[it.verdict], mateIn: it.mateIn,
    alsoGood: (it.accept ?? []).slice(1).map((u) => sanOf(it.fen, u)), fine: (it.fine ?? []).map((u) => sanOf(it.fen, u)), legal: it.legal,
    mustExplain: it.format === "line" ? steps.length : undefined,
    moves: steps.map((s) => ({ n: s.n, side: s.side, san: s.san, does: s.does.join("; "), materialSoFar: s.material, looseAfter: [...loose(s.pos, "white").map((x) => "blancas: " + x), ...loose(s.pos, "black").map((x) => "negras: " + x)].join(" | ") || undefined })),
    ifOpponentCouldMoveNow: threat, wrong, otherReplies: Object.keys(other).length ? other : undefined,
  };
}

fs.mkdirSync(out, { recursive: true });
for (const { id } of LIBRARY_BANDS) {
  if (only.length && !only.includes(id)) continue;
  const data = JSON.parse(fs.readFileSync(`public/folio/library/${id}.json`, "utf8")) as LibraryBandFile;
  const jobs = Object.entries(data.categories).flatMap(([c, items]) => items!.map((it) => sheet(it, c)));
  const sheets = await Promise.all(jobs);
  fs.writeFileSync(path.join(out, `${id}.json`), JSON.stringify(sheets, null, 1));
  fs.writeFileSync(path.join(out, `${id}.lines.json`), JSON.stringify(Object.fromEntries(sheets.map((s) => [s.id, lines[s.id]]))));
  console.log(id, sheets.length);
}
pool.stop();
