/* Cerno-Folio workbook: a few exercises per rating band, chosen offline (scripts/library/),
 * that work without analysing anything. Bands are Chess.com rapid ratings.
 * Data: folio/library/index.json and folio/library/<band>.json (see src/core/library.ts). */
(function () {
  const F = window.F, M = F.M, I = window.FOLIO_I18N, t = F.t, esc = F.esc;
  const es = () => F.state.lang === "es";

  /* ---------- strings (kept here, merged into the dictionaries) ---------- */
  Object.assign(I.en, {
    "wb.name": "Workbook",
    "wb.door.s": "Train without analysing anything. Pick your rating.",
    "wb.door.t": "Exercises for your rating",
    "wb.ask": "Pick your rating and we start.",
    "wb.loadErrHint": "Check the connection and try again. Nothing you did here is lost.",
    "wb.retry": "Try again",
    "wb.review": "To review",
    "wb.reviewDue": (p) => (p.n === 1 ? "one position you missed a few days ago." : `${p.n} positions you missed a few days ago.`),
    "wb.reviewGo": "Review",
    "wb.reviewLater": (p) => `${p.n === 1 ? "One position you missed comes" : `${p.n} positions you missed come`} back in ${p.d} days.`,
    "wb.missed": "Missed:",
    "wb.missedBack": (p) => `They will come back to review in ${p.d} days.`,
    "wb.againGo": (p) => `Try the ${p.n === 1 ? "missed one" : `${p.n} missed`} again`,
    "wb.againTitle": "Series {k}, again",
    "wb.title": "Exercises for your rating",
    "wb.toWorkbook": "Fixed exercises for your band: the workbook",
    "wb.turk": "The Turk, 1770", "wb.turk.s": "The machine that played chess. With a master inside.", "wb.turk.a": "Its story, on\u00a0the\u00a0BBC", "wb.turk.url": "https://www.bbc.com/news/magazine-21876120",
    "wb.tryThis": "Try this one",
    "wb.soon": "soon",
    "wb.start": "Start", "wb.continue": "Continue", "wb.again": "Go round again",
    "wb.series": "Series {k}",
    "wb.firstTry": "first try",
    "wb.cat.attack": "Attacking tactics", "wb.cat.defense": "Defensive tactics", "wb.cat.endgame": "Endgames",
    "wb.cat.mixed": "No clue", "wb.cat.strategy": "Strategy", "wb.cat.opening": "Safe opening",
    "wb.one.attack": (p) => `${p.hi === 1 ? "One-move blows" : p.lo === p.hi ? `${p.lo}-move combinations` : `Combinations of ${p.lo} to ${p.hi} moves`}${p.themes.length ? `: ${p.themes}` : ""}.`,
    "wb.one.defense": "A player of your band gave something away here. Find the move that holds.",
    "wb.one.defenseAny": "The natural move loses. Find the one that holds.",
    "wb.one.endgame": "Few pieces left and nowhere to hide.",
    "wb.one.endgameAny": "Few pieces left.",
    "wb.one.mixed": (p) => `${p.kinds}. Nobody warns you in a game.`,
    "wb.mixed.attack": "a tactic", "wb.mixed.defense": "a danger", "wb.mixed.nothing": "nothing at all",
    "wb.one.strategy": (p) => `${["", "One", "Two", "Three", "Four", "Five"][p.n] || p.n} quiet moves, one clearly better.`,
    "wb.one.strategyAny": "Quiet moves, one clearly better.",
    "wb.one.opening": (p) => `Survive the first ${p.m} moves.`,
    "wb.or": "or",
    "wb.prompt.attack": "{toPlay} and win.",
    "wb.prompt.defense": "{toPlay}. Don’t give anything away.",
    "wb.prompt.opening": "{toPlay}. Don’t give anything away.",
    "wb.prompt.mixed": "{toPlay}.",
    "wb.prompt.endgame.win": "{toPlay} and win.",
    "wb.prompt.endgame.draw": "{toPlay} and draw.",
    "wb.prompt.endgame.mate": "{toPlay} and mate.",
    "wb.prompt.strategy": "{toPlay}. A, B or C?",
    "wb.yourTurn": "Your move.",
    "wb.right": "Yes: {move}.",
    "wb.rightLine": "Yes: {move}. Go on.",
    "wb.rightAccept": "Yes: {move} is good.",
    "wb.fine": "Good enough: {move} gives nothing away. The best was {best}.",
    "wb.acceptedFine": (p) => `${p.n === 1 ? "One best move" : `${p.n} best moves`} and ${p.f} more that ${p.f === 1 ? "loses" : "lose"} little, of ${p.of}.`,
    "wb.rightWin": "Yes: after {move} it is still won.",
    "wb.wrong": "{move}: not that one.",
    "wb.near": "{move} loses little, but it is not one of the good moves.",
    "wb.loses": "{move} loses at least 15 points of winning chance.",
    "wb.losesLine": "{move} loses: {line}.",
    "wb.showRef": "Show it on the board",
    "wb.losesTb": "{move} changes the tablebase verdict.",
    "wb.stalemate": "{move} is stalemate: a draw.",
    "wb.spoils": "{move} gives the piece away.",
    "wb.slowMate": "{move} still wins, but there is a quicker mate. Try again.",
    "wb.mated": "Yes: {move}, mate.",
    "wb.slowWin": "{move} still wins, but there is a shorter way. Try again.",
    "wb.tbQuick": (p) => `Tablebase: won. ${p.n === 1 ? "One first move takes" : `${p.n} of ${p.of} first moves take`} the shortest way, or one move longer.`,
    "wb.mateIn": (p) => `Mate in ${p.m}. ${p.n === 1 ? "Only one first move mates" : `${p.n} of ${p.of} first moves mate`} in ${p.m} or ${p.m + 1}.`,
    "wb.reveal": "Solution",
    "wb.why.wrong": "And if you play something else?", "wb.why.data": "The numbers", "wb.why.line": "Move by move",
    "wb.next": "Next",
    "wb.back": "Workbook",
    "wb.solution": "Solution",
    "wb.theme": "Theme",
    "wb.had.attack": "There was a tactic.",
    "wb.had.defense": "It was easy to give something away.",
    "wb.had.nothing": (p) => `Nothing to find here: ${{ most: "almost any move will do", many: "many moves will do", several: "several moves will do" }[p.how]} (${p.n} of ${p.of}).`,
    "wb.accepted": (p) => (p.n === 1 ? "Only one move is good." : `${p.n} moves of ${p.of} are good.`),
    "wb.gameMove": (p) => `In the game: ${p.move}, and then ${p.line}.`,
    "wb.gameMoveTag": (p) => `In the game: ${p.move}, which allowed ${p.tags}: ${p.line}.`,
    "wb.tb": (p) => `Tablebase: ${p.verdict}. ${p.n === 1 ? "Only one move keeps it." : `${p.n} of ${p.of} moves keep it.`}`,
    "wb.tb.win": "won", "wb.tb.draw": "drawn",
    "wb.options": "Win probability after each move (Stockfish)",
    "wb.maia": (p) => `Maia-3: about ${p.pct} of Lichess blitz players at this band’s level would ${p.line ? "find the whole line" : "find a right move"}. A population, not you.`,
    "wb.src.puzzle": "Lichess puzzle {id}",
    "wb.src.game": "Lichess rapid game, move {move}",
    "wb.src.classic": "Textbook position: {theme}. Checked with the Syzygy tablebase.",
    "wb.theme.mate_queen": "mate with the queen", "wb.theme.mate_rook": "mate with the rook", "wb.theme.mate_ladder": "the ladder with two rooks",
    "wb.theme.distant_opposition": "the distant opposition", "wb.theme.philidor": "Philidor's defence", "wb.theme.lucena": "Lucena's bridge",
    "wb.theme.queen_vs_pawn": "queen against a pawn on the seventh", "wb.theme.queen_vs_pawn_draw": "the pawn that holds against the queen",
    "wb.theme.triangulation": "triangulation", "wb.theme.shouldering": "shouldering the king away",
    "wb.theme.opposition": "the opposition", "wb.theme.key_squares": "key squares", "wb.theme.square": "the square of the pawn",
    "wb.theme.rook_vs_pawn": "rook against pawn", "wb.theme.knight_vs_pawn": "knight against pawn",
    "wb.theme.vancura": "rook from the side against the rook pawn", "wb.theme.wrong_bishop": "the bishop that does not cover the corner",
    "wb.theme.advanced_key": "key squares of an advanced pawn", "wb.theme.rook_pawn": "the rook pawn", "wb.theme.bishop_vs_pawns": "bishop against pawns",
    "wb.does.open_file": "Puts a rook on an open or half-open file.",
    "wb.does.outpost": "Puts a piece on a square in the other half, defended by a pawn, that no enemy pawn can attack.",
    "wb.does.worst_piece": (p) => `Gives the least active piece more squares (from ${p.a} to ${p.b}).`,
    "wb.does.head": "What the move does",
    "wb.mastery": (p) => (p.mastered ? `<em>Mastered</em>: ${p.fast} of ${p.n} right within ${p.secs} s.` : `${p.fast} of ${p.n} right within ${p.secs} s. To master it: ${p.need}.`),
    "wb.masteryRule": (p) => `This band repeats each series until ${p.need} of ${p.n} come out right within ${p.secs} seconds. A coach's rule of thumb, not a proven one.`,
    "wb.repeat": "Repeat the series",
    "wb.fromStudy": (p) => `From your study: ${p.from}${p.via}. Change it whenever you like.`,
    "wb.via.chesscom_blitz": (p) => ` ≈ Chess.com rapid ${p.v} (ChessGoals table; half of players are more than ±${p.sp} away)`,
    "wb.via.lichess_blitz": (p) => ` ≈ Chess.com rapid ${p.v} (ChessGoals table; half of players are more than ±${p.sp} away)`,
    "wb.via.lichess_rapid": (p) => ` ≈ Chess.com rapid ${p.v} (ChessGoals table; half of players are more than ±${p.sp} away)`,
    "wb.via.chesscom_rapid": () => "",
    "wb.rating.chesscom": (p) => `Chess.com ${p.tc} ${p.v}`, "wb.rating.lichess": (p) => `Lichess ${p.tc} ${p.v}`,
    "wb.whyBand": "Why this band?",
    "wb.here": "start here", "wb.then": "then",
    "wb.plan.none": "Your study doesn’t change the band’s order.",
    "wb.plan.src": "It comes from your study’s recommendations, in their order.",
    "wb.plan.pos": "positions",
    "wb.plan.nums": "Numbers",
    "wb.plan.short": (p) => `${p.n} times in ${p.g} of ${p.N} games`,
    "wb.plan.shortGap": (p) => `your opponents get ${p.gap} Elo on you`,
    "wb.basisShort.confirmed_vs_opponents": "Confirmed against your opponents",
    "wb.basisShort.suggestive_vs_opponents": "Suggestive against your opponents",
    "wb.basisShort.level_typical": "Typical of your level",
    "wb.basis.confirmed_vs_opponents": "Confirmed against your opponents",
    "wb.basis.suggestive_vs_opponents": "Suggestive against your opponents",
    "wb.basis.level_typical": "Typical of your level (not a comparison with your opponents)",
    "wb.plan.gap": (p) => `Your opponents get ${p.gap} Elo on you (${p.lo} to ${p.hi}), grade ${p.grade}${p.d ? `, detectable ${p.d}` : ""}.`,
    "wb.plan.count": (p) => `${p.n} times in ${p.g} of ${p.N} games, ${p.w} win % lost per game.`,
    "wb.plan.level": (p) => `Most Lichess blitz players of your Elo would have avoided ${p.b} of ${p.s} (Maia-3, a population).`,
    "wb.plan.skipH": (p) => `What your study can’t support (${p.n})`,
    "wb.skip.repertoire": (p) => `${p.what}: in this band there is no safe opening; <a class="link" href="#/preface#rec${p.rank}">fix your repertoire</a>.`,
    "wb.skip.no_spread": (p) => `${p.what}${p.gap ? ` (${p.gap} Elo behind your opponents, grade ${p.grade})` : ""}: across players this gap is mostly noise, so it is not a personal recommendation.`,
    "wb.skip.not_personal": (p) => `${p.what}: typical of your level, not shown to be yours.`,
    "wb.cls.phase:endgame": "Endgames", "wb.cls.demand:forcing": "Captures and checks",
    "wb.ownEx": (p) => `Your own mistakes: ${p.n} exercises`,
    "wb.passTitle": "Series {k}, repeat",
    "wb.mastered": "mastered",
    "wb.done": (p) => `<em>${p.right} of ${p.n}</em> right at the first try.`,
    "wb.doneNext": "Next series",
    "wb.doneBack": "Back to the workbook",
    "wb.notesBody": [
      "Every answer was checked with Stockfish before it got here. If more than one move works, all of them count, and the solution says how many.",
      "The explanations were written by an AI from the engine’s lines, and every move and square they name was checked on the board. Their reasoning can still be wrong: if something does not add up, trust the board.",
      "The difficulty is a hypothesis, not a measurement of you: we keep positions that Maia-3 (a model of Lichess blitz players at a given rating) expects a player of this band to solve between 30% and 92% of the time. When people use the workbook it can be calibrated with real results.",
      "Bands are Chess.com rapid ratings. To find games and puzzles of a similar level on Lichess we convert with ChessGoals’ table; it is an approximation.",
      "These exercises do not promise rating points. They train what tends to cost games at this level; whether it carries over to your games is something your own report can show.",
    ],
    "wb.notesSrc": "Sources and filters",
    "wb.k": { puzzles: "Puzzles", games: "Games", tablebase: "Tablebase", engine: "Engine", maia: "Difficulty model", gamesWindowLichessRapid: "Games from (Lichess rapid)", puzzleWindow: "Puzzles rated (Lichess)", puzzleQuality: "Puzzle quality",
      acceptTolerance: "Right move: loses at most", fineThreshold: "Also right, with a note: loses less than", lossThreshold: "Loses the game: loses at least", bestWinWindow: "Winning chance with the best move", fineShareMax: "Right moves at most", holdRuleScope: "These three rules apply to",
      maiaWindow: "Expected to solve it (Maia-3)", maiaTarget: "From easy to hard", quotas: "Variety", endgameDecisions: "Decisions per endgame", endgameAccept: "Endgame answers", endgameTechnique: "Endgames", strategyGap: "Strategy options", eloConversion: "Rating conversion", deepNodes: "Positions searched per check", verifyReplaced: "Replaced after the second check" },
    "wb.points": "{v} points of winning chance",
    "wb.notesBuilt": "Built",
    "wb.notesOmitted": "Left out",
    "wb.notesCounts": "Positions",
    "wb.notes": "About these exercises",
    "wb.empty": "This band is not ready yet.",
    "wb.loading": "Opening the workbook…",
    "wb.loadErr": "The workbook could not be loaded.",
    "wb.tag.mate": "mate", "wb.tag.fork": "fork", "wb.tag.free_piece": "a loose piece", "wb.tag.back_rank_mate": "back-rank mate",
    "wb.tag.promotion": "promotion", "wb.tag.material": "winning material", "wb.tag.threat": "there is a threat", "wb.tag.trap": "the natural move loses",
    "wb.tag.nothing": "nothing to find", "wb.tag.open_file": "rook to an open file", "wb.tag.outpost": "piece to an outpost", "wb.tag.worst_piece": "improve the worst piece",
    "wb.tag.hold": "hold the draw", "wb.tag.convert": "convert", "wb.tag.pawn_ending": "pawn ending", "wb.tag.rook_ending": "rook ending",
    "wb.tag.minor_ending": "minor-piece ending", "wb.tag.queen_ending": "queen ending", "wb.tag.weak_f7": "the weak point f7 (f2)",
  });
  Object.assign(I.es, {
    "wb.name": "Cuaderno",
    "wb.door.s": "Entrena sin analizar nada. Elige tu Elo.",
    "wb.door.t": "Ejercicios para tu Elo",
    "wb.ask": "Elige tu Elo y empezamos.",
    "wb.loadErrHint": "Revisa la conexión y vuelve a probar. No se pierde nada de lo que hiciste aquí.",
    "wb.retry": "Volver a probar",
    "wb.review": "Para repasar",
    "wb.reviewDue": (p) => (p.n === 1 ? "una posición que fallaste hace unos días." : `${p.n} posiciones que fallaste hace unos días.`),
    "wb.reviewGo": "Repasar",
    "wb.reviewLater": (p) => `${p.n === 1 ? "Una posición fallada vuelve" : `${p.n} posiciones falladas vuelven`} dentro de ${p.d} días.`,
    "wb.missed": "Falladas:",
    "wb.missedBack": (p) => `Volverán a salir para repasar dentro de ${p.d} días.`,
    "wb.againGo": (p) => `Repetir ${p.n === 1 ? "la fallada" : `las ${p.n} falladas`}`,
    "wb.againTitle": "Serie {k}, otra vez",
    "wb.title": "Ejercicios para tu Elo",
    "wb.toWorkbook": "Ejercicios fijos de tu tramo: el cuaderno",
    "wb.turk": "El Turco, 1770", "wb.turk.s": "La máquina que jugaba al ajedrez. Con un maestro dentro.", "wb.turk.a": "Su historia, en\u00a0la\u00a0BBC", "wb.turk.url": "https://www.bbc.com/mundo/noticias-50508973",
    "wb.tryThis": "Prueba esta",
    "wb.soon": "pronto",
    "wb.start": "Empezar", "wb.continue": "Seguir", "wb.again": "Otra vuelta",
    "wb.series": "Serie {k}",
    "wb.firstTry": "a la primera",
    "wb.cat.attack": "Táctica de ataque", "wb.cat.defense": "Táctica defensiva", "wb.cat.endgame": "Finales",
    "wb.cat.mixed": "Sin pista", "wb.cat.strategy": "Estrategia", "wb.cat.opening": "Apertura segura",
    "wb.one.attack": (p) => `${p.hi === 1 ? "Golpes de una jugada" : p.lo === p.hi ? `Combinaciones de ${p.lo} jugadas` : `Combinaciones de ${p.lo} a ${p.hi} jugadas`}${p.themes.length ? `: ${p.themes}` : ""}.`,
    "wb.one.defense": "Aquí un jugador de tu tramo regaló algo. Encuentra la jugada que aguanta.",
    "wb.one.defenseAny": "La jugada natural pierde. Encuentra la que aguanta.",
    "wb.one.endgame": "Quedan pocas piezas y ningún sitio donde esconderse.",
    "wb.one.endgameAny": "Quedan pocas piezas.",
    "wb.one.mixed": (p) => `${p.kinds}. En una partida nadie te avisa.`,
    "wb.mixed.attack": "táctica", "wb.mixed.defense": "peligro", "wb.mixed.nothing": "nada",
    "wb.one.strategy": (p) => `${["", "Una jugada tranquila", "Dos jugadas tranquilas", "Tres jugadas tranquilas", "Cuatro jugadas tranquilas", "Cinco jugadas tranquilas"][p.n] || `${p.n} jugadas tranquilas`}, una claramente mejor.`,
    "wb.one.strategyAny": "Jugadas tranquilas, una claramente mejor.",
    "wb.one.opening": (p) => `Sobrevive a las ${p.m} primeras jugadas.`,
    "wb.or": "o",
    "wb.prompt.attack": "{toPlay} y ganan.",
    "wb.prompt.defense": "{toPlay}. No regales nada.",
    "wb.prompt.opening": "{toPlay}. No regales nada.",
    "wb.prompt.mixed": "{toPlay}.",
    "wb.prompt.endgame.win": "{toPlay} y ganan.",
    "wb.prompt.endgame.draw": "{toPlay} y hacen tablas.",
    "wb.prompt.endgame.mate": "{toPlay} y dan mate.",
    "wb.prompt.strategy": "{toPlay}. ¿A, B o C?",
    "wb.yourTurn": "Te toca.",
    "wb.right": "Sí: {move}.",
    "wb.rightLine": "Sí: {move}. Sigue.",
    "wb.rightAccept": "Sí: {move} es buena.",
    "wb.fine": "Vale: {move} no regala nada. La mejor era {best}.",
    "wb.acceptedFine": (p) => `${p.n === 1 ? "Una jugada es la mejor" : `${p.n} jugadas son las mejores`} y ${p.f === 1 ? "otra pierde" : `${p.f} más pierden`} poco, de ${p.of}.`,
    "wb.rightWin": "Sí: tras {move} sigue ganada.",
    "wb.wrong": "{move}: esa no.",
    "wb.near": "{move} pierde poco, pero no es de las buenas.",
    "wb.loses": "{move} pierde 15 puntos o más de probabilidad de ganar.",
    "wb.losesLine": "{move} pierde: {line}.",
    "wb.showRef": "Verlo en el tablero",
    "wb.losesTb": "{move} cambia el veredicto de la tablebase.",
    "wb.stalemate": "{move} ahoga al rey: tablas.",
    "wb.spoils": "{move} regala la pieza.",
    "wb.slowMate": "{move} sigue ganando, pero hay un mate más rápido. Prueba otra.",
    "wb.mated": "Sí: {move}, mate.",
    "wb.slowWin": "{move} sigue ganando, pero hay un camino más corto. Prueba otra.",
    "wb.tbQuick": (p) => `Tablebase: ganan. ${p.n === 1 ? "Una primera jugada va" : `De ${p.of} primeras jugadas, ${p.n} van`} por el camino más corto, o con una jugada más.`,
    "wb.mateIn": (p) => `Mate en ${p.m}. ${p.n === 1 ? "Solo una primera jugada da mate" : `De ${p.of} primeras jugadas, ${p.n} dan mate`} en ${p.m} o ${p.m + 1}.`,
    "wb.reveal": "Solución",
    "wb.why.wrong": "¿Y si juegas otra cosa?", "wb.why.data": "Los números", "wb.why.line": "Jugada a jugada",
    "wb.next": "Siguiente",
    "wb.back": "Cuaderno",
    "wb.solution": "Solución",
    "wb.theme": "Tema",
    "wb.had.attack": "Había una táctica.",
    "wb.had.defense": "Era fácil regalar algo.",
    "wb.had.nothing": (p) => `Aquí no hay nada que encontrar: ${{ most: "sirve casi cualquier jugada", many: "sirven muchas jugadas", several: "sirven varias jugadas" }[p.how]} (${p.n} de ${p.of}).`,
    "wb.accepted": (p) => (p.n === 1 ? "Solo una jugada es buena." : `${p.n} jugadas de ${p.of} son buenas.`),
    "wb.gameMove": (p) => `En la partida: ${p.move}, y luego ${p.line}.`,
    "wb.gameMoveTag": (p) => `En la partida: ${p.move}, que permitía ${p.tags}: ${p.line}.`,
    "wb.tb": (p) => `Tablebase: ${p.verdict}. ${p.n === 1 ? "Solo una jugada lo mantiene." : `Lo mantienen ${p.n} jugadas de ${p.of}.`}`,
    "wb.tb.win": "ganan", "wb.tb.draw": "tablas",
    "wb.options": "Probabilidad de ganar tras cada jugada (Stockfish)",
    "wb.maia": (p) => `Maia-3: cerca del ${p.pct} de los jugadores de blitz de Lichess del nivel de este tramo ${p.line ? "resolvería la línea entera" : "daría con una jugada buena"}. Es una población, no tú.`,
    "wb.src.puzzle": "Puzzle de Lichess {id}",
    "wb.src.game": "Partida rapid de Lichess, jugada {move}",
    "wb.src.classic": "Posición de manual: {theme}. Comprobada con la tablebase Syzygy.",
    "wb.theme.mate_queen": "mate con la dama", "wb.theme.mate_rook": "mate con la torre", "wb.theme.mate_ladder": "la escalera con dos torres",
    "wb.theme.distant_opposition": "la oposición distante", "wb.theme.philidor": "la defensa de Philidor", "wb.theme.lucena": "el puente de Lucena",
    "wb.theme.queen_vs_pawn": "dama contra peón en séptima", "wb.theme.queen_vs_pawn_draw": "el peón que aguanta contra la dama",
    "wb.theme.triangulation": "la triangulación", "wb.theme.shouldering": "cortar el paso al rey",
    "wb.theme.opposition": "la oposición", "wb.theme.key_squares": "casillas clave", "wb.theme.square": "la regla del cuadrado",
    "wb.theme.rook_vs_pawn": "torre contra peón", "wb.theme.knight_vs_pawn": "caballo contra peón",
    "wb.theme.vancura": "torre de lado contra el peón de torre", "wb.theme.wrong_bishop": "el alfil que no cubre el rincón",
    "wb.theme.advanced_key": "casillas clave de un peón avanzado", "wb.theme.rook_pawn": "el peón de torre", "wb.theme.bishop_vs_pawns": "alfil contra peones",
    "wb.does.open_file": "Lleva una torre a una columna abierta o semiabierta.",
    "wb.does.outpost": "Lleva una pieza a una casilla del otro campo, defendida por un peón, que ningún peón rival puede atacar.",
    "wb.does.worst_piece": (p) => `Da más casillas a la pieza menos activa (de ${p.a} a ${p.b}).`,
    "wb.does.head": "Qué hace la jugada",
    "wb.mastery": (p) => (p.mastered ? `<em>Dominada</em>: ${p.fast} de ${p.n} bien en ${p.secs} s o menos.` : `${p.fast} de ${p.n} bien en ${p.secs} s o menos. Para dominarla: ${p.need}.`),
    "wb.masteryRule": (p) => `En este tramo cada serie se repite hasta sacar ${p.need} de ${p.n} bien en ${p.secs} segundos o menos. Es una regla de entrenador, no algo probado.`,
    "wb.repeat": "Repetir la serie",
    "wb.fromStudy": (p) => `Según tu estudio: ${p.from}${p.via}. Cámbialo cuando quieras.`,
    "wb.via.chesscom_blitz": (p) => ` ≈ rapid de Chess.com ${p.v} (tabla de ChessGoals; la mitad de los jugadores se aparta más de ±${p.sp})`,
    "wb.via.lichess_blitz": (p) => ` ≈ rapid de Chess.com ${p.v} (tabla de ChessGoals; la mitad de los jugadores se aparta más de ±${p.sp})`,
    "wb.via.lichess_rapid": (p) => ` ≈ rapid de Chess.com ${p.v} (tabla de ChessGoals; la mitad de los jugadores se aparta más de ±${p.sp})`,
    "wb.via.chesscom_rapid": () => "",
    "wb.rating.chesscom": (p) => `${p.tc} de Chess.com ${p.v}`, "wb.rating.lichess": (p) => `${p.tc} de Lichess ${p.v}`,
    "wb.whyBand": "¿Por qué este tramo?",
    "wb.here": "empieza aquí", "wb.then": "después",
    "wb.plan.none": "Tu estudio no cambia el orden del tramo.",
    "wb.plan.src": "Sale de las recomendaciones de tu estudio, en su orden.",
    "wb.plan.pos": "posiciones",
    "wb.plan.nums": "Cifras",
    "wb.plan.short": (p) => `${p.n} veces en ${p.g} de ${p.N} partidas`,
    "wb.plan.shortGap": (p) => `tus rivales te sacan ${p.gap} Elo`,
    "wb.basisShort.confirmed_vs_opponents": "Confirmado frente a tus rivales",
    "wb.basisShort.suggestive_vs_opponents": "Indicio frente a tus rivales",
    "wb.basisShort.level_typical": "Típico de tu nivel",
    "wb.basis.confirmed_vs_opponents": "Confirmado frente a tus rivales",
    "wb.basis.suggestive_vs_opponents": "Indicio frente a tus rivales",
    "wb.basis.level_typical": "Típico de tu nivel (no compara con tus rivales)",
    "wb.plan.gap": (p) => `Tus rivales te sacan ${p.gap} Elo (de ${p.lo} a ${p.hi}), nota ${p.grade}${p.d ? `, detectable ${p.d}` : ""}.`,
    "wb.plan.count": (p) => `${p.n} veces en ${p.g} de ${p.N} partidas, ${p.w} % de victoria perdido por partida.`,
    "wb.plan.level": (p) => `La mayoría de jugadores de blitz de Lichess de tu Elo habría evitado ${p.b} de ${p.s} (Maia-3, una población).`,
    "wb.plan.skipH": (p) => `Lo que tu estudio no permite afirmar (${p.n})`,
    "wb.skip.repertoire": (p) => `${p.what}: en este tramo no hay apertura segura; <a class="link" href="#/preface#rec${p.rank}">arregla tu repertorio</a>.`,
    "wb.skip.no_spread": (p) => `${p.what}${p.gap ? ` (tus rivales te sacan ${p.gap} Elo, nota ${p.grade})` : ""}: entre jugadores esta diferencia es casi todo ruido, así que no es una recomendación personal.`,
    "wb.skip.not_personal": (p) => `${p.what}: típico de tu nivel; tu estudio no permite decir que sea cosa tuya.`,
    "wb.cls.phase:endgame": "Finales", "wb.cls.demand:forcing": "Capturas y jaques",
    "wb.ownEx": (p) => `Tus propios errores: ${p.n} ejercicios`,
    "wb.passTitle": "Serie {k}, repetición",
    "wb.mastered": "dominada",
    "wb.done": (p) => `<em>${p.right} de ${p.n}</em> a la primera.`,
    "wb.doneNext": "Serie siguiente",
    "wb.doneBack": "Volver al cuaderno",
    "wb.notesBody": [
      "Cada respuesta se ha comprobado con Stockfish antes de llegar aquí. Si vale más de una jugada, valen todas, y la solución dice cuántas.",
      "Las explicaciones las ha escrito una IA a partir de las líneas del motor, y cada jugada y casilla que nombran se ha comprobado en el tablero. El razonamiento puede fallar: si algo no te cuadra, fíate del tablero.",
      "La dificultad es una hipótesis, no una medida tuya: nos quedamos con posiciones que Maia-3 (un modelo de jugadores de blitz de Lichess de un Elo dado) espera que un jugador de este tramo resuelva entre el 30 % y el 92 % de las veces. Cuando la gente use el cuaderno se podrá calibrar con resultados reales.",
      "Los tramos son Elo rapid de Chess.com. Para buscar partidas y puzzles de nivel parecido en Lichess convertimos con la tabla de ChessGoals; es una aproximación.",
      "Estos ejercicios no prometen puntos de Elo. Entrenan lo que suele costar partidas a este nivel; si se nota en tus partidas lo puede enseñar tu propio estudio.",
    ],
    "wb.notesSrc": "Fuentes y filtros",
    "wb.k": { puzzles: "Puzzles", games: "Partidas", tablebase: "Tablebase", engine: "Motor", maia: "Modelo de dificultad", gamesWindowLichessRapid: "Partidas de (rapid de Lichess)", puzzleWindow: "Puzzles de (escala de Lichess)", puzzleQuality: "Calidad de los puzzles",
      acceptTolerance: "Acierto: pierde como mucho", fineThreshold: "También vale, con nota: pierde menos de", lossThreshold: "Pierde: cuesta al menos", bestWinWindow: "Probabilidad de ganar con la mejor", fineShareMax: "Jugadas que valen, como mucho", holdRuleScope: "Dónde se aplican estas tres reglas",
      maiaWindow: "Se espera que la resuelva (Maia-3)", maiaTarget: "De fácil a difícil", quotas: "Variedad", endgameDecisions: "Decisiones por final", endgameAccept: "Respuestas en finales", endgameTechnique: "Finales", strategyGap: "Opciones de estrategia", eloConversion: "Conversión de Elo", deepNodes: "Posiciones que mira el motor en cada comprobación", verifyReplaced: "Cambiadas tras la segunda comprobación" },
    "wb.points": "{v} puntos de probabilidad de ganar",
    "wb.notesBuilt": "Construido",
    "wb.notesOmitted": "Fuera",
    "wb.notesCounts": "Posiciones",
    "wb.notes": "Sobre estos ejercicios",
    "wb.empty": "Este tramo aún no está listo.",
    "wb.loading": "Abriendo el cuaderno…",
    "wb.loadErr": "No se ha podido cargar el cuaderno.",
    "wb.tag.mate": "mate", "wb.tag.fork": "horquilla", "wb.tag.free_piece": "pieza suelta", "wb.tag.back_rank_mate": "mate en la última fila",
    "wb.tag.promotion": "coronación", "wb.tag.material": "ganar material", "wb.tag.threat": "hay una amenaza", "wb.tag.trap": "la jugada natural pierde",
    "wb.tag.nothing": "nada que buscar", "wb.tag.open_file": "torre a columna abierta", "wb.tag.outpost": "pieza a una avanzada", "wb.tag.worst_piece": "mejorar la peor pieza",
    "wb.tag.hold": "aguantar las tablas", "wb.tag.convert": "convertir", "wb.tag.pawn_ending": "final de peones", "wb.tag.rook_ending": "final de torres",
    "wb.tag.minor_ending": "final de piezas menores", "wb.tag.queen_ending": "final de damas", "wb.tag.weak_f7": "el punto débil f7 (f2)",
  });

  Object.assign(I.en, {
    "wb.pick.src": "You play on", "wb.pick.tc": "Pace", "wb.pick.elo": "Your rating",
    "wb.tc.rapid": "Rapid", "wb.tc.blitz": "Blitz", "wb.tc.rapid.s": "10+ min", "wb.tc.blitz.s": "3–5 min",
    "wb.rank": ["Pawn", "Passed pawn", "Knight", "Bishop", "Rook", "Queen", "King"],
    "wb.stamp.all": "Not a scratch", "wb.stamp.good": "Well spotted", "wb.stamp.half": "Half there", "wb.stamp.low": "Ouch",
    "wb.sheet": "Your scoresheet", "wb.sheetGave": "looked",
    "wb.cheer": ["First try.", "Clean.", "Good eye.", "Didn’t even blink."],
  });
  Object.assign(I.es, {
    "wb.pick.src": "Juegas en", "wb.pick.tc": "Ritmo", "wb.pick.elo": "Tu Elo",
    "wb.tc.rapid": "Rapid", "wb.tc.blitz": "Blitz", "wb.tc.rapid.s": "10+ min", "wb.tc.blitz.s": "3–5 min",
    "wb.rank": ["Peón", "Peón pasado", "Caballo", "Alfil", "Torre", "Dama", "Rey"],
    "wb.stamp.all": "Ni un rasguño", "wb.stamp.good": "Bien visto", "wb.stamp.half": "A medias", "wb.stamp.low": "Vaya tela",
    "wb.sheet": "Tu planilla", "wb.sheetGave": "mirada",
    "wb.cheer": ["A la primera.", "Limpio.", "Buen ojo.", "Sin despeinarte."],
  });

  /* ---------- data: index and band files are "loading", "ready" or "error" (wb-data.js) ---------- */
  const SERIES = 10;
  const BASE = "folio/library/";
  const L = WBData.createLoader((url) => fetch(BASE + url, { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }));
  const WB = (F.wb = L.S);
  const rerender = () => { const h = location.hash; return () => { if (location.hash === h) { F._keepScroll = true; F.render(); } }; };
  function state(band) {
    const ix = L.index(rerender());
    if (ix !== "ready") return ix;
    return band ? L.band(band, rerender()) : "ready";
  }
  const bands = () => (WB.index ? WB.index.bands : []);
  const builtBand = (id) => bands().find((b) => b.id === id && b.built);
  /** The band the player chose on this device. None until they choose: we do not know their rating. */
  function currentBand() {
    const saved = F.store.get("wb.band", null);
    if (saved && builtBand(saved)) return saved;
    // with a study we know the rating: its band, through a declared conversion (src/core/workbook-plan.ts); nothing saved until the player picks
    const g = studyBand();
    return g && builtBand(g.id) ? g.id : null;
  }
  const plan = () => (!M.empty && M.D && M.D.workbook) || null;
  const studyBand = () => (plan() && plan().band) || null;
  const fromStudy = (band) => !F.store.get("wb.band", null) && studyBand() && studyBand().id === band;
  /** Own-mistake exercise area for a workbook category (train.js). */
  const OWN = { attack: "tactics", defense: "tactics", mixed: "tactics", endgame: "endgames", opening: "openings", strategy: "strategy" };
  /* The scale the player reads the bands on: where they play and at what pace. The bands never move,
   * only the numbers on them (index.json `scales`, from src/core/workbook-plan.ts bandEdgesOn). */
  const SCALES = ["chesscom_rapid", "chesscom_blitz", "lichess_rapid", "lichess_blitz"];
  function currentScale() {
    const saved = F.store.get("wb.scale", null);
    if (SCALES.includes(saved)) return saved;
    const g = studyBand();
    if (g && SCALES.includes(g.via)) return g.via;
    const last = F.store.get("lastInput", null) || {};
    return (last.src === "lichess" ? "lichess" : "chesscom") + "_" + (last.tc && last.tc.blitz && !last.tc.rapid ? "blitz" : "rapid");
  }
  const bandNo = (id) => bands().findIndex((b) => b.id === id);
  const edges = () => (WB.index && WB.index.scales && WB.index.scales[currentScale()]) || [...bands().map((b) => b.lo), (bands()[bands().length - 1] || {}).hi];
  /** A band as the player reads it: "1200–1450" on their own scale. */
  const range = (id) => { const i = bandNo(id), e = edges(); return i < 0 ? id.replace("-", "–") : `${e[i]}–${e[i + 1]}`; };
  const wordAt = (k, i) => (I[F.state.lang][k] || I.en[k])[i];
  const rankName = (id) => wordAt("wb.rank", Math.max(0, bandNo(id)));
  F.wbBand = currentBand;
  F.wbState = state;
  const order = (file) => file.order || Object.keys(file.categories);
  /** Bands below 1200 (regimes 1 and 2): theme shown before answering, series repeated until mastered (src/core/library.ts). */
  const lowBand = (band) => +String(band).split("-")[1] <= 1200;

  /* ---------- progress: the first attempt is what counts ---------- */
  const key = (it) => "wb." + it.band + "." + it.id;
  const first = (it) => F.store.get(key(it), null); // "right" | "wrong" | "revealed"
  const moveKey = (it) => "wb.mv." + it.band + "." + it.id; // the first move tried (SAN), for the scoresheet
  const setFirst = (it, v, san) => {
    if (first(it)) return;
    F.store.set(key(it), v);
    if (san) F.store.set(moveKey(it), san);
    if (v !== "right") WBData.scheduleMiss(F.store, it.band, it.id, Date.now());
  };
  const missed = (it) => first(it) === "wrong" || first(it) === "revealed";
  const seriesOf = (k) => Math.ceil(k / SERIES);
  const seriesItems = (items, s) => items.slice((s - 1) * SERIES, s * SERIES);
  const dotCls = (it) => ({ right: "solved", wrong: "missed", revealed: "revealed" }[first(it)] || "");
  const nextTodo = (items) => items.find((it) => !first(it)) || items[0];

  /* ---------- chrome without an analysis ---------- */
  function meta(o) {
    const base = { nav: "workbook", ribbon: "workbook", where: t("wb.name"), title: o.title || t("wb.name") };
    if (M.empty) Object.assign(base, { noDock: true, noRibbon: true, noHead: true, standalone: true });
    return Object.assign(base, o);
  }
  const topbar = () => (M.empty ? `<div class="wb-top"><a class="wb-home" href="#/">${F.mark()}Cerno</a><span class="wb-top-r">${F.langSwitch()}${F.themeBtn()}</span></div>` : "");

  function statePage(st, band) {
    if (st === "loading") return meta({ html: `${topbar()}<div class="page wb"><p class="kicker">${t("wb.name")}</p><p class="lede faint">${t("wb.loading")}</p></div>` });
    return meta({
      html: `${topbar()}<div class="page wb"><p class="kicker">${t("wb.name")}</p><h1 class="title">${t("wb.loadErr")}</h1>
        <p class="lede">${t("wb.loadErrHint")}</p><div class="btnrow" style="margin-top:20px"><button type="button" class="btn ghost" data-retry>${t("wb.retry")}</button></div></div>`,
      after(root) { root.querySelector("[data-retry]").addEventListener("click", () => { L.retry(); if (band) L.retry(band); F.render(); }); },
    });
  }

  /* ---------- the picker: where you play, at what pace, and your rating. A rank of seven squares, a piece
   * on each, the chosen one ringed in red pencil ---------- */
  function picker(cur, opts = {}) {
    const all = bands(), e = edges(), [src, tc] = currentScale().split("_");
    const radio = (group, k, on, inner, cls) => `<button type="button" role="radio" aria-checked="${on}" tabindex="${on ? 0 : -1}" data-pick-${group}="${k}" class="${cls}${on ? " on" : ""}">${inner}</button>`;
    const i = bandNo(cur), firstOk = all.findIndex((b) => b.built);
    return `<section class="wbp${opts.compact ? " compact" : ""}" aria-label="${t("wb.pick.elo")}">
      <div class="wbp-src"><span class="wbp-l" id="wbp-src">${t("wb.pick.src")}</span><div class="wbp-srcs" role="radiogroup" aria-labelledby="wbp-src">
        ${[["chesscom", "Chess.com"], ["lichess", "Lichess"]].map(([k, name]) => radio("src", k, src === k, `<span data-ring="${k.length + 2}">${name}${src === k ? F.ringSvg(k.length + 2) : ""}</span>`, "wbp-s")).join("")}</div></div>
      <div class="wbp-tcs" data-on="${tc}" role="radiogroup" aria-label="${t("wb.pick.tc")}">
        ${["rapid", "blitz"].map((k) => radio("tc", k, tc === k, `${F.tcIcon(k)}<span class="wbp-tn"><b>${t("wb.tc." + k)}</b><small>${t(`wb.tc.${k}.s`)}</small></span>`, "wbp-t")).join("")}</div>
      <span class="wbp-l" id="wbp-elo">${t("wb.pick.elo")}</span>
      <div class="wbp-rank${i < 0 ? " none" : ""}" style="--i:${Math.max(0, i)}" role="radiogroup" aria-labelledby="wbp-elo">
        ${all.map((b, j) => {
          const on = b.id === cur;
          return `<button type="button" role="radio" aria-checked="${on}" aria-label="${e[j]}–${e[j + 1]}, ${wordAt("wb.rank", j)}" tabindex="${on || (i < 0 && j === firstOk) ? 0 : -1}" data-pick-band="${b.id}" ${b.built ? "" : `disabled title="${t("wb.soon")}"`} class="${on ? "on" : ""}"><span class="wbp-sq ${j % 2 ? "l" : "d"}">${F.rankPiece(j)}${j === 1 ? `<svg class="pp" viewBox="0 0 10 14" aria-hidden="true"><path d="M5 13V2M1.6 5.2L5 1.6l3.4 3.6"/></svg>` : ""}</span><span class="wbp-n" data-ring="${j + 4}"><span>${e[j]}</span>${on ? F.ringSvg(j + 4) : ""}</span></button>`;
        }).join("")}
      </div>
      ${opts.compact ? "" : `<p class="wbp-me" aria-live="polite">${i < 0 ? `<em>${t("wb.ask")}</em>` : `<b>${wordAt("wb.rank", i)}</b> <span class="num">${range(cur)}</span>`}</p>`}
    </section>`;
  }
  /** The picker already on the page takes the new choice: the marker slides, the ring is drawn on the new
   *  number and only the words that changed are written again. Nothing is rebuilt, so nothing blinks. */
  function retune(box, cur) {
    const next = document.createElement("template");
    next.innerHTML = picker(cur, { compact: box.classList.contains("compact") });
    const twin = (el) => [...next.content.querySelectorAll(".wbp button")][[...box.querySelectorAll("button")].indexOf(el)];
    for (const b of box.querySelectorAll("button")) {
      const n = twin(b), on = n.classList.contains("on"), was = b.classList.contains("on");
      for (const k of ["aria-checked", "aria-label", "tabindex"]) if (n.hasAttribute(k)) b.setAttribute(k, n.getAttribute(k));
      b.classList.toggle("on", on);
      const num = b.querySelector(".wbp-n > span"), to = num && n.querySelector(".wbp-n > span").textContent;
      if (num && num.textContent !== to) { num.textContent = to; F.swapIn(num); }
      const ring = b.querySelector("[data-ring]");
      if (!ring || on === was) continue;
      ring.querySelectorAll("svg").forEach((x) => x.remove());
      if (on) ring.insertAdjacentHTML("beforeend", F.ringSvg(+ring.dataset.ring));
      ring.classList.toggle("draw", on && F.motionOK());
    }
    box.querySelector(".wbp-tcs").dataset.on = next.content.querySelector(".wbp-tcs").dataset.on;
    const rank = box.querySelector(".wbp-rank"), nr = next.content.querySelector(".wbp-rank"), first = rank.classList.contains("none");
    if (first) rank.classList.add("still"); // the first choice has nowhere to slide from
    rank.style.cssText = nr.style.cssText;
    if (first) { void rank.offsetWidth; rank.classList.remove("still"); }
    rank.classList.toggle("none", nr.classList.contains("none"));
    const me = box.querySelector(".wbp-me"), nm = next.content.querySelector(".wbp-me");
    if (me && me.innerHTML !== nm.innerHTML) {
      const old = [...me.children].map((x) => x.textContent);
      me.innerHTML = nm.innerHTML;
      [...me.children].forEach((x, i) => x.textContent !== old[i] && F.swapIn(x));
    }
  }
  /** Clicks and arrow keys on the picker. The page stays as it is until the band's file is in memory; then
   *  `go` runs (the cover opens the workbook) or the front page takes the new band in place. */
  function pickerEvents(root, go) {
    const box = root.querySelector(".wbp");
    if (!box) return;
    const fetchBand = (id) => id && WB.index && builtBand(id) && !WB.bands[id] && L.load(id);
    const scale = (v) => { F.store.set("wb.scale", v); retune(box, currentBand()); go || refresh(root); };
    const choose = {
      src: (k) => scale(k + "_" + currentScale().split("_")[1]),
      tc: (k) => scale(currentScale().split("_")[0] + "_" + k),
      band: (k) => {
        if (!F.store.get("wb.scale", null)) F.store.set("wb.scale", currentScale());
        F.store.set("wb.band", k);
        retune(box, k);
        const page = root.querySelector(".wbh");
        const settled = () => {
          if (!box.isConnected || currentBand() !== k) return; // another choice, or another page, came first
          page && page.classList.remove("wait");
          if (go) return go(k);
          if (WB.bands[k]) { refresh(root); near(k); } else { F._keepScroll = true; F.render(); } // it failed: the error page, with its retry
        };
        if (WB.bands[k]) return settled();
        page && page.classList.add("wait");
        L.load(k).then(settled);
      },
    };
    // the files one step away are fetched ahead, and any other as soon as it is pointed at
    const near = (id) => { const i = bandNo(id); [i - 1, i + 1].forEach((j) => bands()[j] && fetchBand(bands()[j].id)); };
    if (!go) setTimeout(() => box.isConnected && near(currentBand() || PREVIEW), 600);
    box.querySelectorAll("[data-pick-band]").forEach((b) => ["pointerenter", "focus"].forEach((ev) => b.addEventListener(ev, () => fetchBand(b.dataset.pickBand))));
    for (const group of Object.keys(choose)) {
      const attr = `data-pick-${group}`, bs = [...root.querySelectorAll(`.wbp [${attr}]:not([disabled])`)];
      bs.forEach((b, i) => {
        b.addEventListener("click", () => choose[group](b.getAttribute(attr)));
        b.addEventListener("keydown", (e) => {
          const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
          const nb = step && bs[i + step];
          if (nb) { e.preventDefault(); nb.focus(); }
        });
      });
    }
  }
  F.wbPicker = picker;
  F.wbPickerEvents = pickerEvents;

  /* ---------- the workbook's front page ---------- */
  const PREVIEW = "1200-1400"; // what the page shows before a band is chosen
  F.route(/^\/workbook$/, () => {
    const ix = state(null);
    if (ix !== "ready") return statePage(ix, null);
    const mine = currentBand(), band = mine || PREVIEW;
    const st = state(band);
    return st === "ready" ? frontPage() : statePage(st, band);
  });
  function frontPage() {
    const mine = currentBand(), band = mine || PREVIEW;
    const file = WB.bands[band];
    const P = mine ? plan() : null;
    const has = (c) => (file.categories[c] || []).length;
    const picks = P ? P.picks.filter((p) => has(p.category)) : [];
    const cats = [...picks.map((p) => p.category), ...order(file).filter((c) => !picks.some((p) => p.category === c))].filter(has);
    const doneIn = (c) => file.categories[c].filter(first).length;
    const upCat = cats.find((c) => doneIn(c) < has(c)) || cats[0];
    const up = nextTodo(file.categories[upCat]);
    const urlOf = (it) => `#/workbook/${band}/${it.category}/${it.k}`;
    const started = cats.some(doneIn);

    const orient = up.fen.split(" ")[1] === "w" ? "white" : "black";
    // the scene and its button go to the exercise; the note beside it, to the history of the automaton
    const hero = `<div class="wbh-stage" data-scene><a class="wbh-up" href="${urlOf(up)}" tabindex="-1" aria-hidden="true"><span class="wbh-sc">
        ${F.diagram({ p: { fen: up.fen, orientation: orient, turn: up.fen.split(" ")[1], key: up.id }, caption: false, number: false, draw: false, pencil: {}, aria: prompt(up) })}</span></a>
        <p class="wbh-tag"><svg viewBox="0 0 44 40" aria-hidden="true"><path pathLength="1" d="M2 5C14 4 30 12 40 34M29.5 30.5L40.4 35L42 23.5"/></svg><b>${t("wb.turk")}</b> <span>${t("wb.turk.s")}</span> <a class="link" href="${t("wb.turk.url")}" target="_blank" rel="noopener">${t("wb.turk.a")} ↗</a></p></div>
      <div class="wbh-cap"><a class="btn primary" href="${urlOf(up)}" aria-label="${t(!mine ? "wb.tryThis" : started ? "wb.continue" : "wb.start")}. ${t("wb.cat." + upCat)}. ${prompt(up)}">${t(!mine ? "wb.tryThis" : started ? "wb.continue" : "wb.start")} <span class="arr">→</span></a></div>`;

    const row = (c) => {
      const items = file.categories[c];
      const pk = picks.find((p) => p.category === c), pi = picks.indexOf(pk);
      const done = doneIn(c), right = items.filter((it) => first(it) === "right").length;
      const nxt = nextTodo(items);
      const label = !done ? t("wb.start") : done === items.length ? t("wb.again") : t("wb.continue");
      const here = pk ? t(pi === 0 ? "wb.here" : "wb.then") : !P && !started && c === cats[0] ? t("wb.here") : "";
      const series = Array.from({ length: Math.ceil(items.length / SERIES) }, (_, i) => {
        const s = i + 1, xs = seriesItems(items, s), full = xs.every(first), ok = xs.filter((x) => first(x) === "right").length;
        return `<div class="wb-s"><span class="dots">${xs.map((it) => `<a href="${urlOf(it)}" class="${dotCls(it)}" aria-label="${t("wb.series", { k: s })} · ${it.k}"></a>`).join("")}</span>${full ? `<a class="wb-seal" href="#/workbook/${band}/${c}/done/${s}" title="${t("wb.stamp." + F.stampWord(ok, xs.length))}" aria-label="${ok}/${xs.length}">${ok}</a>` : ""}${lowBand(band) && masteredSeries(band, c, items, s) ? `<span class="wb-mast small">${t("wb.mastered")}</span>` : ""}</div>`;
      }).join("");
      return `<li class="wb-cat${c === upCat ? " up" : ""}" data-cat="${c}">
        <a class="wb-cat-v" href="${urlOf(nxt)}" tabindex="-1" aria-hidden="true">${F.vignette(c)}</a>
        <div class="wb-cat-b">
          <h2 class="wb-cat-n"><a href="${urlOf(nxt)}">${t("wb.cat." + c)}</a>${here ? ` <span class="wb-here">${here}</span>` : ""}</h2>
          ${pk ? recLine(pk) : ""}
          <p class="wb-one">${oneLine(c, items)}</p>
          ${ownLink(c)}
        </div>
        <div class="wb-cat-p">
          <div class="wb-series">${series}</div>
          <div class="wb-cat-f"><a class="btn sm ${c === upCat ? "primary" : "ghost"}" href="${urlOf(nxt)}">${label} <span class="arr">→</span></a>${done ? `<span class="small muted num">${right}/${done} ${t("wb.firstTry")}</span>` : ""}</div>
        </div>
      </li>`;
    };
    const now = Date.now();
    const due = WBData.due(F.store, file, now), waiting = WBData.pending(F.store, file) - due.length;
    const review = due.length
      ? `<div class="wb-review"><p><span class="sc">${t("wb.review")}</span> ${t("wb.reviewDue", { n: due.length })}</p><button type="button" class="btn sm primary" data-review>${t("wb.reviewGo")} <span class="arr">→</span></button></div>`
      : waiting > 0 ? `<p class="small muted wb-review-later">${t("wb.reviewLater", { n: waiting, d: WBData.REVIEW_DAYS })}</p>` : "";
    const html = `${topbar()}<div class="wb wbh">
      <div class="wbh-top"><div class="wbh-l">
        <h1 class="title">${t("wb.title")}</h1>
        ${picker(mine)}
        ${mine ? bandNote(band) : ""}
      </div><div class="wbh-r">${hero}</div></div>
      ${mine ? review : ""}
      ${P && !picks.length ? `<p class="small muted wb-order">${t("wb.plan.none")}</p>` : ""}
      <ol class="wb-cats">${cats.map(row).join("")}</ol>
      ${P ? skipBlock(P, picks) : ""}
    </div>`;
    const wire = (root) => {
      // the pieces of the next position, afloat; the printed diagram stays where there is no WebGL
      const sc = root.querySelector(".wbh-sc");
      if (F.scene && F.scene.mount(sc, { fen: up.fen, orientation: orient })) sc.classList.add("on");
      const rb = root.querySelector("[data-review]");
      rb && rb.addEventListener("click", () => { F.store.set("wb.revSnap." + band, due.map((x) => x.id)); location.hash = `#/workbook/${band}/review/1`; });
    };
    return meta({ html, title: t("wb.title"), wire, after(root) { pickerEvents(root); wire(root); } });
  }
  /** The front page on another band, in place: the picker, the scene's canvas and the drawings stay; the
   *  words and series that changed are written in, and the pieces drift to the new position. */
  function refresh(root) {
    const page = root.querySelector(".wbh");
    if (!page) return;
    F._after = [];
    const r = frontPage(), tpl = document.createElement("template");
    tpl.innerHTML = r.html;
    const next = tpl.content.querySelector(".wbh");
    const look = (el) => el.innerHTML.replace(/ href="[^"]*"/g, "");
    /** Put `n` where `o` was; it is animated only if it looks different (the links always change). */
    const put = (o, n, part) => {
      const a = part ? o.querySelector(part) : o, was = a && look(a);
      o.replaceWith(n);
      const b = part ? n.querySelector(part) : n;
      if (b && look(b) !== was) F.swapIn(b);
    };
    const [o, n] = [page, next].map((x) => x.querySelector(".wbh-up"));
    o.setAttribute("href", n.getAttribute("href"));
    const [cap, newCap] = [page, next].map((x) => x.querySelector(".wbh-cap"));
    if (cap.textContent === newCap.textContent) cap.replaceChildren(...newCap.children); else put(cap, newCap);
    const sc = o.querySelector(".wbh-sc"), flat = !sc.classList.contains("on") && look(sc.querySelector(".dia") || sc);
    [...sc.children].forEach((x) => x.tagName !== "CANVAS" && x.remove());
    sc.append(...n.querySelector(".wbh-sc").children);
    // the note under the picker
    page.querySelectorAll(".wbh-l > .wb-how").forEach((x) => x.remove());
    page.querySelector(".wbh-l").append(...next.querySelectorAll(".wbh-l > .wb-how"));
    // the categories: a row that is still there keeps its drawing
    const list = page.querySelector(".wb-cats"), have = [...list.children];
    const rows = [...next.querySelectorAll(".wb-cat")].map((li) => {
      const was = have.find((x) => x.dataset.cat === li.dataset.cat && x.classList.contains("up") === li.classList.contains("up"));
      if (!was) { F.swapIn(li); return li; }
      was.querySelector(".wb-cat-v").setAttribute("href", li.querySelector(".wb-cat-v").getAttribute("href"));
      put(was.querySelector(".wb-cat-b"), li.querySelector(".wb-cat-b"), ".wb-one");
      put(was.querySelector(".wb-cat-p"), li.querySelector(".wb-cat-p"));
      return was;
    });
    if (rows.length !== have.length || rows.some((x, i) => x !== have[i])) list.replaceChildren(...rows);
    // what may stand between the two, and after
    const top = page.querySelector(".wbh-top"), olds = [...page.children].filter((x) => x !== top && x !== list);
    olds.forEach((x) => x.remove());
    let before = true;
    for (const x of [...next.children]) {
      if (x.classList.contains("wbh-top")) continue;
      if (x.classList.contains("wb-cats")) { before = false; continue; }
      before ? list.before(x) : page.append(x);
    }
    F.mountAll(sc);
    F.flushAfter();
    r.wire(root);
    if (!sc.classList.contains("on") && flat !== look(sc.querySelector(".dia") || sc)) F.swapIn(sc);
  }

  /** A category's one line, from the band's own items (WBData.describe): move counts, frequent themes, sources. */
  function oneLine(c, items) {
    const d = WBData.describe(c, items), p = { ...d.p };
    const list = (xs) => (xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " " + t("wb.or") + " " + xs[xs.length - 1]);
    if (p.themes) p.themes = p.themes.map((x) => t("wb.tag." + x)).filter((x) => !x.startsWith("wb.tag.")).join(", ");
    if (p.kinds) { const k = list(p.kinds.map((x) => t("wb.mixed." + x))); p.kinds = k.charAt(0).toUpperCase() + k.slice(1); }
    return t("wb.one." + d.key, p);
  }
  /** Why the band, when the study chose it: the conversion and its spread; folded. */
  function bandNote(band) {
    const g = studyBand(), out = [];
    if (g && fromStudy(band)) {
      const tc = g.from.timeClass === "rapid" ? "rapid" : "blitz";
      out.push(t("wb.fromStudy", { from: t("wb.rating." + g.from.source, { tc, v: g.from.value }), via: t("wb.via." + g.via, { v: g.value, sp: g.spread }) }));
    }
    return out.length ? `<details class="wb-how wb-from"><summary>${t("wb.whyBand")}</summary><p class="small muted">${out.join(" ")}</p></details>` : "";
  }
  const findingOf = (id) => id && (M.D.findings || []).find((f) => f.id === id);
  const whatOf = (s) => { const f = findingOf(s.findingId); return f ? F.findingTitle(f) : s.classId ? t("wb.cls." + s.classId) : ""; };
  /** A recommended category's row: the basis, one line of evidence and its positions; the other numbers folded. */
  function recLine(p) {
    const short = p.gap !== undefined ? t("wb.plan.shortGap", { gap: Math.abs(Math.round(p.gap)) }) : t("wb.plan.short", { n: p.occurrences, g: p.games, N: p.gamesAnalysed });
    const pos = (p.positions || []).map((e, i) => `<a class="link num" href="#/game/${encodeURIComponent(e.gameId)}/${+e.ply}">${i + 1}</a>`).join(" ");
    const nums = [whatOf(p) + "."];
    if (p.basis) nums.push(t("wb.basis." + p.basis) + ".");
    nums.push(p.gap !== undefined
      ? t("wb.plan.gap", { gap: Math.abs(Math.round(p.gap)), lo: Math.round(-p.ci95[1]), hi: Math.round(-p.ci95[0]), grade: p.grade, d: p.detectableGap && Math.round(p.detectableGap) })
      : t("wb.plan.count", { n: p.occurrences, g: p.games, N: p.gamesAnalysed, w: (+p.impact).toLocaleString(F.state.lang) }));
    if (p.basis === "level_typical" && p.level && p.level.inScope) nums.push(t("wb.plan.level", { b: p.level.belowLevel, s: p.level.inScope }));
    nums.push(t("wb.plan.src"));
    return `<p class="wb-rec small">${p.basis ? `<em class="wb-basis">${t("wb.basisShort." + p.basis)}</em> · ` : ""}${short}${pos ? ` · <span class="muted">${t("wb.plan.pos")}</span> ${pos}` : ""}</p>
          <details class="wb-how"><summary>${t("wb.plan.nums")}</summary><p>${nums.join(" ")}</p></details>`;
  }
  /** What the study could not support (no spread, level-typical only, opening outside the band), folded under one line. */
  function skipBlock(P, picks) {
    const seen = new Set();
    const rows = (P.skipped || [])
      .filter((s) => s.reason === "repertoire" || s.reason === "not_personal" || (s.reason === "no_spread" && (s.classId === "phase:endgame" || s.classId === "demand:forcing")))
      .map((s) => {
        const w = whatOf(s);
        if (!w || seen.has(s.reason + w)) return "";
        seen.add(s.reason + w);
        return `<li>${t("wb.skip." + s.reason, { what: w, rank: s.rank, gap: s.gap !== undefined && Math.abs(Math.round(s.gap)), grade: s.grade })}</li>`;
      }).filter(Boolean);
    return rows.length ? `<details class="wb-how wb-skip"><summary>${t("wb.plan.skipH", { n: rows.length })}</summary><ul class="small muted">${rows.join("")}</ul></details>` : "";
  }
  function ownLink(c) {
    if (M.empty || !M.exSets) return "";
    const area = OWN[c], list = M.exSets[area] || [];
    return list.length ? `<a class="more small wb-own" href="#/exercises/${area}/1">${t("wb.ownEx", { n: list.length })}</a>` : "";
  }

  /* ---------- notes table: the file's keys and values in the reader's language (values are data: only their wording changes) ---------- */
  const keyName = (k) => (I[F.state.lang]["wb.k"] || {})[k] || I.en["wb.k"][k] || k;
  const VALUE_ES = [
    ["plays>=", "veces jugado≥"], ["popularity>=", "popularidad≥"], ["minus gr-g flagged", "sin los marcados por gr-g"],
    ["main motif <=", "un mismo motivo ≤"], ["(attack)", "(ataque)"], ["each colour <=", "cada color ≤"], ["one position per game", "una posición por partida"], ["each puzzle in the band nearest its rating", "cada puzzle en el tramo más cercano a su dificultad"],
    ["up to ", "hasta "], ["no accepted move takes a loose piece", "ninguna respuesta come una pieza suelta"], [/at most (\d+) moves and (\d+)% of the legal moves keep the verdict/, "mantienen el veredicto $1 jugadas y el $2 % de las legales, como mucho"],
    [/(\d+)% of the legal moves/, "$1 % de las legales"],
    [/alternatives (\d+)-(\d+) worse; answer not a capture, check or forced retreat; nothing lost by passing/, "las otras, de $1 a $2 puntos peores; la buena no es captura, jaque ni retirada forzada; pasar no pierde nada"],
    [/bestWinWindow and fineThreshold: .*/, "defensa, apertura segura y sin pista; el tope de jugadas que valen no cuenta donde no hay nada que encontrar"],
    ["choice ", "opciones "], [/Chess\.com rapid below (\d+) has no data.*/, "por debajo de $1 en rapid de Chess.com la tabla de ChessGoals no tiene datos: la escala de Lichess está extrapolada"],
    [/ native, (\d+) nodes \(other moves (\d+)\); answers re-checked with the repo's (Stockfish \d+ WASM) \(verify\.ts\); verify\.ts: (\d+)\/(\d+) agree at (\d+) nodes/, " nativo, $1 nodos (las demás jugadas, $2). Segunda comprobación con el motor de la app ($3, $6 nodos): $4 de $5 coinciden"],
    [" at Lichess ", " a nivel Lichess "], ["7 pieces", "7 piezas"], [/(\d)%/g, "$1 %"], [/only (\d+) positions passed \(minimum (\d+)\)/, "solo pasaron $1 posiciones (mínimo $2)"],
  ];
  const VALUE_EN = [
    [/bestWinWindow and fineThreshold: .*/, "defence, safe opening and no clue; the cap on right moves does not count where there is nothing to find"],
    [/ native, (\d+) nodes \(other moves (\d+)\); answers re-checked with the repo's (Stockfish \d+ WASM) \(verify\.ts\); verify\.ts: (\d+)\/(\d+) agree at (\d+) nodes/, " native, $1 nodes (other moves, $2). Second check with the app’s engine ($3, $6 nodes): $4 of $5 agree"],
  ];
  function keyValue(k, v) {
    if (["acceptTolerance", "fineThreshold", "lossThreshold"].includes(k)) return t("wb.points", { v });
    if (k === "bestWinWindow") return String(v).replace("-", "–") + (es() ? " %" : "%");
    if (k === "maiaWindow") return String(v).split("-").map((x) => Math.round(+x * 100)).join("–") + (es() ? " %" : "%");
    if (k === "puzzles" || k === "games") return es() ? String(v).replace("(first ", "(primeros ").replace("strategy, first ", "estrategia, primeros ") : String(v); // file names and dates stay as they are
    if (k === "maiaTarget") v = String(v).replace(/\d+(\.\d+)/g, (x) => Math.round(+x * 100) + "%");
    const big = (x) => x.replace(/\b\d{5,}\b/g, (n) => (+n).toLocaleString(F.state.lang));
    let x = String(v);
    for (const [a, b] of es() ? VALUE_ES : VALUE_EN) x = x.replace(a, b);
    return big(x).replace(/<=/g, "≤").replace(/>=/g, "≥").replace(/->/g, " → ").replace(/(\d)-(\d)(?!\d*-)/g, "$1–$2");
  }

  /* ---------- notes: where the positions come from (short; the method lives in REPORT.md) ---------- */
  F.route(/^\/workbook\/notes$/, () => {
    const ix = state(null);
    if (ix !== "ready") return statePage(ix, null);
    const nb = currentBand() || (bands().find((b) => b.built) || {}).id;
    const st = state(nb);
    if (st !== "ready") return statePage(st, nb);
    const file = WB.bands[nb];
    const body = I[F.state.lang]["wb.notesBody"] || I.en["wb.notesBody"];
    const src = file.sources || {}, f = file.filters || {};
    const row = (k, v) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`;
    const counts = Object.entries(file.categories).map(([c, xs]) => `${t("wb.cat." + c)} ${xs.length}`).join(" · ");
    const omitted = Object.entries(file.omitted || {}).map(([c, why]) => `${t("wb.cat." + c)}: ${keyValue(c, why)}`).join(" · ");
    const html = `${topbar()}<div class="page wb"><p class="kicker">${t("wb.name")} · ${rankName(file.band)}</p><h1 class="title">${t("wb.notes")}</h1>
      <div class="prose wb-notes">${body.map((x) => `<p>${x}</p>`).join("")}</div>
      <p class="kicker wb-notes-h">${t("wb.notesSrc")}</p>
      <table class="wb-src small"><tbody>
        ${row(t("wb.notesCounts"), counts)}
        ${omitted ? row(t("wb.notesOmitted"), omitted) : ""}
        ${Object.entries(f).filter(([k]) => k !== "strategyGap" || file.categories.strategy).map(([k, v]) => row(keyName(k), keyValue(k, v))).join("")}
        ${Object.entries(src).map(([k, v]) => row(keyName(k), keyValue(k, v))).join("")}
        ${row(t("wb.notesBuilt"), file.built)}
      </tbody></table>
      <a class="more" href="#/workbook">${t("wb.back")}</a></div>`;
    return meta({ html, title: t("wb.notes") });
  });

  /* ---------- the trainer ---------- */
  const CATS = "(attack|defense|endgame|mixed|strategy|opening)";
  const ready = (band) => { const st = state(band); return st === "ready" ? null : statePage(st, band); };
  const emptyPage = () => meta({ html: `${topbar()}<div class="page wb"><h1 class="title">${t("wb.empty")}</h1><a class="more" href="#/workbook">${t("wb.back")}</a></div>` });
  // a category, in series of ten
  F.route(new RegExp(`^/workbook/([\\d-]+)/${CATS}/(\\d+)$`), (band, cat, kStr) => {
    const w = ready(band); if (w) return w;
    const items = WB.bands[band].categories[cat] || [];
    if (!items.length) return emptyPage();
    const k = Math.max(1, +kStr);
    if (k > items.length) return doneCard(band, cat, items, seriesOf(items.length));
    const it = items[k - 1], s = seriesOf(k), base = `#/workbook/${band}/${cat}/`;
    return trainer({
      band, cat, mode: "first", s, list: seriesItems(items, s), i: ((k - 1) % SERIES) + 1, title: t("wb.series", { k: s }),
      href: (i) => base + ((s - 1) * SERIES + i), doneHref: `${base}done/${s}`,
    }, it);
  });
  F.route(new RegExp(`^/workbook/([\\d-]+)/${CATS}/done/(\\d+)$`), (band, cat, s) => {
    const w = ready(band); if (w) return w;
    return doneCard(band, cat, WB.bands[band].categories[cat] || [], +s);
  });
  // the missed positions of one series, again (practice: the first attempt stays as it was)
  F.route(new RegExp(`^/workbook/([\\d-]+)/${CATS}/again/(\\d+)/(\\d+)$`), (band, cat, sStr, iStr) => {
    const w = ready(band); if (w) return w;
    const s = +sStr, list = seriesItems(WB.bands[band].categories[cat] || [], s).filter(missed);
    const i = Math.max(1, +iStr);
    if (!list.length || i > list.length) { location.replace(`#/workbook/${band}/${cat}/done/${s}`); return emptyPage(); }
    const base = `#/workbook/${band}/${cat}/again/${s}/`;
    return trainer({ band, cat, mode: "practice", list, i, title: t("wb.againTitle", { k: s }), href: (j) => base + j, doneHref: `#/workbook/${band}/${cat}/done/${s}` }, list[i - 1]);
  });
  // bands below 1200: the whole series again, until it is mastered (the first attempt stays as it was)
  F.route(new RegExp(`^/workbook/([\\d-]+)/${CATS}/pass/(\\d+)/(\\d+)$`), (band, cat, sStr, iStr) => {
    const w = ready(band); if (w) return w;
    const s = +sStr, list = seriesItems(WB.bands[band].categories[cat] || [], s);
    const i = Math.max(1, +iStr);
    if (!list.length || i > list.length) { location.replace(`#/workbook/${band}/${cat}/done/${s}`); return emptyPage(); }
    const base = `#/workbook/${band}/${cat}/pass/${s}/`;
    return trainer({ band, cat, mode: "pass", s, list, i, title: t("wb.passTitle", { k: s }), href: (j) => base + j, doneHref: `#/workbook/${band}/${cat}/done/${s}` }, list[i - 1]);
  });
  // spaced review: the positions that are due, taken when the review started
  F.route(new RegExp(`^/workbook/([\\d-]+)/review/(\\d+)$`), (band, iStr) => {
    const w = ready(band); if (w) return w;
    const file = WB.bands[band];
    const all = Object.values(file.categories).flat();
    let ids = F.store.get("wb.revSnap." + band, null);
    if (!ids) { ids = WBData.due(F.store, file, Date.now()).map((x) => x.id); F.store.set("wb.revSnap." + band, ids); }
    const list = ids.map((id) => all.find((x) => x.id === id)).filter(Boolean);
    const i = Math.max(1, +iStr);
    if (!list.length || i > list.length) { F.store.set("wb.revSnap." + band, null); location.replace("#/workbook"); return emptyPage(); }
    return trainer({ band, cat: list[i - 1].category, mode: "review", list, i, title: t("wb.review"), href: (j) => `#/workbook/${band}/review/${j}`, doneHref: "#/workbook" }, list[i - 1]);
  });

  const toPlay = (fen) => t("toPlay." + fen.split(" ")[1]);
  const plyOf = (fen) => { const p = fen.split(" "); return (+p[5] - 1) * 2 + (p[1] === "w" ? 1 : 2); };
  /** The position after a move with castling and en passant rights kept (chess.js); the board's applyUci drops them, which breaks the SAN of a later castle. */
  const nextFen = (f, u) => {
    const c = F.chess(f);
    try { if (c && c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || "q" })) return c.fen(); } catch (e) { /* illegal: fall back */ }
    return CernoBoard.applyUci(f, u);
  };
  const sanLine = (fen, ucis) => { const out = []; let f = fen; for (const u of ucis) { const s = F.uciSan(f, u); if (!s) break; out.push(s); f = nextFen(f, u); } return out; };
  const prompt = (it) => {
    const tp = toPlay(it.fen);
    if (it.mateIn) return t("wb.prompt.endgame.mate", { toPlay: tp });
    if (it.category === "endgame") return t("wb.prompt.endgame." + (it.verdict === "draw" ? "draw" : "win"), { toPlay: tp });
    return t("wb.prompt." + it.category, { toPlay: tp });
  };
  const LETTERS = ["A", "B", "C", "D"];

  function trainer(ctx, it) {
    const { band, cat, list } = ctx;
    // only the first pass shows a position as already answered; practice and review start clean
    const st = ctx.mode === "first" ? first(it) : null;
    const nextHref = ctx.i >= list.length ? ctx.doneHref : ctx.href(ctx.i + 1);
    const t0 = Date.now();
    const timed = lowBand(band) && (ctx.mode === "pass" || (ctx.mode === "first" && !first(it)));
    let tried = ""; // the first move tried, in SAN
    const record = (v) => {
      if (timed && !recorded) WBData.passRecord(F.store, band, cat, ctx.s, it.id, v === "right", (Date.now() - t0) / 1000);
      if (ctx.mode === "first") { setFirst(it, v, tried); refreshSheet(it); }
      else if (ctx.mode === "review" && !recorded) WBData.reviewResult(F.store, band, it.id, v === "right", Date.now());
      recorded = true;
    };
    let recorded = false;
    const orient = it.fen.split(" ")[1] === "w" ? "white" : "black";
    const p = { fen: it.fen, orientation: orient, turn: it.fen.split(" ")[1], key: it.id };
    const dia = F.diagram({ p, caption: false, number: false, draw: false, pencil: {}, aria: t("exercise") + " " + ctx.i });
    const choice = it.format === "choice";
    const html = `${topbar()}<div class="spread wb-tr${ctx.mode === "first" ? " has-sheet" : ""}"><div class="row"><div class="v">
      <div class="ex-head"><div><p class="kicker"><a class="wb-crumb" href="#/workbook">${t("wb.name")}</a><span class="wb-crumb-b"> · ${rankName(band)} ${range(band)}</span> · ${t("wb.cat." + cat)}</p><p class="ex-no">${ctx.title}</p></div><p class="small muted num" style="text-align:right">${ctx.i} / ${list.length}</p></div>
      <p class="prose" style="margin-top:10px"><span class="sc">${prompt(it)}</span></p>
      ${lowBand(band) && cat !== "mixed" ? themeLine(it) : ""}
      <div class="ex-board" style="margin-top:16px">${dia}</div>
      ${choice ? `<div class="wb-opts" role="group" aria-label="A, B, C">${it.options.map((o, i) => `<button type="button" class="btn ghost" data-opt="${i}"><b>${LETTERS[i]}</b> ${F.san(F.uciSan(it.fen, o))}</button>`).join("")}</div>` : ""}
      <p class="ex-msg" aria-live="polite"><span class="faint">${t("wb.yourTurn")}</span></p>
      <div class="ex-btns">
        <button type="button" class="btn holdbtn" data-reveal><span class="fill"></span>${t("wb.reveal")}</button>
        <a class="btn ghost" data-next href="${nextHref}">${t("wb.next")} <span class="arr">→</span></a>
      </div>
      <div class="dots grid" style="--cols:${list.length}" aria-label="${esc(ctx.title)}">${list.map((x, j) => `<a href="${ctx.href(j + 1)}" class="${ctx.mode === "first" ? dotCls(x) : ""} ${x === it ? "cur" : ""}" aria-label="${j + 1}">${j + 1}</a>`).join("")}</div>
    </div><div class="r wb-side">
      ${ctx.mode === "first" ? sheet(ctx, it) : ""}
      <div data-ctx class="wb-ctx">${WBData.hidesSource(it, lowBand(band)) && !(st && st !== "wrong") ? "" : sourceNote(it)}</div>
      <section class="back-sol" aria-label="${t("wb.solution")}">
        <p class="kicker">${t("wb.solution")}</p>
        <div class="sol" aria-hidden="true">${F.solution.blank}</div>
      </section>
    </div></div></div>`;
    return meta({
      html, title: `${t("wb.cat." + cat)} · ${it.k}`,
      after(root) {
        const b = F.boards[0];
        const msg = root.querySelector(".ex-msg"), sol = root.querySelector(".sol");
        const nextA = root.querySelector("[data-next]");
        let playing = null; // the line that plays on by itself after a right answer
        let done = false, step = 0, fen = it.fen, tries = 0;
        const say = (cls, h) => { msg.className = "ex-msg " + cls; msg.innerHTML = h; F.swapIn(msg); };
        // the solution is written only once the position is answered or given up: before that
        // its figures (how many moves hold, each option's win %) would give the answer away
        const texts = L.why(band, F.state.lang);
        const showSol = async (still) => {
          // the words are on their way since the page opened: wait a moment for them, never for long
          const why = (WB.why[band + "." + F.state.lang] || (await Promise.race([texts, sleep(1500)])) || {})[it.id];
          if (!root.isConnected) return;
          root.querySelector(".wb-tr").classList.add("solved"); // on a phone the board now stays in view
          F.solution.write(sol, why ? whyText(it, why) : solutionText(it), still);
          const cx = root.querySelector("[data-ctx]");
          if (cx && !cx.innerHTML) cx.innerHTML = sourceNote(it);
        };
        const optArrows = (draw) => {
          if (!choice) return;
          b.pencil({ seed: it.id, ink: it.options.map((o) => ({ from: o.slice(0, 2), to: o.slice(2, 4), dashed: true })), labels: it.options.map((o, i) => ({ sq: o.slice(2, 4), text: LETTERS[i] })) }, { draw });
        };
        optArrows(!F.reduced());
        // a move of the explanation, or of what goes wrong: on the board
        const mark = (i) => sol.querySelectorAll("[data-ply]").forEach((x) => x.classList.toggle("cur", +x.dataset.ply === i));
        sol.addEventListener("click", (e) => {
          const go = e.target.closest("[data-ply]"), no = e.target.closest("[data-why]");
          if (!go && !no) return;
          b.stopLine(); b.input(null); b.pencil({}, {});
          if (no) { mark(-1); b.playLine(it.fen, no.dataset.why.split(" "), { stepMs: F.reduced() ? 1100 : 950, startDelay: F.reduced() ? 0 : 350 }); return; }
          const i = +go.dataset.ply, line = mainLine(it), before = line.slice(0, i).reduce(CernoBoard.applyUci, it.fen);
          playing = null; mark(i);
          b.playLine(before, [line[i]], { stepMs: 0, startDelay: F.reduced() ? 0 : 260 });
        });
        // the game's move and its refutation, from the solution
        sol.addEventListener("click", (e) => {
          if (!e.target.closest("[data-ref-game]") || !it.played) return;
          b.input(null); b.pencil({}, {});
          b.playLine(it.fen, [it.played, ...(it.refutation || []).slice(0, 5)], { stepMs: F.reduced() ? 900 : 760, startDelay: 0 });
        });
        const finish = async (ok, uci) => {
          done = true; b.input(null);
          record(ok ? "right" : "revealed");
          nextA.classList.replace("ghost", "primary");
          setTimeout(showSol, 450);
          root.querySelectorAll("[data-opt]").forEach((x) => (x.disabled = true));
          // play on: the rest of the line, or the line that shows the point
          const known = ((await Promise.race([texts, sleep(1500)])) || {})[it.id];
          const rest = it.format === "line" ? [] : (it.show || []).slice(uci && uci === (it.show || [])[0] ? 1 : 0, known ? known.moves.length : 6);
          if (rest.length && uci === (it.show || [])[0]) {
            const me = (playing = {});
            for (const [j, u] of rest.entries()) { await sleep(F.reduced() ? 900 : 720); if (!root.isConnected || playing !== me) return; mark(j + 1); fen = CernoBoard.applyUci(fen, u); b.setFen(fen, { uci: u }); b.highlight({ [u.slice(0, 2)]: "last", [u.slice(2, 4)]: "last" }); }
          }
        };
        // an elementary mate: a slower win is neither right nor a miss; back to the position to try again
        const slower = async (uci) => {
          b._input && (b._input.disabled = true);
          say("", t(it.mateIn ? "wb.slowMate" : "wb.slowWin", { move: F.san(F.uciSan(fen, uci)) }));
          await sleep(900);
          if (!root.isConnected || done) return;
          b.setFen(fen); b.highlight({});
          b._input && (b._input.disabled = false);
        };
        const wrong = async (uci, v) => {
          tries++;
          if (tries === 1) record("wrong");
          const san = F.uciSan(fen, uci), mv = F.san(san, { cls: "bad" });
          b._input && (b._input.disabled = true);
          b.pencil({ seed: uci + tries, rings: [uci.slice(2, 4)], glyph: { sq: uci.slice(2, 4), text: "?" } }, { draw: !F.reduced() });
          // say only what was computed for this move: near, loses (with its line), or just "not that one"
          let h, refLine = null;
          if (v === "near") h = t("wb.near", { move: mv });
          else if (v === "loses" && it.tree) h = t(isStalemate(fen, uci) ? "wb.stalemate" : it.mateIn ? "wb.spoils" : "wb.losesTb", { move: mv });
          else if (v === "loses") {
            const ref = (it.refute || {})[uci] || (it.refute || {})[uci.slice(0, 4)];
            const after = nextFen(fen, uci);
            h = ref && ref.length ? t("wb.losesLine", { move: mv, line: F.line(plyOf(fen) + 1, sanLine(after, ref), 5) }) : t("wb.loses", { move: mv });
            if (ref && ref.length) refLine = [uci, ...ref.slice(0, 5)];
          } else h = t("wb.wrong", { move: mv });
          say("no", `<span class="mk">✗</span>${h}${refLine ? ` <button type="button" class="linkbtn" data-ref>${t("wb.showRef")} ▸</button>` : ""}`);
          const rb = refLine && msg.querySelector("[data-ref]");
          // the refutation on the board, then back to the position to try again
          rb && rb.addEventListener("click", async () => {
            const at = fen;
            b._input && (b._input.disabled = true); b.pencil({}, {}); optArrows(false);
            const ok = await b.playLine(at, refLine, { stepMs: F.reduced() ? 900 : 760, startDelay: 0 });
            if (!ok || !root.isConnected) return;
            await sleep(900);
            if (!root.isConnected || fen !== at) return;
            b.setFen(at); b.highlight({}); if (!done) { optArrows(false); b._input && (b._input.disabled = false); }
          });
          await sleep(v === "loses" && !it.tree ? 1600 : 900);
          if (!root.isConnected || done) return;
          if (F.motionOK()) b.setFen(fen, { uci: uci.slice(2, 4) + uci.slice(0, 2) }); else b.setFen(fen);
          b.pencil({}, {}); optArrows(false); b.highlight({});
          b._input && (b._input.disabled = false);
        };
        const isMate = (f, u) => { const c = F.chess(CernoBoard.applyUci(f, u)); return !!(c && (c.in_checkmate ? c.in_checkmate() : c.isCheckmate && c.isCheckmate())); };
        const isStalemate = (f, u) => { const c = F.chess(CernoBoard.applyUci(f, u)); return !!(c && (c.in_stalemate ? c.in_stalemate() : c.isStalemate && c.isStalemate())); };
        const onMove = async (uci) => {
          const v = WBJudge.judge(it, uci, step, fen, isMate);
          if (v === "off") { b.setFen(fen); optArrows(false); return; }
          if (!tried) tried = F.uciSan(fen, uci) || "";
          b.setFen(CernoBoard.applyUci(fen, uci), { uci });
          if (v === "near" && it.tree) return slower(uci);
          if (v !== "right" && v !== "continue" && v !== "fine") return wrong(uci, v);
          const san = F.uciSan(fen, uci);
          if (v === "continue") {
            say("ok", `<span class="mk">✓</span>${t("wb.rightLine", { move: F.san(san) })}`);
            const reply = WBJudge.reply(it, uci, step, fen);
            fen = CernoBoard.applyUci(fen, uci);
            b._input && (b._input.disabled = true);
            await sleep(F.reduced() ? 500 : 650);
            if (!root.isConnected) return;
            fen = CernoBoard.applyUci(fen, reply);
            b.setFen(fen, { uci: reply });
            b.highlight({ [reply.slice(0, 2)]: "last", [reply.slice(2, 4)]: "last" });
            step++;
            b._input && (b._input.disabled = false);
            arm();
            return;
          }
          const nextBefore = fen;
          fen = CernoBoard.applyUci(fen, uci);
          b.highlight({ [uci.slice(0, 2)]: "last", [uci.slice(2, 4)]: "last" });
          const okKey = it.mateIn && isMate(nextBefore, uci) ? "wb.mated" : it.category === "endgame" && it.verdict === "win" ? "wb.rightWin" : it.format === "accept" && it.category !== "attack" ? "wb.rightAccept" : "wb.right";
          if (v === "fine") {
            // right: it gives nothing away; the note shows the best move, drawn on the board
            const bestU = (it.accept || [])[0];
            say("ok", `<span class="mk">✓</span>${t("wb.fine", { move: F.san(san), best: F.san(F.uciSan(it.fen, bestU)) })}`);
            finish(tries === 0, null);
            await sleep(F.reduced() ? 900 : 700);
            if (!root.isConnected) return;
            b.setFen(it.fen); b.highlight({});
            b.pencil({ seed: it.id, ink: [{ from: bestU.slice(0, 2), to: bestU.slice(2, 4) }] }, { draw: !F.reduced() });
            return;
          }
          const cheer = tries === 0 && ctx.mode === "first" && !st ? ` <em class="wb-cheer">${wordAt("wb.cheer", it.k % 4)}</em>` : "";
          say("ok", `<span class="mk">✓</span>${t(okKey, { move: F.san(san) })}${cheer}`);
          if (choice) b.pencil({ seed: it.id, ink: [{ from: uci.slice(0, 2), to: uci.slice(2, 4) }] }, { draw: !F.reduced() });
          finish(tries === 0, step === 0 ? uci : null);
        };
        const arm = () => {
          const c = F.chess(fen);
          if (!c) return;
          b.input({
            turn: fen.split(" ")[1],
            dests: (sq) => [...new Set(c.moves({ square: sq, verbose: true }).map((m) => m.to))],
            onMove: (from, to) => {
              const pc = b.map[from];
              const promo = pc && pc[1] === "P" && (to[1] === "8" || to[1] === "1") ? "q" : "";
              onMove(from + to + promo);
            },
          });
        };
        if (st && st !== "wrong") {
          // already answered: show the position with the answer drawn, the solution written
          done = true; showSol(true);
          const ans = it.format === "line" ? it.line[0] : it.format === "choice" ? it.answer : (it.accept || [])[0];
          if (ans) b.pencil({ seed: it.id, ink: [{ from: ans.slice(0, 2), to: ans.slice(2, 4) }] }, { draw: false });
          nextA.classList.replace("ghost", "primary");
          say(st === "right" ? "ok" : "", st === "right" ? `<span class="mk">✓</span>${t("wb.right", { move: F.san(F.uciSan(it.fen, ans)) })}` : `${t("wb.solution")}: ${F.san(F.uciSan(it.fen, ans))}`);
          root.querySelectorAll("[data-opt]").forEach((x) => (x.disabled = true));
        } else arm();
        root.querySelectorAll("[data-opt]").forEach((x) => x.addEventListener("click", () => { if (done) return; onMove(it.options[+x.dataset.opt]); }));
        // hold to see the solution
        const rv = root.querySelector("[data-reveal]");
        let hold;
        const reveal = async () => {
          if (!done) record("revealed");
          done = true; b.input(null); rv.classList.remove("holding");
          showSol();
          nextA.classList.replace("ghost", "primary");
          root.querySelectorAll("[data-opt]").forEach((x) => (x.disabled = true));
          const ans = it.format === "line" ? it.line : it.format === "choice" ? [it.answer] : [(it.accept || [])[0]];
          say("", `${t("wb.solution")}: ${F.line(plyOf(it.fen), sanLine(it.fen, ans.slice(0, 1)), 1)}`);
          b.setFen(it.fen); b.highlight({}); b.pencil({}, {});
          await sleep(400);
          if (!root.isConnected) return;
          const known = ((await Promise.race([texts, sleep(1500)])) || {})[it.id];
          if (!root.isConnected) return;
          b.playLine(it.fen, it.format === "line" ? it.line : (it.show || ans).slice(0, known ? known.moves.length : 6), { onStep: mark, stepMs: 760, startDelay: 0 });
        };
        rv.addEventListener("pointerdown", () => { if (done) return reveal(); rv.classList.add("holding"); hold = setTimeout(reveal, 650); });
        ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => rv.addEventListener(ev, () => { clearTimeout(hold); rv.classList.remove("holding"); }));
        rv.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); reveal(); } });
        const kb = (e) => { if (e.key === "ArrowRight" && done) location.hash = nextHref; if (e.key === "ArrowLeft" && ctx.i > 1) location.hash = ctx.href(ctx.i - 1); };
        document.addEventListener("keydown", kb); F.onLeave(() => document.removeEventListener("keydown", kb));
      },
    });
  }

  const mainLine = (it) => (it.format === "line" ? it.line : it.show || []);
  /** A written text: escaped, with the moves it names in brackets drawn as moves. */
  const prose = (s) => esc(s).replace(/\[([^\]]+)\]/g, (_, m) => F.san(m));

  /* The solution in words: the idea, each move with its reason, what goes wrong with other moves; the
   * figures wait behind a click. The texts were written beforehand and checked against the board
   * (src/core/why.ts); without them the page shows the computed solution alone. */
  function whyText(it, w) {
    const ply = plyOf(it.fen), sans = sanLine(it.fen, mainLine(it).slice(0, w.moves.length));
    const li = sans.map((s, i) => `<li><button type="button" class="why-m" data-ply="${i}" title="${t("wb.showRef")}">${F.mvn(ply + i, s)}</button><span class="why-t">${prose(w.moves[i])}</span></li>`);
    const no = w.wrong.map((x) => `<li><button type="button" class="why-m" data-why="${esc(x.line.join(" "))}" title="${t("wb.showRef")}">${F.san(x.san, { cls: "bad" })}</button><span class="why-t">${prose(x.text)}</span></li>`);
    return `<p class="why-idea">${prose(w.idea)}</p>
      <ol class="why" aria-label="${t("wb.why.line")}">${li.join("")}</ol>
      ${no.length ? `<div class="why-no"><p class="kicker">${t("wb.why.wrong")}</p><ul class="why">${no.join("")}</ul></div>` : ""}
      <details class="wb-how why-data"><summary>${t("wb.why.data")}</summary>${solutionText(it, true)}</details>`;
  }

  /* What was computed: the line, the theme, the evidence. `figures`: without the line and the game's move, which the words already tell. */
  function solutionText(it, figures) {
    const ply = plyOf(it.fen);
    const parts = figures ? [] : [`<p><span class="sl">${F.line(ply, sanLine(it.fen, mainLine(it)), 8)}</span></p>`];
    const tags = (it.tags || []).map((x) => t("wb.tag." + x)).filter((x) => !x.startsWith("wb.tag."));
    const nothing = (it.tags || []).includes("nothing");
    if (it.category === "mixed") {
      const kind = (it.tags || []).includes("nothing") ? "nothing" : (it.tags || []).some((x) => x === "threat" || x === "trap") ? "defense" : "attack";
      const n = (it.accept || []).length + (it.fine || []).length;
      parts.push(`<p>${t("wb.had." + kind, { n, of: it.legal, how: WBData.howMany(n, it.legal) })}</p>`);
    }
    if (it.category === "strategy" && !figures) {
      // the engine does not say why a quiet move is best: say only what the move does (computed rules)
      const does = (it.tags || []).map((x) => (x === "worst_piece" && it.mobility ? t("wb.does.worst_piece", { a: it.mobility[0], b: it.mobility[1] }) : t("wb.does." + x))).filter((x) => typeof x === "string" && !x.startsWith("wb.does."));
      if (does.length) parts.push(`<p class="small"><span class="sc">${t("wb.does.head")}</span>: ${does.join(" ")}</p>`);
    } else if (tags.length && !nothing) parts.push(`<p class="small"><span class="sc">${t("wb.theme")}</span>: ${tags.join(", ")}</p>`);
    if (it.format === "accept" && it.category !== "endgame" && it.legal && !nothing) parts.push(`<p class="small">${(it.fine || []).length ? t("wb.acceptedFine", { n: it.accept.length, f: it.fine.length, of: it.legal }) : t("wb.accepted", { n: it.accept.length, of: it.legal })}</p>`);
    if (it.mateIn) parts.push(`<p class="small">${t("wb.mateIn", { m: it.mateIn, n: it.accept.length, of: it.legal })}</p>`);
    else if (it.quickest) parts.push(`<p class="small">${t("wb.tbQuick", { n: it.accept.length, of: it.legal })}</p>`);
    else if (it.category === "endgame" && it.verdict) parts.push(`<p class="small">${t("wb.tb", { verdict: t("wb.tb." + it.verdict), n: it.accept.length, of: it.legal })}</p>`);
    if (!figures && it.played && it.refutation && it.refutation.length) {
      const rt = (it.refutationTags || []).map((x) => t("wb.tag." + x));
      const after = nextFen(it.fen, it.played);
      const mv = F.mvn(ply, F.uciSan(it.fen, it.played), { cls: "bad", glyph: "?" });
      const line = F.line(ply + 1, sanLine(after, it.refutation.slice(0, 5)), 5);
      parts.push(`<p class="small">${rt.length ? t("wb.gameMoveTag", { move: mv, tags: rt.join(", "), line }) : t("wb.gameMove", { move: mv, line })} <button type="button" class="linkbtn" data-ref-game>${t("wb.showRef")} ▸</button></p>`);
    }
    if (it.format === "choice" && it.evals) {
      parts.push(`<p class="small"><span class="sc">${t("wb.options")}</span>: ${it.options.map((o, i) => `${LETTERS[i]} ${F.san(F.uciSan(it.fen, o))} ${F.pctv(it.evals[o], 0)}`).join(" · ")}</p>`);
    }
    if (it.maia) parts.push(`<p class="small faint">${t("wb.maia", { pct: F.pct(it.maia.pRight), line: it.format === "line" && (it.line || []).length > 1 })}</p>`);
    return parts.join("");
  }

  /** Low bands: the theme before answering (the textbook idea for classics, the computed tags otherwise). */
  function themeLine(it) {
    const s = it.source || {};
    const names = s.kind === "classic" ? [t("wb.theme." + s.theme)] : (it.tags || []).filter((x) => !/_ending$/.test(x)).map((x) => t("wb.tag." + x)).filter((x) => !x.startsWith("wb."));
    return names.length ? `<p class="small muted wb-theme"><span class="sc">${t("wb.theme")}</span> ${names.join(", ")}</p>` : "";
  }
  function masteredSeries(band, cat, items, s) {
    return WBData.passResult(F.store, band, cat, s, seriesItems(items, s).map((x) => x.id)).ever;
  }

  function sourceNote(it) {
    const s = it.source || {};
    if (s.kind === "puzzle") return `<p class="small muted"><a class="link" href="https://lichess.org/training/${esc(s.id)}" target="_blank" rel="noopener">${t("wb.src.puzzle", { id: esc(s.id) })}</a> · CC0</p>`;
    if (s.kind === "game") return `<p class="small muted"><a class="link" href="https://lichess.org/${esc(s.id)}#${+s.ply}" target="_blank" rel="noopener">${t("wb.src.game", { move: Math.ceil(s.ply / 2) })}</a> · CC0</p>`;
    if (s.kind === "classic") return `<p class="small muted">${t("wb.src.classic", { theme: t("wb.theme." + s.theme) })}</p>`;
    return "";
  }

  /* ---------- the scoresheet: the series as the player has written it, first move by first move ---------- */
  function sheetRow(ctx, x, j, cur) {
    const v = first(x), mv = F.store.get(moveKey(x), "");
    const cell = v === "right" ? `${mv ? F.san(mv) : ""} <i class="ok">✓</i>` : v === "wrong" ? `${mv ? F.san(mv, { cls: "bad" }) : ""} <i class="no">✗</i>` : v === "revealed" ? `<span class="gave">${t("wb.sheetGave")}</span>` : "";
    return `<a href="${ctx.href(j + 1)}" data-sheet="${esc(x.id)}" class="${x === cur ? "cur" : ""}" ${x === cur ? 'aria-current="step"' : ""}><span class="n">${j + 1}</span><span class="m">${cell}</span></a>`;
  }
  let sheetCtx = null;
  function sheet(ctx, it) {
    sheetCtx = ctx;
    return `<section class="wb-sheet" aria-label="${t("wb.sheet")}"><p class="wb-sheet-h">${t("wb.sheet")}</p><div class="wb-sheet-g" style="--rows:${Math.ceil(ctx.list.length / 2)}">${ctx.list.map((x, j) => sheetRow(ctx, x, j, it)).join("")}</div></section>`;
  }
  /** Write the answer on the sheet (and on the row of squares) as soon as it is given. */
  function refreshSheet(it) {
    const j = sheetCtx ? sheetCtx.list.indexOf(it) : -1, el = document.querySelector(`.wb-sheet [data-sheet="${CSS.escape(it.id)}"]`);
    if (j < 0 || !el) return;
    const box = document.createElement("div");
    box.innerHTML = sheetRow(sheetCtx, it, j, it);
    box.firstChild.classList.add("fresh");
    el.replaceWith(box.firstChild);
    const dot = document.querySelectorAll(".wb-tr .dots.grid a")[j], c = dotCls(it);
    if (dot && c) dot.classList.add(c);
  }

  function doneCard(band, cat, items, s) {
    const list = seriesItems(items, s);
    const right = list.filter((x) => first(x) === "right").length;
    const miss = list.filter(missed);
    const nS = Math.ceil(items.length / SERIES);
    const nextS = s < nS ? s + 1 : null;
    const base = `#/workbook/${band}/${cat}/`;
    const missRow = miss.length
      ? `<p class="small" style="margin-top:18px"><span class="sc">${t("wb.missed")}</span> ${miss.map((x) => `<a class="link" href="${base}${x.k}">${((x.k - 1) % SERIES) + 1}</a>`).join(", ")}</p>
         <p class="small muted">${t("wb.missedBack", { d: WBData.REVIEW_DAYS })}</p>`
      : "";
    const low = lowBand(band);
    const pr = low ? WBData.passResult(F.store, band, cat, s, list.map((x) => x.id)) : null;
    const mastery = pr && pr.answered === pr.n
      ? `<p class="prose wb-mastery" style="margin-top:6px">${t("wb.mastery", { fast: pr.fast, n: pr.n, need: pr.need, secs: WBData.MASTERY.seconds, mastered: pr.mastered })}</p>
         <p class="small muted">${t("wb.masteryRule", { need: pr.need, n: pr.n, secs: WBData.MASTERY.seconds })}</p>`
      : "";
    const html = `${topbar()}<div class="page wb"><p class="kicker">${t("wb.name")} · ${rankName(band)} ${range(band)}</p><h1 class="title">${t("wb.cat." + cat)}</h1>
      <div class="done-card">${list.length && list.every(first) ? F.stamp({ right, n: list.length, word: t("wb.stamp." + F.stampWord(right, list.length)), around: `CERNO · ${t("wb.cat." + cat)} · ${t("wb.series", { k: s })} · ${rankName(band)} · `.toUpperCase(), cls: "hit" }) : ""}<p class="prose" style="margin-top:14px"><b>${t("wb.series", { k: s })}.</b> ${t("wb.done", { right, n: list.length })}</p>${mastery}
      <div class="dots grid" style="--cols:${list.length};justify-content:center;margin-top:16px">${list.map((x) => `<a href="${base}${x.k}" class="${dotCls(x)}">${((x.k - 1) % SERIES) + 1}</a>`).join("")}</div>
      ${missRow}</div>
      <div class="btnrow" style="margin-top:22px">
        ${low ? `<button type="button" class="btn ${pr && !pr.mastered ? "primary" : "ghost"}" data-repeat>${t("wb.repeat")}</button>` : miss.length ? `<a class="btn ${nextS ? "ghost" : "primary"}" href="${base}again/${s}/1">${t("wb.againGo", { n: miss.length })}</a>` : ""}
        ${nextS ? `<a class="btn ${low && pr && !pr.mastered ? "ghost" : "primary"}" href="${base}${(nextS - 1) * SERIES + 1}">${t("wb.doneNext")} <span class="arr">→</span></a>` : ""}
        <a class="btn ghost" href="#/workbook">${t("wb.doneBack")}</a></div></div>`;
    return meta({ html, title: t("wb.series", { k: s }), after(root) {
      const rb = root.querySelector("[data-repeat]");
      rb && rb.addEventListener("click", () => { WBData.passStart(F.store, band, cat, s); location.hash = `${base}pass/${s}/1`; });
    } });
  }

  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
})();
