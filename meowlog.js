// Oggi · what Meow has learned: how long each kind of block really takes, and what was left at the end of the day.
// One JSON code block ({"meow":1,...}) on the child page "Meow log" of the VisionBoard key page in Notion, so the
// phone and the computer learn together. It holds kinds ("CPA:return"), item ids and the names of
// Eric's own standing blocks, never the titles of Oggi items. The calendars (plans, one per day) are here too, for SKY's Timeline.
const vb = require("./visionboard");
const TITLE = "Meow log";
const plain = (b) => ((b.code && b.code.rich_text) || []).map((t) => t.plain_text).join("");
let chain = Promise.resolve();
const queued = (fn) => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };
const EMPTY = () => ({ meow: 1, times: [], roll: null, plans: {} });
let cache = null; // { at, page, blockId, data }

async function kids(id) {
  const out = []; let cursor;
  do { const j = await vb.api("GET", `/blocks/${id}/children?page_size=100${cursor ? "&start_cursor=" + cursor : ""}`); out.push(...(j.results || [])); cursor = j.has_more ? j.next_cursor : null; } while (cursor);
  return out;
}
async function load(fresh) {
  if (!vb.useNotion()) return (cache = cache || { at: 0, page: null, blockId: null, data: EMPTY() });
  if (!fresh && cache && Date.now() - cache.at < 20_000) return cache;
  const next = { at: Date.now(), page: null, blockId: null, data: EMPTY() };
  for (const b of await kids(await vb.keyPage())) if (b.type === "child_page" && b.child_page.title === TITLE) next.page = b.id;
  if (next.page) for (const b of await kids(next.page)) if (b.type === "code") {
    try { const o = JSON.parse(plain(b)); if (o.meow) { next.blockId = b.id; next.data = Object.assign(EMPTY(), o); } } catch { /* not ours */ }
  }
  return (cache = next);
}
async function save(st) {
  st.data.times = st.data.times.slice(-300);
  if (!vb.useNotion()) return;
  const txt = JSON.stringify(st.data), rich_text = [];
  for (let i = 0; i < txt.length; i += 1900) rich_text.push({ type: "text", text: { content: txt.slice(i, i + 1900) } });
  const code = { rich_text, language: "json" };
  if (!st.page) st.page = (await vb.api("POST", "/pages", { parent: { type: "page_id", page_id: await vb.keyPage() }, properties: { title: { title: [{ type: "text", text: { content: TITLE } }] } } })).id;
  if (st.blockId) await vb.api("PATCH", `/blocks/${st.blockId}`, { code });
  else st.blockId = (await vb.api("PATCH", `/blocks/${st.page}/children`, { children: [{ type: "code", code }] })).results[0].id;
  st.at = Date.now();
}
const get = async () => { const { times, roll, plans } = (await load()).data; return { times, roll, plans }; };
// One time per item per day; m null takes it back (the block was not finished after all).
const time = (f) => queued(async () => {
  const st = await load(true);
  st.data.times = st.data.times.filter((x) => !(x.id === f.id && x.d === f.d));
  if (f.m != null) st.data.times.push({ k: f.k, m: f.m, e: f.e, d: f.d, id: f.id });
  await save(st);
});
const roll = (date, ids, plan) => queued(async () => {
  const st = await load(true);
  // ids is null for a day planned ahead: nothing is left over from a day that hasn't happened
  if (ids && !(st.data.roll && st.data.roll.date > date)) st.data.roll = { date, ids };
  if (plan && !((st.data.plans[date] || {}).at > plan.at)) st.data.plans[date] = Object.assign({ date }, plan); // unless a newer one came from the other device
  for (const d of Object.keys(st.data.plans).sort().slice(0, -4)) delete st.data.plans[d];
  await save(st);
});
module.exports = { get, time, roll };
