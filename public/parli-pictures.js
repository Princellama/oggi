/* Oggi · /parli pictures. Each one is real maths, not an illustration of it.
   window.ParliPictures[name] = { thumb(canvas), mount(el) -> stop() } */
(function () {
  "use strict";
  const GOLD = "#F2C66D", PALE = "#EDEBE4", DIM = "#8B93A0", BLUE = "#7EC3E6", ROSE = "#F0A58C";
  const still = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const FONT = '13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  function fit(cv) {
    const w = cv.clientWidth || 116, h = cv.clientHeight || 128, r = Math.min(3, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
    const g = cv.getContext("2d"); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); g.font = FONT; g.lineCap = "round";
    return { g, w, h };
  }
  const el = (t, a, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(a || {})) { if (n === "text") e.textContent = v; else if (n.startsWith("on")) e.addEventListener(n.slice(2), v); else e.setAttribute(n, v); } e.append(...k); return e; };
  function frame(host, label) {
    const cv = el("canvas", { role: "img", "aria-label": label }), ctl = el("div", { class: "ctl" }), say = el("p", { class: "say", "aria-live": "polite" });
    host.append(el("div", { class: "pic" }, cv, ctl)); ctl.append(say);
    return { cv, ctl, say };
  }
  function watch(cv, draw) { if (!window.ResizeObserver) { draw(); return () => {}; } const o = new ResizeObserver(() => draw()); o.observe(cv); return () => o.disconnect(); }

  // ---------- primes: the staircase, rebuilt from the zeros ----------
  const Z = [14.134725, 21.02204, 25.010858, 30.424876, 32.935062, 37.586178, 40.918719, 43.327073, 48.00515, 49.773832, 52.970321, 56.446248, 59.347044, 60.831779, 65.112544, 67.079811, 69.546402, 72.067158, 75.704691, 77.144840, 79.337375, 82.910381, 84.735493, 87.425275, 88.809111, 92.491899, 94.651344, 95.870634, 98.831194, 101.317851];
  const X0 = 2, X1 = 40, steps = [];
  for (let n = 2, s = 0; n <= X1; n++) { let p = 2; while (n % p) p++; let m = n; while (m % p === 0) m /= p; if (m === 1) { s += Math.log(p); steps.push([n, s]); } }
  const wave = (x, b, y) => 2 * Math.pow(x, b) * (b * Math.cos(y * Math.log(x)) + y * Math.sin(y * Math.log(x))) / (b * b + y * y);
  function curve(x, n, off) {
    let v = x - Math.log(2 * Math.PI) - 0.5 * Math.log(1 - 1 / (x * x));
    for (let i = 0; i < n; i++) v -= off && i === 0 ? wave(x, 0.95, Z[0]) + wave(x, 0.05, Z[0]) : wave(x, 0.5, Z[i]);
    return v;
  }
  function drawPrimes(cv, n, off, small) {
    const { g, w, h } = fit(cv), L = small ? 8 : 16, R = w - L, T = small ? 14 : 22, B = h - (small ? 14 : 30), hi = small ? 24 : X1;
    const px = (x) => L + (x - X0) / (hi - X0) * (R - L), py = (v) => B - v / (hi + 2) * (B - T);
    g.strokeStyle = small ? "#6C7583" : PALE; g.lineWidth = small ? 1.5 : 2; g.beginPath(); g.moveTo(px(X0), py(0));
    let prev = 0; for (const [x, s] of steps) { if (x > hi) break; g.lineTo(px(x), py(prev)); g.lineTo(px(x), py(s)); prev = s; } g.lineTo(px(hi), py(prev)); g.stroke();
    g.strokeStyle = off ? ROSE : GOLD; g.lineWidth = small ? 1.8 : 2.2; g.beginPath();
    const N = Math.round(R - L); for (let i = 0; i <= N; i++) { const x = X0 + 0.02 + (hi - X0 - 0.02) * i / N, y = py(curve(x, n, off)); i ? g.lineTo(px(x), y) : g.moveTo(px(x), y); } g.stroke();
    if (small) return;
    g.fillStyle = DIM; g.textAlign = "center"; for (const p of [2, 5, 11, 17, 23, 29, 37]) g.fillText(p, px(p), h - 10);
    g.textAlign = "left"; g.fillStyle = PALE; g.fillText("Stairs: the primes", L, 20); g.fillStyle = off ? ROSE : GOLD; g.fillText("Curve: the zeros you've added", L, 39);
  }
  const primes = {
    thumb: (cv) => drawPrimes(cv, 12, false, true),
    mount(host) {
      const { cv, ctl, say } = frame(host, "A staircase that climbs at the primes, with a curve built from zeta zeros drawn over it");
      let n = 0, off = false, timer = 0, ac = null, voices = [];
      const lab = el("span"), range = el("input", { type: "range", min: 0, max: 30, value: 0, oninput: () => { stop(); n = +range.value; up(); } });
      const play = el("button", { type: "button", text: "Add them one by one", onclick: () => { if (timer) return stop(); off = false; n = n >= 30 ? 0 : n; play.textContent = "Pause"; up(); timer = setInterval(() => { if (n >= 30) return stop(); n++; up(); }, still() ? 700 : 230); } });
      const hear = el("button", { type: "button", text: "Hear the chord", onclick: () => {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) { say.textContent = "This browser can't play sound."; return; }
        ac = ac || new AC(); ac.resume(); hush(); const k = Math.max(1, n), t = ac.currentTime;
        voices = Z.slice(0, k).map((y, i) => { const o = ac.createOscillator(), a = ac.createGain(); o.frequency.value = y * 14; const at = t + i * 0.09; a.gain.setValueAtTime(0, at); a.gain.linearRampToValueAtTime(0.28 / Math.sqrt(k) / (1 + i * 0.12), at + 0.05); a.gain.exponentialRampToValueAtTime(0.0001, at + 3.2); o.connect(a).connect(ac.destination); o.start(at); o.stop(at + 3.3); return o; });
      } });
      const move = el("button", { type: "button", "aria-pressed": "false", text: "Push one off the line", onclick: () => { stop(); off = !off; if (off && n < 1) n = 1; up(); } });
      function hush() { voices.forEach((o) => { try { o.stop(); } catch (e) {} }); voices = []; }
      function stop() { clearInterval(timer); timer = 0; play.textContent = "Add them one by one"; }
      function up() {
        range.value = n; lab.textContent = `Zeros added: ${n}`; move.setAttribute("aria-pressed", off); drawPrimes(cv, n, off);
        say.textContent = off ? "What if: the first zero has left the ½ line, and its mirror twin lands further right. Its wave swells as the numbers grow, and the curve swings away from the stairs."
          : n === 0 ? "With no zeros you get only the average climb. Add zeros and watch the stairs appear."
          : n < 10 ? "Each zero adds one wave. The curve is starting to bend toward the primes." : "The waves cancel on the flats and pile up at the jumps. No primes went in, yet the curve finds them.";
      }
      ctl.prepend(el("label", {}, lab, range), el("div", { class: "r" }, play, hear, move));
      const un = watch(cv, up); up();
      host.append(el("p", { class: "pic-note", text: "The stairs step up at each prime, and by the same amount again at its powers (4, 8, 9…). In the sound, each zero is one tone, scaled into hearing range." }));
      return () => { stop(); hush(); if (ac) ac.close(); un(); };
    },
  };

  // ---------- atom: look, and the cloud builds itself ----------
  // Hydrogen ground state: the distance follows r² e^(-2r), a sum of three exponentials.
  function look(rnd = Math.random) { const r = -Math.log((rnd() || 1e-9) * (rnd() || 1e-9) * (rnd() || 1e-9)) / 2, c = 2 * rnd() - 1, f = 2 * Math.PI * rnd(), s = Math.sqrt(1 - c * c); return [r * s * Math.cos(f), r * s * Math.sin(f)]; }
  function seeded(a) { return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }
  function drawAtom(cv, pts, last, inside, small) {
    const { g, w, h } = fit(cv), cx = w / 2, cy = h / 2, k = Math.min(w, h) / (small ? 6 : 7.2);
    g.fillStyle = BLUE; g.globalAlpha = small ? 0.6 : pts.length > 1500 ? 0.4 : 0.6;
    for (const [x, y] of pts) { g.beginPath(); g.arc(cx + x * k, cy + y * k, small ? 0.9 : 1.4, 0, 7); g.fill(); }
    g.globalAlpha = 1; g.fillStyle = ROSE; g.beginPath(); g.arc(cx, cy, small ? 3 : 4, 0, 7); g.fill();
    if (last) { const x = cx + last[0] * k, y = cy + last[1] * k; g.fillStyle = GOLD; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.strokeStyle = GOLD; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 11, 0, 7); g.stroke(); }
    if (inside) {
      g.fillStyle = "#14161C"; g.globalAlpha = .9; g.beginPath(); g.arc(cx, cy, 62, 0, 7); g.fill(); g.globalAlpha = 1; g.strokeStyle = DIM; g.stroke();
      [[-15, -8, ROSE, "P"], [15, -10, "#B9C0CA", "N"], [0, 17, ROSE, "P"], [-27, 17, "#B9C0CA", "N"]].forEach(([x, y, c, t]) => { g.fillStyle = c; g.beginPath(); g.arc(cx + x + 5, cy + y - 3, 14, 0, 7); g.fill(); g.fillStyle = "#14161C"; g.textAlign = "center"; g.fillText(t, cx + x + 5, cy + y + 1.5); });
    }
  }
  const atom = {
    thumb: (cv) => { const r = seeded(7); drawAtom(cv, Array.from({ length: 420 }, () => look(r)), null, false, true); },
    mount(host) {
      const { cv, ctl, say } = frame(host, "A nucleus with dots marking each place an electron was found");
      let pts = [], last = null, inside = false, raf = 0;
      const draw = () => drawAtom(cv, pts, last, inside);
      const tell = () => { say.textContent = inside ? "Zoomed into a nucleus: protons (P) set which element it is, and neutrons (N) help hold it together. This one is helium." : !pts.length ? "Before you look, the electron has no definite place. Take a look." : pts.length < 15 ? `Found it. ${pts.length} look${pts.length > 1 ? "s" : ""} so far, and no single one tells you where the next will be.` : `${pts.length.toLocaleString("en-US")} looks. No one spot was predictable, but the shape is: thick near the middle, thinning like fog.`; };
      const once = () => { inside = false; bIn.setAttribute("aria-pressed", "false"); last = look(); pts.push(last); draw(); tell(); };
      const many = () => { inside = false; bIn.setAttribute("aria-pressed", "false"); cancelAnimationFrame(raf); last = null; let left = Math.min(500, 6000 - pts.length); const go = () => { const n = still() ? left : Math.min(left, 12); for (let i = 0; i < n; i++) pts.push(look()); left -= n; draw(); if (left > 0) raf = requestAnimationFrame(go); else tell(); }; go(); };
      const bIn = el("button", { type: "button", "aria-pressed": "false", text: "Look inside the nucleus", onclick: () => { cancelAnimationFrame(raf); inside = !inside; bIn.setAttribute("aria-pressed", inside); draw(); tell(); } });
      ctl.prepend(el("div", { class: "r" }, el("button", { type: "button", text: "Look once", onclick: once }), el("button", { type: "button", text: "Look 500 times", onclick: many }), bIn, el("button", { type: "button", text: "Clear", onclick: () => { cancelAnimationFrame(raf); pts = []; last = null; draw(); tell(); } })));
      const un = watch(cv, draw); draw(); tell();
      host.append(el("p", { class: "pic-note", text: "The cloud is hydrogen's, with each look on a fresh atom. The nucleus is drawn far too big: to scale, you couldn't see it." }));
      return () => { cancelAnimationFrame(raf); un(); };
    },
  };

  // ---------- entangle: linked pairs, and every branch at once ----------
  function photon(g, x, y, s, r) {
    if (s == null) { const q = g.createLinearGradient(x, y - r, x, y + r); q.addColorStop(0, GOLD); q.addColorStop(1, BLUE); g.fillStyle = q; } else g.fillStyle = s ? GOLD : BLUE;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    if (s != null && r > 9) { g.strokeStyle = "#14161C"; g.lineWidth = 2.5; const d = s ? -1 : 1; g.beginPath(); g.moveTo(x, y - 7 * d); g.lineTo(x, y + 7 * d); g.moveTo(x - 5, y + 2 * d); g.lineTo(x, y + 7 * d); g.lineTo(x + 5, y + 2 * d); g.stroke(); }
  }
  function crystal(g, x, y, s) { g.strokeStyle = PALE; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * .7, y); g.lineTo(x, y + s); g.lineTo(x - s * .7, y); g.closePath(); g.stroke(); }
  function drawPair(cv, t, a, b, runs, match, small) {
    const { g, w, h } = fit(cv), cy = small ? h / 2 : 112, cx = w / 2, reach = w / 2 - (small ? 18 : 40), x = reach * t;
    g.strokeStyle = "#5B6470"; g.lineWidth = 1.4; g.setLineDash([3, 6]); g.beginPath(); g.moveTo(cx - x, cy); g.lineTo(cx + x, cy); g.stroke(); g.setLineDash([]);
    crystal(g, cx, cy, small ? 14 : 22); photon(g, cx - x, cy, a, small ? 9 : 17); photon(g, cx + x, cy, b, small ? 9 : 17);
    if (small) return;
    g.fillStyle = DIM; g.textAlign = "left"; g.fillText("Signal", 16, 24); g.textAlign = "right"; g.fillText("Idler", w - 16, 24); g.textAlign = "center"; g.fillText("Crystal", cx, cy + 44);
    const show = runs.slice(-Math.floor((w - 32) / 18)), y = h - 66, x0 = w / 2 - (show.length - 1) * 9;
    show.forEach(([p, q], i) => { photon(g, x0 + i * 18, y, p, 6); photon(g, x0 + i * 18, y + 22, q, 6); });
    if (show.length) { g.fillStyle = DIM; g.fillText("Every pair so far, signal above idler", w / 2, h - 14); }
  }
  function drawTree(cv, path) {
    const { g, w, h } = fit(cv), D = 6, top = 26, gap = (h - 60) / D, n = path.length;
    const at = (d, i) => [w * (i + .5) / 2 ** d, top + d * gap]; let mine = [0]; path.forEach((s) => mine.push(mine[mine.length - 1] * 2 + (s ? 0 : 1)));
    for (const own of [false, true]) for (let d = 0; d < n; d++) for (let i = 0; i < 2 ** d; i++) for (const c of [0, 1]) {
      const m = mine[d] === i && mine[d + 1] === i * 2 + c; if (m !== own) continue;
      const [x, y] = at(d, i), [X, Y] = at(d + 1, i * 2 + c); g.strokeStyle = m ? GOLD : "#4F5866"; g.lineWidth = m ? 3 : 1.2; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x, y + gap / 2, X, Y - gap / 2, X, Y); g.stroke();
    }
    for (let i = 0; i < 2 ** n; i++) { const [x, y] = at(n, i), m = mine[n] === i; g.fillStyle = m ? GOLD : DIM; g.beginPath(); g.arc(x, y, m ? 6 : 2.4, 0, 7); g.fill(); }
    g.fillStyle = GOLD; g.textAlign = "center"; const [ux, uy] = at(n, mine[n]); g.fillText("You", Math.max(18, Math.min(w - 18, ux)), uy + 22);
  }
  const entangle = {
    thumb: (cv) => drawPair(cv, 1, 1, 0, [], false, true),
    mount(host) {
      const { cv, ctl, say } = frame(host, "A crystal sending two linked photons to opposite sides");
      let mode = "pair", t = 0, a = null, b = null, runs = [], match = false, path = [], raf = 0, flying = false;
      const draw = () => mode === "pair" ? drawPair(cv, t, a, b, runs, match) : drawTree(cv, path);
      const rowP = el("div", { class: "r" }), rowT = el("div", { class: "r" });
      const send = el("button", { type: "button", text: "Send a pair", onclick: () => { cancelAnimationFrame(raf); a = b = null; flying = true; const t0 = performance.now(); const go = (now) => { t = still() ? 1 : Math.min(1, Math.max(0, (now - t0) / 900)); draw(); if (t < 1) raf = requestAnimationFrame(go); else { flying = false; tell(); btns(); } }; raf = requestAnimationFrame(go); tell(); btns(); } });
      const meas = el("button", { type: "button", text: "Measure the signal", onclick: () => { a = Math.random() < .5 ? 1 : 0; b = match ? a : 1 - a; runs.push([a, b]); draw(); tell(); btns(); } });
      const kind = el("button", { type: "button", text: "Pairs that match", "aria-pressed": "false", onclick: () => { cancelAnimationFrame(raf); flying = false; match = !match; kind.setAttribute("aria-pressed", match); runs = []; t = 0; a = b = null; draw(); tell(); btns(); } });
      const split = el("button", { type: "button", text: "Measure something", onclick: () => { path.push(Math.random() < .5 ? 1 : 0); draw(); tell(); btns(); } });
      const again = el("button", { type: "button", text: "Start over", onclick: () => { path = []; draw(); tell(); btns(); } });
      const m1 = el("button", { type: "button", text: "Linked photons", onclick: () => go("pair") }), m2 = el("button", { type: "button", text: "Many-worlds", onclick: () => go("tree") });
      function go(m) { mode = m; if (m === "tree") { cancelAnimationFrame(raf); if (flying) { flying = false; t = 1; } } draw(); tell(); btns(); }
      function btns() { rowP.hidden = mode !== "pair"; rowT.hidden = mode === "pair"; m1.setAttribute("aria-pressed", mode === "pair"); m2.setAttribute("aria-pressed", mode !== "pair"); meas.disabled = flying || t < 1 || a != null; meas.style.opacity = meas.disabled ? .45 : 1; split.disabled = path.length >= 6; split.style.opacity = split.disabled ? .45 : 1; }
      function tell() {
        const ups = runs.filter((r) => r[0]).length;
        say.textContent = mode === "tree" ? (!path.length ? "One you, one world. In this view a measurement doesn't pick an outcome. Every outcome happens, each in its own branch." : `${path.length} measurement${path.length > 1 ? "s" : ""}, ${2 ** path.length} branches. You remember only the gold path. The other branches each have a you who remembers theirs.`)
          : t === 0 && !flying ? "One photon goes into the crystal and two come out, sharing one state. Send a pair." : a == null ? "Both photons are still a blend of up and down. Neither has an answer yet." : `The signal came out ${a ? "up" : "down"}, so the idler ${match ? "matches" : "is the opposite"}. Linked ${runs.length} of ${runs.length}, yet the signal alone is a coin toss: ${ups} up, ${runs.length - ups} down.`;
      }
      rowP.append(send, meas, kind); rowT.append(split, again); ctl.prepend(el("div", { class: "r" }, m1, m2), rowP, rowT);
      const un = watch(cv, draw); draw(); tell(); btns();
      host.append(el("p", { class: "pic-note", text: "Both sides are measured at the same angle, which is when the link is perfect. Many-worlds is one interpretation among several, drawn here with two equal outcomes each time." }));
      return () => { cancelAnimationFrame(raf); un(); };
    },
  };
  // ---------- darkmatter: why galaxies spin too fast at the edges ----------
  // Visible matter is packed toward the middle, so stars far out should orbit slower and slower (like the outer planets).
  // Measured speeds stay flat instead. Adding an unseen halo of mass makes the sums work. Units are arbitrary but the shapes are real:
  // visible mass grows like an exponential disc, M(r) = 1 - (1 + r) e^-r; the halo adds v² = v0² (1 - atan(r/rc) rc/r).
  const vVis = (r) => Math.sqrt(Math.max(0, (1 - (1 + r) * Math.exp(-r)) / Math.max(r, .05)));
  const vHalo = (r) => Math.sqrt(Math.max(0, .26 * (1 - Math.atan(r / 1.6) * 1.6 / Math.max(r, .05))));
  const vAll = (r, m = 1) => Math.sqrt(vVis(r) ** 2 + m * vHalo(r) ** 2);
  const RMAX = 9;
  const disc = (() => { const r = seeded(23); return Array.from({ length: 520 }, () => { const rad = Math.min(RMAX, -Math.log(r() * r() + 1e-6) * 1.15 + .15), arm = Math.floor(r() * 2); return { rad, a0: arm * Math.PI + rad * .62 + (r() - .5) * .9, s: r() }; }); })();
  function drawGalaxy(cv, t, halo, small, curveTo) { // halo: how much unseen mass, 0 = none, 1 = what fits the measurements
    halo = halo === true ? 1 : +halo || 0;
    const { g, w, h } = fit(cv), gh = small ? h : Math.round(h * .56), cx = w / 2, cy = gh / 2, k = Math.min(w, gh) / 2 / RMAX * (small ? 1.05 : .95);
    if (halo) { const q = g.createRadialGradient(cx, cy, 0, cx, cy, RMAX * k * 1.15), al = Math.min(1.3, halo); q.addColorStop(0, `rgba(155,107,255,${.3 * al})`); q.addColorStop(.7, `rgba(155,107,255,${.1 * al})`); q.addColorStop(1, "rgba(155,107,255,0)"); g.fillStyle = q; g.beginPath(); g.arc(cx, cy, RMAX * k * 1.15, 0, 7); g.fill(); }
    const core = g.createRadialGradient(cx, cy, 0, cx, cy, k * 2.2); core.addColorStop(0, "rgba(255,240,210,.95)"); core.addColorStop(1, "rgba(255,240,210,0)"); g.fillStyle = core; g.beginPath(); g.arc(cx, cy, k * 2.2, 0, 7); g.fill();
    for (const p of disc) {
      const v = vAll(p.rad, halo), ang = p.a0 + t * v / p.rad * 1.6, x = cx + Math.cos(ang) * p.rad * k, y = cy + Math.sin(ang) * p.rad * k * .62;
      g.fillStyle = p.s < .15 ? BLUE : p.s < .22 ? GOLD : PALE; g.globalAlpha = .35 + .6 * (1 - p.rad / RMAX); g.beginPath(); g.arc(x, y, small ? .9 : 1.3, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    if (small) return;
    // the speed chart: what visible matter predicts, what's measured, and (with the halo) the model that fits
    const L = 46, R = w - 16, T = gh + 30, B = h - 34, px = (r) => L + r / RMAX * (R - L), py = (v) => B - v / .75 * (B - T), N = Math.round(R - L), upTo = curveTo == null ? RMAX : curveTo;
    g.strokeStyle = "#3A3F4A"; g.lineWidth = 1; g.beginPath(); g.moveTo(L, T - 6); g.lineTo(L, B); g.lineTo(R, B); g.stroke();
    g.fillStyle = DIM; g.textAlign = "left"; g.fillText("Orbit speed", 8, T - 12); g.textAlign = "right"; g.fillText("Distance from the centre →", R, h - 12);
    const line = (f, c, dash) => { g.strokeStyle = c; g.lineWidth = 2.2; g.setLineDash(dash || []); g.beginPath(); for (let i = 0; i <= N; i++) { const r = .05 + (upTo - .05) * i / N; i ? g.lineTo(px(r), py(f(r))) : g.moveTo(px(r), py(f(r))); } g.stroke(); g.setLineDash([]); };
    line(vVis, ROSE, [6, 5]);
    if (halo) line((r) => vAll(r, halo), GOLD);
    g.fillStyle = PALE; for (let r = 1.5; r <= RMAX; r += 1.25) { if (r > upTo) break; g.beginPath(); g.arc(px(r), py(vAll(r) + (((r * 7) % 3) - 1) * .012), 3, 0, 7); g.fill(); }
    const ly = B - 50; g.textAlign = "left"; g.fillStyle = ROSE; g.fillText("Visible matter alone", L + 40, ly); g.fillStyle = PALE; g.fillText("● Measured", L + 40, ly + 18); if (halo) { g.fillStyle = GOLD; g.fillText(`With a dark matter halo (${Math.round(halo * 100)}%)`, L + 40, ly + 36); }
  }
  const darkmatter = {
    thumb: (cv) => drawGalaxy(cv, 2, true, true),
    loop: null,
    mount(host) {
      const { cv, ctl, say } = frame(host, "A spiral galaxy turning, above a chart of star speeds against distance from its centre");
      let halo = 0, raf = 0, t = 0, last = 0;
      const lab = el("span"), range = el("input", { type: "range", min: 0, max: 150, step: 5, value: 0, oninput: () => set(+range.value / 100) });
      const b1 = el("button", { type: "button", text: "Visible matter only", onclick: () => set(0) });
      const b2 = el("button", { type: "button", text: "Just enough dark matter", onclick: () => set(1) });
      function set(m) { halo = m; range.value = Math.round(m * 100); lab.textContent = `Unseen mass in the halo: ${Math.round(m * 100)}% of what fits`; b1.setAttribute("aria-pressed", String(m === 0)); b2.setAttribute("aria-pressed", String(m === 1)); tell(); if (still()) draw(); }
      function tell() { say.textContent = halo === 0 ? "With only the stars and gas we can see, outer stars should orbit slower, like the outer planets. Watch them lag. The measured speeds (white dots) stay flat instead." : halo < .8 ? "Some unseen mass helps, but the outer stars still fall short of the measured speeds. Slide it higher." : halo <= 1.15 ? "That's it. With this much unseen mass in a halo around the galaxy, the gold curve runs through the measurements, as it does for galaxy after galaxy." : "Too much: now the outer stars would whip round faster than we measure. The real galaxy only fits one amount."; }
      const draw = () => drawGalaxy(cv, t, halo, false);
      const tick = (now) => { if (last) t += Math.min(50, now - last) / 1000; last = now; draw(); raf = requestAnimationFrame(tick); };
      cv.style.height = "420px";
      ctl.prepend(el("label", {}, lab, range), el("div", { class: "r" }, b1, b2)); set(0);
      const un = watch(cv, draw); if (still()) draw(); else raf = requestAnimationFrame(tick);
      host.append(el("p", { class: "pic-note", text: "The shapes follow real rotation curves, first measured in detail by Vera Rubin and Kent Ford in the 1970s. The numbers are scaled for the drawing." }));
      return () => { cancelAnimationFrame(raf); un(); };
    },
  };

  // ---------- moving thumbnails for the HeyGrok carousel: each one acts out its idea on a loop ----------
  // loop(cv) -> stop(). Draws about 24 times a second, only while the card is on screen, and holds still for reduced motion.
  function loop(cv, draw) {
    let raf = 0, on = true, t0 = 0, last = -1, seen = true;
    const io = window.IntersectionObserver ? new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && on && !raf) raf = requestAnimationFrame(tick); }) : null;
    function tick(now) {
      raf = 0; if (!on) return; if (!t0) t0 = now;
      if (now - last > 40) { last = now; draw((now - t0) / 1000); }
      if (seen && !still()) raf = requestAnimationFrame(tick);
    }
    if (io) io.observe(cv); raf = requestAnimationFrame(tick);
    return () => { on = false; cancelAnimationFrame(raf); if (io) io.disconnect(); };
  }
  // primes: the zeros go in one by one and the curve climbs onto the staircase, then it starts over
  primes.loop = (cv) => loop(cv, (t) => { const c = t % 8; drawPrimes(cv, Math.max(1, Math.min(30, Math.round(c / 6 * 30))), false, true); });
  // atom: each dot is one place the electron was found; the cloud fills in, then clears
  const cloud = (() => { const r = seeded(11); return Array.from({ length: 900 }, () => look(r)); })();
  atom.loop = (cv) => loop(cv, (t) => { const n = Math.max(1, Math.floor(Math.min(1, (t % 9) / 7) * cloud.length)); drawAtom(cv, cloud.slice(0, n), cloud[n - 1], false, true); });
  // entangle: a pair leaves the crystal undecided and is measured at the ends, always opposite
  entangle.loop = (cv) => loop(cv, (t) => { const k = Math.floor(t / 2.6), p = Math.min(1, (t % 2.6) / 1.8), a = k % 2; drawPair(cv, Math.max(.05, p), p < 1 ? null : a, p < 1 ? null : 1 - a, [], false, true); });
  // darkmatter: the galaxy turns with its halo glowing, outer stars keeping pace
  darkmatter.loop = (cv) => loop(cv, (t) => drawGalaxy(cv, t, true, true));
  window.ParliPictures = { primes, atom, entangle, darkmatter };
})();
