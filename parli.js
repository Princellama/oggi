// /parli — conversations worth keeping. First section: Curious Conversations, Eric's talks with Grok.
// The words live on one Notion page (Curious Conversations), read live: every heading is a conversation, so a new
// one shows up on its own. The Parli table holds what sits on top: the big idea, the picture, the quiz, fixes to
// the notes, and what Eric says back. No conversation text goes in this repo (it is public).
const N = require("./notion");
const { _call: call, _read: read, _rich: rich, _queryAll: queryAll } = N;
const { mathText, parseNotes, keyOf, parseQuiz, parseHoles, parseIntro, parseReveals, parseReflections, addLine } = require("./parli-parse");

const PAGE = process.env.NOTION_CURIOUS_PAGE || "43c8f469-b674-817c-a252-d7aaeb325835";
const STUDY = process.env.NOTION_PARLI_DS || "4418f469-b674-81bf-88d9-000bf9c968fa";
const STUDY_PAGE = "4418f469b6748167b544d41c44058162"; // the table itself, for the link when Oggi can't read it
const SECTION = "Curious Conversations";
const TTL = 60_000;
let cache = null; // { at, entries }

async function blocks(id, depth = 0) {
  const out = [];
  let cursor;
  do {
    const r = await call("GET", `/blocks/${id}/children?page_size=100${cursor ? "&start_cursor=" + encodeURIComponent(cursor) : ""}`);
    for (const b of r.results) {
      const d = b[b.type] || {};
      out.push({ type: b.type, runs: b.type === "equation" ? [{ text: mathText(d.expression), bold: false }] : (d.rich_text || []).map((t) => ({ text: t.plain_text, bold: !!(t.annotations && t.annotations.bold) })) });
      if (b.has_children && depth < 2 && b.type !== "child_page" && b.type !== "child_database") out.push(...(await blocks(b.id, depth + 1)));
    }
    cursor = r.has_more ? r.next_cursor : undefined;
  } while (cursor && out.length < 3000);
  return out;
}
async function notes(fresh) {
  if (!fresh && cache && Date.now() - cache.at < TTL) return cache.entries;
  const entries = parseNotes(await blocks(PAGE));
  cache = { at: Date.now(), entries };
  return entries;
}
// Diagrams and GIFs from the row's Media files. Notion's links expire, so the page asks for them through Oggi.
const IMG = /\.(png|jpe?g|gif|webp)$/i;
const filesOf = (pg) => ((pg.properties["Media"] && pg.properties["Media"].files) || []).filter((f) => IMG.test(f.name || ""));
const caption = (n) => { const t = String(n).replace(IMG, "").replace(/[-_]+/g, " ").trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
function toStudy(pg) {
  const p = pg.properties;
  return { rowId: pg.id, key: keyOf(read(p["Name"])), big: read(p["Big idea"]) || "", hook: String(read(p["Hook"]) || "").trim(), pictures: [].concat(read(p["Picture"]) || []).filter(Boolean), picture: [].concat(read(p["Picture"]) || [])[0] || "",
    quiz: parseQuiz(read(p["Quiz"])), holes: parseHoles(read(p["Rabbit holes"])), intro: parseIntro(read(p["Intro"])), reveals: parseReveals(read(p["Reveals"])), fixes: String(read(p["Worth tightening"]) || "").split("\n").map((l) => l.trim()).filter(Boolean),
    reflections: parseReflections(read(p["Reflections"])), quizBest: read(p["Quiz best"]), quizTaken: read(p["Quiz taken"]),
    media: filesOf(pg).map((f, i) => ({ src: `/api/parli/media/${pg.id}/${i}?v=${encodeURIComponent(f.name)}`, caption: caption(f.name), gif: /\.gif$/i.test(f.name) })) };
}
const studyRows = () => queryAll(STUDY, { filter: { property: "Section", select: { equals: SECTION } } });

async function list(fresh) {
  const source = `https://app.notion.com/p/${PAGE.replace(/-/g, "")}`;
  let entries;
  // Notion answers 404 for a page the integration can't see: say so, rather than show an empty page.
  try { entries = await notes(fresh); } catch (e) { if (e.status === 404 || e.status === 403) return { section: SECTION, source, needsAccess: true, entries: [] }; throw e; }
  let rows = [], studyDown = false;
  try { rows = (await studyRows()).map(toStudy); } catch (e) { studyDown = true; console.error("parli study", e.message); }
  const by = new Map(rows.map((r) => [r.key, r]));
  return { section: SECTION, source, studyDown, study: `https://app.notion.com/p/${STUDY_PAGE}`, entries: entries.map((e) => {
    const { rowId, key, ...s } = by.get(e.key) || { big: "", hook: "", pictures: [], picture: "", quiz: [], holes: [], intro: null, reveals: [], fixes: [], reflections: [], quizBest: null, quizTaken: null, media: [] };
    return { ...e, ...s };
  }) };
}

// The study row for a conversation, made the first time Eric writes on one Claude hasn't prepared yet.
async function rowFor(key) {
  const rows = await studyRows();
  const hit = rows.find((r) => keyOf(read(r.properties["Name"])) === key);
  if (hit) return hit;
  const e = (await notes()).find((x) => x.key === key);
  if (!e) throw Object.assign(new Error("No such conversation"), { status: 404 });
  return call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: STUDY },
    properties: { Name: { title: rich(e.title) }, Section: { select: { name: SECTION } } } });
}
async function reflect(key, day, text) {
  const pg = await rowFor(key);
  const next = addLine(read(pg.properties["Reflections"]), day, text);
  await call("PATCH", `/pages/${pg.id}`, { properties: { Reflections: { rich_text: rich(next) } } });
  return { reflections: parseReflections(next) };
}
async function saveQuiz(key, day, pct) {
  const pg = await rowFor(key);
  const best = Math.max(pct, read(pg.properties["Quiz best"]) ?? 0);
  await call("PATCH", `/pages/${pg.id}`, { properties: { "Quiz best": { number: best }, "Quiz taken": { date: { start: day } } } });
  return { quizBest: best, quizTaken: day };
}
const TYPES = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp" };
async function media(rowId, i) {
  // Only pictures on rows of the Parli table, never another page's files.
  const pg = (await studyRows()).find((r) => r.id.replace(/-/g, "") === String(rowId).replace(/-/g, ""));
  const f = pg && filesOf(pg)[i], url = f && ((f.file && f.file.url) || (f.external && f.external.url));
  if (!url) return null;
  const r = await fetch(url);
  if (!r.ok) return null;
  return { buf: Buffer.from(await r.arrayBuffer()), type: TYPES[f.name.split(".").pop().toLowerCase()] };
}
module.exports = { media, list, reflect, saveQuiz };
