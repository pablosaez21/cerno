import { DEFAULT_SETTINGS, type AnalyzedGame } from "@/core/analyze";
import { buildFolioData, type FolioData } from "@/core/folio-data";
import { buildReport, type PeerInput } from "@/core/report";

/** The finished study's data. The same code runs in the worker and, without it, on the page's thread. */
export function buildStudy(analyzed: AnalyzedGame[], user: string, peers: PeerInput | undefined): FolioData {
  return buildFolioData(buildReport(analyzed, user, DEFAULT_SETTINGS, peers), analyzed, peers?.decisions ?? []);
}
