/* Cerno-Folio core: settings, i18n, notation, router, chrome, the captioned diagram, figures. */
(function () {
  const M = window.FOLIO_MODEL, I = window.FOLIO_I18N, LBL = window.CERNO_LABELS;
  const F = (window.F = { M });
  const PIECES = "folio/pieces/";

  /* ---------- settings (localStorage, wrapped) ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem("cernod." + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) {
      try { localStorage.setItem("cernod." + k, JSON.stringify(v)); } catch (e) {}
      try { window.CernoApp && window.CernoApp.cloud && window.CernoApp.cloud.notifyStoreWrite(k); } catch (e) {}
    },
  };
  F.store = store;
  const navLang = (navigator.language || "en").toLowerCase().startsWith("es") ? "es" : "en";
  const qs = new URLSearchParams(location.search);
  F.state = {
    lang: qs.get("lang") || store.get("lang", navLang),
    theme: qs.get("theme") || store.get("theme", "light"),
    pieces: store.get("pieces", "merida"),
    board: store.get("board", "print"),
    notation: store.get("notation", "fig"),
    motion: qs.get("motion") || store.get("motion", "auto"),
  };
  F.applySettings = () => {
    const h = document.documentElement, s = F.state;
    h.lang = s.lang;
    if (s.theme === "auto") h.removeAttribute("data-theme"); else h.setAttribute("data-theme", s.theme);
    h.setAttribute("data-board", s.board);
    h.classList.toggle("rm", s.motion === "reduced");
    // html.mo gates every entrance/feedback animation; without it nothing is hidden or moved
    h.classList.toggle("mo", !(s.motion === "reduced" || matchMedia("(prefers-reduced-motion: reduce)").matches) && "IntersectionObserver" in window);
  };
  F.set = (k, v) => { F.state[k] = v; store.set(k, v); F.applySettings(); };
  F.reduced = () => F.state.motion === "reduced" || matchMedia("(prefers-reduced-motion: reduce)").matches;
  F.motionOK = () => document.documentElement.classList.contains("mo");
  try { matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", () => F.applySettings()); } catch (e) {}
  F.piecePath = () => PIECES + F.state.pieces;
  F.applySettings();

  /* ---------- i18n + formatting ---------- */
  F.t = (k, p) => { const s = I[F.state.lang][k] ?? I.en[k] ?? k; return I.fill(s, p); };
  F.lbl = (k, p) => LBL.t(F.state.lang, k, p);
  F.esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nf = {};
  F.n = (x, d = 0) => { if (x == null || !Number.isFinite(+x)) return "–"; const k = F.state.lang + d; nf[k] = nf[k] || new Intl.NumberFormat(F.state.lang, { minimumFractionDigits: d, maximumFractionDigits: d }); return nf[k].format(+x); };
  F.pct = (x01, d = 0) => (x01 == null || !Number.isFinite(+x01) ? "–" : F.state.lang === "es" ? F.n(+x01 * 100, d) + "\u00a0%" : F.n(+x01 * 100, d) + "%");
  // A population's share: a rare move is not one that nobody plays, nor a frequent one unanimous.
  F.chance = (p) => F.pct(p, (p > 0 && p < 0.01) || (p > 0.99 && p < 1) ? 1 : 0);
  F.pctv = (x100, d = 0) => (x100 == null || !Number.isFinite(+x100) ? "–" : F.state.lang === "es" ? F.n(+x100, d) + "\u00a0%" : F.n(+x100, d) + "%");
  const df = {}; // a formatter costs far more than a date: one for each language and shape, as with nf
  F.date = (ms, o = { day: "numeric", month: "short", year: "numeric" }) => { if (ms == null || !Number.isFinite(+ms)) return ""; const k = F.state.lang + JSON.stringify(o); df[k] = df[k] || new Intl.DateTimeFormat(F.state.lang === "es" ? "es-ES" : "en-GB", o); return df[k].format(new Date(+ms)); };
  F.dateShort = (ms) => F.date(ms, { day: "numeric", month: "short" });
  F.clockFmt = (s) => { if (s == null || !Number.isFinite(+s)) return "–"; s = Math.max(0, Math.round(+s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  F.catName = (a) => F.lbl("cat." + a);
  F.findingTitle = (f) => LBL.findingTitle(F.state.lang, f);

  /* ---------- notation ---------- */
  // The move in letters of the page's language: 9…Cxb5
  F.sanText = (san) => {
    if (F.state.lang !== "es") return san;
    const ES = { K: "R", Q: "D", R: "T", B: "A", N: "C" };
    return san.replace(/^([KQRBN])/, (m, p) => ES[p]).replace(/=([QRBN])/, (m, p) => "=" + ES[p]);
  };
  F.san = (san, { cls = "", glyph = "" } = {}) => {
    let s = F.esc(F.state.notation === "fig" ? san : F.sanText(san));
    if (F.state.notation === "fig") {
      s = s.replace(/^([KQRBN])/, (m, p) => `<i class="fg fg-${p}" role="img" aria-label="${p}"></i>`)
        .replace(/=([QRBN])/, (m, p) => `=<i class="fg fg-${p}" role="img" aria-label="${p}"></i>`);
    }
    return `<span class="san ${cls}">${s}${glyph ? `<span class="gl">${glyph}</span>` : ""}</span>`;
  };
  // Move with number, e.g. 19…♖ac8 — single nowrap span
  F.mvn = (ply, san, opts = {}) => {
    const inner = F.san(san, opts).replace(/^<span class="san [^"]*">/, "").replace(/<\/span>$/, "");
    return `<span class="san ${opts.cls || ""}">${M.moveLabel(ply)}${inner}</span>`;
  };
  F.line = (startPly, sans, max = 6) => {
    const out = [];
    sans.slice(0, max).forEach((s, i) => {
      const ply = startPly + i;
      const lab = i === 0 || ply % 2 === 1 ? M.moveLabel(ply) : "";
      const inner = F.san(s).replace(/^<span class="san [^"]*">/, "").replace(/<\/span>$/, "");
      out.push(`<span class="san">${lab}${inner}</span>`);
    });
    return out.join(" ") + (sans.length > max ? " …" : "");
  };
  F.chess = (fen) => { try { return new window.Chess(fen); } catch (e) { return null; } };
  const sanCache = {};
  F.uciSan = (fen, uci) => {
    const k = fen + uci;
    if (sanCache[k]) return sanCache[k];
    const c = F.chess(fen);
    if (!c) return uci;
    const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q" });
    return (sanCache[k] = m ? m.san : uci);
  };

  /* ---------- "(?)": long explanations live behind a tap ---------- */
  F.why = (key, p) => `<details class="why"><summary aria-label="${F.t("why.label")}">(?)</summary><span class="why-b">${F.t(key, p)} <a class="link" href="#/method">${F.t("nav.method")}</a></span></details>`;
  F.themeBtn = () => {
    const night = document.documentElement.getAttribute("data-theme") === "dark" || (F.state.theme === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
    return `<button type="button" class="themebtn" data-theme-toggle aria-pressed="${night}" aria-label="${F.t(night ? "set.theme.light" : "set.theme.dark")}" title="${F.t(night ? "set.theme.light" : "set.theme.dark")}"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="M10 3.5a6.5 6.5 0 0 1 0 13z"/></svg></button>`;
  };
  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-theme-toggle]")) return;
    const night = document.documentElement.getAttribute("data-theme") === "dark" || (F.state.theme === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
    F.themeTo(night ? "light" : "dark");
  });
  // paper ↔ night: every colour eases to its new value in place (bg, ink, rules, pencil, SVG).
  // No snapshot crossfade, so text never doubles; ink and paper meet in the middle and the page dims, then relights.
  F.themeTo = (theme) => {
    const h = document.documentElement;
    if (F.motionOK()) {
      h.classList.add("theming");
      clearTimeout(F._themeT); F._themeT = setTimeout(() => h.classList.remove("theming"), 560);
    }
    F.set("theme", theme);
    const night = h.getAttribute("data-theme") === "dark" || (theme === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.querySelectorAll("[data-theme-toggle]").forEach((b) => {
      const l = F.t(night ? "set.theme.light" : "set.theme.dark");
      b.setAttribute("aria-pressed", night); b.setAttribute("aria-label", l); b.title = l;
    });
    document.querySelectorAll('.opt[data-k="theme"]').forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === theme));
  };
  // language and other whole-page setting changes: one soft crossfade of the whole screen
  F.crossfade = (fn) => {
    if (!document.startViewTransition || !F.motionOK()) return fn();
    const h = document.documentElement;
    h.classList.add("vt-fade");
    try { document.startViewTransition(fn).finished.finally(() => h.classList.remove("vt-fade")); } catch (e) { h.classList.remove("vt-fade"); fn(); }
  };

  /* ---------- toast ---------- */
  let toastT;
  F.toast = (msg) => {
    let el = document.querySelector(".toast");
    if (!el) { el = document.createElement("div"); el.className = "toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
    el.textContent = msg; el.classList.add("in");
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("in"), 1800);
  };

  /* ---------- confirm: one sentence, two buttons, in the export sheet's window ---------- */
  // Resolves true for `yes`; false for `no`, Escape or a click outside.
  F.confirmSheet = ({ text, yes, no }) => new Promise((resolve) => {
    const dlg = document.createElement("dialog");
    dlg.className = "xp xp-ask";
    dlg.setAttribute("aria-labelledby", "xp-ask-t");
    dlg.innerHTML = `<form method="dialog" class="xp-in"><p class="xp-q" id="xp-ask-t">${text}</p>
      <div class="xp-opts"><button class="xp-o" value="no" autofocus>${no}</button><button class="xp-o" value="yes">${yes}</button></div></form>`;
    document.body.appendChild(dlg);
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close("no"); });
    dlg.addEventListener("close", () => { resolve(dlg.returnValue === "yes"); dlg.remove(); });
    dlg.showModal();
  });

  /* ---------- hand-drawn ring for UI words ---------- */
  F.ringSvg = (seed = 1) => {
    let h = seed * 9301 + 49297;
    const r = () => ((h = (h * 9301 + 49297) % 233280) / 233280);
    const pts = [], s0 = r() * 6.28, sw = 6.28 * 1.12;
    for (let i = 0; i <= 28; i++) { const a = s0 + (sw * i) / 28, w = 1 + (i / 28) * 0.08 + Math.sin(a * 3) * 0.02; pts.push([50 + Math.cos(a) * 48 * w, 50 + Math.sin(a) * 44 * w]); }
    const d = "M" + pts.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" L");
    return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="${d}"/></svg>`;
  };

  /* ---------- picker: a listbox on a slip of paper (replaces the native <select>) ----------
   * Button opens a list; the chosen value carries the red pencil ring, redrawn on change.
   * Keys: arrows, Home and End move, Enter/Space choose, Esc/Tab close. Click outside closes. */
  F.picker = (el, onPick) => {
    const btn = el.querySelector(".pick-b"), list = el.querySelector(".pick-l"), hid = el.querySelector("input[type=hidden]");
    const opts = [...list.querySelectorAll("[role=option]")];
    let act = Math.max(0, opts.findIndex((o) => o.getAttribute("aria-selected") === "true"));
    const mark = (i) => { act = i; opts.forEach((o, j) => o.classList.toggle("act", j === i)); list.setAttribute("aria-activedescendant", opts[i].id); };
    const open = () => { el.classList.add("open"); btn.setAttribute("aria-expanded", "true"); mark(Math.max(0, opts.findIndex((o) => o.getAttribute("aria-selected") === "true"))); list.focus({ preventScroll: true }); document.addEventListener("pointerdown", outside, true); };
    const close = (refocus) => { el.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); document.removeEventListener("pointerdown", outside, true); if (refocus) btn.focus({ preventScroll: true }); };
    const outside = (e) => { if (!el.contains(e.target)) close(false); };
    const choose = (i) => {
      const v = +opts[i].dataset.v, was = hid.value;
      opts.forEach((o, j) => { o.setAttribute("aria-selected", j === i); const r = o.querySelector(".ring"); r.innerHTML = o.dataset.v + (j === i ? F.ringSvg(+o.dataset.v) : ""); r.classList.toggle("draw", j === i && String(v) !== was && !F.reduced()); });
      hid.value = v; btn.querySelector(".pick-v").textContent = v; onPick(v);
      setTimeout(() => close(true), String(v) !== was && !F.reduced() ? 240 : 0);
    };
    btn.addEventListener("click", () => (el.classList.contains("open") ? close(true) : open()));
    btn.addEventListener("keydown", (e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); open(); } });
    opts.forEach((o, i) => { o.addEventListener("click", () => choose(i)); o.addEventListener("pointermove", () => mark(i)); });
    list.addEventListener("keydown", (e) => {
      const k = e.key, n = opts.length;
      if (k === "ArrowDown" || k === "ArrowRight") mark(Math.min(n - 1, act + 1));
      else if (k === "ArrowUp" || k === "ArrowLeft") mark(Math.max(0, act - 1));
      else if (k === "Home") mark(0);
      else if (k === "End") mark(n - 1);
      else if (k === "Enter" || k === " ") choose(act);
      else if (k === "Escape") close(true);
      else if (k === "Tab") { close(false); return; }
      else return;
      e.preventDefault();
    });
  };

  /* ---------- router ---------- */
  F.routes = [];
  F.route = (re, fn) => F.routes.push([re, fn]);
  F.go = (hash) => { if (location.hash === hash) F.render(); else location.hash = hash; };
  F.cleanups = [];
  F.onLeave = (fn) => F.cleanups.push(fn);
  let waiting = null;
  F.render = () => {
    const path = decodeURIComponent((location.hash || "#/").slice(1)) || "/";
    // Without a saved analysis only the cover, the wait, the workbook, the single-game review, the account and the settings exist.
    if (M.empty && !/^\/(?:$|cover|analysing|settings|account|profile|workbook|single)/.test(path)) { F.go("#/"); return; }
    F.cleanups.splice(0).forEach((fn) => { try { fn(); } catch (e) {} });
    F.boards.forEach((b) => b.stopLine());
    F.boards = [];
    F.pending = {};
    F.diaCount = 0; F.figCount = 0; F._after = [];
    let html = "", after = null, meta = {};
    for (const [re, fn] of F.routes) {
      const m = path.match(re);
      if (m) { const r = fn(...m.slice(1)); html = r.html; after = r.after; meta = r; break; }
    }
    if (!html) { F.go("#/"); return; }
    const main = document.getElementById("main");
    const prev = F._lastPath;
    const samePage = prev === path;
    // a step inside one set (next exercise, appendix filter, another game) is not a new page: no entrance stagger
    const fam = (x) => { const m = /^\/(exercises|train|appendix|game|position|single\/train|workbook\/(?:study\/\d|[\d-]+\/\w+))\b/.exec(x || ""); return m && m[1]; };
    const step = !samePage && prev != null && fam(prev) && fam(prev) === fam(path);
    // A view transition swaps a frame later. If the page is rendered again before that (its data arrived),
    // the older swap must not land on top of the newer one; its scroll to the top still counts.
    const keep = (samePage || F._keepScroll) && !(waiting && waiting.top);
    const mine = (waiting = { top: !keep });
    F._keepScroll = false;
    const vt = F._vt; F._vt = null;
    let nb = null;
    const swap = () => {
      if (waiting !== mine) return;
      waiting = null;
      main.innerHTML = html;
      F.chrome(meta);
      F.mountAll(main);
      F.flushAfter();
      after && after(main);
      F.footer(meta);
      if (!keep) window.scrollTo(0, 0);
      F.drawIn && F.drawIn(main);
      F.motion && F.motion.mount(main, { entrance: !samePage && !step, path });
      if (vt) { nb = main.querySelector("[data-vt-target]"); if (nb) nb.style.viewTransitionName = "dia"; }
    };
    F._lastPath = path;
    // route change: the old page fades to paper quickly, the new one fades in while its parts rise (motion.js)
    if (document.startViewTransition && F.motionOK() && prev != null && (vt || !samePage)) {
      try {
        const tr = document.startViewTransition(swap);
        tr.finished.finally(() => { if (nb) nb.style.viewTransitionName = ""; });
      } catch (e) { swap(); }
    } else {
      swap();
      if (F.motionOK() && !samePage) { main.classList.remove("fade"); void main.offsetWidth; main.classList.add("fade"); }
    }
  };
  // navigate with a shared-element flight of a diagram (View Transitions)
  F.flyTo = (hash, fromEl) => {
    if (fromEl && document.startViewTransition && F.motionOK()) {
      document.querySelectorAll("[style*='view-transition-name']").forEach((e) => (e.style.viewTransitionName = ""));
      fromEl.style.viewTransitionName = "dia";
      F._vt = { scroll: true };
    }
    location.hash = hash;
  };

  /* ---------- chrome: running head, ribbon, dock ---------- */
  const DOCK = [
    ["contents", "#/contents"],
    ["exercises", "#/exercises"],
    ["games", "#/appendix"],
    ["settings", "#/settings"],
  ];
  F.langSwitch = () => `<div class="lang" role="group" aria-label="${F.t("nav.lang")}"><button type="button" data-lang="en" aria-pressed="${F.state.lang === "en"}">EN</button><span class="bar"></span><button type="button" data-lang="es" aria-pressed="${F.state.lang === "es"}">ES</button></div>`;
  F.chrome = (meta) => {
    document.body.classList.toggle("no-dock", !!meta.noDock);
    document.body.classList.toggle("no-ribbon", !!meta.noRibbon);
    document.body.classList.toggle("has-doors", !!meta.doors);
    document.body.classList.toggle("has-head", !!meta.showWm);
    document.title = (meta.title ? meta.title.replace(/<[^>]+>/g, "") + " · " : "") + "Cerno";
    // running head. Standalone pages with showWm (single-game review and the workbook) keep the Cerno mark
    // on the left, centre the three doors on desktop, and carry a way back to the study (meta.back).
    const rh = document.getElementById("runhead");
    rh.classList.toggle("settings-head", !!meta.hasAccount);
    rh.classList.toggle("branded-head", !!meta.showWm);
    const account = F.accountBtn && !meta.hasAccount ? F.accountBtn() : "";
    const wm = `<a class="wm" href="${M.empty || meta.standalone ? "#/" : "#/contents"}">${F.mark()}Cerno</a>`;
    const exp = F.exportBtn && !meta.standalone ? F.exportBtn("xbtn") : "";
    if (meta.showWm) {
      rh.innerHTML = `${wm}${meta.doors || ""}<div class="rh-r">${meta.back || ""}${account}${exp}${F.langSwitch()}${F.themeBtn()}</div>`;
    } else {
      rh.innerHTML = `${meta.doors ? meta.doors : meta.hideWm ? "<span></span>" : wm}<div class="where">${meta.back || (meta.where ? `<span class="sep">/</span>${meta.where}` : "")}</div>${account}${exp}${F.langSwitch()}${F.themeBtn()}`;
    }
    // dock
    const dock = document.getElementById("dock");
    const di = DOCK.findIndex(([k]) => k === meta.nav), dFrom = F._dockIdx != null && F._dockIdx >= 0 ? F._dockIdx : di;
    dock.innerHTML = DOCK.map(([k, h]) => {
      const on = meta.nav === k;
      return `<a href="${h}" ${on ? 'aria-current="page"' : ""}><span class="dk-ic" aria-hidden="true">${F.icon(k)}</span>${F.t("nav." + k)}</a>`;
    }).join("") + `<span class="dk-ind" aria-hidden="true" style="--i:${Math.max(0, dFrom)}${di < 0 ? ";opacity:0" : ""}"></span>`;
    // the red indicator slides from the previous item to this one
    if (di >= 0 && dFrom !== di) { const ind = dock.lastElementChild; void ind.offsetWidth; ind.style.setProperty("--i", di); }
    F._dockIdx = di;
    // ribbon (desktop)
    const rb = document.getElementById("ribbon");
    const items = [
      ["#/contents", "", F.t("toc.title"), "contents"],
      ...(M.D.card ? [["#/card", "", F.t("pc.title"), "card"]] : []),
      ["#/preface", "", F.t("nav.preface"), "preface"],
      ...M.chapters.map((c) => ["#/chapter/" + c.area, c.no, F.catName(c.area), "ch:" + c.area]),
      ...(M.sections.profile ? [["#/level", "N", F.t("lv.title"), "level"]] : []),
      ["#/clock", "I", F.t("interlude") + ": " + F.t("clk.title").toLowerCase(), "clock"],
      ["#/exercises", "", F.t("nav.exercises"), "exercises", true],
      ["#/appendix", "A", F.t("toc.appA", { n: M.N }), "games"],
      ["#/method", "B", F.t("toc.appB"), "method"],
    ];
    const curIdx = items.findIndex((it) => it[3] === meta.ribbon);
    const fill = curIdx < 0 ? 0 : curIdx / (items.length - 1), fillFrom = F._rbFill ?? fill;
    // One desktop entry point: in the running head on Contents, below the byline while reading.
    const dashboard = meta.ribbon === "contents";
    rb.innerHTML = `<a class="wm" href="#/">${F.mark()}Cerno</a>
      <div class="by">${F.t("brand.sub", { n: M.N, user: `<i>${F.esc(M.user)}</i>` })}</div>
      ${!meta.noRibbon && !dashboard ? account : ""}
      <nav aria-label="${F.t("toc.title")}"><span class="fillline" style="height:calc(100% - 28px);transform:scaleY(${fillFrom})"></span><ol>${items
        .map((it, i) => `<li><a href="${it[0]}" class="${i < curIdx ? "past" : ""} ${it[4] ? "gap" : ""}" ${i === curIdx ? 'aria-current="page"' : ""}><span class="bul">${F.icon(it[3].replace("ch:", ""))}</span><span>${it[1] !== "" ? `<span class="rn">${it[1]}</span>` : ""}${it[2]}</span></a></li>`)
        .join("")}</ol></nav>
      <div class="rb-foot"><a href="#/settings">${F.t("nav.settings")}</a>${F.exportBtn ? F.exportBtn("xbtn") : ""}${F.langSwitch()}${F.themeBtn()}</div>`;
    // the ribbon's ink line grows or shrinks to the new chapter instead of jumping
    if (fillFrom !== fill) { const fl = rb.querySelector(".fillline"); void fl.offsetWidth; fl.style.transform = `scaleY(${fill})`; }
    F._rbFill = fill;
    // desktop running heads
    const dh = document.getElementById("deskhead");
    dh.style.display = meta.noHead ? "none" : "";
    dh.innerHTML = `<div>Cerno · ${F.esc(M.user)}</div><div>${meta.where || ""}${dashboard ? account : ""}</div>`;
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-lang]");
    if (b) F.crossfade(() => { F.set("lang", b.dataset.lang); F._keepScroll = true; F.render(); });
  });
  /* Three doors, three direct routes: Study (#/), Review (#/single) and Exercises (#/workbook). */
  const DOOR_HASH = { top: "#/", single: "#/single", wb: "#/workbook" };
  F.doors = (active = "top") => {
    const door = (id, label) => `<button type="button" data-door="${id}" aria-current="${active === id}">${F.t(label)}</button>`;
    return `<nav class="doors" aria-label="Cerno">${door("top", "cover.door.a")}${door("single", "cover.door.single")}${door("wb", "cover.door.b")}</nav>`;
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-door]");
    if (!b) return;
    const id = b.dataset.door, target = DOOR_HASH[id];
    if (!target) return;
    const hash = location.hash || "#/";
    const already = hash === target || (id === "top" && (hash === "#" || hash === "#/"));
    if (already) scrollTo({ top: 0, behavior: F.reduced() ? "auto" : "smooth" });
    else F.go(target);
  });
  window.addEventListener("scroll", () => { const rh = document.getElementById("runhead"); rh && rh.classList.toggle("scrolled", scrollY > 4); }, { passive: true });

  /* ---------- the captioned diagram ---------- */
  F.boards = [];
  F.pending = {};
  F.diaCount = 0;
  let uid = 0;
  F.pencilFor = (p, mode = "mistake") => {
    if (!p) return {};
    const spec = { seed: p.key || p.fen, ink: [], pencil: [], rings: [] };
    if (mode === "fen") return spec;
    if (p.best && p.best.uci) spec.ink.push({ from: p.best.uci.slice(0, 2), to: p.best.uci.slice(2, 4) });
    else if (p.solution && p.solution.uci[0]) spec.ink.push({ from: p.solution.uci[0].slice(0, 2), to: p.solution.uci[0].slice(2, 4) });
    if (p.played) {
      spec.pencil.push({ from: p.played.uci.slice(0, 2), to: p.played.uci.slice(2, 4) });
      const ring = p.refutation && p.refutation.uci[0] ? p.refutation.uci[0].slice(2, 4) : p.played.uci.slice(2, 4);
      spec.rings.push(ring);
      spec.glyph = { sq: p.played.uci.slice(2, 4), text: M.glyph(p.judgement) || "?", grade: p.grade };
      spec.tone = p.grade; // only the one-game review grades its moves
    }
    return spec;
  };
  // One line: "18…Tg8?? permite 19.Dxe6+. Era mejor 18…Db6+."
  F.capLine = (p) => {
    const L = F.state.lang;
    const played = F.mvn(p.ply, p.played.san, { cls: "bad", glyph: M.glyph(p.judgement) || "?" });
    const bestSan = p.best ? p.best.san : p.solution.san[0];
    const best = F.mvn(p.ply, bestSan);
    if (p.refutation && p.refutation.san[0]) {
      const ref = F.mvn(p.ply + 1, p.refutation.san[0]);
      return L === "es" ? `${played} permite ${ref}. Era mejor ${best}.` : `${played} allows ${ref}. ${best} was better.`;
    }
    return L === "es" ? `${played}. Era mejor ${best}.` : `${played}. ${best} was better.`;
  };
  F.captionFor = (p) => {
    const g = p.game;
    if (!g) return { text: F.capLine(p), src: "" };
    const opponent = F.esc(M.opponent(g).name), date = F.dateShort(g.endTime);
    const loss = `<span class="num">${F.n(p.loss, 1)}</span>`;
    const src = F.state.lang === "es"
      ? `En la partida ${g.no} contra ${opponent}${date ? ` (${date})` : ""}, esta jugada te costó ${loss} puntos de probabilidad de victoria.`
      : `In game ${g.no} against ${opponent}${date ? ` (${date})` : ""}, this move cost you ${loss} points of win probability.`;
    return { text: F.capLine(p), src };
  };
  /* opts: {p, mode, size:'small'|'', caption:true|string, number, tools:string, tap:fn, label, aria, draw:true, pencil, animMs} */
  F.diagram = (opts) => {
    const id = "d" + ++uid;
    const p = opts.p;
    const n = opts.number === false ? null : ++F.diaCount;
    F.pending[id] = opts;
    const orient = p.orientation || "white";
    const files = orient === "white" ? "abcdefgh" : "hgfedcba";
    const ranks = orient === "white" ? "87654321" : "12345678";
    let cap = "";
    if (opts.caption !== false) {
      const toPlay = F.t("toPlay." + (p.turn || p.fen.split(" ")[1]));
      const c = typeof opts.caption === "string" ? { text: opts.caption, src: "" } : p.played ? F.captionFor(p) : { text: "", src: "" };
      cap = `<figcaption><span class="lab">${opts.label || F.t("diagram") + " " + n}</span> ${c.text}${c.src ? `<span class="src">${c.src}</span>` : ""}</figcaption>`;
    }
    const tools = opts.tools ? `<div class="dia-line" data-line="${id}" aria-live="polite"></div><div class="dia-tools">${opts.tools}</div>` : "";
    return `<figure class="dia ${opts.size || ""}" id="fig-${id}"><div class="dia-frame">
      <div class="dia-ranks" aria-hidden="true">${[...ranks].map((r) => `<span>${r}</span>`).join("")}</div>
      <div class="dia-board" data-dia="${id}" ${opts.tap ? 'data-tap="1" role="button" tabindex="0"' : ""} aria-label="${F.esc(opts.aria || (F.t("diagram") + (n ? " " + n : "")))}"></div>
      <div class="dia-files" aria-hidden="true">${[...files].map((f) => `<span>${f}</span>`).join("")}</div>
    </div>${cap}${tools}</figure>`;
  };
  let ios = [];
  F.mountAll = (root) => {
    if (root.id === "main") { ios.forEach((o) => o.disconnect()); ios = []; }
    // red pencil draws when the diagram is well into view, a beat after the diagram itself has risen in
    const io = new IntersectionObserver((ents) => {
      ents.forEach((en) => {
        if (!en.isIntersecting) return;
        io.unobserve(en.target);
        const b = en.target._board;
        if (b && en.target._draw) setTimeout(() => { if (b._lineToken == null && b._pencil && !b.pen.childElementCount) b.redrawPencil(!F.reduced()); }, F.motionOK() ? 220 : 0);
      });
    }, { rootMargin: "0px 0px -18% 0px" });
    ios.push(io);
    root.querySelectorAll("[data-dia]").forEach((el) => {
      const o = F.pending[el.dataset.dia];
      if (!o) return;
      const p = o.p;
      const b = new CernoBoard(el, { pieces: F.piecePath(), orientation: p.orientation || "white", animMs: o.animMs ?? 220 });
      b.setFen(p.fen);
      const spec = o.pencil || F.pencilFor(p, o.mode);
      b.pencil(spec, { draw: false });
      el._board = b;
      el._draw = o.draw !== false;
      if (el._draw && !F.reduced()) { b.pen.innerHTML = ""; b._pencil = spec; io.observe(el); }
      F.boards.push(b);
      o.board = b;
      if (o.tap) {
        const fire = (e) => { o.tap(b, el, e); };
        el.addEventListener("click", fire);
        el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fire(e); } });
      }
      if (o.tools) F.wireDiaTools(root, el.dataset.dia, p);
    });
  };
  F.board = (id) => F.pending[id] && F.pending[id].board;

  /* Replay helpers for a diagram: refutation (what happened) and the better line */
  F.playOn = async (b, p, which, lineEl) => {
    const isRef = which === "ref";
    const seq = isRef ? [p.played.uci, ...(p.refutation ? p.refutation.uci : [])].slice(0, 7) : p.solution.uci.slice(0, 7);
    const sans = isRef ? [p.played.san, ...(p.refutation ? p.refutation.san : [])].slice(0, 7) : p.solution.san.slice(0, 7);
    b.pen.innerHTML = "";
    if (lineEl) lineEl.innerHTML = sans.map((s, i) => {
      const ply = p.ply + i, o = { cls: isRef && i === 0 ? "bad" : "", glyph: isRef && i === 0 ? M.glyph(p.judgement) : i === 0 ? p.mark ?? "!" : "" };
      const html = i === 0 || ply % 2 === 1 ? F.mvn(ply, s, o) : F.san(s, o);
      return `<span data-i="${i}">${html}</span>`;
    }).join(" ");
    const ok = await b.playLine(p.fen, seq, {
      stepMs: F.reduced() ? 900 : 760, startDelay: 200,
      onStep: (i) => { if (!lineEl) return; lineEl.querySelectorAll("[data-i]").forEach((s) => s.classList.toggle("cur", +s.dataset.i === i)); },
    });
    return ok;
  };
  F.resetDia = (b, p, lineEl) => { b.stopLine(); b.setFen(p.fen); b.highlight({}); b.pencil(F.pencilFor(p), { draw: !F.reduced() }); if (lineEl) lineEl.innerHTML = ""; };
  F.wireDiaTools = (root, id, p) => {
    const fig = root.querySelector("#fig-" + id);
    if (!fig) return;
    const b = F.board(id), lineEl = fig.querySelector("[data-line]");
    fig.querySelectorAll("[data-act]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const act = btn.dataset.act;
        fig.querySelectorAll("[data-act]").forEach((x) => { const on = x === btn && act !== "reset"; x.classList.toggle("on", on); x.setAttribute("aria-pressed", on); });
        if (act === "reset") return F.resetDia(b, p, lineEl);
        await F.playOn(b, p, act, lineEl);
      });
    });
  };
  F.diaTools = (p, extra = "") =>
    `<div class="dia-seg" role="group"><button type="button" data-act="ref">${F.t("f.playRef")}</button><button type="button" data-act="best">${F.t("f.playBest")}</button><button type="button" data-act="reset">${F.t("f.reset")}</button></div>${extra ? `<div class="dia-nav">${extra}</div>` : ""}`;

  /* ---------- level helpers ---------- */
  F.levelKey = (p) => (p.outOfScope ? "out" : p.level === "below_level" ? "below" : p.level === "hard" ? "hard" : p.peer ? "mid" : "out");
  F.levelNote = (p) => {
    const k = F.levelKey(p);
    let body = F.t("lvl." + k + ".note");
    if (k === "out" && p.outOfScope) body = F.t("f.outScope", { why: F.t("f.why." + p.outOfScope) });
    return `<aside class="note ${k}"><span class="nt">${F.t("lvl." + k)}</span>${body}</aside>`;
  };
  F.levTag = (k, text) => `<span class="levtag ${k}"><i aria-hidden="true"></i>${text || F.t("lvl." + k)}</span>`;
  F.splitBar = (s) => {
    if (!s || !s.occ) return "";
    const seg = (k, v) => (v > 0 ? `<span class="${k}" style="flex:${v}" title="${F.t("lvl." + k)}: ${v}"></span>` : "");
    return `<div class="split"><div class="bar" role="img" aria-label="${F.esc(F.t("split.legend", s))}">${seg("below", s.below)}${seg("hard", s.hard)}${seg("mid", s.mid)}${seg("out", s.out)}</div>
      <div class="keys">${["below", "hard", "mid", "out"].map((k) => F.levTag(k, `<b>${s[k]}</b>&nbsp;${F.t("lvl." + k).toLowerCase()}`)).join("")}</div></div>`;
  };

  /* ---------- Figures ---------- */
  F.figCount = 0;
  // One short sentence for where an Elo axis needs it: which scale, and what Maia was asked with. Empty when they coincide.
  F.eloScaleNote = () => (M.eloScale.maiaOffset ? F.t("elo.scale", { site: "Chess.com", off: M.eloScale.maiaOffset }) : "");
  // Two series labels at the right end of a chart, each over or under its own line. `a` and `b` are the [top, bottom] each
  // line spans under its label. Of the four arrangements, the one where the least ink is covered.
  F.labelRows = (a, b, top, bottom) => {
    const fit = (v) => Math.max(top + 13, Math.min(bottom - 6, v));
    const clash = ([p, q], [r, s]) => Math.max(0, Math.min(q, s) - Math.max(p, r) + 1);
    let best;
    for (const ya of [a[0] - 9, a[1] + 18].map(fit)) for (const yb of [b[0] - 9, b[1] + 18].map(fit)) {
      const la = [ya - 12, ya + 4], lb = [yb - 12, yb + 4];
      const cost = 3 * clash(la, lb) + clash(la, a) + clash(la, b) + clash(lb, a) + clash(lb, b);
      if (!best || cost < best.cost) best = { cost, rows: [ya, yb] };
    }
    return best.rows;
  };
  // Maia curve: % of Lichess blitz players at each Elo who find a good move; your move in red pencil.
  // The Elo axis is on the scale of the games' source (M.eloScale), as the data gives it.
  F.maiaFigure = (p, { fno, dia, scale = M.eloScale, mover } = {}) => {
    if (!p.curve || !p.curve.curve || p.curve.curve.length < 2) return `<p class="small faint" style="margin-top:14px">${F.t("f.noCurve")}</p>`;
    const id = "mf" + ++uid;
    const n = fno || ++F.figCount;
    const C = p.curve.curve, W = 440, R = 18, B = 50;
    // The one-game drawer (`mover`) sets larger type: its rating callout has a row of its own above the plot.
    const L = mover ? 47 : 40, T = mover ? 50 : 30, H = mover ? 286 : 262;
    const lo = C[0].elo, hi = C[C.length - 1].elo, span = hi - lo || 1;
    const x = (e) => L + ((e - lo) / span) * (W - L - R), y = (v) => T + (1 - v) * (H - T - B);
    const path = (k) => C.map((c, i) => (i ? "L" : "M") + x(c.elo).toFixed(1) + "," + y(c[k]).toFixed(1)).join(" ");
    const area = path("pGood") + ` L${x(hi)},${y(0)} L${x(lo)},${y(0)} Z`;
    const me = M.playerElo(p), ratingLabel = mover ? F.t(mover) : F.t("fig.maia.you");
    const meIn = me != null && me >= lo && me <= hi;
    const meOut = me != null && !meIn;
    const start = me == null ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, me));
    const meLeft = meIn && me > lo + 0.68 * span;
    // round marks 400 apart, whatever the scale's end points are
    const ticks = [];
    for (let e = Math.ceil(lo / 200) * 200; e <= hi; e += 400) ticks.push(e);
    const site = { chesscom: "Chess.com", lichess: "Lichess" }[scale.shown];
    const xAxis = site ? F.t("fig.maia.xAxis", { site }) : F.t("fig.maia.xAxisBare");
    const lastG = C[C.length - 1].pGood;
    // series labels sit at the right end of each line; keep them from colliding with each other
    // each label clears its own line over the whole width it spans, not just at the right end
    const spanY = (k, txt) => {
      const x0 = W - R - txt.length * (mover ? 7.6 : 6.8) - 6;
      const ys = C.filter((c) => x(c.elo) >= x0).map((c) => y(c[k]));
      if (!ys.length) { const yy = y(C[C.length - 1][k]); return [yy, yy]; }
      return [Math.min(...ys), Math.max(...ys)];
    };
    const clampY = (v) => Math.max(T + 10, Math.min(y(0) - 6, v));
    const [gTop, gBot] = spanY("pGood", F.t("fig.maia.find")), [pTop, pBot] = spanY("pPlayed", F.t("fig.maia.played", { san: p.played.san }));
    let gy = clampY(lastG > 0.8 ? gBot + 17 : gTop - 8), py = clampY(pTop - 8 < T ? pBot + 17 : pTop - 8);
    if (Math.abs(gy - py) < 16) py = clampY(gy + (py >= gy ? 16 : -16));
    if (mover) [gy, py] = F.labelRows([gTop, gBot], [pTop, pBot], T, y(0));
    const callout = `${ratingLabel} (${me})`;
    const calloutX = Math.max(L + callout.length * 3.9, Math.min(W - R - callout.length * 3.9, x(Math.max(lo, Math.min(hi, me)))));
    const meMark = meIn
      ? `<g class="mf-me">
        <line x1="${x(me)}" x2="${x(me)}" y1="${T - 2}" y2="${y(0)}" style="stroke:var(--red);stroke-width:1.3;opacity:.75"/>
        <circle cx="${x(me)}" cy="${y(M.curveAt(p.curve, me).pGood)}" r="5" style="fill:var(--red);stroke:var(--paper);stroke-width:2"/>
        ${mover ? `<text x="${calloutX}" y="${T - 9}" text-anchor="middle" class="mf-lbl" style="fill:var(--red)">${callout}</text>`
          : `<text x="${x(me) + (meLeft ? -8 : 8)}" y="${T + 8}" text-anchor="${meLeft ? "end" : "start"}" class="mf-lbl" style="fill:var(--red)">${callout}</text>`}
      </g>`
      : meOut
        ? `<g class="mf-me">
        <text x="${me < lo ? L + 6 : W - R - 6}" y="${mover ? T - 9 : T + 8}" text-anchor="${me < lo ? "start" : "end"}" class="mf-lbl" style="fill:var(--red)">${me < lo ? "← " : ""}${callout}${me > hi ? " →" : ""}</text>
      </g>`
        : "";
    const svg = `<svg viewBox="0 0 ${W} ${H}" class="scrub mfig" data-mf="${id}" role="img" aria-label="${F.esc(F.t("fig.maia.title"))}">
      <defs><pattern id="h${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" style="stroke:var(--ink);stroke-width:.7;opacity:.22"/></pattern></defs>
      <g class="ax mf-ax">
        ${[0, 0.3, 0.7, 1].map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" ${v ? 'stroke-dasharray="2 4"' : 'class="base"'}/><text x="${L - 7}" y="${y(v) + 4}" text-anchor="end">${Math.round(v * 100)}%</text>`).join("")}
        ${ticks.map((e) => `<line class="tk" x1="${x(e)}" x2="${x(e)}" y1="${y(0)}" y2="${y(0) + 4}"/><text x="${x(e)}" y="${y(0) + 19}" text-anchor="middle">${e}</text>`).join("")}
        <text class="axt" x="${L - 7}" y="${mover ? 13 : T - 14}" text-anchor="start">${F.t("fig.maia.yAxis")}</text>
        <text class="axt" x="${L + (W - L - R) / 2}" y="${H - 6}" text-anchor="middle">${F.esc(xAxis)}</text>
      </g>
      <path class="mf-area" d="${area}" fill="url(#h${id})"/>
      <path class="mf-good" d="${path("pGood")}" pathLength="1" style="fill:none;stroke:var(--ink);stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round"/>
      <path class="mf-played" d="${path("pPlayed")}" style="fill:none;stroke:var(--red);stroke-width:2;stroke-dasharray:5 4"/>
      ${meMark}
      <text class="mf-lbl mf-l1" x="${W - R}" y="${gy}" text-anchor="end" style="fill:var(--ink)">${F.t("fig.maia.find")}</text>
      <text class="mf-lbl mf-l2" x="${W - R}" y="${py}" text-anchor="end" style="fill:var(--red)">${F.esc(F.t("fig.maia.played", { san: p.played.san }))}</text>
      <g class="cur" style="display:none"><line y1="${T}" y2="${y(0)}" style="stroke:var(--ink-detail);stroke-width:1"/><circle r="4" style="fill:var(--ink);stroke:var(--paper);stroke-width:1.5"/></g>
      <rect x="${L}" y="0" width="${W - L - R}" height="${H}" fill="transparent"/>
    </svg>`;
    F.after(() => {
      const el = document.querySelector(`[data-mf="${id}"]`);
      if (!el) return;
      // entrance: the curve draws itself, the area and labels fade up out of a soft blur. Once, when it scrolls into view.
      if (F.reduced() || !("IntersectionObserver" in window)) el.classList.add("in", "still");
      else {
        const io = new IntersectionObserver((en) => { if (en.some((e) => e.isIntersecting)) { io.disconnect(); requestAnimationFrame(() => el.classList.add("in")); } }, { threshold: 0.3 });
        io.observe(el);
      }
      const ro = el.closest("figure").querySelector(".readout"), cur = el.querySelector(".cur");
      const lists = new Intl.ListFormat(F.state.lang);
      const show = (elo, user, rest) => {
        const clamped = Math.max(lo, Math.min(hi, elo));
        const c = M.curveAt(p.curve, clamped);
        const bd = dia && F.board(dia);
        if (bd && user) {
          // the ladder: Maia's three likeliest moves for this rating, drawn on the diagram (thicker = more players)
          bd.stopLine(); bd.setFen(p.fen); bd.highlight({});
          bd.maia((c.top || []).slice(0, 3).map(([u, pr]) => ({ from: u.slice(0, 2), to: u.slice(2, 4), color: u === p.played.uci ? "var(--pen-red)" : "var(--pen-ink)", w: 5 + pr * 20, o: 0.35 + pr * 0.6 })));
          const fig = document.getElementById("fig-" + dia), ln = fig && fig.querySelector("[data-line]");
          if (ln) ln.innerHTML = `<span class="faint">${F.t("fig.maia.onBoard", { elo: c.topElo })}</span>`;
        }
        const tops = lists.format((c.top || []).slice(0, 3).map(([u, pr]) => `${F.san(F.uciSan(p.fen, u), { cls: u === p.played.uci ? "bad" : "" })} (${F.pct(pr)})`));
        ro.innerHTML = `<b>${F.t("fig.maia.at", { elo: Math.round(c.elo) })}</b>, ${F.state.lang === "es" ? "el " : ""}${F.chance(c.pGood)} ${F.t("fig.maia.find")} ${F.state.lang === "es" ? "y el" : "and"} ${F.chance(c.pPlayed)} ${F.esc(F.t("fig.maia.played", { san: "" }))}${F.san(p.played.san, { cls: "bad" })}.${tops ? `<br><span class="faint">${F.t("fig.maia.top")} ${tops}.</span>` : ""}`;
        cur.style.display = rest ? "none" : ""; cur.querySelector("line").setAttribute("x1", x(clamped)); cur.querySelector("line").setAttribute("x2", x(clamped));
        cur.querySelector("circle").setAttribute("cx", x(clamped)); cur.querySelector("circle").setAttribute("cy", y(c.pGood));
      };
      const fromEv = (e) => { const r = el.getBoundingClientRect(); const px = ((e.clientX - r.left) / r.width) * W; return Math.max(lo, Math.min(hi, lo + ((px - L) / (W - L - R)) * span)); };
      let down = false;
      el.addEventListener("pointerdown", (e) => { down = true; el.setPointerCapture(e.pointerId); show(fromEv(e), true); });
      el.addEventListener("pointermove", (e) => { if (down) show(fromEv(e), true); else if (e.pointerType === "mouse") show(fromEv(e)); });
      el.addEventListener("pointerup", () => (down = false));
      // at rest the red "you" mark is the reading; the cursor only shows while pointing (none drawn when the game has no rating)
      show(start, false, true);
      el.addEventListener("pointerleave", (e) => { if (!down && e.pointerType === "mouse") cur.style.display = "none"; });
    });
    return `<figure class="fig maia"><div class="ft"><span class="fno">${F.t("figure")} ${n}</span>${F.t("fig.maia.title")}</div>${svg}
      <div class="readout" aria-live="polite"></div>
      <figcaption>${mover ? F.t("sg.lowerBound") : F.why("fig.maia.why", { scale: F.eloScaleNote() })}</figcaption></figure>`;
  };
  // queue of after-mount hooks used by figure builders
  F._after = [];
  F.after = (fn) => F._after.push(fn);
  F.flushAfter = () => F._after.splice(0).forEach((fn) => fn());

  /* ---------- footer: checkered band, colophon, ASCII ex libris ---------- */
  F.asciiBoard = (fen, hl = []) => {
    const { map } = CernoBoard.parseFen(fen);
    const lines = [];
    lines.push("    +------------------------+");
    for (let r = 8; r >= 1; r--) {
      let row = "  " + r + " |";
      for (let f = 0; f < 8; f++) {
        const sq = "abcdefgh"[f] + r, pc = map[sq], dark = (f + r) % 2 === 1;
        let ch = pc ? (pc[0] === "w" ? pc[1] : pc[1].toLowerCase()) : dark ? ":" : " ";
        const cell = " " + ch + " ";
        row += hl.includes(sq) ? `<span class="r">${cell}</span>` : !pc && dark ? `<span class="d">${cell}</span>` : cell;
      }
      lines.push(row + "|");
    }
    lines.push("    +------------------------+");
    lines.push("      a  b  c  d  e  f  g  h  ");
    return lines;
  };
  F.exLibris = (g, fen, hl) => {
    const W = 38;
    const pad = (s, vis) => { const l = vis ?? s.replace(/<[^>]+>/g, "").length; const left = Math.floor((W - l) / 2); return " ".repeat(Math.max(0, left)) + s + " ".repeat(Math.max(0, W - l - left)); };
    const out = [];
    out.push(" ." + "-".repeat(W) + ".");
    out.push(" |" + " ".repeat(W) + "|");
    out.push(" |" + pad("E X   L I B R I S") + "|");
    out.push(" |" + pad("· · ·") + "|");
    F.asciiBoard(fen, hl).forEach((ln) => out.push(" |" + pad(ln, ln.replace(/<[^>]+>/g, "").length + 0) + "|"));
    out.push(" |" + " ".repeat(W) + "|");
    if (g.classic) {
      out.push(" |" + pad("P. Morphy") + "|");
      out.push(" |" + pad(F.state.lang === "es" ? "París 1858 · 17 jugadas" : "Paris 1858 · 17 moves") + "|");
    } else {
      out.push(" |" + pad(M.user) + "|");
      out.push(" |" + pad(M.N + (F.state.lang === "es" ? " partidas · " : " games · ") + M.D.sample.playerMoves + (F.state.lang === "es" ? " jugadas" : " moves")) + "|");
    }
    const tag = g.classic ? "C E R N O" : "C E R N O  ·  " + new Date(M.D.sample.to).getFullYear();
    out.push(" |" + pad(tag) + "|");
    out.push(" |" + " ".repeat(W) + "|");
    out.push(" '" + "-".repeat(W) + "'");
    return out.join("\n");
  };
  // Before any study is saved (the cover on a first visit) the footer's ex libris and lettering use a
  // classic game in the public domain: Morphy's "Opera game", Paris 1858, mate on move 17.
  // Written out move by move (move, squares, position after it): playing it again took an old phone 60 ms of the page change. A test plays it.
  const OPERA = [
    "e4 e2e4 rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1",
    "e5 e7e5 rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2",
    "Nf3 g1f3 rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2",
    "d6 d7d6 rnbqkbnr/ppp2ppp/3p4/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3",
    "d4 d2d4 rnbqkbnr/ppp2ppp/3p4/4p3/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq d3 0 3",
    "Bg4 c8g4 rn1qkbnr/ppp2ppp/3p4/4p3/3PP1b1/5N2/PPP2PPP/RNBQKB1R w KQkq - 1 4",
    "dxe5 d4e5 rn1qkbnr/ppp2ppp/3p4/4P3/4P1b1/5N2/PPP2PPP/RNBQKB1R b KQkq - 0 4",
    "Bxf3 g4f3 rn1qkbnr/ppp2ppp/3p4/4P3/4P3/5b2/PPP2PPP/RNBQKB1R w KQkq - 0 5",
    "Qxf3 d1f3 rn1qkbnr/ppp2ppp/3p4/4P3/4P3/5Q2/PPP2PPP/RNB1KB1R b KQkq - 0 5",
    "dxe5 d6e5 rn1qkbnr/ppp2ppp/8/4p3/4P3/5Q2/PPP2PPP/RNB1KB1R w KQkq - 0 6",
    "Bc4 f1c4 rn1qkbnr/ppp2ppp/8/4p3/2B1P3/5Q2/PPP2PPP/RNB1K2R b KQkq - 1 6",
    "Nf6 g8f6 rn1qkb1r/ppp2ppp/5n2/4p3/2B1P3/5Q2/PPP2PPP/RNB1K2R w KQkq - 2 7",
    "Qb3 f3b3 rn1qkb1r/ppp2ppp/5n2/4p3/2B1P3/1Q6/PPP2PPP/RNB1K2R b KQkq - 3 7",
    "Qe7 d8e7 rn2kb1r/ppp1qppp/5n2/4p3/2B1P3/1Q6/PPP2PPP/RNB1K2R w KQkq - 4 8",
    "Nc3 b1c3 rn2kb1r/ppp1qppp/5n2/4p3/2B1P3/1QN5/PPP2PPP/R1B1K2R b KQkq - 5 8",
    "c6 c7c6 rn2kb1r/pp2qppp/2p2n2/4p3/2B1P3/1QN5/PPP2PPP/R1B1K2R w KQkq - 0 9",
    "Bg5 c1g5 rn2kb1r/pp2qppp/2p2n2/4p1B1/2B1P3/1QN5/PPP2PPP/R3K2R b KQkq - 1 9",
    "b5 b7b5 rn2kb1r/p3qppp/2p2n2/1p2p1B1/2B1P3/1QN5/PPP2PPP/R3K2R w KQkq b6 0 10",
    "Nxb5 c3b5 rn2kb1r/p3qppp/2p2n2/1N2p1B1/2B1P3/1Q6/PPP2PPP/R3K2R b KQkq - 0 10",
    "cxb5 c6b5 rn2kb1r/p3qppp/5n2/1p2p1B1/2B1P3/1Q6/PPP2PPP/R3K2R w KQkq - 0 11",
    "Bxb5+ c4b5 rn2kb1r/p3qppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/R3K2R b KQkq - 0 11",
    "Nbd7 b8d7 r3kb1r/p2nqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/R3K2R w KQkq - 1 12",
    "O-O-O e1c1 r3kb1r/p2nqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR3R b kq - 2 12",
    "Rd8 a8d8 3rkb1r/p2nqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR3R w k - 3 13",
    "Rxd7 d1d7 3rkb1r/p2Rqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2K4R b k - 0 13",
    "Rxd7 d8d7 4kb1r/p2rqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2K4R w k - 0 14",
    "Rd1 h1d1 4kb1r/p2rqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR4 b k - 1 14",
    "Qe6 e7e6 4kb1r/p2r1ppp/4qn2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 2 15",
    "Bxd7+ b5d7 4kb1r/p2B1ppp/4qn2/4p1B1/4P3/1Q6/PPP2PPP/2KR4 b k - 0 15",
    "Nxd7 f6d7 4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16",
    "Qb8+ b3b8 1Q2kb1r/p2n1ppp/4q3/4p1B1/4P3/8/PPP2PPP/2KR4 b k - 1 16",
    "Nxb8 d7b8 1n2kb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2KR4 w k - 0 17",
    "Rd8# d1d8 1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5 b k - 1 17",
  ];
  let classic = null;
  F.classicGame = () => {
    if (classic) return classic;
    const plies = OPERA.map((row) => { const [san, uci, ...fen] = row.split(" "); return { san, uci, fen: fen.join(" ") }; });
    return (classic = { id: "classic:opera-1858", classic: true, startFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", plies, color: "white", result: "win", white: { name: "Morphy" }, black: { name: "Brunswick, Isouard" } });
  };
  F.footer = (meta) => {
    const ft = document.getElementById("colophon");
    // The cover comes before any analysis: no ex libris of a study, and the tail lettered with the classic game.
    const cover = !!meta.coverFoot;
    const own = !M.empty && !meta.standalone; // a standalone page closes with the classic game, not with the study
    const g = meta.footGame || (own ? M.bestGame : F.classicGame());
    if (meta.noFooter || (!g && !cover)) { ft.innerHTML = ""; return; }
    const close = (cls, middle, classic) => {
      ft.innerHTML = `<div class="foot${cls}">
      <div class="checker" aria-hidden="true">${"<i></i>".repeat(32)}</div>
      ${middle}
      <div class="foot-end"><span>${F.t("foot.line")}</span><a href="#" data-top>${F.t("foot.top")}</a></div>
      ${F.asciiTail ? F.asciiTail({ classic }) : ""}
    </div>`;
      F.mountTail && F.mountTail(ft);
      ft.querySelector("[data-top]").addEventListener("click", (e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: F.reduced() ? "auto" : "smooth" }); });
    };
    if (cover) return close(" foot-cover", "", true);
    const best = !meta.footGame && !g.classic;
    const last = g.plies[g.plies.length - 1];
    const fen = last.fen, hl = [last.uci.slice(0, 2), last.uci.slice(2, 4)];
    const resTxt = g.result === "draw" ? F.t("res.d") : M.pgnResult(g) === "1–0" ? F.t("res.w") : F.t("res.b");
    const cap = g.classic
      ? F.t("foot.asciiCapClassic")
      : best
      ? F.t("foot.asciiCapBest", { acc: F.pctv(g.accuracy, 1), mv: Math.ceil(g.plies.length / 2), w: F.esc(g.white.name), b: F.esc(g.black.name), date: F.date(g.endTime) })
      : F.t("foot.asciiCap", { w: F.esc(g.white.name), b: F.esc(g.black.name), date: F.date(g.endTime), res: resTxt });
    close("", `<div class="exlibris" role="button" tabindex="0" aria-label="${F.esc(cap.replace(/<[^>]+>/g, ""))}"><pre aria-hidden="true">${F.exLibris(g, fen, hl)}</pre><p class="cap">${cap}</p></div>`, !own);
    const ex = ft.querySelector(".exlibris"), pre = ex.querySelector("pre");
    let tok = 0;
    const replay = async () => {
      const my = ++tok;
      const k = Math.min(16, g.plies.length);
      const start = g.plies.length - k;
      for (let i = start - 1; i < g.plies.length; i++) {
        if (my !== tok) return;
        const f = i < 0 ? g.startFen : g.plies[i].fen;
        const h = i < start ? [] : [g.plies[i].uci.slice(0, 2), g.plies[i].uci.slice(2, 4)];
        pre.innerHTML = F.exLibris(g, f, h);
        await new Promise((r) => setTimeout(r, i < start ? 600 : F.reduced() ? 700 : 420));
      }
    };
    ex.addEventListener("click", replay);
    // the plate replays the game's last moves once, the first time it scrolls into view
    if (!F.reduced() && "IntersectionObserver" in window) {
      const io2 = new IntersectionObserver((en) => { if (en[0].isIntersecting) { io2.disconnect(); setTimeout(replay, 300); } }, { threshold: 0.6 });
      io2.observe(pre);
      F.onLeave(() => io2.disconnect());
    }
    ex.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); replay(); } });
  };
})();
