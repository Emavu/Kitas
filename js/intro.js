/* Loading screen. The serpent logo is drawn by real progress: fonts, the first photos
   and a short speed test of the galaxy. Slower computers get more prepared in advance
   (more photos, a lighter galaxy), so they wait a little longer and then run smoothly. */
(function () {
  const el = document.getElementById("intro");
  const path = document.getElementById("logo-path");
  const status = document.getElementById("intro-status");
  if (status) status.textContent = Store.data.site.intro; // written in /admin → site; empty shows nothing
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const atMost = (p, ms) => Promise.race([p, wait(ms)]);

  let seen = false;
  try {
    seen = sessionStorage.getItem("rv-intro") === "1";
    sessionStorage.setItem("rv-intro", "1");
  } catch (e) {}

  // download and decode a picture fully, so it never stutters in later
  function ready(url) {
    const img = new Image();
    img.src = url;
    return img.decode().catch(() => {});
  }

  async function run() {
    if (!el) return;
    const start = performance.now();
    let drawTime = still ? 200 : seen ? 800 : 1900;
    let done = 0, total = 1, finished = false, shown = 0;
    const track = (p) => { total++; return p.then(() => { done++; }); };

    // the line follows progress, but never faster than a hand could draw it
    const paint = () => {
      const goal = finished ? 1 : Math.min(0.92, (done + 0.5) / total);
      shown = Math.min((performance.now() - start) / drawTime, shown + (goal - shown) * 0.09 + 0.001, goal);
      path.style.strokeDashoffset = 1 - shown;
      if (el.isConnected && !el.classList.contains("is-drawn")) requestAnimationFrame(paint);
    };
    requestAnimationFrame(paint);

    const fonts = track(atMost(document.fonts.load('800 40px "Anybody"', "Ramūnas").then(() => document.fonts.ready), 3500));
    await track(atMost(Galaxy.bench(), 9500));
    const slow = Galaxy.tier >= 2;
    if (slow) {
      if (!still) drawTime += 2600; // time for everything to settle: the logo simply draws slower
    }
    const photos = Journey.photos().slice(0, slow ? 16 : 4).map((u) => track(ready(u)));
    await atMost(Promise.all([fonts, ...photos]), slow ? 15000 : 6000);

    const left = drawTime - (performance.now() - start);
    if (left > 0) await wait(left);
    finished = true;
    await wait(still ? 100 : 400);
    path.style.strokeDashoffset = 0;
    el.classList.add("is-drawn");
    await wait(still ? 0 : seen ? 250 : 650);
    el.classList.add("is-leaving");
    document.documentElement.classList.add("is-ready");
    await wait(still ? 50 : 1000);
    el.remove();
  }

  window.Intro = { run };
})();
