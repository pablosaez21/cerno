/* The main pentagon keeps the original five areas. Phase comparisons, style
 * scores and ungraded skill examples each use their own evidence. */
(function () {
  const F = window.F, M = F.M, D = M.D, I = window.FOLIO_I18N;
  const t = F.t, n = F.n, esc = F.esc;
  const es = () => F.state.lang === "es";

  /* ---------- strings ---------- */
  const TRAIT = {
    en: {
      capture: ["capture more", "capture less"], check: ["give more checks", "give fewer checks"], pawn_move: ["move your pawns more", "move your pawns less"],
      equal_trade: ["trade pieces more", "trade pieces less"], queen_trade: ["trade queens more", "trade queens less"], castling: ["castle more", "castle less"],
      king_move: ["move your king more", "move your king less"], knight_move: ["lean on your knights more", "use your knights less"], bishop_move: ["lean on your bishops more", "use your bishops less"],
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
  /* The type: the area that stands out from the player's own level × aggression. [name, motto] per temper. */
  const TYPE = {
    en: {
      "phase:opening": { aggressive: ["Gambiteer", "You come out of the opening with a knife between your teeth."], even: ["Theorist", "The first moves are your turf."], restrained: ["Berlin Wall", "A rock-solid opening, then you wait for them to crack."] },
      "phase:endgame": { aggressive: ["Finisher", "You reach the endgame and you don’t forgive."], even: ["Technician", "When the pieces come off, your best chess comes out."], restrained: ["Grinder", "Endless patience: you squeeze them in the endgame."] },
      none: { aggressive: ["Brawler", "Whatever the phase, you’re looking for a fight."], even: ["All-rounder", "Your whole game moves as one."], restrained: ["Rock", "No phase stands out, and you don’t stick your neck out."] },
    },
    es: {
      "phase:opening": { aggressive: ["Gambitero", "Sales de la apertura con el cuchillo entre los dientes."], even: ["Teórico", "Las primeras jugadas son tu terreno."], restrained: ["Muro de Berlín", "Apertura de hormigón y a esperar a que el otro se rompa."] },
      "phase:endgame": { aggressive: ["Rematador", "Llegas al final y no perdonas."], even: ["Técnico", "Cuando se van las piezas, sale tu mejor ajedrez."], restrained: ["Triturador", "Paciencia infinita: a tus rivales los exprimes en el final."] },
      none: { aggressive: ["Pendenciero", "Sea la fase que sea, tú vas buscando pelea."], even: ["Universal", "Todo tu juego va en bloque."], restrained: ["Roca", "Ninguna fase destaca y tú no te expones."] },
    },
  };
  /* Area names inside "in X you play … than the rest of your game". */
  const IN_AREA = {
    en: { "phase:opening": "the opening", "demand:forcing": "positions with a check or capture as the top choice", "phase:endgame": "the endgame", "demand:quiet": "positions where the top choice neither checks nor captures" },
    es: { "phase:opening": "la apertura", "demand:forcing": "posiciones donde el motor propone un jaque o una captura", "phase:endgame": "los finales", "demand:quiet": "posiciones donde el motor no propone jaque ni captura" },
  };
  /* [label, definition]. Aggression adds the four short and four long descriptions of style. */
  const AXIS = {
    en: {
      "phase:opening": ["Opening", "Initial development. The opening name comes from the opening book independently of this phase."],
      "phase:middlegame": ["Middlegame", "From the end of the opening until six or fewer queens, rooks, bishops and knights remain in total."],
      "demand:forcing": ["Check or capture", "Stockfish recommends a check or capture in these positions."],
      "phase:endgame": ["Endgame", "The final phase starts with six or fewer queens, rooks, bishops and knights across both sides."],
      "demand:quiet": ["Other moves", "Stockfish’s first choice neither checks nor captures. This can include tactical moves."],
      "skill:tactics": ["Tactics", "Cerno looks for short mates, forks that win material and undefended pieces in the engine line."],
      "skill:strategy": ["Strategy", "Cerno looks for a choice between playable middlegame moves involving open files, outposts or improving a piece’s mobility."],
      pace: ["Pace", "Cerno compares how often each side plays in under 1.5 seconds and the time per move in each phase.", "faster", "tentative", "slower", "tentative"],
      aggression: ["Aggression", "Checks, captures, piece advances, moves to attacked squares and pawn moves near your king.", "more aggressive", "looks more aggressive", "more restrained", "looks more restrained", "You play more aggressively than your opponents", "You seem to play more aggressively than your opponents", "You play more restrained chess than your opponents", "You seem to play more restrained chess than your opponents"],
    },
    es: {
      "phase:opening": ["Apertura", "Es la fase inicial de desarrollo. El libro identifica el nombre de la apertura por separado."],
      "phase:middlegame": ["Medio juego", "Desde el fin de la apertura hasta que quedan seis piezas o menos, sin contar reyes ni peones."],
      "demand:forcing": ["Jaque o captura", "Stockfish propone un jaque o una captura en estas posiciones."],
      "phase:endgame": ["Finales", "El final empieza cuando quedan seis piezas o menos entre ambos bandos, sin contar reyes ni peones."],
      "demand:quiet": ["Otras jugadas", "La primera opción de Stockfish ni captura ni da jaque. Puede incluir jugadas tácticas."],
      "skill:tactics": ["Táctica", "Cerno busca mates cortos, ataques dobles que ganan material y piezas indefensas en la variante del motor."],
      "skill:strategy": ["Estrategia", "Cerno busca alternativas viables en el medio juego con un objetivo posicional, como ocupar una columna, crear un puesto avanzado o mejorar la movilidad."],
      pace: ["Ritmo", "Cerno compara la frecuencia de jugadas en menos de 1,5 segundos y el tiempo por jugada en cada fase.", "más rápido", "sin confirmar", "más lento", "sin confirmar"],
      aggression: ["Agresividad", "Cerno mide jaques, capturas, avances de piezas, jugadas a casillas atacadas y movimientos de peones cerca del rey propio.", "más agresivo", "parece más agresivo", "más contenido", "parece más contenido", "Juegas de forma más agresiva que tus rivales", "Parece que juegas de forma más agresiva que tus rivales", "Juegas de forma más contenida que tus rivales", "Parece que juegas de forma más contenida que tus rivales"],
    },
  };
  const TC_NAME = {
    en: { bullet: "Bullet", blitz: "Blitz", rapid: "Rapid", classical: "Classical", daily: "Daily" },
    es: { bullet: "bala", blitz: "blitz", rapid: "rápidas", classical: "clásicas", daily: "diarias" },
  };
  Object.assign(I.en, {
    "pc.w.unvalidated": "unvalidated",
    "pc.unvalidated": "These positions are for review. The detector needs validation before this skill can be scored.",
    "pc.candidates": p => `Cerno found ${p.you} of your positions and ${p.them} of your opponents’ positions. ${p.pairs === "1" ? "One pair matches" : p.pairs + " pairs match"} the criteria.`,
    "pc.match": "Pairs share a game, phase, theme and number of good candidates. Mates also need the same number of moves.",
    "pc.example": p => `${p.who} · Game ${p.game} · ${p.turn} ${p.theme}`,
    "pc.theme.mate": "Short mate", "pc.theme.fork": "Fork", "pc.theme.free_piece": "Loose piece",
    "pc.theme.open_file": "Open or half-open file", "pc.theme.outpost": "Outpost", "pc.theme.worst_piece": "Piece mobility",
    "pc.old": "This study retains the previous phase boundaries. A new analysis will use the Lichess criteria.",
    "pc.interval": p => `The 95% interval for their rate minus yours runs from ${p.lo} to ${p.hi} errors per 100 moves (grade ${p.grade}). The smallest detectable difference is ${p.det}.`,
    "pc.counts": p => `You made ${p.errors} errors in ${p.you} moves. Your opponents made ${p.other} in ${p.them}.`,
    "pc.noSpread": "The sample has too little variation to estimate uncertainty (grade C).",
    "pc.noEdge": "The data show no clear advantage.",
    "pc.band": "Phase intervals (95%)",
    "pc.divide": "Cerno follows the Lichess rule. The middlegame starts when ten or fewer pieces remain excluding kings and pawns, either side has fewer than four units on its home rank, or the two sides are sufficiently mixed.",
    "pc.title": "Player card",
    "pc.rating": (p) => `${p.tc} rating<br>${p.site}`, "pc.noRating": "No rating",
    "pc.record.blitz": (p) => `Of your ${p.n} blitz ${p.n === 1 ? "game" : "games"}${p.of}, you won ${p.w}, drew ${p.d} and lost ${p.l}.`,
    "pc.record.all": (p) => `In ${p.n} ${p.n === 1 ? "game" : "games"}, you won ${p.w}, drew ${p.d} and lost ${p.l}.`,
    "pc.record.of": (p) => ` (${p.total} games in total)`,
    "pc.scope": (p) => p.n && p.total > p.n ? `Blitz · ${p.n} of ${p.total} games` : p.n ? `${p.n} blitz games` : "Blitz only",
    "pc.radar": "Rating-adjusted radar",
    "pc.rates": "Error rates and sample sizes",
    "pc.matchup": "You and your opponents",
    "pc.outside": "Outside the outline means fewer errors per 100 moves or more aggression. Select a label to see the evidence.",
    "pc.baseline": "Opponents",
    "pc.rateHelp": "The dashed outline represents your opponents. For each phase, Cerno subtracts your error rate from theirs before rounding. Style uses a separate scale. A missing point means there is no estimate.",
    "pc.phaseInfo": "Sample and uncertainty",
    "pc.styleNeutral": "Unclear",
    "pc.styleMaybe": "Tentative",
    "pc.aggNote": "The style comparison adjusts each side for its positions using Maia-3’s population of Lichess blitz players. The percentages show actual moves.",
    "pc.paceNote": p => `Each of the ${p.games} games with clock data for both sides counts equally, including time trouble.`,
    "pc.paceMissing": "Pace needs clock data for both players in at least ten games and variation between games.",
    "pc.paceHigh": "You played faster than your opponents.",
    "pc.paceLow": "You played more slowly than your opponents.",
    "pc.paceUnclear": "These games do not establish who played faster.",
    "pc.drivers": "How the style comparison works",
    "pc.refRates": p => `For this indicator Maia-3 expects ${p.you} in your positions and ${p.them} in your opponents’ positions. Cerno compares each side’s deviation from its own reference.`,
    "pc.z": p => `Cerno divides each difference by its standard error. The largest absolute value sets the direction. An opposing value of at least two in magnitude offsets it by half its size. The resulting score is ${p.z}.`,
    "pc.moves": p => `The percentages cover ${p.you} of your moves and ${p.them} of your opponents’ moves.`,
    "pc.metric.to_attacked_square": "Moves to attacked squares",
    "pc.metric.check": "Checks", "pc.metric.capture": "Captures", "pc.metric.advance": "Piece advances",
    "pc.metric.king_side_pawn_move": "Pawn moves near your king",
    "pc.metric.share_moves_under_1_5s": "Moves in under 1.5 seconds",
    "pc.metric.time_per_move_opening": "Seconds per opening move",
    "pc.metric.time_per_move_middlegame": "Seconds per middlegame move",
    "pc.metric.time_per_move_endgame": "Seconds per endgame move",
    "pc.fewer": p => `${p.delta} fewer`, "pc.more": p => `${p.delta} more`, "pc.same": "Same rate",
    "pc.rateDetail": p => `You made ${p.you} errors per 100 moves and your opponents made ${p.them}.`,
    "pc.sample": p => `${p.you} of your moves and ${p.them} opponent moves with at least 30 seconds left.`,
    "pc.sparse": p => `Your sample covers ${p.moves} moves in ${p.games} games. We need 150 moves per side and 20 games with moves from you.`,
    "pc.read": "Maia-3 models Lichess blitz players. It compares each side with what’s typical at their own rating in their positions. We exclude game results and moves played with under 30 seconds left.",
    "pc.w.neutral": "no clear difference", "pc.w.unresolved": "inconclusive", "pc.w.insufficient": "too little data", "pc.w.missing": "not computed",
    "pc.w.maybe": "tentative", "pc.w.style": "style only",
    "pc.ref": "Opponents’ adjustment", "pc.refTip": "The hatched outline shows your opponents’ adjustment. A large dot inside means your adjustment is lower. Outside, it’s higher. A small dot is inconclusive. A diamond means there’s no estimate. Aggression measures style, from restrained to aggressive.",
    "pc.key.band": "Margin of error", "pc.key.a": "Confirmed", "pc.key.b": "Tentative", "pc.key.c": "Inconclusive", "pc.key.n": "No estimate",
    "pc.why.up": (p) => `In ${p.area} you play ${p.gap} Elo above the rest of your game`,
    "pc.why.none": "The analysis finds no clear specialty",
    "pc.why.aggA": "you attack more than your opponents", "pc.why.aggB": "you seem to attack more than your opponents",
    "pc.why.resA": "you play more restrained chess than your opponents", "pc.why.resB": "you seem to play more restrained chess than your opponents",
    "pc.why.and": (p) => `${p.a}, and ${p.b}.`, "pc.why.only": (p) => `${p.a}.`,
    "pc.shapeNum": (p) => `${p.area}: ${p.gap} Elo vs the rest of your game (${p.lo} to ${p.hi}), grade ${p.grade}`,
    "pc.shapeFoot": (p) => `Smallest difference these games can detect: ${p.det} Elo. Against your own overall level, with your opponents in the same games as control (Maia-3 reference: Lichess blitz players, not you).`,
    "pc.shapeOld": "Study saved before this measure: the margin is wider than in a new analysis.",
    "pc.strong": "Pace", "pc.weak": "Where you lose most", "pc.habits": "Playing style",
    "pc.habitList": (p) => `You ${p.list} than your opponents after adjusting for each side’s positions.`,
    "pc.s.fast": "You play faster than your opponents.",
    "pc.w.loss": (p) => `${p.share} of what you lose goes on ${p.area}.`,
    "pc.tap.A": (p) => `${p.clause}${p.why}.`,
    "pc.tap.B": (p) => `${p.clause}${p.why}, though it is not certain yet.`,
    "pc.tap.N0": "These moves show no clear difference in style.",
    "pc.tap.perfA": (p) => `${p.side} (${p.gap} Elo, 95% interval from ${p.lo} to ${p.hi}).`,
    "pc.tap.perfB": (p) => `${p.side} (${p.gap} Elo, 95% interval from ${p.lo} to ${p.hi}). We need more games to confirm it.`,
    "pc.tap.perfC": (p) => `The difference between adjustments is inconclusive. The estimate is ${p.gap} Elo (95% interval from ${p.lo} to ${p.hi}).`,
    "pc.you": "Your adjustment is higher", "pc.them": "Your opponents’ adjustment is higher",
    "pc.tap.insuff": "We need more games or moves to compare this area.",
    "pc.tap.missing": "Not computed in this study.",
    "pc.nums": "Numbers",
    "pc.numsPerf": (p) => `These ${p.n} moves give a grade of ${p.grade} and can detect a gap as small as ${p.det} Elo.`,
    "pc.numsFoot.style": "Controlled against your opponents in the same games (Maia-3 reference: Lichess blitz players, not you).",
    "pc.numsFoot.perf": "Against your opponents in the same games (Maia-3 reference: Lichess blitz players, not you).",
    "pc.train": "See training plan", "pc.seeLevel": "See full comparison",
    "loss.tactics": "tactics", "loss.strategy": "the middlegame without a detected tactic", "loss.openings": "the openings", "loss.endgames": "the endgames",
  });
  Object.assign(I.es, {
    "pc.w.unvalidated": "sin validar",
    "pc.unvalidated": "Son posiciones para revisar. Falta validar el detector antes de puntuar esta habilidad.",
    "pc.candidates": p => `Cerno encontró ${p.you} ${p.you === "1" ? "posición tuya" : "posiciones tuyas"} y ${p.them} de tus rivales. ${p.pairs === "1" ? "Un par cumple" : p.pairs + " pares cumplen"} los criterios.`,
    "pc.match": "Cada par coincide en partida, fase, motivo y número de opciones buenas. Los mates también deben tener la misma duración.",
    "pc.example": p => `${p.who} · Partida ${p.game} · ${p.turn} ${p.theme}`,
    "pc.theme.mate": "Mate corto", "pc.theme.fork": "Ataque doble", "pc.theme.free_piece": "Pieza indefensa",
    "pc.theme.open_file": "Columna abierta o semiabierta", "pc.theme.outpost": "Puesto avanzado", "pc.theme.worst_piece": "Movilidad de una pieza",
    "pc.old": "Este estudio conserva la división anterior de las fases. Un nuevo análisis aplicará el criterio de Lichess.",
    "pc.interval": p => `Al restar tu tasa a la de tus rivales, el intervalo del 95 % va de ${p.lo} a ${p.hi} errores por cada 100 jugadas (grado ${p.grade}). La diferencia mínima detectable es ${p.det}.`,
    "pc.counts": p => `Cometiste ${p.errors} errores en ${p.you} jugadas. Tus rivales cometieron ${p.other} en ${p.them}.`,
    "pc.noSpread": "La muestra varía demasiado poco para estimar la incertidumbre (grado C).",
    "pc.noEdge": "Los datos no distinguen una ventaja clara.",
    "pc.band": "Intervalo del 95 % por fase",
    "pc.divide": "Cerno sigue el criterio de Lichess. El medio juego empieza con diez piezas o menos, menos de cuatro piezas propias en una fila inicial o una mezcla alta de ambos bandos. El recuento de diez excluye reyes y peones.",
    "pc.title": "Ficha del jugador",
    "pc.rating": (p) => `Elo ${p.tc}<br>${p.site}`, "pc.noRating": "Sin Elo",
    "pc.record.blitz": (p) => `En ${p.n} ${p.n === 1 ? "partida" : "partidas"} de blitz${p.of}, ganaste ${p.w}, empataste ${p.d} y perdiste ${p.l}.`,
    "pc.record.all": (p) => `En ${p.n} ${p.n === 1 ? "partida" : "partidas"} ganaste ${p.w}, empataste ${p.d} y perdiste ${p.l}.`,
    "pc.record.of": (p) => ` (${p.total} en total)`,
    "pc.scope": (p) => p.n && p.total > p.n ? `Blitz · ${p.n} de ${p.total} partidas` : p.n ? `${p.n} partidas de blitz` : "Solo blitz",
    "pc.radar": "Radar ajustado por Elo",
    "pc.rates": "Tasas de error y número de jugadas",
    "pc.matchup": "Tú frente a tus rivales",
    "pc.outside": "Fuera del rayado hay menos errores por cada 100 jugadas o más agresividad. Toca cada eje para ver los datos.",
    "pc.baseline": "Rivales",
    "pc.rateHelp": "El borde rayado representa a tus rivales. En cada fase, Cerno resta tu tasa de errores a la de tus rivales antes de redondear. El estilo usa otra escala. Un eje sin punto queda sin nota.",
    "pc.phaseInfo": "Muestra e intervalo",
    "pc.styleNeutral": "Sin señal",
    "pc.styleMaybe": "Sin confirmar",
    "pc.aggNote": "Cerno ajusta el estilo según las posiciones de cada bando. Usa como referencia a los jugadores de blitz de Lichess que modela Maia-3. Los porcentajes muestran las jugadas reales.",
    "pc.paceNote": p => `Cada una de las ${p.games} partidas con reloj para ambos cuenta igual. El cálculo incluye los apuros de tiempo.`,
    "pc.paceMissing": "El ritmo requiere datos de ambos relojes en al menos diez partidas y variación entre partidas.",
    "pc.paceHigh": "Jugaste más rápido que tus rivales.",
    "pc.paceLow": "Jugaste más despacio que tus rivales.",
    "pc.paceUnclear": "Estas partidas no bastan para afirmar quién jugó más rápido.",
    "pc.drivers": "Cómo comparamos el estilo",
    "pc.refRates": p => `Para este indicador, Maia-3 estima un ${p.you} en tus posiciones y un ${p.them} en las de tus rivales. Cerno compara cuánto se aparta cada bando de su referencia.`,
    "pc.z": p => `Cerno divide cada diferencia por su error estándar. Toma el indicador de mayor magnitud. Si el mayor indicador en sentido contrario alcanza dos, resta la mitad de su magnitud. El resultado es ${p.z}.`,
    "pc.moves": p => `Los porcentajes incluyen ${p.you} jugadas tuyas y ${p.them} de tus rivales.`,
    "pc.metric.to_attacked_square": "Jugadas a casillas atacadas",
    "pc.metric.check": "Jaques", "pc.metric.capture": "Capturas", "pc.metric.advance": "Avances de piezas",
    "pc.metric.king_side_pawn_move": "Movimientos de peón cerca del rey propio",
    "pc.metric.share_moves_under_1_5s": "Jugadas en menos de 1,5 segundos",
    "pc.metric.time_per_move_opening": "Segundos por jugada en la apertura",
    "pc.metric.time_per_move_middlegame": "Segundos por jugada en el medio juego",
    "pc.metric.time_per_move_endgame": "Segundos por jugada en el final",
    "pc.fewer": p => `${p.delta} menos`, "pc.more": p => `${p.delta} más`, "pc.same": "Misma tasa",
    "pc.rateDetail": p => `Por cada 100 jugadas cometiste ${p.you} errores y tus rivales, ${p.them}.`,
    "pc.sample": p => `${p.you} jugadas tuyas y ${p.them} de tus rivales con al menos 30 segundos en el reloj.`,
    "pc.sparse": p => `Hay ${p.moves} jugadas tuyas en ${p.games} partidas. Hacen falta 150 jugadas por lado y 20 partidas con jugadas tuyas.`,
    "pc.read": "Maia-3 toma como referencia a jugadores de blitz de Lichess. Compara a cada lado con lo habitual para su Elo en sus posiciones. Dejamos fuera el resultado y las jugadas con menos de 30 segundos en el reloj.",
    "pc.w.neutral": "sin diferencia clara", "pc.w.unresolved": "sin conclusión", "pc.w.insufficient": "faltan datos", "pc.w.missing": "sin calcular",
    "pc.w.maybe": "indicio", "pc.w.style": "solo estilo",
    "pc.ref": "Ajuste de tus rivales", "pc.refTip": "El borde rayado marca el ajuste de tus rivales. Un punto grande dentro indica que tu ajuste es menor. Fuera, es mayor. Un punto pequeño, dentro o fuera, indica una diferencia incierta. Un rombo indica que falta una estimación. La agresividad solo describe tu estilo.",
    "pc.key.band": "Margen de error", "pc.key.a": "Confirmado", "pc.key.b": "Indicio", "pc.key.c": "Sin conclusión", "pc.key.n": "Sin estimación",
    "pc.why.up": (p) => `En ${p.area} juegas ${p.gap} Elo por encima del resto de tu juego`,
    "pc.why.none": "El análisis no identifica una especialidad clara",
    "pc.why.aggA": "atacas más que tus rivales", "pc.why.aggB": "apunta a que atacas más que tus rivales",
    "pc.why.resA": "juegas más contenido que tus rivales", "pc.why.resB": "apunta a que juegas más contenido que tus rivales",
    "pc.why.and": (p) => `${p.a}, y ${p.b}.`, "pc.why.only": (p) => `${p.a}.`,
    "pc.shapeNum": (p) => `${p.area}: ${p.gap} Elo frente al resto de tu juego (de ${p.lo} a ${p.hi}), nota ${p.grade}`,
    "pc.shapeFoot": (p) => `Diferencia más pequeña que estas partidas pueden detectar: ${p.det} Elo. Frente a tu propio nivel, con tus rivales de estas mismas partidas como control (referencia Maia-3: jugadores de blitz de Lichess, no tú).`,
    "pc.shapeOld": "Estudio guardado antes de esta medida: el margen es más ancho que en un análisis nuevo.",
    "pc.strong": "Ritmo", "pc.weak": "Dónde pierdes más", "pc.habits": "Tu estilo",
    "pc.habitList": (p) => `${p.list} que tus rivales tras ajustar por las posiciones de cada bando.`,
    "pc.s.fast": "Juegas más rápido que tus rivales.",
    "pc.w.loss": (p) => `${p.area} concentra el ${p.share} de la probabilidad de ganar que pierdes por errores.`,
    "pc.tap.A": (p) => `${p.clause}${p.why}.`,
    "pc.tap.B": (p) => `${p.clause}${p.why}, aunque aún no es seguro.`,
    "pc.tap.N0": "Estas jugadas no muestran una diferencia clara de estilo.",
    "pc.tap.perfA": (p) => `${p.side} (${p.gap} Elo, intervalo del 95 % de ${p.lo} a ${p.hi}).`,
    "pc.tap.perfB": (p) => `${p.side} (${p.gap} Elo, intervalo del 95 % de ${p.lo} a ${p.hi}). Faltan partidas para confirmarlo.`,
    "pc.tap.perfC": (p) => `Estas jugadas no bastan para distinguir los dos ajustes. La diferencia estimada es de ${p.gap} Elo (intervalo del 95 % de ${p.lo} a ${p.hi}).`,
    "pc.you": "Tu ajuste es mayor", "pc.them": "El ajuste de tus rivales es mayor",
    "pc.tap.insuff": "Faltan partidas o jugadas para comparar esta área.",
    "pc.tap.missing": "No se ha calculado en este estudio.",
    "pc.nums": "Números",
    "pc.numsPerf": (p) => `Con ${p.n} jugadas, la comparación tiene una nota ${p.grade} y detecta diferencias a partir de ${p.det} Elo.`,
    "pc.numsFoot.style": "Controlado frente a tus rivales de estas mismas partidas (referencia Maia-3: jugadores de blitz de Lichess, no tú).",
    "pc.numsFoot.perf": "Frente a tus rivales de estas mismas partidas (referencia Maia-3: jugadores de blitz de Lichess, no tú).",
    "pc.train": "Ver plan de entrenamiento", "pc.seeLevel": "Ver comparación completa",
    "loss.tactics": "la táctica", "loss.strategy": "el medio juego sin táctica detectada", "loss.openings": "la apertura", "loss.endgames": "el final",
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
    if (a.state === "unvalidated") return t("pc.w.unvalidated");
    if (a.state === "insufficient") return t("pc.w.insufficient");
    if (a.state === "missing") return t("pc.w.missing");
    if (a.kind === "rate") return t(a.delta > 0 ? "pc.fewer" : a.delta < 0 ? "pc.more" : "pc.same", { delta: n(Math.abs(a.delta), 2) });
    if (a.state === "unresolved") return t("pc.w.unresolved");
    if (a.state === "neutral") return t("pc.w.neutral");
    if (a.kind === "performance") {
      return a.state === "suggestive" ? t("pc.w.maybe") : elo(a.gap) + " Elo";
    }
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
      ? `${F.pct(d.observed, 1)} ${es() ? "frente a" : "vs"} ${F.pct(d.expected, 1)} ${es() ? "según Maia-3" : "from Maia-3"} `
      : "";
    return `${driverPhrase(d)}: ${vs}(z = ${sign(d.z, 1)})`;
  }

  /* ---------- the type block: the type from the pentagon, why, then strengths, costs and quirks, each only with evidence ---------- */
  const traitWord = (x) => (TRAIT[L()][x.attribute] || [x.attribute, x.attribute])[x.more ? 0 : 1];
  const temperOf = (ty) => ty.temper || "even";
  F.cardType = (c) => {
    const p = c.profile, ty = p && p.type;
    if (!ty || ty.specialty?.startsWith("demand:")) return null;
    const row = (TYPE[L()][ty.specialty] || TYPE[L()].none)[temperOf(ty)];
    const shapes = p.shape || [];
    const top = shapes.find((x) => x.id === ty.specialty);
    const a = top ? t("pc.why.up", { area: IN_AREA[L()][top.id], gap: n(Math.round(top.shape), 0) }) : t("pc.why.none");
    const agg = (p.axes || []).find((x) => x.id === "aggression");
    const b = ty.temper && agg ? t(ty.temper === "aggressive" ? (agg.state === "confirmed" ? "pc.why.aggA" : "pc.why.aggB") : (agg.state === "confirmed" ? "pc.why.resA" : "pc.why.resB")) : "";
    const tested = shapes.filter((x) => x.state !== "insufficient");
    const nums = tested.map((x) => t("pc.shapeNum", { area: cap(IN_AREA[L()][x.id]), gap: elo(x.shape), lo: elo(x.ci95[0]), hi: elo(x.ci95[1]), grade: x.grade }));
    const dets = tested.map((x) => x.detectableShape || 0);
    const det = dets.length ? (Math.min(...dets) === Math.max(...dets) ? n(dets[0], 0) : `${n(Math.min(...dets), 0)}–${n(Math.max(...dets), 0)}`) : "";
    const old = tested.some((x) => x.method === "independent");
    return { name: row[0], motto: row[1], why: t(b ? "pc.why.and" : "pc.why.only", { a, b }), nums, foot: t("pc.shapeFoot", { det }) + (old ? " " + t("pc.shapeOld") : "") };
  };
  F.cardSentence = (c) => {
    const p = c.profile, out = { strong: [], weak: [], habits: "" };
    if (c.mainLoss) out.weak.push(t("pc.w.loss", { area: cap(t("loss." + c.mainLoss.area)), share: F.pct(c.mainLoss.share) }));
    if (p?.pace === "faster") out.strong.push(t("pc.s.fast"));
    const traits = (p?.traits || []).slice(0, 2);
    if (traits.length) out.habits = t("pc.habitList", { list: (es() ? cap : (x) => x)(list(traits.map(traitWord))) });
    return out;
  };

  /* ---------- the pentagon ---------- */
  function phaseRate(profile, id) {
    const axis = { id, kind: "rate" };
    const c = profile.classes?.find(x => x.id === id);
    if (!c) return { ...axis, state: "missing" };
    if ((c.insufficient && !c.observed) || !F.hasErrorRates(c)) return { ...axis, state: "insufficient", games: c.games, decisions: c.decisions };
    const { errorsPer100: you, opponentsErrorsPer100: them } = c.cost;
    // Saved studies before the position divider have only the rounded rates.
    return { ...axis, state: "observed", you, them, decisions: c.decisions, opponentDecisions: c.opponentDecisions,
      observed: c.observed, delta: c.observed?.delta ?? Math.round((them - you) * 100) / 100 };
  }

  function mainComparison(profile, card) {
    if (!profile?.games) return null;
    const opening = phaseRate(profile, "phase:opening");
    const middle = phaseRate(profile, "phase:middlegame");
    const endgame = phaseRate(profile, "phase:endgame");
    const aggression = card?.axes?.find(x => x.id === "aggression");
    const measured = [opening, middle, endgame].filter(a => a.state === "observed");
    if (!measured.length && !profile.skills && !aggression?.drivers?.length) return null;
    // Keep the same phase scale even though the middlegame has its own row.
    const span = Math.ceil(Math.max(4, ...measured.flatMap(a => [a.delta, ...(a.observed?.ci95 || [])].map(Math.abs))));
    for (const a of measured) {
      a.position = a.delta / span;
      if (a.observed?.detectableGap > 0) a.band = a.observed.ci95.map(x => x / span);
    }
    const skill = key => {
      const evidence = profile.skills?.[key];
      return { id: "skill:" + key, kind: "skill", state: evidence ? "unvalidated" : "missing", evidence };
    };
    const style = aggression ? { ...aggression, band: undefined, mainStyle: true }
      : { id: "aggression", kind: "style", state: "missing" };
    return { axes: [opening, skill("tactics"), endgame, style, skill("strategy")], middle };
  }

  function pentagon(axes, sel) {
    const rates = axes[0].kind === "rate";
    const ref = rates ? "pc.baseline" : "pc.ref", help = rates ? "pc.rateHelp" : "pc.refTip";
    const hatch = rates ? "pc-rate-hatch" : "pc-hatch";
    const k = axes.length, CX = 400, CY = 335, R0 = 120, RO = 216;
    const pt = (r, i) => { const a = (2 * Math.PI * i) / k; return [CX + r * Math.sin(a), CY - r * Math.cos(a)]; };
    const P = (xy) => xy.map((v) => v.toFixed(1)).join(" ");
    const rad = v => R0 + (v || 0) * 92;
    const rv = axes.map((a) => rad(a.position));
    const nd = (a) => a.state === "insufficient" || a.state === "missing" || a.state === "unvalidated";
    const uncertain = (a) => nd(a) || a.state === "unresolved" || a.state === "neutral";
    let g = `<defs><pattern id="${hatch}" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line class="pc-hl" x1="0" y1="0" x2="0" y2="9"/></pattern></defs><circle class="pc-outer" cx="${CX}" cy="${CY}" r="${RO}"/>`;
    axes.forEach((_, i) => { const [x, y] = pt(RO, i); g += `<line class="pc-spoke" x1="${CX}" y1="${CY}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; });
    g += `<polygon class="pc-riv" data-ref tabindex="0" role="button" aria-label="${esc(t(ref))}: ${esc(t(help))}" fill="url(#${hatch})" points="${axes.map((_, i) => P(pt(R0, i))).join(" ")}"/>`;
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
    if (!rates) g += `<polygon class="pc-you" points="${axes.map((_, i) => P(pt(rv[i], i))).join(" ")}"/>`;
    axes.forEach((a, i) => {
      const j = (i + 1) % k, [x0, y0] = pt(rv[i], i), [x1, y1] = pt(rv[j], j);
      if (rates && (nd(a) || nd(axes[j]))) return;
      g += `<line class="pc-edge${uncertain(a) || uncertain(axes[j]) ? " pc-nd" : ""}" x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}"/>`;
    });
    axes.forEach((a, i) => {
      const [x, y] = pt(rv[i], i);
      if (rates && !nd(a)) {
        const [rx, ry] = pt(R0, i);
        const focus = a.id === sel;
        g += `<line class="pc-gap" x1="${rx.toFixed(1)}" y1="${ry.toFixed(1)}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
        g += `<circle class="pc-v pc-peer" cx="${rx.toFixed(1)}" cy="${ry.toFixed(1)}" r="11"/>`;
        if (focus) g += `<circle class="pc-v pc-halo" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="19"/>`;
        g += `<circle class="pc-v pc-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="8"/>`;
      }
      else if (a.state === "confirmed") g += `<circle class="pc-v pc-a" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7.5"/>`;
      else if (a.state === "suggestive") g += `<circle class="pc-v pc-b" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7"/>`;
      else if (a.state === "unresolved" || a.state === "neutral") g += `<circle class="pc-v pc-c" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/>`;
      else if (!rates && nd(a)) g += `<rect class="pc-v pc-n" x="${(x - 6).toFixed(1)}" y="${(y - 6).toFixed(1)}" width="12" height="12" transform="rotate(45 ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
    });
    if (rates) axes.forEach((a, i) => {
      if (nd(a)) return;
      const [x, y] = pt(rv[i], i);
      g += `<circle data-point="${a.id}" aria-hidden="true" fill="transparent" cursor="pointer" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="26"/>`;
    });
    axes.forEach((a, i) => {
      const [x, y] = pt(RO + 30, i), s = Math.sin((2 * Math.PI * i) / k), co = Math.cos((2 * Math.PI * i) / k);
      const anchor = Math.abs(s) < 0.2 ? "middle" : s > 0 ? "start" : "end";
      const top = anchor === "middle" ? y - 20 : co > 0.2 ? y - 6 : y + 18;
      const bw = 206, bx = anchor === "middle" ? x - bw / 2 : anchor === "start" ? x - 12 : x - bw + 12;
      const cls = `pc-ax${nd(a) ? " pc-none" : ""}${a.state === "confirmed" ? " pc-conf" : a.state === "suggestive" ? " pc-sugg" : ""}${sel === a.id ? " pc-sel" : ""}`;
      const word = axisWord(a), style = a.kind === "style" && !nd(a);
      let label = word;
      if (style) {
        if (!rates) label = t("pc.w.style");
        else if (a.state === "neutral") label = t("pc.styleNeutral");
        else if (a.state === "suggestive") label = t("pc.styleMaybe");
      }
      g += `<g class="${cls}" data-axis="${a.id}" role="button" tabindex="0" aria-pressed="${sel === a.id}" aria-label="${esc(axName(a.id))}: ${esc(style && label !== word ? label + ", " + word : word)}">
        <rect class="pc-hit" x="${bx.toFixed(1)}" y="${(top - 31).toFixed(1)}" width="${bw}" height="71" rx="4"/>
        <text class="pc-lb" text-anchor="${anchor}" x="${x.toFixed(1)}" y="${top.toFixed(1)}">${esc(axName(a.id))}</text>
        <text class="pc-status" text-anchor="${anchor}" x="${x.toFixed(1)}" y="${(top + 28).toFixed(1)}">${esc(cap(label))}</text></g>`;
    });
    return `<svg class="pc-pent" viewBox="${rates ? "-40 18 880 608" : "-40 0 880 670"}" role="group" aria-label="${esc(t(rates ? "pc.matchup" : "pc.radar"))}">${g}</svg>`;
  }

  function skillTap(evidence) {
    const { positions, pairs } = evidence;
    const mine = positions.filter(x => x.mover === "player");
    const counts = t("pc.candidates", { you: n(mine.length), them: n(positions.length - mine.length), pairs: n(pairs.length) });
    const example = (x) => {
      const game = M.gameById?.[x.gameId];
      if (!game || !Number.isInteger(x.ply) || x.ply <= 0 || !game.plies[x.ply - 1]) return "";
      const turn = Math.ceil(x.ply / 2) + (x.ply % 2 ? "." : "…");
      const label = t("pc.example", { who: t(x.mover === "player" ? "lv.col.you" : "pc.baseline"), game: game.no, turn, theme: t("pc.theme." + x.theme) });
      return `<a class="more" href="#/game/${encodeURIComponent(x.gameId)}/${x.ply - 1}">${esc(label)}</a>`;
    };
    const examples = pairs.length ? pairs.slice(0, 2).flatMap(pair => pair.map(i => positions[i])) : (mine.length ? mine : positions).slice(0, 3);
    const links = examples.map(example).join("");
    return `<span class="pc-def">${esc(counts)} ${t("pc.match")}</span>${links ? `<span class="pc-examples">${links}</span>` : ""}`;
  }

  // The bars always start at zero and use a shared scale within each pair.
  // Never substitute a population expectation for the actual opponent rate.
  function sideBySide(title, you, them, format) {
    if (![you, them].every(v => Number.isFinite(v) && v >= 0)) return "";
    const max = Math.max(you, them) || 1;
    const row = (label, v) => `<div class="pc-pair-row"><span>${t(label)}</span><i aria-hidden="true"><i style="width:${(100 * v / max).toFixed(2)}%"></i></i><b>${esc(format(v))}</b></div>`;
    return `<div class="pc-pair"><p>${esc(title)}</p>${row("lv.col.you", you)}${row("pc.baseline", them)}</div>`;
  }

  function styleTap(a, name, def) {
    const pace = a.id === "pace", driver = a.drivers?.[0];
    const m = axMeta(a.id);
    let summary = t("pc.tap.N0");
    if (pace) summary = t(a.state !== "confirmed" ? "pc.paceUnclear" : a.direction === "high" ? "pc.paceHigh" : "pc.paceLow");
    else if (a.direction) summary = a.direction === "high" ? (a.state === "confirmed" ? m[6] : m[7]) : (a.state === "confirmed" ? m[8] : m[9]);
    const lead = `<p class="pc-tap">${name}${esc(summary)}${summary.endsWith(".") ? "" : "."}</p>`;
    if (!driver) return lead + def;
    const title = t("pc.metric." + driver.id);
    let bars = "", note = "", numbers = "";
    if (pace) {
      const clock = D.profile.clock?.paired?.find(x => x.id === driver.id);
      if (clock) {
        const quick = driver.id === "share_moves_under_1_5s";
        bars = sideBySide(title, clock.playerMean, clock.opponentMean, v => quick ? F.pct(v, 2) : n(v, 2));
        note = t("pc.paceNote", { games: n(clock.games) });
        if (!bars) numbers = title + " (" + (quick ? sign(clock.mean * 100) + " pp" : sign(clock.mean, 2) + " s") + ").";
      }
    } else {
      const attr = D.profile.style?.find(x => x.attribute === driver.id);
      if (attr) {
        bars = sideBySide(title, attr.observed, attr.opponentObserved, v => F.pct(v, 2));
        if (bars) numbers = t("pc.moves", { you: n(attr.decisions), them: n(attr.opponentDecisions) });
      }
      note = t("pc.aggNote");
      if (bars && Number.isFinite(attr.expected) && Number.isFinite(attr.opponentExpected)) {
        note += " " + t("pc.refRates", { you: F.pct(attr.expected, 2), them: F.pct(attr.opponentExpected, 2) });
      }
    }
    const distance = Number.isFinite(a.z) ? t("pc.z", { z: sign(a.z, 2) }) : "";
    return `${lead}${bars}<details class="pc-nums"><summary>${t("pc.drivers")}</summary>${def}<p>${esc([note, numbers, distance].filter(Boolean).join(" "))}</p></details>`;
  }

  function tap(a) {
    const m = axMeta(a.id);
    const name = `<b>${esc(m[0])}.</b> `;
    const def = m[1] ? `<span class="pc-def">${esc(m[1])}</span>` : "";
    if (a.state === "unvalidated") return `<p class="pc-tap">${name}${t("pc.unvalidated")} ${def}${skillTap(a.evidence)}</p>`;
    if (a.id === "pace" && a.state === "insufficient") return `<p class="pc-tap">${name}${t("pc.paceMissing")}</p>`;
    if (a.state === "missing") return `<p class="pc-tap">${name}${t("pc.tap.missing")} ${def}</p>`;
    if (a.state === "insufficient") {
      const size = a.games && a.decisions ? t("pc.sparse", { games: n(a.games), moves: n(a.decisions) }) : "";
      return `<p class="pc-tap">${name}${t("pc.tap.insuff")} ${esc(size)} ${def}</p>`;
    }
    if (a.mainStyle) return styleTap(a, name, def);
    if (a.kind === "rate") {
      const rate = t("pc.rateDetail", { you: n(a.you, 2), them: n(a.them, 2) });
      const title = a.id === "phase:middlegame" ? t("lv.errors") + " · " + axisWord(a) : t("lv.errors");
      const bars = sideBySide(title, a.you, a.them, v => n(v, 2));
      const obs = a.observed;
      if (obs) {
        const counts = t("pc.counts", { errors: n(obs.errors), you: n(a.decisions), other: n(obs.opponentErrors), them: n(a.opponentDecisions) });
        const interval = !obs.detectableGap ? t("pc.noSpread") : t("pc.interval", { lo: sign(obs.ci95[0], 2), hi: sign(obs.ci95[1], 2), grade: obs.grade, det: n(obs.detectableGap, 2) });
        const uncertain = obs.grade === "C" || (obs.ci95[0] <= 0 && obs.ci95[1] >= 0);
        const rule = a.id === "phase:opening" ? t("pc.divide") : "";
        const info = `<p class="pc-meta"><span class="pc-def">${esc(counts)} ${esc(interval)}</span>${def} ${rule ? `<span class="pc-def">${rule}</span>` : ""}</p>`;
        const extra = a.id === "phase:middlegame" ? `<details class="pc-nums"><summary>${t("pc.phaseInfo")}</summary>${info}</details>` : info;
        return `<p class="pc-tap">${name}${uncertain ? t("pc.noEdge") : esc(rate)}</p>${bars}${extra}`;
      }
      const sample = t("pc.sample", { you: n(a.decisions), them: n(a.opponentDecisions) });
      return `<p class="pc-tap">${name}${esc(rate)}</p>${bars}<p class="pc-meta">${esc(sample)} ${def}</p>`;
    }
    let body, nums = "";
    if (a.kind === "performance") {
      const p = { gap: elo(a.gap), lo: elo(a.ci95[0]), hi: elo(a.ci95[1]), side: t(a.direction === "high" ? "pc.you" : "pc.them") };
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
    <span><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.5" class="pc-v pc-b"/></svg>${t("pc.key.b")}</span>
    <span><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3" class="pc-v pc-c"/></svg>${t("pc.key.c")}</span>
    <span><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="4" width="8" height="8" transform="rotate(45 8 8)" class="pc-v pc-n"/></svg>${t("pc.key.n")}</span></div>`;

  function pickInitialAxis(axes) {
    const byMag = (xs) => [...xs].sort((a, b) => Math.abs(b.position || 0) - Math.abs(a.position || 0))[0];
    // A confirmed style signal should not be hidden behind a negligible rate gap.
    return axes.find(a => a.mainStyle && a.state === "confirmed")
      || byMag(axes.filter((a) => a.state === "observed" || a.state === "confirmed"))
      || byMag(axes.filter((a) => a.state === "suggestive"))
      || axes.find((a) => a.state !== "insufficient" && a.state !== "missing")
      || axes[0];
  }

  function radar(axes, scope, rates, middle) {
    const first = pickInitialAxis(axes);
    const legacy = rates && !D.profile?.skills ? `<span class="pc-old">${t("pc.old")}</span>` : "";
    const guide = rates
      ? `<figcaption class="pc-guide"><b>${esc(scope)}</b><strong>${t("pc.matchup")}</strong>${t("pc.outside")}${legacy}</figcaption>`
      : `<figcaption class="pc-guide"><b>${esc(scope)}</b> ${esc(t("pc.read"))}</figcaption>`;
    const legend = rates
      ? `<div class="pc-key"><span><i class="pc-line" aria-hidden="true"></i>${t("lv.col.you")}</span><span><i class="pc-sw" aria-hidden="true"></i>${t("pc.baseline")}</span>${axes.some(a => a.band) ? `<span><i class="pc-ci"></i>${t("pc.band")}</span>` : ""}</div>`
      : key();
    const below = middle && middle.state !== "missing" ? `<section class="pc-middle" aria-label="${esc(axName(middle.id))}">${tap(middle)}</section>` : "";
    return `<figure class="fig pc-fig ${rates ? "pc-direct" : "pc-adjusted"}">${guide}
      <div data-pent>${pentagon(axes, first.id)}</div>${legend}<div data-tap aria-live="polite">${tap(first)}</div>${below}</figure>`;
  }

  function bindPentagon(root, axes) {
    const box = root.querySelector("[data-pent]"), tapBox = root.querySelector("[data-tap]");
    const rates = axes[0].kind === "rate";
    let cur = pickInitialAxis(axes), refOn = false, refActivated = false;
    const pick = (id) => {
      const a = axes.find((x) => x.id === id); if (!a) return;
      cur = a; refOn = refActivated = false; tapBox.style.minHeight = "";
      box.innerHTML = pentagon(axes, a.id); tapBox.innerHTML = tap(a);
      box.querySelector(`[data-axis="${a.id}"]`)?.focus({ preventScroll: true });
    };
    // The hatched area explains itself on hover, focus or tap: the red pencil loops it and a margin
    // note takes the place of the axis text below; nothing is written inside the drawing.
    const showRef = (on) => {
      if (!on) refActivated = false;
      if (on === refOn) return;
      refOn = on;
      box.querySelector(".pc-pent")?.classList.toggle("pc-on", on);
      if (on) {
        tapBox.style.minHeight = `${tapBox.offsetHeight}px`;
        tapBox.innerHTML = `<p class="note hard pc-refnote sw-in"><span class="nt">${esc(t(rates ? "pc.baseline" : "pc.ref"))}</span>${esc(t(rates ? "pc.rateHelp" : "pc.refTip"))}</p>`;
      } else { tapBox.innerHTML = tap(cur); tapBox.style.minHeight = ""; }
    };
    box.addEventListener("pointerover", (e) => { if (e.pointerType === "mouse" && e.target.closest("[data-ref]")) showRef(true); });
    box.addEventListener("pointerout", (e) => { if (e.pointerType === "mouse" && e.target.closest("[data-ref]")) showRef(false); });
    box.addEventListener("focusin", (e) => showRef(!!e.target.closest("[data-ref]")));
    box.addEventListener("focusout", () => showRef(false));
    root.addEventListener("click", (e) => { if (!e.target.closest("[data-ref]")) showRef(false); });
    // Hover or focus can already have opened the note before the first click.
    const activate = (e) => {
      if (e.target.closest("[data-ref]")) {
        refActivated = !refActivated;
        showRef(refActivated);
        return;
      }
      const el = e.target.closest("[data-axis],[data-point]");
      if (el) pick(el.dataset.axis || el.dataset.point);
    };
    box.addEventListener("click", activate);
    box.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { showRef(false); return; }
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      activate(e);
    });
  }

  /* =============== #/card =============== */
  F.route(/^\/card$/, () => {
    const c = D.card;
    if (!c) return { html: `<div class="page"><h1 class="title">${t("pc.title")}</h1></div>`, nav: "contents", ribbon: "card", where: t("pc.title"), title: t("pc.title") };
    const r = c.rating;
    const tcLabel = r ? (TC_NAME[L()][r.timeClass || "blitz"] || r.timeClass || "blitz") : "";
    const rec = c.record || { games: 0, win: 0, draw: 0, loss: 0, timeClass: "blitz", totalGames: 0 };
    // The full record and the blitz record are already counted separately in the study.
    const mixed = rec.timeClass === "blitz" && rec.totalGames > rec.games;
    const all = mixed && D.sample?.results;
    const totalText = all ? t("pc.record.all", { n: rec.totalGames, w: all.win, d: all.draw, l: all.loss }) : "";
    const ofTotal = mixed && !all ? t("pc.record.of", { total: rec.totalGames }) : "";
    const recText = t(rec.timeClass === "all" ? "pc.record.all" : "pc.record.blitz", { n: rec.games, of: ofTotal, w: rec.win, d: rec.draw, l: rec.loss });
    const head = `<div class="pc-head"><div class="pc-elo num">${r ? String(r.value) : "–"}<small>${r ? t("pc.rating", { tc: tcLabel, site: SITE[r.source] || r.source }) : t("pc.noRating")}</small></div>
      <div class="pc-who"><b>${esc(c.player)}</b>${totalText ? `<span class="num">${esc(totalText)}</span>` : ""}<span class="num">${esc(recText)}</span></div></div>`;
    const p = c.profile;
    const ty = F.cardType(c);
    const perfRec = p && (p.performance || []).map((x) => recOf(x.id)).find(Boolean);
    const perfLink = perfRec
      ? `<a class="more" href="#/preface#rec${perfRec.rank}">${t("pc.train")}</a>`
      : p && (p.performance || []).length
        ? `<a class="more" href="#/level">${t("pc.seeLevel")}</a>`
        : "";
    const blitzCount = (D.sample && D.sample.byTimeClass && D.sample.byTimeClass.blitz) || (rec.timeClass === "blitz" ? rec.games : 0);
    const sent = F.cardSentence(c);
    const row = (k, xs) => (xs.length ? `<div class="pc-row"><p class="k">${t(k)}</p>${xs.map((x) => `<p>${esc(x)}</p>`).join("")}</div>` : "");
    const tyNums = ty && ty.nums.length ? `<details class="pc-nums"><summary>${t("pc.nums")}</summary><p class="num">${esc(ty.nums.join(". "))}. ${esc(ty.foot)}</p></details>` : "";
    const typeBlock = `<div class="pc-type">${ty ? `<h1>${esc(ty.name)}</h1><p class="tw">${esc(ty.motto)}</p><p class="pc-why">${esc(ty.why)}</p>${tyNums}` : ""}
      ${row("pc.habits", sent.habits ? [sent.habits] : [])}${row("pc.strong", sent.strong)}${row("pc.weak", sent.weak)}${perfLink}
      ${p ? "" : `<p class="small muted" style="margin-top:12px">${t("lv.none", { reduced: D.level && D.level.mode === "reduced", min: 30, blitz: blitzCount })}</p>`}</div>`;
    const axes = p && p.axes && p.axes.length ? p.axes : null;
    const direct = mainComparison(D.profile, p);
    const scope = t("pc.scope", { n: D.profile?.games, total: rec.totalGames });
    const main = direct ? radar(direct.axes, scope, true, direct.middle) : "";
    const pace = direct && p?.paceAxis
      ? `<details class="vs-data pc-pace"><summary>${esc(axName("pace"))}</summary>${tap({ ...p.paceAxis, mainStyle: true })}</details>` : "";
    const table = F.errorRates(D.profile);
    const errors = direct && table ? `<details class="vs-data"><summary>${t("pc.rates")}</summary>${table}</details>` : table;
    const adjusted = axes ? `<details class="vs-model"><summary>${t("pc.radar")}</summary>${radar(axes, scope, false)}</details>` : "";
    const results = F.gameResults();
    const html = `<div class="spread"><div class="row${direct ? " pc-profile" : ""}"><div class="v">${head}${typeBlock}${direct ? results : ""}</div>
      <div class="r nostick">${direct ? main : results}${pace}${errors}${adjusted}</div></div>
      <div class="row full"><div class="v"><hr class="rule"><div style="display:flex;justify-content:flex-end"><a class="more" href="#/preface">${t("nav.preface")}</a></div></div></div></div>`;
    return {
      html, nav: "contents", ribbon: "card", where: t("pc.title"), title: t("pc.title"),
      after(root) {
        if (direct) bindPentagon(root.querySelector(".pc-direct"), direct.axes);
        if (axes) bindPentagon(root.querySelector(".pc-adjusted"), axes);
      },
    };
  });
})();
