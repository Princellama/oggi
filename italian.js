// /italian — Eric's Italian lessons with his teacher (Wednesday night, Sunday morning).
// Two Notion tables under Medicare Marketing / Italian (shared with the oggi integration):
// Italian Words (the index: one row per word or phrase, Key dedupes, Times seen counts days)
// and Italian Lessons (one row per lesson). Claude fills meanings, forms and links ("Needs Claude").

const N = require("./notion");
const { _call: call, _read: baseRead, _rich: rich, _queryAll: queryAll } = N;

const DS = {
  words: process.env.NOTION_ITALIAN_WORDS_DS || "18a90bd5-ea28-4fb6-b40e-952336a816f2",
  lessons: process.env.NOTION_ITALIAN_LESSONS_DS || "2dd22fd4-f3b1-4ffe-b11c-495b8314b586",
  assign: process.env.NOTION_ITALIAN_ASSIGN_DS || "86f96ab5-9d2d-4876-8e30-54a2248112cc",
  sources: process.env.NOTION_ITALIAN_SOURCES_DS || "4368f469-b674-81e8-b2b1-000bdd61e2cd",
};
// Notion returns at most 25 text pieces of a property, so a source holds up to 25 × 1900 characters;
// longer texts are split into numbered parts.
const SRC_MAX = 47000;
const KINDS = ["Video", "PDF", "Screenshot", "Lesson", "Article", "Song", "Book", "Conversation", "Other"];

function read(p) {
  if (!p) return null;
  if (p.type === "relation") return (p.relation || []).map((r) => r.id);
  if (p.type === "checkbox") return !!p.checkbox;
  return baseRead(p);
}
// The dedupe key: lowercase, accents kept, curly apostrophes straightened, single spaces.
const keyOf = (s) => String(s || "").normalize("NFC").replace(/[’‘`´]/g, "'").toLowerCase().replace(/\s+/g, " ").trim();

function toWord(pg) {
  const p = pg.properties;
  return {
    id: pg.id, url: pg.url, italian: read(p["Italian"]) || "", key: read(p["Key"]) || "", english: read(p["English"]) || "",
    type: read(p["Type"]), forms: read(p["Forms"]) || "", example: read(p["Example"]) || "", note: read(p["Note"]) || "",
    times: read(p["Times seen"]) || 0, first: read(p["First seen"]), last: read(p["Last seen"]), status: read(p["Status"]) || "New",
    needsClaude: read(p["Needs Claude"]), lessons: read(p["Lessons"]) || [], phrases: read(p["Phrases"]) || [], parts: read(p["Words in it"]) || [],
  };
}
function toLesson(pg) {
  const p = pg.properties;
  return { id: pg.id, url: pg.url, name: read(p["Name"]) || "", date: read(p["Date"]), session: read(p["Session"]), note: read(p["Note"]) || "",
    plaud: read(p["Plaud"]) || "", processed: read(p["Processed"]), words: read(p["Words"]) || [], minutes: read(p["Minutes"]) };
}
function toAssign(pg) {
  const p = pg.properties;
  return { id: pg.id, url: pg.url, title: read(p["Title"]) || "", kind: read(p["Kind"]), from: read(p["From"]), status: read(p["Status"]),
    body: read(p["Body"]) || "", quiz: read(p["Quiz"]) || "", answer: read(p["Answer"]) || "", correction: read(p["Correction"]) || "",
    feedback: read(p["Feedback"]) || "", due: read(p["Due"]), score: read(p["Score"]), doneOn: read(p["Done on"]), created: pg.created_time };
}
function toSource(pg) {
  const p = pg.properties;
  return { id: pg.id, url: pg.url, title: read(p["Title"]) || "", kind: read(p["Kind"]) || "Other", link: read(p["Link"]) || "",
    text: read(p["Text"]) || "", english: read(p["English"]) || "", englishFrom: read(p["English source"]), added: read(p["Added"]) || (pg.created_time || "").slice(0, 10),
    note: read(p["Note"]) || "", created: pg.created_time };
}
function sourceProps(f) {
  const o = {};
  if ("title" in f) o["Title"] = { title: rich(f.title) };
  if ("kind" in f) o["Kind"] = { select: { name: KINDS.includes(f.kind) ? f.kind : "Other" } };
  if ("link" in f) o["Link"] = { url: f.link || null };
  if ("text" in f) o["Text"] = text(f.text);
  if ("english" in f) o["English"] = text(f.english);
  if ("englishFrom" in f) o["English source"] = { select: f.englishFrom ? { name: f.englishFrom } : null };
  if ("added" in f) o["Added"] = dateP(f.added);
  if ("note" in f) o["Note"] = text(f.note);
  if ("archived" in f) o["Archived"] = { checkbox: !!f.archived };
  return o;
}
// Split a long text at paragraph or line breaks so each part stays under SRC_MAX; the English, when it
// is line-by-line, is split on the same lines.
function splitParts(t, en) {
  if (t.length <= SRC_MAX) return [{ text: t, english: en }];
  const lines = t.split("\n"), enLines = en ? en.split("\n") : null;
  const parts = []; let cur = [], curEn = [], len = 0;
  lines.forEach((l, i) => {
    if (len + l.length + 1 > SRC_MAX && cur.length) { parts.push({ text: cur.join("\n"), english: enLines ? curEn.join("\n") : "" }); cur = []; curEn = []; len = 0; }
    cur.push(l.slice(0, SRC_MAX)); if (enLines) curEn.push(enLines[i] || ""); len += l.length + 1;
  });
  if (cur.length) parts.push({ text: cur.join("\n"), english: enLines ? curEn.join("\n") : "" });
  return parts.map((x) => ({ ...x, english: (x.english || "").slice(0, SRC_MAX) }));
}
async function createSource(f, today) {
  const parts = splitParts(String(f.text || ""), f.english ? String(f.english) : "");
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    const title = parts.length > 1 ? `${f.title} (part ${i + 1} of ${parts.length})` : f.title;
    out.push(toSource(await call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: DS.sources },
      properties: sourceProps({ title, kind: f.kind, link: f.link, text: parts[i].text, english: parts[i].english, englishFrom: parts[i].english ? f.englishFrom || null : null, added: today, note: f.note || "" }) })));
  }
  return out;
}
async function updateSource(id, f) { return toSource(await call("PATCH", `/pages/${id}`, { properties: sourceProps(f) })); }

// Preply lessons come from Eric's personal calendar through the Events table the brief keeps in sync.
const isItalianEvent = (e) => /preply|italian|italiano/i.test(e.title || "");
const minusDays = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };

async function getAll(today) {
  const [words, lessons, assign, events, sources] = await Promise.all([
    queryAll(DS.words, { sorts: [{ property: "Last seen", direction: "descending" }] }),
    queryAll(DS.lessons, { sorts: [{ property: "Date", direction: "descending" }] }),
    queryAll(DS.assign, { filter: { property: "Kind", select: { does_not_equal: "Access" } }, sorts: [{ timestamp: "created_time", direction: "descending" }] }).catch((e) => { console.error("italian assign", e.message); return []; }),
    N.getEvents(minusDays(today || new Date().toISOString().slice(0, 10), 75)).catch((e) => { console.error("italian events", e.message); return []; }),
    queryAll(DS.sources, { filter: { property: "Archived", checkbox: { equals: false } }, sorts: [{ timestamp: "created_time", direction: "descending" }] }).catch((e) => { console.error("italian sources", e.message); return []; }),
  ]);
  return {
    words: words.map(toWord), lessons: lessons.map(toLesson),
    assignments: assign.map(toAssign).filter((a) => a.kind !== "Access"),
    events: events.filter(isItalianEvent).map((e) => ({ id: e.id, title: e.title, start: e.start, end: e.end })),
    sources: sources.map(toSource),
  };
}

const text = (v) => ({ rich_text: rich(v || "") });
const dateP = (v) => ({ date: v ? { start: v } : null });
function wordProps(f) {
  const o = {};
  if ("italian" in f) { o["Italian"] = { title: rich(f.italian) }; o["Key"] = text(keyOf(f.italian)); }
  for (const [k, name] of [["english", "English"], ["forms", "Forms"], ["example", "Example"], ["note", "Note"]]) if (k in f) o[name] = text(f[k]);
  if ("type" in f) o["Type"] = { select: f.type ? { name: f.type } : null };
  if ("status" in f) o["Status"] = { select: f.status ? { name: f.status } : null };
  if ("times" in f) o["Times seen"] = { number: f.times };
  if ("first" in f) o["First seen"] = dateP(f.first);
  if ("last" in f) o["Last seen"] = dateP(f.last);
  if ("needsClaude" in f) o["Needs Claude"] = { checkbox: !!f.needsClaude };
  if ("lessons" in f) o["Lessons"] = { relation: f.lessons.map((id) => ({ id })) };
  return o;
}
async function updateWord(id, f) { return toWord(await call("PATCH", `/pages/${id}`, { properties: wordProps(f) })); }
async function findWord(italian) {
  const rows = await queryAll(DS.words, { filter: { property: "Key", rich_text: { equals: keyOf(italian) } } });
  return rows.length ? toWord(rows[0]) : null;
}
// Count a word once per day: a word that came up today already isn't counted again.
function bump(w, today, lessonId) {
  const f = {};
  if (w.last !== today) { f.times = (w.times || 0) + 1; f.last = today; }
  if (lessonId && !w.lessons.includes(lessonId)) f.lessons = [...w.lessons, lessonId];
  return f;
}
// Quick add from the page: a new word is created (Claude fills the rest); a known one is counted.
async function addWord({ italian, english, lessonId }, today) {
  const w = await findWord(italian);
  if (w) {
    const f = bump(w, today, lessonId);
    if (english && !w.english) f.english = english;
    return { word: Object.keys(f).length ? await updateWord(w.id, f) : w, existed: true, counted: "times" in f };
  }
  const f = { italian: String(italian).trim(), times: 1, first: today, last: today, status: "New", needsClaude: true, lessons: lessonId ? [lessonId] : [] };
  if (english) f.english = english;
  if (/\s/.test(f.italian.trim())) f.type = "Phrase";
  const word = toWord(await call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: DS.words }, properties: wordProps(f) }));
  return { word, existed: false, counted: true };
}
// Words Eric used in something he wrote: count each once for today.
async function markSeen(ids, today) {
  const out = [];
  for (const id of ids) {
    const w = toWord(await call("GET", `/pages/${id}`));
    const f = bump(w, today, null);
    out.push(Object.keys(f).length ? await updateWord(id, f) : w);
  }
  return out;
}

function lessonProps(f) {
  const o = {};
  if ("name" in f) o["Name"] = { title: rich(f.name) };
  if ("date" in f) o["Date"] = dateP(f.date);
  if ("session" in f) o["Session"] = { select: f.session ? { name: f.session } : null };
  if ("note" in f) o["Note"] = text(f.note);
  if ("minutes" in f) o["Minutes"] = { number: f.minutes == null ? null : Number(f.minutes) };
  return o;
}
// One lesson row per day (and one self-study row per day): return it if it exists, otherwise create it.
async function lessonFor(today, session, name, extra = {}) {
  const rows = (await queryAll(DS.lessons, { filter: { property: "Date", date: { equals: today } } })).map(toLesson);
  const self = session === "Self-study";
  const hit = rows.find((l) => (l.session === "Self-study") === self);
  if (hit) {
    if (self && extra.minutes) return updateLesson(hit.id, { minutes: (hit.minutes || 0) + extra.minutes, ...(extra.note ? { note: [hit.note, extra.note].filter(Boolean).join(" · ") } : {}) });
    return hit;
  }
  return toLesson(await call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: DS.lessons }, properties: lessonProps({ name, date: today, session, ...extra }) }));
}
async function updateLesson(id, f) { return toLesson(await call("PATCH", `/pages/${id}`, { properties: lessonProps(f) })); }

// ---- assignments, quizzes, texts, writing, requests to Claude ----
function assignProps(f) {
  const o = {};
  if ("title" in f) o["Title"] = { title: rich(f.title) };
  for (const [k, name] of [["kind", "Kind"], ["from", "From"], ["status", "Status"]]) if (k in f) o[name] = { select: f[k] ? { name: f[k] } : null };
  for (const [k, name] of [["body", "Body"], ["quiz", "Quiz"], ["answer", "Answer"], ["correction", "Correction"], ["feedback", "Feedback"]]) if (k in f) o[name] = text(f[k]);
  if ("due" in f) o["Due"] = dateP(f.due);
  if ("doneOn" in f) o["Done on"] = dateP(f.doneOn);
  if ("score" in f) o["Score"] = { number: f.score == null ? null : Number(f.score) };
  return o;
}
async function getAssign(id) { return toAssign(await call("GET", `/pages/${id}`)); }
async function createAssign(f) { return toAssign(await call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: DS.assign }, properties: assignProps(f) })); }
async function updateAssign(id, f) { return toAssign(await call("PATCH", `/pages/${id}`, { properties: assignProps(f) })); }

// The teacher's PIN lives as a salted scrypt hash in one Kind = Access row, never in the clear.
async function getAccess() {
  const rows = await queryAll(DS.assign, { filter: { property: "Kind", select: { equals: "Access" } } });
  return rows.length ? { id: rows[0].id, hash: read(rows[0].properties["Body"]) || "" } : null;
}
async function setAccess(hash) {
  const a = await getAccess();
  if (a) { await call("PATCH", `/pages/${a.id}`, { properties: assignProps({ body: hash, status: hash ? "Assigned" : "Archived" }) }); return; }
  if (hash) await createAssign({ title: "Teacher access (PIN hash, do not edit)", kind: "Access", from: "Eric", status: "Assigned", body: hash });
}

module.exports = { createSource, updateSource, KINDS, SRC_MAX, getAll, addWord, updateWord, markSeen, lessonFor, updateLesson, getAssign, createAssign, updateAssign, getAccess, setAccess, keyOf, DS };
