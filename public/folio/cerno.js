/* Cerno: what the prototype did not have. The real wait (#/analysing, driven by the
 * analysis in src/folio/host.ts through window.CernoApp), the chapter against your
 * opponents (#/level: Maia-3 peer profile, style, repertoire) and the labels and prose
 * for the report v3 finding kinds. Copy is terse on purpose (owner: too much text). */
(function () {
  const F = window.F, M = F.M, D = M.D, I = window.FOLIO_I18N, LBL = window.CERNO_LABELS;
  const t = F.t, n = F.n, esc = F.esc;
  const es = () => F.state.lang === "es";

  /* ---------- strings ---------- */
  Object.assign(I.en, {
    "lv.title": "Against your opponents",
    
    "lv.results": "Game results",
    "lv.all": "All games", "lv.won": "Your wins", "lv.draw": "Draws", "lv.lost": "Opponent wins",
    "lv.errors": "Errors per 100 moves",
    "lv.both": "Overall", "lv.them": "Opponents",
    "lv.moves": (p) => `${p.games} blitz games · ${p.you} moves by you and ${p.them} by your opponents with at least 30 seconds left.`,
    "lv.counted": "Lower is better. An error costs at least 10 percentage points in win probability according to Stockfish.",
    "lv.adjusted": "Rating-adjusted comparison",
    "lv.lede": "Maia-3 models Lichess blitz players. It estimates how far each side’s moves depart from what is typical for their rating and positions. The table compares those two estimates.",
    "lv.scope": (p) => `The estimate covers ${p.games} blitz games${p.of}. It excludes game results and moves played with under 30 seconds left.`,
    "lv.of": (p) => ` out of ${p.total} games in the study`,
    "lv.overall": "Overall estimate",
    "lv.confirmed": (p) => p.you ? "Your adjustment is higher than your opponents’." : "Your opponents’ adjustment is higher than yours.",
    "lv.tentative": (p) => p.you ? "Your adjustment may be higher. More games are needed to confirm it." : "Your opponents’ adjustment may be higher. More games are needed to confirm it.",
    "lv.uncertain": "The difference between the two adjustments is inconclusive.",
    "lv.insufficient": "There aren’t enough moves or games for a comparison.",
    "lv.estimate": (p) => `The estimated gap is ${p.gap} Elo (95% interval from ${p.lo} to ${p.hi}${p.grade ? `, grade ${p.grade}` : ""}).`,
    "lv.detectable": (p) => `The smallest detectable gap is ${p.det} Elo.`,
    "lv.limits": "Smallest detectable gap by row",
    "lv.col.class": "Decisions", "lv.col.gap": "Elo", "lv.col.ci": "95 %", "lv.col.grade": "Grade", "lv.col.n": "Moves",
    "lv.grade": "The gap is your adjustment minus your opponents’ adjustment. A means confirmed, B tentative and C inconclusive. A dash means there’s no estimate.",
    "lv.overlap": "Each move has a phase. The check and capture rows describe Stockfish’s first choice, which can occur in any phase.",
    "lv.clockScope": "This breakdown also includes moves played with under 30 seconds left.",
    "lv.clock": "By clock", "lv.style": "Style", "lv.styleLede": "After discounting what your opponents do.",
    "lv.noStyle": "No style trait passes the threshold.",
    "lv.repertoire": "Repertoire", "lv.repLede": "Positions you reach in three or more games before move 12.",
    "lv.col.pos": "Position", "lv.col.you": "You", "lv.col.plus": "+400 play", "lv.col.engine": "Engine", "lv.col.games": "Games",
    "lv.none": (p) => (p.reduced ? "No profile: without WebGPU, Maia-3 only checks your judged moves." : p.blitz < p.min ? `No profile yet: it needs ${p.min} blitz games with ratings, and this study has ${p.blitz}.` : "This study has no profile."),
    "m.maiaBody": (p) => {
      const why = [];
      if (p.tc) why.push(`${p.tc} not blitz`);
      if (p.noRating) why.push(`${p.noRating} unrated`);
      if (p.clock) why.push(`${p.clock} under 30 s`);
      return `Maia-3 predicts what Lichess blitz players of a given rating play: it describes that population, not you. ${p.scale}Of your ${p.errors} mistakes and blunders, ${p.inScope} were asked${p.out ? `; ${p.out} (${p.share}) were out of scope${why.length ? ` (${why.join(", ")})` : ""}` : ""}.`;
    },
    "m.offsetWarnTitle": "Rating conversion warning",
    "m.offsetWarn": (p) => `Your opponents played ${p.shift} Elo from Maia’s scale in these games. The Chess.com → Lichess conversion was measured around 1453 Chess.com and may be off at this rating; read “below your level” and “hard” labels with caution.`,
    "m.eloScale": (p) => `Ratings in this book are ${p.site}’s; Maia is asked ${p.off} higher (${p.lo} to ${p.hi}), an equivalence measured on a single player rated ${p.at}. `,
    "m.eloScale.pgn": "Ratings are the PGN’s; Maia is asked with them unconverted. ",
    "elo.scale": (p) => `The axis is in ${p.site} rating: Maia is asked ${p.off} higher. `,
    "lvl.out.note": "Not a blitz game, or no rating: Maia isn’t asked.",
    "tc.line": (p) => new Intl.ListFormat("en").format(Object.entries(p).map(([k, v]) => `${v} ${k === "unknown" ? "" : k + " "}${v === 1 ? "game" : "games"}${k === "unknown" ? " with no time class" : ""}`)),
    "lv.trait.more": (p) => `More ${p.what} than players at your level: ${p.obs} vs ${p.exp}.`,
    "lv.trait.less": (p) => `Fewer ${p.what} than players at your level: ${p.obs} vs ${p.exp}.`,
    "cls.phase:opening": "Opening", "cls.phase:middlegame": "Middlegame", "cls.phase:endgame": "Endgame",
    "cls.standing:ahead": "When ahead", "cls.standing:level": "When level", "cls.standing:behind": "When behind",
    "cls.demand:forcing": "Check or capture", "cls.demand:quiet": "No check or capture", "cls.demand:pawn": "Pawn decisions", "cls.demand:piece": "Piece decisions",
    "cls.choice:one_good": "Only one good move", "cls.choice:several_good": "Several good moves",
    "cls.clock:>=60": "60 s or more on the clock", "cls.clock:30-60": "30–60 s", "cls.clock:<30": "Under 30 s", "cls.all": "All decisions",
    "st.capture": "captures", "st.check": "checks", "st.pawn_move": "pawn moves", "st.equal_trade": "equal trades", "st.queen_trade": "queen trades",
    "st.castling": "castling", "st.king_move": "king moves", "st.knight_move": "knight moves", "st.bishop_move": "bishop moves", "st.rook_move": "rook moves",
    "st.queen_move": "queen moves", "st.retreat": "retreats", "st.advance": "advances", "st.to_attacked_square": "moves to attacked squares", "st.king_side_pawn_move": "king-side pawn moves",
    "pg.quality": "Maia-3 estimates how each side compares with Lichess blitz players at their rating in the same positions.",
    "rl.claim": (p) => `${p.played} here in ${p.games} games. Players 400 above your rating play ${p.fav}; the engine prefers ${p.best}.`,
    "err.run.t": "The analysis stopped",
    "err.noPgn": "Paste the PGN first.",
    "err.noUser": "Enter your username.",
    "err.pgnFile": "Could not read the file. Drop a .pgn file or paste the games.",
    "err.lastTimeClass": "Select another time class before removing the last one.",
    "cover.open": "Open last study",
    "set.data": "Your data", "set.newRun": "New analysis", "set.forget": "Delete everything saved",
    "set.forgetAsk": "Delete the saved study and the engine cache from this browser?",
    "set.dataNote": "The study and the engine cache live only in this browser.",
    "m.noProfile": "No per-phase comparison: the peer profile did not run.",
    "m.phases": "By phase, against your opponents",
    "m.phasesBody": "Each point shows your adjustment minus your opponents’ adjustment in the same blitz games. Maia-3 uses Lichess blitz players as the reference. The bars show 95% intervals.",
    "m.phaseFig": "Each phase, against your opponents",
    "m.phaseCap": (p) => `${p.k} of ${p.n} intervals cross 0.`,
    "demoTag": "Replay",
    "sv.t.done": () => `Sifted. <em>${D.recommendations.length}</em> things to train.`,
    "method.play_vs_maia": "Play these positions against Maia-3 at your opponents' rating",
    "lvx.title": "Analysing", "lvx.cancel": "Cancel", "lvx.diag": "Copy diagnostics", "lvx.diagDone": "Copied", "lvx.open": "Open the study", "lvx.exercises": "Your exercises",
    "lvx.lead.error": "The analysis stopped.",
    "lvx.leave": "Keep this tab open. Your computer will be slow for a few minutes.",
    "lvx.noGpu": "No WebGPU: Maia-3 runs on the processor and only checks your judged moves. No profile against your opponents.",
    "lvx.idle": "No analysis running.",
    "cover.stockfishOnly": "This device uses Stockfish alone. You’ll get mistakes and exercises without Maia-3 level labels or comparisons with opponents.",
    "lvx.mobile": "Keep this tab visible and the screen unlocked. If the analysis stops, Cerno can reuse saved positions.",
    "lvx.crash.t": "The analysis was interrupted",
    "lvx.crash.sf": "When you restart, Cerno will reuse any positions saved on this device.",
    "lvx.crash.maia": "The page closed while Maia-3 was active. Cerno will reuse Stockfish’s saved work and continue without level labels or comparisons with your opponents.",
    "lvx.crash.go": "Carry on", "lvx.crash.goNoMaia": "Carry on without Maia",
  });
  Object.assign(I.es, {
    "lv.title": "Frente a tus rivales",
    
    "lv.results": "Resultados",
    "lv.all": "Todas", "lv.won": "Ganas tú", "lv.draw": "Tablas", "lv.lost": "Gana tu rival",
    "lv.errors": "Errores por cada 100 jugadas",
    "lv.both": "En conjunto", "lv.them": "Rivales",
    "lv.moves": (p) => `${p.games} partidas de blitz · ${p.you} jugadas tuyas y ${p.them} de tus rivales con al menos 30 segundos en el reloj.`,
    "lv.counted": "Cuanto menos, mejor. Un error reduce la probabilidad de ganar en al menos 10 puntos porcentuales según Stockfish.",
    "lv.adjusted": "Comparación ajustada por Elo",
    "lv.lede": "Maia-3 toma como referencia a jugadores de blitz de Lichess. Estima cuánto se aparta cada lado de lo habitual para su Elo y sus posiciones. La tabla compara esos dos ajustes.",
    "lv.scope": (p) => `La estimación incluye ${p.games} partidas de blitz${p.of}. Quedan fuera los resultados y las jugadas con menos de 30 segundos en el reloj.`,
    "lv.of": (p) => ` de un total de ${p.total}`,
    "lv.overall": "Estimación conjunta",
    "lv.confirmed": (p) => p.you ? "Tu ajuste es mayor que el de tus rivales." : "El ajuste de tus rivales es mayor que el tuyo.",
    "lv.tentative": (p) => p.you ? "Tu ajuste podría ser mayor. Faltan partidas para confirmarlo." : "El ajuste de tus rivales podría ser mayor. Faltan partidas para confirmarlo.",
    "lv.uncertain": "La diferencia entre los dos ajustes no es concluyente.",
    "lv.insufficient": "Faltan partidas o jugadas para comparar.",
    "lv.estimate": (p) => `La diferencia estimada es de ${p.gap} Elo (intervalo del 95 % de ${p.lo} a ${p.hi}${p.grade ? `, grado ${p.grade}` : ""}).`,
    "lv.detectable": (p) => `La diferencia mínima detectable es de ${p.det} Elo.`,
    "lv.limits": "Diferencia mínima detectable por fila",
    "lv.col.class": "Decisiones", "lv.col.gap": "Elo", "lv.col.ci": "95 %", "lv.col.grade": "Grado", "lv.col.n": "Jugadas",
    "lv.grade": "La diferencia es tu ajuste menos el de tus rivales. A indica una diferencia confirmada, B un indicio y C que faltan pruebas. El guion indica que falta una estimación.",
    "lv.overlap": "Cada jugada pertenece a una fase. Las filas de jaques y capturas describen la primera opción de Stockfish, que puede aparecer en cualquier fase.",
    "lv.clockScope": "Este desglose también incluye las jugadas con menos de 30 segundos en el reloj.",
    "lv.clock": "Según el reloj", "lv.style": "Estilo", "lv.styleLede": "Descontando lo que hacen tus rivales.",
    "lv.noStyle": "Ningún rasgo de estilo pasa el umbral.",
    "lv.repertoire": "Repertorio", "lv.repLede": "Posiciones a las que llegas en tres partidas o más antes de la jugada 12.",
    "lv.col.pos": "Posición", "lv.col.you": "Tú", "lv.col.plus": "+400 juegan", "lv.col.engine": "Motor", "lv.col.games": "Partidas",
    "lv.none": (p) => (p.reduced ? "Sin perfil: sin WebGPU, Maia-3 solo revisa tus jugadas marcadas." : p.blitz < p.min ? `Aún sin perfil: hacen falta ${p.min} partidas de blitz con Elo, y este estudio tiene ${p.blitz}.` : "Este estudio no tiene perfil."),
    "m.maiaBody": (p) => {
      const why = [];
      if (p.tc) why.push(`${p.tc} no son blitz`);
      if (p.noRating) why.push(`${p.noRating} sin Elo`);
      if (p.clock) why.push(`${p.clock} con menos de 30 s`);
      return `Maia-3 predice qué juegan los jugadores de blitz de Lichess de un Elo dado: describe a esa población, no a ti. ${p.scale}De tus ${p.errors} errores y errores graves, se le preguntaron ${p.inScope}${p.out ? `; ${p.out} (${p.share}) quedaron fuera de alcance${why.length ? ` (${why.join(", ")})` : ""}` : ""}.`;
    },
    "m.offsetWarnTitle": "Aviso de escala de Elo",
    "m.offsetWarn": (p) => `Tus rivales jugaron a ${p.shift} Elo respecto a la escala de Maia en estas partidas. La equivalencia Chess.com → Lichess se midió cerca de 1453 en Chess.com y puede desviarse en este nivel; lee las etiquetas «por debajo de tu nivel» y «difícil» con cautela.`,
    "m.eloScale": (p) => `Los Elo del libro son de ${p.site}; a Maia se le pregunta con ${p.off} más (entre ${p.lo} y ${p.hi}), una equivalencia medida con un solo jugador de ${p.at}. `,
    "m.eloScale.pgn": "Los Elo son los del PGN; a Maia se le pregunta con ellos sin convertir. ",
    "elo.scale": (p) => `El eje va en Elo de ${p.site}: a Maia se le pregunta con ${p.off} más. `,
    "lvl.out.note": "No es blitz o no hay Elo: no se le pregunta a Maia.",
    "tc.line": (p) => new Intl.ListFormat("es").format(Object.entries(p).map(([k, v]) => {
      const suffix = v === 1 ? "" : "s";
      const tc = { ultrabullet: "ultrabala", bullet: "bala", rapid: "rápida" + suffix, classical: "clásica" + suffix, daily: "diaria" + suffix, unknown: "sin ritmo conocido" };
      return `${v} partida${suffix} ${tc[k] || k}`;
    })),
    "lv.trait.more": (p) => `Más ${p.what} que los jugadores de tu nivel: ${p.obs} frente a ${p.exp}.`,
    "lv.trait.less": (p) => `Menos ${p.what} que los jugadores de tu nivel: ${p.obs} frente a ${p.exp}.`,
    "cls.phase:opening": "Apertura", "cls.phase:middlegame": "Medio juego", "cls.phase:endgame": "Final",
    "cls.standing:ahead": "Yendo por delante", "cls.standing:level": "Con la partida igualada", "cls.standing:behind": "Yendo por detrás",
    "cls.demand:forcing": "Jaque o captura", "cls.demand:quiet": "Sin jaque ni captura", "cls.demand:pawn": "Decisiones de peones", "cls.demand:piece": "Decisiones de piezas",
    "cls.choice:one_good": "Una sola buena jugada", "cls.choice:several_good": "Varias buenas jugadas",
    "cls.clock:>=60": "60 s o más en el reloj", "cls.clock:30-60": "Entre 30 y 60 s", "cls.clock:<30": "Menos de 30 s", "cls.all": "Todas las decisiones",
    "st.capture": "capturas", "st.check": "jaques", "st.pawn_move": "jugadas de peón", "st.equal_trade": "cambios iguales", "st.queen_trade": "cambios de damas",
    "st.castling": "enroques", "st.king_move": "jugadas de rey", "st.knight_move": "jugadas de caballo", "st.bishop_move": "jugadas de alfil", "st.rook_move": "jugadas de torre",
    "st.queen_move": "jugadas de dama", "st.retreat": "retiradas", "st.advance": "avances", "st.to_attacked_square": "jugadas a casillas atacadas", "st.king_side_pawn_move": "jugadas de peón del flanco de rey",
    "pg.quality": "Maia-3 compara a cada lado con jugadores de blitz de Lichess de su Elo en esas posiciones.",
    "rl.claim": (p) => `${p.played} aquí en ${p.games} partidas. Los jugadores 400 por encima de tu Elo juegan ${p.fav}; el motor prefiere ${p.best}.`,
    "err.run.t": "El análisis se ha parado",
    "err.noPgn": "Pega primero el PGN.",
    "err.noUser": "Escribe tu nombre de usuario.",
    "err.pgnFile": "No se pudo leer el archivo. Suelta un archivo .pgn o pega las partidas.",
    "err.lastTimeClass": "Elige otro ritmo antes de quitar el último.",
    "cover.open": "Abrir último estudio",
    "set.data": "Tus datos", "set.newRun": "Nuevo análisis", "set.forget": "Borrar todo lo guardado",
    "set.forgetAsk": "¿Borrar de este navegador el estudio guardado y la caché del motor?",
    "set.dataNote": "El estudio y la caché del motor solo están en este navegador.",
    "m.noProfile": "Sin comparación por fases: el perfil frente a rivales no se calculó.",
    "m.phases": "Por fases, frente a tus rivales",
    "m.phasesBody": "Cada punto muestra tu ajuste menos el de tus rivales en las mismas partidas. Maia-3 toma como referencia a jugadores de blitz de Lichess. Las barras indican intervalos del 95 %.",
    "m.phaseFig": "Cada fase, frente a tus rivales",
    "m.phaseCap": (p) => `${p.k} de ${p.n} intervalos cruzan el 0.`,
    "demoTag": "Repetición",
    "sv.t.done": () => `Cribado. <em>${D.recommendations.length}</em> cosas que entrenar.`,
    "method.play_vs_maia": "Juega estas posiciones contra Maia-3 al Elo de tus rivales",
    "lvx.title": "Analizando", "lvx.cancel": "Cancelar", "lvx.diag": "Copiar diagnóstico", "lvx.diagDone": "Copiado", "lvx.open": "Abrir el estudio", "lvx.exercises": "Tus ejercicios",
    "lvx.lead.error": "El análisis se ha parado.",
    "lvx.leave": "Deja esta pestaña abierta. El ordenador irá lento unos minutos.",
    "lvx.noGpu": "Sin WebGPU: Maia-3 va por el procesador y solo revisa tus jugadas marcadas. Sin perfil frente a rivales.",
    "lvx.idle": "No hay ningún análisis en marcha.",
    "cover.stockfishOnly": "Este dispositivo usa solo Stockfish. Verás tus errores y ejercicios sin etiquetas de nivel de Maia-3 ni comparaciones con tus rivales.",
    "lvx.mobile": "Mantén esta pestaña visible y la pantalla desbloqueada. Si el análisis se interrumpe, Cerno puede reutilizar las posiciones guardadas.",
    "lvx.crash.t": "El análisis se interrumpió",
    "lvx.crash.sf": "Al volver a empezar, Cerno aprovechará las posiciones que se hayan guardado en este dispositivo.",
    "lvx.crash.maia": "La página se cerró mientras Maia-3 estaba en uso. Cerno aprovechará lo que Stockfish haya guardado y seguirá sin etiquetas de nivel ni comparaciones con tus rivales.",
    "lvx.crash.go": "Seguir", "lvx.crash.goNoMaia": "Seguir sin Maia",
  });
  I.recTitle.en["phase:opening"] = "Fix your openings"; I.recTitle.es["phase:opening"] = "Arregla tus aperturas";
  I.recTitle.en["phase:middlegame"] = "Play the middlegame like your opponents"; I.recTitle.es["phase:middlegame"] = "Juega el medio juego como tus rivales";
  I.recTitle.en["phase:endgame"] = "Play endgames like your opponents"; I.recTitle.es["phase:endgame"] = "Juega los finales como tus rivales";
  I.recTitle.en["demand:forcing"] = "Practise checks and captures"; I.recTitle.es["demand:forcing"] = "Practica jaques y capturas";
  I.recTitle.en["demand:pawn"] = "Decide better with pawns"; I.recTitle.es["demand:pawn"] = "Decide mejor con los peones";
  I.recTitle.en["demand:piece"] = "Decide better with pieces"; I.recTitle.es["demand:piece"] = "Decide mejor con las piezas";
  I.recTitle.en["standing:ahead"] = "Keep your edge when ahead"; I.recTitle.es["standing:ahead"] = "Conserva la ventaja yendo por delante";
  I.recTitle.en["standing:level"] = "Hold level positions"; I.recTitle.es["standing:level"] = "Sostén las posiciones igualadas";
  I.recTitle.en["standing:behind"] = "Defend better when behind"; I.recTitle.es["standing:behind"] = "Defiende mejor yendo por detrás";
  I.recTitle.en["choice:one_good"] = "Find the only move"; I.recTitle.es["choice:one_good"] = "Encuentra la única jugada";
  I.recTitle.en["choice:several_good"] = "Choose cleaner plans"; I.recTitle.es["choice:several_good"] = "Elige planes más limpios";
  I.recTitle.en["clock:>=60"] = "Use your time better with a full clock"; I.recTitle.es["clock:>=60"] = "Aprovecha mejor el reloj cuando vas sobrado";
  I.recTitle.en["clock:30-60"] = "Stay steady between 30 and 60 s"; I.recTitle.es["clock:30-60"] = "Mantén el pulso entre 30 y 60 s";
  I.recTitle.en["clock:<30"] = "Stay steady under 30 s"; I.recTitle.es["clock:<30"] = "Mantén el pulso con menos de 30 s";

  /* ---------- labels for the v3 kinds ---------- */
  const sign = (v) => (v > 0 ? "+" : "") + n(v);
  const clsName = (id) => t("cls." + id);
  // Wins and losses are opposite views of the same games. Keep draws in the denominator.
  function results() {
    const sample = D.sample, rec = D.card?.record;
    const row = (label, games, record) => {
      if (!record || !(games > 0)) return "";
      const counts = [record.win, record.draw, record.loss];
      if (!counts.every(x => Number.isInteger(x) && x >= 0) || counts.reduce((x, y) => x + y) !== games) return "";
      const cells = counts.map(x => `<td>${F.pct(x / games, (100 * x) % games ? 1 : 0)}</td>`).join("");
      const bands = counts.map(x => `<i style="flex:${x}"></i>`).join("");
      return `<tr><th scope="row">${label} · ${n(games)}</th>${cells}</tr>
        <tr aria-hidden="true"><td colspan="4"><div class="vs-strip">${bands}</div></td></tr>`;
    };
    const mixed = rec?.timeClass === "blitz" && rec.games < sample?.games;
    const all = !rec || mixed ? row(t("lv.all"), sample?.games, sample?.results) : "";
    const games = rec ? row(rec.timeClass === "blitz" ? "Blitz" : t("lv.all"), rec.games, rec) : "";
    if (!all && !games) return "";
    return `<table class="vs-table vs-score"><caption>${t("lv.results")}</caption>
      <thead><tr><th></th><th scope="col">${t("lv.won")}</th><th scope="col">${t("lv.draw")}</th><th scope="col">${t("lv.lost")}</th></tr></thead>
      <tbody>${all}${games}</tbody></table>`;
  }

  // Use the two observed rates from the report. The model's grade and interval
  // belong to a different statistic and cannot establish a winner here.
  F.hasErrorRates = c => c?.decisions > 0 && c.opponentDecisions > 0 &&
    [c.cost?.errorsPer100, c.cost?.opponentsErrorsPer100].every(v => Number.isFinite(v) && v >= 0 && v <= 100);
  function errorRates(P) {
    const overall = P?.overall;
    if (!F.hasErrorRates(overall) || !P.games) return "";
    const ids = ["phase:opening", "phase:middlegame", "phase:endgame"];
    const classes = P.classes || [];
    const rows = [overall, ...ids.map(id => classes.find(c => c.id === id))].filter(F.hasErrorRates);
    const scope = t("lv.moves", { games: n(P.games), you: n(overall.decisions), them: n(overall.opponentDecisions) });
    const tooSmall = c => c.insufficient && !c.observed;
    const cells = rows.map(c => {
      const label = c === overall ? t("lv.both") : clsName(c.id);
      return `<tr><th scope="row">${esc(label)}${tooSmall(c) ? " *" : ""}</th><td>${n(c.cost.errorsPer100, 2)}</td><td>${n(c.cost.opponentsErrorsPer100, 2)}</td></tr>`;
    }).join("");
    const note = rows.some(tooSmall) ? `<p>* ${t("lv.insufficient")}</p>` : "";
    return `<div class="vs-errors"><table class="vs-table"><caption>${t("lv.errors")}</caption>
      <thead><tr><th></th><th scope="col">${t("lv.col.you")}</th><th scope="col">${t("lv.them")}</th></tr></thead>
      <tbody>${cells}</tbody></table><p>${esc(scope)}</p>${note}<p>${t("lv.counted")}</p></div>`;
  }

  F.gameResults = results;
  F.errorRates = errorRates;

  // Both the overall result and individual findings use the report's grade, never the sign alone.
  function comparison(gap, interval, grade, detectableGap) {
    if (!Number.isFinite(gap) || !Array.isArray(interval) || interval.length !== 2 || !interval.every(Number.isFinite)) return t("lv.insufficient");
    const verdict = t(grade === "A" ? "lv.confirmed" : grade === "B" ? "lv.tentative" : "lv.uncertain", { you: gap > 0 });
    const estimate = t("lv.estimate", { gap: sign(gap), lo: sign(interval[0]), hi: sign(interval[1]), grade });
    const limit = Number.isFinite(detectableGap) ? t("lv.detectable", { det: n(detectableGap) }) : "";
    return [verdict, estimate, limit].filter(Boolean).join(" ");
  }
  const baseTitle = LBL.findingTitle, baseDesc = LBL.findingDesc;
  LBL.findingTitle = (lang, f) => {
    const T = (k, p) => I.fill(I[lang][k] ?? I.en[k] ?? k, p);
    if (f.kind === "profile_gap") return T("cls." + f.key);
    if (f.kind === "style_trait") {
      const what = T("st." + f.key);
      return (f.params.observed > f.params.expected ? (lang === "es" ? "Más " : "More ") : (lang === "es" ? "Menos " : "Fewer ")) + what;
    }
    if (f.kind === "repertoire_leak") return (lang === "es" ? "Repertorio: " : "Repertoire: ") + (f.params.played || f.key);
    return baseTitle(lang, f);
  };
  LBL.findingDesc = (lang, f) => (["profile_gap", "style_trait", "repertoire_leak"].includes(f.kind) ? "" : baseDesc(lang, f));
  const baseClaim = F.claim;
  F.claim = (f) => {
    if (f.kind === "profile_gap") {
      const p = f.params;
      return esc(t("pg.quality") + " " + comparison(p.gap, [p.ciLow, p.ciHigh], p.grade, p.detectableGap));
    }
    if (f.kind === "style_trait") {
      const p = f.params;
      return t(p.observed > p.expected ? "lv.trait.more" : "lv.trait.less", { what: t("st." + f.key), obs: F.pct(p.observed, 1), exp: F.pct(p.expected, 1) });
    }
    if (f.kind === "repertoire_leak") {
      const p = f.params;
      return t("rl.claim", { played: F.san(p.played, { cls: "bad" }), games: f.games, fav: F.san(p.favouritePlus400), best: F.san(p.best) });
    }
    return baseClaim(f);
  };

  /* ---------- an empty grid for the cover before any analysis ---------- */
  F.blankGrid = (k) => `<div class="grid10" role="img" aria-label="${t("lvx.grid", { n: k })}">${'<span class="cell s-q"></span>'.repeat(k)}</div>`;

  /* =============== Chapter N: against your opponents =============== */
  F.route(/^\/level$/, () => {
    const P = D.profile;
    const findingOf = (id) => M.findingById["profile:" + id];
    const row = (c) => {
      const f = findingOf(c.id);
      const name = f ? `<a class="link" href="${F.findingUrl(f)}">${esc(clsName(c.id))}</a>` : esc(clsName(c.id));
      const hot = c.grade === "A" || c.grade === "B";
      return `<tr class="${hot && c.gap < 0 ? "hot" : ""}"><td>${name}</td><td class="r num">${c.insufficient ? "–" : sign(c.gap)}</td><td class="r num faint">${c.ci95 ? `${sign(c.ci95[0])} ${es() ? "a" : "to"} ${sign(c.ci95[1])}` : ""}</td><td class="r">${c.grade || "–"}</td><td class="r num faint">${n(c.decisions || 0)}</td></tr>`;
    };
    const table = (list) => {
      const limits = list.filter(c => !c.insufficient && Number.isFinite(c.detectableGap))
        .map(c => `${clsName(c.id)} ${n(c.detectableGap)} Elo`);
      return `<table class="bk lv-table"><thead><tr><th>${t("lv.col.class")}</th><th class="r">${t("lv.col.gap")}</th><th class="r">${t("lv.col.ci")}</th><th class="r">${t("lv.col.grade")}</th><th class="r">${t("lv.col.n")}</th></tr></thead><tbody>${list.map(row).join("")}</tbody></table>
        ${limits.length ? `<details class="pc-nums"><summary>${t("lv.limits")}</summary><p class="num">${esc(limits.join(" · "))}</p></details>` : ""}`;
    };
    if (!P) {
      return { html: `<div class="page"><h1 class="title">${t("lv.title")}</h1><p class="lede">${t("lv.none", { reduced: D.level && D.level.mode === "reduced", min: 30, blitz: (D.sample.byTimeClass && D.sample.byTimeClass.blitz) || 0 })}</p></div>`, nav: "contents", ribbon: "level", where: t("lv.title"), title: t("lv.title") };
    }
    const o = P.overall;
    const total = D.sample?.games ?? D.card?.record?.totalGames;
    const of = total > P.games ? t("lv.of", { total: n(total) }) : "";
    const scope = P.games ? t("lv.scope", { games: n(P.games), of }) : "";
    // Older studies may lack the combined non-checking, non-capturing class.
    const quiet = P.combined?.find(c => c.id === "demand:quiet");
    const rows = quiet ? P.classes.flatMap(c => c.id === "demand:forcing" ? [c, quiet] : [c]) : P.classes;
    const traits = (P.style || []).filter((s) => s.trait);
    const rep = (D.repertoireFixes || []);
    const L = D.level || {};
    const offsetNote = L.offsetWarning && L.opponentsTotalShift != null
      ? `<aside class="note out" style="margin-top:14px"><span class="nt">${t("m.offsetWarnTitle")}</span>${t("m.offsetWarn", { shift: sign(L.opponentsTotalShift) })}</aside>` : "";
    const html = `<div class="spread"><div class="row"><div class="v">
      <p class="chno" aria-hidden="true">N${F.icon("level", "chico")}</p>
      <h1 class="title">${t("lv.title")}</h1>
      ${results()}${errorRates(P)}
      <details class="vs-model"><summary>${t("lv.adjusted")}</summary>
      <p class="prose">${t("lv.lede")}</p>
      ${scope ? `<p class="small muted" style="margin-top:8px">${esc(scope)}</p>` : ""}
      ${o ? `<h2 class="h3" style="margin-top:20px">${t("lv.overall")}</h2><p class="prose" style="margin-top:6px">${esc(comparison(o.gap, o.ci95, o.grade, o.detectableGap))}</p>` : ""}${offsetNote}
      <div style="margin-top:20px">${table(rows)}</div>
      <p class="small muted" style="margin-top:8px">${t("lv.grade")}</p>
      ${quiet ? `<p class="small muted" style="margin-top:8px">${t("lv.overlap")}</p>` : ""}
      <h2 class="h2" style="margin-top:30px">${t("lv.clock")}</h2>
      <p class="small muted" style="margin-top:8px">${t("lv.clockScope")}</p>
      <div style="margin-top:10px">${table(P.clock.classes)}</div>
      </details>
    </div><div class="r nostick">
      <h2 class="h2">${t("lv.style")}</h2><p class="small muted" style="margin:6px 0 10px">${t("lv.styleLede")}</p>
      ${traits.length ? `<ul class="toc">${traits.map((s) => { const f = M.findingById["style:" + s.attribute]; const txt = esc(t(s.observed > s.expected ? "lv.trait.more" : "lv.trait.less", { what: t("st." + s.attribute), obs: F.pct(s.observed, 1), exp: F.pct(s.expected, 1) })); return `<li class="sub"><div class="tl" style="padding-left:0"><span class="t">${f ? `<a class="link" href="${F.findingUrl(f)}">${txt}</a>` : txt}</span></div></li>`; }).join("")}</ul>` : `<p class="small faint">${t("lv.noStyle")}</p>`}
      ${rep.length ? `<h2 class="h2" style="margin-top:30px">${t("lv.repertoire")}</h2><p class="small muted" style="margin:6px 0 10px">${t("lv.repLede")}</p>
      <table class="bk"><thead><tr><th>${t("lv.col.pos")}</th><th>${t("lv.col.you")}</th><th>${t("lv.col.plus")}</th><th>${t("lv.col.engine")}</th><th class="r">${t("lv.col.games")}</th></tr></thead><tbody>${rep.map((x) => {
        const f = M.findingById["repertoire:" + x.fen.split(" ").slice(0, 4).join(" ") + "|" + (x.evidence[0] ? (M.err[x.evidence[0].gameId + "#" + x.evidence[0].ply] || D.positions[x.evidence[0].gameId + "#" + x.evidence[0].ply] || {}).played?.uci : "")];
        const ev = x.evidence[0];
        return `<tr class="${x.habitBelowLevel ? "hot" : ""}"><td>${ev ? `<a class="link" href="#/game/${encodeURIComponent(ev.gameId)}/${ev.ply}">${M.moveLabel(x.ply)}</a>` : M.moveLabel(x.ply)}</td><td>${f ? `<a class="link" href="${F.findingUrl(f)}">${F.san(x.played, { cls: "bad" })}</a>` : F.san(x.played, { cls: "bad" })}</td><td>${F.san(x.favouritePlus400)}</td><td>${F.san(x.engineBest)}</td><td class="r">${x.count}</td></tr>`;
      }).join("")}</tbody></table>` : ""}
    </div></div>
    ${(M.sections.profile || []).length ? `<div class="row full"><div class="v"><hr class="rule"><ul class="toc">${M.sections.profile.map((f) => `<li class="sub"><a class="tl" style="padding-left:0" href="${F.findingUrl(f)}"><span class="no">${M.sectionNo[f.id]}</span><span class="t">${F.findingTitle(f)}</span><span class="ld"></span><span class="v"></span></a></li>`).join("")}</ul></div></div>` : ""}
    </div>`;
    return { html, nav: "contents", ribbon: "level", where: `${t("chapter")} N · ${t("lv.title")}`, title: t("lv.title") };
  });

  /* =============== The real wait: the demo's sieve, fed by the analysis =============== */
  // Same markup and CSS as the demo (sieve.js): the grid fills with each game's win % curve once
  // Stockfish has read it, the counters and the feed move as games complete, and the galley
  // board shows the latest costly mistake. Everything comes from CernoApp.live (src/folio/host.ts).
  Object.assign(I.en, {
    "lvx.sf": (p) => `Stockfish 19 with ${p.w} ${p.w === 1 ? "worker" : "workers"}`, "lvx.maiaCpu": "Maia-3 on CPU",
    "lvx.grid": (p) => `Your ${p.n} games, one square each`,
    "lvx.eta": "elapsed, about {t} left", "lvx.maiaOff": "Maia-3 unavailable",
    "lvx.t.maia": "Asking <em>Maia</em> what players at your rating play.",
    "lvx.t.p2": "Checking the <em>costly moves</em>.",
    "lvx.gwaitPass1": "fast pass first; mistakes appear next",
    "lvx.pip.hint": "The analysis can slow down if this tab is not in front.",
    "lvx.pip.open": "Follow it in a small window",
    "lvx.pip.no": "The browser did not open the window.",
    "lvx.pip.left": "About {t} left",
    "lvx.noMaia": "Maia-3 did not run: no level labels. The rest is complete.",
    "lvx.whyWait": (p) => `${p.w} Stockfish workers take the games in order: a fast pass on every move, a deep one on the costly moves. Then Maia-3 looks at your mistakes. Each game is saved as soon as it is done.`,
    "lvx.done": (p) => (p.n ? `Sifted. <em>${["One", "Two", "Three", "Four", "Five"][p.n - 1] || p.n}</em> ${p.n === 1 ? "thing" : "things"} to train.` : "Sifted."),
  });
  Object.assign(I.es, {
    "lvx.sf": (p) => `Stockfish 19 con ${p.w} ${p.w === 1 ? "proceso" : "procesos"}`, "lvx.maiaCpu": "Maia-3 en CPU",
    "lvx.grid": (p) => `Tus ${p.n} partidas, un cuadro cada una`,
    "lvx.eta": "de análisis. Quedan unos {t}.", "lvx.maiaOff": "Maia-3 no disponible",
    "lvx.t.maia": "Preguntando a <em>Maia</em> qué juegan los de tu Elo.",
    "lvx.t.p2": "Revisando a fondo las <em>jugadas caras</em>.",
    "lvx.gwaitPass1": "primera pasada; los errores salen después",
    "lvx.pip.hint": "El análisis puede ir más lento si esta pestaña no está delante.",
    "lvx.pip.open": "Seguirlo en una ventana pequeña",
    "lvx.pip.no": "El navegador no ha abierto la ventana.",
    "lvx.pip.left": "Quedan unos {t}",
    "lvx.noMaia": "Maia-3 no se ha ejecutado: sin etiquetas de nivel. Lo demás está completo.",
    "lvx.whyWait": (p) => `${p.w} procesos de Stockfish toman las partidas en orden: una pasada rápida en cada jugada y otra profunda en las caras. Después Maia-3 mira tus errores. Cada partida se guarda al terminar.`,
    "lvx.done": (p) => (p.n ? `Cribado. <em>${["Una", "Dos", "Tres", "Cuatro", "Cinco"][p.n - 1] || p.n}</em> ${p.n === 1 ? "cosa" : "cosas"} que entrenar.` : "Cribado."),
  });
  const fmt = (ms) => F.clockFmt(ms / 1000);
  // Time left at the pace so far; none until there is enough progress to extrapolate.
  const leftOf = (L) => {
    const p = Math.min(1, L.progress || 0);
    return L.status === "running" && p > 0.04 ? fmt(((Date.now() - L.startedAt) * (1 - p)) / p) : "";
  };

  /* Desktop Chromium lowers the priority of a tab's process, engines included, when none of its
   * windows is visible (macOS: 47 to 4). A picture-in-picture window belongs to the same process
   * and stays visible over other tabs. Opt-in, and it only reads the analysis. */
  const mini = {
    win: null, asking: false, refused: false, changed: null,
    can: (L) => !L.small && !!window.documentPictureInPicture,
    async open(app) {
      if (mini.win || mini.asking) return;
      mini.asking = true; mini.refused = false;
      let w = null;
      try { w = await window.documentPictureInPicture.requestWindow({ width: 280, height: 120 }); } catch (e) { mini.refused = true; }
      mini.asking = false;
      if (w && app.live.status !== "running") w.close();
      else if (w) mini.mount(w, app);
      mini.changed && mini.changed();
    },
    mount(w, app) {
      const d = w.document, page = document.documentElement;
      // Its own few rules, with the colours of the page (paint): nothing to download, so it looks right offline too.
      const css = d.createElement("style");
      css.textContent = `* { box-sizing: border-box; margin: 0; }
        body { display: grid; align-content: center; min-height: 100vh; padding: 0 20px; background: var(--paper); color: var(--ink-2); font: 400 16px/1.4 var(--serif); font-variant-numeric: lining-nums tabular-nums; -webkit-font-smoothing: antialiased; }
        p { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 12px; }
        b { font-weight: 400; font-size: 36px; line-height: 1.1; color: var(--ink); }
        i { position: fixed; left: 0; right: 0; bottom: 0; height: 3px; background: var(--red); transform-origin: 0 50%; }`;
      d.head.append(css);
      const fonts = document.querySelector('link[href*="fonts.googleapis.com/css"]');
      if (fonts) { const c = d.createElement("link"); c.rel = "stylesheet"; c.href = fonts.href; d.head.append(c); }
      d.body.innerHTML = '<p><b data-pct></b> <span data-left></span></p><i aria-hidden="true"></i>';
      const paint = () => {
        const L = app.live, p = Math.min(1, L.progress || 0), left = leftOf(L);
        d.title = t("lvx.title");
        d.documentElement.lang = page.lang;
        const now = getComputedStyle(page);
        for (const k of ["--paper", "--ink", "--ink-2", "--red", "--serif"]) d.documentElement.style.setProperty(k, now.getPropertyValue(k));
        d.querySelector("[data-pct]").textContent = F.pct(p);
        d.querySelector("[data-left]").textContent = left ? t("lvx.pip.left", { t: left }) : "";
        d.querySelector("i").style.transform = `scaleX(${p})`;
      };
      const off = app.onChange(() => { if (app.live.status !== "running") w.close(); });
      const look = new MutationObserver(paint);
      look.observe(page, { attributes: true, attributeFilter: ["lang", "data-theme"] });
      w.setInterval(paint, 1000); // the window's own timer: the page's is throttled behind another tab
      w.addEventListener("pagehide", () => { off(); look.disconnect(); mini.win = null; mini.changed && mini.changed(); });
      mini.win = w;
      paint();
    },
  };
  const STG = ["dl", "sf", "maia", "pat", "ex"];
  // A finished error (study data) or a live move, as a position the pencil and caption helpers take.
  const posOf = (e, gameId) => {
    const ref = e.refutationUci || e.refutation;
    const after = CernoBoard.applyUci(e.fen, e.played.uci);
    const refSan = e.refutationUci ? e.refutation : ref && ref[0] ? [F.uciSan(after, ref[0])] : null;
    return {
      key: (gameId || e.gameId) + "#" + e.ply, ply: e.ply, fen: e.fen, orientation: e.color, judgement: e.judgement, played: e.played, best: e.best,
      solution: { uci: e.best ? [e.best.uci] : [], san: e.best ? [e.best.san] : [] },
      refutation: ref && ref[0] ? { uci: ref, san: refSan } : null,
    };
  };
  // What the feed has printed for a run survives leaving the page and coming back.
  let mem = null;
  F.route(/^\/analysing$/, () => {
    const app = window.CernoApp;
    const L0 = app && app.live;
    if (!L0 || L0.status === "idle" || L0.status === "cancelled") return { html: `<div class="page"><p class="lede">${t("lvx.idle")}</p><a class="btn" href="#/">${t("set.newRun")}</a></div>`, noDock: true, noRibbon: true, title: t("lvx.title") };
    // The browser killed the page mid-run and reloaded it (src/folio/mobile.ts).
    if (L0.status === "crashed") {
      const cr = L0.crash || { stage: "stockfish", resumable: false };
      const maia = cr.stage === "maia" || cr.stage === "ladder";
      const go = cr.resumable ? `<button type="button" class="btn primary" data-resume>${t(maia ? "lvx.crash.goNoMaia" : "lvx.crash.go")}</button>` : "";
      return {
        html: `<div class="page"><h1 class="title">${t("lvx.crash.t")}</h1><p class="lede">${t(maia ? "lvx.crash.maia" : "lvx.crash.sf")}</p><div class="btnrow" style="margin-top:22px">${go}<a class="btn${go ? " ghost" : ""}" href="#/">${t("set.newRun")}</a></div></div>`,
        noDock: true, noRibbon: true, title: t("lvx.title"),
        after(root) {
          const b = root.querySelector("[data-resume]");
          b && b.addEventListener("click", () => { app.resume(); F.render(); });
        },
      };
    }
    if (!mem || mem.run !== L0.startedAt) { mini.refused = false; mem = { run: L0.startedAt, lines: [], seen: new Set(), pats: new Set(), galley: null, galleyAt: 0, drawn: new Set(), final: false }; }
    const N = L0.max || 100;
    const ctr = (k) => `<div class="ctr" data-k="${k}"><b class="num">${k === "games" || k === "moves" ? "0" : "–"}</b><span>${t("sv.c." + k)}</span></div>`;
    const html = `<div class="sift"><div class="col col-l">
      <div class="w-a">
        <h1 class="ts-lead" data-lead aria-live="polite"></h1>
        <p class="sub num"><b data-clk>0:00</b> <span data-eta></span></p>
        <div class="done-cta" hidden><a class="btn primary" href="#/contents" data-open>${t("lvx.open")}</a><a class="btn ghost" href="#/exercises" data-open>${t("lvx.exercises")}</a></div>
      </div>
      <div class="w-d"><ol class="stages">${STG.map((k) => `<li data-st="${k}"><span class="mk">○</span><span data-lb>${t("sv.s." + k)}</span><span class="ct num" data-ct></span></li>`).join("")}</ol>
        <div class="small faint leave">${t(L0.small ? "lvx.mobile" : "lvx.leave")} <span data-why></span></div>
        <div class="minibox" data-minibox hidden><p class="small faint" data-minihint role="status"></p><button type="button" class="btn sm ghost" data-mini>${t("lvx.pip.open")}</button></div>
        <p class="small muted" data-nogpu hidden style="margin-top:8px">${t("lvx.noGpu")}</p>
        <div data-err></div></div>
      </div><div class="col col-c">
      <div class="w-b"><div class="grid-wrap pips-off">${F.blankGrid(N)}</div><div data-legend>${F.gridLegend(false)}</div></div>
      </div><div class="col col-r">
      <figure class="w-g galley"><div class="gl-board">${F.diagram({ p: { fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", orientation: "white", turn: "w" }, size: "small", caption: false, number: false, mode: "fen", draw: false, animMs: 0 })}</div>
        <figcaption><span data-gcap>${t("sv.gwait")}</span></figcaption></figure>
      <div class="w-k counters">${["games", "moves", "judged", "mist", "pat", "train"].map(ctr).join("")}</div>
      <div class="w-f"><ul class="feed" aria-label="${t("sv.found")}"></ul></div>
      </div>
      <div class="ts-ctrl" role="group"><button type="button" class="btn sm ghost" data-diag hidden>${t("lvx.diag")}</button><span style="flex:1"></span><button type="button" class="btn sm ghost" data-cancel>${t("lvx.cancel")}</button><span class="progressline" aria-hidden="true"></span></div>
    </div>`;
    return {
      html, noDock: true, noRibbon: true, noFooter: true, where: t("lvx.title"), title: t("lvx.title"),
      after(root) {
        const $ = (s) => root.querySelector(s);
        const rm = F.reduced();
        const desk = matchMedia("(min-width: 1000px)").matches;
        const b = F.boards[0];
        const gw = $(".grid-wrap"), feed = $(".feed"), gcap = $("[data-gcap]"), lead = $("[data-lead]");
        const C = {}; root.querySelectorAll(".ctr").forEach((c) => (C[c.dataset.k] = c.querySelector("b")));
        const st = {}; root.querySelectorAll("[data-st]").forEach((li) => (st[li.dataset.st] = li));
        let cells = null, drawT = 0, tick = 0, errShown = "";
        const animUntil = {};

        const stage = (k, cls, ct, label) => {
          const li = st[k];
          li.className = cls || "";
          li.querySelector(".mk").textContent = cls === "done" ? "✓" : cls === "run" ? "●" : cls === "skip" ? "–" : "○";
          li.querySelector("[data-ct]").textContent = ct == null ? "" : ct;
          if (label) li.querySelector("[data-lb]").textContent = label;
        };
        let lastLead = "";
        const setLead = (html) => { if (html === lastLead) return; const first = !lastLead; lastLead = html; lead.innerHTML = html; if (!first) F.swapIn(lead); };
        const paintLine = (x) => {
          const li = document.createElement("li"); li.className = x.cls || "";
          li.innerHTML = `<span class="gn">${x.no != null ? x.no : ""}</span><span>${x.html}</span>`;
          feed.prepend(li);
          while (feed.children.length > (desk ? 7 : 4)) feed.lastChild.remove();
        };
        const line = (html, cls, no) => { const x = { html, cls, no }; mem.lines.push(x); paintLine(x); };
        mem.lines.slice(-(desk ? 7 : 4)).forEach(paintLine);
        const showGalley = (p, no) => {
          b.setOrientation(p.orientation); b.setFen(p.fen); b.highlight({});
          b.pencil(F.pencilFor(p), { draw: !rm });
          gcap.innerHTML = `<b class="num">${no}.</b> ${F.capLine(p)}`;
          F.swapIn(gcap);
        };
        if (mem.galley) { const g = mem.galley; b.setOrientation(g.p.orientation); b.setFen(g.p.fen); b.pencil(F.pencilFor(g.p), { draw: false }); gcap.innerHTML = `<b class="num">${g.no}.</b> ${F.capLine(g.p)}`; }
        const mv = (m) => F.mvn(m.ply, m.played.san, { cls: "bad", glyph: M.glyph(m.judgement) });
        const counts = { fork: 0, hang: 0 };
        const noteHtml = (nt) => {
          if (!nt) return null;
          if (nt.kind === "fork") return t("sv.n.fork", { mv: mv(nt.move), k: ++counts.fork });
          if (nt.kind === "hang") return t("sv.n.hang", { mv: mv(nt.move), k: ++counts.hang });
          if (nt.kind === "mate") return t("sv.n.mate", { mv: mv(nt.move) });
          if (nt.kind === "lwtl") return t("sv.n.lwtl", { c: F.clockFmt(nt.clock) });
          if (nt.kind === "worst") return t("sv.n.worst", { mv: mv(nt.move), l: n(nt.move.loss, 0) });
          return t("sv.n.clean");
        };

        const buildGrid = (ids, byId) => {
          gw.innerHTML = `<div class="grid10" role="img" aria-label="${t("lvx.grid", { n: ids.length })}">${ids.map((id) => `<span class="cell s-q r-${byId[id].result}" data-id="${esc(id)}"><svg viewBox="0 0 40 40" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="40" y1="20" y2="20" class="mid"/><path pathLength="1"/></svg><span class="pips"></span></span>`).join("")}</div>`;
          cells = {}; gw.querySelectorAll(".cell").forEach((c) => (cells[c.dataset.id] = c));
        };

        const draw = () => {
          const L = app.live, now = performance.now();
          const S = (k) => L.stages[k] || { state: "wait", done: 0, total: 0 };
          const G = L.games || N;
          const ids = L.grid;
          if (ids && !cells) buildGrid(ids, L.byId);
          const why = $("[data-why]");
          if (!L.small && L.workers && !why.firstChild) why.innerHTML = F.why("lvx.whyWait", { w: L.workers });
          // ---- grid: the next games Stockfish takes are marked; a curve draws itself in red, then settles in ink
          let soonest = Infinity;
          if (cells) {
            const working = new Set();
            if (S("pass1").state === "run") for (const id of ids.slice().reverse()) { if (working.size >= (L.workers || 4)) break; if (L.byId[id].state === "q") working.add(id); }
            for (const id of ids) {
              const g = L.byId[id], c = cells[id];
              let s = "s-q";
              if (g.state === "q") s = working.has(id) ? "s-a" : "s-q";
              else {
                if (!mem.drawn.has(id)) {
                  mem.drawn.add(id);
                  c.querySelector("path").setAttribute("d", F.winPath(g.curve || []));
                  if (!rm && L.status === "running") { animUntil[id] = now + 1150; c.classList.remove("s-a"); void c.offsetWidth; }
                }
                s = animUntil[id] > now ? "s-a" : "s-d";
                if (animUntil[id] > now) soonest = Math.min(soonest, animUntil[id] - now);
              }
              const cls = `cell r-${g.result} ${s}${c.classList.contains("mx") ? " mx" : ""}`;
              if (c.className !== cls) c.className = cls;
            }
          }
          if (soonest < Infinity) { clearTimeout(drawT); drawT = setTimeout(draw, soonest + 20); }

          // ---- stages and pass-2 gate
          const fe = S("fetch"), p1 = S("pass1"), p2 = S("pass2"), mx = ["maia", "cand", "ladder"].map(S), mo = S("model"), bk = S("book");
          const curves = ids ? ids.filter((id) => L.byId[id].state !== "q").length : 0;
          const verified = ids ? ids.filter((id) => L.byId[id].state === "d").length : 0;

          // ---- counters and feed: games & player moves count as soon as pass 1 reads them (matching the grid);
          // pass-2 verdicts and feed wait until pass 2 is actually verifying moves (so 0-mistake games do not spam "clean" during pass 1).
          const tot = { games: curves, moves: 0, judged: 0, mist: 0, pat: (L.findings || []).length, train: L.final ? L.final.recommendations.length : 0 };
          for (const id of ids || []) {
            const g = L.byId[id];
            if (g.state === "q") continue;
            tot.moves += g.playerMoves || 0;
            if (g.state === "d") { tot.judged += g.judged || 0; tot.mist += g.mistakes || 0; }
          }
          const pass2Active = p2.state === "run" || p2.state === "done" || L.status === "done" || tot.judged > 0;
          let newest = null;
          if (pass2Active) {
            for (const id of (ids || []).slice().reverse()) {
              const g = L.byId[id];
              if (g.state !== "d") continue;
              if (!mem.seen.has(id)) {
                mem.seen.add(id);
                const h = noteHtml(g.note); if (h) line(h, "", g.no);
                if (g.worst) newest = g;
              }
            }
          }
          if (L.status === "running" && pass2Active) for (const f of L.findings || []) {
            if (mem.pats.has(f.id)) continue;
            mem.pats.add(f.id);
            line(t("sv.n.pat", { f: F.findingTitle(f), o: f.occurrences, g: f.games }), "pat");
          }
          if (newest && now - mem.galleyAt > 1100) { const p = posOf(newest.worst, newest.id); mem.galley = { p, no: newest.no }; mem.galleyAt = now; showGalley(p, newest.no); }
          else if (!mem.galley) gcap.textContent = pass2Active ? t("sv.gwait") : t("lvx.gwaitPass1");
          const ready = {
            games: true,
            moves: true,
            judged: pass2Active,
            mist: pass2Active,
            pat: pass2Active && (L.findings !== undefined || L.status === "done"),
            train: Boolean(L.final),
          };
          Object.keys(C).forEach((k) => {
            const show = ready[k];
            C[k].textContent = show ? n(tot[k]) : "–";
            C[k].parentElement.classList.toggle("live", show && tot[k] > 0);
          });

          // ---- stages, in the demo's five
          const running = L.status === "running";
          stage("dl", fe.state === "done" ? "done" : running ? "run" : "", L.games ? `${L.games}/${L.games}` : "");
          const sfCt = p1.state === "done" && p2.state === "run" ? `${verified}/${G}` : `${curves}/${G}`;
          stage("sf", p2.state === "done" ? "done" : running && (p1.state === "run" || p2.state === "run") ? "run" : "", sfCt, t("lvx.sf", { w: L.limit || L.workers || "–" }));
          const maiaOff = mx.every((x) => x.state === "skip");
          const mRun = mx.find((x) => x.state === "run");
          const mDone = !mRun && mx.some((x) => x.state === "done") && !mx.some((x) => x.state === "wait");
          stage("maia", maiaOff ? "skip" : running && mRun ? "run" : mDone ? "done" : "",
            maiaOff ? "–" : mRun ? `${n(mRun.done)}/${n(mRun.total)}` : mo.state === "run" && mo.total ? Math.round((100 * mo.done) / mo.total) + " %" : "",
            maiaOff ? t("lvx.maiaOff") : L.backend === "wasm" ? t("lvx.maiaCpu") : t("sv.s.maia"));
          stage("pat", bk.state === "done" ? "done" : running && bk.state === "run" ? "run" : "", ready.pat ? String(tot.pat) : "–");
          stage("ex", L.final ? "done" : "", L.final ? String(L.final.exercises) : "–");
          $("[data-nogpu]").hidden = maiaOff || L.backend !== "wasm";
          $(".leave").hidden = !running;
          $("[data-minibox]").hidden = !running || !!mini.win || !mini.can(L);
          const hint = $("[data-minihint]"), say = t(mini.refused ? "lvx.pip.no" : "lvx.pip.hint");
          if (hint.textContent !== say) hint.textContent = say;
          $("[data-diag]").hidden = running || L.status === "cancelled";

          // ---- lead, clock, progress
          const elapsed = (L.endedAt || Date.now()) - L.startedAt;
          $("[data-clk]").textContent = fmt(elapsed);
          const p = Math.min(1, L.progress || 0);
          $("[data-eta]").textContent = L.status === "done" ? t("sv.cached") : leftOf(L) ? t("lvx.eta", { t: leftOf(L) }) : "";
          $(".progressline").style.transform = `scaleX(${L.status === "done" ? 1 : p})`;
          if (L.status === "error") setLead(t("lvx.lead.error"));
          else if (L.status === "done") setLead(t("lvx.done", { n: L.final ? L.final.recommendations.length : 0 }));
          else if (bk.state === "run") setLead(t("sv.t.pat"));
          else if (p1.state === "run") setLead(t("sv.t.sf", { n: G }));
          else if (p2.state === "run") setLead(t("lvx.t.p2"));
          else if (mRun) setLead(t("lvx.t.maia"));
          else if (fe.state === "done") setLead(t("sv.t.sf", { n: G }));
          else setLead(t("sv.t.dl", { n: N }));

          if (L.status === "cancelled") {
            clearInterval(clock);
            F.go("#/");
            return;
          }
          if (L.status === "error") {
            clearInterval(clock);
            const msg = L.error || "";
            if (errShown !== msg || !$("[data-err]").innerHTML) {
              errShown = msg;
              $("[data-err]").innerHTML = `<div class="formerr" role="alert"><p class="et">${t("err.run.t")}</p><p>${esc(msg)}</p><div class="btnrow" style="margin-top:10px"><a class="btn sm" href="#/">${t("set.newRun")}</a></div></div>`;
            }
            $("[data-cancel]").hidden = true;
          }
          if (L.status === "done" && L.final) {
            clearInterval(clock);
            finish(L, maiaOff);
          }
        };

        // ---- last frame: level marks under each square, the costliest mistake below your level, what to train
        const finish = (L, maiaOff) => {
          $(".done-cta").hidden = false; $("[data-cancel]").hidden = true;
          C.train.parentElement.classList.add("fin");
          if (maiaOff) $("[data-legend]").innerHTML = F.gridLegend(true);
          const errs = L.final.errors.filter((e) => e.judgement !== "inaccuracy");
          if (cells && !maiaOff) {
            const byGame = {};
            errs.filter((e) => e.peer && (e.peer.level === "below_level" || e.peer.level === "hard")).forEach((e) => (byGame[e.gameId] = byGame[e.gameId] || []).push(e));
            for (const [id, es2] of Object.entries(byGame)) if (cells[id]) cells[id].querySelector(".pips").innerHTML = es2.sort((a, c) => a.ply - c.ply).slice(0, 5).map((e) => `<i class="pip ${e.peer.level === "below_level" ? "pip-s" : "pip-h"}"></i>`).join("");
            gw.classList.remove("pips-off"); Object.values(cells).forEach((c) => c.classList.add("mx"));
          }
          if (mem.final) return;
          mem.final = true;
          const front = errs.filter((e) => e.peer && e.peer.level === "below_level").sort((a, c) => c.loss - a.loss)[0] || errs.slice().sort((a, c) => c.loss - a.loss)[0];
          if (front) { const p = posOf(front); const no = (L.byId[front.gameId] || {}).no; mem.galley = { p, no }; showGalley(p, no); }
          if (maiaOff) line(t("lvx.noMaia"), "pat");
          const fById = {}; L.final.findings.forEach((f) => (fById[f.id] = f));
          L.final.recommendations.slice().reverse().forEach((r) => {
            const f = fById[r.findingId]; if (!f) return;
            line(t("sv.n.rec", { r: ["i", "ii", "iii", "iv", "v"][r.rank - 1] || r.rank, f: (I.recTitle[F.state.lang] || {})[f.key] || F.findingTitle(f) }), "pat");
          });
        };

        const off = app.onChange(() => { cancelAnimationFrame(tick); tick = requestAnimationFrame(draw); });
        const clock = setInterval(draw, 1000);
        mini.changed = draw;
        draw();
        $("[data-mini]").addEventListener("click", () => mini.open(app));
        $("[data-cancel]").addEventListener("click", () => { app.cancel(); F.go("#/"); });
        // Copied, never sent: the person pastes it where they choose.
        const dg = $("[data-diag]");
        dg.addEventListener("click", () => {
          const txt = app.diagnostic ? app.diagnostic() : "";
          if (!txt || !navigator.clipboard) return;
          navigator.clipboard.writeText(txt).then(() => { dg.textContent = t("lvx.diagDone"); setTimeout(() => dg.isConnected && (dg.textContent = t("lvx.diag")), 1600); }, () => {});
        });
        root.querySelectorAll("[data-open]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); app.openStudy(a.getAttribute("href")); }));
        F.onLeave(() => { off(); if (mini.changed === draw) mini.changed = null; clearInterval(clock); clearTimeout(drawT); cancelAnimationFrame(tick); });
      },
    };
  });
})();
