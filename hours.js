// Oggi · /cpa/hours: the time each CPA client takes against the flat fee Eric charges, with his posted hourly rate as the
// yardstick. Minutes come from Meow (its work timer; a block finished without the timer counts at its planned length, and
// is marked as an estimate), from CPA Meetings held (an hour each) and from time Eric adds.
// Kept on the Notion page "Client hours" (a child of the VisionBoard key page, which the oggi integration can read) as JSON
// code blocks: one {"hours":1,"month":"2027-01",...} per month and one {"fees":1,"rate":150,"clients":{}}. Client and item
// ids only, never names, apart from the short note on time added by hand.
const crypto = require("crypto");
const vb = require("./visionboard");
const TITLE = "Client hours", MEETING = 60, START = "2026-12-31"; // nothing was timed before this day, so older meetings are left out
const plain = (b) => ((b.code && b.code.rich_text) || []).map((t) => t.plain_text).join("");
let chain = Promise.resolve();
const queued = (fn) => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };
const fail = (status, msg) => Object.assign(new Error(msg), { status });
const FEES = () => ({ fees: 1, rate: 150, clients: {} });
const MONTH = (month) => ({ hours: 1, month, work: {}, who: {}, add: [] });
let cache = null; // { at, page, fees: { id, data }, months: { "2027-01": { id, data } } }

async function kids(id) {
  const out = []; let cursor;
  do { const j = await vb.api("GET", `/blocks/${id}/children?page_size=100${cursor ? "&start_cursor=" + cursor : ""}`); out.push(...(j.results || [])); cursor = j.has_more ? j.next_cursor : null; } while (cursor);
  return out;
}
async function load(fresh) {
  if (!vb.useNotion()) return (cache = cache || { at: 0, page: null, fees: { id: null, data: FEES() }, months: {} });
  if (!fresh && cache && Date.now() - cache.at < 20_000) return cache;
  const next = { at: Date.now(), page: null, fees: { id: null, data: FEES() }, months: {} };
  for (const b of await kids(await vb.keyPage())) if (b.type === "child_page" && b.child_page.title === TITLE) next.page = b.id;
  if (next.page) for (const b of await kids(next.page)) if (b.type === "code") {
    let o; try { o = JSON.parse(plain(b)); } catch { continue; }
    if (o.fees) next.fees = { id: b.id, data: Object.assign(FEES(), o) };
    else if (o.hours && /^\d{4}-\d{2}$/.test(o.month || "")) next.months[o.month] = { id: b.id, data: Object.assign(MONTH(o.month), o) };
  }
  return (cache = next);
}
async function save(st, part) {
  if (!vb.useNotion()) return;
  const txt = JSON.stringify(part.data), rich_text = [];
  for (let i = 0; i < txt.length; i += 1900) rich_text.push({ type: "text", text: { content: txt.slice(i, i + 1900) } });
  const code = { rich_text, language: "json" };
  if (!st.page) st.page = (await vb.api("POST", "/pages", { parent: { type: "page_id", page_id: await vb.keyPage() }, properties: { title: { title: [{ type: "text", text: { content: TITLE } }] } } })).id;
  if (part.id) await vb.api("PATCH", `/blocks/${part.id}`, { code });
  else part.id = (await vb.api("PATCH", `/blocks/${st.page}/children`, { children: [{ type: "code", code }] })).results[0].id;
  st.at = Date.now();
}
const month = (st, m) => (st.months[m] = st.months[m] || { id: null, data: MONTH(m) });

// ---------- minutes from Meow ----------
// Called with each plan Meow sends. blocks: item id -> [at, start, min, , , done, , , , spent ms]. Only Oggi items (uuids)
// count. work[date][id] = [minutes on the timer, planned minutes if it was finished].
const UUID = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;
const isItem = (id) => UUID.test(id) || (process.env.OGGI_DEMO === "1" && /^a\d+$/.test(id));
let seen = {}; // the last sent, so a plan that only moved blocks around costs no Notion call
async function fromPlan(date, blocks) {
  const now = {};
  for (const [id, x] of Object.entries(blocks || {})) {
    if (!isItem(id)) continue;
    const t = Math.round((x[9] || 0) / 6e4), e = x[5] ? x[2] : 0;
    if (t >= 3 || e || (seen[date] || {})[id]) now[id] = [t >= 3 ? t : 0, e];
  }
  const sig = JSON.stringify(now); if (sig === "{}" || JSON.stringify(seen[date] || {}) === sig) return;
  return queued(async () => {
    const st = await load(true), part = month(st, date.slice(0, 7)), day = (part.data.work[date] = part.data.work[date] || {}); let moved = false;
    for (const [id, [t, e]] of Object.entries(now)) {
      const was = day[id] || [0, 0], next = [Math.max(was[0], t), e]; // time on the timer never shrinks; a block brought back is no longer finished
      if (next[0] === was[0] && next[1] === was[1]) continue; moved = true;
      if (next[0] || next[1]) day[id] = next; else delete day[id];
    }
    if (moved) await save(st, part);
    seen = { [date]: now };
  });
}

// ---------- which client an item is for ----------
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const GENERIC = new Set("hawaii honolulu island pacific aloha family group services solutions company consulting medical clinic health home homes care business account client".split(" "));
function matcher(clients) {
  const live = clients.filter((c) => c.status !== "Former"), terms = [], count = {};
  const bare = (s) => String(s || "").replace(/\([^)]*\)/g, " ").replace(/\b(llc|inc|corp|ltd|llp|dba|dr|mr|mrs|ms)\b\.?/gi, " ").replace(/[,\s]+/g, " ").trim();
  const singles = (c) => { const n = bare(c.name).split(" "), out = new Set(); if ((n[0] || "").length >= 5) out.add(n[0].toLowerCase()); for (const o of String(c.owner || "").split(/\s*(?:,|&|\band\b)\s*/i)) { const w = bare(o).split(" "), l = w[w.length - 1] || ""; if (w.length > 1 && l.length >= 4) out.add(l.toLowerCase()); } return [...out].filter((w) => !GENERIC.has(w)); };
  for (const c of live) for (const w of singles(c)) count[w] = (count[w] || 0) + 1;
  for (const c of live) {
    const own = new Set([bare(c.name), ...String(c.owner || "").split(/\s*(?:,|&|\band\b)\s*/i).map(bare).filter((o) => o.includes(" ")), ...singles(c).filter((w) => count[w] === 1)]);
    for (const w of own) if (w.length >= 4) terms.push([c.id, new RegExp(`(?<![\\p{L}\\p{N}])${esc(w)}(?![\\p{L}\\p{N}])`, "iu")]);
    if (c.short && c.short.length >= 2) terms.push([c.id, new RegExp(`(?<![\\p{L}\\p{N}])${esc(c.short)}(?![\\p{L}\\p{N}])`, c.short.length <= 3 ? "u" : "iu")]);
  }
  return (text) => Array.from(new Set(terms.filter(([, re]) => re.test(text)).map(([id]) => id)));
}
const isCpa = (it) => it.area === "CPA" || (!it.area && it.place === "Kahala");

// ---------- the page ----------
// getItem(id) reads one Oggi item. who[id]: the clients it counts for; [] is "not client work".
async function view(m, data, getItem) {
  const st = await load(), year = m.slice(0, 4), months = Object.keys(st.months).filter((k) => k.slice(0, 4) === year && k <= m).sort();
  const match = matcher(data.clients), titles = {}; let reads = 0;
  const changed = [];
  for (const k of months) {
    const d = st.months[k].data; let dirty = false;
    for (const day of Object.values(d.work)) for (const id of Object.keys(day)) {
      if (d.who[id] || titles[id] || reads >= 25) continue; reads++;
      const it = await getItem(id).catch(() => null); if (!it) continue;
      if (!isCpa(it)) { d.who[id] = []; dirty = true; continue; }
      const hit = match(`${it.title || ""} · ${it.person || ""}`), c = hit.length ? hit : match(it.sentence || "");
      if (c.length) { d.who[id] = c; dirty = true; } else titles[id] = it.title || "An item";
    }
    if (dirty) changed.push(k);
  }
  if (changed.length) queued(async () => { const now = await load(true); for (const k of changed) { const p = month(now, k), from = st.months[k].data.who; p.data.who = Object.assign({}, from, p.data.who); await save(now, p); } }).catch((e) => console.error("client hours", e.message));
  const rows = {}, loose = [], blank = () => ({ min: 0, est: 0, meet: 0 });
  const add = (c, k, min, kind) => { const r = (rows[c] = rows[c] || { month: blank(), year: blank(), list: [] }); for (const p of k === m ? ["month", "year"] : ["year"]) { r[p].min += min; if (kind) r[p][kind] += min; } return r; };
  for (const k of months) {
    const d = st.months[k].data;
    for (const [date, day] of Object.entries(d.work)) for (const [id, [t, e]] of Object.entries(day)) {
      const min = t || e; if (!min) continue; const who = d.who[id];
      if (!who) { if (titles[id]) loose.push({ month: k, id, d: date, min, title: titles[id] }); continue; }
      for (const c of who) { const share = min / who.length, r = add(c, k, share, t ? "" : "est"); if (k === m) r.list.push({ d: date, min: share, from: t ? "timer" : "plan", item: id }); }
    }
    for (const a of d.add) { const r = add(a.c, k, a.m, ""); if (k === m) r.list.push({ d: a.d, min: a.m, from: "added", id: a.id, note: a.t || "" }); }
  }
  for (const x of data.meetings) {
    const d = String(x.when || "").slice(0, 10); if (!x.client || !["Held", "Followed up"].includes(x.status) || d < START || d.slice(0, 4) !== year || d.slice(0, 7) > m) continue;
    const r = add(x.client, d.slice(0, 7), MEETING, "meet"); if (d.slice(0, 7) === m) r.list.push({ d, min: MEETING, from: "meeting", note: x.title });
  }
  for (const r of Object.values(rows)) r.list.sort((a, b) => b.d.localeCompare(a.d));
  return { month: m, since: months[0] || m, rate: st.fees.data.rate, fees: st.fees.data.clients, rows, loose: loose.sort((a, b) => b.d.localeCompare(a.d)).slice(0, 25) };
}

// ---------- changes ----------
const setFee = (id, f) => queued(async () => { const st = await load(true); if (f.monthly || f.yearly) st.fees.data.clients[id] = { m: f.monthly || 0, y: f.yearly || 0 }; else delete st.fees.data.clients[id]; await save(st, st.fees); });
const setRate = (rate) => queued(async () => { const st = await load(true); st.fees.data.rate = rate; await save(st, st.fees); });
const assign = (m, item, client) => queued(async () => { const st = await load(true); if (!st.months[m]) throw fail(404, "That time isn't there anymore."); st.months[m].data.who[item] = client ? [client] : []; await save(st, st.months[m]); });
const addTime = (f) => queued(async () => { const st = await load(true), p = month(st, f.date.slice(0, 7)); p.data.add.push({ id: crypto.randomBytes(4).toString("hex"), c: f.client, m: f.min, d: f.date, t: f.note || undefined }); await save(st, p); });
const dropTime = (m, id) => queued(async () => { const st = await load(true), p = st.months[m]; if (!p) return; p.data.add = p.data.add.filter((a) => a.id !== id); await save(st, p); });

module.exports = { fromPlan, view, setFee, setRate, assign, addTime, dropTime, matcher };
