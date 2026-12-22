/* Cerno workbook: its drawings. All of them are made of what the mark is made of: ink, bone, the
 * printed hatch and one red square or pencil stroke.
 * - F.tcIcon: Rapid (a stopwatch) and Blitz (a bolt), stamps drawn on the same tile as the Cerno mark
 * - F.rankPiece: the piece that names a band
 * - F.vignette: a corner of a board that shows what a category is about
 * - F.stamp: the rubber stamp a finished series gets */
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

  /* ---------- the stamp of a finished series ---------- */
  /** Which verdict a result gets; the words are in workbook.js. */
  F.stampWord = (right, n) => (right === n ? "all" : right >= n * 0.8 ? "good" : right >= n * 0.5 ? "half" : "low");
  F.stamp = ({ right, n, around, word, cls = "" }) => {
    const id = "st" + ++uid;
    return `<svg class="stamp ${cls}" viewBox="0 0 160 160" role="img" aria-label="${F.esc(`${right}/${n}. ${word}`)}"><defs>
      <path id="${id}p" d="M80 80m-58.5 0a58.5 58.5 0 1 1 117 0a58.5 58.5 0 1 1 -117 0"/>
      <filter id="${id}f" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="2" seed="${right + n}"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -5 3.55" result="g"/><feComposite in="SourceGraphic" in2="g" operator="in"/></filter></defs>
      <g filter="url(#${id}f)"><circle cx="80" cy="80" r="75" class="s1"/><circle cx="80" cy="80" r="50" class="s2"/>
      <text class="ar"><textPath href="#${id}p" textLength="352" lengthAdjust="spacing">${F.esc(around)}</textPath></text>
      <text x="80" y="87" class="nn">${right}<tspan class="of">/${n}</tspan></text><text x="80" y="107" class="wd">${F.esc(word)}</text></g></svg>`;
  };
})();
