/* Admin panel — open at /admin.
   Edits are saved as a draft in this browser only (Save draft). Publish writes them to
   js/content.js on GitHub; the deploy then updates the live site within about a minute. */
(function () {
  const panel = document.getElementById("admin");
  const flag = document.getElementById("draft-flag");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const D = () => Store.data;

  const SLIDERS = [
    ["Journey", [
      ["pace", "Scrolling per project", 0.6, 2, 0.05],
      ["cardSize", "Photo size", 0.7, 1.3, 0.01],
      ["parallax", "Mouse parallax", 0, 2, 0.05]
    ]],
    ["Serpent", [
      ["serpentSize", "Thickness", 0.4, 2, 0.05],
      ["serpentCoil", "Coils", 0.3, 2, 0.05],
      ["serpentSpeed", "Idle speed", 0, 2.5, 0.05]
    ]],
    ["Galaxy", [
      ["planets", "Planets", 0, 1.5, 0.05],
      ["stars", "Stars", 0, 1.2, 0.05]
    ]],
    ["Particle vortex", [
      ["vortexParticles", "Particles", 300, 4000, 100],
      ["vortexSpin", "Spin", 0, 1, 0.01],
      ["vortexInflow", "Pull to the centre", 0, 2, 0.05],
      ["vortexArms", "Arms", 1, 8, 1],
      ["vortexTwist", "Twist", 0, 4, 0.05],
      ["vortexSize", "Particle size", 0.3, 3, 0.05],
      ["vortexTrail", "Trails", 0, 0.9, 0.01],
      ["vortexGlow", "Centre glow", 0, 1.5, 0.01],
      ["vortexRadius", "Size", 0.3, 1.5, 0.01],
      ["vortexX", "Centre across", 0, 1, 0.01],
      ["vortexY", "Centre down", 0, 1, 0.01]
    ]],
    ["Type & stacks", [
      ["textScale", "Text scale", 0.8, 1.3, 0.01],
      ["gridColumns", "Grid columns", 2, 6, 1],
      ["stackRotation", "Stack rotation", 0, 20, 0.5],
      ["stackSpread", "Stack spread", 0, 40, 1]
    ]]
  ];

  const COLORS = [
    ["colorBlack", "Black"],
    ["colorCobalt", "Cobalt"],
    ["colorCoral", "Coral"],
    ["colorYellow", "Yellow"],
    ["colorMint", "Mint"]
  ];
  const WORLDS = ["black", "cobalt", "coral", "yellow", "mint"];

  // Publish = write js/content.js to this GitHub repository. It needs a GitHub key
  // (fine-grained token: this repository only, Contents: read and write), pasted once
  // in the Publish tab. The key stays in that browser and is sent to GitHub only.
  const REPO = "Emavu/Kitas", BRANCH = "main", FILE = "js/content.js";
  const GH_KEY = "rv-github-key";
  const ghKey = () => { try { return localStorage.getItem(GH_KEY) || ""; } catch (e) { return ""; } };

  // Login gate. Only a SHA-256 hash of "username:password" is stored here.
  // This keeps casual visitors out of the editor; the live site itself can only be
  // changed by whoever can upload js/content.js to GitHub.
  const LOGIN_HASH = "fd4e39942097282713c9b32cf782e7d06b0dfd1d91b90b9e37913afcd3c77b7c";
  const AUTH_KEY = "rv-admin-auth";
  const authed = () => { try { return sessionStorage.getItem(AUTH_KEY) === LOGIN_HASH; } catch (e) { return false; } };

  // Small SHA-256 (works on plain http too, where crypto.subtle is unavailable)
  function sha256(str) {
    const K = [], H = [];
    let n = 2, c = 0;
    const frac = (x) => ((x - Math.floor(x)) * 4294967296) | 0;
    while (c < 64) {
      let prime = true;
      for (let i = 2; i * i <= n; i++) if (n % i === 0) { prime = false; break; }
      if (prime) { if (c < 8) H[c] = frac(Math.pow(n, 1 / 2)); K[c++] = frac(Math.pow(n, 1 / 3)); }
      n++;
    }
    const bytes = Array.from(new TextEncoder().encode(str));
    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (let i = 7; i >= 0; i--) bytes.push(i > 3 ? 0 : (bitLen >>> (i * 8)) & 255);
    const rotr = (x, r) => (x >>> r) | (x << (32 - r));
    for (let o = 0; o < bytes.length; o += 64) {
      const w = [];
      for (let i = 0; i < 16; i++) w[i] = (bytes[o + i * 4] << 24) | (bytes[o + i * 4 + 1] << 16) | (bytes[o + i * 4 + 2] << 8) | bytes[o + i * 4 + 3];
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let [a, b, cc, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
        const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & cc) ^ (b & cc))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = cc; cc = b; b = a; a = (t1 + t2) | 0;
      }
      [a, b, cc, d, e, f, g, h].forEach((v, i) => { H[i] = (H[i] + v) | 0; });
    }
    return H.map((v) => (v >>> 0).toString(16).padStart(8, "0")).join("");
  }

  function renderLogin(error) {
    panel.innerHTML = `
      <div class="adm__top">
        <strong class="adm__brand">Redaktorius</strong>
        <span class="adm__status">Locked</span>
        <button class="adm__x" data-act="close" type="button" aria-label="Close">${ICONS.close}</button>
      </div>
      <form class="adm__body adm__login" data-login autocomplete="on">
        <fieldset class="adm__group"><legend>Prisijungti</legend>
          <label class="adm__field"><span>Vartotojo vardas</span><input type="text" name="user" autocomplete="username" required></label>
          <label class="adm__field"><span>Slaptažodis</span><input type="password" name="pass" autocomplete="current-password" required></label>
          ${error ? `<p class="adm__warn">${error}</p>` : ""}
          <button type="submit" class="adm__btn">Prisijungti</button>
        </fieldset>
      </form>`;
    panel.querySelector("input[name=user]").focus();
  }

  panel.addEventListener("submit", (e) => {
    if (!e.target.matches("[data-login]")) return;
    e.preventDefault();
    const f = new FormData(e.target);
    if (sha256(`${f.get("user").trim()}:${f.get("pass")}`) === LOGIN_HASH) {
      try { sessionStorage.setItem(AUTH_KEY, LOGIN_HASH); } catch (err) {}
      open();
    } else {
      renderLogin("Neteisingas vartotojo vardas arba slaptažodis.");
    }
  });

  let tab = "design";
  let pageIdx = 0;

  // --- path helpers: "pages.0.blocks.1.heading" ---
  function getPath(path) { return path.split(".").reduce((o, k) => o?.[k], D()); }
  function setPath(path, value) {
    const keys = path.split(".");
    const last = keys.pop();
    keys.reduce((o, k) => o[k], D())[last] = value;
  }

  function slugify(s) {
    const map = { ą: "a", č: "c", ę: "e", ė: "e", į: "i", š: "s", ų: "u", ū: "u", ž: "z" };
    return s.toLowerCase().replace(/[ąčęėįšųūž]/g, (c) => map[c]).replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
  }

  function pageUrl(p) { return `${location.origin}/${p.slug}`; }

  // ---------- render ----------
  function render() {
    panel.innerHTML = `
      <div class="adm__top">
        <strong class="adm__brand">Redaktorius</strong>
        <span class="adm__status" id="adm-status">${Store.hasDraft() ? "Draft saved" : "Published"}</span>
        <button class="adm__logout" data-act="logout" type="button">Atsijungti</button>
        <button class="adm__x" data-act="close" type="button" aria-label="Close">${ICONS.close}</button>
      </div>
      <div class="adm__actions">
        <button type="button" class="adm__btn adm__btn--ghost" data-act="save">Save draft</button>
        <button type="button" class="adm__btn" data-act="publish">Publish</button>
      </div>
      <p class="adm__msg" id="adm-msg" role="status"${msg ? "" : " hidden"}>${esc(msg)}</p>
      <div class="adm__tabs">
        ${["design", "pages", "site", "publish"].map((t) => `<button type="button" data-tab="${t}" class="${t === tab ? "is-on" : ""}">${t}</button>`).join("")}
      </div>
      <div class="adm__body">${({ design: designTab, pages: pagesTab, site: siteTab, publish: publishTab })[tab]()}</div>`;
  }

  function designTab() {
    const d = D().design;
    const bgRow = `<fieldset class="adm__group"><legend>Background</legend>
        <label class="adm__field"><span>Animation</span><select data-design-pick="background">
          <option value="galaxy" ${d.background !== "vortex" ? "selected" : ""}>Galaxy</option>
          <option value="vortex" ${d.background === "vortex" ? "selected" : ""}>Particle vortex</option>
        </select></label>
        <label class="adm__check"><input type="checkbox" data-design-flag="serpent" ${d.serpent !== false ? "checked" : ""}> Serpent</label>
      </fieldset>`;
    const only = d.background === "vortex" ? "Galaxy" : "Particle vortex";
    return bgRow + SLIDERS.filter(([group]) => group !== only).map(([group, rows]) => `
      <fieldset class="adm__group"><legend>${group}</legend>
        ${rows.map(([key, label, min, max, step]) => `
          <label class="adm__slider">
            <span>${label}</span><output id="out-${key}">${d[key]}</output>
            <input type="range" min="${min}" max="${max}" step="${step}" value="${d[key]}" data-design="${key}">
          </label>`).join("")}
      </fieldset>`).join("") +
      `<fieldset class="adm__group"><legend>Colours</legend>
        <div class="adm__colors">${COLORS.map(([key, label]) => `
          <label class="adm__color"><input type="color" value="${esc(d[key] || "#000000")}" data-color="${key}"><span>${label}</span></label>`).join("")}
        </div>
      </fieldset>
      <button type="button" class="adm__btn adm__btn--ghost" data-act="reset-design">Reset design to published</button>`;
  }

  function field(label, path, opts = {}) {
    const v = getPath(path) ?? "";
    const input = opts.area
      ? `<textarea data-bind="${path}" rows="${opts.rows || 4}" ${opts.lines ? 'data-lines="1"' : ""}>${esc(opts.lines ? (v || []).join("\n") : v)}</textarea>`
      : `<input type="text" data-bind="${path}" value="${esc(v)}" ${opts.slug ? 'data-slug="1"' : ""}>`;
    return `<label class="adm__field"><span>${label}</span>${input}</label>`;
  }

  // colour world of a chapter or page
  function worldSelect(label, path, value, auto) {
    return `<label class="adm__field"><span>${label}</span><select data-bind="${path}">
      ${(auto ? ["auto"] : []).concat(WORLDS).map((w) => `<option value="${w}" ${w === value ? "selected" : ""}>${w}</option>`).join("")}</select></label>`;
  }

  // a work of the journey can show the audio and donation box kept on another page
  function taleSelect(gp, g) {
    const value = g.page || "";
    const from = D().pages.filter((o) => o.slug && (o.blocks || []).some((b) => b.type === "audio" || b.type === "donate"));
    if (!from.length && !value) return "";
    return `<label class="adm__field"><span>Audio and donation box from page</span><select data-bind="${gp}.page" data-tale>
      <option value="">none</option>${from.map((o) => `<option value="${esc(o.slug)}" ${o.slug === value ? "selected" : ""}>${esc(o.title)}</option>`).join("")}</select></label>
      ${value ? `<div class="adm__row">${spot("Audio", `${gp}.audioAt`, g.audioAt)}${spot("Donation box", `${gp}.donateAt`, g.donateAt)}</div>` : ""}`;
  }
  function spot(label, path, value) {
    return `<label class="adm__field"><span>${label}</span><select data-bind="${path}">
      ${[["top", "At the top"], ["end", "At the end"], ["off", "Hidden"]].map(([v, t]) => `<option value="${v}" ${v === (value || "top") ? "selected" : ""}>${t}</option>`).join("")}</select></label>`;
  }

  function range(label, path, value, min, max, step) {
    return `<label class="adm__slider"><span>${label}</span><output>${value}</output>
      <input type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-bind="${path}" data-num="1"></label>`;
  }

  function pagesTab() {
    const pages = D().pages;
    pageIdx = Math.min(pageIdx, pages.length - 1);
    const p = pages[pageIdx];
    p.bg = p.bg || {};
    const base = `pages.${pageIdx}`;
    const dup = pages.some((o, i) => i !== pageIdx && o.slug === p.slug);

    const blocks = (p.blocks || []).map((b, bi) => {
      const bp = `${base}.blocks.${bi}`;
      if (b.type === "panel") {
        return `<div class="adm__block">
          <div class="adm__blockhead"><span>${String(bi + 1).padStart(2, "0")} · glass panel</span>
            <span class="adm__mini"><button type="button" data-act="b-del" data-i="${bi}">Delete</button></span></div>
          ${p.layout === "free" ? "" : `<p class="adm__warn">Panels only show in Free layout.</p>`}
          <label class="adm__color"><input type="color" data-bind="${bp}.color" value="${esc(b.color || "#000000")}"><span>Colour</span></label>
          ${range("Opacity", `${bp}.opacity`, b.opacity ?? 0.4, 0, 1, 0.01)}
          ${range("Blur (px)", `${bp}.blur`, b.blur ?? 16, 0, 60, 1)}
        </div>`;
      }
      let body = b.type === "donate" ? "" : field(p.layout === "journey" ? "Heading — starts a new chapter of the journey" : "Heading", `${bp}.heading`);
      if (p.layout === "journey" && b.heading) body += worldSelect("Chapter colour", `${bp}.world`, b.world || "auto", true);
      if (b.type === "timeline") {
        const line = (e) => [e.year, e.title].concat(e.detail ? e.detail.split("\n") : []).join(" | ");
        const txt = (b.entries || []).map((e) => e.group ? `# ${e.group}`
          : [line(e)].concat((e.items || []).map((s) => `- ${line(s)}`)).join("\n")).join("\n");
        body += `<label class="adm__field"><span>One entry per line: <b>Year | Title | Details</b> (each extra “|” = new detail line).
          A line starting with <b>-</b> belongs to the entry above it.
          A line starting with <b>#</b> is a sub-heading. (${(b.entries || []).filter((e) => !e.group).length} entries)</span>
          <textarea rows="12" class="adm__mono" data-timeline="${bp}">${esc(txt)}</textarea></label>`;
      }
      if (b.type === "text") body += field("Text (blank line = new paragraph)", `${bp}.body`, { area: true, rows: 6 });
      if (b.type === "video") body += field("YouTube / Vimeo link", `${bp}.url`) + (p.layout === "journey" ? field("Title", `${bp}.title`) + field("Text under the video (optional). Short lines become a moving poem, “role - name” lines become credits, a blank line starts a new part", `${bp}.text`, { area: true, rows: 10 }) : "");
      if (b.type === "audio") {
        body += field("Cover image URL (optional)", `${bp}.cover`) + field("Line under the title (optional)", `${bp}.by`)
          + `<label class="adm__field"><span>Recordings, one per line: <b>Title | MP3 link</b> (${(b.tracks || []).length}). Visitors see this block once there is at least one.</span>
          <textarea rows="6" class="adm__mono" data-tracks="${bp}">${esc((b.tracks || []).map((t) => `${t.title} | ${t.url}`).join("\n"))}</textarea></label>`;
      }
      if (b.type === "donate") {
        body += field("Question", `${bp}.title`) + field("Button", `${bp}.button`)
          + field("Payment link. <b>{suma}</b> in it becomes the amount. Visitors see this block once the link is here.", `${bp}.url`);
      }
      if (["audio", "donate"].includes(b.type) && p.layout === "journey") body += `<p class="adm__warn">Only shows in Flow and Free layouts.</p>`;
      if (b.type === "stacks") {
        body += (b.groups || []).map((g, gi) => {
          const gp = `${bp}.groups.${gi}`;
          return `<div class="adm__sub">
            <div class="adm__row">${field("Group title", `${gp}.title`)}${field("Year / place", `${gp}.year`)}</div>
            ${field("Description — shown above the photos when the stack is opened (optional)", `${gp}.text`, { area: true, rows: 5 })}
            ${p.layout === "journey" ? taleSelect(gp, g) : ""}
            ${field(`Images — one URL per line (${(g.images || []).length})`, `${gp}.images`, { area: true, rows: 4, lines: true })}
            <div class="adm__mini">
              <button type="button" data-act="ph" data-path="${gp}">+ 4 placeholders</button>
              ${gi > 0 ? `<button type="button" data-act="g-up" data-path="${bp}" data-i="${gi}" aria-label="Move up">${ICONS.arrowUp}</button>` : ""}
              <button type="button" data-act="g-del" data-path="${bp}" data-i="${gi}">Delete group</button>
            </div>
          </div>`;
        }).join("");
        body += `<button type="button" class="adm__btn adm__btn--ghost" data-act="g-add" data-path="${bp}">+ Image group</button>`;
      }
      return `<div class="adm__block">
        <div class="adm__blockhead">
          <span>${String(bi + 1).padStart(2, "0")} · ${b.type}</span>
          <span class="adm__mini">
            ${bi > 0 ? `<button type="button" data-act="b-up" data-i="${bi}" aria-label="Move up">${ICONS.arrowUp}</button>` : ""}
            ${bi < p.blocks.length - 1 ? `<button type="button" data-act="b-down" data-i="${bi}" aria-label="Move down">${ICONS.arrowDown}</button>` : ""}
            <button type="button" data-act="b-del" data-i="${bi}">Delete</button>
          </span>
        </div>${body}</div>`;
    }).join("");

    return `
      <div class="adm__pagelist">
        ${pages.map((o, i) => `<button type="button" data-page="${i}" class="${i === pageIdx ? "is-on" : ""}">${esc(o.title || "(untitled)")}${o.hidden ? " " + ICONS.hidden : ""}</button>`).join("")}
        <button type="button" data-act="p-add">+ New page</button>
      </div>

      <fieldset class="adm__group"><legend>Page</legend>
        ${field("Title", `${base}.title`)}
        ${p.slug === "" && pageIdx === 0
          ? `<p class="adm__note">This is the home page (<code>/</code>).</p>`
          : field("Link slug", `${base}.slug`, { slug: true })}
        ${dup ? `<p class="adm__warn">Another page already uses this slug.</p>` : ""}
        <div class="adm__link"><code id="adm-url">${esc(pageUrl(p))}</code>
          <button type="button" data-act="copy-url">Copy</button>
          <a href="/${esc(p.slug)}" data-link>Open</a></div>
        <label class="adm__check"><input type="checkbox" data-hidden ${p.hidden ? "checked" : ""}>
          <span><b>Only via link</b> — hide from the menu</span></label>
        ${p.hidden ? `<label class="adm__check"><input type="checkbox" data-searchable ${p.searchable ? "checked" : ""}>
          <span><b>Findable on Google and AI</b> — otherwise only people with the link see it</span></label>` : ""}
        ${field("Intro", `${base}.intro`, { area: true, rows: 3 })}
      </fieldset>

      <fieldset class="adm__group"><legend>Layout</legend>
        <label class="adm__field"><span>Arrangement</span>
          <select data-layout>
            <option value="journey" ${p.layout === "journey" ? "selected" : ""}>Journey — fly through the galaxy</option>
            <option value="flow" ${!["free", "journey"].includes(p.layout) ? "selected" : ""}>Flow — blocks one under another</option>
            <option value="free" ${p.layout === "free" ? "selected" : ""}>Free — drag blocks anywhere (like Figma)</option>
          </select></label>
        ${p.layout === "free" ? `<p class="adm__note">On the page: <b>drag</b> a block to move it, drag the
          <b>yellow corner</b> to resize, <b>the arrows</b> on its label changes what's in front. Arrow keys nudge the
          selected block (Shift = bigger steps). On phones blocks stack top-to-bottom.</p>` : ""}
      </fieldset>

      <fieldset class="adm__group"><legend>Page background</legend>
        ${p.layout === "journey" ? `<p class="adm__note">On a journey each chapter has its own colour: see Blocks below.</p>` : worldSelect("Colour", `${base}.bg.world`, p.bg.world || "black")}
        ${field("Background image URL (optional)", `${base}.bg.image`)}
        ${range("Image visibility", `${base}.bg.imageOpacity`, p.bg.imageOpacity ?? 0.5, 0, 1, 0.01)}
      </fieldset>

      <fieldset class="adm__group"><legend>Blocks</legend>
        ${blocks || `<p class="adm__note">No blocks yet.</p>`}
        <div class="adm__mini adm__mini--add">
          <button type="button" data-act="b-add" data-type="stacks">+ Photo stacks</button>
          <button type="button" data-act="b-add" data-type="text">+ Text</button>
          <button type="button" data-act="b-add" data-type="timeline">+ Timeline (CV)</button>
          <button type="button" data-act="b-add" data-type="video">+ Video</button>
          ${p.layout === "journey" ? "" : `<button type="button" data-act="b-add" data-type="audio">+ Audio</button>
          <button type="button" data-act="b-add" data-type="donate">+ Donation box</button>`}
          <button type="button" data-act="b-add" data-type="panel">+ Glass panel</button>
        </div>
      </fieldset>
      ${pageIdx > 0 ? `<button type="button" class="adm__btn adm__btn--danger" data-act="p-del">Delete this page</button>` : ""}`;
  }

  function siteTab() {
    return `<fieldset class="adm__group"><legend>Site</legend>
      ${field("Name", "site.name")}
      ${field("Role line", "site.role")}
      ${field("Intro", "site.intro")}
      ${field("Email", "site.email")}
    </fieldset>
    <fieldset class="adm__group"><legend>Search engines and AI</legend>
      <p class="adm__note">Google, ChatGPT and other AI answers use these. Leave empty to have them written from the site's own texts.</p>
      ${field("Short description of you (150–160 characters)", "site.description", { area: true, rows: 3 })}
      ${field("Photo of you (image link) — shown next to your name", "site.photo")}
    </fieldset>
    <fieldset class="adm__group"><legend>Links at the bottom</legend>
      ${(D().site.links || []).map((l, i) => `<div class="adm__sub">
        <div class="adm__row">${field("Label", `site.links.${i}.label`)}${field("URL", `site.links.${i}.url`)}</div>
        <div class="adm__mini">
          ${i > 0 ? `<button type="button" data-act="l-up" data-i="${i}" aria-label="Move up">${ICONS.arrowUp}</button>` : ""}
          <button type="button" data-act="l-del" data-i="${i}">Delete link</button>
        </div></div>`).join("") || `<p class="adm__note">No links yet.</p>`}
      <button type="button" class="adm__btn adm__btn--ghost" data-act="l-add">+ Add link</button>
    </fieldset>`;
  }

  function publishTab() {
    return `<fieldset class="adm__group"><legend>Publish</legend>
      ${ghKey() ? `<button type="button" class="adm__btn adm__btn--ghost" data-act="gh-forget">Remove GitHub key</button>`
      : `<label class="adm__field"><span>GitHub key</span><input type="password" id="adm-gh" autocomplete="off" spellcheck="false" placeholder="github_pat_…"></label>
        <button type="button" class="adm__btn adm__btn--ghost" data-act="gh-save">Keep key in this browser</button>`}
      ${Store.keptDrafts().map((k, i) => `<button type="button" class="adm__btn adm__btn--ghost" data-act="restore" data-i="${i}">Bring back draft of ${new Date(k.at).toLocaleString("lt-LT", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })}</button>`).join("")}
    </fieldset>
    <details class="adm__group adm__more"><summary>Backup</summary>
      <button type="button" class="adm__btn adm__btn--ghost" data-act="download">Download content.js</button>
      <label class="adm__btn adm__btn--ghost adm__file">Import JSON / content.js<input type="file" accept=".json,.js" data-import></label>
      <button type="button" class="adm__btn adm__btn--danger" data-act="discard">Discard draft</button>
    </details>`;
  }

  // ---------- save / publish ----------
  let msg = "", force = 0;
  function say(text, bad) {
    msg = text;
    const el = panel.querySelector("#adm-msg");
    if (!el) return;
    el.textContent = text;
    el.hidden = !text;
    el.classList.toggle("is-bad", !!bad);
  }
  const toB64 = (s) => {
    const bytes = new TextEncoder().encode(s);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  };
  const fromB64 = (b) => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
  const readJS = (txt) => JSON.parse(txt.slice(txt.indexOf("{"), txt.lastIndexOf("}") + 1));

  async function publish(btn) {
    const key = ghKey();
    if (!key) {
      tab = "publish";
      render();
      return say("Add the GitHub key first.", true);
    }
    const api = `https://api.github.com/repos/${REPO}/contents/${FILE}`;
    const head = { Authorization: `Bearer ${key}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
    btn.disabled = true;
    say("Publishing…");
    try {
      const r = await fetch(`${api}?ref=${BRANCH}&t=${Date.now()}`, { headers: head, cache: "no-store" });
      if (r.status === 401) throw new Error("GitHub did not accept the key (wrong or expired). Remove it in the Publish tab and add a new one.");
      if (!r.ok) throw new Error(`GitHub answered ${r.status}. Try again in a minute.`);
      const now = await r.json();
      let live = null;
      try { live = readJS(fromB64(now.content)); } catch (e) {}
      // someone published other content after this editor was opened: ask before replacing it
      if (live && !Store.isPublished(live) && !Store.isEditing(live) && Date.now() > force) {
        force = Date.now() + 15000;
        return say("The site has newer content than this editor started from. Press Publish again within 15 s to replace it with yours.", true);
      }
      const put = await fetch(api, {
        method: "PUT", headers: head,
        body: JSON.stringify({ message: "Content published from the editor", content: toB64(Store.exportJS()), sha: now.sha, branch: BRANCH })
      });
      if (put.status === 403 || put.status === 404) throw new Error("This GitHub key may not change the site. It needs access to the repository with Contents: Read and write.");
      if (put.status === 409) throw new Error("The site changed at this very moment. Press Publish again.");
      if (!put.ok) throw new Error(`GitHub answered ${put.status}. Nothing was published.`);
      force = 0;
      Store.saveNow();
      say("Published. Live in about a minute.");
      const s = panel.querySelector("#adm-status");
      if (s) s.textContent = "Published";
    } catch (err) {
      say(err instanceof TypeError ? "Could not reach GitHub. Check the internet connection." : err.message, true);
    } finally {
      btn.disabled = false;
    }
  }

  // ---------- events ----------
  panel.addEventListener("input", (e) => {
    const t = e.target;
    if (t.dataset.color) {
      D().design[t.dataset.color] = t.value;
      return Store.change("design");
    }
    if (t.dataset.design) {
      const key = t.dataset.design;
      D().design[key] = parseFloat(t.value);
      panel.querySelector(`#out-${key}`).textContent = t.value;
      return Store.change("design");
    }
    if (t.dataset.timeline) {
      const parse = (l) => {
        const [year = "", title = "", ...detail] = l.split(/\s*\|\s*/);
        return { year, title, detail: detail.join("\n") };
      };
      const entries = [];
      t.value.split("\n").map((l) => l.trim()).filter(Boolean).forEach((l) => {
        if (l.startsWith("#")) return entries.push({ group: l.replace(/^#+\s*/, "") });
        const last = entries[entries.length - 1];
        if (l.startsWith("-") && last && !last.group) return (last.items = last.items || []).push(parse(l.replace(/^-\s*/, "")));
        entries.push(parse(l));
      });
      getPath(t.dataset.timeline).entries = entries;
      return Store.change("content");
    }
    if (t.dataset.tracks) {
      getPath(t.dataset.tracks).tracks = t.value.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
        const at = l.lastIndexOf("|"); // a line with only a link is fine too
        return at < 0 ? { title: "", url: l } : { title: l.slice(0, at).trim(), url: l.slice(at + 1).trim() };
      });
      return Store.change("content");
    }
    if (t.dataset.bind) {
      let v = t.value;
      if (t.dataset.num) {
        v = parseFloat(v);
        const out = t.parentElement.querySelector("output");
        if (out) out.textContent = v;
      }
      if (t.dataset.lines) v = v.split("\n").map((s) => s.trim()).filter(Boolean);
      if (t.dataset.slug) {
        v = slugify(v);
        const url = panel.querySelector("#adm-url");
        if (url) url.textContent = `${location.origin}/${v}`;
      }
      const viewing = pages()[pageIdx] === current();
      setPath(t.dataset.bind, v);
      if (t.dataset.slug && viewing) history.replaceState(null, "", `/${v}`);
      // panel look & page background only need a repaint, not a rebuild
      const m = t.dataset.bind.match(/blocks\.(\d+)\.(opacity|blur|color)$/);
      const g = m && document.querySelector(`.free__item[data-key="b${m[1]}"] .glass`);
      if (g) {
        const b = pages()[pageIdx].blocks[+m[1]];
        const c = (b.color || "#000000").replace("#", "");
        const rgb = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) || 0).join(", ");
        g.style.setProperty("--glass", `rgba(${rgb}, ${b.opacity ?? 0.4})`);
        g.style.setProperty("--blur", `${b.blur ?? 16}px`);
        return Store.change("layout");
      }
      if (/\.bg\./.test(t.dataset.bind)) return Store.change("design");
      if (/^pages\.\d+\.title$/.test(t.dataset.bind)) {
        const btn = panel.querySelector(`[data-page="${pageIdx}"]`);
        if (btn) btn.innerHTML = esc(v || "(untitled)") + (pages()[pageIdx].hidden ? " " + ICONS.hidden : "");
      }
      return Store.change("content");
    }
  });

  panel.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.designPick) {
      D().design[t.dataset.designPick] = t.value;
      Store.change("design");
      return render();
    }
    if (t.dataset.designFlag) {
      D().design[t.dataset.designFlag] = t.checked;
      return Store.change("design");
    }
    if (t.dataset.layout !== undefined) {
      const p = pages()[pageIdx];
      p.layout = t.value;
      if (p.layout === "free") Free.ensureBoxes(p);
      Store.change("content");
      return render();
    }
    if (t.dataset.hidden !== undefined) {
      pages()[pageIdx].hidden = t.checked;
      if (!t.checked) delete pages()[pageIdx].searchable;
      Store.change("content");
    }
    if (t.dataset.searchable !== undefined) {
      pages()[pageIdx].searchable = t.checked;
      Store.change("content");
    }
    if (t.dataset.tale !== undefined) return render(); // the two place choices appear or go
    if (t.dataset.slug) t.value = getPath(t.dataset.bind);
    if (t.dataset.hidden !== undefined) render();
    if (t.dataset.import !== undefined && t.files[0]) importFile(t.files[0]);
  });

  const pages = () => D().pages;
  // blocks still without a recording or payment link are only drawn while the editor is open
  const showUnfinished = () => { if ((current()?.blocks || []).some((b) => b.type === "audio" || b.type === "donate")) App.render(); };
  const current = () => pages().find((p) => p.slug === App.slug());

  function blocksOf() { return pages()[pageIdx].blocks; }
  function move(arr, i, dir) {
    const j = i + dir;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }

  panel.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.tab) { tab = b.dataset.tab; return render(); }
    if (b.dataset.page) {
      pageIdx = +b.dataset.page;
      App.go(`/${pages()[pageIdx].slug}`);
      return render();
    }
    const act = b.dataset.act;
    const i = +b.dataset.i;
    const structural = {
      "p-add": () => {
        let n = 1;
        while (pages().some((p) => p.slug === `naujas-${n}`)) n++;
        pages().push({ slug: `naujas-${n}`, title: "Naujas puslapis", hidden: true, intro: "", blocks: [] });
        pageIdx = pages().length - 1;
        Store.change("content");
        App.go(`/naujas-${n}`);
      },
      "p-del": () => {
        pages().splice(pageIdx, 1);
        pageIdx = 0;
        App.go("/");
      },
      "b-add": () => {
        const type = b.dataset.type;
        const block = { type, heading: "" };
        if (type === "text") block.body = "";
        if (type === "timeline") block.entries = [{ year: String(new Date().getFullYear()), title: "Pavadinimas", detail: "Vieta" }];
        if (type === "video") block.url = "";
        if (type === "audio") Object.assign(block, { cover: "", by: "", tracks: [] });
        if (type === "donate") Object.assign(block, { title: "Patiko pasaka?", button: "Aukoti", url: "" });
        if (type === "panel") Object.assign(block, { color: "#000000", opacity: 0.4, blur: 16, box: { x: 30, y: 20, w: 40, h: 14, z: 1 } });
        else if (pages()[pageIdx].layout === "free") {
          const ys = blocksOf().map((o) => (o.box ? o.box.y + 30 : 0));
          block.box = { x: 4, y: Math.max(40, ...ys), w: 48, z: 2 };
        }
        if (type === "stacks") block.groups = [{ title: "Nauja grupė", year: String(new Date().getFullYear()), images: placeholders(6) }];
        blocksOf().push(block);
      },
      "l-add": () => { D().site.links = (D().site.links || []).concat([{ label: "Nauja nuoroda", url: "https://" }]); },
      "l-up": () => move(D().site.links, i, -1),
      "l-del": () => { D().site.links.splice(i, 1); },
      "b-up": () => move(blocksOf(), i, -1),
      "b-down": () => move(blocksOf(), i, 1),
      "b-del": () => { blocksOf().splice(i, 1); },
      "g-add": () => getPath(b.dataset.path).groups.push({ title: "Nauja grupė", year: "", images: placeholders(6) }),
      "g-up": () => move(getPath(b.dataset.path).groups, i, -1),
      "g-del": () => { getPath(b.dataset.path).groups.splice(i, 1); },
      "ph": () => { const g = getPath(b.dataset.path); g.images = (g.images || []).concat(placeholders(4)); },
      "reset-design": () => { Object.assign(D().design, Store.publishedDesign()); }
    };
    if (/-del$/.test(act) && !armed(b)) return;
    if (structural[act]) {
      structural[act]();
      Store.change(act === "reset-design" ? "design" : "content");
      return render();
    }
    if (act === "close") return close();
    if (act === "logout") {
      try { sessionStorage.removeItem(AUTH_KEY); } catch (err) {}
      return close();
    }
    if (act === "copy-url") return copy(panel.querySelector("#adm-url").textContent, b);
    if (act === "copy-json") return copy(JSON.stringify(D(), null, 2), b);
    if (act === "download") return download();
    if (act === "restore") { Store.restoreKept(i); pageIdx = 0; render(); return say("Draft brought back."); }
    if (act === "save") return say(Store.saveNow() ? "Draft saved in this browser. Visitors don't see it until you publish." : "This browser would not save the draft (private mode or full storage).", !Store.hasDraft());
    if (act === "publish") return publish(b);
    if (act === "gh-save") {
      const v = (panel.querySelector("#adm-gh").value || "").trim();
      if (!/^(github_pat_|ghp_)\w{20,}$/.test(v)) return say("That doesn't look like a GitHub key (it starts with github_pat_).", true);
      try { localStorage.setItem(GH_KEY, v); } catch (err) {}
      render();
      return say("Key saved.");
    }
    if (act === "gh-forget") {
      if (!armed(b)) return;
      try { localStorage.removeItem(GH_KEY); } catch (err) {}
      return render();
    }
    if (act === "discard") {
      if (armed(b)) { Store.discardDraft(); render(); }
    }
  });

  // First click arms a destructive button, a second click within 3 s confirms it
  function armed(btn) {
    if (btn.dataset.armed) return true;
    btn.dataset.armed = "1";
    const old = btn.textContent;
    btn.textContent = "Sure? Click again";
    btn.classList.add("is-armed");
    setTimeout(() => {
      if (!btn.isConnected) return;
      delete btn.dataset.armed;
      btn.textContent = old;
      btn.classList.remove("is-armed");
    }, 3000);
    return false;
  }

  function placeholders(n) {
    const seed = Math.random().toString(36).slice(2, 7);
    const sizes = [[800, 1000], [1000, 700], [800, 800], [700, 1000], [1200, 800]];
    return Array.from({ length: n }, (_, i) => `https://picsum.photos/seed/${seed}-${i}/${sizes[i % 5][0]}/${sizes[i % 5][1]}`);
  }

  function copy(text, btn) {
    navigator.clipboard.writeText(text).then(() => {
      const old = btn.textContent;
      btn.textContent = "Copied";
      setTimeout(() => (btn.textContent = old), 1200);
    });
  }

  function download() {
    const blob = new Blob([Store.exportJS()], { type: "text/javascript" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "content.js";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function importFile(file) {
    file.text().then((txt) => {
      try {
        const json = txt.trim().startsWith("{") ? txt : txt.slice(txt.indexOf("{"), txt.lastIndexOf("}") + 1);
        const data = JSON.parse(json);
        if (!data.pages || !data.site) throw new Error("missing pages/site");
        Store.replace(data);
        pageIdx = 0;
        render();
      } catch (err) {
        alert("Could not read that file: " + err.message);
      }
    });
  }

  Store.on((kind) => {
    const s = panel.querySelector("#adm-status");
    if (kind === "saved" && s) s.textContent = Store.hasDraft() ? "Draft saved" : "Published";
    flag.hidden = !Store.hasDraft() || !panel.hidden;
  });

  function open() {
    const idx = pages().indexOf(current());
    if (idx >= 0) pageIdx = idx;
    panel.hidden = false;
    document.documentElement.classList.add("has-admin");
    showUnfinished();
    window.dispatchEvent(new Event("resize")); // the galaxy makes room for the panel
    if (!authed()) return renderLogin();
    Free.setEditing(true);
    flag.hidden = true;
    render();
  }
  function close() {
    panel.hidden = true;
    document.documentElement.classList.remove("has-admin");
    showUnfinished();
    window.dispatchEvent(new Event("resize"));
    Free.setEditing(false);
    flag.hidden = !Store.hasDraft();
  }

  // Keep the Pages tab in sync with navigation
  window.addEventListener("popstate", () => {
    const idx = pages().indexOf(current());
    if (!panel.hidden && idx >= 0 && tab === "pages") { pageIdx = idx; render(); }
  });

  flag.hidden = !Store.hasDraft();

  window.Admin = { open, close };
})();
