/* Cerno: sign-in sheet, Settings byline and profile with the study archive.
 * The book and workbook stay fully local when cloud sync isn't configured. */
(function () {
  const F = window.F, I = window.FOLIO_I18N, cloud = window.CernoApp?.cloud;
  if (!cloud?.state.enabled) return;
  const st = cloud.state, t = F.t, esc = F.esc;
  const copy = (key) => esc(t("acct." + key));

  Object.assign(I.en, {
    "acct.nav": "Your profile",
    "acct.join": "Sign in",
    "acct.title": "Sign in or create an account",
    "acct.intro": "Keep your analyses and exercise progress in sync across devices.",
    "acct.google": "Continue with Google",
    "acct.or": "or",
    "acct.email": "Email",
    "acct.emailPh": "you@example.com",
    "acct.continue": "Send sign-in link",
    "acct.inbox": "Check your email",
    "acct.codeSent": "Open the link or enter the 6-digit code sent to {email}.",
    "acct.code": "6-digit code",
    "acct.verify": "Verify code",
    "acct.change": "Change email",
    "acct.status.loading": "Checking session…",
    "acct.status.syncing": "Syncing…",
    "acct.status.synced": "Synced",
    "acct.status.offline": "Offline · saved locally",
    "acct.status.error": "Sync error",
    "acct.status.needs_choice": "Sync paused",
    "acct.syncNow": "Sync now",
    "acct.openProfile": "Open profile and archive",
    "acct.new": "New analysis",
    "acct.handles": "Default chess accounts",
    "acct.username": "Username",
    "acct.save": "Save",
    "acct.history": "Analysis archive",
    "acct.historyEmpty": "Your first synced analysis will appear here.",
    "acct.analyse": "Analyse my games",
    "acct.active": "Active study",
    "acct.open": "Open study",
    "acct.record": "{win} W · {draw} D · {loss} L",
    "acct.moves": (p) => `${F.n(p.n)} ${p.n === 1 ? "move" : "moves"} by you`,
    "acct.axes": "Performance against opponents in the same games",
    "acct.gap": "Elo gap",
    "acct.ci": "95% CI",
    "acct.detectable": "Detectable gap",
    "acct.quiet": "Quiet positions",
    "acct.findings": "Top findings",
    "acct.evidence": (p) => `${p.n} ${p.n === 1 ? "example" : "examples"}`,
    "acct.recs": "Recommendations",
    "acct.device": "Account and device",
    "acct.games": (p) => `${p.n} ${p.n === 1 ? "game" : "games"}`,
    "acct.signOut": "Sign out",
    "acct.signOutClear": "Clear this device",
    "acct.forgetLocalAsk": "Sign out and clear this device’s study, progress and cache? Your account will stay intact.",
    "acct.clear": "Clear device",
    "acct.delete": "Delete account",
    "acct.deleteAsk": "Permanently delete your account, studies and progress? This will also clear this device.",
    "acct.deleteNo": "Cancel",
    "acct.deleted": "Account deleted",
    "acct.dataNoteCloud": "The engine runs locally and keeps its cache here.",
    "acct.studySyncedToast": "A newer study is ready in your profile.",
    "acct.conflictTitle": "Choose what to keep",
    "acct.conflictBody": "This device has data from another account.",
    "acct.conflictCloud": "Replace local data with cloud data",
    "acct.conflictMerge": "Merge into this account",
  });

  Object.assign(I.es, {
    "acct.nav": "Tu perfil",
    "acct.join": "Entrar",
    "acct.title": "Iniciar sesión o crear cuenta",
    "acct.intro": "Sincroniza tus análisis y tu progreso en los ejercicios entre dispositivos.",
    "acct.google": "Continuar con Google",
    "acct.or": "o",
    "acct.email": "Correo electrónico",
    "acct.emailPh": "tu@correo.com",
    "acct.continue": "Enviar enlace de acceso",
    "acct.inbox": "Revisa tu correo",
    "acct.codeSent": "Abre el enlace o escribe el código de 6 dígitos enviado a {email}.",
    "acct.code": "Código de 6 dígitos",
    "acct.verify": "Verificar código",
    "acct.change": "Cambiar correo",
    "acct.status.loading": "Comprobando sesión…",
    "acct.status.syncing": "Sincronizando…",
    "acct.status.synced": "Sincronizado",
    "acct.status.offline": "Sin conexión · guardado local",
    "acct.status.error": "Error de sincronización",
    "acct.status.needs_choice": "Sincronización en pausa",
    "acct.syncNow": "Sincronizar",
    "acct.openProfile": "Abrir perfil y archivo",
    "acct.new": "Nuevo análisis",
    "acct.handles": "Cuentas de ajedrez habituales",
    "acct.username": "Usuario",
    "acct.save": "Guardar",
    "acct.history": "Archivo de análisis",
    "acct.historyEmpty": "Aquí aparecerá tu primer análisis sincronizado.",
    "acct.analyse": "Analizar mis partidas",
    "acct.active": "Estudio activo",
    "acct.open": "Abrir estudio",
    "acct.record": "{win} V · {draw} T · {loss} D",
    "acct.moves": (p) => `${F.n(p.n)} ${p.n === 1 ? "jugada tuya" : "jugadas tuyas"}`,
    "acct.axes": "Rendimiento frente a tus rivales de las mismas partidas",
    "acct.gap": "Dif. de Elo",
    "acct.ci": "IC del 95 %",
    "acct.detectable": "Diferencia detectable",
    "acct.quiet": "Posiciones tranquilas",
    "acct.findings": "Hallazgos principales",
    "acct.evidence": (p) => `${p.n} ${p.n === 1 ? "ejemplo" : "ejemplos"}`,
    "acct.recs": "Recomendaciones",
    "acct.device": "Cuenta y dispositivo",
    "acct.games": (p) => `${p.n} ${p.n === 1 ? "partida" : "partidas"}`,
    "acct.signOut": "Cerrar sesión",
    "acct.signOutClear": "Limpiar este dispositivo",
    "acct.forgetLocalAsk": "¿Cerrar sesión y borrar el estudio, el progreso y la caché de este dispositivo? Tu cuenta seguirá intacta.",
    "acct.clear": "Limpiar",
    "acct.delete": "Borrar cuenta",
    "acct.deleteAsk": "¿Borrar para siempre tu cuenta, tus estudios y tu progreso? También se limpiará este dispositivo.",
    "acct.deleteNo": "Cancelar",
    "acct.deleted": "Cuenta borrada",
    "acct.dataNoteCloud": "El motor analiza y guarda su caché en este dispositivo.",
    "acct.studySyncedToast": "Hay un estudio más reciente en tu perfil.",
    "acct.conflictTitle": "Elige qué conservar",
    "acct.conflictBody": "Este dispositivo tiene datos de otra cuenta.",
    "acct.conflictCloud": "Sustituir los datos locales por los de la nube",
    "acct.conflictMerge": "Combinar con esta cuenta",
  });

  const googleG = `<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
    <path fill="#4285F4" d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.258h2.909c1.702-1.567 2.683-3.875 2.683-6.614Z"/>
    <path fill="#34A853" d="M9 18c2.43 0 4.468-.806 5.957-2.181l-2.909-2.258c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z"/>
    <path fill="#FBBC05" d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.997 8.997 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z"/>
    <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.441 1.346l2.581-2.582C13.464.892 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z"/>
  </svg>`;

  let otpEmail = "", busy = false, localErr = "";
  let owner = st.user?.id;

  function statusLabel() {
    const label = t("acct.status." + (st.status === "signed_out" ? "loading" : st.status));
    if (st.status !== "synced" || !st.lastSyncedAt) return label;
    const time = F.date(st.lastSyncedAt, { hour: "2-digit", minute: "2-digit" });
    return `${label} · ${time}`;
  }
  const dot = () => `<i class="acct-dot ${esc(st.status)}" aria-hidden="true"></i>`;
  const person = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
    <circle cx="12" cy="7.5" r="4"/><path d="M4 20c0-4 3.6-6.3 8-6.3s8 2.3 8 6.3"/></svg>`;
  const monogram = () => esc(Array.from(st.user.email || "")[0]?.toUpperCase()) || person;
  F.accountBtn = () => {
    if (!st.enabled) return "";
    if (!st.user) return `<button type="button" class="acct-btn acct-join" data-acct-link aria-haspopup="dialog"
      aria-label="${copy("title")}" title="${copy("title")}">${person}<span>${copy("join")}</span></button>`;
    const detail = [t("acct.openProfile"), st.user.email, statusLabel()].filter(Boolean).join(" · ");
    return `<a class="acct-btn acct-avatar" href="#/account" data-acct-link aria-label="${esc(detail)}" title="${esc(detail)}">${monogram()}${dot()}</a>`;
  };

  const readable = (key) => String(key || "").replace(/[_:]+/g, " ").trim();
  const list = (items) => Array.isArray(items) ? items.filter(Boolean) : [];
  const signed = (n) => (n > 0 ? "+" : "") + n;
  const axisName = (id) => {
    if (id === "demand:quiet") return t("acct.quiet");
    const name = t("cls." + id);
    return name === "cls." + id ? readable(id) : name;
  };

  function axesTable(axes) {
    if (!axes.length) return "";
    const cols = [t("lv.col.class"), t("acct.gap"), t("acct.ci"), t("lv.col.grade"), t("acct.detectable")];
    return `<table class="acct-axes">
      <caption class="kicker">${copy("axes")}</caption>
      <thead><tr>${cols.map((c) => `<th scope="col">${esc(c)}</th>`).join("")}</tr></thead>
      <tbody>${axes.map((a) => {
        const values = [signed(a.gap), a.ci95.map(signed).join(" … "), a.grade, a.detectableGap + " Elo"];
        return `<tr><th scope="row">${esc(axisName(a.id))}</th>${values.map((v, i) =>
          `<td data-label="${esc(cols[i + 1])}">${esc(v)}</td>`).join("")}</tr>`;
      }).join("")}</tbody></table>
      <p class="acct-meta acct-grades">${esc(t("lv.grade"))}</p>`;
  }

  // Summaries omit kind and params. Only recover labels supported by the saved keys.
  function findingName(f) {
    const id = String(f.id || ""), key = String(f.key || "");
    if (f.area === "profile") return axisName(key);
    if (f.area === "style" && t("st." + key) !== "st." + key) return t("st." + key);
    if (id.startsWith("repeated:")) return F.findingTitle({ kind: "repeated_mistake" });
    if (id.startsWith("endgames:type:") && F.lbl("eg." + key) !== "eg." + key) return F.findingTitle({ kind: "endgame_type", key });
    if (id.startsWith("openings:line:")) {
      const color = id.split(":").pop();
      return ["white", "black"].includes(color) ? F.findingTitle({ kind: "opening_line", params: { family: key, color } }) : key;
    }
    const name = F.findingTitle({ key });
    if (name !== "finding." + key + ".title" && !name.includes("{")) return name;
    return readable(key) || areaName(f.area);
  }

  function areaName(area) {
    const name = F.catName(area);
    return name === "cat." + area ? readable(area) : name;
  }

  function recommendationName(r, findings, hasAxis) {
    const f = findings.find((item) => item.id === r.findingId);
    const id = String(r.findingId || "");
    const titles = I.recTitle[F.state.lang];
    // Keep a training topic when the summary lacks its full class comparison.
    const cls = f?.area === "profile" ? f.key : id.startsWith("profile:") ? id.slice(8) : "";
    if (cls && !hasAxis(cls)) return axisName(cls);
    if (f) return Object.hasOwn(titles, f.key) ? titles[f.key] : findingName(f);

    // Only the first twelve findings survive in a summary. Use stable IDs to
    // recover a saved recommendation's subject without printing raw FEN keys.
    const [area, kind, pattern] = id.split(":");
    if (area === "repeated") return F.findingTitle({ kind: "repeated_mistake" });
    if (area === "repertoire") return t("lv.repertoire");
    const key = cls || (kind === "pattern" ? pattern : kind);
    if (key && Object.hasOwn(titles, key)) return titles[key];
    return areaName(r.area || area);
  }

  function studyDetails(summary) {
    const sample = summary.sample || {};
    const dates = [sample.from, sample.to].filter((ms) => Number.isFinite(ms) && Number.isFinite(new Date(ms).getTime())).map((ms) => F.date(ms));
    const meta = [dates.join(" – ")];
    if (Number.isFinite(sample.playerMoves)) meta.push(t("acct.moves", { n: sample.playerMoves }));
    const complete = (a) =>
      Number.isFinite(a.gap) && Array.isArray(a.ci95) && a.ci95.length === 2 && a.ci95.every(Number.isFinite) &&
      ["A", "B", "C"].includes(a.grade) && Number.isFinite(a.detectableGap);
    const axes = list(summary.card?.axes).filter((a) => a.kind === "performance" && complete(a));
    const hasAxis = (id) => axes.some((a) => a.id === id);
    // The card may also report a graded class outside its plotted axes, e.g. middlegame.
    for (const a of list(summary.card?.performance)) {
      if (complete(a) && !hasAxis(a.id)) axes.push(a);
    }
    const findings = list(summary.findings).filter((f) => Number.isFinite(f.evidenceCount) && f.evidenceCount > 0);
    const top = findings.filter((f) => f.area !== "profile" || hasAxis(f.key)).slice(0, 3);
    const recs = list(summary.recommendations).map((r) => {
      const name = recommendationName(r, findings, hasAxis);
      return name ? `<li value="${esc(r.rank)}">${esc(name)}</li>` : "";
    }).join("");
    return `<div class="acct-detail">
      <p class="acct-meta">${esc(meta.filter(Boolean).join(" · "))}</p>
      ${axesTable(axes)}
      <div class="acct-notes">
        ${top.length ? `<div><h3 class="kicker">${copy("findings")}</h3>
          <ul>${top.map((f) => `<li>${esc(findingName(f))}
            <span class="acct-meta">· ${esc(t("acct.evidence", { n: f.evidenceCount }))}</span></li>`).join("")}</ul></div>` : ""}
        ${recs ? `<div><h3 class="kicker">${copy("recs")}</h3><ol>${recs}</ol></div>` : ""}
      </div>
    </div>`;
  }

  function studyRow(s, active) {
    const summary = s.summary || {}, sample = summary.sample || {}, record = sample.results;
    const source = s.source === "chesscom" ? "Chess.com" : s.source === "lichess" ? "Lichess" : "PGN";
    const rating = summary.card?.rating?.value;
    const games = Number.isFinite(sample.games) ? t("acct.games", { n: sample.games }) : "";
    const score = record && [record.win, record.draw, record.loss].every(Number.isFinite)
      ? t("acct.record", { win: record.win, draw: record.draw, loss: record.loss }) : "";
    return `<li>
      ${active ? `<div class="acct-current">
        <span class="acct-active sc">${copy("active")}</span>
        <button type="button" class="btn sm" data-acct-open-study>${copy("open")}${F.icon("arrow")}</button>
      </div>` : ""}
      <details data-study="${esc(s.built_at)}"><summary>
        <span class="acct-who"><bdi class="acct-player">${esc(s.player)}</bdi>
          <span class="acct-meta">${esc(source)}${Number.isFinite(rating) ? ` · Elo ${esc(rating)}` : ""}</span></span>
        <span class="acct-score">${esc(games)}<span class="acct-meta">${esc(score)}</span></span>
        <time>${esc(F.date(Date.parse(s.built_at)))}</time>
      </summary>${studyDetails(summary)}</details>
    </li>`;
  }

  function historyList() {
    const rows = list(st.studies);
    // Sync returns newest first. Historical rows can still reference the overwritten slot.
    const active = rows.find((s) => s.blob_slot === 0);
    const content = rows.length ? `<ul class="acct-hist num">${rows.map((s) => studyRow(s, s === active)).join("")}</ul>`
      : `<div class="acct-empty"><p>${copy("historyEmpty")}</p>
          <a class="more" href="#/">${copy("analyse")}${F.icon("arrow")}</a></div>`;
    return `<section class="acct-archive"><h2>${copy("history")}<span class="num">${esc(rows.length)}</span></h2>${content}</section>`;
  }

  function panel(page) {
    const title = (key) => page ? `<h1 class="acct-title">${copy(key)}</h1>` : `<h2 class="acct-title">${copy(key)}</h2>`;
    const err = localErr || st.error;
    const warning = err ? `<p class="acct-err" role="alert">${esc(err)}</p>` : "";
    if (st.status === "loading" || (st.user && st.status === "signed_out")) return `<p role="status" class="small muted">${copy("status.loading")}</p>`;

    if (!st.user) {
      const google = st.googleEnabled && !otpEmail;
      return `<div class="acct-auth">
        <div>${title(otpEmail ? "inbox" : "title")}
          <p class="acct-intro">${otpEmail ? esc(t("acct.codeSent", { email: otpEmail })) : copy("intro")}</p>
        </div>
        <div class="acct-fields">
          ${google ? `<button class="btn acct-google" type="button" data-acct-google>${googleG}${copy("google")}</button>
            <div class="acct-or">${copy("or")}</div>` : ""}
          ${otpEmail ? `<form class="acct-form" data-acct-verify>
            <input name="code" type="text" inputmode="numeric" pattern="[0-9]{6}" required autocomplete="one-time-code" aria-label="${copy("code")}" placeholder="000000">
            <button type="submit" class="btn ink">${copy("verify")}</button>
            <button type="button" class="acct-text" data-acct-reset-otp>${copy("change")}</button>
          </form>` : `<form class="acct-form" data-acct-send>
            <label>${copy("email")}<input name="email" type="email" required autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="${copy("emailPh")}"></label>
            <button type="submit" class="btn ink">${copy("continue")}${F.icon("arrow")}</button>
          </form>`}
          ${warning}
        </div>
      </div>`;
    }

    if (st.status === "needs_choice") {
      return `<div class="acct-choice">${title("conflictTitle")}
        <p class="acct-intro">${copy("conflictBody")} <strong>${esc(st.user.email)}</strong></p>
        ${warning}
        <button type="button" class="btn" data-acct-conflict="merge">${copy("conflictMerge")}</button>
        <button type="button" class="btn ghost" data-acct-conflict="use_cloud">${copy("conflictCloud")}</button>
      </div>`;
    }

    const identity = `<span class="acct-avatar" aria-hidden="true">${monogram()}</span>
      <div class="acct-identity">${page ? title("nav") : ""}
        <p class="acct-email">${esc(st.user.email || t("acct.nav"))}</p>
        <p class="acct-st num" role="status">${dot()}${esc(statusLabel())}</p>
      </div>`;
    if (!page) return `<div class="acct-head">${identity}
      <a href="#/account" class="more">${copy("openProfile")}${F.icon("arrow")}</a></div>${warning}`;

    const handle = (name, site) => `<label>${esc(site)}
      <input type="text" name="${esc(name)}" maxlength="64" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(st.handles?.[name])}" placeholder="${copy("username")}"></label>`;
    return `<header class="acct-head">${identity}
        <div class="btnrow">
          <button type="button" class="btn sm ghost" data-acct-sync ${st.status === "syncing" ? "disabled" : ""}>${copy("syncNow")}</button>
          <a class="btn sm ink" href="#/">${copy("new")}${F.icon("arrow")}</a>
        </div>
      </header>
      ${warning}
      <form class="acct-sub" data-acct-handles>
        <h2 class="kicker">${copy("handles")}</h2>
        <div class="acct-hrow">${handle("chesscom", "Chess.com")}${handle("lichess", "Lichess")}
          <button type="submit" class="btn sm ink">${copy("save")}</button>
        </div>
      </form>
      ${historyList()}
      <section class="acct-sub">
        <h2 class="kicker">${copy("device")}</h2>
        <div class="acct-actions">
          <button type="button" class="acct-text" data-acct-signout>${copy("signOut")}</button>
          <button type="button" class="acct-text" data-acct-signout-clear>${copy("signOutClear")}</button>
          <button type="button" class="acct-text acct-danger" data-acct-delete>${copy("delete")}</button>
        </div>
      </section>`;
  }

  F.accountSection = (kind = "settings") =>
    `<section class="acct-wrap${kind === "settings" ? " set-group" : ""}" data-acct-root="${esc(kind)}"></section>`;

  // Provider detection and background sync can finish while a field is being edited.
  // Keep unsaved input only within the same session, never across account changes.
  function draw(box) {
    const dlg = box.closest("dialog");
    if (dlg && st.user && st.status !== "needs_choice" && st.status !== "signed_out") {
      dlg.close();
      return;
    }
    const uid = st.user?.id || "";
    const sameOwner = box.dataset.owner === uid;
    const inputs = sameOwner ? [...box.querySelectorAll("input")] : [];
    const studies = new Map();
    if (sameOwner) box.querySelectorAll("details[data-study]").forEach((el) => studies.set(el.dataset.study, el));
    const focused = document.activeElement;
    box.dataset.owner = uid;
    box.innerHTML = panel(box.dataset.acctRoot === "page");
    box.querySelectorAll("details[data-study]").forEach((el) => {
      const old = studies.get(el.dataset.study);
      if (old?.open) el.open = true;
      if (old?.contains(focused)) el.querySelector("summary").focus({ preventScroll: true });
    });
    if (busy) box.querySelectorAll("input, button").forEach((el) => { el.disabled = true; });
    for (const old of inputs) {
      const field = box.querySelector("form")?.elements.namedItem(old.name);
      if (!field) continue;
      if (old.value !== old.defaultValue) field.value = old.value;
      if (old === focused) {
        field.focus({ preventScroll: true });
        if (old.selectionStart != null) field.setSelectionRange(old.selectionStart, old.selectionEnd);
      }
    }
  }

  function refresh() {
    document.querySelectorAll("[data-acct-root]").forEach(draw);
    const note = document.querySelector("[data-device-note]");
    if (note) {
      note.textContent = t(st.user ? "acct.dataNoteCloud" : "set.dataNote");
      // Clearing the device already has a distinct, confirmed action in the signed-in panel.
      document.querySelector("[data-forget]").hidden = Boolean(st.user);
    }
  }

  cloud.onChange(() => {
    if (owner !== st.user?.id) {
      owner = st.user?.id;
      otpEmail = localErr = "";
    }
    refresh();
    const tpl = document.createElement("template");
    tpl.innerHTML = F.accountBtn();
    document.querySelectorAll("[data-acct-link]").forEach((el) => {
      const next = tpl.content.firstElementChild;
      if (!next) return el.remove();
      if (next.isEqualNode(el)) return;
      const focused = el === document.activeElement;
      const replacement = next.cloneNode(true);
      el.replaceWith(replacement);
      if (focused) replacement.focus({ preventScroll: true });
    });
  });

  F.wireAccount = (root) => {
    const box = root.querySelector("[data-acct-root]");
    if (!box) return;
    localErr = "";
    refresh();

    const run = async (fn, focus) => {
      if (busy) return;
      busy = true;
      localErr = "";
      box.querySelectorAll("input, button").forEach((el) => { el.disabled = true; });
      try {
        await fn();
      } catch (e) {
        localErr = e?.message || String(e);
      } finally {
        busy = false;
        refresh();
        const field = focus && box.querySelector(focus);
        if (field) {
          field.focus();
          if (localErr) field.select();
        }
      }
    };

    box.addEventListener("input", (e) => {
      if (e.target.name === "code") e.target.value = e.target.value.replace(/\s/g, "").slice(0, 6);
    });
    box.addEventListener("submit", (e) => {
      e.preventDefault();
      const form = e.target, fd = new FormData(form);
      if (form.matches("[data-acct-send]")) {
        const email = fd.get("email").trim();
        run(async () => {
          await cloud.sendEmailOtp(email);
          if (!st.user) otpEmail = email;
        }, "input");
      } else if (form.matches("[data-acct-verify]")) {
        run(() => cloud.verifyEmailOtp(otpEmail, fd.get("code")), "[name=code]");
      } else if (form.matches("[data-acct-handles]")) {
        run(async () => {
          await cloud.saveHandles({ chesscom: fd.get("chesscom"), lichess: fd.get("lichess") });
          // The cover can predate sign-in. Pick up the new defaults on its next visit.
          if (F.coverState) F.coverState.useSavedHandles = true;
          F.toast(t("set.saved"));
        });
      }
    });

    box.addEventListener("click", async (e) => {
      const btn = e.target.closest("button[type=button]");
      if (!btn || busy) return;
      const data = btn.dataset;
      if ("acctGoogle" in data) return run(() => cloud.signInWithGoogle());
      if ("acctResetOtp" in data) {
        const email = otpEmail;
        otpEmail = localErr = "";
        draw(box);
        const field = box.querySelector("[name=email]");
        field.value = email;
        field.select();
        return;
      }
      if (data.acctConflict) return run(async () => {
        await cloud.resolveConflict(data.acctConflict);
        // Some controllers clear the conflict but still gate sync on needs_choice.
        // Re-open this route with the saved owner so the first sync can run.
        if (st.status === "needs_choice" && !st.conflict) location.reload();
      });
      if ("acctSync" in data) return run(() => cloud.syncNow());
      if ("acctOpenStudy" in data) return window.CernoApp.openStudy("#/contents");
      if ("acctSignout" in data) return run(() => cloud.signOut(false));
      const deleting = "acctDelete" in data;
      if (!deleting && !("acctSignoutClear" in data)) return;
      const uid = st.user.id;
      const ok = await F.confirmSheet({
        text: copy(deleting ? "deleteAsk" : "forgetLocalAsk"),
        yes: copy(deleting ? "delete" : "clear"),
        no: copy("deleteNo"),
      });
      if (!ok || st.user?.id !== uid) return;
      if (!deleting) return run(() => cloud.signOut(true));
      run(async () => {
        await cloud.deleteAccount();
        F.toast(t("acct.deleted"));
      });
    });
  };

  function openSheet() {
    if (document.querySelector(".acct-sheet[open]")) return;
    const dlg = document.createElement("dialog");
    dlg.className = "xp acct-sheet";
    dlg.setAttribute("aria-label", t("acct.title"));
    dlg.innerHTML = `<div class="xp-in">
      <div class="xp-top"><span class="acct-imprint">${F.mark()}Cerno</span>
        <button class="xp-x" type="button" aria-label="${esc(t("xp.close"))}">×</button></div>
      ${F.accountSection("dialog")}</div>`;
    document.body.appendChild(dlg);
    F.wireAccount(dlg);
    const close = () => dlg.close();
    dlg.querySelector(".xp-x").addEventListener("click", close);
    dlg.addEventListener("click", (e) => { if (e.target === dlg) close(); });
    // The arrows also navigate games and exercises underneath the sheet.
    dlg.addEventListener("keydown", (e) => e.stopPropagation());
    window.addEventListener("hashchange", close);
    dlg.addEventListener("close", () => {
      window.removeEventListener("hashchange", close);
      dlg.remove();
    });
    dlg.querySelector("[data-acct-google], input")?.setAttribute("autofocus", "");
    dlg.showModal();
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("button[data-acct-link]") && !st.user) openSheet();
  });

  F.route(/^\/(?:account|profile)$/, () => {
    const empty = F.M.empty;
    return {
      html: `<div class="page acct-page">${F.accountSection("page")}</div>`,
      nav: "settings", hasAccount: true, noRibbon: empty, noDock: empty, noHead: empty, standalone: empty,
      where: copy("nav"), title: t("acct.nav"), after: F.wireAccount,
    };
  });
})();
