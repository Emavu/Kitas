/* The journey: the home page as a flight through the galaxy.
   Scrolling moves the camera from stop to stop. Every project is a few photos hung
   at different depths; the serpent brings them in one by one, they come up close,
   rest, and fly past. Each chapter is its own colour world, entered through a gate. */
(function () {
  const D0 = 6, STEP = 15, GATE = 22;
  const AUTO = ["cobalt", "coral", "mint", "yellow"];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // Every work has its own address, /darbai/<name>, so it can be found and shared.
  // tools/build-seo.mjs makes the same names for the search pages: keep the two alike.
  const LT = { ą: "a", č: "c", ę: "e", ė: "e", į: "i", š: "s", ų: "u", ū: "u", ž: "z" };
  const slugOf = (s) => String(s || "").toLowerCase().replace(/[ąčęėįšųūž]/g, (c) => LT[c])
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
  const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  let stops = [], root = null, track = null, page = null;
  let p = 0, pPx = 800, lastCz = 0, world = "", chapter = -1;
  const mouse = { x: 0, y: 0 };
  let W = 0, H = 0;
  const on = () => !!root;

  // ---------- content → stops ----------
  function videoThumb(url) {
    const m = String(url || "").match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
    return m ? `https://i.ytimg.com/vi/${m[1]}/maxresdefault.jpg` : null;
  }

  function collect(pg) {
    const list = [{ kind: "intro", world: "black" }];
    let now = "black", n = 0;
    (pg.blocks || []).forEach((b) => {
      const groups = (b.groups || []).filter((g) => (g.images || []).some(Boolean));
      const thumb = b.type === "video" && videoThumb(b.url);
      const text = b.type === "text" && b.body;
      if (!groups.length && !thumb && !text) return;
      if (b.heading) {
        now = b.world && b.world !== "auto" ? b.world : AUTO[n % 4];
        n++;
        list.push({ kind: "chapter", world: now, title: cap(b.heading.trim()) });
      }
      groups.forEach((g) => list.push({
        kind: "project", world: now, title: g.title || "", meta: (g.year || "").replace(/[,\s]+$/, ""),
        text: g.text || "", images: g.images.filter(Boolean), from: g.page || "",
        place: { audio: g.audioAt || "top", donate: g.donateAt || "top" }
      }));
      if (thumb) list.push({ kind: "video", world: now, title: b.title || "Video", meta: "", text: b.text || "", url: b.url, images: [thumb] });
      if (text) list.push({ kind: "project", world: now, title: String(b.body).trim().split("\n")[0].slice(0, 60), meta: "", text: b.body, images: [] });
    });
    list.push({ kind: "end", world: "black", title: "Kontaktai" });
    const seen = {};
    list.forEach((s) => {
      if (s.kind !== "project" && s.kind !== "video") return;
      const base = slugOf(s.title) || "darbas";
      let k = base, n2 = 2;
      while (seen[k]) k = `${base}-${n2++}`;
      seen[k] = 1;
      s.slug = k;
    });
    let z = 0;
    list.forEach((s, i) => {
      if (i) z += s.kind === "chapter" || s.kind === "end" ? GATE : STEP;
      s.z = z;
      s.i = i;
    });
    return list;
  }

  const projects = () => stops.filter((s) => s.kind === "project" || s.kind === "video");
  const chapters = () => stops.filter((s) => s.kind === "chapter" || s.kind === "end");

  // ---------- markup ----------
  const pic = (src, w) => esc(Stacks.sized(src, w));
  function planes(s) {
    const site = Store.data.site;
    if (s.kind === "intro") {
      const [a, ...b] = site.name.split(/\s+/);
      return `
        <h1 class="plane plane--name" data-p="name1" aria-label="${esc(site.name)}">${esc(a)}</h1>
        <p class="plane plane--name plane--name2" data-p="name2" aria-hidden="true">${esc(b.join(" "))}</p>
        <div class="plane plane--role" data-p="role"><p>${esc(site.role)}</p>${page.intro ? `<p>${esc(page.intro)}</p>` : ""}
          <p class="plane__hint">Slinkite ir sekite paskui žaltį ${ICONS.arrowDown}</p></div>`;
    }
    if (s.kind === "chapter") {
      return s.title.split(/\s+/).map((w, k) => {
        const tag = k ? "p" : "h2";
        return `<${tag} class="plane plane--big" data-p="big${k}">${esc(w)}</${tag}>`;
      }).join("");
    }
    if (s.kind === "end") {
      const links = (site.links || []).filter((l) => l.label && l.url);
      return `
        <p class="plane plane--big" data-p="big0">Susisiekite</p>
        <div class="plane plane--end" data-p="end">
          <a class="plane__mail" href="mailto:${esc(site.email)}">${esc(site.email)}</a>
          ${links.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} ${ICONS.arrowUpRight}</a>`).join("")}
          <button type="button" data-journey="top">Keliauti iš naujo ${ICONS.arrowUp}</button>
        </div>`;
    }
    const [m, b, c] = s.images;
    return `
      ${b ? `<img class="plane plane--side" data-p="b" alt="" data-src="${pic(b, 700)}" decoding="async" draggable="false">` : ""}
      ${m ? `<button type="button" class="plane plane--main" data-p="main" data-open="${s.i}" aria-label="Atidaryti: ${esc(s.title)}">
        <img alt="" data-src="${pic(m, 1100)}" decoding="async" draggable="false">${s.kind === "video" ? `<span class="plane__play">${ICONS.play}</span>` : ""}</button>` : ""}
      ${c ? `<img class="plane plane--side" data-p="c" alt="" data-src="${pic(c, 700)}" decoding="async" draggable="false">` : ""}
      <button type="button" class="plane plane--label" data-p="label" data-open="${s.i}"${m ? ' tabindex="-1"' : ""}>
        <span class="plane__title">${esc(s.title)}</span>${s.meta ? `<span class="plane__meta">${esc(s.meta)}</span>` : ""}
      </button>`;
  }

  function render(pg) {
    page = pg;
    stops = collect(pg);
    return `<div class="journey${reduced ? " is-still" : ""}" id="journey">
      <div class="journey__track"></div>
      <div class="journey__stage">
        ${stops.map((s) => `<section class="stop stop--${s.kind}" data-stop="${s.i}" data-world="${s.world}" style="z-index:${200 - s.i}" ${s.title ? `aria-label="${esc(s.title)}"` : ""}>${planes(s)}</section>`).join("")}
      </div>
    </div>`;
  }

  function mount() {
    root = document.getElementById("journey");
    if (!root) return;
    document.documentElement.classList.add("has-journey");
    track = root.querySelector(".journey__track");
    stops.forEach((s) => {
      s.el = root.querySelector(`[data-stop="${s.i}"]`);
      s.planes = [...s.el.querySelectorAll(".plane")].map((el) => ({ el, key: el.dataset.p }));
      s.on = null;
      s.el.querySelectorAll("img").forEach((img) => {
        const smaller = () => { if (/maxresdefault/.test(img.src)) img.src = img.src.replace("maxresdefault", "hqdefault"); };
        img.addEventListener("error", smaller);
        img.addEventListener("load", () => (/maxresdefault/.test(img.src) && img.naturalWidth < 200 ? smaller() : measure(s)));
      });
    });

    const worlds = [{ z: -1e9, world: "black" }];
    let cur = "black";
    stops.forEach((s) => {
      if (s.world === cur) return;
      cur = s.world;
      s.gate = true;
      worlds.push({ z: s.z - 1.5, world: cur });
    });
    Galaxy.setScene({ worlds, length: stops[stops.length - 1].z });
    world = "";
    chapter = -1;
    size();

    if (reduced) {
      stops.forEach(load);
      Galaxy.onFrame(() => false);
      Galaxy.view.cz = 2;
      document.documentElement.dataset.world = "black";
      return;
    }
    p = window.scrollY / pPx;
    Galaxy.onFrame(frame);
    Galaxy.afterCamera = place;
    if (document.fonts) document.fonts.ready.then(() => { if (on()) stops.forEach(measure); });
    load(stops[1]);
    load(stops[2]);
    idleLoad();
  }

  function unmount() {
    if (!root) return;
    root = null;
    stops = [];
    document.documentElement.classList.remove("has-journey");
    Galaxy.afterCamera = null;
  }

  // ---------- pictures: the ones just ahead first, the rest while the browser is idle ----------
  function load(s) {
    if (!s || s.loaded || !s.el) return;
    s.loaded = true;
    s.el.querySelectorAll("img[data-src]").forEach((img) => { img.src = img.dataset.src; img.removeAttribute("data-src"); });
  }

  function idleLoad() {
    const mine = stops;
    let i = 3;
    const next = () => {
      if (!on() || mine !== stops || i >= stops.length) return;
      load(stops[i++]);
      setTimeout(() => (window.requestIdleCallback || setTimeout)(next), 900);
    };
    setTimeout(next, 4000);
  }

  // ---------- layout: where each plane rests, turned into a place in space ----------
  function size() {
    if (!on()) return;
    Galaxy.resize();
    if (window.Vortex) Vortex.resize();
    ({ W, H } = Galaxy.size);
    pPx = Math.round(H * 0.95 * (Store.data.design.pace ?? 1));
    track.style.height = reduced ? "0" : pPx * (stops.length - 1) + H + "px";
    stops.forEach(measure);
  }

  // biggest size that fits both limits while keeping the picture's own proportions
  function fit(img, maxW, maxH, fallback) {
    const r = img && img.naturalWidth ? img.naturalWidth / img.naturalHeight : fallback;
    const w = Math.min(maxW, maxH * r);
    return [w, w / r];
  }

  function rest(s, pl) {
    const tall = W / H < 0.9, side = s.i % 2 ? 1 : -1, k = Store.data.design.cardSize ?? 1, left = -W / 2 + W * 0.045;
    const el = pl.el;
    if (pl.key === "name1") return { ox: left, oy: tall ? -H * 0.04 : H * 0.14, dz: 0, ax: 0 };
    if (pl.key === "name2") return { ox: left, oy: tall ? -H * 0.04 + W * 0.125 : H * 0.14 + Math.min(W * 0.092, 168) * 0.95, dz: -0.9, ax: 0 };
    if (pl.key === "role") return { ox: tall ? left : W * 0.16, oy: tall ? H * 0.22 : -H * 0.08, dz: 0.8, ax: 0 };
    if (pl.key === "end") return { ox: tall ? left : -W * 0.3, oy: H * 0.16, dz: -0.6, ax: 0 };
    if (/^big/.test(pl.key)) {
      const n = +pl.key.slice(3), step = tall ? W * 0.17 : W * 0.115;
      return { ox: left + n * W * (tall ? 0.03 : 0.12), oy: (n - (s.planes.length - 1) / 2) * step - (s.kind === "end" ? H * 0.16 : 0), dz: n * 1.3, ax: 0 };
    }
    if (pl.key === "main") {
      const [w, h] = fit(el.querySelector("img"), (tall ? W * 0.84 : W * 0.46) * k, (tall ? H * 0.46 : H * 0.66) * k, s.kind === "video" ? 16 / 9 : 1.3);
      return { ox: tall ? 0 : side * W * 0.15, oy: tall ? -H * 0.07 : -H * 0.02, dz: 0, ax: 0.5, w, h };
    }
    if (pl.key === "b") {
      const [w, h] = fit(el, (tall ? W * 0.44 : W * 0.23) * k, (tall ? H * 0.24 : H * 0.4) * k, 0.8);
      return { ox: tall ? -side * W * 0.26 : -side * W * 0.27, oy: tall ? -H * 0.33 : -H * 0.22, dz: 2.4, ax: 0.5, w, h };
    }
    if (pl.key === "c") {
      const [w, h] = fit(el, (tall ? W * 0.4 : W * 0.17) * k, (tall ? H * 0.22 : H * 0.3) * k, 0.8);
      return { ox: tall ? side * W * 0.29 : side * W * 0.38, oy: tall ? H * 0.19 : H * 0.28, dz: -0.9, ax: 0.5, w, h };
    }
    return { ox: tall ? left : -side * W * 0.23, oy: tall ? H * 0.3 : H * 0.18, dz: -0.5, ax: tall ? 0 : 0.5 };
  }

  // a label is only as wide as its longest line of text
  function hug(el) {
    el.style.width = "";
    const box = el.getBoundingClientRect().width;
    if (!box || reduced) return;
    const seen = Math.max(...[...el.children].map((line) => {
      const r = document.createRange();
      r.selectNodeContents(line);
      return r.getBoundingClientRect().width;
    })) * el.offsetWidth / box;
    const cs = getComputedStyle(el);
    if (seen > 0) el.style.width = Math.ceil(seen + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 1) + "px";
  }

  function measure(s) {
    if (!on() || !s.planes) return;
    const c = Galaxy.cameraAt(s.z), f = Galaxy.focal();
    s.planes.forEach((pl) => {
      Object.assign(pl, rest(s, pl));
      if (pl.key === "label") hug(pl.el);
      if (pl.w) {
        pl.el.style.width = Math.round(pl.w) + "px";
        pl.el.style.height = Math.round(pl.h) + "px";
      }
      const D = D0 + pl.dz, X = pl.ox / f * D, Y = -pl.oy / f * D;
      pl.at = [0, 1, 2].map((a) => c.pos[a] + c.r[a] * X + c.u[a] * Y + c.f[a] * D);
    });
  }

  // ---------- every frame ----------
  // slow near a stop, quick in between, so each project gets a moment of rest
  const ease = (f) => f * 0.22 + f * f * f * (f * (f * 6 - 15) + 10) * 0.78;

  function frame(dt) {
    if (!on()) return false;
    const goal = clamp(window.scrollY / pPx, 0, stops.length - 1);
    p += (goal - p) * (1 - Math.exp(-dt * 7));
    if (Math.abs(goal - p) < 0.0004) p = goal;
    const i = Math.min(stops.length - 2, Math.floor(p));
    const cz = stops[i].z + (stops[i + 1].z - stops[i].z) * ease(p - i);
    const v = Galaxy.view, par = Store.data.design.parallax ?? 1;
    v.vel += ((cz - lastCz) / Math.max(dt, 0.001) - v.vel) * 0.2;
    lastCz = cz;
    v.cz = cz;
    v.mx += (mouse.x * par - v.mx) * (1 - Math.exp(-dt * 3));
    v.my += (mouse.y * par - v.my) * (1 - Math.exp(-dt * 3));
    const w = Galaxy.worldAt(cz).world;
    if (w !== world) { world = w; document.documentElement.dataset.world = w; }
    return Math.abs(goal - p) > 0.0005 || Math.abs(v.vel) > 0.05 || Math.abs(mouse.x * par - v.mx) > 0.01;
  }

  function place() {
    if (!on()) return;
    const cz = Galaxy.view.cz;
    let hd = null;
    stops.forEach((s) => {
      const rel = s.z - cz, show = rel < 12.5 && rel > -7.5;
      if (rel < 40) load(s);
      if (show !== s.on) {
        s.on = show;
        s.el.classList.toggle("is-near", show);
        if (!show) s.planes.forEach((pl) => { pl.a = 0; pl.el.style.visibility = "hidden"; });
      }
      if (!show) return;
      const far = rel + D0;
      const inn = s.gate ? 1 - ss(1.8, 4.6, rel) : s.kind === "intro" ? 1 : 1 - ss(11.5, 17.5, far);
      const live = Math.abs(rel) < 3.2;
      if (live !== s.live) { s.live = live; s.el.classList.toggle("is-live", live); }
      // the serpent carries each project: it starts at the head and is let go half way
      const carry = s.kind === "project" || s.kind === "video" ? ss(10, 17, far) : 0;
      if (carry && !hd) hd = Galaxy.toScreen(Galaxy.head());
      s.planes.forEach((pl) => {
        if (!pl.at) return;
        const q = Galaxy.toScreen(pl.at), a = inn * ss(2.3, 3.3, q.vz);
        if (a < 0.01 || q.vz < 0.4) {
          if (pl.a !== 0) { pl.a = 0; pl.el.style.visibility = "hidden"; }
          return;
        }
        let { x, y } = q, sc = (D0 + pl.dz) / q.vz;
        if (carry) { x += (hd.x - x) * carry; y += (hd.y - y) * carry; sc *= 1 - carry * 0.75; }
        pl.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${sc.toFixed(4)}) translate(${pl.ax * -100}%,-50%)`;
        pl.el.style.opacity = a > 0.99 ? 1 : a.toFixed(3);
        if (!pl.a) pl.el.style.visibility = "visible";
        pl.a = a;
      });
    });
    let k = -1;
    chapters().forEach((s, n) => { if (cz >= s.z - 4) k = n; });
    if (k !== chapter) {
      chapter = k;
      document.querySelectorAll(".map [data-ch]").forEach((b) => b.classList.toggle("is-current", +b.dataset.ch === k));
    }
  }

  // ---------- chapter list ----------
  function map() {
    return chapters().map((s, k) => `<li><button type="button" data-goto="${s.i}" data-ch="${k}">${esc(s.title)}</button></li>`).join("");
  }

  function goTo(i, smooth = true) {
    const s = stops[clamp(i, 0, stops.length - 1)];
    if (!s) return;
    if (reduced) return s.el.scrollIntoView();
    window.scrollTo({ top: s.i * pPx, behavior: smooth ? "smooth" : "auto" });
  }

  // ---------- text under a video: poem, prose and credits ----------
  // Nothing to mark up: parts are told apart by how they are written.
  //   SHORT or CAPITAL lines  → verses, set large, letter by letter
  //   role - name             → credits
  //   anything else           → ordinary paragraphs
  const CREDIT = /^(.{2,40}?)\s+[-–—]\s+(.+)$/;

  function verse(line, n) {
    // the turn of the line (after the last dash, comma or colon; else its last word) is set big
    const l = line.replace(/\s+-\s+/g, " – ");
    const m = l.match(/^(.*(?:\s–|[,:;]))\s+(.+)$/) || l.match(/^(.*)\s+(\S+)$/) || [l, "", l];
    const words = m[2].split(/\s+/), longest = Math.max(...words.map((w) => w.length));
    let c = 0;
    const big = words.map((w) => `<span class="verse__w">${[...w].map((ch) => `<span style="--c:${c++}">${esc(ch)}</span>`).join("")}</span>`).join(" ");
    return `<p class="verse" style="--len:${longest};--step:${n % 4}"><span class="verse__all">${esc(l)}</span><span aria-hidden="true">${m[1] ? `<span class="verse__small">${m[1].split(/\s+/).map((w, k) => `<span style="--c:${k}">${esc(w)}</span>`).join(" ")}</span>` : ""}<span class="verse__big">${big}</span></span></p>`;
  }

  function verses(text) {
    let n = 0, html = "", open = "";
    const part = (kind, inner) => {
      if (open !== kind) { if (open) html += "</div>"; html += `<div class="${kind === "poem" ? "poem" : "colophon"}">`; open = kind; }
      html += inner;
    };
    String(text).replace(/\r/g, "").trim().split(/\n\s*\n+/).forEach((block) => {
      const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
      const caps = lines.every((l) => /\p{L}/u.test(l) && l === l.toUpperCase());
      if (!caps && lines.length > 1 && lines.every((l) => CREDIT.test(l))) {
        part("end", `<dl class="credits">${lines.map((l, k) => { const m = l.match(CREDIT); return `<div style="--c:${k}"><dt>${esc(m[1])}</dt><dd>${esc(m[2])}</dd></div>`; }).join("")}</dl>`);
      } else if (caps || (lines.length > 1 && lines.every((l) => l.length <= 64))) {
        part("poem", lines.map((l) => verse(l, n++)).join(""));
      } else part("end", `<div class="colophon__text">${lines.map((l) => App.paras(l)).join("")}</div>`);
    });
    return `<div class="verses">${html}${open ? "</div>" : ""}</div>`;
  }

  // each line plays once, when it is scrolled into view
  let watcher = null;
  function animateVerses() {
    if (watcher) watcher.disconnect();
    // a plate is only as wide as its longest row of words
    sheet.querySelectorAll(".verse__big").forEach((el) => {
      const right = Math.max(...[...el.children].map((w) => w.offsetLeft + w.offsetWidth)) - el.offsetLeft;
      el.style.width = Math.ceil(right + parseFloat(getComputedStyle(el).paddingRight)) + 1 + "px";
    });
    const parts = sheet.querySelectorAll(".verse, .credits, .colophon__text");
    if (!parts.length || reduced) return;
    watcher = new IntersectionObserver((seen) => seen.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add("is-in");
      watcher.unobserve(e.target);
    }), { root: sheet, rootMargin: "0px 0px -12% 0px" });
    parts.forEach((el) => { el.classList.add("is-waiting"); watcher.observe(el); });
  }

  // ---------- one project, opened ----------
  let sheet = null, openStop = null, baseTitle = "";
  const isSheet = () => !!sheet && sheet.classList.contains("is-open");

  function ensureSheet() {
    if (sheet) return;
    sheet = document.createElement("div");
    sheet.className = "sheet";
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-modal", "true");
    document.body.appendChild(sheet);
    sheet.addEventListener("click", (e) => {
      if (e.target.closest("[data-sheet-close]")) return closeSheet();
      const photo = e.target.closest(".stack__img");
      if (photo) return Stacks.Lightbox.open(photo);
      const n = e.target.closest("[data-sheet-open]");
      if (n) showProject(+n.dataset.sheetOpen, true);
    });
  }

  // url: the address shown while it is open; land: the visitor arrived straight at that address
  function raise(html, ev, label, colour, url, land) {
    ensureSheet();
    sheet.innerHTML = `<button type="button" class="sheet__close" data-sheet-close aria-label="Grįžti į kelionę">${ICONS.close}</button>${html}`;
    sheet.dataset.world = colour;
    sheet.setAttribute("aria-label", label);
    sheet.scrollTop = 0;
    if (!isSheet()) {
      sheet.style.setProperty("--ox", (ev && ev.clientX ? ev.clientX : innerWidth / 2) + "px");
      sheet.style.setProperty("--oy", (ev && ev.clientY ? ev.clientY : innerHeight / 2) + "px");
      void sheet.offsetHeight;
      sheet.classList.add("is-open");
      document.documentElement.classList.add("is-locked");
      baseTitle = document.title;
      if (land) history.replaceState(null, "", url);
      else history.pushState({ rvSheet: true }, "", url || location.href);
      setTimeout(() => { if (isSheet()) Galaxy.pause(true); }, 750);
    }
    else if (url) history.replaceState(history.state, "", url);
    document.title = `${cap(label)} — ${Store.data.site.name}`;
    sheet.querySelector("[data-sheet-close]").focus({ preventScroll: true });
  }

  function showProject(i, inside, ev, land) {
    const s = stops[i];
    if (!s) return;
    openStop = s;
    const all = projects(), next = all[(all.indexOf(s) + 1) % all.length];
    const vid = s.kind === "video" && App.videoEmbed(s.url);
    const photos = s.kind === "video" ? [] : s.images;
    const from = s.from ? Store.data.pages.find((o) => o.slug === s.from) : null; // its audio story and donation box
    raise(`
      <article class="sheet__in${s.text ? "" : " no-text"}">
        <header class="sheet__head"><h2>${esc(s.title)}</h2>${s.meta ? `<p>${esc(s.meta)}</p>` : ""}</header>
        ${Tale.embed(from, s.place, "top")}
        ${s.text && !vid ? `<div class="sheet__text">${App.paras(s.text)}</div>` : ""}
        ${vid ? `<div class="sheet__video"><iframe src="${esc(vid)}?autoplay=1" title="${esc(s.title)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe></div>${s.text ? verses(s.text) : ""}` : ""}
        ${photos.length ? `<div class="sheet__photos">${photos.map((u, k) => `<img class="stack__img" src="${pic(u, 900)}" data-full="${pic(u, 2000)}" alt="${esc(s.title)} ${k + 1}"${k > 2 ? ' loading="lazy"' : ""} decoding="async">`).join("")}</div>` : ""}
        ${Tale.embed(from, s.place, "end")}
        ${next && next !== s ? `<button type="button" class="sheet__next" data-sheet-open="${next.i}"><span>Toliau</span>${esc(next.title)}</button>` : ""}
      </article>`, ev, s.title, s.world, `/darbai/${s.slug}`, land);
    Tale.bind(sheet, from);
    animateVerses();
    if (inside) goTo(i, false);
  }

  function showIndex(ev) {
    openStop = null;
    const rows = [];
    stops.forEach((s) => {
      if (s.kind === "chapter") rows.push({ title: s.title, world: s.world, list: [] });
      if (s.kind !== "project" && s.kind !== "video") return;
      if (!rows.length) rows.push({ title: "", world: s.world, list: [] });
      rows[rows.length - 1].list.push(s);
    });
    raise(`<div class="sheet__in index">${rows.map((r) => `
      <section class="index__ch" data-world="${r.world}">${r.title ? `<h2>${esc(r.title)}</h2>` : ""}
        <ul>${r.list.map((s) => `<li><button type="button" data-sheet-open="${s.i}">${s.images[0] ? `<img src="${pic(s.images[0], 400)}" alt="" decoding="async">` : ""}<span>${esc(s.title)}</span></button></li>`).join("")}</ul>
      </section>`).join("")}</div>`, ev, "Visi darbai", "black");
  }

  function closeSheet() {
    if (!isSheet()) return;
    if (history.state && history.state.rvSheet) history.back(); // the Back button closes it too
    else dropSheet();
  }

  function dropSheet() {
    if (!isSheet()) return false;
    Galaxy.pause(false);
    Tale.stop();
    sheet.classList.remove("is-open");
    if (baseTitle) document.title = baseTitle;
    if (location.pathname.startsWith("/darbai/")) history.replaceState(null, "", "/");
    document.documentElement.classList.remove("is-locked");
    setTimeout(() => { if (!isSheet()) sheet.innerHTML = ""; }, 600);
    const btn = openStop && openStop.el && openStop.el.querySelector(".plane--main, .plane--label");
    if (btn) btn.focus({ preventScroll: true });
    return true;
  }

  // ---------- input ----------
  document.addEventListener("click", (e) => {
    if (!on()) return;
    const o = e.target.closest("[data-open]");
    if (o) return showProject(+o.dataset.open, false, e);
    const g = e.target.closest("[data-goto]");
    if (g) return goTo(+g.dataset.goto);
    if (e.target.closest('[data-journey="top"]')) return goTo(0);
    if (e.target.closest('[data-journey="index"]')) showIndex(e);
  });

  document.addEventListener("keydown", (e) => {
    if (isSheet()) {
      if (e.key === "Escape" && !Stacks.Lightbox.isOpen()) closeSheet();
      return;
    }
    if (!on() || reduced || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    const d = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key];
    if (d) { e.preventDefault(); goTo(Math.round(window.scrollY / pPx) + d); }
  });

  if (matchMedia("(hover: hover)").matches) {
    window.addEventListener("pointermove", (e) => {
      mouse.x = (e.clientX / innerWidth) * 2 - 1;
      mouse.y = 1 - (e.clientY / innerHeight) * 2;
    }, { passive: true });
  }

  let rw = innerWidth, rt = 0;
  window.addEventListener("resize", () => {
    if (innerWidth === rw && matchMedia("(hover: none)").matches) return; // phone address bar sliding in and out
    rw = innerWidth;
    clearTimeout(rt);
    rt = setTimeout(() => {
      const keep = p;
      size();
      if (on() && !reduced) window.scrollTo(0, keep * pPx);
    }, 120);
  });

  window.Journey = {
    render, mount, unmount, map, goTo, size,
    settle() { if (on()) p = window.scrollY / pPx; },
    isOpen: isSheet,
    // someone arrived at /darbai/<name>: open that work
    openWork(slug) {
      const s = projects().find((o) => o.slug === slug);
      if (s) showProject(s.i, true, null, true);
      return !!s;
    },
    back: dropSheet,
    // main photos in order of appearance, for the loading screen
    photos: () => projects().map((s) => s.images[0] && Stacks.sized(s.images[0], 1100)).filter(Boolean)
  };
})();
