// Turns the Curious Conversations page into conversations, and reads the small text formats in the Parli table.
// Tolerant on purpose: Grok writes the page, and its layout drifts from one entry to the next.
// The date closes the heading: "Title (updated December 21, 2026)", or "Title — Dec 21, 2026" as in Grok's schema.
// A range ("December 29–30, 2026") counts as its last day.
const DATE = /\s*(?:\(\s*(?:updated\s+|added\s+)?|\s[—–-]\s+)([A-Z][a-z]+ (?:\d{1,2}\s*[–—-]\s*)?\d{1,2},? \d{4})\s*\)?\s*$/i;

// Display maths (LaTeX) as one plain line: y^2 = x^3 + ax + b -> y² = x³ + ax + b.
const SUP = { 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹", x: "ˣ", n: "ⁿ" };
function mathText(s) {
  return String(s || "").replace(/\\gamma/g, "γ").replace(/\\(?:left|right)/g, "").replace(/\\bmod/g, "mod").replace(/\\pm/g, "±").replace(/\\(?:cdot|times)/g, "×")
    .replace(/\\frac\{1\}\{\\sqrt\{([^}]*)\}\}/g, "1 / √($1)").replace(/\^(?:\{([0-9xn])\}|([0-9xn])(?![0-9a-z]))/g, (_, a, b) => SUP[a || b]).replace(/\^\{([^}]*)\}/g, "^($1)")
    .replace(/\\[ ,;]/g, " ").replace(/[{}\\]/g, "").replace(/ - /g, " − ").replace(/\s+/g, " ").replace(/\(\s+/g, "(").replace(/\s+\)/g, ")").trim();
}
const cleanTitle = (t) => String(t || "").replace(DATE, "").replace(/^\s*\d+[.)]\s*/, "").trim();
const keyOf = (t) => cleanTitle(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
function dateOf(t) {
  const m = String(t || "").match(DATE);
  if (!m) return null;
  const d = new Date(m[1].replace(",", "").replace(/\d{1,2}\s*[–—-]\s*(?=\d{1,2} )/, "") + " 12:00 UTC");
  return isNaN(d) ? null : d.toISOString().slice(0, 10);
}
// "Label: text" when the paragraph opens in bold; the colon may sit inside or just after the bold.
function labelled(runs) {
  let i = 0, lab = "";
  while (i < runs.length && (runs[i].bold || (lab && !runs[i].text.trim()))) lab += runs[i++].text;
  if (!lab.trim() || lab.length > 90) return null;
  let rest = runs.slice(i).map((r) => r.text).join("");
  if (/:\s*$/.test(lab)) lab = lab.replace(/:\s*$/, "");
  else if (/^\s*:/.test(rest)) rest = rest.replace(/^\s*:/, "");
  else if (rest.trim() && !/\?\s*$/.test(lab)) return null; // "Is it dying?" in bold is a label too; other bold words opening a sentence, not a label
  return { label: lab.trim(), text: rest.trim() };
}
const quotesIn = (s) => { const q = [...String(s).matchAll(/[“"]([^”"]+)[”"]/g)].map((m) => m[1].trim()).filter(Boolean); return q.length ? q : s ? [s] : []; };

function parseNotes(blocks) {
  const out = [];
  let cur = null, part = null;
  const add = (label) => { part = { label, body: [] }; cur.parts.push(part); };
  for (const b of blocks) {
    const text = b.runs.map((r) => r.text).join("").trim();
    if (b.type === "heading_1" || b.type === "heading_2") {
      part = null;
      cur = !text || /^template\b/i.test(text) ? null : { key: keyOf(text), title: cleanTitle(text), date: dateOf(text), parts: [] };
      if (cur) { const n = out.filter((e) => e.key === cur.key || e.key.startsWith(cur.key + "--")).length; if (n) cur.key += "--" + (n + 1); out.push(cur); }
      continue;
    }
    if (!cur || !text) continue;
    if (b.type === "heading_3" || b.type === "heading_4") { add(text.replace(/:$/, "")); continue; }
    const bullet = /list_item|to_do/.test(b.type);
    if (!bullet) {
      const l = labelled(b.runs);
      if (l) { add(l.label); if (l.text) part.body.push({ t: l.text }); continue; }
    }
    if (!part) add("");
    part.body.push(bullet ? { t: text, li: true } : { t: text });
  }
  for (const e of out) {
    const own = e.parts.filter((p) => /own words/i.test(p.label));
    e.quotes = own.flatMap((p) => p.body.flatMap((x) => quotesIn(x.t)));
    e.parts = e.parts.filter((p) => !own.includes(p) && p.body.length);
  }
  return out.filter((e) => e.parts.length || e.quotes.length);
}
function parseQuiz(s) {
  try {
    const q = JSON.parse(s || "[]");
    return Array.isArray(q) ? q.filter((x) => x && x.q && Array.isArray(x.options) && x.options.length > 1 && Number.isInteger(x.answer) && x.options[x.answer] != null) : [];
  } catch { return []; }
}
// Rabbit holes: [{title, hook, try}]. Anything without a title and a hook is left out.
function parseHoles(s) {
  try {
    const a = JSON.parse(s || "[]");
    return Array.isArray(a) ? a.filter((x) => x && x.title && x.hook).map((x) => ({ title: String(x.title), hook: String(x.hook), try: String(x.try || "") })) : [];
  } catch { return []; }
}
// Intro: "The kind of opening | the opening itself". Reveals: [{find, show, note}], a phrase in the notes and the picture it opens.
function parseIntro(s) { const m = String(s || "").match(/^([^|]{2,60})\|\s*([\s\S]+)$/); return m ? { kind: m[1].trim(), text: m[2].trim() } : String(s || "").trim() ? { kind: "", text: String(s).trim() } : null; }
function parseReveals(s) {
  try { const a = JSON.parse(s || "[]"); return Array.isArray(a) ? a.filter((x) => x && x.find && x.show).map((x) => ({ find: String(x.find), show: String(x.show), note: String(x.note || "") })) : []; } catch { return []; }
}
const parseReflections = (s) => String(s || "").split("\n").map((l) => l.match(/^(\d{4}-\d{2}-\d{2}) · (.+)$/)).filter(Boolean).map((m) => ({ day: m[1], text: m[2] }));
const addLine = (prev, day, text) => [String(prev || "").trim(), `${day} · ${String(text).replace(/\s+/g, " ").trim()}`].filter(Boolean).join("\n");
module.exports = { mathText, parseNotes, keyOf, parseQuiz, parseHoles, parseIntro, parseReveals, parseReflections, addLine };
