// Oggi · /VisionBoard store.
// The goals, habits, 2026 review and photos are not readable in this repo: they sit in data/visionboard.enc,
// AES-256-GCM over gzip. The key lives in Notion, in the first code block of the "VisionBoard key" page
// ({"key":"<base64>"}), which sits under the Oggi row of Apps & AI Projects so the oggi integration can read it.
// Without it the page says the key isn't set up; nothing else in Oggi depends on it.
// VISIONBOARD_KEY (base64) overrides it; VISIONBOARD_PAGE overrides the page id.
// To change the board, Claude rebuilds the bundle with the same key and commits the new .enc.
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const crypto = require("crypto");

const FILE = path.join(__dirname, "data", "visionboard.enc");
const PAGE = process.env.VISIONBOARD_PAGE || "";

let cache = null; // { at, data, img }

const H = () => ({ Authorization: `Bearer ${process.env.NOTION_TOKEN}`, "Notion-Version": "2025-09-03", "Content-Type": "application/json" });
// The key page is found by its title unless VISIONBOARD_PAGE names it.
let keyId = null;
async function keyPage() {
  if (PAGE || keyId) return PAGE || keyId;
  const res = await fetch("https://api.notion.com/v1/search", { method: "POST", headers: H(), body: JSON.stringify({ query: "VisionBoard key", filter: { property: "object", value: "page" }, page_size: 10 }) });
  if (!res.ok) return null;
  const j = await res.json();
  const hit = (j.results || []).find((p) => Object.values(p.properties || {}).some((v) => v.type === "title" && (v.title || []).map((t) => t.plain_text).join("").trim() === "VisionBoard key"));
  return hit ? (keyId = hit.id) : null;
}

async function notionKey() {
  if (!process.env.NOTION_TOKEN) return null;
  const id = await keyPage();
  if (!id) { const e = new Error("The VisionBoard key page isn't in Notion yet, or Oggi can't see it."); e.status = 503; throw e; }
  const res = await fetch(`https://api.notion.com/v1/blocks/${id}/children?page_size=50`, { headers: H() });
  if (!res.ok) {
    const e = new Error(res.status === 404 ? "Oggi can't see the VisionBoard key page in Notion yet. Connect it to the oggi integration." : `Notion ${res.status}`);
    e.status = 503;
    throw e;
  }
  const j = await res.json();
  for (const b of j.results || []) {
    if (b.type !== "code") continue;
    try { return JSON.parse((b.code.rich_text || []).map((t) => t.plain_text).join("")).key || null; } catch { return null; }
  }
  return null;
}

function open(keyB64) {
  const buf = fs.readFileSync(FILE);
  if (buf.slice(0, 3).toString() !== "VB1") throw new Error("visionboard.enc: unknown format");
  const iv = buf.slice(3, 15), tag = buf.slice(15, 31), ct = buf.slice(31);
  const d = crypto.createDecipheriv("aes-256-gcm", Buffer.from(keyB64, "base64"), iv);
  d.setAuthTag(tag);
  const plain = zlib.gunzipSync(Buffer.concat([d.update(ct), d.final()]));
  return JSON.parse(plain.toString("utf8"));
}

async function load() {
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache;
  const key = process.env.VISIONBOARD_KEY || (await notionKey());
  if (!key) { const e = new Error("The VisionBoard key isn't set up yet."); e.status = 503; throw e; }
  const b = open(key);
  cache = { at: Date.now(), data: b.data, img: b.img || {} };
  return cache;
}

// ---------- Eric's own edits ----------
// Cards he adds, changes or deletes, and photos he picks, live on the same Notion page: the edits as a
// second JSON code block ({"edits":1,...}) and each photo as an image block. The base bundle never changes.
// Without Notion (local runs) they are kept in memory.
const EMPTY = () => ({ edits: 1, deleted: [], changed: {}, added: [], photos: {}, principles: [] });
let mem = null;      // local fallback
let eCache = null;   // { at, edits, blockId }
const urls = new Map(); // image block id -> { url, at }

async function api(method, p, body) {
  const res = await fetch("https://api.notion.com/v1" + p, { method, headers: H(), body: body ? JSON.stringify(body) : undefined });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(j.message || `Notion ${res.status}`); e.status = 502; throw e; }
  return j;
}
const useNotion = () => !!process.env.NOTION_TOKEN;

async function readEdits() {
  if (!useNotion()) return { edits: mem || EMPTY(), blockId: null };
  if (eCache && Date.now() - eCache.at < 60_000) return eCache;
  const page = await keyPage();
  let cursor, found = null;
  do {
    const j = await api("GET", `/blocks/${page}/children?page_size=100${cursor ? "&start_cursor=" + cursor : ""}`);
    for (const b of j.results || []) {
      if (b.type !== "code") continue;
      const txt = (b.code.rich_text || []).map((t) => t.plain_text).join("");
      if (txt.startsWith('{"edits"')) { try { found = { edits: Object.assign(EMPTY(), JSON.parse(txt)), blockId: b.id }; } catch { /* ignore */ } }
    }
    cursor = j.has_more ? j.next_cursor : null;
  } while (cursor && !found);
  eCache = Object.assign({ at: Date.now() }, found || { edits: EMPTY(), blockId: null });
  return eCache;
}

async function writeEdits(edits) {
  if (!useNotion()) { mem = edits; return; }
  const txt = JSON.stringify(edits);
  if (txt.length > 180_000) { const e = new Error("The board has too many edits to save."); e.status = 413; throw e; }
  const rt = []; for (let i = 0; i < txt.length; i += 1900) rt.push({ type: "text", text: { content: txt.slice(i, i + 1900) } });
  const cur = await readEdits();
  if (cur.blockId) await api("PATCH", `/blocks/${cur.blockId}`, { code: { rich_text: rt, language: "json" } });
  else {
    const page = await keyPage();
    const j = await api("PATCH", `/blocks/${page}/children`, { children: [{ type: "code", code: { rich_text: rt, language: "json" } }] });
    cur.blockId = j.results && j.results[0] && j.results[0].id;
  }
  eCache = { at: Date.now(), edits, blockId: cur.blockId };
}

const SUB = (g) => ({ id: g.id, title: g.title, img: g.img, metric: g.metric, target: g.target });
function applyEdits(base, ed) {
  const data = JSON.parse(JSON.stringify(base));
  const gone = new Set(ed.deleted || []);
  const fix = (g) => {
    const out = Object.assign({}, g, (ed.changed || {})[g.id] || {});
    if (ed.photos && ed.photos[g.id]) out.img = "/api/visionboard/img/n-" + ed.photos[g.id].replace(/-/g, "");
    return out;
  };
  const full = (list) => list.filter((g) => !gone.has(g.id)).map(fix).concat((ed.added || []).filter((g) => !gone.has(g.id)).map(fix));
  for (const k of ["main.GOALS", "timeline.GOALS"]) if (data[k]) data[k] = full(data[k]);
  if (data["habits.GOALS"]) data["habits.GOALS"] = full(data["main.GOALS"] || []).map(SUB);
  if ((ed.principles || []).length) data.words = Object.assign({}, data.words, { principles: ed.principles });
  return data;
}

async function getData() {
  const base = (await load()).data;
  const r = await readEdits().catch((e) => { console.error("visionboard edits", e.message); return null; });
  return Object.assign(applyEdits(base, r ? r.edits : EMPTY()), { editable: !!r });
}

// A card from the page: title, area, metric, now, target, how (lines), checks [{t, d}].
async function saveGoal(id, f) {
  const base = (await load()).data;
  const areas = (base["main.AREAS"] || []).map((a) => a.id);
  if (!areas.includes(f.area)) { const e = new Error("Pick an area."); e.status = 400; throw e; }
  const { edits } = await readEdits();
  const ed = JSON.parse(JSON.stringify(edits));
  const card = { title: f.title, area: f.area, metric: f.metric, now: f.now, target: f.target, how: f.how, checks: f.checks };
  let gid = id;
  if (id === "new") {
    gid = "u" + crypto.randomBytes(4).toString("hex");
    ed.added.push(Object.assign({ id: gid, img: "", pct: null }, card));
  } else {
    const added = ed.added.find((g) => g.id === id);
    if (added) Object.assign(added, card);
    else if ((base["main.GOALS"] || []).some((g) => g.id === id)) ed.changed[id] = card;
    else { const e = new Error("That card isn't on the board."); e.status = 404; throw e; }
  }
  await writeEdits(ed);
  return gid;
}

// "How I'll get there" under Words to live by: [{ t, d }], in his order.
async function savePrinciples(list) {
  const { edits } = await readEdits();
  await writeEdits(Object.assign(JSON.parse(JSON.stringify(edits)), { principles: list }));
}

async function deleteGoal(id) {
  const { edits } = await readEdits();
  const ed = JSON.parse(JSON.stringify(edits));
  const i = ed.added.findIndex((g) => g.id === id);
  if (i >= 0) ed.added.splice(i, 1); else if (!ed.deleted.includes(id)) ed.deleted.push(id);
  delete ed.changed[id];
  const old = ed.photos[id]; delete ed.photos[id];
  await writeEdits(ed);
  if (old && useNotion()) await api("DELETE", `/blocks/${old}`).catch(() => {});
}

async function setPhoto(id, buf, type) {
  const { edits } = await readEdits();
  const ed = JSON.parse(JSON.stringify(edits));
  if (!useNotion()) { const hex = crypto.randomBytes(16).toString("hex"); memImg.set(hex, buf); ed.photos[id] = hex; await writeEdits(ed); return; }
  const up = await api("POST", "/file_uploads", { filename: `visionboard-${id}.jpg`, content_type: type });
  const form = new FormData();
  form.append("file", new Blob([buf], { type }), `visionboard-${id}.jpg`);
  const res = await fetch(`https://api.notion.com/v1/file_uploads/${up.id}/send`, { method: "POST", headers: { Authorization: `Bearer ${process.env.NOTION_TOKEN}`, "Notion-Version": "2025-09-03" }, body: form });
  if (!res.ok) { const e = new Error("The photo couldn't be saved to Notion."); e.status = 502; throw e; }
  const page = await keyPage();
  const j = await api("PATCH", `/blocks/${page}/children`, { children: [{ type: "image", image: { type: "file_upload", file_upload: { id: up.id }, caption: [{ type: "text", text: { content: "VisionBoard photo: " + id } }] } }] });
  const blockId = j.results[0].id;
  const old = ed.photos[id];
  ed.photos[id] = blockId;
  await writeEdits(ed);
  if (old) await api("DELETE", `/blocks/${old}`).catch(() => {});
}
const memImg = new Map();

async function getImage(k) {
  const m = /^n-([0-9a-f]{32})$/.exec(k);
  if (m) {
    const id = m[1];
    if (!useNotion()) return memImg.get(id) || null;
    let u = urls.get(id);
    if (!u || Date.now() - u.at > 45 * 60_000) {
      const b = await api("GET", `/blocks/${id}`);
      const url = b.image && (b.image.file ? b.image.file.url : b.image.external && b.image.external.url);
      if (!url) return null;
      u = { url, at: Date.now() }; urls.set(id, u);
    }
    const r = await fetch(u.url);
    return r.ok ? Buffer.from(await r.arrayBuffer()) : null;
  }
  const c = await load();
  const b64 = Object.prototype.hasOwnProperty.call(c.img, k) ? c.img[k] : null;
  return b64 ? Buffer.from(b64, "base64") : null;
}

module.exports = { getData, getImage, saveGoal, savePrinciples, deleteGoal, setPhoto, api, keyPage, useNotion };
