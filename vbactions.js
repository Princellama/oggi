// Oggi · the VisionBoard Actions log: "Eric did “…”! Moving toward his goal of …"
// An action comes from a habit ticked on /VisionBoard/habits, an Oggi item marked done whose title matches a
// goal's words, or a win Eric logs by hand. Each carries emoji reactions and comments, from Eric or a mentor.
// Stored in Notion on the child page "VisionBoard actions" of the VisionBoard key page: one JSON code block a
// month ({"actions":1,"month":"2027-01","list":[...]}). Without Notion (local runs) they are kept in memory.
// The words that tie an Oggi item to a goal live in the encrypted bundle ("actions.KEYWORDS"), not here.
const crypto = require("crypto");
const vb = require("./visionboard");

const EMOJI = ["👏", "🔥", "💪", "🎉", "❤️", "🙌"];
const fail = (status, msg) => Object.assign(new Error(msg), { status });
const plain = (b) => ((b.code && b.code.rich_text) || []).map((t) => t.plain_text).join("");
const chunks = (txt) => { const rt = []; for (let i = 0; i < txt.length; i += 1900) rt.push({ type: "text", text: { content: txt.slice(i, i + 1900) } }); return rt; };
const PAGE_TITLE = "VisionBoard actions";

let chain = Promise.resolve();
const queued = (fn) => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };

let mem = null; // { months: { "2027-01": [] } } when Notion isn't there
let cache = null; // { at, page, months: { m: { blockId, list } } }

async function children(id) {
  const out = []; let cursor;
  do {
    const j = await vb.api("GET", `/blocks/${id}/children?page_size=100${cursor ? "&start_cursor=" + cursor : ""}`);
    out.push(...(j.results || [])); cursor = j.has_more ? j.next_cursor : null;
  } while (cursor);
  return out;
}

async function load(fresh) {
  if (!vb.useNotion()) { mem = mem || { at: 0, page: null, months: {}, checkins: {}, guide: null }; return mem; }
  if (!fresh && cache && Date.now() - cache.at < 30_000) return cache;
  const next = { at: Date.now(), page: null, months: {}, checkins: {}, guide: null };
  for (const b of await children(await vb.keyPage())) if (b.type === "child_page" && b.child_page.title === PAGE_TITLE) next.page = b.id;
  if (next.page) for (const b of await children(next.page)) {
    if (b.type !== "code") continue;
    try { const o = JSON.parse(plain(b)); if (o.actions && o.month) next.months[o.month] = { blockId: b.id, list: o.list || [] }; else if (o.checkin && o.quarter) next.checkins[o.quarter] = { at: o.at, answers: o.answers || {} }; else if (o.guide) next.guide = { blockId: b.id, text: plain(b) }; } catch { /* not ours */ }
  }
  return (cache = next);
}

async function saveMonth(st, month) {
  const m = st.months[month];
  if (!vb.useNotion()) return;
  const txt = JSON.stringify({ actions: 1, month, list: m.list });
  if (txt.length > 180_000) throw fail(413, "This month's log is full.");
  const code = { rich_text: chunks(txt), language: "json" };
  if (!st.page) st.page = (await vb.api("POST", "/pages", { parent: { type: "page_id", page_id: await vb.keyPage() }, properties: { title: { title: [{ type: "text", text: { content: PAGE_TITLE } }] } } })).id;
  if (m.blockId) await vb.api("PATCH", `/blocks/${m.blockId}`, { code });
  else m.blockId = (await vb.api("PATCH", `/blocks/${st.page}/children`, { children: [{ type: "code", code }] })).results[0].id;
  st.at = Date.now();
}

const all = (st) => Object.values(st.months).flatMap((m) => m.list);
function find(st, id) { for (const [month, m] of Object.entries(st.months)) { const i = m.list.findIndex((a) => a.id === id); if (i >= 0) return { month, m, i, a: m.list[i] }; } return null; }
function put(st, a) {
  const month = a.at.slice(0, 7);
  st.months[month] = st.months[month] || { blockId: null, list: [] };
  st.months[month].list.push(a);
  return month;
}

// ---------- adding ----------
const newId = () => crypto.randomBytes(8).toString("hex");

// A habit ticked (or unticked) on a given day.
const habit = (habitId, date, done) => queued(async () => {
  const d = await vb.getData();
  const h = (d["habits.HABITS"] || []).find((x) => x.id === habitId);
  if (!h) throw fail(404, "That habit isn't on the board.");
  const id = `h-${habitId}-${date}`;
  const st = await load(true);
  const hit = find(st, id);
  if (!done) { if (hit) { hit.m.list.splice(hit.i, 1); await saveMonth(st, hit.month); } return; }
  if (hit) return;
  const today = new Date().toISOString().slice(0, 10);
  const at = date === today ? new Date().toISOString() : `${date}T20:00:00.000Z`;
  const month = put(st, { id, at, src: "habit", did: h.name, goals: h.goals.filter((g) => g !== "volare"), mentor: true, reactions: {}, comments: [] });
  await saveMonth(st, month);
});

// A win typed in by Eric.
const win = (f) => queued(async () => {
  const st = await load(true);
  const a = { id: newId(), at: new Date().toISOString(), src: "win", did: f.did, goals: f.goal ? [f.goal] : [], mentor: true, reactions: {}, comments: [] };
  if (typeof f.n === "number" && isFinite(f.n)) a.n = f.n;
  await saveMonth(st, put(st, a));
  return a.id;
});

// An Oggi item marked done: logged only when its title carries a goal's words. Work items can name clients,
// so these start hidden from mentors; Eric can show any one of them.
function matchGoals(title, d) {
  const kw = d["actions.KEYWORDS"] || {};
  const t = " " + String(title || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ") + " ";
  const live = new Set((d["main.GOALS"] || []).map((g) => g.id));
  return Object.entries(kw).filter(([g, words]) => live.has(g) && words.some((w) => t.includes(" " + w.toLowerCase() + " "))).map(([g]) => g);
}
// Money coming in counts even when no goal's words match: invoices, commissions, finished projects, new clients.
// It goes to the income goal once the board has one; an enrollment goes to the Medicare clients goal. Bills Eric
// pays are not income.
const INCOME = /\binvoices?\b|commission|retainer|payment received|got paid|deposit received|\bproject\b|new client|proposal (signed|accepted)|\benroll/i;
const PAYS = /\bpay\b(?!ment)|\bbill from\b/i; // Eric owes it
function incomeGoals(title, d) {
  if (!INCOME.test(title || "") || PAYS.test(title)) return null;
  const goals = d["main.GOALS"] || [], by = (re) => goals.filter((g) => re.test(`${g.title} ${g.metric || ""}`)).slice(0, 1).map((g) => g.id);
  const en = /\benroll/i.test(title) ? by(/medicare client/i) : [];
  return en.length ? en : by(/\bincome\b|\brevenue\b|\bearn/i);
}
// Billed is what counts, not paid: an invoice marked Sent (or Paid) counts from that moment, and anything else when
// it is finished. The amount goes in `inc`, which progress() adds up for the income goal.
const isIncomeGoal = (g) => /\bincome\b|\brevenue\b|\bearn/i.test(`${g.title} ${g.metric || ""}`);
const RECEIVED = /payment received|got paid|deposit received/i; // already counted when it was billed
const billed = (item) => item.invoice === "Sent" || item.invoice === "Paid";
const fromOggi = (item, closed) => queued(async () => {
  closed = closed || billed(item);
  const id = `o-${String(item.id).replace(/-/g, "")}`;
  const st = await load(true);
  const hit = find(st, id);
  if (!closed) { if (hit) { hit.m.list.splice(hit.i, 1); await saveMonth(st, hit.month); } return; }
  const amount = Number(item.amount) > 0 ? Math.round(Number(item.amount) * 100) / 100 : 0;
  if (hit) { // the amount was filled in or corrected after it was logged
    if (hit.a.src !== "income" || RECEIVED.test(item.title || "") || (hit.a.inc || 0) === amount) return;
    hit.a.did = String(item.title).slice(0, 180) + (amount ? ` · $${amount.toLocaleString("en-US")}` : "");
    if (amount) hit.a.inc = amount; else delete hit.a.inc;
    await saveMonth(st, hit.month); return;
  }
  const d = await vb.getData(); let money = incomeGoals(item.title, d) || (item.invoice === "Sent" && !PAYS.test(item.title || "") ? [] : null);
  const total = (d["main.GOALS"] || []).find(isIncomeGoal);
  if (money && total && amount && !money.includes(total.id)) money = money.concat(total.id); // an enrollment with a commission counts for both
  let goals = matchGoals(item.title, d);
  if (!goals.length && !money) return;
  if (money) goals = Array.from(new Set(goals.concat(money)));
  const amt = money && amount ? ` · $${amount.toLocaleString("en-US")}` : "";
  await saveMonth(st, put(st, { id, at: new Date().toISOString(), src: money ? "income" : "oggi", did: String(item.title).slice(0, 180) + amt, goals, ...(money && amount && !RECEIVED.test(item.title || "") ? { inc: amount } : {}), mentor: false, reactions: {}, comments: [] }));
});

// ---------- changing ----------
const edit = (id, fn) => queued(async () => {
  const st = await load(true);
  const hit = find(st, id);
  if (!hit) throw fail(404, "That action isn't in the log anymore.");
  const r = fn(hit.a, hit);
  if (r === "delete") hit.m.list.splice(hit.i, 1);
  await saveMonth(st, hit.month);
});
const setMentor = (id, on) => edit(id, (a) => { a.mentor = !!on; });
const remove = (id) => edit(id, () => "delete");
function react(id, emoji, who, allow) {
  if (!EMOJI.includes(emoji)) throw fail(400, "emoji");
  return edit(id, (a) => {
    if (allow && !allow(a)) throw fail(404, "That action isn't shared.");
    a.reactions = a.reactions || {};
    const list = a.reactions[emoji] || [];
    const i = list.findIndex((n) => n.toLowerCase() === who.toLowerCase());
    if (i >= 0) list.splice(i, 1); else list.push(who);
    if (list.length) a.reactions[emoji] = list.slice(0, 50); else delete a.reactions[emoji];
  });
}
function comment(id, c, allow) {
  return edit(id, (a) => {
    if (allow && !allow(a)) throw fail(404, "That action isn't shared.");
    a.comments = a.comments || [];
    if (a.comments.length >= 50) throw fail(429, "This action has a lot of comments already.");
    a.comments.push({ id: newId(), at: new Date().toISOString(), by: c.by, name: c.name, text: c.text });
  });
}
const uncomment = (id, cid) => edit(id, (a) => { a.comments = (a.comments || []).filter((c) => c.id !== cid); });

// ---------- reading ----------
function line(a, titles, x) {
  const t = (s) => (x ? x(s) : s);
  const gs = (a.goals || []).includes("all") ? "all" : (a.goals || []).map((g) => titles[g]).filter(Boolean).map(t);
  return { id: a.id, at: a.at, src: a.src, did: t(a.did), toward: gs === "all" ? "all" : gs, mentor: a.mentor !== false };
}
// Claude writes goals into the log by id or by name ("pull-ups"). A name counts only when it fits one goal;
// anything else is dropped, so a mentor never sees an action that can't be tied to a shared goal.
const wordsOf = (t) => String(t || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
function goalId(ref, goals) {
  if (ref === "all" || goals.some((g) => g.id === ref)) return ref;
  const w = wordsOf(ref); if (!w.length) return null;
  const exact = goals.filter((g) => wordsOf(g.title).join(" ") === w.join(" "));
  const hits = exact.length ? exact : goals.filter((g) => { const t = new Set(wordsOf(g.title)); return w.every((x) => t.has(x)); });
  return hits.length === 1 ? hits[0].id : null;
}
function entries(st, d) {
  const goals = d["main.GOALS"] || [];
  return all(st).filter((a) => a && a.id && a.at).map((a) => {
    const ids = (a.goals || []).map((g) => goalId(g, goals)).filter(Boolean);
    return Object.assign({}, a, { goals: ids, lost: (a.goals || []).length > 0 && !ids.length });
  });
}
const sorted = (list) => list.slice().sort((p, q) => q.at.localeCompare(p.at));

async function mine() {
  const d = await vb.getData();
  const titles = Object.fromEntries((d["main.GOALS"] || []).map((g) => [g.id, g.title]));
  const st = await load();
  return {
    emoji: EMOJI,
    goals: (d["main.GOALS"] || []).map((g) => ({ id: g.id, title: g.title })),
    actions: sorted(entries(st, d)).slice(0, 300).map((a) => Object.assign(line(a, titles), {
      reactions: Object.entries(a.reactions || {}).map(([e, names]) => ({ e, n: names.length, names, mine: names.some((n) => n.toLowerCase() === "eric") })),
      comments: (a.comments || []).map((c) => ({ id: c.id, at: c.at, mine: c.by === "eric", name: c.name, text: c.text })),
    })),
  };
}

// What a mentor sees: only actions Eric shows, tied to goals he shares (or to every goal), passed through
// the same hider as the rest of the shared board.
async function forMentor(shown, x, guest) {
  const d = await vb.getData();
  const titles = Object.fromEntries((d["main.GOALS"] || []).filter((g) => shown.has(g.id)).map((g) => [g.id, g.title]));
  const st = await load();
  const ok = (a) => a.mentor !== false && ((a.goals || []).includes("all") || (a.src === "win" && !a.lost && !a.goals.length) || (a.goals || []).some((g) => shown.has(g)));
  const g = String(guest || "").toLowerCase();
  return {
    emoji: EMOJI,
    allow: ok,
    actions: sorted(entries(st, d).filter(ok)).slice(0, 150).map((a) => Object.assign(line(a, titles, x), {
      reactions: Object.entries(a.reactions || {}).map(([e, names]) => ({ e, n: names.length, mine: !!g && names.some((n) => n.toLowerCase() === g) })),
      comments: (a.comments || []).map((c) => ({ id: c.id, at: c.at, mine: c.by === "eric", name: c.by === "eric" ? "Eric" : c.name, text: c.text })),
    })),
  };
}

// ---------- progress: real numbers for the climb chart, and what is due soon for Oggi's Today page ----------
const day = (iso) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Pacific/Honolulu" });
const addDays = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const daysTo = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5);

async function progress() {
  const d = await vb.getData(); const st = await load();
  const dots = {}, sum = {}, num = (v) => typeof v === "number" && isFinite(v);
  // The income goal is a running total for its year: each billed amount (inc) adds to it, and a total Eric gives (n) resets it.
  const year = {}; for (const g of d["main.GOALS"] || []) if (isIncomeGoal(g)) year[g.id] = ((g.checks || [])[0] || {}).d ? g.checks[0].d.slice(0, 4) : "2027";
  for (const a of entries(st, d).sort((p, q) => p.at.localeCompare(q.at))) for (const g of a.goals) {
    if (g === "all") continue; let v = num(a.n) ? a.n : null; const on = day(a.at);
    if (year[g]) { if (on.slice(0, 4) !== year[g]) continue; if (v != null) sum[g] = v; else if (num(a.inc)) v = sum[g] = Math.round(((sum[g] || 0) + a.inc) * 100) / 100; }
    if (v != null) (dots[g] = dots[g] || []).push({ d: on, v });
  }
  guide(d).catch((e) => console.error("vb guide", e.message));
  return { dots, checkins: st.checkins, habitDays: habitDays(st) };
}

// habit id -> the days it was ticked, on the tracker or on Meow. The tracker page and Meow both read this.
function habitDays(st) {
  const out = {};
  for (const a of all(st)) { const m = /^h-(.+)-(\d{4}-\d{2}-\d{2})$/.exec(a.id || ""); if (m) (out[m[1]] = out[m[1]] || []).push(m[2]); }
  return out;
}

// What Meow preloads: every daily habit, the weekly and monthly ones whose cue names today, and check-ins due.
const WD = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
async function today(date) {
  const d = await vb.getData(); const st = await load(); const days = habitDays(st);
  const t = new Date(date + "T12:00:00Z"), wd = t.getUTCDay(), monday = addDays(date, -((wd + 6) % 7));
  const fits = (h) => {
    if (h.slot === "weekly") return WD.findIndex((n) => (h.cue || "").toLowerCase().includes(n)) === wd && !(days[h.id] || []).some((x) => x >= monday && x < date);
    if (h.slot === "monthly") return new RegExp("first " + WD[wd], "i").test(h.cue || "") && t.getUTCDate() <= 7;
    return !/^weekdays$/i.test(h.cadence || "") || (wd > 0 && wd < 6);
  };
  return {
    habits: (d["habits.HABITS"] || []).filter(fits).map((h) => ({ id: h.id, name: h.name, cue: h.cue || "", slot: h.slot, done: (days[h.id] || []).includes(date) })),
    due: await due(date),
  };
}

// Check-ins from a week ahead to a week past. A goal is done once something is logged toward it in the week
// before its date or after. A quarter shows until its answers are saved.
const QUARTERS = [["Q1", "03-31"], ["Q2", "06-30"], ["Q3", "09-30"], ["Q4", "12-31"]];
async function due(today) {
  const d = await vb.getData(); const st = await load(); const log = entries(st, d);
  const by = {}; const checks = [];
  for (const g of d["main.GOALS"] || []) for (const c of g.checks || []) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c.d || "")) continue;
    checks.push(c.d);
    const n = daysTo(today, c.d); if (n > 7 || n < -7) continue;
    const from = addDays(c.d, -7);
    if (log.some((a) => a.src !== "habit" && a.src !== "income" && a.goals.includes(g.id) && day(a.at) >= from)) continue;
    (by[c.d] = by[c.d] || []).push({ goal: g.title, t: c.t });
  }
  const quarters = [];
  for (const y of new Set(checks.map((c) => c.slice(0, 4)))) QUARTERS.forEach(([q, md], i) => {
    const e = `${y}-${md}`, n = daysTo(today, e);
    if (n > 7 || n < -7 || st.checkins[`${y}-${q}`]) return;
    if (checks.some((c) => c.slice(0, 4) === y && Math.floor((Number(c.slice(5, 7)) - 1) / 3) === i)) quarters.push({ q: `${y}-${q}`, d: e, days: n });
  });
  guide(d).catch((e) => console.error("vb guide", e.message));
  return { groups: Object.keys(by).sort().map((k) => ({ d: k, days: daysTo(today, k), items: by[k] })), quarters };
}

// The goals are encrypted in the repo, so Oggi keeps a plain guide on the same private Notion page: how to log,
// and each goal's name, target and check-ins. A Claude chat reads it before it writes.
const HOW = [
  "Oggi writes this block; edits here are overwritten. It tells Claude how to log for Eric's VisionBoard.",
  "To log an action, add an entry to the list of the code block whose month matches (UTC); if there is none, add a new JSON code block {\"actions\":1,\"month\":\"YYYY-MM\",\"list\":[]}.",
  "Entry: {\"id\":\"<16 random hex>\",\"at\":\"<UTC time, ending in Z>\",\"src\":\"win\",\"did\":\"12 pull-ups in one set\",\"goals\":[\"<goal id from below>\"],\"n\":12,\"mentor\":true,\"reactions\":{},\"comments\":[]}.",
  "n is the goal's own measure as a plain number (300K is 300000). It puts a dot on the climb chart, so leave n out when the number measures something else. Set mentor to false when the entry names a client.",
  "The income goal counts what is billed, not what is paid. Use \"inc\":750 instead of n for one amount billed (it adds to the year's total); use n only when Eric gives his whole total for the year so far. Invoices marked Sent in Oggi are added by Oggi, so never log those again.",
  "Quarterly check-in: ask Eric the five questions one at a time, then add a JSON code block {\"checkin\":1,\"quarter\":\"2027-Q1\",\"at\":\"<UTC time>\",\"answers\":{\"moved\":\"\",\"metric\":\"\",\"missed\":\"\",\"habits\":\"\",\"change\":\"\"}}.",
  "Questions: moved = Which goal moved the most this quarter, and what made it move? metric = Where does each metric stand against its check-in? missed = Which check-in did you miss, and what got in the way? habits = Which habits held, and which non-negotiable slipped? change = What will you change for next quarter?",
  "Keep every block valid JSON and leave all other entries as they are.",
];
let guided = "";
const guide = (d) => queued(async () => {
  if (!vb.useNotion() || !d.editable) return;
  const text = JSON.stringify({ guide: 1, how: HOW, goals: (d["main.GOALS"] || []).map((g) => ({ id: g.id, title: g.title, metric: g.metric, now: g.now, target: g.target, checks: (g.checks || []).map((c) => `${c.d} ${c.t}`) })) }, null, 1);
  if (text === guided || text.length > 90_000) return;
  const st = await load(true);
  if (!st.page) return; // made with the first entry
  if (!st.guide || st.guide.text !== text) {
    const code = { rich_text: chunks(text), language: "json" };
    if (st.guide) await vb.api("PATCH", `/blocks/${st.guide.blockId}`, { code });
    else await vb.api("PATCH", `/blocks/${st.page}/children`, { children: [{ type: "code", code }] });
  }
  guided = text;
});

module.exports = { progress, due, today, goalId, EMOJI, habit, win, fromOggi, setMentor, remove, react, comment, uncomment, mine, forMentor, matchGoals, incomeGoals };
