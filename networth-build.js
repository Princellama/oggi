// Turns the Net Worth tables and Coin into what the page draws. mentor=true is the view-only copy for the
// mentor link: accounts grouped by type, cards as one "Credit cards" line, no names, notes, limits or links.
const ym = (d) => d.toISOString().slice(0, 7);
const honolulu = () => new Date(Date.now() - 10 * 3600_000);
const sum = (a, f) => a.reduce((t, x) => t + (f ? f(x) : x), 0);
const round = (v) => Math.round(v * 100) / 100;
const MON = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const usdK = (v) => { const a = Math.abs(v); return (v < 0 ? "−$" : "$") + (a >= 1e6 ? (a / 1e6).toFixed(2).replace(/\.?0+$/, "") + "M" : a >= 1000 ? Math.round(a / 1000) + "K" : Math.round(a)); };
const usd = (v) => (v < 0 ? "−$" : "$") + Math.round(Math.abs(v)).toLocaleString("en-US");
const monthsBetween = (a, b) => (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());

function group(list) {
  const m = new Map();
  for (const x of list) m.set(x.type, (m.get(x.type) || 0) + x.value);
  return Array.from(m, ([type, value]) => ({ label: type, sub: "", type, value: round(value) })).sort((a, b) => b.value - a.value);
}

function build(r, mentor) {
  const now = honolulu(), Y = now.getUTCFullYear(), thisM = ym(now);
  const accts = (r.accounts || []).filter((a) => a.name || a.value);
  const ownA = accts.filter((a) => a.kind !== "Owe").sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || b.value - a.value);
  const oweA = accts.filter((a) => a.kind === "Owe").sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || b.value - a.value);
  const cards = (r.cards || []).filter((c) => (c.balance || 0) > 0);
  const cardTotal = round(sum(cards, (c) => c.balance));
  const cardsAsOf = (r.cards || []).map((c) => c.asOf).filter(Boolean).sort().pop() || null;

  let own, owe;
  if (mentor) {
    own = group(ownA);
    owe = (cardTotal ? [{ label: "Credit cards", sub: "", type: "Credit cards", value: cardTotal }] : []).concat(group(oweA));
  } else {
    own = ownA.map((a) => ({ id: a.id, label: a.name, sub: a.type, type: a.type, value: a.value }));
    owe = cards.map((c) => ({ label: c.name, sub: c.limit ? `${Math.round((c.balance / c.limit) * 100)}% of limit` : "", type: "Credit cards", value: c.balance, coin: true }))
      .concat(oweA.map((a) => ({ id: a.id, label: a.name, sub: a.type, type: a.type, value: a.value })));
  }
  const ownTotal = round(sum(own, (x) => x.value)), oweTotal = round(sum(owe, (x) => x.value)), net = round(ownTotal - oweTotal);

  // trend: monthly snapshots, with this month as it stands now
  const history = (r.snapshots || []).filter((s) => s.month && s.net != null && s.month !== thisM).map((s) => ({ month: s.month, net: s.net }));
  if (accts.length) history.push({ month: thisM, net });
  const startOfYear = history.find((h) => h.month.startsWith(String(Y)));

  // money in and out, month by month (last 12 months)
  const flow = r.flow || [];
  const months = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(Y, now.getUTCMonth() - i, 1)), m = ym(d);
    const rows = flow.filter((f) => f.month === m);
    const ins = rows.filter((f) => f.kind === "In"), outs = rows.filter((f) => f.kind === "Out");
    months.push({ month: m, label: MON[d.getUTCMonth()], in: ins.length ? round(sum(ins, (f) => f.amount)) : null, out: outs.length ? round(sum(outs, (f) => f.amount)) : null });
  }
  const byLine = (rows) => { const m = new Map(); for (const f of rows) m.set(f.line, (m.get(f.line) || 0) + f.amount); return Array.from(m, ([name, amount]) => ({ name, amount: round(amount) })).filter((x) => x.amount > 0).sort((a, b) => b.amount - a.amount); };
  const yearFlow = flow.filter((f) => f.month.startsWith(String(Y)));
  const inLines = byLine(yearFlow.filter((f) => f.kind === "In"));
  const coinYear = (r.spending || []).filter((s) => s.amount > 0 && String(s.period || "").includes(String(Y)));
  let outLines, outThrough = null, outSource;
  if (coinYear.length) {
    outLines = coinYear.map((s) => ({ name: s.name, amount: round(s.amount) })).sort((a, b) => b.amount - a.amount);
    outThrough = coinYear.map((s) => s.through).filter(Boolean).sort().pop() || null;
    outSource = "cards";
  } else { outLines = byLine(yearFlow.filter((f) => f.kind === "Out")); outSource = "flow"; }
  const inTotal = round(sum(inLines, (x) => x.amount)), outTotal = round(sum(outLines, (x) => x.amount));
  const interest = (outLines.find((x) => /interest/i.test(x.name)) || {}).amount || null;

  // the path
  const g = r.goal || {};
  const levers = [];
  if (g.target && g.by) {
    const by = new Date(g.by + "T00:00:00Z"), left = Math.max(1, monthsBetween(now, by)), gap = g.target - net, when = `${MON[by.getUTCMonth()]} ${by.getUTCFullYear()}`;
    levers.push(gap > 0
      ? { title: "Close the gap", value: `${usd(gap / left)} a month`, text: `Net worth grows by this much each month to reach ${usdK(g.target)} by ${when}.` }
      : { title: "Target reached", value: usdK(g.target), text: `Net worth is past the ${when} target. Time to set the next one.` });
  } else if (!mentor) levers.push({ title: "Set a target", value: "—", text: "Add a target and a date under Edit, and the page works out the monthly pace." });
  if (g.incomeGoal) {
    const inMonths = new Set(yearFlow.filter((f) => f.kind === "In").map((f) => f.month)).size;
    if (inMonths) {
      const pace = (inTotal / inMonths) * 12;
      levers.push({ title: `Grow income to ${usdK(g.incomeGoal)}`, value: pace < g.incomeGoal ? `+${usdK(g.incomeGoal - pace)} a year` : "On pace", text: `${Y} money in is on pace for ${usdK(pace)} a year.` });
    } else levers.push({ title: `Grow income to ${usdK(g.incomeGoal)}`, value: usdK(g.incomeGoal), text: mentor ? "Money in by month isn't logged yet." : "Log money in by month under Edit to measure the pace." });
  }
  if (interest) levers.push({ title: "Stop card interest", value: `+${usd(interest)} a year`, text: "Card interest and fees this year. Paying every card in full each month adds it back." });
  const top = outLines.find((x) => !/interest/i.test(x.name));
  if (top) {
    const thru = outThrough ? new Date(outThrough + "T00:00:00Z") : now;
    const elapsed = Math.max(1, thru.getUTCMonth() + thru.getUTCDate() / 31);
    levers.push({ title: `Cap ${top.name.toLowerCase()}`, value: `${usd(top.amount / elapsed)} a month`, text: `${top.name} is the biggest ${outSource === "cards" ? "card " : ""}spending category in ${Y}. A monthly cap here shows up fastest.` });
  }

  const out = { on: true, mentor: !!mentor, year: Y, own, owe, ownTotal, oweTotal, net, startOfYear: startOfYear ? startOfYear.net : null, history,
    goal: { target: g.target || null, by: g.by || null, incomeGoal: g.incomeGoal || null }, months, inLines, outLines, inTotal, outTotal, outThrough, outSource, levers, hasAccounts: accts.length > 0 };
  if (!mentor) {
    out.cardsAsOf = cardsAsOf;
    out.mentorOn = !!g.mentor;
    const notes = [];
    const hi = cards.filter((c) => c.limit && c.balance / c.limit > 0.3);
    for (const c of hi) notes.push({ level: "warn", text: `${c.name} carries ${usd(c.balance)}, ${Math.round((c.balance / c.limit) * 100)}% of its limit. Clearing it ends most of the interest.` });
    if (interest) notes.push({ level: "watch", text: `Card interest and fees came to ${usd(interest)} in ${Y}. Every dollar of that comes straight off net worth.` });
    if (outLines.length > 1 && outTotal) { const two = outLines.slice(0, 2); const share = Math.round((sum(two, (x) => x.amount) / outTotal) * 100); notes.push({ level: "ok", text: `${two[0].name} and ${two[1].name.toLowerCase()} are ${share}% of ${outSource === "cards" ? "card " : ""}spending this year.` }); }
    if (!accts.length) notes.unshift({ level: "watch", text: "Add what you own (cash, investments, retirement, your practice) under Edit, and the net worth line starts drawing." });
    out.notes = notes;
  }
  return out;
}

module.exports = { build };
