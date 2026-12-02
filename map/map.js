// Rockport map: layers from data.json (built by tools/build_map.py), pan and zoom, legend toggles.
(async () => {
  const NS = "http://www.w3.org/2000/svg";
  const $ = (s) => document.querySelector(s);
  const svg = $("#svg"), world = $("#world"), vp = $("#viewport"), tip = $("#tip"), frame = $(".map-frame");
  const data = await (await fetch("data.json")).json();
  const N = data.size;

  const el = (tag, attrs = {}, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (parent) parent.appendChild(e);
    return e;
  };
  const group = (layer) => el("g", { "data-layer": layer, class: "g-" + layer }, svg);
  const pin = (parent, x, y, tipText) => {
    const g = el("g", { class: "pin", style: `--x:${x};--y:${y}` }, parent);
    if (tipText) g.dataset.tip = tipText;
    return g;
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  /* ---------- layers, bottom to top ---------- */
  const defs = el("defs", {}, svg);

  const gHoods = group("hoods");
  for (const n of data.neighbourhoods) {
    el("polygon", { class: "hood", points: n.pts.flat().join(" "), fill: n.color, stroke: n.color,
      "data-tip": `<b>${esc(n.name)}</b><small>${esc(n.borough)}</small>` }, gHoods);
  }

  // only real streets are drawn as streets; neighbourhoods, parks and the like are in the "places" layer
  const named = data.streets.filter((s) => s.name && (s.kind || "street") === "street");
  const gStreets = group("streets");
  const streetEls = {};
  for (const s of named) {
    const SRC = { sign: "road sign", checked: "police radio, race list", high: "police radio", medium: "police radio", low: "police radio (unclear)" };
    const note = s.conf === "unnamed" ? ""
      : s.conf === "community"
      ? `<small>Source: players${s.radio ? `, police radio ("${esc(s.radio)}")` : ""}</small>`
      : s.conf === "checked" && s.via?.length
        ? `<small>Source: police radio, ${s.via.join(", ")}</small>`
        : `<small>Source: ${SRC[s.conf] || "police radio"}</small>`;
    const g = el("g", { class: "street", "data-tip": `<b>${s.id}</b> ${esc(s.name)}${note}` }, gStreets);
    const d = s.paths.map((p) => "M" + p.join(" ")).join("");
    el("path", { d, stroke: s.color }, g);
    el("path", { d, class: "hit" }, g);
    streetEls[s.id] = g;
  }

  const gNames = group("streetnames");
  for (const s of named) {
    el("path", { id: "sp" + s.id, d: "M" + s.label.join(" ") }, defs);
    const t = el("text", { class: "lbl-street", dy: "0.35em" }, gNames);
    const tp = el("textPath", { href: "#sp" + s.id, startOffset: "50%", "text-anchor": "middle" }, t);
    tp.textContent = s.name;
  }

  const gLm = group("landmarks");
  for (const l of data.landmarks) {
    const p = pin(gLm, l.x, l.y, `<b>${esc(l.name)}</b><small>Landmark${l.source ? `<br>Source: ${esc(l.source)}; the game files say "${esc(l.game_name)}"` : ""}</small>`);
    el("circle", { class: "shape", r: 4.5, fill: "#f0f0f0" }, p);
    const t = el("text", { class: "lbl-lm", x: 8, dy: "0.35em" }, p);
    t.textContent = l.name;
  }

  const shape = (parent, k) => {
    if (k.icon === "triangle") return el("polygon", { class: "shape", points: "0,-8 8,6 -8,6", fill: k.color }, parent);
    if (k.icon === "square") return el("rect", { class: "shape", x: -5.5, y: -5.5, width: 11, height: 11, fill: k.color }, parent);
    if (k.icon === "diamond") return el("polygon", { class: "shape", points: "0,-7.5 7.5,0 0,7.5 -7.5,0", fill: k.color }, parent);
    if (k.icon === "dot") return el("circle", { class: "shape thin", r: 3.5, fill: k.color }, parent);
    return el("image", { href: `assets/icon-${k.key}.png`, x: -11, y: -11, width: 22, height: 22 }, parent);
  };
  for (const [key, k] of Object.entries(data.kinds)) {
    k.key = key;
    const g = group(key);
    for (const [x, y] of k.pts) shape(pin(g, x, y, `<b>${esc(k.label)}</b>`), k);
  }
  // events: races, speed cameras, Challenge Series, police and fire, story points, busted spots
  const events = data.events || {};
  for (const [key, k] of Object.entries(events)) {
    k.key = key;
    const g = group(key);
    for (const [x, y, title, sub] of k.pts) shape(pin(g, x, y, `<b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}`), k);
  }

  // highway signs: a small green sign panel at each spot, the sign's own text in the tooltip
  const gSigns = group("signs");
  for (const s of data.signs || []) {
    for (const [x, y] of s.pts) {
      const p = pin(gSigns, x, y, `<b>${esc(s.text)}</b><small>Highway sign${s.borough ? " · " + esc(s.borough) : ""}</small>`);
      el("rect", { class: "shape", x: -7, y: -5, width: 14, height: 10, fill: "#1f7a43" }, p);
      el("rect", { x: -4.5, y: -2.5, width: 9, height: 1.6, fill: "#fff" }, p);
      el("rect", { x: -4.5, y: .9, width: 6, height: 1.6, fill: "#fff" }, p);
    }
  }

  // places: neighbourhoods, parks, the stadium...
  const gPlaces = group("places-area");
  for (const p of data.places || []) {
    const kind = p.kind.replace(/\s*\(.*\)$/, "");
    const g = pin(gPlaces, p.x, p.y, `<b>${esc(p.name)}</b><small>${esc(kind.charAt(0).toUpperCase() + kind.slice(1))}</small>`);
    el("circle", { class: "shape", r: 4, fill: "#ffd27a" }, g);
    const t = el("text", { class: "lbl-place", x: 8, dy: "0.35em" }, g);
    t.textContent = p.name;
  }

  // area names go on top of everything, as on the game's map
  const gHoodNames = el("g", { "data-layer": "hoods" }, svg);
  for (const n of data.neighbourhoods) {
    const t = el("text", { class: "lbl-hood", fill: n.color, "text-anchor": "middle", dy: "0.35em" }, pin(gHoodNames, ...n.label));
    t.textContent = n.name.toUpperCase();
  }
  // smaller neighbourhoods inside the districts (no border known), named from road signs and players
  for (const a of data.areas || []) {
    const p = pin(gHoodNames, a.x, a.y, `<b>${esc(a.name)}${a.tentative ? "?" : ""}</b><small>Neighbourhood${a.district ? " · " + esc(a.district) : ""}${a.tentative ? " · not certain" : ""}<br>Source: ${esc(a.source)}</small>`);
    const t = el("text", { class: "lbl-area", fill: a.color, "text-anchor": "middle", dy: "0.35em" }, p);
    t.textContent = a.name.toUpperCase() + (a.tentative ? "?" : "");
  }
  const gNoZone = group("nozone");
  for (const z of data.nozone) {
    if (z.road_m < 300 || z.next_to.length < 2) continue;
    const p = pin(gNoZone, z.x, z.y, `<b>No zone</b><small>${z.road_m} m of road where the game shows no area name</small>`);
    const t = el("text", { class: "lbl-nz", "text-anchor": "middle", dy: "0.35em" }, p);
    t.textContent = "NO ZONE";
  }
  const gBoro = group("boroughs");
  for (const b of data.boroughs) {
    const t = el("text", { class: "lbl-boro", x: b.x, y: b.y, "text-anchor": "middle", dy: "0.35em" }, gBoro);
    t.textContent = b.name.toUpperCase();
  }

  /* ---------- legend ---------- */
  const sw = {
    boroughs: '<svg viewBox="0 0 26 22"><path d="M2 16 Q 10 4 24 8" fill="none" stroke="#0a0a0e" stroke-width="6"/><path d="M2 16 Q 10 4 24 8" fill="none" stroke="#fff" stroke-width="2.5"/></svg>',
    hoods: '<svg viewBox="0 0 26 22"><rect x="1" y="1" width="12" height="10" fill="#50a0ff"/><rect x="13" y="1" width="12" height="10" fill="#6ee65a"/><rect x="1" y="11" width="12" height="10" fill="#ff5c5c"/><rect x="13" y="11" width="12" height="10" fill="#f0dc46"/></svg>',
    nozone: '<svg viewBox="0 0 26 22"><defs><pattern id="hp" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="1.6" height="5" fill="#e6e6e6"/></pattern></defs><rect x="1" y="1" width="24" height="20" rx="3" fill="#333"/><rect x="1" y="1" width="24" height="20" rx="3" fill="url(#hp)"/></svg>',
    streets: '<svg viewBox="0 0 26 22"><path d="M2 15 C 9 4, 16 18, 24 7" fill="none" stroke="#b9cdf5" stroke-width="6" stroke-linecap="round"/></svg>',
    streetnames: '<svg viewBox="0 0 26 22"><text x="13" y="16" text-anchor="middle" font-family="Sora" font-weight="700" font-size="13" fill="#fff">Aa</text></svg>',
    landmarks: '<svg viewBox="0 0 26 22"><circle cx="13" cy="11" r="5.5" fill="#f0f0f0" stroke="#08080c" stroke-width="2.5"/></svg>',
    "places-area": '<svg viewBox="0 0 26 22"><circle cx="6" cy="11" r="4" fill="#ffd27a" stroke="#08080c" stroke-width="2"/><text x="11" y="15" font-family="Barlow" font-style="italic" font-weight="700" font-size="11" fill="#ffd27a">Aa</text></svg>',
    jumps: '<svg viewBox="0 0 26 22"><polygon points="13,3 22,18 4,18" fill="#ffe13c" stroke="#08080c" stroke-width="2.5"/></svg>',
    signs: '<svg viewBox="0 0 26 22"><rect x="5" y="5" width="16" height="12" fill="#1f7a43" stroke="#08080c" stroke-width="2"/><rect x="8" y="8" width="10" height="2" fill="#fff"/><rect x="8" y="12" width="7" height="2" fill="#fff"/></svg>',
    garages: '<svg viewBox="0 0 26 22"><rect x="7" y="5" width="12" height="12" fill="#5adcff" stroke="#08080c" stroke-width="2.5"/></svg>',
  };
  // drawn-shape swatches for the event kinds that have no game icon
  const SHAPE_SW = {
    diamond: (c) => `<polygon points="13,3 21,11 13,19 5,11" fill="${c}" stroke="#08080c" stroke-width="2.5"/>`,
    square: (c) => `<rect x="7" y="5" width="12" height="12" fill="${c}" stroke="#08080c" stroke-width="2.5"/>`,
    triangle: (c) => `<polygon points="13,3 22,18 4,18" fill="${c}" stroke="#08080c" stroke-width="2.5"/>`,
    dot: (c) => `<circle cx="13" cy="11" r="4" fill="${c}" stroke="#08080c" stroke-width="2"/>`,
  };
  for (const [k, v] of Object.entries(events)) if (SHAPE_SW[v.icon]) sw[k] = `<svg viewBox="0 0 26 22">${SHAPE_SW[v.icon](v.color)}</svg>`;
  const LAYERS = [
    ["boroughs", "Borough borders", data.boroughs.length],
    ["hoods", "Neighbourhoods", data.neighbourhoods.length],
    ["nozone", "No-zone areas", null],
    ["streets", "Named street areas", named.length],
    ["streetnames", "Street names", named.length],
    ["landmarks", "Landmarks", data.landmarks.length],
    ...(data.places?.length ? [["places-area", "Place names", data.places.length]] : []),
    ...Object.entries(data.kinds).map(([k, v]) => [k, v.label + (v.pts.length > 1 && !v.label.endsWith("s") ? "s" : ""), v.pts.length]),
    ...(data.signs?.length ? [["signs", "Highway signs", data.signs.length]] : []),
    ...(Object.keys(events).length ? [["-", "Events"]] : []),
    ...Object.entries(events).map(([k, v]) => [k, v.label, v.pts.length]),
  ];
  const list = $("#layers");
  // busy layers start off and are shown on request
  const off = new Set(["signs", "busted", "cameras", "challenges", ...Object.keys(events).filter((k) => k.startsWith("race-") && k !== "race-rival")]);
  const apply = () => {
    for (const e of document.querySelectorAll("[data-layer]")) e.style.display = off.has(e.dataset.layer) ? "none" : "";
    for (const b of list.querySelectorAll("button")) b.setAttribute("aria-pressed", String(!off.has(b.dataset.id)));
  };
  for (const [id, label, count] of LAYERS) {
    const li = document.createElement("li");
    if (id === "-") { li.className = "sep"; li.textContent = label; list.appendChild(li); continue; }
    const icon = sw[id] || `<img src="assets/icon-${id}.png" alt="">`;
    li.innerHTML = `<button type="button" data-id="${id}" aria-pressed="true"><span class="sw">${icon}</span><span class="name">${label}</span><span class="count">${count ?? ""}</span></button>`;
    li.firstChild.addEventListener("click", () => { off.has(id) ? off.delete(id) : off.add(id); apply(); });
    list.appendChild(li);
  }
  for (const b of document.querySelectorAll("[data-all]")) {
    b.addEventListener("click", () => { off.clear(); if (b.dataset.all === "off") LAYERS.forEach(([id]) => id !== "-" && off.add(id)); apply(); });
  }

  const idx = $("#street-index");
  for (const s of [...named].sort((a, b) => a.id - b.id)) {
    const li = document.createElement("li");
    li.innerHTML = `<button type="button"><b>${s.id}</b><span>${esc(s.name)}</span></button>`;
    const b = li.firstChild;
    b.addEventListener("mouseenter", () => streetEls[s.id].classList.add("hl"));
    b.addEventListener("mouseleave", () => streetEls[s.id].classList.remove("hl"));
    b.addEventListener("click", () => focusStreet(s));
    idx.appendChild(li);
  }

  /* ---------- pan and zoom ---------- */
  let S = 1, k = 1, tx = 0, ty = 0;
  const MAXK = 6;
  let lastW = 0, lastH = 0;
  function layout() {
    const w = vp.clientWidth, h = vp.clientHeight;
    if (!w || !h) return;
    // keep the same spot of the map in the middle when the frame changes size (full screen, rotating a phone)
    const cx = S && lastW ? (lastW / 2 - tx) / (S * k) : null, cy = S && lastH ? (lastH / 2 - ty) / (S * k) : null;
    S = Math.min(w, h); lastW = w; lastH = h;
    world.style.width = world.style.height = S + "px";
    if (cx === null) return fit();
    tx = w / 2 - cx * S * k; ty = h / 2 - cy * S * k; draw();
  }
  function fit() {
    k = 1; tx = (vp.clientWidth - S) / 2; ty = (vp.clientHeight - S) / 2; draw();
  }
  function clamp() {
    const w = vp.clientWidth, h = vp.clientHeight, m = S * k;
    tx = Math.min(Math.max(tx, w * 0.5 - m), w * 0.5);
    ty = Math.min(Math.max(ty, h * 0.5 - m), h * 0.5);
  }
  function draw() {
    clamp();
    world.style.transform = `translate(${tx}px, ${ty}px) scale(${k})`;
    const px = S * k / N;                         // screen pixels per map unit
    const f = Math.min(1, Math.max(0.6, S * k / 1100)); // icons and labels shrink on a small map
    svg.style.setProperty("--u", f / px);
    vp.classList.toggle("z1", S * k >= 900);      // landmark names
    vp.classList.toggle("z2", S * k >= 2000);     // street names
  }
  function zoomAt(f, mx, my) {
    const nk = Math.min(Math.max(k * f, 1), MAXK);
    tx = mx - (mx - tx) * (nk / k); ty = my - (my - ty) * (nk / k); k = nk; draw();
  }
  function focusStreet(s) {
    const xs = s.paths.flatMap((p) => p.filter((_, i) => i % 2 === 0)), ys = s.paths.flatMap((p) => p.filter((_, i) => i % 2 === 1));
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const w = vp.clientWidth, h = vp.clientHeight;
    k = Math.min(Math.max(Math.min(w / ((x1 - x0 + 300) * S / N), h / ((y1 - y0 + 300) * S / N)), 1.5), 6);
    tx = w / 2 - ((x0 + x1) / 2) * S / N * k; ty = h / 2 - ((y0 + y1) / 2) * S / N * k;
    off.delete("streets"); off.delete("streetnames"); apply(); draw();
    streetEls[s.id].classList.add("hl"); setTimeout(() => streetEls[s.id].classList.remove("hl"), 2500);
    frame.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  const local = (e) => { const r = vp.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  vp.addEventListener("wheel", (e) => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * 0.0018), ...local(e)); hideTip(); }, { passive: false });

  const ptrs = new Map();
  let moved = 0, pinch = null;
  vp.addEventListener("pointerdown", (e) => {
    vp.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, local(e)); moved = 0;
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) }; }
    vp.classList.add("drag");
  });
  vp.addEventListener("pointermove", (e) => {
    if (!ptrs.has(e.pointerId)) { showTip(e); return; }
    const p = local(e), q = ptrs.get(e.pointerId);
    ptrs.set(e.pointerId, p);
    if (ptrs.size === 2 && pinch) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      zoomAt(d / pinch.d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch.d = d;
    } else {
      tx += p[0] - q[0]; ty += p[1] - q[1]; draw();
    }
    moved += Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]);
    if (moved > 4) hideTip();
  });
  const up = (e) => {
    ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null;
    if (!ptrs.size) vp.classList.remove("drag");
    if (moved <= 4 && e.type === "pointerup") showTip(e, true);  // a tap shows what is under the finger
  };
  vp.addEventListener("pointerup", up);
  vp.addEventListener("pointercancel", up);
  vp.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hideTip(); });

  function showTip(e, tap) {
    const t = document.elementFromPoint(e.clientX, e.clientY)?.closest?.("[data-tip]");
    if (!t || (e.pointerType !== "mouse" && !tap)) { if (e.pointerType === "mouse") hideTip(); return; }
    const r = frame.getBoundingClientRect();
    tip.innerHTML = t.dataset.tip; tip.hidden = false;
    const x = Math.min(Math.max(e.clientX - r.left, tip.offsetWidth / 2 + 8), r.width - tip.offsetWidth / 2 - 8);
    tip.style.left = x + "px"; tip.style.top = Math.max(e.clientY - r.top, tip.offsetHeight + 20) + "px";
  }
  function hideTip() { tip.hidden = true; }

  for (const b of document.querySelectorAll("[data-zoom]")) {
    b.addEventListener("click", () => {
      const z = b.dataset.zoom;
      if (z === "reset") fit(); else zoomAt(z === "in" ? 1.6 : 1 / 1.6, vp.clientWidth / 2, vp.clientHeight / 2);
    });
  }

  /* legend fold: the header stays, the list and the street index hide */
  const legend = $(".legend"), fold = $("#fold");
  fold.addEventListener("click", () => {
    const open = legend.classList.toggle("folded") === false;
    fold.textContent = open ? "−" : "+";
    fold.setAttribute("aria-expanded", open);
    fold.dataset.tip = open ? "Hide the legend" : "Show the legend";
    fold.setAttribute("aria-label", fold.dataset.tip);
  });

  /* full screen: the map and the legend (top left, over the map). The browser's own where it exists,
     else they just cover the page (iPhone Safari) */
  const fsBtn = document.getElementById("fullscreen"), wrap = $(".map-wrap");
  const native = !!(wrap.requestFullscreen && document.fullscreenEnabled);
  const isFull = () => native ? document.fullscreenElement === wrap : wrap.classList.contains("max");
  const syncFs = () => {
    const on = isFull();
    fsBtn.classList.toggle("on", on);
    fsBtn.setAttribute("aria-label", on ? "Exit full screen" : "Full screen");
    fsBtn.dataset.tip = on ? "Exit full screen (Esc)" : "Full screen";
    document.documentElement.classList.toggle("map-max", on && !native);
  };
  fsBtn.addEventListener("click", () => {
    if (native) { if (isFull()) document.exitFullscreen(); else wrap.requestFullscreen().catch(() => {}); }
    else { wrap.classList.toggle("max"); syncFs(); }
    vp.focus({ preventScroll: true });
  });
  document.addEventListener("fullscreenchange", syncFs);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !native && isFull()) { wrap.classList.remove("max"); syncFs(); } });
  syncFs();
  vp.addEventListener("keydown", (e) => {
    const step = 60, keys = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (keys[e.key]) { tx += keys[e.key][0]; ty += keys[e.key][1]; draw(); e.preventDefault(); }
    else if (e.key === "+" || e.key === "=") zoomAt(1.4, vp.clientWidth / 2, vp.clientHeight / 2);
    else if (e.key === "-") zoomAt(1 / 1.4, vp.clientWidth / 2, vp.clientHeight / 2);
    else if (e.key === "0") fit();
  });

  /* ---------- export: the whole map with the layers that are on, as a PNG ---------- */
  const PNG = 4096;
  const STYLE_PROPS = ["display", "fill", "fill-opacity", "stroke", "stroke-width", "stroke-opacity", "stroke-linecap",
    "stroke-linejoin", "opacity", "font-family", "font-size", "font-weight", "font-style", "letter-spacing", "paint-order", "text-anchor"];
  const loadImg = (src) => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });
  const dataUrl = async (src) => {
    const b = await (await fetch(src)).blob();
    return new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
  };
  $("#export").addEventListener("click", async (ev) => {
    const btn = ev.currentTarget;
    btn.disabled = true;
    const keep = { u: svg.style.getPropertyValue("--u"), z1: vp.classList.contains("z1"), z2: vp.classList.contains("z2") };
    try {
      // lay the labels out as if the map were shown at PNG size, with every name shown
      svg.style.setProperty("--u", 1.5 * N / PNG);   // icons and names a bit larger than on screen, like districts.png
      vp.classList.add("z1", "z2");
      const clone = svg.cloneNode(true);
      const src = svg.querySelectorAll("*"), dst = clone.querySelectorAll("*");
      src.forEach((e, i) => {
        const cs = getComputedStyle(e), d = dst[i];
        let st = STYLE_PROPS.map((p) => `${p}:${cs.getPropertyValue(p)}`).join(";");
        if (e.classList.contains("pin")) d.setAttribute("transform", cs.transform === "none" ? "" : cs.transform);
        d.setAttribute("style", st);
      });
      for (const im of clone.querySelectorAll("image")) im.setAttribute("href", await dataUrl(im.getAttribute("href")));
      clone.setAttribute("width", PNG); clone.setAttribute("height", PNG);
      const svgUrl = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" }));

      const c = document.createElement("canvas");
      c.width = c.height = PNG;
      const g = c.getContext("2d");
      g.imageSmoothingQuality = "high";
      g.drawImage(await loadImg("assets/base.webp"), 0, 0, PNG, PNG);
      for (const r of document.querySelectorAll(".world .raster")) if (r.style.display !== "none") g.drawImage(await loadImg(r.src), 0, 0, PNG, PNG);
      g.drawImage(await loadImg(svgUrl), 0, 0, PNG, PNG);
      URL.revokeObjectURL(svgUrl);
      c.toBlob((b) => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(b); a.download = "rockport-map.png";
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      }, "image/png");
    } catch (err) {
      console.error(err);
      alert("Could not export the map in this browser.");
    } finally {
      svg.style.setProperty("--u", keep.u);
      vp.classList.toggle("z1", keep.z1); vp.classList.toggle("z2", keep.z2);
      btn.disabled = false;
    }
  });

  new ResizeObserver(layout).observe(vp);
  layout();
  apply();
})();
