/* The Turk (Wolfgang von Kempelen, Vienna, 1770): the automaton that beat Napoleon at chess, and the master hidden in its
 * cabinet, sitting as Racknitz drew him in 1789. The clockwork turns behind the open left door; every few seconds the right
 * one opens and he is caught. Everything is geometry: parts that move get a matrix each frame, the rest is one mesh.
 * wb-scene.js draws it under the board; nothing here touches the page. */
(function () {
  const F = window.F, TAU = Math.PI * 2;

  /* ---------- what happens, and when (pure, tested) ---------- */
  const SHUT = 20, OPEN = 1.5, BUSY = 0.9, START = 0.32, STARE = 2.1, SLAM = 0.6; // seconds, in order
  const AT = { open: SHUT, busy: SHUT + OPEN, caught: SHUT + OPEN + BUSY, slam: SHUT + OPEN + BUSY + START + STARE };
  const LENGTH = AT.slam + SLAM;
  const clamp = (t) => Math.max(0, Math.min(1, t));
  const soft = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
  /** The door (0 shut, 1 open), his fright (0 at his game, 1 hands up) and the hop it gives him. */
  function moment(c) {
    const f = (c - AT.caught) / START;
    return { door: c < AT.slam ? soft((c - AT.open) / OPEN) : 1 - soft((c - AT.slam) / SLAM), fright: soft(f), hop: Math.sin(Math.PI * clamp(f / 1.6)) };
  }
  /** The next instant. Pointed at (`held`), the door opens at once and he stays caught until left alone. */
  function tick(c, dt, held) {
    if (held && c < AT.open) return AT.open;
    if (held && c < AT.slam) return Math.min(AT.slam, c + dt);
    if (held && c === AT.slam) return c;
    return (c + dt) % LENGTH;
  }
  const CAUGHT = AT.slam; // the still for reduced motion
  const START_AT = AT.open - 8; // the first visit comes sooner, so that it is not missed

  /* ---------- tools ---------- */
  const { push, lathe, ball, box, norm, cross, mul } = F.scene.kit;
  const sub = (a, b) => a.map((v, i) => v - b[i]), mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t);
  /** What each part is made of: the length of its shading normal, which no rotation changes (see the shader). */
  const INK = 2, RED = 3, SHIRT = 4, HAIR = 5, SLEEVE = 6, TURBAN = 7;
  /** Runs `make`, then stretches (k), turns (x, then z, then y) and moves what it added, and gives it its material. */
  function put(m, make, { rx = 0, ry = 0, rz = 0, at = [0, 0, 0], k = [1, 1, 1], as = 0 } = {}) {
    const from = m.length; make();
    const [cx, sx, cy, sy, cz, sz] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
    // written out in numbers: it runs over every vertex of the cabinet, often twice, and an array for each was half of the cabinet's cost
    for (let i = from; i < m.length; i += 3) {
      const o = (i - from) % 9; // position, shading normal, outline normal
      let x = m[i], y = m[i + 1], z = m[i + 2];
      const len = o === 3 ? as || Math.hypot(x, y, z) : 1;
      if (o) { x /= k[0]; y /= k[1]; z /= k[2]; } else { x *= k[0]; y *= k[1]; z *= k[2]; }
      const y1 = y * cx - z * sx, z1 = y * sx + z * cx, x2 = x * cz - y1 * sz, y2 = x * sz + y1 * cz;
      x = x2 * cy + z1 * sy; y = y2; z = z1 * cy - x2 * sy;
      if (o) { const l = Math.hypot(x, y, z) || 1; m[i] = (x / l) * len; m[i + 1] = (y / l) * len; m[i + 2] = (z / l) * len; }
      else { m[i] = x + at[0]; m[i + 1] = y + at[1]; m[i + 2] = z + at[2]; }
    }
  }
  const rod = (m, r, a, b, seg = 24) => lathe(m, [[0, a], [r, a], [r, b], [0, b]], seg);
  /** A tube along a curve through `P`; r: a number, or a function of 0..1. `fur` roughens it. */
  function tube(m, P, r, { seg = 12, n = 8, fur = 0 } = {}) {
    const C = [];
    for (let i = 0; i < P.length - 1; i++) {
      const [a, b, c, d] = [P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(P.length - 1, i + 2)]];
      for (let j = 0; j < n; j++) { const t = j / n; C.push(b.map((_, q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))); }
    }
    C.push(P[P.length - 1]);
    const way = (i) => norm(sub(C[Math.min(C.length - 1, i + 1)], C[Math.max(0, i - 1)]));
    let u = null;
    const rings = C.map((p, i) => {
      const d = way(i);
      if (!u) u = norm(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
      else { const k = u[0] * d[0] + u[1] * d[1] + u[2] * d[2]; u = norm(u.map((v, q) => v - k * d[q])); }
      const v = cross(d, u), wide = typeof r === "number" ? r : r(i / (C.length - 1));
      return Array.from({ length: seg + 1 }, (_, j) => {
        const a = (j / seg) * TAU, w = j % seg, out = u.map((x, q) => x * Math.cos(a) + v[q] * Math.sin(a)), e = wide * (1 + fur * Math.sin(i * 2.1 + w * 2.7) * Math.cos(i * 1.3 - w * 1.9));
        return [p.map((x, q) => x + out[q] * e), out];
      });
    });
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) { const [a, b, c, d] = [rings[i][j], rings[i][j + 1], rings[i + 1][j + 1], rings[i + 1][j]]; for (const q of [a, b, c, a, c, d]) push(m, q[0], q[1], q[1]); }
    for (const [e, s] of [[0, -1], [rings.length - 1, 1]]) {
      const d = way(e).map((x) => x * s);
      for (let j = 0; j < seg; j++) { const [a, b] = [rings[e][j], rings[e][j + 1]]; for (const q of s < 0 ? [null, a, b] : [null, b, a]) push(m, q ? q[0] : C[e], d, q ? norm(q[1].map((x, z) => x + d[z])) : d); }
    }
  }
  /** A clock wheel that faces us: rim with teeth, spokes, hub. */
  const TOOTH = 0.13;
  function wheel(m, teeth) {
    const R = radius(teeth), r = R - TOOTH, seg = teeth * 4, w = 0.09;
    put(m, () => {
      const from = m.length;
      lathe(m, [[r - 0.17, -w], [R, -w], [R, w], [r - 0.17, w], [r - 0.17, -w]], seg);
      for (let i = from; i < m.length; i += 9) { const x = m[i], z = m[i + 2], l = Math.hypot(x, z); if (l > R - 0.01 && Math.round((Math.atan2(z, x) / TAU + 1) * seg) % 4 > 1) { m[i] *= r / R; m[i + 2] *= r / R; } }
      rod(m, 0.15, -w - 0.05, w + 0.1);
    }, { rx: Math.PI / 2 });
    for (let i = 0; i < 5; i++) put(m, () => box(m, [0, r / 2, 0], [0.045, r / 2 - 0.08, 0.05]), { rz: (i / 5) * TAU });
  }
  const radius = (teeth) => teeth * 0.0385 + TOOTH / 2; // the same module for all: they mesh

  const ARM = 0.86, MAN = 1.24; // his arm, shoulder to elbow and elbow to wrist; and his size

  /* ---------- the cabinet ---------- */
  const X = 5.9, Z = 4.7, TOP = -0.34, FOOT = -6.0, HIGH = -0.9, LOW = -5.25; // half width, half depth; the two openings
  const LEFT = [-5.5, -1.05], RIGHT = [-0.3, 5.5], BACK = -6.6; // where the automaton sits
  function leaf(m, w, s) { // a door hung on its edge at x = 0, that reaches to x = s·w: frame, panel, lock
    const h = (HIGH - LOW) / 2 - 0.03, c = (s * w) / 2, e = 0.42;
    box(m, [c, 0, -0.02], [w / 2 - e, h - e, 0.05]);
    for (const q of [-1, 1]) { box(m, [c, q * (h - e / 2), 0], [w / 2, e / 2, 0.11]); box(m, [c + q * (w / 2 - e / 2), 0, 0], [e / 2, h - e, 0.11]); }
    for (const z of [-0.06, 0.06]) { // the moulding round the panel
      const a = w / 2 - e, b = h - e, bead = (p, q) => tube(m, [[c + p[0] * a, p[1] * b, z], [c + q[0] * a, q[1] * b, z]], 0.06, { seg: 8, n: 1 });
      bead([-1, -1], [1, -1]); bead([1, -1], [1, 1]); bead([1, 1], [-1, 1]); bead([-1, 1], [-1, -1]);
    }
    for (const z of [-0.12, 0.12]) put(m, () => ball(m, 0.13, 0, s * (w - 0.21), z, 16), { as: INK });
  }
  /** The wheels of the train: where, how many teeth, and how far each has turned for one turn of the first. */
  const TRAIN = (() => {
    const out = [{ x: -4.2, y: -2.78, z: 3.75, teeth: 26, by: 1 }], next = (from, a, teeth, z = 0) => { const o = out[from], d = radius(o.teeth) + radius(teeth) - TOOTH; out.push({ x: o.x + d * Math.cos(a), y: o.y + d * Math.sin(a), z: o.z + z, teeth, by: (-o.by * o.teeth) / teeth, a }); };
    next(0, 0.12, 16); next(1, 0.95, 10);
    for (const g of out.slice(1)) g.phase = g.a * (1 + 26 / g.teeth) + Math.PI + Math.PI / g.teeth;
    return out;
  })();
  const DRUM = [-3.27, -4.6, 3.3], CANDLES = [[0.3, 3.75], [4.85, 3.7]], TABLE = -4.42;

  const PARTS = {
    body(m) {
      const slab = (t, l, over) => box(m, [0, (t + l) / 2, 0], [X + over, (t - l) / 2, Z + over]);
      slab(TOP, TOP - 0.22, 0.3); slab(TOP - 0.22, TOP - 0.36, 0.14); slab(FOOT, FOOT - 0.26, 0.24);
      for (const x of [-5.3, 5.3]) for (const z of [-4.1, 4.1]) { put(m, () => rod(m, 0.13, -0.12, 0.12, 12), { at: [x, FOOT - 0.34, z] }); ball(m, 0.34, FOOT - 0.66, x, z); }
      const wall = (x0, x1, y0, y1, z0, z1, as) => put(m, () => box(m, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2]), { as });
      const lid = TOP - 0.36;
      // the front is a frame with two openings; the drawer runs under both
      wall(-X, X, HIGH, lid, 4.35, Z); wall(-X, X, FOOT, LOW, 4.35, Z);
      for (const [a, b] of [[-X, LEFT[0]], [LEFT[1], RIGHT[0]], [RIGHT[1], X]]) wall(a, b, LOW, HIGH, 4.35, Z);
      wall(-5.5, 5.5, FOOT + 0.13, LOW - 0.13, Z, Z + 0.1);
      for (const x of [-2.9, 2.9]) ball(m, 0.13, (LOW + FOOT) / 2, x, Z + 0.17, 16);
      put(m, () => rod(m, 0.075, 0, 0.03, 14), { rx: Math.PI / 2, at: [0, (LOW + FOOT) / 2 + 0.05, Z + 0.1], as: INK });
      // the sides: a frame round a panel set back
      for (const s of [-1, 1]) {
        const f = (z0, z1, y0, y1, d) => wall(Math.min(s * d, s * (d - 0.12)), Math.max(s * d, s * (d - 0.12)), y0, y1, z0, z1);
        f(-Z, 4.35, FOOT, lid, X - 0.1); f(-Z, 4.35, lid - 0.5, lid, X); f(-Z, 4.35, FOOT, FOOT + 0.5, X); f(-Z, -Z + 0.5, FOOT + 0.5, lid - 0.5, X); f(3.85, 4.35, FOOT + 0.5, lid - 0.5, X);
      }
      wall(-X, X, FOOT, lid, -Z, -Z + 0.1);
      // the dark inside: two rooms
      for (const [[a, b], back] of [[LEFT, 2.2], [RIGHT, 1.2]]) {
        wall(a - 0.05, b + 0.05, LOW - 0.1, HIGH + 0.2, back - 0.1, back, INK); wall(a - 0.05, b + 0.05, LOW - 0.1, LOW - 0.005, back, 4.34, INK);
        wall(a - 0.1, a - 0.005, LOW, HIGH + 0.2, back, 4.34, INK); wall(b + 0.005, b + 0.1, LOW, HIGH + 0.2, back, 4.34, INK);
      }
      put(m, () => leaf(m, LEFT[1] - LEFT[0], 1), { ry: -1.52, at: [LEFT[0] + 0.08, (HIGH + LOW) / 2, Z + 0.05] });
      // the clockwork's still parts: the comb over the pinned cylinder, the axle's bearings, a row of hammers above
      box(m, [DRUM[0], -3.86, 3.2], [2.05, 0.08, 0.1]); for (let i = 0; i < 15; i++) box(m, [DRUM[0] - 1.82 + i * 0.26, -4.0, 3.26], [0.06, 0.1, 0.05]);
      
      // his room: the table with the small board, and the rods that carry his moves to the arm above
      box(m, [2.6, TABLE - 0.08, 3.62], [2.86, 0.08, 0.68]);
      for (const x of [0.3, 4.9]) box(m, [x, (TABLE + LOW) / 2 - 0.08, 4.1], [0.12, (TABLE - LOW) / 2 - 0.08, 0.12]);
      box(m, [1.42, TABLE + 0.05, 3.62], [0.62, 0.05, 0.46]);
      for (let i = 0; i < 12; i++) put(m, () => rod(m, 0.045, 0, i % 3 ? 0.17 : 0.26, 8), { at: [0.95 + (i % 6) * 0.19, TABLE + 0.1, i < 6 ? 3.36 : 3.88], as: i % 2 ? INK : 0 });
      for (const P of [[[-0.2, -2.75, 1.5], [1.9, -2.75, 1.5]], [[-0.15, -3.75, 1.5], [1.85, -2.75, 1.5]], [[1.85, -2.75, 1.5], [1.5, -3.65, 1.5], [0.6, -3.7, 1.5]], [[3.9, -2.75, 1.5], [5.4, -3.4, 1.5]], [[5.4, -2.5, 1.5], [5.25, -3.3, 1.5], [4.3, -3.65, 1.5]]]) tube(m, P, 0.055, { seg: 8, n: 5 });
      for (const [x, z] of CANDLES) { put(m, () => lathe(m, [[0, 0], [0.27, 0.02], [0.3, 0.09], [0.08, 0.07], [0, 0.07]], 24), { at: [x, TABLE, z] }); put(m, () => rod(m, 0.085, 0.05, 0.42, 14), { at: [x, TABLE, z] }); }
      figure(m);
    },
    drum(m) { // the pinned cylinder, turned about its own axis
      put(m, () => { rod(m, 0.52, -1.85, 1.85, 36); rod(m, 0.12, -2.05, 2.05, 12); }, { rz: Math.PI / 2 });
      for (let i = 0; i < 70; i++) { const a = i * 2.399963, x = -1.75 + ((i * 0.7548777) % 1) * 3.5; put(m, () => box(m, [0, 0.55, 0], [0.035, 0.07, 0.035]), { rx: a, at: [x, 0, 0], as: INK }); }
    },
    door(m) { leaf(m, RIGHT[1] - RIGHT[0], -1); },
    flame(m) { put(m, () => lathe(m, [[0, 0], [0.09, 0.07], [0.115, 0.17], [0.07, 0.31], [0, 0.46]], 16), { as: RED }); },
    smoke(m) { tube(m, [[0, 0, 0], [0.2, 0.28, 0], [-0.05, 0.56, 0], [0.2, 0.86, 0], [0.08, 1.2, 0]], (t) => 0.045 * (1 - t) + 0.008, { seg: 6 }); },

    /* ---------- the man inside ---------- */
    chest(m) { // from the waist; he looks towards +z
      put(m, () => lathe(m, [[0, -1.3], [0.72, -1.3], [0.68, -0.8], [0.74, -0.3], [0.7, 0], [0.45, 0.17], [0.2, 0.22], [0, 0.22]], 36), { k: [1, 1, 0.66] });
      for (const s of [-1, 1]) tube(m, [[s * 0.34, 0.2, 0.18], [s * 0.3, 0, 0.45], [s * 0.05, -0.62, 0.53]], (t) => 0.1 - 0.06 * t, { seg: 8 }); // the lapels
      for (let i = 0; i < 3; i++) put(m, () => ball(m, 0.17 - i * 0.02, 0, 0, 0, 14), { k: [1.15, 0.62, 0.7], at: [0, 0.16 - i * 0.17, 0.4 + i * 0.05] }); // the lace at his neck
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) put(m, () => ball(m, 0.045, -0.3 - i * 0.22, s * 0.24, 0.5, 8), { as: INK });
    },
    head(m) {
      put(m, () => rod(m, 0.17, -0.15, 0.3, 16));
      put(m, () => lathe(m, [[0, -0.56], [0.17, -0.53], [0.32, -0.38], [0.42, -0.1], [0.45, 0.15], [0.4, 0.42], [0.24, 0.56], [0, 0.6]], 36), { at: [0, 0.6, 0], k: [1, 1, 1.02] });
      tube(m, [[0, 0.72, 0.42], [0, 0.6, 0.55], [0, 0.52, 0.52]], (t) => 0.045 + 0.055 * t, { seg: 10, n: 4 });
      for (const s of [-1, 1]) put(m, () => ball(m, 0.1, 0, 0, 0, 12), { k: [0.5, 1, 0.8], at: [s * 0.45, 0.6, 0.02] });
    },
    wig(m) {
      put(m, () => lathe(m, [[0.47, -0.05], [0.53, 0.12], [0.5, 0.36], [0.34, 0.56], [0.14, 0.64], [0, 0.65]], 40), { rx: -0.3, at: [0, 0.68, -0.07], as: HAIR });
      for (const s of [-1, 1]) for (const y of [0.42, 0.66]) put(m, () => rod(m, 0.125, -0.2, 0.2, 16), { rx: Math.PI / 2, at: [s * 0.52, y, -0.05], as: HAIR });
      put(m, () => tube(m, [[0, 0.7, -0.5], [0, 0.35, -0.62], [0, -0.15, -0.6]], (t) => 0.13 - 0.06 * t, { seg: 12 }), { as: HAIR });
      for (const s of [-1, 1]) put(m, () => ball(m, 0.13, 0, 0, 0, 10), { k: [1.3, 0.8, 0.5], rz: s * 0.4, at: [s * 0.15, 0.36, -0.68], as: RED });
    },
    brow(m) { put(m, () => tube(m, [[-0.1, -0.01, 0], [0, 0.03, 0.02], [0.1, 0, 0]], 0.028, { seg: 6, n: 4 }), { as: INK }); },
    eye(m) { put(m, () => ball(m, 0.13, 0, 0, 0, 18), { k: [1, 1, 0.5] }); },
    dot(m) { put(m, () => ball(m, 0.062, 0, 0, 0, 12), { k: [1, 1, 0.6], as: INK }); },
    mouth(m) { put(m, () => ball(m, 0.12, 0, 0, 0, 16), { k: [0.85, 1.1, 0.4], as: INK }); },
    lips(m) { put(m, () => tube(m, [[-0.1, 0, -0.01], [0, -0.015, 0.02], [0.1, 0.01, -0.01]], 0.018, { seg: 6, n: 4 }), { as: INK }); },
    upper(m) { tube(m, [[0, 0, 0], [0, ARM, 0]], (t) => 0.235 - 0.04 * t, { seg: 16, n: 4 }); ball(m, 0.235, 0, 0, 0, 16); },
    fore(m) {
      ball(m, 0.195, 0, 0, 0, 16); tube(m, [[0, 0, 0], [0, ARM - 0.3, 0]], (t) => 0.195 + 0.03 * t, { seg: 16, n: 4 });
      put(m, () => lathe(m, [[0.2, 0], [0.27, 0.02], [0.27, 0.16], [0.13, 0.17]], 20), { at: [0, ARM - 0.32, 0] });
      put(m, () => ball(m, 0.15, 0, 0, 0, 14), { k: [1, 1.15, 0.6], at: [0, ARM, 0] });
      for (let i = 0; i < 4; i++) { const a = -0.42 + i * 0.28; tube(m, [[Math.sin(a) * 0.1, ARM + 0.08, 0], [Math.sin(a) * 0.24, ARM + 0.24, 0.02], [Math.sin(a) * 0.36, ARM + 0.38 - Math.abs(a) * 0.12, 0]], 0.042, { seg: 7, n: 3 }); }
      tube(m, [[0.1, ARM - 0.05, 0], [0.24, ARM + 0.05, 0.04], [0.3, ARM + 0.16, 0.04]], 0.045, { seg: 7, n: 3 });
    },
    gasp(m) { for (const a of [-1.5, -1.12, 1.12, 1.5]) put(m, () => tube(m, [[0, 0.82, 0], [0, 1.12, 0]], (t) => 0.05 - 0.02 * t, { seg: 8, n: 2 }), { rz: a, as: RED }); },
  };
  TRAIN.forEach((g, i) => (PARTS["wheel" + i] = (m) => wheel(m, g.teeth)));

  /* ---------- the automaton ---------- */
  function figure(m) {
    const z = BACK;
    put(m, () => lathe(m, [[0, -1.6], [1.9, -1.6], [1.75, 0], [1.5, 1.1], [1.6, 1.9], [1.45, 2.4], [1, 2.75], [0.42, 2.95], [0, 3]], 48), { k: [1, 1, 0.68], at: [0, 0, z], as: RED });
    put(m, () => lathe(m, [[0, -1.2], [0.72, -1.2], [0.76, 0.4], [0.78, 1.6], [0.62, 2.5], [0.4, 2.95], [0, 3]], 32), { k: [1, 1, 0.6], at: [0, 0, z + 0.84], as: SHIRT });
    for (const s of [-1, 1]) {
      tube(m, [[s * 0.42, 2.92, z - 0.2], [s * 0.98, 2.74, z + 0.45], [s * 1.02, 2, z + 1.02], [s * 0.9, 1, z + 1.08], [s * 0.98, 0, z + 1.2], [s * 1.1, -1.2, z + 1.3]], (t) => 0.36 - 0.06 * t, { seg: 16, n: 10, fur: 0.16 });
      tube(m, [[s * 0.6, 2.8, z - 0.35], [s * 1.3, 2.6, z - 0.05], [s * 1.72, 2.1, z + 0.15]], 0.44, { seg: 16, n: 10, fur: 0.16 });
    }
    // red sleeves to the elbow, a cuff of fur, the striped shirt to the wrist
    const arm = (a, b, c, hand, ry, rx) => {
      put(m, () => tube(m, [a, mix(a, b, 0.55).map((v, i) => v + (i === 1 ? 0.12 : 0)), b], (t) => 0.55 - 0.1 * t, { seg: 20, n: 8 }), { as: RED });
      tube(m, [mix(a, b, 0.86), b, mix(b, c, 0.14)], 0.56, { seg: 16, n: 6, fur: 0.14 });
      put(m, () => tube(m, [b, mix(b, c, 0.5).map((v, i) => v - (i === 1 ? 0.06 : 0)), c], (t) => 0.4 - 0.14 * t, { seg: 18, n: 8 }), { as: SLEEVE });
      put(m, () => {
        put(m, () => ball(m, 0.27, 0, 0, 0, 16), { k: [1, 0.55, 1.2] });
        for (let i = 0; i < 4; i++) tube(m, [[-0.18 + i * 0.12, 0, 0.18], [-0.2 + i * 0.135, 0.05, 0.44], [-0.2 + i * 0.135, -0.07, 0.66]], 0.062, { seg: 8, n: 4 });
        tube(m, [[0.2, 0, 0], [0.36, 0, 0.18], [0.34, -0.03, 0.36]], 0.066, { seg: 8, n: 4 });
      }, { ry, rx, at: hand });
    };
    arm([-1.5, 2.2, z + 0.1], [-3.7, 1.15, z + 0.75], [-5.0, 0.32, z + 2.75], [-5.08, 0.06, z + 3.05], -0.1, 0.12);
    arm([1.5, 2.2, z + 0.1], [3.7, 1.2, z + 0.75], [5.0, 0.62, z + 2.6], [5.08, 0.44, z + 2.9], 0.1, 0.2);
    // the red cushion under his left hand
    put(m, () => { lathe(m, [[0, -0.25], [0.7, -0.24], [0.95, -0.1], [1, 0], [0.95, 0.1], [0.7, 0.24], [0, 0.29]], 4); }, { ry: Math.PI / 4, k: [1.02, 1.15, 1.02], at: [5.12, -0.03, z + 3.0], as: RED });
    for (const x of [-0.72, 0.72]) for (const q of [-0.72, 0.72]) ball(m, 0.1, -0.05, 5.12 + x, z + 3.0 + q, 10);
    // the head
    rod(m, 0.01, 0, 0.01, 3);
    put(m, () => rod(m, 0.32, 2.8, 3.4, 20), { at: [0, 0, z + 0.12] });
    put(m, () => lathe(m, [[0, -0.86], [0.22, -0.82], [0.42, -0.6], [0.56, -0.2], [0.62, 0.2], [0.58, 0.6], [0.4, 0.85], [0, 0.9]], 40), { k: [1.12, 1.05, 1.1], at: [0, 3.95, z + 0.18] });
    tube(m, [[0, 4.12, z + 0.8], [0, 3.9, z + 1], [0, 3.8, z + 1.02]], (t) => 0.05 + 0.07 * t, { seg: 10, n: 4 });
    for (const s of [-1, 1]) {
      put(m, () => tube(m, [[s * 0.02, 3.62, z + 0.9], [s * 0.28, 3.53, z + 0.88], [s * 0.58, 3.58, z + 0.72], [s * 0.84, 3.9, z + 0.62]], (t) => 0.1 * (1 - t) + 0.025, { seg: 10 }), { as: INK });
      put(m, () => ball(m, 0.085, 4.06, s * 0.26, z + 0.82, 12), { as: INK });
      put(m, () => tube(m, [[s * 0.1, 4.26, z + 0.85], [s * 0.28, 4.33, z + 0.83], [s * 0.46, 4.22, z + 0.72]], 0.035, { seg: 8, n: 5 }), { as: INK });
    }
    put(m, () => lathe(m, [[0.55, -0.3], [0.8, -0.22], [1.05, 0.05], [1.14, 0.4], [1.05, 0.78], [0.8, 1.02], [0.6, 1.08], [0, 1.1]], 64), { at: [0, 4.78, z + 0.02], as: TURBAN });
    put(m, () => lathe(m, [[0.62, 0], [0.6, 0.42], [0.5, 0.52], [0, 0.55]], 40), { at: [0, 5.8, z + 0.02], as: INK });
    put(m, () => ball(m, 0.15, 5.3, 0, z + 1.14, 14), { as: RED });
  }

  /* ---------- where every part is ---------- */
  const move = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
  const turnX = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); };
  const turnY = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); };
  const turnZ = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); };
  const size = (k) => new Float32Array([k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, 0, 0, 0, 1]);
  const all = (...ms) => ms.reduce(mul);
  const spot = (M, p) => [0, 1, 2].map((i) => M[i] * p[0] + M[4 + i] * p[1] + M[8 + i] * p[2] + M[12 + i]);
  /** A limb from a to b: its y along the limb, its z as near as can be to `face`. */
  function limb(a, b, face) { const y = norm(sub(b, a)), x = norm(cross(y, face)), z = cross(x, y); return new Float32Array([...x, 0, ...y, 0, ...z, 0, ...a, 1]); }
  /** The elbow of an arm from the shoulder to the hand, bent towards `out`. */
  function elbow(a, b, out) {
    let d = sub(b, a), l = Math.hypot(...d); const reach = Math.min(l, ARM * MAN * 1.98), way = norm(d), k = out[0] * way[0] + out[1] * way[1] + out[2] * way[2];
    const side = norm(out.map((v, i) => v - k * way[i])), h = Math.sqrt(ARM * ARM * MAN * MAN - (reach * reach) / 4);
    return { mid: a.map((v, i) => v + way[i] * reach * 0.5 + side[i] * h), end: a.map((v, i) => v + way[i] * reach) };
  }
  const HEAD = 1.2; // the size of his head: larger than life, it has a face to pull
  const SEAT = [2.72, -3.68, 2.75];
  /** [part, matrix, scale] for the time T, the clock's moment, and where the pointer is (-1..1): caught, he follows it. */
  function pose(T, { door, fright: f, hop }, look = [0, 0]) {
    const out = [["body", move(0, 0, 0), 1], ["drum", mul(move(...DRUM), turnX(T * 0.5)), 1]];
    TRAIN.forEach((g, i) => out.push(["wheel" + i, mul(move(g.x, g.y, g.z), turnZ((g.phase || 0) + T * 0.34 * g.by)), 1]));
    out.push(["door", all(move(RIGHT[1] - 0.08, (HIGH + LOW) / 2, Z + 0.05), turnY(door * 2.55)), 1]);
    out.push(["smoke", all(move(0, 6.36, BACK), turnY(0.5 * Math.sin(T * 0.7)), turnZ(0.06 * Math.sin(T * 0.9))), 1]);
    if (door < 0.01) return out;
    CANDLES.forEach(([x, z], i) => { const k = 1 + 0.1 * Math.sin(T * 7 + i * 2) + 0.06 * Math.sin(T * 13 + i); out.push(["flame", all(move(x, TABLE + 0.4, z), turnZ(0.1 * Math.sin(T * 3 + i)), size(k)), k]); });
    const think = Math.sin(T * 0.8), jolt = f * 0.02 * Math.sin(T * 31);
    const root = all(move(SEAT[0] + jolt, SEAT[1] + hop * 0.14 + 0.02 * Math.sin(T * 1.7), SEAT[2]), turnY(mix(-0.5, 0.12, f)), size(MAN));
    const neck = all(root, move(0, 0.2, 0.02), turnY(mix(-0.16 + 0.06 * think, 0.2 + look[0] * 0.18, f)), turnX(mix(0.2 + 0.05 * think, -0.04 + look[1] * 0.08, f)), size(HEAD / MAN));
    out.push(["chest", root, MAN], ["head", neck, HEAD], ["wig", all(neck, move(0, hop * 0.3, -hop * 0.05), turnX(-hop * 0.12)), HEAD]);
    const blink = T % 3.7 < 0.12 ? 0.25 : 1;
    for (const s of [-1, 1]) {
      const e = mix(0.72, 1.18, f) * blink;
      out.push(["brow", all(neck, move(s * 0.17, mix(0.84, 0.97, f), 0.42), turnZ(s * mix(-0.12, -0.3, f))), HEAD], ["eye", all(neck, move(s * 0.17, 0.7, 0.385), size(e)), HEAD * e]);
      out.push(["dot", all(neck, move(s * 0.17 + f * look[0] * 0.04, 0.7 - mix(0.03, look[1] * 0.04, f), mix(0.43, 0.445, f)), size(blink * mix(1, 0.85, f))), HEAD * blink * mix(1, 0.85, f)]);
    }
    out.push(f < 0.4 ? ["lips", all(neck, move(0, 0.33, 0.4)), HEAD] : ["mouth", all(neck, move(0, 0.3, 0.37), size(f)), HEAD * f]);
    // at his game one hand moves a peg and the other holds his chin up; caught, both fly
    const busy = [[1.62, -3.25 + 0.03 * think, 3.0], [1.45 + 0.28 * think, TABLE + 0.5 + 0.1 * Math.abs(Math.cos(T * 0.8)), 3.62]];
    const free = [[SEAT[0] - 1.4, -2.95 + hop * 0.2, 3.3], [SEAT[0] + 1.42, -2.95 + hop * 0.2, 3.15]];
    [-1, 1].forEach((s, i) => {
      const a = spot(root, [s * 0.66, -0.12, 0]), hand = mix(busy[i], free[i], f), { mid, end } = elbow(a, hand, norm(mix([0.2, -1, 0.5], [s * 0.9, -1, 0.3], f)));
      out.push(["upper", mul(limb(a, mid, [0, 0, 1]), size(MAN)), MAN], ["fore", mul(limb(mid, end, norm(mix([0.4, 0.6, 1], [0.25, 0, 1], f))), size(MAN)), MAN]);
    });
    if (f > 0.05) out.push(["gasp", all(neck, move(0, 0.62, 0.3), size(f * (0.96 + 0.04 * Math.sin(T * 9)))), HEAD * f * (0.96 + 0.04 * Math.sin(T * 9))]);
    return out;
  }

  /* ---------- how it is drawn: an engraver's hatch, one red ---------- */
  const FS = `#version 300 es
    precision highp float; in vec3 vN; in vec3 vW; in vec3 vO; out vec4 o;
    uniform vec3 uBase,uLine,uRed; uniform vec2 uC; uniform float uDpr,uFlat,uTone,uSize,uLit;
    float hatch(float c,float w){ float f=abs(fract(c)-.5)*2., a=fwidth(c)*1.6; return 1.-smoothstep(w-a,w+a,f); }
    void main(){
      int what=int(length(vN)/uSize+.5); // 1 wood, brass and skin; the rest are the materials above
      if(uFlat>.5){ o=vec4(what==2?uBase:uLine,1.); return; }
      vec3 n=normalize(vN); vec2 p=(gl_FragCoord.xy-uC)/uDpr; float s=(p.x-p.y)/3.6, shade=1.-(dot(n,normalize(vec3(-.2,.5,.75)))*.5+.5), k=0.;
      if(what==2){ // dark: the light is what is drawn, and his candles give some
        float w=smoothstep(.72,1.,1.-shade)*.6;
        if(vW.x>${RIGHT[0].toFixed(2)}&&vW.x<${RIGHT[1].toFixed(2)}&&vW.y>-5.4&&vW.y<-.7&&vW.z>1.&&vW.z<4.4){ float d=min(${CANDLES.map(([x, z]) => `distance(vW,vec3(${x.toFixed(2)},${(TABLE + 0.6).toFixed(2)},${z.toFixed(2)}))`).join(",")}); w=max(w*.4,(1.-smoothstep(.2,2.5,d))*.42*uLit); }
        o=vec4(mix(uLine,uBase,w>.03?hatch(s,w):0.),1.); return; }
      float w=smoothstep(.3,.95,shade)*.85; if(w>.03) k=hatch(s,w);
      if(what==4) k=max(k,hatch(vO.x*4.5,.26));
      if(what==5) k=max(k,hatch(vO.y*7.+vO.z*3.,.2));
      if(what==6) k=max(k,hatch(vO.z*2.6,.3));
      if(what==7){ float a=atan(vO.x,vO.z+${(-BACK - 0.02).toFixed(2)}); k=max(k,hatch((vO.y-4.5)*2.4+a*.9,.15)); }
      o=vec4(mix(what==3?uRed:uBase,uLine,k*uTone),1.); }`;

  F.turk = { moment, tick, pose, CAUGHT, START_AT, LENGTH, PARTS, FS, TRAIN };
})();
