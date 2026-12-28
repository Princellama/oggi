// Builds the public Curious Conversations at princellama.com/curious (a static page in Princellama/princellama.github.io).
// Usage: node tools/heygrok-site.js <notes.md> <study.json> <media dir> <site repo>/curious
//   notes.md   the Curious Conversations page as Notion markdown (## headings, <b>Label:</b> paragraphs, - bullets)
//   study.json the Parli rows: Name, Big idea, Hook, Picture[], Quiz[], Rabbit holes[], Intro, Reveals[], media[] (file names)
// Public on purpose (Eric chose it, 26 Dec 2026). Left out: Reflections, quiz scores, Worth tightening, Notion links.
const fs = require("fs"), path = require("path");
const { parseNotes, keyOf, parseIntro } = require("../parli-parse");
const [notesMd, studyJson, mediaDir, out] = process.argv.slice(2);
if (!out) { console.error("usage: node tools/heygrok-site.js notes.md study.json mediaDir outDir"); process.exit(1); }

// Notion markdown -> the block list parseNotes reads
const runs = (line) => {
  const out = []; let rest = line;
  while (rest) {
    const m = rest.match(/<b>(.*?)<\/b>/);
    if (!m) { out.push({ text: rest, bold: false }); break; }
    if (m.index) out.push({ text: rest.slice(0, m.index), bold: false });
    out.push({ text: m[1], bold: true }); rest = rest.slice(m.index + m[0].length);
  }
  return out.map((r) => ({ ...r, text: r.text.replace(/\\([\\^$*_~\[\]])/g, "$1") }));
};
// Grok's newer entries carry pictures, callouts, tables, display maths and outside links: keep the words, drop the rest.
const tidy = (lines) => { const out = []; let math = null;
  for (const l of lines) {
    if (l === "$$") { if (math) { out.push(math.join(" ").replace(/\\gamma/g, "γ").replace(/\\frac\{1\}\{\\sqrt\{([^}]*)\}\}/g, "1 / √($1)").replace(/\^2/g, "²").replace(/[{}\\]/g, "").replace(/ - /g, " − ").replace(/\s+/g, " ").trim()); math = null; } else math = []; continue; }
    if (math) { math.push(l); continue; }
    if (/^<\/?(callout|image|embed|file|video)\b/.test(l) || /^\|/.test(l) || /^\[[^\]]+\]\([^)]+\)\s*(—.*)?$/.test(l)) continue;
    out.push(l.replace(/<\/?code>/g, ""));
  }
  return out; };
const blocks = tidy(fs.readFileSync(notesMd, "utf8").split(/\r?\n/).map((l) => l.trim())).filter((l) => l && l !== "---").map((l) => {
  if (l.startsWith("## ")) return { type: "heading_2", runs: runs(l.slice(3)) };
  if (l.startsWith("### ")) return { type: "heading_3", runs: runs(l.slice(4)) };
  if (l.startsWith("- ")) return { type: "bulleted_list_item", runs: runs(l.slice(2)) };
  return { type: "paragraph", runs: runs(l) };
});
const study = new Map(JSON.parse(fs.readFileSync(studyJson, "utf8")).map((r) => [keyOf(r.Name), r]));
fs.mkdirSync(path.join(out, "media"), { recursive: true });
const cap = (n) => { const t = n.replace(/\.(png|gif|jpe?g|webp)$/i, "").replace(/[-_]+/g, " ").trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
const entries = parseNotes(blocks).map((e) => {
  const r = study.get(e.key) || {};
  const media = (r.media || []).filter((f) => fs.existsSync(path.join(mediaDir, f))).map((f) => {
    fs.copyFileSync(path.join(mediaDir, f), path.join(out, "media", f));
    return { src: "media/" + f, caption: cap(f), gif: /\.gif$/i.test(f) };
  });
  const pictures = [].concat(r.Picture || []).filter(Boolean);
  return { ...e, big: r["Big idea"] || "", hook: r.Hook || "", pictures, picture: pictures[0] || "", quiz: r.Quiz || [], holes: r["Rabbit holes"] || [], intro: parseIntro(r.Intro), reveals: r.Reveals || [], fixes: [], media };
});
fs.writeFileSync(path.join(out, "data.json"), JSON.stringify({ section: "Curious Conversations", source: "", entries }, null, 1));
console.log("entries:", entries.map((e) => `${e.key} (${e.media.length} media, ${e.quiz.length} q)`).join(", "));

// the page and its scripts and styles, copied from Oggi
const pub = path.join(__dirname, "..", "public"), A = path.join(out, "assets");
fs.mkdirSync(path.join(A, "fonts"), { recursive: true });
for (const f of ["styles.css", "coach.css", "libri.css", "parli.css", "theme.css", "heygrok.css", "heygrok-voice.js", "parli-pictures.js", "heygrok-labs.js", "heygrok-webb.js", "heygrok-clouds.js", "heygrok-inspire.js", "heygrok-board.js", "parli-app.js"]) {
  let t = fs.readFileSync(path.join(pub, f), "utf8");
  if (f === "styles.css") t = t.replace(/url\(["']?\/fonts\//g, 'url("fonts/').replace(/fonts\/([^"')]+)["']?\)/g, 'fonts/$1")');
  fs.writeFileSync(path.join(A, f), t);
}
fs.copyFileSync(path.join(pub, "fonts", "fraunces-latin-600-normal.woff2"), path.join(A, "fonts", "fraunces-latin-600-normal.woff2"));
const css = ["styles", "coach", "libri", "parli", "theme", "heygrok"].map((n) => `  <link rel="stylesheet" href="assets/${n}.css">`).join("\n");
fs.writeFileSync(path.join(out, "index.html"), `<!doctype html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#07060d">
  <title>Curious Conversations with Grok</title>
  <meta name="description" content="Curious Conversations with Grok: Eric's talks about primes, atoms, entanglement and AI, with pictures to play with, a quiz board and rabbit holes.">
${css}
  <script>window.HEYGROK_STATIC = { base: "/curious", data: "/curious/data.json", owner: "Eric", home: "/", homeName: "Prince Llama" };</script>
</head>
<body class="co li pa hg">
  <header class="co-top"><div class="co-wrap co-bar"><a class="co-back" id="back" href="/">← Prince Llama</a><span class="li-brand">Curious Conversations</span></div></header>
  <main class="co-wrap co-main" id="main"><p class="quiet">One moment…</p></main>
  <p class="co-toast" id="toast" role="status" aria-live="polite" hidden></p>
  <script src="assets/heygrok-voice.js"></script>
  <script src="assets/parli-pictures.js"></script>
  <script src="assets/heygrok-labs.js"></script>
  <script src="assets/heygrok-webb.js"></script>
  <script src="assets/heygrok-clouds.js"></script>
  <script src="assets/heygrok-inspire.js"></script>
  <script src="assets/heygrok-board.js"></script>
  <script src="assets/parli-app.js"></script>
</body>
</html>
`);
console.log("wrote", out);
