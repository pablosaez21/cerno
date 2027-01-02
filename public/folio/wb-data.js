/* Cerno-Folio workbook: loading the band files and the review schedule. Pure (no DOM), so
 * src/core/__tests__/workbook-ui.test.ts can run it in Node. */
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
  /* ---------- mastery (bands below 1200): a series is repeated until at least MASTERY.share of its
   * positions are right at the first move within MASTERY.seconds, in one pass (research report: Heisman's
   * criterion, 85% in 10-15 s; an opinion, not a finding) ---------- */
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
    const right = ids.filter((id) => p[id] && p[id][0] === 1);
    const fast = ids.filter((id) => p[id] && p[id][0] === 1 && p[id][1] <= MASTERY.seconds).length;
    const need = Math.ceil(MASTERY.share * n - 1e-9);
    const mastered = answered === n && n > 0 && fast >= need;
    if (mastered) store.set(mkey(band, cat, s), true);
    return { n, answered, right, fast, need, mastered, ever: mastered || !!store.get(mkey(band, cat, s), null) };
  }
  /** What "no clue" holds in this band: tactics, dangers, positions with nothing to find; only the kinds present. */
  const KINDS = ["attack", "defense", "nothing"];
  function mixedKinds(items) {
    const kindOf = (it) => { const t = it.tags || []; return t.includes("nothing") ? "nothing" : t.includes("threat") || t.includes("trap") ? "defense" : "attack"; };
    const has = new Set(items.map(kindOf));
    return KINDS.filter((k) => has.has(k));
  }
  /**
   * The source line waits for the answer when it would give it away: puzzle or game in "no clue", and
   * the name of a textbook idea in the bands that do not show the theme beforehand (from 1200).
   */
  const hidesSource = (it, low) => it.category === "mixed" || (!low && !!it.source && it.source.kind === "classic");
  /** A position with nothing to find: how many of its legal moves are right ("most" from two thirds, "many" from one third). */
  const howMany = (n, of) => (n * 3 >= of * 2 ? "most" : n * 3 >= of ? "many" : "several");
  /* ---------- the exercises beside each recommendation of a study (src/core/workbook-plan.ts `sets`) ---------- */
  const STUDY = { size: 6, themed: 4 };
  /** n items spread evenly over a list, so that a short set still runs from easy to hard. */
  const spread = (xs, n) => (xs.length <= n ? xs : Array.from({ length: n }, (_, i) => xs[Math.floor(((i + 0.5) * xs.length) / n)]));
  /** Defence is tagged by what the game's move allowed; the rest, by its solution. */
  const themeOf = (it) => (it.category === "defense" ? it.refutationTags : it.tags) || [];
  /** rank -> its exercises. At most STUDY.themed share the finding's theme, so the theme does not give the answer
   *  away; no exercise is in two sets; the same study and band always give the same sets. */
  function studySets(file, sets) {
    const out = {}, used = new Set();
    for (const s of sets || []) {
      const pool = (file.categories[s.category] || []).filter((it) => !used.has(it.id));
      const themed = spread(pool.filter((it) => themeOf(it).some((x) => s.tags.includes(x))), STUDY.themed);
      const list = [...themed, ...spread(pool.filter((it) => !themeOf(it).some((x) => s.tags.includes(x))), STUDY.size - themed.length)].sort((a, b) => a.k - b.k);
      if (!list.length) continue;
      list.forEach((it) => used.add(it.id));
      out[s.rank] = list;
    }
    return out;
  }
  root.WBData = { createLoader, prepare, howMany, hidesSource, mixedKinds, scheduleMiss, reviewResult, due, studySets, STUDY, passStart, passRecord, passResult, MASTERY, REVIEW_DAYS, REVIEW_DONE, DAY };
})(typeof window !== "undefined" ? window : globalThis);
