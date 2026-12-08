/* Cerno: the player card (#/card), the page before the preface. Rating, type of player, a
 * summary sentence and the five-axis style pentagon (attack, trading, pieces, caution, pace).
 * Everything comes from D.card (src/core/card.ts); this file only writes the words. A vertex
 * moves only by evidence: on the reference line within noise, one step for suggestive (|z| >= 2),
 * two steps for confirmed (|z| >= 3). */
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
  const PACE_DRIVER = {
    en: {
      share_moves_under_1_5s: ["play more instant moves (under 1.5 s)", "play fewer instant moves (under 1.5 s)"],
      time_per_move_opening: ["spend more time in the opening", "play the opening faster"],
      time_per_move_middlegame: ["spend more time in the middlegame", "play the middlegame faster"],
      time_per_move_endgame: ["spend more time in the endgame", "play the endgame faster"],
    },
    es: {
      share_moves_under_1_5s: ["haces más jugadas rápidas (en menos de 1,5 s)", "haces menos jugadas rápidas (en menos de 1,5 s)"],
      time_per_move_opening: ["gastas más tiempo en la apertura", "juegas más rápido la apertura"],
      time_per_move_middlegame: ["gastas más tiempo en el medio juego", "juegas más rápido el medio juego"],
      time_per_move_endgame: ["gastas más tiempo en el final", "juegas más rápido el final"],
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
      attack: ["Attack", "Checks, piece advances and king-side pawn pushes.", "more aggressive", "looks more aggressive", "more restrained", "looks more restrained", "You play more aggressively than players at your level", "You seem to play more aggressively than players at your level", "You play more restrained chess than players at your level", "You seem to play more restrained chess than players at your level"],
      trades: ["Trading", "Captures, equal piece trades and queen trades.", "trades more", "looks to trade more", "avoids trades", "looks to avoid trades", "You trade more willingly than players at your level", "You seem to trade more willingly than players at your level", "You avoid trades more than players at your level", "You seem to avoid trades more than players at your level"],
      pieces: ["Pieces", "Knight, bishop, rook and queen moves versus pawn moves.", "more piece play", "looks piece-led", "more pawn play", "looks pawn-led", "You lean more on your pieces than players at your level", "You seem to lean more on your pieces than players at your level", "You play more through your pawns than players at your level", "You seem to play more through your pawns than players at your level"],
      caution: ["Caution", "Castling and retreats versus moving to attacked squares and king moves.", "more cautious", "looks more cautious", "more daring", "looks more daring", "You play more cautiously than players at your level", "You seem to play more cautiously than players at your level", "You take more risks than players at your level", "You seem to take more risks than players at your level"],
      pace: ["Pace", "Time per move and share of moves under 1.5 s against your opponents.", "faster", "looks faster", "slower", "looks slower", "You play faster than your opponents", "You seem to play faster than your opponents", "You play slower than your opponents", "You seem to play slower than your opponents"],
    },
    es: {
      attack: ["Ataque", "Jaques, avances de piezas y peones del flanco de rey.", "más agresivo", "parece más agresivo", "más contenido", "parece más contenido", "Juegas de forma más agresiva que los jugadores de tu nivel", "Parece que juegas de forma más agresiva que los jugadores de tu nivel", "Juegas de forma más contenida que los jugadores de tu nivel", "Parece que juegas de forma más contenida que los jugadores de tu nivel"],
      trades: ["Cambios", "Capturas, cambios de piezas iguales y cambios de damas.", "cambia más", "parece cambiar más", "evita cambios", "parece evitar cambios", "Buscas los cambios más que los jugadores de tu nivel", "Parece que buscas los cambios más que los jugadores de tu nivel", "Evitas cambiar más que los jugadores de tu nivel", "Parece que evitas cambiar más que los jugadores de tu nivel"],
      pieces: ["Piezas", "Jugadas de caballo, alfil, torre y dama frente a jugadas de peón.", "más con piezas", "parece de piezas", "más con peones", "parece de peones", "Te apoyas más en las piezas que los jugadores de tu nivel", "Parece que te apoyas más en las piezas que los jugadores de tu nivel", "Te apoyas más en los peones que los jugadores de tu nivel", "Parece que te apoyas más en los peones que los jugadores de tu nivel"],
      caution: ["Prudencia", "Enroques y retiradas frente a casillas atacadas y jugadas de rey.", "más prudente", "parece más prudente", "más arriesgado", "parece más arriesgado", "Juegas con más prudencia que los jugadores de tu nivel", "Parece que juegas con más prudencia que los jugadores de tu nivel", "Asumes más riesgo que los jugadores de tu nivel", "Parece que asumes más riesgo que los jugadores de tu nivel"],
      pace: ["Ritmo", "Tiempo por jugada y proporción de jugadas en menos de 1,5 s frente a tus rivales.", "más rápido", "parece más rápido", "más despacio", "parece más despacio", "Juegas más rápido que tus rivales", "Parece que juegas más rápido que tus rivales", "Juegas más despacio que tus rivales", "Parece que juegas más despacio que tus rivales"],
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
    "pc.w.neutral": "like your level", "pc.w.insufficient": "not enough data", "pc.w.noClock": "no clock data", "pc.w.missing": "not computed",
    "pc.line": "like your level",
    "pc.key.out": "Outwards: more", "pc.key.in": "Inwards: less", "pc.key.a": "Confirmed", "pc.key.b": "Looks so",
    "pc.traits": (p) => `Compared with players at your level, you ${p.list}.`,
    "pc.pace.faster": "You also play faster than your opponents.", "pc.pace.slower": "You also play slower than your opponents.",
    "pc.weakA": (p) => `you play worse than your opponents in ${p.list}`, "pc.weakB": (p) => `everything points to you playing worse than your opponents in ${p.list}`,
    "pc.strongA": (p) => `in ${p.list} you are better than them`, "pc.strongB": (p) => `in ${p.list} you seem to be better than them`,
    "pc.though": (p) => `Although ${p.weak}, ${p.strong}.`,
    "pc.loss": (p) => `What costs you most is ${p.area}: ${p.share} of what you lose.`,
    "pc.tap.A": (p) => `${p.clause}${p.why}.`,
    "pc.tap.B": (p) => `${p.clause}${p.why}, though it is not certain yet.`,
    "pc.tap.N0": "On this axis your choices match players at your level.",
    "pc.tap.N0pace": "Your clock pace matches your opponents in these games.",
    "pc.tap.noClock": "Not enough games with clock data to measure pace.",
    "pc.tap.insuff": "Not enough data yet on this axis.",
    "pc.tap.missing": "Not computed in this study.",
    "pc.nums": "Numbers",
    "pc.numsFoot.style": "Controlled against your opponents in the same games (Maia-3 Lichess blitz reference).",
    "pc.numsFoot.pace": "Paired player minus opponent difference across the same games.",
    "pc.train": "Train it", "pc.seeLevel": "See full comparison",
    "loss.tactics": "tactics", "loss.strategy": "strategy", "loss.openings": "the openings", "loss.endgames": "the endgames",
  });
  Object.assign(I.es, {
    "pc.title": "Ficha del jugador", "pc.type": "Tipo de jugador",
    "pc.rating": (p) => `Elo ${p.tc}<br>${p.site}`, "pc.noRating": "Sin Elo",
    "pc.record.blitz": (p) => `${p.n} partidas de blitz${p.of} · ${p.w} ganadas, ${p.d} tablas, ${p.l} perdidas`,
    "pc.record.all": (p) => `${p.n} partidas · ${p.w} ganadas, ${p.d} tablas, ${p.l} perdidas`,
    "pc.record.of": (p) => ` (de ${p.total})`,
    "pc.w.neutral": "como tu nivel", "pc.w.insufficient": "sin datos aún", "pc.w.noClock": "sin datos de reloj", "pc.w.missing": "sin calcular",
    "pc.line": "como tu nivel",
    "pc.key.out": "Hacia fuera: más", "pc.key.in": "Hacia dentro: menos", "pc.key.a": "Seguro", "pc.key.b": "Parece",
    "pc.traits": (p) => `Frente a los jugadores de tu nivel, ${p.list}.`,
    "pc.pace.faster": "Y juegas más rápido que tus rivales.", "pc.pace.slower": "Y juegas más despacio que tus rivales.",
    "pc.weakA": (p) => `juegas peor que tus rivales en ${p.list}`, "pc.weakB": (p) => `todo apunta a que juegas peor que tus rivales en ${p.list}`,
    "pc.strongA": (p) => `en ${p.list} eres mejor que ellos`, "pc.strongB": (p) => `en ${p.list} parece que eres mejor que ellos`,
    "pc.though": (p) => `Aunque ${p.weak}, ${p.strong}.`,
    "pc.loss": (p) => `Lo que más te cuesta es ${p.area}: el ${p.share} de lo que pierdes.`,
    "pc.tap.A": (p) => `${p.clause}${p.why}.`,
    "pc.tap.B": (p) => `${p.clause}${p.why}, aunque aún no es seguro.`,
    "pc.tap.N0": "En este eje eliges de forma parecida a los jugadores de tu nivel.",
    "pc.tap.N0pace": "En estas partidas llevas un ritmo parecido al de tus rivales.",
    "pc.tap.noClock": "No hay suficientes partidas con reloj para medir el ritmo.",
    "pc.tap.insuff": "Aún no hay datos suficientes en este eje.",
    "pc.tap.missing": "No se ha calculado en este estudio.",
    "pc.nums": "Números",
    "pc.numsFoot.style": "Controlado frente a tus rivales de estas mismas partidas (referencia Maia-3 blitz de Lichess).",
    "pc.numsFoot.pace": "Diferencia emparejada jugador menos rival en estas mismas partidas.",
    "pc.train": "Entrénalo", "pc.seeLevel": "Ver comparación completa",
    "loss.tactics": "la táctica", "loss.strategy": "la estrategia", "loss.openings": "la apertura", "loss.endgames": "el final",
  });

  const L = () => (F.state.lang === "es" ? "es" : "en");
  const sign = (v, d = 1) => (v > 0 ? "+" : v < 0 ? "−" : "") + n(Math.abs(v), d);
  const list = (xs) => (xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + (es() ? " y " : " and ") + xs[xs.length - 1]);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const axMeta = (id) => AXIS[L()][id] || [id, "", "", "", "", "", "", "", "", ""];
  const axName = (id) => axMeta(id)[0];
  const SITE = { chesscom: "Chess.com", lichess: "Lichess", pgn: "PGN" };
  const recOf = (id) => (D.recommendations || []).find((r) => r.findingId === "profile:" + id);

  function axisWord(a) {
    if (a.state === "insufficient") return t(a.id === "pace" ? "pc.w.noClock" : "pc.w.insufficient");
    if (a.state === "missing") return t("pc.w.missing");
    if (a.state === "neutral" || a.state === "unresolved") return t("pc.w.neutral");
    const m = axMeta(a.id);
    if (a.direction === "high") return a.state === "confirmed" ? m[2] : m[3];
    return a.state === "confirmed" ? m[4] : m[5];
  }

  function driverPhrase(d, isPace) {
    const tbl = isPace ? PACE_DRIVER[L()] : TRAIT[L()];
    const pair = tbl[d.id];
    return pair ? pair[d.more ? 0 : 1] : d.id;
  }

  function driverNumbers(d, isPace) {
    const phrase = driverPhrase(d, isPace);
    if (isPace) {
      const diff = d.id === "share_moves_under_1_5s"
        ? (d.mean >= 0 ? "+" : "−") + F.pct(Math.abs(d.mean), 1)
        : `${sign(d.mean, 1)} s`;
      return `${phrase}: ${diff} (z = ${sign(d.z, 1)})`;
    }
    const vs = d.observed !== undefined && d.expected !== undefined
      ? `${F.pct(d.observed, 1)} ${es() ? "frente a" : "vs"} ${F.pct(d.expected, 1)} `
      : "";
    return `${phrase}: ${vs}(z = ${sign(d.z, 1)})`;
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
    const rv = axes.map((a) => R0 + (a.step || 0) * STEP);
    const nd = (a) => a.state === "insufficient" || a.state === "missing";
    let g = `<circle class="pc-outer" cx="${CX}" cy="${CY}" r="${RO}"/>`;
    axes.forEach((_, i) => { const [x, y] = pt(RO, i); g += `<line class="pc-spoke" x1="${CX}" y1="${CY}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; });
    g += `<polygon class="pc-riv" points="${axes.map((_, i) => P(pt(R0, i))).join(" ")}"/>`;
    const [l1, l2] = t("pc.line").split(/ (?=\S+ \S+$)/);
    g += `<text class="pc-rivl" x="${CX}" y="${CY + 4}" text-anchor="middle">${esc(l1)}</text><text class="pc-rivl" x="${CX}" y="${CY + 24}" text-anchor="middle">${esc(l2 || "")}</text>`;
    g += `<polygon class="pc-you" points="${axes.map((_, i) => P(pt(rv[i], i))).join(" ")}"/>`;
    axes.forEach((a, i) => {
      const j = (i + 1) % k, [x0, y0] = pt(rv[i], i), [x1, y1] = pt(rv[j], j);
      g += `<line class="pc-edge${nd(a) || nd(axes[j]) ? " pc-nd" : ""}" x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}"/>`;
    });
    axes.forEach((a, i) => {
      const [x, y] = pt(rv[i], i);
      if (a.state === "confirmed") g += `<circle class="pc-v pc-a" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7.5"/>`;
      else if (a.state === "suggestive") g += `<circle class="pc-v pc-b" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7"/>`;
      else if (nd(a)) g += `<rect class="pc-v pc-n" x="${(x - 6).toFixed(1)}" y="${(y - 6).toFixed(1)}" width="12" height="12" transform="rotate(45 ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
    });
    axes.forEach((a, i) => {
      const [x, y] = pt(RO + 30, i), s = Math.sin((2 * Math.PI * i) / k), co = Math.cos((2 * Math.PI * i) / k);
      const anchor = Math.abs(s) < 0.2 ? "middle" : s > 0 ? "start" : "end";
      const top = co > 0.2 ? y - 26 : co < -0.2 ? y + 18 : y - 2;
      const bw = 210, bx = anchor === "middle" ? x - bw / 2 : anchor === "start" ? x - 12 : x - bw + 12;
      const cls = `pc-ax${nd(a) ? " pc-none" : ""}${a.state === "confirmed" ? " pc-conf" : a.state === "suggestive" ? " pc-sugg" : ""}${sel === a.id ? " pc-sel" : ""}`;
      const st = axisWord(a);
      g += `<g class="${cls}" data-axis="${a.id}" role="button" tabindex="0" aria-pressed="${sel === a.id}" aria-label="${esc(axName(a.id))}: ${esc(st)}">
        <rect class="pc-hit" x="${bx.toFixed(1)}" y="${(top - 28).toFixed(1)}" width="${bw}" height="62" rx="4"/>
        <text class="pc-lb" text-anchor="${anchor}" x="${x.toFixed(1)}" y="${top.toFixed(1)}">${esc(axName(a.id))}</text>
        <text class="pc-st" text-anchor="${anchor}" x="${x.toFixed(1)}" y="${(top + 29).toFixed(1)}">${esc(st)}</text></g>`;
    });
    return `<svg class="pc-pent" viewBox="-40 0 880 670" role="group" aria-label="${esc(t("pc.title"))}">${g}</svg>`;
  }

  function tap(a) {
    const m = axMeta(a.id);
    const name = `<b>${esc(m[0])}.</b> `;
    const def = `<span class="pc-def">${esc(m[1])}</span>`;
    if (a.state === "missing") return `<p class="pc-tap">${name}${t("pc.tap.missing")} ${def}</p>`;
    if (a.state === "insufficient") return `<p class="pc-tap">${name}${t(a.id === "pace" ? "pc.tap.noClock" : "pc.tap.insuff")} ${def}</p>`;
    const isPace = a.id === "pace";
    const drivers = a.drivers || [];
    let body;
    if (a.state === "neutral" || a.state === "unresolved") {
      body = t(isPace ? "pc.tap.N0pace" : "pc.tap.N0");
    } else {
      const clause = a.direction === "high"
        ? (a.state === "confirmed" ? m[6] : m[7])
        : (a.state === "confirmed" ? m[8] : m[9]);
      const whyList = drivers.slice(0, 2).map((d) => driverPhrase(d, isPace));
      const why = whyList.length ? `: ${es() ? "" : "you "}${list(whyList)}` : "";
      body = t(a.state === "confirmed" ? "pc.tap.A" : "pc.tap.B", { clause, why });
    }
    const items = drivers.map((d) => driverNumbers(d, isPace)).join("; ");
    const foot = t(isPace ? "pc.numsFoot.pace" : "pc.numsFoot.style");
    const nums = items
      ? `<details class="pc-nums"><summary>${t("pc.nums")}</summary><p class="num">${esc(items)}. ${esc(foot)}</p></details>`
      : "";
    return `<p class="pc-tap">${name}${esc(body)} ${def}</p>${nums}`;
  }

  const key = () => `<div class="pc-key"><span>${t("pc.key.out")}</span><span>${t("pc.key.in")}</span>
    <span><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" class="pc-v pc-a"/></svg>${t("pc.key.a")}</span>
    <span><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.5" class="pc-v pc-b"/></svg>${t("pc.key.b")}</span></div>`;

  function pickInitialAxis(axes) {
    const byMag = (xs) => [...xs].sort((a, b) => Math.abs(b.z || 0) - Math.abs(a.z || 0))[0];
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
        const pick = (el) => {
          const a = axes.find((x) => x.id === el.dataset.axis); if (!a) return;
          box.innerHTML = pentagon(axes, a.id); tapBox.innerHTML = tap(a);
          box.querySelector(`[data-axis="${a.id}"]`)?.focus();
        };
        box.addEventListener("click", (e) => { const el = e.target.closest("[data-axis]"); if (el) pick(el); });
        box.addEventListener("keydown", (e) => { if (e.key !== "Enter" && e.key !== " ") return; const el = e.target.closest("[data-axis]"); if (el) { e.preventDefault(); pick(el); } });
      },
    };
  });
})();
