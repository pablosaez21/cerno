/* Cerno: the player card (#/card), the page before the preface. Rating, type of player, a
 * summary sentence and the pentagon against the opponents: opening, tactics, endgame and
 * strategy (estimated gap with its 95% band) and aggression (style). Everything comes from
 * D.card (src/core/card.ts); this file only writes the words. Words like "better" or "worse"
 * appear only for grade A or B (|z| >= 2 on aggression); the drawing shows the estimate. */
(function () {
  const F = window.F, M = F.M, D = M.D, I = window.FOLIO_I18N;
  const t = F.t, n = F.n, esc = F.esc;
  const es = () => F.state.lang === "es";

  /* ---------- strings ---------- */
  const TRAIT = {
    en: {
      capture: ["capture more", "capture less"], check: ["give more checks", "give fewer checks"], pawn_move: ["move your pawns more", "move your pawns less"],
      equal_trade: ["trade pieces more", "trade pieces less"], queen_trade: ["trade queens more", "trade queens less"], castling: ["castle more", "castle less"],
      king_move: ["move your king more", "move your king less"], knight_move: ["lean on your knights", "use your knights less"], bishop_move: ["lean on your bishops", "use your bishops less"],
      rook_move: ["move your rooks more", "move your rooks less"], queen_move: ["move your queen more", "move your queen less"], retreat: ["retreat more", "retreat less"],
      advance: ["push your pieces forward more", "push your pieces forward less"], to_attacked_square: ["put pieces on attacked squares more", "put pieces on attacked squares less"],
      king_side_pawn_move: ["push the pawns in front of your king more", "push the pawns in front of your king less"],
    },
    es: {
      capture: ["capturas más", "capturas menos"], check: ["das más jaques", "das menos jaques"], pawn_move: ["mueves más los peones", "mueves menos los peones"],
      equal_trade: ["cambias más piezas", "cambias menos piezas"], queen_trade: ["cambias más las damas", "cambias menos las damas"], castling: ["enrocas más", "enrocas menos"],
      king_move: ["mueves más el rey", "mueves menos el rey"], knight_move: ["te apoyas más en los caballos", "usas menos los caballos"], bishop_move: ["te apoyas más en los alfiles", "usas menos los alfiles"],
      rook_move: ["mueves más las torres", "mueves menos las torres"], queen_move: ["mueves más la dama", "mueves menos la dama"], retreat: ["retiras más piezas", "retiras menos piezas"],
      advance: ["avanzas más las piezas", "avanzas menos las piezas"], to_attacked_square: ["llevas más piezas a casillas atacadas", "llevas menos piezas a casillas atacadas"],
      king_side_pawn_move: ["empujas más los peones de tu enroque", "empujas menos los peones de tu enroque"],
    },
  };
  const TYPE = {
    en: {
      attacker: ["Attacker", "You go for the king: checks, advances and forcing moves."],
      simplifier: ["Simplifier", "You trade pieces to reach simpler positions."],
      manoeuvrer: ["Manoeuvrer", "You lean on your pieces and relocate rather than pushing pawns or forcing trades."],
      pawn_stormer: ["Pawn stormer", "You push the pawns on your king’s side to open lines."],
      structural: ["Structural", "You play through your pawns and the structure."],
      cautious: ["Cautious", "Safety first: you avoid exposing yourself and favour controlled positions."],
      active_king: ["Active king", "You use your king as an active piece in the fight."],
      instinctive: ["Instinctive", "Your moves match players at your level, but you play them faster than your opponents."],
      deliberate: ["Deliberate", "Your moves match players at your level, taking more time per decision than your opponents."],
      balanced: ["Balanced", "You choose like players at your level; nothing pulls strongly to one side."],
    },
    es: {
      attacker: ["Atacante", "Vas a por el rey: jaques, avances y jugadas que obligan."],
      simplifier: ["Simplificador", "Cambias piezas para llegar a posiciones más sencillas."],
      manoeuvrer: ["Maniobrero", "Te apoyas en las piezas y recolocas antes que empujar peones o forzar cambios."],
      pawn_stormer: ["Lanzapeones", "Empujas los peones del lado de tu rey para abrir líneas."],
      structural: ["Estructural", "Juegas con los peones y la estructura antes que con las piezas."],
      cautious: ["Prudente", "Primero la seguridad: evitas exponerte y buscas posiciones controladas."],
      active_king: ["Rey activo", "Usas el rey como una pieza más en la lucha."],
      instinctive: ["Intuitivo", "En el tablero eliges como tu nivel, pero juegas más rápido que tus rivales."],
      deliberate: ["Reflexivo", "En el tablero eliges como tu nivel, pensando cada jugada más que tus rivales."],
      balanced: ["Equilibrado", "Eliges como los jugadores de tu nivel; nada se dispara hacia un extremo."],
    },
  };
  /* [label, definition, highConfirmed, highSuggestive, lowConfirmed, lowSuggestive, highA, highB, lowA, lowB] */
  const AXIS = {
    en: {
      "phase:opening": ["Opening", "", "better", "looks better", "worse", "looks worse"],
      "demand:forcing": ["Tactics", "Positions where the best move captures or checks.", "better", "looks better", "worse", "looks worse"],
      "phase:endgame": ["Endgame", "", "better", "looks better", "worse", "looks worse"],
      "demand:quiet": ["Strategy", "Positions where the best move neither captures nor checks.", "better", "looks better", "worse", "looks worse"],
      aggression: ["Aggression", "Checks, captures, piece advances, moves to attacked squares and king-side pawn pushes.", "more aggressive", "looks more aggressive", "more restrained", "looks more restrained", "You play more aggressively than your opponents", "You seem to play more aggressively than your opponents", "You play more restrained chess than your opponents", "You seem to play more restrained chess than your opponents"],
    },
    es: {
      "phase:opening": ["Apertura", "", "mejor", "parece mejor", "peor", "parece peor"],
      "demand:forcing": ["Táctica", "Posiciones en las que la mejor jugada captura o da jaque.", "mejor", "parece mejor", "peor", "parece peor"],
      "phase:endgame": ["Finales", "", "mejor", "parece mejor", "peor", "parece peor"],
      "demand:quiet": ["Estrategia", "Posiciones en las que la mejor jugada no captura ni da jaque.", "mejor", "parece mejor", "peor", "parece peor"],
      aggression: ["Agresividad", "Jaques, capturas, avances de piezas, jugadas a casillas atacadas y peones de tu flanco de rey.", "más agresivo", "parece más agresivo", "más contenido", "parece más contenido", "Juegas de forma más agresiva que tus rivales", "Parece que juegas de forma más agresiva que tus rivales", "Juegas de forma más contenida que tus rivales", "Parece que juegas de forma más contenida que tus rivales"],
    },
  };
  const PERF = {
    en: { "phase:opening": "the opening", "phase:middlegame": "the middlegame", "phase:endgame": "the endgame", "demand:forcing": "tactics", "demand:quiet": "strategy" },
    es: { "phase:opening": "la apertura", "phase:middlegame": "el medio juego", "phase:endgame": "el final", "demand:forcing": "la táctica", "demand:quiet": "la estrategia" },
  };
  const TC_NAME = {
    en: { bullet: "Bullet", blitz: "Blitz", rapid: "Rapid", classical: "Classical", daily: "Daily" },
    es: { bullet: "bala", blitz: "blitz", rapid: "rápidas", classical: "clásicas", daily: "diarias" },
  };
  Object.assign(I.en, {
    "pc.title": "Player card", "pc.type": "Type of player",
    "pc.rating": (p) => `${p.tc} rating<br>${p.site}`, "pc.noRating": "No rating",
    "pc.record.blitz": (p) => `${p.n} blitz games${p.of} · ${p.w} won, ${p.d} drawn, ${p.l} lost`,
    "pc.record.all": (p) => `${p.n} games · ${p.w} won, ${p.d} drawn, ${p.l} lost`,
    "pc.record.of": (p) => ` (of ${p.total})`,
    "pc.w.neutral": "like your opponents", "pc.w.unresolved": "within noise", "pc.w.insufficient": "not enough data", "pc.w.missing": "not computed",
    "pc.ref": "Your opponents", "pc.refTip": "The players you faced in these games. Where your line leaves the area you play better than them, and where it stays inside, worse. On aggression, leaving the area means attacking more than them.",
    "pc.key.band": "Margin of error", "pc.key.a": "Confirmed", "pc.key.b": "Looks so",
    "pc.traits": (p) => `Compared with players at your level, you ${p.list}.`,
    "pc.pace.faster": "You also play faster than your opponents.", "pc.pace.slower": "You also play slower than your opponents.",
    "pc.weakA": (p) => `you play worse than your opponents in ${p.list}`, "pc.weakB": (p) => `everything points to you playing worse than your opponents in ${p.list}`,
    "pc.strongA": (p) => `in ${p.list} you are better than them`, "pc.strongB": (p) => `in ${p.list} you seem to be better than them`,
    "pc.though": (p) => `Although ${p.weak}, ${p.strong}.`,
    "pc.loss": (p) => `What costs you most is ${p.area}: ${p.share} of what you lose.`,
    "pc.tap.A": (p) => `${p.clause}${p.why}.`,
    "pc.tap.B": (p) => `${p.clause}${p.why}, though it is not certain yet.`,
    "pc.tap.N0": "On this axis you choose like your opponents.",
    "pc.tap.perfA": (p) => `In ${p.area} you play ${p.better} than your opponents: ${p.gap} Elo (${p.lo} to ${p.hi}).`,
    "pc.tap.perfB": (p) => `In ${p.area} you seem to play ${p.better} than your opponents: ${p.gap} Elo (${p.lo} to ${p.hi}), though it is not certain yet.`,
    "pc.tap.perfC": (p) => `In ${p.area} the estimated gap is ${p.gap} Elo (${p.lo} to ${p.hi}): not yet distinguishable from noise.`,
    "pc.better": "better", "pc.worse": "worse",
    "pc.tap.insuff": "Not enough moves yet on this axis.",
    "pc.tap.missing": "Not computed in this study.",
    "pc.nums": "Numbers",
    "pc.numsPerf": (p) => `Grade ${p.grade} · smallest gap these games can detect: ${p.det} Elo · ${p.n} moves.`,
    "pc.numsFoot.style": "Controlled against your opponents in the same games (Maia-3 reference: Lichess blitz players, not you).",
    "pc.numsFoot.perf": "Against your opponents in the same games (Maia-3 reference: Lichess blitz players, not you).",
    "pc.train": "Train it", "pc.seeLevel": "See full comparison",
    "loss.tactics": "tactics", "loss.strategy": "strategy", "loss.openings": "the openings", "loss.endgames": "the endgames",
  });
  Object.assign(I.es, {
    "pc.title": "Ficha del jugador", "pc.type": "Tipo de jugador",
    "pc.rating": (p) => `Elo ${p.tc}<br>${p.site}`, "pc.noRating": "Sin Elo",
    "pc.record.blitz": (p) => `${p.n} partidas de blitz${p.of} · ${p.w} ganadas, ${p.d} tablas, ${p.l} perdidas`,
    "pc.record.all": (p) => `${p.n} partidas · ${p.w} ganadas, ${p.d} tablas, ${p.l} perdidas`,
    "pc.record.of": (p) => ` (de ${p.total})`,
    "pc.w.neutral": "como tus rivales", "pc.w.unresolved": "dentro del ruido", "pc.w.insufficient": "sin datos aún", "pc.w.missing": "sin calcular",
    "pc.ref": "Tus rivales", "pc.refTip": "Los jugadores contra los que has jugado estas partidas. Donde tu línea sale de la zona juegas mejor que ellos, y donde se queda dentro, peor. En agresividad, salir de la zona es atacar más que ellos.",
    "pc.key.band": "Margen de error", "pc.key.a": "Seguro", "pc.key.b": "Parece",
    "pc.traits": (p) => `Frente a los jugadores de tu nivel, ${p.list}.`,
    "pc.pace.faster": "Y juegas más rápido que tus rivales.", "pc.pace.slower": "Y juegas más despacio que tus rivales.",
    "pc.weakA": (p) => `juegas peor que tus rivales en ${p.list}`, "pc.weakB": (p) => `todo apunta a que juegas peor que tus rivales en ${p.list}`,
    "pc.strongA": (p) => `en ${p.list} eres mejor que ellos`, "pc.strongB": (p) => `en ${p.list} parece que eres mejor que ellos`,
    "pc.though": (p) => `Aunque ${p.weak}, ${p.strong}.`,
    "pc.loss": (p) => `Lo que más te cuesta es ${p.area}: el ${p.share} de lo que pierdes.`,
    "pc.tap.A": (p) => `${p.clause}${p.why}.`,
    "pc.tap.B": (p) => `${p.clause}${p.why}, aunque aún no es seguro.`,
    "pc.tap.N0": "En este eje eliges como tus rivales.",
    "pc.tap.perfA": (p) => `En ${p.area} juegas ${p.better} que tus rivales: ${p.gap} Elo (de ${p.lo} a ${p.hi}).`,
    "pc.tap.perfB": (p) => `En ${p.area} parece que juegas ${p.better} que tus rivales: ${p.gap} Elo (de ${p.lo} a ${p.hi}), aunque aún no es seguro.`,
    "pc.tap.perfC": (p) => `En ${p.area} la diferencia estimada es de ${p.gap} Elo (de ${p.lo} a ${p.hi}): aún no se distingue del ruido.`,
    "pc.better": "mejor", "pc.worse": "peor",
    "pc.tap.insuff": "Aún no hay jugadas suficientes en este eje.",
    "pc.tap.missing": "No se ha calculado en este estudio.",
    "pc.nums": "Números",
    "pc.numsPerf": (p) => `Nota ${p.grade} · diferencia más pequeña que estas partidas pueden detectar: ${p.det} Elo · ${p.n} jugadas.`,
    "pc.numsFoot.style": "Controlado frente a tus rivales de estas mismas partidas (referencia Maia-3: jugadores de blitz de Lichess, no tú).",
    "pc.numsFoot.perf": "Frente a tus rivales de estas mismas partidas (referencia Maia-3: jugadores de blitz de Lichess, no tú).",
    "pc.train": "Entrénalo", "pc.seeLevel": "Ver comparación completa",
    "loss.tactics": "la táctica", "loss.strategy": "la estrategia", "loss.openings": "la apertura", "loss.endgames": "el final",
  });

  const L = () => (F.state.lang === "es" ? "es" : "en");
  const sign = (v, d = 1) => (v > 0 ? "+" : v < 0 ? "−" : "") + n(Math.abs(v), d);
  const list = (xs) => (xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + (es() ? " y " : " and ") + xs[xs.length - 1]);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const axMeta = (id) => AXIS[L()][id] || [id, "", "", "", "", "", "", "", "", ""];
  const elo = (v) => sign(Math.round(v), 0);
  const axName = (id) => axMeta(id)[0];
  const SITE = { chesscom: "Chess.com", lichess: "Lichess", pgn: "PGN" };
  const recOf = (id) => (D.recommendations || []).find((r) => r.findingId === "profile:" + id);

  function axisWord(a) {
    if (a.state === "insufficient") return t("pc.w.insufficient");
    if (a.state === "missing") return t("pc.w.missing");
    if (a.state === "unresolved") return t("pc.w.unresolved");
    if (a.state === "neutral") return t("pc.w.neutral");
    const m = axMeta(a.id);
    if (a.direction === "high") return a.state === "confirmed" ? m[2] : m[3];
    return a.state === "confirmed" ? m[4] : m[5];
  }

  function driverPhrase(d) {
    const pair = TRAIT[L()][d.id];
    return pair ? pair[d.more ? 0 : 1] : d.id;
  }

  function driverNumbers(d) {
    const vs = d.observed !== undefined && d.expected !== undefined
      ? `${F.pct(d.observed, 1)} ${es() ? "frente a" : "vs"} ${F.pct(d.expected, 1)} `
      : "";
    return `${driverPhrase(d)}: ${vs}(z = ${sign(d.z, 1)})`;
  }

  /* ---------- the sentence: rules over the card's data ---------- */
  F.cardSentence = (c) => {
    const out = [];
    const p = c.profile;
    if (p) {
      const traits = p.traits || [];
      if (traits.length) {
        out.push(t("pc.traits", { list: list(traits.map((x) => (TRAIT[L()][x.attribute] || [x.attribute, x.attribute])[x.more ? 0 : 1])) }));
        if (p.pace) out.push(t("pc.pace." + p.pace));
      }
      const perf = p.performance || [];
      const pick = (state, dir) => perf.filter((x) => x.state === state && x.direction === dir).map((x) => PERF[L()][x.id]).filter(Boolean);
      const wA = pick("confirmed", "weaker"), wB = pick("suggestive", "weaker"), sA = pick("confirmed", "stronger"), sB = pick("suggestive", "stronger");
      const weak = wA.length ? t("pc.weakA", { list: list(wA) }) : wB.length ? t("pc.weakB", { list: list(wB) }) : "";
      const strong = sA.length ? t("pc.strongA", { list: list(sA) }) : sB.length ? t("pc.strongB", { list: list(sB) }) : "";
      if (weak && strong) out.push(t("pc.though", { weak, strong }));
      else if (weak || strong) out.push(cap(weak || strong.replace(es() ? " ellos" : " them", es() ? " tus rivales" : " your opponents")) + ".");
    }
    if (c.mainLoss) out.push(t("pc.loss", { area: t("loss." + c.mainLoss.area), share: F.pct(c.mainLoss.share) }));
    return out.join(" ");
  };

  /* ---------- the pentagon ---------- */
  function pentagon(axes, sel) {
    const k = axes.length, CX = 400, CY = 335, R0 = 120, STEP = 42, RO = R0 + 2 * STEP + 12;
    const pt = (r, i) => { const a = (2 * Math.PI * i) / k; return [CX + r * Math.sin(a), CY - r * Math.cos(a)]; };
    const P = (xy) => xy.map((v) => v.toFixed(1)).join(" ");
    const SPAN = 2 * STEP + 8, rad = (v) => R0 + (v || 0) * SPAN;
    const rv = axes.map((a) => rad(a.position));
    const nd = (a) => a.state === "insufficient" || a.state === "missing";
    let g = `<defs><pattern id="pc-hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line class="pc-hl" x1="0" y1="0" x2="0" y2="9"/></pattern></defs><circle class="pc-outer" cx="${CX}" cy="${CY}" r="${RO}"/>`;
    axes.forEach((_, i) => { const [x, y] = pt(RO, i); g += `<line class="pc-spoke" x1="${CX}" y1="${CY}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; });
    g += `<polygon class="pc-riv" data-ref tabindex="0" role="button" aria-label="${esc(t("pc.ref"))}: ${esc(t("pc.refTip"))}" fill="url(#pc-hatch)" points="${axes.map((_, i) => P(pt(R0, i))).join(" ")}"/>`;
    // Red-pencil loop around the opponents' area, drawn when its note is open (same hand as .ring).
    const wob = [27, 21, 30, 22, 25], lp = axes.map((_, i) => pt(R0 + wob[i % wob.length], i));
    const mid = (a, b, f = 0.5) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    let d = `M${P(mid(lp[0], lp[1], 0.42))}`;
    for (let i = 1; i <= k; i++) d += ` Q${P(lp[i % k])} ${P(mid(lp[i % k], lp[(i + 1) % k], i === k ? 0.62 : 0.5))}`;
    g += `<path class="pc-trace" pathLength="1" d="${d}"/>`;
    axes.forEach((a, i) => {
      if (!a.band) return;
      const [x0, y0] = pt(rad(a.band[0]), i), [x1, y1] = pt(rad(a.band[1]), i);
      g += `<line class="pc-band" x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}"/>`;
    });
    g += `<polygon class="pc-you" points="${axes.map((_, i) => P(pt(rv[i], i))).join(" ")}"/>`;
    axes.forEach((a, i) => {
      const j = (i + 1) % k, [x0, y0] = pt(rv[i], i), [x1, y1] = pt(rv[j], j);
      g += `<line class="pc-edge${nd(a) || nd(axes[j]) ? " pc-nd" : ""}" x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}"/>`;
    });
    axes.forEach((a, i) => {
      const [x, y] = pt(rv[i], i);
      if (a.state === "confirmed") g += `<circle class="pc-v pc-a" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7.5"/>`;
      else if (a.state === "suggestive") g += `<circle class="pc-v pc-b" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7"/>`;
      else if (a.state === "unresolved" || a.state === "neutral") g += `<circle class="pc-v pc-c" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/>`;
      else if (nd(a)) g += `<rect class="pc-v pc-n" x="${(x - 6).toFixed(1)}" y="${(y - 6).toFixed(1)}" width="12" height="12" transform="rotate(45 ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
    });
    axes.forEach((a, i) => {
      const [x, y] = pt(RO + 30, i), s = Math.sin((2 * Math.PI * i) / k), co = Math.cos((2 * Math.PI * i) / k);
      const anchor = Math.abs(s) < 0.2 ? "middle" : s > 0 ? "start" : "end";
      const top = co > 0.2 ? y - 6 : co < -0.2 ? y + 18 : y + 8;
      const bw = 190, bx = anchor === "middle" ? x - bw / 2 : anchor === "start" ? x - 12 : x - bw + 12;
      const cls = `pc-ax${nd(a) ? " pc-none" : ""}${a.state === "confirmed" ? " pc-conf" : a.state === "suggestive" ? " pc-sugg" : ""}${sel === a.id ? " pc-sel" : ""}`;
      const st = axisWord(a);
      g += `<g class="${cls}" data-axis="${a.id}" role="button" tabindex="0" aria-pressed="${sel === a.id}" aria-label="${esc(axName(a.id))}: ${esc(st)}">
        <rect class="pc-hit" x="${bx.toFixed(1)}" y="${(top - 30).toFixed(1)}" width="${bw}" height="42" rx="4"/>
        <text class="pc-lb" text-anchor="${anchor}" x="${x.toFixed(1)}" y="${top.toFixed(1)}">${esc(axName(a.id))}</text></g>`;
    });
    return `<svg class="pc-pent" viewBox="-40 0 880 670" role="group" aria-label="${esc(t("pc.title"))}">${g}</svg>`;
  }

  function tap(a) {
    const m = axMeta(a.id);
    const name = `<b>${esc(m[0])}.</b> `;
    const def = m[1] ? `<span class="pc-def">${esc(m[1])}</span>` : "";
    if (a.state === "missing") return `<p class="pc-tap">${name}${t("pc.tap.missing")} ${def}</p>`;
    if (a.state === "insufficient") return `<p class="pc-tap">${name}${t("pc.tap.insuff")} ${def}</p>`;
    let body, nums = "";
    if (a.kind === "performance") {
      const p = { area: PERF[L()][a.id], gap: elo(a.gap), lo: elo(a.ci95[0]), hi: elo(a.ci95[1]), better: t(a.gap >= 0 ? "pc.better" : "pc.worse") };
      body = t(a.state === "confirmed" ? "pc.tap.perfA" : a.state === "suggestive" ? "pc.tap.perfB" : "pc.tap.perfC", p);
      const items = t("pc.numsPerf", { grade: a.grade, det: n(Math.round(a.detectableGap || 0), 0), n: n(a.decisions || 0, 0) });
      nums = `<details class="pc-nums"><summary>${t("pc.nums")}</summary><p class="num">${esc(items)} ${esc(t("pc.numsFoot.perf"))}</p></details>`;
    } else {
      const drivers = a.drivers || [];
      if (a.state === "neutral") body = t("pc.tap.N0");
      else {
        const clause = a.direction === "high" ? (a.state === "confirmed" ? m[6] : m[7]) : (a.state === "confirmed" ? m[8] : m[9]);
        const whyList = drivers.slice(0, 2).map(driverPhrase);
        const why = whyList.length ? `: ${es() ? "" : "you "}${list(whyList)}` : "";
        body = t(a.state === "confirmed" ? "pc.tap.A" : "pc.tap.B", { clause, why });
      }
      const items = drivers.map(driverNumbers).join("; ");
      if (items) nums = `<details class="pc-nums"><summary>${t("pc.nums")}</summary><p class="num">${esc(items)}. ${esc(t("pc.numsFoot.style"))}</p></details>`;
    }
    return `<p class="pc-tap">${name}${esc(body)} ${def}</p>${nums}`;
  }

  const key = () => `<div class="pc-key"><span><i class="pc-sw" aria-hidden="true"></i>${t("pc.ref")}</span>
    <span><svg viewBox="0 0 22 16" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><line x1="3" y1="8" x2="19" y2="8" class="pc-band"/></svg>${t("pc.key.band")}</span>
    <span><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" class="pc-v pc-a"/></svg>${t("pc.key.a")}</span>
    <span><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.5" class="pc-v pc-b"/></svg>${t("pc.key.b")}</span></div>`;

  function pickInitialAxis(axes) {
    const byMag = (xs) => [...xs].sort((a, b) => Math.abs(b.position || 0) - Math.abs(a.position || 0))[0];
    return byMag(axes.filter((a) => a.state === "confirmed"))
      || byMag(axes.filter((a) => a.state === "suggestive"))
      || axes.find((a) => a.state !== "insufficient" && a.state !== "missing")
      || axes[0];
  }

  /* =============== #/card =============== */
  F.route(/^\/card$/, () => {
    const c = D.card;
    if (!c) return { html: `<div class="page"><h1 class="title">${t("pc.title")}</h1></div>`, nav: "contents", ribbon: "card", where: t("pc.title"), title: t("pc.title") };
    const r = c.rating;
    const tcLabel = r ? (TC_NAME[L()][r.timeClass || "blitz"] || r.timeClass || "blitz") : "";
    const rec = c.record || { games: 0, win: 0, draw: 0, loss: 0, timeClass: "blitz", totalGames: 0 };
    const ofTotal = rec.timeClass === "blitz" && rec.totalGames && rec.totalGames > rec.games ? t("pc.record.of", { total: rec.totalGames }) : "";
    const recText = t(rec.timeClass === "all" ? "pc.record.all" : "pc.record.blitz", { n: rec.games, of: ofTotal, w: rec.win, d: rec.draw, l: rec.loss });
    const head = `<p class="kicker">${t("pc.title")}</p>
      <div class="pc-head"><div class="pc-elo num">${r ? String(r.value) : "–"}<small>${r ? t("pc.rating", { tc: tcLabel, site: SITE[r.source] || r.source }) : t("pc.noRating")}</small></div>
      <div class="pc-who"><b>${esc(c.player)}</b><span class="num">${recText}</span></div></div>`;
    const p = c.profile;
    const ty = p && p.type && TYPE[L()][p.type] ? p.type : null;
    const perfRec = p && (p.performance || []).map((x) => recOf(x.id)).find(Boolean);
    const perfLink = perfRec
      ? `<a class="more" href="#/preface#rec${perfRec.rank}">${t("pc.train")}</a>`
      : p && (p.performance || []).length
        ? `<a class="more" href="#/level">${t("pc.seeLevel")}</a>`
        : "";
    const blitzCount = (D.sample && D.sample.byTimeClass && D.sample.byTimeClass.blitz) || (rec.timeClass === "blitz" ? rec.games : 0);
    const sent = F.cardSentence(c);
    const typeBlock = `<div class="pc-type">${ty ? `<p class="k">${t("pc.type")}</p><h1>${esc(TYPE[L()][ty][0])}</h1><p class="tw">${esc(TYPE[L()][ty][1])}</p>` : ""}
      ${sent ? `<p class="pc-sent">${sent}</p>` : ""}${perfLink}
      ${p ? "" : `<p class="small muted" style="margin-top:12px">${t("lv.none", { reduced: D.level && D.level.mode === "reduced", min: 30, blitz: blitzCount })}</p>`}</div>`;
    const axes = p && p.axes && p.axes.length ? p.axes : null;
    const sel0 = axes ? pickInitialAxis(axes) : null;
    const right = axes ? `<figure class="fig pc-fig"><div data-pent>${pentagon(axes, sel0.id)}</div><div data-tap aria-live="polite">${tap(sel0)}</div>${key()}</figure>` : "";
    const html = `<div class="spread"><div class="row"><div class="v">${head}${typeBlock}</div><div class="r">${right}</div></div>
      <div class="row full"><div class="v"><hr class="rule"><div style="display:flex;justify-content:flex-end"><a class="more" href="#/preface">${t("nav.preface")}</a></div></div></div></div>`;
    return {
      html, nav: "contents", ribbon: "card", where: t("pc.title"), title: t("pc.title"),
      after(root) {
        if (!axes) return;
        const box = root.querySelector("[data-pent]"), tapBox = root.querySelector("[data-tap]");
        let cur = sel0, refOn = false;
        const pick = (el) => {
          const a = axes.find((x) => x.id === el.dataset.axis); if (!a) return;
          cur = a; refOn = false; tapBox.style.minHeight = "";
          box.innerHTML = pentagon(axes, a.id); tapBox.innerHTML = tap(a);
          box.querySelector(`[data-axis="${a.id}"]`)?.focus();
        };
        // The hatched area explains itself on hover, focus or tap: the red pencil loops it and a margin
        // note takes the place of the axis text below; nothing is written inside the drawing.
        const showRef = (on) => {
          if (on === refOn) return;
          refOn = on;
          box.querySelector(".pc-pent")?.classList.toggle("pc-on", on);
          if (on) {
            tapBox.style.minHeight = `${tapBox.offsetHeight}px`;
            tapBox.innerHTML = `<p class="note hard pc-refnote sw-in"><span class="nt">${esc(t("pc.ref"))}</span>${esc(t("pc.refTip"))}</p>`;
          } else { tapBox.innerHTML = tap(cur); tapBox.style.minHeight = ""; }
        };
        box.addEventListener("pointerover", (e) => { if (e.pointerType === "mouse" && e.target.closest("[data-ref]")) showRef(true); });
        box.addEventListener("pointerout", (e) => { if (e.pointerType === "mouse" && e.target.closest("[data-ref]")) showRef(false); });
        box.addEventListener("focusin", (e) => showRef(!!e.target.closest("[data-ref]")));
        box.addEventListener("focusout", () => showRef(false));
        root.addEventListener("click", (e) => { if (!e.target.closest("[data-ref]")) showRef(false); });
        box.addEventListener("click", (e) => {
          if (e.target.closest("[data-ref]")) { showRef(!refOn); return; }
          const el = e.target.closest("[data-axis]"); if (el) pick(el);
        });
        box.addEventListener("keydown", (e) => { if (e.key !== "Enter" && e.key !== " ") return; const el = e.target.closest("[data-axis]"); if (el) { e.preventDefault(); pick(el); } });
      },
    };
  });
})();
