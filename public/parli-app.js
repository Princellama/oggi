/* Oggi · /HeyGrok (was /parli) — conversations worth keeping. The list, then one conversation:
   See it (a picture to play with), Read, Quiz, and Say it back. */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v; else if (k === "text") el.textContent = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
    return el;
  }
  const pad = (n) => String(n).padStart(2, "0");
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const day = (iso) => iso ? new Date(String(iso).slice(0, 10) + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
  function toast(t) { const el = $("#toast"); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), 2400); }
  async function api(method, url, body) {
    const r = await fetch(url, { method, credentials: "same-origin", headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 401) { location.href = "/"; throw new Error("signin"); }
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }
  const BASE = "/HeyGrok";
  const S = { voice: null, data: null, tab: null, quiz: null, stop: null, pull: null, drafts: {} };
  const pics = window.ParliPictures || {};
  const claude = (text, prompt) => h("a", { class: "textlink", target: "_blank", rel: "noopener", href: "https://claude.ai/new?q=" + encodeURIComponent(prompt), text });
  const shuffle = (a) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
  // Options are shuffled each time, so the right answer never has a habit.
  const deal = (list) => shuffle(list).map(({ q, key, title }) => { const o = shuffle(q.options.map((text, i) => ({ text, ok: i === q.answer }))); return { q: q.q, why: q.why || "", options: o, key, title }; });
  const start = (list, key) => { S.quiz = { key, list, qs: deal(list), i: 0, marks: [], picked: null }; };

  function listPage(main) {
    const d = S.data, es = d.entries;
    const hero = h("section", { class: "hg-hero" }); main.append(hero);
    if (d.needsAccess) {
      main.append(h("div", { class: "co-card" }, h("h2", { class: "pa-title", style: "font-size:22px;margin-bottom:8px", text: "Connect the page once" }),
        h("p", { text: "Oggi can't see Curious Conversations in Notion yet. Open it, tap ••• at the top right, then Connections, and add oggi." }),
        h("div", { class: "co-acts" }, h("a", { class: "btn", href: d.source, target: "_blank", rel: "noopener", text: "Open it in Notion" }), h("button", { class: "textlink", type: "button", text: "Check again", onclick: () => load(true) }))));
      return;
    }
    // The car's light bar "says" these, one at a time: a hello, Eric's own words from the talks, and the newest one.
    const said = es.flatMap((e) => e.quotes.map((q) => ({ text: `You said, on ${e.title}: “${q}”`, speak: `You said: ${q}` })));
    const newest = es.slice().sort((x, y) => String(y.date || "").localeCompare(String(x.date || "")))[0];
    const lines = [{ text: `Hey Eric. I'm keeping ${es.length} conversation${es.length === 1 ? "" : "s"} for you.` }, ...shuffle(said).slice(0, 4)];
    if (newest) lines.splice(1, 0, { text: `Newest: ${newest.title}.` + (newest.big ? ` ${newest.big}` : "") });
    lines.push({ text: "Pick one up below, or let me quiz you on everything." });
    if (window.HeyGrokVoice) S.stop = window.HeyGrokVoice.mount(hero, { title: "HeyGrok", eyebrow: d.section, lines });
    else hero.append(h("h1", { class: "pa-title", text: "HeyGrok" }));
    const all = es.flatMap((e) => e.quiz.map((q) => ({ q, key: e.key, title: e.title })));
    main.append(h("div", { class: "pa-row" }, h("h2", { text: d.section }), all.length ? h("button", { class: "btn", type: "button", text: "Quiz me on everything", onclick: () => { start(shuffle(all).slice(0, 10), null); S.quiz.all = all; go(BASE + "/quiz"); } }) : null));
    if (!es.length) main.append(h("p", { class: "empty", text: "Nothing saved yet. Add a heading to the Notion page and it shows up here." }));
    const box = h("div", { class: "talks" }); main.append(box);
    for (const e of es) {
      const cv = pics[e.picture] ? h("canvas", { "aria-hidden": "true" }) : null;
      box.append(h("a", { class: "talk", href: BASE + "/" + e.key, onclick: (ev) => { if (ev.metaKey || ev.ctrlKey) return; ev.preventDefault(); go(BASE + "/" + e.key); } },
        h("span", { class: "thumb" }, cv || h("b", { "aria-hidden": "true", text: e.title.replace(/^(the|an?)\s+/i, "").slice(0, 1).toUpperCase() })),
        h("span", { class: "in" }, h("span", { class: "t", text: e.title }), h("span", { class: "b", text: e.big || (e.parts[0] && e.parts[0].body[0] || { t: "" }).t.slice(0, 120) }),
          h("span", { class: "m" }, e.date ? h("span", { text: day(e.date) }) : null, h("span", { text: e.quizBest != null ? `Quiz best ${e.quizBest}%` : e.quiz.length ? `${e.quiz.length} questions` : "No quiz yet" }), e.reflections.length ? h("span", { text: `Said back ${e.reflections.length}×` }) : null))));
      if (cv) requestAnimationFrame(() => pics[e.picture].thumb(cv));
    }
    if (d.studyDown) main.append(h("p", { class: "empty", text: "The quizzes and pictures didn't load from Notion. The conversations did." }));
    main.append(h("p", { class: "pic-note" }, "New conversations show up here when they're added to ", h("a", { href: d.source, target: "_blank", rel: "noopener", text: "the Notion page" }), "."));
  }

  function onePage(main, e) {
    main.append(h("h1", { class: "one", text: e.title }), h("p", { class: "big", text: e.big || (e.date ? day(e.date) : "") }));
    const media = e.media || [], tabs = [pics[e.picture] || media.length ? ["see", "See it"] : null, ["read", "Read"], ["quiz", "Quiz"], ["say", "Say it back"]].filter(Boolean);
    if (!tabs.some((t) => t[0] === S.tab)) S.tab = tabs[0][0];
    main.append(h("div", { class: "tabs" }, tabs.map(([k, t]) => h("button", { type: "button", "aria-pressed": String(S.tab === k), text: t, onclick: () => { S.tab = k; if (k !== "quiz") S.quiz = null; render(); } }))));
    if (S.data.studyDown) main.append(h("div", { class: "fixes" }, h("h3", { text: "Diagrams and quizzes aren't loading" }), h("p", { text: "Oggi can't read the Parli table in Notion. Open it, tap •••, then Connections, and add oggi." }), h("p", null, h("a", { href: S.data.study, target: "_blank", rel: "noopener", text: "Open the Parli table" }))));
    if (S.tab === "see") {
      const still = media.filter((m) => !m.gif), moving = media.filter((m) => m.gif);
      for (const m of still) main.append(figure(m));
      if (pics[e.picture]) { const box = h("div", { class: still.length ? "below" : null }); main.append(box); S.stop = pics[e.picture].mount(box); }
      for (const m of moving) main.append(figure(m));
    }
    else if (S.tab === "read") read(main, e);
    else if (S.tab === "quiz") quizTab(main, e);
    else say(main, e);
    // Not in the middle of a quiz: some of them would give answers away.
    if (!(S.tab === "quiz" && S.quiz && S.quiz.i < S.quiz.qs.length)) holes(main, e);
  }
  function holes(main, e) {
    const list = e.holes || []; if (!list.length) return;
    main.append(h("section", { class: "holes" }, h("h2", { text: "Rabbit holes" }), list.map((x) => h("article", null, h("h3", { text: x.title }), h("p", { text: x.hook }),
      x.try ? h("p", { class: "try" }, h("b", { text: "Try it: " }), x.try) : null,
      claude("Go down this one", `Take me down a rabbit hole: "${x.title}". It came out of my conversation on "${e.title}". What I know so far: ${x.hook}${x.try ? ` Something to try: ${x.try}` : ""}\n\nStart with the story, keep it concrete, check the facts, and stop after each step to ask what I think.`)))));
  }
  // A diagram, or a GIF that can be held still (it starts still for anyone who asks their phone for less motion).
  function figure(m) {
    const img = h("img", { src: m.src, alt: m.caption, loading: "lazy", width: 900, height: 900 }), cap = h("figcaption", null, h("span", { text: m.caption }));
    const fig = h("figure", { class: "media" }, img, cap);
    img.addEventListener("error", () => { fig.textContent = ""; fig.append(h("p", { class: "empty" }, `“${m.caption}” didn't load. `, h("button", { class: "textlink", type: "button", text: "Try again", onclick: () => fig.replaceWith(figure({ ...m, src: m.src.split("&r=")[0] + "&r=" + Date.now() })) }))); });
    if (m.gif) {
      const cv = h("canvas", { role: "img", "aria-label": m.caption, hidden: true });
      const hold = (on) => { if (on) { cv.width = img.naturalWidth; cv.height = img.naturalHeight; cv.getContext("2d").drawImage(img, 0, 0); } cv.hidden = !on; img.hidden = on; b.textContent = on ? "Play" : "Pause"; };
      const b = h("button", { class: "textlink", type: "button", text: "Pause", onclick: () => hold(cv.hidden) });
      img.after(cv); cap.append(b);
      if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) img.addEventListener("load", () => hold(true), { once: true });
    }
    return fig;
  }
  function read(main, e) {
    if (e.quotes.length) main.append(h("blockquote", { class: "said" }, e.quotes.map((q) => h("p", { text: `“${q}”` }))));
    for (const p of e.parts) {
      const box = h("section", { class: "part" }, p.label ? h("h3", { text: p.label }) : null); let ul = null;
      for (const b of p.body) { if (b.li) { if (!ul) box.append(ul = h("ul")); ul.append(h("li", { text: b.t })); } else { ul = null; box.append(h("p", { text: b.t })); } }
      if (/open thread/i.test(p.label)) box.append(claude("Pick this up with Claude", `Let's continue my conversation on "${e.title}" from my Notion page Curious Conversations (${S.data.source}). Read that entry first. The open thread was: ${p.body.map((b) => b.t).join(" ")}`));
      main.append(box);
    }
    if (e.fixes.length) main.append(h("aside", { class: "fixes" }, h("h3", { text: "Worth tightening in these notes" }), e.fixes.map((f) => h("p", { text: f }))));
  }
  function quizTab(main, e) {
    if (!e.quiz.length) {
      main.append(h("p", { class: "empty", text: "No quiz yet for this one." }), claude("Ask Claude to write it, with a diagram and a GIF", `Write the study row for "${e.title}" in my Parli table in Notion (under Second Brain). Read that entry on Curious Conversations (${S.data.source}) and follow the column descriptions: Name, Section, Big idea, Quiz, Worth tightening and Media. For Media, draw one diagram (PNG) and one looping GIF, square, in the dark style of the other rows, and upload them. Check the facts, and keep the options about the same length.`));
      return;
    }
    if (!S.quiz || S.quiz.key !== e.key) {
      main.append(h("div", { class: "qz score" }, h("p", { class: "big", text: String(e.quiz.length) }), h("p", { text: "questions" + (e.quizBest != null ? `. Best so far ${e.quizBest}%.` : "") }),
        h("button", { class: "btn", type: "button", text: "Start", onclick: () => { start(e.quiz.map((q) => ({ q, key: e.key, title: e.title })), e.key); render(); } })));
      return;
    }
    quizRun(main, e);
  }
  function quizRun(main, e) {
    const Q = S.quiz, dots = (now) => h("div", { class: "dots", "aria-hidden": "true" }, Q.qs.map((_, k) => h("i", { class: k < Q.marks.length && (k < Q.i || now) ? (Q.marks[k] ? "r" : "w") : k === Q.i ? "c" : "" })));
    if (Q.i >= Q.qs.length) {
      const right = Q.marks.filter(Boolean).length, pct = Math.round(right / Q.qs.length * 100);
      if (e && !Q.saved) { Q.saved = true; api("POST", `/api/parli/${e.key}/quiz`, { pct, d: today() }).then((r) => Object.assign(e, r)).catch(() => toast("Score not saved to Notion.")); }
      const missed = Q.qs.filter((_, i) => !Q.marks[i]);
      main.append(h("div", { class: "qz score" }, dots(true), h("p", { class: "big", text: `${right} of ${Q.qs.length}` }), h("p", { text: missed.length ? "Here's what to go back to." : "Every one. Now try saying it back in your own words." }),
        h("div", { class: "co-acts" }, h("button", { class: "textlink", type: "button", text: e ? "Say it back" : "Back to HeyGrok", onclick: () => { S.quiz = null; if (e) { S.tab = "say"; render(); } else go(BASE); } }),
          h("button", { class: "btn", type: "button", text: "Again", onclick: () => { const all = Q.all; start(all ? shuffle(all).slice(0, 10) : Q.list, Q.key); S.quiz.all = all; render(); } }))));
      for (const m of missed) main.append(h("div", { class: "mine-was" }, h("small", { text: m.q }), h("p", { text: m.options.find((o) => o.ok).text })));
      return;
    }
    const q = Q.qs[Q.i], box = h("div", { class: "qz" }, dots(), h("p", { class: "meta" }, h("span", { text: e ? "" : q.title }), h("span", { text: `${Q.i + 1} of ${Q.qs.length}` })), h("h3", { text: q.q }));
    box.append(h("div", { class: "opts" }, q.options.map((o, k) => h("button", { type: "button", text: o.text, disabled: Q.picked != null, class: Q.picked == null ? null : o.ok ? "right" : k === Q.picked ? "wrong" : null, onclick: () => { Q.picked = k; Q.marks[Q.i] = o.ok; render(true); } }))));
    if (Q.picked != null) {
      const ok = q.options[Q.picked].ok;
      const next = h("button", { class: "btn", type: "button", text: Q.i + 1 < Q.qs.length ? "Next" : "See score", onclick: () => { Q.i++; Q.picked = null; render(true); } });
      box.append(h("p", { class: "because", role: "status" }, h("b", { class: ok ? null : "no", text: ok ? "Right. " : "Not quite. " }), q.why), h("div", { class: "co-acts" }, h("span"), next));
      requestAnimationFrame(() => next.focus({ preventScroll: true }));
    }
    main.append(box);
  }
  function say(main, e) {
    const ta = h("textarea", { class: "co-field", "aria-label": "Your explanation", placeholder: "Start with: it's like…", oninput: () => { S.drafts[e.key] = ta.value; } }); ta.value = S.drafts[e.key] || "";
    main.append(h("p", { class: "prompt", text: "Explain it to someone who has never heard of it." }), ta, h("div", { class: "co-acts" }, h("span"), h("button", { class: "btn", type: "button", text: "Keep it", onclick: async (ev) => {
      const text = ta.value.trim(); if (!text) return ta.focus(); if (text.length > 1800) return toast("That's a bit long. Keep it under 1,800 characters.");
      ev.target.disabled = true;
      try { Object.assign(e, await api("POST", `/api/parli/${e.key}/reflect`, { text, d: today() })); S.drafts[e.key] = ""; toast("Kept."); render(true); } catch { ev.target.disabled = false; toast("Couldn't save to Notion. Your words are still here."); }
    } })));
    for (const r of e.reflections.slice().reverse()) main.append(h("div", { class: "mine-was" }, h("small", { text: day(r.day) }), h("p", { text: r.text }),
      claude("Have Claude check it", `I explained "${e.title}" in my own words. Tell me what I got right, what's off, and one question to push me further:\n\n${r.text}`)));
  }

  const keyNow = () => decodeURIComponent((location.pathname.match(/^\/heygrok\/([^/]+)/i) || [])[1] || "");
  function render(stay) {
    if (S.stop) { S.stop(); S.stop = null; }
    const main = $("#main"), back = $("#back"), key = keyNow(); main.textContent = "";
    const e = S.data.entries.find((x) => x.key === key), mixed = key === "quiz" && S.quiz && S.quiz.key === null;
    if (key && !e && !mixed) history.replaceState(null, "", BASE);
    const inner = !!(e || mixed); back.textContent = inner ? "← HeyGrok" : "← Oggi"; back.href = inner ? BASE : "/";
    back.onclick = inner ? (ev) => { ev.preventDefault(); go(BASE); } : null;
    document.title = (e ? e.title + " · " : "") + "HeyGrok · Oggi";
    if (e) onePage(main, e); else if (mixed) quizRun(main, null); else listPage(main);
    if (!stay && !inner) window.scrollTo(0, 0);
  }
  function go(url) { history.pushState(null, "", url); S.tab = null; if (url !== BASE + "/quiz") S.quiz = null; render(); window.scrollTo(0, 0); }
  async function load(fresh) {
    try { S.data = await api("GET", "/api/parli" + (fresh ? "?fresh=1" : "")); render(); }
    catch (e) { if (e.message === "signin") return; const m = $("#main"); m.textContent = ""; m.append(h("p", { class: "empty", text: "I couldn't reach Notion just now." }), h("button", { class: "btn", type: "button", text: "Try again", onclick: () => load(true) })); }
  }
  window.addEventListener("popstate", () => { S.tab = null; S.quiz = null; if (S.data) render(); });
  load();
})();
