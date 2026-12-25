/* Cerno workbook: its drawings. All of them are made of what the mark is made of: ink, bone, the
 * printed hatch and one red square or pencil stroke.
 * - F.tcIcon: Rapid (a stopwatch) and Blitz (a bolt), stamps drawn on the same tile as the Cerno mark
 * - F.rankPiece: the piece that names a band
 * - F.vignette: a corner of a board that shows what a category is about */
(function () {
  const F = window.F;
  // by night the tile turns bone, or it would sink into the page
  const BONE = "var(--tc-g, #f5efe3)", INK = "var(--tc-t, #1b1d22)", RED = "#bf2c24";
  let uid = 0;

  /* ---------- time controls: same tile, hatch and red square as F.mark ---------- */
  const sq = (x, y, s, f) => `<rect x="${x}" y="${y}" width="${s}" height="${s}" style="fill:${f}"/>`;
  const TC = {
    // the ring carries the C's stress (heavy left, fine right); inside, the same corner of a board
    rapid: `<path fill-rule="evenodd" style="fill:${BONE}" d="M4.6 17.7a11.2 11.2 0 1 0 22.4 0a11.2 11.2 0 1 0-22.4 0zM8.4 17.7a8.6 9.8 0 1 0 17.2 0a8.6 9.8 0 1 0-17.2 0z"/>
      <path style="fill:${BONE}" d="M14.3 4.4h3v3h-3zM11.9 2.8h7.8v2h-7.8zM24.6 7.2l1.9 1.9-1.6 1.6-1.9-1.9z"/>
      ${sq(11.4, 12.1, 5.2, BONE)}${sq(17.4, 12.1, 5.2, "url(#@)")}${sq(11.4, 18.1, 5.2, "url(#@)")}${sq(17.4, 18.1, 5.2, RED)}`,
    blitz: `${sq(7.2, 7, 6.2, "url(#@)")}${sq(18.6, 18.4, 6.2, RED)}
      <path d="M20.6 2.6L8 17.3h6.9L10.6 29.6 25.6 13h-7.9z" style="fill:${BONE};stroke:${INK}"  stroke-width="2" paint-order="stroke"/>`,
  };
  F.tcIcon = (k, cls = "") => {
    const id = "tc" + ++uid;
    return `<svg class="tcico ${cls}" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><defs><pattern id="${id}" width="2.1" height="2.1" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.05" height="2.1" style="fill:${BONE}"/></pattern></defs><rect width="32" height="32" rx="7" style="fill:${INK}"/>${TC[k].replace(/@/g, id)}</svg>`;
  };

  /* ---------- the seven bands, from pawn to king ---------- */
  const RANKS = ["P", "P", "N", "B", "R", "Q", "K"];
  F.rankPiece = (i, cls = "") => `<img class="rkp ${cls}" src="${F.piecePath()}/w${RANKS[i]}.svg" alt="" draggable="false">`;

  /* ---------- a level is chosen: its piece makes its own move and lands back on its square ----------
   * Each step: [when it is reached (0..1), x, y (in % of the piece; 111 is a square), scale x, scale y, turn].
   * The last step is always the chosen piece at rest, as styles.css leaves it. */
  const REST = [1, 0, -7, 1.1, 1.1, 0];
  const MOVES = F.rankMoves = [
    { ms: 560, land: 0.62, steps: [[0.16, 0, 6, 1.14, 0.84, 0], [0.42, 0, -62, 0.96, 1.16, 0], [0.62, 0, 3, 1.2, 0.86, 0]] }, // the pawn: one square up
    { ms: 720, land: 0.7, steps: [[0.14, 0, 6, 1.14, 0.82, 0], [0.44, 0, -96, 1, 1.16, 180], [0.7, 0, 3, 1.2, 0.86, 360]] }, // the pawn about to promote: higher, and round
    { ms: 700, land: 0.72, steps: [[0.16, -6, 2, 1.06, 1, -16], [0.38, -4, -88, 1.06, 1.1, -8], [0.54, 44, -88, 1.08, 1.08, 10], [0.72, 0, 3, 1.2, 0.88, 0]] }, // the knight: up, across, down
    { ms: 640, land: 0.7, steps: [[0.14, -8, 4, 1.04, 0.96, -6], [0.42, 58, -62, 1.08, 1.08, 10], [0.7, 0, 2, 1.18, 0.9, 0]] }, // the bishop: along its diagonal
    { ms: 640, land: 0.66, steps: [[0.18, -14, -4, 0.96, 1.08, 0], [0.42, 74, -7, 1.14, 1, 0], [0.66, 0, 0, 1.24, 0.9, 0]] }, // the rook: straight along the rank
    { ms: 820, land: 0.8, steps: [[0.14, 0, -58, 1.12, 1.12, 0], [0.32, 50, -44, 1.12, 1.12, 8], [0.48, 40, -4, 1.12, 1.12, 5], [0.64, -40, -30, 1.12, 1.12, -8], [0.8, 0, 2, 1.22, 0.9, 0]] }, // the queen: everywhere
    { ms: 780, land: 0.46, steps: [[0.2, 0, -34, 1.12, 1.14, 0], [0.46, 0, 2, 1.24, 0.9, 0], [0.62, 0, -9, 1.12, 1.12, -9], [0.8, 0, -9, 1.12, 1.12, 7]] }, // the king: one step, and a nod
  ];
  const pose = ([at, x, y, sx, sy, r], i) => ({ offset: at, transform: `translate(${x}%, ${y}%) ${i === 1 ? `rotateY(${r}deg)` : `rotate(${r}deg)`} scale(${sx}, ${sy})`, easing: "cubic-bezier(.35, 0, .3, 1)" });
  /** Plays the move of piece i on its button; the others feel it land, the nearer the more. */
  F.playRank = (btn, i) => {
    const pc = btn.querySelector(".rkp"), m = MOVES[i];
    if (!pc || !m || !F.motionOK() || !pc.animate) return;
    pc.getAnimations().forEach((a) => a.id === "rank" && a.cancel());
    btn.querySelectorAll(".rk-pop").forEach((x) => x.remove());
    btn.classList.add("playing");
    const a = pc.animate([{ transform: "translate(0%, 0%)", easing: "ease-out" }, ...m.steps.map((s) => pose(s, i)), pose(REST, i === 1 ? -1 : i)], { duration: m.ms, id: "rank" });
    a.onfinish = () => btn.classList.remove("playing");
    const land = m.ms * m.land;
    // red pencil strokes leave the square as it lands
    const strokes = Array.from({ length: 9 }, (_, k) => {
      const t = Math.PI * (1 + (k + 0.5) / 9) + (k % 2 ? 0.05 : -0.05), r0 = 47, r1 = k % 2 ? 66 : 76;
      return `<path pathLength="1" d="M${(50 + Math.cos(t) * r0).toFixed(1)} ${(58 + Math.sin(t) * r0).toFixed(1)}L${(50 + Math.cos(t) * r1).toFixed(1)} ${(58 + Math.sin(t) * r1).toFixed(1)}"/>`;
    }).join("");
    btn.querySelector(".wbp-sq").insertAdjacentHTML("beforeend", `<svg class="rk-pop" viewBox="0 0 100 100" aria-hidden="true" style="--at:${Math.round(land)}ms">${strokes}</svg>`);
    const pop = btn.querySelector(".rk-pop");
    setTimeout(() => pop.remove(), land + 620);
    [...btn.parentNode.children].forEach((b, j) => {
      const d = Math.abs(j - i), p = b.querySelector(".rkp");
      if (d && p) p.animate([{ transform: "translateY(0)" }, { transform: `translateY(${-14 / d}%)`, easing: "ease-in" }, { transform: "translateY(0)" }], { duration: 260, delay: land + d * 28, easing: "ease-out" });
    });
    if (navigator.vibrate) setTimeout(() => { try { navigator.vibrate(12); } catch (e) {} }, land);
  };

  /* ---------- vignettes: four files by three ranks of a board, in square units ----------
   * p: pieces [code, x, y]; r: red pencil strokes; d: a dashed ink line; ring: a ringed square */
  const VG = {
    // a knight forks king and queen
    attack: { p: [["bK", 0, 0], ["bQ", 2, 0], ["wN", 1, 2]], arrows: [[1, 2, 0, 0], [1, 2, 2, 0]] },
    // a bishop steps between the queen and the king
    defense: { p: [["bQ", 3, 0], ["wB", 2, 1], ["wK", 1, 2]], ring: [2, 1], dash: [[2.75, 0.75, 3.1, 0.4]] },
    // the opposition: two kings, one square between them
    endgame: { p: [["bK", 2, 0], ["wK", 2, 2], ["wP", 1, 2]], dash: [[2.5, 0.98, 2.5, 2.02]], ring: [2, 1] },
    // no clue
    mixed: { p: [["wR", 0, 2], ["bN", 3, 0]], ask: true },
    // a rook takes the open file
    strategy: { p: [["bP", 0, 0], ["bP", 2, 0], ["bP", 3, 0], ["wP", 0, 1], ["wR", 1, 2]], arrows: [[1, 2, 1, 0]] },
    // the first moves: e4, knight out
    opening: { p: [["wP", 0, 2], ["wP", 1, 2], ["wP", 3, 2], ["wN", 3, 1], ["wP", 2, 0]], arrows: [[2, 2.35, 2, 0.75]] },
  };
  const arrow = ([x0, y0, x1, y1]) => {
    const a = [x0 + 0.5, y0 + 0.5], b = [x1 + 0.5, y1 + 0.5], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
    const s = [a[0] + ux * 0.42, a[1] + uy * 0.42], e = [b[0] - ux * 0.4, b[1] - uy * 0.4], m = [(s[0] + e[0]) / 2 - uy * 0.07, (s[1] + e[1]) / 2 + ux * 0.07];
    const h = (t) => { const c = Math.cos(t), n = Math.sin(t); return `${(e[0] - 0.26 * (ux * c - uy * n)).toFixed(2)} ${(e[1] - 0.26 * (ux * n + uy * c)).toFixed(2)}`; };
    const f = (q) => q.map((v) => v.toFixed(2)).join(" ");
    return `<path pathLength="1" d="M${f(s)}Q${f(m)} ${f(e)}"/><path pathLength="1" d="M${h(0.55)}L${f(e)}L${h(-0.5)}"/>`;
  };
  const ringAt = ([x, y]) => `<path pathLength="1" d="M${x + 0.16} ${y + 0.62}C${x - 0.06} ${y + 0.1} ${x + 0.5} ${y - 0.08} ${x + 0.82} ${y + 0.16}C${x + 1.16} ${y + 0.5} ${x + 0.8} ${y + 1.06} ${x + 0.42} ${y + 0.99}C${x + 0.12} ${y + 0.94} ${x - 0.02} ${y + 0.6} ${x + 0.2} ${y + 0.3}"/>`;
  F.vignette = (c) => {
    const v = VG[c];
    if (!v) return "";
    const cells = Array.from({ length: 12 }, (_, i) => `<i class="${(i % 4 + Math.floor(i / 4)) % 2 ? "d" : "l"}"></i>`).join("");
    const pcs = v.p.map(([k, x, y]) => `<img src="${F.piecePath()}/${k}.svg" alt="" draggable="false" style="left:${x * 25}%;top:${(y * 100) / 3}%">`).join("");
    const red = (v.arrows || []).map(arrow).join("") + (v.ring ? ringAt(v.ring) : "")
      + (v.dash || []).map((l) => `<path class="da" d="M${l[0]} ${l[1]}L${l[2]} ${l[3]}"/>`).join("")
      + (v.ask ? `<path pathLength="1" d="M1.5 .92C1.5 .3 2.62 .26 2.6 .98C2.58 1.46 2.04 1.42 2.05 1.98"/><path d="M2.05 2.4l.01 .01"/>` : "");
    return `<span class="vg vg-${c}" aria-hidden="true"><span class="vg-b">${cells}${pcs}<svg viewBox="0 0 4 3">${red}</svg></span></span>`;
  };
})();
