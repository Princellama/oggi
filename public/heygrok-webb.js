/* Curious Conversations labs for Hubble vs Webb, added to window.ParliPictures. Loads after heygrok-labs.js.
   stretch: pick how far away a galaxy is and watch its ultraviolet light stretch until only Webb can catch it.
   exposure: hold the shutter open until a faint red dot climbs out of the noise.
   Each is { thumb(canvas), loop(canvas) -> stop, mount(el) -> stop }. */
(function () {
  "use strict";
  const P = window.ParliPictures = window.ParliPictures || {};
  const GOLD = "#F2C66D", PALE = "#EDEBE4", DIM = "#9AA2AF", BLUE = "#7EC3E6", ROSE = "#F0A58C";
  const FONT = '13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const still = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const el = (t, a, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(a || {})) { if (n === "text") e.textContent = v; else if (n.startsWith("on")) e.addEventListener(n.slice(2), v); else e.setAttribute(n, v); } e.append(...k); return e; };
  function fit(cv) {
    const w = cv.clientWidth || 260, h = cv.clientHeight || 260, r = Math.min(3, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
    const g = cv.getContext("2d"); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); g.font = FONT; g.lineCap = "round"; return { g, w, h };
  }
  function frame(host, label) {
    const cv = el("canvas", { role: "img", "aria-label": label }), ctl = el("div", { class: "ctl" }), say = el("p", { class: "say", "aria-live": "polite" });
    host.append(el("div", { class: "pic" }, cv, ctl)); ctl.append(say); return { cv, ctl, say };
  }
  function loop(cv, draw) {
    let raf = 0, on = true, t0 = 0, last = -1, seen = true;
    const io = window.IntersectionObserver ? new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && on && !raf) raf = requestAnimationFrame(tick); }) : null;
    function tick(now) { raf = 0; if (!on) return; if (!t0) t0 = now; if (now - last > 40) { last = now; draw((now - t0) / 1000); } if (seen && !still()) raf = requestAnimationFrame(tick); }
    if (io) io.observe(cv); raf = requestAnimationFrame(tick); return () => { on = false; cancelAnimationFrame(raf); if (io) io.disconnect(); };
  }

  // =================== stretch ===================
  // Hydrogen soaks up a far galaxy's light shorter than 0.1216 µm (Lyman-alpha), so that edge, stretched by 1 + z, is the
  // shortest light that reaches us. Age is the flat LambdaCDM formula with H0 = 67.7 and matter 0.31.
  const EDGE = .1216, OM = .31, TH = 977.8 / 67.7;
  const age = (z) => 2 / (3 * Math.sqrt(1 - OM)) * TH * Math.asinh(Math.sqrt((1 - OM) / OM) * Math.pow(1 + z, -1.5)); // billions of years
  const LO = Math.log(.1), HI = Math.log(29);
  const hueOf = (u) => u < .38 ? "#B494FF" : u < .5 ? "#6FA8FF" : u < .57 ? "#6FE0A0" : u < .6 ? "#F2E06D" : u < .75 ? "#FF7A5C" : "#D8453B";
  function drawStretch(cv, z, t, small) {
    const { g, w, h } = fit(cv), L = small ? 10 : 18, R = w - L, um = EDGE * (1 + z), x = (u) => L + (Math.log(u) - LO) / (HI - LO) * (R - L);
    const midY = small ? h * .34 : h * .25, amp = small ? h * .12 : Math.min(34, h * .11), wl = 12 * (1 + z);
    g.strokeStyle = hueOf(um); g.lineWidth = small ? 3 : 3.2; g.beginPath();
    for (let i = L; i <= R; i += 1.5) { const y = midY + amp * Math.sin((i - t * 26) / wl * 2 * Math.PI); i === L ? g.moveTo(i, y) : g.lineTo(i, y); } g.stroke();
    const bar = (y, a, b, col, name) => { const bh = small ? 12 : 17; g.globalAlpha = um >= a && um <= b ? 1 : .32; g.fillStyle = col; g.beginPath(); g.rect(x(a), y, x(b) - x(a), bh); g.fill(); g.globalAlpha = 1; if (!small) { g.fillStyle = PALE; g.textAlign = "left"; g.fillText(name, x(a), y - 6); } };
    const y1 = small ? h * .6 : h * .54, y2 = small ? h * .75 : h * .73;
    bar(y1, .1, 1.7, BLUE, "Hubble can see"); bar(y2, .6, 28.5, GOLD, "Webb can see");
    g.strokeStyle = PALE; g.lineWidth = 2; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(x(um), midY + amp + 8); g.lineTo(x(um), y2 + (small ? 18 : 26)); g.stroke(); g.setLineDash([]);
    if (small) return;
    g.fillStyle = DIM; g.textAlign = "center"; for (const [a, b, s] of [[.1, .38, "ultraviolet"], [.75, 28, "infrared"]]) g.fillText(s, (x(a) + x(b)) / 2, h - 12); g.fillText("visible", x(.54), h - 12 - 16);
  }
  const Z = 14.44;
  P.stretch = {
    thumb: (cv) => drawStretch(cv, 8, 0, true),
    loop: (cv) => loop(cv, (t) => { const k = t % 9; drawStretch(cv, Math.min(1, k / 6.5) * Z, t, true); }),
    mount(host) {
      const { cv, ctl, say } = frame(host, "A light wave that stretches as you move a galaxy further away, over bars showing what Hubble and Webb can see");
      let z = 0; const lab = el("span"), r = el("input", { type: "range", min: 0, max: Z, step: .02, value: 0, "aria-label": "How far away the galaxy is", oninput: () => { z = +r.value; tell(); } });
      function tell() {
        const a = age(z), um = EDGE * (1 + z), ago = age(0) - a;
        lab.textContent = z < .02 ? "A galaxy next door" : `Its light left ${ago < 10 ? ago.toFixed(1) : ago.toFixed(1)} billion years ago`;
        say.textContent = z < .02 ? "This is ultraviolet light from hot young stars, as it started out. Now slide the galaxy further away."
          : um < .6 ? `Space stretched the wave ${(1 + z).toFixed(1)} times on the way here. Hubble can still catch this edge.`
          : um <= 1.7 ? `Stretched ${(1 + z).toFixed(1)} times. Both telescopes can catch it, but Hubble is running out of room.`
          : `Stretched ${(1 + z).toFixed(1)} times, past the end of what Hubble can see. Webb still catches it. The universe was only about ${Math.floor(a * 100) * 10} million years old.`;
      }
      ctl.append(el("label", {}, lab, r), el("button", { type: "button", text: "Go to MoM-z14", onclick: () => { z = Z; r.value = Z; tell(); } }), el("button", { type: "button", text: "Come back home", onclick: () => { z = 0; r.value = 0; tell(); } }));
      host.append(el("p", { class: "pic-note", text: "The stretch and the ages use the standard formulas. The wave is drawn to show the stretch, not at its real size. Hydrogen between galaxies soaks up light shorter than this edge, so for a far galaxy there's nothing bluer left to see." }));
      tell(); return loop(cv, (t) => drawStretch(cv, z, t));
    },
  };

  // =================== exposure ===================
  // Photons counted per pixel: signal grows with time, noise with its square root, so faint things appear as you wait.
  const N = 56, SRC = [[17, 20, 2.2, 1.5, [255, 236, 200]], [41, 14, .5, 1.2, [170, 205, 255]], [12, 43, .34, 1.7, [255, 220, 180]], [45, 41, .3, 1.1, [255, 200, 150]], [30, 31, .13, 1.15, [255, 70, 50]]];
  const gauss = () => { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()); };
  const field = () => ({ hrs: 0, sum: new Float32Array(N * N) });
  const model = (() => { const m = new Float32Array(N * N), c = new Float32Array(N * N * 3); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; const k = y * N + x; for (const [a, b, f, w, rgb] of SRC) { const v = f * Math.exp(-((x - a) ** 2 + (y - b) ** 2) / (2 * w * w)); s += v; for (let i = 0; i < 3; i++) c[k * 3 + i] += v * rgb[i]; } m[k] = s; for (let i = 0; i < 3; i++) c[k * 3 + i] = s > 1e-4 ? c[k * 3 + i] / s : 200; } return { m, c }; })();
  const SKY = 1; // sky counts per pixel per hour, against which 0.13 is the red dot
  function collect(f, dh) { for (let k = 0; k < N * N; k++) { const mu = (SKY + model.m[k]) * dh; f.sum[k] += mu + Math.sqrt(mu) * gauss(); } f.hrs += dh; }
  const off = document.createElement("canvas"); off.width = off.height = N;
  function drawField(cv, f) {
    const { g, w, h } = fit(cv), o = off.getContext("2d"), im = o.createImageData(N, N), s = Math.min(w, h);
    for (let k = 0; k < N * N; k++) { const v = f.hrs ? Math.max(0, Math.min(1, ((f.sum[k] / f.hrs - SKY) + .035) / .22)) : 0, q = Math.min(1, model.m[k] / .03) * Math.min(1, model.m[k] * Math.sqrt(f.hrs)); // colour only once it stands out for (let i = 0; i < 3; i++) im.data[k * 4 + i] = 8 + v * (q * model.c[k * 3 + i] + (1 - q) * 150); im.data[k * 4 + 3] = 255; }
    o.putImageData(im, 0, 0); g.imageSmoothingEnabled = false; g.fillStyle = "#05040a"; g.fillRect(0, 0, w, h); g.drawImage(off, (w - s) / 2, (h - s) / 2, s, s);
    return { g, x0: (w - s) / 2, y0: (h - s) / 2, u: s / N };
  }
  P.exposure = {
    thumb: (cv) => { const f = field(); collect(f, 400); drawField(cv, f); },
    loop: (cv) => { let f = field(), c = 0; return loop(cv, (t) => { const n = Math.floor(t / 7); if (n !== c) { c = n; f = field(); } if (f.hrs < 700) collect(f, .5 + f.hrs * .09); drawField(cv, f); }); },
    mount(host) {
      const { cv, ctl, say } = frame(host, "A patch of dark sky that starts as grain and slowly shows galaxies, last of all a faint red dot"); let f = field(), open = false, circle = false;
      const lab = el("span"), b = el("button", { type: "button", text: "Open the shutter", onclick: () => { open = !open; b.textContent = open ? "Close the shutter" : "Open the shutter"; tell(); } });
      const again = el("button", { type: "button", text: "Start over", onclick: () => { f = field(); open = false; circle = false; b.textContent = "Open the shutter"; tell(); draw(); } });
      const show = el("button", { type: "button", text: "Where's the red dot?", onclick: () => { circle = !circle; draw(); } });
      function tell() {
        const t = f.hrs; lab.textContent = `Exposure: ${t < 10 ? t.toFixed(1) : Math.round(t)} hours`;
        say.textContent = !t ? "This patch looks empty. Open the shutter and wait." : t < 8 ? "Mostly grain. The bright star shows up first." : t < 60 ? "The brighter galaxies are coming through." : t < 250 ? "Something small and red is starting to hold its place in the middle." : "There it is: a faint red dot, about an eighth as bright as the sky around it.";
      }
      function draw() { const { g, x0, y0, u } = drawField(cv, f); if (circle) { g.strokeStyle = GOLD; g.lineWidth = 2; g.beginPath(); g.arc(x0 + 30.5 * u, y0 + 31.5 * u, 5 * u, 0, 7); g.stroke(); } }
      ctl.append(lab, b, show, again); host.append(el("p", { class: "pic-note", text: "A made-up patch of sky with real photon statistics: the signal grows with time, the grain only with its square root. The clock runs faster the longer you wait." }));
      tell(); draw(); return loop(cv, () => { if (!open) return; if (f.hrs < 700) collect(f, .15 + f.hrs * .025); else { open = false; b.textContent = "Open the shutter"; } tell(); draw(); });
    },
  };
})();
