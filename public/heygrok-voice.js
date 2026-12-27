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

  // ---------- the car, drawn here: an original low hypercar seen from the front ----------
  // A big glass canopy, fenders that rise to sharp peaks, thin blue-white light blades that run down
  // each fender and sweep in toward the nose, a dark sculpted nose, and two deep lower intakes.
  // The red light bar sits in a slot across the nose, under the light blades.
  const N = 16; // segments in the light bar
  let carN = 0;
  function car() {
    const id = "hgc" + (++carN) + "-", u = (k) => `url(#${id}${k})`;
    const defs = sv("defs", {},
      sv("linearGradient", { id: id + "body", x1: "0", y1: "0", x2: "0", y2: "1" }, sv("stop", { offset: "0", "stop-color": "#3a3850" }), sv("stop", { offset: ".35", "stop-color": "#1b1a26" }), sv("stop", { offset: "1", "stop-color": "#060509" })),
      sv("linearGradient", { id: id + "glass", x1: "0", y1: "0", x2: "0", y2: "1" }, sv("stop", { offset: "0", "stop-color": "#5d6b8c", "stop-opacity": ".55" }), sv("stop", { offset: ".45", "stop-color": "#1a1d2c", "stop-opacity": ".95" }), sv("stop", { offset: "1", "stop-color": "#07060d" })),
      sv("linearGradient", { id: id + "road", x1: "0", y1: "0", x2: "0", y2: "1" }, sv("stop", { offset: "0", "stop-color": "#9b6bff", "stop-opacity": "0" }), sv("stop", { offset: "1", "stop-color": "#9b6bff", "stop-opacity": ".55" })),
      sv("radialGradient", { id: id + "pool", cx: ".5", cy: ".5", r: ".5" }, sv("stop", { offset: "0", "stop-color": "#ef3b3b", "stop-opacity": ".75" }), sv("stop", { offset: "1", "stop-color": "#ef3b3b", "stop-opacity": "0" })),
      sv("pattern", { id: id + "weave", width: "6", height: "6", patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, sv("rect", { width: "6", height: "6", fill: "#121119" }), sv("rect", { width: "3", height: "3", fill: "#1c1b27" }), sv("rect", { x: "3", y: "3", width: "3", height: "3", fill: "#1c1b27" })),
      sv("filter", { id: id + "glow", x: "-50%", y: "-200%", width: "200%", height: "500%" }, sv("feGaussianBlur", { stdDeviation: "4", result: "b" }), sv("feMerge", {}, sv("feMergeNode", { in: "b" }), sv("feMergeNode", { in: "SourceGraphic" }))));
    const s = sv("svg", { viewBox: "0 0 600 300", class: "hg-car", role: "img", "aria-label": "A low futuristic car at night, with blue-white light blades and a red light bar sweeping across its nose" }, defs);
    // the road: a horizon glow, lines running to it, and lane dashes rushing toward you
    s.append(sv("rect", { x: "0", y: "150", width: "600", height: "150", fill: u("road"), opacity: ".35" }));
    s.append(sv("line", { x1: "0", y1: "150", x2: "600", y2: "150", stroke: "#9b6bff", "stroke-width": "1.5", opacity: ".8", filter: u("glow") }));
    for (const [x1, x2] of [[300, -260], [300, 860], [300, 60], [300, 540]]) s.append(sv("line", { x1, y1: "150", x2, y2: "300", stroke: x2 < 0 || x2 > 600 ? "#3cc8ff" : "#9b6bff", "stroke-width": "1.2", opacity: ".45" }));
    const lane = sv("line", { x1: "300", y1: "150", x2: "300", y2: "300", class: "hg-lane", stroke: "#f6c343", "stroke-width": "3", opacity: ".55" });
    s.append(lane);
    const pool = sv("ellipse", { cx: "300", cy: "272", rx: "220", ry: "20", fill: u("pool"), opacity: ".2" });
    s.append(sv("ellipse", { cx: "300", cy: "268", rx: "262", ry: "13", fill: "#000", opacity: ".75" }), pool);
    // tyres, just showing under the body
    s.append(sv("rect", { x: "58", y: "222", width: "48", height: "46", rx: "9", fill: "#040307" }), sv("rect", { x: "494", y: "222", width: "48", height: "46", rx: "9", fill: "#040307" }));
    // the body: wide and low, fenders peaking high on each side, dipping to the canopy and down to the nose
    const body = "M52 252 C46 214 54 168 78 134 C92 112 112 98 132 96 C146 95 156 104 166 118 C176 132 186 140 204 142 L396 142 C414 140 424 132 434 118 C444 104 454 95 468 96 C488 98 508 112 522 134 C546 168 554 214 548 252 C420 262 180 262 52 252 Z";
    s.append(sv("path", { d: body, fill: u("body"), stroke: "#9b6bff", "stroke-opacity": ".5", "stroke-width": "1.3" }));
    // the canopy: one big dark bubble of glass, with a soft highlight along its top
    s.append(sv("path", { d: "M164 144 C170 108 206 84 300 82 C394 84 430 108 436 144 Z", fill: u("glass"), stroke: "#3cc8ff", "stroke-opacity": ".35", "stroke-width": "1.1" }));
    s.append(sv("path", { d: "M206 104 C240 90 360 90 394 104", fill: "none", stroke: "#f2efff", "stroke-opacity": ".3", "stroke-width": "1.4" }));
    // the nose: a woven dark panel that comes to a soft point in the middle
    s.append(sv("path", { d: "M150 168 C200 160 250 158 300 162 C350 158 400 160 450 168 L420 204 C380 210 340 214 300 222 C260 214 220 210 180 204 Z", fill: u("weave"), stroke: "#2f2d40", "stroke-width": "1" }));
    s.append(sv("path", { d: "M204 144 C240 152 280 158 300 162 C320 158 360 152 396 144", fill: "none", stroke: "#f2efff", "stroke-opacity": ".14", "stroke-width": "1.2" }));
    s.append(sv("path", { d: "M70 250 C200 258 400 258 530 250", fill: "none", stroke: "#3cc8ff", "stroke-opacity": ".25", "stroke-width": "1.2" }));
    s.append(sv("path", { d: "M300 162 L300 214", stroke: "#f2efff", "stroke-opacity": ".07", "stroke-width": "1" }));
    // fender shoulders catching light
    s.append(sv("path", { d: "M84 138 C100 112 118 100 134 100", fill: "none", stroke: "#f2efff", "stroke-opacity": ".22", "stroke-width": "1.5" }), sv("path", { d: "M516 138 C500 112 482 100 466 100", fill: "none", stroke: "#f2efff", "stroke-opacity": ".22", "stroke-width": "1.5" }));
    // the light blades: down the inside of each fender, then sweeping in along the nose
    const blades = sv("g", { filter: u("glow"), class: "hg-blades" });
    blades.append(sv("path", { d: "M118 122 C114 150 116 176 130 196 L214 214", fill: "none", stroke: "#e6f6ff", "stroke-width": "3", "stroke-linecap": "round" }));
    blades.append(sv("path", { d: "M482 122 C486 150 484 176 470 196 L386 214", fill: "none", stroke: "#e6f6ff", "stroke-width": "3", "stroke-linecap": "round" }));
    blades.append(sv("path", { d: "M124 128 C121 152 123 174 135 191", fill: "none", stroke: "#3cc8ff", "stroke-width": "1.4", opacity: ".8" }), sv("path", { d: "M476 128 C479 152 477 174 465 191", fill: "none", stroke: "#3cc8ff", "stroke-width": "1.4", opacity: ".8" }));
    s.append(blades);
    // the lower intakes: two deep openings with slats, split by a centre pillar
    for (const x of [82, 318]) {
      s.append(sv("path", { d: `M${x} 236 L${x + 200} 236 L${x + 196} 258 L${x + 6} 258 Z`, fill: "#030205", stroke: "#2a2838", "stroke-width": "1.2" }));
      for (let k = 1; k < 4; k++) s.append(sv("line", { x1: String(x + 8), y1: String(236 + k * 5.5), x2: String(x + 192), y2: String(236 + k * 5.5), stroke: "#1d1b28", "stroke-width": "1.2" }));
    }
    s.append(sv("path", { d: "M282 236 L318 236 L314 258 L286 258 Z", fill: "#15141d" }));
    // the light bar slot and its segments
    s.append(sv("rect", { x: "196", y: "220", width: "208", height: "13", rx: "6.5", fill: "#020203", stroke: "#2a2740", "stroke-width": "1.2" }));
    const g = sv("g", { filter: u("glow") }), segs = [];
    for (let i = 0; i < N; i++) { const r = sv("rect", { x: String(201.5 + i * 12.4), y: "223", width: "9.4", height: "7", rx: "2", fill: "#ef3b3b", opacity: ".08" }); segs.push(r); g.append(r); }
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
    const saved = () => { try { return localStorage.getItem("hg-voice2"); } catch { return null; } }; // null = never picked, "" = device default on purpose
    function fill() {
      if (!canTalk) return;
      const all = speechSynthesis.getVoices(); if (!all.length || all.length === voices.length) return;
      // Smoothest first: neural/natural/premium/enhanced voices, then Google's online voices, British men over others.
      // The novelty voices (Zarvox, Bubbles and friends) sink to the bottom; they are the robotic ones.
      const score = (v) => (/natural|neural|premium|enhanced|siri/i.test(v.name) ? 100 : 0) + (/^google uk english male$/i.test(v.name) ? 70 : /^google/i.test(v.name) ? 45 : 0)
        + (/^en[-_]GB/i.test(v.lang) ? 20 : /^en/i.test(v.lang) ? 10 : 0) + (/daniel|arthur|oliver|george|ryan|thomas|jamie|malcolm|guy|christopher|andrew|brian|evan|nathan|\bmale\b/i.test(v.name) ? 8 : 0)
        - (/zarvox|trinoids|whisper|wobble|bubbles|bells|boing|bahh|bad news|good news|jester|organ|superstar|cellos|albert|fred|junior|ralph|grandpa|grandma|rocko|eddy|flo|reed|sandy|shelley/i.test(v.name) ? 200 : 0) + (v.localService === false ? 5 : 0);
      const en = all.filter((v) => /^en/i.test(v.lang)), rest = all.filter((v) => !/^en/i.test(v.lang));
      const sort = (a) => a.slice().sort((x, y) => x.lang.localeCompare(y.lang) || x.name.localeCompare(y.name));
      const best = en.slice().sort((x, y) => score(y) - score(x)).filter((v) => score(v) > 0).slice(0, 6);
      voices = all; pick.textContent = "";
      pick.append(ht("option", { value: "", text: "This device's default" }));
      for (const [label, list] of [["Smoothest on this device", best], ["All English voices", sort(en)], ["Other languages", sort(rest)]]) if (list.length) {
        const g = ht("optgroup", { label }); for (const v of list) g.append(ht("option", { value: v.voiceURI, text: `${v.name} (${v.lang})` })); pick.append(g);
      }
      const want = saved();
      chosen = voices.find((v) => v.voiceURI === want) || (want === "" ? null : best[0] || null);
      pick.value = chosen ? chosen.voiceURI : "";
      pickBox.hidden = false;
    }
    if (canTalk) { fill(); speechSynthesis.addEventListener("voiceschanged", fill); }
    pick.addEventListener("change", () => {
      chosen = voices.find((v) => v.voiceURI === pick.value) || null;
      try { localStorage.setItem("hg-voice2", chosen ? chosen.voiceURI : ""); } catch { /* not saved, still used now */ }
      if (!sound) { sound = true; hear.setAttribute("aria-pressed", "true"); hear.textContent = "Sound on"; }
      say(idx); // hear the new voice say the current line
    });
    host.append(
      ht("div", { class: "hg-copy" }, opts.eyebrow ? ht("span", { class: "hg-eyebrow", text: opts.eyebrow }) : null, ht("h1", { class: "hg-title" + (opts.sub ? " long" : "") }, ht("b", { text: opts.title || "Curious Conversations" }), opts.sub ? ht("span", { class: "with", text: " " + opts.sub }) : null)),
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
        const u = new SpeechSynthesisUtterance(text.replace(/[“”]/g, "")); u.rate = 1; u.pitch = 1; // the voice as recorded: bending pitch is what made it sound robotic if (chosen) { u.voice = chosen; u.lang = chosen.lang; }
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
  // ---------- a moving thumbnail for a talk with no picture yet: rings in its realm's colour round its first letter ----------
  function orbit(cv, letter, hue) {
    let raf = 0, on = true, t0 = 0, seen = true, last = -1;
    const io = window.IntersectionObserver ? new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && on && !raf) raf = requestAnimationFrame(tick); }) : null;
    function draw(t) {
      const r = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth || 260, h = cv.clientHeight || 260;
      if (cv.width !== Math.round(w * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
      const g = cv.getContext("2d"); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h);
      const cx = w / 2, cy = h / 2, R = Math.min(w, h) * .36;
      for (let k = 0; k < 3; k++) {
        const tilt = k * Math.PI / 3 + t * .15, a = t * (0.9 + k * .35) + k * 2;
        g.save(); g.translate(cx, cy); g.rotate(tilt);
        g.strokeStyle = hue; g.globalAlpha = .35; g.lineWidth = 1.2; g.beginPath(); g.ellipse(0, 0, R, R * .36, 0, 0, 7); g.stroke();
        g.globalAlpha = 1; g.fillStyle = k === 1 ? "#ffffff" : hue; g.shadowColor = hue; g.shadowBlur = 12;
        g.beginPath(); g.arc(Math.cos(a) * R, Math.sin(a) * R * .36, 3.6, 0, 7); g.fill(); g.restore();
      }
      g.shadowColor = hue; g.shadowBlur = 24; g.fillStyle = "#f2efff"; g.textAlign = "center"; g.textBaseline = "middle";
      g.font = `700 ${Math.round(R * .9)}px "sans-serif-condensed", "Roboto Condensed", "Arial Narrow", sans-serif`; g.fillText(letter, cx, cy + 2); g.shadowBlur = 0;
    }
    function tick(now) { raf = 0; if (!on) return; if (!t0) t0 = now; if (now - last > 40) { last = now; draw((now - t0) / 1000); } if (seen && !still()) raf = requestAnimationFrame(tick); }
    if (io) io.observe(cv); raf = requestAnimationFrame(tick);
    return () => { on = false; cancelAnimationFrame(raf); if (io) io.disconnect(); };
  }

  // ---------- the drive-off: the car squats, then races down a tunnel of stars into a portal in the talk's colour ----------
  // launch(hue) resolves once the portal fills the screen, with finish() to fade it away over the opened talk.
  function launch(hue) {
    return new Promise((done) => {
      if (still()) { done(() => {}); return; }
      const ov = ht("div", { class: "hg-launch", "aria-hidden": "true" }), cv = ht("canvas", { class: "hg-warp" }), c = car(), flash = ht("div", { class: "hg-portal" });
      ov.style.setProperty("--realm", hue); c.el.setAttribute("class", "hg-car hg-go");
      c.segs.forEach((r) => { r.setAttribute("opacity", "1"); r.setAttribute("fill", hue); });
      ov.append(cv, flash, c.el); document.body.append(ov);
      const g = cv.getContext("2d"), d = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = innerWidth * d; cv.height = innerHeight * d;
      const W = cv.width, H = cv.height, cx = W / 2, cy = H * .42;
      const stars = Array.from({ length: 260 }, () => ({ a: Math.random() * 6.283, z: Math.random() * .9 + .1, c: Math.random() < .35 ? hue : "#ffffff" }));
      let t0 = 0, raf = 0, sent = false;
      function frame(now) {
        if (!t0) t0 = now; const t = now - t0, sp = t < 180 ? 0.0002 : Math.min(.0035, .0002 + (t - 180) * .000006);
        g.fillStyle = "rgba(7,6,13,.35)"; g.fillRect(0, 0, W, H);
        for (const s of stars) {
          const z0 = s.z; s.z -= sp * 16; if (s.z <= .02) { s.z = 1; s.a = Math.random() * 6.283; continue; }
          const k = Math.max(W, H) * .06, p0 = k / z0, p1 = k / s.z;
          g.strokeStyle = s.c; g.globalAlpha = Math.min(1, (1 - s.z) * 1.4); g.lineWidth = d * (1.4 - s.z);
          g.beginPath(); g.moveTo(cx + Math.cos(s.a) * p0, cy + Math.sin(s.a) * p0); g.lineTo(cx + Math.cos(s.a) * p1, cy + Math.sin(s.a) * p1); g.stroke();
        }
        g.globalAlpha = 1;
        if (t > 1300 && !sent) { sent = true; done(finish); }
        if (t < 2400) raf = requestAnimationFrame(frame);
      }
      function finish() { ov.classList.add("out"); setTimeout(() => { cancelAnimationFrame(raf); ov.remove(); }, 520); }
      raf = requestAnimationFrame(frame);
      setTimeout(() => { if (!sent) { sent = true; done(finish); } }, 1700); // in case frames stall
    });
  }
  window.HeyGrokVoice = { mount, sky, orbit, launch };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", sky); else sky();
})();
