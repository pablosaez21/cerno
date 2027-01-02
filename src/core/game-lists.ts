// What a browser keeps of the game lists it has downloaded, so the next analysis asks only for what
// can have changed. The store is injected: without one, or with one that fails, everything is fetched.
import type { GameRecord, TimeClass } from "./types";

/** Entries of one source share the prefix `gameListPrefix(source)`: the store evicts by it. */
export interface GameListStore {
  get(key: string): Promise<unknown>;
  set(key: string, value: { expires: number }): Promise<void>;
}

const VERSION = "game-list-v1";
const DAY = 86_400_000;

export const gameListPrefix = (source: "chesscom" | "lichess") => `${VERSION}|${source}|`;
const userKey = (username: string) => encodeURIComponent(username.trim().toLowerCase());

async function read<T extends { expires: number }>(store: GameListStore | undefined, key: string, life: number): Promise<T | undefined> {
  try {
    const value = (await store?.get(key)) as T | undefined;
    const left = value ? value.expires - Date.now() : 0;
    // More than a whole life left: the clock has been moved since.
    return left > 0 && left <= life ? value : undefined;
  } catch {
    return undefined;
  }
}

/** Never awaited by the download, and a full or closed store only means fetching again. */
function write(store: GameListStore | undefined, key: string, value: { expires: number }): void {
  try {
    store?.set(key, value).catch(() => {});
  } catch {
    // Same as no store.
  }
}

// ---------------------------------------------------------------- Chess.com

/**
 * The time classes played in each closed month. Only that: a game's time class never changes, so a
 * month without the class asked for can be skipped, while the games themselves can still gain
 * `accuracies` (in the report) when someone reviews them, so a month that has the class is always
 * requested. Chess.com answers ETags, and the browser's HTTP cache revalidates those on its own.
 */
interface ChesscomMonths {
  expires: number;
  months: Record<string, TimeClass[]>;
}

/** Bounds what cannot be foreseen (restored games, a name that changes hands). */
export const CHESSCOM_LIFE = 30 * DAY;
/** After the month ends in UTC: 14 h of time zones, 24 h of API refresh and 24 h of caches, rounded up. */
export const CHESSCOM_MARGIN = 3 * DAY;

const monthOf = (archive: string) => /\/(\d{4}\/\d\d)$/.exec(archive)?.[1];

export async function chesscomMonths(store: GameListStore | undefined, username: string, archives: string[]) {
  const key = gameListPrefix("chesscom") + userKey(username);
  const listed = new Set(archives.map(monthOf));
  let kept = await read<ChesscomMonths>(store, key, CHESSCOM_LIFE);
  // A month that is no longer listed: not the account it was.
  if (!kept?.months || Object.keys(kept.months).some((m) => !listed.has(m))) kept = undefined;
  const entry: ChesscomMonths = kept ?? { expires: Date.now() + CHESSCOM_LIFE, months: {} };
  const newest = archives.at(-1);
  return {
    /** True when the month is known to have no game of these classes. */
    without(archive: string, classes: TimeClass[] | undefined): boolean {
      const month = monthOf(archive);
      const played = month && archive !== newest ? entry.months[month] : undefined;
      return !!played && !!classes?.length && !classes.some((c) => played.includes(c));
    },
    /** `asked`: when the request was sent. */
    learn(archive: string, asked: number, played: TimeClass[]): void {
      const month = monthOf(archive);
      // An archive with no games should not be listed: a failed answer, not a fact.
      if (!store || !month || archive === newest || !played.length) return;
      const [y, m] = month.split("/").map(Number);
      if (asked < Date.UTC(y, m) + CHESSCOM_MARGIN) return;
      const classes = [...new Set(played)].sort();
      if (entry.months[month]?.join() === classes.join()) return;
      entry.months[month] = classes;
      write(store, key, entry);
    },
  };
}

// ---------------------------------------------------------------- Lichess

/** One game of the export. `game` is missing when the analysis cannot use it, but it counts towards `max`. */
export interface LichessRow {
  id: string;
  createdAt?: number;
  lastMoveAt?: number;
  game?: GameRecord;
}

interface LichessEntry {
  expires: number;
  /** Consecutive games, newest first, as the export gives them. */
  rows: LichessRow[];
}

/** A finished game is final, but its PGN carries the players' current names and titles. */
export const LICHESS_LIFE = DAY;
/**
 * `since` filters on the start of the game and the export leaves out games in play, so a game that
 * started before the newest stored one can appear later. Up to rapid (base + 40 * increment < 1500 s)
 * a game of 600 plies lasts 6.3 h at most.
 */
export const LICHESS_SETTLED = DAY / 2;
/** The interface asks for 245 at most. */
const LICHESS_ROWS = 300;
/** A classical or correspondence game can last for days or months: with those, or without a filter, no list is kept. */
const BOUNDED: TimeClass[] = ["ultrabullet", "bullet", "blitz", "rapid"];

/**
 * The export sorts by start or by last move, depending on the filters (lila's GameApiV2 reads the
 * database or the search index). Rows in strict order by both are in the same place either way.
 */
const ordered = (rows: LichessRow[]) =>
  rows.every((r, i) => {
    const next = rows[i + 1];
    return !!r.createdAt && !!r.lastMoveAt && (!next || (r.createdAt > (next.createdAt ?? Infinity) && r.lastMoveAt > (next.lastMoveAt ?? Infinity)));
  });

export async function lichessList(store: GameListStore | undefined, username: string, classes: TimeClass[] | undefined, max: number) {
  if (!store || !classes?.length || !classes.every((c) => BOUNDED.includes(c))) return undefined;
  const key = `${gameListPrefix("lichess")}${userKey(username)}|${[...new Set(classes)].sort().join()}`;
  const entry = await read<LichessEntry>(store, key, LICHESS_LIFE);
  const stored = Array.isArray(entry?.rows) ? entry.rows : [];
  // With fewer games than asked for, the full answer is needed anyway.
  const newest = stored.filter((r) => r.game).length >= max ? stored[0]?.createdAt : undefined;
  const since = newest && newest - LICHESS_SETTLED;
  const save = (rows: LichessRow[], expires: number) => {
    if (rows.length && ordered(rows)) write(store, key, { expires, rows: rows.slice(0, LICHESS_ROWS) } as LichessEntry);
  };
  return {
    /** Undefined when nothing useful is stored. */
    since,
    /** `recent` (the answer from `since`) plus the stored games before it, or undefined when they do not fit together. */
    join(recent: LichessRow[]): LichessRow[] | undefined {
      if (!entry || !since) return undefined;
      const now = new Map(recent.map((r) => [r.id, JSON.stringify(r)]));
      const older = stored.filter((r) => r.createdAt! < since);
      // Every stored game from `since` on must come back as it was, or the older ones cannot be trusted either.
      // This also catches an answer cut before it reaches the stored games.
      if (stored.some((r) => r.createdAt! >= since && now.get(r.id) !== JSON.stringify(r))) return undefined;
      const rows = [...recent, ...older];
      if (!ordered(rows)) return undefined;
      save(rows, entry.expires);
      return rows;
    },
    replace: (rows: LichessRow[]) => save(rows, Date.now() + LICHESS_LIFE),
  };
}
