// Stage 2 of the exercise library: qualifies candidates with the engine, the tablebase and
// Maia-3, and writes every qualified position with its evidence as JSON lines.
// Usage: npx tsx scripts/library/analyse.ts <band> <work dir> [categories...]
//   <work dir> holds cand-games.jsonl and cand-puzzles.jsonl (from scan-*.ts) and gets
//   qualified-<category>.jsonl. Engine, tablebase and Maia results go to ~/.cache/cerno/library
//   (CERNO_LIBRARY_CACHE), shared by every band; an old <work dir>/cache is still read.
// Env: WORKERS (native Stockfish processes, default 9), MAX_<CAT> (candidates per category),
//      MAIA_MODEL (default public/models/maia3-5m.onnx).
import fs from "node:fs";
import path from "node:path";
import "../background";
import { fenOf, materialBalance, playLine, positionFromFen, sanOf } from "../../src/core/chess";
import { bandById, bandForPuzzle, DIFFICULTY, DIFFICULTY_TARGET, maiaEloFor, isMateAfter, strategyTags, isFreeQuietMove, hitsWeakF, endgameAcceptCap, ACCEPT_TOLERANCE, STRATEGY_MAX_GAP, type LibraryTag } from "../../src/core/library";
import { findFork, isBackRankMate, isDefended, settledBalance } from "../../src/core/tactics";
import type { Color } from "../../src/core/types";
import { EnginePoolNative, fitsRegime, flip, hash, Maia, practical, Tablebase, type Line } from "./tools";
import { makeSquare, parseSquare } from "chessops/util";

const [bandId, work, ...only] = process.argv.slice(2);
const band = bandById(bandId);
const MAIA_ELO = maiaEloFor(band);
const cacheDir = path.join(work, "cache");
const engine = new EnginePoolNative(path.join(cacheDir, "engine.jsonl"));
const tb = new Tablebase(path.join(cacheDir, "tablebase.jsonl"));
const maia = await Maia.create(process.env.MAIA_MODEL ?? "public/models/maia3-5m.onnx", path.join(cacheDir, "maia.jsonl"));
const want = (c: string) => !only.length || only.includes(c);

/** Node budgets. Quick pass for every candidate; the final sets are re-searched deeper in select.ts. */
const QUICK = Number(process.env.QUICK_NODES ?? 1_000_000);
const NULL_NODES = Math.round(QUICK * 0.8);

function readJsonl(f: string): Record<string, unknown>[] {
  if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
}
function sample<T extends Record<string, unknown>>(xs: T[], n: number, key: (x: T) => string): T[] {
  return [...xs].sort((a, b) => hash(key(a)) - hash(key(b))).slice(0, n);
}
async function pmap<T>(xs: T[], conc: number, f: (x: T, i: number) => Promise<unknown>) {
  let i = 0, done = 0;
  const t0 = Date.now();
  await Promise.all(
    Array.from({ length: conc }, async () => {
      while (i < xs.length) {
        const k = i++;
        try {
          await f(xs[k], k);
        } catch (e) {
          console.error("skip", (e as Error).message);
        }
        done++;
        if (done % 100 === 0) process.stderr.write(`  ${done}/${xs.length} ${Math.round((Date.now() - t0) / 1000)}s\n`);
      }
    }),
  );
}
const turnOf = (fen: string): Color => (fen.split(" ")[1] === "w" ? "white" : "black");
const pieces = (fen: string) => fen.split(" ")[0].replace(/[^a-zA-Z]/g, "").length;
const legalCount = (fen: string) => {
  const pos = positionFromFen(fen);
  let n = 0;
  for (const [, dests] of pos.allDests()) n += dests.size();
  return n;
};

/** Material won by the side to move along a line, in pawns, once it settles. */
function gainAlong(fen: string, pv: string[], color: Color): number {
  const before = materialBalance(positionFromFen(fen), color);
  return settledBalance(fen, pv, color).balance - before;
}

/** The position with the other side to move (no en passant). Undefined when the side to move is in check. */
function nullMove(fen: string): string | undefined {
  const pos = positionFromFen(fen);
  if (pos.isCheck()) return undefined;
  const f = fen.split(" ");
  f[1] = f[1] === "w" ? "b" : "w";
  f[3] = "-";
  return f.join(" ");
}

/** Does the opponent threaten to win 2+ pawns or mate if the side to move passed? */
async function threatOf(fen: string): Promise<{ threat: boolean; line?: string[] }> {
  const nf = nullMove(fen);
  if (!nf) return { threat: true };
  const [l] = await engine.analyse(nf, { multipv: 1, nodes: NULL_NODES });
  if (!l) return { threat: false };
  const opp = turnOf(nf);
  const mate = "mate" in l.score && l.score.mate > 0 && l.score.mate <= 5;
  return { threat: mate || gainAlong(nf, l.pv, opp) >= 2, line: l.pv.slice(0, 6) };
}

/** Tags computed on a winning line for the side to move. */
function attackTags(fen: string, line: string[]): LibraryTag[] {
  const side = turnOf(fen);
  const tags: LibraryTag[] = [];
  const { positions, moves } = playLine(fen, line);
  const end = positions[positions.length - 1];
  if (moves.length === line.length && end.isCheckmate()) {
    tags.push("mate");
    if (isBackRankMate(fen, line)) tags.push("back_rank_mate");
  }
  if (findFork(fen, line, side)) tags.push("fork");
  // first move takes a piece that is undefended or worth more than the capturer
  const pos = positionFromFen(fen);
  const to = parseSquare(line[0].slice(2, 4))!, from = parseSquare(line[0].slice(0, 2))!;
  const victim = pos.board.get(to), mover = pos.board.get(from);
  if (victim && mover && victim.role !== "pawn") {
    const V: Record<string, number> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 99 };
    if (!isDefended(pos, to, victim) || V[victim.role] > V[mover.role]) tags.push("free_piece");
  }
  if (line.some((u, i) => i % 2 === 0 && u.length === 5)) tags.push("promotion");
  if (!tags.length && gainAlong(fen, line, side) >= 2) tags.push("material");
  return tags;
}

/** Engine lines over the moves within reach: multipv 8 quick pass. Complete when the 8th is outside the tolerance. */
async function topLines(fen: string, nodes = QUICK): Promise<{ lines: Line[]; complete: boolean }> {
  const n = legalCount(fen);
  const lines = await engine.analyse(fen, { multipv: Math.min(8, n), nodes });
  const best = lines[0]?.win ?? 0;
  const complete = lines.length >= n || (lines.length === 8 && lines[7].win < best - ACCEPT_TOLERANCE);
  return { lines, complete };
}

const out: Record<string, fs.WriteStream> = {};
function emit(cat: string, rec: Record<string, unknown>) {
  out[cat] ??= fs.createWriteStream(path.join(work, `qualified-${cat}.jsonl`));
  out[cat].write(JSON.stringify(rec) + "\n");
}
const stats: Record<string, Record<string, number>> = {};
const count = (cat: string, why: string) => ((stats[cat] ??= {})[why] = (stats[cat][why] ?? 0) + 1);

const games = readJsonl(path.join(work, "cand-games.jsonl"));
const puzzles = readJsonl(path.join(work, "cand-puzzles.jsonl"));

/** Maia's probability of the whole line at the band's Elo (any mate counts on the last move). */
async function lineMass(p: Record<string, unknown>): Promise<number> {
  const line = p.line as string[], hist = [p.preFen as string, p.fen as string];
  let cur = p.fen as string, prod = 1;
  for (let k = 0; k < line.length; k += 2) {
    const pol = await maia.policy(hist.slice(-8), MAIA_ELO);
    let pr = pol[line[k]] ?? 0;
    if (k >= line.length - 1) for (const [u, q] of Object.entries(pol)) if (u !== line[k] && isMateAfter(cur, u)) pr += q;
    prod *= pr;
    const next = playLine(cur, line.slice(k, k + 2)).positions;
    hist.push(...next.slice(1).map(fenOf));
    cur = fenOf(next[next.length - 1]);
  }
  return prod;
}

/* ---------- attack: Lichess puzzles, re-verified move by move ---------- */
if (want("attack")) {
  // this band's puzzles only (bandForPuzzle), with the format and, below 1200, the computed theme the band asks for
  const own = puzzles.filter((p) => p.kind === "attack" && bandForPuzzle(Number(p.rating)).id === band.id && fitsRegime(band.regime, `p:${p.id}`, p.line as string[])
    && (band.regime > 2 || attackTags(p.fen as string, p.line as string[]).length > 0));
  // Maia first (cheap): only puzzles inside the difficulty window reach the engine, spread over the band's targets
  const rated: { p: Record<string, unknown>; m: number }[] = [];
  for (const p of sample(own, Number(process.env.MAX_RATED ?? 700), (x) => String(x.id))) {
    const m = await lineMass(p);
    if (m >= DIFFICULTY.min && m <= DIFFICULTY.max) rated.push({ p, m });
  }
  const n = Math.min(rated.length, Number(process.env.MAX_ATTACK ?? 90));
  const cands: Record<string, unknown>[] = [];
  for (let i = 0; i < n; i++) {
    const target = DIFFICULTY_TARGET.easy - ((DIFFICULTY_TARGET.easy - DIFFICULTY_TARGET.hard) * i) / Math.max(1, n - 1);
    let k = 0;
    rated.forEach((x, j) => { if (Math.abs(x.m - target) < Math.abs(rated[k].m - target)) k = j; });
    cands.push(rated.splice(k, 1)[0].p);
  }
  console.error(`attack pool: ${own.length} of this band, ${n + rated.length} inside the difficulty window`);
  console.error(`attack: ${cands.length}`);
  await pmap(cands, 18, async (p) => {
    const fen = p.fen as string, line = p.line as string[];
    const side = turnOf(fen);
    const steps: { fen: string; history: string[]; move: string; gap: number; mate?: number }[] = [];
    let cur = fen;
    const hist = [p.preFen as string, fen];
    for (let k = 0; k < line.length; k += 2) {
      const lines = await engine.analyse(cur, { multipv: 2, nodes: Math.round(QUICK * 1.5) });
      const [a, b] = lines;
      if (!a) return count("attack", "no_lines");
      const last = k >= line.length - 1;
      const lineMove = line[k];
      const mateNow = last && isMateAfter(cur, lineMove);
      if (!mateNow && a.uci !== lineMove) return count("attack", "engine_disagrees");
      // Unique: the second move is 20+ points worse, unless the step is a final mate (any mate is accepted).
      if (!mateNow && b && b.win > a.win - 20) return count("attack", "not_unique");
      if (mateNow && b && "mate" in b.score && b.score.mate === 1 && !isMateAfter(cur, b.uci)) return count("attack", "odd");
      steps.push({ fen: cur, history: hist.slice(-8), move: lineMove, gap: b ? Math.round((a.win - b.win) * 10) / 10 : 100 });
      const next = playLine(cur, line.slice(k, k + 2)).positions;
      hist.push(fenOf(next[1]));
      if (next[2]) hist.push(fenOf(next[2]));
      cur = fenOf(next[next.length - 1]);
    }
    // the end must be decisive: mate, or 2+ pawns won once the line settles
    const endWin = (await engine.analyse(cur, { multipv: 1, nodes: QUICK }))[0];
    const endTurn = turnOf(cur);
    const solverWin = endTurn === side ? endWin?.win ?? 0 : 100 - (endWin?.win ?? 100);
    const mateEnd = playLine(fen, line).positions.at(-1)!.isCheckmate();
    if (!mateEnd && solverWin < 80) return count("attack", "end_not_decisive");
    // Maia: probability of the right move at each step, product over the line
    let prod = 1;
    const per: number[] = [];
    for (const s of steps) {
      const pol = await maia.policy(s.history, MAIA_ELO);
      let pr = pol[s.move] ?? 0;
      if (s === steps[steps.length - 1]) for (const [u, q] of Object.entries(pol)) if (u !== s.move && isMateAfter(s.fen, u)) pr += q;
      per.push(Math.round(pr * 1000) / 1000);
      prod *= pr;
    }
    const tags = attackTags(fen, line);
    count("attack", "qualified");
    emit("attack", { id: `p:${p.id}`, fen, line, history: [p.preFen, fen], tags, rating: p.rating, steps: steps.map((s) => s.gap), maiaSteps: per, maiaLine: Math.round(prod * 1000) / 1000, maiaFirst: per[0], pieces: pieces(fen) });
  });
}

/* ---------- defence: a band player's blunder; find a move that holds ---------- */
async function qualifyHold(c: Record<string, unknown>, cat: "defense" | "nothing" | "opening") {
  const fen = c.fen as string, played = c.played as string;
  const side = turnOf(fen);
  let { lines, complete } = await topLines(fen);
  if (!complete && cat === "nothing") {
    // a quiet position may have many sound moves: list them all
    const n = legalCount(fen);
    lines = await engine.analyse(fen, { multipv: n, nodes: 3_000_000 });
    complete = lines.length >= n;
  }
  if (!complete) return count(cat, "too_many_good_moves");
  const best = lines[0];
  const accept = lines.filter((l) => l.win >= best.win - ACCEPT_TOLERANCE);
  const legal = legalCount(fen);
  // the move actually played, searched on its own
  const pl = lines.find((l) => l.uci === played) ?? (await engine.analyse(fen, { multipv: 1, nodes: QUICK, moves: [played] }))[0];
  if (!pl) return count(cat, "played_missing");
  const playedLoss = best.win - pl.win;
  const hist = (c.history as string[]).concat(fen);
  const pol = await maia.policy(hist, MAIA_ELO);
  const pRight = accept.reduce((s, l) => s + (pol[l.uci] ?? 0), 0);
  const maiaTop = Object.entries(pol).sort((a, b) => b[1] - a[1])[0]?.[0];
  if (cat === "defense" || cat === "opening") {
    if (playedLoss < 15) return count(cat, "played_not_blunder");
    if (best.win < 30 || best.win > 90) return count(cat, "decided_or_lost");
    if (accept.length > Math.max(3, Math.floor(legal * 0.25))) return count(cat, "too_easy_count");
    const th = await threatOf(fen);
    // what the played move allowed: the refutation line and its computed tags
    const after = playLine(fen, [played]).positions[1];
    const afterFen = fenOf(after);
    const refut = (await engine.analyse(afterFen, { multipv: 1, nodes: QUICK }))[0];
    const refTags = refut ? attackTags(afterFen, refut.pv.slice(0, 10)).filter((t) => t !== "material") : [];
    // safe opening: the opponent's line after the natural move lands on f7 (f2) in its first four plies
    const hitsF7 = cat === "opening" && hitsWeakF(refut?.pv ?? [], side);
    count(cat, "qualified");
    emit(cat, {
      id: `g:${c.gameId}:${c.ply}`, fen, history: c.history, played, playedWin: pl.win, best: best.uci, bestWin: best.win,
      accept: accept.map((l) => ({ uci: l.uci, win: l.win })), legal, tags: [th.threat ? "threat" : "trap", ...(hitsF7 ? ["weak_f7"] : [])], threatLine: th.line,
      refutation: refut?.pv.slice(0, 8), refutationTags: refTags, show: best.pv.slice(0, 8),
      maiaRight: Math.round(pRight * 1000) / 1000, maiaTop, maiaPlayed: pol[played] ?? 0,
      source: { kind: "game", id: c.gameId, ply: c.ply, elo: c.elo, eloOppo: c.eloOppo }, clock: c.clock, pieces: pieces(fen), side,
    });
  } else {
    // "nothing": no tactic for either side and several sound moves
    if (best.win < 30 || best.win > 75) return count(cat, "not_level");
    if (accept.length < 3) return count(cat, "single_move");
    if (gainAlong(fen, best.pv, side) >= 1.5 || ("mate" in best.score)) return count(cat, "tactic_for_mover");
    const th = await threatOf(fen);
    if (th.threat) return count(cat, "threat");
    count(cat, "qualified");
    emit(cat, {
      id: `g:${c.gameId}:${c.ply}`, fen, history: c.history, played, playedWin: pl.win, playedLoss: Math.round(playedLoss * 10) / 10, best: best.uci, bestWin: best.win,
      accept: accept.map((l) => ({ uci: l.uci, win: l.win })), legal, tags: ["nothing"], show: best.pv.slice(0, 6),
      maiaRight: Math.round(pRight * 1000) / 1000, maiaTop, kind: c.kind, lines: lines.map((l) => ({ uci: l.uci, win: l.win, pv: l.pv.slice(0, 8) })),
      source: { kind: "game", id: c.gameId, ply: c.ply, elo: c.elo, eloOppo: c.eloOppo }, pieces: pieces(fen), side,
    });
  }
}

if (want("defense")) {
  const cands = sample(games.filter((g) => g.kind === "defense"), Number(process.env.MAX_DEFENSE ?? 2400), (g) => `${g.gameId}:${g.ply}`);
  console.error(`defense: ${cands.length}`);
  await pmap(cands, 18, (c) => qualifyHold(c, "defense"));
}
if (want("opening")) {
  const cands = sample(games.filter((g) => g.kind === "opening"), Number(process.env.MAX_OPENING ?? 2400), (g) => `o:${g.gameId}:${g.ply}`);
  console.error(`opening: ${cands.length}`);
  await pmap(cands, 18, (c) => qualifyHold(c, "opening"));
}
if (want("nothing")) {
  const cands = sample(games.filter((g) => g.kind === "quiet_trap" || g.kind === "quiet"), Number(process.env.MAX_NOTHING ?? 2400), (g) => `${g.gameId}:${g.ply}`);
  console.error(`nothing: ${cands.length}`);
  await pmap(cands, 18, (c) => qualifyHold(c, "nothing"));
}

/* ---------- strategy: quiet positions where the engine's clear best move has a computed theme ---------- */
if (want("strategy")) {
  // cand-games-more.jsonl (optional): quiet positions from a longer stretch of the dump, after the first ones, so a bigger run starts with what is cached
  const quiet = (g: Record<string, unknown>) => g.kind === "quiet" || g.kind === "quiet_trap";
  const known = new Set(games.map((g) => g.gameId));
  const more = readJsonl(path.join(work, "cand-games-more.jsonl")).filter((g) => quiet(g) && !known.has(g.gameId));
  const byHash = (g: Record<string, unknown>) => `s:${g.gameId}:${g.ply}`;
  const cands = [...sample(games.filter(quiet), Infinity, byHash), ...sample(more, Infinity, byHash)].slice(0, Number(process.env.MAX_STRATEGY ?? 2400));
  console.error(`strategy: ${cands.length}`);
  await pmap(cands, 18, async (c) => {
    const fen = c.fen as string, side = turnOf(fen);
    if (positionFromFen(fen).isCheck()) return count("strategy", "check");
    // static pre-check: some free quiet move must carry a theme, or the engine is not asked at all
    const pos0 = positionFromFen(fen);
    let themed = false;
    for (const [from, ds] of pos0.allDests()) {
      for (const to of ds) {
        const u = `${makeSquare(from)}${makeSquare(to)}`;
        if (strategyTags(fen, u).length && isFreeQuietMove(fen, u)) { themed = true; break; }
      }
      if (themed) break;
    }
    if (!themed) return count("strategy", "no_theme_possible");
    const { lines } = await topLines(fen);
    const best = lines[0];
    if (!best || best.win < 25 || best.win > 75) return count("strategy", "not_level");
    const bp = positionFromFen(fen);
    const capt = bp.board.get(parseSquare(best.uci.slice(2, 4))!);
    if (capt || (sanOf(fen, best.uci) ?? "").includes("+")) return count("strategy", "best_forcing");
    if (Math.abs(gainAlong(fen, best.pv, side)) >= 1) return count("strategy", "material_in_line");
    const tags = strategyTags(fen, best.uci);
    if (!tags.length) return count("strategy", "no_theme");
    // a forced retreat is not a manoeuvre
    if (!isFreeQuietMove(fen, best.uci)) return count("strategy", "forced_move");
    // if passing would lose something, the position is tactical
    const th = await threatOf(fen);
    if (th.threat) return count("strategy", "threat_if_pass");
    // Alternatives: what band players would play (Maia), quiet, clearly worse but not a tactical blunder.
    const hist = (c.history as string[]).concat(fen);
    const pol = await maia.policy(hist, MAIA_ELO);
    const alts: { uci: string; win: number; p: number }[] = [];
    const why = (w: string) => count("strategy_rejected_options", w);
    for (const [u, p] of Object.entries(pol).sort((a, b) => b[1] - a[1]).slice(0, 8)) {
      if (u === best.uci) continue;
      if (p < 0.03) { why("unlikely"); continue; }
      const altTags = strategyTags(fen, u);
      if (altTags.some((t) => tags.includes(t))) { why("same_theme"); continue; }
      const l = lines.find((x) => x.uci === u) ?? (await engine.analyse(fen, { multipv: 1, nodes: QUICK, moves: [u] }))[0];
      if (!l) continue;
      const loss = best.win - l.win;
      if (loss < 8) { why("under_8"); continue; }
      if (loss > STRATEGY_MAX_GAP) { why("over_15"); continue; }
      // positional, not tactical: the refutation does not win material
      const after = fenOf(playLine(fen, [u]).positions[1]);
      const r = (await engine.analyse(after, { multipv: 1, nodes: QUICK }))[0];
      if (r && gainAlong(after, r.pv, turnOf(after)) >= 1) { why("loses_material"); continue; }
      alts.push({ uci: u, win: l.win, p });
      if (alts.length === 2) break;
    }
    if (alts.length < 2) return count("strategy", "no_alternatives");
    const pBest = pol[best.uci] ?? 0;
    const pRight = pBest / (pBest + alts[0].p + alts[1].p);
    count("strategy", "qualified");
    emit("strategy", {
      id: `g:${c.gameId}:${c.ply}`, fen, history: c.history, best: best.uci, bestWin: best.win, tags, options: [{ uci: best.uci, win: best.win, p: pBest }, ...alts],
      show: best.pv.slice(0, 6), maiaRight: Math.round(pRight * 1000) / 1000, played: c.played,
      source: { kind: "game", id: c.gameId, ply: c.ply, elo: c.elo, eloOppo: c.eloOppo }, pieces: pieces(fen), side,
    });
  });
}

/* ---------- endgames: up to 7 pieces, judged by the tablebase ---------- */
if (want("endgame")) {
  const gc = sample(games.filter((g) => g.kind === "endgame"), Number(process.env.MAX_ENDGAME ?? 1400), (g) => `${g.gameId}:${g.ply}`);
  console.error(`endgame: ${gc.length}`);
  // the tablebase API is called one at a time (polite rate), Maia and the engine are cheap here
  await pmap(gc, 2, async (c) => {
    const fen = c.fen as string, played = c.played as string, side = turnOf(fen);
    const r = await tb.probe(fen);
    const v = practical(r.category);
    if (v !== "win" && v !== "draw") return count("endgame", `verdict_${v}`);
    const keep = r.moves.filter((m) => flip(practical(m.category)) === v);
    const legal = r.moves.length;
    if (!keep.length) return count("endgame", "odd");
    if (keep.length > endgameAcceptCap(legal)) return count("endgame", "too_easy_count");
    const playedOk = keep.some((m) => m.uci === played);
    const hist = (c.history as string[]).concat(fen);
    const pol = await maia.policy(hist, MAIA_ELO);
    const pRight = keep.reduce((s, m) => s + (pol[m.uci] ?? 0), 0);
    // the line to show: tablebase best moves (the API lists moves best first)
    const show: string[] = [];
    let cur = fen;
    for (let i = 0; i < 8; i++) {
      const rr = i === 0 ? r : await tb.probe(cur);
      if (!rr.moves.length) break;
      show.push(rr.moves[0].uci);
      cur = fenOf(playLine(cur, [rr.moves[0].uci]).positions[1]);
      if (practical(rr.category) === "draw" && i >= 3) break;
    }
    const pos = positionFromFen(fen);
    const kinds = new Set<string>();
    for (const sq of pos.board.occupied) kinds.add(pos.board.get(sq)!.role);
    const egTag = kinds.has("queen") ? "queen_ending" : kinds.has("rook") ? "rook_ending" : kinds.has("knight") || kinds.has("bishop") ? "minor_ending" : "pawn_ending";
    count("endgame", "qualified");
    emit("endgame", {
      id: `g:${c.gameId}:${c.ply}`, fen, history: c.history, played, playedOk, verdict: v, accept: keep.map((m) => m.uci), legal,
      tags: [v === "win" ? "convert" : "hold", egTag], show, maiaRight: Math.round(pRight * 1000) / 1000,
      source: { kind: "game", id: c.gameId, ply: c.ply, elo: c.elo, eloOppo: c.eloOppo }, pieces: pieces(fen), side,
    });
  });
}

engine.stop();
for (const s of Object.values(out)) s.end();
console.error(JSON.stringify(stats, null, 1));
process.exit(0);
