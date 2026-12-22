// Stage 3 of the exercise library: picks the final positions of a band from the qualified ones,
// re-checks each with a deeper search, and writes public/folio/library/<band>.json.
// Usage: npx tsx scripts/library/select.ts <band> <work dir> [--dump "<dump names>"]
// Deterministic: ties are broken by a hash of the position id.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import readline from "node:readline";
import { fenOf, playLine, positionFromFen, toStdUci } from "../../src/core/chess";
import {
  ACCEPT_TOLERANCE, attackingMove, bandById, bandForGame, bandForPuzzle, categoriesFor, defaultOrder, DIFFICULTY, DIFFICULTY_TARGET, endgameAcceptCap, fenKey, FINE_SHARE_MAX, FINE_THRESHOLD, hitsWeakF, HOLD_WINDOW, STRATEGY_MAX_GAP, LOW_ENDGAME_BELOW, LOW_QUEEN_MAX, MATE_SLACK, mateAcceptCap, takesFreePiece, worstPieceGain, isMateAfter, LIBRARY_BANDS, lichessWindow, LOSS_THRESHOLD, maiaEloFor, puzzleWindow, SERIES_SIZE, TARGET_SIZE,
  type EndgameNode, type LibraryBandFile, type LibraryCategory, type LibraryItem, type LibraryTag,
} from "../../src/core/library";
import { CLASSIC_ENDGAMES, isMateTheme, isQuickestTheme } from "./classic-endgames";
import { longestDefence, mateMoves } from "./mate-tables";
import { EnginePoolNative, fitsRegime, flip, hash, Maia, practical, Tablebase } from "./tools";

const [bandId, work] = process.argv.slice(2);
const band = bandById(bandId);
const MAIA_ELO = maiaEloFor(band);
const engine = new EnginePoolNative(path.join(work, "cache", "engine.jsonl"));
const DEEP = Number(process.env.DEEP_NODES ?? 4_000_000);
/** Budget for classifying every other legal move of an "accept" item (near / loses + refutation). */
const MOVE_NODES = Number(process.env.MOVE_NODES ?? 1_000_000);
const tb = new Tablebase(path.join(work, "cache", "tablebase-select.jsonl"));
const PUZZLE_CSV = process.env.PUZZLE_CSV ?? "";
const read = (f: string) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const turn = (fen: string) => fen.split(" ")[1];
const legalCount = (fen: string) => {
  const pos = positionFromFen(fen);
  let n = 0;
  for (const [, d] of pos.allDests()) n += d.size();
  return n;
};
const inWindow = (p: number) => p >= DIFFICULTY.min && p <= DIFFICULTY.max;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- loose JSONL rows from analyse.ts; the built file is typed (LibraryItem) and checked by the data tests
type Q = Record<string, any> & { id: string };
const report: Record<string, unknown> = {};

/* ---------- deep re-checks ---------- */
async function deepLine(x: Q): Promise<boolean> {
  let cur = x.fen as string;
  const line = x.line as string[];
  // the board promotes to a queen only: a line that needs an under-promotion could not be played
  if (line.some((u, i) => i % 2 === 0 && u.length === 5 && u[4] !== "q")) return false;
  for (let k = 0; k < line.length; k += 2) {
    const [a, b] = await engine.analyse(cur, { multipv: 2, nodes: DEEP });
    const last = k >= line.length - 1;
    const mate = last && isMateAfter(cur, line[k]);
    if (!mate && a.uci !== line[k]) return false;
    if (!mate && b && b.win > a.win - 20) return false;
    cur = fenOf(playLine(cur, line.slice(k, k + 2)).positions.at(-1)!);
  }
  return true;
}
/** Accept set at depth: the same moves within tolerance (the quick set may only shrink). */
async function deepAccept(x: Q): Promise<{ ok: boolean; accept: { uci: string; win: number }[]; show: string[] }> {
  const fen = x.fen as string;
  const n = legalCount(fen);
  const lines = await engine.analyse(fen, { multipv: Math.min(n, Math.max(8, (x.accept?.length ?? 0) + 4)), nodes: DEEP });
  const best = lines[0];
  const complete = lines.length >= n || lines[lines.length - 1].win < best.win - ACCEPT_TOLERANCE;
  if (!complete) return { ok: false, accept: [], show: [] };
  const show = best.pv.slice(0, 8); // the line shown is the deep search's: its first move is the best of the accepted ones
  const accept = lines.filter((l) => l.win >= best.win - ACCEPT_TOLERANCE).map((l) => ({ uci: l.uci, win: l.win }));
  if (x.played && accept.some((a) => a.uci === x.played)) return { ok: false, accept, show };
  // the board promotes to a queen only
  if (!accept.some((a) => a.uci.length === 4 || a.uci[4] === "q")) return { ok: false, accept, show };
  return { ok: true, accept, show };
}
const choiceChecks: Record<string, number> = {};
async function deepChoice(x: Q): Promise<{ ok: boolean; evals: Record<string, number> }> {
  const evals: Record<string, number> = {};
  for (const o of x.options as { uci: string }[]) {
    const [l] = await engine.analyse(x.fen, { multipv: 1, nodes: DEEP, moves: [o.uci] });
    evals[o.uci] = l.win;
  }
  const best = evals[x.best];
  // every other option clearly worse, but not by a tactical margin
  const gaps = Object.entries(evals).filter(([u]) => u !== x.best).map(([, w]) => best - w);
  const why = gaps.some((g) => g < DIFFICULTY.choiceGap) ? "gap_under_8_at_depth" : gaps.some((g) => g > STRATEGY_MAX_GAP) ? "gap_over_15_at_depth" : "kept";
  choiceChecks[why] = (choiceChecks[why] ?? 0) + 1;
  const ok = Object.entries(evals).every(([u, w]) => u === x.best || (best - w >= DIFFICULTY.choiceGap && best - w <= STRATEGY_MAX_GAP));
  return { ok, evals };
}

/* ---------- every other legal move of an "accept" item: near (< LOSS_THRESHOLD) or loses, with its line ---------- */
function legalUcis(fen: string): string[] {
  const pos = positionFromFen(fen);
  const out: string[] = [];
  for (const [from, ds] of pos.allDests()) for (const to of ds) {
    const piece = pos.board.get(from);
    const promo = piece?.role === "pawn" && (to >> 3 === 7 || to >> 3 === 0);
    for (const p of promo ? (["queen", "knight", "rook", "bishop"] as const) : [undefined]) out.push(toStdUci(pos, { from, to, promotion: p }));
  }
  return out;
}
async function classify(fen: string, accept: string[], bestWin: number): Promise<{ near: string[]; refute: Record<string, string[]>; drops: number[]; drop: Record<string, number> }> {
  const others = legalUcis(fen).filter((u) => !accept.includes(u));
  const res = await Promise.all(others.map((u) => engine.analyse(fen, { multipv: 1, nodes: MOVE_NODES, moves: [u] })));
  const near: string[] = [], refute: Record<string, string[]> = {}, drops: number[] = [], byMove: Record<string, number> = {};
  others.forEach((u, i) => {
    const l = res[i][0];
    const drop = bestWin - l.win;
    drops.push(drop); byMove[u] = drop;
    if (drop < LOSS_THRESHOLD) near.push(u);
    else refute[u] = l.pv.slice(1, 6);
  });
  return { near, refute, drops, drop: byMove };
}

/* ---------- endgames: up to three decisions, the opponent playing the tablebase's most tenacious defence ---------- */
const MAX_DECISIONS = 3, MAX_NODES = 24;
async function tbKeep(fen: string) {
  const r = await tb.probe(fen);
  const v = practical(r.category);
  return { v, ok: r.moves.filter((m) => flip(practical(m.category)) === v).map((m) => m.uci), legal: r.moves.length, r };
}
/** Elementary mates: right is the shortest mate or `MATE_SLACK` moves longer, by the distance to mate (`mate-tables.ts`). */
function mateKeep(fen: string, left?: number) {
  const moves = mateMoves(fen);
  const best = moves[0].mate;
  if (!best || !Number.isFinite(best)) throw new Error(`no mate within the table for ${fen}`);
  const within = left ?? best + MATE_SLACK;
  return { ok: moves.filter((m) => m.mate !== undefined && m.mate <= within).map((m) => m.uci), spoils: moves.filter((m) => m.mate === undefined).map((m) => m.uci), mateIn: best, legal: moves.length };
}
/**
 * The whole mate, followed to the end against the longest defence. The spare move is for the exercise,
 * not for each step: whoever takes the longer way must then play the shortest one.
 */
function mateTree(fen: string): { tree: Record<string, EndgameNode>; ok: string[]; legal: number; decisions: number; mateIn: number; accepted: number[]; show: string[] } {
  const tree: Record<string, EndgameNode> = {};
  const accepted: number[] = [];
  const root = mateKeep(fen);
  let decisions = 0;
  // breadth first, so a position met twice keeps the larger number of moves left
  const queue: { f: string; left: number }[] = [{ f: fen, left: root.mateIn + MATE_SLACK }];
  for (let i = 0; i < queue.length; i++) {
    const { f, left } = queue[i];
    if (tree[fenKey(f)]) continue;
    const k = mateKeep(f, left);
    const node: EndgameNode = { ok: k.ok, spoils: k.spoils };
    tree[fenKey(f)] = node;
    accepted.push(k.ok.length);
    decisions = Math.max(decisions, root.mateIn + MATE_SLACK - left + 1);
    const reply: Record<string, string> = {};
    for (const u of k.ok) {
      const after = fenOf(playLine(f, [u]).positions.at(-1)!);
      const r = longestDefence(after);
      if (!r) continue; // mate
      reply[u] = r;
      queue.push({ f: fenOf(playLine(after, [r]).positions.at(-1)!), left: left - 1 });
    }
    if (Object.keys(reply).length) node.reply = reply;
  }
  const show: string[] = [];
  for (let f = fen; ; ) {
    const u = mateKeep(f).ok[0];
    show.push(u);
    const after = fenOf(playLine(f, [u]).positions.at(-1)!);
    const r = longestDefence(after);
    if (!r) break;
    show.push(r);
    f = fenOf(playLine(after, [r]).positions.at(-1)!);
  }
  return { tree, ok: root.ok, legal: root.legal, decisions, mateIn: root.mateIn, accepted, show };
}
/** Themes where the way matters: right is the shortest win or one move longer; the other winning moves are only slower. */
async function quickKeep(fen: string) {
  const k = await tbKeep(fen);
  const won = k.r.moves.filter((m) => k.ok.includes(m.uci) && m.dtm != null);
  const best = Math.min(...won.map((m) => Math.abs(m.dtm!)));
  if (k.v !== "win" || !won.length) return { ...k, ok: [] as string[] };
  return { ...k, ok: won.filter((m) => Math.abs(m.dtm!) <= best + 2 * MATE_SLACK).sort((x, y) => Math.abs(x.dtm!) - Math.abs(y.dtm!)).map((m) => m.uci), spoils: k.r.moves.filter((m) => !k.ok.includes(m.uci)).map((m) => m.uci) };
}
async function endgameTree(fen: string, keep: (f: string) => Promise<Awaited<ReturnType<typeof tbKeep>> & { spoils?: string[] }> = tbKeep): Promise<{ verdict: string; tree: Record<string, EndgameNode>; ok: string[]; legal: number; decisions: number }> {
  const root = await keep(fen);
  const tree: Record<string, EndgameNode> = {};
  let count = 0, deepest = 0;
  const apply = (f: string, u: string) => fenOf(playLine(f, [u]).positions.at(-1)!);
  async function grow(f: string, depth: number): Promise<boolean> {
    const k = depth === 0 ? root : await keep(f);
    if (k.v !== root.v || !k.ok.length) return false;
    // a later step that almost any move solves is not a decision: stop before it
    if (depth > 0 && k.ok.length > endgameAcceptCap(k.legal)) return false;
    if (count >= MAX_NODES) return false;
    const node: EndgameNode = { ok: k.ok, ...(k.spoils ? { spoils: k.spoils } : {}) };
    tree[fenKey(f)] = node;
    count++;
    deepest = Math.max(deepest, depth + 1);
    if (depth + 1 >= MAX_DECISIONS) return true;
    const reply: Record<string, string> = {};
    for (const u of k.ok) {
      const after = apply(f, u);
      const rr = await tb.probe(after);
      if (!rr.moves.length) continue; // mate or stalemate ends it
      const best = rr.moves[0].uci; // the API lists the defender's moves best first
      if (await grow(apply(after, best), depth + 1)) reply[u] = best;
    }
    if (Object.keys(reply).length) node.reply = reply;
    return true;
  }
  await grow(fen, 0);
  return { verdict: root.v, tree, ok: root.ok, legal: root.legal, decisions: deepest };
}

/** The tablebase's best line from a position (the API lists moves best first). */
async function tbLine(fen: string, plies: number): Promise<string[]> {
  const out: string[] = [];
  let f = fen;
  while (out.length < plies) {
    const ms = (await tb.probe(f)).moves;
    // among promotions with the same result, the queen (in a draw the server may list a bishop first)
    const m = (ms.find((x) => ms[0].uci.length === 5 && x.category === ms[0].category && x.uci === `${ms[0].uci.slice(0, 4)}q`) ?? ms[0])?.uci;
    if (!m) break;
    out.push(m);
    f = fenOf(playLine(f, [m]).positions.at(-1)!);
  }
  return out;
}

/* ---------- Lichess puzzle -> its game, so no two positions of the band come from one game ---------- */
async function puzzleGames(ids: Set<string>): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!PUZZLE_CSV || !ids.size) return out;
  const z = spawn("zstd", ["-dc", PUZZLE_CSV]);
  const rl = readline.createInterface({ input: z.stdout });
  for await (const line of rl) {
    const c = line.indexOf(",");
    const id = line.slice(0, c);
    if (!ids.has(id)) continue;
    const m = /lichess\.org\/(?:game\/)?([A-Za-z0-9]{8})/.exec(line);
    if (m) out.set(id, m[1]);
    if (out.size === ids.size) { z.kill(); break; }
  }
  return out;
}

/* ---------- difficulty targets with quotas ---------- */
const COLOR_CAP = 0.6;
let gameOfPuzzle = new Map<string, string>();
const gameOf = (x: Q) => (x.source?.kind === "game" ? x.source.id : gameOfPuzzle.get(String(x.id).replace(/^p:/, "")) ?? x.id);
async function pickToTargets(pool: Q[], n: number, o: {
  diff: (x: Q) => number; easy: number; hard: number; tagOf?: (x: Q) => string; tagCap?: number | ((tag: string) => number);
  check: (x: Q) => Promise<Q | null>; used: Set<string>; usedGames: Set<string>; bias?: (x: Q) => number;
  /** Positions already in the category (endgame classics): they count toward the colour quota. */
  pre?: Q[];
  /** Second choice: picked only for the places the rest of the pool leaves empty, and the first to go when the colour cap trims. */
  last?: (x: Q) => boolean;
}): Promise<Q[]> {
  if (n <= 0) return [];
  const targets = n === 1 ? [(o.easy + o.hard) / 2] : Array.from({ length: n }, (_, i) => o.easy - ((o.easy - o.hard) * i) / (n - 1));
  const out: Q[] = [];
  // counts include positions being checked, so a batch cannot overshoot a quota
  const tagN: Record<string, number> = {}, colorN: Record<string, number> = {};
  const tried = new Set<string>(), busyGames = new Set<string>();
  const bump = (x: Q, d: number) => { const tg = o.tagOf?.(x); if (tg) tagN[tg] = (tagN[tg] ?? 0) + d; colorN[turn(x.fen)] = (colorN[turn(x.fen)] ?? 0) + d; };
  for (const x of o.pre ?? []) colorN[turn(x.fen)] = (colorN[turn(x.fen)] ?? 0) + 1;
  const colorCap = Math.ceil((n + (o.pre?.length ?? 0)) * COLOR_CAP);
  const choose = (tg: number, last: boolean): Q | undefined => {
    let bestX: Q | undefined, bestD = Infinity;
    for (const x of pool) {
      if (o.used.has(x.id) || tried.has(x.id) || o.usedGames.has(gameOf(x)) || busyGames.has(gameOf(x))) continue;
      if (!last && o.last?.(x)) continue;
      const tag = o.tagOf?.(x);
      if (tag && o.tagCap && (tagN[tag] ?? 0) >= Math.ceil(n * (typeof o.tagCap === "function" ? o.tagCap(tag) : o.tagCap))) continue;
      if ((colorN[turn(x.fen)] ?? 0) >= colorCap) continue;
      const d = Math.abs(o.diff(x) - tg) + (o.bias?.(x) ?? 0);
      if (d < bestD || (d === bestD && bestX && hash(x.id) < hash(bestX.id))) { bestD = d; bestX = x; }
    }
    return bestX;
  };
  const PAR = Number(process.env.PICK_PARALLEL ?? 6);
  const empty: number[] = [];
  for (const last of o.last ? [false, true] : [false]) {
    const queue = last ? empty.splice(0) : [...targets];
    while (queue.length) {
      const batch: { tg: number; x: Q }[] = [];
      while (queue.length && batch.length < PAR) {
        const tg = queue.shift()!;
        const x = choose(tg, last);
        if (!x) { empty.push(tg); continue; } // nothing left for this target
        tried.add(x.id); busyGames.add(gameOf(x)); bump(x, 1);
        batch.push({ tg, x });
      }
      if (!batch.length) break;
      const res = await Promise.all(batch.map((b) => o.check(b.x)));
      batch.forEach((b, i) => {
        busyGames.delete(gameOf(b.x));
        const y = res[i];
        if (y) { out.push(y); o.used.add(b.x.id); o.usedGames.add(gameOf(b.x)); }
        else { bump(b.x, -1); queue.push(b.tg); }
      });
    }
  }
  // short of the target, the colour cap is that of the positions there are, not of those wanted
  for (;;) {
    const cap = Math.ceil((out.length + (o.pre?.length ?? 0)) * COLOR_CAP);
    const over = Object.keys(colorN).find((c) => colorN[c] > cap);
    const second = over ? out.findLastIndex((x) => turn(x.fen) === over && !!o.last?.(x)) : -1;
    const i = second >= 0 ? second : over ? out.findLastIndex((x) => turn(x.fen) === over) : -1;
    if (i < 0) break;
    const [x] = out.splice(i, 1);
    bump(x, -1); o.used.delete(x.id); o.usedGames.delete(gameOf(x));
  }
  return out;
}

/** Easy first (series 1 is the easiest); inside a series, no two neighbours share their main tag when a swap can avoid it. `strict`: no swaps. */
function easyFirst(items: LibraryItem[], strict = false): LibraryItem[] {
  const diff = (it: LibraryItem) => it.maia?.pRight ?? 0.5;
  const xs = [...items].sort((a, b) => diff(b) - diff(a) || hash(a.id) - hash(b.id));
  if (strict) return xs;
  const main = (it: LibraryItem) => it.tags[0] ?? "";
  for (let i = 1; i < xs.length; i++) {
    if (main(xs[i]) !== main(xs[i - 1])) continue;
    const end = Math.min(xs.length, Math.ceil((i + 1) / SERIES_SIZE) * SERIES_SIZE);
    for (let j = i + 1; j < end; j++) if (main(xs[j]) !== main(xs[i - 1])) { [xs[i], xs[j]] = [xs[j], xs[i]]; break; }
  }
  return xs;
}

const playable = (u: string) => u.length === 4 || u[4] === "q";

function toItem(x: Q, category: LibraryCategory): LibraryItem {
  const common = { id: x.id, category, fen: x.fen as string, tags: x.tags as LibraryTag[] };
  if (x.line) {
    const g = gameOfPuzzle.get(String(x.id).replace(/^p:/, ""));
    // mate in one: the theme is the mate, not the pieces the mating move happens to attack
    const tags = x.line.length === 1 && common.tags.includes("mate") ? common.tags.filter((t) => t === "mate" || t === "back_rank_mate") : common.tags;
    return {
      ...common, tags, format: "line", line: x.line, show: x.line,
      source: { kind: "puzzle", id: String(x.id).replace(/^p:/, ""), rating: x.rating, ...(g ? { game: g } : {}) },
      maia: { elo: MAIA_ELO, pRight: x.maiaLine },
    };
  }
  if (x.options) {
    const opts = (x.options as { uci: string }[]).map((o) => o.uci).sort((a, b) => hash(x.id + a) - hash(x.id + b));
    const mob = worstPieceGain(x.fen, x.best);
    return { ...common, format: "choice", options: opts, answer: x.best, show: x.show, evals: x.evals, source: x.source, maia: { elo: MAIA_ELO, pRight: x.maiaRight }, ...(mob && x.tags.includes("worst_piece") ? { mobility: mob } : {}) };
  }
  return {
    ...common, format: "accept", accept: (x.accept as ({ uci: string } | string)[]).map((a) => (typeof a === "string" ? a : a.uci)), show: x.show ?? [],
    played: x.played && (category !== "endgame" || !x.playedOk) ? x.played : undefined, refutation: x.refutation, refutationTags: x.refutationTags,
    legal: x.legal ?? legalCount(x.fen), verdict: x.verdict, source: x.source, maia: { elo: MAIA_ELO, pRight: x.maiaRight },
    ...(x.near ? { near: x.near, refute: x.refute } : {}), ...(x.fine ? { fine: x.fine, bestWin: x.bestWin } : {}), ...(x.tree ? { tree: x.tree } : {}), ...(x.mateIn ? { mateIn: x.mateIn } : {}), ...(x.quickest ? { quickest: true as const } : {}),
  };
}

const mean = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 100) / 100 : null);
const stats = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? { n: s.length, min: s[0], median: s[Math.floor(s.length / 2)], max: s[s.length - 1] } : { n: 0 };
};
function describe(items: LibraryItem[]) {
  const tags: Record<string, number> = {}, color: Record<string, number> = {};
  for (const it of items) { tags[it.tags[0] ?? "-"] = (tags[it.tags[0] ?? "-"] ?? 0) + 1; color[turn(it.fen)] = (color[turn(it.fen)] ?? 0) + 1; }
  const bySeries = Array.from({ length: Math.ceil(items.length / SERIES_SIZE) }, (_, s) => stats(items.slice(s * SERIES_SIZE, (s + 1) * SERIES_SIZE).map((it) => it.maia?.pRight ?? NaN)));
  return { n: items.length, pRight: stats(items.map((it) => it.maia?.pRight ?? NaN)), bySeries, tags, color };
}

async function main() {
  const T = TARGET_SIZE[band.regime];
  const out: Partial<Record<LibraryCategory, LibraryItem[]>> = {};
  const omitted: Partial<Record<LibraryCategory, string>> = {};
  // positions verify.ts dropped (the WASM engine disagrees): never picked again, so the next one of the pool takes the place
  const rejectedFile = path.join(work, "rejected.json");
  const rejected = fs.existsSync(rejectedFile) ? (JSON.parse(fs.readFileSync(rejectedFile, "utf8")) as Record<string, string>) : {};
  const used = new Set<string>(Object.keys(rejected)), usedGames = new Set<string>();
  const E = DIFFICULTY_TARGET;

  const attackQ = read(path.join(work, "qualified-attack.jsonl")).filter((x: Q) => inWindow(x.maiaLine) && bandForPuzzle(x.rating).id === band.id);
  gameOfPuzzle = await puzzleGames(new Set(attackQ.map((x: Q) => String(x.id).replace(/^p:/, ""))));
  report.puzzleGames = { asked: attackQ.length, found: gameOfPuzzle.size };

  // checks
  const lineOk = async (x: Q) => ((await deepLine(x)) ? x : null);
  /**
   * `hold` (defence, safe opening, no clue): the best move's win % inside `HOLD_WINDOW`; moves losing
   * less than `FINE_THRESHOLD` count as right too (`fine`); dropped when right moves are more than
   * `FINE_SHARE_MAX` of the legal ones (`share`, not for "nothing" positions, which have several by
   * design) or Maia's mass on them leaves the difficulty window.
   */
  const maia = await Maia.create(process.env.MAIA_MODEL ?? "public/models/maia3-5m.onnx", path.join(work, "cache", "maia.jsonl"));
  const acceptOk = (minAccept: number, hold?: { share: boolean; defends?: boolean }) => async (x: Q) => {
    // quick search first, with a margin, so clearly lost or won positions skip the deep search
    if (hold && (x.bestWin < HOLD_WINDOW[0] - 5 || x.bestWin > HOLD_WINDOW[1] + 5)) return null;
    const d = await deepAccept(x);
    if (!d.ok || d.accept.length < minAccept) return null;
    const best = d.accept[0].win;
    if (hold && (best < HOLD_WINDOW[0] || best > HOLD_WINDOW[1])) return null;
    if (hold?.defends && attackingMove(x.fen, d.accept[0].uci, d.show)) return null;
    const acc = d.accept.map((a) => a.uci);
    const c = await classify(x.fen, acc, best);
    if (!hold) return { ...x, accept: d.accept, show: d.show, near: c.near, refute: c.refute };
    const fine = c.near.filter((u) => c.drop[u] < FINE_THRESHOLD);
    if (x.played && (acc.includes(x.played) || fine.includes(x.played))) return null;
    const legal = x.legal ?? legalCount(x.fen);
    if (hold.share && (acc.length + fine.length) / legal > FINE_SHARE_MAX) return null;
    const pol = await maia.policy(x.history ?? [x.fen], MAIA_ELO);
    const pRight = Math.round([...acc, ...fine].reduce((s, u) => s + (pol[u] ?? 0), 0) * 1000) / 1000;
    if (!inWindow(pRight)) return null;
    return { ...x, accept: d.accept, show: d.show, fine, near: c.near.filter((u) => !fine.includes(u)), refute: c.refute, bestWin: Math.round(best * 10) / 10, maiaRight: pRight };
  };

  // attack: Lichess puzzles; mates, material and forks capped so no motif runs the set
  const attackPool = attackQ.filter((x: Q) => fitsRegime(band.regime, x.id, x.line));
  const attackTag = (y: Q) => (y.tags.includes("mate") ? "mate" : y.tags[0] ?? "material");
  // below 1200 the theme is shown before answering: a puzzle without a computed motif has nothing to show (5-7% of these pools)
  const themed = band.regime <= 2 ? attackPool.filter((x: Q) => x.tags.length) : attackPool;
  const attack = await pickToTargets(themed, T.attack, { diff: (x) => x.maiaLine, easy: E.easy, hard: E.hard, tagOf: attackTag, tagCap: 0.35, check: lineOk, used, usedGames });
  report.attack = { qualified: attackQ.length, inPool: themed.length, chosen: attack.length };

  // defence: threat and trap, near and losing moves classified
  const ownGame = (x: Q) => bandForGame(x.source.elo, x.source.eloOppo).id === band.id;
  const defAll = read(path.join(work, "qualified-defense.jsonl")).filter((x: Q) => inWindow(x.maiaRight) && ownGame(x));
  // a best move that attacks (check, mate threat, material) is not a defence: those only go to "no clue"
  const defends = (x: Q) => !attackingMove(x.fen, x.best, x.show);
  const defQ = defAll.filter(defends);
  const defense = await pickToTargets(defQ, T.defense, { diff: (x) => x.maiaRight, easy: E.easy, hard: E.hard, tagOf: (y) => y.tags[0], tagCap: 0.6, check: acceptOk(1, { share: true, defends: true }), used, usedGames });
  report.defense = { qualified: defAll.length, attacking: defAll.length - defQ.length, chosen: defense.length };

  // endgames: hand-entered textbook themes for this band first (at most a third), then band games, real errors preferred
  const endgame: Q[] = [];
  // one theme after another, so the textbook share is not all king and pawn
  const byTheme = new Map<string, typeof CLASSIC_ENDGAMES>();
  for (const c of CLASSIC_ENDGAMES.filter((x) => x.band === band.id)) byTheme.set(c.theme, [...(byTheme.get(c.theme) ?? []), c]);
  const classic: typeof CLASSIC_ENDGAMES = [];
  for (let i = 0; classic.length < [...byTheme.values()].flat().length; i++) for (const xs of byTheme.values()) if (xs[i]) classic.push(xs[i]);
  const classicReport: Record<string, string> = {};
  const themesTaken = new Set<string>();
  // below 1000 the research report asks for elementary mates and king and pawn, not for endings out of games
  const low = band.lo < LOW_ENDGAME_BELOW;
  const mateAccepted: number[] = [], mateFirst: number[] = [];
  for (const c of classic) {
    const mate = isMateTheme(c.theme);
    if (endgame.length >= (low ? T.endgame : Math.floor(T.endgame / 3))) break;
    // one position per idea: two of the same idea shifted a file teach nothing new
    if (!mate && themesTaken.has(c.theme)) { classicReport[c.id] = `idea ${c.theme} already in`; continue; }
    if (mate) {
      const m = mateTree(c.fen);
      // the public tablebase has the last word on the root
      const r = await tb.probe(c.fen);
      if (r.category !== "win" || Math.abs(r.dtm ?? 0) !== 2 * m.mateIn - 1) { classicReport[c.id] = `tablebase: ${r.category}, distance ${r.dtm}, not mate in ${m.mateIn}`; continue; }
      if (m.ok.length > mateAcceptCap(m.legal)) { classicReport[c.id] = `too many moves mate in time (${m.ok.length}/${m.legal})`; continue; }
      const pol = await maia.policy([c.fen], MAIA_ELO);
      const pRight = Math.round(m.ok.reduce((s, u) => s + (pol[u] ?? 0), 0) * 1000) / 1000;
      if (!inWindow(pRight)) { classicReport[c.id] = `Maia ${pRight} outside the difficulty window`; continue; }
      endgame.push({ id: c.id, fen: c.fen, accept: m.ok, legal: m.legal, verdict: "win", tree: m.tree, decisions: m.decisions, mateIn: m.mateIn, tags: ["mate", c.theme === "mate_queen" ? "queen_ending" : "rook_ending"], show: m.show, maiaRight: pRight, source: { kind: "classic", theme: c.theme } });
      mateAccepted.push(...m.accepted); mateFirst.push(m.ok.length);
      classicReport[c.id] = `kept, mate in ${m.mateIn}, ${m.ok.length}/${m.legal} first moves, ${Object.keys(m.tree).length} positions, Maia ${pRight}`;
      continue;
    }
    const quickest = isQuickestTheme(c.theme);
    const t = await endgameTree(c.fen, quickest ? quickKeep : tbKeep);
    if (t.verdict !== "win" && t.verdict !== "draw") { classicReport[c.id] = `verdict ${t.verdict}`; continue; }
    if (t.ok.length > endgameAcceptCap(t.legal) || !t.ok.some(playable)) { classicReport[c.id] = `too many moves keep it (${t.ok.length}/${t.legal})`; continue; }
    const pol = await maia.policy([c.fen], MAIA_ELO);
    const pRight = Math.round(t.ok.reduce((s, u) => s + (pol[u] ?? 0), 0) * 1000) / 1000;
    // a textbook idea most players of the band miss is there to be learnt: only the easy end of the window applies
    if (pRight > DIFFICULTY.max) { classicReport[c.id] = `Maia ${pRight}: too easy`; continue; }
    const kind = /q/i.test(c.fen.split(" ")[0]) ? "queen_ending" : /r/i.test(c.fen.split(" ")[0].replace(/[kp\d/]/gi, "")) ? "rook_ending" : /n|b/i.test(c.fen.split(" ")[0].replace(/[kp\d/]/gi, "")) ? "minor_ending" : "pawn_ending";
    endgame.push({ id: c.id, fen: c.fen, accept: t.ok, legal: t.legal, verdict: t.verdict, tree: t.tree, decisions: t.decisions, ...(quickest ? { quickest: true } : {}), tags: [t.verdict === "win" ? "convert" : "hold", kind], show: await tbLine(c.fen, 8), maiaRight: pRight, source: { kind: "classic", theme: c.theme } });
    classicReport[c.id] = `kept, ${t.decisions} decisions, Maia ${pRight}`;
    themesTaken.add(c.theme);
  }
  const egQ = read(path.join(work, "eg", "qualified-endgame.jsonl")).filter((x: Q) => inWindow(x.maiaRight) && ownGame(x) && !x.accept!.some((u: string) => takesFreePiece(x.fen, u)));
  // from 1400 rook and minor-piece endings take the room of pawn and queen ones
  const egCap = (tag: string) => (low && tag === "queen_ending" ? LOW_QUEEN_MAX / Math.max(1, T.endgame - endgame.length) : band.lo < 1400 ? 0.5 : tag === "rook_ending" ? 0.6 : tag === "minor_ending" ? 0.5 : 0.15);
  const egCheck = async (x: Q) => {
    const t = await endgameTree(x.fen);
    if (t.verdict !== x.verdict || !t.ok.some(playable) || t.ok.length > endgameAcceptCap(t.legal)) return null;
    return { ...x, accept: t.ok, tree: t.tree, decisions: t.decisions };
  };
  // low bands: pawn endings first until they and the textbook positions are half of the category
  const missing = low ? Math.max(0, Math.ceil(T.endgame / 2) - endgame.length) : 0;
  const pawnFirst = await pickToTargets(egQ.filter((x: Q) => x.tags[1] === "pawn_ending"), missing, {
    diff: (x) => x.maiaRight, easy: E.easy, hard: E.hard, check: egCheck, used, usedGames, bias: (x) => (x.playedOk ? 0.05 : 0), pre: [...endgame],
  });
  const fromGames = await pickToTargets(egQ, T.endgame - endgame.length - pawnFirst.length, {
    diff: (x) => x.maiaRight, easy: E.easy, hard: E.hard, tagOf: (y) => y.tags[1], tagCap: egCap, check: egCheck, used, usedGames, bias: (x) => (x.playedOk ? 0.05 : 0), pre: [...endgame, ...pawnFirst],
  });
  const classicCount = endgame.length;
  endgame.push(...pawnFirst, ...fromGames);
  report.endgame = { classic: classicReport, mates: { firstMoves: stats(mateFirst), meanFirst: mean(mateFirst), meanAll: mean(mateAccepted), positions: mateAccepted.length }, qualified: egQ.length, realErrors: egQ.filter((x: Q) => !x.playedOk).length, chosen: endgame.length, decisions: stats(endgame.map((x) => x.decisions)) };

  // safe opening (bands below 1200): a band player's blunder in the first ten moves; find a move that keeps the game
  if (band.fifth === "opening") {
    // weak_f7 recomputed with the opponent's plies only (rows analysed before the fix counted the mover's own king going to f2)
    const opQ = read(path.join(work, "qualified-opening.jsonl")).filter((x: Q) => inWindow(x.maiaRight) && ownGame(x) && defends(x))
      .map((x: Q) => ({ ...x, tags: [...x.tags.filter((t: string) => t !== "weak_f7"), ...(hitsWeakF(x.refutation ?? [], x.side) ? ["weak_f7"] : [])] }));
    const opening = await pickToTargets(opQ, T.opening, { diff: (x) => x.maiaRight, easy: E.easy, hard: E.hard, tagOf: (y) => y.tags[0], tagCap: 0.6, check: acceptOk(1, { share: true, defends: true }), used, usedGames });
    report.opening = { qualified: opQ.length, weakF7: opQ.filter((x: Q) => x.tags.includes("weak_f7")).length, chosen: opening.length };
    if (opening.length >= SERIES_SIZE) out.opening = easyFirst(opening.map((x) => toItem(x, "opening")));
    else omitted.opening = `only ${opening.length} positions passed (minimum ${SERIES_SIZE})`;
  }

  // no clue: a third attack, a third defence, a third nothing (from 1000 only)
  const hasMixed = categoriesFor(band).includes("mixed");
  const nothingQ = read(path.join(work, "qualified-nothing.jsonl")).filter((x: Q) => inWindow(x.maiaRight) && ownGame(x));
  const third = hasMixed ? Math.round(T.mixed / 3) : 0;
  const mA = await pickToTargets(attackPool, third, { diff: (x) => x.maiaLine, easy: E.easy, hard: E.hard, tagOf: attackTag, tagCap: 0.4, check: lineOk, used, usedGames });
  const mD = await pickToTargets(defAll, third, { diff: (x) => x.maiaRight, easy: E.easy, hard: E.hard, tagOf: (y) => y.tags[0], tagCap: 0.7, check: acceptOk(1, { share: true }), used, usedGames });
  // nothing: prefer the positions where a band player took the bait (a capture or check that lost 10+)
  const mN = await pickToTargets(nothingQ, hasMixed ? T.mixed - mA.length - mD.length : 0, {
    diff: (x) => x.maiaRight, easy: E.easy, hard: E.hard, check: (x) => acceptOk(3, { share: false })({ ...x, played: x.playedLoss >= 10 ? x.played : undefined }), used, usedGames, bias: (x) => (x.kind === "quiet_trap" ? 0 : 0.05),
  });
  const mixed = [...mA, ...mD, ...mN.map((x) => ({ ...x, played: x.playedLoss >= 10 ? x.played : undefined }))];
  report.mixed = { attack: mA.length, defense: mD.length, nothing: mN.length, nothingQualified: nothingQ.length };

  // strategy: from 1200 only, and only if enough positions carry a computed theme and a stable gap
  if (band.fifth === "strategy") {
    const stQ = read(path.join(work, "qualified-strategy.jsonl")).filter((x: Q) => x.maiaRight >= DIFFICULTY.choiceMin && x.maiaRight <= DIFFICULTY.choiceMax && ownGame(x));
    // nearly lost even after the best move (under the floor of HOLD_WINDOW): only when nothing else is left, and at the end
    const lost = (x: Q) => (x.evals ? Math.max(...Object.values(x.evals as Record<string, number>)) : x.bestWin) < HOLD_WINDOW[0];
    const strategy = await pickToTargets(stQ, T.strategy, {
      diff: (x) => x.maiaRight, easy: E.choiceEasy, hard: E.choiceHard, tagOf: (y) => y.tags[0], tagCap: 0.5, used, usedGames, last: lost,
      check: async (x) => { const d = await deepChoice(x); return d.ok ? { ...x, evals: d.evals } : null; },
    });
    report.strategy = { deepChecks: choiceChecks, qualified: stQ.length, chosen: strategy.length, nearlyLost: strategy.filter(lost).length };
    if (strategy.length >= T.strategyMin) out.strategy = [false, true].flatMap((l) => easyFirst(strategy.filter((x) => lost(x) === l).map((x) => toItem(x, "strategy")), true));
    else omitted.strategy = `only ${strategy.length} positions passed (minimum ${T.strategyMin})`;
  }

  out.attack = easyFirst(attack.map((x) => toItem(x, "attack")));
  out.defense = easyFirst(defense.map((x) => toItem(x, "defense")));
  // textbook positions first (the band's basics), then positions from band games; each part easy first
  out.endgame = [...easyFirst(endgame.slice(0, classicCount).map((x) => toItem(x, "endgame"))), ...easyFirst(endgame.slice(classicCount).map((x) => toItem(x, "endgame")))];
  if (hasMixed) out.mixed = easyFirst(mixed.map((x) => toItem(x, "mixed")));
  report.final = Object.fromEntries(Object.entries(out).map(([c, xs]) => [c, describe(xs!)]));

  const [lo, hi] = lichessWindow(band), [plo, phi] = puzzleWindow(band);
  const file: LibraryBandFile = {
    version: 1,
    band: band.id,
    order: defaultOrder(band).filter((c) => out[c]?.length),
    built: new Date().toISOString().slice(0, 10),
    sources: {
      puzzles: process.env.PUZZLE_DUMP ?? "lichess_db_puzzle.csv.zst (2026-12-02)",
      games: process.env.GAME_DUMP ?? `lichess_db_standard_rated_2026-11.pgn.zst (first 1.2 GB${band.fifth === "strategy" && fs.existsSync(path.join(work, "cand-games-more.jsonl")) ? "; strategy, first 4 GB" : ""})`,
      tablebase: "tablebase.lichess.ovh (Syzygy, 7 pieces)",
      engine: `Stockfish 19 native, ${DEEP} nodes (other moves ${MOVE_NODES}); answers re-checked with the repo's Stockfish 19 WASM (verify.ts)`,
      maia: `Maia-3 5M at Lichess ${MAIA_ELO}`,
    },
    filters: {
      gamesWindowLichessRapid: `${lo}-${hi}`,
      puzzleWindow: `${plo}-${phi}`,
      puzzleQuality: "RD<=80, plays>=500, popularity>=90, minus gr-g flagged",
      acceptTolerance: ACCEPT_TOLERANCE,
      lossThreshold: LOSS_THRESHOLD,
      maiaWindow: `${DIFFICULTY.min}-${DIFFICULTY.max}`,
      maiaTarget: `${DIFFICULTY_TARGET.easy}->${DIFFICULTY_TARGET.hard} (choice ${DIFFICULTY_TARGET.choiceEasy}->${DIFFICULTY_TARGET.choiceHard})`,
      quotas: `main motif <=35% (attack), each colour <=${COLOR_CAP * 100}%, one position per game; each puzzle in the band nearest its rating`,
      endgameDecisions: `up to ${MAX_DECISIONS}`,
      endgameTechnique: "no accepted move takes a loose piece",
      endgameAccept: "at most 3 moves and 25% of the legal moves keep the verdict",
      bestWinWindow: `${HOLD_WINDOW[0]}-${HOLD_WINDOW[1]}`,
      fineThreshold: FINE_THRESHOLD,
      fineShareMax: `${Math.round(FINE_SHARE_MAX * 100)}% of the legal moves`,
      holdRuleScope: "bestWinWindow and fineThreshold: defence, safe opening and no-clue positions; fineShareMax: the same except those with nothing to find",
      verifyReplaced: Object.keys(rejected).length,
      strategyGap: `alternatives ${DIFFICULTY.choiceGap}-${STRATEGY_MAX_GAP} worse; answer not a capture, check or forced retreat; nothing lost by passing`,
      ...(band.lo < 815 ? { eloConversion: "Chess.com rapid below 815 has no data in the ChessGoals table: the Lichess window is extrapolated" } : {}),
      deepNodes: DEEP,
    },
    categories: Object.fromEntries(categoriesFor(band).filter((c) => out[c]?.length).map((c) => [c, out[c]!])),
    omitted,
  };
  const dest = path.join("public/folio/library", `${band.id}.json`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, JSON.stringify(file));
  // index: every band, built or not
  const ixFile = path.join("public/folio/library", "index.json");
  fs.writeFileSync(ixFile, JSON.stringify({ version: 1, bands: LIBRARY_BANDS.map((b) => ({ id: b.id, lo: b.lo, hi: b.hi, built: fs.existsSync(path.join("public/folio/library", `${b.id}.json`)) })) }));
  fs.writeFileSync(path.join(work, "select-report.json"), JSON.stringify(report, null, 1));
  console.error(JSON.stringify(report.final), "->", dest, (fs.statSync(dest).size / 1024).toFixed(0), "KB");
  engine.stop();
  process.exit(0);
}
await main();
