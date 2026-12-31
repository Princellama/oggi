/* Oggi · /VisionBoard motion.
   VBClimb: "How I'll get there" as a chart. Ability goes up, time goes across, and the line climbs from now to the
   target, stopping at each check-in. It is the plan, drawn from the goal's own now, target and check-ins.
   VBMotion: the phone carousel's position, and small lines and bars that draw when they come into view. */
"use strict";
(function () {
  const MON = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  const DAY = 864e5;
  const utc = (s) => { const p = String(s).split("-").map(Number); return Date.UTC(p[0], p[1] - 1, p[2]); };
  const label = (t) => { const d = new Date(t); return MON[d.getUTCMonth()] + " " + d.getUTCDate(); };
  const still = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- numbers inside text: "25 pull-ups", "$1.2K", "1,780" (not clock times, years, ordinals or "Mar 31") ----
  const NUM = /(\d[\d,]*(?:\.\d+)?)\s?([KkMm](?![A-Za-z]))?/g;
  function nums(s) {
    s = String(s == null ? "" : s); const out = []; let m; NUM.lastIndex = 0;
    while ((m = NUM.exec(s))) {
      const before = s.slice(0, m.index), after = s.slice(NUM.lastIndex);
      if (/[:\d]$/.test(before) || /^:\d/.test(after)) continue;
      if (/^(st|nd|rd|th)\b/i.test(after)) continue;
      if (/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s$/i.test(before)) continue;
      const v = parseFloat(m[1].replace(/,/g, "")); if (!isFinite(v)) continue;
      if (/^20[2-3]\d$/.test(m[1]) && !m[2]) continue;
      const k = (m[2] || "").toLowerCase(), mult = k === "k" ? 1e3 : k === "m" ? 1e6 : 1;
      out.push({ v: v * mult, mult, raw: m[1], i: m.index, len: m[1].length });
    }
    return out;
  }

  // ---- a goal becomes points: { t, p (0 to 1 of the way), v, text } ----
  function plan(g) {
    const checks = (g.checks || []).filter((c) => /^\d{4}-\d{2}-\d{2}$/.test(c.d || "")).map((c) => ({ t: utc(c.d), text: c.t })).sort((a, b) => a.t - b.t);
    const year = checks.length ? new Date(checks[0].t).getUTCFullYear() : 2027;
    const t0 = Date.UTC(year, 0, 1), end = Date.UTC(year, 11, 31), t1 = Math.max(end, checks.length ? checks[checks.length - 1].t : 0);
    const tn = nums(g.target)[0]; let nn = nums(g.now)[0];
    if (tn && !nn && checks.some((c) => nums(c.text).some((x) => x.v > 0 && x.v <= tn.v))) nn = { v: 0 };
    const way = (x) => (x.v - nn.v) / (tn.v - nn.v);
    // Numbers only when the check-ins use them too; otherwise ("Play the game") the last check-in is the goal.
    const numeric = !!(tn && nn && tn.v !== nn.v) && (!checks.length || checks.some((c) => nums(c.text).some((x) => way(x) > 0 && way(x) <= 1)));
    const pts = [{ t: t0, p: 0, v: numeric ? nn.v : null, text: g.now, start: true }];
    let last = 0;
    checks.forEach((c, i) => {
      const o = { t: Math.max(c.t, t0 + DAY), p: null, v: null, text: c.text };
      if (numeric) {
        const hit = nums(c.text).map((x) => ({ v: x.v, p: way(x) })).find((x) => x.p >= last && x.p <= 1 && x.p > 0);
        if (hit) { o.v = hit.v; o.p = hit.p; last = hit.p; }
        else if (i === checks.length - 1 && c.t >= end - 31 * DAY) { o.v = tn.v; o.p = 1; }
      } else o.p = (i + 1) / checks.length;
      if (pts[pts.length - 1].t >= o.t) o.t = pts[pts.length - 1].t + DAY; // two on one day
      pts.push(o);
    });
    const z = pts[pts.length - 1];
    if (z.start || z.p === null || z.p < 1) {
      if (!z.start && z.t >= end - DAY) { z.p = 1; if (numeric) z.v = tn.v; }
      else pts.push({ t: t1, p: 1, v: numeric ? tn.v : null, text: g.target ? "Goal: " + g.target : "Goal", added: true });
    }
    pts[pts.length - 1].goal = true;
    for (let i = 1; i < pts.length; i++) if (pts[i].p === null) { // words only: sits on the way between its neighbours
      let j = i + 1; while (pts[j].p === null) j++;
      const a = pts[i - 1], b = pts[j]; pts[i].p = a.p + (b.p - a.p) * (pts[i].t - a.t) / (b.t - a.t);
    }
    const whole = numeric && [nn.v, tn.v].concat(pts.map((q) => q.v)).every((v) => v == null || (v / tn.mult) % 1 === 0);
    const num = (v) => { const x = v / tn.mult, r = whole ? Math.round(x) : Math.round(x * 10) / 10; return /,/.test(tn.raw) ? r.toLocaleString("en-US") : String(r); };
    const tgt = String(g.target || "");
    const pre = numeric && /[$€£]$/.test(tgt.slice(0, tn.i)) ? tgt[tn.i - 1] : "";
    const post = numeric ? ((/^\s?[KkMm](?![A-Za-z])|^\s?%/.exec(tgt.slice(tn.i + tn.len)) || [""])[0].trim()) : "";
    return { pts, numeric, t0, t1, v0: numeric ? nn.v : null, v1: numeric ? tn.v : null, fmt: (v) => pre + num(v) + post };
  }

  // Smooth line through the points that never dips between them (Fritsch-Carlson).
  function curve(pts) {
    const n = pts.length, d = [], m = [];
    for (let i = 0; i < n - 1; i++) d[i] = (pts[i + 1].p - pts[i].p) / (pts[i + 1].t - pts[i].t);
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (let i = 0; i < n - 1; i++) {
      if (!d[i]) { m[i] = m[i + 1] = 0; continue; }
      const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
      if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
    }
    return (t) => {
      if (t <= pts[0].t) return pts[0].p; if (t >= pts[n - 1].t) return pts[n - 1].p;
      let i = 0; while (t > pts[i + 1].t) i++;
      const h = pts[i + 1].t - pts[i].t, s = (t - pts[i].t) / h, s2 = s * s, s3 = s2 * s;
      return (2 * s3 - 3 * s2 + 1) * pts[i].p + (s3 - 2 * s2 + s) * h * m[i] + (3 * s2 - 2 * s3) * pts[i + 1].p + (s3 - s2) * h * m[i + 1];
    };
  }

  // Real numbers logged with Claude, as points on the same scale. The last one from before the year starts the line.
  function actual(P, dots) {
    if (!P.numeric || !dots || !dots.length) return [];
    const out = [{ t: P.t0, v: P.v0, base: true }];
    for (const q of dots) {
      const t = utc(q.d), z = out[out.length - 1];
      if (t <= P.t0) out[0] = { t: P.t0, v: q.v, base: false }; else if (t > P.t1) continue; else if (z.t === t) z.v = q.v; else out.push({ t, v: q.v });
    }
    for (const q of out) q.p = (q.v - P.v0) / (P.v1 - P.v0);
    return out.length > 1 || !out[0].base ? out : [];
  }
  function latest(g, dots) {
    const P = plan(g), a = actual(P, dots); if (!a.length) return null;
    const v = a[a.length - 1].v;
    return { text: P.fmt(v), pct: P.v1 > P.v0 && P.v1 > 0 ? Math.max(0, Math.min(100, Math.round(v / P.v1 * 100))) : null };
  }

  // The small line on each card's button (viewBox 0 0 120 34).
  function spark(g) {
    const P = plan(g), f = curve(P.pts), a = P.t0, b = P.pts[P.pts.length - 1].t; let s = "";
    const X = (t) => (4 + 112 * (t - a) / (b - a)).toFixed(1), Y = (p) => (29 - 24 * p).toFixed(1);
    for (let i = 0; i <= 40; i++) { const t = a + (b - a) * i / 40; s += (i ? "L" : "M") + X(t) + " " + Y(f(t)); }
    return { d: s, dots: P.pts.slice(1).map((q) => ({ x: X(q.t), y: Y(q.p) })) };
  }

  const NS = "http://www.w3.org/2000/svg";
  const S = (tag, at, txt) => { const e = document.createElementNS(NS, tag); for (const k in at || {}) e.setAttribute(k, at[k]); if (txt != null) e.textContent = txt; return e; };
  const H = (tag, at, ...kids) => { const e = document.createElement(tag); for (const k in at || {}) { if (k.startsWith("on")) e.addEventListener(k.slice(2), at[k]); else if (at[k] != null) e.setAttribute(k, at[k]); } for (const c of kids.flat()) if (c != null && c !== false) e.append(c); return e; };

  let raf = 0;
  function open(g, T, dots) {
    const old = document.getElementById("vbc"); if (old) old.remove();
    const P = plan(g), f = curve(P.pts), last = P.pts[P.pts.length - 1], stops = P.pts.slice(1), you = actual(P, dots);
    const big = H("strong", { class: "vbc-big" }), day = H("span", { class: "vbc-day" });
    // Ahead or behind: the latest number against where the plan is that day.
    function verdict() {
      const z = you[you.length - 1], up = P.v1 > P.v0, want = P.v0 + (P.v1 - P.v0) * f(z.t), gap = (z.v - want) * (up ? 1 : -1);
      const a = P.fmt(z.v), n = P.fmt(Math.abs(gap)), same = P.fmt(want) === a || Number(n.replace(/[^\d.]/g, "")) === 0;
      return a + " on " + label(z.t) + ": " + (z.p >= 1 ? "goal reached" : same ? "right on plan" : n + (gap > 0 ? " ahead of plan" : " behind plan"));
    }
    const plot = H("div", { class: "vbc-plot", role: "img", "aria-label": "The plan for " + g.title + ": from " + (g.now || "now") + " to " + (g.target || "the goal") + " by " + label(last.t) + ", with " + stops.length + (stops.length === 1 ? " checkpoint." : " checkpoints.") });
    const rows = stops.map((s, i) => H("li", {}, H("span", { class: "vbc-tick", "aria-hidden": "true" }, s.goal ? "★" : String(i + 1)), H("span", {}, H("b", {}, label(s.t)), " " + s.text)));
    const replay = H("button", { type: "button", class: "vbc-btn", onclick: () => play() }, "Play again");
    const close = H("button", { type: "button", class: "vbc-btn", onclick: () => dlg.close() }, "Close");
    const dlg = H("dialog", { id: "vbc", class: "vbc", "aria-label": "How I'll get there: " + g.title },
      H("div", { class: "vbc-in" },
        H("div", { class: "vbc-head" }, H("div", {}, H("span", { class: "vbc-eye" }, you.length ? "HOW I’LL GET THERE" : "HOW I’LL GET THERE · THE PLAN"), H("h2", {}, g.title)), close),
        H("div", { class: "vbc-count" }, H("span", { class: "vbc-num", "aria-hidden": "true" }, big, day), replay),
        plot,
        you.length > 0 && H("p", { class: "vbc-key" }, H("span", { class: "k-plan" }, "Plan"), H("span", { class: "k-you" }, "You"), H("b", {}, verdict())),
        H("p", { class: "vbc-motto" }, "Just become 1% better. Do something, and repetition will get you there."),
        H("div", { class: "vbc-cols" },
          H("div", {}, H("h3", {}, "Checkpoints"), H("ol", { class: "vbc-stops" }, rows), !(g.checks || []).length && H("p", { class: "vbc-note" }, "No check-ins yet. Add some with Edit on the board and they'll show on the line.")),
          (g.how || []).length > 0 && H("div", {}, H("h3", {}, "The reps"), H("ul", { class: "vbc-how" }, g.how.map((s) => H("li", {}, s)))))));
    for (const k of ["bg", "card", "ink", "muted", "line", "accent", "accent2", "tint", "display", "body"]) dlg.style.setProperty("--c-" + k, T[k]);
    dlg.style.setProperty("--c-on", T.onAccent);
    dlg.addEventListener("keydown", (e) => { if (e.key === "Escape") e.stopPropagation(); });
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
    let w0 = 0;
    const onSize = () => { if (plot.clientWidth !== w0) { build(); frame(last.t); } };
    dlg.addEventListener("close", () => { cancelAnimationFrame(raf); window.removeEventListener("resize", onSize); dlg.remove(); });
    window.addEventListener("resize", onSize);
    document.body.appendChild(dlg); dlg.showModal();

    let X, Y, clip, run, halo, bars, marks, yous;
    function build() {
      const W = w0 = plot.clientWidth, small = W < 560, Ht = small ? 270 : 360;
      const L = small ? 46 : 66, R = small ? 18 : 30, top = 34, bot = 40, base = Ht - bot;
      X = (t) => L + (W - L - R) * (t - P.t0) / (P.t1 - P.t0); Y = (p) => base - 12 - (base - 12 - top) * p;
      const svg = S("svg", { width: W, height: Ht, viewBox: "0 0 " + W + " " + Ht, "aria-hidden": "true" });
      const txt = (x, y, s, c, a) => S("text", { x, y, class: c || "", "text-anchor": a || "start" }, s);
      // axes: ability up, time across
      svg.append(S("line", { x1: L, x2: L, y1: 14, y2: base, class: "ax" }), S("line", { x1: L, x2: W - R + 8, y1: base, y2: base, class: "ax" }),
        S("path", { d: "M" + (L - 4) + " 19L" + L + " 12L" + (L + 4) + " 19", class: "ax" }), S("path", { d: "M" + (W - R + 3) + " " + (base - 4) + "L" + (W - R + 10) + " " + base + "L" + (W - R + 3) + " " + (base + 4), class: "ax" }),
        txt(L + 10, 18, "Ability", "t"), txt(W - R + 8, Ht - 5, "Time", "t", "end"));
      const lx = L - 8;
      for (const q of [P.pts[0], last]) {
        svg.append(S("line", { x1: L, x2: W - R, y1: Y(q.p), y2: Y(q.p), class: "gr" }), txt(lx, Y(q.p) - (P.numeric ? 3 : -4), q.start ? "Now" : "Goal", "t", "end"));
        if (P.numeric) svg.append(txt(lx, Y(q.p) + 12, P.fmt(q.v), "v", "end"));
      }
      const y0 = new Date(P.t0).getUTCFullYear();
      for (let i = 0; i < 12; i++) if (!small || i % 2 === 0) svg.append(txt(X(Date.UTC(y0, i, 15)), base + 16, MON[i], "t", "middle"));
      // one thin bar a week: the reps under the line
      bars = [];
      for (let t = P.t0 + 3 * DAY; t < last.t; t += 7 * DAY) { const y = Y(f(t)); const b = S("rect", { x: X(t) - 1.5, y, width: 3, height: base - y, class: "wk" }); b._t = t; bars.push(b); svg.append(b); }
      let d = ""; for (let i = 0; i <= 160; i++) { const t = P.t0 + (last.t - P.t0) * i / 160; d += (i ? "L" : "M") + X(t).toFixed(1) + " " + Y(f(t)).toFixed(1); }
      clip = S("rect", { x: 0, y: 0, width: 0, height: Ht });
      const cp = S("clipPath", { id: "vbc-clip" }); cp.append(clip);
      const now = Date.now();
      if (now > P.t0 && now < P.t1) svg.append(S("line", { x1: X(now), x2: X(now), y1: top - 8, y2: base, class: "td" }), txt(Math.max(X(now) - 16, L + 62), 18, "Today", "t"));
      svg.append(cp, S("path", { d, class: "gh" }), S("path", { d, class: "ln", "clip-path": "url(#vbc-clip)" }));
      // what really happened, over the plan
      yous = [];
      if (you.length) {
        const cy = (q) => Y(Math.max(-.05, Math.min(1.06, q.p)));
        svg.append(S("path", { d: you.map((q, i) => (i ? "L" : "M") + X(q.t).toFixed(1) + " " + cy(q).toFixed(1)).join(""), class: "yl", "clip-path": "url(#vbc-clip)" }));
        you.forEach((q) => { if (q.base) return; const c = S("circle", { cx: X(q.t), cy: cy(q), r: 5, class: "yd" }); c._t = q.t; yous.push(c); });
      }
      let px = -99, py = -99;
      marks = stops.map((q, i) => {
        const x = X(q.t), y = Y(q.p), m = S("g", { class: "mk" + (q.goal ? " goal" : "") }); m._t = q.t;
        const inner = S("g", { transform: "translate(" + x + " " + y + ")" }), pop = S("g", { class: "pop" });
        pop.append(S("circle", { r: 9, class: "rg" }), S("circle", { r: q.goal ? 11 : 9, class: "ck" }), S("text", { y: 4.5, "text-anchor": "middle", class: "in" }, q.goal ? "★" : String(i + 1)));
        inner.append(pop); m.append(inner);
        if (q.v != null && (Math.abs(x - px) > 34 || Math.abs(y - py) > 18)) { const low = !q.goal && you.length && q.t < you[you.length - 1].t + 20 * DAY; m.append(txt(low ? x + 10 : Math.min(x - (q.goal ? 0 : 4), W - 4), low ? y + 20 : y - 16, P.fmt(q.v), "v lb", low ? "start" : x > W - 40 ? "end" : "middle")); px = x; py = y; }
        svg.append(m); return m;
      });
      halo = S("circle", { r: 13, class: "hl" }); run = S("circle", { r: 5.5, class: "rn" }); svg.append(...yous, halo, run);
      plot.replaceChildren(svg);
    }
    function frame(t) {
      const p = f(t), x = X(t), y = Y(p);
      clip.setAttribute("width", x);
      for (const c of [run, halo]) { c.setAttribute("cx", x); c.setAttribute("cy", y); c.style.opacity = t >= last.t ? 0 : ""; }
      for (const b of bars) b.classList.toggle("on", b._t <= t);
      for (const c of yous) c.classList.toggle("on", c._t <= t);
      marks.forEach((m, i) => { const on = m._t <= t; m.classList.toggle("on", on); rows[i].classList.toggle("on", on); });
      const hit = stops.filter((s) => s.t <= t).pop();
      big.textContent = P.numeric ? P.fmt(P.pts[0].v + (last.v - P.pts[0].v) * p) : hit ? (hit.goal ? "Goal" : "Checkpoint " + (stops.indexOf(hit) + 1)) : "Start";
      day.textContent = "Day " + (Math.round((t - P.t0) / DAY) + 1) + " · " + label(t);
    }
    function play() {
      cancelAnimationFrame(raf);
      if (still()) return frame(last.t);
      // move at a steady pace through the year, with a short stop at every checkpoint
      const HOLD = 420, legs = []; let at = 350;
      for (let i = 1; i < P.pts.length; i++) { const a = P.pts[i - 1].t, b = P.pts[i].t, ms = Math.max(380, 3600 * (b - a) / (last.t - P.t0)); legs.push({ s: at, e: at + ms, a, b }); at += ms + HOLD; }
      const t00 = performance.now(); frame(P.t0);
      const step = (now) => {
        const k = now - t00; let t = P.t0;
        for (const l of legs) { if (k >= l.e) t = l.b; else { if (k > l.s) { const u = (k - l.s) / (l.e - l.s); t = l.a + (l.b - l.a) * (u < .5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u)); } break; } }
        frame(t); if (t < last.t) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }
    build(); play();
  }
  window.VBClimb = { open, spark, plan, actual, latest };

  // ---------- small motion on the board ----------
  const seen = new WeakSet(); let io = null;
  function pos(row) {
    const cards = Array.from(row.children); if (!cards.length) return;
    const mid = row.scrollLeft + row.clientWidth / 2;
    let best = 0, bd = 1e9; cards.forEach((c, i) => { const q = Math.abs(c.offsetLeft - row.offsetLeft + c.offsetWidth / 2 - mid); if (q < bd) { bd = q; best = i; } });
    cards.forEach((c, i) => c.classList.toggle("vb-now", i === best));
    const box = row.parentNode.querySelector(".vb-carpos"); if (!box) return;
    box.querySelector("span").textContent = (best + 1) + " of " + cards.length;
    box.querySelector("i").style.transform = "scaleX(" + (best + 1) / cards.length + ")";
    box.querySelector("[data-go='-1']").disabled = best === 0; box.querySelector("[data-go='1']").disabled = best === cards.length - 1;
    row._i = best;
  }
  function after(root) { // runs after every draw, before the browser paints
    if (!io && "IntersectionObserver" in window) io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { seen.add(e.target); e.target.classList.add("vb-in"); io.unobserve(e.target); } }), { threshold: .4 });
    root.querySelectorAll(".vb-draw").forEach((el) => { if (seen.has(el) || !io) el.classList.add("vb-in"); else io.observe(el); });
    root.querySelectorAll(".vb-car").forEach((row) => {
      const key = row.getAttribute("data-key"); if (row._key !== undefined && row._key !== key) row.scrollLeft = 0; row._key = key;
      if (!row._on) { row._on = 1; let q = 0; row.addEventListener("scroll", () => { if (!q) q = requestAnimationFrame(() => { q = 0; pos(row); }); }, { passive: true }); }
      pos(row);
    });
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest(".vb-carpos button"); if (!b) return;
    const row = b.closest(".vb-carwrap").querySelector(".vb-car"), c = row.children[(row._i || 0) + Number(b.getAttribute("data-go"))];
    if (c) row.scrollTo({ left: c.offsetLeft - row.offsetLeft - (row.clientWidth - c.offsetWidth) / 2, behavior: still() ? "auto" : "smooth" });
  });
  window.VBMotion = { after };
})();
