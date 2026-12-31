/* Oggi · /VisionBoard runtime.
   The pages in visionboard-pages.js are templates with {{ dotted.paths }}, <sc-for list as> and <sc-if value>,
   plus a Component class whose renderVals() returns the values. This renders them to HTML, patches the DOM
   in place (so open panels and focus stay put) and routes clicks and inputs to the handlers by number.
   Theme (vbtheme.js), the habit tracker and the reflections are kept on the device. */
"use strict";
(function () {
  const root = document.getElementById("vb");
  const page = ({ timeline: "timeline", habits: "habits", "2026": "review" })[(location.pathname.split("/")[2] || "").toLowerCase()] || "main";
  const LS = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || "null"); localStorage.setItem(k, JSON.stringify(v)); } catch { return null; } };

  // Monday of this week, so the tracker starts fresh each week.
  const ymd = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const weekOf = (() => { const d = new Date(); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return ymd(d); })();

  class DCLogic {
    constructor() { this.state = {}; }
    setState(patch) {
      Object.assign(this.state, patch);
      if ("theme" in patch) LS("vb.theme", this.state.theme);
      const keep = Object.assign({}, this.state); delete keep.sel; delete keep.theme; delete keep.poster; delete keep.png; delete keep.form; delete keep.del; delete keep.msg; delete keep.msgBad; delete keep.busy; delete keep.formErr;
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
      if (x.hasAttribute("data-vb-keep")) continue; // drawn by another script (the Actions log)
      patch(x, y);
    }
    while (a.length > b.length) from.removeChild(from.lastChild);
  }

  let newComments = ""; // " (2 new)" on the Share tab
  let comp, tree, first = true;
  const WRAP = (inner) => '<div class="vb-outer vb-th-{{ T.key }} {{ T.mode }}" style="min-height: 100vh; box-sizing: border-box; background-color: {{ T.bg }}; color: {{ T.ink }}; font-family: {{ T.body }}; font-size: 18px; line-height: 1.5; padding: 24px 16px 96px"><div class="vb-inner" style="max-width: 1200px; margin: 0 auto; display: flex; flex-direction: column; gap: 48px">' + inner + "</div></div>";

  function draw() {
    handlers = [];
    const vals = comp.renderVals();
    vals.newComments = newComments;
    document.documentElement.style.background = vals.T.bg;
    const tc = document.querySelector('meta[name="theme-color"]'); if (tc) tc.setAttribute("content", vals.T.bg);
    const html = render(tree, [vals]);
    const tmp = document.createElement("div"); tmp.innerHTML = html;
    if (first) { root.innerHTML = ""; while (tmp.firstChild) root.appendChild(tmp.firstChild); first = false; restoreNotes(); }
    else patch(root, tmp);
    const art = document.getElementById("vb-lounge-art"); // the lounge drawing, drawn once and left alone by patch()
    if (art && !art.firstChild && window.VB_LOUNGE_SVG) art.innerHTML = window.VB_LOUNGE_SVG;
    if (window.VBMotion) window.VBMotion.after(root);
    const box = document.getElementById("vb-actions");
    if (box && window.VBActions && box !== mounted) { mounted = box; window.VBActions.mount(box, { mode: "eric" }); }
  }
  let mounted = null;
  const isPhone = window.matchMedia("(max-width: 700px)");
  if (isPhone.addEventListener) isPhone.addEventListener("change", () => { if (comp && page === "main") draw(); });
  // A habit ticked on the tracker goes in the Actions log for that day (unticked comes out).
  window.vbHabitDone = function (habit, dayIndex, done) {
    const p = weekOf.split("-").map(Number); const d = new Date(p[0], p[1] - 1, p[2] + dayIndex);
    window.vbApi("PUT", "/api/visionboard/actions/habit", { habit, date: ymd(d), done }).catch(() => {});
  };

  function restoreNotes() {
    root.querySelectorAll("textarea[id]:not([id^='vb-f-'])").forEach((t) => { const v = LS("vb.note." + t.id); if (v && !t.value) t.value = v; });
  }

  function fire(e, type) {
    const el = e.target.closest("[data-vbon-" + type + "]");
    if (!el || !root.contains(el)) return;
    const fn = handlers[Number(el.getAttribute("data-vbon-" + type))];
    if (typeof fn === "function") fn(e);
  }
  root.addEventListener("click", (e) => fire(e, "click"));
  root.addEventListener("submit", (e) => fire(e, "submit"));
  root.addEventListener("input", (e) => {
    if (e.target.matches("textarea[id]:not([id^='vb-f-'])")) LS("vb.note." + e.target.id, e.target.value);
    fire(e, "change");
  });
  // The phone menu: opens under the top line, closes on a second tap, a tap elsewhere or Escape.
  const menu = (on) => { const t = root.querySelector(".vb-top"), b = t && t.querySelector(".vb-menubtn"); if (!b) return; t.classList.toggle("open", on); b.setAttribute("aria-expanded", on ? "true" : "false"); };
  document.addEventListener("click", (e) => { const t = root.querySelector(".vb-top"); if (!t) return; if (e.target.closest(".vb-menubtn")) menu(!t.classList.contains("open")); else if (!e.target.closest(".vb-menu") || e.target.closest("a")) menu(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") menu(false); });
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

  // ---- editing helpers used by the board page ----
  window.vbApi = async function (method, url, body) {
    const r = await fetch(url, { method, credentials: "same-origin", headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) { location.href = "/"; throw new Error("Signed out"); }
    if (!r.ok) throw new Error(j.error || "That didn't save. Try again.");
    return j;
  };
  // Shrink a picked photo on the phone (longest side 1200 px, JPEG) before it goes up.
  function shrink(file) {
    return new Promise((ok, no) => {
      const url = URL.createObjectURL(file); const im = new Image();
      im.onload = () => {
        const s = Math.min(1, 1200 / Math.max(im.naturalWidth, im.naturalHeight));
        const c = document.createElement("canvas"); c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        ok(c.toDataURL("image/jpeg", 0.85));
      };
      im.onerror = () => { URL.revokeObjectURL(url); no(new Error("That file isn't a photo Oggi can read.")); };
      im.src = url;
    });
  }
  window.vbPickPhoto = function (goalId) {
    return new Promise((ok, no) => {
      const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*"; inp.style.display = "none";
      inp.onchange = async () => {
        const f = inp.files && inp.files[0]; inp.remove();
        if (!f) return ok(false);
        try {
          comp.setState({ msg: "Saving the photo…", msgBad: false });
          await window.vbApi("POST", "/api/visionboard/goal/" + encodeURIComponent(goalId) + "/photo", { image: await shrink(f) });
          await window.vbRefresh({});
          ok(true);
        } catch (e) { no(e); }
      };
      document.body.appendChild(inp); inp.click();
    });
  };
  window.vbRefresh = function (patch) { return boot(patch || {}); };

  async function boot(patch) {
    const r = await fetch("/api/visionboard", { credentials: "same-origin" });
    if (r.status === 401) { location.href = "/"; return; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return fail(j.error || "The vision board couldn't load just now.");
    const P = window.VB_PAGES[page];
    tree = parse(P.tpl ? WRAP(P.tpl) : "");
    const Component = P.make(j, DCLogic);
    const prev = comp ? comp.state : null;
    comp = new Component({});
    if (prev) Object.assign(comp.state, prev);
    else {
      const saved = LS("vb.state." + page);
      if (saved && saved.s) {
        const s = Object.assign({}, saved.s);
        if (saved.weekOf !== weekOf) delete s.week;
        if (page === "main" && !LS("vb.lounge.v1")) { delete s.view; LS("vb.lounge.v1", 1); } // open on the new lounge once
        if (page === "main" && isPhone.matches && !LS("vb.car.v1")) { delete s.view; LS("vb.car.v1", 1); } // and phones on the carousel once
        Object.assign(comp.state, s);
      }
      const th = LS("vb.theme"); // themes from before the Lounge restyle open as Lounge
      comp.state.theme = window.VB_THEMES && window.VB_THEMES[th] ? th : "lounge";
    }
    // The tracker shows what is saved, so a habit ticked on Meow or another device is ticked here too.
    if (page === "habits" && j.habitDays) {
      const p = weekOf.split("-").map(Number), wk = [0, 1, 2, 3, 4, 5, 6].map((i) => ymd(new Date(p[0], p[1] - 1, p[2] + i)));
      comp.state.week = Object.fromEntries(j["habits.TRACKED"].map((id) => [id, wk.map((x) => ((j.habitDays[id] || []).includes(x) ? 1 : 0))]));
    }
    Object.assign(comp.state, patch);
    draw();
  }
  boot({}).catch(() => fail("The vision board couldn't load just now. Check the connection and refresh."))
    .then(() => (comp ? fetch("/api/visionboard/share/new", { credentials: "same-origin" }).then((r) => (r.ok ? r.json() : { n: 0 })).then((j) => { if (j.n) { newComments = " (" + j.n + " new)"; draw(); } }) : null))
    .catch(() => {});
})();
