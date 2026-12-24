/* Oggi · Net Worth drawing, shared by /networth (Eric) and the mentor page (view-only).
   NetWorthView.render(el, data, { coin: true }) draws the whole page from /api/networth or
   /api/v/<token>/networth. Everything is set with textContent; no figure is ever parsed as markup. */
(function () {
  "use strict";
  const SVG = "http://www.w3.org/2000/svg";
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v; else if (k === "text") el.textContent = v; else if (k === "style") el.style.cssText = v; else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false && kid !== "") el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  }
  function s(tag, attrs, text) { const e = document.createElementNS(SVG, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; }
  const usd = (v) => (v < 0 ? "−$" : "$") + Math.round(Math.abs(v)).toLocaleString("en-US");
  const k = (v) => { const a = Math.abs(v); return (v < 0 ? "−$" : "$") + (a >= 1e6 ? (a / 1e6).toFixed(2).replace(/\.?0+$/, "") + "M" : a >= 1000 ? (a >= 1e5 ? Math.round(a / 1000) : (a / 1000).toFixed(1).replace(/\.0$/, "")) + "K" : Math.round(a)); };
  const MON = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  const mLabel = (ym) => MON[+ym.slice(5, 7) - 1] + " " + ym.slice(0, 4);
  const dLabel = (d) => (d ? MON[+d.slice(5, 7) - 1] + " " + +d.slice(8, 10) : "");
  const TYPE_COLOR = { Cash: "var(--nw-mon)", Investments: "var(--nw-navy)", Retirement: "var(--nw-green)", "Real estate": "var(--nw-per)", Business: "var(--nw-cpa)", Vehicle: "var(--nw-gold)", Other: "var(--nw-soft)" };
  const IN_COLORS = ["var(--nw-cpa)", "var(--nw-med)", "var(--nw-per)", "var(--nw-mon)", "var(--nw-navy)", "var(--nw-gold)"];
  const observers = [];

  function hero(d) {
    const box = h("div", { class: "nw-big" });
    box.append(h("span", { text: d.mentor ? "Net worth now" : "Where you are now" }), h("b", { class: "nw-num", text: d.hasAccounts ? usd(d.net) : "—" }));
    if (d.startOfYear != null && d.hasAccounts) { const ch = d.net - d.startOfYear; box.append(h("span", { text: `${ch >= 0 ? "Up" : "Down"} ${usd(Math.abs(ch))} since the first reading of ${d.year}` })); }
    else if (!d.hasAccounts) box.append(h("span", { text: d.mentor ? "Not filled in yet." : "Add what you own under Edit to see it." }));
    const g = d.goal;
    if (g.target) {
      const base = d.startOfYear != null ? d.startOfYear : 0;
      const pct = Math.max(0, Math.min(100, ((d.net - base) / Math.max(1, g.target - base)) * 100));
      box.append(h("div", { class: "nw-track", role: "img", "aria-label": `${Math.round(pct)}% of the way to the target` }, h("i", { style: `width:${pct}%` })),
        h("div", { class: "nw-to" }, h("span", { text: g.by ? `Target by ${mLabel(g.by.slice(0, 7))}` : "Target" }), h("b", { class: "nw-num", text: usd(g.target) })));
    }
    const chart = h("div", { class: "nw-chart" }, h("div", { class: "nw-legend" }, h("span", {}, h("i", { style: "background:var(--nw-navy)" }), "Net worth"), g.target ? h("span", {}, h("i", { style: "background:var(--nw-gold)" }), "Pace to target") : null));
    const svg = s("svg", { role: "img", "aria-label": "Net worth by month" + (g.target ? " with the pace to the target" : "") });
    chart.append(svg);
    const draw = () => {
      const W = svg.clientWidth || 600, H = 220, p = { l: 48, r: 14, t: 16, b: 24 };
      svg.replaceChildren(); svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      const pts = d.history.map((x) => ({ t: +x.month.slice(0, 4) * 12 + +x.month.slice(5, 7) - 1, v: x.net }));
      if (!pts.length) { svg.append(s("text", { x: W / 2, y: H / 2, "text-anchor": "middle", class: "nw-muted" }, "The line starts with your first month of figures.")); return; }
      const tgt = g.target && g.by ? { t: +g.by.slice(0, 4) * 12 + +g.by.slice(5, 7) - 1, v: g.target } : null;
      const t0 = Math.min(pts[0].t, pts[pts.length - 1].t - 5), t1 = Math.max(tgt ? tgt.t : 0, pts[pts.length - 1].t + 1);
      const vals = pts.map((x) => x.v).concat(tgt ? [tgt.v] : []);
      let lo = Math.min(...vals), hi = Math.max(...vals); const pad = (hi - lo || Math.abs(hi) || 1) * 0.12; lo -= pad; hi += pad;
      const x = (t) => p.l + ((t - t0) / Math.max(1, t1 - t0)) * (W - p.l - p.r), y = (v) => p.t + (1 - (v - lo) / (hi - lo)) * (H - p.t - p.b);
      for (let i = 0; i <= 3; i++) { const v = lo + ((hi - lo) * i) / 3; svg.append(s("line", { x1: p.l, x2: W - p.r, y1: y(v), y2: y(v), class: "nw-grid" }), s("text", { x: 2, y: y(v) + 4, class: "nw-muted" }, k(v))); }
      for (let t = Math.ceil(t0 / 12) * 12; t <= t1; t += 12) svg.append(s("text", { x: x(t), y: H - 6, class: "nw-muted" }, String(t / 12)));
      const last = pts[pts.length - 1];
      if (tgt) { svg.append(s("path", { d: `M${x(last.t)},${y(last.v)} L${x(tgt.t)},${y(tgt.v)}`, class: "nw-pace" }), s("circle", { cx: x(tgt.t), cy: y(tgt.v), r: 5, fill: "var(--nw-gold)" })); svg.append(s("text", { x: x(tgt.t) - 6, y: y(tgt.v) - 10, "text-anchor": "end", class: "nw-gold-t" }, "Target " + k(tgt.v))); }
      svg.append(s("path", { d: pts.map((q, i) => (i ? "L" : "M") + x(q.t) + "," + y(q.v)).join(" "), class: "nw-line" }), s("circle", { cx: x(last.t), cy: y(last.v), r: 5, fill: "var(--nw-navy)" }));
    };
    const ro = new ResizeObserver(draw); ro.observe(svg); observers.push(ro);
    return h("div", { class: "nw-hero" }, box, chart);
  }

  function sheet(d, o) {
    const col = (title, rows, total, empty, color) => {
      const c = h("div", { class: "nw-col" }, h("h3", { text: title }));
      if (!rows.length) c.append(h("p", { class: "nw-empty", text: empty }));
      for (const r of rows) {
        const n = h("span", { class: "nw-n" }, r.label);
        if (r.coin && o.coin) n.append(h("a", { class: "nw-chip red", href: "/coin#cards", text: "Coin" }));
        if (r.sub) n.append(h("small", { text: r.sub }));
        c.append(h("div", { class: "nw-row" }, n, h("span", { class: "nw-v nw-num", text: usd(r.value) }), h("span", { class: "nw-bar" }, h("i", { style: `width:${total ? (r.value / total) * 100 : 0}%;background:${color(r)}` }))));
      }
      c.append(h("div", { class: "nw-tot" }, h("span", { text: title === "Own" ? "Assets" : "Debts" }), h("span", { class: "nw-num", text: usd(total) })));
      return c;
    };
    return h("section", { id: "sheet", class: "nw-sec" },
      h("div", { class: "nw-head" }, h("h2", { text: "Balance sheet, lite" }), h("small", { text: d.cardsAsOf ? `Cards as of ${dLabel(d.cardsAsOf)}` : "What's owned, what's owed" })),
      h("div", { class: "nw-bs" },
        col("Own", d.own, d.ownTotal, d.mentor ? "Nothing listed yet." : "Nothing yet. Add an account under Edit.", (r) => TYPE_COLOR[r.type] || "var(--nw-green)"),
        col("Owe", d.owe, d.oweTotal, "No debts listed.", () => "var(--nw-red)")),
      h("div", { class: "nw-eq" }, h("span", { class: "nw-num", text: usd(d.ownTotal) }), h("span", { text: "−" }), h("span", { class: "nw-num", text: usd(d.oweTotal) }), h("span", { text: "=" }), h("span", { class: "nw-res nw-num", text: usd(d.net) + " net worth" })));
  }

  function flow(d) {
    const sec = h("section", { id: "flow", class: "nw-sec" }, h("div", { class: "nw-head" }, h("h2", { text: "Money flow" }), h("small", { text: "Month to month, then the year so far" })));
    const kept = d.inTotal - d.outTotal;
    const outName = d.outSource === "cards" ? "Card spending" : "Money out";
    sec.append(h("div", { class: "nw-tiles" },
      h("div", { class: "nw-tile g" }, h("span", { text: `Money in, ${d.year}` }), h("b", { class: "nw-num", text: d.inTotal ? usd(d.inTotal) : "—" })),
      h("div", { class: "nw-tile r" }, h("span", { text: `${outName}, ${d.year}` }), h("b", { class: "nw-num", text: d.outTotal ? usd(d.outTotal) : "—" })),
      h("div", { class: "nw-tile" }, h("span", { text: "Left after that" }), h("b", { class: "nw-num", text: d.inTotal ? usd(kept) : "—" })),
      h("div", { class: "nw-tile" }, h("span", { text: "Kept rate" }), h("b", { class: "nw-num", text: d.inTotal ? Math.round((kept / d.inTotal) * 100) + "%" : "—" }))));
    // months
    const mx = Math.max(1, ...d.months.map((m) => Math.max(m.in || 0, m.out || 0)));
    const anyMonths = d.months.some((m) => m.in != null || m.out != null);
    sec.append(h("h3", { class: "nw-h3", text: "Month to month" }));
    if (anyMonths) sec.append(h("div", { class: "nw-legend" }, h("span", {}, h("i", { style: "background:var(--nw-green)" }), "Money in"), h("span", {}, h("i", { style: "background:var(--nw-red)" }), "Money out")),
      h("div", { class: "nw-months", role: "img", "aria-label": "Money in and out for the last 12 months" },
        d.months.map((m) => h("div", { class: "nw-m", title: `${mLabel(m.month)}: in ${m.in != null ? usd(m.in) : "—"}, out ${m.out != null ? usd(m.out) : "—"}` },
          h("div", { class: "nw-pair" }, h("i", { class: "in" + (m.in == null ? " none" : ""), style: `height:${((m.in || 0) / mx) * 100}%` }), h("i", { class: "out" + (m.out == null ? " none" : ""), style: `height:${((m.out || 0) / mx) * 100}%` })),
          h("small", { text: m.label })))));
    else sec.append(h("div", { class: "nw-off" }, h("p", { text: d.mentor ? "Monthly figures aren't logged yet." : "No months logged yet. Add money in and out by month under Edit, and the bars fill in here. Coin's card spending fills the out side once Coin keeps it by month." })));
    // sankey
    sec.append(h("h3", { class: "nw-h3", text: `Where the ${d.year} money went` }));
    const box = h("div", { class: "nw-flow" }), svg = s("svg", { role: "img", "aria-label": `Where ${d.year} money came from and where it went` });
    box.append(svg); sec.append(box);
    const draw = () => {
      const W = svg.clientWidth || 700, narrow = W < 560;
      let left = d.inLines.map((x, i) => ({ name: x.name, v: x.amount, c: IN_COLORS[i % IN_COLORS.length] }));
      const top = d.outLines.slice(0, 6), rest = d.outLines.slice(6).reduce((a, x) => a + x.amount, 0);
      let right = top.map((x) => ({ name: x.name, v: x.amount, c: "var(--nw-red)" }));
      if (rest > 0) right.push({ name: "Other " + (d.outSource === "cards" ? "card spending" : "spending"), v: rest, c: "var(--nw-red)" });
      const IN = d.inTotal, OUT = d.outTotal;
      if (!IN && !OUT) { svg.setAttribute("viewBox", `0 0 ${W} 60`); svg.style.height = "60px"; svg.replaceChildren(s("text", { x: W / 2, y: 34, "text-anchor": "middle", class: "nw-muted" }, "Nothing logged for this year yet.")); return; }
      if (IN > OUT) right.push({ name: d.outSource === "cards" ? "Not in Coin yet" : "Not spent", v: IN - OUT, c: "var(--nw-grey)", rest: true });
      if (OUT > IN) left.push({ name: IN ? "Not logged yet" : outName, v: OUT - IN, c: "var(--nw-grey)", rest: true });
      const total = Math.max(IN, OUT), gap = 8, nw = 12, lw = narrow ? 96 : 140, rw = narrow ? 128 : 190;
      const H = Math.max(260, 26 * Math.max(left.length, right.length) + 140);
      svg.replaceChildren(); svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.style.height = H + "px";
      const sc = (H - 30 - gap * (Math.max(left.length, right.length) - 1)) / total;
      const xl = lw, xm = W / 2 - nw / 2, xr = W - rw - nw, mh = total * sc, my = 10;
      svg.append(s("rect", { x: xm, y: my, width: nw, height: mh, rx: 2, class: "nw-mid" }));
      const band = (x1, y1, x2, y2, hgt, c, op) => s("path", { d: `M${x1},${y1} C${(x1 + x2) / 2},${y1} ${(x1 + x2) / 2},${y2} ${x2},${y2} L${x2},${y2 + hgt} C${(x1 + x2) / 2},${y2 + hgt} ${(x1 + x2) / 2},${y1 + hgt} ${x1},${y1 + hgt}Z`, fill: c, opacity: op });
      const lspan = left.reduce((a, x) => a + x.v * sc, 0) + gap * (left.length - 1);
      let ly = my + (mh - lspan) / 2, mo = my;
      for (const n of left) { const hh = n.v * sc; svg.append(band(xl + nw, ly, xm, mo, hh, n.c, 0.28), s("rect", { x: xl, y: ly, width: nw, height: Math.max(2, hh), rx: 2, fill: n.c }), s("text", { x: xl - 6, y: ly + hh / 2, "text-anchor": "end", class: "nw-t" }, narrow && n.name.length > 13 ? n.name.slice(0, 12) + "…" : n.name), s("text", { x: xl - 6, y: ly + hh / 2 + 14, "text-anchor": "end", class: "nw-muted" }, k(n.v))); ly += hh + gap; mo += hh; }
      const rspan = right.reduce((a, x) => a + x.v * sc, 0) + gap * (right.length - 1);
      let ry = my + Math.max(0, (mh - rspan) / 2), mo2 = my;
      for (const n of right) { const hh = n.v * sc; svg.append(band(xm + nw, mo2, xr, ry, hh, n.c, 0.22), s("rect", { x: xr, y: ry, width: nw, height: Math.max(2, hh), rx: 2, fill: n.c }), s("text", { x: xr + nw + 6, y: ry + Math.max(hh, 2) / 2 + 4, class: "nw-t" }, (narrow && n.name.length > 15 ? n.name.slice(0, 14) + "…" : n.name) + "  " + k(n.v))); ry += Math.max(hh, 2) + gap; mo2 += hh; }
      svg.append(s("text", { x: xm + nw / 2, y: H - 4, "text-anchor": "middle", class: "nw-muted" }, (IN ? "Money in " + k(IN) : outName + " " + k(OUT))));
    };
    const ro = new ResizeObserver(draw); ro.observe(svg); observers.push(ro);
    if (d.outSource === "cards") sec.append(h("p", { class: "nw-note", text: `Money out is card spending${d.outThrough ? " through " + dLabel(d.outThrough) : ""}. Taxes, home costs and bank transfers aren't in it yet.` }));
    return sec;
  }

  function path(d) {
    const sec = h("section", { id: "path", class: "nw-sec" }, h("div", { class: "nw-head" }, h("h2", { text: "The path" }), h("small", { text: "Where it stands, and how to get there" })));
    const g = d.goal;
    if (d.hasAccounts && g.target) {
      const stops = [];
      if (d.startOfYear != null && d.history.length > 1) stops.push([d.history[0].month ? mLabel(d.history[0].month) : "Start", d.history[0].net, true]);
      stops.push(["Now", d.net, true]);
      if (g.target > d.net) { if (g.by) stops.push(["Halfway", (d.net + g.target) / 2, false]); stops.push([g.by ? mLabel(g.by.slice(0, 7)) : "Target", g.target, false]); } else stops.push(["Target", g.target, true]);
      sec.append(h("div", { class: "nw-path", style: `grid-template-columns:repeat(${stops.length},minmax(0,1fr))` }, stops.map(([l, v, done]) => h("div", { class: "nw-stop" + (done ? " done" : "") }, h("i"), h("b", { class: "nw-num", text: k(v) }), h("span", { text: l })))));
    }
    sec.append(h("div", { class: "nw-levers" }, d.levers.map((x) => h("div", { class: "nw-lever" }, h("h3", { text: x.title }), h("div", { class: "nw-k nw-num", text: x.value }), h("p", { text: x.text })))));
    if (d.notes && d.notes.length) sec.append(h("div", { class: "nw-covey" }, h("div", { class: "nw-face", "aria-hidden": "true", text: "C" }),
      h("div", {}, h("h3", { text: "Covey" }), h("span", { class: "nw-role", text: "Your money coach, on what moves the number" }), h("ul", {}, d.notes.map((n) => h("li", { class: n.level, text: n.text }))))));
    return sec;
  }

  function render(el, d, o) {
    o = o || {};
    while (observers.length) observers.pop().disconnect();
    el.replaceChildren();
    el.classList.add("nw");
    if (!d || d.on === false) { el.append(h("div", { class: "nw-off" }, h("h2", { text: "Net worth" }), h("p", { text: (d && d.message) || "Eric's net worth page is private right now. Contact Eric to request access." }))); return; }
    el.append(h("div", { id: "overview" }, o.title === false ? null : h("h1", { class: "nw-title", text: "Net worth" }), d.mentor ? h("p", { class: "nw-sub", text: "A view-only copy Eric shares with his mentors." }) : null, hero(d)), sheet(d, o), flow(d), path(d));
  }
  window.NetWorthView = { render };
})();
