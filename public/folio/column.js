/* The cover's column: Trajan's told his campaign in a spiral of reliefs; this one tells a game and corrects it.
 * Each relief is a move of Morphy's Opera game (Paris 1858). The column turns, the engine's candidates pass
 * over the board, the move is played and, when it was an error, the red pencil rings it and draws the better one.
 * The dark band under the reliefs is Black's share of the win%, so it empties as the game goes.
 * Every number and arrow comes from opera.js (Stockfish, scripts/opera.ts). Without WebGL2 mount returns false. */
(function () {
  const F = window.F, K = F.scene.kit, { TAU } = K;

  /* ---------- the game, laid out in time (pure, tested) ---------- */
  const PIECES = "PNBRQKpnbrqk", GLYPH = { inaccuracy: "?!", mistake: "?", blunder: "??" };
  const OPENING = 4; // plies already carved when the reading starts
  const square = (s) => [s.charCodeAt(0) - 97, +s[1] - 1];
  const arrow = (uci) => [...square(uci.slice(0, 2)), ...square(uci.slice(2, 4))].map((v) => v + 0.5);
  /** One relief per ply: board before and after, where the piece goes, what the engine weighed and what it corrects. */
  function reliefs(game, read) {
    const board = (fen) => {
      const b = new Uint8Array(64);
      fen.split(" ")[0].split("/").forEach((row, r) => { let f = 0; for (const c of row) { if (c >= "1" && c <= "8") f += +c; else b[(7 - r) * 8 + f++] = PIECES.indexOf(c) + 1; } });
      return b;
    };
    return game.plies.map((p, i) => {
      const before = board(i ? game.plies[i - 1].fen : game.startFen), from = square(p.uci.slice(0, 2)), to = square(p.uci.slice(2, 4)), e = read[i];
      return { san: p.san, ply: i + 1, before, after: board(p.fen), from, to, piece: before[from[1] * 8 + from[0]], white: e.white / 100, tries: e.tries.map(arrow), glyph: GLYPH[e.judge] || "", best: e.best ? arrow(e.best) : null };
    });
  }
  const span = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
  const soft = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t); // a hand, not a machine: no whip in the middle
  const LEAVE = 6.7; // when the correction has been read and the column may turn on
  /** Where a relief is, `t` seconds after its turn came. One thing at a time: weigh, play, and only for an error
   *  the pencil comes in (`hand`), rings, draws, lets you look and goes. */
  function moment(r, t) {
    const s = { carve: span(t, 0, 0.4), tries: r.tries.map((_, i) => soft(span(t, 0.2 + i * 0.12, 0.85 + i * 0.12))), move: soft(span(t, 1.1, 1.8)), hand: 0, ring: 0, arrow: 0, over: t >= 2.3 };
    s.fade = 1 - span(t, 1.4, 1.9);
    if (r.best) Object.assign(s, { hand: soft(span(t, 1.8, 2.9)) - soft(span(t, LEAVE, LEAVE + 1)), ring: soft(span(t, 2.9, 4.2)), arrow: soft(span(t, 4.7, 5.9)), over: t >= LEAVE + 1 });
    return s;
  }

  /* ---------- the monument, in units: the shaft has radius R, eight reliefs a turn ---------- */
  const R = 1.6, N = 8, P = 1.56, W = (TAU * R) / N, B = 1.04, LOW = 0.25;
  const FOOT = 2.62, plies = window.FOLIO_OPERA.length, TALL = P * (plies / N + 1), CAP = FOOT + TALL, TOP = CAP + 3.35;
  const turn = (u) => (u / N) * TAU;
  const TALL_SHEET = 0.8; // width over height
  /** How far the camera stands, 0 (at the relief in hand) to 1 (the whole monument). A tall sheet (a phone, a
   *  tablet) keeps it whole all the time: there, a detail reads as a column cut in two. */
  const framing = (asp, far) => (asp < TALL_SHEET ? 1 : K.ease(far));
  const stone = {
    base(m) {
      K.box(m, [0, 0.09, 0], [2.6, 0.09, 2.6]); K.box(m, [0, 0.26, 0], [2.35, 0.08, 2.35]);
      K.box(m, [0, 2.1, 0], [2.12, 0.07, 2.12]);
      // the wreath the shaft stands on
      K.lathe(m, [[0, 2.17], [1.9, 2.17], [2.0, 2.22], [2.03, 2.31], [2.0, 2.41], [1.88, 2.46], [1.74, 2.47], [1.7, 2.54], [1.62, 2.62], [0, 2.62]], 72);
    },
    top(m) {
      K.lathe(m, [[1.6, CAP], [1.68, CAP + 0.05], [1.68, CAP + 0.1], [1.62, CAP + 0.13], [1.72, CAP + 0.2], [1.9, CAP + 0.32], [1.98, CAP + 0.45], [1.98, CAP + 0.48], [0, CAP + 0.48]], 72);
      K.box(m, [0, CAP + 0.57, 0], [2.02, 0.09, 2.02]);
      K.lathe(m, [[1.0, CAP + 0.66], [1.0, CAP + 0.95], [1.08, CAP + 0.98], [1.08, CAP + 1.05], [0, CAP + 1.05]], 48);
    },
    die(m) { K.box(m, [0, 1.185, 0], [1.95, 0.845, 1.95]); },
    shaft(m) { K.lathe(m, [[R, 0], [R, TALL]], 128); },
    pencil(m) { K.lathe(m, [[0.075, 0.34], [0.085, 0.36], [0.085, 2.2], [0.07, 2.26], [0, 2.26]], 6); K.lathe(m, [[0, 0], [0.028, 0.12]], 10); },
    wood(m) { K.lathe(m, [[0.028, 0.12], [0.08, 0.35]], 12); },
  };

  /* ---------- shaders ---------- */
  const COMMON = `#version 300 es
    precision highp float; precision highp int; in vec3 vN; in vec3 vW; in vec3 vO; out vec4 o;
    uniform vec3 uBase,uLine,uRed; uniform vec2 uC; uniform float uDpr; uniform sampler2D uText;
    float line(float d,float w){ float a=fwidth(d); return 1.-smoothstep(w-a*.5,w+a*.5,abs(d)); }
    float hatch(float c,float w){ float f=abs(fract(c)-.5)*2., g=fwidth(c), a=g*1.6; return mix(1.-smoothstep(w-a,w+a,f),w,smoothstep(.3,.6,g)); }
    float shade(vec3 n){ return 1.-(dot(n,normalize(vec3(-.6,.45,.75)))*.5+.5); }
    float strokes(){ vec2 p=(gl_FragCoord.xy-uC)/uDpr; return (p.x-p.y)/3.6; }`;
  const RELIEF = `${COMMON}
    const float N=${N}., P=${P}, W=${W.toFixed(5)}, B=${B}, LOW=${LOW}; const int LAST=${plies};
    uniform highp usampler2D uBoards; uniform sampler2D uPieces;
    uniform float uHead,uEval,uMove,uRing,uArrow,uFade,uTryP[3],uShare[${plies + 1}]; uniform int uNow,uMoved; uniform vec4 uMv,uTry[3],uBest[${plies}]; uniform vec2 uTo[${plies}];
    vec2 gx,gy; float soft=1.;
    vec2 cut(int c,vec2 q){ if(c<1||q.x<0.||q.y<0.||q.x>1.||q.y>1.) return vec2(0.); vec2 s=vec2(.25,1./3.); c-=1; return textureGrad(uPieces,(vec2(float(c%4),float(c/4))+vec2(q.x,1.-q.y))*s,gx*s*soft,gy*s*soft).rg; }
    // ink and body of whatever stands at b on relief i
    vec2 man(int i,vec2 b){
      vec2 r=vec2(0.); ivec2 s=ivec2(floor(b)); bool live=i==uNow&&uMove<1.;
      if(s.x>=0&&s.y>=0&&s.x<8&&s.y<8&&!(live&&s==ivec2(uMv.xy))) r=cut(int(texelFetch(uBoards,ivec2(s.y*8+s.x,live?i:i+1),0).r),fract(b));
      if(live){ vec2 m=cut(uMoved,b-mix(uMv.xy,uMv.zw,uMove)); r=m+r*(1.-m.g); }
      return r; }
    vec2 small(vec2 a,vec2 b){ return vec2(abs(a.x)<abs(b.x)?a.x:b.x,abs(a.y)<abs(b.y)?a.y:b.y); }
    float seg(vec2 p,vec2 a,vec2 b){ vec2 d=b-a; return length(p-a-d*clamp(dot(p-a,d)/max(dot(d,d),1e-5),0.,1.)); }
    float ink(float d,float w){ float a=length(vec2(gx.x,gy.x))+1e-4; w=max(w,a*.8); return 1.-smoothstep(w-a*.6,w+a*.6,d); }
    float stroke(vec2 b,vec4 m,float t,float w){ if(t<=0.) return 0.;
      vec2 d=m.zw-m.xy; float L=length(d); d/=L; vec2 a=m.xy+d*.12, e=a+d*(L-.3)*t, n=vec2(-d.y,d.x); b+=n*.05*sin(dot(b-a,d)*1.7);
      return ink(min(seg(b,a,e),min(seg(b,e,e-d*.42+n*.3),seg(b,e,e-d*.42-n*.3))),w); }
    float grain(){ vec2 p=floor(gl_FragCoord.xy/uDpr*1.4); return .74+.26*fract(sin(dot(p,vec2(12.9,78.2)))*43758.5); }
    void main(){
      float a=fract(atan(vO.x,vO.z)/6.2831853), t=vO.y/P-a, k=floor(t), v=(t-k)*P, u=(k+a)*N, x=fract(u)*W; int i=int(floor(u));
      float s=strokes(), sh=shade(normalize(vN)), ed=min(v,P-v), dark=0., red=0., bone=1.;
      vec3 c=uBase;
      vec2 p1=vec2(u*W,vO.y-a*P), p2=vec2(a*N*W,vO.y-u*P/N); // the same slope twice: one breaks between turns, the other at the back
      if(i>=0&&i<LAST){
        vec2 b=vec2(x-(W-B)*.5,v-LOW)/B*8.; gx=small(dFdx(p1),dFdx(p2)); gy=small(dFdy(p1),dFdy(p2)); vec2 tx=gx, ty=gy; gx*=8./B; gy*=8./B;
        float seen=smoothstep(0.,.06,uHead-u), m=max(abs(b.x-4.),abs(b.y-4.));
        if(m<4.){
          vec2 q=floor(b); if(mod(q.x+q.y,2.)<.5) dark=hatch((b.x+b.y)*3.,mix(.14,.3,seen))*.8;
          if(seen>0.){ vec2 f=man(i,b); soft=max(1.,.16/max(length(gx),1e-4)); float halo=smoothstep(.08,.45,man(i,b).g); soft=1.; vec2 g=man(i,b+vec2(-.13,.11))*(1.-f.g); dark*=1.-halo*.9*seen;
            dark=mix(dark,max(dark,hatch((b.x-b.y)*4.,.7)),g.g*seen); dark=mix(dark,0.,f.g*seen)+f.r*seen; }
        }
        dark=max(dark,max(line(m-4.07,.035),line(m-4.32,.05)));
        // the evaluation runs along the spiral: what is Black's is inked
        if(v>.05&&v<.2){ float e=u+.5, w=mix(uShare[int(clamp(floor(e),0.,float(LAST)))],uShare[int(clamp(floor(e)+1.,0.,float(LAST)))],fract(e)), h=(v-.05)/.15;
          if(u<uEval) dark=max(dark,smoothstep(w-.04,w+.04,h)*.92); }
        dark=max(dark,max(line(v-.05,.006),line(v-.2,.006)));
        vec2 l=vec2(x-(W-B)*.5,v-1.325)/vec2(.8,.2);
        bool said=i<uNow||(i==uNow&&uMove>0.); float on=i<uNow?smoothstep(0.,.06,uHead-u):1.;
        if(said&&l.x>0.&&l.y>0.&&l.x<1.&&l.y<1.){ vec2 z=vec2(1./4.,1./13.), g=vec2(1./(.8),1./(.2));
          vec4 T=textureGrad(uText,(vec2(float(i%4),float(i/4))+vec2(l.x,1.-l.y))*z,tx*g*z,ty*g*z);
          dark=max(dark,T.r*on*(i==uNow?step(l.x,uMove*1.02):1.)); red=max(red,T.g*on*(i==uNow?uRing:1.)); }
        if(i==uNow) for(int j=0;j<3;j++) dark=max(dark,stroke(b,uTry[j],uTryP[j],.055)*uFade);
        float ring=i<uNow?on:i==uNow?uRing:0., arr=i<uNow?on:i==uNow?uArrow:0.;
        if(uBest[i].x>=0.&&m<4.9){
          vec2 d=b-uTo[i]; float f=fract(atan(d.y,d.x)/6.2831853-.12), rr=.74+.05*sin(f*9.)+f*.07;
          if(ring>0.&&f<ring) red=max(red,ink(abs(length(d)-rr),.085));
          red=max(red,stroke(b,uBest[i],arr,.1));
          red*=grain();
        }
        if(m>4.4) dark=max(dark,line(min(x,W-x),.012)*step(.2,v));
      } else dark=max(dark,line(fract(u*3.)*W/3.-W/6.,.009)*.8); // the plain ends are fluted
      dark=max(dark,max(line(ed,.022),line(ed-.045,.006)));
      float w=smoothstep(.42,1.,sh)*.95; if(w>.03) dark=max(dark,hatch(s,w)*.9);
      o=vec4(mix(mix(c,uLine,dark),uRed,red),1.); }`;
  const PLINTH = `${COMMON}
    void main(){ vec3 n=normalize(vN); float d=0., sh=shade(n), w=smoothstep(.3,.9,sh)*.8; if(w>.03) d=hatch(strokes(),w)*.9;
      if(n.z>.5){ vec2 p=vec2(vO.x,vO.y-1.185); float e=max(abs(p.x)-1.74,abs(p.y)-.64); d=max(line(e,.014),line(e+.07,.006));
        vec2 q=vec2(p.x/3.3+.5,.5-p.y/.825); if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.) d=max(d,texture(uText,vec2(q.x,(9.+q.y*4.)/13.)).r); }
      o=vec4(mix(uBase,uLine,d),1.); }`;
  // the edges of the plate: the engraving ends in strokes, not in a cut
  const PAGE = `#version 300 es
    void main(){ gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0.,1.); }`;
  const EDGE = `#version 300 es
    precision highp float; uniform vec2 uRes; uniform float uDpr,uK; out vec4 o;
    void main(){ vec2 p=gl_FragCoord.xy/uDpr, z=uRes/uDpr; float d=min(p.y,z.y-p.y)/(z.y*.12), f=abs(fract((p.x-p.y)/5.)-.5)*2.;
      o=vec4(mix(1.,smoothstep(-.3,.3,d*1.5-f-.02),uK)); }`;

  /* ---------- textures ---------- */
  function texture(gl, unit, set, wrapMip) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); set();
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, wrapMip ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_MIN_FILTER, wrapMip ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    if (wrapMip) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 4); gl.generateMipmap(gl.TEXTURE_2D); }
    return t;
  }
  const paper = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c.getContext("2d", { willReadFrequently: true }); };
  /** The reader's own piece set: how dark each point is, and whether there is piece at all. */
  async function pieceSheet(path) {
    const S = 128, c = paper(S * 4, S * 3);
    await Promise.all([...PIECES].map(async (p, i) => {
      const img = new Image(); img.src = `${path}/${p === p.toUpperCase() ? "w" : "b"}${p.toUpperCase()}.svg`; await img.decode();
      c.drawImage(img, (i % 4) * S + 3, Math.floor(i / 4) * S + 3, S - 6, S - 6);
    }));
    const d = c.getImageData(0, 0, S * 4, S * 3).data, out = new Uint8Array(S * S * 24);
    for (let i = 0; i < S * S * 12; i++) { const a = d[i * 4 + 3]; out[i * 2 + 1] = a; out[i * 2] = (a * (255 - (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11))) / 255; }
    return { data: out, w: S * 4, h: S * 3 };
  }
  /** What is written on the stone: each move with its mark (red), and the pedestal's inscription. */
  function letters(list) {
    const c = paper(1024, 832), serif = getComputedStyle(document.documentElement).getPropertyValue("--serif") || "serif";
    c.fillStyle = "#000"; c.fillRect(0, 0, 1024, 832); c.textBaseline = "middle";
    list.forEach((r, i) => {
      const x = (i % 4) * 256 + 12, y = Math.floor(i / 4) * 64 + 34, text = `${Math.ceil(r.ply / 2)}${r.ply % 2 ? "." : "…"} ${F.sanText(r.san)}`;
      c.font = `500 46px ${serif}`; c.fillStyle = "#f00"; c.fillText(text, x, y, 190);
      const w = Math.min(190, c.measureText(text).width);
      c.font = `700 50px ${serif}`; c.fillStyle = "#0f0"; c.fillText(r.glyph, x + w + 8, y, 256 - w - 30);
    });
    c.textAlign = "center"; c.fillStyle = "#f00";
    const cut = (text, y, size, gap) => { c.font = `600 ${size}px ${serif}`; if ("letterSpacing" in c) c.letterSpacing = gap + "px"; c.fillText(text, 512 + gap / 2, y, 1000); };
    cut("MORPHY", 576 + 88, 132, 26); cut("PARISIIS · MDCCCLVIII", 576 + 196, 62, 9);
    return c.canvas;
  }

  /* ---------- the scene ---------- */
  let S = null, dead = false;
  function create() {
    const g = K.context();
    if (!g) return null;
    const { cv, gl } = g, M = {}, list = reliefs(F.classicGame(), window.FOLIO_OPERA);
    for (const k of Object.keys(stone)) M[k] = K.mesh(gl, stone[k]);
    M.king = K.mesh(gl, K.MAKE.K); M.laurel = K.mesh(gl, K.MAKE.laurel);
    const boards = new Uint8Array(64 * (plies + 1)); boards.set(list[0].before); list.forEach((r, i) => boards.set(r.after, 64 * (i + 1)));
    texture(gl, 0, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8UI, 64, plies + 1, 0, gl.RED_INTEGER, gl.UNSIGNED_BYTE, boards), false);
    const flat = { best: new Float32Array(list.flatMap((r) => r.best || [-1, -1, -1, -1])), to: new Float32Array(list.flatMap((r) => r.to.map((v) => v + 0.5))), share: new Float32Array([0.5, ...list.map((r) => r.white)]) };
    return { cv, gl, M, list, flat, relief: K.program(gl, K.VS, RELIEF), plinth: K.program(gl, K.VS, PLINTH), rock: K.program(gl, K.VS, K.FS), edge: K.program(gl, PAGE, EDGE), col: null, ready: false,
      t: 0, act: "whole", clock: 0, now: OPENING, head: OPENING, q: OPENING, far: 1, near: 0, spin: 0, look: [0, 0], aim: [0, 0], speed: {}, seen: 0 };
  }
  const WHOLE = 2.6, HOLD = 7, REWIND = 4; // seconds
  /** S[k] goes to `to` in about `time` seconds, starting and stopping gently (a critically damped spring). */
  function glide(k, to, dt, time) {
    const w = 2 / time, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), d = S[k] - to, v = S.speed[k] || 0, n = (v + w * d) * dt;
    S.speed[k] = (v - w * n) * e; S[k] = to + (d + n) * e;
  }
  function step(dt) {
    S.t += dt; S.clock += dt; S.seen = Math.min(1, S.seen + dt / 0.6);
    const read = S.act === "read";
    if (S.act === "whole" && S.clock > WHOLE) Object.assign(S, { act: "read", clock: 0, now: OPENING });
    else if (read && moment(S.list[S.now], S.clock).over) { S.clock = 0; if (++S.now >= plies) Object.assign(S, { act: "end", head: plies }); }
    else if (S.act === "end" && S.clock > HOLD) Object.assign(S, { act: "rewind", clock: 0 });
    else if (S.act === "rewind") {
      S.head = plies + (OPENING - plies) * soft(span(S.clock, 0, REWIND));
      // back at the start without unwinding the turns: the same angle, counted from the first relief
      if (S.clock > REWIND) { const a = S.spin - turn(S.q - OPENING); Object.assign(S, { act: "read", clock: 0, now: OPENING, q: OPENING, spin: a - TAU * Math.round(a / TAU) }); S.speed.q = 0; }
    }
    const close = S.act === "read", r = S.list[Math.min(S.now, plies - 1)], fix = close && r.best, done = fix && S.clock > LEAVE;
    glide("q", Math.min(S.now + (done ? 1 : 0), plies - 1), dt, 0.55);
    glide("far", close ? 0 : 1, dt, 0.9);
    glide("near", fix && !done && S.clock > 1.5 ? 1 : 0, dt, 0.9);
    if (close) glide("spin", 0, dt, 0.9); else { S.spin += dt * 0.22; S.speed.spin = 0.22; }
    for (const i of [0, 1]) S.look[i] += (S.aim[i] - S.look[i]) * Math.min(1, dt * 3);
  }

  /** A point of relief i (board units, `out` off the stone) in the world, with the column turned by yaw. */
  function at(i, bx, by, yaw, out) {
    const u = i + ((W - B) / 2 + (bx / 8) * B) / W, a = turn(u) + yaw, r = R + out;
    return { p: [r * Math.sin(a), FOOT + (P * u) / N + LOW + (by / 8) * B, r * Math.cos(a)], n: [Math.sin(a), 0, Math.cos(a)], x: [Math.cos(a), 0, -Math.sin(a)] };
  }
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  /** Where the red pencil is: standing by the column when it is seen whole (far = 1), out of sight below while it is
   *  read, and on the board only to correct. A function of the moment alone, so it never chases anything. */
  function pencil(m, yaw, far, y) {
    let tip = mix([1.7, y - 3.7, R + 0.6], [3.05, 6.2 + 0.08 * Math.sin(S.t * 0.7), 0.4], far), axis = mix([0.42, -0.52, 0.74], [0.18, 0.98, 0], far);
    if (m && m.hand > 0) {
      const r = S.list[S.now], [x, z, x2, z2] = r.best, L = Math.hypot(x2 - x, z2 - z), f = (m.ring + 0.12) * TAU, k = (0.12 + (L - 0.3) * m.arrow) / L;
      const go = soft(span(S.clock, 4.2, 4.7)), at2 = mix([r.to[0] + 0.5 + 0.78 * Math.cos(f), r.to[1] + 0.5 + 0.78 * Math.sin(f)], [x + (x2 - x) * k, z + (z2 - z) * k], go);
      // it lifts off the stone between strokes and while you look
      const lift = 0.14 * Math.sin(Math.PI * go) + 0.16 * soft(span(S.clock, 5.9, 6.4)), work = at(S.now, at2[0], at2[1], yaw, 0).p, a = K.norm(axis);
      tip = mix(tip, work.map((v, i) => v + a[i] * lift), m.hand);
    }
    const Y = K.norm(axis), X = K.norm(K.cross(Y, [0, 0, 1])), Z = K.cross(X, Y), k = 0.6 + 0.4 * far; // thinner when the board is near
    return new Float32Array([...X.map((v) => v * k), 0, ...Y.map((v) => v * k), 0, ...Z.map((v) => v * k), 0, ...tip, 1]);
  }

  function draw() {
    const { gl, col, M, relief: A, plinth: B2, rock: C, list } = S;
    const page = S.ready && col && K.sheet(S);
    if (!page) return;
    const { w, h, dpr } = page, asp = w / h, fov = 0.44, tan = Math.tan(fov / 2);
    const m = S.act === "read" ? moment(list[S.now], S.clock) : null, r = list[S.now];
    const far = S.far, yaw = -turn(S.q + 0.5) + S.spin;
    const tall = asp < TALL_SHEET;
    // close: the relief in hand. Far: from the pedestal to the king
    const half = 2.2 - 0.25 * S.near + 0.35 * span(S.q, plies - 8, plies - 2), // room for the cornice, wider than the shaft
       dClose = Math.max(half / (tan * asp), 1.9 / tan), dFar = Math.max((TOP * (tall ? 0.525 : 0.6)) / tan, (tall ? 3.3 : 2.9) / (tan * asp));
    const yClose = FOOT + (P * (S.q + 0.5)) / N + 0.78, k = framing(asp, far), y = yClose + (TOP * 0.485 - yClose) * k, dist = dClose + (dFar - dClose) * k, front = R * (1 - k);
    const ly = S.look[0] * 0.16, lp = 0.1 * (1 - k) + 0.05 * k + S.look[1] * 0.08;
    const look = [0, y, front], eye = [dist * Math.sin(ly) * Math.cos(lp), y + dist * Math.sin(lp), front + dist * Math.cos(ly) * Math.cos(lp)], vp = K.camera(eye, look, fov, asp);
    const spot = (px, py, pz) => { const a = (i) => vp[i] * px + vp[4 + i] * py + vp[8 + i] * pz + vp[12 + i], q = a(3); return [(a(0) / q * 0.5 + 0.5) * w, (a(1) / q * 0.5 + 0.5) * h]; };
    const use = (Q, mat, base, line, anchor) => { gl.useProgram(Q.p); gl.uniformMatrix4fv(Q.u.uVP, false, vp); gl.uniformMatrix4fv(Q.u.uM, false, mat); gl.uniform2f(Q.u.uRes, w, h); gl.uniform1f(Q.u.uPx, 0); gl.uniform1f(Q.u.uDpr, dpr); gl.uniform2f(Q.u.uC, ...anchor); gl.uniform3fv(Q.u.uBase, base); gl.uniform3fv(Q.u.uLine, line); };
    const put = (mesh) => { gl.bindVertexArray(mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, mesh.n); };
    const still = K.model(0, 0, 0, 0, 0, 0, 1);

    use(A, K.model(0, FOOT, 0, yaw, 0, 0, 1), col.bone, col.dark, spot(0, y, R));
    const U = A.u; gl.uniform3fv(U.uRed, col.red); gl.uniform1i(U.uBoards, 0); gl.uniform1i(U.uPieces, 1); gl.uniform1i(U.uText, 2);
    gl.uniform1f(U.uHead, m ? S.now + m.carve : S.head); gl.uniform1f(U.uEval, m ? S.now + m.move : S.head); gl.uniform1i(U.uNow, m ? S.now : S.act === "whole" ? OPENING : plies);
    gl.uniform1f(U.uMove, m ? m.move : 0); gl.uniform1f(U.uRing, m ? m.ring : 0); gl.uniform1f(U.uArrow, m ? m.arrow : 0); gl.uniform1f(U.uFade, m ? m.fade * 0.8 : 0);
    if (r) { gl.uniform4f(U.uMv, ...r.from, ...r.to); gl.uniform1i(U.uMoved, r.piece); }
    const tries = new Float32Array(12), tp = new Float32Array(3); if (m) r.tries.forEach((q, i) => { tries.set(q, i * 4); tp[i] = m.tries[i]; });
    gl.uniform4fv(U.uTry, tries); gl.uniform1fv(U.uTryP, tp); gl.uniform1fv(U.uShare, S.flat.share); gl.uniform4fv(U.uBest, S.flat.best); gl.uniform2fv(U.uTo, S.flat.to);
    put(M.shaft);

    use(B2, still, col.bone, col.dark, spot(0, 1, 2)); gl.uniform1i(B2.u.uText, 2); put(M.die);

    const solid = (mesh, mat, base, line, black, anchor) => { use(C, mat, base, line, anchor); gl.uniform3fv(C.u.uEye, eye); gl.uniform1f(C.u.uBlack, black); gl.uniform1f(C.u.uFlat, 0); put(mesh); };
    const outline = (mesh, mat, ink, px) => { use(C, mat, ink, ink, [0, 0]); gl.uniform1f(C.u.uFlat, 1); gl.uniform1f(C.u.uPx, px * dpr); gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); put(mesh); gl.disable(gl.CULL_FACE); };
    for (const k of ["base", "top"]) solid(M[k], still, col.bone, col.dark, 0, spot(0, k === "top" ? CAP : 1, 2));
    const king = K.model(0, CAP + 1.05, 0, S.t * 0.12, 0, 0, 1.4), ka = spot(0, CAP + 1.8, 0);
    solid(M.king, king, col.bone, col.dark, 0, ka); solid(M.laurel, king, col.dark, col.bone, 1, ka);
    for (const [mesh, mat] of [[M.base, still], [M.die, still], [M.shaft, K.model(0, FOOT, 0, yaw, 0, 0, 1)], [M.top, still], [M.king, king]]) outline(mesh, mat, col.dark, 1.2);
    const pen = pencil(m, yaw, k, y), pa = spot(pen[12], pen[13], pen[14]);
    solid(M.pencil, pen, col.red, col.dark, 0, pa); solid(M.wood, pen, col.bone, col.dark, 0, pa); outline(M.pencil, pen, col.dark, 1.1); outline(M.wood, pen, col.dark, 1.1);
    if (k < 1) {
      const E = S.edge; gl.useProgram(E.p); gl.uniform2f(E.u.uRes, w, h); gl.uniform1f(E.u.uDpr, dpr); gl.uniform1f(E.u.uK, 1 - k);
      gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.SRC_ALPHA); gl.bindVertexArray(M.shaft.vao); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND);
    }
    S.cv.style.opacity = F.reduced() ? 1 : S.seen;
  }

  /** What a still shows: the moment the red pencil has just corrected 9…b5. */
  function freeze() {
    const now = S.list.findIndex((r) => r.glyph === "??");
    Object.assign(S, { act: "read", now, clock: LEAVE, q: now, far: 0, near: 0.6, spin: 0, seen: 1 });
  }
  async function dress() {
    const { gl } = S, path = F.piecePath(), lang = F.state.lang, key = path + lang;
    if (S.key === key) return;
    S.key = key;
    const serif = getComputedStyle(document.documentElement).getPropertyValue("--serif");
    await window.CERNO_FONTS; // until they are declared, fonts.load() finds none and the letters would be cut in the fallback
    const [sheet] = await Promise.all([pieceSheet(path), ...["500", "600", "700"].map((k) => document.fonts.load(`${k} 46px ${serif}`, "9…b5 ??").catch(() => 0))]);
    if (S.key !== key) return;
    (S.tex || []).forEach((t) => gl.deleteTexture(t));
    S.tex = [
      texture(gl, 1, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, sheet.w, sheet.h, 0, gl.RG, gl.UNSIGNED_BYTE, sheet.data), true),
      texture(gl, 2, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, letters(S.list)), true),
    ];
    S.ready = true;
  }
  /** Puts the column in `el`; `plain` is what to print there if this device cannot draw it. */
  function mount(el, plain) {
    const fail = (box) => { dead = true; if (box) { box.classList.remove("on"); plain && plain(box); } return false; };
    if (dead) return fail(el);
    try {
      if (!S) {
        S = create();
        if (!S) return fail(el);
        S.wake = K.stage(S.cv, { step: (dt) => S.ready && step(dt), draw, paint: () => (S.col = K.colours()), lost: (box) => fail(box) });
      }
      S.col = K.colours();
      if (F.reduced()) freeze();
      el.prepend(S.cv); el.classList.add("on");
      dress().then(() => { draw(); S.wake(); }, () => { S.cv.remove(); fail(el); });
      draw(); S.wake();
    } catch (e) { console.warn("column", e); S = null; return fail(el); }
    if (!F.reduced()) {
      el.addEventListener("pointermove", (e) => { const b = S.cv.getBoundingClientRect(); S.aim = [((e.clientX - b.left) / b.width) * 2 - 1, ((e.clientY - b.top) / b.height) * 2 - 1]; });
      el.addEventListener("pointerleave", () => (S.aim = [0, 0]));
    }
    return true;
  }
  F.column = { reliefs, moment, framing, mount };
})();
