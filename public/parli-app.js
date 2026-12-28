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
    if (ST) return local(method, url, body);
    const r = await fetch(url, { method, credentials: "same-origin", headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 401) { location.href = "/"; throw new Error("signin"); }
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }
  // HEYGROK_STATIC: the public copy on princellama.com reads a data.json, keeps quiz scores and Say it back on the visitor's
  // own device, and routes with #key since a static host has no server to answer /heygrok/<key>.
  const ST = window.HEYGROK_STATIC || null;
  const BASE = ST ? ST.base : "/curious";
  const addr = (url) => !ST ? url : url === BASE ? ST.base + "/" : ST.base + "/#" + url.slice(BASE.length + 1);
  const mine = (key) => { try { return JSON.parse(localStorage.getItem("hg-" + key) || "{}"); } catch { return {}; } };
  const keep = (key, o) => { try { localStorage.setItem("hg-" + key, JSON.stringify({ ...mine(key), ...o })); } catch { /* private mode: not kept */ } return o; };
  async function local(method, url, body) {
    if (method === "GET") { const r = await fetch(ST.data, { cache: "no-cache" }); if (!r.ok) throw new Error("HTTP " + r.status); const d = await r.json(); d.entries.forEach((e) => Object.assign(e, { reflections: [], quizBest: null }, mine(e.key))); return d; }
    const key = url.split("/")[3];
    if (/\/quiz$/.test(url)) return keep(key, { quizBest: Math.max(body.pct, mine(key).quizBest ?? 0), quizTaken: body.d });
    return keep(key, { reflections: [...(mine(key).reflections || []), { day: body.d, text: body.text }] });
  }
  const S = { stops: [], slide: 0, going: false, data: null, tab: null, quiz: null, stop: null, pull: null, drafts: {} };
  const pics = window.ParliPictures || {};
  const claude = (text, prompt) => h("a", { class: "textlink", target: "_blank", rel: "noopener", href: "https://claude.ai/new?q=" + encodeURIComponent(prompt), text });
  const shuffle = (a) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
  // Options are shuffled each time, so the right answer never has a habit.
  const deal = (list) => shuffle(list).map(({ q, key, title }) => { const o = shuffle(q.options.map((text, i) => ({ text, ok: i === q.answer }))); return { q: q.q, why: q.why || "", options: o, key, title }; });
  const start = (list, key) => { S.quiz = { key, list, qs: deal(list), i: 0, marks: [], picked: null }; };

  // For Get inspired (heygrok-inspire.js), whose pages live beside the conversations.
  const openKey = (key) => go(BASE + "/" + key); openKey.href = (key) => addr(BASE + "/" + key);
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
    const who = ST ? ST.owner + " said" : "You said", said = es.flatMap((e) => e.quotes.map((q) => ({ text: `${who}, on ${e.title}: “${q}”`, speak: `${who}: ${q}` })));
    const newest = es.slice().sort((x, y) => String(y.date || "").localeCompare(String(x.date || "")))[0];
    const lines = [{ text: ST ? `Welcome. ${ST.owner} has ${es.length} conversation${es.length === 1 ? "" : "s"} with Grok saved here.` : `Hey Eric. I'm keeping ${es.length} conversation${es.length === 1 ? "" : "s"} for you.` }, ...shuffle(said).slice(0, 4)];
    if (newest) lines.splice(1, 0, { text: `Newest: ${newest.title}.` + (newest.big ? ` ${newest.big}` : "") });
    lines.push({ text: "Pick a realm from the cards below, or let me quiz you on everything." });
    if (window.HeyGrokVoice) S.stops.push(window.HeyGrokVoice.mount(hero, { title: "Curious Conversations", sub: "with Grok", lines }));
    else hero.append(h("h1", { class: "pa-title", text: "Curious Conversations with Grok" }));
    const board = window.HeyGrokBoard && window.HeyGrokBoard.has(es);
    const shelf = h("div"), views = es.length > 1 ? h("div", { class: "hg-views", role: "group", "aria-label": "How to show the conversations" }) : null;
    // Swipe (the carousel) or Grid, remembered in this browser. Only the shelf is redrawn, so the car keeps talking.
    let layout = "swipe", stops = []; try { if (localStorage.getItem("hg-layout") === "grid") layout = "grid"; } catch { /* not remembered */ }
    const clear = () => stops.splice(0).forEach((f) => f()); S.stops.push(clear);
    const shelve = () => { clear(); shelf.textContent = ""; carousel(shelf, es, layout === "grid", stops); if (views) for (const b of views.children) b.setAttribute("aria-pressed", String(b.dataset.v === layout)); };
    if (views) views.append(...[["swipe", "Swipe"], ["grid", "Grid"]].map(([v, text]) => h("button", { type: "button", "data-v": v, text, onclick: () => { layout = v; try { localStorage.setItem("hg-layout", v); } catch { /* not remembered */ } shelve(); } })));
    main.append(h("div", { class: "pa-row" }, h("h2", { text: "The conversations" }), views, board ? h("button", { class: "btn", type: "button", text: "Quiz me on everything", onclick: () => go(BASE + "/quiz") }) : null));
    if (!es.length) main.append(h("p", { class: "empty", text: "Nothing saved yet. Add a heading to the Notion page and it shows up here." }));
    main.append(shelf); shelve();
    if (d.studyDown) main.append(h("p", { class: "empty", text: "The quizzes and pictures didn't load from Notion. The conversations did." }));
    if (d.source) main.append(h("p", { class: "pic-note" }, "New conversations show up here when they're added to ", h("a", { href: d.source, target: "_blank", rel: "noopener", text: "the Notion page" }), "."));
    if (window.HeyGrokInspire) window.HeyGrokInspire.door(main, openKey);
  }

  // Each conversation has its own realm colour, kept by its place in the list.
  const REALMS = ["#9b6bff", "#3cc8ff", "#ef3b3b", "#f6c343", "#3ee08f", "#ff7ac8"];
  const realm = (e) => REALMS[Math.max(0, S.data.entries.indexOf(e)) % REALMS.length];
  // A conversation can have several pictures to play with (Picture is a multi-select in Notion); the first is its card art.
  const picsOf = (e) => (e.pictures && e.pictures.length ? e.pictures : [e.picture]).filter((k) => pics[k]);
  const initial = (e) => e.title.replace(/^(the|an?)\s+/i, "").slice(0, 1).toUpperCase();
  // The conversations as a carousel you swipe: each card's art moves (its GIF, its picture acting out the idea, or rings in its colour).
  // Picking one sends the car off down a tunnel of stars into that conversation's realm.
  function carousel(main, es, grid, stops) {
    if (!es.length) return;
    const V = window.HeyGrokVoice, track = h("div", grid ? { class: "hg-grid", role: "list", "aria-label": "Conversations" } : { class: "hg-track", tabindex: "0", role: "list", "aria-label": "Conversations. Swipe, or use the arrow keys." });
    const cards = es.map((e) => {
      const hue = realm(e), media = e.media || [], gif = media.find((m) => m.gif), still = media.find((m) => !m.gif), pic = pics[picsOf(e)[0]];
      let art;
      if (gif) art = h("img", { src: gif.src, alt: "", loading: "lazy" });
      else if (pic && pic.loop) { art = h("canvas", { "aria-hidden": "true" }); requestAnimationFrame(() => { if (art.isConnected) stops.push(pic.loop(art)); }); }
      else if (still) art = h("img", { src: still.src, alt: "", loading: "lazy", class: "kb" });
      else if (V && V.orbit) { art = h("canvas", { "aria-hidden": "true" }); requestAnimationFrame(() => { if (art.isConnected) stops.push(V.orbit(art, initial(e), hue)); }); }
      else art = h("b", { text: initial(e) });
      const card = h("a", { class: "hg-card", role: "listitem", href: addr(BASE + "/" + e.key), style: `--hue:${hue}`, onclick: (ev) => { if (ev.metaKey || ev.ctrlKey) return; ev.preventDefault(); enter(e.key, hue); } },
        h("span", { class: "hg-art" }, art),
        h("span", { class: "hg-in" }, e.hook ? h("span", { class: "k", text: e.title }) : null, h("span", { class: "t", text: e.hook || e.title }), h("span", { class: "b", text: e.big || (e.parts[0] && e.parts[0].body[0] || { t: "" }).t.slice(0, 140) }),
          h("span", { class: "m" }, e.date ? h("span", { class: "upd", text: `Last updated ${day(e.date)}` }) : null, h("span", { text: e.quizBest != null ? `Quiz best ${e.quizBest}%` : e.quiz.length ? `${e.quiz.length} questions` : "No quiz yet" }), e.reflections.length ? h("span", { text: `Said back ${e.reflections.length}×` }) : null),
          h("span", { class: "go", text: "Drive in →" })));
      track.append(card); return card;
    });
    if (grid) return void main.append(track);
    const prev = h("button", { type: "button", "aria-label": "Previous conversation", text: "‹", onclick: () => to(S.slide - 1) });
    const next = h("button", { type: "button", "aria-label": "Next conversation", text: "›", onclick: () => to(S.slide + 1) });
    const count = h("span", { class: "hg-count", "aria-live": "polite" });
    main.append(h("div", { class: "hg-carousel" }, track, h("div", { class: "hg-nav" }, prev, count, next)));
    const flat = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    function to(i, now) { i = Math.max(0, Math.min(cards.length - 1, i)); const c = cards[i]; track.scrollTo({ left: c.offsetLeft - (track.clientWidth - c.offsetWidth) / 2, behavior: now || flat ? "auto" : "smooth" }); }
    let raf = 0;
    function shape() {
      raf = 0; const mid = track.scrollLeft + track.clientWidth / 2; let best = 0, bd = Infinity;
      cards.forEach((c, i) => {
        const off = (c.offsetLeft + c.offsetWidth / 2 - mid) / (c.offsetWidth - 40), a = Math.min(Math.abs(off), 2);
        if (Math.abs(off) < bd) { bd = Math.abs(off); best = i; }
        c.style.zIndex = String(100 - Math.round(Math.abs(off) * 10)); // the nearest card sits on top of its neighbours
        if (!flat) { c.style.transform = `rotateY(${Math.max(-1, Math.min(1, off)) * -24}deg) scale(${1 - a * .1})`; c.style.opacity = String(1 - a * .22); }
      });
      S.slide = best; count.textContent = `${best + 1} of ${cards.length}`; prev.disabled = best === 0; next.disabled = best === cards.length - 1;
    }
    track.addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(shape); }, { passive: true });
    track.addEventListener("keydown", (ev) => { if (ev.key === "ArrowRight") { ev.preventDefault(); to(S.slide + 1); } else if (ev.key === "ArrowLeft") { ev.preventDefault(); to(S.slide - 1); } });
    addEventListener("resize", shape, { passive: true }); stops.push(() => removeEventListener("resize", shape));
    requestAnimationFrame(() => { to(S.slide || 0, true); shape(); });
  }
  function enter(key, hue) {
    const V = window.HeyGrokVoice, url = BASE + "/" + key;
    if (!V || !V.launch || S.going) return go(url);
    S.going = true; V.launch(hue).then((finish) => { S.going = false; go(url); finish(); });
  }

  function onePage(main, e) {
    main.append(...[h("h1", { class: "one", text: e.title }), e.date ? h("p", { class: "upd", text: `Last updated ${day(e.date)}` }) : null, e.big ? h("p", { class: "big", text: e.big }) : null].filter(Boolean)); // append() would write a null as the word "null"
    const media = e.media || [], tabs = [picsOf(e).length || media.length ? ["see", "See it"] : null, ["read", "Read"], ["quiz", "Quiz"], ["say", "Say it back"]].filter(Boolean);
    if (!tabs.some((t) => t[0] === S.tab)) S.tab = tabs[0][0];
    main.append(h("div", { class: "tabs" }, tabs.map(([k, t]) => h("button", { type: "button", "aria-pressed": String(S.tab === k), text: t, onclick: () => { S.tab = k; if (k !== "quiz") S.quiz = null; render(); } }))));
    if (S.data.studyDown) main.append(h("div", { class: "fixes" }, h("h3", { text: "Diagrams and quizzes aren't loading" }), h("p", { text: "Oggi can't read the Parli table in Notion. Open it, tap •••, then Connections, and add oggi." }), h("p", null, h("a", { href: S.data.study, target: "_blank", rel: "noopener", text: "Open the Parli table" }))));
    if (S.tab === "see") {
      const still = media.filter((m) => !m.gif), moving = media.filter((m) => m.gif);
      for (const m of still) main.append(figure(m));
      picsOf(e).forEach((k, i) => { const box = h("div", { class: still.length || i ? "below" : null }); main.append(box); S.stops.push(pics[k].mount(box)); });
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
    if (!m.gif) cap.append(h("a", { class: "textlink", href: m.src, target: "_blank", rel: "noopener", text: "Open full size" })); // pinch to zoom on a phone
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
  // Phrases in the notes that open a picture (Reveals in the Parli table). Tap for the real thing under the paragraph;
  // on a computer, resting the pointer on one shows a small moving preview first.
  function revealer(e) {
    const left = (e.reveals || []).map((r) => {
      const m = (e.media || []).find((x) => decodeURIComponent(x.src).toLowerCase().includes(r.show.toLowerCase() + "."));
      return m || pics[r.show] ? { ...r, media: m } : null;
    }).filter(Boolean);
    let open = null, tip = null, wait = 0;
    const hush = () => { clearTimeout(wait); if (tip) { tip.stop(); tip.box.remove(); tip = null; } };
    const shut = () => { if (!open) return; open.stop(); open.box.remove(); open.word.setAttribute("aria-expanded", "false"); open = null; };
    S.stops.push(() => { hush(); shut(); });
    const canHover = window.matchMedia && matchMedia("(hover: hover) and (pointer: fine)").matches;
    function peek(word, r) {
      const at = word.getClientRects()[0], pic = pics[r.show]; if (!at) return;
      const art = r.media ? h("img", { src: r.media.src, alt: "" }) : h("canvas"), box = h("div", { class: "peek", "aria-hidden": "true" }, art, h("p", { text: r.note || "Click to open" }));
      document.body.append(box);
      const w = box.offsetWidth, t = at.top - box.offsetHeight - 10;
      box.style.left = Math.max(10, Math.min(innerWidth - w - 10, at.left + at.width / 2 - w / 2)) + "px"; box.style.top = (t > 60 ? t : at.bottom + 10) + "px";
      tip = { box, stop: !r.media && pic.loop ? pic.loop(art) : (!r.media && pic.thumb && pic.thumb(art), () => {}) };
    }
    function toggle(word, r, host) {
      hush(); const same = open && open.word === word; shut(); if (same) return;
      const box = h("div", { class: "reveal", role: "region", "aria-label": r.note || r.find }), body = h("div");
      box.append(h("p", { class: "rv-top" }, h("b", { text: r.note || r.find }), h("button", { class: "textlink", type: "button", text: "Close", onclick: () => { shut(); word.focus(); } })), body);
      if (host.tagName === "LI") host.append(box); else host.after(box);
      let stop = () => {}; if (r.media) body.append(figure(r.media)); else stop = pics[r.show].mount(body) || stop;
      open = { word, box, stop }; word.setAttribute("aria-expanded", "true");
    }
    // Fills el with the text, turning the first match of each phrase into something to tap.
    return (el, text) => {
      let rest = text;
      for (;;) {
        let hit = null; for (const r of left) { const i = rest.indexOf(r.find); if (i >= 0 && (!hit || i < hit.i)) hit = { r, i }; }
        if (!hit) break;
        const { r, i } = hit; left.splice(left.indexOf(r), 1);
        const word = h("span", { class: "term", role: "button", tabindex: "0", "aria-expanded": "false", text: r.find, onclick: () => toggle(word, r, el),
          onkeydown: (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); toggle(word, r, el); } else if (ev.key === "Escape") { hush(); shut(); } } });
        if (canHover) { word.addEventListener("mouseenter", () => { if (!open || open.word !== word) { hush(); wait = setTimeout(() => peek(word, r), 180); } }); word.addEventListener("mouseleave", hush); }
        el.append(rest.slice(0, i), word); rest = rest.slice(i + r.find.length);
      }
      el.append(rest); return el;
    };
  }
  function read(main, e) {
    const fill = revealer(e), many = (e.reveals || []).length;
    if (e.intro) main.append(h("section", { class: "lede" }, e.intro.kind ? h("h2", { text: e.intro.kind }) : null, h("p", { text: e.intro.text })));
    if (many) main.append(h("p", { class: "term-hint" }, "Tap any ", h("span", { class: "term", text: "underlined words" }), " to see them in action."));
    if (e.quotes.length) main.append(h("blockquote", { class: "said" }, e.quotes.map((q) => h("p", { text: `“${q}”` }))));
    for (const p of e.parts) {
      const box = h("section", { class: "part" }, p.label ? h("h3", { text: p.label }) : null); let ul = null;
      for (const b of p.body) { if (b.li) { if (!ul) box.append(ul = h("ul")); ul.append(fill(h("li"), b.t)); } else { ul = null; const para = h("p"); box.append(para); fill(para, b.t); } }
      if (/open thread/i.test(p.label) && S.data.source) box.append(claude("Pick this up with Claude", `Let's continue my conversation on "${e.title}" from my Notion page Curious Conversations (${S.data.source}). Read that entry first. The open thread was: ${p.body.map((b) => b.t).join(" ")}`));
      main.append(box);
    }
    if (e.fixes.length) main.append(h("aside", { class: "fixes" }, h("h3", { text: "Worth tightening in these notes" }), e.fixes.map((f) => h("p", { text: f }))));
  }
  function quizTab(main, e) {
    if (!e.quiz.length) {
      main.append(h("p", { class: "empty", text: "No quiz yet for this one." }), ST ? "" : claude("Ask Claude to write it, with a diagram and a GIF", `Write the study row for "${e.title}" in my Parli table in Notion (under Second Brain). Read that entry on Curious Conversations (${S.data.source}) and follow the column descriptions: Name, Section, Big idea, Quiz, Worth tightening and Media. For Media, draw one diagram (PNG) and one looping GIF, square, in the dark style of the other rows, and upload them. Check the facts, and keep the options about the same length.`));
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
        h("div", { class: "co-acts" }, h("button", { class: "textlink", type: "button", text: e ? "Say it back" : "Back to the conversations", onclick: () => { S.quiz = null; if (e) { S.tab = "say"; render(); } else go(BASE); } }),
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

  const keyNow = () => decodeURIComponent(ST ? location.hash.slice(1) : (location.pathname.match(/^\/curious\/([^/]+)/i) || [])[1] || "");
  function render(stay) {
    if (S.stop) { S.stop(); S.stop = null; }
    S.stops.splice(0).forEach((f) => { try { f(); } catch { /* already stopped */ } });
    const main = $("#main"), back = $("#back"), key = keyNow(); main.textContent = "";
    const e = S.data.entries.find((x) => x.key === key), mixed = key === "quiz" && !!window.HeyGrokBoard && window.HeyGrokBoard.has(S.data.entries), I = window.HeyGrokInspire, insp = !e && !!I && I.has(key), deep = insp && key !== "inspired";
    if (key && !e && !mixed && !insp) history.replaceState(null, "", addr(BASE));
    const inner = !!(e || mixed || insp), up = deep ? BASE + "/inspired" : BASE; back.textContent = deep ? "← Get inspired" : inner ? "← Conversations" : ST ? "← " + ST.homeName : "← Oggi"; back.href = inner ? addr(up) : ST ? ST.home : "/";
    back.onclick = inner ? (ev) => { ev.preventDefault(); go(up); } : null;
    document.title = (e ? e.title + " · " : mixed ? "Quiz board · " : insp ? I.titleOf(key) + " · " : "") + (ST ? "Curious Conversations" : "Curious Conversations · Oggi");
    document.body.classList.toggle("in-realm", !!e); if (e) document.body.style.setProperty("--realm", realm(e));
    if (e) onePage(main, e); else if (mixed) S.stops.push(window.HeyGrokBoard.mount(main, S.data.entries, () => go(BASE))); else if (insp) I.page(main, key, openKey); else listPage(main);
    if (!stay && !inner) window.scrollTo(0, 0);
  }
  function go(url) { history.pushState(null, "", addr(url)); S.tab = null; if (url !== BASE + "/quiz") S.quiz = null; render(); window.scrollTo(0, 0); }
  async function load(fresh) {
    try { S.data = await api("GET", "/api/parli" + (fresh ? "?fresh=1" : "")); render(); }
    catch (e) { if (e.message === "signin") return; const m = $("#main"); m.textContent = ""; m.append(h("p", { class: "empty", text: "I couldn't reach Notion just now." }), h("button", { class: "btn", type: "button", text: "Try again", onclick: () => load(true) })); }
  }
  window.addEventListener("popstate", () => { S.tab = null; S.quiz = null; if (S.data) render(); });
  load();
})();
