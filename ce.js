// /ce — continuing education and license renewals for Eric, Virgilio (Dad) and Eden (Mom).
// One Notion row per requirement in CE Tracker (under Medicare Marketing). Claude fills the rules and dates; Eric
// updates hours done, status and notes here. Nothing secret lives in the table: logins stay in Carrier Portals.
const N = require("./notion");
const { _call: call, _read: read, _rich: rich, _queryAll: queryAll } = N;

const DS = process.env.NOTION_CE_DS || "42d8f469-b674-81b3-89b1-000b4e1e9fbb";
const WHO = ["Eric", "Virgilio", "Eden"];
const STATUS = ["Check", "On track", "Behind", "Done", "Not needed"];

function toRow(pg) {
  const p = pg.properties;
  return {
    id: pg.id, notion: pg.url, edited: pg.last_edited_time,
    name: read(p["Name"]) || "", who: read(p["Who"]) || "", kind: read(p["Kind"]) || "",
    license: read(p["License #"]) || "", period: read(p["Period"]) || "", due: read(p["Due"]),
    req: read(p["Hours required"]), done: read(p["Hours done"]),
    ethReq: read(p["Ethics required"]), ethDone: read(p["Ethics done"]),
    status: read(p["Status"]) || "Check", rule: read(p["Rule"]) || "", link: read(p["Check at"]) || "",
    notes: read(p["Notes"]) || "", checked: read(p["Last checked"]), order: read(p["Order"]) || 0,
  };
}

async function list() {
  const rows = (await queryAll(DS, {})).map(toRow);
  rows.sort((a, b) => WHO.indexOf(a.who) - WHO.indexOf(b.who) || a.order - b.order);
  return { rows, who: WHO, statuses: STATUS, at: new Date().toISOString() };
}

const num = (v) => (v === "" || v == null ? null : Number.isFinite(Number(v)) ? Number(v) : undefined);

// Only the fields Eric edits from the page.
async function update(id, f) {
  const props = {};
  if ("done" in f) { const n = num(f.done); if (n === undefined) throw Object.assign(new Error("hours"), { status: 400 }); props["Hours done"] = { number: n }; }
  if ("ethDone" in f) { const n = num(f.ethDone); if (n === undefined) throw Object.assign(new Error("ethics"), { status: 400 }); props["Ethics done"] = { number: n }; }
  if ("status" in f) { if (!STATUS.includes(f.status)) throw Object.assign(new Error("status"), { status: 400 }); props["Status"] = { select: { name: f.status } }; }
  if ("notes" in f) props["Notes"] = { rich_text: rich(String(f.notes).slice(0, 4000)) };
  if (f.checked) props["Last checked"] = { date: { start: String(f.checked).slice(0, 10) } };
  if (!Object.keys(props).length) throw Object.assign(new Error("nothing to change"), { status: 400 });
  return toRow(await call("PATCH", `/pages/${id}`, { properties: props }));
}

module.exports = { list, update };
