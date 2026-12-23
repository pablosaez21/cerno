/* Cerno-Folio workbook: loading the band files and the review schedule. Pure (no DOM), so
 * src/core/__tests__/workbook-data.test.ts can run it in Node. */
(function (root) {
  /* ---------- loading: each file is "loading", "ready" or "error", never half ---------- */
  function createLoader(fetchJson) {
    const S = { index: null, bands: {}, why: {}, err: {}, pending: {} }, waiter = {}, asked = {};
    function get(key, url, onSettle) {
      if (key === "index" ? S.index : S.bands[key]) return "ready";
      if (S.err[key]) return "error";
      if (onSettle) waiter[key] = onSettle; // the last page to ask is the one told
      if (!S.pending[key]) {
        S.pending[key] = Promise.resolve()
          .then(() => fetchJson(url))
          .then((j) => { if (key === "index") S.index = j; else S.bands[key] = prepare(j); })
          .catch((e) => { S.err[key] = String(e && e.message ? e.message : e); })
          .then(() => { delete S.pending[key]; const f = waiter[key]; delete waiter[key]; f && f(); });
      }
      return "loading";
    }
    return {
      S,
      index: (onSettle) => get("index", "index.json", onSettle),
      band: (id, onSettle) => get(id, id + ".json", onSettle),
      /** The band file in memory: resolves when it is ready or has failed. A past failure is tried again. */
      load(id) { delete S.err[id]; get(id, id + ".json"); return S.pending[id] || Promise.resolve(); },
      /** The written explanations of a band: resolves to its texts by exercise, or to null when they cannot be had. */
      why(id, lang) {
        const k = id + "." + lang;
        if (S.why[k]) return Promise.resolve(S.why[k]);
        return (asked[k] = asked[k] || Promise.resolve().then(() => fetchJson("why/" + k + ".json")).then((j) => (S.why[k] = j.items || null)).catch(() => null).then((v) => { delete asked[k]; return v; }));
      },
      /** Forget a failure so the next call tries again. */
      retry(id) { delete S.err[id || "index"]; },
    };
  }
  function prepare(file) {
    if (!file || typeof file !== "object" || !file.categories) throw new Error("bad band file");
    for (const [cat, items] of Object.entries(file.categories)) items.forEach((it, i) => { it.category = it.category || cat; it.k = i + 1; it.band = file.band; });
    return file;
  }

  /* ---------- review: a position missed at the first try comes back after REVIEW_DAYS, at a fixed
   * interval, until it is solved REVIEW_DONE times in a row ---------- */
  const DAY = 864e5, REVIEW_DAYS = 3, REVIEW_DONE = 2;
  const rkey = (band, id) => `wb.rev.${band}.${id}`;
  function scheduleMiss(store, band, id, now) {
    if (!store.get(rkey(band, id), null)) store.set(rkey(band, id), { due: now + REVIEW_DAYS * DAY, ok: 0 });
  }
  function reviewResult(store, band, id, ok, now) {
    const r = store.get(rkey(band, id), null);
    if (!r) return;
    if (ok && r.ok + 1 >= REVIEW_DONE) return store.set(rkey(band, id), null);
    store.set(rkey(band, id), { due: now + REVIEW_DAYS * DAY, ok: ok ? r.ok + 1 : 0 });
  }
  /** Items of a band file that are due, in category order then position. */
  function due(store, file, now) {
    const out = [];
    for (const items of Object.values(file.categories)) for (const it of items) { const r = store.get(rkey(file.band, it.id), null); if (r && r.due <= now) out.push(it); }
    return out;
  }
  function pending(store, file) {
    let n = 0;
    for (const items of Object.values(file.categories)) for (const it of items) if (store.get(rkey(file.band, it.id), null)) n++;
    return n;
  }
  /* ---------- mastery (bands below 1200): a series is repeated until at least MASTERY.share of its
   * positions are right at the first move within MASTERY.seconds, in one pass (src/core/library.ts) ---------- */
  const MASTERY = { share: 0.85, seconds: 15 };
  const pkey = (band, cat, s) => `wb.pass.${band}.${cat}.${s}`;
  const mkey = (band, cat, s) => `wb.mastered.${band}.${cat}.${s}`;
  function passStart(store, band, cat, s) { store.set(pkey(band, cat, s), {}); }
  /** The first answer to a position in the current pass: right or not, and the seconds it took. */
  function passRecord(store, band, cat, s, id, ok, secs) {
    const p = store.get(pkey(band, cat, s), null) || {};
    if (p[id]) return;
    p[id] = [ok ? 1 : 0, Math.round(secs * 10) / 10];
    store.set(pkey(band, cat, s), p);
  }
  function passResult(store, band, cat, s, ids) {
    const p = store.get(pkey(band, cat, s), null) || {};
    const n = ids.length, answered = ids.filter((id) => p[id]).length;
    const fast = ids.filter((id) => p[id] && p[id][0] === 1 && p[id][1] <= MASTERY.seconds).length;
    const need = Math.ceil(MASTERY.share * n - 1e-9);
    const mastered = answered === n && n > 0 && fast >= need;
    if (mastered) store.set(mkey(band, cat, s), true);
    return { n, answered, fast, need, mastered, ever: mastered || !!store.get(mkey(band, cat, s), null) };
  }
  /* ---------- a category's one-line description, from the band's own items (never a fixed claim) ---------- */
  const solverMoves = (it) => Math.ceil(((it.line && it.line.length) || 1) / 2);
  const fullmove = (fen) => +String(fen).split(" ")[5] || 1;
  /** Tags carried by at least `share` of the items, most frequent first, at most `max`. */
  function commonTags(items, share, max, skip) {
    const n = {};
    for (const it of items) for (const tg of new Set(it.tags || [])) if (!skip.includes(tg)) n[tg] = (n[tg] || 0) + 1;
    return Object.keys(n).filter((k) => n[k] >= share * items.length).sort((a, b) => n[b] - n[a] || (a < b ? -1 : 1)).slice(0, max);
  }
  /**
   * What the page may say about a category in this band: `key` picks the sentence, `p` fills it,
   * every part computed from the items (move counts, frequent themes, sources, tablebase verdicts).
   */
  function describe(cat, items) {
    items = items || [];
    if (!items.length) return { key: cat, p: {} };
    if (cat === "attack") {
      const m = items.map(solverMoves);
      return { key: "attack", p: { lo: Math.min(...m), hi: Math.max(...m), themes: commonTags(items, 0.25, 3, []) } };
    }
    if (cat === "defense") return { key: items.every((it) => it.source && it.source.kind === "game") ? "defense" : "defenseAny", p: {} };
    if (cat === "endgame") return { key: items.every((it) => it.verdict) ? "endgame" : "endgameAny", p: { classics: items.filter((it) => it.source && it.source.kind === "classic").length, mates: items.filter((it) => it.mateIn).length } };
    if (cat === "mixed") {
      const kindOf = (it) => { const t = it.tags || []; return t.includes("nothing") ? "nothing" : t.includes("threat") || t.includes("trap") ? "defense" : "attack"; };
      const counts = { attack: 0, defense: 0, nothing: 0 };
      for (const it of items) counts[kindOf(it)]++;
      return { key: "mixed", p: { kinds: ["attack", "defense", "nothing"].filter((k) => counts[k]), counts } };
    }
    if (cat === "strategy") {
      const ns = [...new Set(items.map((it) => (it.options || []).length))];
      return { key: ns.length === 1 ? "strategy" : "strategyAny", p: { n: ns[0] } };
    }
    if (cat === "opening") return { key: "opening", p: { m: Math.max(...items.map((it) => fullmove(it.fen))) } };
    return { key: cat, p: {} };
  }
  /**
   * The source line waits for the answer when it would give it away: puzzle or game in "no clue", and
   * the name of a textbook idea in the bands that do not show the theme beforehand (from 1200).
   */
  const hidesSource = (it, low) => it.category === "mixed" || (!low && !!it.source && it.source.kind === "classic");
  /** A position with nothing to find: how many of its legal moves are right ("most" from two thirds, "many" from one third). */
  const howMany = (n, of) => (n * 3 >= of * 2 ? "most" : n * 3 >= of ? "many" : "several");
  root.WBData = { createLoader, prepare, howMany, hidesSource, scheduleMiss, reviewResult, due, pending, passStart, passRecord, passResult, describe, MASTERY, REVIEW_DAYS, REVIEW_DONE, DAY };
})(typeof window !== "undefined" ? window : globalThis);
