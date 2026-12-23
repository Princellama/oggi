// /networth — Eric's net worth: a lite balance sheet, a goal, and money in and out by month.
// Four Notion tables under "Coin (Oggi)": Net Worth Accounts (what he owns and owes, apart from cards),
// Money Flow (one row per month per income stream or spending category), Net Worth Snapshots (one row a
// month, for the trend line) and Net Worth Goal (one row: target, date, income goal, mentor view on/off).
// Credit cards and the year's card spending come live from Coin. No figures live in this repo.
const N = require("./notion");
const coin = require("./coin");
const { build } = require("./networth-build");
const { _call: call, _read: baseRead, _rich: rich, _queryAll: queryAll } = N;

const DS = {
  accounts: process.env.NOTION_NW_ACCOUNTS_DS || "43f8f469-b674-815e-9569-000b5525c176",
  flow: process.env.NOTION_NW_FLOW_DS || "43f8f469-b674-8189-bf90-000b1396dfbd",
  snaps: process.env.NOTION_NW_SNAPS_DS || "43f8f469-b674-81b5-8660-000bc6733b8b",
  goal: process.env.NOTION_NW_GOAL_DS || "43f8f469-b674-819b-936f-000b4bb1b39c",
};
const read = (p) => (p && p.type === "checkbox" ? !!p.checkbox : baseRead(p));
const num = (v) => (v == null || v === "" ? null : Number(v));
const month = (d) => (d ? String(d).slice(0, 7) : "");
const thisMonth = () => new Date(Date.now() - 10 * 3600_000).toISOString().slice(0, 7); // Honolulu

const toAcct = (pg) => { const p = pg.properties; return { id: pg.id, name: read(p["Name"]) || "", kind: read(p["Kind"]) || "Own", type: read(p["Type"]) || "Other", value: num(read(p["Value"])) || 0, asOf: read(p["As of"]), note: read(p["Note"]) || "", order: num(read(p["Order"])) }; };
const toFlow = (pg) => { const p = pg.properties; return { id: pg.id, month: month(read(p["Month"])), kind: read(p["Kind"]) || "In", line: read(p["Line"]) || read(p["Name"]) || "", amount: num(read(p["Amount"])) || 0, source: read(p["Source"]) || "" }; };
const toSnap = (pg) => { const p = pg.properties; return { id: pg.id, month: month(read(p["Month"])), own: num(read(p["Own"])), owe: num(read(p["Owe"])), net: num(read(p["Net worth"])) }; };
const toGoal = (pg) => { const p = pg.properties; return { id: pg.id, target: num(read(p["Target"])), by: read(p["By"]), incomeGoal: num(read(p["Income goal"])), mentor: !!read(p["Mentor view"]) }; };

let cache = null; // { at, raw }
async function raw(fresh) {
  if (!fresh && cache && Date.now() - cache.at < 60_000) return cache.raw;
  const [a, f, s, g, c] = await Promise.all([
    queryAll(DS.accounts, {}), queryAll(DS.flow, {}), queryAll(DS.snaps, { sorts: [{ property: "Month", direction: "ascending" }] }), queryAll(DS.goal, {}), coin.getAll(),
  ]);
  const r = { accounts: a.map(toAcct), flow: f.map(toFlow), snapshots: s.map(toSnap), goal: g.length ? toGoal(g[0]) : { id: null, target: null, by: null, incomeGoal: null, mentor: false }, cards: c.cards, spending: c.spending };
  cache = { at: Date.now(), raw: r };
  return r;
}

async function mine() { return build(await raw(), false); }
async function mentor() { const r = await raw(); return r.goal.mentor ? build(r, true) : { on: false }; }
async function settings() { const r = await raw(true); return { accounts: r.accounts, flow: r.flow, goal: r.goal }; }

// Writes the current month's snapshot so the trend line has a point for it.
async function snapshot() {
  const r = await raw(true);
  const v = build(r, false);
  const m = thisMonth();
  const props = { Name: { title: rich(m) }, Month: { date: { start: m + "-01" } }, Own: { number: v.ownTotal }, Owe: { number: v.oweTotal }, "Net worth": { number: v.net } };
  const cur = r.snapshots.find((x) => x.month === m);
  if (cur) await call("PATCH", `/pages/${cur.id}`, { properties: props });
  else await call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: DS.snaps }, properties: props });
  cache = null;
}

function acctProps(f) {
  const p = {};
  if ("name" in f) p["Name"] = { title: rich(f.name) };
  if ("kind" in f) p["Kind"] = { select: { name: f.kind } };
  if ("type" in f) p["Type"] = { select: { name: f.type } };
  if ("value" in f) p["Value"] = { number: f.value };
  if ("note" in f) p["Note"] = { rich_text: rich(f.note) };
  if ("order" in f) p["Order"] = { number: f.order };
  p["As of"] = { date: { start: new Date(Date.now() - 10 * 3600_000).toISOString().slice(0, 10) } };
  return p;
}
async function saveAccount(id, f) {
  if (id === "new") await call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: DS.accounts }, properties: acctProps(f) });
  else await call("PATCH", `/pages/${id}`, { properties: acctProps(f) });
  await snapshot();
}
async function deleteAccount(id) { await call("PATCH", `/pages/${id}`, { in_trash: true }); await snapshot(); }

async function saveFlow(id, f) {
  const props = { Name: { title: rich(`${f.month} · ${f.line}`) }, Month: { date: { start: f.month + "-01" } }, Kind: { select: { name: f.kind } }, Line: { rich_text: rich(f.line) }, Amount: { number: f.amount }, Source: { rich_text: rich(f.source || "Entered in Oggi") } };
  if (id === "new") await call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: DS.flow }, properties: props });
  else await call("PATCH", `/pages/${id}`, { properties: props });
  cache = null;
}
async function deleteFlow(id) { await call("PATCH", `/pages/${id}`, { in_trash: true }); cache = null; }

async function saveGoal(f) {
  const r = await raw(true);
  const p = {};
  if ("target" in f) p["Target"] = { number: f.target };
  if ("by" in f) p["By"] = f.by ? { date: { start: f.by } } : { date: null };
  if ("incomeGoal" in f) p["Income goal"] = { number: f.incomeGoal };
  if ("mentor" in f) p["Mentor view"] = { checkbox: !!f.mentor };
  if (r.goal.id) await call("PATCH", `/pages/${r.goal.id}`, { properties: p });
  else await call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: DS.goal }, properties: Object.assign({ Name: { title: rich("Goal") } }, p) });
  cache = null;
}

module.exports = { mine, mentor, settings, saveAccount, deleteAccount, saveFlow, deleteFlow, saveGoal };
