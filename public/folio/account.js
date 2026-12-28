/* Cerno: optional cloud account & sync panel (embedded in #/settings and at #/account).
 * Local-first: invisible when Supabase env vars are not configured. */
(function () {
  const F = window.F, I = window.FOLIO_I18N;
  const t = F.t, esc = F.esc;

  Object.assign(I.en, {
    "acct.nav": "Account",
    "acct.title": "Cloud account",
    "acct.optional": "Optional",
    "acct.intro": "Analysis still runs in your browser (Stockfish and Maia stay local). Sign in to sync your active study, summary history, preferences, and exercise/workbook progress across devices.",
    "acct.google": "Continue with Google",
    "acct.orEmail": "Or sign in by email",
    "acct.emailOnly": "Sign in by email",
    "acct.emailPh": "you@example.com",
    "acct.sendCode": "Continue",
    "acct.codeSent": "Email sent. Open the sign-in link in your inbox, or enter the 6-digit code:",
    "acct.codePh": "123456",
    "acct.verify": "Verify code",
    "acct.resend": "Use another email",
    "acct.status.loading": "Checking session…",
    "acct.status.syncing": "Syncing…",
    "acct.status.synced": "Synced",
    "acct.status.offline": "Offline (changes stay local)",
    "acct.status.error": "Sync error",
    "acct.syncNow": "Sync now",
    "acct.openSynced": "Open synced study",
    "acct.handles": "Default chess accounts",
    "acct.handlesNote": "Saved on your account so you don’t have to retype them on another device.",
    "acct.saveHandles": "Save handles",
    "acct.history": "Saved study history",
    "acct.historyEmpty": "No synced studies yet. Run an analysis while signed in to save it here.",
    "acct.active": "Active",
    "acct.games": (p) => `${p.n} ${p.n === 1 ? "game" : "games"}`,
    "acct.signOut": "Sign out",
    "acct.signOutClear": "Sign out & clear this device",
    "acct.delete": "Delete account & cloud data",
    "acct.deleteAsk": "Permanently delete your Cerno account, synced study, history, and exercise progress from the cloud? This cannot be undone.",
    "acct.deleteYes": "Delete permanently",
    "acct.deleteNo": "Cancel",
    "acct.deleted": "Account deleted",
    "acct.forgetLocalAsk": "Clear the saved study and engine cache from this browser? You will be signed out locally, and your cloud account will not be deleted.",
    "acct.dataNoteCloud": "Engine cache stays only in this browser. Your active study, summary history, preferences, and exercise/workbook progress sync to your account.",
    "acct.studySyncedToast": "Newer study synced from your account — open it in Account.",
    "acct.conflictTitle": "Different local data found in this browser",
    "acct.conflictBody": "This browser already holds progress or a study from another session. Choose how to proceed:",
    "acct.conflictCloud": "Use cloud data (clear local)",
    "acct.conflictMerge": "Merge local into this account",
  });

  Object.assign(I.es, {
    "acct.nav": "Cuenta",
    "acct.title": "Cuenta en la nube",
    "acct.optional": "Opcional",
    "acct.intro": "El análisis sigue corriendo en tu navegador (Stockfish y Maia se quedan en local). Inicia sesión para sincronizar tu estudio activo, el historial ligero, tus ajustes y el progreso de ejercicios y del cuaderno entre dispositivos.",
    "acct.google": "Continuar con Google",
    "acct.orEmail": "O entra con tu correo",
    "acct.emailOnly": "Entra con tu correo",
    "acct.emailPh": "tu@correo.com",
    "acct.sendCode": "Continuar",
    "acct.codeSent": "Correo enviado. Abre el enlace de acceso en tu bandeja o introduce el código de 6 dígitos:",
    "acct.codePh": "123456",
    "acct.verify": "Verificar código",
    "acct.resend": "Usar otro correo",
    "acct.status.loading": "Comprobando sesión…",
    "acct.status.syncing": "Sincronizando…",
    "acct.status.synced": "Sincronizado",
    "acct.status.offline": "Sin conexión (se guarda en local)",
    "acct.status.error": "Error de sincronización",
    "acct.syncNow": "Sincronizar ahora",
    "acct.openSynced": "Abrir estudio sincronizado",
    "acct.handles": "Usuarios habituales de ajedrez",
    "acct.handlesNote": "Guardados en tu cuenta para no escribirlos de nuevo en otro dispositivo.",
    "acct.saveHandles": "Guardar usuarios",
    "acct.history": "Historial de estudios guardados",
    "acct.historyEmpty": "Aún no hay estudios sincronizados. Lanza un análisis con sesión iniciada para guardarlo aquí.",
    "acct.active": "Activo",
    "acct.games": (p) => `${p.n} ${p.n === 1 ? "partida" : "partidas"}`,
    "acct.signOut": "Cerrar sesión",
    "acct.signOutClear": "Cerrar sesión y limpiar este dispositivo",
    "acct.delete": "Borrar cuenta y datos en la nube",
    "acct.deleteAsk": "¿Borrar permanentemente tu cuenta de Cerno, tu estudio sincronizado, el historial y tu progreso de la nube? No se puede deshacer.",
    "acct.deleteYes": "Borrar permanentemente",
    "acct.deleteNo": "Cancelar",
    "acct.deleted": "Cuenta borrada",
    "acct.forgetLocalAsk": "¿Borrar de este navegador el estudio guardado y la caché del motor? Se cerrará tu sesión aquí, pero tu cuenta en la nube no se borrará.",
    "acct.dataNoteCloud": "La caché del motor se queda solo en este navegador. Tu estudio activo, historial ligero, ajustes y progreso de ejercicios y cuaderno se sincronizan con tu cuenta.",
    "acct.studySyncedToast": "Estudio más reciente sincronizado desde tu cuenta — ábrelo en Cuenta.",
    "acct.conflictTitle": "Hay datos locales de otra sesión en este navegador",
    "acct.conflictBody": "Este navegador ya contiene progreso o un estudio de otra cuenta. Elige cómo continuar:",
    "acct.conflictCloud": "Usar datos de la nube (limpiar local)",
    "acct.conflictMerge": "Fusionar los datos locales en esta cuenta",
  });

  const cloud = () => (window.CernoApp && window.CernoApp.cloud) || null;
  let otpEmail = "";
  let otpStep = false;
  let busy = false;
  let localErr = "";

  F.accountBtn = (cls = "xbtn") => {
    const c = cloud();
    if (!c || !c.state.enabled) return "";
    const st = c.state;
    const dot = st.user ? `<i class="acct-dot ${st.status === "error" ? "err" : st.status === "offline" ? "off" : "on"}" aria-hidden="true"></i>` : "";
    return `<a class="${cls} acct-btn" href="#/account" data-acct-link title="${esc(st.user ? st.user.email || t("acct.nav") : t("acct.nav"))}">${dot}${esc(t("acct.nav"))}</a>`;
  };

  function statusLabel(st) {
    if (st.status === "synced" && st.lastSyncedAt) {
      const hm = new Intl.DateTimeFormat(F.state.lang === "es" ? "es-ES" : "en-GB", { hour: "2-digit", minute: "2-digit" }).format(new Date(st.lastSyncedAt));
      return `${t("acct.status.synced")} ${F.state.lang === "es" ? "a las" : "at"} ${hm}`;
    }
    return t("acct.status." + st.status) || st.status;
  }

  function renderHistory(studies) {
    if (!studies || !studies.length) {
      return `<p class="small muted">${esc(t("acct.historyEmpty"))}</p>`;
    }
    return `<ul class="acct-hist">${studies
      .map((s) => {
        const sum = s.summary || {};
        const games = sum.sample && typeof sum.sample.games === "number" ? sum.sample.games : null;
        const rating = sum.card && sum.card.rating && typeof sum.card.rating.value === "number" ? sum.card.rating.value : null;
        const src = s.source === "chesscom" ? "Chess.com" : s.source === "lichess" ? "Lichess" : "PGN";
        const active = s.blob_slot === 0 ? `<span class="acct-badge">${esc(t("acct.active"))}</span>` : "";
        const count = games == null ? "" : t("acct.games", { n: games });
        const meta = F.state.lang === "es"
          ? `El estudio incluye ${count || "partidas"} de ${src}${rating == null ? "" : ` con un Elo de ${rating}`}.`
          : `The study covers ${count || "games"} from ${src}${rating == null ? "" : ` at a rating of ${rating}`}.`;
        return `<li><div><b>${esc(s.player)}</b> ${active}<div class="small muted">${esc(meta)}</div></div><span class="small muted num">${esc(F.date(Date.parse(s.built_at)))}</span></li>`;
      })
      .join("")}</ul>`;
  }

  function innerHtml() {
    const c = cloud();
    if (!c || !c.state.enabled) return "";
    const st = c.state;
    const err = localErr || st.error || "";
    const errBox = err ? `<p class="acct-err" role="alert">${esc(err)}</p>` : "";

    if (st.status === "loading") {
      return `<p class="small muted">${esc(t("acct.status.loading"))}</p>`;
    }

    if (st.status === "needs_choice" && st.user) {
      return `<div class="acct-card">
        <p class="acct-email"><b>${esc(st.user.email || "")}</b></p>
        <p class="small" style="margin-top:8px"><b>${esc(t("acct.conflictTitle"))}</b></p>
        <p class="small muted" style="margin-top:4px">${esc(t("acct.conflictBody"))}</p>
        ${errBox}
        <div class="btnrow" style="margin-top:12px">
          <button type="button" class="btn sm primary" data-acct-conflict="use_cloud" ${busy ? "disabled" : ""}>${esc(t("acct.conflictCloud"))}</button>
          <button type="button" class="btn sm ghost" data-acct-conflict="merge" ${busy ? "disabled" : ""}>${esc(t("acct.conflictMerge"))}</button>
        </div>
      </div>`;
    }

    if (!st.user) {
      const showGoogle = Boolean(st.googleEnabled);
      return `<div class="acct-card">
        <p class="small muted">${esc(t("acct.intro"))}</p>
        ${errBox}
        ${showGoogle ? `<div class="btnrow" style="margin-top:14px"><button type="button" class="btn sm primary" data-acct-google ${busy ? "disabled" : ""}>${esc(t("acct.google"))}</button></div>` : ""}
        <div class="acct-otp"${showGoogle ? "" : ' style="margin-top:14px;padding-top:0;border-top:0"'}>
          <p class="small muted">${esc(otpStep ? t("acct.codeSent") : t(showGoogle ? "acct.orEmail" : "acct.emailOnly"))}</p>
          ${
            !otpStep
              ? `<form class="acct-form" data-acct-send>
                  <input type="email" name="email" required autocomplete="email" placeholder="${esc(t("acct.emailPh"))}" value="${esc(otpEmail)}" ${busy ? "disabled" : ""}>
                  <button type="submit" class="btn sm" ${busy ? "disabled" : ""}>${esc(t("acct.sendCode"))}</button>
                </form>`
              : `<form class="acct-form" data-acct-verify>
                  <input type="text" name="code" required inputmode="numeric" pattern="[0-9\\s]{6,8}" maxlength="8" autocomplete="one-time-code" placeholder="${esc(t("acct.codePh"))}" ${busy ? "disabled" : ""}>
                  <button type="submit" class="btn sm primary" ${busy ? "disabled" : ""}>${esc(t("acct.verify"))}</button>
                  <button type="button" class="btn sm ghost" data-acct-reset-otp ${busy ? "disabled" : ""}>${esc(t("acct.resend"))}</button>
                </form>`
          }
        </div>
      </div>`;
    }

    const h = st.handles || {};
    return `<div class="acct-card">
      <div class="acct-head">
        <div>
          <div class="acct-email"><b>${esc(st.user.email || "")}</b></div>
          <div class="small muted acct-st"><i class="acct-dot ${st.status === "error" ? "err" : st.status === "offline" ? "off" : "on"}" aria-hidden="true"></i>${esc(statusLabel(st))}</div>
        </div>
        <div class="btnrow">
          ${st.studyUpdated ? `<button type="button" class="btn sm primary" data-acct-open-study>${esc(t("acct.openSynced"))}</button>` : ""}
          <button type="button" class="btn sm" data-acct-sync ${busy || st.status === "syncing" ? "disabled" : ""}>${esc(t("acct.syncNow"))}</button>
        </div>
      </div>
      ${errBox}
      <form class="acct-handles" data-acct-handles>
        <div class="small"><b>${esc(t("acct.handles"))}</b></div>
        <p class="small muted" style="margin-top:2px">${esc(t("acct.handlesNote"))}</p>
        <div class="acct-hrow">
          <label><span class="small muted">Chess.com</span><input type="text" name="chesscom" maxlength="64" value="${esc(h.chesscom || "")}" placeholder="username"></label>
          <label><span class="small muted">Lichess</span><input type="text" name="lichess" maxlength="64" value="${esc(h.lichess || "")}" placeholder="username"></label>
          <button type="submit" class="btn sm" ${busy ? "disabled" : ""}>${esc(t("acct.saveHandles"))}</button>
        </div>
      </form>
      <div class="acct-sub">
        <div class="small"><b>${esc(t("acct.history"))}</b></div>
        ${renderHistory(st.studies)}
      </div>
      <div class="acct-sub btnrow">
        <button type="button" class="btn sm ghost" data-acct-signout ${busy ? "disabled" : ""}>${esc(t("acct.signOut"))}</button>
        <button type="button" class="btn sm ghost" data-acct-signout-clear ${busy ? "disabled" : ""}>${esc(t("acct.signOutClear"))}</button>
        <button type="button" class="btn sm ghost acct-danger" data-acct-delete ${busy ? "disabled" : ""}>${esc(t("acct.delete"))}</button>
      </div>
    </div>`;
  }

  F.accountSection = (opts) => {
    const c = cloud();
    if (!c || !c.state.enabled) return "";
    const hideLabel = opts && opts.hideLabel;
    return `<div class="set-group acct-wrap" data-acct-root${hideLabel ? ' style="margin-top:18px"' : ""}>
      ${hideLabel ? "" : `<div class="lab">${esc(t("acct.title"))} <span class="small muted">(${esc(t("acct.optional"))})</span></div>`}
      <div data-acct-body>${innerHtml()}</div>
    </div>`;
  };

  function bindHandlers(box) {
    const c = cloud();
    if (!c) return;
    const redraw = () => {
      const body = box.querySelector("[data-acct-body]");
      if (body) {
        body.innerHTML = innerHtml();
        bindHandlers(box);
      }
      refreshHeaderButtons();
    };
    const run = async (fn) => {
      busy = true;
      localErr = "";
      redraw();
      try {
        await fn();
      } catch (e) {
        localErr = e && e.message ? e.message : String(e);
      } finally {
        busy = false;
        redraw();
      }
    };

    const gBtn = box.querySelector("[data-acct-google]");
    gBtn && gBtn.addEventListener("click", () => run(() => c.signInWithGoogle()));

    const sendForm = box.querySelector("[data-acct-send]");
    sendForm && sendForm.addEventListener("submit", (e) => {
      e.preventDefault();
      otpEmail = (new FormData(sendForm).get("email") || "").toString().trim();
      if (!otpEmail) return;
      run(async () => {
        await c.sendEmailOtp(otpEmail);
        otpStep = true;
      });
    });

    const verifyForm = box.querySelector("[data-acct-verify]");
    verifyForm && verifyForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const code = (new FormData(verifyForm).get("code") || "").toString().trim();
      if (!code) return;
      run(async () => {
        await c.verifyEmailOtp(otpEmail, code);
        otpStep = false;
      });
    });

    const resetOtp = box.querySelector("[data-acct-reset-otp]");
    resetOtp && resetOtp.addEventListener("click", () => {
      otpStep = false;
      localErr = "";
      redraw();
    });

    box.querySelectorAll("[data-acct-conflict]").forEach((btn) => {
      btn.addEventListener("click", () => run(() => c.resolveConflict(btn.dataset.acctConflict)));
    });

    const syncBtn = box.querySelector("[data-acct-sync]");
    syncBtn && syncBtn.addEventListener("click", () => run(() => c.syncNow()));

    const openBtn = box.querySelector("[data-acct-open-study]");
    openBtn && openBtn.addEventListener("click", () => window.CernoApp && window.CernoApp.openStudy("#/contents"));

    const hForm = box.querySelector("[data-acct-handles]");
    hForm && hForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(hForm);
      run(async () => {
        await c.saveHandles({
          chesscom: (fd.get("chesscom") || "").toString(),
          lichess: (fd.get("lichess") || "").toString(),
        });
        F.toast(t("set.saved"));
      });
    });

    const soBtn = box.querySelector("[data-acct-signout]");
    soBtn && soBtn.addEventListener("click", () => run(() => c.signOut(false)));

    const socBtn = box.querySelector("[data-acct-signout-clear]");
    socBtn && socBtn.addEventListener("click", () => run(() => c.signOut(true)));

    const delBtn = box.querySelector("[data-acct-delete]");
    delBtn && delBtn.addEventListener("click", async () => {
      const ok = await F.confirmSheet({
        text: esc(t("acct.deleteAsk")),
        yes: esc(t("acct.deleteYes")),
        no: esc(t("acct.deleteNo")),
      });
      if (!ok) return;
      await run(async () => {
        await c.deleteAccount();
        F.toast(t("acct.deleted"));
      });
    });
  }

  function refreshHeaderButtons() {
    document.querySelectorAll("[data-acct-link]").forEach((el) => {
      const tmp = document.createElement("div");
      tmp.innerHTML = F.accountBtn(el.className.replace(/\bacct-btn\b/, "").trim() || "xbtn");
      if (tmp.firstElementChild) el.replaceWith(tmp.firstElementChild);
    });
  }

  F.wireAccount = (root) => {
    const c = cloud();
    const box = root && root.querySelector("[data-acct-root]");
    if (!c || !box) return;
    bindHandlers(box);
    const unsub = c.onChange(() => {
      const body = box.querySelector("[data-acct-body]");
      if (body) {
        body.innerHTML = innerHtml();
        bindHandlers(box);
      }
      refreshHeaderButtons();
    });
    F.onLeave(unsub);
  };

  // Dedicated #/account route (also reachable before any study is analysed).
  F.route(/^\/account$/, () => {
    const empty = Boolean(window.FOLIO_MODEL && window.FOLIO_MODEL.empty);
    const html = `<div class="page">
      ${empty ? `<p class="small muted" style="margin-bottom:8px"><a class="link" href="#/">← Cerno</a></p>` : ""}
      <h1 class="title">${esc(t("acct.title"))}</h1>
      <p class="small muted" style="margin-top:4px">${esc(t("acct.optional"))}</p>
      ${F.accountSection({ hideLabel: true }) || `<p class="prose muted" style="margin-top:18px">${esc(t("set.dataNote"))}</p>`}
    </div>`;
    return {
      html,
      nav: "settings",
      ribbon: "",
      noRibbon: empty,
      noDock: empty,
      noHead: empty,
      standalone: empty,
      where: t("acct.nav"),
      title: t("acct.title"),
      after(root) {
        F.wireAccount(root);
      },
    };
  });

  // Keep top-level account status dot fresh even when outside #/settings or #/account.
  const c0 = cloud();
  if (c0) c0.onChange(refreshHeaderButtons);
})();
