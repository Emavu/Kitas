/* The galaxy: a painted serpent (žaltys), planets, hoops and stars, drawn with plain
   WebGL2 — no library. The camera flies along a curved path; journey.js decides where
   on the path it is and asks for the same camera so the photos move in the same space.

   Quality has four tiers (0 best … 3 lightest). bench() picks one while the logo is
   drawing itself; a watchdog lowers it later if the page ever starts to stutter. */
(function () {
  const canvas = document.getElementById("galaxy");
  const NAMES = ["black", "cobalt", "coral", "yellow", "mint", "paper"];
  const HEX = { black: "colorBlack", cobalt: "colorCobalt", coral: "colorCoral", yellow: "colorYellow", mint: "colorMint" };
  const TIERS = [
    { dpr: 1.75, tube: [420, 30], items: 1, stars: 700, idle: 2 },
    { dpr: 1.25, tube: [300, 22], items: 0.75, stars: 420, idle: 2 },
    { dpr: 0.9, tube: [200, 14], items: 0.5, stars: 220, idle: 3 },
    { dpr: 0.6, tube: [140, 10], items: 0.3, stars: 110, idle: 4 }
  ];
  const NEAR = 0.1, FAR = 140, LEN = 46, AHEAD = 13;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const weak = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 || !!(navigator.connection && navigator.connection.saveData);

  let gl = null, ok = false, tier = weak ? 1 : 0, paused = false, cfg = {}, pal = [];
  let W = 1, H = 1, dprNow = 1;
  let P = {}, B = {};
  let worlds = [{ z: -1e9, world: "black" }], items = { n: 0 }, sceneKey = "";
  let time = 0, swim = 0, last = 0, tick = 0, slow = 0;
  const view = { cz: 0, mx: 0, my: 0, vel: 0 };

  // ---------- the path and the camera (same maths as in the shaders) ----------
  const px = (z) => Math.sin(z * 0.045) * 5 + Math.sin(z * 0.021 + 1.3) * 3;
  const py = (z) => Math.sin(z * 0.037 + 0.6) * 2.4;
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  function cameraAt(cz, mx = 0, my = 0) {
    const pos = [px(cz), py(cz), cz];
    const f = norm([px(cz + 9) - pos[0], py(cz + 9) - pos[1], 9]);
    const roll = Math.max(-0.35, Math.min(0.35, (px(cz + 7) - 2 * px(cz) + px(cz - 7)) * -0.09));
    const r = norm(cross([Math.sin(roll), Math.cos(roll), 0], f));
    const u = cross(f, r);
    for (let i = 0; i < 3; i++) pos[i] += r[i] * mx * 0.45 + u[i] * my * 0.3;
    return { pos, f, r, u };
  }
  const fovScale = () => 1 / Math.tan((W < H ? 72 : 58) * Math.PI / 360);
  const focal = () => fovScale() * H / 2;
  let cam = cameraAt(0);

  // world position → pixels from the middle of the stage, plus depth
  function toScreen(p) {
    const d = [p[0] - cam.pos[0], p[1] - cam.pos[1], p[2] - cam.pos[2]];
    const dot = (a) => d[0] * a[0] + d[1] * a[1] + d[2] * a[2];
    const vz = dot(cam.f), k = focal() / Math.max(vz, 0.01);
    return { x: dot(cam.r) * k, y: -dot(cam.u) * k, vz };
  }

  const amp = () => { const a = Math.min(1, W / H / 1.2); return [2.7 * a, 2.1]; };
  const serpentTime = () => swim; // own clock, so changing the speed never makes it jump
  const headZ = () => view.cz + AHEAD + Math.sin(time * 0.35) * 1.2 + Math.min(4, Math.abs(view.vel) * 0.12);
  function head() {
    const d = 0.6, z = headZ() - d, a = z * 0.42 * (cfg.serpentCoil ?? 1) + serpentTime();
    const s = Math.min(1, d / 4.5), b = 1 - s * s * (3 - 2 * s), A = amp(), k = 0.85 + 0.25 * Math.sin(z * 0.13);
    return [px(z) + Math.cos(a) * A[0] * k * (1 - 0.3 * b) + b * 0.5 * Math.sin(serpentTime() * 2), py(z) + Math.sin(a) * A[1] * k * (1 - 0.3 * b) + b * 1.1, z - b * 2.4];
  }

  function worldAt(z) {
    let w = worlds[0];
    for (const x of worlds) if (z >= x.z - 0.12) w = x;
    return w;
  }

  // ---------- shaders ----------
  const COMMON = `#version 300 es
    precision highp float;
    uniform vec3 uCam, uR, uU, uF; uniform vec2 uP; out float vDepth;
    vec2 path(float z){ return vec2(sin(z*.045)*5. + sin(z*.021+1.3)*3., sin(z*.037+.6)*2.4); }
    vec4 proj(vec3 w){ vec3 d = w - uCam; float vz = dot(d, uF); vDepth = vz;
      return vec4(dot(d,uR)*uP.x, dot(d,uU)*uP.y, (vz*${(FAR + NEAR).toFixed(2)} - ${(2 * FAR * NEAR).toFixed(2)})/${(FAR - NEAR).toFixed(2)}, vz); }`;
  const FRAG = `#version 300 es
    precision highp float;
    uniform vec3 uPal[6], uBg; uniform vec2 uFog; in float vDepth; out vec4 o;
    float fogK(){ return smoothstep(uFog.x, uFog.y, vDepth); }
    vec3 fog(vec3 c){ return mix(c, uBg, fogK()); }`;

  const SERPENT_V = COMMON + `
    in vec2 a; uniform float uHead, uLen, uT, uCoil, uSize; uniform vec2 uAmp; out vec2 vS; out vec3 vN;
    vec3 body(float d){
      float z = uHead - d, t = z*uCoil + uT, b = 1. - smoothstep(0., 4.5, d);
      vec3 c = vec3(path(z), z);
      c.xy += vec2(cos(t), sin(t)) * uAmp * (.85 + .25*sin(z*.13)) * (1. - .3*b);
      c += vec3(b*.5*sin(uT*2.), b*1.1, -b*2.4);
      return c;
    }
    void main(){
      float d = pow(a.x, 1.5) * uLen, ph = a.y * 6.2831853;
      vec3 c = body(d), t = normalize(body(d + .15) - body(max(d - .15, 0.)));
      vec3 n = normalize(cross(t, vec3(0.,1.,.001))), b = cross(n, t);
      float r = smoothstep(0., .75, d) * (1. + .5*exp(-pow((d-1.15)/.8, 2.)) - .2*exp(-pow((d-2.7)/.7, 2.))) * (1. - smoothstep(.6, 1., a.x));
      r *= .52 * uSize;
      float flat_ = 1. - .28*exp(-pow((d-1.)/1.2, 2.));
      vec3 dir = n*cos(ph) + b*sin(ph)*flat_;
      vS = vec2(d, ph); vN = dir;
      gl_Position = proj(c + dir*r);
    }`;
  const SERPENT_F = FRAG + `
    in vec2 vS; in vec3 vN; uniform float uClear;
    vec3 band(float k){ k = mod(k, 4.); return k < .5 ? uPal[3] : k < 1.5 ? uPal[2] : k < 2.5 ? uPal[4] : uPal[1]; }
    void main(){
      float s = vS.x, x = vS.y - 1.5707963, ad = abs(atan(sin(x), cos(x))) / 3.1415927;
      float k = floor(s/2.), f = fract(s/2.), q = abs(f-.5)*2. + ad*1.75;
      vec3 c = band(k);
      if (f < .075) c = uPal[0];
      if (q < .74) c = band(k + 1.);
      if (q < .34) c = uPal[0];
      if (length(vec2((f-.02-step(.5,f))*2.6, (ad-.46)*4.)) < .42) c = uPal[0];
      if (length(vec2((f-.5)*2.2, (ad-.62)*4.2)) < .3) c = uPal[5];
      if (ad > .82) c = fract(s*2.2) < .22 ? uPal[0] : uPal[5];
      if (s < 2.1) {
        c = ad > .74 ? uPal[5] : uPal[3];
        if (abs(ad - .72) < .022 && s < 1.35) c = uPal[0];
        if (abs(f-.5)*2. + 0. < 2. && abs(s - 1.95) < .09) c = uPal[0];
        if (ad < .16 && s > 1.2) c = uPal[2];
        float e = length(vec2((s-.98)/.36, (ad-.36)/.15));
        if (e < 1.12) c = uPal[0];
        if (e < .92) c = uPal[5];
        if (length(vec2((s-.9)/.17, (ad-.36)/.11)) < 1.) c = uPal[0];
      }
      if (dot(normalize(vN), normalize(vec3(.35, 1., -.35))) < -.2) c = ad > .82 && c.b > .9 ? uPal[4] : c * .76;
      float fk = fogK();
      o = uClear > .5 ? vec4(c*(1.-fk), 1.-fk) : vec4(fog(c), 1.); // over the vortex: fade out, not into a colour
    }`;

  const ITEM_V = COMMON + `
    in vec2 a; in vec4 i1, i2; uniform float uTime, uEnter; out vec2 vU; flat out vec3 vT;
    void main(){
      vT = i2.xyz; vU = a;
      float spin = i2.x > 19. ? 0. : i2.w * (1. + .06*uTime), s = sin(spin), c = cos(spin);
      vec2 q = mat2(c, s, -s, c) * a * i1.w;
      vec3 w = i1.xyz;
      if (i2.x < 19.) { w.y += sin(uTime*.5 + i2.w*9.) * .16; q *= uEnter; }
      gl_Position = proj(w + uR*q.x + uU*q.y);
    }`;
  const ITEM_F = FRAG + `
    in vec2 vU; flat in vec3 vT;
    float S(float d){ float w = fwidth(d); return smoothstep(w, -w, d); }
    void main(){
      float t = vT.x, r = length(vU), al = 0.; vec3 A = uPal[int(vT.y)], K = uPal[int(vT.z)], c = A;
      if (t < .5) { al = S(r-.96); c = mix(A, A*.72, S(.82 - length(vU - vec2(-.3,.3)))); }
      else if (t < 1.5) { float e = length(vU*vec2(1.,3.1)), ring = S(abs(e-.86)-.11), ball = S(r-.52);
        float front = step(vU.y, 0.); c = mix(A, K, ring * max(front, 1.-ball)); al = max(ball, ring); }
      else if (t < 2.5) { al = S(r-.96); c = mod(floor(r*4.2), 2.) < 1. ? A : K; }
      else if (t < 3.5) { vec2 u = vU; float side = step(0., u.x); u.y += mix(-.24, .24, side); al = S(length(u)-.74); c = side > .5 ? A : K; }
      else if (t < 4.5) { al = S(r-.96); c = fract(vU.y*3.2) < .5 ? A : K; }
      else if (t < 5.5) { al = S(r-.96); vec2 g = fract(vU*2.6)-.5; c = length(g) < .27 ? K : A; }
      else if (t < 6.5) { al = S(abs(vU.y - .34*sin(vU.x*7.))-.15) * S(abs(vU.x)-.94); }
      else if (t < 7.5) { al = S(sqrt(abs(vU.x))+sqrt(abs(vU.y))-.98); }
      else if (t < 8.5) { al = S(r-.96) * S(.6-r); }
      else if (t < 20.5) { al = S(abs(r-.91)-.085); }
      else { al = S(r-1.); }
      if (al < .5 && al <= 0.02) discard;
      o = vec4(t > 20.5 ? A : fog(c), al);
    }`;

  const STAR_V = COMMON + `
    in vec4 a; in float e; uniform float uStretch, uEnter; flat out float vK;
    void main(){ vK = a.w; vec3 w = a.xyz; w.z += e * (.07 + uStretch); gl_Position = proj(w); gl_PointSize = 2.; if (uEnter < .05) gl_Position = vec4(2.,2.,2.,1.); }`;
  const STAR_F = FRAG + ` flat in float vK; void main(){ o = vec4(fog(uPal[int(vK)]), 1.); }`;

  function program(v, f, attrs) {
    const mk = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, v));
    gl.attachShader(p, mk(gl.FRAGMENT_SHADER, f));
    attrs.forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace("[0]", ""); u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  }

  const buffer = (data, type = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(type, b); gl.bufferData(type, data, gl.STATIC_DRAW); return b; };

  function init() {
    try {
      gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: !weak, powerPreference: "high-performance" });
      if (!gl) return;
      P.serpent = program(SERPENT_V, SERPENT_F, ["a"]);
      P.item = program(ITEM_V, ITEM_F, ["a", "i1", "i2"]);
      P.star = program(STAR_V, STAR_F, ["a", "e"]);
      gl.enable(gl.DEPTH_TEST);
      if (gl.getContextAttributes().antialias) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      ok = true;
    } catch (err) {
      console.warn("Galaxy: WebGL unavailable —", err.message);
    }
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); ok = false; });
    canvas.addEventListener("webglcontextrestored", () => { P = {}; B = {}; sceneKey = ""; items = { n: 0 }; init(); buildTube(); buildScene(); });
  }

  // ---------- geometry ----------
  function buildTube() {
    if (!ok) return;
    const [n, m] = TIERS[tier].tube, v = [], ix = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) v.push(i / n, j / m);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
    if (B.tube) { gl.deleteVertexArray(B.tube.vao); gl.deleteBuffer(B.tube.v); gl.deleteBuffer(B.tube.i); }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vb = buffer(new Float32Array(v));
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const ib = buffer(new Uint16Array(ix), gl.ELEMENT_ARRAY_BUFFER);
    gl.bindVertexArray(null);
    B.tube = { vao, v: vb, i: ib, n: ix.length };
  }

  function seeded(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  let scene = { worlds, length: 120 };
  function buildScene() {
    if (!ok) return;
    const R = seeded(7), list = [], zMax = scene.length + 90;
    const density = cfg.planets ?? 1;
    if (density > 0) {
      for (let z = -4; z < zMax; z += (1.5 + R() * 1.3) / density) {
        const big = R() < 0.1, size = big ? 2.2 + R() * 2.6 : 0.22 + R() * R() * 1.3;
        const ang = R() * Math.PI * 2, rad = big ? 11 + R() * 9 : size + 3 + R() * R() * 10;
        const own = NAMES.indexOf(worldAt(z).world);
        const col = [0, 1, 2, 3, 4].filter((c) => c !== own);
        const a = col[Math.floor(R() * col.length)];
        let b = col[Math.floor(R() * col.length)];
        if (b === a) b = own === 0 ? 5 : 0;
        const type = big ? [0, 1, 2, 4, 5][Math.floor(R() * 5)] : Math.floor(R() * 9);
        list.push({ z, d: [px(z) + Math.cos(ang) * rad, py(z) + Math.sin(ang) * rad * 0.75, z, size, type, a, b, (R() - 0.5) * (type === 4 || type === 1 ? 1.2 : 6)] });
      }
    }
    // gates: hoops to fly through, then the next world as a planet you dive into
    scene.worlds.slice(1).forEach((w, i) => {
      const me = NAMES.indexOf(w.world), before = NAMES.indexOf(worldAt(w.z - 1).world);
      const ring = [1, 2, 3, 4, 0].filter((c) => c !== before && c !== me);
      [[-9, 3.3], [-6.3, 3.7], [-3.6, 4.1], [-1.3, 4.6]].forEach(([dz, s], k) => list.push({ z: w.z + dz, gate: 1, d: [px(w.z + dz), py(w.z + dz), w.z + dz, s, 20, ring[(k + i) % ring.length], 0, 0] }));
      list.push({ z: w.z, gate: 1, d: [px(w.z), py(w.z), w.z, 4.6, 21, me, 0, 0] });
    });
    list.sort((a, b) => a.z - b.z);
    const data = new Float32Array(list.length * 8);
    list.forEach((it, i) => data.set(it.d, i * 8));
    if (items.vao) { gl.deleteVertexArray(items.vao); gl.deleteBuffer(items.b); }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    B.quad = B.quad || buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
    gl.bindBuffer(gl.ARRAY_BUFFER, B.quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const b = buffer(data);
    for (let k = 1; k <= 2; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribDivisor(k, 1); }
    gl.bindVertexArray(null);
    items = { vao, b, n: list.length, z: list.map((x) => x.z) };

    const ns = 900, st = [];
    const RS = seeded(21);
    for (let i = 0; i < ns; i++) {
      const z = -6 + (i / ns) * zMax, ang = RS() * 6.283, rad = 2.2 + RS() * 15;
      const own = NAMES.indexOf(worldAt(z).world), col = [1, 2, 3, 4, 5].filter((c) => c !== own);
      const p = [px(z) + Math.cos(ang) * rad, py(z) + Math.sin(ang) * rad, z, own >= 2 && own <= 4 ? 0 : col[Math.floor(RS() * col.length)]];
      st.push(...p, 0, ...p, 1);
    }
    if (B.stars) { gl.deleteVertexArray(B.stars.vao); gl.deleteBuffer(B.stars.b); }
    const sv = gl.createVertexArray();
    gl.bindVertexArray(sv);
    const sb = buffer(new Float32Array(st));
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16);
    gl.bindVertexArray(null);
    B.stars = { vao: sv, b: sb, n: ns, per: ns / zMax };
  }

  // ---------- drawing ----------
  function resize() {
    W = Math.max(1, canvas.clientWidth);
    H = Math.max(1, canvas.clientHeight);
    dprNow = Math.min(window.devicePixelRatio || 1, TIERS[tier].dpr);
    canvas.width = Math.round(W * dprNow);
    canvas.height = Math.round(H * dprNow);
    if (ok) gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function use(prog, bg, fogv) {
    gl.useProgram(prog.p);
    const u = prog.u, f = fovScale();
    gl.uniform3fv(u.uCam, cam.pos); gl.uniform3fv(u.uR, cam.r); gl.uniform3fv(u.uU, cam.u); gl.uniform3fv(u.uF, cam.f);
    gl.uniform2f(u.uP, f * H / W, f);
    gl.uniform3fv(u.uPal, pal); gl.uniform3fv(u.uBg, bg); gl.uniform2fv(u.uFog, fogv);
    return u;
  }

  function draw() {
    if (!ok || !pal.length) return;
    const w = worldAt(view.cz), i = NAMES.indexOf(w.world), bg = pal.slice(i * 3, i * 3 + 3);
    // just after a gate everything surfaces out of the colour instead of popping in
    const since = Math.max(0, Math.min(1, (view.cz - w.z) / 7)), enter = since * since * (3 - 2 * since);
    const fogv = [4 + 24 * enter, 9 + 56 * enter];
    const T = TIERS[tier];
    // particle vortex chosen: this canvas turns see-through and only the serpent stays
    const clear = cfg.background === "vortex";
    gl.colorMask(true, true, true, true);
    if (clear) gl.clearColor(0, 0, 0, 0); else gl.clearColor(bg[0], bg[1], bg[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    let u;
    if (cfg.serpent !== false) {
      u = use(P.serpent, bg, clear ? [fogv[0] + 6, fogv[1] + 10] : fogv);
      gl.uniform1f(u.uHead, headZ()); gl.uniform1f(u.uLen, LEN); gl.uniform1f(u.uT, serpentTime());
      gl.uniform1f(u.uCoil, 0.42 * (cfg.serpentCoil ?? 1)); gl.uniform1f(u.uSize, cfg.serpentSize ?? 1); gl.uniform2fv(u.uAmp, amp());
      gl.uniform1f(u.uClear, clear ? 1 : 0);
      gl.bindVertexArray(B.tube.vao);
      gl.drawElements(gl.TRIANGLES, B.tube.n, gl.UNSIGNED_SHORT, 0);
    }
    if (clear) return gl.bindVertexArray(null);
    gl.colorMask(true, true, true, false); // planets' soft edges must not make the canvas see-through

    if (items.n) {
      u = use(P.item, bg, fogv);
      gl.uniform1f(u.uTime, time); gl.uniform1f(u.uEnter, 0.15 + 0.85 * enter);
      let from = 0, to = items.n;
      while (from < items.n && items.z[from] < view.cz - 1) from++;
      const farZ = view.cz + 70 * (0.45 + 0.55 * T.items);
      to = from; while (to < items.n && items.z[to] < farZ) to++;
      gl.bindVertexArray(items.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, items.b);
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, from * 32);
      gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, from * 32 + 16);
      if (to > from) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, to - from);
    }

    const ns = Math.min(B.stars.n, Math.round(T.stars * (cfg.stars ?? 1)));
    if (ns > 0) {
      u = use(P.star, bg, fogv);
      gl.uniform1f(u.uStretch, Math.min(5, Math.abs(view.vel) * 0.09)); gl.uniform1f(u.uEnter, enter);
      gl.bindVertexArray(B.stars.vao);
      const first = Math.max(0, Math.floor((view.cz + 4) * B.stars.per)), n = Math.min(Math.round(90 * B.stars.per * ns / 700), B.stars.n - first);
      if (n > 0) gl.drawArrays(gl.LINES, first * 2, n * 2);
    }
    gl.bindVertexArray(null);
  }

  function setTier(t) {
    tier = Math.max(0, Math.min(3, t));
    document.documentElement.dataset.tier = tier;
    buildTube();
    resize();
  }

  let onFrame = null;
  function loop(t) {
    requestAnimationFrame(loop);
    const ms = t - last;
    last = t;
    if (paused || ms <= 0) return;
    const dt = Math.min(ms / 1000, 0.1);
    time += dt * (reduced ? 0.15 : 1); swim += dt * (reduced ? 0.15 : 1) * 0.3 * (cfg.serpentSpeed ?? 1);
    const moving = onFrame ? onFrame(dt, time) : false;
    cam = cameraAt(view.cz, view.mx, view.my);
    if (Galaxy.afterCamera) Galaxy.afterCamera(dt);
    // watchdog: two seconds of clearly slow frames → one step lighter
    if (ms < 250) slow = ms > 30 ? slow + ms : Math.max(0, slow - ms * 1.5);
    if (slow > 2000 && tier < 3) { slow = -1500; setTier(tier + 1); }
    tick++;
    if (moving || benching || tick % TIERS[tier].idle === 0) draw();
  }

  // ---------- speed test, run behind the loading screen ----------
  // Times real drawing at a few places along the journey (reading one pixel back makes
  // the graphics card finish first), plus how evenly frames arrive. Too slow → one tier
  // lighter, and test again. That is the "waits a little longer" on slow computers.
  let benching = false;
  function bench() {
    return new Promise((resolve) => {
      if (!ok) { setTier(3); return resolve(3); }
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
      if (/swiftshader|llvmpipe|software|basic render/i.test(name)) setTier(Math.max(tier, 2));
      benching = true;
      const px1 = new Uint8Array(4);
      let cost = [], gaps = [], prev = 0, n = 0, done = false;
      const finish = () => { if (!done) { done = true; benching = false; resolve(tier); } };
      setTimeout(finish, 9000);
      const step = (t) => {
        if (done) return;
        if (prev) gaps.push(t - prev);
        prev = t;
        const keep = cam, z = view.cz;
        view.cz = scene.length * ((n % 5) / 5) + 6;
        cam = cameraAt(view.cz);
        const t0 = performance.now();
        draw();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px1);
        if (n > 2) cost.push(performance.now() - t0); // the first draws include shader warm-up
        view.cz = z;
        cam = keep;
        n++;
        if (n < 18) return requestAnimationFrame(step);
        const mid = (a) => a.sort((x, y) => x - y)[a.length >> 1];
        const slowDraw = mid(cost) > 7, slowPage = mid(gaps) > 24;
        cost = []; gaps = []; prev = 0; n = 0;
        if ((slowDraw || slowPage) && tier < 3) { setTier(tier + 1); return requestAnimationFrame(step); }
        finish();
      };
      requestAnimationFrame(step);
    });
  }

  function rgb(h) {
    const m = String(h || "#000").replace("#", "");
    return [0, 2, 4].map((i) => (parseInt(m.slice(i, i + 2), 16) || 0) / 255);
  }

  init();
  document.documentElement.dataset.tier = tier;

  const Galaxy = window.Galaxy = {
    view, bench, head, toScreen, cameraAt, focal, worldAt, resize,
    get ok() { return ok; },
    get tier() { return tier; },
    get size() { return { W, H }; },
    afterCamera: null,
    onFrame(fn) { onFrame = fn; },
    pause(on) { paused = on; },
    configure(d) {
      cfg = Object.assign({}, d);
      pal = NAMES.flatMap((n) => (n === "paper" ? [0.95, 1, 0.976] : rgb(d[HEX[n]])));
      const key = JSON.stringify([scene, cfg.planets]);
      if (key !== sceneKey) { sceneKey = key; buildScene(); }
    },
    // worlds: [{ z, world }], first one at z = -1e9
    setScene(next) {
      scene = next;
      worlds = next.worlds;
      const key = JSON.stringify([scene, cfg.planets]);
      if (key !== sceneKey) { sceneKey = key; buildScene(); }
    },
    start() {
      buildTube();
      resize();
      window.addEventListener("resize", resize);
      requestAnimationFrame((t) => { last = t; requestAnimationFrame(loop); });
    }
  };
})();
