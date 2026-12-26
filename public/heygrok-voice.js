/* Oggi · /HeyGrok — the night sky behind every view, and the car on the main page.
   The car's red light bar sweeps back and forth like a night-patrol scanner, and it "talks":
   each word of a line flares the bar from the middle out while the words appear.
   Sound is off until Eric taps Hear it (the browser's own voice reads the line); Voice picks any voice the device has.
   window.HeyGrokVoice.mount(el, { title, eyebrow, lines: [{ text, speak? }] }) -> stop() */
(function () {
  "use strict";
  const still = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const NS = "http://www.w3.org/2000/svg";
  const sv = (tag, attrs, ...kids) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v); for (const k of kids) el.append(k); return el; };
  const ht = (tag, attrs, ...kids) => { const el = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) { if (k === "class") el.className = v; else if (k === "text") el.textContent = v; else if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v); } for (const k of kids) if (k) el.append(k); return el; };

  // ---------- the sky: twinkling stars, a few in purple, blue and gold ----------
  function sky() {
    if (document.getElementById("hg-sky")) return;
    const cv = ht("canvas", { id: "hg-sky", "aria-hidden": "true" }), cx = cv.getContext("2d");
    document.body.prepend(ht("div", { class: "hg-nebula", "aria-hidden": "true" }), cv);
    let stars = [];
    const size = () => {
      const d = Math.min(window.devicePixelRatio || 1, 2); cv.width = innerWidth * d; cv.height = innerHeight * d;
      stars = Array.from({ length: Math.round(innerWidth * innerHeight / 5000) }, () => ({ x: Math.random() * cv.width, y: Math.random() * cv.height, r: (Math.random() * 1.3 + .3) * d, p: Math.random() * 6.28, s: Math.random() * .02 + .005, c: Math.random() < .12 ? ["#9b6bff", "#3cc8ff", "#f6c343"][Math.floor(Math.random() * 3)] : "#ffffff" }));
    };
    const draw = () => { cx.clearRect(0, 0, cv.width, cv.height); for (const s of stars) { s.p += s.s; cx.globalAlpha = .35 + .65 * Math.abs(Math.sin(s.p)); cx.fillStyle = s.c; cx.beginPath(); cx.arc(s.x, s.y, s.r, 0, 6.28); cx.fill(); } };
    const tick = () => { if (!document.hidden) draw(); if (!still()) requestAnimationFrame(tick); };
    addEventListener("resize", () => { size(); if (still()) draw(); });
    size(); tick();
  }

  // ---------- the car, drawn here (an original sleek electric car, seen from the front) ----------
  const N = 16; // segments in the light bar
  function car() {
    const defs = sv("defs", {},
      sv("linearGradient", { id: "hgBody", x1: "0", y1: "0", x2: "0", y2: "1" }, sv("stop", { offset: "0", "stop-color": "#2a2740" }), sv("stop", { offset: ".55", "stop-color": "#121019" }), sv("stop", { offset: "1", "stop-color": "#07060d" })),
      sv("linearGradient", { id: "hgGlass", x1: "0", y1: "0", x2: "0", y2: "1" }, sv("stop", { offset: "0", "stop-color": "#3cc8ff", "stop-opacity": ".28" }), sv("stop", { offset: ".5", "stop-color": "#9b6bff", "stop-opacity": ".16" }), sv("stop", { offset: "1", "stop-color": "#07060d", "stop-opacity": ".9" })),
      sv("linearGradient", { id: "hgRoad", x1: "0", y1: "0", x2: "0", y2: "1" }, sv("stop", { offset: "0", "stop-color": "#9b6bff", "stop-opacity": ".0" }), sv("stop", { offset: "1", "stop-color": "#9b6bff", "stop-opacity": ".55" })),
      sv("radialGradient", { id: "hgPool", cx: ".5", cy: ".5", r: ".5" }, sv("stop", { offset: "0", "stop-color": "#ef3b3b", "stop-opacity": ".75" }), sv("stop", { offset: "1", "stop-color": "#ef3b3b", "stop-opacity": "0" })),
      sv("filter", { id: "hgGlow", x: "-50%", y: "-200%", width: "200%", height: "500%" }, sv("feGaussianBlur", { stdDeviation: "5", result: "b" }), sv("feMerge", {}, sv("feMergeNode", { in: "b" }), sv("feMergeNode", { in: "SourceGraphic" }))));
    const s = sv("svg", { viewBox: "0 0 600 300", class: "hg-car", role: "img", "aria-label": "A sleek car at night with a red light bar sweeping across its nose" }, defs);
    // the road: a horizon glow, lines running to it, and lane dashes rushing toward you
    s.append(sv("rect", { x: "0", y: "150", width: "600", height: "150", fill: "url(#hgRoad)", opacity: ".35" }));
    s.append(sv("line", { x1: "0", y1: "150", x2: "600", y2: "150", stroke: "#9b6bff", "stroke-width": "1.5", opacity: ".8", filter: "url(#hgGlow)" }));
    for (const [x1, x2] of [[300, -260], [300, 860], [300, 60], [300, 540]]) s.append(sv("line", { x1, y1: "150", x2, y2: "300", stroke: x2 < 0 || x2 > 600 ? "#3cc8ff" : "#9b6bff", "stroke-width": "1.2", opacity: ".45" }));
    const lane = sv("line", { x1: "300", y1: "150", x2: "300", y2: "300", class: "hg-lane", stroke: "#f6c343", "stroke-width": "3", opacity: ".55" });
    s.append(lane);
    const pool = sv("ellipse", { cx: "300", cy: "268", rx: "210", ry: "22", fill: "url(#hgPool)", opacity: ".2" });
    s.append(sv("ellipse", { cx: "300", cy: "262", rx: "250", ry: "14", fill: "#000", opacity: ".7" }), pool);
    // body: wheels, lower body, hood, glass, roof
    s.append(sv("rect", { x: "92", y: "212", width: "62", height: "50", rx: "10", fill: "#050409" }), sv("rect", { x: "446", y: "212", width: "62", height: "50", rx: "10", fill: "#050409" }));
    s.append(sv("path", { d: "M70 236 C66 206 74 178 104 164 L180 140 L420 140 L496 164 C526 178 534 206 530 236 C470 248 130 248 70 236 Z", fill: "url(#hgBody)", stroke: "#9b6bff", "stroke-opacity": ".55", "stroke-width": "1.4" }));
    s.append(sv("path", { d: "M182 141 L214 82 C220 72 230 68 244 68 L356 68 C370 68 380 72 386 82 L418 141 Z", fill: "url(#hgGlass)", stroke: "#3cc8ff", "stroke-opacity": ".55", "stroke-width": "1.2" }));
    s.append(sv("path", { d: "M228 70 C262 62 338 62 372 70", fill: "none", stroke: "#f2efff", "stroke-opacity": ".35", "stroke-width": "1.2" }));
    // a thin light strip across the brow, and the hood line
    s.append(sv("path", { d: "M112 168 C200 156 400 156 488 168", fill: "none", stroke: "#3cc8ff", "stroke-width": "2.2", opacity: ".8", filter: "url(#hgGlow)" }));
    s.append(sv("path", { d: "M182 141 C240 150 360 150 418 141", fill: "none", stroke: "#f2efff", "stroke-opacity": ".12", "stroke-width": "1" }));
    // the light bar slot and its segments
    s.append(sv("rect", { x: "178", y: "190", width: "244", height: "22", rx: "11", fill: "#020203", stroke: "#2a2740", "stroke-width": "1.5" }));
    const g = sv("g", { filter: "url(#hgGlow)" }), segs = [];
    for (let i = 0; i < N; i++) { const r = sv("rect", { x: String(186 + i * 14.4), y: "195", width: "11", height: "12", rx: "2.5", fill: "#ef3b3b", opacity: ".08" }); segs.push(r); g.append(r); }
    s.append(g);
    return { el: s, segs, pool, lane };
  }

  // ---------- the light: a sweep with a fading tail, plus a voice that flares from the middle ----------
  function mount(host, opts) {
    sky();
    const lines = (opts.lines || []).filter((l) => l && l.text);
    const c = car(), line = ht("p", { class: "hg-line", "aria-live": "polite" });
    const hear = ht("button", { class: "hg-btn", type: "button", "aria-pressed": "false", text: "Hear it" });
    const next = ht("button", { class: "hg-btn", type: "button", text: "Next line" });
    const canTalk = "speechSynthesis" in window && typeof SpeechSynthesisUtterance === "function";
    if (!canTalk) hear.hidden = true;
    // Voices: whatever this phone or computer has, English first. The pick is remembered on this device.
    const pick = ht("select", { class: "hg-pick", "aria-label": "Voice" }), pickBox = ht("label", { class: "hg-pickbox", hidden: "" }, ht("span", { text: "Voice" }), pick);
    let voices = [], chosen = null;
    const saved = () => { try { return localStorage.getItem("hg-voice"); } catch { return null; } };
    function fill() {
      if (!canTalk) return;
      const all = speechSynthesis.getVoices(); if (!all.length || all.length === voices.length) return;
      const en = all.filter((v) => /^en/i.test(v.lang)), rest = all.filter((v) => !/^en/i.test(v.lang));
      const sort = (a) => a.slice().sort((x, y) => x.lang.localeCompare(y.lang) || x.name.localeCompare(y.name));
      voices = [...sort(en), ...sort(rest)]; pick.textContent = "";
      pick.append(ht("option", { value: "", text: "This device's default" }));
      for (const [label, list] of [["English", sort(en)], ["Other languages", sort(rest)]]) if (list.length) {
        const g = ht("optgroup", { label }); for (const v of list) g.append(ht("option", { value: v.voiceURI, text: `${v.name} (${v.lang})` })); pick.append(g);
      }
      const want = saved(); chosen = voices.find((v) => v.voiceURI === want) || null; pick.value = chosen ? chosen.voiceURI : "";
      pickBox.hidden = false;
    }
    if (canTalk) { fill(); speechSynthesis.addEventListener("voiceschanged", fill); }
    pick.addEventListener("change", () => {
      chosen = voices.find((v) => v.voiceURI === pick.value) || null;
      try { if (chosen) localStorage.setItem("hg-voice", chosen.voiceURI); else localStorage.removeItem("hg-voice"); } catch { /* not saved, still used now */ }
      if (!sound) { sound = true; hear.setAttribute("aria-pressed", "true"); hear.textContent = "Sound on"; }
      say(idx); // hear the new voice say the current line
    });
    host.append(
      ht("div", { class: "hg-copy" }, opts.eyebrow ? ht("span", { class: "hg-eyebrow", text: opts.eyebrow }) : null, ht("h1", { class: "hg-title" }, ht("b", { text: opts.title || "HeyGrok" }))),
      ht("div", { class: "hg-stage" }, c.el),
      ht("div", { class: "hg-voice" }, line, ht("div", { class: "hg-ctl" }, hear, next, pickBox)));

    const lv = new Array(N).fill(0);
    let pos = 0, dir = 1, amp = 0, raf = 0, alive = true, idx = 0, timer = 0, words = [], shown = 0, sound = false, lastBoundary = 0;
    const calm = still();
    const paint = () => { let top = 0; for (let i = 0; i < N; i++) { const v = Math.min(1, lv[i]); top = Math.max(top, v); c.segs[i].setAttribute("opacity", String(.08 + .92 * v)); } c.pool.setAttribute("opacity", String(.12 + .6 * top * (.55 + amp * .45))); };
    let last = 0;
    function frame(t) {
      if (!alive) return;
      const dt = Math.min(50, t - (last || t)); last = t;
      const speed = .011 * (1 + amp * .8); // segments per ms
      pos += dir * speed * dt; if (pos > N - 1) { pos = N - 1; dir = -1; } else if (pos < 0) { pos = 0; dir = 1; }
      amp = Math.max(0, amp - dt * .0028);
      const mid = (N - 1) / 2;
      for (let i = 0; i < N; i++) {
        lv[i] = Math.max(0, lv[i] - dt * .0032);                       // the tail fades
        const d = Math.abs(i - pos); if (d < 1) lv[i] = Math.max(lv[i], 1 - d * .6); // the sweep lights its segment
        const reach = amp * (mid + 1), v = 1 - Math.abs(i - mid) / Math.max(.6, reach); // the voice: middle out
        if (amp > .02 && v > 0) lv[i] = Math.max(lv[i], v * amp);
      }
      paint();
      raf = requestAnimationFrame(frame);
    }
    function flare(strength) { amp = Math.min(1, amp + (strength || .85)); if (calm) { for (let i = 0; i < N; i++) lv[i] = 1 - Math.abs(i - (N - 1) / 2) / N * 1.6; paint(); } }

    function show(n) { shown = n; line.textContent = ""; words.forEach((w, k) => line.append(ht("span", { class: k < n ? "on" : "", text: w + (k < words.length - 1 ? " " : "") }))); }
    function say(k) {
      clearTimeout(timer); if (!lines.length) return;
      idx = (k + lines.length) % lines.length; const l = lines[idx];
      words = l.text.split(/\s+/).filter(Boolean);
      if (calm) { show(words.length); flare(); }
      else { show(0); step(); }
      if (sound && canTalk) talk(l.speak || l.text);
    }
    function step() { // a word every ~260 ms, unless the voice is reading and setting the pace
      if (!alive) return;
      if (sound && Date.now() - lastBoundary < 900) { timer = setTimeout(step, 200); return; }
      if (shown < words.length) { show(shown + 1); flare(.75 + Math.random() * .25); timer = setTimeout(step, /[.,:!?”]$/.test(words[shown - 1]) ? 420 : 240); }
      else timer = setTimeout(() => say(idx + 1), sound ? 12000 : 3600); // with sound on, the voice ending moves on sooner
    }
    function talk(text) {
      try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text.replace(/[“”]/g, "")); u.rate = 1.02; u.pitch = .9; if (chosen) { u.voice = chosen; u.lang = chosen.lang; }
        u.onboundary = (ev) => { if (ev.name && ev.name !== "word") return; lastBoundary = Date.now(); if (shown < words.length) show(shown + 1); flare(.9); };
        u.onend = () => { if (!alive) return; show(words.length); clearTimeout(timer); timer = setTimeout(() => say(idx + 1), 2600); };
        speechSynthesis.speak(u);
      } catch { /* no voice on this phone; the words still appear */ }
    }
    hear.addEventListener("click", () => { sound = !sound; hear.setAttribute("aria-pressed", String(sound)); hear.textContent = sound ? "Sound on" : "Hear it"; if (!sound && canTalk) speechSynthesis.cancel(); say(idx); });
    next.addEventListener("click", () => say(idx + 1));

    if (calm) { lv.fill(0); pos = (N - 1) / 2; }
    else raf = requestAnimationFrame(frame);
    say(0);
    const vis = () => { if (document.hidden && canTalk) speechSynthesis.cancel(); };
    document.addEventListener("visibilitychange", vis);
    return () => { alive = false; cancelAnimationFrame(raf); clearTimeout(timer); document.removeEventListener("visibilitychange", vis); if (canTalk) { speechSynthesis.removeEventListener("voiceschanged", fill); speechSynthesis.cancel(); } };
  }
  window.HeyGrokVoice = { mount, sky };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", sky); else sky();
})();
