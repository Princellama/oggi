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
  if (!vb.useNotion()) { mem = mem || { at: 0, page: null, months: {} }; return mem; }
  if (!fresh && cache && Date.now() - cache.at < 30_000) return cache;
  const next = { at: Date.now(), page: null, months: {} };
  for (const b of await children(await vb.keyPage())) if (b.type === "child_page" && b.child_page.title === PAGE_TITLE) next.page = b.id;
  if (next.page) for (const b of await children(next.page)) {
    if (b.type !== "code") continue;
    try { const o = JSON.parse(plain(b)); if (o.actions && o.month) next.months[o.month] = { blockId: b.id, list: o.list || [] }; } catch { /* not ours */ }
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
const fromOggi = (item, closed) => queued(async () => {
  const id = `o-${String(item.id).replace(/-/g, "")}`;
  const st = await load(true);
  const hit = find(st, id);
  if (!closed) { if (hit) { hit.m.list.splice(hit.i, 1); await saveMonth(st, hit.month); } return; }
  if (hit) return;
  const goals = matchGoals(item.title, await vb.getData());
  if (!goals.length) return;
  await saveMonth(st, put(st, { id, at: new Date().toISOString(), src: "oggi", did: String(item.title).slice(0, 200), goals, mentor: false, reactions: {}, comments: [] }));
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
const sorted = (list) => list.slice().sort((p, q) => q.at.localeCompare(p.at));

async function mine() {
  const d = await vb.getData();
  const titles = Object.fromEntries((d["main.GOALS"] || []).map((g) => [g.id, g.title]));
  const st = await load();
  return {
    emoji: EMOJI,
    goals: (d["main.GOALS"] || []).map((g) => ({ id: g.id, title: g.title })),
    actions: sorted(all(st)).slice(0, 300).map((a) => Object.assign(line(a, titles), {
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
  const ok = (a) => a.mentor !== false && ((a.goals || []).includes("all") || (a.src === "win" && !(a.goals || []).length) || (a.goals || []).some((g) => shown.has(g)));
  const g = String(guest || "").toLowerCase();
  return {
    emoji: EMOJI,
    allow: ok,
    actions: sorted(all(st).filter(ok)).slice(0, 150).map((a) => Object.assign(line(a, titles, x), {
      reactions: Object.entries(a.reactions || {}).map(([e, names]) => ({ e, n: names.length, mine: !!g && names.some((n) => n.toLowerCase() === g) })),
      comments: (a.comments || []).map((c) => ({ id: c.id, at: c.at, mine: c.by === "eric", name: c.by === "eric" ? "Eric" : c.name, text: c.text })),
    })),
  };
}

module.exports = { EMOJI, habit, win, fromOggi, setMentor, remove, react, comment, uncomment, mine, forMentor, matchGoals };
