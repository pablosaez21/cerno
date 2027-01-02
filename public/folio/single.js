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
  const details = (g) => {
    const facts = [opening(g.opening), time(g.tc, g.timeClass), F.date(g.endTime)].filter((f) => f && f !== "–");
    if (/^https?:\/\//i.test(g.url || "")) facts.push(`<a class="link" href="${esc(g.url)}" target="_blank" rel="noopener noreferrer">${t("g.onSite")} ↗</a>`);
    return `<p class="sg-facts num">${facts.map((f) => `<span>${f}</span>`).join("")}</p>`;
  };
  const position = (g, e) => ({ ...M.posFromError(e, g, g.ladder?.positions[g.id + "#" + e.ply]), grade: e.judgement });
  /* ---------- the nine grades, computed in src/core/grades.ts ---------- */
  const GRADES = ["brilliant", "great", "best", "excellent", "good", "book", "inaccuracy", "mistake", "blunder"];
  const wrong = { inaccuracy: true, mistake: true, blunder: true };
  const signs = CernoBoard.SIGNS;
  const gradeName = (k) => wrong[k] ? F.lbl("judg." + k) : sg("g." + k);
  const signed = (x) => (x < 0 ? "−" : "+") + F.pctv(Math.abs(x), Math.abs(x) < 10 ? 1 : 0);
  // The moves that turned the game, for the win curve.
  const turns = (g) => g.plies.flatMap(({ grade }, i) => ["brilliant", "great", "mistake", "blunder"].includes(grade) ? [{ ply: i + 1, judgement: grade }] : []);
  const frame = (html, after) => ({
    noDock: true, noRibbon: true, noHead: true, standalone: true, noFooter: true, showWm: true, doors: F.doors("single"), title: sg("title"),
    back: M.empty ? "" : `<a class="wb-tostudy sg-study" href="#/contents" aria-label="${sg("toStudy")}">${F.icon("book")}<span>${sg("toStudy")}</span></a>`,
    html: `<div class="sg">${html}</div>`,
    after,
  });

  // Preserve form contents during language changes, reloads (for the searched list) and after a failed request.
  let game = window.CERNO_SINGLE, side = game?.color, form, saved = true, busy;
  // Where the reader is: every game opens at its first position, on the overview. `facing` is the side at the bottom.
  let ply = 0, tab = "overview", facing;
  // Keep the selected exercises across reloads without changing the game result
  // (which is relative to the original player's colour).
  const seat = F.store.get("singleSeat");
  if (game && colours.includes(seat)) side = seat;
  const RECENT_KEY = "cerno.singleRecent";
  const readRecent = () => {
    try {
      const s = JSON.parse(sessionStorage.getItem(RECENT_KEY) || "null");
      if (s && (s.src === "chesscom" || s.src === "lichess") && typeof s.user === "string" && Array.isArray(s.list) && s.list.length) return s;
    } catch {}
    return null;
  };
  const saveRecent = (src, user, list) => {
    try {
      if (list.length) sessionStorage.setItem(RECENT_KEY, JSON.stringify({ src, user, list }));
      else sessionStorage.removeItem(RECENT_KEY);
    } catch {}
  };
  const initialForm = () => {
    const recent = readRecent();
    if (recent) return { src: recent.src, user: recent.user, text: "", paste: false, list: recent.list };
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
        saveRecent(form.src, form.user.trim(), list);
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
        ply = 0;
        tab = "overview";
        facing = undefined;
        form.text = "";
        if (location.hash === "#/single") {
          try { history.replaceState(null, "", "#/single/games"); } catch {}
        }
        busy = null;
        F.go("#/single");
        return;
      }
    } catch (e) {
      if (ctl.signal.aborted) return;
      form.error = ["chesscom_url", "invalid_pgn", "invalid_url", "not_found", "rate_limited"].includes(e.code) ? e.code : "failed";
    }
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
      F.onLeave(() => { if (!/^#\/single(?:\/games)?$/.test(location.hash)) cancel(); });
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
      if (back) back.onclick = () => { form.error = ""; F.go("#/single"); };
      F.onLeave(() => { if (!/^#\/single(?:\/games)?$/.test(location.hash)) app.dropReview(); });
      const switchMode = (showPaste, src = form.src) => {
        if (src !== form.src) { form.list = []; saveRecent(src, form.user, []); }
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
        if (paste) {
          form.text = field.value;
          app.prepareReview(form.text);
        } else {
          form.user = field.value;
          if (form.user.trim()) app.prepareReview();
          form.list = [];
          saveRecent(form.src, form.user, []);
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

  /* ---------- the board stage: evaluation bar, board, nameplates, controls ---------- */
  // White's point of view everywhere: +0.3, −2.4, M2, and # once the king is mated.
  const evaluation = (g, at) => {
    const pl = g.plies[at - 1];
    if (pl?.san.endsWith("#")) return "#";
    if (pl?.score.mate != null) return "M" + Math.abs(pl.score.mate);
    // The first point of the curve is the starting evaluation, unrounded: undo Lichess's win % formula.
    const cp = pl ? pl.score.cp : Math.log(g.winCurve[0] / (100 - g.winCurve[0])) / 0.00368208;
    const v = Math.abs(cp / 100);
    return (v < 0.05 ? "" : cp > 0 ? "+" : "−") + F.n(v, v < 9.95 ? 1 : 0);
  };
  // The clock a side had left at this ply. Nothing when the game brings no clocks, or not that one.
  const clockAt = (g, c, at) => {
    if (!g.plies.some((p) => p.clk != null)) return;
    let i = at;
    while (i && g.plies[i - 1].color !== c) i--;
    return i ? g.plies[i - 1].clk : g.tc?.base;
  };
  function plate(g, c, at) {
    const result = outcome(g, c), clk = clockAt(g, c, at);
    return `${seatMark(c)}<span class="sg-who">${player(g, c)}</span>${result ? tile(result) : ""}
      ${clk == null ? "" : `<span class="sg-clock num${g.plies[at]?.color === c ? " on" : ""}">${F.clockFmt(clk)}</span>`}`;
  }
  function stage(g, { at, orientation, plain }) {
    const fen = g.plies[at - 1]?.fen || g.startFen;
    const plates = [other(orientation), orientation].map((c) => `<div class="sg-plate">${plate(g, c, at)}</div>`);
    return `<div class="sg-stage${plain ? " plain" : ""}">${plates[0]}
      ${plain ? "" : `<div class="sg-gauge" role="meter" aria-label="${sg("gauge")}" aria-valuemin="0" aria-valuemax="100"><i></i><b class="num"></b></div>`}
      ${F.diagram({ p: { fen, orientation }, mode: "fen", draw: false, caption: false, number: false, aria: sg("title") })}
      ${plates[1]}${plain ? "" : F.gameControls(sg("title"), true)}</div>`;
  }
  // The bar fills with White's win probability from White's side of the board; the number sits at the end of whoever is ahead.
  function setGauge(el, g, at, orientation) {
    const w = g.winCurve[at], text = evaluation(g, at), leader = w >= 50 ? "white" : "black";
    el.dataset.bottom = orientation;
    el.dataset.leader = leader;
    el.querySelector("i").style.transform = `scaleY(${w / 100})`;
    el.querySelector("b").textContent = text;
    el.setAttribute("aria-valuenow", Math.round(w));
    el.setAttribute("aria-valuetext", `${text} · ${t("white")} ${F.pctv(w)}`);
  }

  /* ---------- the card of one move ---------- */
  function population(g, p) {
    const peer = p.peer;
    if (!peer) return `<p class="sg-scope">${sg("scope", { reason: sg(p.outOfScope || "no_model") })}</p>`;
    const level = peer.level ? `<b>${sg(peer.level)} · ${F.chance(peer.pGood)}.</b> ` : "";
    const line = sg("populationAt", { elo: peer.elo, good: `<b class="num">${F.chance(peer.pGood)}</b>` });
    return p.curve ? `<details class="sg-elo-drawer"><summary class="sg-maia">${line} <span>${sg("byRating")}</span></summary>
        ${F.maiaFigure(p, { scale: g.eloScale, mover: p.orientation, fno: 1 })}
        <p>${level}${sg("avoidable", { loss: F.n(peer.avoidableLoss, 1) })}</p></details>` : `<p class="sg-maia">${line}</p>`;
  }

  // Why a move that is not an error got its grade: the figures it was decided on, and nothing else.
  function praise(pl, at) {
    const move = pl.better && F.mvn(at, pl.better);
    const figure = (html) => `\u2002<span class="num" title="${sg("winPoints")}">${html}</span>`;
    if (!pl.grade) return sg("why.none", { move }) + figure(signed(-pl.loss));
    if (pl.second) return sg("why." + pl.grade) + figure(sg("overSecond", { gap: signed(pl.bestGap), move: F.mvn(at, pl.second.san[0]) }));
    if (pl.grade === "book") return `${sg("why.book")}${pl.theory ? ` <span>${esc(pl.theory)}</span>` : ""}`;
    if (pl.grade === "best") return move ? sg("why.equal", { move }) : sg("why.best");
    return sg("why." + pl.grade, { move }) + figure(signed(-pl.loss));
  }

  function inspector(g, at) {
    const pl = g.plies[at - 1];
    if (!pl) {
      const first = g.plies.some((p) => p.error && p.error.judgement !== "inaccuracy");
      return `<h2 class="h2">${sg("initial")}</h2><p class="sg-tags">${sg("initialHint")}</p>
        ${first ? `<div class="sg-replay"><button type="button" data-first>${sg("firstError")} <b class="gl">??</b></button></div>` : ""}`;
    }
    const e = pl.error, tags = [F.lbl("phase." + pl.phase)];
    if (pl.endgameType) tags.push(F.lbl("eg." + pl.endgameType));
    if (e) {
      if (e.tactic) tags.push(sg(e.tactic.tag), ...e.tactic.motifs.map((m) => F.lbl("tag." + m)));
      else if (e.category !== "openings" && e.category !== "endgames") tags.push(F.catName(e.category));
      tags.push(...e.clockTags.map((k) => F.lbl("tag." + k)));
      if (g.sides[pl.color].decisivePly === at) tags.push(`<em class="sg-decisive">${sg("decisive")}</em>`);
    } else tags.push(`${t("white")} ${F.pctv(g.winCurve[at])}`);
    const heading = `<div class="sg-verdict${pl.grade ? ` g-${pl.grade}` : ""}">${pl.grade ? CernoBoard.badge(pl.grade) : ""}<h2 class="h2">${F.mvn(at, pl.san)}
        ${pl.grade ? `<span class="sg-judg">${gradeName(pl.grade)}</span>` : ""}</h2>
        <span class="sg-eval num">${evaluation(g, at)}</span></div>
      <p class="sg-tags">${tags.join(" · ")}</p>
      <p class="sg-playing" role="status" hidden></p>`;
    const replay = (kind, label, moves) => moves?.length ? `<button type="button" data-line-kind="${kind}" aria-pressed="false">${sg(label)} <span aria-hidden="true">▷</span></button>` : "";
    if (!e) return `${heading}
      <p class="sg-impact">${praise(pl, at)}</p>
      ${pl.second ? `<p class="dia-line sg-pv" hidden></p>
      <div class="sg-replay">${replay("line", "line", pl.line.san)}${replay("second", "second", pl.second.san)}</div>` : ""}`;
    const p = position(g, e);
    const best = `<span class="sg-bestmv">${F.mvn(at, p.solution.san[0])}</span>`;
    const tag = e.tactic?.tag;
    const reason = (tag === "hanging_piece" || tag === "allowed_tactic" || tag === "allowed_mate") && e.refutation?.length
      ? sg("allows", { line: F.line(at + 1, e.refutation, 4) })
      : (tag === "missed_capture" || tag === "missed_tactic" || tag === "missed_mate") && e.bestLine?.length > 1
        ? sg("bestLine", { line: F.line(at, e.bestLine, 4) })
        : "";
    return `${heading}
      <p class="sg-impact">${sg("wasBest", { move: best })}\u2002<span class="num">${t(pl.color)} ${F.pctv(pl.winBefore)} → ${F.pctv(pl.winAfter)}</span></p>
      ${reason ? `<p class="sg-reason">${reason}</p>` : ""}
      <p class="dia-line sg-pv" hidden></p>
      ${e.category === "strategy" ? `<p class="sg-scope">${sg("strategy")}</p>` : ""}
      <div class="sg-replay">${replay("best", "best", e.bestLine)}${replay("ref", "reply", e.refutation)}</div>
      ${population(g, p)}`;
  }
  // The ladder opens inside a card that scrolls: bring the whole chart into it, without moving the page.
  const showChart = (box) => {
    const chart = box.querySelector(".sg-elo-drawer")?.open && box.querySelector(".mfig");
    if (chart) box.scrollTop += Math.max(0, chart.getBoundingClientRect().bottom + 4 - box.getBoundingClientRect().bottom);
  };
  // What a button of the card replays: the position, and which of its lines (F.playOn).
  function lineOf(g, at, kind) {
    const pl = g.plies[at - 1];
    if (pl.error) return [position(g, pl.error), kind];
    return [{ ply: at, fen: g.plies[at - 2]?.fen || g.startFen, solution: pl[kind], mark: kind === "line" ? signs[pl.grade] : "" }, "best"];
  }
  const playing = { best: "playingBest", ref: "playingRef", line: "playingLine", second: "playingSecond" };
  // The lines play on the board, with their moves in place of the impact line and the game's own evaluation and
  // clocks muted. `back` puts the game back: when the line ends, or when its button is pressed again.
  async function replay(btn, box, board, [p, which], back) {
    const kind = btn.dataset.lineKind, line = box.querySelector(".sg-pv"), status = box.querySelector(".sg-playing");
    const restore = () => {
      const focused = document.activeElement === btn, open = box.querySelector(".sg-elo-drawer")?.open;
      back();
      if (open) box.querySelector(".sg-elo-drawer").open = true;
      if (focused) box.querySelector(`[data-line-kind="${kind}"]`).focus({ preventScroll: true });
    };
    if (btn.getAttribute("aria-pressed") === "true") return restore();
    box.querySelectorAll("[data-line-kind]").forEach((b) => {
      b.setAttribute("aria-pressed", b === btn);
      b.querySelector("span").textContent = b === btn ? "■" : "▷";
    });
    box.querySelector(".sg-tags").hidden = box.querySelector(".sg-impact").hidden = true;
    const reason = box.querySelector(".sg-reason");
    if (reason) reason.hidden = true;
    status.hidden = line.hidden = false;
    status.textContent = sg(playing[kind]);
    box.closest(".sg-columns").classList.toggle("is-replaying", true);
    if (!await F.playOn(board, p, which, line)) return;
    const last = board._lineToken;
    await new Promise((r) => setTimeout(r, 900)); // time to look at the final position
    if (line.isConnected && board._lineToken === last) restore();
  }

  /* ---------- the review: overview and moves ---------- */
  function seatOf(g, c) {
    const s = g.sides[c], result = outcome(g, c);
    return `<button type="button" class="sg-side" data-seat="${c}" aria-pressed="${c === side}">
      <span class="sg-name">${seatMark(c)}<span>${playerName(g, c)}</span>${result ? tile(result) : ""}</span>
      <span class="sg-accuracy"><b class="num">${F.pctv(s.accuracy, 1)}</b> <small>${sg("accuracy")}</small></span>
      <span class="sg-meter" aria-hidden="true"><i style="width:${s.accuracy || 0}%"></i></span>
    </button>`;
  }
  // The best moves and the three errors always have their row; the other grades, when somebody played one.
  const tallies = (g) => `<table class="sg-tallies"><thead class="vh"><tr><th>${t("white")}</th><td></td><th>${t("black")}</th></tr></thead><tbody>${GRADES.flatMap((k) => {
    const n = (c) => g.sides[c].grades[k];
    if (k !== "best" && !wrong[k] && !n("white") && !n("black")) return [];
    const cell = (c) => `<td class="num${n(c) ? "" : " none"}">${n(c)}</td>`;
    return `<tr class="g-${k}">${cell("white")}<th scope="row"><span>${CernoBoard.badge(k)}${sg(wrong[k] ? k : "n." + k)}</span></th>${cell("black")}</tr>`;
  }).join("")}</tbody></table>`;
  // One line per move number, as on a tournament scoresheet. The variations live in the card.
  function scoresheet(g) {
    const cell = (i) => {
      const pl = g.plies[i];
      if (!pl) return "<td></td>";
      const star = pl.grade === "best" ? `<svg viewBox="-15 -15 30 30" role="img" aria-label="${sg("g.best")}"><path d="${CernoBoard.STAR}"/></svg>` : "";
      return `<td><button type="button" class="mv${pl.grade ? ` g-${pl.grade}` : ""}" data-ply="${i + 1}">${F.san(pl.san, { glyph: signs[pl.grade] || star })}</button></td>`;
    };
    const rows = [];
    for (let i = 0; i < g.plies.length; i += 2) rows.push(`<tr><th scope="row" class="num">${M.moveNo(i + 1)}.</th>${cell(i)}${cell(i + 1)}</tr>`);
    if (g.result) rows.push(`<tr class="sg-end"><td colspan="3" class="num">${M.pgnResult(g)}</td></tr>`);
    return `<div class="sg-sheet" aria-label="${t("g.score")}"><table>${rows.join("")}</table></div>`;
  }
  const practise = (g) => {
    const n = g.sides[side].exercises.length;
    return n ? `<a class="btn" href="#/single/train/1">${sg("practise", { side: t(side === "white" ? "asWhite" : "asBlack"), n })}</a>` : `<p class="sg-scope">${sg("clean", { side: t(side) })}</p>`;
  };

  function review(g) {
    const errs = g.plies.flatMap((p) => p.error ? [p.error] : []);
    const orientation = facing || side;
    const tabBtn = (k) => `<button type="button" role="tab" id="sg-tab-${k}" data-tab="${k}" aria-controls="sg-${k}" aria-selected="${k === tab}">${sg(k)}</button>`;
    const panel = (k, html) => `<section id="sg-${k}" class="sg-${k}" role="tabpanel" tabindex="-1" aria-labelledby="sg-tab-${k}"${k === tab ? "" : " hidden"}>${html}</section>`;
    return frame(`<h1 class="vh">${playerName(g, "white")} – ${playerName(g, "black")}</h1>
      <div class="sg-bar"><button type="button" class="sg-back" data-another>${F.icon("arrow")}<span>${sg("games")}</span></button>${details(g)}</div>
      ${saved ? "" : `<p class="formerr">${sg("unsaved")}</p>`}
      <div class="sg-columns sg-review">
        ${stage(g, { at: ply, orientation })}
        <div class="sg-panel">
          <div class="sg-tabs" role="tablist" aria-label="${sg("title")}">${tabBtn("overview")}${tabBtn("moves")}</div>
          ${panel("overview", `
            <div class="sg-count"><p class="sg-kicker" id="sg-seat">${sg("seat")}</p>
              <div class="sg-seats" role="group" aria-labelledby="sg-seat">${colours.map((c) => seatOf(g, c)).join("")}</div>${tallies(g)}</div>
            <div class="sg-curve"><p class="sg-kicker">${t("g.curve")}</p>${F.winCurve(g, turns(g), "overview")}</div>
            <div class="sg-go"><button type="button" class="btn primary" data-start>${sg("start")}${F.icon("arrow")}</button><div data-practise>${practise(g)}</div></div>
            <p class="sg-bridge">${sg("bridge")} <a class="link" href="#/" data-study>${sg("study")} →</a></p>`)}
          ${panel("moves", `
            <div class="sg-inspect"></div>
            ${scoresheet(g)}
            <div class="sg-mini">${F.winCurve(g, turns(g), "mini")}</div>
            <div data-practise>${practise(g)}</div>`)}
        </div>
      </div>`, (root) => {
      root.querySelector("[data-another]").onclick = () => { stop(); F.go("#/single/games"); };
      root.querySelector("[data-study]").onclick = () => {
        const name = g[side].name;
        const site = /^https?:\/\/(?:www\.)?(lichess\.org|chess\.com)\//i.exec(g.url || "")?.[1].toLowerCase();
        const src = g.source !== "pgn" ? g.source : site ? (site === "lichess.org" ? "lichess" : "chesscom") : form?.src || initialForm().src;
        F.coverState = { src, user: name && name !== "?" ? name : "", n: 100, tc: { bullet: false, blitz: true, rapid: true, daily: false }, load: null };
      };
      const columns = root.querySelector(".sg-columns");
      // A line being replayed never outlives the card it was started from.
      const stop = () => { if (columns.classList.contains("is-replaying")) go(ply); };
      const show = (k) => {
        if (k === tab) return;
        stop();
        tab = k;
        for (const b of root.querySelectorAll("[data-tab]")) {
          b.setAttribute("aria-selected", b.dataset.tab === k);
          root.querySelector("#sg-" + b.dataset.tab).hidden = b.dataset.tab !== k;
        }
        // On a phone the overview is longer than the screen: the board must be in view to follow the moves.
        if (k === "moves" && innerWidth < 900) window.scrollTo(0, 0);
        centre();
      };
      root.querySelectorAll("[data-tab]").forEach((b) => b.onclick = () => show(b.dataset.tab));

      const board = F.boards[0], box = root.querySelector(".sg-inspect"), sheet = root.querySelector(".sg-sheet");
      const pinned = root.querySelector(".sg-stage"), gauge = root.querySelector(".sg-gauge"), plates = root.querySelectorAll(".sg-plate");
      const nav = (k) => root.querySelector(`[data-nav="${k}"]`);
      nav("err").disabled = !errs.some((e) => e.judgement !== "inaccuracy");
      let current, scrubbed = false;
      // Keep the move played near the middle of the sheet, whole rows at the top, without scrolling the page.
      const rows = sheet.querySelectorAll("tr");
      const centre = () => {
        const row = Math.max(0, (ply - 1) >> 1), fit = rows.length && sheet.clientHeight / rows[row].offsetHeight;
        sheet.scrollTop = rows[Math.max(0, row - Math.floor((fit - 1) / 2))]?.offsetTop || 0;
      };
      // On a phone the board stays pinned over the moves: after a step from further down, the card comes out from under it.
      const uncover = () => {
        if (innerWidth >= 900) return;
        const under = Math.max(52, pinned.getBoundingClientRect().bottom) - box.getBoundingClientRect().top;
        if (under > 0) window.scrollBy({ top: -under, behavior: F.reduced() ? "auto" : "smooth" });
      };
      const go = F.wireGame(root, g, errs, ply, (at, btn, scrub) => {
        const moved = at !== ply;
        ply = at;
        columns.classList.toggle("is-replaying", false);
        facing = board.orientation;
        setGauge(gauge, g, at, facing);
        plates.forEach((el, i) => el.innerHTML = plate(g, i ? facing : other(facing), at));
        for (const k of ["first", "prev"]) nav(k).setAttribute("aria-disabled", !at);
        for (const k of ["next", "last"]) nav(k).setAttribute("aria-disabled", at === g.plies.length);
        current?.removeAttribute("aria-current");
        btn?.setAttribute("aria-current", "true");
        if (current && document.activeElement === current) btn?.focus({ preventScroll: true });
        current = btn;
        box.innerHTML = inspector(g, at);
        F.flushAfter();
        // A drag along the overview's curve keeps the curve under the pointer until it is let go. One undone leaves no trace.
        if (!scrub && (moved || scrubbed)) { show("moves"); uncover(); }
        scrubbed = scrub === "drag";
        centre();
      });
      root.querySelector("[data-start]").onclick = () => {
        show("moves");
        go(1, true);
        root.querySelector("#sg-moves").focus({ preventScroll: true });
      };
      root.querySelectorAll("[data-seat]").forEach((btn) => btn.onclick = () => {
        side = btn.dataset.seat;
        if (saved) F.store.set("singleSeat", side);
        root.querySelectorAll("[data-seat]").forEach((b) => b.setAttribute("aria-pressed", b === btn));
        root.querySelectorAll("[data-practise]").forEach((el) => el.innerHTML = practise(g));
        if (board.orientation !== side) nav("flip").click();
        else stop();
      });
      box.addEventListener("toggle", () => { centre(); showChart(box); }, true); // closing the ladder brings the sheet back
      box.onclick = (e) => {
        if (e.target.closest("[data-first]")) return nav("err").click();
        const btn = e.target.closest("[data-line-kind]");
        if (btn) replay(btn, box, board, lineOf(g, ply, btn.dataset.lineKind), () => go(ply));
      };
    });
  }

  function train(g, number) {
    const list = g.sides[side].exercises;
    if (!list.length || number < 1 || number > list.length) {
      return frame(`<p class="lede">${t("er.noEx")}</p><a class="more" href="#/single">${sg("back")}</a>`);
    }
    const at = list[number - 1], p = position(g, g.plies[at - 1].error);
    const next = number < list.length ? `<a class="btn ghost" data-next href="#/single/train/${number + 1}">${t("ex.next")} →</a>`
      : `<a class="btn ghost" data-next href="#/single">${sg("back")}</a>`;
    return frame(`<h1 class="vh">${sg("train")}</h1>
      <div class="sg-bar"><a class="sg-back" href="#/single">${F.icon("arrow")}<span>${sg("back")}</span></a>${details(g)}</div>
      <div class="sg-columns sg-train">
        ${stage(g, { at: at - 1, orientation: p.orientation, plain: true })}
        <div class="sg-panel">
          <div class="dots" aria-label="${t("ex.set")}">${list.map((_, i) => `<a class="${i + 1 === number ? "cur" : ""}" href="#/single/train/${i + 1}"${i + 1 === number ? ' aria-current="page"' : ""}>${i + 1}</a>`).join("")}</div>
          <div class="sg-prompt"><h2 class="h2">${t("toPlay." + p.turn)}</h2><p class="sg-tags">${sg("findBest")}</p></div>
          <div class="sg-promote" hidden></div>
          <p class="ex-msg" role="status"></p>
          <div class="sg-inspect"></div>
          <div class="btnrow"><button class="btn" data-reveal>${sg("reveal")}</button>${next}</div>
        </div>
      </div>`, (root) => {
      const b = F.boards[0], msg = root.querySelector(".ex-msg"), sol = root.querySelector(".sg-inspect");
      const reveal = root.querySelector("[data-reveal]"), promote = root.querySelector(".sg-promote"), chess = F.chess(p.fen);
      let reset;
      // Trainer board is before the mistake: show the best move in green and the played move in its grade colour, with no mystery ring.
      const trainSpec = () => ({
        seed: p.key || p.fen,
        tone: p.grade,
        ink: p.solution?.uci[0] ? [{ from: p.solution.uci[0].slice(0, 2), to: p.solution.uci[0].slice(2, 4), color: "var(--g-best)" }] : [],
        pencil: p.played ? [{ from: p.played.uci.slice(0, 2), to: p.played.uci.slice(2, 4) }] : [],
        glyph: p.played ? { sq: p.played.uci.slice(2, 4), grade: p.grade } : undefined,
      });
      const resetBoard = () => { b.stopLine(); b.setFen(p.fen); b.highlight({}); b.pencil(trainSpec(), { draw: !F.reduced() }); };
      const finish = (right) => {
        clearTimeout(reset);
        b.input(null);
        resetBoard();
        promote.hidden = true;
        reveal.hidden = true;
        root.querySelector(".sg-prompt").hidden = true;
        root.querySelector("[data-next]").classList.replace("ghost", "primary");
        msg.className = right ? "ex-msg ok" : "ex-msg";
        const move = F.mvn(at, p.solution.san[0], { glyph: "!" });
        msg.innerHTML = right ? t("ex.right", { move }) : `${t("solution")} · ${move}`;
        const card = () => {
          root.querySelector(".sg-columns").classList.toggle("is-replaying", false);
          sol.innerHTML = inspector(g, at);
          F.flushAfter();
        };
        card();
        sol.addEventListener("toggle", () => showChart(sol), true);
        sol.onclick = (e) => {
          const btn = e.target.closest("[data-line-kind]");
          if (btn) replay(btn, sol, b, lineOf(g, at, btn.dataset.lineKind), () => { resetBoard(); card(); });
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

  F.route(/^\/single$/, () => busy ? waiting() : game ? review(game) : picker());
  F.route(/^\/single\/games$/, () => busy ? waiting() : picker());
  F.route(/^\/single\/train\/(\d+)$/, (i) => game ? train(game, +i)
    : { ...picker(), after: () => location.replace("#/single") });
})();
