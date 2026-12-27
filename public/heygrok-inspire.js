/* HeyGrok · Get inspired: a page of its own (key "inspired"), a rack of magazines from Eric's go-to sources plus one for
   his own topics. Opening a cover (key "inspired-<source>" or "inspired-mine") shows what's inside. The main page only has a
   doorway to it. In Oggi and on the public copy (tools/heygrok-site.js copies this file).
   The questions are ours; each one links to the article it came from. To refresh them, edit TOPICS (newest look: UPDATED).
   "My topics" are kept in this browser only (localStorage "hgtopics"), so nothing typed here is public. */
(function () {
  "use strict";
  const UPDATED = "Dec 27, 2026";
  const SOURCES = {
    quanta: { name: "Quanta Magazine", about: "Math, physics, biology and computer science, told as stories about how the discoveries happen.", url: "https://www.quantamagazine.org/", hue: "#f6c343" },
    sciam: { name: "Scientific American", about: "Science for everyone: space, the brain, and the questions nobody has settled.", url: "https://www.scientificamerican.com/", hue: "#ff6b6b" },
    mit: { name: "MIT Technology Review", about: "Where AI and new technology are heading, and what is only hype.", url: "https://www.technologyreview.com/topic/artificial-intelligence/", hue: "#3cc8ff" },
    nature: { name: "Nature", about: "A leading research journal, with news on what scientists just found.", url: "https://www.nature.com/", hue: "#3ee08f" },
    aeon: { name: "Aeon", about: "Long, thoughtful essays on philosophy, science and how to live.", url: "https://aeon.co/", hue: "#b494ff" },
  };
  const TOPICS = [
    { s: "quanta", tag: "Physics", q: "How do you know you aren't a brain that popped into space a second ago, memories and all?", title: "What Can We Learn From the Absurdity of Boltzmann Brains?", url: "https://www.quantamagazine.org/what-can-we-learn-from-the-absurdity-of-boltzmann-brains-20261207/" },
    { s: "sciam", tag: "Science", q: "Webb keeps finding little red dots in the early universe. What if they're black holes dressed up as stars?", title: "‘Black hole stars’ from the dawn of the universe are coming into focus", url: "https://www.scientificamerican.com/article/jwst-images-illuminate-black-hole-stars-at-cosmic-dawn/" },
    { s: "mit", tag: "AI", q: "If AI makes the discoveries, what is left for a scientist to do?", title: "AI in science: 5 existential questions, answered", url: "https://www.technologyreview.com/2026/12/22/1151371/ai-science-5-existential-questions-answered/" },
    { s: "nature", tag: "Physics", q: "Electricity with zero loss, at the temperature of ice water. Why can't we use it yet?", title: "Superconductors achieve temperature milestone after decades", url: "https://www.nature.com/articles/d41586-026-04102-y" },
    { s: "aeon", tag: "Philosophy", q: "Does physics describe what is really there, or only what we can observe?", title: "The vindication of Ernst Mach?", url: "https://aeon.co/essays/mach-vs-planck-the-feud-over-whether-reality-exists-without-us" },
    { s: "quanta", tag: "Physics", q: "Why do unrelated parts of nature keep landing on the same equations?", title: "Why Does Nature Rhyme?", url: "https://www.quantamagazine.org/why-does-nature-rhyme-20261218/" },
    { s: "sciam", tag: "Philosophy", q: "A machine says it feels something. What would it take for you to believe it?", title: "Why consciousness is the hardest problem in science", url: "https://www.scientificamerican.com/article/what-is-consciousness-science-faces-its-hardest-problem-yet/" },
    { s: "mit", tag: "Life", q: "Is AI really moving too fast, or does every generation feel this way?", title: "AI is giving people an extreme case of future shock", url: "https://www.technologyreview.com/2026/12/24/1151655/book-review-ai-giving-extreme-future-shock/" },
    { s: "nature", tag: "AI", q: "AI took on one of the hardest problems about how fluids move. Does solving the math mean we understand the water?", title: "AI cracked the Navier–Stokes challenge. What does that mean for physics?", url: "https://www.nature.com/articles/d41586-026-02922-6" },
    { s: "aeon", tag: "Life", q: "If evolution started over from scratch, would minds show up again?", title: "Aliens in our midst", url: "https://aeon.co/essays/what-the-ctenophore-says-about-the-evolution-of-intelligence" },
  ];
  const KEY = "hgtopics", MAX = 1000;
  let memory = [], draft = { text: "", ready: false };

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
  function toast(t) { const el = document.getElementById("toast"); if (!el) return; el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), 2600); }
  const load = () => { try { const a = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(a) ? a.filter((x) => x && x.id && typeof x.text === "string") : []; } catch { return memory; } };
  // False when the browser won't keep it (private mode): it stays until the page is closed.
  const store = (a) => { memory = a; try { localStorage.setItem(KEY, JSON.stringify(a)); return true; } catch { return false; } };

  // The first web address in what was typed; the rest is the comment. Only http(s) ever becomes a link.
  function parse(text) {
    const m = String(text).match(/https?:\/\/[^\s<>"]+|\b(?:www\.|youtu\.be\/|youtube\.com\/)[^\s<>"]+/i);
    let url = null;
    if (m) { try { url = new URL(/^https?:/i.test(m[0]) ? m[0] : "https://" + m[0]); } catch { url = null; } }
    if (!url) return { kind: "Thought", note: String(text).trim() };
    const host = url.hostname.replace(/^(www|m|music)\./, ""), note = String(text).replace(m[0], " ").replace(/\s+/g, " ").trim();
    let vid = null;
    if (host === "youtu.be") vid = url.pathname.slice(1).split("/")[0];
    else if (host === "youtube.com") vid = url.searchParams.get("v") || (url.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/) || [])[1];
    if (!/^[\w-]{11}$/.test(vid || "")) vid = null;
    return { kind: vid ? "YouTube" : "Link", url: url.href, host, vid, note };
  }
  // Ends with the headings of the Curious Conversations schema, so the talk comes back ready to file.
  const promptFor = (about) => `Let's have a curious conversation. The topic: ${about}\n\nStart with why it matters, in plain words. Build an analogy with me, ask me to explain it back, and tell me where my analogy breaks. Check the facts and say what isn't settled.\n\nWhen we finish, write it up under these headings: Title and date, The real thing, My framing, Analogies, Corrections, Explain it like I'm 12, My own words, Open thread.`;
  async function copy(about) { try { await navigator.clipboard.writeText(promptFor(about)); toast("Copied. Paste it into Grok."); } catch { toast("Your browser blocked copying."); } }

  const add = (text, ready) => {
    const kept = store([{ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text, ready: !!ready, at: new Date().toISOString() }, ...load()]);
    toast(kept ? "Added to your topics." : "Added, but this browser won't keep it after you close the page.");
  };
  const count = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

  // Cover art, one simple drawing per subject. Ours, not the magazines' own covers or logos.
  const ring = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");
  const ART = {
    quanta: ring(7, (i) => `<path d="M-10 ${40 + i * 13} Q 40 ${-10 + i * 20} 100 ${50 + i * 9} T 210 ${40 + i * 13}"/>`),
    sciam: ring(3, (i) => `<ellipse cx="100" cy="75" rx="74" ry="25" transform="rotate(${i * 60} 100 75)"/>`) + '<circle class="f" cx="100" cy="75" r="9"/>',
    mit: '<path d="M30 40H80L100 60H170M30 75H170M30 110H80L100 90H170"/>' + [[30, 40], [170, 60], [30, 75], [170, 75], [30, 110], [170, 90]].map(([x, y]) => `<circle class="f" cx="${x}" cy="${y}" r="6"/>`).join(""),
    nature: '<path d="M100 140V30"/>' + ring(4, (i) => `<path d="M100 ${120 - i * 24}C${128 - i * 3} ${116 - i * 24} ${150 - i * 8} ${100 - i * 24} ${156 - i * 10} ${78 - i * 20}C${126 - i * 3} ${80 - i * 20} 104 ${92 - i * 22} 100 ${120 - i * 24}ZM100 ${120 - i * 24}C${72 + i * 3} ${116 - i * 24} ${50 + i * 8} ${100 - i * 24} ${44 + i * 10} ${78 - i * 20}C${74 + i * 3} ${80 - i * 20} 96 ${92 - i * 22} 100 ${120 - i * 24}Z"/>`),
    aeon: ring(6, (i) => `<circle cx="100" cy="${75 + i * 5}" r="${62 - i * 10}"/>`),
    mine: '<path d="M55 30H145A14 14 0 0 1 159 44V88A14 14 0 0 1 145 102H98L74 124V102H55A14 14 0 0 1 41 88V44A14 14 0 0 1 55 30ZM100 48V84M82 66H118"/>',
  };
  function cover(k, name, about, foot, hue, open) {
    const art = h("span", { class: "mg-art", "aria-hidden": "true" });
    art.innerHTML = `<svg viewBox="0 0 200 150" preserveAspectRatio="xMidYMid slice">${ART[k]}</svg>`; // fixed drawings above, never typed text
    return h("a", { class: "mg", href: open.href("inspired-" + k), style: `--hue:${hue}`, onclick: (ev) => { if (ev.metaKey || ev.ctrlKey) return; ev.preventDefault(); open("inspired-" + k); } },
      h("span", { class: "mg-name", text: name }), art, h("span", { class: "mg-about", text: about }), h("span", { class: "mg-foot", text: foot }));
  }

  // The doorway on the main page.
  function door(main, open) {
    main.append(h("a", { class: "in-door", href: open.href("inspired"), onclick: (ev) => { if (ev.metaKey || ev.ctrlKey) return; ev.preventDefault(); open("inspired"); } },
      h("span", null, h("b", { text: "Get inspired" }), h("span", { text: "Find something to talk about next, or save your own idea." })), h("i", { "aria-hidden": "true", text: "→" })));
  }
  const has = (key) => key === "inspired" || key === "inspired-mine" || !!(key.startsWith("inspired-") && SOURCES[key.slice(9)]);
  const titleOf = (key) => key === "inspired" ? "Get inspired" : key === "inspired-mine" ? "My topics" : SOURCES[key.slice(9)].name;

  function page(main, key, open) {
    if (key === "inspired") {
      const n = load().length;
      main.append(h("h1", { class: "one", text: "Get inspired" }), h("div", { class: "mg-rack" },
        Object.entries(SOURCES).map(([k, s]) => cover(k, s.name, s.about, count(TOPICS.filter((t) => t.s === k).length, "topic") + " inside", s.hue, open)),
        cover("mine", "My topics", "Add a link, a YouTube video or a thought, even if you're not ready to talk about it.", n ? count(n, "topic") + " saved" : "Add your first", "#ff7ac8", open)));
    } else if (key === "inspired-mine") mine(main);
    else magazine(main, key.slice(9));
  }

  function magazine(main, k) {
    const S = SOURCES[k], cards = h("div", { class: "in-cards" });
    const draw = () => {
      const saved = new Set(load().map((x) => x.text));
      cards.replaceChildren(...TOPICS.filter((t) => t.s === k).map((t) => {
        const about = `${t.q} It comes from "${t.title}" (${S.name}): ${t.url}`, line = `${t.q} ${t.url}`, on = saved.has(line);
        return h("article", { class: "in-card", style: `--hue:${S.hue}` },
          h("p", { class: "in-src" }, h("b", { text: t.tag })),
          h("h2", { text: t.q }),
          h("p", { class: "in-from" }, "From ", h("a", { href: t.url, target: "_blank", rel: "noopener", text: t.title })),
          h("div", { class: "in-acts" },
            h("button", { class: "hg-btn", type: "button", disabled: on, text: on ? "Saved" : "Save for later", onclick: () => { add(line, false); draw(); } }),
            h("button", { class: "textlink", type: "button", text: "Copy for Grok", onclick: () => copy(about) })));
      }));
    };
    draw();
    main.append(h("h1", { class: "one", text: S.name }), h("p", { class: "big", text: S.about }), cards,
      h("p", { class: "in-sources" }, h("a", { href: S.url, target: "_blank", rel: "noopener", text: `Browse ${S.name}` })),
      h("p", { class: "pic-note", text: `Topics picked ${UPDATED}.` }));
  }

  function mine(main) {
    const mineBox = h("div", { class: "in-mine" });
    const kind = h("span", { class: "in-kind", "aria-live": "polite" });
    const ta = h("textarea", { class: "co-field", id: "in-text", maxlength: MAX, rows: "3", placeholder: "Paste a link or a YouTube video, or just write the thought", oninput: () => { draft.text = ta.value; tell(); } });
    ta.value = draft.text;
    const tell = () => { const p = parse(ta.value); kind.textContent = !ta.value.trim() ? "" : p.kind === "Thought" ? "Saving as a thought" : p.kind === "YouTube" ? "YouTube video spotted" : `Link to ${p.host}`; };
    const ready = h("input", { type: "checkbox", id: "in-ready", onchange: () => { draft.ready = ready.checked; } }); ready.checked = draft.ready;
    const form = h("form", { class: "in-form", onsubmit: (ev) => {
      ev.preventDefault(); const text = ta.value.trim(); if (!text) return ta.focus();
      add(text, ready.checked); drawMine(); draft = { text: "", ready: false }; ta.value = ""; ready.checked = false; tell();
    } }, h("label", { for: "in-text", text: "What do you want to talk about?" }), ta,
      h("div", { class: "in-row" }, h("label", { class: "in-check" }, ready, "I'm ready to talk about it"), kind, h("button", { class: "btn", type: "submit", text: "Add topic" })));

    function drawMine(undo) {
      const all = load().sort((a, b) => Number(b.ready) - Number(a.ready));
      mineBox.replaceChildren();
      if (undo) mineBox.append(h("p", { class: "in-undo", role: "status" }, "Topic removed. ", h("button", { class: "textlink", type: "button", text: "Undo", onclick: () => { store([undo, ...load()]); drawMine(); } })));
      if (!all.length) return void mineBox.append(h("p", { class: "empty", text: "Nothing here yet. Not ready to talk about something? Leave it here and come back to it." }));
      for (const x of all) {
        const p = parse(x.text);
        const thumb = p.vid ? h("img", { src: `https://i.ytimg.com/vi/${p.vid}/mqdefault.jpg`, alt: "", loading: "lazy", referrerpolicy: "no-referrer", onerror: (ev) => ev.target.remove() }) : null;
        mineBox.append(h("article", { class: "in-topic" + (x.ready ? " ready" : "") }, thumb,
          h("div", { class: "in-body" },
            h("p", { class: "in-src" }, h("b", { text: p.kind }), h("span", { text: x.ready ? "Ready to talk" : "Not ready yet" })),
            p.note ? h("p", { class: "in-note", text: p.note }) : null,
            p.url ? h("p", { class: "in-from" }, h("a", { href: p.url, target: "_blank", rel: "noopener", text: p.kind === "YouTube" ? "Watch on YouTube" : "Open on " + p.host })) : null,
            h("div", { class: "in-acts" },
              h("button", { class: "hg-btn", type: "button", text: x.ready ? "Not ready yet" : "I'm ready", onclick: () => { store(load().map((y) => y.id === x.id ? { ...y, ready: !y.ready } : y)); drawMine(); } }),
              h("button", { class: "textlink", type: "button", text: "Copy for Grok", onclick: () => copy(x.text) }),
              h("button", { class: "textlink in-del", type: "button", text: "Remove", onclick: () => { store(load().filter((y) => y.id !== x.id)); drawMine(x); } })))));
      }
    }
    main.append(h("h1", { class: "one", text: "My topics" }), form, mineBox,
      h("p", { class: "pic-note", text: "Your topics stay in this browser. Nobody else can see them, and they won't show on your other devices." }));
    tell(); drawMine();
  }
  window.HeyGrokInspire = { door, page, has, titleOf, parse };
})();
