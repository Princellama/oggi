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
async function keyPage() {
  if (PAGE) return PAGE;
  const res = await fetch("https://api.notion.com/v1/search", { method: "POST", headers: H(), body: JSON.stringify({ query: "VisionBoard key", filter: { property: "object", value: "page" }, page_size: 10 }) });
  if (!res.ok) return null;
  const j = await res.json();
  const hit = (j.results || []).find((p) => Object.values(p.properties || {}).some((v) => v.type === "title" && (v.title || []).map((t) => t.plain_text).join("").trim() === "VisionBoard key"));
  return hit ? hit.id : null;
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

async function getData() { return (await load()).data; }
async function getImage(k) {
  const c = await load();
  const b64 = Object.prototype.hasOwnProperty.call(c.img, k) ? c.img[k] : null;
  return b64 ? Buffer.from(b64, "base64") : null;
}

module.exports = { getData, getImage };
