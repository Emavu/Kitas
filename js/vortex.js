/* Particle vortex — the earlier background, offered again as a choice (design.background
   = "vortex"). Spins slowly on its own, faster while you scroll. Its colours follow the
   colour world on screen: background --bg, particles from --accent to --accent-2.
   Only runs while chosen. Kept light: CSS-pixel resolution, ~30 fps when idle, fewer
   particles on phones, and the core glow is a small pre-drawn sprite. */
(function () {
  const canvas = document.getElementById("vortex");
  const ctx = canvas.getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const phone = matchMedia("(max-width: 720px)");
  const BINS = 16;

  let cfg = {}, on = false, raf = 0;
  let W = 0, H = 0;
  let n = 0, rn, ang, size, speed;
  let bins = [];
  let palette = [];
  let rot = 0, boost = 0;
  let lastY = window.scrollY, lastT = performance.now();

  const rand = Math.random;
  const gauss = () => (rand() + rand() + rand() - 1.5) / 1.5;

  function spawn(i, edge) {
    rn[i] = edge ? 0.85 + rand() * 0.15 : Math.pow(rand(), 0.7);
    const arm = Math.floor(rand() * cfg.arms);
    ang[i] = (arm / cfg.arms) * Math.PI * 2 + gauss() * (0.55 / Math.sqrt(cfg.arms));
  }

  function init() {
    n = Math.round(cfg.particleCount * (phone.matches ? 0.5 : 1));
    rn = new Float32Array(n);
    ang = new Float32Array(n);
    size = new Float32Array(n);
    speed = new Float32Array(n);
    bins = Array.from({ length: BINS }, () => []);
    for (let i = 0; i < n; i++) {
      spawn(i, false);
      size[i] = 0.4 + rand() * rand() * 2.2;
      speed[i] = 0.5 + rand();
      bins[Math.floor(rand() * BINS)].push(i);
    }
  }

  const hex = (h) => {
    const m = String(h || "#000").trim().replace("#", "");
    const f = m.length === 3 ? m.split("").map((c) => c + c).join("") : m.padEnd(6, "0");
    return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16) || 0);
  };
  const rgba = (c, a) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;
  const lum = (c) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
  let cOuter, cCore, cBg = [0, 0, 0], blend = "lighter", glow = null, colourKey = "";

  // colours of the colour world on screen
  function readColours() {
    const st = getComputedStyle(document.documentElement);
    const key = [st.getPropertyValue("--bg"), st.getPropertyValue("--accent"), st.getPropertyValue("--accent-2")].join("|");
    if (key === colourKey) return;
    colourKey = key;
    const [b, o, c] = key.split("|");
    cBg = hex(b); cOuter = hex(o); cCore = hex(c);
    // particles lighter than the background add light; darker ones darken it instead
    blend = lum(cOuter) > lum(cBg) ? "lighter" : "multiply";
    palette = [];
    for (let k = 0; k < BINS; k++) {
      const t = k / (BINS - 1);
      palette.push(rgba(cOuter.map((v, i) => Math.round(v + (cCore[i] - v) * t)), 1));
    }
    glow = glow || document.createElement("canvas");
    glow.width = glow.height = 256;
    const g = glow.getContext("2d");
    const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, rgba(cCore, 1));
    grad.addColorStop(0.35, rgba(cOuter.map((v, i) => (v + cCore[i]) >> 1), 0.45));
    grad.addColorStop(1, rgba(cOuter, 0));
    g.clearRect(0, 0, 256, 256);
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
  }

  function resize() {
    W = canvas.width = Math.max(1, canvas.clientWidth);
    H = canvas.height = Math.max(1, canvas.clientHeight);
    ctx.fillStyle = rgba(cBg, 1);
    ctx.fillRect(0, 0, W, H);
  }

  let odd = false, lastWorld = "";
  function frame(t) {
    if (!on) return;
    raf = requestAnimationFrame(frame);
    const world = document.documentElement.dataset.world || "";
    if (world !== lastWorld) { lastWorld = world; readColours(); }
    // idle: draw every other frame — the slow spin looks the same at 30 fps
    odd = !odd;
    if (odd && Math.abs(boost) < 0.02) return;
    const dt = Math.min((t - lastT) / 1000, 0.07);
    lastT = t;

    // scrolling the page, or flying through the journey, spins it faster
    const y = window.scrollY;
    const fly = window.Galaxy ? Galaxy.view.vel * 0.004 : 0;
    boost += ((y - lastY) / Math.max(innerHeight, 1)) * 14 + fly * dt * 14;
    lastY = y;
    boost *= Math.pow(0.04, dt);

    const motion = reduced ? 0.2 : 1;
    rot += dt * motion * (cfg.spinSpeed + boost * cfg.scrollSpin);

    // fade the previous frame → short trails
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = rgba(cBg, 1 - cfg.trail);
    ctx.fillRect(0, 0, W, H);

    const cx = cfg.centerX * W, cy = cfg.centerY * H;
    const R = Math.hypot(W, H) * 0.5 * cfg.radius;
    ctx.globalCompositeOperation = blend;

    if (cfg.glow > 0) {
      const gr = R * 0.55;
      ctx.globalAlpha = Math.min(1, cfg.glow * (1 - cfg.trail) * 0.9);
      ctx.drawImage(glow, cx - gr, cy - gr, gr * 2, gr * 2);
      ctx.globalAlpha = 1;
    }

    const inflow = dt * motion * cfg.inflow * 0.06 * (1 + Math.abs(boost) * 3);
    const twist = cfg.twist * Math.PI * 0.5;
    const ps = cfg.particleSize;
    for (let b = 0; b < BINS; b++) {
      ctx.fillStyle = palette[b];
      const list = bins[b];
      for (let k = 0; k < list.length; k++) {
        const i = list[k];
        let r = rn[i] - inflow * speed[i] * (0.25 + rn[i]);
        if (r < 0.015) { spawn(i, true); r = rn[i]; }
        rn[i] = r;
        const th = ang[i] + r * twist + rot;
        const s = size[i] * ps * (0.45 + r);
        ctx.fillRect(cx + Math.cos(th) * r * R, cy + Math.sin(th) * r * R, s, s);
      }
    }
  }

  window.addEventListener("resize", () => { if (on) resize(); });
  if (window.ResizeObserver) new ResizeObserver(() => { if (on && (canvas.clientWidth !== W || canvas.clientHeight !== H)) resize(); }).observe(canvas);

  window.Vortex = {
    configure(d) {
      const next = {
        particleCount: d.vortexParticles ?? 1800, spinSpeed: d.vortexSpin ?? 0.21, scrollSpin: 0.6,
        inflow: d.vortexInflow ?? 0.75, arms: Math.max(1, Math.round(d.vortexArms ?? 3)), twist: d.vortexTwist ?? 1.4,
        particleSize: d.vortexSize ?? 1.1, trail: d.vortexTrail ?? 0.19, glow: d.vortexGlow ?? 0.93,
        centerX: d.vortexX ?? 0.44, centerY: d.vortexY ?? 0.32, radius: d.vortexRadius ?? 0.74
      };
      const needInit = !n || next.particleCount !== cfg.particleCount || next.arms !== cfg.arms;
      cfg = next;
      if (needInit) init();
      colourKey = "";
      readColours();
      const want = d.background === "vortex";
      document.documentElement.dataset.bg = want ? "vortex" : "galaxy";
      if (want && !on) {
        on = true;
        resize();
        raf = requestAnimationFrame((t) => { lastT = t; raf = requestAnimationFrame(frame); });
      } else if (!want && on) {
        on = false;
        cancelAnimationFrame(raf);
      }
    },
    resize() { if (on) resize(); }
  };
})();
