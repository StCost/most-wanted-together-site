/* Section links, shared by the studio sites (dreamingsaints.com, the game sites, MWT, the blog).
   - a click on a section's heading puts the section's link in the address bar (no jump) and copies it;
     nothing is drawn next to the heading, a small "Link copied" note shows for a moment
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
.hl-head { cursor: pointer; }
.hl-head:focus-visible { outline: 2px solid currentColor; outline-offset: 4px; }
.hl-tip { position: fixed; z-index: 1000; padding: 4px 8px; border-radius: 4px; background: #111; color: #fff;
  font: 600 12px/1.2 system-ui, sans-serif; letter-spacing: 0; text-transform: none; white-space: nowrap; pointer-events: none;
  opacity: 0; transition: opacity .15s; transform: translate(-50%, -100%); }
.hl-tip.on { opacity: .92; }`;
  document.head.append(css);

  // the heading that names a section: its first heading (or a timeline row's name) that is not inside a nested section
  const headingOf = (t) => {
    if (/^H[1-3]$/.test(t.tagName)) return t;
    for (const h of t.querySelectorAll("h2, h3, summary .nm")) if (h.closest(TARGETS) === t || h.parentElement.closest(TARGETS) === t) return h;
    return t.querySelector(":scope > summary");          // a fold named by its summary alone
  };
  const hidden = (h) => h.matches(".visually-hidden, .sr-only") || !h.getClientRects().length;

  // the section headings: found when the page is idle (finding hidden headings needs a layout). A heading
  // inside a summary is left alone: a click there opens or closes its fold
  const markHeads = () => {
    for (const t of document.querySelectorAll(TARGETS)) {
      if (/-title$/.test(t.id)) continue;                                   // aria label targets, not sections
      if (/^H[23]$/.test(t.tagName) && t.parentElement.closest(TARGETS)?.id && !/-title$/.test(t.parentElement.closest(TARGETS).id)) continue;
      const h = headingOf(t);
      if (!h || h.dataset.hl || h.closest("summary") || hidden(h)) continue;
      h.dataset.hl = t.id;
      h.classList.add("hl-head"); h.tabIndex = 0; h.setAttribute("aria-description", "Press Enter to copy the link to this section");
    }
  };
  (window.requestIdleCallback || ((f) => setTimeout(f, 300)))(() => { markHeads(); makeTip(); }, { timeout: 2500 });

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

  // "Link copied", just above where the click was, for a moment. The status region exists from the start and its
  // text is set a moment later, so screen readers announce it every time
  let tipEl, tipTimer;
  const makeTip = () => {                               // made when first needed: <body> may not exist when the script runs
    if (tipEl || !document.body) return;
    tipEl = document.createElement("div");
    tipEl.className = "hl-tip"; tipEl.setAttribute("role", "status");
    document.body.append(tipEl);
  };
  const tip = (x, y, msg) => {
    makeTip();
    if (!tipEl) return;
    tipEl.style.left = Math.min(Math.max(x, 50), innerWidth - 50) + "px";
    tipEl.style.top = Math.max(y - 8, 30) + "px";
    tipEl.classList.add("on");
    tipEl.textContent = "";
    setTimeout(() => { tipEl.textContent = msg; }, 40);
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => tipEl.classList.remove("on"), 1300);
  };
  const copyFallback = (url) => {
    const prev = document.activeElement;                // keyboard focus goes back where it was
    const i = document.createElement("textarea"); i.value = url; i.readOnly = true;
    i.style.cssText = "position:fixed;opacity:0;font-size:16px";     // 16px: iOS does not zoom in on it
    document.body.append(i); i.focus({ preventScroll: true }); i.select(); i.setSelectionRange(0, url.length);
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (_) {}
    i.remove();
    if (prev && prev.focus) prev.focus({ preventScroll: true });
    return ok;
  };
  // the heading's link goes to the address bar and the clipboard, inside the click itself (iOS Safari only
  // copies within the user's gesture). A double click copies on its first click and then selects the word
  const copyLink = (h, x, y) => {
    const url = location.href.split("#")[0] + "#" + encodeURIComponent(h.dataset.hl);
    history.replaceState(history.state, "", url);       // the address bar only: no jump, no new history step
    const ok = () => tip(x, y, "Link copied"), fail = () => tip(x, y, "Couldn't copy the link");
    const fallback = () => (copyFallback(url) ? ok() : fail());
    if (navigator.clipboard && isSecureContext) {
      try { navigator.clipboard.writeText(url).then(ok, fallback); } catch (_) { fallback(); }
    } else fallback();
  };
  document.addEventListener("keydown", (e) => {
    const h = e.target.classList && e.target.classList.contains("hl-head") ? e.target : null;
    if (h && (e.key === "Enter" || e.key === " ") && !e.repeat && !(e.ctrlKey || e.metaKey || e.altKey || e.shiftKey)) {
      e.preventDefault();
      const r = h.getBoundingClientRect();
      copyLink(h, r.left + r.width / 2, r.top);
    }
  });
  document.addEventListener("click", (e) => {
    const h = e.target.closest(".hl-head");
    if (h && !e.target.closest("a, button, input, select, textarea, label")) {
      if (e.detail === 1 && !String(getSelection()).trim()) copyLink(h, e.clientX, e.clientY);   // later clicks of a double click select words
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
