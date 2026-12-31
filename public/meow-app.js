// Meow (/meow): a day calendar from the SKY list. Meow the cat robot stacks the open items around the
// calendar, guides a two-minute start, lands you on a block, runs the timer and winds the day down.
// Checking a block off closes the item in Oggi. The day plan itself is kept on the device.
// /meow?day=YYYY-MM-DD (a later date) plans that day ahead; the plan is waiting when the day comes.
(async () => {
"use strict";
const $ = s => document.querySelector(s), stage = $("#stage"), cal = $("#cal"), ghost = $("#ghost"), card = $("#card"), say$ = $("#say");
const TINT = { CPA: "#E8997A", Medicare: "#8CC9A2", Personal: "#E4C06D", Money: "#93B8DE", Recharge: "#BDAAE6", Routine: "#F0B77A", Event: "#d9d3c4" };
const INK = "#14161a", CREAM = "#eceae4", SHADE = "#c4c0b4", LIME = "#c6f24e";
const D0 = 6 * 60, D1 = 22 * 60, SNAP = 15, TOP = 8;
// In Oggi (data-live on the page) the blocks are the real list and the clock is the real clock. Otherwise this is the mock.
const LIVE = "live" in document.documentElement.dataset, ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, today = () => (LIVE ? ymd(new Date()) : "2026-12-28");
const addDay = (s, n) => { const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() + n); return ymd(d); }, ASK = new URLSearchParams(location.search).get("day");
// A later day is planned ahead: no clock, no "now" line, the stack starts at START. When the day comes it's an ordinary day.
const DAY = /^\d{4}-\d{2}-\d{2}$/.test(ASK || "") && ASK > today() ? ASK : today(), AHEAD = DAY > today(), START = 8 * 60;
const mins = d => d.getHours() * 60 + d.getMinutes(), nowMin = () => (AHEAD ? 0 : LIVE ? mins(new Date()) : 8 * 60 + 40); let NOW = nowMin();
const dayText = new Date(DAY + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }), tmrText = new Date(addDay(today(), 1) + "T12:00:00").toLocaleDateString("en-US", { weekday: "long" });
const dayHref = d => { const q = new URLSearchParams(location.search); if (d) q.set("day", d); else q.delete("day"); const s = q.toString(); return location.pathname + (s ? "?" + s : ""); };
const planKey = d => `meowday-plan:${d}`, LOOK = () => (AHEAD ? START : NOW), WHEN = AHEAD ? (DAY === addDay(today(), 1) ? "tomorrow" : `on ${dayText}`) : "today"; // where the calendar opens and Meow starts stacking
const from0 = () => Math.max(D0, Math.ceil(LOOK() / SNAP) * SNAP), esc = x => String(x ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), low = x => x.charAt(0).toLowerCase() + x.slice(1);
const api = async (path, opt) => { const res = await fetch(path, opt && { method: opt.method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ d: DAY, ...opt.body }) }); if (res.status === 401) { location.href = "/"; throw new Error("signin"); } const j = await res.json().catch(() => ({})); if (!res.ok) throw new Error(j.error || "failed"); return j; };
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];
const clock = m => `${(Math.floor(m / 60) + 11) % 12 + 1}:${String(m % 60).padStart(2, "0")}`, dur = m => (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`);
// t title, a area, min minutes, p priority, d difficulty 1-3, s note
const AREAS = ["CPA", "Medicare", "Personal", "Money", "Recharge"], on = new Set(["CPA", "Medicare", "Personal", "Money", "Claude"]); // which kinds of blocks are in play ("Claude": what you sent from chat)
const RECHARGE = [ // k what it is, want the time of day Meow aims for
  { t: "Set my intentions", a: "Recharge", min: 15, p: .1, d: 1, k: "intend", want: 0, s: "One or two lines about how you want today to go." },
  { t: "Breathe with Meow", a: "Recharge", min: 15, p: .2, d: 1, k: "breathe", want: 11 * 60 + 30, s: "Two slow minutes. In for four, out for six." },
  { t: "Stretch with Meow", a: "Recharge", min: 15, p: .3, d: 1, k: "stretch", want: 15 * 60 + 15, s: "Three minutes. Reach up, lean left, lean right." },
  { t: "Look back on today", a: "Recharge", min: 15, p: .4, d: 1, k: "reflect", want: 17 * 60 + 30, s: "What went well, and what can wait." }
];
// Eric's own system, preloaded each day. The first three sit at their time; the rest start on the pile. The habits
// come from VisionBoard: each routine carries the ones in its slots, and ticking them here ticks the tracker there.
let vision = null;
const ROUTINE = () => {
  if (!LIVE) return [];
  const H = vision?.habits || [], of = (...sl) => H.filter(h => sl.includes(h.slot)), rt = (t, k, min, want, s, habits, set) => ({ t, a: "Routine", min, p: .5, d: 1, k, want, s, habits, set });
  const L = [rt("Morning routine", "routine", 45, 420, "Plan the day, visualization, gratitude and journaling.", of("morning"), 1), rt("Emails", "emails", 30, 480, "One pass through the inbox, then close it."), rt("Oggi outbox blitz", "blitz", 60, 780, "Straight down the outbox, one after another.")];
  if (of("evening").length) L.push(rt("Craft hour", "craft", 60, 1140, "After dinner, before any screen.", of("evening"), 1));
  L.push(rt("Shutdown routine", "shutdown", 30, 1290, "Close the day, then let it go.", of("day", "night"), 1));
  for (const h of of("weekly", "monthly")) { const m = /(\d+) minutes/.exec(h.name), c = h.cue.toLowerCase(); L.push(rt(h.name, `habit-${h.id}`, m ? clamp(Math.ceil(m[1] / 15) * 15, 15, 180) : 30, /evening/.test(c) ? 1080 : /afternoon/.test(c) ? 840 : 570, h.cue, [h])); }
  const n = (vision?.due?.groups || []).reduce((a, g) => a + g.items.length, 0), q = vision?.due?.quarters?.[0];
  if (n || q) L.push({ ...rt("Vision check-in", "checkin", n > 3 || q ? 30 : 15, 1020, [n && `${n} goal${n > 1 ? "s" : ""} to check`, q && `the ${q.q.slice(5)} questions`].filter(Boolean).join(" and ") + ". Tell Claude where you landed."), link: "https://claude.ai/new?q=" + encodeURIComponent(`Let's do my VisionBoard check-in. In my Notion, open the page "VisionBoard actions" and read its guide block. Ask me where I landed on each goal due around ${DAY}, one at a time, and log each answer there the way the guide says.${q ? ` Then ask me the quarterly questions for ${q.q} and save my answers.` : ""}`) });
  return L;
};
const tickHabit = (h, done) => { h.done = done; return api("/api/visionboard/actions/habit", { method: "PUT", body: { habit: h.id, date: DAY, done } }).catch(() => { h.done = !done; say(`VisionBoard didn't save “${h.name}”. Try it again.`, 6); if (sel?.habits?.includes(h)) open(sel); }); };
// Checking the whole block off ticks its habits, unless you already ticked some of them one by one.
function tickAll(b) { if (!AHEAD && b.habits?.length && !b.habits.some(h => h.done)) (async () => { b.auto = b.habits.map(h => h.id); for (const h of b.habits) await tickHabit(h, true); })(); }
function untickAll(b) { if (b.auto) (async () => { const l = b.habits.filter(h => b.auto.includes(h.id) && h.done); b.auto = null; for (const h of l) await tickHabit(h, false); })(); }
// The same rough minutes Oggi's SKY uses, rounded up to a quarter hour.
const EST = [[/\bis done\b|waiting on|may not be e-?filed|e-?file status/i, 20], [/\breturns?\b|1040|file (his|her|their)? ?taxes|needs to file/i, 120], [/season|board|outreach|\baep\b/i, 90], [/crash|deploy|\bbug\b|\boggi\b|\bmilo\b/i, 60], [/\bplan\b|compar|doctors|network|coverage/i, 45], [/refund|adjust|notice|\bname\b/i, 30], [/\bcall\b|reply|email|\btext\b|\bask\b|follow up|nudge/i, 15], [/password|renew|w-?9|\bsign|card|\bpay|autopay|balance|declined/i, 15]];
let brief = null, trouble = "", saved = null, sky = {}, times = [], roll = null; // times: how long blocks really took; roll: what was left yesterday
// Kinds of work Meow learns about. The key is area:kind, never the title, so no client name is kept.
// The number is Eric's own baseline in minutes (30 Dec 2026), used until Meow has timed enough of them; 0 leaves it to EST.
const KINDS = [["enroll", /enroll|sunfire|\bapplications?\b/i, 30], ["meeting", /\bmeet(ing)?\b|appointment|in[- ]person/i, 60], ["estimated", /estimated? (tax|pay)|1040-?ES|\bvouchers?\b/i, 30],
  ["ge", /\bGE\b|G-?4[59]|general excise/i, 30, 1], ["payroll", /payroll|\b941\b/i, 30, 1], ["return", /\breturns?\b|\b1040\b|\btax(es)?\b/i, 120], ["outbox", /outbox/i, 60], ["emails", /\bemails\b|inbox/i, 30], ["invoice", /invoice|\bbill/i, 0],
  ["call", /\bcall|phone/i, 15], ["reply", /reply|email|\btext\b|\bnote\b|answer|message/i, 0], ["crm", /\bGHL\b|high ?level|tax ?dome|\bCRM\b/i, 120], ["compare", /compare|\bplans?\b|coverage|scope/i, 0], ["pay", /\bpay\b|premium|card|renew/i, 0], ["study", /lesson|study|read|italian/i, 0], ["workout", /walk|pull-?ups|workout|gym/i, 0]];
const COUNT = ["two", "three", "four", "five", "six"], clientsIn = x => { const m = /\b(\d{1,2}|two|three|four|five|six)\s+clients\b/i.exec(x || ""); return m ? Number(m[1]) || COUNT.indexOf(m[1].toLowerCase()) + 2 : 1; };
// GE and payroll are per client, so "four clients" is four times as long.
const baseline = (it, kind) => { const k = KINDS.find(([n]) => n === kind.split(":")[1]); return k ? k[2] * (k[3] ? clientsIn(`${it.title} ${it.sentence || ""}`) : 1) : 0; };
const kindOf = (t, a) => `${a}:${(KINDS.find(([, q]) => q.test(t || "")) || ["other"])[0]}`;
// The average of the last ten, once there are two (four for the mixed bag of "other"). Per-client kinds keep minutes per client.
const usual = k => { const l = times.filter(x => x.k === k).slice(-10), n = l.length; return n < (/:other$/.test(k) ? 4 : 2) ? 0 : Math.round(l.reduce((a, x) => a + x.m, 0) / n); };
const each = kind => !!KINDS.find(([n]) => n === kind.split(":")[1])?.[3];
const ahead = () => !!(saved?.made && saved.made < DAY); // the saved plan was stacked on an earlier day
// Rows sent from a Claude chat carry a Key that starts with "chat-". They keep their CPA/Medicare/... area.
const fromChat = it => /^chat-/.test(it.key || "");
const keepIt = (it, items) => {
  const wait = it.waitingOn && (Date.parse(DAY) - Date.parse(String(it.waitingSince || DAY).slice(0, 10))) / 864e5 < 3, child = it.orbits && items.some(q => q.key === it.orbits && !q.orbits);
  if (it.list !== "Needs attention" || child || wait) return false; const was = saved?.blocks?.[it.id], done = it.status === "Closed"; if (done && !was) return false; if (done) return true;
  // moved to tomorrow: on tomorrow's plan, still on it the morning it comes, and on it before that day's brief has run
  if (it.decision === "Tomorrow") return AHEAD || !!(was && ahead()) || (brief?.day?.date < DAY && !!roll?.ids.includes(it.id));
  return !(it.decision || it.delegatedTo);
};
const toBlock = it => {
  const g = EST.find(([q]) => q.test(it.title || "")) || EST.find(([q]) => q.test(it.sentence || "")), m = Number(sky.est?.[it.key || it.id]) || (g ? g[1] : 30);
  const a = ["CPA", "Medicare", "Personal", "Money"].includes(it.area) ? it.area : it.place === "Kahala" ? "CPA" : it.place === "Kakaako" ? "Medicare" : "Personal", kind = kindOf(it.title, a), many = each(kind) ? clientsIn(`${it.title} ${it.sentence || ""}`) : 1, real = usual(kind) * many, r = roll ? roll.ids.indexOf(it.id) : -1;
  const said = fromChat(it) ? Number((/^(\d{1,3}) min\b/.exec(it.sentence || "") || [])[1]) || 0 : 0; // a length sent along from a chat: "30 min · ..."
  const guess = said ? clamp(Math.ceil(said / 15) * 15, 15, 180) : clamp(Math.ceil((sky.est?.[it.key || it.id] ? m : real || baseline(it, kind) || m) / 15) * 15, 15, 180);
  return { t: it.title, a, kind, many, real, said, lead: fromChat(it) && it.order != null && it.order < 1, est: guess, spent: 0, roll: r >= 0, min: guess, p: r >= 0 ? r - 100 : it.order ?? 99, d: Number(sky.diff?.[it.key || it.id]) || Math.min(3, (m >= 90 ? 3 : m >= 30 ? 2 : 1) + (it.carries >= 7 ? 1 : 0)), s: it.sentence || "", carries: it.carries || 0, link: /^https:\/\//.test(it.link || "") ? it.link : "", src: it.id, closed: it.status === "Closed", chat: fromChat(it), fresh: fromChat(it) && it.firstSeen === DAY, next: it.decision === "Tomorrow" };
};
async function loadLive() {
  try { sky = JSON.parse(localStorage.getItem("skyPrefs")) || {}; saved = JSON.parse(localStorage.getItem(planKey(DAY)) || localStorage.getItem("meowday-plan")); if (saved?.date !== DAY) saved = null; } catch { /* nothing kept */ }
  try { const old = JSON.parse(localStorage.getItem("meowday-plan")); if (old?.date && !localStorage.getItem(planKey(old.date))) localStorage.setItem(planKey(old.date), JSON.stringify(old)); } catch { /* nothing to move */ }
  try { for (let i = localStorage.length; i--;) { const k = localStorage.key(i); if (/^meowday-plan:\d{4}-\d{2}-\d{2}$/.test(k) && k.slice(13) < addDay(today(), -7)) localStorage.removeItem(k); } } catch { /* nothing to tidy */ }
  // What the last planned day left open, as this device remembers it.
  try { for (let n = 1; n <= 7 && !roll; n++) { const q = JSON.parse(localStorage.getItem(planKey(addDay(DAY, -n)))); if (q?.left) roll = { date: q.date, ids: q.left }; } } catch { /* none */ }
  const mem = api("/api/meow").catch(() => null), vis = api(`/api/visionboard/today?d=${DAY}`).catch(() => null);
  try { brief = await api(`/api/brief?d=${DAY}`); } catch (e) { trouble = "Couldn't reach Oggi just now. Reload to try again."; }
  vision = await vis; const got = await mem; times = got?.times || [];
  // Today's calendar follows Eric: the newest copy wins, with the when-then lines kept on the device they were written on.
  const srv = got?.plans?.[DAY]; if (srv && srv.at > (saved?.at || 0)) { const mine = saved?.blocks || {}; saved = { chat: 1, from: saved?.from || null, intent: saved?.intent, sent: saved?.sent, ...srv, blocks: Object.fromEntries(Object.entries(srv.blocks).map(([k, x]) => [k, x.map((v, i) => (i === 6 ? mine[k]?.[6] || null : v))])) }; }
  // Whichever device saw the end of the last day most recently decides what carries over (up to a week back).
  if (got?.roll && got.roll.date < DAY && got.roll.date >= (roll?.date || "")) roll = got.roll;
  if (saved?.from && !ahead()) roll = saved.from;
  if (roll && (roll.date >= DAY || Date.parse(DAY) - Date.parse(roll.date) > 7 * 864e5)) roll = null;
  const items = brief?.items || [], out = [];
  for (const it of items) if (keepIt(it, items)) out.push(toBlock(it));
  const ev = (t, s, e) => { if (isNaN(s) || isNaN(e) || e - s >= 4 * 36e5) return; const a = new Date(s), z = new Date(e); if (a.toDateString() !== new Date(DAY + "T12:00:00").toDateString()) return; const x = Math.max(D0, mins(a)), y = Math.min(D1, z.toDateString() === a.toDateString() ? mins(z) : D1); if (y - x >= 5) out.push({ t, a: "Event", min: y - x, fix: 1, start: x, key: `ev:${x}:${t}` }); };
  for (const e of brief?.day?.events || []) if (!e.optional) ev(e.title, new Date(e.start), new Date(e.end || +new Date(e.start) + 18e5));
  for (const x of brief?.day?.flown || []) if (x.status !== "Skipped") for (const b of x.blocks || []) if (b.start && !b.done) ev(`FLOWN${b.intention ? ` · ${b.intention}` : b.deep ? " · deep work" : " · focus"}`, new Date(b.start), new Date(+new Date(b.start) + b.min * 6e4));
  return out;
}
const shape = (x, i) => ({ id: i, at: x.fix ? "day" : "shelf", plan: null, one: false, lock: false, hand: false, done: false, zap: false, start: 0, x: 0, y: 0, w: 100, h: 30, vx: 0, vy: 0, ...x });
const T = [...(LIVE ? await loadLive() : [
  { t: "Team huddle", a: "Event", min: 30, fix: 1, start: 9 * 60 + 30 },
  { t: "Lunch, away from the desk", a: "Event", min: 45, fix: 1, start: 12 * 60 },
  { t: "Seminar planning call", a: "Event", min: 45, fix: 1, start: 14 * 60 + 30 },
  { t: "First pass on the Kono return", a: "CPA", min: 90, p: 1, d: 3, s: "Everything is in. Two 1099s still need a home." },
  { t: "Compare plans for Mrs. Lau", a: "Medicare", min: 45, p: 2, d: 2, s: "Check her two prescriptions against both plans." },
  { t: "November GE filings", a: "CPA", min: 60, p: 3, d: 2, s: "Four clients left, same steps for each." },
  { t: "Reply to Ana about her 1099", a: "CPA", min: 15, p: 4, d: 1, s: "She asked which year it belongs to." },
  { t: "Pay the health premium", a: "Money", min: 15, p: 5, d: 1, s: "Due this week. Autopay is off." },
  { t: "Call back two seminar guests", a: "Medicare", min: 30, p: 6, d: 2, s: "Both asked for a morning call." },
  { t: "Italian lesson", a: "Personal", min: 30, p: 7, d: 1, s: "New words from last week, then the short story." },
  { t: "Pull-ups and a walk", a: "Personal", min: 45, p: 8, d: 2, s: "Outside if it stays dry." },
  { t: "Year-end note to monthly clients", a: "CPA", min: 45, p: 5.5, d: 2, carries: 12, s: "One draft, then a line for each client." },
  { t: "File the signed scope forms", a: "Medicare", min: 15, p: 6.5, d: 1, s: "Three came back on Friday." },
  { t: "Groceries", a: "Personal", min: 30, p: 9, d: 1, s: "The list is on the fridge." }
  ]), ...RECHARGE, ...ROUTINE()].map((x, i) => shape(x, i));
const flex = T.filter(b => !b.fix), stars = [];
// The morning pile is the top eight. The rest wait on the shelf until you ask for more.
// What was left yesterday comes first, all of it, and at least two others still make the pile.
const rolled = flex.filter(b => b.roll && !b.closed);
rolled.forEach(b => (b.at = "pile"));
flex.filter(b => !b.k && !b.roll && on.has(b.a)).sort((a, b) => a.p - b.p).slice(0, Math.max(2, TOP - rolled.length)).forEach(b => (b.at = "pile"));
// A new day starts with the routines at their times and the breathers and other standing blocks ready to be stacked.
if (LIVE && brief?.day) {
  on.add("Recharge");
  for (const b of flex.filter(b => b.k && b.k !== "intend")) {
    if (b.habits?.length && b.habits.every(h => h.done)) { b.done = true; b.at = "done"; continue; } // done on the other device
    if (!b.set) { b.at = "pile"; continue; }
    if (NOW >= b.want + b.min) continue;
    if (T.some(o => o.fix && o.start < b.want + b.min && o.start + o.min > b.want)) b.at = "pile"; else Object.assign(b, { at: "day", start: b.want, lock: true, hand: true });
  }
}
// What you sent from chat today goes straight on the pile, however far down the list it sits.
flex.filter(b => b.fresh && !b.closed).forEach(b => (b.at = "pile"));
// Planning ahead, what you moved to tomorrow is the first thing on its pile.
if (AHEAD) flex.filter(b => b.next && !b.closed).forEach(b => (b.at = "pile"));
const wantOf = b => (b.k === "intend" ? from0() : b.want > NOW ? b.want : NOW + ({ breathe: 90, stretch: 180, reflect: 240 }[b.k] || 0));
let V = D0, VT = D0, span = 540, F = null, breathing = false, landed = false, waved = new Set();
let ac, R = {}, sc = 1, G = 600, job = null, fx = [], bits = [], shake = 0, trick = null, trickN = 0, later = null, running = false, wait = 1.1, t = 0, drag = null, ptr = null, sound = false, focus = null, sel = null, past = [], hearts = [], sayT = 0, full = new Set();
const M = { fly: 0, x: 500, vx: 0, lift: 0, up: 0, roll: 0, tilt: 0, blink: 2, mood: "ok", moodT: 0, look: { x: 0, y: 0 }, purr: 0, squash: 0, L: { x: 400, y: 400, vx: 0, vy: 0, tx: 400, ty: 400 }, R: { x: 600, y: 400, vx: 0, vy: 0, tx: 600, ty: 400 } };
const back = $("#back"), arms = $("#arms"), G1 = back.getContext("2d"), G2 = arms.getContext("2d"); let g = G1, top = G2; // swapped while the PNG is drawn
let P = { bg: "galaxy", how: "mix", kind: "25/5", work: 25, notes: {} }; try { Object.assign(P, JSON.parse(localStorage.getItem("meowday") || "{}")); } catch { /* fresh start */ }
const keep = () => { try { localStorage.setItem("meowday", JSON.stringify(P)); } catch { /* not saved here */ } };
const say = (s, sec = 3.4) => { say$.textContent = s; say$.style.opacity = 1; sayT = sec; }, feel = (m, s) => { M.mood = m; M.moodT = s; };
  function tone(kind, force) {
    if (!sound && !force) return;
    ac ||= new (window.AudioContext || window.webkitAudioContext)();
    const n = ac.currentTime, o = ac.createOscillator(), f = ac.createBiquadFilter(), v = ac.createGain();
    o.connect(f).connect(v).connect(ac.destination);
    if (kind === "meow") {
      const p = rnd(.9, 1.15);
      o.type = "sawtooth"; f.type = "bandpass"; f.Q.value = 3;
      o.frequency.setValueAtTime(430 * p, n); o.frequency.linearRampToValueAtTime(720 * p, n + .16); o.frequency.linearRampToValueAtTime(400 * p, n + .55);
      f.frequency.setValueAtTime(700, n); f.frequency.linearRampToValueAtTime(1900, n + .2); f.frequency.linearRampToValueAtTime(650, n + .55);
      v.gain.setValueAtTime(0, n); v.gain.linearRampToValueAtTime(.3, n + .07); v.gain.linearRampToValueAtTime(0, n + .6); o.start(n); o.stop(n + .62);
    } else if (kind === "zap") {
      o.type = "sawtooth"; f.type = "lowpass"; f.frequency.value = 3200; o.frequency.setValueAtTime(1500, n); o.frequency.exponentialRampToValueAtTime(210, n + .13); v.gain.setValueAtTime(.12, n); v.gain.exponentialRampToValueAtTime(.001, n + .15); o.start(n); o.stop(n + .16);
    } else if (kind === "boom") {
      const B = ac.createBuffer(1, ac.sampleRate * .6, ac.sampleRate), D = B.getChannelData(0); for (let i = 0; i < D.length; i++) D[i] = Math.random() * 2 - 1; const q = ac.createBufferSource(); q.buffer = B; o.disconnect(); q.connect(f); f.type = "lowpass"; f.frequency.setValueAtTime(1400, n); f.frequency.exponentialRampToValueAtTime(70, n + .5); v.gain.setValueAtTime(.55, n); v.gain.exponentialRampToValueAtTime(.001, n + .58); q.start(n);
    } else if (kind === "chime") {
      o.disconnect(); [523, 659, 784, 1047].forEach((hz, i) => { const q = ac.createOscillator(), w = ac.createGain(), at = n + i * .19; q.type = "sine"; q.frequency.value = hz; q.connect(w).connect(ac.destination); w.gain.setValueAtTime(0, at); w.gain.linearRampToValueAtTime(.22, at + .02); w.gain.exponentialRampToValueAtTime(.001, at + 1.1); q.start(at); q.stop(at + 1.2); });
    } else if (kind === "purr") {
      const l = ac.createOscillator(), d = ac.createGain();
      o.type = "sawtooth"; o.frequency.value = 52; f.type = "lowpass"; f.frequency.value = 240; l.frequency.value = 23; d.gain.value = .12; l.connect(d).connect(v.gain);
      v.gain.setValueAtTime(.12, n); v.gain.linearRampToValueAtTime(0, n + .9); o.start(n); l.start(n); o.stop(n + .9); l.stop(n + .9);
    } else {
      o.type = "sine"; f.type = "lowpass"; f.frequency.value = 900; o.frequency.setValueAtTime(210, n); o.frequency.exponentialRampToValueAtTime(80, n + .1);
      v.gain.setValueAtTime(.35, n); v.gain.exponentialRampToValueAtTime(.001, n + .14); o.start(n); o.stop(n + .15);
    }
  }

// ---------- blocks on the page ----------
function makeEl(b) {
  const e = b.el = document.createElement("button");
  e.type = "button"; e.className = "blk" + (b.fix ? " fix" : "") + (b.chat ? " chat" : ""); e.style.background = TINT[b.a];
  e.innerHTML = `<span class="in"><span class="ck" title="Done"></span><b></b><small></small><em></em></span>`; e.querySelector("b").textContent = b.t; e._b = b; stage.append(e);
}
for (const b of T) makeEl(b);
function measure() {
  const W = stage.clientWidth, phone = W < 760; if (phone) stage.before($("#tmr")); const H = phone ? 1050 : Math.max(640, innerHeight - stage.offsetTop - 60);
  stage.classList.toggle("ph", phone); stage.style.height = H + "px"; sc = phone ? .6 : clamp(H / 640, .8, 1.25);
  if (phone) R = { phone, W, H, c: { x: 62, y: 62, w: W - 78, h: 9 * 66 }, p: { x: 14, w: Math.min(118, (W - 150) / 2), cols: 2 }, sky: { x: 24, y: 62 + 9 * 66 + 34, w: W - 70, h: 50 } };
  else { const cw = clamp(W * .36, 300, 520); R = { phone, W, H, c: { x: W - cw - 28, y: 30, w: cw, h: H - 60 }, p: { x: 24, w: clamp(W * .165, 150, 240), cols: 2 }, sky: { x: 440, y: 34, w: W - cw - 28 - 440 - 100, h: H * .16 } }; }
  phone ? stage.before($("#tmr")) : $("#back").after($("#tmr"));
  span = phone ? 540 : clamp(R.c.h / 1.1, 480, 720); R.k = R.c.h / span; V = VT = clamp(VT, D0, D1 - span); G = (H - 26) / sc;
  Object.assign(cal.style, { left: R.c.x + "px", top: R.c.y + "px", width: R.c.w + "px", height: R.c.h + "px" });
  cal.innerHTML = `<div class="win"><div class="roll">${Array.from({ length: (D1 - D0) / 60 + 1 }, (_, i) => { const h = D0 / 60 + i; return `<i style="top:${i * 60 * R.k}px"><span>${(h + 11) % 12 + 1} ${h < 12 ? "AM" : "PM"}</span></i>`; }).join("")}<i class="now"><span>now</span></i></div></div>`; nowLine();
  Object.assign($("#mini").style, { left: R.c.x + R.c.w + (phone ? -2 : 4) + "px", top: R.c.y + "px", height: R.c.h + "px" }); for (const [q, y] of [["#vu", R.c.y - 10], ["#vd", R.c.y + R.c.h + 10]]) Object.assign($(q).style, { left: R.c.x + R.c.w / 2 + "px", top: y + "px" });
  for (const c of [back, arms]) { const d = Math.min(2, devicePixelRatio || 1); c.width = W * d; c.height = H * d; c.d = d; } air.width = W; air.height = H; galaxy = null;
  dust = Array.from({ length: phone ? 70 : 170 }, () => [Math.random() * W, Math.random() * H * .8, rnd(.4, 1.3), Math.random() * 6]);
}
let dust = [];
const nowLine = () => { const n = cal.querySelector(".now"); n.style.top = (NOW - D0) * R.k + "px"; n.hidden = NOW < D0 || NOW > D1; $(".when").textContent = AHEAD ? `Planning ahead · ${dayText}` : `${dayText} · ${clock(NOW)} ${NOW < 720 ? "AM" : "PM"}`; };
const look = (a, b) => { if (a < VT + 10) VT = clamp(a - 30, D0, D1 - span); else if (b > VT + span - 10) VT = clamp(b - span + 30, D0, D1 - span); return Math.abs(VT - V) < 4; }; // bring a stretch of the day into view
function rollView(dt) { if (V === VT) return; let d = (VT - V) * Math.min(1, 9 * dt); if (Math.abs(VT - V) < .3) d = VT - V; V += d; for (const b of T) if (b.at === "day") { b.ty -= d * R.k; if (!(drag?.b === b && drag.on)) b.y -= d * R.k; } }
const ORDER = { pri: (a, b) => a.p - b.p, easy: (a, b) => a.d - b.d || a.min - b.min, frog: (a, b) => b.d - a.d || b.min - a.min, short: (a, b) => a.min - b.min };
const queue = () => flex.filter(b => b.at === "pile").sort((a, b) => ORDER[$("#order").value](a, b) || a.p - b.p);
const dayList = () => T.filter(b => b.at === "day").sort((a, b) => a.start - b.start);

// Where everything should be. The next block up is always on top of the pile.
function layout() {
  const cols = Array.from({ length: R.p.cols }, () => R.H - 26), q = queue().reverse();
  for (const b of q) {
    const i = cols.indexOf(Math.max(...cols)), hh = Math.max(34, q.length > 8 ? 0 : Math.min(76, b.min * R.k));
    cols[i] -= hh + 3; Object.assign(b, { tx: R.p.x + i * (R.p.w + 6), ty: cols[i] + 3, tw: R.p.w, th: hh });
  }
  for (const b of T) if (b.at === "day") Object.assign(b, { tx: R.c.x + 4, ty: R.c.y + (b.start - V) * R.k + 1, tw: R.c.w - 8, th: b.min * R.k - 2 });
  const l = $("#piles"); l.textContent = q.length ? "The pile" : ""; l.style.left = R.p.x + "px"; l.style.top = Math.min(...cols) - 24 + "px";
  const f = flex.filter(b => b.at === "day"), m = f.reduce((n, b) => n + b.min, 0), last = Math.max(0, ...f.filter(b => !b.done).map(b => b.start + b.min));
  stage.dataset.run = running; $("#sIn").textContent = m ? dur(m) : "0h"; $("#sLeft").textContent = q.length + (job?.b.at === "held" && job.b.from === "pile" ? 1 : 0); $("#sEnd").textContent = last ? clock(last) : "–"; $("#sDone").textContent = T.filter(b => b.done).length;
  $("#undo").disabled = !past.length; $("#run").textContent = running ? "Stop" : "Stack my day"; $("#run").disabled = !running && !q.length; $("#clear").disabled = !f.some(b => !b.lock && !b.done);
  $("#lock").disabled = !f.some(b => !b.lock && !b.done); $("#unlock").hidden = !f.some(b => b.lock); $("#gcal").disabled = !f.some(b => !b.done); $("#png").disabled = !dayList().length;
  $("#chips").querySelectorAll("button[data-a]").forEach(c => { const a = c.dataset.a, n = flex.filter(b => b.a === a && b.at !== "done").length; c.setAttribute("aria-pressed", on.has(a)); c.querySelector("small").textContent = n; });
  const cc = $("#chips [data-chat]"); cc.setAttribute("aria-pressed", on.has("Claude")); cc.querySelector("small").textContent = flex.filter(b => b.chat && b.at !== "done" && !b.done).length;
  const rest = shelved(); $("#addmore").hidden = !rest.length; $("#addmore").textContent = `+ ${Math.min(4, rest.length)} more`; $("#addmore").title = `${rest.length} more waiting on the list`;
  $("#mini").innerHTML = dayList().map(b => `<i style="top:${(b.start - D0) / (D1 - D0) * 100}%;height:${b.min / (D1 - D0) * 100}%;background:${b.done ? "#77736a" : TINT[b.a]}"></i>`).join("") + "<u></u>";
  persist(); showTip();
}
const coarse = matchMedia("(pointer:coarse)").matches, tip = trouble || (AHEAD ? `Planning ${dayText} from your list as it stands. ` : LIVE ? (brief?.day && brief.day.date !== DAY ? "This is the list from your last brief. " : "") : "Sample tasks. ") + (coarse ? "Hold a block to move it, tap for more." : "Drag a block to move it, or click it for more.");
$(".sample").textContent = tip;
{ const a = $("#dToday"), z = $("#dTmr"); if (a && z) { a.href = dayHref(null); z.href = dayHref(addDay(today(), 1)); z.title = `Plan ${tmrText}`; if (!AHEAD) a.setAttribute("aria-current", "page"); else if (DAY === addDay(today(), 1)) z.setAttribute("aria-current", "page"); } }
const rain = L => { L.forEach(b => { b.at = "pile"; full.delete(b.id); }); layout(); L.forEach((b, i) => Object.assign(b, { x: b.tx, y: -60 - i * 70, w: b.tw, h: b.th, vx: 0, vy: 0 })); }; // new blocks fall onto the pile
const shelved = () => flex.filter(b => b.at === "shelf" && !b.k && !b.done && on.has(b.a)).sort((a, b) => a.p - b.p);
const hits = (s, e, o) => s < o.start + o.min && o.start < e;
function firstFree(min, from = from0(), skip = null) {
  for (let s = from; s + min <= D1; s += SNAP) if (!dayList().some(o => o !== skip && hits(s, s + min, o))) return s;
  return null;
}
// Drop a block at a time: it takes the spot, and movable blocks below slide down around the fixed ones.
function put(b, start) {
  const fixed = T.filter(o => o !== b && o.at === "day" && (o.fix || o.lock || o.done)); let s = clamp(start, D0, D1 - b.min);
  for (let i = 0; i < 6; i++) { const f = fixed.find(o => hits(s, s + b.min, o)); if (!f) break; const up = f.start - b.min; s = (s + b.min / 2 < f.start + f.min / 2 && up >= D0 && !fixed.some(o => hits(up, up + b.min, o))) ? up : f.start + f.min; }
  if (s + b.min > D1) return false;
  b.at = "day"; b.start = s; full.delete(b.id);
  const busy = [b, ...fixed], out = [];
  for (const o of dayList().filter(o => o !== b && !o.fix && !o.lock && !o.done)) {
    let q = o.start, c; while ((c = busy.find(x => hits(q, q + o.min, x)))) q = c.start + c.min;
    if (q + o.min > D1) { o.at = "pile"; out.push(o); } else { o.start = q; busy.push(o); }
  }
  if (out.length) { out.forEach(o => full.add(o.id)); say(`No room left for ${out.length > 1 ? "those" : `“${out[0].t}”`}. Back to the pile.`); feel("wow", 1.4); }
  return true;
}
const save = () => { past.push([[...on], T.map(b => [b.at === "held" ? b.from : b.at, b.start, b.min, b.lock, b.hand, b.done])]); if (past.length > 60) past.shift(); };

// Where every block should end up. Meetings, locked blocks and ones you just placed by hand stay put; Meow works around them.
const loose = b => b.at === "held" || (b.at === "day" && !b.fix && !b.lock && !b.hand && !b.done);
function plan() {
  const rt = flex.find(b => b.k === "routine" && b.at === "day" && !b.done && b.start >= NOW); // nothing goes before the morning routine
  const busy = dayList().filter(b => !loose(b)), out = new Map(), from = rt ? Math.max(rt.start + rt.min, from0()) : from0();
  const go = b => loose(b) || (b.at === "pile" && !full.has(b.id));
  // What he asked for right now, from a chat, goes first and in the order he said it.
  for (const b of flex.filter(b => b.lead && go(b)).sort((a, b) => a.p - b.p)) for (let s = from; s + b.min <= D1; s += SNAP) if (!busy.some(o => hits(s, s + b.min, o))) { out.set(b, s); busy.push({ start: s, min: b.min }); break; }
  // Recharge blocks pick first, each as near as it can get to its time of day. Work fills in around them.
  for (const b of flex.filter(b => (b.k || b.one) && !b.lead && go(b)).sort((a, b) => !!b.k - !!a.k)) for (let d = 0, ok = false; d < D1 - D0 && !ok; d += SNAP) for (const s of [Math.round(wantOf(b) / SNAP) * SNAP - d, Math.round(wantOf(b) / SNAP) * SNAP + d])
    if (!ok && s >= from && s + b.min <= D1 && !busy.some(o => hits(s, s + b.min, o))) { out.set(b, s); busy.push({ start: s, min: b.min }); ok = true; }
  for (const b of flex.filter(b => !b.k && !b.one && !b.lead && (loose(b) || (b.at === "pile" && !full.has(b.id)))).sort((a, b) => ORDER[$("#order").value](a, b) || a.p - b.p))
    for (let s = from; s + b.min <= D1; s += SNAP) if (!busy.some(o => hits(s, s + b.min, o))) { out.set(b, s); busy.push({ start: s, min: b.min }); break; }
  return out;
}
// The next thing to carry: something whose spot is open, or else whatever is in the way.
function nextMove() {
  const P = plan(), day = dayList();
  const extra = day.find(b => loose(b) && !P.has(b)); if (extra) { full.add(extra.id); return [extra, null]; }
  const todo = [...P].filter(([b, s]) => b.at !== "day" || b.start !== s).sort((a, b) => a[1] - b[1]); if (!todo.length) return null;
  const inWay = ([b, s]) => day.find(o => o !== b && hits(s, s + b.min, o));
  const free = todo.find(m => !inWay(m)); return free || [inWay(todo[0]), null];
}
function settle() { for (const [b, s] of plan()) { b.at = "day"; b.start = s; } for (const b of flex) if (b.at === "pile") full.add(b.id); }

// ---------- Meow at work ----------
const px = v => v / sc;
const hands = (b, x, y) => { M.L.tx = px(x - b.w / 2 - 5); M.R.tx = px(x + b.w / 2 + 5); M.L.ty = M.R.ty = px(y); };
const near = d => Math.abs(M.L.x - M.L.tx) + Math.abs(M.L.y - M.L.ty) + Math.abs(M.R.x - M.R.tx) + Math.abs(M.R.y - M.R.ty) < d;
const homeX = () => px(R.phone ? R.W - 62 : (R.p.x + R.p.w * 2 + R.c.x - 40) / 2), pileX = () => px(R.phone ? R.W - 62 : R.p.x + R.p.w * 2 + 90 * sc), calX = () => px(R.phone ? R.W - 62 : R.c.x - 128 * sc);
const drive = x => { M.goal = x; return Math.abs(M.x - x) < 8; }, rise = y => { M.up = Math.max(0, G - 165 - px(y)); };
function idle() { const y = G - 100 - M.lift; M.L.tx = M.x - 82; M.R.tx = M.x + 82; M.L.ty = y + Math.sin(t * 2) * 3; M.R.ty = y + Math.sin(t * 2 + 1) * 3; M.up = 0; }
function carry(b, to) { // to: a start time, or null for back to the pile
  const px0 = () => R.p.x + R.p.w + 3, topOf = () => Math.min(R.H - 60, ...flex.filter(o => o.at === "pile").map(o => o.ty)), mid = () => R.c.y + (to - V) * R.k + b.min * R.k / 2;
  let beat = 0; return { b, to, steps: [
    () => { if (b.at === "day" && !look(b.start, b.start + b.min)) return false; rise(b.y); hands(b, b.x + b.w / 2, b.y + b.h / 2); if (b.at === "day") { M.L.tx = Math.max(M.L.tx, M.x - 200); M.R.tx = Math.min(M.R.tx, M.x + 230); } return drive(b.at === "day" ? calX() : pileX()); },
    () => { hands(b, b.x + b.w / 2, b.y + b.h / 2); rise(b.y); if (!near(16)) return false; save(); b.from = b.at; b.at = "held"; b.hw = b.w; b.nar = Math.min(b.w, R.p.w * 1.15); tone("thunk");
      if (b.from === "day") say(to == null ? pick(["This one's in the way.", "Out you come.", "Scoot over."]) : pick([`${b.t.split(" ").slice(0, 3).join(" ")} moves to ${clock(to)}.`, "Up we go.", "Better spot for this."])); layout(); return true; },
    () => { const y = (b.y0 ??= b.y + b.h / 2) - 16; hands(b, b.x + b.w / 2, y); beat += 1 / 120; return beat > .3; }, // up off the page first
    () => { const y = Math.min(b.y0 ??= b.y + b.h / 2, G * sc - 130) - 18; b.hw = b.nar; rise(to == null ? y : mid()); hands(b, M.x * sc + (R.phone ? -60 : b.from === "day" ? -20 : 20), y); return near(50); },
    () => { if (to == null) { const y = topOf() - b.h / 2 - 14; rise(y); hands(b, px0(), y); return drive(pileX()) && near(26); }
      const seen = look(to, to + b.min), c = drive(calX()) && seen, y = mid(); rise(y); if (Math.abs(M.x - calX()) < 150) b.hw = R.c.w - 8; hands(b, R.c.x + R.c.w / 2 - (b.w < b.hw - 60 ? 60 : 0), y - (near(40) ? 0 : 10)); return c && Math.abs(b.w - b.hw) < 5 && near(12); },
    () => { b.y0 = null; b.hit = 1; tone("thunk"); M.squash = 1;
      if (to == null) { b.at = "pile"; layout(); return true; }
      if (dayList().some(o => hits(to, to + b.min, o))) { b.at = "pile"; layout(); return true; } // you put something there meanwhile
      b.at = "day"; b.start = to; full.delete(b.id); if (job.keep) b.hand = true; layout();
      if (b.from === "pile") { const n = queue().filter(o => !full.has(o.id)).length; if (n) say(pick([`${clock(b.start)}. ${b.t.split(" ").slice(0, 3).join(" ")}, sorted.`, "Steady paws.", `${n} to go.`, "Nice and snug."])); } return true; }
  ] };
}
function letGo() { const b = job?.b; if (b?.at === "held") { b.at = b.from; b.y0 = null; if (b.at === "day" && dayList().some(o => o !== b && hits(b.start, b.start + b.min, o))) b.at = "pile"; } job = null; layout(); }
function think(dt) {
  if (trick) return perform(dt);
  M.goal = focus ? px(R.phone ? R.W - 62 : R.c.x - 150 * sc) : homeX(); if (!job) idle();
  if (focus || breathing) return guide();
  if (job) { const j = job; M.stuck = (M.stuck || 0) + dt; if (j.steps[0]() && job) { job.steps.shift(); M.stuck = 0; if (!job.steps.length) { job = null; wait = .15; layout(); } } if (M.stuck > 6 && job) { const { b, to } = job; letGo(); if (to == null || dayList().some(o => o !== b && hits(to, to + b.min, o))) { b.at = "pile"; full.add(b.id); } else { b.at = "day"; b.start = to; } layout(); } return; }
  if (!running || drag || (wait -= dt) > 0) return;
  const m = nextMove();
  if (m) { job = carry(...m); M.stuck = 0; return; }
  running = false; VT = clamp(LOOK() - 45, D0, D1 - span); const left = queue(); left.forEach(b => full.add(b.id)); feel("happy", 2.5); layout();
  say(left.length ? `That's a full day. ${left.length} ${left.length > 1 ? "blocks have" : "block has"} to wait.` : pick(["There. That's your day.", "All stacked. Look at that."]), 5);
}
const TRICKS = [["dance", 5.5, "Time's up! Dance break."], ["fish", 4.6, "Time's up! Snack for me."], ["rocket", 5, "Time's up! Be right back."], ["juggle", 6, "Time's up! Watch this."], ["stretch", 6, "Time's up! Stretch with me."]];
function doTrick(line) { letGo(); const [k, d, l] = TRICKS[trickN++ % TRICKS.length]; trick = { k, d, t: 0 }; M.fly = 0; say(line || l, d); feel("happy", d); tone("meow"); }
const confetti = (x, y, n) => { for (let i = 0; i < n; i++) bits.push({ x, y, vx: rnd(-260, 260), vy: rnd(-520, -160), w: rnd(5, 9), h: rnd(8, 14), a: rnd(0, 6), va: rnd(-9, 9), c: pick(Object.values(TINT)), t: 0, d: rnd(1.3, 2.2), g: 620 }); };
function reach(q) { const e = Math.min(1, q, 6 - q > 0 ? 1 : 0), lean = Math.sin(q * 1.6) * 60; M.up = 150 * e; const y = headY() - 120 * e; M.L.tx = M.x - 46 + lean; M.R.tx = M.x + 46 + lean; M.L.ty = M.R.ty = y; }
function perform(dt) {
  const k = trick, q = k.t += dt, hx = homeX(); M.goal = hx; idle(); const hy = headY();
  if (k.k === "dance") { M.goal = hx + Math.sin(q * 5) * 80; M.up = 30 + Math.abs(Math.sin(q * 5)) * 60; M.L.tx = M.x - 84; M.R.tx = M.x + 84; M.L.ty = hy - 20 + Math.sin(q * 10) * 60; M.R.ty = hy - 20 - Math.sin(q * 10) * 60; if ((k.c = (k.c || 0) - dt) < 0) { k.c = .35; confetti(M.x * sc, (hy - 60) * sc, 9); } }
  if (k.k === "juggle") { M.L.tx = M.x - 74; M.R.tx = M.x + 74; M.L.ty = hy + 92 + Math.sin(q * 9) * 12; M.R.ty = hy + 92 - Math.sin(q * 9) * 12; M.up = 20; }
  if (k.k === "stretch") reach(q);
  if (k.k === "fish") { if (q < 1.3) { M.L.tx = M.x - 34; M.R.tx = M.x + 34; M.L.ty = M.R.ty = hy - 78; } else if (q < 2.5) { M.L.tx = M.x - 40; M.R.tx = M.x + 40; M.L.ty = M.R.ty = hy + 34; } if (q > 2.5 && !k.ate) { k.ate = 1; tone("purr"); M.purr = 1.4; for (let i = 0; i < 4; i++) hearts.push({ x: M.x + rnd(-60, 60), y: hy - 50, t: -i * .12 }); say("Crunchy. Thank you.", 2.4); } }
  if (k.k === "rocket") { const far = G + 260; if (q < .9) { M.squash = 1.6; } M.fly = q < .9 ? 0 : q < 2 ? far * ((q - .9) / 1.1) ** 2 : q < 2.9 ? far : q < 4.1 ? far * (1 - (q - 2.9) / 1.2) ** 2 : 0; M.L.tx = M.x - 60; M.R.tx = M.x + 60; M.L.ty = hy + (q < 2 ? 190 : -60); M.R.ty = M.L.ty;
    if (q > .5 && q < 4 && M.fly < far) for (let i = 0; i < 2; i++) bits.push({ x: M.x * sc + rnd(-9, 9), y: (G - 4 - M.fly) * sc, vx: rnd(-60, 60), vy: rnd(120, 380), r: rnd(5, 12), c: pick(["#ffd166", "#ff8a4c", "#fff1c9"]), t: 0, d: rnd(.25, .55), g: 0 });
    if (q > 4.1 && !k.dn) { k.dn = 1; M.squash = 1.6; shake = .5; tone("thunk"); say("Space is nice. Back to it.", 2.4); } }
  if (q >= k.d) { if (later) { const b = later; later = null; if (!b.done) checkIn(b); } trick = null; M.fly = 0; wait = .4; if (focus?.k) letGo(); }
}
// Breathing and stretching happen while their timer runs; Meow leads.
function guide() {
  const k0 = breathing ? "breathe" : tm.run ? focus.k : null;
  if (k0 === "breathe") { const c = t % 10, inn = c < 4, e = inn ? .5 - Math.cos(c / 4 * Math.PI) / 2 : .5 + Math.cos((c - 4) / 6 * Math.PI) / 2; M.up = 120 * e; const y = headY() + 120 - 170 * e; M.L.tx = M.x - 78 - 46 * e; M.R.tx = M.x + 78 + 46 * e; M.L.ty = M.R.ty = y; M.mood = "happy"; M.moodT = .2; if (M.inn !== inn) { M.inn = inn; say(inn ? "Breathe in…" : "And out…", 7); } }
  if (k0 === "stretch") { reach(1 + (t % 5)); const k = Math.sin((1 + (t % 5)) * 1.6) > 0; M.mood = "happy"; M.moodT = .2; if (M.inn !== k) { M.inn = k; say(k ? "Reach right…" : "Reach left…", 4); } }
}

// ---------- checked off: something comes out of the sky ----------
const mid = b => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
function strike(b) {
  const k = P.how === "mix" ? pick(["meteor", "ship"]) : P.how; b.zap = true;
  if (reduce) return impact(b);
  const c = mid(b); if (k === "meteor") { fx.push({ k, b, t: 0, x: c.x - Math.min(620, c.x + 90), y: -90, sx: c.x - Math.min(620, c.x + 90), sy: -90 }); return; }
  const h = R.phone ? { x: clamp(c.x - 60, 60, R.W - 60), y: c.y - 150 } : { x: c.x - Math.min(330, R.c.w * .62 + 90), y: c.y - 120 }; if (h.y < 50) h.y = c.y + 140;
  fx.push({ k: "ship", b, t: 0, h, x: -120, y: h.y - 160, ang: 0, shots: 0, hits: 0, bolts: [] });
}
function impact(b) {
  if (!b.zap) return; b.zap = false; if (!b.done) return;
  const c = mid(b), col = TINT[b.a], nx = Math.max(5, Math.round(b.w / 34)), ny = Math.max(1, Math.round(b.h / 20)), w = b.w / nx, h = b.h / ny;
  if (!reduce) {
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = b.x + (i + .5) * w, y = b.y + (j + .5) * h, d = Math.hypot(x - c.x, (y - c.y) * 2) + 30; bits.push({ x, y, vx: (x - c.x) / d * rnd(180, 520) + rnd(-90, 90), vy: (y - c.y) / d * rnd(120, 420) - rnd(120, 380), w: w * rnd(.5, .95), h: h * rnd(.5, .95), a: 0, va: rnd(-10, 10), c: j % 3 === 2 ? "#6b6a63" : col, t: 0, d: rnd(.8, 1.5), g: 900 }); }
    for (let i = 0; i < 26; i++) { const a = rnd(0, 6.3), v = rnd(80, 420); bits.push({ x: c.x, y: c.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rnd(3, 11), c: pick(["#fff1c9", "#ffd166", "#ff8a4c", "#ff5b3d"]), t: 0, d: rnd(.3, .8), g: 60 }); }
    fx.push({ k: "ring", t: 0, x: c.x, y: c.y, b }); shake = 1;
  }
  tone("boom"); stars.push({ b, x: c.x, y: c.y, f: reduce ? 1 : 0 }); if (!trick) feel("wow", .8);
  const n = dayList().find(o => !o.fix && !o.done); setTimeout(() => { if (b.done && !trick) { feel("happy", 1.8); tone("meow"); say(n ? pick([`Direct hit! Next: ${n.t}.`, `Gone. Next up: ${n.t}.`]) : "Everything's gone. What a day.", 4.5); } }, reduce ? 0 : 750); layout();
}
function stepFx(dt) {
  shake = Math.max(0, shake - dt * 2.4);
  for (const q of bits) { q.t += dt; q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.va) q.a += q.va * dt; } if (bits.length) bits = bits.filter(q => q.t < q.d);
  for (const f of fx) {
    f.t += dt; const c = mid(f.b);
    if (f.k === "ring") { if (f.t > .5) f.end = 1; continue; }
    if (f.k === "meteor") { const e = Math.min(1, f.t / .95) ** 1.7, ox = f.x, oy = f.y; f.x = f.sx + (c.x - f.sx) * e; f.y = f.sy + (c.y - f.sy) * e; f.ang = Math.atan2(c.y - f.sy, c.x - f.sx);
      for (let i = 0; i < 2; i++) bits.push({ x: f.x + rnd(-10, 10), y: f.y + rnd(-10, 10), vx: -(f.x - ox) / dt * .12 + rnd(-30, 30), vy: -(f.y - oy) / dt * .12 + rnd(-30, 30), r: rnd(5, 15), c: pick(["#ffd166", "#ff8a4c", "#ff5b3d", "#8a4a3a"]), t: 0, d: rnd(.25, .6), g: 0 });
      if (e >= 1) { f.end = 1; impact(f.b); } continue; }
    // starfighter: swoop in, five bolts, away over the top
    const ox = f.x, oy = f.y, aim = Math.atan2(c.y - f.y, c.x - f.x);
    if (f.t < 1) { const e = 1 - (1 - f.t) ** 3; f.x = -120 + (f.h.x + 120) * e; f.y = f.h.y - 160 + 160 * Math.sin(e * Math.PI / 2); f.ang = aim * e; }
    else if (f.t < 2) { f.x = f.h.x + Math.sin((f.t - 1) * 5) * 8 - (f.kick || 0); f.y = f.h.y + Math.sin((f.t - 1) * 7) * 6; f.ang = aim; f.kick = (f.kick || 0) * .9; if (f.shots < 5 && f.t > 1.1 + f.shots * .14) { const s = f.shots % 2 ? 15 : -15; f.shots++; f.kick = 7; f.bolts.push({ x: f.x + Math.cos(aim) * 30 - Math.sin(aim) * s, y: f.y + Math.sin(aim) * 30 + Math.cos(aim) * s, tx: c.x + rnd(-.32, .32) * f.b.w, ty: c.y + rnd(-.25, .25) * f.b.h, t: 0 }); tone("zap"); } }
    else { const e = f.t - 2; f.ang += (-.9 - f.ang) * Math.min(1, 5 * dt); f.x += (260 + e * 1500) * dt; f.y -= (120 + e * 1500) * dt; if (f.y < -160 || f.x > R.W + 160) f.end = 1; }
    f.vx = (f.x - ox) / dt; f.vy = (f.y - oy) / dt;
    for (const l of f.bolts) { l.t += dt / .13; if (l.t >= 1 && !l.hit) { l.hit = 1; f.hits++; for (let i = 0; i < 8; i++) bits.push({ x: l.tx, y: l.ty, vx: rnd(-240, 240), vy: rnd(-260, 160), r: rnd(2, 5), c: pick([LIME, "#fff", "#ffd166"]), t: 0, d: rnd(.2, .5), g: 300 }); f.b.hit = 1; if (f.hits === 5) impact(f.b); } }
  }
  if (fx.some(f => f.end)) fx = fx.filter(f => !f.end);
}
function drawFx() {
  const c = G2; c.setTransform(arms.d, 0, 0, arms.d, 0, 0);
  for (const q of bits) { c.globalAlpha = Math.max(0, 1 - (q.t / q.d) ** 2); c.fillStyle = q.c; if (q.r) { c.beginPath(); c.arc(q.x, q.y, q.r * (1 - q.t / q.d * .6), 0, 7); c.fill(); } else { c.save(); c.translate(q.x, q.y); c.rotate(q.a); c.fillRect(-q.w / 2, -q.h / 2, q.w, q.h); c.restore(); } } c.globalAlpha = 1;
  for (const f of fx) {
    if (f.k === "ring") { const e = f.t / .5; c.globalAlpha = (1 - e) * .9; const gr = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, 150); gr.addColorStop(0, "#fff8df"); gr.addColorStop(.35, "rgba(255,190,90,.7)"); gr.addColorStop(1, "rgba(255,120,60,0)"); c.fillStyle = gr; c.fillRect(f.x - 150, f.y - 150, 300, 300); c.strokeStyle = "#ffe9b8"; c.lineWidth = 6 * (1 - e); c.beginPath(); c.ellipse(f.x, f.y, 40 + e * 260, 24 + e * 110, 0, 0, 7); c.stroke(); c.globalAlpha = 1; continue; }
    if (f.k === "meteor") { c.save(); c.translate(f.x, f.y); c.rotate(f.ang); const gr = c.createLinearGradient(-150, 0, 20, 0); gr.addColorStop(0, "rgba(255,120,60,0)"); gr.addColorStop(.7, "rgba(255,150,70,.75)"); gr.addColorStop(1, "#fff1c9"); c.fillStyle = gr; c.beginPath(); c.moveTo(-160, 0); c.quadraticCurveTo(-30, -30, 8, -24); c.arc(4, 0, 26, -1.4, 1.4); c.quadraticCurveTo(-30, 30, -160, 0); c.fill();
      c.rotate(f.t * 7); c.fillStyle = "#6d4a3d"; c.beginPath(); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, q = 20 + [0, 3, -3, 2, -1, 4, -2, 1, 3][i]; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.fill(); c.fillStyle = "#4c3229"; for (const [x, y, q] of [[-6, -5, 5], [7, 3, 4], [-3, 9, 3]]) { c.beginPath(); c.arc(x, y, q, 0, 7); c.fill(); } c.restore(); continue; }
    for (const l of f.bolts) if (l.t < 1) { const x = l.x + (l.tx - l.x) * l.t, y = l.y + (l.ty - l.y) * l.t, a = Math.atan2(l.ty - l.y, l.tx - l.x); c.lineCap = "round"; c.shadowColor = LIME; c.shadowBlur = 14; for (const [w, q] of [[7, LIME], [2.5, "#fff"]]) { c.strokeStyle = q; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.lineTo(x - Math.cos(a) * 34, y - Math.sin(a) * 34); c.stroke(); } c.shadowBlur = 0; }
    ship(c, f);
  }
}
// Meow's own little fighter, seen from above: a cat-faced nose, two crescent wings, twin thrusters.
function ship(c, f) {
  c.save(); c.translate(f.x, f.y); c.rotate(f.ang); if (R.phone) c.scale(.8, .8);
  for (const s of [-1, 1]) { const L = 26 + Math.random() * 16; const gr = c.createLinearGradient(-32, 0, -32 - L, 0); gr.addColorStop(0, "#fff"); gr.addColorStop(.3, LIME); gr.addColorStop(1, "rgba(198,242,78,0)"); c.fillStyle = gr; c.beginPath(); c.moveTo(-30, s * 9 - 5); c.lineTo(-32 - L, s * 9); c.lineTo(-30, s * 9 + 5); c.fill();
    c.fillStyle = "#ff6b5e"; c.beginPath(); c.moveTo(-14, s * 10); c.bezierCurveTo(-30, s * 34, -14, s * 52, 26, s * 50); c.bezierCurveTo(4, s * 42, 4, s * 26, 14, s * 10); c.fill(); c.fillStyle = "#c94a40"; c.beginPath(); c.moveTo(-14, s * 10); c.bezierCurveTo(-30, s * 34, -14, s * 52, 26, s * 50); c.bezierCurveTo(-4, s * 47, -12, s * 30, -4, s * 10); c.fill();
    c.fillStyle = SHADE; c.fillRect(-32, s * 9 - 6, 16, 12); c.fillStyle = "#4a505c"; c.fillRect(8, s * 15 - 2, 24, 4); }
  c.fillStyle = CREAM; c.beginPath(); c.ellipse(0, 0, 34, 17, 0, 0, 7); c.fill();
  for (const s of [-1, 1]) { c.beginPath(); c.moveTo(4, s * 12); c.lineTo(-8, s * 27); c.lineTo(-14, s * 10); c.fill(); }
  c.fillStyle = "#101318"; c.beginPath(); c.ellipse(13, 0, 14, 11.5, 0, 0, 7); c.fill(); c.fillStyle = LIME; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(16, s * 5, 3.6, 2.6, 0, 0, 7); c.fill(); }
  c.restore();
}

// ---------- backgrounds ----------
const air = $("#air"), A = air.getContext("2d"); let galaxy = null, peek = null, bright = false, airT = 0;
const mix = (a, b, k) => { const p = x => [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16)), x = p(a), y = p(b); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, "0")).join(""); };
const blob = (c, x, y, q, col, al) => { const gr = c.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, col); gr.addColorStop(1, col.slice(0, 7) + "00"); c.globalAlpha = al; c.fillStyle = gr; c.fillRect(x - q, y - q, q * 2, q * 2); c.globalAlpha = 1; };
const twinkle = al => { for (const [x, y, q, p] of dust) { A.globalAlpha = al * (.45 + .4 * Math.sin(t * .9 + p)); A.fillStyle = "#fff"; A.beginPath(); A.arc(x, y, q, 0, 7); A.fill(); } A.globalAlpha = 1; };
const base = (col, top) => { A.fillStyle = col; A.fillRect(0, R.H - 25, R.W, 25); A.fillStyle = top; A.fillRect(0, R.H - 25, R.W, 3); };
function makeGalaxy() {
  const W = R.W, H = R.H, n = document.createElement("canvas"), sp = document.createElement("canvas"); n.width = W; n.height = H; let c = n.getContext("2d"); const gr = c.createLinearGradient(0, 0, W * .4, H); gr.addColorStop(0, "#0b0a1f"); gr.addColorStop(.55, "#1a1038"); gr.addColorStop(1, "#071a2b"); c.fillStyle = gr; c.fillRect(0, 0, W, H); c.globalCompositeOperation = "lighter";
  const S = Math.max(W, H); for (const [x, y, q, col, al] of [[.12, .75, .4, "#2a6f8f", .5], [.5, .15, .42, "#6a2f8f", .55], [.72, .7, .45, "#a03a6b", .4], [.3, .45, .3, "#3f4fc0", .45], [.95, .2, .35, "#1f7f86", .4]]) blob(c, x * W, y * H, q * S, col, al);
  for (let i = 0; i < W * H / 1500; i++) { c.globalAlpha = rnd(.15, .8); c.fillStyle = pick(["#fff", "#cfe0ff", "#ffe6cf"]); c.fillRect(Math.random() * W, Math.random() * H, rnd(.6, 1.6), rnd(.6, 1.6)); }
  sp.width = sp.height = 620; c = sp.getContext("2d"); c.translate(310, 310); c.globalCompositeOperation = "lighter"; blob(c, 0, 0, 300, "#5a4bd0", .35); blob(c, 0, 0, 120, "#ffd9b0", .9); blob(c, 0, 0, 50, "#ffffff", .9);
  for (let i = 0; i < 4200; i++) { const d = Math.random() ** .8, a = (i % 2) * Math.PI + d * 6.6 + (Math.random() - .5) * (1.1 - d * .5), q = 24 + d * 275; c.globalAlpha = (1 - d) * .8 + .12; c.fillStyle = pick(d < .3 ? ["#ffe6c4", "#fff"] : ["#a9c4ff", "#d3a6ff", "#ff9fc6", "#fff"]); const z = rnd(.7, 2.3); c.fillRect(Math.cos(a) * q, Math.sin(a) * q, z, z); }
  galaxy = { n, sp, m: null };
}
const SKYKEY = [[-14, "#070b1e", "#131b3c"], [-6, "#141d45", "#4b3566"], [-1, "#2d4584", "#e8845c"], [6, "#3f7fc0", "#ffc98a"], [18, "#3d94dc", "#b9e2f5"], [90, "#2f8be0", "#a9dcf7"]];
function sun(d) { // where the sun really is, from the clock and the date
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone, off = -d.getTimezoneOffset() / 60, [lat, lon] = zone === "Pacific/Honolulu" ? [21.3, -157.9] : [35, off * 15], n = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5), q = Math.PI / 180;
  const dec = -23.44 * Math.cos(2 * Math.PI * (n + 10) / 365) * q, B = 2 * Math.PI * (n - 81) / 364, eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B), h = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600 + lon / 15 - off + eot / 60, half = Math.acos(clamp(-Math.tan(lat * q) * Math.tan(dec), -1, 1)) / q / 15;
  return { el: Math.asin(Math.sin(lat * q) * Math.sin(dec) + Math.cos(lat * q) * Math.cos(dec) * Math.cos((h - 12) * 15 * q)) / q, day: (h - 12 + half) / (2 * half), night: ((h - 12 - half + 48) % 24) / (24 - 2 * half) };
}
const skyDate = () => { const d = new Date(); if (peek != null) d.setHours(Math.floor(peek / 60), peek % 60, 0, 0); return d; };
const SCENE = {
  galaxy() {
    galaxy || makeGalaxy(); A.drawImage(galaxy.n, 0, 0); const z = R.phone ? .7 : Math.min(1.15, R.H / 620);
    A.save(); A.translate(R.phone ? R.W * .42 : R.c.x * .62, R.phone ? R.H * .74 : R.H * .36); A.rotate(-.42); A.scale(z, z * .5); A.rotate(t * .025); A.drawImage(galaxy.sp, -310, -310); A.restore(); twinkle(1);
    const m = (t % 9) / .8; if (m < 1) { const x = R.W * (.1 + (Math.floor(t / 9) * .37 % .5)) + m * 260, y = 40 + m * 120, gr = A.createLinearGradient(x - 90, y - 41, x, y); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(1, `rgba(255,255,255,${Math.sin(m * Math.PI)})`); A.strokeStyle = gr; A.lineWidth = 2; A.beginPath(); A.moveTo(x - 90, y - 41); A.lineTo(x, y); A.stroke(); }
    base("#4a4668", "#8d86b8"); A.fillStyle = "#3a3656"; for (let x = 40; x < R.W; x += 150) { A.beginPath(); A.ellipse(x + (x * 7 % 40), R.H - 11, 18 + x % 13, 4.5, 0, 0, 7); A.fill(); } bright = false;
  },
  day() {
    const d = skyDate(), S = sun(d), W = R.W, H = R.H, X = R.phone ? W : R.c.x - 70, hor = H - 110; let i = 0; while (i < SKYKEY.length - 2 && S.el > SKYKEY[i + 1][0]) i++; const a = SKYKEY[i], b = SKYKEY[i + 1], k = clamp((S.el - a[0]) / (b[0] - a[0]), 0, 1), gr = A.createLinearGradient(0, 0, 0, hor); gr.addColorStop(0, mix(a[1], b[1], k)); gr.addColorStop(1, mix(a[2], b[2], k)); A.fillStyle = gr; A.fillRect(0, 0, W, H);
    const dark = clamp((-S.el - 3) / 9, 0, 1), arc = f => R.phone ? [30 + (W - 175) * f, hor + 20 - Math.sin(Math.PI * f) * (hor - R.c.y - R.c.h - 40)] : [372 + (X - 400) * f, hor - Math.sin(Math.PI * f) * (hor - 66)]; if (dark) twinkle(dark);
    if (S.day > -.04 && S.day < 1.04) { const [x, y] = arc(S.day), low = clamp(1 - S.el / 22, 0, 1), col = mix("#fff6c8", "#ff9a55", low); blob(A, x, y, 240, col, .6); A.fillStyle = mix("#fffbe0", "#ffb066", low); A.beginPath(); A.arc(x, y, 34 + low * 8, 0, 7); A.fill(); }
    else { const [x, y] = arc(S.night), age = ((d - Date.UTC(2000, 0, 6, 18, 14)) / 864e5 % 29.53) / 29.53, q = 30; blob(A, x, y, 190, "#cfdcff", .32); A.save(); A.translate(x, y); A.rotate(-.35); A.fillStyle = "#2a3358"; A.beginPath(); A.arc(0, 0, q, 0, 7); A.fill(); A.fillStyle = "#f3f0df"; const wax = age < .5, e = Math.cos(age * 2 * Math.PI); A.beginPath(); A.arc(0, 0, q, -Math.PI / 2, Math.PI / 2, !wax); A.ellipse(0, 0, Math.abs(e) * q, q, 0, Math.PI / 2, -Math.PI / 2, wax ? e > 0 : e < 0); A.fill(); A.globalAlpha = .13; A.fillStyle = "#6a6a60"; for (const [u, v, w] of [[-8, -7, 7], [9, 4, 5], [-3, 12, 4]]) { A.beginPath(); A.arc(u, v, w, 0, 7); A.fill(); } A.restore(); }
    const lit = clamp((S.el + 8) / 18, 0, 1); A.fillStyle = mix("#2a3155", "#ffffff", lit); for (let j = 0; j < 5; j++) { const x = (j * 331 + t * (5 + j * 1.6)) % (W + 320) - 160, y = 60 + (j * 97 % 210), z = .8 + j % 3 * .3; A.globalAlpha = .3 + .35 * lit; A.beginPath(); for (const [u, v, w] of [[-44, 8, 24], [-14, -4, 32], [22, 0, 28], [52, 9, 20]]) { A.moveTo(x + u * z + w * z, y + v * z); A.ellipse(x + u * z, y + v * z, w * z, w * z * .72, 0, 0, 7); } A.fill(); } A.globalAlpha = 1;
    [["#1a2140", "#7fb0b8", 120, .0042, 1], ["#131a30", "#4d9270", 74, .0068, 4]].forEach(([n, y, h, f, p]) => { A.fillStyle = mix(n, y, lit); A.beginPath(); A.moveTo(0, H); for (let x = 0; x <= W + 8; x += 8) A.lineTo(x, H - 25 - h * (.45 + .3 * Math.sin(x * f + p) + .16 * Math.sin(x * f * 2.7 + p * 2) + .09 * Math.abs(Math.sin(x * f * 6.1)))); A.lineTo(W, H); A.fill(); });
    base(mix("#16241f", "#4f8f4a", lit), mix("#24382e", "#7fc063", lit)); bright = S.el > 4;
  },
  ocean() {
    const W = R.W, H = R.H, hz = R.phone ? R.c.y + R.c.h + 120 : H * .44, sx = R.phone ? W * .3 : R.c.x * .66; let gr = A.createLinearGradient(0, 0, 0, hz); gr.addColorStop(0, "#5fa9c4"); gr.addColorStop(.6, "#a9d6d3"); gr.addColorStop(1, "#ffe3bd"); A.fillStyle = gr; A.fillRect(0, 0, W, hz + 2); blob(A, sx, hz - 34, 260, "#fff0c9", .9); A.fillStyle = "#fffaf0"; A.beginPath(); A.arc(sx, hz - 34, 30, 0, 7); A.fill();
    A.strokeStyle = "#48727f"; A.lineWidth = 2; A.lineCap = "round"; for (let j = 0; j < 4; j++) { const x = (j * 74 + t * 11 + 180) % (W + 120) - 60, y = 96 + j % 2 * 26 + Math.sin(t * .7 + j) * 7, w = 9 + Math.sin(t * 3.2 + j) * 3; A.beginPath(); A.moveTo(x - 12, y - w * .5); A.quadraticCurveTo(x - 5, y - w, x, y); A.quadraticCurveTo(x + 5, y - w, x + 12, y - w * .5); A.stroke(); }
    A.fillStyle = "#6fb9bd"; A.fillRect(0, hz, W, H - hz); const N = 7, C = ["#63b1b8", "#4fa3af", "#3f94a4", "#328497", "#267389", "#1c6279", "#145168"];
    for (let j = 0; j < N; j++) {
      if (j === 1) { const x = (t * 6 + R.W * .16) % (W + 200) - 100, y = hz + 14 + Math.sin(t * .9) * 2.5; A.save(); A.translate(x, y); A.rotate(Math.sin(t * .8) * .04); A.fillStyle = "#fffaf0"; A.beginPath(); A.moveTo(2, -56); A.quadraticCurveTo(32, -26, 30, -8); A.lineTo(2, -8); A.fill(); A.fillStyle = "#ff8a6b"; A.beginPath(); A.moveTo(-2, -48); A.quadraticCurveTo(-20, -24, -20, -8); A.lineTo(-2, -8); A.fill(); A.fillStyle = "#6a4434"; A.beginPath(); A.moveTo(-28, -4); A.lineTo(34, -4); A.quadraticCurveTo(26, 9, 16, 9); A.lineTo(-16, 9); A.quadraticCurveTo(-25, 7, -28, -4); A.fill(); A.restore(); }
      const y0 = hz + 14 + (H - hz) * (j / N) ** 1.35, am = 3 + j * 1.6, f = .02 - j * .0017; A.fillStyle = C[j]; A.beginPath(); A.moveTo(0, H); for (let x = 0; x <= W + 10; x += 10) A.lineTo(x, y0 + Math.sin(x * f + t * (.55 + j * .07) * (j % 2 ? 1 : -1) + j) * am + Math.sin(x * f * 2.3 + t * .8 + j * 2) * am * .35); A.lineTo(W, H); A.fill();
    }
    A.strokeStyle = "#fff3d6"; for (let j = 0; j < 26; j++) { const y = hz + 8 + j * j * .52, w = (8 + j * 2.2) * (.6 + .4 * Math.sin(t * 1.3 + j * 1.9)), x = sx + Math.sin(j * 2.4 + t * .5) * (6 + j * 2); if (y > H - 30) break; A.globalAlpha = .5 - j * .016; A.lineWidth = 2; A.beginPath(); A.moveTo(x - w, y); A.lineTo(x + w, y); A.stroke(); } A.globalAlpha = 1;
    A.fillStyle = "#8a6248"; A.fillRect(0, H - 25, W, 25); A.fillStyle = "#b98a66"; A.fillRect(0, H - 25, W, 6); A.fillStyle = "rgba(50,30,20,.35)"; for (let x = 0; x < W; x += 62) A.fillRect(x, H - 25, 2, 25); bright = true;
  }
};

function step(dt) {
  t += dt; rollView(dt); think(dt); stepFx(dt);
  M.vx += (clamp((M.goal - M.x) * 5, -620, 620) - M.vx) * Math.min(1, 9 * dt); M.x += M.vx * dt; M.roll += M.vx * dt / 26;
  M.lift += (M.up - M.lift) * Math.min(1, 6 * dt); M.tilt += (clamp(M.vx / 2600, -.15, .15) - M.tilt) * Math.min(1, 8 * dt);
  for (const a of [M.L, M.R]) { a.vx += ((a.tx - a.x) * 210 - a.vx * 27) * dt; a.vy += ((a.ty - a.y) * 210 - a.vy * 27) * dt; a.x += a.vx * dt; a.y += a.vy * dt; }
  M.squash *= Math.exp(-7 * dt); for (const b of T) if (b.hit) b.hit = b.hit < .02 ? 0 : b.hit * Math.exp(-9 * dt); if ((M.moodT -= dt) <= 0) M.mood = "ok"; if ((M.blink -= dt) < -.13) M.blink = rnd(1.8, 4.5); M.purr = Math.max(0, M.purr - dt);
  if (sayT > 0 && (sayT -= dt) <= 0) say$.style.opacity = 0;
  for (const b of T) {
    if (b.at === "done" || b.at === "shelf") continue;
    if (b.at === "held") { b.w += (b.hw - b.w) * Math.min(1, 9 * dt); b.x = (M.L.x + M.R.x) / 2 * sc - b.w / 2; b.y = (M.L.y + M.R.y) / 2 * sc - b.h / 2; b.vx = b.vy = 0; continue; }
    if (drag?.b === b && drag.on) continue;
    b.vx += ((b.tx - b.x) * 260 - b.vx * 26) * dt; b.vy += ((b.ty - b.y) * 260 - b.vy * 26) * dt; b.x += b.vx * dt; b.y += b.vy * dt;
    b.w += (b.tw - b.w) * Math.min(1, 14 * dt); b.h += (b.th - b.h) * Math.min(1, 14 * dt);
  }
  const flying = fx.find(f => f.k !== "ring"); const hy = headY() - M.fly, h = flying ? { x: flying.x, y: flying.y, w: 0, h: 0 } : job?.b || (drag?.on && drag.b) || focus, at = h ? { x: px(h.x + h.w / 2), y: px(h.y + h.h / 2) } : ptr || { x: M.x, y: hy }, dx = at.x - M.x, dy = at.y - hy, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 120);
  M.look.x += (dx / d * k * 11 - M.look.x) * Math.min(1, 9 * dt); M.look.y += (dy / d * k * 7 - M.look.y) * Math.min(1, 9 * dt);
  hearts = hearts.filter(q => (q.t += dt) < 1.3); for (const s of stars) if (s.f < 1) s.f = Math.min(1, s.f + dt / 1.3);
}
const headY = () => G - 226 - M.lift;

// ---------- drawing ----------
const rr = (x, y, w, hh, r) => { g.beginPath(); g.roundRect(x, y, w, hh, r); };
  function drawBody() {
    const sq = M.squash * 5, by = G - 128 - M.lift + sq, jig = M.purr > 0 ? Math.sin(t * 90) * 1.1 : 0, x = M.x + jig;
    // tail, with a lamp on the end
    g.save(); g.translate(x, by); g.rotate(M.tilt);
    const w = Math.sin(t * (M.mood === "happy" || M.purr ? 7 : 2.2)) * 16, dir = M.vx > 20 ? -1 : M.vx < -20 ? 1 : (M.td || 1); M.td = dir;
    g.beginPath(); g.moveTo(dir * 44, 34); g.bezierCurveTo(dir * 108, 40, dir * 70 + w, -26, dir * 104 + w, -58); g.strokeStyle = SHADE; g.lineWidth = 9; g.lineCap = "round"; g.stroke();
    g.fillStyle = LIME; g.shadowColor = LIME; g.shadowBlur = 16; g.beginPath(); g.arc(dir * 104 + w, -60, 8, 0, 7); g.fill(); g.shadowBlur = 0;
    g.restore();
    // springy leg and the ball he rolls on
    g.beginPath(); const y0 = G - 50, y1 = by + 44, n = Math.min(26, 7 + M.lift / 34);
    for (let i = 0; i <= n * 8; i++) { const k = i / (n * 8), px = x + Math.sin(k * n * 2 * Math.PI) * 13, py = y0 + (y1 - y0) * k; i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.strokeStyle = "#8f8b80"; g.lineWidth = 4; g.stroke();
    g.save(); g.translate(M.x, G - 26); g.beginPath(); g.arc(0, 0, 26, 0, 7); g.fillStyle = "#2b2f37"; g.fill(); g.strokeStyle = "#4a505c"; g.lineWidth = 2; g.stroke();
    g.clip(); g.rotate(M.roll); g.strokeStyle = LIME; g.lineWidth = 3; g.beginPath(); g.moveTo(-26, 0); g.quadraticCurveTo(0, 12, 26, 0); g.moveTo(-26, 0); g.quadraticCurveTo(0, -12, 26, 0); g.stroke(); g.restore();
    // body
    g.save(); g.translate(x, by); g.rotate(M.tilt);
    g.beginPath(); g.moveTo(-40, -46); g.bezierCurveTo(-70, -20, -72, 48, -34, 50); g.lineTo(34, 50); g.bezierCurveTo(72, 48, 70, -20, 40, -46); g.closePath(); g.fillStyle = CREAM; g.fill();
    g.save(); g.clip(); g.fillStyle = "rgba(20,22,26,.1)"; g.beginPath(); g.ellipse(34, 8, 34, 70, 0, 0, 7); g.fill(); g.restore();
    const lamp = job ? TINT[job.b.a] : LIME; g.fillStyle = INK; g.beginPath(); g.arc(0, 8, 21, 0, 7); g.fill();
    g.strokeStyle = lamp; g.lineWidth = 3; g.lineCap = "round"; const pulse = .6 + .4 * Math.sin(t * 3); g.globalAlpha = .45 + .55 * pulse;
    g.beginPath(); g.moveTo(-11, 8); g.lineTo(-5, 8); g.lineTo(-1, 0); g.lineTo(4, 16); g.lineTo(7, 8); g.lineTo(11, 8); g.stroke(); g.globalAlpha = 1;
    // collar and bell
    g.strokeStyle = "#ff6b5e"; g.lineWidth = 8; g.beginPath(); g.moveTo(-37, -45); g.quadraticCurveTo(0, -36, 37, -45); g.stroke();
    g.fillStyle = "#ffc857"; g.beginPath(); g.arc(0, -33, 7.5, 0, 7); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-5, -32); g.lineTo(5, -32); g.stroke();
    // head
    g.translate(0, -98 + sq * .6); g.rotate(-M.tilt * .6 + (M.mood === "sly" ? .07 : 0) + (M.purr ? Math.sin(t * 5) * .05 : 0));
    for (const s of [-1, 1]) {
      g.save(); g.scale(s, 1); g.lineJoin = "round";
      g.beginPath(); g.moveTo(24, -42); g.lineTo(56, -82 + (M.mood === "wow" ? -6 : 0)); g.lineTo(64, -28); g.closePath(); g.fillStyle = g.strokeStyle = CREAM; g.lineWidth = 9; g.fill(); g.stroke();
      g.beginPath(); g.moveTo(38, -46); g.lineTo(53, -66); g.lineTo(57, -38); g.closePath(); g.fillStyle = "#ff9d92"; g.fill(); g.restore();
    }
    rr(-72, -48, 144, 96, 40); g.fillStyle = CREAM; g.fill();
    rr(-58, -36, 116, 70, 28); g.fillStyle = "#101318"; g.fill();
    g.save(); g.clip(); g.fillStyle = "rgba(255,255,255,.05)"; g.beginPath(); g.moveTo(-58, -36); g.lineTo(6, -36); g.lineTo(-40, 34); g.lineTo(-58, 34); g.fill(); g.restore();
    face();
    g.strokeStyle = SHADE; g.lineWidth = 2.6; for (const s of [-1, 1]) for (const k of [0, 1]) { g.beginPath(); g.moveTo(s * 66, 12 + k * 11); g.lineTo(s * 92, 7 + k * 17 + Math.sin(t * 3 + k) * 1.5); g.stroke(); }
    g.restore();
  }
  function face() {
    const { x, y } = M.look; g.strokeStyle = g.fillStyle = LIME; g.lineWidth = 5; g.lineCap = "round"; g.shadowColor = LIME; g.shadowBlur = 10;
    for (const s of [-1, 1]) {
      const ex = s * 25 + x, ey = -7 + y;
      if (M.purr > 0 || M.mood === "happy") { g.beginPath(); g.arc(ex, ey + 5, 10, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); }
      else if (M.blink < 0) { g.beginPath(); g.moveTo(ex - 9, ey); g.lineTo(ex + 9, ey); g.stroke(); }
      else if (M.mood === "sly") { g.beginPath(); g.ellipse(ex, ey + 2, 10, 5, 0, 0, Math.PI); g.fill(); g.beginPath(); g.moveTo(ex - 11, ey + 1); g.lineTo(ex + 11, ey + 1); g.stroke(); }
      else { const r = M.mood === "wow" ? 13 : 10.5; g.beginPath(); g.ellipse(ex, ey, r * .82, r * 1.15, 0, 0, 7); g.fill(); g.shadowBlur = 0; g.fillStyle = "#101318"; g.beginPath(); g.ellipse(ex + x * .2, ey + y * .2, M.mood === "wow" ? 5 : 2.6, r * .75, 0, 0, 7); g.fill(); g.fillStyle = LIME; g.shadowBlur = 10; }
    }
    g.lineWidth = 3; g.beginPath(); const mx = x * .8, my = 15 + y * .6;
    if (M.mood === "wow") g.ellipse(mx, my + 2, 4, 5, 0, 0, 7); else { g.moveTo(mx - 10, my); g.quadraticCurveTo(mx - 5, my + 7, mx, my); g.quadraticCurveTo(mx + 5, my + 7, mx + 10, my); }
    g.stroke(); g.shadowBlur = 0;
  }
  function arm(sx, sy, a, side) { const g = top;
    let mx = (sx + a.x) / 2 + side * 26, my = Math.max(sy, a.y) + 34 - Math.min(30, Math.hypot(a.x - sx, a.y - sy) / 7); if (job?.b.at === "held") my = Math.max(my, a.y + px(job.b.h) + 26);
    const path = () => { g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(mx, my, a.x, a.y); };
    g.lineCap = "butt"; path(); g.strokeStyle = SHADE; g.lineWidth = 15; g.stroke();
    g.setLineDash([2.5, 6]); path(); g.strokeStyle = "#8f8b80"; g.stroke(); g.setLineDash([]);
    g.beginPath(); g.arc(a.x, a.y, 16, 0, 7); g.fillStyle = CREAM; g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
    g.fillStyle = "#ff9d92"; g.beginPath(); g.ellipse(a.x, a.y + 4, 6, 4.6, 0, 0, 7); g.fill();
    for (const k of [-1, 0, 1]) { g.beginPath(); g.arc(a.x + k * 6.5, a.y - 5 - (k ? 0 : 2), 2.5, 0, 7); g.fill(); }
  }
function props() { // what Meow holds during a trick
  if (!trick) return; const c = top, q = trick.t;
  if (trick.k === "juggle") for (let i = 0; i < 4; i++) { const p = (q * .75 + i / 4) % 1, a = p < .62 ? p / .62 : 1 - (p - .62) / .38, x = M.x - 74 + 148 * a, y = headY() + 78 - (p < .62 ? Math.sin(a * Math.PI) * 235 : Math.sin(a * Math.PI) * 24); c.save(); c.translate(x, y); c.rotate(q * 4 + i); c.fillStyle = Object.values(TINT)[i]; c.beginPath(); c.roundRect(-16, -16, 32, 32, 7); c.fill(); c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(-13, -15, 26, 4); c.restore(); }
  if (trick.k === "fish" && q < 2.5) { const f = clamp(q / 1.15, 0, 1), y = q < 1.15 ? headY() - 78 - (1 - f * f) * 460 : (M.L.y + M.R.y) / 2; c.save(); c.translate(q < 1.15 ? M.x : (M.L.x + M.R.x) / 2, y); c.rotate(q < 1.15 ? q * 5 : Math.sin(q * 26) * .16); c.fillStyle = "#6fc3d6"; c.beginPath(); c.ellipse(0, 0, 32, 15, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(-26, 0); c.lineTo(-48, -15); c.lineTo(-48, 15); c.fill(); c.fillStyle = "#3f95ab"; c.beginPath(); c.moveTo(-4, -13); c.lineTo(8, -24); c.lineTo(12, -11); c.fill(); c.fillStyle = "#fff"; c.beginPath(); c.arc(19, -4, 4.5, 0, 7); c.fill(); c.fillStyle = INK; c.beginPath(); c.arc(20, -4, 2.2, 0, 7); c.fill(); c.restore(); }
}
function draw() {
  g.setTransform(back.d, 0, 0, back.d, 0, 0); g.clearRect(0, 0, R.W, R.H);
  if (performance.now() - airT > 30) { airT = performance.now(); (SCENE[P.bg] || SCENE.galaxy)(); }
  const jolt = shake > 0 && !reduce ? `translate(${(Math.sin(t * 91) * 6 * shake * shake).toFixed(1)}px,${(Math.cos(t * 77) * 5 * shake * shake).toFixed(1)}px)` : ""; if (stage.style.transform !== jolt) stage.style.transform = jolt;
  const S = stars.map((s, i) => { const x = R.sky.x + ((i * .173 + .06) % 1) * R.sky.w, y = R.sky.y + ((i * .37 + .3) % 1) * R.sky.h, e = 1 - (1 - s.f) ** 3; return { x: s.x + (x - s.x) * e, y: s.y + (y - s.y) * e, c: TINT[s.b.a], f: s.f, r: 3.2 + s.b.min / 22, t: s.b.t }; });
  g.strokeStyle = "rgba(244,239,228,.25)"; g.lineWidth = 1; g.beginPath(); S.filter(s => s.f === 1).forEach((s, i) => (i ? g.lineTo(s.x, s.y) : g.moveTo(s.x, s.y))); g.stroke();
  for (const s of S) { g.fillStyle = s.c; g.shadowColor = s.c; g.shadowBlur = 18; g.beginPath(); g.arc(s.x, s.y, s.r * (1 + (1 - s.f) * 1.6), 0, 7); g.fill(); g.shadowBlur = 0; if (s.f === 1 && !R.phone) { g.fillStyle = bright ? "#12303f" : "#e6e1d4"; g.font = "600 13px -apple-system,system-ui,sans-serif"; g.textAlign = "center"; g.fillText(s.t.length > 24 ? s.t.slice(0, 23).trim() + "…" : s.t, clamp(s.x, 96, R.W - 80), s.y + s.r + 17); } }
    g.scale(sc, sc); g.fillStyle = `rgba(0,0,0,${.35 * Math.max(0, 1 - M.fly / 300)})`; g.beginPath(); g.ellipse(M.x, G + 3, 46, 5, 0, 0, 7); g.fill(); g.save(); g.translate(0, -M.fly); drawBody(); g.restore();
  for (const q of hearts) if (q.t > 0) { g.globalAlpha = 1 - q.t / 1.3; g.fillStyle = "#ff9d92"; g.save(); g.translate(q.x + Math.sin(q.t * 5) * 6, q.y - q.t * 60); g.beginPath(); g.moveTo(0, 6); g.bezierCurveTo(-14, -4, -6, -13, 0, -5); g.bezierCurveTo(6, -13, 14, -4, 0, 6); g.fill(); g.restore(); g.globalAlpha = 1; }
  top.setTransform(arms.d, 0, 0, arms.d, 0, 0); top.clearRect(0, 0, R.W, R.H); top.scale(sc, sc); const sy = G - 154 - M.lift; top.save(); top.translate(0, -M.fly); arm(M.x - 52, sy, M.L, -1); arm(M.x + 52, sy, M.R, 1); props(); top.restore(); drawFx();
  cal.querySelector(".roll").style.transform = `translateY(${((D0 - V) * R.k).toFixed(1)}px)`; const vw = $("#mini u"); if (vw) { vw.style.top = (V - D0) / (D1 - D0) * 100 + "%"; vw.style.height = span / (D1 - D0) * 100 + "%"; } $("#vu").hidden = V < D0 + 5; $("#vd").hidden = V > D1 - span - 5;
  for (const b of T) {
    const e = b.el; if (e.hidden = (b.at === "done" && !b.zap) || b.at === "shelf") continue;
    e.style.transform = `translate(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px)${b.at === "held" ? ` rotate(${clamp(M.vx / 130 + M.R.vy / 260 - M.L.vy / 260, -5, 5).toFixed(2)}deg)` : b.hit ? ` scale(${(1 + b.hit * .012).toFixed(4)},${(1 - Math.sin(b.hit * 5) * .06 * b.hit).toFixed(4)})` : ""}`; e.style.width = b.w.toFixed(1) + "px"; e.style.height = b.h.toFixed(1) + "px";
    e.classList.toggle("thin", b.h < 32); e.classList.toggle("up", b.at === "held" || (drag?.b === b && (drag.on || drag.ready))); e.classList.toggle("lk", b.lock); e.classList.toggle("gone", b.done && !b.zap && b.at === "day"); e.classList.toggle("cur", b === focus); e.classList.toggle("sel", b === sel); e.classList.toggle("pil", b.at !== "day"); const pl = b.plan?.step && !b.done && b.h > 46 ? `First: ${b.plan.step}` : ""; if (b.pl !== pl) { b.pl = pl; e.querySelector("em").textContent = pl; } e.style.setProperty("--l", pl ? 1 : Math.max(1, Math.floor((b.h - 6) / 18)));
    if (b.at === "day" && !(drag?.b === b && drag.on)) { const t0 = Math.max(0, R.c.y - b.y), b0 = Math.max(0, b.y + b.h - R.c.y - R.c.h), out = t0 + b0 >= b.h - 2; e.style.visibility = out ? "hidden" : ""; e.style.clipPath = t0 || b0 ? `inset(${t0.toFixed(1)}px -4px ${b0.toFixed(1)}px -4px)` : ""; } else if (e.style.clipPath || e.style.visibility) e.style.clipPath = e.style.visibility = "";
    const s = b.at === "day" && !(drag?.b === b && drag.on) ? clock(b.start) : dur(b.min), m = e.querySelector("small"); if (m.textContent !== s) { m.textContent = s; } const lab = s + b.lock + b.done; if (b.lab !== lab) { b.lab = lab; e.setAttribute("aria-label", `${b.t}, ${dur(b.min)}${b.at === "day" ? `, at ${clock(b.start)}` : ", in the pile"}${b.lock ? ", locked" : ""}${b.done ? ", done" : ""}`); }
  }
  if (!drag?.on) { const go = job && job.to != null && job.b.at === "held"; ghost.hidden = !go; if (go) { Object.assign(ghost.style, { left: R.c.x + 4 + "px", top: R.c.y + (job.to - V) * R.k + "px", width: R.c.w - 8 + "px", height: job.b.min * R.k + "px" }); ghost.textContent = clock(job.to); } }
  say$.style.left = clamp(M.x * sc, 125, R.W - 125) + "px"; say$.style.top = Math.max(60, (headY() - M.fly - 96 - (trick?.k === "stretch" || focus?.k === "stretch" ? 62 : trick?.k === "fish" && trick.t < 1.4 ? 26 : 0)) * sc) + "px";
}

// ---------- you ----------
const at = e => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
const slotAt = (y, b) => clamp(Math.round((V + (y - R.c.y) / R.k) / SNAP) * SNAP, D0, D1 - b.min);
const overCal = p => p.x > R.c.x - 30 && p.y > R.c.y - 20 && p.y < R.c.y + R.c.h + 20;
stage.addEventListener("pointerdown", e => {
  const b = e.target.closest?.(".blk")?._b, p = at(e); if (e.button) return;
  if (!b) { if (Math.hypot(p.x - M.x * sc, p.y - headY() * sc) < 90 * sc) meow(); else close(); return; }
  if (e.target.closest(".ck")) { b.done ? revive(b) : b.at === "day" && finish(b); return; }
  if (b.fix || b.done || focus) { if (b.done && !b.fix) open(b); return; } drag = { b, dx: p.x - b.x, dy: p.y - b.y, x: p.x, y: p.y, on: false, touch: e.pointerType === "touch" };
  if (drag.touch) { const d = drag; setTimeout(() => { if (drag === d) { d.ready = true; b.el.classList.add("up"); navigator.vibrate?.(12); } }, 230); } else b.el.setPointerCapture(e.pointerId);
});
let rub = 0;
stage.addEventListener("pointermove", e => {
  const p = at(e), o = ptr; ptr = { x: px(p.x), y: px(p.y) };
  if (!drag) { if (o && Math.hypot(ptr.x - M.x, ptr.y - headY()) < 80 && (rub += Math.hypot(ptr.x - o.x, ptr.y - o.y)) > 260) { rub = 0; if (M.purr <= 0) { say("Purrrrrr."); tone("purr"); } M.purr = 1.1; hearts.push({ x: M.x + rnd(-50, 50), y: headY() - 50, t: 0 }); } return; }
  if (drag.touch && !drag.ready) return; // on a phone, press and hold to pick a block up; a swipe still scrolls
  const b = drag.b;
  if (!drag.on) { if (Math.hypot(p.x - drag.x, p.y - drag.y) < 5) return; if (b.at === "held") { letGo(); say("Hey! I had that one."); feel("wow", 1.3); } else if (job?.b === b) letGo(); drag.on = true; drag.from = b.at; close(); }
  if (b.at === "pile" || R.phone) drag.dy = Math.min(drag.dy, b.h); b.x = p.x - drag.dx; b.y = p.y - drag.dy; b.vx = b.vy = 0;
  const over = overCal({ x: b.x + b.w / 2, y: b.y + 8 }) || overCal(p); ghost.hidden = !over;
  if (over && p.y < R.c.y + 26) VT = Math.max(D0, VT - 8); if (over && p.y > R.c.y + R.c.h - 26) VT = Math.min(D1 - span, VT + 8);
  if (over) { const s = slotAt(b.y, b); Object.assign(ghost.style, { left: R.c.x + 4 + "px", top: R.c.y + (s - V) * R.k + "px", width: R.c.w - 8 + "px", height: b.min * R.k + "px" }); ghost.textContent = `${clock(s)} – ${clock(s + b.min)}`; drag.s = s; } else drag.s = null;
});
const up = () => {
  const d = drag; drag = null; ghost.hidden = true; if (!d) return; layout(); const b = d.b;
  if (!d.on) { open(b); return; }
  d.click = Date.now(); save();
  if (d.s != null) { if (put(b, d.s)) { b.hand = true; b.hit = 1; tone("thunk"); if (!full.size) say(pick(["Good spot.", `${clock(b.start)} it is.`, "I'd have put it there too."])); } else say("That won't fit there."); }
  else { b.at = "pile"; full.delete(b.id); if (d.from === "day") { full.add(b.id); say("Okay, not today. I'll leave it in the pile."); } }
  wait = .8; layout();
};
stage.addEventListener("touchmove", e => { if (drag?.ready) e.preventDefault(); }, { passive: false });
stage.addEventListener("contextmenu", e => e.preventDefault());
stage.addEventListener("pointerup", up);
stage.addEventListener("pointercancel", () => { drag = null; ghost.hidden = true; layout(); });
stage.addEventListener("click", e => { const b = e.target.closest?.(".blk")?._b; if (b && !b.fix && e.detail === 0 && (!focus || b === focus)) open(b); }); // keyboard
function meow() { feel("happy", 1.2); M.squash = 1.3; tone("meow"); hearts.push({ x: M.x + 60, y: headY() - 40, t: 0 }); say(pick(["Meow.", "One block at a time.", "What are we stacking next?", "Beep. I mean, meow."])); }

function open(b) {
  sel = b; const day = b.at === "day"; card.hidden = false;
  if (b.done) { card.innerHTML = `<button class="x" data-k="close" aria-label="Close">×</button><h2></h2><p>Done. It keeps its place on the calendar so you can see where the day went.</p><div class="r"><button class="b go" data-k="revive">Bring it back</button><button class="b" data-k="sweep">Clear it away</button></div>`; card.querySelector("h2").textContent = b.t; return; }
  card.innerHTML = `<button class="x" data-k="close" aria-label="Close">×</button><h2></h2><p></p><div class="r">${day ? `<button class="b go" data-k="start">${b.k === "breathe" || b.k === "stretch" ? "Start with Meow" : b.k === "shutdown" ? "Wind down with Meow" : b.k ? "Start the timer" : "Land on it"}</button>${b.k ? "" : `<button class="b" data-k="time">Just start the timer</button>`}` : `<button class="b go" data-k="place">Hand it to Meow</button>`}<button class="b" data-k="done">Done</button>
    <span class="len"><button class="b" data-k="less" aria-label="15 minutes less">−</button><span>${dur(b.min)}</span><button class="b" data-k="more" aria-label="15 minutes more">+</button></span>
    ${day ? `<button class="b" data-k="up">Earlier</button><button class="b" data-k="down">Later</button><button class="b" data-k="lock">${b.lock ? "Unlock" : "Lock"}</button><button class="b" data-k="out">Not today</button>` : ""}</div>`;
  if (b.k === "intend" || b.k === "reflect") { const x = document.createElement("textarea"); x.placeholder = b.k === "intend" ? "Today I want to…" : "What went well? What can wait?"; x.setAttribute("aria-label", b.t); x.value = P.notes[b.k] || ""; x.maxLength = 1000; x.oninput = () => { P.notes[b.k] = x.value; keep(); }; card.querySelector(".r").before(x); }
  card.querySelector("h2").textContent = b.t; card.querySelector("p").textContent = `${b.a}${b.chat ? " · sent from Claude" : ""}${day ? ` · ${clock(b.start)} to ${clock(b.start + b.min)}` : " · in the pile"}${b.roll ? " · from yesterday" : ""}. ${b.real && b.est === clamp(Math.ceil(b.real / 15) * 15, 15, 180) ? `These usually take you ${dur(b.real)}. ` : ""}${b.s}`;
  if (b.habits?.length) { const x = document.createElement("div"); x.className = "pick habits"; x.innerHTML = b.habits.map((h, i) => `<label><input type="checkbox" data-h="${i}" ${h.done ? "checked" : ""} ${AHEAD ? "disabled" : ""}><span>${esc(h.name)}</span></label>`).join(""); x.onchange = e => tickHabit(b.habits[e.target.dataset.h], e.target.checked); card.querySelector(".r").before(x); }
  if (b.plan) { const x = document.createElement("p"); x.className = "say"; x.textContent = planLine(b); card.querySelector(".r").before(x); }
  if (b.link) { const x = document.createElement("a"); x.className = "b"; x.href = b.link; x.target = "_blank"; x.rel = "noopener"; x.textContent = "Open it"; x.style.cssText = "display:inline-flex;align-items:center;text-decoration:none"; card.querySelector(".r").append(x); }
}
function close() { card.hidden = true; sel = null; }
card.addEventListener("click", e => {
  const k = e.target.dataset.k, b = sel; if (!k) return; if (k === "close") return close();
  if (k === "start") { close(); return b.k === "shutdown" ? windDown() : b.k ? begin(b) : land(b); }
  if (k === "time") { close(); return begin(b); }
  if (k === "done") { close(); return finish(b); }
  if (k === "revive") { close(); return revive(b); }
  if (k === "sweep") { close(); save(); b.at = "done"; return layout(); }
  if (k === "place") { close(); full.delete(b.id); letGo(); const s = firstFree(b.min); if (s == null) { full.add(b.id); say("The day's full. This one waits."); feel("wow", 1.3); } else if (reduce) { save(); put(b, s); b.hand = true; } else { job = carry(b, s); job.keep = true; M.stuck = 0; } layout(); return; }
  save(); if (job?.b === b) letGo(); if (k === "lock") b.lock = !b.lock; else if (k !== "out" && b.at === "day") b.hand = true;
  if (k === "less" || k === "more") { b.min = clamp(b.min + (k === "more" ? 15 : -15), 15, 180); if (b.at === "day") put(b, b.start); }
  if (k === "up") put(b, b.start - SNAP); if (k === "down") put(b, b.start + SNAP); if (k === "out") { b.at = "pile"; b.lock = b.hand = false; full.add(b.id); close(); }
  layout(); if (sel) { open(b); card.querySelector(`[data-k=${k}]`)?.focus(); }
});
addEventListener("keydown", e => { if (e.key === "Escape") { close(); shut(); if (F) quit(); } });

// ---------- work timer ----------
const tm = { mode: "work", run: false, end: 0, left: 0, len: 0, round: 0 }, [, brk0] = P.kind.split("/").map(Number); let rest = brk0;
const NAME = { work: "Work", break: "Short break", long: "Long break", care: "Recharge" }, HUE = { work: "#ff8a6b", break: "#8CC9A2", long: "#8CC9A2", care: "#BDAAE6" };
const setT = (mode, min) => { tm.mode = mode; tm.len = tm.left = min * 60000; tm.run = false; };
const startT = () => { tm.end = Date.now() + tm.left; tm.run = true; }, pauseT = () => { tm.left = Math.max(0, tm.end - Date.now()); tm.run = false; };
function showT() {
  const l = Math.ceil((tm.run ? Math.max(0, tm.end - Date.now()) : tm.left) / 1000), s = `${Math.floor(l / 60)}:${String(l % 60).padStart(2, "0")}`; if ($("#clk").textContent !== s) $("#clk").textContent = s;
  $("#arc").setAttribute("stroke-dasharray", `${(100 * l * 1000 / tm.len).toFixed(2)} 100`); $("#tmr").style.setProperty("--c", HUE[tm.mode]);
  const n = focus && tm.mode !== "break" && tm.mode !== "long" ? focus.t : tm.mode === "work" && !tm.run && tm.left === tm.len ? "Work timer" : NAME[tm.mode]; if ($("#tl").textContent !== n) $("#tl").textContent = n;
  const g = tm.run ? "Pause" : tm.left < tm.len ? "Resume" : "Start"; if ($("#tgo").textContent !== g) $("#tgo").textContent = g; $("#tskip").textContent = focus || !rest ? "Stop" : "Skip"; $("#tskip").disabled = !focus && !tm.run && tm.left === tm.len && tm.mode === "work";
  const d = rest ? [0, 1, 2, 3].map(i => `<i class="${i < (tm.mode === "long" ? 4 : tm.round % 4) ? "on" : ""}"></i>`).join("") : ""; if ($("#dots").innerHTML !== d) $("#dots").innerHTML = d;
}
function endFocus() { focus = null; stage.classList.remove("focus"); }
function next(rang) {
  const m = tm.mode, was = focus;
  if (m === "care") { const b = focus; endFocus(); setT("work", P.work); if (rang) doTrick("Nicely done. Check it off when you're ready."); return b; }
  if (m === "work") { if (rang) tm.round++; if (rest) { const long = tm.round && tm.round % 4 === 0; endFocus(); setT(long ? "long" : "break", long ? rest * 3 : rest); startT(); if (rang) doTrick(); else say("Break time. Paws up."); if (rang && was) later = was; } else { endFocus(); setT("work", P.work); if (rang) doTrick(); if (rang && was) later = was; } }
  else { setT("work", P.work); if (rang) doTrick("Break's over. Press Start when you're ready."); }
}
let tick = Date.now();
setInterval(() => { const n = Date.now(); if (tm.run && tm.mode === "work" && focus && !focus.k) focus.spent = (focus.spent || 0) + Math.max(0, Math.min(n, tm.end) - tick); tick = n; }, 200); // the quiet stopwatch
// A block timed for three minutes or more teaches Meow how long that kind of work takes.
function learn(b, back) {
  const m = Math.round((b.spent || 0) / 6e4); if (!LIVE || AHEAD || !b.src || !b.kind || m < 3) return; const per = Math.max(1, Math.round(m / (b.many || 1)));
  times = times.filter(x => !(x.id === b.src && x.d === DAY)); if (!back) times.push({ k: b.kind, m: per, e: b.est, d: DAY, id: b.src });
  api("/api/meow/time", { method: "POST", body: { id: b.src, date: DAY, k: b.kind, m: back ? null : per, e: b.est } }).catch(() => { /* it still counts here until the next load */ });
}
setInterval(() => { if (tm.run && Date.now() >= tm.end) { tone("chime", true); next(true); if (reduce && later) { const b = later; later = null; checkIn(b); } } showT(); }, 250);
setInterval(() => { const n = nowMin(); if (n !== NOW) { NOW = n; nowLine(); showTip(); } if (LIVE && (AHEAD ? today() >= DAY : today() !== DAY) && !tm.run && !F) location.reload(); }, 15000);
$("#tgo").onclick = () => { try { (ac ||= new (window.AudioContext || window.webkitAudioContext)()).resume(); } catch { /* no sound here */ } if (tm.run) pauseT(); else { startT(); if (tm.mode === "work" && !focus) say("Clock's running. I'll tell you when."); } showT(); };
$("#tskip").onclick = () => { if (focus || !rest) { endFocus(); setT("work", P.work); say("Timer stopped."); layout(); } else next(false); showT(); };
$("#tkind").value = P.kind; $("#tkind").onchange = e => { P.kind = e.target.value; [P.work, rest] = P.kind.split("/").map(Number); keep(); endFocus(); tm.round = 0; setT("work", P.work); showT(); };
const nudge = d => { const min = clamp((tm.mode === "work" ? P.work : tm.len / 60000) + d, 5, 120); if (tm.mode === "work") { P.work = min; keep(); } const used = tm.len - (tm.run ? tm.end - Date.now() : tm.left); tm.len = min * 60000; tm.left = Math.max(1000, tm.len - used); if (tm.run) startT(); showT(); };
$("#tless").onclick = () => nudge(-5); $("#tmore").onclick = () => nudge(5);
$("#trick").onclick = () => { if (reduce) return say("Tricks are off because your device asks for less motion."); doTrick(TRICKS[trickN % TRICKS.length][2].replace("Time's up! ", "")); };
function begin(b) {
  letGo(); running = false; focus = b; stage.classList.add("focus"); const m = { breathe: 2, stretch: 3 }[b.k]; setT(m ? "care" : "work", m || (b.a === "Routine" ? b.min : P.work)); startT(); try { (ac ||= new (window.AudioContext || window.webkitAudioContext)()).resume(); } catch { /* no sound here */ }
  M.inn = null; if (!m) say(b.plan?.step ? `First: ${b.plan.step}.` : "Just this one. I'll keep watch.", 5); if (b.at === "day") look(b.start, b.start + b.min); layout(); showT();
}
setT("work", P.work);

// ---------- done, and not done after all ----------
function finish(b) {
  if (b.done) return; if (job?.b === b) letGo(); save(); if (focus === b) { endFocus(); if (tm.mode === "care") setT("work", P.work); }
  b.done = true; b.lock = false; if (b.at !== "day") b.at = "done"; close(); if (b.at === "day") look(b.start, b.start + b.min); strike(b); learn(b); tickAll(b); layout(); showT(); sync();
}
// Checking a block off closes the task in Oggi; bringing it back opens it again.
function sync() {
  if (!LIVE) return;
  for (const b of flex) if (b.src && !b.busy && b.done !== b.closed) {
    const want = b.done; b.busy = true;
    api(`/api/item/${b.src}`, { method: "PATCH", body: { status: want ? "Closed" : "Open", dayId: brief.day.id } }).then(() => { b.closed = want; b.busy = false; if (b.done !== want) sync(); })
      .catch(() => { b.busy = false; b.done = b.closed; b.zap = false; if (b.at === "done" && !b.done) b.at = "pile"; starOff(); layout(); say(`Oggi didn't save “${b.t}”. I put it back.`, 6); });
  }
}
const starOff = () => { for (let i = stars.length; i--;) if (!stars[i].b.done) stars.splice(i, 1); };
function revive(b) { learn(b, true); untickAll(b); save(); b.done = b.zap = false; starOff(); say(`${b.t} is back.`); layout(); sync(); }

// ---------- Meow the guide ----------
// Two ideas do the work here. Landing: arrive before you start (breathe, clear the deck, one small first step).
// When-then plans: decide ahead of time when you'll start and what you'll do if something gets in the way.
const FIRST = [
  [/returns?\b|1040|\btax/i, ["open the file and list what's still missing", "enter just the first form", "read last year's return for two minutes"]],
  [/\bGE\b|G-?45|filing|payroll|941/i, ["open the first client's totals", "do one client start to finish", "line up the numbers in one place"]],
  [/invoice|\bbill/i, ["open the last invoice and copy it", "write down the amount and what it's for"]],
  [/\bcall|phone/i, ["write the one thing I need from this call, then dial", "pull up their file, then dial"]],
  [/reply|email|\btext\b|\bnote\b|answer|message/i, ["open the thread and type the first line", "write the ugly first draft without fixing it"]],
  [/compare|\bplans?\b|coverage|medicare|enroll|scope/i, ["pull up their doctors and prescriptions", "open their file and note the one question that matters"]],
  [/\bpay\b|premium|card|renew/i, ["open the payment page", "find the bill and the due date"]],
  [/lesson|study|read|italian/i, ["open the book to today's page", "review five words"]],
  [/walk|pull-?ups|workout|gym/i, ["put my shoes on", "do the first set"]],
  [/./, ["open what I need and nothing else", "write the first line, even a bad one", "work on it for just two minutes"]]
];
const firsts = b => FIRST.find(([q]) => q.test(b.t))[1];
const SNAGS = [["my phone pulls at me", "put it face down across the room until the timer rings"], ["someone calls or messages", "jot it down and get back to them at my break"], ["I don't feel like starting", "do just two minutes, then decide"], ["I get stuck", "write the question down and do the next piece"], ["I want it to be perfect", "finish an ugly first version"]];
const DECK = ["Close the tabs I don't need", "Phone face down", "Water nearby", "Open the one thing I need"];
const planLine = b => { const p = b.plan || {}; return [p.cue && p.step ? `When ${p.cue}, I'll ${p.step}.` : p.step ? `First, I'll ${p.step}.` : "", p.snag && p.then ? `If ${p.snag}, I'll ${p.then}.` : ""].filter(Boolean).join(" "); };
const gd = $("#guide"), opts = (list, v, k) => `<div class="opts" data-k="${k}">${list.map(x => `<button type="button" aria-pressed="${x === v}">${esc(x)}</button>`).join("")}</div>`;
const left = () => flex.filter(b => !b.k && !b.done && (b.at === "day" || b.at === "pile"));
const cuesFor = (b, at) => { const before = at != null && dayList().filter(o => o.fix && o.start + o.min <= at && at - o.start - o.min <= 45).pop(); return [at != null ? `it's ${clock(at)}` : "", before ? `${low(before.t)} ends` : "", "I sit down with my coffee", "I finish my last block"].filter(Boolean); };

function flow(steps, done) { running = false; letGo(); close(); shut(); F = { steps, i: 0, done }; step2(); }
function quit() { F = null; breathing = false; gd.hidden = true; layout(); }
function step2() {
  const f = F, s = f.steps[f.i](); f.s = s; breathing = !!s.breathe; M.inn = null; gd.hidden = false;
  gd.innerHTML = `<button class="x" data-g="quit" aria-label="Close">×</button>${f.steps.length > 1 ? `<div class="prog">${f.steps.map((_, i) => `<i class="${i <= f.i ? "on" : ""}"></i>`).join("")}</div>` : ""}<h2 tabindex="-1">${esc(s.h)}</h2>${s.p ? `<p>${esc(s.p)}</p>` : ""}${s.breathe ? `<div class="lung"><span>Breathe</span></div>` : ""}${s.body || ""}<div class="r">${s.next === null ? "" : `<button class="b go" data-g="next">${esc(s.next || "Next")}</button>`}${f.i ? `<button class="b" data-g="back">Back</button>` : ""}${s.skip ? `<button class="b" data-g="skip">${esc(s.skip)}</button>` : ""}</div>`;
  gd.scrollTop = 0; gd.querySelector("h2").focus({ preventScroll: true }); s.mount?.(gd); if (s.say) say(s.say, 6); if (s.breathe) { const q = gd.querySelector(".lung span"), a = Date.now(); const id = setInterval(() => { if (F !== f || f.s !== s) return clearInterval(id); q.textContent = (Date.now() - a) % 10000 < 4000 ? "In" : "Out"; }, 200); q.textContent = "In"; t = Math.ceil(t / 10) * 10; }
}
gd.addEventListener("click", e => {
  const o = e.target.closest(".opts button"); if (o && F) { const k = o.parentNode.dataset.k; o.parentNode.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b === o)); F?.s.pick?.(k, o.textContent, o); return; }
  const g = e.target.closest("[data-g]")?.dataset.g, f = F; if (!g || !f) return; if (g === "quit") return quit();
  if (g === "back") { f.i--; return step2(); } if (g === "next" && f.s.save?.() === false) return; if (F !== f) return;
  if (++f.i >= f.steps.length) { const d = f.done; quit(); d?.(); } else step2();
});
// When-then, in two small screens.
const whenThen = (get, at) => [
  () => { const b = get(), p = (b.plan ||= {}), cues = cuesFor(b, at()), st = firsts(b); p.cue ||= cues[0]; p.step ||= st[0];
    return { h: "When, then", p: `Deciding the moment and the first move now makes it much easier to start later. This is for “${b.t}”.`, say: "Small first step. Tiny, even.", skip: "Skip this",
      body: `<label for="gcue">When</label><input type="text" id="gcue" maxlength="90" value="${esc(p.cue)}">${opts(cues, p.cue, "cue")}<label for="gstep">I'll</label><input type="text" id="gstep" maxlength="140" value="${esc(p.step)}">${opts(st, p.step, "step")}`,
      pick: (k, v) => { $(`#g${k}`).value = v; }, save: () => { p.cue = $("#gcue").value.trim(); p.step = $("#gstep").value.trim(); } }; },
  () => { const b = get(), p = (b.plan ||= {}), g = p.snag ? [p.snag, p.then] : SNAGS[0];
    return { h: "If something gets in the way", p: "Pick the likeliest one and decide your answer now.", say: "Something always comes up. Let's be ready.", skip: "Skip this",
      body: `<label for="gsnag">If</label><input type="text" id="gsnag" maxlength="90" value="${esc(g[0])}">${opts(SNAGS.map(x => x[0]), g[0], "snag")}<label for="gthen">then I'll</label><input type="text" id="gthen" maxlength="140" value="${esc(g[1])}">`,
      pick: (k, v) => { $("#gsnag").value = v; $("#gthen").value = SNAGS.find(x => x[0] === v)[1]; }, save: () => { p.snag = $("#gsnag").value.trim(); p.then = $("#gthen").value.trim(); } }; }
];
const breath = (h, p, next) => () => ({ h, p, breathe: true, next, say: "With me." });

// 1. Land the day
function dayFlow() {
  const S = { energy: P.energy || "Steady", one: null };
  const why = b => [b.carries >= 7 ? `It's been carried ${b.carries} days.` : "", b.d >= 3 ? "It's the heaviest one, so it's best early." : b.p === Math.min(...left().map(x => x.p)) ? "It's first on your list." : "", `${dur(b.min)}.`].filter(Boolean).join(" ");
  const best = () => left().sort((a, b) => (S.energy === "Low" ? (a.min > 60) - (b.min > 60) || a.p - b.p : S.energy === "High" ? b.d - a.d || a.p - b.p : a.p - b.p)).slice(0, 3);
  const slot = () => { if (!S.one) return null; const was = [S.one.want, S.one.one]; Object.assign(S.one, { want: from0() + (S.energy === "Low" ? 30 : 0), one: true }); const s = plan().get(S.one); return s ?? (S.one.at === "day" ? S.one.start : null); };
  if (!left().length) { say("Nothing on the pile. Add some blocks first."); return; }
  flow([
    breath("Land first", "Three slow breaths. Feet on the floor, shoulders down. Nothing to do yet.", "I'm here"),
    () => ({ h: AHEAD ? `How will your energy be ${WHEN}?` : "How's your energy?", p: "I'll stack the day to match it.", body: opts(["Low", "Steady", "High"], S.energy, "energy"), pick: (k, v) => { S.energy = v; S.one = null; $("#gwhy").textContent = W[v]; }, mount: g => { g.querySelector(".opts").insertAdjacentHTML("afterend", `<p class="say" id="gwhy">${W[S.energy]}</p>`); },
      save: () => { P.energy = S.energy; keep(); $("#order").value = { Low: "easy", Steady: "pri", High: "frog" }[S.energy]; on.add("Recharge"); rain(flex.filter(b => b.a === "Recharge" && b.k !== "intend" && b.at === "shelf" && !b.done)); } }),
    () => { const L = best(); if (!L.includes(S.one)) S.one = L[0]; return { h: `If only one thing gets done ${WHEN}`, p: "I'd pick the first one. You know better than I do.", say: `What would make ${WHEN === "today" || WHEN === "tomorrow" ? WHEN : "that day"} a good day?`, body: `<div class="pick">${L.map((b, i) => `<button type="button" data-i="${i}" aria-pressed="${b === S.one}"><i style="background:${TINT[b.a]}"></i><span>${esc(b.t)}</span><small>${esc(why(b))}</small></button>`).join("")}</div>`,
      mount: g => g.querySelectorAll("[data-i]").forEach(x => (x.onclick = () => { S.one = L[x.dataset.i]; g.querySelectorAll("[data-i]").forEach(y => y.setAttribute("aria-pressed", y === x)); })), save: () => { for (const b of flex) b.one = false; } }; },
    ...whenThen(() => S.one, slot),
    () => ({ h: "Here's your day", p: "Say it once in your head, then I'll stack around it.", say: "Good plan. Let's go.", body: `<p class="say"><b>${esc(S.one.t)}</b><br>${esc(planLine(S.one) || "First things first.")}</p><p>${{ Low: "Easy wins first, with room to breathe.", Steady: "Your list in order, with breathers in between.", High: "The hard ones first, while you've got it." }[S.energy]}</p>`, next: "Stack my day" })
  ], () => {
    slot(); landed = true; for (const b of flex) if (b.k === "intend" && b.at !== "day") { b.at = "done"; b.done = true; }
    const line = `The one: ${S.one.t}. ${planLine(S.one)}`.trim(); P.notes.intend = line; P.landed = DAY; keep(); intent = line;
    if (LIVE && brief?.day?.date === DAY) { const old = brief.day.intentions || ""; const text = old ? `${old}\n${line}` : line; api(`/api/day/${brief.day.id}`, { method: "PATCH", body: { intentions: text } }).then(() => (brief.day.intentions = text)).catch(() => say("Your plan's here, but Oggi didn't save the intention.", 6)); }
    go(false);
  });
}
const W = { Low: "Easy wins first to get moving, and extra room to breathe.", Steady: "Your list in order, with breathers in between.", High: "The hard ones first, while you've got it." };

// 2. Land on one block
function land(b) {
  let ticks = new Set();
  flow([
    () => ({ h: "Clear the deck", p: `Next up: “${b.t}”. Tick what's done, skip what doesn't matter.`, say: "Make some room.", body: `<div class="pick">${DECK.map((x, i) => `<label><input type="checkbox" data-c="${i}" ${ticks.has(i) ? "checked" : ""}><span>${x}</span></label>`).join("")}</div>`, mount: g => g.querySelectorAll("[data-c]").forEach(x => (x.onchange = () => { x.checked ? ticks.add(+x.dataset.c) : ticks.delete(+x.dataset.c); if (ticks.size === DECK.length) { say("Clean desk. Nice."); feel("happy", 1.5); } })) }),
    breath("One slow minute", "In through the nose, longer out. You can move on whenever you're ready.", "I'm ready"),
    () => { const p = (b.plan ||= {}), st = firsts(b); p.step ||= st[0]; return { h: "Your first two minutes", p: "Make it so small it's hard to say no to.", say: "Just the first two minutes.", body: `<label for="gstep">First, I'll</label><input type="text" id="gstep" maxlength="140" value="${esc(p.step)}">${opts(st, p.step, "step")}${p.snag ? `<p class="say">${esc(`If ${p.snag}, I'll ${p.then}.`)}</p>` : `<label>If something pulls at me</label>${opts(SNAGS.slice(0, 4).map(x => x[0]), "", "snag")}<p class="say" id="gans" hidden></p>`}`, next: `Start ${P.work} minutes`,
      pick: (k, v) => { if (k === "step") $("#gstep").value = v; else { [p.snag, p.then] = SNAGS.find(x => x[0] === v); $("#gans").hidden = false; $("#gans").textContent = `then I'll ${p.then}.`; } }, save: () => { p.step = $("#gstep").value.trim(); } }; }
  ], () => begin(b));
}

// 3. Time's up: how did it go?
function checkIn(b) {
  const easy = () => left().filter(o => o !== b).sort((x, y) => x.min - y.min || x.d - y.d)[0];
  const act = (h, small, fn) => ({ h, small, fn }), list = L => ({ body: `<div class="pick">${L.map((x, i) => `<button type="button" data-i="${i}"><i style="background:${TINT[b.a]}"></i><span>${esc(x.h)}</span><small>${esc(x.small)}</small></button>`).join("")}</div>`, next: null, mount: g => g.querySelectorAll("[data-i]").forEach(x => (x.onclick = () => L[x.dataset.i].fn())) });
  const e = easy();
  flow([
    () => ({ h: "How did that go?", p: b.t, say: "Tell me straight.", ...list([
      act("It's done", "I'll clear it off the calendar.", () => { quit(); finish(b); }),
      act("I need more time", `I'll add ${P.work > 30 ? 30 : 15} minutes and move the rest along.`, () => { quit(); save(); b.min = Math.min(180, b.min + (P.work > 30 ? 30 : 15)); if (b.at === "day") put(b, b.start); say("More time, no problem. Take your break first."); layout(); }),
      act("I'm stuck", "Let's find another way in.", () => { F.i = 1; step2(); })]) }),
    () => ({ h: "Stuck is normal", p: "Pick one. Any of them counts as moving.", say: "Let's make it smaller.", ...list([
      act("Shrink it to ten minutes", `Only this: ${firsts(b).at(-1)}.`, () => { quit(); (b.plan ||= {}).step = firsts(b).at(-1); begin(b); setT("work", 10); startT(); showT(); }),
      ...(e ? [act("Take an easy win first", `${e.t}, ${dur(e.min)}.`, () => { quit(); setT("work", P.work); land(e); })] : []),
      act("Move it to later today", "I'll find it a fresh spot.", () => { quit(); save(); b.hand = b.lock = false; b.one = true; b.want = Math.min(D1 - b.min, NOW + 150); say("Later it is."); go(false); }),
      act("Think it through with Claude", "Opens a new chat with this task in it.", () => { quit(); const a = document.createElement("a"); a.href = "https://claude.ai/new?q=" + encodeURIComponent(`I'm stuck on this task: ${b.t}. ${b.s} Ask me one question at a time to find what's blocking me, then give me a first step I can do in ten minutes.`); a.target = "_blank"; a.rel = "noopener"; document.body.append(a); a.click(); a.remove(); })]) })
  ]);
}

// 4. Wind down
function windDown() {
  const done = T.filter(b => b.done && !b.k), rest = left(), send = new Set(rest.map(b => b.id)); let first = null, good = P.notes.reflect || "", cue = "I sit down with my coffee";
  flow([
    () => ({ h: "Look what you did", p: done.length ? `${done.length} ${done.length > 1 ? "stars" : "star"} today: ${done.slice(0, 5).map(b => b.t).join("; ")}.` : "No stars yet, and that's all right. Showing up counts.", say: done.length ? "Look at that sky." : "Some days are like that.", body: `<label for="ggood">What went well?</label><textarea id="ggood" maxlength="600" placeholder="One line is plenty">${esc(good)}</textarea>`, save: () => { good = $("#ggood").value.trim(); P.notes.reflect = good; keep(); } }),
    ...(rest.length ? [
      () => ({ h: "What can wait until tomorrow?", p: `Checked ones ${LIVE ? "move to tomorrow in Oggi" : "come off today"}. Uncheck anything you still want tonight.`, say: "You can put these down now.", body: `<div class="pick">${rest.map(b => `<label><input type="checkbox" data-c="${b.id}" ${send.has(b.id) ? "checked" : ""}><span>${esc(b.t)}</span></label>`).join("")}</div>`, mount: g => g.querySelectorAll("[data-c]").forEach(x => (x.onchange = () => (x.checked ? send.add(+x.dataset.c) : send.delete(+x.dataset.c)))) }),
      () => { const L = rest.filter(b => send.has(b.id)).sort((a, b) => a.p - b.p).slice(0, 4); first ??= L[0]; return { h: "Tomorrow's first move", p: "Decide it tonight and tomorrow starts itself.", body: L.length ? `<label>When ${esc(cue)}, I'll start with</label><div class="pick">${L.map((b, i) => `<button type="button" data-i="${i}" aria-pressed="${b === first}"><i style="background:${TINT[b.a]}"></i><span>${esc(b.t)}</span><small>${esc(firsts(b)[0])}</small></button>`).join("")}</div>` : `<p class="say">Nothing's moving to tomorrow. A clean slate.</p>`, mount: g => g.querySelectorAll("[data-i]").forEach(x => (x.onclick = () => { first = L[x.dataset.i]; g.querySelectorAll("[data-i]").forEach(y => y.setAttribute("aria-pressed", y === x)); })) }; }] : []),
    () => ({ h: "Close the day", p: "A few long breaths out. The list is written down, so you don't have to hold it.", breathe: true, say: "I've got it from here.", next: "Good night, Meow" })
  ], () => {
    save(); const move = rest.filter(b => send.has(b.id)); for (const b of move) { b.at = "shelf"; b.lock = b.hand = b.one = false; b.off = true; } if (first) first.p = -101; for (const b of flex) if (b.k && b.a !== "Routine" && b.at !== "shelf" && !b.done) b.at = "shelf"; P.closed = DAY; keep(); feel("happy", 5); tone("purr"); M.purr = 2; say("Good work today. Rest well.", 6); layout();
    if (LIVE && brief?.day) { const text = [good && `Went well: ${good}${/[.!?]$/.test(good) ? "" : "."}`, first && send.has(first.id) && `Tomorrow, when ${cue}, I'll start with ${first.t}.`].filter(Boolean).join(" ");
      (async () => { // one at a time, so each line lands in the day's edit list
        for (const b of move) if (b.src) await api(`/api/item/${b.src}`, { method: "PATCH", body: { decision: "Tomorrow", dayId: brief.day.id } });
        if (text && brief.day.date === DAY) await api(`/api/day/${brief.day.id}`, { method: "PATCH", body: { log: [brief.day.log, text].filter(Boolean).join(" ") } });
      })().catch(() => say("Oggi didn't save all of that. Check your list in Today.", 7)); }
  });
}
const menu = () => flow([() => { const cur = dayList().find(b => !b.fix && !b.done && !b.k && b.start + b.min > NOW) || queue().find(b => !b.k), L = AHEAD ? [["Plan the day", `Breathe, guess your energy, pick the one thing for ${dayText}, make a when-then plan.`, dayFlow]] : [["Land the day", "Two minutes: breathe, check your energy, pick the one thing, make a when-then plan.", dayFlow], ...(cur ? [["Land on a block", `One minute to settle in, then the timer starts. Next: ${cur.t}.`, () => land(cur)]] : []), ["Wind down", "See your stars, decide what can wait, set up tomorrow.", windDown]];
  return { h: "What do you need right now?", say: "I'm here.", next: null, body: `<div class="pick">${L.map((x, i) => `<button type="button" data-i="${i}"><i style="background:${["#E4C06D", "#E8997A", "#BDAAE6"][x[0] === "Wind down" ? 2 : i]}"></i><span>${x[0]}</span><small>${esc(x[1])}</small></button>`).join("")}</div>`, mount: g => g.querySelectorAll("[data-i]").forEach(x => (x.onclick = () => { const f = L[x.dataset.i][2]; quit(); f(); })) }; }]);
$("#menu").onclick = menu;

// One suggestion at a time, the most useful one for this moment. "Not now" lets the next one through.
function advise() {
  const day = dayList().filter(b => !b.fix && !b.done), work = day.filter(b => !b.k), L = [], add = (k, p, go, fn) => { if (!waved.has(k)) L.push({ k, p, go, fn }); };
  if (focus) return { k: "focus", p: focus.k ? "Stay with it. I'll tell you when." : focus.plan?.snag ? `If ${focus.plan.snag}, ${focus.plan.then}.` : focus.plan?.step ? `Start here: ${focus.plan.step}.` : "One thing. Everything else can wait." };
  if (running) return { k: "run", p: "Stacking. Drag anything you'd rather have somewhere else." };
  const evening = !AHEAD && (NOW >= 17 * 60 + 30 || (!left().length && T.some(b => b.done && !b.k)));
  if (evening && P.closed !== DAY) add("wind", left().length ? "It's a good time to close the day. What's left can move to tomorrow." : "Everything's done. Let's close the day properly.", "Wind down", windDown);
  if (!AHEAD && (P.closed === DAY || NOW >= 19 * 60)) add("tmr", P.closed === DAY ? `Today's closed. Want to stack ${tmrText} while it's fresh?` : `Want to stack ${tmrText} tonight? It'll be waiting in the morning.`, "Plan tomorrow", () => (location.href = dayHref(addDay(today(), 1))));
  if (!landed && !evening && left().length) add("land", AHEAD ? `Pick the one thing for ${dayText} and a first step now. I'll stack the rest around it.` : "Before the first task, take two minutes to land. Breathe, pick the one thing, and I'll stack the rest around it.", AHEAD ? "Plan the day" : "Land the day", dayFlow);
  const missed = work.filter(b => b.start + b.min <= NOW); if (missed.length) add("missed" + missed.length, missed.length > 1 ? `${missed.length} blocks slipped past. No harm done. Want me to find them new spots?` : `“${missed[0].t}” slipped past. Want me to find it a new spot?`, "Move them", () => { save(); missed.forEach(b => { b.hand = b.lock = false; }); go(false); });
  const cur = day.find(b => b.start <= NOW + 5 && b.start + b.min > NOW); if (cur) add("cur" + cur.id, `It's time for “${cur.t}”.${cur.plan?.step ? ` First: ${cur.plan.step}.` : ""}`, cur.a === "Routine" ? "Open it" : cur.k ? "Start with Meow" : "Land on it", () => (cur.k === "intend" || cur.k === "reflect" || cur.a === "Routine" ? open(cur) : cur.k ? begin(cur) : land(cur)));
  const over = queue().filter(b => full.has(b.id) && !b.k); if (over.length) add("over" + over.length, `${over.length > 1 ? `${over.length} blocks don't` : `“${over[0].t}” doesn't`} fit ${WHEN}, and that's useful to know now. Put ${over.length > 1 ? "them" : "it"} away so ${over.length > 1 ? "they stop" : "it stops"} nagging?`, "Put away", () => { save(); over.forEach(b => (b.at = "shelf")); say("Out of sight. They're still on your list."); layout(); });
  const old = left().find(b => b.carries >= 10 && b.min > 15); if (old) add("old" + old.id, `“${old.t}” has been carried ${old.carries} days. A 15-minute start might be all it needs.`, "Make it 15 minutes", () => { save(); old.min = 15; (old.plan ||= {}).step = firsts(old)[0]; say(`Just this: ${old.plan.step}.`, 5); old.at === "day" || dayList().some(b => !b.fix) ? go(false) : layout(); });
  if (work.reduce((n, b) => n + b.min, 0) >= 180 && !flex.some(b => b.a === "Recharge" && b.k !== "intend" && (b.at !== "shelf" || b.done))) add("rest", "That's a lot of work with no breather in it. Let me save you a few.", "Add recharge", () => { on.has("Recharge") && on.delete("Recharge"); $('[data-a="Recharge"]').click(); });
  const nx = work.find(b => b.start > NOW && !b.plan?.cue); if (nx) add("plan" + nx.id, `Next is “${nx.t}” at ${clock(nx.start)}. Decide the first step now?`, "When-then plan", () => flow(whenThen(() => nx, () => nx.start), () => { say(planLine(nx) || "Got it.", 7); layout(); }));
  if (AHEAD) return L[0] || { k: "ok", p: day.length ? `${dayText} is stacked. It'll be here when the day comes.` : "Pick some blocks and I'll stack them." };
  return L[0] || { k: "ok", p: day.length ? `You're set. Next up at ${clock((day.find(b => b.start > NOW) || day[0]).start)}.` : "Pick some blocks and I'll stack them." };
}
let tipKey = "";
function showTip() {
  const a = advise(), key = a.k + a.p; if (key === tipKey) return; tipKey = key; const el = $("#tip"); el.innerHTML = `<b>Meow suggests</b><p>${esc(a.p)}</p>${a.go ? `<div class="r"><button class="b go">${esc(a.go)}</button><button class="b">Not now</button></div>` : ""}`;
  const [y, n] = el.querySelectorAll("button"); if (y) { y.onclick = () => { if (!["land", "wind"].includes(a.k)) waved.add(a.k); a.fn(); showTip(); }; n.onclick = () => { waved.add(a.k); showTip(); }; }
}
// Each day's plan is kept under its own date, so a reload brings the calendar back as it was,
// and a day stacked ahead of time is there when it comes.
let lastSig = null, keepT = 0; const idOf = b => b.src || b.k || b.key || b.t;
function persist() {
  if (!LIVE) return; clearTimeout(keepT); keepT = setTimeout(() => { try { const sg = planSig(planNow()); if (lastSig !== null && sg !== lastSig) planAt = Date.now(); lastSig = sg; localStorage.setItem(planKey(DAY), JSON.stringify({ date: DAY, made: saved?.made || today(), chat: 1, intent, sent, at: planAt, names: planNow().names, from: roll, left: leftIds(), landed, on: [...on], order: $("#order").value, blocks: Object.fromEntries(T.map(b => [idOf(b), [b.at === "held" ? b.from : b.at, b.start, b.min, b.lock, b.hand, b.done, b.plan, b.one, b.want, b.spent || 0, !!b.off]])) })); localStorage.removeItem("meowday-plan"); } catch { /* full or private */ } if (planAt) sendLeft(); }, 300);
}
// What is still open today, tomorrow's first move first, and the calendar as it stands. Told to Oggi, so the other
// device and SKY's Timeline show the same day.
const leftIds = () => flex.filter(b => b.src && !b.done && (b.off || b.at === "day" || b.at === "pile" || b.at === "held")).sort((a, b) => a.p - b.p).map(b => b.src);
const planNow = () => ({ made: saved?.made || today(), landed, on: [...on], order: $("#order").value, blocks: Object.fromEntries(flex.map(b => [idOf(b), [b.at === "held" ? b.from : b.at, b.start, b.min, b.lock, b.hand, b.done, null, b.one, b.want ?? null, Math.round((b.spent || 0) / 6e4) * 6e4, !!b.off]])), names: Object.fromEntries(flex.filter(b => b.k).map(b => [b.k, b.t])) });
let leftT = 0, sentLeft = null, planAt = saved?.at || 0; // planAt: when this plan was last changed, here or on the other device
const planSig = p => JSON.stringify([leftIds(), p.blocks]);
function sendLeft(now) {
  if (!LIVE || !brief?.day || today() > DAY) return; const plan = planNow(), s = planSig(plan); clearTimeout(leftT); if (s === sentLeft) return;
  const go = () => { sentLeft = s; plan.at = planAt; fetch("/api/meow/roll", { method: "PUT", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date: DAY, ids: AHEAD ? null : leftIds(), plan }) }).then(r => { if (!r.ok) sentLeft = null; }).catch(() => (sentLeft = null)); };
  if (now) go(); else leftT = setTimeout(go, 4000);
}
// The other device moved something while this tab was away: take its day.
async function follow() { if (!LIVE || document.hidden || tm.run || F || running || drag || !card.hidden) return; const g = await api("/api/meow").catch(() => null); if (g?.plans?.[DAY]?.at > planAt && !tm.run && !F && !running && !drag) location.reload(); }
document.addEventListener("visibilitychange", () => { if (!document.hidden) follow(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) sendLeft(true); });
let bumped = 0, intent = "", sent = 0;
function restore() {
  for (const b of T) if (b.closed) b.done = true; if (!saved) return false; landed = !!saved.landed; on.clear(); (saved.on || []).forEach(a => on.add(a)); if (!saved.chat) on.add("Claude"); if (saved.order) $("#order").value = saved.order;
  for (const b of T) { const x = saved.blocks[idOf(b)]; if (!x) continue; if (b.fresh && x[0] === "shelf" && !saved.chat) continue; if (b.fix) { b.done = !!x[5]; continue; } [b.at, , b.min, b.lock, b.hand] = x; b.start = x[1]; b.plan = x[6]; b.one = !!x[7]; if (x[8] != null) b.want = x[8]; b.spent = x[9] || 0; b.off = !!x[10]; if (b.said && !b.hand && b.at !== "day") b.min = b.est; b.done = b.src ? !!b.closed : !!x[5]; if (b.at === "done" && !b.done) b.at = "pile"; }
  if (ahead()) for (const b of flex) if (b.roll && !b.done && b.at === "shelf" && !saved.from?.ids.includes(b.src)) { b.at = "pile"; b.off = false; } // left over since this day was stacked
  for (const b of dayList()) if (!b.fix && !b.done && dayList().some(o => o !== b && (o.fix || o.id < b.id) && hits(b.start, b.start + b.min, o))) { b.at = "pile"; bumped++; } // a meeting moved onto it
  for (const b of T) if (b.done) stars.push({ b, x: 0, y: 0, f: 1 }); intent = saved.intent || ""; sent = saved.sent || 0;
  // An intention set the night before goes into Oggi once that day's brief is there.
  if (LIVE && !AHEAD && ahead() && intent && !sent && brief?.day?.date === DAY && !(brief.day.intentions || "").includes(intent)) { const text = [brief.day.intentions, intent].filter(Boolean).join("\n"); api(`/api/day/${brief.day.id}`, { method: "PATCH", body: { intentions: text } }).then(() => { brief.day.intentions = text; sent = 1; persist(); }).catch(() => { /* try again next load */ }); }
  return true;
}
$("#vu").onclick = () => (VT = clamp(VT - 180, D0, D1 - span)); $("#vd").onclick = () => (VT = clamp(VT + 180, D0, D1 - span));
stage.addEventListener("wheel", e => { const p = at(e); if (!overCal(p)) return; const v = clamp(VT + e.deltaY / R.k * .8, D0, D1 - span); if (v !== VT) { VT = v; e.preventDefault(); } }, { passive: false });
const mini = $("#mini"), jump = e => { const q = mini.getBoundingClientRect(); VT = clamp(D0 + (e.clientY - q.top) / q.height * (D1 - D0) - span / 2, D0, D1 - span); };
mini.addEventListener("pointerdown", e => { e.stopPropagation(); mini.setPointerCapture(e.pointerId); jump(e); mini.onpointermove = jump; }); for (const k of ["pointerup", "pointercancel"]) mini.addEventListener(k, () => (mini.onpointermove = null));

// ---------- scene ----------
$("#scene").onclick = () => {
  const on = (a, b) => `aria-pressed="${a === b}"`, h = [["meteor", "Meteor"], ["ship", "Starfighter"], ["mix", "Surprise me"]];
  const show = () => {
    pop("Scene", "Pick what's behind Meow, and what happens when you check off a block.", `<div class="scenes"><button data-bg="galaxy" ${on(P.bg, "galaxy")}><i style="background:radial-gradient(ellipse 34% 26% at 50% 50%,#ffe6c4,#8f6bd6 45%,transparent),linear-gradient(120deg,#1a1038,#0f2f4b)"></i>Galaxy</button><button data-bg="day" ${on(P.bg, "day")}><i style="background:radial-gradient(circle 13px at 68% 34%,#fff6c8 95%,transparent),linear-gradient(#3d94dc,#b9e2f5 74%,#4f8f4a 75%)"></i>Day</button><button data-bg="ocean" ${on(P.bg, "ocean")}><i style="background:radial-gradient(circle 11px at 40% 42%,#fffaf0 95%,transparent),linear-gradient(#8cc6d0,#ffe3bd 54%,#4fa3af 55%,#145168)"></i>Ocean</button></div>
      ${P.bg === "day" ? `<h3 id="pk">${pk()}</h3><input type="range" id="peek" min="0" max="1439" step="5" aria-label="Preview another time" value="${peek ?? new Date().getHours() * 60 + new Date().getMinutes()}"><div class="r" style="margin:4px 0 14px"><button class="b" id="live">Follow the real time</button></div>` : ""}
      <h3>When I check off a block</h3><div class="r">${h.map(([k, n]) => `<button class="b" data-how="${k}" ${on(P.how, k)}>${n}</button>`).join("")}</div>`, true);
    sheet.querySelectorAll("[data-bg]").forEach(b => b.onclick = () => { P.bg = b.dataset.bg; peek = null; keep(); show(); sheet.querySelector(`[data-bg=${P.bg}]`).focus(); });
    sheet.querySelectorAll("[data-how]").forEach(b => b.onclick = () => { P.how = b.dataset.how; keep(); show(); sheet.querySelector(`[data-how=${P.how}]`).focus(); });
    const p = $("#peek"); if (p) { p.oninput = () => { peek = +p.value; $("#pk").textContent = pk(); }; $("#live").onclick = () => { peek = null; show(); }; }
  };
  const pk = () => peek == null ? "The sky is following the real time" : `Previewing ${skyDate().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
  show();
};

function go(fresh) {
  if (focus) { endFocus(); setT("work", P.work); } trick = null; M.fly = 0; close(); letGo(); if (fresh) { full.clear(); for (const b of flex) b.hand = false; }
  if (reduce) { save(); settle(); layout(); } else { running = true; wait = .25; layout(); }
}
$("#run").onclick = () => { if (running) { running = false; letGo(); return layout(); } go(true); };
$("#undo").onclick = () => { running = false; letGo(); const s = past.pop(); if (s) { on.clear(); s[0].forEach(a => on.add(a)); T.forEach((b, i) => { if (!s[1][i]) return; b.zap = false; [b.at, b.start, b.min, b.lock, b.hand, b.done] = s[1][i]; }); starOff(); } close(); layout(); sync(); };
$("#clear").onclick = () => { if (focus) endFocus(); trick = null; M.fly = 0; running = false; letGo(); close(); save(); for (const b of flex) if (b.at === "day" && !b.lock && !b.done) { b.at = "pile"; b.hand = false; b.vx = rnd(-900, -200); b.vy = rnd(-700, -200); } full.clear(); feel("happy", 1.5); tone("meow"); say(flex.some(b => b.lock) ? "Crash! I left the locked ones alone." : "Crash! My favorite part."); layout(); };
$("#order").onchange = () => { say("New plan. Let me shuffle."); go(true); };

// ---------- add blocks: choose the kinds, Meow finds them a place ----------
$("#chips").innerHTML = AREAS.map(a => `<button class="chip" data-a="${a}" style="--c:${TINT[a]}" aria-pressed="false"><i></i>${a}<small></small></button>`).join("") + `<button class="chip" data-chat style="--c:${LIME}" aria-pressed="false" title="What you sent me from a Claude chat"><i></i>From Claude<small></small></button>`;
function chatChip() {
  save(); if (on.has("Claude")) {
    on.delete("Claude"); if (job?.b.chat && job.b.at !== "day") letGo();
    for (const b of flex) if (b.chat && b.at === "pile" && !on.has(b.a)) b.at = "shelf";
    say("From Claude put away. Anything in an area you have on stays."); return layout();
  }
  on.add("Claude"); const add = flex.filter(b => b.chat && b.at === "shelf" && !b.done); full.clear(); rain(add);
  if (!add.length) { say("Nothing waiting from Claude. New ones land here by themselves."); return layout(); }
  say(`${add.length} from Claude on the pile.`); go(false);
}
$("#chips").onclick = e => {
  if (e.target.closest("[data-chat]")) return chatChip();
  const a = e.target.closest("button")?.dataset.a; if (!a) return;
  save(); if (on.has(a)) {
    on.delete(a); if (job?.b.a === a && job.b.at !== "day") letGo();
    for (const b of flex) if (b.a === a && b.at === "pile" && !(b.chat && on.has("Claude"))) b.at = "shelf";
    say(flex.some(b => b.a === a && b.at === "day") ? `No more ${a} blocks. What's on the calendar stays.` : `${a} blocks put away.`); return layout();
  }
  on.add(a); const add = flex.filter(b => b.a === a && b.at === "shelf"); full.clear(); rain(add);
  if (add.length) say(a === "Recharge" ? "Good call. I'll save you some breathers." : `${a} blocks! ${add.length} more to place.`); go(false);
};
$("#addmore").onclick = () => { save(); const add = shelved().slice(0, 4); rain(add); say(`${add.length} more on the pile.`); if (dayList().some(b => !b.fix)) go(false); };
$("#lock").onclick = () => { letGo(); save(); for (const b of flex) if (b.at === "day" && !b.done) b.lock = true; feel("wow", .8); say("Locked. Paws off those."); layout(); };
$("#unlock").onclick = () => { save(); for (const b of flex) b.lock = false; say("Unlocked. I can move them again."); layout(); };

// ---------- send or save ----------
const sheet = $("#sheet"), SRV = "Google Calendar", COLOR = { CPA: "4", Medicare: "2", Personal: "5", Money: "9", Recharge: "1", Routine: "6" };
const cap = n => { try { return window.claude?.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null); } catch { return Promise.resolve(null); } }, mcp = cap("mcp"), dl = cap("downloads");
let shot = null, busy = false; const shut = () => { if (!busy) { sheet.hidden = true; shot && URL.revokeObjectURL(shot); shot = null; } };
const pop = (h, p, body, live) => { close(); if (!live) { running = false; letGo(); } sheet.hidden = false; sheet.innerHTML = `<button class="x" aria-label="Close">×</button><h2>${h}</h2><p>${p}</p>${body}<p id="note" role="status"></p>`; sheet.querySelector(".x").onclick = shut; };
const note = m => { const n = $("#note"); if (n) n.textContent = m; }, blocks = n => `${n} block${n === 1 ? "" : "s"}`;
const WHY = { needs_reauth: "Google Calendar needs you to sign in again. Reconnect it in Claude's settings, then send again.", server_not_connected: "Google Calendar isn't connected to Claude here.", consent_required: "You'll need to allow Google Calendar for this page first.", not_in_manifest: "Google Calendar isn't allowed for this page.", approval_required: "That needs your approval in Claude.", rate_limited: "Google asked for a short break. Try again in a minute." };
const why = e => WHY[e?.code] || (/unavailable|upstream/.test(e?.code) ? "Google didn't answer. The last block may or may not have gone in, so check your calendar before sending again." : "Google Calendar turned that down.");
const iso = (d, m) => `${d}T${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}:00`;
const evId = r => { let p = r?.structuredContent ?? r?.payload; if (typeof p === "string") try { p = JSON.parse(p); } catch { p = null; } return p?.id || p?.event?.id || p?.eventId || null; };
// In Oggi there is no calendar connection, so each block gets a ready-made Google link, or one file with all of them.
const gStamp = m => `${DAY.replace(/-/g, "")}T${String(Math.floor(m / 60)).padStart(2, "0")}${String(m % 60).padStart(2, "0")}00`;
const gLink = b => `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(b.t)}&dates=${gStamp(b.start)}/${gStamp(b.start + b.min)}&details=${encodeURIComponent([planLine(b), b.s].filter(Boolean).join("\n"))}`;
const icsText = x => String(x).replace(/[\\;,]/g, c => "\\" + c).replace(/\n/g, "\\n");
const ics = L => ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Oggi//Meow//EN", ...L.flatMap(b => ["BEGIN:VEVENT", `UID:${idOf(b).replace(/[^\w-]/g, "")}-${DAY}@oggi`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`, `DTSTART:${gStamp(b.start)}`, `DTEND:${gStamp(b.start + b.min)}`, `SUMMARY:${icsText(b.t)}`, `DESCRIPTION:${icsText([planLine(b), b.s].filter(Boolean).join("\n"))}`, "END:VEVENT"]), "END:VCALENDAR"].join("\r\n");
const saveFile = (blob, name) => { const a = document.createElement("a"), u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
$("#gcal").onclick = () => {
  const L = dayList().filter(b => !b.fix && !b.done);
  if (LIVE) { pop("Send to Google Calendar", "Tap a block to add it. Google opens with the time filled in, and you press Save. Or take the whole day as one file to import.", `<div class="glist">${L.map(b => `<a href="${esc(gLink(b))}" target="_blank" rel="noopener"><span>${esc(b.t)}</span><small>${clock(b.start)}</small></a>`).join("")}</div><div class="r"><button class="b go" id="gics">Download calendar file</button></div>`); $("#gics").onclick = () => { saveFile(new Blob([ics(L)], { type: "text/calendar" }), `meows-day-${DAY}.ics`); note("Saved. Open it to add them all."); }; return; }
  pop("Send to Google Calendar", `${blocks(L.length)} will go on your main calendar. Striped meetings and finished blocks are skipped. These are sample tasks, but the events will be real.`,
    `<div class="r"><input type="date" id="gday" aria-label="Day" value="${DAY}"><button class="b go" id="gsend">Send ${blocks(L.length)}</button><button class="b" id="gback" hidden>Take them back out</button></div>`);
  const send = $("#gsend"), backB = $("#gback"), sent = () => flex.filter(b => b.ev); backB.hidden = !sent().length;
  const lockUp = v => { busy = v; send.disabled = backB.disabled = $("#gday").disabled = v; };
  send.onclick = async () => {
    const day = $("#gday").value; if (!day) return note("Pick a day first.");
    lockUp(true); note("Connecting…"); const m = await Promise.race([mcp, new Promise(r => setTimeout(r, 15000, null))]);
    if (!m) { lockUp(false); return note("Sending works when this page is open in Claude with Google Calendar connected."); }
    let n = 0, same = 0;
    try {
      for (const b of L) {
        const sig = [day, b.start, b.min].join(); if (b.ev?.sig === sig) { same++; continue; }
        note(`Sending ${n + same + 1} of ${L.length}…`);
        if (b.ev?.id) { await m.callTool(SRV, "delete_event", { eventId: b.ev.id }); b.ev = null; } // it moved, so replace the old one
        const res = await m.callTool(SRV, "create_event", { summary: b.t, description: [planLine(b), b.s].filter(Boolean).join("\n"), startTime: iso(day, b.start), endTime: iso(day, b.start + b.min), colorId: COLOR[b.a] });
        b.ev = { id: evId(res), sig }; n++;
      }
      note(n ? `Done. ${blocks(n)} on your calendar.${same ? ` ${same} already there.` : ""}` : "Those are already on your calendar."); feel("happy", 2); tone("meow");
    } catch (e) { note(`${n ? `${blocks(n)} went in, then it stopped. ` : ""}${why(e)}`); }
    lockUp(false); backB.hidden = !sent().some(b => b.ev.id);
  };
  backB.onclick = async () => {
    lockUp(true); const m = await mcp; let n = 0;
    try { for (const b of sent()) if (b.ev.id) { note("Taking them out…"); await m.callTool(SRV, "delete_event", { eventId: b.ev.id }); b.ev = null; n++; } note(`Removed ${blocks(n)} from your calendar.`); } catch (e) { note(`${n ? `Removed ${blocks(n)}, then it stopped. ` : ""}${why(e)}`); }
    lockUp(false); backB.hidden = !sent().some(b => b.ev.id);
  };
};
function picture() {
  const W = 1080, top0 = 250, k = 2, DL = dayList(), P0 = Math.max(D0, Math.floor(Math.min(...DL.map(b => b.start)) / 60) * 60), P1 = Math.min(D1, Math.max(P0 + 480, Math.ceil(Math.max(...DL.map(b => b.start + b.min)) / 60) * 60)), H = top0 + (P1 - P0) * k + 60, cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d"), x0 = 128, w = W - x0 - 48, sans = '-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif';
  c.fillStyle = "#1c1a17"; c.fillRect(0, 0, W, H); c.fillStyle = "#f4efe4"; for (let i = 0; i < 60; i++) { c.globalAlpha = .12 + (i % 5) * .07; c.beginPath(); c.arc((i * 397) % W, (i * 211) % 230, 1 + (i % 3) * .6, 0, 7); c.fill(); } c.globalAlpha = 1;
  c.textBaseline = "alphabetic"; c.font = '600 62px Fraunces,Georgia,serif'; c.fillText(dayText, 48, 112);
  const f = dayList().filter(b => !b.fix), last = Math.max(0, ...f.map(b => b.start + b.min)); c.font = `400 28px ${sans}`; c.fillStyle = "#b9b3a5"; c.fillText(f.length ? `${dur(f.reduce((n, b) => n + b.min, 0))} stacked, done by ${clock(last)}` : "Meetings only", 48, 160);
  c.fillStyle = "rgba(12,11,9,.5)"; c.beginPath(); c.roundRect(x0, top0, w, (P1 - P0) * k, 18); c.fill();
  for (let i = 0; i <= (P1 - P0) / 60; i++) { const hh = P0 / 60 + i, y = top0 + i * 60 * k; c.strokeStyle = "rgba(244,239,228,.16)"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 + w, y); c.stroke(); c.font = `400 24px ${sans}`; c.textAlign = "right"; c.fillStyle = "#b9b3a5"; c.fillText(`${(hh + 11) % 12 + 1} ${hh < 12 ? "AM" : "PM"}`, x0 - 16, y + 8); c.textAlign = "left"; }
  for (const b of dayList()) {
    const y = top0 + (b.start - P0) * k + 2, h = b.min * k - 4; c.save(); c.beginPath(); c.roundRect(x0 + 6, y, w - 12, h, 11); c.fillStyle = b.done ? "rgba(190,190,190,.1)" : TINT[b.a]; c.fill(); if (b.done) { c.strokeStyle = "rgba(244,239,228,.35)"; c.lineWidth = 2; c.stroke(); } c.clip();
    if (b.fix && !b.done) { c.strokeStyle = "rgba(29,26,21,.07)"; c.lineWidth = 14; for (let x = -h; x < w + h; x += 40) { c.beginPath(); c.moveTo(x0 + x, y + h); c.lineTo(x0 + x + h, y); c.stroke(); } }
    if (!b.done) { c.fillStyle = "rgba(255,255,255,.3)"; c.fillRect(x0, y, w, 4); c.fillStyle = "rgba(0,0,0,.16)"; c.fillRect(x0, y + h - 5, w, 5); } c.fillStyle = b.done ? "#a5a095" : "#1d1a15"; const fs = h < 34 ? 20 : 26, ty = h < 34 ? y + h / 2 + 7 : y + 36, tm = `${clock(b.start)} – ${clock(b.start + b.min)}`;
    c.font = `500 ${fs - 2}px ${sans}`; const tw = c.measureText(tm).width; c.globalAlpha = .75; c.fillText(tm, x0 + w - 26 - tw, ty); c.globalAlpha = 1; c.font = `620 ${fs}px ${sans}`; let s = b.t; while (c.measureText(s).width > w - tw - 80 && s.length > 4) s = s.slice(0, -2).trimEnd() + "…"; c.fillText(s, x0 + 26, ty); if (b.done) c.fillRect(x0 + 26, ty - fs * .32, c.measureText(s).width, 2); c.restore();
  }
  // Meow, standing on top of the day
  const was = { ...M, L: { ...M.L }, R: { ...M.R } }, j = job; job = null; g = top = c; const z = .72; Object.assign(M, { x: 0, vx: 0, lift: 0, tilt: 0, squash: 0, purr: 0, mood: "happy", td: 1, look: { x: 0, y: 0 } }); M.L.x = -80; M.R.x = 86; M.L.y = G - 92; M.R.y = G - 128;
  c.save(); c.translate(W - 170, top0 + 1); c.scale(z, z); c.translate(0, -G); drawBody(); arm(-52, G - 154, M.L, -1); arm(52, G - 154, M.R, 1); c.restore(); g = G1; top = G2; job = j; Object.assign(M, was);
  return new Promise(r => cv.toBlob(r, "image/png"));
}
$("#png").onclick = async () => {
  const blob = await picture(), name = `meows-day-${DAY}.png`; pop("Your day as a picture", "Good for a text, a lock screen or the fridge.", `<img alt="Your day as a picture"><div class="r"><button class="b go" id="psave">Download PNG</button></div>`);
  shot = URL.createObjectURL(blob); sheet.querySelector("img").src = shot;
  $("#psave").onclick = async () => {
    const d = await Promise.race([dl, new Promise(r => setTimeout(r, 4000, null))]);
    if (!d) { if (LIVE) return saveFile(blob, name); if (!window.claude?.use) { const a = document.createElement("a"); a.href = shot; a.download = name; a.click(); } else note("Can't save from here. Press and hold the picture, or right-click it, to save it."); return; }
    try { await d.save({ filename: name, data: blob }); note("Saved."); } catch (e) { note(e?.code === "declined" ? "Okay, not saved." : "Can't save from here. Press and hold the picture, or right-click it, to save it."); }
  };
};
$("#snd").onclick = e => { sound = !sound; e.target.setAttribute("aria-pressed", sound); e.target.textContent = sound ? "Sound off" : "Sound on"; if (sound) meow(); };

// ---------- go ----------
if (LIVE) document.title = "Meow · Oggi"; const back2 = restore(); VT = V = clamp(Math.floor((LOOK() - 40) / 30) * 30, D0, D1 - 540); measure();
if (!LIVE) for (const [n, s] of [["November GE", 10 * 60], ["Reply to Ana", 13 * 60]]) { const b = T.find(b => b.t.startsWith(n)); b.at = "day"; b.start = s; } layout();
if (LIVE && back2) sentLeft = lastSig = planSig(planNow()); for (const b of T) if (b.at === "day" || b.at === "pile") Object.assign(b, { x: b.tx, y: b.ty, w: b.tw, h: b.th });
M.x = M.goal = homeX(); idle(); for (const a of [M.L, M.R]) { a.x = a.tx; a.y = a.ty; }
say(trouble || (AHEAD ? (back2 ? `Here's ${dayText} as you left it.` : `Let's stack ${dayText}. It'll be waiting for you.`) : back2 && ahead() ? `Here's the day you stacked ahead.${bumped ? ` ${bumped > 1 ? `${bumped} blocks landed` : "One block landed"} on a meeting, so ${bumped > 1 ? "they're" : "it's"} back on the pile.` : ""}` : back2 ? "Welcome back. I kept your day as you left it." : rolled.length ? `${rolled.length} rolled over from yesterday, on top of the pile. Shall we land first?` : NOW < 720 ? "Morning. Shall we land first, or just stack?" : "Hello. Shall we land first, or just stack?"), 7); layout(); showT();
let lastW = innerWidth; addEventListener("resize", () => { if (innerWidth === lastW && R.phone) return; lastW = innerWidth; measure(); layout(); });
let last = performance.now(), acc = 0;
requestAnimationFrame(function loop(n) { acc += Math.min(.05, (n - last) / 1000); last = n; while (acc >= 1 / 120) { step(1 / 120); acc -= 1 / 120; } draw(); requestAnimationFrame(loop); });
// New rows (what you send from chat, or the afternoon brief) show up without a reload.
let pulling = false;
async function pull() {
  if (!LIVE || pulling || document.hidden) return; pulling = true;
  try {
    const nb = await api(`/api/brief?d=${DAY}`), items = nb?.items || [], have = new Set(T.map(b => b.src).filter(Boolean)), add = [];
    for (const it of items) if (!have.has(it.id) && it.status !== "Closed" && keepIt(it, items)) { const b = shape(toBlock(it), T.length); T.push(b); flex.push(b); makeEl(b); add.push(b); }
    // Finished in SKY or Today: it is finished here too.
    for (const it of items) if (it.status === "Closed") { const b = flex.find(b => b.src === it.id && !b.done && !b.busy); if (b) { b.closed = true; finish(b); } }
    if (!add.length) return;
    const drop = add.filter(b => (b.chat && on.has("Claude")) || on.has(b.a));
    if (drop.length) { rain(drop); feel("wow", 1.2); tone("meow"); say(drop.length > 1 ? `${drop.length} new from Oggi. They're on the pile.` : `New from ${drop[0].chat ? "Claude" : "Oggi"}: “${drop[0].t}”. It's on the pile.`, 5); } else layout();
  } catch { /* try again next minute */ } finally { pulling = false; }
}
if (LIVE) { setInterval(pull, 60000); document.addEventListener("visibilitychange", () => { if (!document.hidden) pull(); }); }
const born = Date.now(); if (LIVE) document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - born > 15 * 6e4 && !tm.run && !F && card.hidden && sheet.hidden && !running) location.reload(); });
if (new URLSearchParams(location.search).has("test")) window.__m = { open, get vision() { return vision; }, kindOf, baseline, clientsIn, finish, revive, usual, leftIds, get times() { return times; }, T, M, past, pull, on, tm, P, stars, next, sun, settle, layout, AHEAD, DAY, from0, get bumped() { return bumped; }, set intent(v) { intent = v; }, get fx() { return fx; }, set trickN(v) { trickN = v; }, get trick() { return trick; }, set peek(v) { peek = v; airT = 0; }, plan, picture, step, draw, get job() { return job; }, get running() { return running; }, get view() { return V; }, advise, planLine, land, dayFlow, windDown, checkIn, get stage() { return F?.i; } };
})();
