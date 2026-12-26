// Search pages for Google and AI assistants, made from js/content.js.
// Runs on every deploy (see .github/workflows/deploy.yml), so whatever is published in the
// editor is also what search engines and AI answers read. Nothing here needs editing by hand.
//
// Writes, next to index.html:
//   index.html, <page>.html          readable text + title, description, share picture, structured data
//   darbai/<work>.html               one page per work of the journey (the site opens that work)
//   404.html                         the app shell for hidden pages and wrong links (never indexed)
//   sitemap.xml, robots.txt          for search engines
//   llms.txt, llms-full.txt          plain summaries for AI assistants
// Hidden pages are left out of all of these, unless the page is marked "searchable"
// (then it is still missing from the menu, but Google and AI assistants may find it).
//
// usage: node tools/build-seo.mjs [outDir]      (outDir defaults to the site folder itself)
import fs from "fs";
import path from "path";
import vm from "vm";
import { execSync } from "child_process";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.resolve(process.argv[2] || ROOT);
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const write = (f, s) => {
  const p = path.join(OUT, f);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, s);
};

// ---------- content ----------
const box = { window: {} };
vm.runInNewContext(read("js/content.js"), box);
const C = box.window.SITE_DEFAULTS;
const site = C.site || {};
const NAME = (site.name || "").trim();
const HOST = fs.existsSync(path.join(ROOT, "CNAME")) ? read("CNAME").trim() : "localhost";
const BASE = `https://${HOST}`;
const TEMPLATE = read("index.html");
const LASTMOD = (() => {
  if (process.env.LASTMOD) return process.env.LASTMOD;
  try { return execSync("git log -1 --format=%cI", { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString().trim() || new Date().toISOString(); }
  catch (e) { return new Date().toISOString(); }
})();

// ---------- small helpers ----------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const low = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const flat = (s) => String(s || "").replace(/\s+/g, " ").trim();
// the same names as js/journey.js gives the works
const LT = { ą: "a", č: "c", ę: "e", ė: "e", į: "i", š: "s", ų: "u", ū: "u", ž: "z" };
const slugOf = (s) => String(s || "").toLowerCase().replace(/[ąčęėįšųūž]/g, (c) => LT[c])
  .normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
const CLD = /res\.cloudinary\.com\/[^/]+\/image\/upload\/(?!.*\b[wc]_\d)/;
const pic = (u, w) => (CLD.test(u) ? u.replace("/image/upload/", `/image/upload/f_auto,q_auto,c_limit,w_${w}/`) : u);
const sharePic = (u) => (CLD.test(u) ? u.replace("/image/upload/", "/image/upload/c_fill,g_auto,w_1200,h_630,q_auto,f_jpg/") : u);
const ytId = (u) => (String(u || "").match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/) || [])[1];
const vimeoId = (u) => (String(u || "").match(/vimeo\.com\/(?:video\/)?(\d+)/) || [])[1];
const videoThumb = (u) => (ytId(u) ? `https://i.ytimg.com/vi/${ytId(u)}/hqdefault.jpg` : null);
const linkify = (h) => h.replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]])/g, '<a href="$1">$1</a>');
const paras = (t) => String(t || "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  .map((p) => `<p>${linkify(esc(p)).replace(/\n/g, "<br>")}</p>`).join("\n");
function excerpt(t, n = 155) {
  const s = flat(t);
  if (s.length <= n) return s;
  const cut = s.slice(0, n - 1);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), n * 0.6)).replace(/[\s,;:—–-]+$/, "") + "…";
}
const quote = (s) => `„${s}“`;

// ---------- the journey's works (the same order and names as js/journey.js) ----------
const pages = (C.pages || []).filter((p) => !p.hidden || p.searchable);
const home = pages.find((p) => !p.slug);
const others = pages.filter((p) => p.slug);
const works = [];
const chapters = [];
if (home) {
  let chapter = "";
  (home.blocks || []).forEach((b) => {
    const groups = (b.groups || []).filter((g) => (g.images || []).some(Boolean));
    const thumb = b.type === "video" && videoThumb(b.url);
    const vid = b.type === "video" && (ytId(b.url) || vimeoId(b.url));
    const text = b.type === "text" && b.body;
    if (!groups.length && !(thumb || vid) && !text) return;
    if (b.heading) { chapter = cap(b.heading.trim()); chapters.push(chapter); }
    groups.forEach((g) => works.push({ kind: "project", chapter, title: g.title || "", meta: (g.year || "").replace(/[,\s]+$/, ""), text: g.text || "", images: g.images.filter(Boolean),
      tracks: g.page && g.audioAt !== "off" ? ((C.pages || []).find((p) => p.slug === g.page)?.blocks || []).filter((o) => o.type === "audio").flatMap((o) => o.tracks || []).filter((t) => t.url) : [] }));
    if (thumb || vid) works.push({ kind: "video", chapter, title: b.title || "Video", meta: "", text: b.text || "", src: b.url, images: thumb ? [thumb] : [] });
    if (text) works.push({ kind: "project", chapter, title: String(b.body).trim().split("\n")[0].slice(0, 60), meta: "", text: b.body, images: [] });
  });
  const seen = {};
  works.forEach((w) => {
    const base = slugOf(w.title) || "darbas";
    let k = base, n = 2;
    while (seen[k]) k = `${base}-${n++}`;
    seen[k] = 1;
    w.slug = k;
    w.url = `${BASE}/darbai/${k}`;
    w.name = cap(flat(w.title));
  });
}

// ---------- who he is ----------
const timelines = pages.flatMap((p) => (p.blocks || []).filter((b) => b.type === "timeline" && b.heading));
const knowsAbout = timelines.map((b) => b.heading.trim()).filter((h) => !/išsilavinimas|kita patirtis|festival|nuotrauk/i.test(h));
const role = flat(site.role);
const siteDesc = flat(site.description) || (() => {
  // written from the site itself: who he is, then as many works as fit in a search result
  let s = `${NAME} — ${low(role)}${knowsAbout.length ? `: ${knowsAbout.map(low).join(", ")}` : ""}.`;
  for (let n = Math.min(works.length, 4); n > 0; n--) {
    const more = ` Darbai: ${works.slice(0, n).map((w) => quote(w.name)).join(", ")} ir kiti.`;
    if ((s + more).length <= 165) return s + more;
  }
  return excerpt(s, 165);
})();
const links = (site.links || []).filter((l) => l.label && l.url);
const PERSON_ID = `${BASE}/#person`, SITE_ID = `${BASE}/#website`;
const person = {
  "@type": "Person", "@id": PERSON_ID, name: NAME, url: `${BASE}/`,
  ...(role && { jobTitle: role }),
  description: siteDesc,
  ...(site.email && { email: `mailto:${site.email}` }),
  ...(flat(site.photo) && { image: flat(site.photo) }),
  ...(links.length && { sameAs: links.map((l) => l.url) }),
  ...(knowsAbout.length && { knowsAbout })
};
const website = { "@type": "WebSite", "@id": SITE_ID, url: `${BASE}/`, name: NAME, inLanguage: "lt", publisher: { "@id": PERSON_ID } };
const crumbs = (list) => ({ "@type": "BreadcrumbList", itemListElement: list.map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) });
const homeShare = fs.existsSync(path.join(ROOT, "img/og.jpg")) ? `${BASE}/img/og.jpg` : (works.find((w) => w.images[0]) ? sharePic(works.find((w) => w.images[0]).images[0]) : "");

// ---------- one HTML page from index.html ----------
const STYLE = `<style>.seo{max-width:46rem;margin:0 auto;padding:7rem 1.5rem 4rem;color:#f4f1ea;font:17px/1.6 Onest,system-ui,sans-serif}.seo h1,.seo h2,.seo h3{line-height:1.15}.seo a{color:#ffd21f}.seo img{display:block;max-width:100%;height:auto;margin:1rem 0}.seo ul{padding-left:1.2rem}</style>
  <noscript><style>.intro{display:none}</style></noscript>`;
function page({ file, title, desc, url, image, imageAlt, type = "website", graph, nav = "", main = "", robots = "index,follow" }) {
  const head = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(desc)}">`,
    `<meta name="robots" content="${robots}" id="meta-robots">`,
    url && `<link rel="canonical" href="${esc(url)}">`,
    `<link rel="icon" href="/favicon.svg" type="image/svg+xml">`,
    `<link rel="icon" href="/favicon.ico" sizes="48x48">`,
    `<link rel="apple-touch-icon" href="/apple-touch-icon.png">`,
    `<meta property="og:site_name" content="${esc(NAME)}">`,
    `<meta property="og:locale" content="lt_LT">`,
    `<meta property="og:type" content="${type}">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    url && `<meta property="og:url" content="${esc(url)}">`,
    image && `<meta property="og:image" content="${esc(image)}">`,
    image && /w_1200,h_630|og\.jpg/.test(image) && `<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">`,
    image && `<meta property="og:image:alt" content="${esc(imageAlt || title)}">`,
    `<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}">`,
    graph && `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c")}</script>`,
    STYLE
  ].filter(Boolean).join("\n  ");
  let html = TEMPLATE
    .replace(/<title>[\s\S]*?<\/title>\s*<meta name="description"[^>]*>\s*<meta name="robots"[^>]*>/, head)
    .replace('<header class="nav" id="nav"></header>', `<header class="nav" id="nav">${nav}</header>`)
    .replace('<main id="app"></main>', `<main id="app">${main}</main>`)
    .replace(/(id="intro-status">)[^<]*/, (m, tag) => tag + esc(site.intro ?? "Žaltys bunda"));
  if (!html.includes(`content="${robots}" id="meta-robots"`)) throw new Error("index.html no longer has the <title>, description and robots lines in a row");
  write(file, html);
}

const navHtml = `<nav class="nav__links"><a href="/">${esc(NAME)}</a>${others.filter((p) => !p.hidden).map((p) => ` <a href="/${esc(p.slug)}">${esc(p.title)}</a>`).join("")}</nav>`;
const contacts = `<section id="kontaktai"><h2>Kontaktai</h2>
${site.email ? `<p><a href="mailto:${esc(site.email)}">${esc(site.email)}</a></p>` : ""}
${links.length ? `<ul>${links.map((l) => `<li><a href="${esc(l.url)}" rel="me">${esc(l.label)}</a></li>`).join("")}</ul>` : ""}
</section>`;

// ---------- home ----------
if (home) {
  const byChapter = [];
  works.forEach((w) => {
    let last = byChapter[byChapter.length - 1];
    if (!last || last.title !== w.chapter) byChapter.push((last = { title: w.chapter, list: [] }));
    last.list.push(w);
  });
  const main = `<article class="seo">
<h1>${esc(NAME)}</h1>
${role ? `<p><strong>${esc(role)}</strong></p>` : ""}
<p>${esc(siteDesc)}</p>
${home.intro ? `<p>${esc(home.intro)}</p>` : ""}
${byChapter.map((c) => `<section>${c.title ? `<h2>${esc(c.title)}</h2>` : ""}
<ul>${c.list.map((w) => `<li><a href="/darbai/${w.slug}">${esc(w.name)}</a>${w.meta ? ` — ${esc(w.meta)}` : ""}${w.text ? `<br>${esc(excerpt(w.text, 200))}` : ""}</li>`).join("\n")}</ul>
</section>`).join("\n")}
${contacts}
</article>`;
  page({
    file: "index.html", title: role ? `${NAME} — ${role}` : NAME, desc: siteDesc, url: `${BASE}/`,
    image: homeShare, imageAlt: NAME, type: "profile", nav: navHtml, main,
    graph: [website, person,
      { "@type": "WebPage", "@id": `${BASE}/#page`, url: `${BASE}/`, name: NAME, description: siteDesc, isPartOf: { "@id": SITE_ID }, about: { "@id": PERSON_ID }, inLanguage: "lt", dateModified: LASTMOD },
      { "@type": "ItemList", name: "Darbai", itemListElement: works.map((w, i) => ({ "@type": "ListItem", position: i + 1, url: w.url, name: w.name })) }]
  });
}

// ---------- one page per work ----------
works.forEach((w, i) => {
  const prev = works[(i - 1 + works.length) % works.length], next = works[(i + 1) % works.length];
  const desc = w.kind === "video"
    ? excerpt(`${quote(w.name)} — ${NAME} vaizdo įrašas. ${flat(w.text)}`)
    : excerpt(w.text) || excerpt(`${w.name}${w.meta ? ` (${w.meta})` : ""} — ${NAME}${w.chapter ? `, ${low(w.chapter)}` : ""}.`);
  const imgs = w.images.map((u) => (u.includes("i.ytimg.com") ? u : pic(u, 1600)));
  const main = `<article class="seo">
<p><a href="/">${esc(NAME)}</a>${w.chapter ? ` › ${esc(w.chapter)}` : ""}</p>
<h1>${esc(w.name)}</h1>
${w.meta ? `<p>${esc(w.meta)}</p>` : ""}
${w.kind === "video" ? `<p><a href="${esc(w.src)}">${esc(w.name)} — žiūrėti vaizdo įrašą</a></p>` : ""}
${(w.tracks || []).length ? `<ul>${w.tracks.map((t) => `<li><a href="${esc(t.url)}">${esc(t.title || "Įrašas")} — klausyti</a></li>`).join("")}</ul>` : ""}
${paras(w.text)}
${w.images.map((u, k) => `<img src="${esc(u.includes("i.ytimg.com") ? u : pic(u, 900))}" alt="${esc(w.name)}${w.images.length > 1 ? ` — ${k + 1}` : ""}" loading="lazy">`).join("\n")}
<p>Kiti darbai: <a href="/darbai/${prev.slug}">${esc(prev.name)}</a> · <a href="/darbai/${next.slug}">${esc(next.name)}</a></p>
${contacts}
</article>`;
  page({
    file: `darbai/${w.slug}.html`, title: `${w.name} — ${NAME}`, desc, url: w.url,
    image: w.images[0] ? sharePic(w.images[0]) : homeShare, imageAlt: w.name, type: "article", nav: navHtml, main,
    graph: [website, person,
      { "@type": "CreativeWork", "@id": `${w.url}#work`, name: w.name, url: w.url, description: desc, inLanguage: "lt",
        creator: { "@id": PERSON_ID }, ...(w.chapter && { genre: w.chapter }), ...(w.meta && { locationCreated: w.meta }),
        ...(imgs.length && { image: imgs.slice(0, 8) }), ...(w.kind === "video" && { sameAs: w.src }) },
      { "@type": "WebPage", "@id": w.url, url: w.url, name: `${w.name} — ${NAME}`, isPartOf: { "@id": SITE_ID }, mainEntity: { "@id": `${w.url}#work` }, inLanguage: "lt" },
      crumbs([[NAME, `${BASE}/`], ...(w.chapter ? [[w.chapter, `${BASE}/`]] : []), [w.name, w.url]])]
  });
});

// ---------- the other visible pages ----------
function blockHtml(b) {
  const h = b.heading ? `<h2>${esc(b.heading)}</h2>` : "";
  if (b.type === "timeline") {
    const line = (e) => `${e.year ? `<b>${esc(e.year)}</b> ` : ""}${esc(e.title)}${e.detail ? `<br>${linkify(esc(e.detail)).replace(/\n/g, "<br>")}` : ""}`;
    return `<section>${h}<ul>${(b.entries || []).map((e) => e.group ? `<li><h3>${esc(e.group)}</h3></li>`
      : `<li>${line(e)}${(e.items || []).length ? `<ul>${e.items.map((s) => `<li>${line(s)}</li>`).join("")}</ul>` : ""}</li>`).join("\n")}</ul></section>`;
  }
  if (b.type === "text") return `<section>${h}${paras(b.body)}</section>`;
  if (b.type === "audio") {
    const tracks = (b.tracks || []).filter((t) => t.url);
    return tracks.length ? `<section>${h}${b.by ? `<p>${esc(b.by)}</p>` : ""}<ul>${tracks.map((t) => `<li><a href="${esc(t.url)}">${esc(t.title || "Įrašas")}</a></li>`).join("")}</ul></section>` : "";
  }
  if (b.type === "video") return b.url ? `<section>${h}<p><a href="${esc(b.url)}">${esc(b.title || b.heading || "Vaizdo įrašas")}</a></p>${paras(b.text)}</section>` : "";
  if (b.type === "stacks") {
    const groups = (b.groups || []).filter((g) => (g.images || []).some(Boolean) || g.text);
    if (!groups.length) return "";
    return `<section>${h}${groups.map((g) => `${g.title ? `<h3>${esc(g.title)}</h3>` : ""}${g.year ? `<p>${esc(g.year)}</p>` : ""}${paras(g.text)}
${(g.images || []).filter(Boolean).slice(0, 6).map((u) => `<img src="${esc(pic(u, 900))}" alt="${esc(g.title || b.heading || NAME)}" loading="lazy">`).join("")}`).join("\n")}</section>`;
  }
  return "";
}
others.forEach((p) => {
  const url = `${BASE}/${p.slug}`;
  const firstText = (p.blocks || []).map((b) => b.body || b.text || (b.groups || []).map((g) => g.text).join(" ")).find((t) => flat(t));
  const desc = flat(p.description) || excerpt(p.intro) || excerpt(firstText) || siteDesc;
  const profile = /^apie/.test(p.slug);
  const firstImg = (p.blocks || []).flatMap((b) => (b.groups || []).flatMap((g) => g.images || [])).find(Boolean);
  const main = `<article class="seo">
<p><a href="/">${esc(NAME)}</a></p>
<h1>${esc(p.title)}</h1>
${p.intro ? `<p>${esc(p.intro)}</p>` : ""}
${(p.blocks || []).map(blockHtml).filter(Boolean).join("\n")}
${contacts}
</article>`;
  page({
    file: `${p.slug}.html`, title: `${p.title} — ${NAME}`, desc, url,
    image: profile || !firstImg ? homeShare : sharePic(firstImg), imageAlt: p.title, type: profile ? "profile" : "website", nav: navHtml, main,
    graph: [website, person,
      { "@type": profile ? "ProfilePage" : "WebPage", "@id": url, url, name: `${p.title} — ${NAME}`, description: desc, isPartOf: { "@id": SITE_ID },
        ...(profile ? { mainEntity: { "@id": PERSON_ID } } : { about: { "@id": PERSON_ID } }), inLanguage: "lt", dateModified: LASTMOD },
      crumbs([[NAME, `${BASE}/`], [p.title, url]])]
  });
});

// hidden pages and wrong links: the plain app, never indexed
page({ file: "404.html", title: NAME, desc: siteDesc, robots: "noindex,nofollow" });

// ---------- sitemap, robots ----------
const xml = (s) => esc(s);
const entries = [
  { loc: `${BASE}/`, images: works.flatMap((w) => w.images.slice(0, 1)) },
  ...others.map((p) => ({ loc: `${BASE}/${p.slug}`, images: [] })),
  ...works.map((w) => ({ loc: w.url, images: w.images }))
];
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${entries.map((e) => `  <url><loc>${xml(e.loc)}</loc><lastmod>${LASTMOD}</lastmod>${e.images.slice(0, 20).map((u) => `<image:image><image:loc>${xml(u.includes("i.ytimg.com") ? u : pic(u, 1600))}</image:loc></image:image>`).join("")}</url>`).join("\n")}
</urlset>
`);
write("robots.txt", `# Search engines and AI assistants (Google, Bing, ChatGPT, Claude, Perplexity…) are welcome.
User-agent: *
Allow: /
Disallow: /admin

Sitemap: ${BASE}/sitemap.xml
`);

// ---------- for AI assistants (llmstxt.org) ----------
const md = (s) => flat(s).replace(/([\[\]])/g, "\\$1");
const contactMd = [site.email && `- El. paštas: ${site.email}`, ...links.map((l) => `- ${l.label}: ${l.url}`)].filter(Boolean).join("\n");
write("llms.txt", `# ${NAME}

> ${siteDesc}

${role ? `${NAME} — ${low(role)}.` : ""} Svetainė: ${BASE}/

## Kontaktai

${contactMd}

## Darbai

${works.map((w) => `- [${md(w.name)}](${w.url})${w.chapter ? ` (${md(w.chapter)})` : ""}: ${md(excerpt(w.text, 180) || w.meta || "")}`).join("\n")}

## Puslapiai

${others.map((p) => `- [${md(p.title)}](${BASE}/${p.slug}): ${md(excerpt(p.intro || "", 180))}`).join("\n")}

## Daugiau

- [Visi tekstai viename faile](${BASE}/llms-full.txt)
`);
const tlMd = (b) => (b.entries || []).map((e) => e.group ? `\n#### ${e.group}` :
  `- ${e.year ? `${e.year} — ` : ""}${flat(e.title)}${e.detail ? `. ${flat(e.detail)}` : ""}${(e.items || []).map((s) => `\n  - ${s.year ? `${s.year} — ` : ""}${flat(s.title)}${s.detail ? `. ${flat(s.detail)}` : ""}`).join("")}`).join("\n");
write("llms-full.txt", `# ${NAME}

> ${siteDesc}

Svetainė: ${BASE}/

## Kontaktai

${contactMd}

## Darbai
${works.map((w) => `
### ${w.name}

Adresas: ${w.url}${w.chapter ? `\nSkyrius: ${w.chapter}` : ""}${w.meta ? `\nVieta / metai: ${w.meta}` : ""}${w.kind === "video" ? `\nVaizdo įrašas: ${w.src}` : ""}

${String(w.text || "").trim()}
`).join("")}
${others.map((p) => `
## ${p.title}

Adresas: ${BASE}/${p.slug}
${p.intro ? `\n${p.intro}\n` : ""}
${(p.blocks || []).map((b) => {
  const h = b.heading ? `### ${b.heading}\n\n` : "";
  if (b.type === "timeline") return h + tlMd(b);
  if (b.type === "text") return h + String(b.body || "").trim();
  if (b.type === "audio") {
    const tracks = (b.tracks || []).filter((t) => t.url);
    return tracks.length ? h + (b.by ? `${b.by}\n\n` : "") + tracks.map((t) => `- ${t.title || "Įrašas"}: ${t.url}`).join("\n") : "";
  }
  if (b.type === "video" && b.url) return `${h}${b.title || "Vaizdo įrašas"}: ${b.url}${b.text ? `\n\n${b.text.trim()}` : ""}`;
  if (b.type === "stacks") return h + (b.groups || []).filter((g) => g.title || g.text).map((g) => `**${flat(g.title)}**${g.year ? ` (${flat(g.year)})` : ""}\n\n${String(g.text || "").trim()}`).join("\n\n");
  return "";
}).filter((s) => s.trim()).join("\n\n")}
`).join("")}`);

// ---------- IndexNow (Bing, Yandex…): the deploy tells them what to read again ----------
const key = fs.readdirSync(ROOT).find((f) => /^[0-9a-f]{32}\.txt$/.test(f));
if (key && process.env.INDEXNOW_OUT) {
  fs.writeFileSync(process.env.INDEXNOW_OUT, JSON.stringify({
    host: HOST, key: key.slice(0, 32), keyLocation: `${BASE}/${key}`, urlList: entries.map((e) => e.loc)
  }));
}

console.log(`SEO: ${1 + others.length} pages, ${works.length} works, sitemap ${entries.length} addresses → ${OUT}`);
