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
  // "now", "12m", "3h", "2d", then the date
  function ago(iso) {
    const d = new Date(iso), m = Math.max(0, Math.floor((Date.now() - d) / 6e4));
    if (m < 1) return "now"; if (m < 60) return m + "m"; if (m < 1440) return Math.floor(m / 60) + "h"; if (m < 10080) return Math.floor(m / 1440) + "d";
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
  }
  const full = (iso) => new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const SRC = { habit: "Habit", oggi: "Oggi", win: "Win", income: "Income" };
  const toward = (t) => (t === "all" ? "Every goal" : (t || []).join(", "));

  function mount(el, o) {
    const eric = o.mode === "eric", mentor = o.mode === "mentor";
    const url = eric ? "/api/visionboard/actions" : mentor ? o.base + "/actions" : "/api/visionboard/share/preview/actions";
    let data = null, shown = 8, msg = "", del = null, open = null, rename = false; // open: the one thread that is unfolded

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

    // One action is one line, like a post in a feed. Tapping it unfolds its reactions and comments.
    function row(a) {
      const on = open === a.id, nC = a.comments.length, goal = toward(a.toward);
      const reacts = a.reactions.reduce((n, r) => n + r.n, 0);
      const hidden = eric && !a.mentor;
      const line = h("button", { type: "button", class: "vba-line", id: "vba-l-" + a.id, "aria-expanded": on ? "true" : "false", onclick: () => { open = on ? null : a.id; del = null; draw(); } },
        h("span", { class: "vba-did", text: a.did }),
        h("span", { class: "vba-meta" },
          h("span", { class: "vba-src " + a.src, text: SRC[a.src] || "Win" }), goal && h("span", { class: "vba-goal", text: goal }), h("span", { title: full(a.at), text: ago(a.at) }), hidden && h("span", { text: "Only you" }),
          h("span", { class: "vba-counts" },
            reacts > 0 && h("span", { "aria-label": reacts + (reacts === 1 ? " reaction" : " reactions") }, a.reactions.map((r) => r.e).join("") + " " + reacts),
            h("span", { "aria-label": nC + (nC === 1 ? " comment" : " comments") }, "💬 " + nC))));
      return h("article", { class: "vba-item" + (hidden ? " private" : "") + (on ? " open" : "") }, line, on && thread(a));
    }

    function thread(a) {
      const live = o.mode !== "preview";
      const reacts = h("div", { class: "vba-reacts", role: "group", "aria-label": "Reactions" }, data.emoji.map((e) => {
        const r = a.reactions.find((x) => x.e === e);
        return h("button", { type: "button", class: "vba-emo" + (r && r.mine ? " on" : ""), "aria-pressed": r && r.mine ? "true" : "false", title: r && r.names ? r.names.join(", ") : null, "aria-label": e + (r ? ", " + r.n : ""), disabled: !live,
          onclick: () => { if (mentor) { const n = guestName(); if (!n) return; act(() => call("POST", o.base + "/actions/" + a.id + "/react", { emoji: e, name: n })); } else act(() => call("POST", "/api/visionboard/actions/" + a.id + "/react", { emoji: e })); } },
        e, r ? h("span", { text: String(r.n) }) : null);
      }));
      const list = a.comments.map((c) => h("div", { class: "vba-c" + (c.mine ? " eric" : "") },
        h("div", { class: "vba-who" }, h("b", { text: c.name }), h("span", { title: full(c.at), text: ago(c.at) }), eric && h("button", { type: "button", class: "vba-plain", "aria-label": "Remove " + c.name + "'s comment", onclick: () => act(() => call("DELETE", "/api/visionboard/actions/" + a.id + "/comment/" + c.id)) }, "Remove")),
        h("p", { text: c.text })));
      let form = null;
      if (live) {
        const id = "vba-t-" + a.id, ta = h("textarea", { id, maxlength: 3000, rows: 1, placeholder: "Add a comment", "aria-label": "Add a comment" });
        const ask = mentor && (rename || !LS());
        form = h("form", { class: "vba-form", onsubmit: (e) => {
          e.preventDefault(); const text = ta.value.trim(); if (!text) return;
          const n = mentor ? guestName() : ""; if (mentor && !n) return;
          act(async () => { const r = await call("POST", (mentor ? o.base : "/api/visionboard") + "/actions/" + a.id + "/comment", mentor ? { name: n, text } : { text }); const t = document.getElementById(id); if (t) t.value = ""; rename = false; return r; });
        } }, ask && h("input", { type: "text", id: "vba-name", maxlength: 60, autocomplete: "name", placeholder: "Your name", "aria-label": "Your name", value: LS() }),
          ta, h("button", { type: "submit", class: "vba-main" }, "Post"),
          mentor && !ask && h("p", { class: "vba-as" }, "As " + LS() + " ", h("button", { type: "button", class: "vba-plain", onclick: () => { rename = true; draw(); } }, "Change")));
      }
      const tools = eric && h("div", { class: "vba-tools" },
        h("button", { type: "button", class: "vba-plain", onclick: () => act(() => call("PATCH", "/api/visionboard/actions/" + a.id, { mentor: !a.mentor })) }, a.mentor ? "Hide from mentors" : "Show to mentors"),
        h("button", { type: "button", class: "vba-plain" + (del === a.id ? " danger" : ""), onclick: () => { if (del !== a.id) { del = a.id; return draw(); } del = null; act(() => call("DELETE", "/api/visionboard/actions/" + a.id)); } }, del === a.id ? "Tap again to delete" : "Delete"));
      return h("div", { class: "vba-thread" }, reacts, list.length > 0 && h("div", { class: "vba-comments" }, list), form, tools);
    }

    function draw() {
      const keep = {}; el.querySelectorAll("textarea[id], input[id]").forEach((t) => { keep[t.id] = t.value; });
      const focus = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : null;
      const parts = [];
      if (msg) parts.push(h("p", { class: "vba-msg", role: "status", text: msg }));
      if (data && data.on === false) parts.push(h("p", { class: "vba-empty", text: "Eric's Actions log isn't shared right now." }));
      else if (!data) parts.push(h("p", { class: "vba-empty", text: msg ? "" : "Loading…" }));
      else if (!data.actions.length) parts.push(h("p", { class: "vba-empty", text: eric ? "Nothing logged yet. Tick a habit, or tell Claude what you did." : "Nothing logged yet. Check back soon." }));
      else {
        parts.push(h("div", { class: "vba-list" }, data.actions.slice(0, shown).map(row)));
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
