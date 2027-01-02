/* Cerno-Folio workbook: the move judge. Mirrors judgeMove() and replyTo() in src/core/library.ts;
 * src/core/__tests__/workbook-ui.test.ts runs both on every built position so they cannot drift.
 * Pure: the caller passes the current FEN and an isMate(fen, uci) test. */
(function (root) {
  const norm = (u) => (String(u).length === 4 ? String(u) : String(u).slice(0, 5).toLowerCase());
  const fenKey = (fen) => String(fen).split(" ").slice(0, 4).join(" ");
  const has = (xs, u) => (xs || []).some((a) => norm(a) === u);
  /** -> "right" | "fine" | "continue" | "near" | "loses" | "wrong" | "off" */
  function judge(item, uci, step, fen, isMate) {
    const u = norm(uci);
    if (item.format === "choice") return norm(item.answer || "") === u ? "right" : has(item.options, u) ? "wrong" : "off";
    if (item.format === "accept") {
      if (item.tree) {
        const node = item.tree[fenKey(fen || item.fen)];
        if (!node) return "wrong";
        if (!has(node.ok, u)) return node.spoils && !has(node.spoils, u) ? "near" : "loses";
        return node.reply && Object.keys(node.reply).some((k) => norm(k) === u) ? "continue" : "right";
      }
      if (has(item.accept, u)) return "right";
      if (has(item.fine, u)) return "fine";
      if (!item.near) return "wrong";
      return has(item.near, u) ? "near" : "loses";
    }
    const line = item.line || [];
    const k = (step || 0) * 2;
    if (k >= line.length) return "wrong";
    const last = k >= line.length - 1;
    if (norm(line[k]) === u) return last ? "right" : "continue";
    if (last && isMate(fen, uci)) return "right";
    return "wrong";
  }
  function reply(item, uci, step, fen) {
    const u = norm(uci);
    if (item.format === "line") return (item.line || [])[(step || 0) * 2 + 1];
    const node = item.tree && item.tree[fenKey(fen || item.fen)];
    const k = node && node.reply && Object.keys(node.reply).find((x) => norm(x) === u);
    return k ? node.reply[k] : undefined;
  }
  root.WBJudge = { judge, reply, norm, fenKey };
})(typeof window !== "undefined" ? window : globalThis);
