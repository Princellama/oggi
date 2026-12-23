// In-memory stand-in for networth.js (OGGI_DEMO=1). Sample figures only.
const coin = require("./coin-demo");
const { build } = require("./networth-build");
let n = 0;
const ym = (k) => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + k); return d.toISOString().slice(0, 7); };
const state = {
  accounts: [
    { id: "a1", name: "Checking and savings", kind: "Own", type: "Cash", value: 40000, note: "", order: 1 },
    { id: "a2", name: "Brokerage", kind: "Own", type: "Investments", value: 60000, note: "", order: 2 },
    { id: "a3", name: "IRA", kind: "Own", type: "Retirement", value: 150000, note: "", order: 3 },
    { id: "a4", name: "Car loan", kind: "Owe", type: "Loan", value: 12000, note: "", order: 1 },
  ],
  flow: [],
  snapshots: [-6, -5, -4, -3, -2, -1].map((k, i) => ({ id: "s" + i, month: ym(k), net: 220000 + i * 3500 })),
  goal: { id: "g", target: 400000, by: `${new Date().getUTCFullYear() + 2}-12-31`, incomeGoal: 200000, mentor: true },
};
for (let k = -10; k <= 0; k++) for (const [line, a] of [["Retainers", 6000], ["Commissions", 5000]]) state.flow.push({ id: "f" + ++n, month: ym(k), kind: "In", line, amount: a + (k % 3) * 400, source: "demo" });
for (let k = -10; k <= 0; k++) state.flow.push({ id: "f" + ++n, month: ym(k), kind: "Out", line: "Dining", amount: 500 + (k % 4) * 60, source: "demo" });

async function raw() { const c = await coin.getAll(); return JSON.parse(JSON.stringify(Object.assign({}, state, { cards: c.cards, spending: c.spending }))); }
async function mine() { return build(await raw(), false); }
async function mentor() { const r = await raw(); return r.goal.mentor ? build(r, true) : { on: false }; }
async function settings() { return JSON.parse(JSON.stringify({ accounts: state.accounts, flow: state.flow, goal: state.goal })); }
async function saveAccount(id, f) { if (id === "new") state.accounts.push(Object.assign({ id: "a" + ++n, kind: "Own", type: "Other", value: 0, note: "" }, f)); else Object.assign(state.accounts.find((a) => a.id === id), f); }
async function deleteAccount(id) { state.accounts = state.accounts.filter((a) => a.id !== id); }
async function saveFlow(id, f) { if (id === "new") state.flow.push(Object.assign({ id: "f" + ++n }, f)); else Object.assign(state.flow.find((x) => x.id === id), f); }
async function deleteFlow(id) { state.flow = state.flow.filter((x) => x.id !== id); }
async function saveGoal(f) { Object.assign(state.goal, f); }
module.exports = { mine, mentor, settings, saveAccount, deleteAccount, saveFlow, deleteFlow, saveGoal };
