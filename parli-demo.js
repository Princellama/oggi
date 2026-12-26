// Demo data for /parli (OGGI_DEMO=1). Invented notes run through the real parser; nothing from Eric's page.
const { parseNotes, addLine, parseReflections } = require("./parli-parse");
const B = (type, ...runs) => ({ type, runs: runs.map((r) => (Array.isArray(r) ? { text: r[0], bold: true } : { text: r, bold: false })) });
const blocks = [
  B("paragraph", "A running record."),
  B("heading_2", "1. Prime Music (updated December 1, 2026)"),
  B("paragraph", ["The real thing:"], " Primes look random up close and orderly from far away."),
  B("paragraph", ["Eric's framing:"], " Demo framing goes here."),
  B("paragraph", ["Eric's own words:"], " \"A demo line.\" \"Another demo line.\""),
  B("paragraph", ["Open thread:"], " Where to go next."),
  B("heading_2", "Template for future entries"),
  B("bulleted_list_item", ["The real thing:"], " the actual concept"),
  B("heading_2", "Inside an Atom (December 2, 2026)"),
  B("paragraph", ["The core model:"]),
  B("bulleted_list_item", "Protons and neutrons sit in the middle."),
  B("bulleted_list_item", "Electrons form a cloud."),
  B("heading_2", "Linked Photons (December 2, 2026)"),
  B("paragraph", ["The analogy:"], " One photon in, two out."),
  B("heading_2", "Dark Matter (December 4, 2026)"),
  B("paragraph", ["The real thing:"], " Outer stars orbit too fast for the matter we can see."),
  B("paragraph", ["Eric's own words:"], " \"A third demo line.\""),
  B("heading_2", "Why Bread Rises (December 3, 2026)"),
  B("paragraph", "Yeast eats sugar and gives off gas. No study row yet."),
];
const quiz = [
  { q: "What do primes look like from far away?", options: ["Orderly", "Random", "Missing", "Even"], answer: 0, why: "Random up close, orderly from far away." },
  { q: "What sits in the middle of an atom?", options: ["The nucleus", "The cloud", "A photon", "Nothing at all"], answer: 0, why: "Protons and neutrons." },
];
const study = {
  "prime-music": { hook: "The Secret Song Hidden Inside the Primes", big: "Random up close, orderly from afar.", picture: "primes", quiz, fixes: ["A demo fix to the notes."], reflections: "2026-12-05 · A demo reflection.", quizBest: 50, quizTaken: "2026-12-05" },
  "inside-an-atom": { hook: "Your Electron Has No Address Until You Look", big: "An electron is a map of maybes.", picture: "atom", pictures: ["atom", "tunnel"], quiz, fixes: [], reflections: "", quizBest: null, quizTaken: null },
  "dark-matter": { hook: "Galaxies Are Spinning Too Fast. Something Invisible Is Holding Them.", big: "Galaxies spin as if they weigh far more than they look.", picture: "darkmatter", quiz, fixes: [], reflections: "", quizBest: null, quizTaken: null },
  "linked-photons": { hook: "Two Particles, One Fate, and Endless Copies of You", big: "Two photons, one state.", picture: "entangle", pictures: ["entangle", "bell"], quiz, fixes: [], reflections: "", quizBest: null, quizTaken: null },
};
const box = () => ({ buf: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 90"><rect width="90" height="90" fill="#14161C"/><circle cx="45" cy="45" r="20" fill="#F2C66D"/></svg>`), type: "image/svg+xml" });
study["prime-music"].media = [{ src: "/api/parli/media/demo/0", caption: "A demo diagram", gif: false }, { src: "/api/parli/media/demo/1", caption: "A demo animation", gif: true }];
study["prime-music"].holes = [{ title: "A demo rabbit hole", hook: "A true story that goes one level deeper.", try: "Something to do with a pencil and paper." }, { title: "Another way down", hook: "This one has nothing to try." }];
const blank = () => ({ hook: "", media: [], holes: [], big: "", picture: "", quiz: [], fixes: [], reflections: "", quizBest: null, quizTaken: null });
const row = (k) => (study[k] = study[k] || blank());
module.exports = {
  media: async () => box(),
  list: async () => ({ section: "Curious Conversations", source: "https://app.notion.com", entries: parseNotes(blocks).map((e) => { const s = study[e.key] || blank(); return { ...e, ...s, reflections: parseReflections(s.reflections) }; }) }),
  reflect: async (k, day, text) => { const r = row(k); r.reflections = addLine(r.reflections, day, text); return { reflections: parseReflections(r.reflections) }; },
  saveQuiz: async (k, day, pct) => { const r = row(k); r.quizBest = Math.max(pct, r.quizBest ?? 0); r.quizTaken = day; return { quizBest: r.quizBest, quizTaken: day }; },
};
