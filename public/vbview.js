/* Oggi · the shared vision board, as Eric's mentor sees it (/v/<token>) and as Eric previews it.
   Text is only ever set as text, never as HTML. */
"use strict";
(function () {
  const app = document.getElementById("app");
  const m = /^\/v\/([\w-]+)/.exec(location.pathname);
  const base = m ? "/api/v/" + m[1] : null; // null: Eric's preview
  const src = (k) => (base ? base + "/img/" : "/api/visionboard/img/") + k;
  const MON = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  const day = (d) => { const p = d.split("-"); return MON[p[1] - 1] + " " + Number(p[2]); };
  const LS = (v) => { try { if (v === undefined) return localStorage.getItem("vb.guest") || ""; localStorage.setItem("vb.guest", v); } catch { return ""; } };
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else if (k === "class") el.className = v; else el.setAttribute(k, v === true ? "" : v); }
    for (const c of kids.flat()) if (c != null && c !== false) el.append(c);
    return el;
  }
  const ul = (list) => h("ul", {}, list.map((t) => h("li", {}, t)));
  const when = (iso) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });

  let comments = [];
  const spots = []; // redraws every comment list after one is posted
  function thread(goal, title) {
    const list = h("div", { class: "list" }), head = h("summary", {});
    const draw = () => {
      const mine = comments.filter((c) => c.goal === goal);
      list.replaceChildren(...mine.map((c) => h("div", { class: "c" + (c.mine ? " eric" : "") }, h("div", { class: "who" }, h("b", {}, c.name), " · " + when(c.at)), h("p", {}, c.text))));
      head.textContent = mine.length ? "Comments (" + mine.length + ")" : "Comment on this goal";
    };
    draw(); spots.push(draw);
    return { list, head, form: form(goal, title) };
  }
  function form(goal, title) {
    if (!base) return h("p", { class: "muted small" }, "Your mentor writes comments here. Reply from the Share page.");
    const id = "f" + (goal || "all");
    const name = h("input", { type: "text", id: id + "n", maxlength: 60, autocomplete: "name", required: true, value: LS() });
    const text = h("textarea", { id: id + "t", maxlength: 3000, required: true });
    const err = h("p", { class: "err", role: "alert" }), ok = h("p", { class: "small", role: "status" });
    const btn = h("button", { class: "main", type: "submit" }, "Post comment");
    return h("form", { onsubmit: async (e) => {
      e.preventDefault(); err.textContent = ok.textContent = ""; btn.disabled = true; btn.textContent = "Posting…";
      try {
        const r = await fetch(base + "/comment", { method: "POST", credentials: "omit", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: name.value, text: text.value, goal }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "That didn't post. Try again.");
        comments = j.comments; LS(name.value); text.value = ""; ok.textContent = "Posted. Eric can see it now.";
        document.querySelectorAll("input[autocomplete=name]").forEach((i) => { if (!i.value) i.value = name.value; });
        spots.forEach((f) => f());
      } catch (x) { err.textContent = x instanceof TypeError ? "No connection. Your comment is still here; try again." : x.message; }
      btn.disabled = false; btn.textContent = "Post comment";
    } }, h("label", { class: "f" }, "Your name", name), h("label", { class: "f" }, title ? "Comment on “" + title + "”" : "Comment", text), err, h("div", { class: "row" }, btn, ok));
  }

  function goal(g) {
    const t = thread(g.id, g.title);
    const facts = [["Measured by", g.metric], ["Now", g.now], ["Target", g.target]].filter((x) => x[1]);
    const more = (g.how && g.how.length) || (g.checks && g.checks.length);
    return h("article", { class: "goal" },
      g.img && h("img", { src: src(g.img), alt: "", loading: "lazy" }),
      h("div", { class: "in" }, h("h3", {}, g.title),
        facts.length > 0 && h("dl", { class: "nt" }, facts.map(([k, v]) => [h("dt", {}, k), h("dd", {}, v)]).flat()),
        typeof g.pct === "number" && h("div", { class: "bar", role: "img", "aria-label": g.pct + "% there" }, (() => { const i = h("i"); i.style.width = Math.max(0, Math.min(100, g.pct)) + "%"; return i; })()),
        h("div", {},
          more && h("details", {}, h("summary", {}, "The plan"), h("div", { class: "body" }, g.how.length > 0 && ul(g.how), g.checks.length > 0 && h("div", {}, h("p", { class: "muted small" }, "Check-ins"), ul(g.checks.map((c) => day(c.d) + ": " + c.t))))),
          h("details", {}, t.head, h("div", { class: "body" }, t.list, t.form)))));
  }

  function draw(d) {
    comments = d.comments || [];
    const secs = [];
    const add = (id, title, ...kids) => secs.push([title, h("section", { id }, h("h2", {}, title), ...kids)]);
    const w = d.words;
    d.areas.forEach((a, i) => add("a" + i, a.name, h("div", { class: "goals" }, a.goals.map(goal))));
    if (d.timeline) {
      const all = d.areas.flatMap((a) => a.goals.flatMap((g) => g.checks.map((c) => ({ d: c.d, t: c.t, g: g.title })))).sort((x, y) => x.d.localeCompare(y.d));
      const qs = ["January to March", "April to June", "July to September", "October to December"].map((n, q) => [n, all.filter((c) => Math.floor((Number(c.d.slice(5, 7)) - 1) / 3) === q)]).filter((x) => x[1].length);
      if (qs.length) add("timeline", "Check-ins through the year", h("div", { class: "cols" }, qs.map(([n, l]) => h("div", {}, h("h3", {}, n), h("ul", {}, l.map((c) => h("li", {}, h("span", { class: "date" }, day(c.d) + " · " + c.g), c.t)))))));
    }
    if (w) add("words", "Words to live by", h("div", { class: "cols" },
      h("div", {}, h("h3", {}, "Non-negotiables"), h("ul", {}, w.nonneg.map((n) => h("li", {}, h("b", {}, n.t), h("br"), n.d)))),
      h("div", {}, h("h3", {}, "Mindset"), h("ul", {}, w.mindset.map((t) => h("li", {}, t))), w.profile && h("p", {}, w.profile))));
    if (d.habits && d.habits.length) add("habits", "Habits and routines", h("div", { class: "cols" }, d.habits.map((s) => h("div", {}, h("h3", {}, s.name), h("ul", {}, s.items.map((x) => h("li", {}, h("b", {}, x.name), x.cadence && h("span", { class: "date" }, x.cadence), x.cue)))))));
    if (d.review) add("review", "Looking back at 2026", d.review.img && h("img", { class: "wide", src: src(d.review.img), alt: "Eric's 2026 vision board", loading: "lazy" }),
      h("div", { class: "cols" }, [["Hit", d.review.hit], ["Missed, carried into 2027", d.review.missed], ["Dropped", d.review.dropped], ["Unexpected wins", d.review.unexpected]].map(([n, l]) => h("div", {}, h("h3", {}, n), ul(l)))));
    const t = thread("", "");
    secs.push(["Comments", h("section", { id: "comments" }, h("h2", {}, "Comments on the whole board"), h("p", { class: "muted" }, "Anyone Eric gives this link to can read the comments."), h("div", { class: "panel" }, t.list, t.form))]);
    const hid = [d.hidden.names && "names", d.hidden.numbers && "numbers"].filter(Boolean).join(" and ");
    app.replaceChildren(...[
      d.preview && h("p", { class: "note" }, "Preview: this is what your mentor sees. ", h("a", { href: "/VisionBoard/share" }, "Back to sharing")),
      h("section", { class: "hero" }, h("p", { class: "muted" }, "Eric's vision board"), h("h1", {}, "2027"),
        w && w.northStar && h("p", { class: "star" }, w.northStar),
        hid && h("p", { class: "note small" }, "Eric has hidden some " + hid + ". They show as •••."),
        h("nav", { class: "jump", "aria-label": "Sections" }, secs.map(([n, s]) => h("a", { href: "#" + s.id }, n)))),
      ...(d.areas.length ? [] : [h("p", { class: "wait" }, "No goals are shared yet.")]),
      ...secs.map((s) => s[1])].filter(Boolean));
  }

  fetch(base || "/api/visionboard/share/preview", { credentials: base ? "omit" : "same-origin", cache: "no-store" })
    .then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error === "signin" ? "Sign in to Oggi first." : j.error || "The board can't load just now."); draw(j); })
    .catch((e) => app.replaceChildren(h("p", { class: "wait", role: "alert" }, e instanceof TypeError ? "The board can't load. Check your connection and refresh." : e.message)));
})();
