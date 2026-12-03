/* Section links, shared by the studio sites (dreamingsaints.com, the game sites, MWT, the blog).
   - every section with an id gets a small "#" next to its heading; a click copies the link to it
   - a link to a section opens the collapsed parts around it, and lands below the sticky header
   - smooth scrolling, except with reduced motion
   <script src="anchors.js" defer data-autoid=".post-content h2"></script>: data-autoid names headings
   that get an id made from their text when they have none (pages whose builder makes no ids). */
(() => {
  const me = document.currentScript;
  const TARGETS = "section[id], article[id], details[id], aside[id], .sec[id], .tops[id], h2[id], h3[id]";
  const slug = (t) => t.toLowerCase().replace(/&/g, " and ").normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

  // headings without ids (blog posts): an id from the heading text, unique on the page
  const auto = me && me.dataset.autoid;
  if (auto) for (const h of document.querySelectorAll(auto)) {
    if (h.id) continue;
    const base = slug(h.textContent) || "section";
    let id = base, n = 2;
    while (document.getElementById(id)) id = `${base}-${n++}`;
    h.id = id;
  }

  const css = document.createElement("style");
  css.textContent = `
[id] { scroll-margin-top: calc(var(--hl-off, 0px) + 14px); }
.hlink { display: inline-block; position: relative; width: 0; overflow: visible; white-space: nowrap; vertical-align: baseline;
  text-decoration: none !important; color: inherit; font-size: max(14px, .6em); font-weight: 600; font-style: normal;
  letter-spacing: 0; text-transform: none; line-height: 1; opacity: 0; transition: opacity .15s; border: 0; background: none; }
.hlink > span { display: inline-block; margin-left: .4em; padding: 0 .15em; }
:is(h1, h2, h3, summary, .nm):hover > .hlink, .hlink:focus-visible { opacity: .75; }
.hlink:hover { opacity: 1 !important; }
@media (hover: none) { .hlink { opacity: .4; } }
.hlink.copied::after { content: "Link copied"; position: absolute; left: .5em; bottom: calc(100% + 6px); z-index: 20;
  padding: 4px 8px; border-radius: 4px; background: #111; color: #fff; font: 600 12px/1.2 system-ui, sans-serif; white-space: nowrap; pointer-events: none; }
h2 > img + .hlink, h3 > img + .hlink { vertical-align: middle; }
.nm > .hlink, .hlink.wide { width: auto; }   /* before a +/− mark drawn after the name: take real room */`;
  document.head.append(css);

  // the heading that names a section: its first heading (or a timeline row's name) that is not inside a nested section
  const headingOf = (t) => {
    if (/^H[1-3]$/.test(t.tagName)) return t;
    for (const h of t.querySelectorAll("h2, h3, summary .nm")) if (h.closest(TARGETS) === t || h.parentElement.closest(TARGETS) === t) return h;
    return t.querySelector(":scope > summary");          // a fold named by its summary alone
  };
  const hidden = (h) => h.matches(".visually-hidden, .sr-only") || !h.getClientRects().length;

  // the "#" links: added when the page is idle (finding hidden headings needs a layout); every heading
  // is found first, then the links go in, so the layout is not redone per heading
  const addLinks = () => {
    const heads = [];
    for (const t of document.querySelectorAll(TARGETS)) {
      if (/-title$/.test(t.id)) continue;                                   // aria label targets, not sections
      if (/^H[23]$/.test(t.tagName) && t.parentElement.closest(TARGETS)?.id && !/-title$/.test(t.parentElement.closest(TARGETS).id)) continue;
      const h = headingOf(t);
      if (!h || hidden(h) || h.querySelector(":scope > .hlink") || heads.some(([, x]) => x === h)) continue;
      heads.push([t, h]);
    }
    for (const [t, h] of heads) {
      const a = document.createElement("a");
      a.className = "hlink"; a.href = "#" + t.id;
      a.setAttribute("aria-label", "Copy the link to this section");
      a.innerHTML = '<span aria-hidden="true">#</span>';
      h.append(a);
    }
  };
  (window.requestIdleCallback || ((f) => setTimeout(f, 300)))(addLinks, { timeout: 2500 });

  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  // the bottom edge of whatever is pinned to the top of the window (a sticky or fixed header)
  const offset = () => {
    let bottom = 0;
    for (const x of [innerWidth * 0.25, innerWidth * 0.5, innerWidth * 0.75]) {
      for (let e = document.elementFromPoint(x, 2); e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
        const p = getComputedStyle(e).position;
        if (p === "fixed" || p === "sticky") {
          const r = e.getBoundingClientRect();
          if (r.top <= 2 && r.height < innerHeight / 3) bottom = Math.max(bottom, r.bottom);
        }
      }
    }
    document.documentElement.style.setProperty("--hl-off", Math.round(bottom) + "px");
  };
  const target = () => {
    const id = decodeURIComponent(location.hash.slice(1));
    return id ? document.getElementById(id) : null;
  };
  const go = (el, smooth) => {
    if (!el) return;
    for (let d = el.closest("details"); d; d = d.parentElement.closest("details")) d.open = true;   // open what hides it
    if (el.tagName === "DETAILS") el.open = true;
    offset();
    el.scrollIntoView({ behavior: smooth && !reduce.matches ? "smooth" : "instant", block: "start" });
  };

  document.addEventListener("click", (e) => {
    const a = e.target.closest("a.hlink");
    if (a) {
      e.preventDefault();                 // inside a summary: no toggle
      const url = location.href.split("#")[0] + a.getAttribute("href");
      history.pushState(null, "", url);
      go(target(), true);
      const done = () => { a.classList.add("copied"); setTimeout(() => a.classList.remove("copied"), 1400); };
      if (navigator.clipboard && isSecureContext) navigator.clipboard.writeText(url).then(done, () => {});
      else { const i = document.createElement("textarea"); i.value = url; document.body.append(i); i.select();
        try { document.execCommand("copy"); done(); } catch (_) {} i.remove(); }
      return;
    }
    const l = e.target.closest('a[href^="#"]');            // any other link to a section on this page
    if (l && l.getAttribute("href").length > 1 && !e.defaultPrevented) {
      const el = document.getElementById(decodeURIComponent(l.getAttribute("href").slice(1)));
      if (el) { e.preventDefault(); history.pushState(null, "", l.getAttribute("href")); go(el, true); }
    }
  });
  addEventListener("hashchange", () => go(target(), true));
  addEventListener("popstate", () => go(target(), false));
  // arriving with a hash: land on it, and again while the page is still filling in above it
  // (fonts, images, content loaded by scripts), for a few seconds or until the reader scrolls
  if (location.hash) {
    const land = () => go(target(), false);
    land();
    let follow = true;
    const stop = () => { follow = false; ro.disconnect(); };
    const ro = new ResizeObserver(() => { if (follow) land(); });
    ro.observe(document.body);
    for (const ev of ["wheel", "touchstart", "keydown", "pointerdown"]) addEventListener(ev, stop, { once: true, passive: true });
    setTimeout(stop, 4000);
    addEventListener("load", () => setTimeout(() => follow && land(), 60), { once: true });
  }
})();
