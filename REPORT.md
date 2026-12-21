# Report contract

`buildReport()` in `src/core/report.ts` returns a `Report`. It is the only thing the interface needs. All fields are data: no final texts, no language. The TypeScript types in that file are the source of truth; this page explains what the numbers mean.

## Units

- **Win %**: the player's win probability, 0 to 100, from the Lichess formula (`src/core/winprob.ts`). Mate is 0 or 100.
- **Loss** of a move: win % before the move minus win % after it, for the player who moved. Never negative.
- **Judgement**: inaccuracy ≥ 5, mistake ≥ 10, blunder ≥ 15 points (Lichess thresholds). Only moves re-analysed in pass 2 are judged.
- **Error** in counts such as `errorsPer100` means mistake or blunder. Inaccuracies are counted apart.
- `ply`: 1 is White's first move. `EvidenceRef = { gameId, ply }` points to the player's move at that ply; look it up in `errors` (same `gameId` and `ply`). If it is not there, it points to a position of the game (for example, the end of the opening).

## Top-level fields

| Field | Meaning |
| --- | --- |
| `version` | Contract version (3). Version 3 adds `profile`, `repertoireFixes` and new per-error Maia fields, and removes `level.phases`. |
| `player`, `sample` | Who and what was analysed: games, player moves, time classes, results, date range. |
| `settings` | Thresholds, engine, node budgets and minimum samples used. |
| `categories` | One entry per category: `tactics`, `openings`, `endgames`, `strategy`. |
| `clock` | Clock stats. The clock is a cross-cutting dimension, not a category. |
| `openings` | One row per opening family and colour. |
| `findings` | Concrete patterns with their evidence, sorted by `impact`. |
| `recommendations` | The three findings with most impact, with a rule-based training prescription. |
| `exercises` | The player's own errors as positions to solve, per category. |
| `errors` | Every judged move of the player, with all its detail. |
| `games` | One row per game, including the PGN for the viewer. |
| `level` | Maia-3 summary: model, Elo conversion, mode, scope and the Elo-scale check. Absent when the model could not run. |
| `profile` | The peer profile: the player against the opponents of the same games, by class, with intervals and grades; style traits; repertoire. Full mode only (WebGPU), 30 or more blitz games. |
| `repertoireFixes` | Recurring opening moves that cost points, with what players 400 Elo higher choose there. |
| `rankings` | `byAvoidableLoss`, `recommendationsByAvoidableLoss`, and `legacyRecommendations` (what version 2 would recommend). Absent without Maia. |

## Categories

Each judged move gets one main category, decided in this order:

1. **tactics**: the engine lines show, within 10 plies (followed to the end of any exchange in progress), a forced mate in 5 or fewer, or a net material swing of 1 pawn or more that the player allowed or missed, or the opponent's first reply takes a piece the move left undefended.
2. **openings**: the move is in the opening phase. A move played in the same position in two or more games and judged bad each time is also "openings" when it is in the opening, even if it is tactical: it is a repertoire problem. It keeps its tactic tag.
3. **endgames**: endgame phase, without tactical evidence.
4. **strategy**: everything else: middlegame errors with no short-term tactical refutation. The engine does not say why; Cerno does not invent it.

`CategoryStats`: `winLossShare` (share of all win % lost in judged moves), `winLoss`, `errorsPer100` (mistakes + blunders per 100 player moves), `counts` per judgement, `decidedGames` (lost games, and draws after reaching 85%, whose decisive move is in this category).

Phases: endgame starts as Lichess `Divider` says (6 or fewer queens, rooks, bishops and knights in total). The opening lasts while the game stays in the Lichess chess-openings dataset plus 6 plies, at least until ply 20 (move 10) and never past ply 30.

## Tags

`errors[].tactic.tag`, only when computed from the engine lines:

| Tag | Rule |
| --- | --- |
| `hanging_piece` | The opponent's first reply captures a non-pawn piece that the move left undefended or open to capture by a strictly lower-value piece (not a fair trade), and the opponent ends up 2+ pawns ahead (or 1+ pawn ahead with ≥ 1 pawn swing over best). |
| `allowed_tactic` | The opponent wins 1+ pawn of material by force, not by a simple capture of a hanging piece. |
| `missed_capture` | The best move captures an undefended piece (or one worth more than the capturer) and wins material; the move played does not. |
| `missed_tactic` | The best line wins 1+ pawn by force, not by a simple capture; the move played does not. |
| `allowed_mate` | After the move, the opponent mates in 5 or fewer. Finding `params.mateIn1` counts mates in 1; `prescribe()` includes `mateIn1`, `mateIn2`, and `own_positions`. |
| `missed_mate` | A mate in 5 or fewer was available and the move played loses it. Finding `params.mateIn1` counts mates in 1. |

Motifs (`tactic.motifs`): `fork` (a piece, safe on its square, attacks two non-pawn pieces worth more than it or undefended) and `back_rank_mate` (the mate ends on the back rank with the king boxed in by its own pieces). No other motif is reported: pins, discovered attacks and others are not detected reliably yet.

`errors[].clockTags`: `time_trouble` (clock at or below max(10 s, 10% of base) before the move); `fast_critical` (mistake or blunder, best move 10+ points better than the second, played in at most half the player's median time and at most 10 s, not in time trouble).

Game patterns (`games[].patterns`): `drift` (lost with no blunder from ≥ 40% after the opening), `advantage_not_converted` and `winning_endgame_not_converted` (reached 85% after the opening and did not win; the second when the worst later move is in the endgame), `equal_endgame_lost` (entered the endgame between 35% and 65% and lost), `lost_on_time`, `lost_with_time_left` (lost, not on time, with half the base time or more).

## Findings

`Finding = { id, area, kind, key, params, occurrences, games, winLoss, impact, evidence }`.

- `area`: a category or `clock`.
- `kind`: `tactic_tag`, `repeated_mistake`, `opening_line`, `endgame_type`, `strategy_errors`, `game_pattern`, `clock`.
- `impact` = `winLoss` / games analysed: win % lost per game. Findings are sorted by it.
- `evidence`: every supporting position, worst first. Never empty.

Minimum sample: 3 occurrences in 3 different games. Exceptions: a repeated mistake needs the same position and move in 2 games; an opening line needs 5 games with that family and colour and either 8+ points lost per game in errors of the openings category or an average of 42% or less when leaving it. Time trouble is a finding only when the error rate in time trouble is 1.5 times the normal rate.

## Recommendations

`Recommendation = { rank, findingId, prescription, reason }`. The top three findings by impact, skipping a finding when more than half of its evidence is already used by a better one. `reason` carries the numbers ("because of this"). `prescription.methods` comes from a fixed table in `prescribe()`:

`blunder_check`, `puzzles` (with Lichess puzzle `themes`), `own_positions` (the `exercises`), `repertoire_fix`, `repertoire_study`, `endgame_theory`, `convert_advantage`, `defend_endgames`, `review_games`, `time_management`, `slow_down_critical`. `prescription.positions` lists up to 10 evidence positions.

## Exercises

Per category, up to 25 of the player's mistakes and blunders, worst first. `fen` is the position before the move, `orientation` the player's colour, `played` the move to avoid and `solution` the engine line (first move is the answer; tactical lines are cut when the material settles).

## Level (Maia-3)

Maia-3 (CSSLab, AGPL-3.0) predicts the move a **Lichess blitz player of a given Elo** would play. It describes that population, never the player: every field and text says so. Model: Maia-3 5M, exported to ONNX from the official weights (`scripts/maia/export.py`), run in the browser with onnxruntime-web.

**Modes.** `full` (WebGPU): Maia at five Elo levels (the mover's Elo -400, -200, 0, +200, +400) for every move of both sides, in parallel with Stockfish. `reduced` (WASM, about 15 times slower): the player's judged moves only; no `profile`.

**Scope.** Per-move Maia fields need a blitz game and both ratings (`errors[].outOfScope`: `time_class`, `no_rating`). Moves under 30 s are included: Maia-3 was trained without them, but on 1,654 opponent moves under 30 s normalised `pGood` predicts 0.836 against 0.810 observed, with every bin within its standard error, as well calibrated as with more time. The graded primary classes and the style traits keep the 30 s minimum, because that is the scope they were validated on (V1, V4, holdout).

**Elo.** Lichess Elo = Chess.com rating + `level.eloOffset` (+360: the offset that makes the reference player's opponents' moves most likely, 95% interval [+313, +399], mean Chess.com rating 1453). Lichess games use their own rating. `level.opponentsTotalShift` re-checks it per user with the opponents' full move likelihood; `offsetWarning` when it exceeds 150. Because the profile compares with the opponents, an offset error moves both sides alike.

**Elo scales.** Every Elo inside the report is Maia's (Lichess): `errors[].peer.eloSelf`, `eloOppo`, `drills[].maiaElo`. The interface never shows those: it shows Elo on the scale of the games' source, Lichess Elo - offset (`shownElo()` in `src/core/level.ts`, the only conversion back). `buildFolioData()` and `eloLadder()` (`src/core/folio-data.ts`) apply it once: `eloScale` (source, offset, its interval and the rating it was measured at), `peer.elo` and the ladder's `curve[].elo` are shown values; Maia's own stay beside them as `maiaEloSelf`, `maiaEloOppo` and `curve[].maiaElo`. The ladder asks Maia at Lichess 600 to 2600 every 100 (21 points), so with Chess.com games its points are shown at 240 to 2240; axis marks are round numbers. The lower bound (600 Lichess) was measured directly on `maia3-5m.onnx` across 8 positions: policy progression is smooth from 600 upwards (mean L1 step 0.07–0.13 per 100–200 Elo) and collapses out-of-distribution below 600 (0.33–0.57 per 200 Elo). Differences in Elo (gaps, -400 / +200 / +400) are the same on both scales. PGN ratings are taken as given, with no offset, as in the analysis. The method chapter states the offset, its interval and that it was measured on one player; elsewhere texts say "at your level", not "at your rating", because the Lichess population sits at the equivalent rating, not at the same number.

**Candidate set.** For each move, the union over the five levels of Maia's moves until 80% of the probability or 4 moves, plus the engine's best. It never depends on the move played. Every candidate is evaluated at the pass-1 budget (60k nodes): the best move takes the position's own eval, the played move the next position's eval. Losses are against the best move of the set; categories good (< 5), inaccuracy (< 10), mistake (< 15), blunder; a played move outside the set is the category `tail`.

**Per error** (`errors[].peer`, judged moves in scope):

| Field | Meaning |
| --- | --- |
| `pPlayed` | Probability that players of `eloSelf` play the move played. |
| `pGood` | Probability of a good move for those players, over the evaluated moves (normalised by `pEvaluated`). |
| `pGoodNext`, `pGoodPlus400` | Same for players 200 and 400 Elo higher. |
| `learnability` | `pGoodPlus400 - pGood`. `nextLevel` is true from 0.10 (the top 30% of the reference player's errors). |
| `eloTrend` | log p(+400) - log p(-400) of the move played: negative when stronger players abandon it. |
| `level` | `below_level` if `pGood` >= 0.7, `hard` if <= 0.3. |
| `avoidableLoss`, `nextLevelLoss` | Judged loss x `pGood`, x `pGoodNext`. Exercises are ordered by `nextLevelLoss`. |

Calibration (V6, 1,200 random opponent moves with 30 s or more): normalised `pGood` predicts 0.787 against 0.766 observed. By bin: 0-0.3 → 0.197 observed (n 117), 0.3-0.5 → 0.378 (90), 0.5-0.7 → 0.635 (137), 0.7-0.85 → 0.726 (146), 0.85-1 → 0.942 (710). Moves tagged `below_level` are good 91% of the time for real players, `hard` ones 20%.

`LevelSummary` (in `categories[].level`, `findings[].level`, `recommendations[].reason.level`): judged moves in scope, `belowLevel`, `hard`, `nextLevel`, `avoidableLoss`, `nextLevelLoss`.

## Peer profile (`profile`)

A **weakness** is a class of decisions, defined before looking at the move played, where the player's moves are worse than his opponents' moves in the same games, after adjusting both for the difficulty of their own positions, by a margin the sample can tell from zero.

**Statistic.** For each decision and each of the five levels, the log-probability under Maia of the quality category actually observed (good, inaccuracy, mistake, blunder, tail). Summed over a class, the Elo shift that maximises it (local 3-point parabola; `atEdge` when the maximum is at -400 or +400) is the class's **quality-Elo shift**: the Elo, relative to the mover's own rating, at which the Maia population best explains how good the moves were. Its absolute value depends on platform, time control and position type and is never interpreted alone.

**Control.** `gap` = player's shift minus opponents' shift in the same class. Interval: 1,000 bootstrap resamples over games (seed 20261111), same resample for both sides and all classes. Bootstrap deviations are widened per class by the ratio measured on synthetic players (V1: 1.0 to 1.29, median 1.16), so that `sd`, `ci80` and `ci95` match the real spread. `detectableGap` = 2.8 x `sd` (80% power at 0.05). `gamesToConfirm` = games x (2.8 / |z|)^2.

**Grades.** A, confirmed: Benjamini-Hochberg q <= 0.10 over the 11 primary classes (the overall class: p <= 0.05), not `atEdge`. B, suggestive: the 80% interval excludes 0. C, within noise: reported with `detectableGap`, never as "no weakness". Classes need 150 decisions per side in 20 games (`insufficient` otherwise); the profile needs 30 blitz games.

**Classes.** Primary (graded): `phase:opening|middlegame|endgame`; `standing:ahead|level|behind` (best move's win % >= 65, between, <= 35); `demand:forcing|pawn|piece` (the engine's best move captures or checks; else is a pawn move; else a piece move); `choice:one_good|several_good` (exactly one good move in a set of 3 or more). Secondary (no grade): move-number bands. Clock family (all decisions, including under 30 s; graded with its own Benjamini-Hochberg over its three classes): `clock:>=60|30-60|<30`. `clock:>=60` (about 90% of decisions) and `choice:several_good` are too broad to be recommendation targets. Combined (`profile.combined`, for the player card only): `demand:quiet` = pawn + piece demand (the engine's best move neither captures nor checks). Same statistic and bootstrap; widened by the default 1.15 (not measured in V1); graded A with Benjamini-Hochberg over the tested primary p-values plus its own, without entering the primary correction, so primary grades, findings and recommendations do not change. Never a finding or a recommendation target; its between-player spread (V4) is not measured. Classes defined by Maia's own prediction are not allowed: selecting on the predictor biases the comparison.

**Shape (`profile.shape`).** For the player card's four performance areas (`phase:opening`, `demand:forcing`, `phase:endgame`, `demand:quiet`): the area's gap minus the player's overall gap (`all`), in Elo, so positive means the area stands out above the player's own level against the same opponents. Point and resamples are paired (each resample's area gap minus the same resample's overall gap), so the part both share cancels: on a synthetic player its SD is well below the two SDs added. Deviations are widened by the area's `SD_INFLATION`, as for its gap; this factor is not yet measured for the contrast itself (pending a null simulation on real positions). Graded within its own family of four: A at Benjamini-Hochberg q <= 0.10 (not at the grid's edge), B when the 80% interval excludes 0, else C; `detectableShape` = 2.8 x SD. Card only: never a finding or a recommendation target. Absent in studies saved before card v4.

Each class also has `cost` (win % lost per game in moves losing 5 or more, mistakes+blunders per 100 decisions, both sides) and `nextLevel.gainPerGame` (expected loss at the player's Elo minus at +200, Maia's model on his positions, losses capped at 30). `evidence`: the player's decisions of the class losing 10 or more, pass-2 verified first.

**Validation (V1).** 300 synthetic players per setting, drawn from Maia on the reference player's real positions: null estimates unbiased (means -7 to +11); any discovery for 6.7% of null players; overall p < 0.05 for 4.0%. Power: planted -200 middlegame gap 0.87, -300 endgame 0.81, -250 forcing 0.62, -150 everywhere 0.84.

**Validation on real players.** 16 Lichess players rated 1000-2400, ~48 blitz games each (V2-V4): the overall gap correlates 0.38 with score minus the Elo-expected score; real between-player spread of the overall gap tau = 178 Elo. Class gaps beyond the overall gap show real spread for opening (131), pawn demand (116), one good move (109), behind (176) and middlegame (36), and none beyond noise for endgame, ahead, level, forcing, piece and several good moves: those classes keep their grade but are not personal recommendation targets (`ProfileClass.tau = null`). Lichess movers sit +66 Elo (se 9) above Maia at their own rating (3+0 +32, 3+2 +161, 5+0 +185): Maia alone is not the standard. Games with a rating difference above 300 show no different baseline (+22 vs +33).

**Holdout (V5).** Signals registered on the reference player's latest 96 games, tested on his 300 previous blitz games: overall (-69, grade A on its own), opening (-170, A), level positions (-115, A), pawn demand (-204, A), several good moves (-80, A) and the opening style gap replicate; endgame (-32) and forcing (-60), the two classes without real spread in V4, do not; middlegame, piece and one-good stay near 0 as registered. All five style traits replicate.

**Player card (`FolioData.card`, `src/core/card.ts`).** Built from the report for the page before the preface (`version: 4`, rebuilt on load for older saved studies via `cardFromFolio`). `rating`: the player's latest blitz rating on the source's scale (or the latest rating of any time class when the study has no blitz games). `record`: blitz games when any exist (with `totalGames`), else all games. `profile.axes`: five axes in drawing order against the opponents of the same games — `phase:opening`, `demand:forcing` (tactics), `phase:endgame`, `aggression` and `demand:quiet` (strategy). The four performance axes take the class's `gap` and `ci95`: the vertex sits at `gap / 300` (`CARD_ELO_RIM`) and the band at `ci95 / 300`, both clipped to ±1; state `confirmed` (grade A), `suggestive` (B), `unresolved` (C: the estimate is drawn with its band, no direction word), `insufficient` or `missing`. Why the estimate instead of grade steps: v1 moved a vertex only for grade A or B, and on ~100 games per-area gaps need about 200 Elo to separate from noise (V4/V5), so the pentagon came out flat; the band shows how much of the shape is noise, and words such as "better" or "worse" still need grade A or B. `endgame` and `forcing` have `tau = null` in V4 and did not replicate in V5: they are drawn with their band but are never a personal recommendation target. `aggression` is a style axis built from the `zControlled` of `check`, `capture`, `advance`, `to_attacked_square` and `king_side_pawn_move` (all outwards): the strongest signed pull, damped by 0.5x of any opposing pull >= 2, skipping opponent-only anomalies; `confirmed` at `|z| >= 3`, `suggestive` at `|z| >= 2`, else `neutral`; vertex at `z / 6` (`CARD_Z_RIM`), band `(z ± 1.96) / 6`, with its supporting `drivers` behind the Numbers drawer. Style traits replicated 5/5 in V5. `shape`: `profile.shape` per area (method `paired`); studies saved before it get gap minus overall gap with the two SDs added (method `independent`: an area is a subset of the same games, so the covariance is positive and this interval is wider, never narrower), graded with the same rule. `type`: built from the pentagon, not from style traits. `specialty` = the area with grade A and a positive shape (largest z when several), else `none` when at least one area was tested; `temper` = `aggressive` or `restrained` when the aggression axis is `confirmed` or `suggestive`, else absent; no type when no area could be tested. Names cross the specialty (opening, tactics, endgame, strategy, none) with the temper (aggressive, absent, restrained); grade B does not name a type: an 80% interval clears 0 upwards for 10% of areas with no real difference, so with four areas up to 1 - 0.9^4 = 34% of such players would get one. `traits`: up to three, strongest first. `pace`: confirmed faster/slower, used by the sentence only. `performance`: the graded A or B classes among opening, middlegame, endgame, forcing and quiet demand, for the summary sentence and training link. `mainLoss`: the category with 40% or more of the win % lost. The page's type block reads only these fields: the name and its motto, then why: the specialty's shape in Elo ("above the rest of your game") and the aggression clause (hedged when `suggestive`), or, for `none`, that no part separates from the rest beyond noise; every tested area's shape, 95% interval, grade and detectable difference sit behind its Numbers drawer. "Where you stand out" lists up to two of a graded A/B `performance` class that is stronger and a confirmed faster `pace`; "What costs you most" gives the largest graded A/B weaker class (or, when there is none, the grade-A area furthest below the player's own level) and `mainLoss`; "Your quirks" gives the two strongest traits ("than your opponents", never "players at your level"). A row with no evidence is not shown.

**Clock (`profile.clock.paired`).** Player minus opponent in the same game: clock at moves 10/20/30/40, mean time per move by phase, share of moves under 1.5 s. A clock statement needs |z| >= 3.

**Style (`profile.style`).** For 15 move attributes (capture, check, pawn move, equal trade, queen trade, castling, king move, knight/bishop/rook/queen move, retreat, advance, move to an attacked square, pawn move near the own king after move 8): share observed against Maia's full-policy expectation at the player's Elo (also at -400 and +400), z for player and opponents, and `zControlled` = player's excess minus opponents' excess over its game-bootstrap SD. A `trait` needs |zControlled| >= 3 and either the opponents' own |z| < 3 or the player's own z >= 3 in the same direction as `controlled` (rejecting opponent-only anomalies while preserving genuine traits under a shared platform offset vs Maia). Texts say "your choices resemble", never "you play at".

**Repertoire (`profile.repertoire`).** Positions with the player to move reached in 3 or more games by ply 24: per move played, count, mean loss, Maia probability at -400 / 0 / +400, `leak` (twice with mean loss >= 5, or three times with >= 3), `habitBelowLevel` (p(+400) <= 0.6 x p(-400)); the favourite of players 400 Elo higher and the engine's best.

**Findings and recommendations.** Graded gaps (A or B) become findings `profile_gap` (area `profile`); traits `style_trait` (area `style`); leaks `repertoire_leak` (replacing `repeated_mistake`). Recommendations: per family (phase, standing, demand, choice, clock) the weakest class graded A or B (never `choice:several_good` or `clock:>=60`), confirmed grade A first, then heavy one-move tactical blunder findings (`hanging_piece`, `missed_capture`, `allowed_mate`, `missed_mate`) losing at least 8 win % per game (`ONE_MOVE_BLUNDER_PRIORITY_IMPACT`, ~half a blunder per game) so beginners are not steered to suggestive quiet-move gaps while dropping pieces every game, then suggestive grade B profile gaps, then remaining level-typical findings by `nextLevelLoss` per game — up to three, skipping evidence overlaps above 50%. `basis`: `confirmed_vs_opponents`, `suggestive_vs_opponents`, `level_typical`. Prescriptions may carry `drills` for `play_vs_maia`: a position, the side, the goal and Maia's Elo (the opponents' median).

**Known limits.** The control assumes Maia+Stockfish is off by the same amount for the player's positions and the opponents' (other side of the same openings); this cannot be tested with one player. Statistics use 60k-node evaluations (8.5% of good/not-good calls differ from 500k): same noise for both sides, it costs power, not validity. The tail category is part quality, part unusualness. A gap is an average over the sample. What the sample cannot resolve is stated as `detectableGap`.

## Workbook (`src/core/library.ts`, `public/folio/library/`)

A fixed set of exercises per rating band that works without a report. Built offline by `scripts/library/` (scan → analyse → select → verify) and shipped as one small JSON per band with its dump dates, filters and engine budget (`sources`, `filters`). Nothing in it describes the player.

**Bands.** Seven Chess.com rapid bands of 200 from 600 to 2000 (`LIBRARY_BANDS`). The player chooses the band (kept on the device); without a choice nothing is preselected, because without a study we do not know their rating. Lichess equivalents use ChessGoals' Chess.com rapid → Lichess rapid table (`lichessRapidFor`, an approximation): games come from Lichess rapid games with both players inside the band's converted window; puzzles from Lichess puzzle ratings `[lo - 300, hi + 50]` (`puzzleWindow`, hypothesis H1: puzzle ratings run high against game ratings at club level). Maia runs at the converted midpoint, rounded to 50 (`maiaEloFor`).

**Categories.** `attack` (Lichess puzzles, line format; one-move puzzles in 600–800, mostly two moves or more above), `defense` (band games where the mover lost 15+ win %: the existing mistake threshold), `endgame`, `mixed` (thirds of attack, defence and positions with nothing to find; from 1000 only, `MIXED_FROM`, as the research report introduces it in 1000–1200), and a fifth: `opening` below 1200, `strategy` from 1200. `opening` ("safe opening") takes band games where the mover lost 15+ win % between ply 6 and ply 20 (the first ten moves, where the report's three-pawn errors are counted) and is judged like `defense`; `weak_f7` marks those where the opponent's line after the game move lands on f7 (f2) within four plies. A category is omitted (`omitted`, with the reason) rather than filled without evidence; strategy needs `TARGET_SIZE.strategyMin` (12) positions, opening one full series. Below Chess.com rapid 815 the conversion table has no data: the 600–800 window is extrapolated and its file says so (`filters.eloConversion`).

**Format by band.** Below 1200 (regimes 1 and 2) the theme is shown before answering (except in `mixed`) and each series is repeated until it is mastered: at least 85% of its positions right at the first move within 15 s in one pass (`MASTERY`; Heisman's rule of thumb from the research report, an opinion, not a finding). That is the only place time is measured. From 1200 there is no theme before answering and no clock.

**Endgames.** Up to a third are hand-entered textbook themes for the band (`scripts/library/classic-endgames.ts`: opposition, key squares with the defender to move, key squares of an advanced pawn, the rook pawn, the square of the pawn, rook and knight against pawn; facts, no book's selection or prose), at most one position per idea, the rest positions with 7 pieces or fewer from band games, real errors preferred. The textbook positions come first in the category, then the game positions, each part easy to hard. All judged by the Lichess Syzygy tablebase (a cursed win counts as a draw) and kept only when at most `endgameAcceptCap(legal)` = min(3, max(1, 25% of legal moves)) keep the verdict. Measured motivation: with the earlier 30% rule a 1200–1400 queen ending accepted 8 of its 33 moves, which is not an exercise; two textbook positions of the same idea one file apart were both kept. Each carries a `tree` of up to three decisions: after a right move the opponent plays the defence the tablebase lists first (the most tenacious), and every move that keeps the verdict is right. A later step that more moves solve than the same cap is not a decision and ends the exercise there; at most 24 positions per tree.

**Answers.** `line`: every solver move must be the engine's best and the second best ≥ 20 win % worse, unless it mates; the final move accepts any mate. `accept`: every move within `ACCEPT_TOLERANCE` (5 win %, the "good" boundary of the candidate set above) of the best, re-computed at the deep budget; the move played in the game must not be in the set. Every other legal move is searched on its own (1M nodes): those that lose less than `LOSS_THRESHOLD` (15 win %, the mistake threshold) are `near` ("loses little, but not one of the good ones"); the rest lose at least 15 and keep their engine line (`refute`), which is what the interface shows. In endgames a wrong move is one that changes the tablebase verdict, and the text says exactly that. Without that classification a wrong move is only "not that one". `nothing` positions need ≥ 3 accepted moves, a level position (30–75%), no gain ≥ 1.5 pawns and no null-move threat. `choice` (strategy): three moves Maia gives ≥ 3%; the right one carries a computed theme and is a free quiet move (`isFreeQuietMove`: no capture, no check, and the moving piece is not attacked by a piece worth the same or less, nor attacked and undefended), in a position where passing loses nothing (null-move test); the other two are 8 to `STRATEGY_MAX_GAP` (15) win % worse at both budgets and not refuted tactically. Measured motivation: on 1200–1400 the earlier rule (gaps up to 30) kept a bishop retreat from a knight's attack as "improve the worst piece"; gaps of 20–25 were tactical. The solution says what the move does ("puts a rook on an open file", the worst piece's mobility before and after), not why it is best: the engine does not explain, and Cerno does not invent a reason. `judgeMove()` is the rule; `public/folio/wb-judge.js` mirrors it and a test runs both on every built position. Every answer is re-checked by the repo's Stockfish WASM (`verify.ts`); disagreements are dropped (endgames keep the tablebase verdict and the disagreement is reported).

**Tags** come from rules on the position, never from Lichess themes: `mate`, `back_rank_mate`, `fork`, `free_piece`, `promotion`, `material`; `threat` / `trap` from a null-move test (the opponent would win ≥ 2 pawns or mate in ≤ 5); `open_file`, `outpost`, `worst_piece` (`strategyTags`); ending types by material.

**Difficulty** is a declared hypothesis (H2), not a measurement: Maia-3 at the band's Elo must give the right answer (the whole line for `line`) a probability in `[0.30, 0.92]`; `choice` items `[0.15, 0.80]`. Inside the window positions are chosen toward targets spread evenly from 0.85 to 0.45 (`DIFFICULTY_TARGET`; choice 0.70 to 0.25): the closest candidate that passes every check fills each target. The middle, 0.65, sits a little under the research report's 70–80% target success because Maia's blitz moves underestimate a solver who thinks. Series run easy to hard (series 1 is the easiest). It describes Lichess blitz players at that Elo, never the user, and the interface says so. Calibration against real first-try results is pending.

**Variety.** One position per game across the whole band (puzzles are traced to their game through the puzzle file's `GameUrl`); each side to move at most 60% of a category; attack's main motif at most 35%; inside a series no two neighbours share their main tag when a swap avoids it.

**What is shown before answering.** Nothing that gives the answer away: the back of the book (the line, how many moves hold, each option's win %) is written only once the position is answered or given up, and in `mixed` the source (puzzle or game) appears only then, since it tells a tactic from a quiet position.

**Progress and review** are local. The first attempt counts (`cernod.wb.<band>.<id>`: right, wrong or revealed). A position missed or revealed on the first attempt comes back for review after 3 days, at a fixed interval, until it is solved twice in a row (`wb-data.js`: `REVIEW_DAYS`, `REVIEW_DONE`; the research report backs spaced, evenly spaced repetition, not a particular number of days). Repeating a series' misses right away is practice and changes nothing recorded. No clock, no points for speed, except the mastery time of the bands below 1200 (above). Series of 10.

### Workbook plan (`src/core/workbook-plan.ts`)

What to do first in the workbook when the player has a study. A rule table, never a model (`WORKBOOK_RULES`): each rule reads one profile class, which already measures the player against the opponents of the same games with a 95% interval, a grade and a detectable gap, and points to one category: `choice:one_good` (positions with a single good move) → defence; `demand:forcing` (best move a capture or a check) → attacking tactics; `phase:endgame` → endgames; `phase:opening` → safe opening (bands below 1200); `demand:quiet` (best move quiet) → strategy (from 1200). A rule fires only when the class has enough decisions and the player is weaker with grade A or B; grade C, "not weaker" and too few decisions are kept as `skipped` with the reason. "No clue" has no class and is never recommended. Fired rules go first (A before B, then the larger gap), each shown with its gap, interval, grade, number of moves and up to `WORKBOOK_EVIDENCE` (6) positions of the class's own evidence; without a fired rule the band's default order stays and the page says so. Elo gaps are differences between the player and the opponents, so no scale offset applies. These rules are inference from the research report ("si el jugador regala material…"): no threshold of theirs has been calibrated against later results.

**Band from the study.** The latest rapid rating, else the latest blitz rating (`latestRating`), converted to Chess.com rapid with ChessGoals' table (July 2026, the same source as `CHESSCOM_RAPID_TO_LICHESS_RAPID`): Chess.com blitz → rapid and Lichess blitz → Chess.com rapid by its Chess.com blitz rows (`BLITZ_TABLE`), Lichess rapid read backwards. Half the players fall outside about ±115 (Chess.com rapid), ±90 (Lichess rapid) or ±70 (Lichess blitz) of the table; the page shows the rating it starts from, the estimate and that spread, and for Lichess studies the band's Lichess rapid window. No band for bullet, daily, classical or PGN without a source. The suggestion is not saved: the player's own pick always wins. The plan is rebuilt on load for studies saved before it (`WORKBOOK_PLAN_VERSION`).
