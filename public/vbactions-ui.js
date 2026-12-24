/* Oggi · the VisionBoard Actions log, drawn on Eric's board (/VisionBoard) and on the Mentor Board (/v/<token>).
   VBActions.mount(el, { mode: "eric" | "mentor" | "preview", base })   base: "/api/v/<token>" for a mentor.
   Text is only ever set as text, never as HTML. */
"use strict";
(function () {
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else if (k === "class") el.className = v; else if (k === "text") el.textContent = v; else el.setAttribute(k, v === true ? "" : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) el.append(c);
    return el;
  }
  const LS = (v) => { try { if (v === undefined) return localStorage.getItem("vb.guest") || ""; localStorage.setItem("vb.guest", v); } catch { return ""; } };
  const dayKey = (iso) => { const d = new Date(iso); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); };
  function dayLabel(iso) {
    const d = new Date(iso), t = new Date(), y = new Date(); y.setDate(t.getDate() - 1);
    if (dayKey(iso) === dayKey(t.toISOString())) return "Today";
    if (dayKey(iso) === dayKey(y.toISOString())) return "Yesterday";
    return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  }
  const time = (iso) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const SRC = { habit: "Habit", oggi: "Oggi", win: "Win" };
  function toward(t) {
    if (t === "all") return "Moving toward every goal on his board.";
    if (!t || !t.length) return "";
    const list = t.length === 1 ? t[0] : t.slice(0, -1).join(", ") + " and " + t[t.length - 1];
    return "Moving toward his goal" + (t.length > 1 ? "s" : "") + " of " + list + ".";
  }

  function mount(el, o) {
    const eric = o.mode === "eric", mentor = o.mode === "mentor";
    const url = eric ? "/api/visionboard/actions" : mentor ? o.base + "/actions" : "/api/visionboard/share/preview/actions";
    let data = null, shown = 20, msg = "", del = null;
    const openC = new Set();

    async function call(method, path, body) {
      const r = await fetch(path, { method, credentials: mentor ? "omit" : "same-origin", headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined, cache: "no-store" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "That didn't save. Try again.");
      return j;
    }
    async function refresh() {
      try { data = await call("GET", mentor ? url + "?name=" + encodeURIComponent(LS()) : url); msg = ""; }
      catch (e) { msg = e instanceof TypeError ? "No connection. Try again in a moment." : e.message; }
      draw();
    }
    async function act(fn) { try { const r = await fn(); if (mentor && r && r.actions) { data = r; draw(); } else await refresh(); } catch (e) { msg = e instanceof TypeError ? "No connection. Try again." : e.message; draw(); } }

    function guestName() {
      const n = (document.getElementById("vba-name") || {}).value || LS();
      if (n && n.trim()) { LS(n.trim()); return n.trim(); }
      msg = "Add your name first, so Eric knows who cheered."; draw();
      const f = document.getElementById("vba-name"); if (f) f.focus();
      return "";
    }

    function card(a) {
      const reacts = h("div", { class: "vba-reacts", role: "group", "aria-label": "Reactions" }, data.emoji.map((e) => {
        const r = a.reactions.find((x) => x.e === e);
        const tip = r && r.names ? r.names.join(", ") : null;
        return h("button", { type: "button", class: "vba-emo" + (r && r.mine ? " on" : ""), "aria-pressed": r && r.mine ? "true" : "false", title: tip, "aria-label": e + (r ? ", " + r.n : ""), disabled: o.mode === "preview",
          onclick: () => { if (mentor) { const n = guestName(); if (!n) return; act(() => call("POST", o.base + "/actions/" + a.id + "/react", { emoji: e, name: n })); } else act(() => call("POST", "/api/visionboard/actions/" + a.id + "/react", { emoji: e })); } },
        e, r ? h("span", { text: String(r.n) }) : null);
      }));
      const open = openC.has(a.id);
      const cbtn = h("button", { type: "button", class: "vba-plain", "aria-expanded": open ? "true" : "false", onclick: () => { open ? openC.delete(a.id) : openC.add(a.id); draw(); } }, a.comments.length ? "Comments (" + a.comments.length + ")" : "Comment");
      let form = null;
      if (open && o.mode !== "preview") {
        const ta = h("textarea", { id: "vba-t-" + a.id, maxlength: 3000, rows: 2, "aria-label": "Your comment" });
        form = h("form", { class: "vba-form", onsubmit: (e) => {
          e.preventDefault(); const text = ta.value.trim(); if (!text) return;
          if (mentor) { const n = guestName(); if (!n) return; act(() => call("POST", o.base + "/actions/" + a.id + "/comment", { name: n, text })); }
          else act(() => call("POST", "/api/visionboard/actions/" + a.id + "/comment", { text }));
        } }, ta, h("button", { type: "submit", class: "vba-main" }, "Post"));
      }
      const tools = eric ? h("div", { class: "vba-tools" },
        h("button", { type: "button", class: "vba-plain", onclick: () => act(() => call("PATCH", "/api/visionboard/actions/" + a.id, { mentor: !a.mentor })) }, a.mentor ? "Hide from mentors" : "Show to mentors"),
        h("button", { type: "button", class: "vba-plain" + (del === a.id ? " danger" : ""), onclick: () => { if (del !== a.id) { del = a.id; return draw(); } del = null; act(() => call("DELETE", "/api/visionboard/actions/" + a.id)); } }, del === a.id ? "Tap again to delete" : "Delete")) : null;
      return h("article", { class: "vba-card" + (eric && !a.mentor ? " private" : "") },
        h("div", { class: "vba-meta" }, h("span", { class: "vba-src " + a.src, text: SRC[a.src] || "Win" }), h("span", { text: time(a.at) }), eric && !a.mentor ? h("span", { class: "vba-priv", text: "Only you see this" }) : null),
        h("p", { class: "vba-did" }, "Eric did “", a.did, "”!"),
        toward(a.toward) && h("p", { class: "vba-toward", text: toward(a.toward) }),
        reacts,
        a.comments.length > 0 && open && h("div", { class: "vba-comments" }, a.comments.map((c) => h("div", { class: "vba-c" + (c.mine ? " eric" : "") }, h("b", { text: c.name }), h("span", { text: " · " + dayLabel(c.at) }), h("p", { text: c.text }),
          eric && h("button", { type: "button", class: "vba-plain small", onclick: () => act(() => call("DELETE", "/api/visionboard/actions/" + a.id + "/comment/" + c.id)) }, "Remove")))),
        h("div", { class: "vba-row" }, cbtn, tools), form);
    }

    function draw() {
      const keep = {}; el.querySelectorAll("textarea[id], input[id]").forEach((t) => { keep[t.id] = t.value; });
      const focus = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : null;
      const parts = [];
      if (eric) {
        const sel = h("select", { id: "vba-goal", "aria-label": "Goal it moves" }, h("option", { value: "" }, "No goal in particular"), (data ? data.goals : []).map((g) => h("option", { value: g.id }, g.title)));
        const did = h("input", { type: "text", id: "vba-did", maxlength: 200, placeholder: "What did you do?", "aria-label": "What did you do?" });
        parts.push(h("form", { class: "vba-log", onsubmit: (e) => { e.preventDefault(); const v = did.value.trim(); if (!v) return; const g = sel.value; act(async () => { await call("POST", "/api/visionboard/actions", { did: v, goal: g }); const i = document.getElementById("vba-did"); if (i) i.value = ""; keep["vba-did"] = ""; }); } },
          did, sel, h("button", { type: "submit", class: "vba-main" }, "Log a win")));
        parts.push(h("p", { class: "vba-help", text: "Ticking a habit logs it here. Oggi tasks that match a goal show up too, just for you until you show them." }));
      }
      if (mentor) parts.push(h("label", { class: "vba-name" }, "Your name, shown with your reactions and comments", h("input", { type: "text", id: "vba-name", maxlength: 60, autocomplete: "name", value: LS() })));
      if (msg) parts.push(h("p", { class: "vba-msg", role: "status", text: msg }));
      if (data && data.on === false) parts.push(h("p", { class: "vba-empty", text: "Eric's Actions log isn't shared right now." }));
      else if (!data) parts.push(h("p", { class: "vba-empty", text: msg ? "" : "Loading…" }));
      else if (!data.actions.length) parts.push(h("p", { class: "vba-empty", text: eric ? "Nothing logged yet. Tick a habit or log a win to start." : "Nothing logged yet. Check back soon." }));
      else {
        let last = "";
        data.actions.slice(0, shown).forEach((a) => { const k = dayKey(a.at); if (k !== last) { parts.push(h("h3", { class: "vba-day", text: dayLabel(a.at) })); last = k; } parts.push(card(a)); });
        if (data.actions.length > shown) parts.push(h("button", { type: "button", class: "vba-more", onclick: () => { shown += 20; draw(); } }, "Show more"));
      }
      el.replaceChildren(...parts.filter(Boolean));
      for (const [id, v] of Object.entries(keep)) { const t = document.getElementById(id); if (t && v && !t.value) t.value = v; }
      if (focus) { const f = document.getElementById(focus); if (f) f.focus({ preventScroll: true }); }
    }

    el.classList.add("vba");
    draw(); refresh();
    return { refresh };
  }
  window.VBActions = { mount };
})();
