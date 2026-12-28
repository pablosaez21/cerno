/* Cerno: one account panel for the running head, Settings and #/account.
 * The book and workbook stay fully local when cloud sync isn't configured. */
(function () {
  const F = window.F, I = window.FOLIO_I18N, cloud = window.CernoApp?.cloud;
  if (!cloud?.state.enabled) return;
  const st = cloud.state, t = F.t, esc = F.esc;
  const copy = (key) => esc(t("acct." + key));

  Object.assign(I.en, {
    "acct.nav": "Account",
    "acct.join": "Create account",
    "acct.title": "Create an account",
    "acct.intro": "Keep your study and exercises across devices.",
    "acct.google": "Continue with Google",
    "acct.or": "or",
    "acct.email": "Email",
    "acct.emailPh": "you@example.com",
    "acct.continue": "Continue",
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
    "acct.openSynced": "Open synced study",
    "acct.handles": "Default usernames",
    "acct.username": "Username",
    "acct.save": "Save",
    "acct.history": "Study history",
    "acct.historyEmpty": "No synced studies yet.",
    "acct.active": "Active",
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
    "acct.studySyncedToast": "A newer study is ready in Account.",
    "acct.conflictTitle": "Choose what to keep",
    "acct.conflictBody": "This device has data from another account.",
    "acct.conflictCloud": "Replace local data with cloud data",
    "acct.conflictMerge": "Merge into this account",
  });

  Object.assign(I.es, {
    "acct.nav": "Cuenta",
    "acct.join": "Crear cuenta",
    "acct.title": "Créate una cuenta",
    "acct.intro": "Guarda tu estudio y ejercicios en todos tus dispositivos.",
    "acct.google": "Continuar con Google",
    "acct.or": "o",
    "acct.email": "Correo electrónico",
    "acct.emailPh": "tu@correo.com",
    "acct.continue": "Continuar",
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
    "acct.openSynced": "Abrir estudio sincronizado",
    "acct.handles": "Usuarios habituales",
    "acct.username": "Usuario",
    "acct.save": "Guardar",
    "acct.history": "Historial de estudios",
    "acct.historyEmpty": "Aún no hay estudios sincronizados.",
    "acct.active": "Activo",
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
    "acct.studySyncedToast": "Hay un estudio más reciente en Cuenta.",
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
  F.accountBtn = () => {
    if (!st.enabled) return "";
    if (!st.user) return `<button type="button" class="acct-btn acct-join" data-acct-link aria-haspopup="dialog">${copy("join")}</button>`;
    const status = statusLabel(), detail = [st.user.email, status].filter(Boolean).join(" · ");
    return `<a class="acct-btn" href="#/account" data-acct-link title="${esc(detail)}">${dot()}${copy("nav")}<span class="vh"> · ${esc(status)}</span></a>`;
  };

  function historyList() {
    if (!st.studies?.length) return `<p class="small muted">${copy("historyEmpty")}</p>`;
    return `<ul class="acct-hist num">${st.studies.map((s) => {
      const games = s.summary?.sample?.games, rating = s.summary?.card?.rating?.value;
      const source = s.source === "chesscom" ? "Chess.com" : s.source === "lichess" ? "Lichess" : "PGN";
      const meta = [source];
      if (Number.isFinite(games)) meta.push(t("acct.games", { n: games }));
      if (Number.isFinite(rating)) meta.push(`Elo ${rating}`);
      return `<li><div><span class="acct-player">${esc(s.player)}</span>${s.blob_slot === 0 ? ` <span class="acct-active sc">${copy("active")}</span>` : ""}</div>
        <time>${esc(F.date(Date.parse(s.built_at)))}</time>
        <div class="acct-meta">${esc(meta.join(" · "))}</div></li>`;
    }).join("")}</ul>`;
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
          ${google ? `<button class="btn ink acct-google" type="button" data-acct-google>${googleG}${copy("google")}</button>
            <div class="acct-or">${copy("or")}</div>` : ""}
          ${otpEmail ? `<form class="acct-form" data-acct-verify>
            <input name="code" type="text" inputmode="numeric" pattern="[0-9]{6}" required autocomplete="one-time-code" aria-label="${copy("code")}" placeholder="000000">
            <button type="submit" class="btn ink">${copy("verify")}</button>
            <button type="button" class="acct-text" data-acct-reset-otp>${copy("change")}</button>
          </form>` : `<form class="acct-form" data-acct-send>
            <input name="email" type="email" required autocomplete="email" autocapitalize="off" spellcheck="false" aria-label="${copy("email")}" placeholder="${copy("emailPh")}">
            <button type="submit" class="btn${google ? "" : " ink"}">${copy("continue")}${F.icon("arrow")}</button>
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

    const handle = (name, site) => `<label>${esc(site)}
      <input type="text" name="${esc(name)}" maxlength="64" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(st.handles?.[name])}" placeholder="${copy("username")}"></label>`;
    return `${title("nav")}
      <div class="acct-head">
        <div><p class="acct-email">${esc(st.user.email)}</p>
          <p class="acct-st num" role="status">${dot()}${esc(statusLabel())}</p></div>
        <button type="button" class="btn sm" data-acct-sync ${st.status === "syncing" ? "disabled" : ""}>${copy("syncNow")}</button>
      </div>
      ${warning}
      ${st.studyUpdated ? `<button type="button" class="btn primary" data-acct-open-study>${copy("openSynced")}${F.icon("arrow")}</button>` : ""}
      <form class="acct-sub" data-acct-handles>
        <h3 class="kicker">${copy("handles")}</h3>
        <div class="acct-hrow">${handle("chesscom", "Chess.com")}${handle("lichess", "Lichess")}
          <button type="submit" class="btn sm ink">${copy("save")}</button>
        </div>
      </form>
      <section class="acct-sub"><h3 class="kicker">${copy("history")}</h3>${historyList()}</section>
      <div class="acct-actions">
        <button type="button" class="acct-text" data-acct-signout>${copy("signOut")}</button>
        <button type="button" class="acct-text" data-acct-signout-clear>${copy("signOutClear")}</button>
        <button type="button" class="acct-text acct-danger" data-acct-delete>${copy("delete")}</button>
      </div>`;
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
    const inputs = box.dataset.owner === uid ? [...box.querySelectorAll("input")] : [];
    const focused = document.activeElement;
    box.dataset.owner = uid;
    box.innerHTML = panel(box.dataset.acctRoot === "page");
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
    dlg.setAttribute("aria-label", t("acct.nav"));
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

  F.route(/^\/account$/, () => {
    const empty = F.M.empty;
    return {
      html: `<div class="page acct-page">${F.accountSection("page")}</div>`,
      nav: "settings", hasAccount: true, noRibbon: empty, noDock: empty, noHead: empty, standalone: empty,
      where: copy("nav"), title: t("acct.nav"), after: F.wireAccount,
    };
  });
})();
