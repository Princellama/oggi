/* Oggi · /VisionBoard runtime.
   The pages in visionboard-pages.js are templates with {{ dotted.paths }}, <sc-for list as> and <sc-if value>,
   plus a Component class whose renderVals() returns the values. This renders them to HTML, patches the DOM
   in place (so open panels and focus stay put) and routes clicks and inputs to the handlers by number.
   Theme, the habit tracker and the reflections are kept on the device. */
"use strict";
(function () {
  const root = document.getElementById("vb");
  const page = ({ timeline: "timeline", habits: "habits", "2026": "review" })[(location.pathname.split("/")[2] || "").toLowerCase()] || "main";
  const LS = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || "null"); localStorage.setItem(k, JSON.stringify(v)); } catch { return null; } };

  // Monday of this week, so the tracker starts fresh each week.
  const weekOf = (() => { const d = new Date(); const day = (d.getDay() + 6) % 7; d.setDate(d.getDate() - day); return d.toISOString().slice(0, 10); })();

  class DCLogic {
    constructor() { this.state = {}; }
    setState(patch) {
      Object.assign(this.state, patch);
      if ("theme" in patch) LS("vb.theme", this.state.theme);
      const keep = Object.assign({}, this.state); delete keep.sel; delete keep.theme; delete keep.poster; delete keep.png;
      LS("vb.state." + page, { weekOf, s: keep });
      draw();
    }
  }

  // ---- template parsing: split out sc-for / sc-if into a tree ----
  function parse(src) {
    const re = /<sc-(for|if)\b([^>]*)>|<\/sc-(for|if)>/g;
    const rootN = { kids: [] }; const stack = [rootN]; let last = 0, m;
    while ((m = re.exec(src))) {
      if (m.index > last) stack[stack.length - 1].kids.push(src.slice(last, m.index));
      last = re.lastIndex;
      if (m[1]) {
        const a = m[2];
        const get = (n) => { const r = new RegExp(n + '="\\{\\{\\s*([\\w.]+)\\s*\\}\\}"').exec(a) || new RegExp(n + '="([^"]*)"').exec(a); return r ? r[1] : ""; };
        const node = m[1] === "for" ? { t: "for", list: get("list"), as: get("as"), kids: [] } : { t: "if", value: get("value"), kids: [] };
        stack[stack.length - 1].kids.push(node); stack.push(node);
      } else stack.pop();
    }
    if (last < src.length) rootN.kids.push(src.slice(last));
    return rootN.kids;
  }

  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function look(path, scope) {
    if (path === "true") return true; if (path === "false") return false;
    const parts = path.split(".");
    let v;
    for (let i = scope.length - 1; i >= 0; i--) if (scope[i] && Object.prototype.hasOwnProperty.call(scope[i], parts[0])) { v = scope[i][parts[0]]; break; }
    for (let i = 1; i < parts.length && v != null; i++) v = v[parts[i]];
    return v;
  }

  let handlers = [];
  function renderText(s, scope) {
    s = s.replace(/\bon([A-Z][a-z]+)="\{\{\s*([\w.]+)\s*\}\}"/g, (_, ev, p) => {
      const fn = look(p, scope); handlers.push(fn);
      return "data-vbon-" + ev.toLowerCase() + '="' + (handlers.length - 1) + '"';
    });
    return s.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, p) => esc(look(p, scope)));
  }
  function render(nodes, scope) {
    let out = "";
    for (const n of nodes) {
      if (typeof n === "string") out += renderText(n, scope);
      else if (n.t === "if") { if (look(n.value, scope)) out += render(n.kids, scope); }
      else { const list = look(n.list, scope) || []; for (const item of list) out += render(n.kids, scope.concat([{ [n.as]: item }])); }
    }
    return out;
  }

  // ---- a small DOM patch: keep nodes that match, replace the rest ----
  function patch(from, to) {
    const a = from.childNodes, b = Array.from(to.childNodes);
    for (let i = 0; i < b.length; i++) {
      const x = a[i], y = b[i];
      if (!x) { from.appendChild(y); continue; }
      if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName) { from.replaceChild(y, x); continue; }
      if (x.nodeType === 3 || x.nodeType === 8) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; continue; }
      if (x.nodeType !== 1) continue;
      for (const at of Array.from(x.attributes)) if (!y.hasAttribute(at.name)) x.removeAttribute(at.name);
      for (const at of Array.from(y.attributes)) if (x.getAttribute(at.name) !== at.value) {
        x.setAttribute(at.name, at.value);
        if (at.name === "value" && "value" in x && x.type === "range") x.value = at.value;
      }
      if (x.nodeName === "TEXTAREA") continue; // what Eric typed stays
      patch(x, y);
    }
    while (a.length > b.length) from.removeChild(from.lastChild);
  }

  let comp, tree, first = true;
  const WRAP = (inner) => '<div class="vb-outer" style="min-height: 100vh; box-sizing: border-box; background-color: {{ T.bg }}; background-image: repeating-linear-gradient(0deg, transparent 0 31px, {{ T.lines }} 31px 32px); color: {{ T.ink }}; font-family: \'Josefin Sans\', system-ui, sans-serif; font-size: 17px; line-height: 1.5; padding: 24px 16px 96px"><div class="vb-inner" style="max-width: 1200px; margin: 0 auto; display: flex; flex-direction: column; gap: 48px">' + inner + "</div></div>";

  function draw() {
    handlers = [];
    const vals = comp.renderVals();
    document.documentElement.style.background = vals.T.bg;
    const html = render(tree, [vals]);
    const tmp = document.createElement("div"); tmp.innerHTML = html;
    if (first) { root.innerHTML = ""; while (tmp.firstChild) root.appendChild(tmp.firstChild); first = false; restoreNotes(); }
    else patch(root, tmp);
  }

  function restoreNotes() {
    root.querySelectorAll("textarea[id]").forEach((t) => { const v = LS("vb.note." + t.id); if (v && !t.value) t.value = v; });
  }

  function fire(e, type) {
    const el = e.target.closest("[data-vbon-" + type + "]");
    if (!el || !root.contains(el)) return;
    const fn = handlers[Number(el.getAttribute("data-vbon-" + type))];
    if (typeof fn === "function") fn(e);
  }
  root.addEventListener("click", (e) => fire(e, "click"));
  root.addEventListener("input", (e) => {
    if (e.target.matches("textarea[id]")) LS("vb.note." + e.target.id, e.target.value);
    fire(e, "change");
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && comp && comp.state.sel && page === "main") comp.setState({ sel: null }); });

  // One-page board as a PNG: html2canvas (vendored, MIT) on #vb-poster at full size.
  function loadH2C() {
    if (window.html2canvas) return Promise.resolve(window.html2canvas);
    return new Promise((ok, no) => { const sc = document.createElement("script"); sc.src = "/vendor/html2canvas.min.js"; sc.onload = () => ok(window.html2canvas); sc.onerror = no; document.head.appendChild(sc); });
  }
  window.vbSavePng = async function () {
    const h2c = await loadH2C();
    const wrap = document.getElementById("vb-poster-wrap"), el = document.getElementById("vb-poster");
    const z = wrap.style.zoom; wrap.style.zoom = "1";
    try {
      await Promise.all(Array.from(el.querySelectorAll("img")).map((im) => (im.complete ? null : new Promise((r) => { im.onload = im.onerror = r; }))));
      const canvas = await h2c(el, { scale: 1.5, useCORS: true, backgroundColor: null, logging: false, windowWidth: 1700 });
      const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "VisionBoard-2027.png";
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    } finally { wrap.style.zoom = z; }
  };

  function fail(msg) {
    root.innerHTML = '<div style="max-width: 560px; margin: 80px auto; padding: 0 20px; font-family: system-ui, sans-serif; line-height: 1.5"><p style="font-size: 13px; letter-spacing: 0.2em; font-weight: 700">OGGI / VISIONBOARD</p><p>' + esc(msg) + '</p><p><a href="/">Back to Oggi</a></p></div>';
  }

  fetch("/api/visionboard", { credentials: "same-origin" }).then(async (r) => {
    if (r.status === 401) { location.href = "/"; return; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return fail(j.error || "The vision board couldn't load just now.");
    const P = window.VB_PAGES[page];
    tree = parse(P.tpl ? WRAP(P.tpl) : "");
    const Component = P.make(j, DCLogic);
    comp = new Component({});
    const saved = LS("vb.state." + page);
    if (saved && saved.s) {
      const s = Object.assign({}, saved.s);
      if (saved.weekOf !== weekOf) delete s.week;
      Object.assign(comp.state, s);
    }
    comp.state.theme = LS("vb.theme") || comp.state.theme || "paper";
    draw();
  }).catch(() => fail("The vision board couldn't load just now. Check the connection and refresh."));
})();
