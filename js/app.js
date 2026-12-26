/* Router + page rendering.
   Every page lives at /<slug>. Pages marked "hidden" are left out of the menu,
   so they can only be reached by someone who has the link. */
(function () {
  const app = document.getElementById("app");
  const nav = document.getElementById("nav");
  const robots = document.getElementById("meta-robots");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // Plain text → paragraphs; URLs become links; only a short opening paragraph gets the big lead style
  const linkify = (h) => h.replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  const paras = (txt) => String(txt || "").replace(/\t/g, " ").split(/\n\s*\n/).filter((p) => p.trim())
    .map((p, i) => `<p${i === 0 && p.length < 180 ? ' class="lead"' : ""}>${linkify(esc(p.trim())).replace(/\n/g, "<br>")}</p>`).join("");

  const pathNow = () => decodeURIComponent(location.pathname).replace(/^\/+|\/+$/g, "").toLowerCase();
  // /darbai/<name> is one work of the home journey, opened
  const workFromPath = () => (pathNow().match(/^darbai\/([^/]+)$/) || [])[1] || null;
  function slugFromPath() {
    return workFromPath() ? "" : pathNow();
  }

  const bgImg = document.getElementById("bgimg");

  function currentPage() {
    const slug = slugFromPath();
    return Store.data.pages.find((p) => (p.slug || "") === slug);
  }

  function applyDesign() {
    const page = currentPage();
    const bg = (page && page.bg) || {};
    const d = Store.data.design;
    bgImg.style.backgroundImage = bg.image ? `url("${String(bg.image).replace(/"/g, "%22")}")` : "none";
    bgImg.style.opacity = bg.image ? (bg.imageOpacity ?? 0.5) : 0;
    const s = document.documentElement.style;
    ["Black", "Cobalt", "Coral", "Yellow", "Mint"].forEach((n) => s.setProperty(`--${n.toLowerCase()}`, d[`color${n}`]));
    s.setProperty("--text-scale", d.textScale);
    s.setProperty("--stack-rot", `${d.stackRotation}deg`);
    s.setProperty("--stack-spread", `${d.stackSpread}px`);
    s.setProperty("--grid-cols", Math.round(d.gridColumns));
    Galaxy.configure(d);
    Vortex.configure(d);
    if (page && page.layout === "journey") Journey.size();
    else ambient(bg.world || "black");
  }

  // Ordinary pages: the galaxy drifts quietly behind, in that page's colour
  let ambientWorld = null;
  function ambient(world) {
    document.documentElement.dataset.world = world;
    if (ambientWorld === world) return;
    ambientWorld = world;
    Galaxy.setScene({ worlds: [{ z: -1e9, world }], length: 260 });
    let cz = 0;
    Galaxy.onFrame((dt, t) => {
      const v = Galaxy.view, goal = 8 + Math.min(220, window.scrollY * 0.008 + t * 0.12);
      const next = cz ? cz + (goal - cz) * (1 - Math.exp(-dt * 4)) : goal;
      v.vel = cz ? (next - cz) / Math.max(dt, 0.001) : 0;
      cz = v.cz = next;
      v.mx = v.my = 0;
      return Math.abs(goal - cz) > 0.08;
    });
  }

  function videoEmbed(url) {
    const yt = url.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
    if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`;
    const vm = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (vm) return `https://player.vimeo.com/video/${vm[1]}`;
    return null;
  }

  // Sub-entries of one project (e.g. every presentation of a book), always shown open.
  function subItems(items) {
    if (!items || !items.length) return "";
    const list = `<ul class="tl__sub">${items.map((s) => `<li>
      <span class="tl__subyear">${esc(s.year || "")}</span>
      <span><b>${linkify(esc(s.title))}</b>${s.detail ? `<span class="tl__subdetail">${linkify(esc(s.detail)).replace(/\n/g, "<br>")}</span>` : ""}</span>
    </li>`).join("")}</ul>`;
    return list;
  }

  function renderBlock(b, ctx) {
    if (b.type === "panel") {
      if (!ctx.free) return "";
      const c = (b.color || "#000000").replace("#", "");
      const rgb = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) || 0).join(", ");
      return `<div class="glass" style="--glass: rgba(${rgb}, ${b.opacity ?? 0.4}); --blur: ${b.blur ?? 16}px"></div>`;
    }
    const sid = b.heading ? ` id="s-${ctx.i}"` : "";
    const head = b.heading ? `<h2 class="block__head"><span class="block__idx">${String(ctx.i + 1).padStart(2, "0")}</span>${esc(b.heading)}</h2>` : "";
    if (b.type === "text") {
      return `<section class="block block--text reveal"${sid}>${head}<div class="prose">${paras(b.body)}</div></section>`;
    }
    if (b.type === "timeline") {
      // CV-style list: year · title · details. Long lists start collapsed.
      const LIMIT = 10;
      let prev = null, n = 0;
      const rows = (b.entries || []).map((e) => {
        if (e.group) { prev = null; return `<li class="tl__group${n >= LIMIT ? " tl__more" : ""}">${esc(e.group)}</li>`; }
        const same = e.year === prev;
        prev = e.year;
        const more = n++ >= LIMIT ? " tl__more" : "";
        const long = (e.title || "").length > 90 ? " is-long" : "";
        return `<li class="tl__row${same ? " is-same" : ""}${more}">
          <span class="tl__year">${esc(e.year)}</span>
          <div class="tl__body"><span class="tl__title${long}">${linkify(esc(e.title))}</span>${e.detail ? `<span class="tl__detail">${linkify(esc(e.detail)).replace(/\n/g, "<br>")}</span>` : ""}${subItems(e.items)}</div>
        </li>`;
      }).join("");
      const toggle = n > LIMIT ? `<button type="button" class="tl__toggle" data-tl-toggle data-count="${n}">Rodyti visus (${n}) ${ICONS.arrowDown}</button>` : "";
      return `<section class="block block--timeline reveal"${sid}>${head}<div class="tl-wrap"><ol class="tl${toggle ? " is-collapsed" : ""}">${rows}</ol>${toggle}</div></section>`;
    }
    if (b.type === "video") {
      const src = b.url ? videoEmbed(b.url) : null;
      const media = src
        ? `<iframe src="${esc(src)}" title="${esc(b.heading || "Video")}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe>`
        : `<div class="video__empty"><span>Video</span><small>Įklijuokite YouTube ar Vimeo nuorodą administravimo skydelyje</small></div>`;
      return `<section class="block block--video reveal"${sid}>${head}<div class="video">${media}</div></section>`;
    }
    if (b.type === "stacks") {
      if (!(b.groups || []).some((g) => (g.images || []).length)) return "";
      const html = Stacks.render(b.groups || []);
      return `<section class="block block--stacks reveal"${sid}>${head}${html}</section>`;
    }
    if (b.type === "audio" || b.type === "donate") {
      const html = b.type === "audio" ? Tale.renderAudio(b) : Tale.renderDonate(b);
      return html && `<section class="block block--${b.type} reveal" data-block="${ctx.i}"${sid}>${head}${html}</section>`;
    }
    return "";
  }

  const LOGO = `<svg viewBox="-8 -6 336 220" aria-hidden="true"><path pathLength="1" d="M14 168C22 186 58 184 58 142L58 60C58 26 82 14 110 14C148 14 168 38 162 66C156 96 122 104 88 100C112 112 130 148 146 190C152 206 164 206 171 190L226 62C234 44 250 36 268 46" fill="none" stroke="currentColor" stroke-width="28" stroke-linecap="round" stroke-linejoin="round"/><path class="nav__skull" d="M250 38C262 22 298 30 304 52C307 68 288 76 270 68C254 62 244 50 250 38Z"/></svg>`;

  function renderNav(current, sections = []) {
    const { site, pages } = Store.data;
    const journey = !!document.getElementById("journey");
    const links = pages
      .filter((p) => !p.hidden && p.slug)
      .map((p) => `<a href="/${esc(p.slug)}" data-link class="${p.slug === current ? "is-current" : ""}">${esc(p.title)}</a>`)
      .join("");
    const secs = sections.length
      ? `<ol class="nav__sections">${sections.map((s) => `<li><a href="#${s.id}" data-section="${s.id}">${esc(s.label)}</a></li>`).join("")}</ol>`
      : "";
    nav.innerHTML = `
      <a class="nav__logo" href="/" data-link aria-label="${esc(site.name)}, pradžia">${LOGO}</a>
      <nav class="nav__links">${journey ? `<button type="button" data-journey="index">Visi darbai</button>` : ""}${links}</nav>
      ${journey ? `<ol class="map">${Journey.map()}</ol>` : secs}`;
  }

  function renderPage() {
    Stacks.reset();
    Journey.unmount();
    const { site, pages } = Store.data;
    const slug = slugFromPath();

    if (slug === "admin") {
      loadAdmin();
      history.replaceState(null, "", "/");
      return renderPage();
    }

    const page = pages.find((p) => (p.slug || "") === slug);
    renderNav(page ? page.slug : null);
    applyDesign();
    robots.content = page && (!page.hidden || page.searchable) ? "index,follow" : "noindex,nofollow";

    if (!page) {
      document.title = `404 — ${site.name}`;
      app.innerHTML = `
        <section class="hero hero--page">
          <p class="hero__kicker">404</p>
          <h1 class="hero__title">Nėra</h1>
          <p class="hero__lede">Tokio puslapio nėra — arba nuoroda pasikeitė. <a href="/" data-link>Į pradžią ${ICONS.arrowRight}</a></p>
        </section>`;
      return afterRender();
    }

    document.title = page.slug ? `${page.title} — ${site.name}` : site.name;
    const [first, ...rest] = site.name.split(/\s+/);
    if (page.layout === "journey") {
      ambientWorld = null;
      app.innerHTML = Journey.render(page);
      renderNav(page.slug);
      Journey.mount();
      Tale.bind(app, page);
      const work = workFromPath();
      if (work && !Journey.openWork(work)) history.replaceState(null, "", "/");
      return;
    }
    const free = page.layout === "free";
    const ctx = { i: 0, free };
    const sections = (page.blocks || [])
      .map((b, i) => {
        const empty = (b.type === "stacks" && !(b.groups || []).some((g) => (g.images || []).length)) || (b.type === "audio" && !Tale.renderAudio(b));
        return b.heading && b.type !== "panel" && !empty ? { id: `s-${i}`, label: b.heading } : null;
      })
      .filter(Boolean)
      .concat([{ id: "kontaktai", label: "Kontaktai" }]);
    renderNav(page.slug, sections);
    applyDesign();

    if (free) {
      Free.ensureBoxes(page);
      const items = [
        { key: "title", type: "title", box: page.boxes.title, html: `${page.hidden ? "" : `<p class="hero__kicker">${esc(site.name)}</p>`}<h1 class="hero__title">${esc(page.title)}</h1>` },
        { key: "intro", type: "intro", box: page.boxes.intro, html: page.intro ? `<p class="free__intro">${esc(page.intro)}</p>` : "" }
      ];
      (page.blocks || []).forEach((b, i) => {
        ctx.i = i;
        const html = renderBlock(b, ctx);
        if (html) items.push({ key: `b${i}`, type: b.type, box: b.box, html });
      });
      app.innerHTML = Free.render(items) + footer(site);
      afterRender();
      return Free.mount(page);
    }

    const blocks = (page.blocks || []).map((b, i) => { ctx.i = i; return renderBlock(b, ctx); }).join("");

    const hero = page.slug
      ? `<section class="hero hero--page">
           ${page.hidden ? "" : `<p class="hero__kicker">${esc(site.name)}</p>`}
           <h1 class="hero__title">${esc(page.title)}</h1>
           ${page.intro ? `<p class="hero__lede">${esc(page.intro)}</p>` : ""}
         </section>`
      : `<section class="hero">
           <h1 class="hero__name"><span>${esc(first)}</span><span>${esc(rest.join(" "))}</span></h1>
           <div class="hero__aside">
             <p class="hero__role">${esc(site.role)}</p>
             ${page.intro ? `<p class="hero__lede">${esc(page.intro)}</p>` : ""}
             <p class="hero__scroll">Slinkite žemyn ${ICONS.arrowDown}</p>
           </div>
         </section>`;

    app.innerHTML = `${hero}${blocks}${footer(site)}`;
    afterRender();
  }

  function footer(site) {
    const links = (site.links || []).filter((l) => l.label && l.url);
    return `
      <footer class="foot reveal" id="kontaktai">
        <p class="foot__label">Susisiekite</p>
        <a class="foot__mail" href="mailto:${esc(site.email)}">${esc(site.email)}</a>
        ${links.length ? `<ul class="foot__big">${links.map((l) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}<span>${ICONS.arrowUpRight}</span></a></li>`).join("")}</ul>` : ""}
        <div class="foot__row"><span>© ${new Date().getFullYear()} ${esc(site.name)}</span></div>
      </footer>`;
  }

  let io, sio;
  function afterRender() {
    Stacks.bind(app);
    Tale.bind(app, currentPage());
    sio && sio.disconnect();
    sio = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        nav.querySelectorAll("[data-section]").forEach((a) => a.classList.toggle("is-current", a.dataset.section === e.target.id));
      });
    }, { rootMargin: "-40% 0px -55% 0px" });
    nav.querySelectorAll("[data-section]").forEach((a) => {
      const el = document.getElementById(a.dataset.section);
      if (el) sio.observe(el);
    });
    io && io.disconnect();
    io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -10% 0px" });
    app.querySelectorAll(".reveal").forEach((el) => io.observe(el));
  }

  function go(href) {
    if (href === location.pathname) {
      if (document.getElementById("journey")) Journey.goTo(0);
      return;
    }
    history.pushState(null, "", href);
    renderPage();
    window.scrollTo(0, 0);
  }

  document.addEventListener("click", (e) => {
    const tl = e.target.closest("[data-tl-toggle]");
    if (tl) {
      const list = tl.previousElementSibling;
      const open = list.classList.toggle("is-collapsed") === false;
      tl.innerHTML = open ? `Suskleisti ${ICONS.arrowUp}` : `Rodyti visus (${tl.dataset.count}) ${ICONS.arrowDown}`;
      if (!open) tl.closest(".block").scrollIntoView({ behavior: "smooth", block: "start" });
      Free.layout();
      return;
    }
    const sec = e.target.closest("a[data-section]");
    if (sec) {
      e.preventDefault();
      document.getElementById(sec.dataset.section)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    const a = e.target.closest("a[data-link]");
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    go(a.getAttribute("href"));
  });
  window.addEventListener("popstate", () => { if (!Journey.back()) renderPage(); });

  let renderTimer;
  Store.on((kind) => {
    if (kind === "saved") return;
    applyDesign();
    if (kind !== "design" && kind !== "layout") {
      clearTimeout(renderTimer);
      renderTimer = setTimeout(() => {
        if (Stacks.isOpen() || Journey.isOpen()) return;
        const y = window.scrollY;
        renderPage();
        window.scrollTo(0, y);
        Journey.settle(); // stay where the editor was, no flight from the start
      }, 200);
    }
  });

  // ---------- always the newest version ----------
  // Each push to GitHub stamps its own number into ?v=… (see deploy.yml). When a visitor
  // arrives, or comes back to a tab left open, a newer number reloads the page once.
  const VERSION = new URL(document.querySelector('script[src*="/js/app.js"]').src).searchParams.get("v") || "dev";
  async function renew() {
    if (VERSION === "dev" || document.hidden || document.documentElement.classList.contains("has-admin") || Journey.isOpen() || Stacks.isOpen() || Tale.playing()) return;
    try {
      const r = await fetch(`/version.txt?t=${Date.now()}`, { cache: "no-store" });
      const newest = r.ok ? (await r.text()).trim() : "";
      if (!/^[0-9a-f]{8}$/.test(newest) || newest === VERSION || sessionStorage.getItem("rv-renewed") === newest) return;
      sessionStorage.setItem("rv-renewed", newest); // once per version, never a reload loop
      location.reload();
    } catch (e) {}
  }
  renew();
  document.addEventListener("visibilitychange", renew);
  window.addEventListener("pageshow", (e) => { if (e.persisted) renew(); });

  // The editor (admin.js + admin.css, ~40 KB) is only downloaded when someone opens /admin
  let adminLoading = null;
  function loadAdmin() {
    if (window.Admin) return Promise.resolve(Admin.open());
    adminLoading = adminLoading || new Promise((resolve, reject) => {
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = `/css/admin.css?v=${VERSION}`;
      document.head.appendChild(css);
      const js = document.createElement("script");
      js.src = `/js/admin.js?v=${VERSION}`;
      js.onload = resolve;
      js.onerror = reject;
      document.body.appendChild(js);
    });
    return adminLoading.then(() => Admin.open());
  }
  const flag = document.getElementById("draft-flag");
  flag.hidden = !Store.hasDraft();
  flag.addEventListener("click", (e) => { e.preventDefault(); loadAdmin(); });

  window.App = { go, render: renderPage, slug: slugFromPath, loadAdmin, videoEmbed, paras };

  document.addEventListener("DOMContentLoaded", () => {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    Galaxy.start();
    renderPage();
    Intro.run();
  });
})();
