// Maia's last Elo ladders, so that analysing the same games again does not ask for them again.
import type { IdbCache } from "@/core/browser";
import type { FolioElo } from "@/core/folio-data";
import { ORT_VERSION, type MaiaModelInfo } from "@/core/maia-browser";

/** In the "meta" store. Bump the version when `eloLadder` or Maia's encoding gives other figures from the same input. */
export const LADDERS_KEY = "ladders|1";
/** A ladder is the whole list of positions of a study: one new game makes another. Only the last ones are kept. */
export const LADDERS_KEPT = 3;

interface StoredLadder {
  id: string;
  ladder: FolioElo;
}

export type Backend = "webgpu" | "wasm";

/** Exact matches only: the same model file, runtime, backend and input. Storage that fails reads as empty. */
export class LadderStore {
  constructor(
    private readonly cache: Pick<IdbCache, "getMeta" | "setMeta">,
    private readonly model: Pick<MaiaModelInfo, "id" | "sha256">,
  ) {}

  async get(backend: Backend, input: string): Promise<FolioElo | undefined> {
    try {
      const id = await this.idOf(backend, input);
      return (await this.all()).find((s) => s.id === id)?.ladder;
    } catch {
      return undefined;
    }
  }

  async set(backend: Backend, input: string, ladder: FolioElo): Promise<void> {
    try {
      const id = await this.idOf(backend, input);
      const others = (await this.all()).filter((s) => s.id !== id);
      await this.cache.setMeta(LADDERS_KEY, [{ id, ladder }, ...others].slice(0, LADDERS_KEPT));
    } catch {
      // Storage full: the next run asks Maia again.
    }
  }

  private async all(): Promise<StoredLadder[]> {
    return (await this.cache.getMeta<StoredLadder[]>(LADDERS_KEY)) ?? [];
  }

  private async idOf(backend: Backend, input: string): Promise<string> {
    const text = JSON.stringify([this.model.id, this.model.sha256, ORT_VERSION, backend, input]);
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
}
