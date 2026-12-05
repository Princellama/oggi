// Demo data for /ce (OGGI_DEMO=1). Kept in memory; nothing reaches Notion.
const WHO = ["Eric", "Virgilio", "Eden"];
const STATUS = ["Check", "On track", "Behind", "Done", "Not needed"];
const rows = [
  { id: "d1", who: "Eric", kind: "Insurance", name: "Hawaii insurance producer CE + license renewal", license: "00000000", period: "2-year term ending 1/31/2027", due: "2026-12-15", req: 24, done: 12, ethReq: 3, ethDone: 3, status: "On track", rule: "24 CE hours every 2 years, 3 ethics or law.", link: "https://pdb.nipr.com", notes: "", order: 1 },
  { id: "d2", who: "Eric", kind: "CPA", name: "Hawaii CPA permit CPE", license: "", period: "1/1/2026 - 12/31/2027", due: "2027-12-31", req: 80, done: 24, ethReq: 4, ethDone: 0, status: "On track", rule: "80 hours per 2 years, 4 ethics, 20 a year.", link: "", notes: "", order: 2 },
  { id: "d3", who: "Virgilio", kind: "FINRA", name: "FINRA Regulatory Element CE (FinPro)", license: "", period: "2026", due: "2026-12-31", req: null, done: null, ethReq: null, ethDone: null, status: "Check", rule: "Annual, by Dec 31.", link: "", notes: "", order: 5 },
  { id: "d4", who: "Eden", kind: "Real estate", name: "Hawaii real estate salesperson CE + renewal", license: "RS-00000", period: "2025-2026", due: "2026-12-31", req: 20, done: 19, ethReq: null, ethDone: null, status: "Behind", rule: "20 hours (6 core + 14 elective).", link: "", notes: "", order: 9 },
];
async function list() { return { rows, who: WHO, statuses: STATUS, at: new Date().toISOString() }; }
async function update(id, f) {
  const r = rows.find((x) => x.id === id);
  if (!r) throw Object.assign(new Error("not found"), { status: 404 });
  if ("done" in f) r.done = f.done === "" ? null : Number(f.done);
  if ("ethDone" in f) r.ethDone = f.ethDone === "" ? null : Number(f.ethDone);
  if ("status" in f) r.status = f.status;
  if ("notes" in f) r.notes = String(f.notes);
  if (f.checked) r.checked = f.checked;
  return r;
}
module.exports = { list, update };
