/* Oggi · /VisionBoard/share: Eric's switches for what a mentor sees, the private link, and the comments. */
"use strict";
(function () {
  const app = document.getElementById("app");
  const API = "/api/visionboard/share";
  let s, dirty = {}, busy = false, seenBefore = "";
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else if (k === "class") el.className = v; else if (k === "checked") el.checked = true; else el.setAttribute(k, v === true ? "" : v); }
    for (const c of kids.flat()) if (c != null && c !== false) el.append(c);
    return el;
  }
  async function api(method, url, body) {
    const r = await fetch(url, { method, credentials: "same-origin", cache: "no-store", headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 401) { location.href = "/"; throw new Error("Signed out"); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "That didn't save. Try again.");
    return j;
  }
  const status = h("p", { class: "saved", role: "status" });
  const say = (t, bad) => { status.textContent = t; status.classList.toggle("err", !!bad); };

  // Changes go up one request at a time; anything tapped meanwhile goes in the next one.
  async function push(change) {
    Object.assign(dirty, change); Object.assign(s, change);
    if (busy) return;
    busy = true; say("Saving…");
    try {
      while (Object.keys(dirty).length) { const now = dirty; dirty = {}; await api("PUT", API, now); }
      await load(); say(s.on ? "Saved. The link shows this now." : "Saved. The link is off.");
    } catch (e) { dirty = {}; await load().catch(() => {}); say("Not saved: " + e.message, true); }
    busy = false;
  }
  async function load() { const y = scrollY; s = await api("GET", API); draw(); scrollTo(0, y); }

  const sw = (id, label, note, on, set) => h("label", { class: "sw", for: id }, h("span", {}, label, note && h("small", {}, note)), h("input", { type: "checkbox", role: "switch", id, checked: on, onchange: (e) => set(e.target.checked) }));
  const flip = (list, id, on) => (on ? list.concat(id) : list.filter((x) => x !== id));

  function draw() {
    const focus = document.activeElement && document.activeElement.id;
    const drafts = {}; app.querySelectorAll("textarea,input[type=text]").forEach((t) => { if (t.id) drafts[t.id] = t.value; });
    const copy = h("button", { class: "main", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(s.link); say("Link copied."); } catch { say("Press and hold the link to copy it.", true); } } }, "Copy link");
    const canShare = typeof navigator.share === "function";
    app.replaceChildren(
      h("header", {}, h("a", { href: "/VisionBoard" }, "← VisionBoard"), h("h1", {}, "Mentor Board"), h("p", { class: "muted" }, "Share your board with your mentors by private link, and read their advice.")),
      status,
      h("div", { class: "panel" },
        sw("on", "Private link", s.on ? "Anyone with the link can see the board and comment" : "Off: nobody can open the board", s.on, (v) => push({ on: v })),
        s.on && s.link && h("p", { class: "link" }, s.link),
        h("div", { class: "row" }, s.on && s.link && copy, s.on && s.link && canShare && h("button", { type: "button", onclick: () => navigator.share({ title: "Eric's 2027 vision board", url: s.link }).catch(() => {}) }, "Send"), h("a", { href: "/VisionBoard/preview" }, "Preview as your mentor")),
        s.on && s.link && h("button", { class: "plain", type: "button", onclick: () => { if (confirm("Make a new link? The old one stops working right away.")) push({ newLink: true }); } }, "Replace the link with a new one")),
      h("section", {}, h("h2", {}, "Hide"), h("div", { class: "panel" },
        sw("names", "Hide names", "People and companies show as •••", s.names, (v) => push({ names: v })),
        sw("numbers", "Hide numbers", "Figures show as ••. Calendar dates stay", s.numbers, (v) => push({ numbers: v })),
        sw("info", "Hide the details", "Only each goal's title and photo show", s.info, (v) => push({ info: v }))),
        s.names && h("div", { class: "panel" }, h("h3", {}, "Names being hidden"),
          h("p", { class: "muted small" }, "Oggi finds these in your goals. Add any it missed."),
          h("div", { class: "chips" }, s.hiddenNames.map((n) => h("span", { class: "chip" }, n, h("button", { type: "button", "aria-label": "Stop hiding " + n, onclick: () => push({ addNames: s.addNames.filter((x) => x.toLowerCase() !== n.toLowerCase()), notNames: s.notNames.concat(n) }) }, "×")))),
          h("form", { onsubmit: (e) => { e.preventDefault(); const i = document.getElementById("nm"); const v = i.value.trim(); if (v.length < 2) return; i.value = ""; push({ addNames: s.addNames.concat(v), notNames: s.notNames.filter((x) => x.toLowerCase() !== v.toLowerCase()) }); } },
            h("label", { class: "f" }, "Another name or word to hide", h("input", { type: "text", id: "nm", maxlength: 60, autocomplete: "off" })), h("div", {}, h("button", { type: "submit" }, "Hide it"))))),
      h("section", {}, h("h2", {}, "Goals to show"), h("p", { class: "muted" }, "A goal you add later stays hidden until you turn it on here."),
        s.areas.map((a, i) => { const on = a.goals.filter((g) => s.shown.includes(g.id)).length; const ids = a.goals.map((g) => g.id);
          return h("div", { class: "panel" }, h("div", { class: "row" }, h("h3", {}, a.name), h("span", { class: "muted small" }, on + " of " + ids.length + " shown"), ids.length > 0 && h("button", { class: "plain", type: "button", onclick: () => push({ shown: on === ids.length ? s.shown.filter((x) => !ids.includes(x)) : Array.from(new Set(s.shown.concat(ids))) }) }, on === ids.length ? "Hide all" : "Show all")),
            h("div", {}, a.goals.map((g) => sw("g-" + g.id, g.title, "", s.shown.includes(g.id), (v) => push({ shown: flip(s.shown, g.id, v) }))))); })),
      h("section", {}, h("h2", {}, "Other parts to show"), h("div", { class: "panel" },
        [["words", "North Star and words to live by", ""], ["timeline", "Check-ins through the year", s.info ? "Hidden while details are hidden" : ""], ["habits", "Habits and routines", "Habits for hidden goals stay hidden"], ["review", "2026 review", "Can mention goals you've hidden above"], ["actions", "Actions log", "Habits and wins you log; Oggi tasks only when you show them"]]
          .map(([id, n, note]) => sw("s-" + id, n, note, s.sections.includes(id), (v) => push({ sections: flip(s.sections, id, v) }))))),
      h("section", { id: "comments" }, h("h2", {}, "Comments"), talk()));
    for (const [id, v] of Object.entries(drafts)) { const t = document.getElementById(id); if (t && v) t.value = v; }
    if (focus) { const f = document.getElementById(focus); if (f) f.focus({ preventScroll: true }); }
  }

  function talk() {
    const groups = new Map([["", "The whole board"]]);
    s.comments.forEach((c) => { if (c.goal) groups.set(c.goal, c.goalTitle); });
    return Array.from(groups, ([goal, title]) => {
      const list = s.comments.filter((c) => c.goal === goal);
      return h("div", { class: "panel" }, h("h3", {}, title),
        list.length ? h("div", { class: "list" }, list.map((c) => h("div", { class: "c" + (c.mine ? " eric" : "") },
          h("div", { class: "who" }, h("b", {}, c.name), " · " + new Date(c.at).toLocaleDateString(undefined, { month: "short", day: "numeric" }) + " ", !c.mine && c.at > seenBefore && h("span", { class: "new" }, "New")),
          h("p", {}, c.text),
          h("div", {}, h("button", { class: "plain small", type: "button", onclick: async () => { if (!confirm("Delete this comment? It can't be undone here.")) return; try { await api("DELETE", API + "/comment/" + c.id); await load(); say("Comment deleted."); } catch (e) { say(e.message, true); } } }, "Delete"))))) : h("p", { class: "muted" }, "No comments yet."),
        h("form", { onsubmit: async (e) => { e.preventDefault(); const t = document.getElementById("r-" + goal); if (!t.value.trim()) return; const b = e.target.querySelector("button"); b.disabled = true;
          try { await api("POST", API + "/comment", { goal, text: t.value }); t.value = ""; await load(); say("Posted."); } catch (x) { b.disabled = false; say(x.message, true); } } },
          h("label", { class: "f" }, "Your reply", h("textarea", { id: "r-" + goal, maxlength: 3000 })), h("div", {}, h("button", { type: "submit" }, "Post"))));
    });
  }

  api("GET", API).then((j) => { s = j; seenBefore = j.seen || ""; draw(); if (j.comments.some((c) => !c.mine && c.at > seenBefore)) api("POST", API + "/seen").catch(() => {}); })
    .catch((e) => app.replaceChildren(h("p", { class: "wait", role: "alert" }, e.message)));
})();
