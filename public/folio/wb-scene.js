/* The workbook's living board: the pieces of the player's next position orbit over the board like an
 * orrery (kings in the middle, pawns outside) and fall into place: cernere, to sift.
 * The board is the lost roof of the tomb of Eurysaces, a freed slave who made his fortune baking (Rome, Porta Maggiore,
 * first century BC): his frieze shows the flour being sifted. Drawn as an engraver would: hatch and one red pencil.
 * Plain WebGL2, no library: turned pieces, printed hatch for the shade.
 * One canvas for the whole visit: the page is redrawn on every choice, the scene is moved, not restarted.
 * Without WebGL2 F.scene.mount returns false and the page keeps its printed diagram. */
(function () {
  const F = window.F;
  const TAU = Math.PI * 2;

  /* ---------- what stands where (pure, tested) ---------- */
  const SHELL = { K: [1.0, 3.5], Q: [2.05, 3.0], R: [3.05, 2.5], B: [3.95, 2.05], N: [4.75, 1.65], P: [5.65, 1.2] }; // orbit: radius, height
  /** Every piece of a FEN: its square on the board (x right, z towards the viewer) and its orbit. */
  function place(fen, orientation) {
    const s = orientation === "black" ? -1 : 1, out = [];
    fen.split(" ")[0].split("/").forEach((row, r) => {
      let f = 0;
      for (const c of row) {
        if (c >= "1" && c <= "8") { f += +c; continue; }
        out.push({ type: c.toUpperCase(), white: c === c.toUpperCase(), x: s * (f - 3.5), z: s * (r - 3.5) });
        f++;
      }
    });
    for (const [type, [radius, height]] of Object.entries(SHELL)) {
      // each shell is shared out evenly, in the order the pieces already stand around the centre: nobody crosses anybody
      const shell = out.filter((p) => p.type === type).sort((a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x));
      shell.forEach((p, i) => Object.assign(p, { radius, height, angle: (shell.length ? Math.atan2(shell[0].z, shell[0].x) : 0) + (i * TAU) / shell.length }));
    }
    return out;
  }

  /* ---------- another position: nobody jumps ----------
   * A piece that was already there leaves from where it is (orbit and square) and drifts to its new
   * place in REGROUP seconds; the ones the new position does not have shrink away, the new ones grow. */
  const TRACK = ["angle", "radius", "height", "x", "z"];
  /** Where a piece is held now, between its old place and its new one. */
  const held = (p) => { const e = 1 - ease(p.m), o = {}; for (const k of TRACK) o[k] = p[k] + p.d[k] * e; return o; };
  function regroup(old, next, T) {
    const rest = old.filter((p) => !p.gone), out = next.map((p) => {
      const i = rest.findIndex((q) => q.type === p.type && q.white === p.white), o = i < 0 ? null : rest.splice(i, 1)[0];
      const speed = 0.34 / Math.sqrt(p.radius), d = { angle: 0, radius: 0, height: 0, x: 0, z: 0 };
      if (o) {
        const h = held(o);
        for (const k of TRACK) d[k] = h[k] - p[k];
        const a = d.angle + T * (o.speed - speed); // the speed is the shell's: compare where they are, the short way round
        d.angle = Math.atan2(Math.sin(a), Math.cos(a));
      }
      return { ...p, speed, d, m: o ? 0 : 1, seed: o ? o.seed : p.angle, spin: o ? o.spin : 0.25 + (p.radius % 1) * 0.2, s: o ? o.s : 0, k: o ? o.k : 0, wait: o ? 0 : 0.1 * p.radius };
    });
    return [...out, ...old.filter((p) => p.gone), ...rest.map((p) => ({ ...p, gone: true }))];
  }

  /* ---------- geometry: turned pieces, and a carved knight ---------- */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  /** A mesh is a flat list: position, shading normal, outline normal (always smooth, so the outline has no gaps). */
  const push = (m, p, n, o) => m.push(p[0], p[1], p[2], n[0], n[1], n[2], o[0], o[1], o[2]);

  function lathe(m, pts, seg = 40, cx = 0, cy = 0, cz = 0) {
    const sn = pts.slice(1).map((b, i) => { const a = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
    const mix = (a, b) => { const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    const soft = pts.map((_, i) => (i === 0 ? sn[0] : i === pts.length - 1 ? sn[i - 1] : mix(sn[i - 1], sn[i])));
    const at = (j, k) => { const o = soft[j], s = sn[k]; return o[0] * s[0] + o[1] * s[1] > 0.86 ? o : s; };
    for (let k = 0; k < sn.length; k++) for (let i = 0; i < seg; i++) {
      const v = (j, t) => { const a = (t / seg) * TAU, c = Math.cos(a), s = Math.sin(a), n = at(j, k), o = soft[j]; push(m, [cx + pts[j][0] * c, cy + pts[j][1], cz + pts[j][0] * s], [n[0] * c, n[1], n[0] * s], [o[0] * c, o[1], o[0] * s]); };
      v(k, i); v(k + 1, i); v(k + 1, i + 1); v(k, i); v(k + 1, i + 1); v(k, i + 1);
    }
  }
  const ball = (m, r, y, x = 0, z = 0, seg = 24) => lathe(m, Array.from({ length: 13 }, (_, i) => { const a = -Math.PI / 2 + (i / 12) * Math.PI; return [Math.max(0, r * Math.cos(a)), r * Math.sin(a)]; }), seg, x, y, z);
  /** A closed outline (x, y) given a thickness, with a rounded edge. */
  function carve(m, poly, half) {
    const n = poly.length;
    const inward = poly.map((p, i) => { const a = poly[(i + n - 1) % n], b = poly[(i + 1) % n], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [-y / l, x / l]; });
    const rings = [[0.05, -1], [0.02, -0.86], [0, -0.55], [0, 0.55], [0.02, 0.86], [0.05, 1]].map(([d, z]) => poly.map((p, i) => [p[0] + inward[i][0] * d, p[1] + inward[i][1] * d, z * half(p)]));
    const face = (a, b, c, na, nb, nc) => { push(m, a, na, na); push(m, b, nb, nb); push(m, c, nc, nc); };
    const lean = [-0.8, -0.45, 0, 0, 0.45, 0.8];
    const nr = (r, i) => norm([-inward[i][0], -inward[i][1], lean[r] * 1.6]);
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = rings[r][i], b = rings[r][j], c = rings[r + 1][j], d = rings[r + 1][i];
      face(a, b, c, nr(r, i), nr(r, j), nr(r + 1, j)); face(a, c, d, nr(r, i), nr(r + 1, j), nr(r + 1, i));
    }
    const ears = triangulate(rings[0]); // the inset outline: thin triangles of the full one would turn over
    for (const [r, z] of [[0, -1], [5, 1]]) for (const t of ears) for (const i of z > 0 ? t : [t[0], t[2], t[1]]) push(m, rings[r][i], [0, 0, z], nr(r, i));
  }
  function triangulate(poly) {
    const area = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const ix = poly.map((_, i) => i), out = [];
    let guard = 4000;
    while (ix.length > 3 && guard--) {
      for (let i = 0; i < ix.length; i++) {
        const t = [ix[(i + ix.length - 1) % ix.length], ix[i], ix[(i + 1) % ix.length]], [a, b, c] = t.map((k) => poly[k]);
        if (area(a, b, c) <= 1e-9) continue;
        if (ix.some((k) => !t.includes(k) && area(a, b, poly[k]) >= 0 && area(b, c, poly[k]) >= 0 && area(c, a, poly[k]) >= 0)) continue;
        out.push(t); ix.splice(i, 1); break;
      }
    }
    out.push(ix);
    return out;
  }
  function box(m, [x, y, z], [a, b, c]) {
    for (const ax of [0, 1, 2]) for (const s of [-1, 1]) {
      const n = [0, 0, 0]; n[ax] = s;
      const u = [0, 0, 0], v = [0, 0, 0]; u[(ax + 1) % 3] = 1; v[(ax + 2) % 3] = s;
      const q = (i, j) => { const p = [n[0] + i * u[0] + j * v[0], n[1] + i * u[1] + j * v[1], n[2] + i * u[2] + j * v[2]]; push(m, [x + p[0] * a, y + p[1] * b, z + p[2] * c], n, norm(p)); };
      q(-1, -1); q(1, -1); q(1, 1); q(-1, -1); q(1, 1); q(-1, 1);
    }
  }
  /** Changes the vertices already in a mesh from `from` on. */
  const reshape = (m, from, fn) => { for (let i = from; i < m.length; i += 9) { const [q, n] = fn(m.slice(i, i + 3), m.slice(i + 3, i + 6)); for (let k = 0; k < 3; k++) { m[i + k] = q[k]; m[i + 3 + k] = n[k]; m[i + 6 + k] = n[k]; } } };
  const FOOT = [[0, 0], [0.37, 0], [0.385, 0.05], [0.36, 0.11], [0.3, 0.14], [0.31, 0.18], [0.25, 0.23]];
  const smooth = (p, times) => { for (let t = 0; t < times; t++) p = p.flatMap((a, i) => { const b = p[(i + 1) % p.length]; return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]]; }); return p; };
  const MAKE = {
    P(m) { lathe(m, [...FOOT, [0.17, 0.36], [0.125, 0.55], [0.12, 0.6], [0.2, 0.63], [0.2, 0.66], [0.1, 0.7]]); ball(m, 0.185, 0.84); },
    B(m) { lathe(m, [...FOOT, [0.17, 0.4], [0.12, 0.72], [0.115, 0.82], [0.22, 0.86], [0.22, 0.89], [0.12, 0.93], [0.18, 1.02], [0.195, 1.11], [0.16, 1.23], [0.09, 1.34], [0.03, 1.39], [0, 1.39]]); ball(m, 0.055, 1.43); },
    R(m) {
      lathe(m, [...FOOT, [0.21, 0.4], [0.19, 0.68], [0.2, 0.74], [0.29, 0.8], [0.29, 0.92], [0.2, 0.92], [0.2, 0.86], [0, 0.86]], 72);
      // the shaft is a fluted column
      reshape(m, 0, (q, n) => {
        if (q[1] < 0.3 || q[1] > 0.72) return [q, n];
        const a = Math.atan2(q[2], q[0]), c = Math.cos(a * 9), k = 1.04 + 0.09 * c, t = 0.75 * Math.sin(a * 9);
        return [[q[0] * k, q[1], q[2] * k], norm([n[0] - Math.sin(a) * t, n[1], n[2] + Math.cos(a) * t])];
      });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; box(m, [0.235 * Math.cos(a), 0.98, 0.235 * Math.sin(a)], [0.055, 0.07, 0.055]); }
    },
    Q(m) {
      lathe(m, [...FOOT, [0.18, 0.44], [0.125, 0.86], [0.12, 1.0], [0.23, 1.04], [0.23, 1.08], [0.13, 1.12], [0.17, 1.24], [0.26, 1.44], [0.22, 1.46], [0.12, 1.5], [0, 1.54]]);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; ball(m, 0.05, 1.49, 0.245 * Math.cos(a), 0.245 * Math.sin(a), 12); }
      ball(m, 0.065, 1.59);
    },
    K(m) {
      lathe(m, [...FOOT, [0.19, 0.46], [0.135, 0.92], [0.13, 1.06], [0.25, 1.1], [0.25, 1.14], [0.14, 1.18], [0.18, 1.32], [0.25, 1.5], [0.24, 1.54], [0.08, 1.62], [0, 1.63]]);
      box(m, [0, 1.75, 0], [0.04, 0.14, 0.04]); box(m, [0, 1.77, 0], [0.11, 0.04, 0.04]);
    },
    N(m) {
      lathe(m, [...FOOT, [0.27, 0.27], [0, 0.29]]);
      const head = [[-0.23, 0.24], [0.23, 0.24], [0.22, 0.38], [0.1, 0.55], [0.07, 0.7], [0.16, 0.74], [0.3, 0.66], [0.4, 0.7], [0.42, 0.82], [0.33, 0.95], [0.23, 1.06], [0.17, 1.15], [0.13, 1.3], [0.03, 1.19], [-0.1, 1.17], [-0.23, 1.04], [-0.3, 0.84], [-0.31, 0.6], [-0.27, 0.4]];
      carve(m, smooth(head, 2), (p) => 0.18 - 0.06 * Math.max(0, Math.min(1, (p[1] - 0.45) / 0.6)));
      for (const z of [-1, 1]) ball(m, 0.034, 0.985, 0.185, z * 0.115, 10);
    },
    // the kings wear laurel, light on dark and dark on light: two rows of leaves
    laurel(m) {
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * TAU, up = i % 2 ? 0.045 : -0.045, from = m.length, c = Math.cos(a), z = Math.sin(a);
        ball(m, 0.05, 0, 0, 0, 8);
        reshape(m, from, (q, n) => { const u = q[0] * 0.8 + 0.275, v = q[2] * 2, y = q[1] * 0.75 + up + (i % 2 ? 1 : -1) * q[2] * 0.7 + 1.42; return [[u * c - v * z, y, u * z + v * c], norm([n[0] * c - n[2] * z * 0.5, n[1], n[0] * z + n[2] * c * 0.5])]; });
      }
    },
    // the crest of a Roman helmet, on every knight, in red
    crest(m) {
      const rim = [[0.16, 1.18], [0.02, 1.16], [-0.12, 1.12], [-0.24, 1.0], [-0.31, 0.82], [-0.33, 0.62]];
      const top = [[-0.47, 0.56], [-0.5, 0.84], [-0.41, 1.12], [-0.24, 1.32], [-0.02, 1.42], [0.17, 1.4]];
      carve(m, smooth([...rim, ...top].reverse(), 1), () => 0.055);
    },
  };

  /* ---------- the tomb of Eurysaces: cornice, frieze, three rows of kneading bins, inscription, and the columns the ground has half swallowed ---------- */
  const WALL = 4.08, FRIEZE = -0.56, UPPER = -1.7, BAND = -5.2, LOWER = -5.68, GROUND = -7.25;
  function tomb(m) {
    const slab = (half, top, low) => box(m, [0, (top + low) / 2, 0], [half, (top - low) / 2, half]);
    slab(4.36, -0.34, -0.46); slab(4.24, -0.46, FRIEZE);
    slab(WALL, FRIEZE, BAND); slab(4.17, UPPER + 0.09, UPPER); slab(4.17, BAND, LOWER); slab(3.62, LOWER, GROUND);
    for (let q = 0; q < 4; q++) {
      const c = [1, 0, -1, 0][q], z = [0, 1, 0, -1][q], put = (from) => reshape(m, from, (p, n) => [[p[0] * c - p[2] * z, p[1], p[0] * z + p[2] * c], [n[0] * c - n[2] * z, n[1], n[0] * z + n[2] * c]]);
      const from = m.length, high = (LOWER - GROUND) / 2, mid = (LOWER + GROUND) / 2;
      for (let i = 0; i < 15; i++) box(m, [(i - 7) * 0.58, FRIEZE - 0.05, WALL + 0.06], [0.09, 0.05, 0.06]); // the cornice's brackets
      for (const x of [-1.125, 1.125]) box(m, [x, mid, 3.8], [0.225, high, 0.28]);
      box(m, [-3.615, mid, 3.615], [0.465, high, 0.465]);
      for (const x of [-2.7, -1.8, -0.45, 0.45, 1.8, 2.7]) lathe(m, [[0.45, GROUND], [0.45, LOWER]], 40, x, 0, 3.64);
      put(from);
    }
  }
  /** What is carved on it, white on black: two friezes of bakers at work (the sifting is on the front) and what the stone says. */
  function carving() {
    const cv = document.createElement("canvas"); cv.width = 2048; cv.height = 640;
    const c = cv.getContext("2d"), G = 196;
    c.fillStyle = "#000"; c.fillRect(0, 0, 2048, 640); c.fillStyle = c.strokeStyle = "#fff"; c.lineCap = c.lineJoin = "round";
    const path = (pts, w) => { c.beginPath(); pts.forEach((p, i) => c[i ? "lineTo" : "moveTo"](p[0], p[1])); if (w) { c.lineWidth = w; c.stroke(); } else { c.closePath(); c.fill(); } };
    const dot = (x, y, a, b = a) => { c.beginPath(); c.ellipse(x, y, a, b, 0, 0, TAU); c.fill(); };
    // a baker in a tunic, and where the hands go
    const man = (x, ...hands) => { dot(x, 40, 13, 15); path([[x - 17, 62], [x + 17, 62], [x + 25, 138], [x - 25, 138]]); path([[x - 11, 138], [x - 13, G]], 11); path([[x + 11, 138], [x + 14, G]], 11); for (const [a, b] of hands) path([[x + Math.sign(a) * 13, 68], [x + a * 0.55, Math.max(b, 92)], [x + a, b]], 10); };
    const table = (x, w) => { path([[x, 122], [x + w, 122]], 12); for (const q of [x + 10, x + w - 10]) path([[q, 122], [q, G]], 10); };
    // the sieve is the page's one red word: cernere (green here is red on the stone)
    const sieve = (x) => { c.fillStyle = "#0f0"; path([[x - 46, 66], [x + 46, 66], [x + 38, 90], [x - 38, 90]]); for (let i = -2; i <= 2; i++) dot(x + i * 15, 103 + (i % 2 ? 7 : 0), 4); c.fillStyle = "#fff"; };
    const mill = (x) => { path([[x - 42, 62], [x + 42, 62], [x + 13, 108], [x + 44, 150], [x - 44, 150], [x - 13, 108]]); path([[x - 46, G - 20], [x + 46, G - 20]], 38); };
    const donkey = (x, s) => { dot(x, 112, 44, 21); path([[x + s * 34, 104], [x + s * 60, 72]], 21); path([[x + s * 58, 72], [x + s * 82, 88]], 15); path([[x + s * 56, 66], [x + s * 52, 44]], 7); for (const q of [-34, -20, 22, 36]) path([[x + q, 118], [x + q + 3, G]], 9); path([[x - s * 42, 104], [x - s * 56, 146]], 6); };
    const loaves = (x, n) => { for (let i = 0; i < n; i++) dot(x + i * 30, 108, 12, 8); };
    const ground = () => path([[0, G + 5], [2048, G + 5]], 6);
    ground(); // grain in, the mills, the flour sifted, the flour looked at
    man(70, [30, 60], [-18, 54]); dot(88, 30, 30, 17); man(180, [28, 58], [-20, 54]); dot(200, 30, 30, 17); table(260, 200); man(300, [44, 110]); man(420, [-44, 110]);
    donkey(570, 1); mill(720); man(830, [-46, 84]); donkey(950, 1); mill(1100); man(1210, [-46, 84], [30, 120]);
    table(1290, 330); man(1340, [70, 78]); man(1570, [-70, 78]); sieve(1455);
    man(1690, [70, 78]); table(1740, 250); sieve(1805); man(1920, [-70, 78]);
    c.translate(0, 212); ground(); // the dough kneaded, the loaves shaped, the oven
    donkey(90, 1); path([[190, 110], [290, 110], [278, G], [202, G]]); path([[240, 40], [240, 110]], 12); path([[150, 74], [240, 60]], 8); man(350, [-48, 96]);
    for (const x of [430, 960]) { table(x, 470); loaves(x + 40, 14); for (const q of [70, 180, 290, 400]) man(x + q, [30, 104], [-30, 104]); }
    man(1500, [70, 118], [40, 112]); path([[1530, 116], [1690, 116]], 8);
    c.beginPath(); c.arc(1780, G, 118, Math.PI, 0); c.fill(); c.fillStyle = "#000"; c.beginPath(); c.arc(1770, 150, 40, Math.PI, 0); c.rect(1730, 150, 80, 14); c.fill(); c.fillStyle = "#fff";
    man(1960, [40, 100], [-30, 96]);
    c.setTransform(1, 0, 0, 1, 0, 0); c.textAlign = "center"; c.textBaseline = "middle";
    const serif = getComputedStyle(document.documentElement).getPropertyValue("--serif") || "serif";
    ["EST HOC MONIMENTVM MARCEI VERGILEI EVRYSACIS", "PISTORIS REDEMPTORIS APPARET"].forEach((x, i) => { c.font = `600 ${i ? 84 : 76}px ${serif}`; if ("letterSpacing" in c) c.letterSpacing = i ? "14px" : "2px"; c.fillText(x, 1024, 424 + 54 + i * 108, 1960); });
    return cv;
  }

  /* ---------- shaders ---------- */
  const VS = `#version 300 es
    layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aO;
    uniform mat4 uVP, uM; uniform vec2 uRes; uniform float uPx;
    out vec3 vN; out vec3 vW; out vec3 vO;
    void main(){ vec4 w=uM*vec4(aP,1.); vW=w.xyz; vO=aP; vN=mat3(uM)*aN; gl_Position=uVP*w;
      if(uPx>0.){ vec4 n=uVP*vec4(mat3(uM)*aO,0.); vec2 d=n.xy*uRes; gl_Position.xy+=normalize(d+vec2(1e-6))*uPx*2./uRes*gl_Position.w; } }`;
  // shade as an engraver does: parallel strokes that thicken where the light leaves
  const FS = `#version 300 es
    precision highp float; in vec3 vN; in vec3 vW; out vec4 o;
    uniform vec3 uBase,uLine,uEye; uniform vec2 uC; uniform float uDpr,uBlack,uFlat;
    float hatch(float c,float w){ float f=abs(fract(c)-.5)*2., a=fwidth(c)*1.6; return 1.-smoothstep(w-a,w+a,f); }
    void main(){ if(uFlat>.5){ o=vec4(uBase,1.); return; }
      vec3 n=normalize(vN), l=normalize(vec3(-.55,.75,.6)); float d=dot(n,l)*.5+.5, rim=1.-max(0.,dot(n,normalize(uEye-vW)));
      vec2 p=(gl_FragCoord.xy-uC)/uDpr; float c=(p.x-p.y)/3.6, w;
      if(uBlack>.5) w=smoothstep(.74,1.,d)*.62; else w=smoothstep(.3,.95,1.-d+rim*rim*.25)*.8;
      float a=w>.02?hatch(c,w):0.; o=vec4(mix(uBase,uLine,a),1.); }`;
  const FLOOR = `#version 300 es
    precision highp float; in vec3 vN; in vec3 vW; out vec4 o;
    uniform vec3 uBase,uLine; uniform vec4 uS[32]; uniform int uNS; uniform float uTone,uNight;
    float line(float d,float w){ float a=fwidth(d); return 1.-smoothstep(w-a*.5,w+a*.5,abs(d)); }
    float hatch(float c,float w){ float f=abs(fract(c)-.5)*2., a=fwidth(c)*1.6; return 1.-smoothstep(w-a,w+a,f); }
    void main(){ if(vN.y<.5){ o=vec4(mix(uBase,uLine,hatch((vW.x+vW.z)*9.,.5)*uTone),1.); return; }
      vec2 p=vW.xz; float m=max(abs(p.x),abs(p.y)), k=0.;
      if(m<4.){ vec2 q=floor(p+4.); if(mod(q.x+q.y,2.)>.5) k=hatch((p.x+p.y)*7.,.24)*uTone; }
      k=max(k,line(m-4.02,.022)); k=max(k,line(m-4.17,.036));
      float s=0.; for(int i=0;i<uNS;i++){ float r=uS[i].z, e=length(p-uS[i].xy); s=max(s,(1.-smoothstep(r*.55,r,e))*uS[i].w); }
      if(uNight>.5) k*=1.-s; else if(s>.02) k=max(k,hatch((p.x-p.y)*7.,s*.8)*.85); // on a dark page a shadow takes the ink away
      o=vec4(mix(uBase,uLine,k),1.); }`;
  // The monument is drawn on plain walls: the frieze, the bins (hollow: one looks into them), the pilasters and the letters.
  const STONE = `#version 300 es
    precision highp float; in vec3 vN; in vec3 vW; in vec3 vO; out vec4 o;
    uniform vec3 uBase,uLine,uRed,uEye; uniform vec2 uC; uniform float uDpr,uFlat,uTone; uniform sampler2D uText;
    float line(float d,float w){ float a=fwidth(d); return 1.-smoothstep(w-a*.5,w+a*.5,abs(d)); }
    float hatch(float c,float w){ float f=abs(fract(c)-.5)*2., a=fwidth(c)*1.6; return 1.-smoothstep(w-a,w+a,f); }
    void main(){
      vec3 n=normalize(vN); vec2 p=(gl_FragCoord.xy-uC)/uDpr; float s=(p.x-p.y)/3.6, k=0., red=0., y=vO.y;
      // the foot goes into the ground: the engraving ends in strokes, not in a cut
      if(abs(fract((p.x-p.y)/5.)-.5)*2.>smoothstep(${GROUND.toFixed(2)},${(GROUND + 1.3).toFixed(2)},y)*1.3) discard;
      if(uFlat>.5){ o=vec4(uBase,1.); return; }
      float shade=1.-(dot(n,normalize(vec3(-.2,.5,.75)))*.5+.5), w=smoothstep(.3,.95,shade)*.85; if(w>.03) k=hatch(s,w);
      if(abs(n.y)<.5){
        bool f=abs(n.z)>.5; vec3 r=f?vec3(sign(n.z),0.,0.):vec3(0.,0.,-sign(n.x)); float x=dot(vO,r), m=max(abs(vO.x),abs(vO.z));
        if(m>${(WALL - 0.01).toFixed(2)}&&m<${(WALL + 0.01).toFixed(2)}&&y>${BAND.toFixed(2)}){
          if(y>${UPPER.toFixed(2)}){ vec2 q=vec2(x/8.16+.5,(${(FRIEZE - 0.12).toFixed(2)}-y)/.9); if(q.y>0.&&q.y<1.){ vec4 T=texture(uText,vec2(q.x,(q.y+(f?0.:1.))*212./640.)); red=max(T.g-T.b,0.); k=max(k,T.b)*(1.-red); } }
          else {
            vec2 c=vec2(clamp(floor(x/1.28+.5),-2.,2.)*1.28,clamp(floor((y+3.45)/1.13+.5),-1.,1.)*1.13-3.45), q=vec2(x,y)-c; float d=length(q);
            if(d<.31){ // where the eye's ray meets the wall of the bin
              vec3 v=normalize(vW-uEye); vec2 e=vec2(dot(v,r),v.y); float z=max(-dot(v,n),1e-3), a=dot(e,e), b=dot(q,e), t=(-b+sqrt(max(b*b-a*(d*d-.0961),0.)))/a, h=t*z;
              float g=smoothstep(0.,.3,q.y+e.y*t); k=h>.75?1.:max(hatch(s,.3+.75*h+.25*g),hatch((p.x+p.y)/3.6,.7*h+.3*g)); }
            k=max(k,max(line(d-.31,.017),line(d-.47,.014)));
            if(d>.47){ vec2 g=q-vec2(.07,-.07); if(length(g)<.47) k=max(k,hatch(s,.6)); } // the rims stand a little proud
            float e=abs(x)-3.42; k=max(k,line(e,.011)); // corner pilasters and their capitals
            if(e>0.&&y>${(UPPER - 0.46).toFixed(2)}){ float u=y-(${(UPPER - 0.46).toFixed(2)}); k=max(k,max(line(u-.02,.012),line(u-.36,.012)));
              vec2 a=vec2(min(e,.66-e)-.1,u-.24); k=max(k,max(line(length(a)-.085,.014),line(length(a)-.03,.014))); k=max(k,line(length(vec2(e-.33,(u-.08)*.8))-.14,.012)*step(.08,u)); }
          }
        } else if(m>4.16&&m<4.18&&y<${BAND.toFixed(2)}&&y>${LOWER.toFixed(2)}){ vec2 q=vec2(x/8.34+.5,(${(BAND - 0.02).toFixed(2)}-y)/.44); if(q.y>0.&&q.y<1.) k=max(k,texture(uText,vec2(q.x,(424.+(q.y+(f?0.:1.))*108.)/640.)).r); }
      }
      o=vec4(mix(mix(uBase,uLine,k*uTone),uRed,red),1.); }`;

  /* ---------- matrices (column first) ---------- */
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
  function camera(eye, at, fov, asp) {
    const f = 1 / Math.tan(fov / 2), n = 2, r = 80, z = norm(sub(eye, at)), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
    const dot = (a) => -(a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2]);
    return mul([f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, (2 * r * n) / (n - r), 0], [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, dot(x), dot(y), dot(z), 1]);
  }
  function model(x, y, z, yaw, tx, tz, s) {
    const [cy, sy, cx, sx, cz, sz] = [Math.cos(yaw), Math.sin(yaw), Math.cos(tx), Math.sin(tx), Math.cos(tz), Math.sin(tz)];
    // tilt after turn: Rx * Rz * Ry
    const a = [cz * cy, cx * sz * cy + sx * sy, sx * sz * cy - cx * sy], b = [-sz, cx * cz, sx * cz], c = [cz * sy, cx * sz * sy - sx * cy, sx * sz * sy + cx * cy];
    return new Float32Array([a[0] * s, a[1] * s, a[2] * s, 0, b[0] * s, b[1] * s, b[2] * s, 0, c[0] * s, c[1] * s, c[2] * s, 0, x, y, z, 1]);
  }

  /* ---------- what every scene of the house needs ---------- */
  function context() {
    const cv = document.createElement("canvas");
    const gl = cv.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: "low-power" });
    return gl ? { cv, gl } : null;
  }
  function program(gl, vs, fs) {
    const p = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i).name.replace("[0]", ""); u[a] = gl.getUniformLocation(p, a); }
    return { p, u };
  }
  function mesh(gl, make) {
    const m = []; make(m);
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m), gl.STATIC_DRAW);
    for (const i of [0, 1, 2]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12); }
    return { vao, n: m.length / 9 };
  }
  /** Sizes the canvas to its box and clears it. Null while it has no box. */
  function sheet({ gl, cv }) {
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
    if (!w || !h) return null;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    return { w, h, dpr };
  }
  /** Runs a scene only while it can be seen: `step` then `draw` each frame. Returns the call that wakes it. */
  function stage(cv, { step, draw, paint, lost }) {
    let raf = 0, on = false, last = 0, repaint = 0;
    const loop = (now) => {
      raf = 0;
      if (!cv.isConnected || !on || document.hidden || F.reduced()) return;
      const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
      if (repaint > 0) { repaint -= dt; paint(); }
      step(dt); draw();
      raf = requestAnimationFrame(loop);
    };
    const wake = () => { if (!raf && on && !F.reduced()) { last = performance.now(); raf = requestAnimationFrame(loop); } };
    document.addEventListener("visibilitychange", wake);
    new MutationObserver(() => { repaint = 0.8; if (F.reduced() && cv.isConnected) { paint(); draw(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    cv.addEventListener("webglcontextlost", () => { const box = cv.parentElement; cv.remove(); box && box.classList.remove("on"); lost(box); });
    new ResizeObserver(() => cv.isConnected && draw()).observe(cv);
    new IntersectionObserver((e) => { on = e[e.length - 1].isIntersecting; wake(); }).observe(cv);
    return wake;
  }

  /* ---------- the scene ---------- */
  const FLOAT = 9.5, REST = 4.5, FALL = 1.5, STAGGER = 0.9, REGROUP = 1.1; // seconds
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  let S = null, dead = false;

  function create() {
    const g = context();
    if (!g) return null;
    const { cv, gl } = g, M = {};
    for (const k of Object.keys(MAKE)) M[k] = mesh(gl, MAKE[k]);
    return { cv, gl, M, slab: mesh(gl, (m) => box(m, [0, -0.17, 0], [4.27, 0.17, 4.27])), stone: mesh(gl, tomb), text: gl.createTexture(), piece: program(gl, VS, FS), floor: program(gl, VS, FLOOR), rock: program(gl, VS, STONE), pieces: [], t: 0, want: 0, clock: 0, hold: false, look: [0, 0], aim: [0, 0], col: null };
  }

  /** The carving, printed again once the page's typeface has arrived. */
  function inscribe() {
    const { gl, text } = S;
    gl.bindTexture(gl.TEXTURE_2D, text); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, carving()); gl.generateMipmap(gl.TEXTURE_2D);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }

  /** The page's own colours, whatever the theme (oklch included), as 0..1 triples. */
  const swatch = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  function colours() {
    const cs = getComputedStyle(document.documentElement);
    const rgb = (name) => { swatch.fillStyle = "#000"; swatch.fillStyle = cs.getPropertyValue(name).trim(); swatch.fillRect(0, 0, 1, 1); return [...swatch.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255); };
    const paper = rgb("--paper"), ink = rgb("--ink"), night = paper[0] < ink[0];
    return { paper, ink, red: rgb("--red"), night, bone: rgb("--bone"), dark: night ? paper : ink };
  }

  function draw() {
    const { gl, col, piece: P, floor: B, rock: R } = S;
    const page = col && sheet(S);
    if (!page) return;
    const { w, h, dpr } = page;
    // the camera backs off until the monument fits the width (and the pieces the height)
    const fov = 0.3, asp = w / h, t = Math.tan(fov / 2), dist = Math.max(7 / (t * asp), 7.75 / t);
    const yaw = 0.45 + S.look[0] * 0.2, pitch = 0.52 + S.look[1] * 0.1, at = [0, -1.95, 0]; // from a corner, as one comes to it from the road
    const eye = [at[0] + dist * Math.sin(yaw) * Math.cos(pitch), at[1] + dist * Math.sin(pitch), dist * Math.cos(yaw) * Math.cos(pitch)];
    const vp = camera(eye, at, fov, asp), T = S.t;
    const live = S.pieces.map((p) => {
      const s = ease(p.s), q = held(p), a = q.angle + T * p.speed, e = 1 - s;
      const ox = q.radius * Math.cos(a), oz = q.radius * Math.sin(a), oy = q.height + 0.28 * Math.sin(T * 0.9 + p.seed * 2.3) + 0.3 * Math.sin(a + q.radius);
      const x = ox * e + q.x * s, z = oz * e + q.z * s, y = oy * e + 1.1 * Math.sin(Math.PI * s) * 0.5;
      // knights land in profile, as in a diagram
      const turn = (T * p.spin + p.seed) % TAU, home = p.type === "N" ? Math.PI : 0;
      const m = model(x, Math.max(0, y), z, (((turn - home + Math.PI * 5) % TAU) - Math.PI) * e + home, 0.42 * Math.sin(T * 0.6 + p.seed * 3) * e, 0.42 * Math.cos(T * 0.5 + p.seed) * e, (1.1 + 0.2 * e) * p.k);
      return { p, m, x, y: Math.max(0, y), z };
    });

    gl.useProgram(R.p); gl.uniformMatrix4fv(R.u.uVP, false, vp); gl.uniformMatrix4fv(R.u.uM, false, model(0, 0, 0, 0, 0, 0, 1)); gl.uniform2f(R.u.uRes, w, h); gl.uniform2f(R.u.uC, w / 2, h / 2); gl.uniform1f(R.u.uDpr, dpr);
    gl.uniform3fv(R.u.uLine, col.dark); gl.uniform1f(R.u.uTone, col.night ? 0.9 : 0.8); gl.uniform3fv(R.u.uEye, eye); gl.uniform3fv(R.u.uRed, col.red); gl.bindVertexArray(S.stone.vao);
    gl.uniform1f(R.u.uFlat, 0); gl.uniform1f(R.u.uPx, 0); gl.uniform3fv(R.u.uBase, col.bone); gl.drawArrays(gl.TRIANGLES, 0, S.stone.n);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); gl.uniform1f(R.u.uFlat, 1); gl.uniform1f(R.u.uPx, 1.1 * dpr); gl.uniform3fv(R.u.uBase, col.dark); gl.drawArrays(gl.TRIANGLES, 0, S.stone.n); gl.disable(gl.CULL_FACE);

    gl.useProgram(B.p); gl.uniformMatrix4fv(B.u.uVP, false, vp); gl.uniformMatrix4fv(B.u.uM, false, model(0, 0, 0, 0, 0, 0, 1));
    gl.uniform2f(B.u.uRes, w, h); gl.uniform1f(B.u.uPx, 0); gl.uniform3fv(B.u.uBase, col.paper); gl.uniform3fv(B.u.uLine, col.ink); gl.uniform1f(B.u.uTone, col.night ? 0.5 : 0.72); gl.uniform1f(B.u.uNight, col.night ? 1 : 0);
    const sh = new Float32Array(128);
    live.slice(0, 32).forEach((q, i) => sh.set([q.x + q.y * 0.3, q.z - q.y * 0.12, 0.5 + q.y * 0.07, q.p.k / (1 + q.y * 0.5)], i * 4));
    gl.uniform4fv(B.u.uS, sh); gl.uniform1i(B.u.uNS, Math.min(32, live.length));
    gl.bindVertexArray(S.slab.vao); gl.drawArrays(gl.TRIANGLES, 0, S.slab.n);

    gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.uVP, false, vp); gl.uniform2f(P.u.uRes, w, h); gl.uniform3fv(P.u.uEye, eye); gl.uniform1f(P.u.uDpr, dpr);
    for (const { p, m } of live) {
      if (p.k < 0.01) continue;
      const cx = vp[0] * m[12] + vp[4] * m[13] + vp[8] * m[14] + vp[12], cy = vp[1] * m[12] + vp[5] * m[13] + vp[9] * m[14] + vp[13], cw = vp[3] * m[12] + vp[7] * m[13] + vp[11] * m[14] + vp[15];
      gl.uniformMatrix4fv(P.u.uM, false, m); gl.bindVertexArray(S.M[p.type].vao);
      gl.uniform2f(P.u.uC, (cx / cw * 0.5 + 0.5) * w, (cy / cw * 0.5 + 0.5) * h);
      gl.uniform1f(P.u.uFlat, 0); gl.uniform1f(P.u.uPx, 0); gl.uniform1f(P.u.uBlack, p.white ? 0 : 1);
      gl.uniform3fv(P.u.uBase, p.white ? col.bone : col.dark); gl.uniform3fv(P.u.uLine, p.white ? col.dark : col.bone);
      gl.drawArrays(gl.TRIANGLES, 0, S.M[p.type].n);
      if (p.type === "K") { gl.uniform3fv(P.u.uBase, p.white ? col.dark : col.bone); gl.uniform3fv(P.u.uLine, p.white ? col.bone : col.dark); gl.uniform1f(P.u.uBlack, p.white ? 1 : 0); gl.bindVertexArray(S.M.laurel.vao); gl.drawArrays(gl.TRIANGLES, 0, S.M.laurel.n); gl.bindVertexArray(S.M.K.vao); }
      if (p.type === "N") { gl.uniform3fv(P.u.uBase, col.red); gl.uniform3fv(P.u.uLine, col.dark); gl.uniform1f(P.u.uBlack, 0); gl.bindVertexArray(S.M.crest.vao); gl.drawArrays(gl.TRIANGLES, 0, S.M.crest.n); gl.bindVertexArray(S.M.N.vao); }
      // the outline: the same piece a little larger, only its far side
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT);
      gl.uniform1f(P.u.uFlat, 1); gl.uniform1f(P.u.uPx, 1.3 * dpr); gl.uniform3fv(P.u.uBase, p.white ? col.dark : col.night ? col.ink : col.paper);
      gl.drawArrays(gl.TRIANGLES, 0, S.M[p.type].n);
      if (p.type === "N") { gl.bindVertexArray(S.M.crest.vao); gl.drawArrays(gl.TRIANGLES, 0, S.M.crest.n); }
      gl.disable(gl.CULL_FACE);
    }
  }

  function step(dt) {
    S.t += dt; S.clock += dt;
    if (S.clock > (S.want ? REST : FLOAT) && !(S.hold && S.want)) aim(S.want ? 0 : 1);
    S.pieces = S.pieces.filter((p) => !p.gone || p.k > 0);
    for (const p of S.pieces) {
      p.m = Math.min(1, p.m + dt / REGROUP);
      if (p.gone) { p.k = Math.max(0, p.k - dt / 0.35); continue; }
      if ((p.wait -= dt) > 0) continue;
      p.s = Math.max(0, Math.min(1, p.s + (S.want ? dt : -dt) / FALL));
      p.k = Math.min(1, p.k + dt / 0.5);
    }
    for (const i of [0, 1]) S.look[i] += (S.aim[i] - S.look[i]) * Math.min(1, dt * 3);
  }
  /** 1: into place; 0: back to orbit. In a wave, from the king out. */
  function aim(want) {
    if (S.want === want) return;
    S.want = want; S.clock = 0;
    S.pieces.forEach((p) => (p.wait = (p.radius / 6) * STAGGER));
  }
  function mount(el, { fen, orientation }) {
    if (dead) return false;
    try {
      if (!S) {
        S = create();
        if (!S) { dead = true; return false; }
        inscribe(); document.fonts && document.fonts.load(`600 76px ${getComputedStyle(document.documentElement).getPropertyValue("--serif")}`, "EST").then(() => { inscribe(); S.col && draw(); }, () => {});
        S.wake = stage(S.cv, { step, draw, paint: () => (S.col = colours()), lost: () => (dead = true) });
      }
    } catch (e) { console.warn("scene", e); dead = true; S = null; return false; }
    const key = fen + orientation;
    if (S.key !== key) {
      S.pieces = regroup(S.pieces, place(fen, orientation), S.t);
      S.key = key;
      if (S.want) aim(0);
    }
    if (F.reduced()) { S.pieces = S.pieces.filter((p) => !p.gone); S.pieces.forEach((p) => { p.k = 1; p.s = 0; p.m = 1; }); }
    S.col = colours();
    if (S.cv.parentNode !== el) el.prepend(S.cv);
    draw(); S.wake();
    const link = el.closest("a") || el;
    const hold = (v) => () => { S.hold = v; aim(v ? 1 : 0); };
    if (!F.reduced() && !link._held) {
      link._held = true; // the same page asks again when the band changes
      link.addEventListener("pointerenter", (e) => e.pointerType !== "touch" && hold(true)());
      link.addEventListener("pointerleave", (e) => { S.aim = [0, 0]; if (e.pointerType !== "touch") hold(false)(); });
      link.addEventListener("focus", () => link.matches(":focus-visible") && hold(true)()); link.addEventListener("blur", hold(false));
      link.addEventListener("pointermove", (e) => { const r = S.cv.getBoundingClientRect(); S.aim = [((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1]; });
    }
    return true;
  }
  F.scene = { place, regroup, held, mount, kit: { TAU, push, lathe, ball, box, MAKE, VS, FS, camera, model, ease, norm, cross, context, program, mesh, sheet, stage, colours } };
})();
