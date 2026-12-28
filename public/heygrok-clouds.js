/* Curious Conversations labs for the Dec 27-28 talks, added to window.ParliPictures. Loads after heygrok-webb.js.
   clouds: run 1,000 possible futures of a bond, a lottery ticket, a blue-chip, a biotech, or a blend of many stocks.
   lightning: Einstein's train and two lightning strikes, with a speed slider and the spacetime map underneath.
   twins: drag the speed toward light speed and watch the stay-at-home clock pull ahead of the traveller's.
   Each is { thumb(canvas), loop(canvas) -> stop, mount(el) -> stop }. */
(function () {
  "use strict";
  const P = window.ParliPictures = window.ParliPictures || {};
  const GOLD = "#F2C66D", PALE = "#EDEBE4", DIM = "#9AA2AF", BLUE = "#7EC3E6", ROSE = "#F0A58C", VIOLET = "#B494FF", GREEN = "#6FE0A0", RED = "#FF7A5C";
  const FONT = '13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const still = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const el = (t, a, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(a || {})) { if (n === "text") e.textContent = v; else if (n.startsWith("on")) e.addEventListener(n.slice(2), v); else e.setAttribute(n, v); } e.append(...k); return e; };
  function fit(cv) {
    const w = cv.clientWidth || cv.width || 260, h = cv.clientHeight || cv.height || 260, r = Math.min(3, window.devicePixelRatio || 1);
    if (cv.clientWidth && (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r))) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
    const g = cv.getContext("2d"), s = cv.clientWidth ? r : 1; g.setTransform(s, 0, 0, s, 0, 0); g.clearRect(0, 0, w, h); g.font = FONT; g.lineCap = "round"; return { g, w, h };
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
  const gauss = () => { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()); };
  const pct = (x, d = 0) => (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x * 100).toFixed(d) + "%";
  const chip = (text, on, onclick) => el("button", { type: "button", text, "aria-pressed": String(!!on), onclick });

  // =================== clouds ===================
  // One year's return, drawn at random. The shapes are made up to match the talk, not fitted to any real fund or stock.
  // The ticket is priced so its average matches the bond's; real lottery tickets average far below zero.
  const JACK = 1044, JP = 1 / 1000; // 1.045 / JP - 1: a 1-in-1,000 prize worth 1,045 times the ticket
  const DRAW = {
    bond: () => .045 + .01 * gauss(),
    ticket: () => (Math.random() < JP ? JACK : -1),
    chip: () => Math.exp(Math.log(1.08) - .02 + .2 * gauss()) - 1,
    biotech: () => { const u = Math.random(); return u < .35 ? Math.max(-1, -.85 + .08 * gauss()) : u < .8 ? .05 + .25 * gauss() : Math.exp(Math.log(2.6) + .45 * gauss()) - 1; },
  };
  const BIO = (() => { let s = 0, q = 0; const n = 40000; for (let i = 0; i < n; i++) { const x = DRAW.biotech(); s += x; q += x * x; } const m = s / n; return { m, sd: Math.sqrt(q / n - m * m) }; })();
  function blendDraw(n, rho) {
    const common = gauss() * BIO.sd; let s = 0;
    for (let i = 0; i < n; i++) s += BIO.m + Math.sqrt(rho) * common + Math.sqrt(1 - rho) * (DRAW.biotech() - BIO.m);
    return Math.max(-1, s / n);
  }
  const KINDS = {
    bond: { name: "Bond", lo: -.02, hi: .12, col: GREEN, avg: .045, tell: "A skinny cloud sitting on its label. Almost every year lands within a point or two of 4.5%." },
    ticket: { name: "Lottery ticket", lo: -1.05, hi: 3, col: ROSE, avg: .045, tell: "Nearly every future is a total loss. About 1 in 1,000 is a jackpot so big it sits far off this chart, and that is what lifts the average to match the bond." },
    chip: { name: "Blue-chip stock", lo: -.6, hi: 1, col: BLUE, avg: .08, tell: "Moderately wide and leaning right: some bad years, more good ones." },
    biotech: { name: "One biotech", lo: -1.05, hi: 3, col: RED, avg: .1, tell: "Two humps and a long tail: a big chance the drug fails and most of the money is gone, a middle hump, and a few huge wins." },
    blend: { name: "A blend", lo: -1.05, hi: 3, col: VIOLET, avg: .1, tell: "" },
  };
  function runs(kind, n, opt) { const d = kind === "blend" ? () => blendDraw(opt.n, opt.rho) : DRAW[kind]; const a = new Float64Array(n); for (let i = 0; i < n; i++) a[i] = d(); return a; }
  function stats(a, n) {
    if (!n) return null; const s = Array.from(a.subarray(0, n)).sort((x, y) => x - y); let sum = 0, loss = 0;
    for (const x of s) { sum += x; if (x < 0) loss++; }
    return { avg: sum / n, loss: loss / n, bad: s[Math.floor(n * .05)], jack: s.filter((x) => x > 100).length };
  }
  function drawClouds(cv, kind, a, n, small) {
    const { g, w, h } = fit(cv), K = KINDS[kind], B = small ? 34 : 60, L = small ? 8 : 26, R = w - L, top = small ? 8 : 18, base = h - (small ? 10 : 42);
    const bins = new Float64Array(B), x = (r) => L + (r - K.lo) / (K.hi - K.lo) * (R - L);
    let off = 0;
    for (let i = 0; i < n; i++) { const r = a[i]; if (r > K.hi) { off++; continue; } const b = Math.min(B - 1, Math.max(0, Math.floor((r - K.lo) / (K.hi - K.lo) * B))); bins[b]++; }
    const peak = Math.max(1, ...bins), tall = base - top - (small ? 4 : 26);
    // a spike can tower over everything else, so heights are capped and the cap is marked
    const cap = kind === "ticket" ? Math.max(1, n * .06) : peak, bw = (R - L) / B;
    g.fillStyle = K.col;
    for (let b = 0; b < B; b++) { if (!bins[b]) continue; const v = Math.min(bins[b], cap), hh = Math.max(1.5, v / cap * tall); g.globalAlpha = .85; g.fillRect(L + b * bw + .5, base - hh, Math.max(1, bw - 1), hh); }
    g.globalAlpha = 1;
    g.strokeStyle = "rgba(237,235,228,.35)"; g.lineWidth = 1; g.beginPath(); g.moveTo(L, base + .5); g.lineTo(R, base + .5); g.stroke();
    if (small) return;
    g.fillStyle = DIM; g.textAlign = "center";
    const ticks = K.hi - K.lo > 2 ? [-1, 0, 1, 2, 3] : K.hi - K.lo > 1 ? [-.5, 0, .5, 1] : [0, .04, .08, .12];
    for (const t of ticks) if (t >= K.lo && t <= K.hi) { g.fillText(pct(t), x(t), base + 18); g.fillRect(x(t) - .5, base, 1, 4); }
    g.fillText("Return after one year", (L + R) / 2, base + 36);
    g.strokeStyle = GOLD; g.lineWidth = 1.5; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(x(K.avg), top + 14); g.lineTo(x(K.avg), base); g.stroke(); g.setLineDash([]);
    g.fillStyle = GOLD; g.fillText("average " + pct(K.avg, 1), Math.min(R - 50, Math.max(L + 50, x(K.avg))), top + 8);
    if (kind === "ticket") { g.fillStyle = ROSE; g.textAlign = "right"; g.fillText(`jackpots, off the chart → ${off}`, R, top + 30); g.textAlign = "left"; if (n) g.fillText("spike cut to fit", x(-1) + 8, top + 48); }
  }
  P.clouds = {
    draw: drawClouds, runs,
    thumb: (cv) => { const a = runs("biotech", 1500, {}); drawClouds(cv, "biotech", a, 1500, true); },
    loop: (cv) => { const order = ["bond", "biotech", "blend"]; let k = -1, a = null; return loop(cv, (t) => { const i = Math.floor(t / 4) % 3; if (i !== k) { k = i; a = runs(order[i], 1200, { n: 25, rho: .1 }); } drawClouds(cv, order[i], a, Math.min(1200, Math.floor((t % 4) * 600)), true); }); },
    mount(host) {
      const { cv, ctl, say } = frame(host, "A histogram of 1,000 possible one-year returns, which builds as the futures are drawn");
      let kind = "bond", N = 1000, a = null, n = 0, opt = { n: 1, rho: 0 };
      const row = el("div", { class: "chips" }), extra = el("div"), stat = el("p", { class: "say" });
      const nLab = el("span"), rLab = el("span");
      const nR = el("input", { type: "range", min: 1, max: 40, step: 1, value: 1, "aria-label": "How many stocks in the blend", oninput: () => { opt.n = +nR.value; fresh(); } });
      const rR = el("input", { type: "range", min: 0, max: .8, step: .05, value: 0, "aria-label": "How much the stocks move together", oninput: () => { opt.rho = +rR.value; fresh(); } });
      extra.append(el("label", {}, nLab, nR), el("label", {}, rLab, rR));
      function chips() { row.textContent = ""; for (const k of Object.keys(KINDS)) row.append(chip(KINDS[k].name, k === kind, () => { kind = k; chips(); fresh(); })); }
      function fresh() { a = runs(kind, N, opt); n = 0; extra.hidden = kind !== "blend"; tell(); }
      function tell() {
        nLab.textContent = `Stocks in the blend: ${opt.n}`; rLab.textContent = `How much they move together: ${Math.round(opt.rho * 100)}%`;
        say.textContent = kind !== "blend" ? KINDS[kind].tell
          : opt.n === 1 ? "One biotech on its own. Now add more biotechs, each a separate bet with the same lopsided cloud."
          : opt.rho < .05 ? `${opt.n} separate biotechs. Their wild edges cancel, so the blend hugs the average they share.`
          : `${opt.n} biotechs that tend to rise and fall together. Some of the spread never goes away, because a bad year for the whole market hits them all.`;
        const s = stats(a, n);
        stat.textContent = !s || n < N ? `Drawing futures… ${n} of ${N}` : `Of ${N} futures: average ${pct(s.avg, 1)}, a loss in ${Math.round(s.loss * 100)}%, and the worst 1 in 20 ${s.bad <= -.995 ? "lost everything" : "lost " + pct(-s.bad).replace("+", "") + " or more"}` + (kind === "ticket" ? `. Jackpots: ${s.jack}.` : ".");
        if (s && s.bad >= 0) stat.textContent = `Of ${N} futures: average ${pct(s.avg, 1)}, a loss in ${Math.round(s.loss * 100)}%, and even the worst 1 in 20 still made ${pct(s.bad, 1)}.`;
      }
      chips(); ctl.append(row, extra, stat, el("button", { type: "button", text: "Run 1,000 new futures", onclick: fresh }));
      host.append(el("p", { class: "pic-note", text: "Each bar counts how many of 1,000 random futures landed there. The shapes are made up to match the talk, not fitted to any real stock or fund. The ticket is priced so its average matches the bond's; real lottery tickets average far below zero." }));
      fresh();
      return loop(cv, () => { if (n < N) { n = Math.min(N, n + (still() ? N : 25)); tell(); } drawClouds(cv, kind, a, n); });
    },
  };

  // =================== lightning ===================
  // Units: strikes 300 m either side of the platform observer, so light takes 1 microsecond (µs) to cover that distance.
  function drawLightning(cv, beta, t, small) {
    const { g, w, h } = fit(cv), L = 1, T = 2.6, sx = (w - (small ? 16 : 40)) / 2 / 1.25 / L, cx = w / 2;
    const stripH = small ? h * .42 : h * .34, sy = stripH + (small ? 8 : 26), base = h - (small ? 8 : 26), st = (base - sy) / T;
    const X = (x) => cx + x * sx, Y = (tt) => base - tt * st;
    // ---- the train strip
    const rail = stripH * .78; g.strokeStyle = "rgba(237,235,228,.3)"; g.lineWidth = 2; g.beginPath(); g.moveTo(8, rail); g.lineTo(w - 8, rail); g.stroke();
    const tx = beta * t, half = .7;
    g.fillStyle = "rgba(126,195,230,.16)"; g.strokeStyle = BLUE; g.lineWidth = 1.5; g.beginPath(); g.roundRect ? g.roundRect(X(tx - half), rail - stripH * .34, half * 2 * sx, stripH * .28, 6) : g.rect(X(tx - half), rail - stripH * .34, half * 2 * sx, stripH * .28); g.fill(); g.stroke();
    const dot = (x, y, c, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    dot(X(tx), rail - stripH * .2, VIOLET, small ? 3.5 : 5); dot(X(0), rail + stripH * .12, GREEN, small ? 3.5 : 5);
    for (const s of [-1, 1]) {
      // each flash's light heading inward, as a glowing dot on the track
      if (t >= 0 && t <= 2.4) { const fx = X(s * L - s * t), fy = rail - stripH * .2; g.fillStyle = GOLD; g.globalAlpha = .25; g.beginPath(); g.arc(fx, fy, small ? 6 : 10, 0, 7); g.fill(); g.globalAlpha = 1; g.beginPath(); g.arc(fx, fy, small ? 2.5 : 4, 0, 7); g.fill(); }
      if (t < .3) { g.fillStyle = GOLD; g.beginPath(); const bx = X(s * L), by = rail - stripH * .62; g.moveTo(bx + 3, by - 14); g.lineTo(bx - 4, by + 1); g.lineTo(bx + 1, by + 1); g.lineTo(bx - 3, by + 14); g.lineTo(bx + 6, by - 3); g.lineTo(bx + 1, by - 3); g.closePath(); g.fill(); }
      g.strokeStyle = "rgba(242,198,109,.45)"; g.lineWidth = 1; g.beginPath(); g.moveTo(X(s * L), rail - 4); g.lineTo(X(s * L), rail + 4); g.stroke();
    }
    // ---- the spacetime map: time runs up, light at 45 degrees
    g.strokeStyle = "rgba(237,235,228,.25)"; g.lineWidth = 1; g.beginPath(); g.moveTo(8, Y(0) + .5); g.lineTo(w - 8, Y(0) + .5); g.stroke();
    g.strokeStyle = GREEN; g.lineWidth = 2; g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(0), Y(T)); g.stroke();
    const tTop = Math.min(T, 1.2 / Math.max(.01, beta)); g.strokeStyle = VIOLET; g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(beta * tTop), Y(tTop)); g.stroke();
    g.strokeStyle = GOLD; g.setLineDash([5, 5]); g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(-L), Y(0)); g.lineTo(X(-L + T), Y(T)); g.moveTo(X(L), Y(0)); g.lineTo(X(L - T), Y(T)); g.stroke();
    if (beta > .01) { g.strokeStyle = VIOLET; g.globalAlpha = .7; g.beginPath(); g.moveTo(X(-1.25), Y(-1.25 * beta)); g.lineTo(X(1.25), Y(1.25 * beta)); g.stroke(); g.globalAlpha = 1; } // the train's "now"
    g.setLineDash([]);
    const tf = L / (1 + beta), tb = L / (1 - beta);
    dot(X(-L), Y(0), GOLD, small ? 3 : 4.5); dot(X(L), Y(0), GOLD, small ? 3 : 4.5);
    if (t >= 1) dot(X(0), Y(1), GREEN, small ? 3.5 : 5.5);
    if (t >= tf) dot(X(beta * tf), Y(tf), VIOLET, small ? 3.5 : 5.5);
    if (t >= tb && tb <= T) dot(X(beta * tb), Y(tb), VIOLET, small ? 3.5 : 5.5);
    if (t > 0) { g.strokeStyle = "rgba(237,235,228,.28)"; g.lineWidth = 1; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(8, Y(Math.min(t, T))); g.lineTo(w - 8, Y(Math.min(t, T))); g.stroke(); g.setLineDash([]); }
    if (small) return;
    g.font = FONT; g.textAlign = "left"; g.fillStyle = GREEN; g.fillText("platform", X(0) + 8, Y(T) + 12);
    g.fillStyle = VIOLET; g.fillText("train", Math.min(w - 50, X(beta * tTop) + 8), Y(tTop) + 12);
    if (beta > .05) g.fillText("train's “now”", X(.62), Y(.62 * beta) - 8);
    g.fillStyle = DIM; g.textAlign = "center"; g.fillText("back strike", X(-L), Y(0) + 18); g.fillText("front strike", X(L), Y(0) + 18); g.fillText("v →", X(tx), rail - stripH * .42);
  }
  P.lightning = {
    draw: drawLightning,
    thumb: (cv) => drawLightning(cv, .5, 1.6, true),
    loop: (cv) => loop(cv, (t) => drawLightning(cv, .5, (t % 4.5) * .65 - .1, true)),
    mount(host) {
      const { cv, ctl, say } = frame(host, "A train passing a platform as lightning hits both ends, above a spacetime map of the two flashes");
      let beta = .5, t = 0, play = true; const lab = el("span");
      const r = el("input", { type: "range", min: 0, max: .9, step: .01, value: .5, "aria-label": "Train speed as a share of light speed", oninput: () => { beta = +r.value; t = 0; play = true; tell(); } });
      function tell() {
        const tf = 1 / (1 + beta), tb = 1 / (1 - beta), gap = tb - tf, gam = 1 / Math.sqrt(1 - beta * beta);
        lab.textContent = `Train speed: ${Math.round(beta * 100)}% of light speed`;
        say.textContent = beta < .01 ? "The train is standing still, so both observers see both flashes arrive together. Speed it up."
          : `The platform observer gets both flashes together, after 1 µs. The train observer meets the front flash ${gap.toFixed(2)} µs before the back one, and by the train's own clocks the front strike came ${(2 * gam * beta).toFixed(2)} µs first.`;
      }
      ctl.append(el("label", {}, lab, r), el("button", { type: "button", text: "Strike again", onclick: () => { t = 0; play = true; } }), el("button", { type: "button", text: "Stop the train", onclick: () => { beta = 0; r.value = 0; t = 0; play = true; tell(); } }));
      host.append(el("p", { class: "pic-note", text: "The strikes hit 300 m either side of the platform observer, so light takes 1 microsecond (µs) to reach them. Top: the scene from the platform. Bottom: the same thing as a spacetime map, with time running up and light rays at 45°. The violet dashed line is every event the train calls “now”." }));
      tell(); return loop(cv, () => { if (play) { t += still() ? 3 : .025; if (t > Math.max(2.6, 1 / (1 - beta) + .3)) play = false; } drawLightning(cv, beta, still() ? 3 : t); });
    },
  };

  // =================== twins ===================
  const DAYS = 365.25, MONTH = DAYS / 12;
  function span(d) { if (d < .05) return "0"; if (d < MONTH) return d.toFixed(1) + " days"; let m = Math.floor(d / MONTH), r = Math.round(d - m * MONTH); if (r >= Math.round(MONTH)) { m++; r = 0; } if (m >= 12) return "1 year"; return `${m} month${m > 1 ? "s" : ""}` + (r ? ` ${r} day${r > 1 ? "s" : ""}` : ""); }
  const gammaOf = (b) => 1 / Math.sqrt(1 - b * b);
  function drawTwins(cv, beta, t, small) {
    const { g, w, h } = fit(cv), gam = gammaOf(beta), wide = w > 420 && !small;
    // left: the gamma curve; right: two clocks
    const pw = wide ? w * .52 : w, ph = wide ? h : h * .52, L = small ? 8 : 34, R = pw - (small ? 8 : 14), T = small ? 8 : 18, B = ph - (small ? 8 : 30);
    const x = (b) => L + b * (R - L), gMax = 10, y = (gv) => B - Math.min(1, (gv - 1) / (gMax - 1)) * (B - T);
    g.strokeStyle = "rgba(237,235,228,.3)"; g.lineWidth = 1; g.beginPath(); g.moveTo(L, T); g.lineTo(L, B); g.lineTo(R, B); g.stroke();
    g.strokeStyle = GOLD; g.lineWidth = 2; g.beginPath(); for (let i = 0; i <= 200; i++) { const b = i / 200 * .995, px = x(b), py = y(gammaOf(b)); i ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke();
    g.fillStyle = PALE; g.beginPath(); g.arc(x(beta), y(gam), small ? 3.5 : 6, 0, 7); g.fill();
    if (!small) {
      g.fillStyle = DIM; g.textAlign = "center"; for (const b of [0, .5]) g.fillText(Math.round(b * 100) + "%", x(b), B + 16); g.fillText("100%", x(1) - 14, B + 16); g.fillText("speed, as a share of light speed", (L + R) / 2, B + 30);
      g.textAlign = "right"; for (const gv of [1, 4, 7, 10]) g.fillText(gv, L - 6, y(gv) + 4); g.save(); g.translate(12, (T + B) / 2); g.rotate(-Math.PI / 2); g.textAlign = "center"; g.fillText("γ, the stretch", 0, 0); g.restore();
      g.textAlign = "left"; g.fillStyle = PALE; g.font = '600 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'; g.fillText(`γ = ${gam < 10 ? gam.toFixed(3) : gam.toFixed(2)}`, Math.min(x(beta) + 10, R - 90), Math.max(T + 14, y(gam) - 10)); g.font = FONT;
    }
    const cx1 = wide ? pw + (w - pw) * .27 : w * .27, cx2 = wide ? pw + (w - pw) * .73 : w * .73, cy = wide ? h * .45 : ph + (h - ph) * .45, rad = Math.min(wide ? (w - pw) * .2 : w * .16, (wide ? h : h - ph) * .3);
    const clock = (cx, frac, col, name, sub) => {
      g.strokeStyle = "rgba(237,235,228,.35)"; g.lineWidth = 1.5; g.beginPath(); g.arc(cx, cy, rad, 0, 7); g.stroke();
      for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * Math.PI; g.beginPath(); g.moveTo(cx + Math.sin(a) * rad * .86, cy - Math.cos(a) * rad * .86); g.lineTo(cx + Math.sin(a) * rad * .96, cy - Math.cos(a) * rad * .96); g.stroke(); }
      const a = frac * 2 * Math.PI; g.strokeStyle = col; g.lineWidth = small ? 2 : 3; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(a) * rad * .8, cy - Math.cos(a) * rad * .8); g.stroke();
      g.fillStyle = col; g.beginPath(); g.arc(cx, cy, small ? 2 : 3.5, 0, 7); g.fill();
      if (small) return; g.textAlign = "center"; g.fillStyle = col; g.fillText(name, cx, cy + rad + 20); g.fillStyle = DIM; g.fillText(sub, cx, cy + rad + 37);
    };
    const yr = t / 8; // one turn of the hand is one Earth year, played as 8 seconds
    clock(cx1, yr % 1, GREEN, "Alex, at home", `${span((yr % 1) * DAYS)}`); clock(cx2, (yr / gam) % 1, VIOLET, "Maya, on the ship", `${span(((yr % 1) / gam) * DAYS)}`);
  }
  // The round trip: Maya flies out to a star and back while one year passes at home. Distance = speed × half a year.
  function ship(g, x, y, s, dir, flame) {
    g.save(); g.translate(x, y); g.scale(dir * s, s);
    if (flame) { g.fillStyle = "rgba(255,150,80,.85)"; g.beginPath(); g.moveTo(-26, -5); g.lineTo(-26 - flame, 0); g.lineTo(-26, 5); g.fill(); g.fillStyle = "rgba(255,230,150,.9)"; g.beginPath(); g.moveTo(-26, -3); g.lineTo(-26 - flame * .55, 0); g.lineTo(-26, 3); g.fill(); }
    g.fillStyle = "#C9CEDA"; g.beginPath(); g.moveTo(30, 0); g.quadraticCurveTo(18, -11, -22, -9); g.lineTo(-26, -6); g.lineTo(-26, 6); g.lineTo(-22, 9); g.quadraticCurveTo(18, 11, 30, 0); g.fill();
    g.fillStyle = "#8F97A8"; g.beginPath(); g.moveTo(-14, -8); g.lineTo(-26, -19); g.lineTo(-22, -8); g.fill(); g.beginPath(); g.moveTo(-14, 8); g.lineTo(-26, 19); g.lineTo(-22, 8); g.fill();
    g.fillStyle = VIOLET; g.beginPath(); g.ellipse(11, -1, 7, 4.5, 0, 0, 7); g.fill(); g.fillStyle = "rgba(255,255,255,.5)"; g.beginPath(); g.ellipse(13, -2.5, 2.5, 1.5, 0, 0, 7); g.fill();
    g.restore();
  }
  function person(g, x, y, s, col) { g.fillStyle = col; g.beginPath(); g.arc(x, y - 22 * s, 6 * s, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - 7 * s, y); g.quadraticCurveTo(x - 8 * s, y - 15 * s, x, y - 15 * s); g.quadraticCurveTo(x + 8 * s, y - 15 * s, x + 7 * s, y); g.closePath(); g.fill(); }
  function drawVoyage(cv, beta, t, small) {
    const { g, w, h } = fit(cv), gam = gammaOf(beta), hold = (t % 10) / 8; // 8 s out and back, then 2 s at home
    const f = Math.min(1, hold), home = f >= 1, out = f < .5 ? f * 2 : 2 - f * 2; // share of the way to the star
    const narrow = w < 480, ex = small ? 34 : narrow ? 60 : 86, sx = w - (small ? 26 : narrow ? 34 : 60), gy = h * (small ? .62 : .74), sc = small ? .55 : narrow ? .8 : 1;
    for (let i = 0; i < (small ? 30 : 70); i++) { const a = Math.sin(i * 91.7) * 43758.5, b = Math.sin(i * 12.9) * 9631.1; g.fillStyle = `rgba(237,235,228,${.25 + (a - Math.floor(a)) * .5})`; g.fillRect((a - Math.floor(a)) * w, (b - Math.floor(b)) * h * .9, 1.3, 1.3); }
    // Earth, a house and Alex
    const er = small ? 40 : narrow ? 62 : 86; g.fillStyle = "#1F5E8C"; g.beginPath(); g.arc(ex - er * .35, gy + er * .67, er, 0, 7); g.fill(); g.fillStyle = "#3E8E5A"; g.beginPath(); g.arc(ex - er * .56, gy + er * .49, er * .4, 0, 7); g.fill();
    const hx = ex - (small ? 6 : 10), hy = gy - (small ? 2 : 6), hs = small ? .55 : 1;
    g.fillStyle = "#E9D9B4"; g.fillRect(hx - 18 * hs, hy - 22 * hs, 36 * hs, 22 * hs); g.fillStyle = "#C2553D"; g.beginPath(); g.moveTo(hx - 22 * hs, hy - 22 * hs); g.lineTo(hx, hy - 38 * hs); g.lineTo(hx + 22 * hs, hy - 22 * hs); g.fill();
    g.fillStyle = "#F2C66D"; g.fillRect(hx - 12 * hs, hy - 16 * hs, 8 * hs, 7 * hs); g.fillStyle = "#6B4A2B"; g.fillRect(hx + 3 * hs, hy - 13 * hs, 7 * hs, 13 * hs);
    person(g, hx + 30 * hs, hy, hs, GREEN);
    // the star Maya flies to
    g.fillStyle = GOLD; g.globalAlpha = .3; g.beginPath(); g.arc(sx, gy - (small ? 30 : 52), small ? 10 : 20, 0, 7); g.fill(); g.globalAlpha = 1; g.beginPath(); g.arc(sx, gy - (small ? 30 : 52), small ? 4 : 8, 0, 7); g.fill();
    // the path and the ship
    const x0 = ex + (small ? 18 : 44), x1 = sx - (small ? 16 : 34), py = gy - (small ? 30 : 52);
    g.strokeStyle = "rgba(180,148,255,.3)"; g.setLineDash([3, 5]); g.lineWidth = 1; g.beginPath(); g.moveTo(x0, py); g.lineTo(x1, py); g.stroke(); g.setLineDash([]);
    const px = x0 + (x1 - x0) * out, back = f >= .5 && !home;
    if (beta > .005) ship(g, px, py - (back ? -1 : 1) * (small ? 8 : 16) * Math.sin(out * Math.PI) * 0, sc, back ? -1 : 1, home ? 0 : (small ? 6 : 12) + 4 * Math.sin(t * 20));
    if (small) return;
    // the two counters
    const ageA = (home ? 1 : f) * DAYS, ageM = ageA / gam;
    g.textAlign = "left"; g.fillStyle = GREEN; g.font = '600 14px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'; g.fillText("Alex, at home", 16, 22); g.fillStyle = PALE; g.font = FONT; g.fillText(`has aged ${span(ageA)}`, 16, 40);
    g.textAlign = "right"; g.fillStyle = VIOLET; g.font = '600 14px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'; g.fillText("Maya, on the ship", w - 16, 22); g.fillStyle = PALE; g.font = FONT; g.fillText(`has aged ${span(ageM)}`, w - 16, 40);
    g.textAlign = "center"; g.fillStyle = DIM; const mid = narrow ? w / 2 + 40 : (w + 150) / 2;
    if (beta <= .005) g.fillText(narrow ? "Pick a speed to launch Maya." : "The ship is parked. Pick a speed to send Maya on her trip.", mid, h - 12);
    else if (home) { g.fillStyle = GOLD; g.font = '600 15px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'; g.fillText(narrow ? `Home: Maya is ${span(DAYS - DAYS / gam)} younger` : `Home again: Maya is ${span(DAYS - DAYS / gam)} younger than Alex`, mid, h - 12); g.font = FONT; }
    else g.fillText(narrow ? `${(beta / 2).toFixed(2)} light-years out and back` : `To a star ${(beta / 2).toFixed(2)} light-years away and back, at ${beta >= .99 ? (beta * 100).toFixed(1) : Math.round(beta * 100)}% of light speed`, mid, h - 12);
  }
  const STOPS = [0, .5, .8, .9, .95, .99, .999];
  P.twins = {
    draw: drawTwins, voyage: drawVoyage,
    thumb: (cv) => drawTwins(cv, .9, 5, true),
    loop: (cv) => loop(cv, (t) => drawTwins(cv, .9, t * 2, true)),
    mount(host) {
      const { cv, ctl, say } = frame(host, "A curve of how much a moving clock stretches, beside two clocks: one at home and one on a fast ship");
      const vc = el("canvas", { role: "img", "aria-label": "Alex waves from his house on Earth while Maya flies a ship to a star and back, with how much each has aged" });
      vc.style.height = "210px"; cv.parentNode.insertBefore(vc, cv);
      if ((host.clientWidth || innerWidth) < 480) cv.style.height = "350px"; // the curve sits above the clocks on a phone
      // the slider runs on a log scale toward light speed, so 99.9% is reachable
      const toB = (s) => 1 - Math.pow(10, -3 * s), toS = (b) => b >= .9995 ? 1 : -Math.log10(1 - b) / 3;
      let beta = .8, t = 0; const lab = el("span"), row = el("div", { class: "chips" });
      const r = el("input", { type: "range", min: 0, max: 1, step: .001, value: toS(beta), "aria-label": "Ship speed as a share of light speed", oninput: () => { beta = toB(+r.value); t = 0; tell(); } });
      function tell() {
        const gam = gammaOf(beta), maya = DAYS / gam;
        lab.textContent = `Ship speed: ${beta >= .99 ? (beta * 100).toFixed(1) : Math.round(beta * 100)}% of light speed`;
        say.textContent = beta < .005 ? "Standing still: both clocks agree. Push the ship faster."
          : `γ = ${gam.toFixed(3)}. In one year at home, Maya ages ${span(maya)}, so she comes back ${span(DAYS - maya)} younger than Alex.`;
        row.textContent = ""; for (const b of STOPS) row.append(chip((b * 100).toFixed(b >= .99 && b < 1 && b !== .99 ? 1 : 0) + "%", Math.abs(b - beta) < .0005, () => { beta = b; r.value = toS(b); t = 0; tell(); }));
      }
      ctl.append(el("label", {}, lab, r), row);
      host.append(el("p", { class: "pic-note", text: "γ = 1 / √(1 − v²/c²): for each second on Maya's clock, γ seconds pass at home. The clock hands and the trip play one Earth year as eight seconds; Maya turns around halfway. Real clocks show this too: GPS satellites have to correct for it every day." }));
      tell(); return loop(cv, () => { t += still() ? 0 : .04; const tt = t % 10; drawTwins(cv, beta, still() ? 4 : Math.min(tt, 7.99)); drawVoyage(vc, beta, still() ? 9 : tt); });
    },
  };
})();
