/* Cerno-Folio workbook: a few exercises per rating band, chosen offline (scripts/library/),
 * that work without analysing anything. Bands are Chess.com rapid ratings.
 * Data: folio/library/index.json and folio/library/<band>.json (see src/core/library.ts). */
(function () {
  const F = window.F, M = F.M, I = window.FOLIO_I18N, t = F.t, esc = F.esc;
  const es = () => F.state.lang === "es";

  /* ---------- strings (kept here, merged into the dictionaries) ---------- */
  Object.assign(I.en, {
    "wb.name": "Workbook",
    "wb.door.k": "Or train without analysing",
    "wb.door.t": "Exercises chosen for your rating. Pick your band:",
    "wb.ask": "Choose your band to start. It is your Chess.com rapid rating; you can change it at any time.",
    "wb.scaleOnly": "Chess.com rapid rating",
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
    "wb.title": "Exercises by rating",
    "wb.lede": "A few positions per band, each one checked by an engine. Nothing to analyse.",
    "wb.band": "Your band",
    "wb.scale": "Chess.com rapid",
    "wb.soon": "soon",
    "wb.pickBand": "Choose your band",
    "wb.start": "Start", "wb.continue": "Continue", "wb.again": "Go round again",
    "wb.series": "Series {k}",
    "wb.firstTry": "first try",
    "wb.cat.attack": "Attacking tactics", "wb.cat.defense": "Defensive tactics", "wb.cat.endgame": "Endgames",
    "wb.cat.mixed": "No clue", "wb.cat.strategy": "Strategy", "wb.cat.opening": "Safe opening",
    "wb.one.attack": (p) => `${p.hi === 1 ? "One-move blows" : p.lo === p.hi ? `${p.lo}-move combinations` : `Combinations of ${p.lo} to ${p.hi} moves`}${p.themes.length ? `: ${p.themes}` : ""}.`,
    "wb.one.defense": "A player of your band gave something away here. Find the move that holds.",
    "wb.one.defenseAny": "The natural move loses. Find the one that holds.",
    "wb.one.endgame": "Few pieces left. Judged by the tablebase, not by an opinion.",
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
    "wb.wrongChoice": "Not {opt}.",
    "wb.reveal": "Solution",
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
    "wb.lichessScale": (p) => `On Lichess rapid this band is about ${p.lo}–${p.hi}.`,
    "wb.studySoon": (p) => `Your band, ${p.b} (${p.est}), is not ready yet. Pick another one meanwhile.`,
    "wb.ledeStudy": "A few positions per band, each one checked by an engine. Your study marks where to start.",
    "wb.est": (p) => `estimated from your ${p.r}`,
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
    "wb.toWorkbook": "Fixed exercises for your band: the workbook",
    "wb.passTitle": "Series {k}, repeat",
    "wb.mastered": "mastered",
    "wb.done": (p) => `<em>${p.right} of ${p.n}</em> right at the first try.`,
    "wb.doneNext": "Next series",
    "wb.doneBack": "Back to the workbook",
    "wb.why": "How these were chosen",
    "wb.how.attack": (p) => `Lichess puzzles rated ${p.pw} (Lichess puzzle rating), played 500+ times. Each move re-checked by Stockfish: the solution must be the only move that keeps the win.`,
    "wb.how.defense": (p) => `Positions from Lichess rapid games between players rated ${p.gw} on Lichess (about this band on Chess.com), where the player to move lost 15+ points of winning chance. Accepted: every move within ${p.tol} points of Stockfish’s best.${p.fine ? ` With the best move the winning chance is ${p.win[0]}–${p.win[1]}%: neither lost nor already won. A move that loses less than ${p.fine} points also counts, with a note.` : ""}`,
    "wb.how.endgame": (p) => `${p.classics ? `First ${p.classics === 1 ? "one textbook position" : `${p.classics} textbook positions`}; then endgames` : "Endgames"} of seven pieces or fewer from those same games. All judged by the Lichess tablebase, and at most three moves keep the result.${p.mates ? " In the elementary mates, the quickest mate is right, or one move longer." : ""}`,
    "wb.how.mixed": (p) => `${p.a} attacking puzzles, ${p.d} defensive positions and ${p.n} with nothing to find (several sound moves, no tactic, no threat). Mixed so the series gives nothing away.${p.fine ? ` In the last two, a move that loses less than ${p.fine} points counts too.` : ""}`,
    "wb.how.strategy": "Three moves a player of this band might play. The answer is quiet (no capture, no check, not a forced retreat) in a position where passing loses nothing; the other two are 8 to 15 points worse for Stockfish. The engine does not say why: the solution says only what the move does.",
    "wb.how.opening": (p) => `Positions from the first ten moves of Lichess rapid games between players rated ${p.gw} on Lichess, where the player to move lost 15+ points of winning chance. Accepted: every move within ${p.tol} points of Stockfish’s best.${p.fine ? ` With the best move the winning chance is ${p.win[0]}–${p.win[1]}%: neither lost nor already won. A move that loses less than ${p.fine} points also counts, with a note.` : ""}`,
    "wb.notesBody": [
      "Every answer was checked with Stockfish before it got here. If more than one move works, all of them count, and the solution says how many.",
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
    "wb.order": "Suggested order for this band.",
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
    "wb.door.k": "O entrena sin analizar",
    "wb.door.t": "Ejercicios elegidos para tu Elo. Elige tu tramo:",
    "wb.ask": "Elige tu tramo para empezar. Es tu Elo rapid de Chess.com; puedes cambiarlo cuando quieras.",
    "wb.scaleOnly": "Elo rapid de Chess.com",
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
    "wb.title": "Ejercicios por Elo",
    "wb.lede": "Pocas posiciones por tramo, cada una comprobada con el motor. Sin analizar nada.",
    "wb.band": "Tu tramo",
    "wb.scale": "Chess.com rapid",
    "wb.soon": "pronto",
    "wb.pickBand": "Elige tu tramo",
    "wb.start": "Empezar", "wb.continue": "Seguir", "wb.again": "Otra vuelta",
    "wb.series": "Serie {k}",
    "wb.firstTry": "a la primera",
    "wb.cat.attack": "Táctica de ataque", "wb.cat.defense": "Táctica defensiva", "wb.cat.endgame": "Finales",
    "wb.cat.mixed": "Sin pista", "wb.cat.strategy": "Estrategia", "wb.cat.opening": "Apertura segura",
    "wb.one.attack": (p) => `${p.hi === 1 ? "Golpes de una jugada" : p.lo === p.hi ? `Combinaciones de ${p.lo} jugadas` : `Combinaciones de ${p.lo} a ${p.hi} jugadas`}${p.themes.length ? `: ${p.themes}` : ""}.`,
    "wb.one.defense": "Aquí un jugador de tu tramo regaló algo. Encuentra la jugada que aguanta.",
    "wb.one.defenseAny": "La jugada natural pierde. Encuentra la que aguanta.",
    "wb.one.endgame": "Quedan pocas piezas. Lo juzga la tablebase, no una opinión.",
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
    "wb.wrongChoice": "La {opt} no.",
    "wb.reveal": "Solución",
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
    "wb.lichessScale": (p) => `En rapid de Lichess este tramo es más o menos ${p.lo}–${p.hi}.`,
    "wb.studySoon": (p) => `Tu tramo, ${p.b} (${p.est}), aún no está listo. Mientras tanto, elige otro.`,
    "wb.ledeStudy": "Pocas posiciones por tramo, cada una comprobada con el motor. Tu estudio marca por dónde empezar.",
    "wb.est": (p) => `estimado desde tu ${p.r}`,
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
    "wb.toWorkbook": "Ejercicios fijos de tu tramo: el cuaderno",
    "wb.passTitle": "Serie {k}, repetición",
    "wb.mastered": "dominada",
    "wb.done": (p) => `<em>${p.right} de ${p.n}</em> a la primera.`,
    "wb.doneNext": "Serie siguiente",
    "wb.doneBack": "Volver al cuaderno",
    "wb.why": "Cómo se eligieron",
    "wb.how.attack": (p) => `Puzzles de Lichess de ${p.pw} (escala de puzzles de Lichess), jugados más de 500 veces. Cada jugada revisada con Stockfish: la solución tiene que ser la única que mantiene la ventaja.`,
    "wb.how.defense": (p) => `Posiciones de partidas rápidas de Lichess entre jugadores de ${p.gw} en Lichess (más o menos este tramo en Chess.com) en las que quien movía perdió 15 puntos o más de probabilidad de ganar. Valen todas las jugadas a ${p.tol} puntos o menos de la mejor de Stockfish.${p.fine ? ` Con la mejor jugada la probabilidad de ganar queda entre el ${p.win[0]} y el ${p.win[1]} %: ni perdida ni ya ganada. También vale la que pierde menos de ${p.fine} puntos, con una nota.` : ""}`,
    "wb.how.endgame": (p) => `${p.classics ? `Primero ${p.classics === 1 ? "una posición de manual" : `${p.classics} posiciones de manual`}; después finales` : "Finales"} de siete piezas o menos de esas mismas partidas. Todo lo juzga la tablebase de Lichess, y mantienen el resultado tres jugadas como mucho.${p.mates ? " En los mates elementales vale el mate más corto o una jugada más." : ""}`,
    "wb.how.mixed": (p) => `${p.a} puzzles de ataque, ${p.d} posiciones defensivas y ${p.n} sin nada que encontrar (varias jugadas sanas, sin táctica ni amenaza). Mezclados para que la serie no avise.${p.fine ? ` En las dos últimas también vale la jugada que pierde menos de ${p.fine} puntos.` : ""}`,
    "wb.how.strategy": "Tres jugadas que podría hacer un jugador de este tramo. La buena es tranquila (ni captura, ni jaque, ni retirada forzada) en una posición en la que pasar no pierde nada; las otras dos son de 8 a 15 puntos peores para Stockfish. El motor no dice por qué: la solución dice solo qué hace la jugada.",
    "wb.how.opening": (p) => `Posiciones de las diez primeras jugadas de partidas rápidas de Lichess entre jugadores de ${p.gw} en Lichess, en las que quien movía perdió 15 puntos o más de probabilidad de ganar. Valen todas las jugadas a ${p.tol} puntos o menos de la mejor de Stockfish.${p.fine ? ` Con la mejor jugada la probabilidad de ganar queda entre el ${p.win[0]} y el ${p.win[1]} %: ni perdida ni ya ganada. También vale la que pierde menos de ${p.fine} puntos, con una nota.` : ""}`,
    "wb.notesBody": [
      "Cada respuesta se ha comprobado con Stockfish antes de llegar aquí. Si vale más de una jugada, valen todas, y la solución dice cuántas.",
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
    "wb.order": "Orden sugerido para este tramo.",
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
  F.wbBand = currentBand;
  F.wbState = state;
  const order = (file) => file.order || Object.keys(file.categories);
  /** Bands below 1200 (regimes 1 and 2): theme shown before answering, series repeated until mastered (src/core/library.ts). */
  const lowBand = (band) => +String(band).split("-")[1] <= 1200;

  /* ---------- progress: the first attempt is what counts ---------- */
  const key = (it) => "wb." + it.band + "." + it.id;
  const first = (it) => F.store.get(key(it), null); // "right" | "wrong" | "revealed"
  const setFirst = (it, v) => {
    if (first(it)) return;
    F.store.set(key(it), v);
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

  /* ---------- band picker: a ruler of seven bands, the chosen one ringed in red pencil ---------- */
  function bandRuler(cur, opts = {}) {
    const all = bands();
    const firstOk = all.find((b) => b.built);
    return `<div class="wb-ruler${opts.cls ? " " + opts.cls : ""}" role="radiogroup" aria-label="${t("wb.pickBand")}">
      ${all.map((b) => {
        const on = b.id === cur, ok = !!b.built;
        const tab = on || (!cur && firstOk && b.id === firstOk.id) ? 0 : -1;
        return `<button type="button" role="radio" aria-checked="${on}" tabindex="${tab}" data-band="${b.id}" ${ok ? "" : `disabled title="${t("wb.soon")}"`} class="${on ? "on" : ""}"><span class="lo${on ? " ring" : ""}">${b.lo}${on ? F.ringSvg(4) : ""}</span></button>`;
      }).join("")}
      <span class="hi">${all.length ? all[all.length - 1].hi : ""}</span>
    </div>
    <p class="wb-scale small muted">${cur ? `<span class="sc">${t("wb.band")}</span> ${cur.replace("-", "–")} · ${opts.scale || t("wb.scale")}` : t("wb.scaleOnly")}</p>`;
  }
  /** Clicks and arrow keys on a ruler; `go` runs after a band is chosen. */
  function rulerEvents(root, go) {
    const pickB = (id) => { F.store.set("wb.band", id); go ? go(id) : (F._keepScroll = true, F.render()); };
    root.querySelectorAll(".wb-ruler [data-band]").forEach((b) => b.addEventListener("click", () => { if (!b.disabled) pickB(b.dataset.band); }));
    const r = root.querySelector(".wb-ruler");
    r && r.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const bs = [...r.querySelectorAll("[data-band]:not([disabled])")];
      const i = bs.findIndex((x) => x === document.activeElement);
      const nb = bs[Math.max(0, Math.min(bs.length - 1, i + (e.key === "ArrowRight" ? 1 : -1)))];
      if (nb) { e.preventDefault(); nb.focus(); }
    });
  }
  F.wbRuler = (cur, opts) => bandRuler(cur, opts);
  F.wbRulerEvents = rulerEvents;

  /* ---------- the workbook's front page ---------- */
  F.route(/^\/workbook$/, () => {
    const ix = state(null);
    if (ix !== "ready") return statePage(ix, null);
    const band = currentBand();
    const head = `<p class="kicker">${t("wb.name")}</p><h1 class="title">${t("wb.title")}</h1><p class="lede">${t(plan() && (plan().picks.length || plan().skipped.length) ? "wb.ledeStudy" : "wb.lede")}</p>`;
    if (!band) {
      return meta({ html: `${topbar()}<div class="page wb">${head}<p class="wb-ask">${studyBand() && !F.store.get("wb.band", null) ? t("wb.studySoon", { b: studyBand().id.replace("-", "–"), est: t("wb.est", { r: t("wb.rating." + studyBand().from.source, { tc: studyBand().from.timeClass === "rapid" ? "rapid" : "blitz", v: studyBand().from.value }) }) }) : t("wb.ask")}</p>${bandRuler(null)}<a class="more" href="#/workbook/notes">${t("wb.notes")}</a></div>`, title: t("wb.title"), after: (root) => rulerEvents(root) });
    }
    const st = state(band);
    if (st !== "ready") return statePage(st, band);
    const file = WB.bands[band];
    const P = plan();
    const has = (c) => (file.categories[c] || []).length;
    const picks = P ? P.picks.filter((p) => has(p.category)) : [];
    const cats = [...picks.map((p) => p.category), ...order(file).filter((c) => !picks.some((p) => p.category === c))].filter(has);
    const roman = ["i", "ii", "iii", "iv", "v", "vi"];
    const f = file.filters || {};
    const row = (c, i) => {
      const items = file.categories[c];
      const pk = picks.find((p) => p.category === c), pi = picks.indexOf(pk);
      const nS = Math.ceil(items.length / SERIES);
      const done = items.filter(first).length, right = items.filter((it) => first(it) === "right").length;
      const nxt = nextTodo(items);
      const label = !done ? t("wb.start") : done === items.length ? t("wb.again") : t("wb.continue");
      const why = howText(c, items, f);
      return `<li class="wb-cat">
        <a class="wb-cat-h" href="#/workbook/${band}/${c}/${nxt.k}"><span class="secno">${roman[i]}.</span><span class="wb-cat-n">${t("wb.cat." + c)}</span>${pk ? `<span class="wb-here">${t(pi === 0 ? "wb.here" : "wb.then")}</span>` : ""}</a>
        <div class="wb-cat-b">
          ${pk ? recLine(pk) : ""}
          <p class="wb-one">${oneLine(c, items)}</p>
          <details class="wb-how"><summary>${t("wb.why")}</summary><p>${why}</p></details>
          <div class="wb-series">${Array.from({ length: nS }, (_, s) => `<div class="wb-s"><span class="wb-s-l small muted">${s + 1}</span><span class="dots">${seriesItems(items, s + 1).map((it) => `<a href="#/workbook/${band}/${c}/${it.k}" class="${dotCls(it)}" aria-label="${t("wb.series", { k: s + 1 })} · ${it.k}"></a>`).join("")}</span>${lowBand(band) && masteredSeries(band, c, items, s + 1) ? `<span class="wb-mast small">${t("wb.mastered")}</span>` : ""}</div>`).join("")}</div>
          <div class="wb-cat-f"><a class="btn sm ${done && done < items.length ? "primary" : "ghost"}" href="#/workbook/${band}/${c}/${nxt.k}">${label} <span class="arr">→</span></a>${done ? `<span class="small muted num">${right}/${done} ${t("wb.firstTry")}</span>` : ""}</div>
          ${ownLink(c)}
        </div>
      </li>`;
    };
    const now = Date.now();
    const due = WBData.due(F.store, file, now), waiting = WBData.pending(F.store, file) - due.length;
    const review = due.length
      ? `<div class="wb-review"><p><span class="sc">${t("wb.review")}</span> ${t("wb.reviewDue", { n: due.length })}</p><button type="button" class="btn sm primary" data-review>${t("wb.reviewGo")} <span class="arr">→</span></button></div>`
      : waiting > 0 ? `<p class="small muted wb-review-later">${t("wb.reviewLater", { n: waiting, d: WBData.REVIEW_DAYS })}</p>` : "";
    const html = `${topbar()}<div class="page wb">${head}
      ${bandRuler(band, { scale: bandScale(band) })}
      ${bandNote(band)}
      ${review}
      ${P && !picks.length ? `<p class="small muted wb-order">${t("wb.plan.none")}</p>` : !P ? `<p class="small muted wb-order">${t("wb.order")}</p>` : ""}
      <ol class="wb-cats">${cats.map(row).join("")}</ol>
      ${P ? skipBlock(P, picks) : ""}
      <a class="more" href="#/workbook/notes">${t("wb.notes")}</a>
    </div>`;
    return meta({ html, title: t("wb.title"), after(root) {
      rulerEvents(root);
      const rb = root.querySelector("[data-review]");
      rb && rb.addEventListener("click", () => { F.store.set("wb.revSnap." + band, due.map((x) => x.id)); location.hash = `#/workbook/${band}/review/1`; });
    } });
  });

  /** A category's one line, from the band's own items (WBData.describe): move counts, frequent themes, sources. */
  function oneLine(c, items) {
    const d = WBData.describe(c, items), p = { ...d.p };
    const list = (xs) => (xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " " + t("wb.or") + " " + xs[xs.length - 1]);
    if (p.themes) p.themes = p.themes.map((x) => t("wb.tag." + x)).filter((x) => !x.startsWith("wb.tag.")).join(", ");
    if (p.kinds) { const k = list(p.kinds.map((x) => t("wb.mixed." + x))); p.kinds = k.charAt(0).toUpperCase() + k.slice(1); }
    return t("wb.one." + d.key, p);
  }
  /** The band line's tail when the study chose the band: the rating it was estimated from. */
  function bandScale(band) {
    const g = studyBand();
    if (!g || !fromStudy(band)) return "";
    const tc = g.from.timeClass === "rapid" ? "rapid" : "blitz";
    return t("wb.est", { r: t("wb.rating." + g.from.source, { tc, v: g.from.value }) });
  }
  /** Why the band: the conversion and its spread, and the band on Lichess's scale for Lichess players; folded. */
  function bandNote(band) {
    const g = studyBand(), out = [];
    if (g && fromStudy(band)) {
      const tc = g.from.timeClass === "rapid" ? "rapid" : "blitz";
      out.push(t("wb.fromStudy", { from: t("wb.rating." + g.from.source, { tc, v: g.from.value }), via: t("wb.via." + g.via, { v: g.value, sp: g.spread }) }));
    }
    const lich = !M.empty && M.D && M.D.eloScale && M.D.eloScale.shown === "lichess";
    const w = WB.bands[band] && WB.bands[band].filters && WB.bands[band].filters.gamesWindowLichessRapid;
    if (lich && w) { const [lo, hi] = String(w).split("-"); out.push(t("wb.lichessScale", { lo, hi })); }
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
    const html = `${topbar()}<div class="page wb"><p class="kicker">${t("wb.name")} · ${file.band.replace("-", "–")}</p><h1 class="title">${t("wb.notes")}</h1>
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
    const record = (v) => {
      if (timed && !recorded) WBData.passRecord(F.store, band, cat, ctx.s, it.id, v === "right", (Date.now() - t0) / 1000);
      if (ctx.mode === "first") setFirst(it, v);
      else if (ctx.mode === "review" && !recorded) WBData.reviewResult(F.store, band, it.id, v === "right", Date.now());
      recorded = true;
    };
    let recorded = false;
    const orient = it.fen.split(" ")[1] === "w" ? "white" : "black";
    const p = { fen: it.fen, orientation: orient, turn: it.fen.split(" ")[1], key: it.id };
    const dia = F.diagram({ p, caption: false, number: false, draw: false, pencil: {}, aria: t("exercise") + " " + ctx.i });
    const choice = it.format === "choice";
    const html = `${topbar()}<div class="spread wb-tr"><div class="row"><div class="v">
      <div class="ex-head"><div><p class="kicker"><a class="wb-crumb" href="#/workbook">${t("wb.name")}</a> · ${band.replace("-", "–")} · ${t("wb.cat." + cat)}</p><p class="ex-no">${ctx.title}</p></div><p class="small muted num" style="text-align:right">${ctx.i} / ${list.length}</p></div>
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
      <div data-ctx class="wb-ctx">${WBData.hidesSource(it, lowBand(band)) && !(st && st !== "wrong") ? "" : sourceNote(it)}</div>
      <section class="back-sol" aria-label="${t("wb.solution")}">
        <div class="bs-lab"><span class="kicker">${t("ex.back")}</span><span class="small faint">${es() ? "del revés" : "upside down"}</span></div>
        <div class="sol" aria-hidden="true"><p class="sol-blank" aria-hidden="true"><span></span><span></span><span></span></p></div>
      </section>
      ${howNote(it)}
    </div></div></div>`;
    return meta({
      html, title: `${t("wb.cat." + cat)} · ${it.k}`, where: `${t("wb.name")} · ${t("wb.cat." + cat)}`,
      after(root) {
        const b = F.boards[0];
        const msg = root.querySelector(".ex-msg"), sol = root.querySelector(".sol");
        const nextA = root.querySelector("[data-next]");
        let done = false, step = 0, fen = it.fen, tries = 0;
        const say = (cls, h) => { msg.className = "ex-msg " + cls; msg.innerHTML = h; F.swapIn(msg); };
        // the back of the book is written only once the position is answered or given up: before that
        // its figures (how many moves hold, each option's win %) would give the answer away
        const flipUp = () => {
          if (!sol.dataset.filled) { sol.innerHTML = backOfBook(it); sol.dataset.filled = "1"; }
          const cx = root.querySelector("[data-ctx]");
          if (cx && !cx.innerHTML) cx.innerHTML = sourceNote(it);
          sol.classList.add("up"); sol.removeAttribute("aria-hidden");
        };
        const optArrows = (draw) => {
          if (!choice) return;
          b.pencil({ seed: it.id, ink: it.options.map((o) => ({ from: o.slice(0, 2), to: o.slice(2, 4), dashed: true })), labels: it.options.map((o, i) => ({ sq: o.slice(2, 4), text: LETTERS[i] })) }, { draw });
        };
        optArrows(!F.reduced());
        // the game's move and its refutation, from the back of the book
        sol.addEventListener("click", (e) => {
          if (!e.target.closest("[data-ref-game]") || !it.played) return;
          b.input(null); b.pencil({}, {});
          b.playLine(it.fen, [it.played, ...(it.refutation || []).slice(0, 5)], { stepMs: F.reduced() ? 900 : 760, startDelay: 0 });
        });
        const finish = async (ok, uci) => {
          done = true; b.input(null);
          record(ok ? "right" : "revealed");
          nextA.classList.replace("ghost", "primary");
          setTimeout(flipUp, 450);
          root.querySelectorAll("[data-opt]").forEach((x) => (x.disabled = true));
          // play on: the rest of the line, or the line that shows the point
          const rest = it.format === "line" ? [] : (it.show || []).slice(uci && uci === (it.show || [])[0] ? 1 : 0, 6);
          if (rest.length && uci === (it.show || [])[0]) {
            for (const u of rest) { await sleep(F.reduced() ? 900 : 720); if (!root.isConnected) return; fen = CernoBoard.applyUci(fen, u); b.setFen(fen, { uci: u }); b.highlight({ [u.slice(0, 2)]: "last", [u.slice(2, 4)]: "last" }); }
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
          say("ok", `<span class="mk">✓</span>${t(okKey, { move: F.san(san) })}`);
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
          // already answered: show the position with the answer drawn, solution up
          done = true; flipUp();
          const ans = it.format === "line" ? it.line[0] : it.format === "choice" ? it.answer : (it.accept || [])[0];
          if (ans) b.pencil({ seed: it.id, ink: [{ from: ans.slice(0, 2), to: ans.slice(2, 4) }] }, { draw: false });
          nextA.classList.replace("ghost", "primary");
          say(st === "right" ? "ok" : "", st === "right" ? `<span class="mk">✓</span>${t("wb.right", { move: F.san(F.uciSan(it.fen, ans)) })}` : `${t("wb.solution")}: ${F.san(F.uciSan(it.fen, ans))}`);
          root.querySelectorAll("[data-opt]").forEach((x) => (x.disabled = true));
        } else arm();
        root.querySelectorAll("[data-opt]").forEach((x) => x.addEventListener("click", () => { if (done) return; onMove(it.options[+x.dataset.opt]); }));
        // hold to turn the page to the solution
        const rv = root.querySelector("[data-reveal]");
        let hold;
        const reveal = async () => {
          if (!done) record("revealed");
          done = true; b.input(null); rv.classList.remove("holding");
          flipUp();
          nextA.classList.replace("ghost", "primary");
          root.querySelectorAll("[data-opt]").forEach((x) => (x.disabled = true));
          const ans = it.format === "line" ? it.line : it.format === "choice" ? [it.answer] : [(it.accept || [])[0]];
          say("", `${t("wb.solution")}: ${F.line(plyOf(it.fen), sanLine(it.fen, ans.slice(0, 1)), 1)}`);
          b.setFen(it.fen); b.highlight({}); b.pencil({}, {});
          await sleep(400);
          if (!root.isConnected) return;
          b.playLine(it.fen, it.format === "line" ? it.line : (it.show || ans).slice(0, 6), { stepMs: 760, startDelay: 0 });
        };
        rv.addEventListener("pointerdown", () => { if (done) return reveal(); rv.classList.add("holding"); hold = setTimeout(reveal, 650); });
        ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => rv.addEventListener(ev, () => { clearTimeout(hold); rv.classList.remove("holding"); }));
        rv.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); reveal(); } });
        const kb = (e) => { if (e.key === "ArrowRight" && done) location.hash = nextHref; if (e.key === "ArrowLeft" && ctx.i > 1) location.hash = ctx.href(ctx.i - 1); };
        document.addEventListener("keydown", kb); F.onLeave(() => document.removeEventListener("keydown", kb));
      },
    });
  }

  /* What the back of the book says: the line, the computed theme, the evidence. No generated prose. */
  function backOfBook(it) {
    const ply = plyOf(it.fen);
    const main = it.format === "line" ? it.line : it.show || [];
    const parts = [`<p><span class="sc">${t("wb.solution")}.</span> <span class="sl">${F.line(ply, sanLine(it.fen, main), 8)}</span></p>`];
    const tags = (it.tags || []).map((x) => t("wb.tag." + x)).filter((x) => !x.startsWith("wb.tag."));
    const nothing = (it.tags || []).includes("nothing");
    if (it.category === "mixed") {
      const kind = (it.tags || []).includes("nothing") ? "nothing" : (it.tags || []).some((x) => x === "threat" || x === "trap") ? "defense" : "attack";
      const n = (it.accept || []).length + (it.fine || []).length;
      parts.push(`<p>${t("wb.had." + kind, { n, of: it.legal, how: WBData.howMany(n, it.legal) })}</p>`);
    }
    if (it.category === "strategy") {
      // the engine does not say why a quiet move is best: say only what the move does (computed rules)
      const does = (it.tags || []).map((x) => (x === "worst_piece" && it.mobility ? t("wb.does.worst_piece", { a: it.mobility[0], b: it.mobility[1] }) : t("wb.does." + x))).filter((x) => typeof x === "string" && !x.startsWith("wb.does."));
      if (does.length) parts.push(`<p class="small"><span class="sc">${t("wb.does.head")}</span>: ${does.join(" ")}</p>`);
    } else if (tags.length && !nothing) parts.push(`<p class="small"><span class="sc">${t("wb.theme")}</span>: ${tags.join(", ")}</p>`);
    if (it.format === "accept" && it.category !== "endgame" && it.legal && !nothing) parts.push(`<p class="small">${(it.fine || []).length ? t("wb.acceptedFine", { n: it.accept.length, f: it.fine.length, of: it.legal }) : t("wb.accepted", { n: it.accept.length, of: it.legal })}</p>`);
    if (it.mateIn) parts.push(`<p class="small">${t("wb.mateIn", { m: it.mateIn, n: it.accept.length, of: it.legal })}</p>`);
    else if (it.quickest) parts.push(`<p class="small">${t("wb.tbQuick", { n: it.accept.length, of: it.legal })}</p>`);
    else if (it.category === "endgame" && it.verdict) parts.push(`<p class="small">${t("wb.tb", { verdict: t("wb.tb." + it.verdict), n: it.accept.length, of: it.legal })}</p>`);
    if (it.played && it.refutation && it.refutation.length) {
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

  /** How a category's positions were chosen: the file's own filters and the counts of its items. */
  function howText(c, items, f) {
    const dd = WBData.describe(c, items).p, cn = dd.counts || {}, dash = (x) => (x || "").replace("-", "–");
    return t("wb.how." + c, { pw: dash(f.puzzleWindow), gw: dash(f.gamesWindowLichessRapid), tol: f.acceptTolerance, fine: f.fineThreshold, win: (f.bestWinWindow || "").split("-"), classics: dd.classics, a: cn.attack, d: cn.defense, n: cn.nothing });
  }
  /** One line on how this category's positions were chosen, from the file's own filters. */
  function howNote(it) {
    const file = WB.bands[it.band], f = (file && file.filters) || {};
    return `<details class="wb-how wb-how-side"><summary>${t("wb.why")}</summary><p>${howText(it.category, (file && file.categories[it.category]) || [], f)}</p></details>`;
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
    const html = `${topbar()}<div class="page wb"><p class="kicker">${t("wb.name")} · ${band.replace("-", "–")} · ${t("wb.cat." + cat)}</p>
      <div class="done-card"><p class="h2">${t("wb.series", { k: s })}</p><p class="prose" style="margin-top:8px">${t("wb.done", { right, n: list.length })}</p>${mastery}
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
