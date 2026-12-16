/* Content store: published content.js + an optional local draft (this browser only). */
(function () {
  const KEY = "rv-draft-v1", BASE = "rv-draft-base", OLD = "rv-draft-old", KEPT = "rv-drafts-kept";
  // every setting of the galaxy look, with its starting value
  const DEFAULTS = {
    look: "galaxy", pace: 1, cardSize: 1, parallax: 1,
    serpentSize: 1, serpentCoil: 1, serpentSpeed: 1, planets: 1, stars: 1,
    background: "galaxy", serpent: true,
    vortexParticles: 1800, vortexSpin: 0.21, vortexInflow: 0.75, vortexArms: 3, vortexTwist: 1.4,
    vortexSize: 1.1, vortexTrail: 0.19, vortexGlow: 0.93, vortexX: 0.44, vortexY: 0.32, vortexRadius: 0.74,
    textScale: 1, gridColumns: 4, stackRotation: 3, stackSpread: 0,
    colorBlack: "#07070b", colorCobalt: "#1a3cf0", colorCoral: "#ff6450", colorYellow: "#ffd21f", colorMint: "#8ff0cb"
  };
  const INTRO = "Žaltys bunda"; // loading screen text until another is written in /admin → site
  const withIntro = (d) => { d.site = Object.assign({ intro: INTRO }, d.site); return d; };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  // the same content written in any key order gives the same text
  const canon = (o) => JSON.stringify(o, (k, v) => (v && typeof v === "object" && !Array.isArray(v)
    ? Object.keys(v).sort().reduce((r, key) => ((r[key] = v[key]), r), {}) : v));
  const same = (a, b) => {
    const norm = (d) => Object.assign({}, withIntro(d), { design: Object.assign({}, DEFAULTS, d && d.design) });
    try { return canon(norm(migrate(clone(a)))) === canon(norm(migrate(clone(b)))); } catch (e) { return false; }
  };
  const listeners = new Set();

  // Content saved before the galaxy redesign: keep every text and photo, change only the look
  function migrate(d) {
    if (!d || (d.design && d.design.look === "galaxy")) return d;
    const { gridColumns, stackRotation, stackSpread } = d.design || {};
    d.design = Object.assign({}, DEFAULTS, gridColumns ? { gridColumns, stackRotation, stackSpread } : {});
    const home = (d.pages || []).find((p) => !p.slug);
    if (home) home.layout = "journey";
    return d;
  }

  // A draft belongs to the published content it was started from. Once something newer is
  // published, the draft is put aside (the two latest are kept, Admin → Publish can bring
  // one back) and the newest site shows.
  const stamp = (() => {
    const s = JSON.stringify(window.SITE_DEFAULTS);
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
    return h.toString(36) + s.length;
  })();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw && localStorage.getItem(BASE) !== stamp) {
      if (!same(JSON.parse(raw), window.SITE_DEFAULTS)) { // a draft that was published needs no keeping
        const kept = JSON.parse(localStorage.getItem(KEPT) || "[]");
        localStorage.setItem(KEPT, JSON.stringify([{ at: Date.now(), data: raw }].concat(kept).slice(0, 2)));
      }
      localStorage.removeItem(KEY);
    }
    localStorage.removeItem(OLD); // the single kept draft of earlier versions
  } catch (e) {}

  const published = migrate(clone(window.SITE_DEFAULTS));
  published.design = Object.assign({}, DEFAULTS, published.design);
  withIntro(published);

  function readDraft() {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? migrate(JSON.parse(raw)) : null;
    } catch (e) {
      return null;
    }
  }

  // Draft wins, but fill in any design keys added since the draft was saved.
  const draft = readDraft();
  let data = withIntro(draft ? draft : clone(published));
  data.design = Object.assign({}, published.design, data.design || {});

  let saveTimer = null;

  window.Store = {
    get data() { return data; },
    publishedDesign: () => clone(published.design),
    hasDraft() { return readDraft() !== null; },

    // kind: "design" (no re-render needed) or "content"
    change(kind) {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        try {
          localStorage.setItem(KEY, JSON.stringify(data));
          localStorage.setItem(BASE, stamp);
        } catch (e) {}
        listeners.forEach((fn) => fn("saved"));
      }, 250);
      listeners.forEach((fn) => fn(kind));
    },

    replace(next) {
      data = withIntro(migrate(next));
      data.design = Object.assign({}, published.design, data.design || {});
      this.change("all");
    },

    saveNow() {
      clearTimeout(saveTimer);
      try {
        localStorage.setItem(KEY, JSON.stringify(data));
        localStorage.setItem(BASE, stamp);
      } catch (e) { return false; }
      listeners.forEach((fn) => fn("saved"));
      return true;
    },

    // up to two drafts put aside when newer content was published, newest first
    keptDrafts() {
      try { return JSON.parse(localStorage.getItem(KEPT) || "[]"); } catch (e) { return []; }
    },
    restoreKept(i) {
      const list = this.keptDrafts(), one = list.splice(i, 1)[0];
      if (!one) return;
      try { localStorage.setItem(KEPT, JSON.stringify(list)); } catch (e) {}
      this.replace(JSON.parse(one.data));
    },

    // is this (e.g. the content.js now on GitHub) what the site started with, or what is being edited?
    isPublished: (d) => same(d, window.SITE_DEFAULTS),
    isEditing: (d) => same(d, data),

    discardDraft() {
      clearTimeout(saveTimer);
      try { localStorage.removeItem(KEY); } catch (e) {}
      data = clone(published);
      listeners.forEach((fn) => fn("all"));
      listeners.forEach((fn) => fn("saved"));
    },

    exportJS() {
      return (
        "/* Published site content — generated by /admin. Replace this file to publish. */\n" +
        "window.SITE_DEFAULTS = " + JSON.stringify(data, null, 2) + ";\n"
      );
    },

    on(fn) { listeners.add(fn); }
  };
})();
