/* The workbook's living board: the pieces of the player's next position orbit over the board like an
 * orrery (kings in the middle, pawns outside) and fall into place: cernere, to sift.
 * The board is the arena of a half ruined Colosseum, drawn as Piranesi would: arches, hatch and one red pencil.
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

  /* ---------- the Colosseum: a low ring all round, and the outer wall that still stands at the back ---------- */
  const BAYS = 32, GROUND = -3.1, STOREY = 1.37, RIM = GROUND + 2 * STOREY, R_IN = 6.3, R_OUT = 6.95;
  /** How high the outer wall stands at half bay i (0 is right of the board, a quarter turn on is the viewer). */
  function wallTop(i) {
    const a = ((((i + 0.5) / (BAYS * 2)) * 360 + 90 + 180) % 360) - 180; // degrees from the back, to the right
    const full = RIM + 2 * STOREY;
    if (a > -78 && a < 22) return full;
    if (a >= 22 && a < 58) return full - ((a - 22) / 36) * 2 * STOREY + (i % 2 ? 0.16 : 0);
    if (a <= -78 && a > -101) return full - ((-78 - a) / 23) * 2 * STOREY + (i % 2 ? 0.16 : 0);
    return RIM;
  }
  function colosseum(m) {
    const n = BAYS * 2, at = (r, t, y) => { const a = (t / n) * TAU; return [r * Math.cos(a), y, r * Math.sin(a)]; };
    const dir = (t, s) => { const a = (t / n) * TAU; return [s * Math.cos(a), 0, s * Math.sin(a)]; };
    const quad = (a, b, c, d, na, nb) => { push(m, a, na, na); push(m, b, na, na); push(m, c, nb, nb); push(m, a, na, na); push(m, c, nb, nb); push(m, d, nb, nb); };
    const UP = [0, 1, 0];
    for (let i = 0; i < n; i++) {
      const top = wallTop(i);
      for (let k = 0; k < 3; k++) {
        const t0 = i + k / 3, t1 = i + (k + 1) / 3;
        quad(at(R_OUT, t0, GROUND), at(R_OUT, t0, top), at(R_OUT, t1, top), at(R_OUT, t1, GROUND), dir(t0, 1), dir(t1, 1));
        if (top > RIM) quad(at(R_IN, t1, RIM), at(R_IN, t1, top), at(R_IN, t0, top), at(R_IN, t0, RIM), dir(t1, -1), dir(t0, -1));
        quad(at(R_IN, t0, top), at(R_IN, t1, top), at(R_OUT, t1, top), at(R_OUT, t0, top), UP, UP);
        quad(at(3.5, t0, RIM), at(3.5, t1, RIM), at(R_IN, t1, RIM), at(R_IN, t0, RIM), UP, UP);
      }
      // where the wall is broken: the cut between two heights
      const next = wallTop((i + 1) % n), lo = Math.min(top, next), hi = Math.max(top, next);
      if (hi - lo > 0.01) { const d = dir(i + 1 + n / 4, top > next ? 1 : -1); const c = [at(R_IN, i + 1, lo), at(R_IN, i + 1, hi), at(R_OUT, i + 1, hi), at(R_OUT, i + 1, lo)]; quad(...(top > next ? c.reverse() : c), d, d); }
    }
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
  // The monument is drawn on plain walls: storeys of arches, half columns, cornices; the openings of the high wall are real.
  const STONE = `#version 300 es
    precision highp float; in vec3 vN; in vec3 vW; out vec4 o;
    uniform vec3 uBase,uLine; uniform vec2 uC; uniform float uDpr,uFlat,uTone; 
    const float B=${BAYS}.; const float G=${GROUND.toFixed(3)}; const float H=${STOREY.toFixed(3)}; const float RIM=${RIM.toFixed(3)};
    float line(float d,float w){ float a=fwidth(d); return 1.-smoothstep(w-a*.5,w+a*.5,abs(d)); }
    float hatch(float c,float w){ float f=abs(fract(c)-.5)*2., a=fwidth(c)*1.6; return 1.-smoothstep(w-a,w+a,f); }
    void main(){
      float r=length(vW.xz), b=atan(vW.z,vW.x)/6.2831853*B; vec3 n=normalize(vN); vec2 p=(gl_FragCoord.xy-uC)/uDpr; float s=(p.x-p.y)/3.6, k=0.;
      if(n.y>.5){ // seats, and the stairs between them
        if(uFlat>.5) discard;
        if(vW.y<RIM+.01&&r<6.3) k=max(line(fract((r+.06)*5.)-.5,.05)*.6,line((fract(b*.5)-.5)*r*.39,.03)*.8);
        else k=line(r-6.36,.016); 
        o=vec4(mix(uBase,uLine,k*uTone),1.); return; }
      float wall=abs(dot(normalize(vW.xz),n.xz)), bw=6.2831853*r/B, x=(fract(b)-.5)*bw, y=vW.y-G, lv=floor(y/H+1e-4), h=y-lv*H, d;
      if(lv<2.5) d=h<.6?abs(x)-.4:length(vec2(x,h-.6))-.4; else d=mod(floor(b),2.)<.5?max(abs(x)-.15,abs(h-.56)-.2):1.;
      if(wall>.5&&vW.y>RIM&&d<0.) discard;
      if(uFlat>.5){ o=vec4(uBase,1.); return; }
      float shade=1.-(dot(n,normalize(vec3(-.55,.45,.6)))*.5+.5);
      if(wall>.5){
        if(d<0.) k=max(hatch(s,.62+.3*smoothstep(0.,1.,h)),line(d,.03));
        else {
          k=hatch(s,smoothstep(.3,.95,shade)*.7)*step(.33,shade);
          k=max(k,line(d-.012,.018)); if(lv<2.5) k=max(k,line(d-.1,.009));
          float c=bw*.5-abs(x); if(h<1.1){ k=max(k,line(c-.075,.011)); k=max(k,line(c-.02,.006)*.7); }
          k=max(k,max(line(h-1.12,.012),line(h-1.19,.007))); k=max(k,line(h-1.345,.016)); k=max(k,line(y-.025,.025));
          if(c<.13) k=max(k,max(line(h-1.02,.01),line(h-.1,.01)));
        }
      } else k=hatch(s,.45);
      o=vec4(mix(uBase,uLine,k*uTone*(dot(vW.xz,n.xz)<0.?.72:1.)),1.); }`; // the inner side is fainter: the pieces fly before it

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
  const FLOAT = 9.5, REST = 4.5, FALL = 1.5, STAGGER = 0.9; // seconds
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  let S = null, dead = false;

  function create() {
    const g = context();
    if (!g) return null;
    const { cv, gl } = g, M = {};
    for (const k of Object.keys(MAKE)) M[k] = mesh(gl, MAKE[k]);
    return { cv, gl, M, slab: mesh(gl, (m) => box(m, [0, -0.17, 0], [4.27, 0.17, 4.27])), stone: mesh(gl, colosseum), piece: program(gl, VS, FS), floor: program(gl, VS, FLOOR), rock: program(gl, VS, STONE), pieces: [], t: 0, want: 0, clock: 0, hold: false, look: [0, 0], aim: [0, 0], col: null };
  }

  /** The page's own colours, whatever the theme (oklch included), as 0..1 triples. */
  const swatch = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  function colours() {
    const cs = getComputedStyle(document.documentElement);
    const rgb = (name) => { swatch.fillStyle = "#000"; swatch.fillStyle = cs.getPropertyValue(name).trim(); swatch.fillRect(0, 0, 1, 1); return [...swatch.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255); };
    const paper = rgb("--paper"), ink = rgb("--ink"), night = paper[0] < ink[0];
    return { paper, ink, red: rgb("--red"), night, bone: night ? ink : paper.map((v) => v + (1 - v) * 0.75), dark: night ? paper : ink };
  }

  function draw() {
    const { gl, col, piece: P, floor: B, rock: R } = S;
    const page = col && sheet(S);
    if (!page) return;
    const { w, h, dpr } = page;
    // the camera backs off until the monument fits the width (and the pieces the height)
    const fov = 0.5, asp = w / h, t = Math.tan(fov / 2), dist = Math.max(7.85 / (t * asp), 7.6 / t);
    const yaw = S.look[0] * 0.22, pitch = 0.6 + S.look[1] * 0.1, at = [0, -0.75, 0];
    const eye = [at[0] + dist * Math.sin(yaw) * Math.cos(pitch), at[1] + dist * Math.sin(pitch), dist * Math.cos(yaw) * Math.cos(pitch)];
    const vp = camera(eye, at, fov, asp), T = S.t;
    const live = S.pieces.map((p) => {
      const s = ease(p.s), a = p.angle + T * p.speed, e = 1 - s;
      const ox = p.radius * Math.cos(a), oz = p.radius * Math.sin(a), oy = p.height + 0.28 * Math.sin(T * 0.9 + p.angle * 2.3) + 0.3 * Math.sin(a + p.radius);
      const x = ox * e + p.x * s, z = oz * e + p.z * s, y = oy * e + 1.1 * Math.sin(Math.PI * s) * 0.5;
      // knights land in profile, as in a diagram
      const turn = (T * p.spin + p.angle) % TAU, home = p.type === "N" ? Math.PI : 0;
      const m = model(x, Math.max(0, y), z, (((turn - home + Math.PI * 5) % TAU) - Math.PI) * e + home, 0.42 * Math.sin(T * 0.6 + p.angle * 3) * e, 0.42 * Math.cos(T * 0.5 + p.angle) * e, (1.1 + 0.2 * e) * p.k);
      return { p, m, x, y: Math.max(0, y), z };
    });

    gl.useProgram(R.p); gl.uniformMatrix4fv(R.u.uVP, false, vp); gl.uniformMatrix4fv(R.u.uM, false, model(0, 0, 0, 0, 0, 0, 1)); gl.uniform2f(R.u.uRes, w, h); gl.uniform2f(R.u.uC, w / 2, h / 2); gl.uniform1f(R.u.uDpr, dpr);
    gl.uniform3fv(R.u.uLine, col.ink); gl.uniform1f(R.u.uTone, col.night ? 0.62 : 0.72); gl.bindVertexArray(S.stone.vao);
    gl.uniform1f(R.u.uFlat, 0); gl.uniform1f(R.u.uPx, 0); gl.uniform3fv(R.u.uBase, col.paper); gl.drawArrays(gl.TRIANGLES, 0, S.stone.n);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); gl.uniform1f(R.u.uFlat, 1); gl.uniform1f(R.u.uPx, 1.1 * dpr); gl.uniform3fv(R.u.uBase, col.ink); gl.drawArrays(gl.TRIANGLES, 0, S.stone.n); gl.disable(gl.CULL_FACE);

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
    for (const p of S.pieces) {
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
        S.wake = stage(S.cv, { step, draw, paint: () => (S.col = colours()), lost: () => (dead = true) });
      }
    } catch (e) { console.warn("scene", e); dead = true; S = null; return false; }
    const key = fen + orientation;
    if (S.key !== key) {
      const old = S.pieces.slice();
      S.pieces = place(fen, orientation).map((p) => {
        const i = old.findIndex((q) => q.type === p.type && q.white === p.white), o = i < 0 ? null : old.splice(i, 1)[0];
        return { ...p, s: o ? o.s : 0, k: o ? o.k : 0, wait: o ? 0 : 0.1 * p.radius, speed: 0.34 / Math.sqrt(p.radius), spin: 0.25 + (p.radius % 1) * 0.2 };
      });
      S.key = key;
      if (S.want) aim(0);
    }
    if (F.reduced()) S.pieces.forEach((p) => { p.k = 1; p.s = 0; });
    S.col = colours();
    el.prepend(S.cv);
    draw(); S.wake();
    const link = el.closest("a") || el;
    const hold = (v) => () => { S.hold = v; aim(v ? 1 : 0); };
    if (!F.reduced()) {
      link.addEventListener("pointerenter", (e) => e.pointerType !== "touch" && hold(true)());
      link.addEventListener("pointerleave", (e) => { S.aim = [0, 0]; if (e.pointerType !== "touch") hold(false)(); });
      link.addEventListener("focus", () => link.matches(":focus-visible") && hold(true)()); link.addEventListener("blur", hold(false));
      link.addEventListener("pointermove", (e) => { const r = S.cv.getBoundingClientRect(); S.aim = [((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1]; });
    }
    return true;
  }
  F.scene = { place, mount, kit: { TAU, push, lathe, ball, box, MAKE, VS, FS, camera, model, ease, norm, cross, context, program, mesh, sheet, stage, colours } };
})();
