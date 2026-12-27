/* HeyGrok · Get inspired: topics to talk about from Eric's go-to sources, and a place to throw your own.
   Under the conversations on the main page, in Oggi and on the public copy (tools/heygrok-site.js copies this file).
   The questions are ours; each one links to the article it came from. To refresh them, edit TOPICS (newest look: UPDATED).
   "My topics" are kept in this browser only (localStorage "hgtopics"), so nothing typed here is public. */
(function () {
  "use strict";
  const UPDATED = "Dec 27, 2026";
  const SOURCES = {
    quanta: { name: "Quanta Magazine", url: "https://www.quantamagazine.org/", hue: "#f6c343" },
    sciam: { name: "Scientific American", url: "https://www.scientificamerican.com/", hue: "#ff6b6b" },
    mit: { name: "MIT Technology Review", url: "https://www.technologyreview.com/topic/artificial-intelligence/", hue: "#3cc8ff" },
    nature: { name: "Nature", url: "https://www.nature.com/", hue: "#3ee08f" },
    aeon: { name: "Aeon", url: "https://aeon.co/", hue: "#b494ff" },
  };
  // One from each source per set of five.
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
  let memory = [], draft = { text: "", ready: false }, set = 0;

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

  function mount(main) {
    const mineBox = h("div", { class: "in-mine" });
    const add = (text, ready) => {
      const kept = store([{ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text, ready: !!ready, at: new Date().toISOString() }, ...load()]);
      drawMine(); toast(kept ? "Added to your topics." : "Added, but this browser won't keep it after you close the page.");
    };

    // ---- topics from the sources, one from each at a time
    const cards = h("div", { class: "in-cards" });
    function drawCards() {
      const saved = new Set(load().map((x) => x.text));
      cards.replaceChildren(...TOPICS.slice(set * 5, set * 5 + 5).map((t) => {
        const S = SOURCES[t.s], about = `${t.q} It comes from "${t.title}" (${S.name}): ${t.url}`, line = `${t.q} ${t.url}`, has = saved.has(line);
        return h("article", { class: "in-card", style: `--hue:${S.hue}` },
          h("p", { class: "in-src" }, h("b", { text: S.name }), h("span", { text: t.tag })),
          h("h3", { text: t.q }),
          h("p", { class: "in-from" }, "From ", h("a", { href: t.url, target: "_blank", rel: "noopener", text: t.title })),
          h("div", { class: "in-acts" },
            h("button", { class: "hg-btn", type: "button", disabled: has, text: has ? "Saved" : "Save for later", onclick: () => { add(line, false); drawCards(); } }),
            h("button", { class: "textlink", type: "button", text: "Copy for Grok", onclick: () => copy(about) })));
      }));
    }
    const sets = Math.ceil(TOPICS.length / 5);
    main.append(h("section", { class: "inspire", "aria-labelledby": "in-h" },
      h("div", { class: "pa-row" }, h("h2", { id: "in-h", text: "Get inspired" }), h("button", { class: "hg-btn", type: "button", text: "Show me five more", onclick: () => { set = (set + 1) % sets; drawCards(); } })),
      h("blockquote", { class: "in-quote" }, h("p", { text: "“Topics for discussion, from the sources I trust most.”" })),
      cards,
      h("p", { class: "in-sources" }, "Browse the sources: ", Object.values(SOURCES).flatMap((s, i) => [i ? " · " : "", h("a", { href: s.url, target: "_blank", rel: "noopener", text: s.name })])),
      h("p", { class: "pic-note", text: `Topics picked ${UPDATED}.` })));

    // ---- your own
    const kind = h("span", { class: "in-kind", "aria-live": "polite" });
    const ta = h("textarea", { class: "co-field", id: "in-text", maxlength: MAX, rows: "3", placeholder: "Paste a link or a YouTube video, or just write the thought", oninput: () => { draft.text = ta.value; tell(); } });
    ta.value = draft.text;
    const tell = () => { const p = parse(ta.value); kind.textContent = !ta.value.trim() ? "" : p.kind === "Thought" ? "Saving as a thought" : p.kind === "YouTube" ? "YouTube video spotted" : `Link to ${p.host}`; };
    const ready = h("input", { type: "checkbox", id: "in-ready", onchange: () => { draft.ready = ready.checked; } }); ready.checked = draft.ready;
    const form = h("form", { class: "in-form", onsubmit: (ev) => {
      ev.preventDefault(); const text = ta.value.trim(); if (!text) return ta.focus();
      add(text, ready.checked); draft = { text: "", ready: false }; ta.value = ""; ready.checked = false; tell();
    } }, h("label", { for: "in-text", text: "What do you want to talk about?" }), ta,
      h("div", { class: "in-row" }, h("label", { class: "in-check" }, ready, "I'm ready to talk about it"), kind, h("button", { class: "btn", type: "submit", text: "Add topic" })));

    function drawMine(undo) {
      const all = load().sort((a, b) => Number(b.ready) - Number(a.ready));
      mineBox.replaceChildren();
      if (undo) mineBox.append(h("p", { class: "in-undo", role: "status" }, "Topic removed. ", h("button", { class: "textlink", type: "button", text: "Undo", onclick: () => { store([undo, ...load()]); drawMine(); drawCards(); } })));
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
              h("button", { class: "textlink in-del", type: "button", text: "Remove", onclick: () => { store(load().filter((y) => y.id !== x.id)); drawMine(x); drawCards(); } })))));
      }
    }
    main.append(h("section", { class: "in-own", "aria-labelledby": "in-own-h" },
      h("div", { class: "pa-row" }, h("h2", { id: "in-own-h", text: "Add your own topics" })), form, mineBox,
      h("p", { class: "pic-note", text: "Your topics stay in this browser. Nobody else can see them, and they won't show on your other devices." })));
    tell(); drawCards(); drawMine();
  }
  window.HeyGrokInspire = { mount, parse };
})();
