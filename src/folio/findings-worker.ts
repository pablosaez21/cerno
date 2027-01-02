// Web Worker for the reports of a run, off the page's thread: the wait screen's live findings (the
// report of the games finished so far, up to ~210 ms at 100 games, every few seconds of pass 2) and
// the finished study (~290 ms at 100 games, over 1 s on a slow device). Each finished game is sent
// once; "build" answers with the live findings, "study" with the study's data.
// Bundled by scripts/copy-maia.mjs into public/findings-worker.js.
import { DEFAULT_SETTINGS, type AnalyzedGame } from "@/core/analyze";
import type { FolioData } from "@/core/folio-data";
import type { Decision } from "@/core/peers";
import { buildReport, type Finding, type PeerInput } from "@/core/report";
import { buildStudy } from "./study";

export type FindingsIn =
  | { type: "game"; game: AnalyzedGame }
  | { type: "build"; user: string }
  | { type: "decisions"; decisions: Decision[] }
  /** `ids`: the study's games, in its order. `peers`: its decisions were sent before, in theirs. */
  | { type: "study"; user: string; ids: string[]; peers?: Omit<PeerInput, "decisions"> };
export type FindingsOut = { type: "ready" } | { type: "findings"; findings?: Finding[] } | { type: "study"; data: FolioData };

const games: AnalyzedGame[] = [];
const decisions: Decision[] = [];
const post = (m: FindingsOut) => (self as unknown as Worker).postMessage(m);

self.onmessage = (e: MessageEvent<FindingsIn>) => {
  const m = e.data;
  if (m.type === "game") {
    games.push(m.game);
  } else if (m.type === "decisions") {
    for (const d of m.decisions) decisions.push(d);
  } else if (m.type === "study") {
    // A game sent twice: the last one is the study's. An error here reaches the page as the worker's.
    const byId = new Map(games.map((g) => [g.game.id, g]));
    post({ type: "study", data: buildStudy(m.ids.map((id) => byId.get(id)!), m.user, m.peers && { ...m.peers, decisions }) });
  } else {
    let findings: Finding[] | undefined;
    try {
      findings = buildReport(games, m.user, DEFAULT_SETTINGS).findings;
    } catch {
      // A partial sample the report cannot take yet: wait for more games.
    }
    post({ type: "findings", findings });
  }
};
post({ type: "ready" });
