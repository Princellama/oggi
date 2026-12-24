// Oggi · sharing /VisionBoard with a mentor by private link.
// Eric's choices (on/off, the link's token, what is hidden) are a JSON code block ({"share":1,...}) on the
// VisionBoard key page in Notion. Comments are one code block each on its child page "VisionBoard comments".
// Nothing hidden ever leaves the server: view() builds what the visitor gets field by field, from an allowlist.
const crypto = require("crypto");
const vb = require("./visionboard");
const acts = require("./vbactions");

const SECTIONS = ["words", "timeline", "habits", "review", "actions"];
const fail = (status, msg) => Object.assign(new Error(msg), { status });
const plain = (b) => ((b.code && b.code.rich_text) || []).map((t) => t.plain_text).join("");
const chunks = (txt) => { const rt = []; for (let i = 0; i < txt.length; i += 1900) rt.push({ type: "text", text: { content: txt.slice(i, i + 1900) } }); return rt; };
const codeBlock = (o) => ({ type: "code", code: { rich_text: chunks(JSON.stringify(o)), language: "json" } });

async function children(id) {
  const out = []; let cursor;
  do {
    const j = await vb.api("GET", `/blocks/${id}/children?page_size=100${cursor ? "&start_cursor=" + cursor : ""}`);
    out.push(...(j.results || [])); cursor = j.has_more ? j.next_cursor : null;
  } while (cursor);
  return out;
}

// One write at a time, so quick toggles can't overwrite each other.
let chain = Promise.resolve();
const queued = (fn) => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };

// ---------- settings ----------
let sCache = null; // { at, share, blockId, commentsPage }
async function read(fresh) {
  if (!vb.useNotion()) return (sCache = sCache || { at: 0, share: null, blockId: null, commentsPage: null });
  if (!fresh && sCache && Date.now() - sCache.at < 30_000) return sCache;
  const next = { at: Date.now(), share: null, blockId: null, commentsPage: null };
  for (const b of await children(await vb.keyPage())) {
    if (b.type === "child_page" && b.child_page.title === "VisionBoard comments") next.commentsPage = b.id;
    if (b.type === "code" && plain(b).startsWith('{"share"')) { next.share = JSON.parse(plain(b)); next.blockId = b.id; }
  }
  return (sCache = next);
}
async function write(share) {
  const cur = await read(true);
  if (vb.useNotion()) {
    const block = codeBlock(share);
    if (cur.blockId) await vb.api("PATCH", `/blocks/${cur.blockId}`, { code: block.code });
    else { const j = await vb.api("PATCH", `/blocks/${await vb.keyPage()}/children`, { children: [block] }); cur.blockId = j.results[0].id; }
  }
  sCache = Object.assign({}, cur, { at: Date.now(), share });
}

// The board with Eric's edits. If the edits can't be read, share nothing rather than an older card.
async function board() {
  const d = await vb.getData();
  if (!d.editable) throw fail(503, "The board can't be read just now. Try again in a minute.");
  return d;
}

// Before Eric changes anything: names and numbers hidden, business goals and the past review left out.
const defaults = (d) => ({ share: 1, on: false, token: "", names: true, numbers: true, info: false, shown: (d["main.GOALS"] || []).filter((g) => g.area !== "wealth").map((g) => g.id), sections: ["words", "timeline", "habits"], addNames: [], notNames: [], seen: "" });
async function settings(d, fresh) { return Object.assign(defaults(d), (await read(fresh)).share || {}); }

const newToken = () => crypto.randomBytes(24).toString("base64url");
const idList = (v, ok) => Array.from(new Set((Array.isArray(v) ? v : []).filter((x) => typeof x === "string" && ok(x))));
const nameList = (v) => Array.from(new Set((Array.isArray(v) ? v : []).map((x) => String(x).replace(/\s+/g, " ").trim().slice(0, 60)).filter((x) => x.length > 1))).slice(0, 100);

const save = (b) => queued(async () => {
  const d = await board(); const s = await settings(d, true);
  for (const k of ["names", "numbers", "info", "on"]) if (typeof b[k] === "boolean") s[k] = b[k];
  const ids = new Set((d["main.GOALS"] || []).map((g) => g.id));
  if (b.shown) s.shown = idList(b.shown, (x) => ids.has(x));
  if (b.sections) s.sections = idList(b.sections, (x) => SECTIONS.includes(x));
  if (b.addNames) s.addNames = nameList(b.addNames);
  if (b.notNames) s.notNames = nameList(b.notNames);
  if (b.newLink || (s.on && !s.token)) s.token = newToken();
  await write(s);
});

// ---------- hiding ----------
const CAP = "\\p{Lu}[\\p{L}'’-]*\\p{Ll}[\\p{L}'’-]*";
const NAME = `${CAP}(?: ${CAP}){0,3}`;
const AFTER = new RegExp(`(?<![\\p{L}\\p{N}])(?:[Ww]ith|[Mm]eet|[Mm]eeting|[Cc]all|[Aa]sk|[Ee]mail|[Tt]hank|[Vv]isit)\\s+(${NAME}(?:(?:, and |, | and | & )${NAME})*)`, "gu");
const TITLED = new RegExp(`(?<![\\p{L}\\p{N}])(?:Dr|Mr|Mrs|Ms)\\.? (${NAME})`, "gu");
const COMPANY = new RegExp(`(?<![\\p{L}\\p{N}])((?:${CAP} ){1,5}(?:LLC|Inc|Corp|LLP))(?![\\p{L}\\p{N}])`, "gu");
const COMMON = new Set("Claude Oggi Toastmasters Medicare Italian English Notion January February March April May June July August September October November December Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split(" "));

function strings(v, out = []) {
  if (typeof v === "string") { if (!v.startsWith("/api/")) out.push(v); }
  else if (Array.isArray(v)) v.forEach((x) => strings(x, out));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => strings(x, out));
  return out;
}
function findNames(d) {
  const found = new Set();
  for (const s of strings(d)) {
    for (const m of s.matchAll(AFTER)) m[1].split(/, and |, | and | & /).forEach((n) => found.add(n.trim()));
    for (const m of s.matchAll(TITLED)) found.add(m[1]);
    for (const m of s.matchAll(COMPANY)) found.add(m[1]);
  }
  return Array.from(found).filter((n) => !COMMON.has(n)).sort();
}
function activeNames(d, s) {
  const not = new Set(s.notNames.map((n) => n.toLowerCase()));
  return Array.from(new Set(findNames(d).filter((n) => !not.has(n.toLowerCase())).concat(s.addNames)));
}

const reEsc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const whole = (x, flags) => new RegExp(`(?<![\\p{L}\\p{N}])${reEsc(x)}(?![\\p{L}\\p{N}])`, flags);
const MONTH_DAY = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\\.? \\d{1,2}(?!\\d)";
const NUMBERS = new RegExp(`(${MONTH_DAY}|(?<!\\d)20(?:26|27)(?![\\d,.]*\\d)|(?<!\\d)\\d{1,2}(?:st|nd|rd|th)(?!\\p{L}))|[$€£]?\\d+(?:[.,:]\\d+)*%?|[½¼¾]`, "gu");
// Names go first, longest first; each part of a full name is hidden on its own too.
function hider(d, s) {
  const names = s.names ? activeNames(d, s).sort((a, b) => b.length - a.length) : [];
  const res = names.map((n) => whole(n, "giu"));
  for (const n of names) if (!/ (LLC|Inc|Corp|LLP)$/.test(n)) for (const p of n.split(" ")) if (p.length > 2 && !COMMON.has(p)) res.push(whole(p, "gu"));
  return (v) => {
    let t = String(v == null ? "" : v).normalize("NFC");
    for (const r of res) t = t.replace(r, "•••");
    // Calendar dates, the two board years and ordinals ("1st movement") stay readable.
    return s.numbers ? t.replace(NUMBERS, (m, keep) => keep || "••") : t;
  };
}

// ---------- what the visitor gets ----------
function view(d, s) {
  const x = hider(d, s);
  const has = (k) => s.sections.includes(k);
  const goals = (d["main.GOALS"] || []).filter((g) => s.shown.includes(g.id));
  const byId = new Map(goals.map((g) => [g.id, g]));
  const images = new Set();
  const pic = (u) => { const m = /^\/api\/visionboard\/img\/([\w-]{1,40})$/.exec(u || ""); if (!m) return ""; images.add(m[1]); return m[1]; };
  const areas = (d["main.AREAS"] || []).map((a) => ({
    name: x(a.name),
    goals: goals.filter((g) => g.area === a.id).map((g) => {
      const o = { id: g.id, title: x(g.title), img: pic(g.img) };
      if (!s.info) Object.assign(o, { metric: x(g.metric), now: x(g.now), target: x(g.target), pct: s.numbers || typeof g.pct !== "number" ? null : g.pct, how: (g.how || []).map(x),
        checks: has("timeline") ? (g.checks || []).map((c) => ({ d: String(c.d), t: x(c.t) })) : [] });
      return o;
    }),
  })).filter((a) => a.goals.length);
  const out = { areas, hidden: { names: s.names, numbers: s.numbers }, timeline: has("timeline") && !s.info };
  const w = d.words;
  if (has("words") && w) out.words = { northStar: x(w.northStar), nonneg: (w.nonneg || []).map((n) => ({ t: x(String(n.t).replace(/^\d+\.\s*/, "")), d: x(n.d) })), profile: x(`${w.profileLead || ""} ${w.profile || ""}`.trim()), mindset: (w.mindset || []).map(x) };
  if (has("habits")) {
    // A habit that only serves hidden goals stays hidden with them.
    const hs = (d["habits.HABITS"] || []).filter((h) => h.goals.includes("all") || h.goals.some((g) => byId.has(g)));
    out.habits = (d["habits.SLOTS"] || []).map(([id, name]) => ({ name: x(name), items: hs.filter((h) => h.slot === id).map((h) => (s.info ? { name: x(h.name) } : { name: x(h.name), cadence: x(h.cadence), cue: x(h.cue) })) })).filter((g) => g.items.length);
  }
  if (has("review")) {
    out.review = { hit: (d["review.HIT"] || []).map((h) => x(h.t)), missed: (d["review.MISSED"] || []).map((m) => (s.info ? x(m.g) : `${x(m.g)} · ${x(m.n)}`)), dropped: (d["review.DROPPED"] || []).map(x), unexpected: (d["review.UNEXP"] || []).map(x) };
    // The 2026 board is one picture with goals and numbers printed on it, so it only shows when nothing is hidden.
    if (!s.names && !s.numbers && !s.info && goals.length === (d["main.GOALS"] || []).length) out.review.img = pic("/api/visionboard/img/board2026");
  }
  return { out, images, byId };
}

// ---------- comments ----------
let cCache = null; // { at, list }
async function comments() {
  if (!vb.useNotion()) return (cCache = cCache || { list: [] }).list;
  if (cCache && Date.now() - cCache.at < 15_000) return cCache.list;
  const { commentsPage } = await read();
  const list = [];
  if (commentsPage) for (const b of await children(commentsPage)) {
    if (b.type !== "code") continue;
    try { const c = JSON.parse(plain(b)); if (c.comment) list.push(Object.assign(c, { block: b.id })); } catch { /* not one of ours */ }
  }
  cCache = { at: Date.now(), list };
  return list;
}
const addComment = (f) => queued(async () => {
  const c = { comment: 1, id: crypto.randomBytes(8).toString("hex"), at: new Date().toISOString(), by: f.by, name: f.name, goal: f.goal, text: f.text };
  const list = await comments();
  if (list.length >= 1000) throw fail(429, "This board has reached its comment limit.");
  let block = c.id;
  if (vb.useNotion()) {
    const cur = await read(true);
    if (!cur.commentsPage) cur.commentsPage = (await vb.api("POST", "/pages", { parent: { type: "page_id", page_id: await vb.keyPage() }, properties: { title: { title: [{ type: "text", text: { content: "VisionBoard comments" } }] } } })).id;
    block = (await vb.api("PATCH", `/blocks/${cur.commentsPage}/children`, { children: [codeBlock(c)] })).results[0].id;
  }
  cCache = { at: Date.now(), list: list.concat(Object.assign({ block }, c)) };
});
const removeComment = (id) => queued(async () => {
  const list = await comments(); const c = list.find((x) => x.id === id);
  if (!c) return;
  if (vb.useNotion()) await vb.api("DELETE", `/blocks/${c.block}`);
  cCache = { at: Date.now(), list: list.filter((x) => x.id !== id) };
});
const forVisitor = (list, byId) => list.filter((c) => !c.goal || byId.has(c.goal)).map((c) => ({ id: c.id, at: c.at, mine: c.by === "eric", name: c.name, goal: c.goal, text: c.text }));

// ---------- the visitor's side ----------
const sameToken = (a, b) => { const h = (v) => crypto.createHash("sha256").update(String(v)).digest(); return crypto.timingSafeEqual(h(a), h(b)); };
async function open(token) {
  const share = (await read()).share;
  if (!share || !share.on || !share.token || !sameToken(token, share.token)) throw fail(404, "This link isn't active. Ask Eric for a new one.");
  const d = await board();
  return view(d, Object.assign(defaults(d), share));
}
const publicView = async (token) => { const v = await open(token); return Object.assign(v.out, { comments: forVisitor(await comments(), v.byId) }); };
const publicImage = async (token, k) => ((await open(token)).images.has(k) ? vb.getImage(k) : null);
async function publicComment(token, f) {
  const v = await open(token);
  if (f.goal && !v.byId.has(f.goal)) throw fail(400, "That goal isn't on the board.");
  await addComment({ by: "guest", name: f.name, goal: f.goal, text: f.text });
  return forVisitor(await comments(), v.byId);
}

// The Actions log for a mentor: only when Eric shows it, only for goals he shares, through the same hider.
async function openActions(token, guest) {
  const share = (await read()).share;
  if (!share || !share.on || !share.token || !sameToken(token, share.token)) throw fail(404, "This link isn't active. Ask Eric for a new one.");
  const d = await board(); const s = Object.assign(defaults(d), share);
  if (!s.sections.includes("actions")) return { on: false };
  return Object.assign({ on: true }, await acts.forMentor(new Set(s.shown), hider(d, s), guest));
}
async function publicActions(token, guest) { const v = await openActions(token, guest); delete v.allow; return v; }
async function previewActions() {
  const d = await board(); const s = await settings(d);
  if (!s.sections.includes("actions")) return { on: false };
  const v = Object.assign({ on: true, preview: true }, await acts.forMentor(new Set(s.shown), hider(d, s), "")); delete v.allow; return v;
}
async function publicReact(token, id, emoji, name) {
  const v = await openActions(token, name);
  if (!v.on) throw fail(404, "The Actions log isn't shared.");
  await acts.react(id, emoji, name, v.allow);
  return publicActions(token, name);
}
async function publicActionComment(token, id, name, text) {
  const v = await openActions(token, name);
  if (!v.on) throw fail(404, "The Actions log isn't shared.");
  await acts.comment(id, { by: "guest", name, text }, v.allow);
  return publicActions(token, name);
}

// ---------- Eric's side ----------
async function mine() {
  const d = await board(); const s = await settings(d);
  const list = await comments();
  const titles = Object.fromEntries((d["main.GOALS"] || []).map((g) => [g.id, g.title]));
  return { on: s.on, token: s.token, names: s.names, numbers: s.numbers, info: s.info, shown: s.shown, sections: s.sections, addNames: s.addNames, notNames: s.notNames, hiddenNames: activeNames(d, s), seen: s.seen,
    areas: (d["main.AREAS"] || []).map((a) => ({ name: a.name, goals: (d["main.GOALS"] || []).filter((g) => g.area === a.id).map((g) => ({ id: g.id, title: g.title })) })),
    comments: list.map((c) => ({ id: c.id, at: c.at, mine: c.by === "eric", name: c.name, goal: c.goal, goalTitle: c.goal ? titles[c.goal] || "A deleted goal" : "", text: c.text })) };
}
async function preview() { const d = await board(); const v = view(d, await settings(d)); return Object.assign(v.out, { preview: true, comments: forVisitor(await comments(), v.byId) }); }
async function unseen() { const s = (await read()).share; return (await comments()).filter((c) => c.by !== "eric" && (!s || !s.seen || c.at > s.seen)).length; }
const markSeen = () => queued(async () => { const d = await board(); const s = await settings(d, true); s.seen = new Date().toISOString(); await write(s); });

module.exports = { publicActions, previewActions, publicReact, publicActionComment, mine, save, preview, unseen, markSeen, addComment, removeComment, publicView, publicImage, publicComment, view, findNames, defaults };
