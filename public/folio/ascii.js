/* Cerno D — the last thing on every page: "cerno" lettered with the player's own moves (from Criba), and their games
 * as . = #. It dissolves towards the bottom edge. Tap (or hover) sifts it: every move falls through except the
 * characters that belong to mistakes, which stay in the mesh, in red pencil. All generated from the real data. */
(function () {
  const F = window.F, M = F.M, t = F.t;
  const GLYPHS = {
    c: [".######.", "##....##", "##......", "##......", "##......", "##....##", ".######."],
    e: [".######.", "##....##", "##....##", "########", "##......", "##....##", ".######."],
    r: ["##.####.", "###...##", "##......", "##......", "##......", "##......", "##......"],
    n: ["##.####.", "###...##", "##....##", "##....##", "##....##", "##....##", "##....##"],
    o: [".######.", "##....##", "##....##", "##....##", "##....##", "##....##", ".######."],
  };
  const chron = [...M.D.games].reverse();
  // Classic mode (no study yet, or the cover, where nothing has been analysed): letter the word with the
  // footer's classic game and leave the grid empty, the sieve before any game. Otherwise: the player's own moves.
  const streams = {};
  const streamOf = (classic) => {
    const key = classic ? "c" : "p";
    if (streams[key]) return streams[key];
    const stream = [];
    (classic ? [F.classicGame()] : chron).forEach((g) => {
      const errAt = Object.fromEntries((M.errorsByGame[g.id] || []).map((e) => [e.ply, e.judgement]));
      const first = (g.startFen.split(" ")[1] === "w") === (g.color === "white") ? 0 : 1;
      for (let k = first; k < g.plies.length; k += 2) {
        const j = errAt[k + 1], tag = j === "blunder" || j === "mistake" ? "m" : "";
        for (const ch of g.plies[k].san) stream.push([ch, tag]);
      }
    });
    return (streams[key] = stream);
  };
  const cache = {};
  function build(cpp, classic) {
    const ck = cpp + (classic ? "c" : "p");
    if (cache[ck]) return cache[ck];
    const stream = streamOf(classic);
    const chars = stream.length ? stream : [["·", ""]];
    const word = "cerno", rows = 7, W = word.length * 9 + 1, lines = [];
    let si = 0;
    for (let y = -1; y < rows + 1; y++) {
      let ln = "";
      for (let px = 0; px < W; px++) {
        const x = px - 1, li = Math.floor(x / 9), lx = x % 9;
        const on = y >= 0 && y < rows && x >= 0 && li < word.length && lx < 8 && GLYPHS[word[li]][y][lx] === "#";
        for (let k = 0; k < cpp; k++) {
          if (on) {
            const [ch, tag] = chars[si++ % chars.length];
            ln += `<span class="c ${tag || "ink"}" style="--fy:${60 + ((si * 37) % 160)}px;--dl:${(px * 13 + y * 41 + k * 7) % 420}ms">${ch}</span>`;
          } else ln += `<span class="c mesh">${(px + y) % 2 === 0 && k === 0 ? "·" : " "}</span>`;
        }
      }
      lines.push(ln);
    }
    let grid = "";
    if (classic) for (let r = 0; r < 10; r++) grid += Array(10).fill(`<span class="rq">·</span>`).join(" ") + "\n";
    else {
      const gridRows = Math.max(1, Math.ceil(chron.length / 10));
      for (let r = 0; r < gridRows; r++) grid += chron.slice(r * 10, r * 10 + 10).map((g) => `<span class="r${g.result[0]}">${g.result === "win" ? "." : g.result === "loss" ? "#" : "="}</span>`).join(" ") + "\n";
    }
    return (cache[ck] = { html: lines.join("\n"), columns: W * cpp, grid });
  }
  const wide = matchMedia("(min-width: 700px)");
  F.asciiTail = (opts = {}) => {
    const classic = !!(opts.classic || M.empty) && !!F.classicGame;
    const b = build(wide.matches ? 2 : 1, classic);
    return `<div class="tail">
      <div class="tail-art${classic ? " classic" : ""}">
        <pre class="ascii" style="--columns:${b.columns}" tabindex="0" role="img" aria-label="${t(classic ? "foot.tailClassicAria" : "foot.tailAria")}">${b.html}</pre>
        <pre class="ascii-grid" ${classic ? 'aria-hidden="true"' : `aria-label="${t("sv.grid")}"`}>${b.grid}</pre>
      </div></div>`;
  };
  F.mountTail = (root) => {
    const pre = root.querySelector(".ascii");
    if (!pre) return;
    // Keep focus and the results grid in place when the lettering changes density.
    const classic = pre.parentElement.classList.contains("classic");
    const reletter = () => {
      const b = build(wide.matches ? 2 : 1, classic);
      pre.style.setProperty("--columns", b.columns);
      pre.innerHTML = b.html;
    };
    wide.addEventListener("change", reletter);
    F.onLeave(() => wide.removeEventListener("change", reletter));
    const hover = matchMedia("(hover: hover)").matches;
    pre.addEventListener("pointerenter", (e) => { if (hover && e.pointerType === "mouse") pre.classList.add("sifting"); });
    pre.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") pre.classList.remove("sifting"); });
    pre.addEventListener("click", (e) => { if (!hover || e.pointerType !== "mouse") pre.classList.toggle("sifting"); });
    pre.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pre.classList.toggle("sifting"); } });
  };
})();
