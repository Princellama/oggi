// Oggi · /phone: the shared phone bill. Who is on which line, who pays Eric for it, what each of them owes, and reminders.
// Kept on the Notion page "Phone bill" (a child of the VisionBoard key page, which the oggi integration can read) as one
// {"phone":1,...} JSON code block. Names, numbers and amounts live only there, never in this (public) repo.
// A balance is never stored: it is worked out from the monthly amounts, the extra charges and the payments.
const crypto = require("crypto");
const vb = require("./visionboard");
const TITLE = "Phone bill";
const plain = (b) => ((b.code && b.code.rich_text) || []).map((t) => t.plain_text).join("");
const fail = (status, msg) => Object.assign(new Error(msg), { status });
const newId = () => crypto.randomBytes(4).toString("hex");
const r2 = (n) => Math.round(n * 100) / 100;
const EMPTY = () => ({ phone: 1, due: 4, me: "", how: "Venmo", people: [], lines: [], pays: [], extra: [], sent: [], bills: {} });
// Made-up people for the demo
const DEMO = () => Object.assign(EMPTY(), { me: "Sam",
  people: [{ id: "p1", name: "Ana", cell: "8085550111", email: "ana@example.com", since: "2026-08", rates: [{ from: "2026-08", amt: 80 }] }, { id: "p2", name: "Ben", cell: "", email: "", since: "2026-06", rates: [{ from: "2026-06", amt: 45 }] }, { id: "p3", name: "Cleo", cell: "", email: "cleo@example.com", since: "2026-06", rates: [] }],
  lines: [{ id: "l1", num: "8085550111", who: "Ana", payer: "p1", state: "on" }, { id: "l2", num: "0112", who: "Ana's son", payer: "p1", state: "on" }, { id: "l3", num: "0113", who: "Ben", payer: "p2", state: "on" }, { id: "l4", num: "0114", who: "Cleo", payer: "p3", state: "on" }, { id: "l5", num: "8085550100", who: "Me", payer: "me", state: "on" }, { id: "l6", num: "0199", who: "", payer: "", state: "check" }, { id: "l7", num: "0150", who: "Dot", payer: "", state: "off" }],
  pays: [{ id: "a1", p: "p1", amt: 320, d: "2026-11-03", how: "Venmo" }, { id: "a2", p: "p2", amt: 120, d: "2026-09-10", how: "Cash" }, { id: "a3", p: "p3", amt: 60, d: "2026-07-02", how: "Venmo" }] });
let chain = Promise.resolve(), cache = null; // { at, page, id, data }
const queued = (fn) => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };

async function kids(id) {
  const out = []; let cursor;
  do { const j = await vb.api("GET", `/blocks/${id}/children?page_size=100${cursor ? "&start_cursor=" + cursor : ""}`); out.push(...(j.results || [])); cursor = j.has_more ? j.next_cursor : null; } while (cursor);
  return out;
}
async function load(fresh) {
  if (!vb.useNotion()) return (cache = cache || { at: 0, page: null, id: null, data: process.env.OGGI_DEMO === "1" ? DEMO() : EMPTY() });
  if (!fresh && cache && Date.now() - cache.at < 15_000) return cache;
  const next = { at: Date.now(), page: null, id: null, data: EMPTY() };
  for (const b of await kids(await vb.keyPage())) if (b.type === "child_page" && b.child_page.title === TITLE) next.page = b.id;
  if (next.page) for (const b of await kids(next.page)) if (b.type === "code") {
    const txt = plain(b); let o; try { o = JSON.parse(txt); } catch { if (/"phone"\s*:\s*1/.test(txt)) throw fail(500, "The Phone bill page in Notion has a typo in its data, so nothing was changed."); continue; }
    if (o.phone) { next.id = b.id; next.data = Object.assign(EMPTY(), o); }
  }
  return (cache = next);
}
async function save(st) {
  if (!vb.useNotion()) return;
  const txt = JSON.stringify(st.data), rich_text = [];
  for (let i = 0; i < txt.length; i += 1900) rich_text.push({ type: "text", text: { content: txt.slice(i, i + 1900) } });
  if (rich_text.length > 100) throw fail(413, "The phone bill page is full. Ask Claude to archive the oldest year.");
  const code = { rich_text, language: "json" };
  if (!st.page) st.page = (await vb.api("POST", "/pages", { parent: { type: "page_id", page_id: await vb.keyPage() }, properties: { title: { title: [{ type: "text", text: { content: TITLE } }] } } })).id;
  if (st.id) await vb.api("PATCH", `/blocks/${st.id}`, { code });
  else st.id = (await vb.api("PATCH", `/blocks/${st.page}/children`, { children: [{ type: "code", code }] })).results[0].id;
  st.at = Date.now();
}
// Every change reads the page first. If the save fails the cache is dropped, so the page never shows what wasn't kept.
const change = (fn) => queued(async () => { const st = await load(true); const out = fn(st.data); try { await save(st); } catch (e) { cache = null; throw e; } return out; });

// ---------- what someone owes ----------
const nextM = (m) => { let [y, n] = m.split("-").map(Number); if (++n > 12) { n = 1; y++; } return `${y}-${String(n).padStart(2, "0")}`; };
const rateAt = (p, m) => { let amt = null; for (const r of (p.rates || []).slice().sort((a, b) => a.from.localeCompare(b.from))) if (r.from <= m) amt = r.amt; return amt; };
// Money in goes to the oldest charge first, so what is left open is always the latest months.
function owes(d, p, today) {
  const now = today.slice(0, 7), rows = [];
  if ((p.rates || []).length) for (let m = p.since, i = 0; m && m <= now && i < 240; m = nextM(m), i++) {
    if (p.until && m > p.until) break;
    const amt = rateAt(p, m); if (amt) rows.push({ m, due: `${m}-${String(d.due).padStart(2, "0")}`, amt, left: amt });
  }
  for (const x of d.extra) if (x.p === p.id && x.amt > 0) rows.push({ id: x.id, due: x.d, amt: x.amt, left: x.amt, note: x.note });
  rows.sort((a, b) => a.due.localeCompare(b.due));
  let credit = d.pays.concat(d.extra.filter((x) => x.amt < 0).map((x) => ({ p: x.p, amt: -x.amt }))).filter((x) => x.p === p.id).reduce((n, x) => n + x.amt, 0);
  const charged = rows.reduce((n, r) => n + r.amt, 0), balance = r2(charged - credit);
  for (const r of rows) { const t = Math.min(r.left, credit); r.left = r2(r.left - t); credit = r2(credit - t); }
  const sum = (f) => r2(rows.filter(f).reduce((n, r) => n + r.left, 0));
  return { set: !!(p.rates || []).length, monthly: rateAt(p, now), balance, past: sum((r) => r.due < today), soon: sum((r) => r.due >= today), rows };
}
function view(d, today) {
  return Object.assign({ today }, d, { people: d.people.map((p) => Object.assign({}, p, owes(d, p, today))) });
}

// ---------- changes ----------
const person = (d, id) => { const p = d.people.find((x) => x.id === id); if (!p) throw fail(404, "That person isn't on the list anymore."); return p; };
const savePerson = (id, f, now) => change((d) => {
  let p = id ? person(d, id) : null;
  if (!p) { p = { id: newId(), name: "", cell: "", email: "", since: now, rates: [] }; d.people.push(p); }
  for (const k of ["name", "cell", "email", "note", "since", "until", "direct"]) if (k in f) p[k] = f[k];
  if ("amt" in f) {
    if (f.amt == null) p.rates = [];
    else if (!p.rates.length || f.all) p.rates = [{ from: p.since, amt: f.amt }];
    else if (rateAt(p, now) !== f.amt) { p.rates = p.rates.filter((r) => r.from < now); p.rates.push({ from: now, amt: f.amt }); }
  }
  // Counting from an earlier month: the first amount covers it
  if (p.rates.length) { const first = p.rates.reduce((a, b) => (a.from < b.from ? a : b)); if (p.since < first.from) first.from = p.since; }
  return p.id;
});
const dropPerson = (id) => change((d) => { person(d, id); d.people = d.people.filter((p) => p.id !== id); for (const k of ["pays", "extra", "sent"]) d[k] = d[k].filter((x) => x.p !== id); for (const l of d.lines) if (l.payer === id) l.payer = ""; });
const addTo = (kind) => (f) => change((d) => { person(d, f.p); const x = Object.assign({ id: newId() }, f); d[kind].push(x); return x.id; });
const dropFrom = (kind) => (id) => change((d) => { d[kind] = d[kind].filter((x) => x.id !== id); });
const saveLine = (id, f) => change((d) => {
  if (f.payer && f.payer !== "me") person(d, f.payer);
  let l = d.lines.find((x) => x.id === id); if (id && !l) throw fail(404, "That line isn't on the list anymore.");
  if (!l) { l = { id: newId(), num: "", who: "", payer: "", state: "on" }; d.lines.push(l); }
  Object.assign(l, f); return l.id;
});
const setBill = (m, amt) => change((d) => { if (amt == null) delete d.bills[m]; else d.bills[m] = amt; });
const setup = (f) => change((d) => Object.assign(d, f) && null);

module.exports = { load, view, owes, savePerson, dropPerson, addPay: addTo("pays"), dropPay: dropFrom("pays"), addExtra: addTo("extra"), dropExtra: dropFrom("extra"), addSent: addTo("sent"), dropSent: dropFrom("sent"), saveLine, dropLine: dropFrom("lines"), setBill, setup };
