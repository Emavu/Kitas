/* Audio stories and the donation box — two blocks for Flow and Free pages.
   audio:  { cover, title, by, tracks: [{ title, url }] }
   donate: { title, button, url }   {suma} in the url becomes the amount, e.g. 12.50
   Until a block has its recordings / payment link, only the editor sees it. */
(function () {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MIN = 1, MAX = 5000, KEY = "rv-tale";
  const preview = () => document.documentElement.classList.contains("has-admin") || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const isLink = (u) => /^(https?:\/\/|\/)/.test(u || "");
  const tracksOf = (b) => (b.tracks || []).filter((t) => isLink(t.url));
  const PLAY = `<svg viewBox="0 0 36 36" aria-hidden="true"><path d="M9 4 32 18 9 32Z"/></svg>`;
  const PAUSE = `<svg viewBox="0 0 36 36" aria-hidden="true"><path d="M7 5H15V31H7ZM21 5H29V31H21Z"/></svg>`;
  const clock = (s) => {
    s = Math.max(0, Math.floor(s || 0));
    const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, two = (n) => String(n).padStart(2, "0");
    return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
  };

  // ---------- html ----------
  function renderAudio(b) {
    const tracks = tracksOf(b);
    if (!tracks.length) {
      return preview() ? `<div class="tale tale--empty"><b>Audio</b><span>Įrašų dar nėra. Lankytojai šio bloko nemato.</span></div>` : "";
    }
    return `<div class="tale" data-tale>
      <div class="tale__top${b.cover ? "" : " is-bare"}">
        ${b.cover ? `<img class="tale__cover" src="${esc(b.cover)}" alt="">` : ""}
        <div class="tale__main">
          <p class="tale__now" data-now></p>
          ${b.by ? `<p class="tale__by">${esc(b.by)}</p>` : ""}
          <div class="tale__ctl">
            <button type="button" class="tale__skip" data-skip="-15" aria-label="15 sekundžių atgal">−15</button>
            <button type="button" class="tale__play" data-play aria-label="Klausyti">${PLAY}</button>
            <button type="button" class="tale__skip" data-skip="15" aria-label="15 sekundžių pirmyn">+15</button>
          </div>
        </div>
      </div>
      <input class="tale__seek" type="range" min="0" max="1000" value="0" data-seek aria-label="Vieta įraše">
      <div class="tale__time"><span data-at>0:00</span><span data-of></span></div>
      <p class="tale__err" data-err role="alert"></p>
      ${tracks.length > 1 ? `<ol class="tale__list">${tracks.map((t, i) => `<li><button type="button" data-track="${i}"><span>${i + 1}</span><span>${esc(t.title || `${i + 1} dalis`)}</span></button></li>`).join("")}</ol>` : ""}
    </div>`;
  }

  function renderDonate(b) {
    if (!isLink(b.url) && !preview()) return "";
    return `<form class="give" data-give novalidate>
      ${b.title ? `<h2 class="give__title">${esc(b.title)}</h2>` : ""}
      <label class="give__sum"><input inputmode="decimal" autocomplete="off" placeholder="0" aria-label="Aukos suma eurais"><span>€</span></label>
      <button class="give__go">${esc(b.button || "Aukoti")}</button>
      <p class="give__err" role="alert"></p>
    </form>`;
  }

  // ---------- playing: one player per block, it outlives re-renders of the page ----------
  const players = new Map();
  let memory = {};
  try { memory = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
  const remember = (id, n, t) => {
    memory[id] = { n, t: Math.floor(t) };
    try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch (e) {}
  };

  function player(id, block) {
    let p = players.get(id);
    if (p) { p.block = block; return p; }
    const a = new Audio();
    a.preload = "metadata";
    p = { id, block, a, n: 0, el: null, wait: 0, src: "" };
    players.set(id, p);
    const length = () => (isFinite(a.duration) ? a.duration : 0);
    p.tick = () => {
      if (!p.el) return;
      const at = p.wait || a.currentTime, d = length(), seek = p.el.querySelector("[data-seek]");
      seek.value = d ? (at / d) * 1000 : 0;
      seek.style.setProperty("--p", `${d ? (at / d) * 100 : 0}%`);
      seek.setAttribute("aria-valuetext", clock(at));
      p.el.querySelector("[data-at]").textContent = clock(at);
      p.el.querySelector("[data-of]").textContent = d ? clock(d) : "";
    };
    p.paint = () => {
      if (!p.el) return;
      const tracks = tracksOf(p.block), btn = p.el.querySelector("[data-play]");
      p.el.querySelector("[data-now]").textContent = tracks[p.n]?.title || p.block.heading || "";
      btn.innerHTML = a.paused ? PLAY : PAUSE;
      btn.setAttribute("aria-label", a.paused ? "Klausyti" : "Pauzė");
      p.el.querySelectorAll("[data-track]").forEach((b, i) => {
        b.classList.toggle("is-on", i === p.n);
        if (i === p.n) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
      });
      p.tick();
    };
    p.load = (n, at = 0) => {
      const t = tracksOf(p.block)[n];
      if (!t) return;
      p.n = n;
      p.src = t.url;
      p.wait = at; // the place to start from, once the file is known
      a.src = t.url;
      if (p.el) p.el.querySelector("[data-err]").textContent = "";
      p.paint();
    };
    p.play = () => {
      players.forEach((o) => o !== p && o.a.pause());
      a.play().catch(() => {});
      if ("mediaSession" in navigator) {
        const t = tracksOf(p.block)[p.n], ms = navigator.mediaSession;
        ms.metadata = new MediaMetadata({ title: t?.title || document.title, artist: Store.data.site.name, artwork: p.block.cover ? [{ src: p.block.cover }] : [] });
        ms.setActionHandler("seekbackward", () => p.skip(-15));
        ms.setActionHandler("seekforward", () => p.skip(15));
      }
    };
    p.to = (t) => { if (p.wait) p.wait = Math.max(0, t); else a.currentTime = Math.max(0, Math.min(length() || t, t)); p.tick(); };
    p.skip = (s) => p.to((p.wait || a.currentTime) + s);
    a.addEventListener("loadedmetadata", () => {
      if (p.wait) { a.currentTime = Math.min(p.wait, Math.max(0, length() - 1)); p.wait = 0; }
      p.tick();
    });
    let saved = 0;
    a.addEventListener("timeupdate", () => {
      p.tick();
      if (!p.wait && Math.abs(a.currentTime - saved) >= 2) { saved = a.currentTime; remember(id, p.n, saved); }
    });
    a.addEventListener("play", p.paint);
    a.addEventListener("pause", () => { p.paint(); if (!p.wait) remember(id, p.n, a.currentTime); });
    a.addEventListener("error", () => { if (p.el && a.error) p.el.querySelector("[data-err]").textContent = "Įrašo nepavyko atidaryti. Pabandykite vėliau."; p.paint(); });
    a.addEventListener("ended", () => {
      if (p.n < tracksOf(p.block).length - 1) { p.load(p.n + 1); return p.play(); }
      p.load(0);
      remember(id, 0, 0);
      const give = document.querySelector("[data-give]"); // the story is over: point to the donation box
      if (!give) return;
      give.classList.remove("is-calling");
      void give.offsetWidth;
      give.classList.add("is-calling");
      give.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
    });
    const m = memory[id];
    p.load(m && tracksOf(block)[m.n] ? m.n : 0, m ? m.t : 0);
    return p;
  }

  function bindAudio(el, id, block) {
    const p = player(id, block), tracks = tracksOf(block);
    p.el = el;
    const i = tracks.findIndex((t) => t.url === p.src); // the editor may have reordered or replaced files
    if (i < 0) { p.a.pause(); p.load(0); } else p.n = i;
    p.paint();
    el.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.play !== undefined) return p.a.paused ? p.play() : p.a.pause();
      if (b.dataset.skip) return p.skip(+b.dataset.skip);
      if (b.dataset.track) { p.load(+b.dataset.track); p.play(); }
    });
    el.querySelector("[data-seek]").addEventListener("input", (e) => { if (isFinite(p.a.duration)) p.to((e.target.value / 1000) * p.a.duration); });
  }

  // black or white letters, whichever reads better on the box's colour
  function ink(el) {
    const [r, g, b] = (getComputedStyle(el).backgroundColor.match(/[\d.]+/g) || [0, 0, 0]).map((v) => (v / 255) ** 2.2);
    el.style.setProperty("--give-ink", 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? "var(--black)" : "var(--paper)");
  }

  function bindDonate(el, block) {
    ink(el);
    const input = el.querySelector("input"), err = el.querySelector(".give__err");
    input.addEventListener("input", () => { err.textContent = ""; });
    el.addEventListener("submit", (e) => {
      e.preventDefault();
      const v = input.value.trim().replace(",", ".");
      const sum = /^\d+(\.\d{1,2})?$/.test(v) ? +v : NaN;
      if (!(sum >= MIN && sum <= MAX)) {
        err.textContent = `Įrašykite sumą nuo ${MIN} iki ${MAX} €`;
        return input.focus();
      }
      if (!isLink(block.url)) { err.textContent = "Čia atsidarys Paysera. Mokėjimas dar neprijungtas."; return; }
      location.assign(block.url.includes("{suma}") ? block.url.replace("{suma}", sum.toFixed(2)) : block.url);
    });
  }

  // The same two blocks inside an opened work of the journey, taken from the page chosen for it.
  // place: { audio, donate }, each "top", "end" or "off"; at: which of the two spots is being drawn
  function embed(page, place, at) {
    const html = (page?.blocks || []).map((b, i) => {
      if (place[b.type] !== at) return "";
      const h = b.type === "audio" ? renderAudio(b) : b.type === "donate" ? renderDonate(b) : "";
      return h && `<div data-block="${i}">${h}</div>`;
    }).join("");
    return html && `<div class="sheet__tale" data-world="black">${html}</div>`;
  }

  // Called after every page render; players whose block is no longer on screen stop
  function bind(root, page) {
    const shown = new Set();
    root.querySelectorAll("[data-tale], [data-give]").forEach((el) => {
      const i = +el.closest("[data-block]").dataset.block, block = page.blocks[i];
      if (el.hasAttribute("data-give")) return bindDonate(el, block);
      const id = `${page.slug}/${page.blocks.slice(0, i).filter((b) => b.type === "audio").length}`;
      shown.add(id);
      bindAudio(el, id, block);
    });
    players.forEach((p, id) => { if (!shown.has(id)) { p.el = null; p.a.pause(); } });
  }

  window.Tale = { renderAudio, renderDonate, embed, bind, stop: () => bind(document.createElement("div")), playing: () => [...players.values()].some((p) => !p.a.paused) };
})();
