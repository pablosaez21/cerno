// What every part of the report reads: the classified games and Maia's figures for their moves.
import type { AnalyzedGame } from "../analyze";
import { classifyGame, markRepeated, type GameAnalysis, type GamePattern, type MoveAnalysis } from "../classify";
import type { OutOfScope } from "../level";
import type { Decision } from "../peers";
import { peerFields, type PeerFields } from "../profile";
import type { LevelSummary, PeerInput } from "./types";
import { keyOf, round, sum } from "./util";

export class ReportContext {
  readonly games: GameAnalysis[];
  readonly byId: Map<string, GameAnalysis>;
  readonly allMoves: MoveAnalysis[];
  /** Moves with a judgement (re-analysed in pass 2) and a category. */
  readonly judged: MoveAnalysis[];
  readonly judgedByKey: Map<string, MoveAnalysis>;
  readonly decisionByKey: Map<string, Decision>;

  constructor(
    analyzed: AnalyzedGame[],
    readonly peers?: PeerInput,
  ) {
    this.games = analyzed.map(classifyGame);
    markRepeated(this.games);
    this.byId = new Map(this.games.map((g) => [g.game.id, g]));
    this.allMoves = this.games.flatMap((g) => g.moves);
    this.judged = this.allMoves.filter((m) => m.judgement && m.category);
    this.judgedByKey = new Map(this.judged.map((m) => [keyOf(m), m]));
    this.decisionByKey = new Map((peers?.decisions ?? []).map((d) => [keyOf(d), d]));
  }

  gamesWith(p: GamePattern): GameAnalysis[] {
    return this.games.filter((g) => g.patterns.some((x) => x.pattern === p));
  }

  /** Win % lost per game analysed. */
  impactOf(winLoss: number): number {
    return round(winLoss / Math.max(1, this.games.length));
  }

  /** Why Maia's fields do not apply to a move; undefined when they do, or without Maia. */
  outOfScopeOf(m: MoveAnalysis): OutOfScope | undefined {
    if (!this.peers) return undefined;
    const g = this.byId.get(m.gameId)!.game;
    if (g.timeClass !== "blitz") return "time_class";
    if (g.white.rating === undefined || g.black.rating === undefined) return "no_rating";
    return undefined;
  }

  /** Maia fields of a judged move, on its judged (pass-2) loss. */
  peerOf(m: MoveAnalysis): PeerFields | undefined {
    const d = this.decisionByKey.get(keyOf(m));
    // Moves under 30 s included: on 1,654 opponent moves under 30 s normalised pGood
    // predicts 0.836 against 0.810 observed, as well calibrated as with more time.
    return d && this.peers ? peerFields(d, m.loss, this.peers.model) : undefined;
  }

  levelSummary(ms: MoveAnalysis[]): LevelSummary | undefined {
    if (!this.peers) return undefined;
    const ps = ms.map((m) => this.peerOf(m)).filter((p): p is PeerFields => !!p);
    return {
      inScope: ps.length,
      belowLevel: ps.filter((p) => p.level === "below_level").length,
      hard: ps.filter((p) => p.level === "hard").length,
      avoidableLoss: round(sum(ps, (p) => p.avoidableLoss), 1),
      nextLevel: ps.filter((p) => p.nextLevel).length,
      nextLevelLoss: round(sum(ps, (p) => p.nextLevelLoss), 1),
    };
  }
}
