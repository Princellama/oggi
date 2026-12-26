/* Oggi · /HeyGrok labs: more pictures to play with, added to window.ParliPictures.
   tunnel: an electron meets a barrier (exact rectangular-barrier maths), and inside a phone's memory chip, how a bit is written by tunnelling.
   bell: two polarizer dials you turn yourself, entangled pairs sent through them, and the curve no hidden plan can match.
   Each is { thumb(canvas), loop(canvas) -> stop, mount(el) -> stop }. Loads after parli-pictures.js. */
(function () {
  "use strict";
  const P = window.ParliPictures = window.ParliPictures || {};
  const GOLD = "#F2C66D", PALE = "#EDEBE4", DIM = "#8B93A0", BLUE = "#7EC3E6", ROSE = "#F0A58C", RED = "#EF3B3B", PURPLE = "#9B6BFF";
  const FONT = '13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const still = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const el = (t, a, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(a || {})) { if (n === "text") e.textContent = v; else if (n.startsWith("on")) e.addEventListener(n.slice(2), v); else e.setAttribute(n, v); } e.append(...k); return e; };
  function fit(cv) {
    const w = cv.clientWidth || 260, h = cv.clientHeight || 260, r = Math.min(3, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
    const g = cv.getContext("2d"); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); g.font = FONT; g.lineCap = "round";
    return { g, w, h };
  }
  function frame(host, label, height) {
    const cv = el("canvas", { role: "img", "aria-label": label }), ctl = el("div", { class: "ctl" }), say = el("p", { class: "say", "aria-live": "polite" });
    if (height) cv.style.height = height + "px";
    host.append(el("div", { class: "pic" }, cv, ctl)); ctl.append(say);
    return { cv, ctl, say };
  }
  function slider(label, min, max, step, value, fmt, on) {
    const lab = el("span"), r = el("input", { type: "range", min, max, step, value, "aria-label": label });
    const show = () => { lab.textContent = `${label}: ${fmt(+r.value)}`; };
    r.addEventListener("input", () => { show(); on(+r.value); }); show();
    return { box: el("label", {}, lab, r), get: () => +r.value, set: (v) => { r.value = v; show(); } };
  }
  function loop(cv, draw) {
    let raf = 0, on = true, t0 = 0, last = -1, seen = true;
    const io = window.IntersectionObserver ? new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && on && !raf) raf = requestAnimationFrame(tick); }) : null;
    function tick(now) { raf = 0; if (!on) return; if (!t0) t0 = now; if (now - last > 40) { last = now; draw((now - t0) / 1000); } if (seen && !still()) raf = requestAnimationFrame(tick); }
    if (io) io.observe(cv); raf = requestAnimationFrame(tick);
    return () => { on = false; cancelAnimationFrame(raf); if (io) io.disconnect(); };
  }
  function animate(draw) { let raf = 0, t0 = 0, on = true; const tick = (now) => { if (!on) return; if (!t0) t0 = now; draw((now - t0) / 1000); if (!still()) raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); return () => { on = false; cancelAnimationFrame(raf); }; }
  const odds = (T) => T >= .995 ? "almost every one" : T >= .1 ? `${Math.round(T * 100)}%` : T > 1e-9 ? `1 in ${Math.round(1 / T).toLocaleString("en-US")}` : "practically none";

  // =================== tunnel: an electron meets a wall it can't climb ===================
  // Exact transmission for a rectangular barrier. Energies in eV, width in nm, electron mass.
  // kappa (1/nm) = 5.123 * sqrt(eV). Below the top: T = 1 / (1 + V² sinh²(κa) / (4E(V−E))). Above: sin in place of sinh.
  const K = 5.123;
  function trans(E, V, a) {
    if (Math.abs(E - V) < 1e-6) E += 1e-4;
    if (E < V) { const k = K * Math.sqrt(V - E), s = Math.sinh(k * a); return 1 / (1 + V * V * s * s / (4 * E * (V - E))); }
    const k = K * Math.sqrt(E - V), s = Math.sin(k * a); return 1 / (1 + V * V * s * s / (4 * E * (E - V)));
  }
  function drawBarrier(cv, st, t, small) {
    const { g, w, h } = fit(cv), base = small ? h * .78 : h * .74, top = small ? h * .16 : 34, eMax = 5.2;
    const ey = (e) => base - e / eMax * (base - top), bw = Math.max(6, st.a / 2 * w * .36), x1 = w * .5 - bw / 2, x2 = x1 + bw;
    const T = trans(st.E, st.V, st.a), inside = st.E < st.V ? K * Math.sqrt(st.V - st.E) : 0, kOut = 2 * Math.PI / Math.max(22, w * .09);
    // the wall
    g.fillStyle = "rgba(155,107,255,.28)"; g.fillRect(x1, ey(st.V), bw, base - ey(st.V)); g.strokeStyle = PURPLE; g.lineWidth = 1.5; g.strokeRect(x1, ey(st.V), bw, base - ey(st.V));
    g.strokeStyle = "#3A3F4A"; g.beginPath(); g.moveTo(8, base); g.lineTo(w - 8, base); g.stroke();
    // the electron's energy
    g.setLineDash([4, 5]); g.strokeStyle = GOLD; g.globalAlpha = .7; g.beginPath(); g.moveTo(8, ey(st.E)); g.lineTo(w - 8, ey(st.E)); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
    // the wave: full on the left, fading inside the wall, what's left on the right (height = √T, drawn true to size)
    const amp = small ? h * .1 : Math.min(36, h * .1), y0 = ey(st.E), ph = t * 5;
    g.lineWidth = 2.2; g.strokeStyle = BLUE; g.beginPath();
    for (let x = 8; x <= w - 8; x += 2) {
      let y;
      if (x < x1) y = y0 - amp * Math.sin(kOut * x - ph);
      else if (x <= x2) { const d = (x - x1) / bw * st.a, env = inside ? Math.exp(-inside * d) : 1; y = y0 - amp * env * Math.sin(kOut * x1 - ph + (inside ? 0 : kOut * (x - x1))); }
      else y = y0 - amp * Math.sqrt(T) * Math.sin(kOut * x - ph);
      x === 8 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    g.stroke();
    // electrons fired from the left
    for (const p of st.shots || []) {
      g.fillStyle = p.through ? GOLD : ROSE; g.globalAlpha = p.fade == null ? 1 : p.fade;
      g.beginPath(); g.arc(p.x * w, y0 + p.dy, small ? 2.5 : 4, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    if (small) return T;
    g.fillStyle = DIM; g.textAlign = "left"; g.fillText("Energy", 10, top - 12);
    g.fillStyle = GOLD; g.fillText(`Electron: ${st.E.toFixed(1)} eV`, 10, ey(st.E) - amp - 10);
    g.fillStyle = PURPLE; g.textAlign = "center"; g.fillText(`Wall: ${st.V.toFixed(1)} eV high, ${st.a.toFixed(2)} nm thick`, w / 2, Math.max(top + 4, ey(st.V) - 10));
    g.fillStyle = PALE; g.textAlign = "right"; g.fillText(`Gets through: ${odds(T)}`, w - 10, base + 22);
    if (st.tally) { g.textAlign = "left"; g.fillStyle = DIM; g.fillText(`Fired ${st.tally.n}: ${st.tally.thru} through, ${st.tally.n - st.tally.thru} bounced`, 10, base + 22); }
    return T;
  }
  // Inside a phone: a flash memory cell. A thin oxide (about 8 nm) separates the silicon from a floating gate.
  // A high voltage on the control gate tilts the barrier into a thin triangle that electrons tunnel through (Fowler–Nordheim),
  // and they stay trapped on the floating gate with the power off. Effective thickness ≈ φ / field = 3.1 eV · 8 nm / V.
  const OX = 8, PHI = 3.1;
  const thick = (v) => v <= PHI ? OX : Math.min(OX, PHI * OX / v);
  const rate = (v) => v < 4 ? 0 : 26 * Math.exp(-298 / v) / Math.exp(-298 / 18); // electrons a second, scaled so 18 V fills the gate in about 2 s
  function drawFlash(cv, st, t) {
    const { g, w, h } = fit(cv), L = 16, R = w - 16, cw = R - L;
    const yCG = 26, yTop = 50, yFG = 92, yTun = 126, ySi = 146, yBot = h - 104;
    // control gate, blocking oxide, floating gate, tunnel oxide, silicon
    g.fillStyle = "#3A2F55"; g.fillRect(L + cw * .2, yCG, cw * .6, 22); g.fillStyle = PALE; g.textAlign = "center"; g.fillText(`Control gate  ${st.v.toFixed(0)} V`, w / 2, yCG + 15);
    g.fillStyle = "rgba(126,195,230,.10)"; g.fillRect(L + cw * .2, yTop, cw * .6, yFG - yTop - 4);
    g.fillStyle = "#2A2E3A"; g.fillRect(L + cw * .2, yFG - 4, cw * .6, 30); g.strokeStyle = GOLD; g.globalAlpha = .5; g.strokeRect(L + cw * .2, yFG - 4, cw * .6, 30); g.globalAlpha = 1;
    g.fillStyle = DIM; g.textAlign = "left"; g.fillText("Floating gate", L + cw * .2 + 6, yFG - 8);
    g.fillStyle = "rgba(155,107,255,.30)"; g.fillRect(L + cw * .2, yTun - 4, cw * .6, ySi - yTun + 4);
    g.fillStyle = PURPLE; g.textAlign = "left"; g.fillText("Oxide", L + cw * .8 + 6, yTun + 12); g.fillStyle = DIM; g.fillText("Traps charge", L + cw * .8 + 6, yFG + 16);
    g.fillStyle = "#1C2230"; g.fillRect(L, ySi, cw, yBot - ySi);
    g.fillStyle = DIM; g.textAlign = "left"; g.fillText("Silicon", L + 6, yBot - 8);
    // electrons trapped on the floating gate
    for (let i = 0; i < st.stored; i++) { const c = i % 20, r = Math.floor(i / 20); g.fillStyle = GOLD; g.beginPath(); g.arc(L + cw * .22 + c * cw * .028, yFG + 6 + r * 7, 2.6, 0, 7); g.fill(); }
    // electrons in the channel, jittering; some in flight up through the oxide
    for (const e of st.sea) { g.fillStyle = BLUE; g.beginPath(); g.arc(L + e.x * cw, ySi + 10 + e.y * (yBot - ySi - 30) + Math.sin(t * 6 + e.p) * 2, 2.4, 0, 7); g.fill(); }
    for (const f of st.fly) { const y = ySi + 6 - f.k * (ySi + 6 - (yFG + 20)); g.fillStyle = GOLD; g.shadowColor = GOLD; g.shadowBlur = 10; g.beginPath(); g.arc(L + f.x * cw, y, 3, 0, 7); g.fill(); g.shadowBlur = 0; }
    // the barrier the electrons see: a slab that tilts into a thin triangle as the voltage rises
    const bx = L, by = yBot + 12, bwid = cw, bh = h - by - 8, d = thick(st.v);
    g.strokeStyle = "#3A3F4A"; g.strokeRect(bx, by, bwid, bh);
    const ox0 = bx + bwid * .3, ox1 = bx + bwid * .7, sc = (ox1 - ox0) / OX, tip = Math.min(ox1, ox0 + d * sc);
    g.fillStyle = "rgba(155,107,255,.35)"; g.beginPath(); g.moveTo(ox0, by + bh - 4); g.lineTo(ox0, by + 8); g.lineTo(tip, by + bh - 4); g.lineTo(ox1, by + bh - 4); g.closePath(); g.fill();
    g.fillStyle = DIM; g.textAlign = "center"; g.fillText("silicon", (bx + ox0) / 2, by + bh - 10); g.fillText("floating gate", (ox1 + bx + bwid) / 2, by + bh - 10);
    g.strokeStyle = GOLD; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(bx + 6, by + bh * .55); g.lineTo(ox0, by + bh * .55); g.stroke(); g.setLineDash([]);
    g.fillStyle = PALE; g.textAlign = "left"; g.fillText(`Wall the electrons see: ${d.toFixed(1)} nm thick`, bx + 8, by + 18);
  }
  function tunnelMount(host) {
    const { cv, ctl, say } = frame(host, "A wave meeting a wall, with part of it leaking through to the other side", 380);
    let mode = "wall", stop = null;
    const st = { E: 1.5, V: 3, a: .5, shots: [], tally: null };
    const fl = { v: 0, stored: 0, fly: [], sea: Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), p: Math.random() * 6 })), acc: 0, read: "" };
    const sE = slider("Electron energy", .2, 4.8, .1, st.E, (v) => `${v.toFixed(1)} eV`, (v) => { st.E = v; tell(); }),
      sV = slider("Wall height", 1, 5, .1, st.V, (v) => `${v.toFixed(1)} eV`, (v) => { st.V = v; tell(); }),
      sA = slider("Wall thickness", .1, 2, .05, st.a, (v) => `${v.toFixed(2)} nm`, (v) => { st.a = v; tell(); });
    const fire = el("button", { type: "button", text: "Fire 50 electrons", onclick: () => {
      const T = trans(st.E, st.V, st.a); st.tally = st.tally || { n: 0, thru: 0 };
      for (let i = 0; i < 50; i++) { const thru = Math.random() < T; st.shots.push({ x: -.02 - i * .03, dy: (Math.random() - .5) * 26, through: thru, v: .28 + Math.random() * .08 }); }
      tell(); } });
    const thin = el("button", { type: "button", text: "Thinner than a virus? Try 0.3 nm", onclick: () => { st.a = .3; sA.set(.3); tell(); } });
    const rowW = el("div", { class: "r" }, fire, thin), boxW = el("div", {}, sE.box, sV.box, sA.box, rowW);
    // the phone mode
    const sv = slider("Voltage on the control gate", 0, 20, .5, 0, (v) => `${v.toFixed(1)} V`, (v) => { fl.v = v; tell(); });
    const write = el("button", { type: "button", text: "Write a bit (18 V pulse)", onclick: () => { fl.v = 18; sv.set(18); fl.read = ""; tell(); setTimeout(() => { if (fl.v === 18) { fl.v = 0; sv.set(0); tell(); } }, 2400); } });
    const erase = el("button", { type: "button", text: "Erase", onclick: () => { fl.stored = 0; fl.read = "Erased: the trapped electrons are pulled back out (in a real chip, by flipping the voltage)."; tell(); } });
    const readB = el("button", { type: "button", text: "Read it", onclick: () => { fl.read = fl.stored >= 30 ? `Reads 0. The ${fl.stored} trapped electrons push back on the channel, so a normal read voltage can't switch it on.` : fl.stored ? `Reads 1, but only just: ${fl.stored} electrons isn't enough to block the channel.` : "Reads 1. Nothing is trapped, so the channel switches on easily."; tell(); } });
    const boxP = el("div", { hidden: "" }, sv.box, el("div", { class: "r" }, write, readB, erase));
    const m1 = el("button", { type: "button", "aria-pressed": "true", text: "A wall", onclick: () => go("wall") });
    const m2 = el("button", { type: "button", "aria-pressed": "false", text: "Inside your phone", onclick: () => go("phone") });
    function go(m) { mode = m; m1.setAttribute("aria-pressed", String(m === "wall")); m2.setAttribute("aria-pressed", String(m === "phone")); boxW.hidden = m !== "wall"; boxP.hidden = m !== "phone"; cv.setAttribute("aria-label", m === "wall" ? "A wave meeting a wall, with part of it leaking through to the other side" : "A memory cell from a phone: control gate, floating gate, a thin oxide wall and silicon full of electrons"); tell(); }
    function tell() {
      if (mode === "wall") {
        const T = trans(st.E, st.V, st.a);
        say.textContent = st.E >= st.V ? `The electron has more energy than the wall is high, so it mostly sails over. Even so, ${T < .995 ? "a few bounce back, because a wave reflects off any sudden step." : "almost nothing reflects at this setting."}`
          : `By everyday rules nothing should get through: the electron has ${st.E.toFixed(1)} eV and the wall is ${st.V.toFixed(1)} eV high. But it's a wave, and the wave doesn't stop dead at the wall, it fades inside it. ${T > 1e-3 ? `This wall is thin enough that ${odds(T)} get through.` : `At ${st.a.toFixed(2)} nm the wave fades to almost nothing first. Make the wall thinner and watch the odds jump.`}`;
      } else {
        const d = thick(fl.v);
        say.textContent = fl.read || (fl.v < PHI ? "At low voltage the oxide is a full 8 nm wall. Nothing tunnels, which is why your photos stay put with the phone switched off." : fl.v < 11 ? `The voltage tilts the wall into a triangle, now ${d.toFixed(1)} nm thick where the electrons hit it. Still too thick: a trickle at most.` : `At ${fl.v.toFixed(0)} V the wall the electrons see is only ${d.toFixed(1)} nm thick, and they tunnel through onto the floating gate. ${fl.stored >= 30 ? "Enough are trapped now to store a 0." : "Keep it up and they pile up there."}`);
      }
    }
    ctl.prepend(el("div", { class: "r" }, m1, m2), boxW, boxP); tell();
    let last = 0;
    stop = animate((t) => {
      const dt = last ? Math.min(.05, t - last) : 0; last = t;
      if (mode === "wall") {
        const xl = .5 - Math.max(6, st.a / 2 * (cv.clientWidth || 300) * .36) / 2 / (cv.clientWidth || 300);
        for (const p of st.shots) {
          if (p.fade != null) { p.fade -= dt * .8; continue; }
          p.x += (p.back ? -1 : 1) * p.v * dt;
          if (!p.back && !p.through && p.x > xl - .01) p.back = true;
          if (p.through && p.x > 1.02) { p.fade = 1; st.tally.n++; st.tally.thru++; }
          if (p.back && p.x < -.02) { p.fade = 1; st.tally.n++; }
        }
        st.shots = st.shots.filter((p) => p.fade == null || p.fade > 0);
        drawBarrier(cv, st, t);
      } else {
        fl.acc += rate(fl.v) * dt; while (fl.acc >= 1 && fl.stored + fl.fly.length < 60) { fl.acc -= 1; fl.fly.push({ x: .25 + Math.random() * .5, k: 0 }); }
        if (fl.stored + fl.fly.length >= 60) fl.acc = 0;
        for (const f of fl.fly) f.k += dt * 2.2; const landed = fl.fly.filter((f) => f.k >= 1).length; fl.stored += landed; fl.fly = fl.fly.filter((f) => f.k < 1);
        if (landed) tell();
        drawFlash(cv, fl, t);
      }
    });
    if (still()) { drawBarrier(cv, st, 0); }
    host.append(el("p", { class: "pic-note", text: "The wall maths is exact for a square wall and an electron. The phone cell is a classic floating-gate flash cell drawn to show the idea: real chips use about 15 to 20 volts to write, and most new ones trap the charge in a thin layer of material instead of a metal-like gate, but they write the same way, by tunnelling." }));
    return () => { stop(); };
  }
  P.tunnel = {
    thumb: (cv) => drawBarrier(cv, { E: 1.6, V: 3, a: .35, shots: [] }, 0, true),
    loop: (cv) => { const st = { E: 1.6, V: 3, a: .35, shots: [] }; let made = 0; return loop(cv, (t) => {
      if (t - made > 1.4) { made = t; st.shots.push({ x: -.02, dy: (Math.random() - .5) * 14, through: Math.random() < .35, v: .34 }); }
      for (const p of st.shots) { if (p.fade != null) { p.fade -= .04; continue; } p.x += (p.back ? -1 : 1) * p.v * .04; if (!p.back && !p.through && p.x > .47) p.back = true; if (p.x > 1.02 || p.x < -.03) p.fade = 1; }
      st.shots = st.shots.filter((p) => p.fade == null || p.fade > 0); drawBarrier(cv, st, t, true); }); },
    mount: tunnelMount,
  };

  // =================== bell: turn the two polarizers yourself ===================
  // Entangled photon pairs in the state where they always come out opposite at equal angles.
  // Quantum rule: chance of opposite results = cos²(A − B). A pair carrying a hidden plan can at best manage
  // 1 − |A − B| / 90° (the straight line). The two agree at 0°, 45° and 90° and part company in between: Bell's test.
  const opp = (d) => Math.cos(d * Math.PI / 180) ** 2;
  const plan = (d) => 1 - Math.min(90, Math.abs(d) % 180 > 90 ? 180 - Math.abs(d) % 180 : Math.abs(d) % 180) / 90;
  const diff = (a, b) => { let d = Math.abs(a - b) % 180; return d > 90 ? 180 - d : d; };
  function drawBell(cv, st, t, small) {
    const { g, w, h } = fit(cv), top = small ? h * .5 : 92, r = small ? Math.min(w, h) * .2 : 46, lx = small ? w * .2 : w * .2, rx = w - lx, cx = w / 2;
    // the source and the beams
    g.strokeStyle = "#3A3F4A"; g.lineWidth = 1.2; g.setLineDash([3, 6]); g.beginPath(); g.moveTo(lx, top); g.lineTo(rx, top); g.stroke(); g.setLineDash([]);
    g.fillStyle = PALE; g.globalAlpha = .9; g.beginPath(); g.moveTo(cx, top - (small ? 9 : 14)); g.lineTo(cx + (small ? 7 : 10), top); g.lineTo(cx, top + (small ? 9 : 14)); g.lineTo(cx - (small ? 7 : 10), top); g.closePath(); g.stroke(); g.globalAlpha = 1;
    // the two dials
    for (const [x, ang, c] of [[lx, st.A, GOLD], [rx, st.B, BLUE]]) {
      g.strokeStyle = "#5B6470"; g.lineWidth = 1.5; g.beginPath(); g.arc(x, top, r, 0, 7); g.stroke();
      const a = -ang * Math.PI / 180; g.strokeStyle = c; g.lineWidth = small ? 2.5 : 4; g.beginPath(); g.moveTo(x - Math.cos(a) * r * .9, top - Math.sin(a) * r * .9); g.lineTo(x + Math.cos(a) * r * .9, top + Math.sin(a) * r * .9); g.stroke();
      for (let k = 0; k < 12; k++) { const q = k * Math.PI / 6; g.strokeStyle = "#3A3F4A"; g.lineWidth = 1; g.beginPath(); g.moveTo(x + Math.cos(q) * r, top + Math.sin(q) * r); g.lineTo(x + Math.cos(q) * (r + 4), top + Math.sin(q) * (r + 4)); g.stroke(); }
      if (!small) { g.fillStyle = c; g.textAlign = "center"; g.fillText(`${Math.round(ang)}°`, x, top + r + 18); }
    }
    // pairs in flight
    for (const p of st.fly) {
      const k = Math.min(1, p.k), xl = cx - (cx - lx) * k, xr = cx + (rx - cx) * k;
      for (const [x, res, c] of [[xl, p.a, GOLD], [xr, p.b, BLUE]]) { g.fillStyle = k < 1 ? "#ffffff" : res ? c : "#59607A"; g.globalAlpha = k < 1 ? .9 : Math.max(0, 1.6 - p.k); g.beginPath(); g.arc(x, top, small ? 3 : 5, 0, 7); g.fill(); }
      g.globalAlpha = 1;
    }
    if (small) return;
    // the chart: chance of opposite results against the angle between the dials
    const L = 44, R = w - 14, T0 = top + r + 40, B = h - 46, px = (d) => L + d / 90 * (R - L), py = (v) => B - v * (B - T0);
    g.strokeStyle = "#3A3F4A"; g.lineWidth = 1; g.beginPath(); g.moveTo(L, T0 - 4); g.lineTo(L, B); g.lineTo(R, B); g.stroke();
    g.fillStyle = DIM; g.textAlign = "left"; g.fillText("Came out opposite", 6, T0 - 10); g.textAlign = "right"; g.fillText("Angle between the dials →", R, h - 8);
    g.textAlign = "center"; for (const d of [0, 45, 90]) g.fillText(`${d}°`, px(d), B + 14);
    g.setLineDash([6, 5]); g.strokeStyle = ROSE; g.lineWidth = 2; g.beginPath(); g.moveTo(px(0), py(1)); g.lineTo(px(90), py(0)); g.stroke(); g.setLineDash([]);
    g.strokeStyle = GOLD; g.lineWidth = 2.2; g.beginPath(); for (let i = 0; i <= 90; i++) i ? g.lineTo(px(i), py(opp(i))) : g.moveTo(px(i), py(opp(i))); g.stroke();
    for (const run of st.runs) { g.fillStyle = PALE; g.beginPath(); g.arc(px(run.d), py(run.opp / run.n), 4, 0, 7); g.fill(); }
    const d = diff(st.A, st.B); g.strokeStyle = PURPLE; g.globalAlpha = .6; g.beginPath(); g.moveTo(px(d), T0); g.lineTo(px(d), B); g.stroke(); g.globalAlpha = 1;
    g.textAlign = "right"; g.fillStyle = GOLD; g.fillText("Quantum: cos²", R - 4, T0 + 10); g.fillStyle = ROSE; g.fillText("Best any hidden plan can do", R - 4, T0 + 28); g.fillStyle = PALE; g.fillText("● Your runs", R - 4, T0 + 46);
  }
  function bellMount(host) {
    const { cv, ctl, say } = frame(host, "Two polarizer dials on either side of a crystal that sends out linked photon pairs, above a chart of how often they come out opposite", 440);
    const st = { A: 0, B: 0, fly: [], runs: [], last: null };
    const sA = slider("Left dial", 0, 180, 1, 0, (v) => `${v}°`, (v) => { st.A = v; tell(); }), sB = slider("Right dial", 0, 180, 1, 0, (v) => `${v}°`, (v) => { st.B = v; tell(); });
    const send = el("button", { type: "button", text: "Send 100 pairs", onclick: () => {
      const n = 100, P = opp(st.A - st.B); let o = 0;
      for (let i = 0; i < n; i++) { const a = Math.random() < .5, op = Math.random() < P; if (op) o++; if (i < 14) st.fly.push({ k: -i * .12, a, b: op ? !a : a }); }
      st.last = { d: diff(st.A, st.B), n, opp: o }; st.runs.push(st.last); if (st.runs.length > 24) st.runs.shift(); tell(); } });
    const t22 = el("button", { type: "button", text: "The telling angle: 22.5°", onclick: () => { st.B = (st.A + 22.5) % 180; sB.set(Math.round(st.B)); tell(); } });
    const reset = el("button", { type: "button", text: "Clear runs", onclick: () => { st.runs = []; st.last = null; tell(); } });
    function tell() {
      const d = diff(st.A, st.B), q = Math.round(opp(d) * 100), c = Math.round(plan(d) * 100), L = st.last;
      say.textContent = (L ? `${L.opp} of ${L.n} pairs came out opposite at ${Math.round(L.d)}°. ` : "") +
        (d < 1 ? "Dials lined up: the pairs always come out opposite, every time, however far apart they are." :
          Math.abs(d - 45) < 1 ? "At 45° it's a coin toss either way. Quantum and a hidden plan agree here." :
            d > 89 ? "Crossed at 90°: now they always come out the same." :
              `At ${Math.round(d)}° quantum physics says ${q}% opposite. If each pair carried a hidden plan, the best it could manage is ${c}%. Experiments keep landing on ${q}%: that gap is Bell's test, and why there's no hidden plan.`);
    }
    // turn a dial by dragging it
    let drag = null;
    const angleAt = (ev) => { const b = cv.getBoundingClientRect(), x = ev.clientX - b.left, y = ev.clientY - b.top, side = x < b.width / 2 ? "A" : "B", dx = x - (side === "A" ? b.width * .2 : b.width * .8), dy = y - 92; return { side, ang: ((Math.atan2(-dy, dx) * 180 / Math.PI) + 360) % 180, near: Math.hypot(dx, dy) < 70 }; };
    cv.addEventListener("pointerdown", (ev) => { const a = angleAt(ev); if (!a.near) return; drag = a.side; cv.setPointerCapture(ev.pointerId); move(ev); });
    cv.addEventListener("pointermove", (ev) => { if (drag) move(ev); });
    cv.addEventListener("pointerup", () => { drag = null; });
    cv.style.touchAction = "pan-y";
    function move(ev) { const a = angleAt(ev), v = Math.round(a.ang); st[drag] = v; (drag === "A" ? sA : sB).set(v); tell(); }
    ctl.prepend(sA.box, sB.box, el("div", { class: "r" }, send, t22, reset)); tell();
    const stop = animate((t) => { for (const p of st.fly) p.k += .035; st.fly = st.fly.filter((p) => p.k < 1.7); drawBell(cv, st, t); });
    if (still()) drawBell(cv, st, 0);
    host.append(el("p", { class: "pic-note", text: "Drag a dial or use the sliders. The quantum curve is the textbook result for polarization-entangled photons; the straight line is the best a pre-agreed plan can do (John Bell, 1964). Experiments since the 1980s, and the loophole-free tests of 2015, land on the curve." }));
    return () => { stop(); };
  }
  P.bell = {
    thumb: (cv) => drawBell(cv, { A: 20, B: 65, fly: [], runs: [] }, 0, true),
    loop: (cv) => { const st = { A: 0, B: 0, fly: [], runs: [] }; let made = 0; return loop(cv, (t) => {
      st.A = (t * 22) % 180; st.B = (180 - (t * 14) % 180) % 180;
      if (t - made > .5) { made = t; const a = Math.random() < .5, op = Math.random() < opp(st.A - st.B); st.fly.push({ k: 0, a, b: op ? !a : a }); }
      for (const p of st.fly) p.k += .05; st.fly = st.fly.filter((p) => p.k < 1.7); drawBell(cv, st, t, true); }); },
    mount: bellMount,
  };
})();
