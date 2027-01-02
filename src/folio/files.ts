// The interface's files (public/folio/) and the URL each one is loaded from.

/** Load order matters: each script reads the globals the previous ones set. */
export const FOLIO_SCRIPTS = ["vendor/chess.min.js", "labels.js", "board-folio.js", "i18n.js", "model.js", "core.js", "icons.js", "motion.js", "views.js", "train.js", "single.js", "wb-judge.js", "wb-data.js", "wb-art.js", "wb-scene.js", "turk.js", "opera.js", "column.js", "workbook.js", "sieve.js", "cerno.js", "card.js", "ascii.js", "export.js", "account.js"];
export const FOLIO_STYLES = ["styles.css", "figurines.css"];
export const FONTS_URL = "https://fonts.googleapis.com/css2?family=Literata:ital,opsz,wght@0,7..72,300..700;1,7..72,300..700&family=Funnel+Sans:wght@400..600&family=IBM+Plex+Mono:wght@400;500&display=swap";

// Set by next.config.ts in a production build: file -> URL with the hash of its content.
const VERSIONED: Record<string, string> = JSON.parse(process.env.FOLIO_URLS ?? "{}");
export const folioUrl = (file: string): string => VERSIONED[file] ?? `folio/${file}`;
