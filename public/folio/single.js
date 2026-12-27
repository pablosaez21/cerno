/* A scoresheet and its exercises, independent of the study and its saved answers. */
(function () {
  const F = window.F, M = F.M, t = F.t, esc = F.esc, app = window.CernoApp;
  const sg = (key, p) => t("sg." + key, p);
  const colours = ["white", "black"];
  const other = (c) => c === "white" ? "black" : "white";
  const sites = { chesscom: "Chess.com", lichess: "Lichess" };
  const time = (tc, speed) => tc ? `${F.n(tc.base / 60, tc.base % 60 ? 1 : 0)}+${F.n(tc.increment)}` : speed === "daily" ? sg("daily") : "–";
  const opening = (o) => [o.eco, o.name].filter(Boolean).map(esc).join(" · ");
  const playerName = (g, c) => {
    const name = g[c].name?.trim();
    return name && name !== "?" ? esc(name) : t(c);
  };
  const player = (g, c) => {
    const p = g[c];
    return `${playerName(g, c)}${p.rating ? ` <small class="num muted">${esc(p.rating)}</small>` : ""}`;
  };
  // Crosstable marks: a win is inked, a draw is shaded, a loss is hatched as in the games grid. The word stays for
  // screen readers and on hover.
  const POINTS = { win: "1", draw: "½", loss: "0" };
  const chip = (result) => `<b class="sg-tile ${result}" aria-hidden="true">${POINTS[result]}</b>`;
  const tile = (result) => `<span title="${F.lbl("result." + result)}">${chip(result)}<span class="vh">${F.lbl("result." + result)}. </span></span>`;
  const PAWN = "M22.5 9a4 4 0 0 0-3.22 6.38 6.48 6.48 0 0 0-.87 10.65c-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47a6.46 6.46 0 0 0-.87-10.65A4.01 4.01 0 0 0 22.5 9z";
  const pawn = (c) => `<svg class="sg-pawn ${c}" viewBox="8 6 29 36" aria-hidden="true" focusable="false"><path d="${PAWN}"/></svg>`;
  const seatMark = (c) => `<span class="sg-seatmark" title="${t(c)}">${pawn(c)}<span class="vh">${t(c)}. </span></span>`;
  const marks = (result, c) => `<span class="sg-marks">${result ? tile(result) : ""}${seatMark(c)}</span>`;
  const flip = { win: "loss", draw: "draw", loss: "win" };
  // The saved result belongs to the original player's colour, not to the selected one.
  const outcome = (g, c) => g.result ? (c === g.color ? g.result : flip[g.result]) : "";
  const gameRow = ({ game: g, opening: o }) => `${marks(g.result, g.playerColor)}
      <span class="sg-rival">${player(g, other(g.playerColor))}</span>
      <span class="sg-tc num">${time(g.timeControl, g.timeClass)}</span>
      <span class="sg-op">${opening(o)}</span>
      <span class="sg-date num">${F.dateShort(g.endTime)}</span>`;
  const details = (g) => [opening(g.opening), time(g.tc, g.timeClass), F.date(g.endTime)].filter(Boolean);
  const position = (g, e) => M.posFromError(e, g, g.ladder?.positions[g.id + "#" + e.ply]);
  const frame = (html, after) => ({
    noDock: true, noRibbon: true, noHead: true, standalone: true, noFooter: true, doors: F.doors("single"), title: sg("title"),
    back: M.empty ? "" : `<a class="wb-tostudy sg-study" href="#/contents" aria-label="${sg("toStudy")}">${F.icon("book")}<span>${sg("toStudy")}</span></a>`,
    html: `<div class="sg">${html}</div>`,
    after,
  });

  // Preserve form contents during language changes and after a failed request.
  let game = window.CERNO_SINGLE, side = game?.color, ply, form, picking = !game, saved = true, busy;
  // Keep the selected exercises across reloads without changing the game result
  // (which is relative to the original player's colour).
  const seat = F.store.get("singleSeat");
  if (game && colours.includes(seat)) side = seat;
  const initialForm = () => {
    const last = F.store.get("lastInput", {}) || {};
    const src = last.src || (!M.empty && M.eloScale.shown);
    return { src: src === "lichess" ? "lichess" : "chesscom", user: last.user || M.user || "", text: "", paste: false, list: [] };
  };
  const render = () => { F.render(); window.scrollTo(0, 0); };
  const cancel = () => { busy?.ctl.abort(); busy = null; };
  const progress = (phase, fraction) => {
    busy.phase = phase; busy.fraction = fraction;
    const bar = document.querySelector("[data-sg-progress]");
    if (bar) {
      bar.value = fraction;
      const label = document.querySelector("[data-sg-phase]");
      if (label.textContent !== sg(phase)) label.textContent = sg(phase);
    }
  };
  async function request(input) {
    if (busy) return;
    const ctl = new AbortController();
    busy = { ctl, entry: input?.entry, phase: input ? "fetch" : "fetching", fraction: 0 };
    form.error = "";
    render();
    try {
      if (!input) {
        const list = await app.recentGames(form.src, form.user.trim(), ctl.signal);
        if (ctl.signal.aborted) return;
        form.list = list;
        if (!list.length) form.error = "empty";
      } else {
        const result = await app.reviewSingle(input, (phase, f) => {
          if (busy?.ctl === ctl) progress(phase, f);
        }, ctl.signal);
        if (ctl.signal.aborted) return;
        game = result.review;
        saved = result.saved;
        side = game.color;
        if (saved) F.store.set("singleSeat", side);
        ply = undefined;
        picking = false;
        form.text = "";
      }
    } catch (e) {
      if (ctl.signal.aborted) return;
      form.error = ["chesscom_url", "invalid_pgn", "invalid_url", "not_found", "rate_limited"].includes(e.code) ? e.code : "failed";
    }
    if (busy?.ctl !== ctl) return;
    busy = null;
    render();
  }

  function waiting() {
    return frame(`<section class="sg-wait"><h1 class="title">${sg("title")}</h1>
      ${busy.entry ? `<div class="sg-row">${gameRow(busy.entry)}</div>` : ""}
      <p class="lede" role="status" data-sg-phase>${sg(busy.phase)}</p>
      <progress data-sg-progress max="1" ${busy.fraction ? `value="${busy.fraction}"` : ""} aria-label="${sg("title")}"></progress>
      <button class="btn ghost" data-cancel>${sg("cancel")}</button></section>`, (root) => {
      root.querySelector("[data-cancel]").onclick = () => { cancel(); render(); };
      F.onLeave(() => { if (location.hash !== "#/single") cancel(); });
    });
  }

  function recentList() {
    if (!form.list.length) return "";
    const tally = [["win", "wins"], ["draw", "draws"], ["loss", "losses"]].map(([result, many]) => {
      const n = form.list.filter(({ game: g }) => g.result === result).length;
      return n ? `<li>${chip(result)} <b class="num">${n}</b> ${n === 1 ? F.lbl("result." + result).toLowerCase() : t("app." + many)}</li>` : "";
    }).join("");
    return `<ul class="sg-tally" aria-label="${sg("recent")}">${tally}</ul>
      <ol class="sg-recent">${form.list.map((entry, i) => `<li><button class="sg-row" data-game="${i}">${gameRow(entry)}${F.icon("arrow")}</button></li>`).join("")}</ol>`;
  }

  function picker() {
    form ||= initialForm();
    const paste = form.paste;
    const site = (k) => `<button type="button" data-src="${k}" aria-pressed="${!paste && form.src === k}">${sites[k]}</button>`;
    return frame(`<div class="sg-picker">
      <div class="sg-line"><h1 class="title">${sg("title")}</h1>
        ${game ? `<button class="linkbtn" data-back>${sg("back")}</button>` : ""}</div>
      <p class="lede muted">${sg("subtitle")}</p>
      <form class="cover-form" ${paste ? "data-paste" : "data-recent"} autocomplete="off">
        <div class="cover-sites" role="group" aria-label="${t("cover.source")}">${site("chesscom")}${site("lichess")}</div>
        <button type="button" class="cover-paste" aria-controls="sg-field" aria-expanded="${paste}">
          ${F.icon("paste")}<span>${sg(paste ? "close" : "paste")}</span>
        </button>
        ${paste ? `<label class="cover-pgn" id="sg-field">
          <span class="vh">${sg("paste")}</span>
          <textarea required id="sg-pgn" class="pgn-area" spellcheck="false" autocapitalize="off" placeholder="1. e4 e5 2. Nf3 …&#10;https://lichess.org/…" aria-describedby="sg-hint">${esc(form.text)}</textarea>
          <span id="sg-hint">${sg("pasteHint")}</span>
        </label>` : `<label class="cover-user" id="sg-field"><span class="vh">${t("cover.user.ph")}</span>
          <input required name="username" value="${esc(form.user)}" placeholder="${esc(t("cover.user.ph"))}" autocapitalize="off" spellcheck="false">${F.icon("edit")}</label>`}
        <div class="cover-actions">
          <button type="submit" class="btn primary">${paste ? t("cover.go") : sg("find")}${F.icon("arrow")}</button>
        </div>
      </form>
      ${form.error ? `<p class="formerr" role="alert">${sg(form.error)}</p>` : ""}
      ${paste ? "" : `<div data-found>${recentList()}</div>`}
    </div>`, (root) => {
      const back = root.querySelector("[data-back]");
      if (back) back.onclick = () => { picking = false; form.error = ""; render(); };
      const switchMode = (showPaste, src = form.src) => {
        if (src !== form.src) form.list = [];
        form.src = src;
        form.paste = showPaste;
        form.error = "";
        F.render();
        root.querySelector(showPaste ? "#sg-pgn" : "[name=username]").focus();
      };
      root.querySelector(".cover-paste").onclick = () => switchMode(!paste);
      root.querySelectorAll("[data-src]").forEach((b) => b.onclick = () => switchMode(false, b.dataset.src));
      const field = root.querySelector(paste ? "#sg-pgn" : "[name=username]");
      field.oninput = () => {
        if (form.error) { form.error = ""; root.querySelector(".formerr").remove(); }
        if (paste) form.text = field.value;
        else {
          form.user = field.value;
          form.list = [];
          root.querySelector("[data-found]").replaceChildren();
        }
      };
      root.querySelector(".cover-form").onsubmit = (e) => {
        e.preventDefault();
        if (paste) request({ text: form.text, side: "white", user: form.user });
        else if (form.user.trim()) request();
      };
      root.querySelectorAll("[data-game]").forEach((b) => b.onclick = () => {
        const entry = form.list[+b.dataset.game];
        request({ game: entry.game, entry });
      });
    });
  }

  function population(g, p) {
    const peer = p.peer;
    if (!peer) return `<p class="small muted sg-scope">${sg("scope", { reason: sg(p.outOfScope || "no_model") })}</p>`;
    const label = peer.level ? `<b>${sg(peer.level)} · ${F.pct(peer.pGood)}</b>` : "";
    const text = sg("populationAt", { elo: peer.elo, good: F.pct(peer.pGood, 1), played: F.pct(peer.pPlayed, 1), move: F.san(p.played.san) });
    return `<section class="sg-maia">${label}<p>${text}</p>
      <p class="small muted">${sg("avoidable", { loss: F.n(peer.avoidableLoss, 1) })}</p>
      ${p.curve ? F.maiaFigure(p, { scale: g.eloScale, mover: p.orientation, fno: 2 }) : ""}</section>`;
  }

  function inspector(g, at) {
    const pl = g.plies[at - 1];
    if (!pl) return `<h2 class="h2">${sg("initial")}</h2><p>${t("white")} · ${F.pctv(g.winCurve[0], 1)}</p>`;
    const e = pl.error, tags = [F.lbl("phase." + pl.phase)];
    if (pl.endgameType) tags.push(F.lbl("eg." + pl.endgameType));
    if (e) {
      if (e.category !== "openings" && e.category !== "endgames") tags.push(F.catName(e.category));
      if (e.tactic) tags.push(sg(e.tactic.tag), ...e.tactic.motifs.map((m) => F.lbl("tag." + m)));
      tags.push(...e.clockTags.map((k) => F.lbl("tag." + k)));
    }
    const decisive = g.sides[pl.color].decisivePly === at;
    const cp = pl.score.cp;
    const evaluation = cp != null ? (cp > 0 ? "+" : "") + F.n(cp / 100, 2) : (pl.san.endsWith("#") ? "#" : "#" + pl.score.mate);
    const heading = `<p class="kicker">${tags.join(" · ")}</p>
      <h2 class="h2">${F.mvn(at, pl.san, { cls: e ? "bad" : "", glyph: M.glyph(pl.j) })} ${e ? F.lbl("judg." + e.judgement) : ""}
        ${decisive ? `<em class="sg-decisive">${sg("decisive")}</em>` : ""}</h2>
      <p class="sg-numbers num">${t(pl.color)} · ${F.pctv(pl.winBefore, 1)} → ${F.pctv(pl.winAfter, 1)}
        <span class="muted">${t("white")} · ${evaluation}</span></p>`;
    if (!e) return heading;
    const p = position(g, e);
    const line = (kind, label, start, moves) => moves?.length ? `<div class="sg-pv">
      <button class="linkbtn" data-line-kind="${kind}">${sg(label)} ▷</button><span>${F.line(start, moves, 8)}</span></div>` : "";
    return `${heading}
      ${line("best", "best", at, e.bestLine)}
      ${line("ref", "reply", at + 1, e.refutation)}
      ${e.category === "strategy" ? `<p class="small muted">${sg("strategy")}</p>` : ""}
      ${population(g, p)}`;
  }

  function summary(g, c) {
    const s = g.sides[c];
    const count = (k) => {
      const n = s.errors[k];
      return `<span${n ? "" : ' class="none"'}><b class="num">${n}</b> ${n === 1 ? F.lbl("judg." + k) : sg(k)}</span>`;
    };
    return `<button type="button" class="sg-side" data-seat="${c}" aria-pressed="${c === side}">
      ${marks(outcome(g, c), c)}
      <span class="sg-name">${playerName(g, c)}</span>
      <span class="sg-accuracy"><b class="num">${F.pctv(s.accuracy, 1)}</b> <small>${t("g.accuracy")}</small></span>
      <span class="sg-counts">${["blunder", "mistake", "inaccuracy"].map(count).join("")}</span>
    </button>`;
  }
  function review(g) {
    const errs = g.plies.flatMap((p) => p.error ? [p.error] : []);
    const byPly = Object.fromEntries(errs.map((e) => [e.ply, e]));
    const exercises = g.sides[side].exercises;
    ply ??= g.sides[side].decisivePly || exercises[0] || g.sides[other(side)].decisivePly || errs[0]?.ply || 1;
    const diagram = F.diagram({ p: { fen: g.plies[ply - 1]?.fen || g.startFen, orientation: side }, mode: "fen", draw: false, caption: false, number: false, aria: sg("title") });
    const facts = details(g);
    if (/^https?:\/\//i.test(g.url || "")) facts.push(`<a class="link" href="${esc(g.url)}" target="_blank" rel="noopener noreferrer">${t("g.onSite")} ↗</a>`);
    return frame(`<div class="sg-line">
        <h1 class="sg-players">${player(g, "white")} – ${player(g, "black")} ${g.result ? `<b class="num">${M.pgnResult(g)}</b>` : ""}</h1>
        <button class="linkbtn" data-another>${sg("another")}</button>
      </div>
      <p class="sg-details small muted">${facts.join(" · ")}</p>
      ${saved ? "" : `<p class="formerr">${sg("unsaved")}</p>`}
      <div class="sg-summary" role="group" aria-label="${sg("seat")}">${colours.map((c) => summary(g, c)).join("")}</div>
      <div class="sg-columns sg-review">
        <div class="sg-left">
          <div class="sg-board">${diagram}${F.gameControls(sg("title"))}<p class="dia-line" data-cur></p></div>
          <div class="sg-curve">${F.winCurve(g, errs, true)}</div>
        </div>
        <div class="sg-right">
          <div class="sg-practice">${exercises.length ? `<a class="btn primary" href="#/single/train/1">${sg("practise", { n: exercises.length })}${F.icon("arrow")}</a>` : `<p class="muted">${sg("clean", { side: t(side) })}</p>`}</div>
          <div class="sg-score"><h2 class="h3">${t("g.score")}</h2><div class="score">${F.gameScore(g, byPly, true)}</div></div>
          <section class="sg-inspect"></section>
        </div>
      </div>
      <div class="sg-bridge"><p>${sg("bridge")}</p><a class="more" href="#/" data-study>${sg("study")} →</a></div>`, (root) => {
      root.querySelector("[data-another]").onclick = () => { picking = true; render(); };
      root.querySelectorAll("[data-seat]").forEach((btn) => btn.onclick = () => {
        if (side === btn.dataset.seat) return;
        side = btn.dataset.seat;
        if (saved) F.store.set("singleSeat", side);
        F.render();
        root.querySelector(`[data-seat="${side}"]`).focus({ preventScroll: true });
      });
      root.querySelector("[data-study]").onclick = () => {
        const name = g[side].name;
        const site = /^https?:\/\/(?:www\.)?(lichess\.org|chess\.com)\//i.exec(g.url || "")?.[1].toLowerCase();
        const src = g.source !== "pgn" ? g.source : site ? (site === "lichess.org" ? "lichess" : "chesscom") : form?.src || initialForm().src;
        F.coverState = { src, user: name && name !== "?" ? name : "", n: 100, tc: { bullet: false, blitz: true, rapid: true, daily: false }, load: null, err: null, msg: "" };
      };
      const box = root.querySelector(".sg-inspect"), score = root.querySelector(".score");
      const nextError = root.querySelector('[data-nav="err"]');
      nextError.disabled = !errs.some((e) => e.judgement !== "inaccuracy");
      const go = F.wireGame(root, g, errs, ply, (at, btn) => {
        ply = at;
        box.innerHTML = inspector(g, at);
        F.flushAfter();
        if (!btn) score.scrollTop = 0;
        else {
          const r = btn.getBoundingClientRect(), s = score.getBoundingClientRect();
          if (r.top < s.top || r.bottom > s.bottom) score.scrollTop += r.top - s.top - (s.height - r.height) / 2;
        }
      });
      box.onclick = async (e) => {
        const btn = e.target.closest("[data-line-kind]");
        if (!btn) return;
        const at = ply, p = position(g, byPly[at]);
        const ok = await F.playOn(F.boards[0], p, btn.dataset.lineKind, root.querySelector("[data-cur]"));
        if (ok && box.isConnected && at === ply) go(at);
      };
    });
  }

  function train(g, number) {
    const list = g.sides[side].exercises;
    if (!list.length || number < 1 || number > list.length) {
      return frame(`<p class="lede">${t("er.noEx")}</p><a class="more" href="#/single">${sg("back")}</a>`);
    }
    const at = list[number - 1], p = position(g, g.plies[at - 1].error);
    const diagram = F.diagram({ p, mode: "fen", draw: false, number: false, caption: false, aria: t("toPlay." + p.turn) });
    const next = number < list.length ? `<a class="btn ghost" data-next href="#/single/train/${number + 1}">${t("ex.next")} →</a>`
      : `<a class="btn ghost" data-next href="#/single">${sg("back")}</a>`;
    return frame(`<div class="sg-line"><h1 class="sg-players">${sg("train")} <small class="muted num">${number} / ${list.length}</small></h1>
        <a class="more" href="#/single">${sg("back")}</a></div>
      <div class="sg-columns sg-train">
        <div><p class="sg-prompt"><b>${t("toPlay." + p.turn)}.</b> ${sg("findBest")}</p>
          <div class="ex-board">${diagram}</div>
          <div class="sg-promote" hidden></div>
          <p class="ex-msg" role="status"></p>
          <div class="btnrow"><button class="btn" data-reveal>${sg("reveal")}</button>${next}</div>
        </div>
        <section>
          <div class="dots" aria-label="${t("ex.set")}">${list.map((_, i) => `<a class="${i + 1 === number ? "cur" : ""}" href="#/single/train/${i + 1}">${i + 1}</a>`).join("")}</div>
          <div class="sg-table">${colours.map((c) => `<p class="${c === side ? "me" : ""}">${marks(outcome(g, c), c)}<span>${player(g, c)}</span></p>`).join("")}</div>
          <p class="sg-details small muted">${details(g).join(" · ")}</p>
          <div class="sg-inspect"></div>
        </section>
      </div>`, (root) => {
      const b = F.boards[0], msg = root.querySelector(".ex-msg"), sol = root.querySelector(".sg-inspect");
      const reveal = root.querySelector("[data-reveal]"), promote = root.querySelector(".sg-promote"), chess = F.chess(p.fen);
      let reset;
      const finish = (right) => {
        clearTimeout(reset);
        b.input(null);
        b.setFen(p.fen);
        b.highlight({});
        b.pencil(F.pencilFor(p), { draw: !F.reduced() });
        promote.hidden = true;
        reveal.hidden = true;
        root.querySelector("[data-next]").classList.replace("ghost", "primary");
        msg.className = right ? "ex-msg ok" : "ex-msg";
        const move = F.mvn(at, p.solution.san[0], { glyph: "!" });
        msg.innerHTML = right ? t("ex.right", { move }) : `${t("solution")} · ${move}`;
        sol.innerHTML = inspector(g, at);
        F.flushAfter();
        sol.onclick = async (e) => {
          const btn = e.target.closest("[data-line-kind]");
          if (btn && await F.playOn(b, p, btn.dataset.lineKind) && sol.isConnected) F.resetDia(b, p);
        };
      };
      const tryMove = (uci) => {
        promote.hidden = true;
        if (uci === p.solution.uci[0]) return finish(true);
        b.input(null);
        b.setFen(CernoBoard.applyUci(p.fen, uci), { uci });
        msg.className = "ex-msg no";
        msg.innerHTML = `${F.san(F.uciSan(p.fen, uci))} · ${t("ex.wrong")}`;
        reset = setTimeout(() => { b.setFen(p.fen); b.highlight({}); b.input(input); }, 850);
      };
      const legal = (sq) => chess.moves({ square: sq, verbose: true });
      const input = {
        turn: p.turn,
        dests: (sq) => [...new Set(legal(sq).map((m) => m.to))],
        onMove(from, to) {
          const choices = legal(from).filter((m) => m.to === to);
          if (choices.length === 1) return tryMove(from + to);
          b.input(null);
          b.setFen(p.fen);
          promote.hidden = false;
          promote.innerHTML = `${sg("promote")} ${choices.map(({ promotion: pc }) => `<button type="button" class="btn sm" data-promo="${pc}">${F.san(pc.toUpperCase())}</button>`).join("")}`;
          promote.querySelectorAll("button").forEach((btn) => btn.onclick = () => tryMove(from + to + btn.dataset.promo));
        },
      };
      if (chess) b.input(input);
      reveal.onclick = () => finish(false);
      F.onLeave(() => { clearTimeout(reset); b.stopLine(); });
    });
  }

  F.route(/^\/single$/, () => busy ? waiting() : picking ? picker() : review(game));
  F.route(/^\/single\/train\/(\d+)$/, (i) => game ? train(game, +i)
    : { ...picker(), after: () => location.replace("#/single") });
})();
