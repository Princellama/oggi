// Oggi — Eric's daily brief on the web.
// Notion is the store: Claude writes Brief Days / Brief Items, this app reads and edits them.

const express = require("express");
const crypto = require("crypto");
const path = require("path");

// Demo mode skips sign-in and serves sample data, so it only ever runs when asked for
// explicitly, and never on Railway.
const ON_RAILWAY = !!process.env.RAILWAY_ENVIRONMENT_NAME || !!process.env.RAILWAY_PROJECT_ID;
const DEMO = process.env.OGGI_DEMO === "1" && !ON_RAILWAY;
if (!DEMO && !process.env.NOTION_TOKEN) {
  console.error("NOTION_TOKEN is not set. Refusing to start without it (use npm run dev for demo data).");
  process.exit(1);
}
const store = DEMO ? require("./demo") : require("./notion");
const mstore = DEMO ? require("./medicare-demo") : require("./medicare");
const cstore = DEMO ? require("./cpa-demo") : require("./cpa");
const fstore = DEMO ? require("./flown-demo") : require("./flown");
const istore = DEMO ? require("./italian-demo") : require("./italian");
const coach = require("./coach");
const feedstore = DEMO ? require("./feeding-demo") : require("./feeding");
const fitstore = DEMO ? require("./fit-demo") : require("./fit");
const jwstore = DEMO ? require("./jw-demo") : require("./jw");
const libri = DEMO ? require("./libri-demo") : require("./libri");
const coinstore = DEMO ? require("./coin-demo") : require("./coin");
const nworth = DEMO ? require("./networth-demo") : require("./networth");
const techstack = DEMO ? require("./techstack-demo") : require("./techstack");
const parli = DEMO ? require("./parli-demo") : require("./parli");
const vboard = require("./visionboard");
const vacts = require("./vbactions");
const meowlog = require("./meowlog");
const chours = require("./hours");
const pbill = require("./phonebill");
const vshare = require("./vbshare");

const PORT = process.env.PORT || 8080;
const SECRET = process.env.SESSION_SECRET || (DEMO ? "demo-secret" : null);
const ALLOWED = (process.env.ALLOWED_EMAIL || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;
const MAIL_FROM = process.env.MAIL_FROM || "Oggi <oggi@princellama.com>";
// Username + PIN sign-in. Both live only in Railway → Variables, never in the code.
const PIN_USER = (process.env.OGGI_USER || "").trim().toLowerCase();
const PIN = (process.env.OGGI_PIN || "").trim();

if (!SECRET) {
  console.error("SESSION_SECRET is not set. Refusing to start without it.");
  process.exit(1);
}

const app = express();
app.set("trust proxy", 1); // Railway sits in front; needed for per-device lockout
app.disable("x-powered-by");
// Photos for /medicare come up as base64 JSON, so that one route takes a larger body.
const smallJson = express.json({ limit: "64kb" });
const bigJson = express.json({ limit: "14mb" });
const midJson = express.json({ limit: "1mb" });
app.use((req, res, next) => (req.method === "POST" && (req.path === "/api/medicare/content" || /^\/api\/visionboard\/goal\/[\w-]+\/photo$/.test(req.path)) ? bigJson
  : req.method === "POST" && req.path === "/api/italian/source" ? midJson : smallJson)(req, res, next));
app.use((req, res, next) => {
  res.set("X-Robots-Tag", "noindex, nofollow");
  res.set("Referrer-Policy", "no-referrer");
  res.set("X-Content-Type-Options", "nosniff");
  res.set("Content-Security-Policy", "default-src 'self'; img-src 'self' data: blob: https://covers.openlibrary.org https://archive.org https://*.archive.org; frame-src 'self' blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'");
  next();
});

// ---------- signed tokens (stateless) ----------
const b64 = (s) => Buffer.from(s).toString("base64url");
const unb64 = (s) => Buffer.from(s, "base64url").toString();
function sign(payload) {
  const body = b64(JSON.stringify(payload));
  const mac = crypto.createHmac("sha256", SECRET).update(body).digest("base64url");
  return `${body}.${mac}`;
}
function verify(token) {
  if (!token || !token.includes(".")) return null;
  const [body, mac] = token.split(".");
  const want = crypto.createHmac("sha256", SECRET).update(body).digest("base64url");
  if (mac.length !== want.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(want))) return null;
  try {
    const p = JSON.parse(unb64(body));
    if (!p.exp || p.exp < Date.now()) return null;
    return p;
  } catch { return null; }
}
function cookie(req, name) {
  const raw = req.headers.cookie || "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

function authed(req) {
  if (DEMO) return { e: "demo" };
  return verify(cookie(req, "oggi"));
}
function requireAuth(req, res, next) {
  if (authed(req)) return next();
  res.status(401).json({ error: "signin" });
}

// ---------- magic link ----------
const recent = new Map(); // email -> last send time
app.post("/auth/request", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  // Always answer the same way, so the page never confirms which address is allowed.
  const reply = () => res.json({ ok: true });
  if (!ALLOWED.includes(email)) return reply();
  const last = recent.get(email) || 0;
  if (Date.now() - last < 60_000) return reply();
  recent.set(email, Date.now());
  const token = sign({ e: email, k: "link", exp: Date.now() + 15 * 60_000 });
  const link = `${BASE_URL}/auth/verify?t=${encodeURIComponent(token)}`;
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: MAIL_FROM,
        to: [email],
        subject: "Your Oggi sign-in link",
        text: `Open this link to sign in to Oggi. It works once, for 15 minutes.\n\n${link}\n\nIf you did not ask for it, ignore this email.`,
      }),
    });
    if (!r.ok) console.error("Resend error", r.status, await r.text());
  } catch (e) {
    console.error("Resend failed", e.message);
  }
  reply();
});

// ---------- username + PIN ----------
// A four-digit PIN is only 10,000 guesses, so wrong tries lock out hard:
// 5 wrong from one connection → that connection waits 15 minutes;
// 15 wrong from anywhere within an hour → PIN sign-in pauses for an hour (the email link still works).
const pinFails = new Map(); // ip -> { n, until }
let pinGlobal = { n: 0, since: Date.now(), until: 0 };
const hashed = (s) => crypto.createHash("sha256").update(String(s)).digest();
function setSession(res, who) {
  const session = sign({ e: who, k: "session", exp: Date.now() + 90 * 24 * 3600_000 });
  const secure = BASE_URL.startsWith("https") ? "; Secure" : "";
  res.set("Set-Cookie", `oggi=${encodeURIComponent(session)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${90 * 24 * 3600}${secure}`);
}
app.get("/auth/methods", (req, res) => res.json({ pin: !!(PIN_USER && PIN), email: ALLOWED.length > 0 }));
app.post("/auth/pin", (req, res) => {
  if (!PIN_USER || !PIN) return res.status(503).json({ error: "PIN sign-in is not set up." });
  const now = Date.now();
  if (now - pinGlobal.since > 3600_000) pinGlobal = { n: 0, since: now, until: 0 };
  if (pinGlobal.until > now) return res.status(429).json({ error: "Too many wrong PINs. PIN sign-in is paused for an hour — use the email link instead." });
  const ip = req.ip || "?";
  const f = pinFails.get(ip) || { n: 0, until: 0 };
  if (f.until > now) return res.status(429).json({ error: `Too many wrong tries. Try again in ${Math.ceil((f.until - now) / 60000)} minutes.` });
  const user = String(req.body.user || "").trim().toLowerCase();
  const pin = String(req.body.pin || "").trim();
  const ok = crypto.timingSafeEqual(hashed(user), hashed(PIN_USER)) & crypto.timingSafeEqual(hashed(pin), hashed(PIN));
  if (!ok) {
    f.n += 1;
    if (f.n >= 5) { f.until = now + 15 * 60_000; f.n = 0; }
    pinFails.set(ip, f);
    pinGlobal.n += 1;
    if (pinGlobal.n >= 15) { pinGlobal.until = now + 3600_000; console.error("PIN sign-in paused after repeated wrong PINs"); }
    return res.status(401).json({ error: "That username and PIN don't match." });
  }
  pinFails.delete(ip);
  setSession(res, ALLOWED[0] || PIN_USER);
  res.json({ ok: true });
});

const usedLinks = new Set();
app.get("/auth/verify", (req, res) => {
  const t = String(req.query.t || "");
  const p = verify(t);
  if (!p || p.k !== "link" || usedLinks.has(t)) return res.redirect("/?signin=expired");
  usedLinks.add(t);
  setSession(res, p.e);
  res.redirect("/");
});
app.post("/auth/signout", (req, res) => {
  res.set("Set-Cookie", "oggi=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
  res.json({ ok: true });
});
app.get("/auth/me", (req, res) => res.json({ signedIn: !!authed(req), demo: DEMO }));

// ---------- API ----------
const wrap = (fn) => (req, res) => fn(req, res).catch((e) => {
  console.error(e);
  res.status(e.status && e.status < 500 ? e.status : 502).json({ error: e.message || "failed" });
});
const localDate = (req) => (/^\d{4}-\d{2}-\d{2}$/.test(req.query.d || req.body?.d || "") ? (req.query.d || req.body.d) : new Date().toISOString().slice(0, 10));
const stamp = () => new Date().toISOString().slice(11, 16) + "Z";

// The true time, so a phone whose clock is off (ship Wi-Fi, a hand-set clock) can correct itself.
app.get("/api/time", (req, res) => { res.set("Cache-Control", "no-store"); res.json({ t: Date.now() }); });

app.get("/api/brief", requireAuth, wrap(async (req, res) => {
  const date = localDate(req);
  const [b, flown] = await Promise.all([store.getBrief(date), fstore.getDay(date).catch((e) => { console.error("flown day", e.message); return []; })]);
  if (!b) return res.json({ day: null, items: [] });
  b.day.flown = flown;   // today's FLOWN sessions, for the sky's Timeline
  res.json(b);
}));

// Star History: every job seen in the last 7, 30 or 90 days, open or done.
app.get("/api/history", requireAuth, wrap(async (req, res) => {
  const days = [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 7;
  res.json({ days, items: await store.getHistory(localDate(req), days) });
}));

// ---------- hand-offs ----------
// Handing an item to Milli or Virgilio queues it for Claude (the delegate skill). Claude sends from
// Eric's own Gmail: his notes turned into a short email with a checklist, and when the item came in
// by email, the original forwarded underneath with its attachments. Chosen by Eric on 27 Oct 2026
// over an instant email from Oggi, because only a forward carries the attachments.
// Oggi only sets Handoff step to Queued or Ask status; the skill writes Sent, Status asked, Replied, Done.
const EMAILED_TO = ["Milli", "Virgilio"];

app.patch("/api/item/:id", requireAuth, wrap(async (req, res) => {
  const allowed = ["handoffNotes", "handoffStep", "title", "note", "place", "area", "order", "decision", "status", "delegatedTo", "waitingOn", "invoice", "novaStart", "novaCooled"];
  const fields = {};
  for (const k of allowed) if (k in req.body) fields[k] = req.body[k];
  if (fields.place && !["Skyline", "Airport", "Kalihi", "Kakaako", "Kahala", "Hawaii Kai", "Home"].includes(fields.place)) return res.status(400).json({ error: "place" });
  if (fields.area && !["CPA", "Medicare", "Personal", "Money"].includes(fields.area)) return res.status(400).json({ error: "area" });
  if ("decision" in fields && fields.decision !== null && !["Tomorrow", "This week", "Let go"].includes(fields.decision)) return res.status(400).json({ error: "decision" });
  if ("status" in fields && !["Open", "Closed"].includes(fields.status)) return res.status(400).json({ error: "status" });
  if ("status" in fields) fields.closedOn = fields.status === "Closed" ? localDate(req) : null;
  if ("delegatedTo" in fields) {
    if (fields.delegatedTo !== null && !["Milli", "Virgilio", "Someone else"].includes(fields.delegatedTo)) return res.status(400).json({ error: "delegatedTo" });
    fields.delegatedOn = fields.delegatedTo ? localDate(req) : null;
    // a new hand-off to someone with email goes in the queue; taking it back empties the queue
    if (!("handoffStep" in fields)) fields.handoffStep = EMAILED_TO.includes(fields.delegatedTo) ? "Queued" : null;
  }
  if ("handoffStep" in fields && fields.handoffStep !== null && !["Queued", "Ask status"].includes(fields.handoffStep)) return res.status(400).json({ error: "handoffStep" });
  if ("handoffNotes" in fields) fields.handoffNotes = String(fields.handoffNotes || "").slice(0, 1900);
  if ("invoice" in fields) {
    if (fields.invoice !== null && !["To send", "Sent", "Paid"].includes(fields.invoice)) return res.status(400).json({ error: "invoice" });
    // paid closes the invoice; moving it back reopens it
    fields.status = fields.invoice === "Paid" ? "Closed" : "Open";
    fields.closedOn = fields.invoice === "Paid" ? localDate(req) : null;
  }
  if ("waitingOn" in fields) {
    if (fields.waitingOn !== null && (typeof fields.waitingOn !== "string" || !fields.waitingOn.trim() || fields.waitingOn.length > 60)) return res.status(400).json({ error: "waitingOn" });
    fields.waitingOn = fields.waitingOn ? fields.waitingOn.trim() : null;
    fields.waitingSince = fields.waitingOn ? localDate(req) : null;
  }
  for (const k of ["novaStart", "novaCooled"]) if (k in fields && fields[k] !== null && (typeof fields[k] !== "string" || isNaN(Date.parse(fields[k])))) return res.status(400).json({ error: k });
  const item = await store.updateItem(req.params.id, fields);
  // A done item that matches a vision board goal goes in the Actions log (hidden from mentors until Eric shows it).
  if (fields.status === "Closed" || (fields.status === "Open" && "status" in req.body) || "invoice" in fields || "amount" in fields) vacts.fromOggi(item, item.status === "Closed").catch((e) => console.error("vb action", e.message));

  // Change log line, written in Eric's own terms so it can ride into a Claude prompt.
  const dayId = req.body.dayId;
  const t = item.title;
  let line = null;
  if ("decision" in fields) {
    line = fields.decision ? `${t} → ${fields.decision}` : `${t} → choice cleared`;
    if (fields.decision && item.task) await store.applyDecisionToTask(item.task, fields.decision, localDate(req)).catch((e) => console.error("task move", e.message));
  } else if ("status" in fields) line = `${t} → marked ${fields.status === "Closed" ? "done" : "open again"}`;
  else if ("title" in fields) line = `Renamed an item to “${t}”`;
  else if ("place" in fields) line = `${t} → moved to ${fields.place}`;
  else if ("area" in fields) line = `${t} → area ${fields.area}`;
  else if ("delegatedTo" in fields) line = fields.delegatedTo ? `${t} → handed to ${fields.delegatedTo === "Someone else" ? "someone else" : fields.delegatedTo}` : `${t} → taken back (no longer delegated)`;
  else if ("invoice" in fields) line = `${t} → invoice ${String(fields.invoice || "cleared").toLowerCase()}`;
  else if ("waitingOn" in fields) line = fields.waitingOn ? `${t} → waiting on ${fields.waitingOn}` : `${t} → they answered (no longer waiting)`;
  else if ("note" in fields && fields.note) line = `Update for Claude on ${t}: ${fields.note}`;
  else if ("handoffStep" in fields && fields.handoffStep === "Ask status") line = `${t} → asked ${item.delegatedTo || "them"} for a status`;
  else if ("handoffNotes" in fields && fields.handoffNotes) line = `Hand-off notes on ${t}: ${fields.handoffNotes}`;
  else if ("novaCooled" in fields && fields.novaCooled) line = `${t} → supernova cooling off`;
  else if ("novaStart" in fields && fields.novaStart) line = `${t} → supernova lit (grows every hour until it's done)`;
  const mergeKey = "note" in fields ? `Update for Claude on ${t}:` : "handoffNotes" in fields ? `Hand-off notes on ${t}:` : ("decision" in fields ? `${t} → ` : null);
  if (line && dayId) await store.logEdit(dayId, `${stamp()} ${line}`, mergeKey);
  res.json(item);
}));

app.patch("/api/day/:id", requireAuth, wrap(async (req, res) => {
  const fields = {};
  if ("intentions" in req.body) fields.intentions = String(req.body.intentions).slice(0, 4000);
  if ("log" in req.body) fields.log = String(req.body.log).slice(0, 2000);
  const day = await store.updateDay(req.params.id, fields);
  if (fields.intentions) await store.logEdit(req.params.id, `${stamp()} Intentions: ${fields.intentions}`, "Intentions:");
  if (fields.log) await store.logEdit(req.params.id, `${stamp()} Log: ${fields.log}`, "Log:");
  res.json(day);
}));

app.post("/api/capture", requireAuth, wrap(async (req, res) => {
  const text = String(req.body.text || "").trim().slice(0, 300);
  if (!text) return res.status(400).json({ error: "empty" });
  const task = await store.createTask(text, localDate(req));
  if (req.body.dayId) await store.logEdit(req.body.dayId, `${stamp()} Captured: ${text}`);
  res.json(task);
}));

// ---------- outbox ----------
app.get("/api/events", requireAuth, wrap(async (req, res) => {
  // from yesterday, so an event running across midnight in Hawaii is never dropped
  const from = new Date(Date.now() - 36 * 3600 * 1000).toISOString().slice(0, 10);
  try {
    res.json({ events: await store.getEvents(from) });
  } catch (e) {
    if (e.status === 404 || /could not find|not shared|object_not_found/i.test(e.message || "")) {
      return res.status(409).json({ error: "share" });
    }
    throw e;
  }
}));

app.get("/api/outbox", requireAuth, wrap(async (req, res) => {
  try {
    res.json({ rows: await store.getOutbox() });
  } catch (e) {
    // The oggi integration has to be added to People and Partners in Notion before this works.
    if (e.status === 404 || /could not find|not shared|object_not_found/i.test(e.message || "")) {
      return res.status(409).json({ error: "share" });
    }
    throw e;
  }
}));

app.patch("/api/outbox/:id", requireAuth, wrap(async (req, res) => {
  const on = !!req.body.pushed;
  const row = await store.setPushed(req.params.id, on ? localDate(req) : null);
  const name = String(req.body.name || row.name || "").slice(0, 120);
  const to = Array.isArray(req.body.pushTo) ? req.body.pushTo.join(", ").slice(0, 60) : "";
  if (req.body.dayId && name) await store.logEdit(req.body.dayId, `${stamp()} Outbox: ${name} → ${on ? `pushed${to ? ` to ${to}` : ""}` : "back in the outbox"}`).catch(() => {});
  res.json(row);
}));

app.post("/api/edits/clear", requireAuth, wrap(async (req, res) => {
  if (!req.body.dayId) return res.status(400).json({ error: "dayId" });
  await store.updateDay(req.body.dayId, { edits: "" });
  res.json({ ok: true });
}));

// ---------- XTEINK screens (images live on JIRO; proxied so the token stays server-side) ----------
const XT_BASE = process.env.XTEINK_URL || "https://jiro.princellama.com/xt/" + (process.env.XTEINK_TOKEN || "zjxvj8Eulmkq");
app.get("/api/xteink/screens", requireAuth, wrap(async (req, res) => {
  const r = await fetch(XT_BASE + "/screens.json");
  if (!r.ok) return res.json([]);
  const list = await r.json();
  res.set("Cache-Control", "no-cache").json(list.map((s) => ({ kind: s.kind, label: s.label, day: s.day, pick: !!s.pick, why: s.why || "" })));
}));
app.get("/api/xteink/:kind.:ext", requireAuth, wrap(async (req, res) => {
  const { kind, ext } = req.params;
  if (!["dashboard", "prospecting", "cpa", "quote", "book", "fit"].includes(kind) || !["png", "bmp"].includes(ext)) return res.status(404).end();
  const r = await fetch(`${XT_BASE}/${kind === "dashboard" ? "today" : kind}.${ext}`);
  if (!r.ok) return res.status(r.status).end();
  const buf = Buffer.from(await r.arrayBuffer());
  res.set("Cache-Control", "no-cache").set("Content-Type", ext === "png" ? "image/png" : "image/bmp");
  if (ext === "bmp") res.set("Content-Disposition", `attachment; filename="${kind}-${req.query.d || "today"}.bmp"`);
  res.send(buf);
}));

// ---------- Read aloud in Lewis (Kokoro bm_lewis): clips recorded with each brief, kept on JIRO ----------
// OGGI_VOICE_DIR serves a local folder instead (for testing).
const VOICE_DIR = process.env.OGGI_VOICE_DIR;
app.get("/api/voice/manifest", requireAuth, wrap(async (req, res) => {
  res.set("Cache-Control", "no-cache");
  if (VOICE_DIR) { try { return res.json(JSON.parse(require("fs").readFileSync(require("path").join(VOICE_DIR, "manifest.json"), "utf8"))); } catch { return res.json({ keys: [] }); } }
  const r = await fetch(XT_BASE + "/voice/manifest.json").catch(() => null);
  res.json(r && r.ok ? await r.json() : { keys: [] });
}));
app.get("/api/voice/:k.mp3", requireAuth, wrap(async (req, res) => {
  const k = req.params.k;
  if (!/^[0-9a-f]{16}$/.test(k)) return res.status(404).end();
  res.set("Cache-Control", "private, max-age=604800, immutable").set("Content-Type", "audio/mpeg");
  if (VOICE_DIR) return res.sendFile(require("path").join(VOICE_DIR, k + ".mp3"), (e) => e && res.status(404).end());
  const r = await fetch(`${XT_BASE}/voice/${k}.mp3`);
  if (!r.ok) return res.status(r.status).end();
  res.send(Buffer.from(await r.arrayBuffer()));
}));

// ---------- /medicare ----------
const CARRIERS = ["Devoted", "UHC", "Humana", "HMSA", "CMS", "Other"];
const strOrNull = (v, max) => (v == null || v === "" ? null : String(v).slice(0, max));
const isDay = (v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(String(v));

app.get("/api/medicare", requireAuth, wrap(async (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(await mstore.getAll(localDate(req)));
}));

app.patch("/api/medicare/pulse/:id", requireAuth, wrap(async (req, res) => {
  if (!["New", "Read", "Acted", "Archived"].includes(req.body.status)) return res.status(400).json({ error: "status" });
  res.json(await mstore.setPulse(req.params.id, { status: req.body.status }));
}));

function campaignFields(b) {
  const f = {};
  if ("name" in b) { f.name = String(b.name || "").trim().slice(0, 140); if (!f.name) throw Object.assign(new Error("name"), { status: 400 }); }
  if ("channel" in b) { if (!["Kiosk", "Mailer", "Social", "Event", "Seminar", "Referral", "Other"].includes(b.channel)) throw Object.assign(new Error("channel"), { status: 400 }); f.channel = b.channel; }
  if ("carriers" in b) f.carriers = (Array.isArray(b.carriers) ? b.carriers : []).filter((c) => ["Devoted", "UHC", "Humana", "Multi"].includes(c));
  for (const k of ["start", "end"]) if (k in b) { if (!isDay(b[k] || null)) throw Object.assign(new Error(k), { status: 400 }); f[k] = b[k] || null; }
  for (const k of ["cost", "pieces"]) if (k in b) { const v = b[k] === "" || b[k] == null ? null : Number(b[k]); if (v !== null && (!Number.isFinite(v) || v < 0 || v > 1e7)) throw Object.assign(new Error(k), { status: 400 }); f[k] = v; }
  if ("status" in b) { if (!["Planned", "Running", "Done"].includes(b.status)) throw Object.assign(new Error("status"), { status: 400 }); f.status = b.status; }
  for (const k of ["notes", "tracking", "match"]) if (k in b) f[k] = String(b[k] || "").slice(0, 2000);
  return f;
}
app.patch("/api/medicare/campaign/:id", requireAuth, wrap(async (req, res) => res.json(await mstore.updateCampaign(req.params.id, campaignFields(req.body)))));
app.post("/api/medicare/campaign", requireAuth, wrap(async (req, res) => {
  const f = campaignFields(req.body);
  if (!f.name) return res.status(400).json({ error: "name" });
  res.json(await mstore.createCampaign({ status: "Running", ...f }));
}));

// ---- Campaign Playbook: venues, rules, decks ----
const PLAY_KIND = ["Venue", "Rule", "Deck", "Guide"], PLAY_CH = ["Seminar", "Kiosk", "Event", "Mailer", "Social", "Referral", "All"];
const PLAY_ST = ["", "Idea", "Called", "Quoted", "Held", "Booked", "Pass"], PLAY_CAR = ["", "Devoted", "UHC", "Humana", "HMSA", "AlohaCare", "Multi", "Other"];
function playFields(b) {
  const f = {}, bad = (k) => { throw Object.assign(new Error(k), { status: 400 }); };
  if ("name" in b) { f.name = String(b.name || "").trim().slice(0, 160); if (!f.name) bad("name"); }
  if ("kind" in b) { if (!PLAY_KIND.includes(b.kind)) bad("kind"); f.kind = b.kind; }
  if ("channel" in b) { if (!PLAY_CH.includes(b.channel)) bad("channel"); f.channel = b.channel; }
  if ("status" in b) { if (!PLAY_ST.includes(b.status || "")) bad("status"); f.status = b.status || null; }
  if ("carrier" in b) { if (!PLAY_CAR.includes(b.carrier || "")) bad("carrier"); f.carrier = b.carrier || null; }
  for (const k of ["area", "room", "cost", "av", "parking"]) if (k in b) f[k] = String(b[k] || "").slice(0, 500);
  if ("body" in b) f.body = String(b.body || "").slice(0, 2000);
  for (const k of ["capacity", "order"]) if (k in b) { const v = b[k] === "" || b[k] == null ? null : Number(b[k]); if (v !== null && (!Number.isFinite(v) || v < 0 || v > 1e6)) bad(k); f[k] = v; }
  if ("phone" in b) f.phone = String(b.phone || "").trim().slice(0, 40);
  if ("email" in b) { f.email = String(b.email || "").trim().slice(0, 120); if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) bad("email"); }
  for (const k of ["website", "link"]) if (k in b) { let u = String(b[k] || "").trim().slice(0, 600); if (u && !/^https?:\/\//i.test(u)) u = "https://" + u; f[k] = u; }
  if ("checked" in b) { if (!isDay(b.checked || null)) bad("checked"); f.checked = b.checked || null; }
  if ("campaigns" in b) f.campaigns = (Array.isArray(b.campaigns) ? b.campaigns : []).filter((x) => /^[0-9a-f-]{32,36}$/i.test(String(x))).slice(0, 10);
  return f;
}
app.post("/api/medicare/playbook", requireAuth, wrap(async (req, res) => {
  const f = playFields(req.body);
  if (!f.name || !f.kind) return res.status(400).json({ error: "name" });
  res.json(await mstore.createPlay({ channel: "All", ...f }));
}));
app.patch("/api/medicare/playbook/:id", requireAuth, wrap(async (req, res) => res.json(await mstore.updatePlay(req.params.id, playFields(req.body)))));
app.delete("/api/medicare/playbook/:id", requireAuth, wrap(async (req, res) => res.json(await mstore.archivePlay(req.params.id))));
const DECK_TYPES = { "application/pdf": "pdf", "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "application/vnd.ms-powerpoint": "ppt", "application/vnd.apple.keynote": "key", "application/octet-stream": null };
app.post("/api/medicare/playbook/:id/file", requireAuth, express.raw({ type: () => true, limit: "20mb" }), wrap(async (req, res) => {
  const type = String(req.headers["content-type"] || "").split(";")[0];
  let name = String(req.headers["x-file-name"] || "deck").replace(/[^\w .()-]+/g, "").slice(0, 120) || "deck";
  const ext = (name.split(".").pop() || "").toLowerCase();
  if (!(type in DECK_TYPES) || (DECK_TYPES[type] === null && !["pdf", "pptx", "ppt", "key"].includes(ext))) return res.status(415).json({ error: "PDF or PowerPoint files only." });
  if (!req.body || !req.body.length) return res.status(400).json({ error: "empty" });
  const realType = type === "application/octet-stream" ? ({ pdf: "application/pdf", pptx: DECK_TYPES && "application/vnd.openxmlformats-officedocument.presentationml.presentation", ppt: "application/vnd.ms-powerpoint", key: "application/vnd.apple.keynote" })[ext] : type;
  res.json(await mstore.attachPlayFile(req.params.id, { buf: req.body, type: realType, name }));
}));
app.get("/api/medicare/playbook/:id/file", requireAuth, wrap(async (req, res) => {
  const url = await mstore.fileUrl(req.params.id, "File", 0);
  if (!url) return res.status(404).json({ error: "No file on that deck yet." });
  res.redirect(url);
}));

app.patch("/api/medicare/content/:id", requireAuth, wrap(async (req, res) => {
  const b = req.body, f = {};
  if ("status" in b) { if (!["Requested", "Draft", "Ready", "Posted"].includes(b.status)) return res.status(400).json({ error: "status" }); f.status = b.status; }
  if ("postDate" in b) { if (!isDay(b.postDate || null)) return res.status(400).json({ error: "postDate" }); f.postDate = b.postDate || null; }
  if ("compliance" in b) { if (b.compliance !== null && !["Educational - no plan named", "Needs carrier approval", "Approved"].includes(b.compliance)) return res.status(400).json({ error: "compliance" }); f.compliance = b.compliance; }
  for (const k of ["ig", "fb", "cta", "summary", "brief", "materialId"]) if (k in b) f[k] = String(b[k] || "").slice(0, 4000);
  if (f.status === "Posted" && !("postDate" in f)) f.postDate = localDate(req);
  res.json(await mstore.updateContent(req.params.id, f));
}));

// A new post: a line about it, optionally one photo (JPEG/PNG/WebP, resized on the phone first).
app.post("/api/medicare/content", requireAuth, wrap(async (req, res) => {
  const b = req.body;
  const title = String(b.title || "").trim().slice(0, 140);
  const kind = b.kind;
  if (!title) return res.status(400).json({ error: "title" });
  if (!["In the field", "Educational", "Mailer follow-up", "Event promo", "Carrier news"].includes(kind)) return res.status(400).json({ error: "kind" });
  let image = null;
  if (b.image) {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(b.image));
    if (!m) return res.status(400).json({ error: "image" });
    const buf = Buffer.from(m[2], "base64");
    if (buf.length > 9 * 1024 * 1024) return res.status(413).json({ error: "That photo is too large. Try a smaller one." });
    const ext = m[1].split("/")[1].replace("jpeg", "jpg");
    image = { buf, type: m[1], name: `${localDate(req)}-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}.${ext}` };
  }
  res.json(await mstore.createContent({ title, kind, brief: String(b.brief || "").slice(0, 2000), campaign: strOrNull(b.campaign, 64), image }));
}));

app.patch("/api/medicare/partner/:id", requireAuth, wrap(async (req, res) => {
  const b = req.body, f = {};
  if ("nextStep" in b) f.nextStep = String(b.nextStep || "").slice(0, 1000);
  if ("disruption" in b) { if (b.disruption !== null && !["HMSA plan closing", "Humana changes", "Devoted fit", "None known"].includes(b.disruption)) return res.status(400).json({ error: "disruption" }); f.disruption = b.disruption; }
  if ("networks" in b) f.networks = (Array.isArray(b.networks) ? b.networks : []).filter((c) => ["Devoted", "UHC", "Humana", "HMSA", "Unknown"].includes(c));
  if ("contacted" in b && b.contacted) f.lastContact = localDate(req);
  res.json(await mstore.updatePartner(req.params.id, f));
}));

// Carrier Portals: Ready to Sell, "checked today", and the login (email or username) and where
// the password lives. Never the password itself.
app.patch("/api/medicare/portal/:id", requireAuth, wrap(async (req, res) => {
  const b = req.body, f = {};
  if ("rts" in b) { if (b.rts !== null && !["Ready to sell", "Action needed", "Pending", "n/a"].includes(b.rts)) return res.status(400).json({ error: "rts" }); f.rts = b.rts; }
  if ("checked" in b && b.checked) f.lastChecked = localDate(req);
  for (const k of ["login", "hint", "notes", "support"]) if (k in b) f[k] = String(b[k] || "").slice(0, 500);
  if ("website" in b) { const u = String(b.website || "").trim(); if (u && !/^https:\/\/[^\s]+$/i.test(u)) return res.status(400).json({ error: "website" }); f.website = u || null; }
  res.json(await mstore.updatePortal(req.params.id, f));
}));

// Medicare Calls: Eric's call log from the Calls tab. The list itself is written by Claude; only the
// log fields are accepted here. The first outcome stamps Called at.
const CALL_TYPES = ["Direct", "Gentle", "Analytical", "Not now"];
const CALL_OUTCOMES = ["Reached", "Left voicemail", "No answer", "Wrong number", "Call back later", "Booked appointment", "Enrolled", "Staying put", "Not interested", "Met", "Rescheduled", "No-show"];
const CALL_SETTINGS = ["Phone call", "In person", "Video call"];
app.patch("/api/medicare/call/:id", requireAuth, wrap(async (req, res) => {
  const b = req.body, f = {};
  if ("outcome" in b) {
    if (b.outcome !== null && b.outcome !== "" && !CALL_OUTCOMES.includes(b.outcome)) return res.status(400).json({ error: "outcome" });
    f.outcome = b.outcome || null;
    if (f.outcome && b.stamp) f.calledAt = new Date().toISOString();
  }
  // Tapping Call stamps Dialed at; during a session the call also carries the session's Key.
  if (b.dialed) f.dialedAt = new Date().toISOString();
  if ("session" in b) { const k = String(b.session || ""); if (k && !/^sess-\d{8}-\d{4}$/.test(k)) return res.status(400).json({ error: "session" }); f.session = k; }
  for (const k of ["recording", "verified", "disclaimer", "soa", "plaud"]) if (k in b) f[k] = !!b[k];
  if ("setting" in b) { if (b.setting && !CALL_SETTINGS.includes(b.setting)) return res.status(400).json({ error: "setting" }); f.setting = b.setting || null; }
  if ("nextDate" in b) { if (!isDay(b.nextDate || null)) return res.status(400).json({ error: "nextDate" }); f.nextDate = b.nextDate || null; }
  for (const [k, max] of [["nextStep", 300], ["notes", 1900], ["newEmail", 200], ["newAddress", 300], ["newPhone", 40],
    ["context", 1500], ["script", 3800], ["voicemail", 600], ["missing", 300]]) if (k in b) f[k] = String(b[k] || "").slice(0, max);
  // Present mode keeps its outline, points shown and close-out checklist as one JSON string.
  if ("presentation" in b) {
    const t = String(b.presentation || "");
    if (t.length > 19000) return res.status(413).json({ error: "presentation too long" });
    if (t) { try { const o = JSON.parse(t); if (!o || typeof o !== "object" || !Array.isArray(o.sections)) throw 0; } catch { return res.status(400).json({ error: "presentation" }); } }
    f.presentation = t;
  }
  // The script wizard in Agent Tools sets the call type and marks its draft.
  if ("type" in b) { if (b.type && !CALL_TYPES.includes(b.type)) return res.status(400).json({ error: "type" }); f.type = b.type || null; }
  if ("scriptBy" in b) { if (b.scriptBy && !["Oggi draft", "Claude"].includes(b.scriptBy)) return res.status(400).json({ error: "scriptBy" }); f.scriptBy = b.scriptBy || null; }
  res.json(await mstore.updateCall(req.params.id, f));
}));

// Call sessions: Start stamps Started and names the session in Hawaii time; End stamps Ended and
// stores the counts the Calls tab worked out from the calls carrying the session's Key.
const hst = (d, o) => new Intl.DateTimeFormat("en-US", { timeZone: "Pacific/Honolulu", ...o }).format(d);
app.post("/api/medicare/call-session", requireAuth, wrap(async (req, res) => {
  const now = new Date();
  const ymd = hst(now, { year: "numeric", month: "2-digit", day: "2-digit" }).replace(/(\d+)\/(\d+)\/(\d+)/, "$3$1$2");
  const hm = hst(now, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).replace(":", "");
  res.json(await mstore.createCallSession({
    name: "Calls · " + hst(now, { weekday: "short", month: "short", day: "numeric" }) + ", " + hst(now, { hour: "numeric", minute: "2-digit" }),
    key: `sess-${ymd}-${hm}`, started: now.toISOString(),
  }));
}));
app.patch("/api/medicare/call-session/:id", requireAuth, wrap(async (req, res) => {
  const b = req.body, f = {};
  if (b.end) f.ended = new Date().toISOString();
  if (b.reopen) f.ended = null;
  for (const k of ["dialed", "reached", "voicemail", "noAnswer", "booked", "plaudNotes", "minutes"]) if (k in b) { const n = Number(b[k]); if (!Number.isFinite(n) || n < 0) return res.status(400).json({ error: k }); f[k] = Math.round(n); }
  if ("note" in b) f.note = String(b.note || "").slice(0, 1000);
  res.json(await mstore.updateCallSession(req.params.id, f));
}));

// Team meetings (/medicare/team): high-level meetings with uplines, carriers and the team. Eric ticks
// Plaud recorded; Claude writes Plaud match and Processed, so neither is accepted here.
const TEAM_KINDS = ["Upline", "Team", "Carrier", "Partner", "Recruit", "Other"];
const TEAM_STATUS = ["Planned", "Prepped", "Held", "Followed up"];
function teamFields(b) {
  const f = {}, no = (k) => Object.assign(new Error(k), { status: 400 });
  if ("title" in b) { f.title = String(b.title || "").trim().slice(0, 160); if (!f.title) throw no("title"); }
  if ("when" in b) { const w = b.when ? String(b.when) : null; if (w && !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?([+-]\d{2}:\d{2}|Z)?)?$/.test(w)) throw no("when"); f.when = w; }
  if ("kind" in b) { if (b.kind && !TEAM_KINDS.includes(b.kind)) throw no("kind"); f.kind = b.kind || null; }
  if ("status" in b) { if (b.status && !TEAM_STATUS.includes(b.status)) throw no("status"); f.status = b.status || null; }
  if ("agenda" in b) {
    if (!Array.isArray(b.agenda) || b.agenda.length > 40) throw no("agenda");
    f.agenda = b.agenda.map((x) => ({ t: String((x && x.t) || "").slice(0, 200), done: !!(x && x.done) })).filter((x) => x.t);
    if (JSON.stringify(f.agenda).length > 1900) throw no("agenda too long");
  }
  if ("plaud" in b) f.plaud = !!b.plaud;
  for (const [k, max] of [["with", 120], ["org", 120], ["strategy", 1900], ["goals", 1900], ["team", 1900], ["notes", 1900], ["decisions", 1900], ["followups", 1900]])
    if (k in b) f[k] = String(b[k] || "").slice(0, max);
  return f;
}
app.patch("/api/medicare/team/:id", requireAuth, wrap(async (req, res) => res.json(await mstore.updateTeamMeeting(req.params.id, teamFields(req.body)))));
app.post("/api/medicare/team", requireAuth, wrap(async (req, res) => {
  const f = teamFields(req.body);
  if (!f.title) return res.status(400).json({ error: "title" });
  res.json(await mstore.createTeamMeeting({ status: "Planned", kind: "Team", ...f }));
}));

// Team announcements: messages for the team WhatsApp chat. Oggi only copies them; nothing is sent.
function announceFields(b) {
  const f = {}, no = (k) => Object.assign(new Error(k), { status: 400 });
  if ("title" in b) { f.title = String(b.title || "").trim().slice(0, 120); if (!f.title) throw no("title"); }
  if ("message" in b) f.message = String(b.message || "").slice(0, 1900);
  if ("status" in b) { if (!["Draft", "Ready", "Posted"].includes(b.status)) throw no("status"); f.status = b.status; }
  if ("pinned" in b) f.pinned = !!b.pinned;
  return f;
}
app.patch("/api/medicare/announcement/:id", requireAuth, wrap(async (req, res) => {
  const f = announceFields(req.body);
  if (f.status === "Posted") f.postedOn = localDate(req);
  else if (f.status) f.postedOn = null;
  res.json(await mstore.updateAnnouncement(req.params.id, f));
}));
app.post("/api/medicare/announcement", requireAuth, wrap(async (req, res) => {
  const f = announceFields(req.body);
  if (!f.message) return res.status(400).json({ error: "message" });
  if (!f.title) f.title = f.message.split(/\s+/).slice(0, 6).join(" ").slice(0, 60);
  res.json(await mstore.createAnnouncement({ status: "Ready", from: "Eric", date: localDate(req), ...f }));
}));
app.delete("/api/medicare/announcement/:id", requireAuth, wrap(async (req, res) => res.json(await mstore.archiveAnnouncement(req.params.id))));

// Leads (/medicare/leads): GHL pipelines synced with the Google Sheet both ways (leads.js). Read-only here,
// apart from Sync now and Add to Calls. Demo mode serves a few made-up rows.
const leadsStore = require("./leads");
const LEADS_DEMO = () => ({ configured: true, missing: [], sheetUrl: "https://docs.google.com/spreadsheets/d/demo/edit", syncedAt: new Date().toISOString(), running: false, error: null, lastPushed: 0, changes: [], pipelines: ["Events", "Retail Market", "Referrals", "T65"],
  leads: [
    { tab: "Retail Market", oppId: "o1", contactId: "c1", name: "Cherry Reganit", phone: "", email: "cherry@example.com", stage: "Permission to Contact Received", tags: "manilaoptical", notes: "[2026-11-13] Picking up glasses for her tenants on Devoted.", added: "2026-11-13", last: "2026-11-13", via: "GHL note", stageChanged: "2026-11-13", source: "", value: 0, opp: "Cherry Reganit", link: "#" },
    { tab: "Events", oppId: "o2", contactId: "c2", name: "Adam Tamayoshi", phone: "(808) 555-0101", email: "adam@example.com", stage: "Awareness", tags: "golf, events", notes: "[2024-08-19] under 65", added: "2024-08-29", last: "", via: "", stageChanged: "2024-08-29", source: "St Louis Class 69", value: 0, opp: "Adam Tamayoshi", link: "#" },
    { tab: "T65", oppId: "o3", contactId: "c3", name: "Christy Fernando", phone: "(808) 555-0102", email: "christy@example.com", stage: "PTC", tags: "t65, kiosk-salt-lake", notes: "", added: "2026-09-26", last: "2026-09-17", via: "People row", stageChanged: "2026-10-26", source: "Devoted kiosk - Salt Lake", value: 725, opp: "Christy Fernando", link: "#" },
    { tab: "Referrals", oppId: "o4", contactId: "c4", name: "Wanda Emilyon", phone: "(808) 555-0103", email: "", stage: "Awareness - Contacting", tags: "jw, referral", notes: "", added: "2026-11-11", last: "", via: "", stageChanged: "2026-11-11", source: "", value: 363, opp: "Wanda Emilyon", link: "#" },
  ] });
app.get("/api/medicare/leads", requireAuth, wrap(async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (DEMO) return res.json(LEADS_DEMO());
  res.json(await leadsStore.get());
}));
app.post("/api/medicare/leads/sync", requireAuth, wrap(async (req, res) => {
  if (DEMO) return res.json(LEADS_DEMO());
  if (!leadsStore.configured()) return res.status(409).json({ error: "Leads sync isn't set up yet." });
  await leadsStore.sync("Sync now");
  res.json(await leadsStore.get());
}));
app.post("/api/medicare/leads/:oppId/call", requireAuth, wrap(async (req, res) => {
  if (!/^[A-Za-z0-9]{2,40}$/.test(req.params.oppId)) return res.status(400).json({ error: "id" });
  if (DEMO) return res.json({ ok: true, name: "Demo lead", order: 9 });
  res.json(await leadsStore.addToCall(req.params.oppId, localDate(req)));
}));

// Call cards: each person's GHL opportunity (any pipeline) with its stage and status, and a link into GHL.
app.post("/api/medicare/call-opps", requireAuth, wrap(async (req, res) => {
  res.set("Cache-Control", "no-store");
  const calls = (Array.isArray(req.body && req.body.calls) ? req.body.calls : []).slice(0, 80)
    .filter((c) => c && typeof c.id === "string")
    .map((c) => ({ id: c.id.slice(0, 64), contact: String(c.contact || "").slice(0, 300), phone: String(c.phone || "").slice(0, 40), email: String(c.email || "").slice(0, 120) }));
  if (DEMO) {
    const demo = [["Sold", "open", "Pipeline.Book"], ["App Scheduled", "open", "Pipeline.RetailMarket"], ["Enrolled", "won", "Pipeline.T65"]];
    const byCall = {};
    calls.forEach((c, i) => { const [stage, status, pipeline] = demo[i % demo.length]; byCall[c.id] = { contacts: [{ id: "demo", link: "#", found: false }], opps: [{ id: "o" + i, who: "", pipeline, stage, status, value: 363, link: "https://app.gohighlevel.com/" }] }; });
    return res.json({ configured: true, byCall });
  }
  res.json(await leadsStore.callOpps(calls));
}));

// Photos and thumbnails are private Notion files with short-lived URLs, so they come through here.
const PLACEHOLDER = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#EDECE6"/><path d="M30 64 L44 48 L54 58 L62 50 L72 64 Z" fill="#D6D5CC"/><circle cx="62" cy="38" r="5" fill="#D6D5CC"/></svg>');
app.get("/api/medicare/img/:id", requireAuth, wrap(async (req, res) => {
  const prop = req.query.p === "Thumbnail" ? "Thumbnail" : "Photo";
  const i = Math.max(0, Math.min(9, Number(req.query.i) || 0));
  const url = await mstore.fileUrl(req.params.id, prop, i);
  if (!url) { res.set("Content-Type", "image/svg+xml"); res.set("Cache-Control", "no-store"); return res.send(PLACEHOLDER); }
  const r = await fetch(url);
  if (!r.ok) return res.status(502).end();
  res.set("Content-Type", r.headers.get("content-type") || "image/jpeg");
  res.set("Cache-Control", "private, max-age=1800");
  res.send(Buffer.from(await r.arrayBuffer()));
}));

// ---------- /flown ----------
// Eric's FLOWN focus sessions (Tim's community): the ritual, the blocks, the tasks he pulls in from
// the brief, and the members' words. Private to him like the rest of Oggi.
const isTime = (v) => v === null || v === undefined || (typeof v === "string" && !isNaN(Date.parse(v)));
function sessionFields(b) {
  const f = {};
  for (const k of ["title", "host", "word", "intention", "gratitude"]) if (k in b) f[k] = String(b[k] || "").slice(0, k === "gratitude" || k === "intention" ? 1500 : 120);
  if ("join" in b) f.join = /^https:\/\//.test(String(b.join || "")) ? String(b.join).slice(0, 500) : null;
  if ("start" in b && isTime(b.start)) { f.start = b.start || null; if ("end" in b && isTime(b.end)) f.end = b.end || null; }
  if ("breathwork" in b) f.breathwork = !!b.breathwork;
  if ("blocks" in b && Array.isArray(b.blocks)) f.blocks = b.blocks;
  if ("quotes" in b && Array.isArray(b.quotes)) f.quotes = b.quotes;
  if ("status" in b && ["Planned", "Done", "Skipped"].includes(b.status)) f.status = b.status;
  if ("calendarId" in b) f.calendarId = b.calendarId ? String(b.calendarId).slice(0, 200) : null;
  return f;
}
function memberFields(b) {
  const f = {};
  for (const k of ["name", "word", "meaning", "note"]) if (k in b) f[k] = String(b[k] || "").slice(0, k === "note" ? 600 : 120);
  if ("role" in b && ["Me", "Host", "Member"].includes(b.role)) f.role = b.role;
  if ("since" in b && isDay(b.since || null)) f.since = b.since || null;
  return f;
}
app.get("/api/flown", requireAuth, wrap(async (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(await fstore.getAll(localDate(req)));
}));
app.post("/api/flown/session", requireAuth, wrap(async (req, res) => {
  const f = sessionFields(req.body);
  if (!f.title || !f.start) return res.status(400).json({ error: "title and start" });
  res.json(await fstore.createSession(f));
}));
app.patch("/api/flown/session/:id", requireAuth, wrap(async (req, res) => res.json(await fstore.updateSession(req.params.id, sessionFields(req.body)))));
app.delete("/api/flown/session/:id", requireAuth, wrap(async (req, res) => res.json(await fstore.removeSession(req.params.id))));
app.post("/api/flown/member", requireAuth, wrap(async (req, res) => {
  const f = memberFields(req.body);
  if (!f.name) return res.status(400).json({ error: "name" });
  res.json(await fstore.createMember(f));
}));
app.patch("/api/flown/member/:id", requireAuth, wrap(async (req, res) => res.json(await fstore.updateMember(req.params.id, memberFields(req.body)))));
app.delete("/api/flown/member/:id", requireAuth, wrap(async (req, res) => res.json(await fstore.removeMember(req.params.id))));
app.get("/flown", (req, res) => {
  res.set("Cache-Control", "no-cache");
  res.sendFile(path.join(__dirname, "public", "flown.html"));
});

// ---------- /meow ----------
// What Meow learns (meowlog.js): real minutes per kind of block, and what was left at the end of the day.
const mDate = (v) => { const d = String(v || ""); if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(Date.parse(d))) throw Object.assign(new Error("date"), { status: 400 }); return d; };
const mId = (v) => { const s = String(v || ""); if (!/^[\w-]{1,80}$/.test(s)) throw Object.assign(new Error("id"), { status: 400 }); return s; };
app.get("/api/meow", requireAuth, wrap(async (req, res) => { res.set("Cache-Control", "no-store"); res.json(await meowlog.get()); }));
app.post("/api/meow/time", requireAuth, wrap(async (req, res) => {
  const b = req.body || {}, m = b.m == null ? null : Math.round(Number(b.m));
  if (m !== null && !(m >= 1 && m <= 600)) throw Object.assign(new Error("minutes"), { status: 400 });
  if (m !== null && !/^[A-Za-z]{1,20}:[a-z]{1,20}$/.test(b.k || "")) throw Object.assign(new Error("kind"), { status: 400 });
  await meowlog.time({ k: b.k, m, e: Math.round(Number(b.e)) || 0, d: mDate(b.date), id: mId(b.id) }); res.json({ ok: true });
}));
app.put("/api/meow/roll", requireAuth, wrap(async (req, res) => {
  const date = mDate(req.body.date), p = req.body.plan; let plan = null;
  if (p && typeof p === "object" && p.blocks && typeof p.blocks === "object") {
    const n = (v, a, b) => Math.max(a, Math.min(b, Math.round(Number(v)) || 0));
    plan = { at: n(p.at, 0, 9e15), made: /^\d{4}-\d{2}-\d{2}$/.test(p.made || "") ? p.made : undefined, landed: !!p.landed, on: (Array.isArray(p.on) ? p.on : []).slice(0, 10).map((x) => vbStr(x, 20)), order: vbStr(p.order, 10), blocks: {}, names: {} };
    for (const [id, x] of Object.entries(p.blocks).slice(0, 120)) if (/^[\w:-]{1,80}$/.test(id) && Array.isArray(x)) plan.blocks[id] = [["day", "pile", "shelf", "done"].includes(x[0]) ? x[0] : "pile", n(x[1], 0, 1440), n(x[2], 5, 720), !!x[3], !!x[4], !!x[5], null, !!x[7], x[8] == null ? null : n(x[8], 0, 1440), n(x[9], 0, 9e7), !!x[10]];
    for (const [k, t] of Object.entries(p.names || {}).slice(0, 30)) if (plan.blocks[k]) plan.names[k] = vbStr(t, 120);
  }
  await meowlog.roll(date, Array.isArray(req.body.ids) ? req.body.ids.slice(0, 40).map(mId) : null, plan); res.json({ ok: true });
  if (plan && req.body.ids) chours.fromPlan(date, plan.blocks).catch((e) => console.error("client hours", e.message));
}));
// The day calendar where Meow stacks the open items. It reads /api/brief and closes items through
// PATCH /api/item/:id like the rest of Oggi; the plan for the day stays on the device.
app.get(["/meow", "/meow/"], (req, res) => {
  if (!authed(req)) return res.redirect("/");
  res.set("Cache-Control", "no-cache");
  res.sendFile(path.join(__dirname, "public", "meow.html"));
});

// ---------- /coin ----------
// Eric's credit cards, payments, spending by category and reimbursements, with Covey as the coach.
// Claude writes cards and spending from statements; the page edits reimbursements only.
const REIMB_STATUS = ["Owed", "Requested", "Paid back"];
function reimbFields(b) {
  const f = {};
  for (const k of ["name", "owedBy", "card", "note"]) if (k in b) f[k] = String(b[k] || "").slice(0, k === "note" ? 800 : 160);
  if ("amount" in b) { const v = b.amount === "" || b.amount == null ? null : Number(b.amount); f.amount = v == null || !isFinite(v) ? null : Math.round(v * 100) / 100; }
  if ("spentOn" in b && isDay(b.spentOn || null)) f.spentOn = b.spentOn || null;
  if ("status" in b && REIMB_STATUS.includes(b.status)) f.status = b.status;
  return f;
}
app.get("/api/coin", requireAuth, wrap(async (req, res) => { res.set("Cache-Control", "no-store"); res.json(await coinstore.getAll()); }));
app.post("/api/coin/reimb", requireAuth, wrap(async (req, res) => {
  const f = reimbFields(req.body);
  if (!f.name) return res.status(400).json({ error: "name" });
  res.json(await coinstore.createReimb(f));
}));
app.patch("/api/coin/reimb/:id", requireAuth, wrap(async (req, res) => res.json(await coinstore.updateReimb(req.params.id, reimbFields(req.body)))));
app.get("/coin", (req, res) => { res.set("Cache-Control", "no-cache"); res.sendFile(path.join(__dirname, "public", "coin.html")); });
app.get(["/phone", "/phone/"], (req, res) => { res.set("Cache-Control", "no-cache"); res.sendFile(path.join(__dirname, "public", "phone.html")); });
app.get(["/coin/strategy", "/coin/strategy/"], (req, res) => { res.set("Cache-Control", "no-cache"); res.sendFile(path.join(__dirname, "public", "coin-strategy.html")); });

// ---------- /networth ----------
// Net worth, a lite balance sheet, money in and out by month and the path to the target (networth.js).
// Figures live in Notion only. A view-only copy reaches mentors through /api/v/:token/networth below.
const NW_TYPES = ["Cash", "Investments", "Retirement", "Real estate", "Business", "Vehicle", "Other", "Mortgage", "Loan", "Other debt"];
const nwId = (v) => { if (!/^(new|[\w-]{1,40})$/.test(String(v))) throw bad("id"); return v; };
const nwMoney = (v, what) => { const n = Number(String(v == null ? "" : v).replace(/[$,\s]/g, "")); if (!isFinite(n) || n < 0 || n > 1e10) throw bad(`Enter ${what} as a number.`); return Math.round(n * 100) / 100; };
app.get("/networth", (req, res) => { if (!authed(req)) return res.redirect("/"); res.set("Cache-Control", "no-cache").set("X-Robots-Tag", "noindex"); res.sendFile(path.join(__dirname, "public", "networth.html")); });
app.get("/api/networth", requireAuth, wrap(async (req, res) => { res.set("Cache-Control", "no-store"); res.json(await nworth.mine()); }));
// What a mentor would see, for the signed-in preview of the mentor page (same answer as /api/v/:token/networth).
app.get("/api/networth/mentor", requireAuth, wrap(async (req, res) => { res.set("Cache-Control", "no-store"); const v = await nworth.mentor(); res.json(v.on ? v : { on: false, message: "Eric's net worth page is private right now. Contact Eric to request access." }); }));
app.get("/api/networth/settings", requireAuth, wrap(async (req, res) => { res.set("Cache-Control", "no-store"); res.json(await nworth.settings()); }));
app.put("/api/networth/account/:id", requireAuth, wrap(async (req, res) => {
  const b = req.body || {};
  const name = vbStr(b.name, 80); if (!name) throw bad("Give the account a name.");
  const kind = b.kind === "Owe" ? "Owe" : "Own";
  const type = NW_TYPES.includes(b.type) ? b.type : kind === "Owe" ? "Other debt" : "Other";
  await nworth.saveAccount(nwId(req.params.id), { name, kind, type, value: nwMoney(b.value, "the value"), note: vbStr(b.note, 300) });
  res.json({ ok: true });
}));
app.delete("/api/networth/account/:id", requireAuth, wrap(async (req, res) => { await nworth.deleteAccount(nwId(req.params.id)); res.json({ ok: true }); }));
app.put("/api/networth/flow/:id", requireAuth, wrap(async (req, res) => {
  const b = req.body || {};
  const month = String(b.month || ""); if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) throw bad("Pick a month.");
  const line = vbStr(b.line, 60); if (!line) throw bad("Say where the money came from or went.");
  await nworth.saveFlow(nwId(req.params.id), { month, kind: b.kind === "Out" ? "Out" : "In", line, amount: nwMoney(b.amount, "the amount") });
  res.json({ ok: true });
}));
app.delete("/api/networth/flow/:id", requireAuth, wrap(async (req, res) => { await nworth.deleteFlow(nwId(req.params.id)); res.json({ ok: true }); }));
app.put("/api/networth/goal", requireAuth, wrap(async (req, res) => {
  const b = req.body || {}, f = {};
  if ("target" in b) f.target = b.target === "" || b.target == null ? null : nwMoney(b.target, "the target");
  if ("incomeGoal" in b) f.incomeGoal = b.incomeGoal === "" || b.incomeGoal == null ? null : nwMoney(b.incomeGoal, "the income goal");
  if ("by" in b) { if (b.by && !/^\d{4}-\d{2}-\d{2}$/.test(b.by)) throw bad("Pick a date."); f.by = b.by || null; }
  if ("mentor" in b) f.mentor = b.mentor === true;
  await nworth.saveGoal(f);
  res.json({ ok: true });
}));

// ---------- /feeding ----------
// The Nov 11 SCE lunch for 70 at Kingdom Hall C: dishes and cooks, supplies, the timeline, notes.
// One Notion table (Feeding), one row per thing. Private to Eric like the rest of Oggi.
const FEED_KINDS = ["Dish", "Supply", "Step", "Note"];
function feedFields(b) {
  const f = {};
  const lim = { name: 200, who: 120, amount: 160, cat: 60, time: 40, needs: 400, notes: 4000 };
  for (const k of Object.keys(lim)) if (k in b) f[k] = String(b[k] ?? "").slice(0, lim[k]);
  if ("kind" in b && FEED_KINDS.includes(b.kind)) f.kind = b.kind;
  if ("order" in b && Number.isFinite(Number(b.order))) f.order = Number(b.order);
  if ("status" in b && ["asked", "confirmed", "cooking", "delivered"].includes(b.status)) f.status = b.status;
  if ("source" in b && ["costco", "borrow", "have", "cook"].includes(b.source)) f.source = b.source;
  if ("day" in b && ["prep", "event", "after"].includes(b.day)) f.day = b.day;
  for (const k of ["got", "returned", "fixed", "done"]) if (k in b) f[k] = !!b[k];
  if ("checks" in b && Array.isArray(b.checks)) f.checks = b.checks.map(String).slice(0, 10);
  return f;
}
app.get("/api/feeding", requireAuth, wrap(async (req, res) => { res.set("Cache-Control", "no-store"); res.json(await feedstore.getAll()); }));
app.post("/api/feeding", requireAuth, wrap(async (req, res) => {
  const f = feedFields(req.body);
  if (!f.kind || !f.name) return res.status(400).json({ error: "kind and name" });
  res.json(await feedstore.create(f));
}));
app.patch("/api/feeding/:id", requireAuth, wrap(async (req, res) => res.json(await feedstore.update(req.params.id, feedFields(req.body)))));
app.delete("/api/feeding/:id", requireAuth, wrap(async (req, res) => res.json(await feedstore.remove(req.params.id))));
app.get("/feeding", (req, res) => {
  res.set("Cache-Control", "no-cache");
  res.sendFile(path.join(__dirname, "public", "feeding.html"));
});

// ---------- /coach (Roger) ----------
app.get("/api/coach", requireAuth, wrap(async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (DEMO) return res.json({ today: null, yesterday: { day: "", win: "Two enrollments: Henry and Thelma.", rogerMorning: "", rogerPick: "", habits: {} }, streaks: {}, books: [{ title: "Atomic Habits", author: "James Clear", chapter: "Chapter 2: how habits shape identity", chapterNo: "2", themes: ["Habits"],
    takeaways: [{ text: "Every small action is a vote for the kind of person you are becoming. You don't need a unanimous vote, just a majority.", mine: false }] }] });
  try { res.json(await coach.getAll(localDate(req))); }
  catch (e) { if (e.status === 404 || e.status === 403) return res.json({ error: "share" }); throw e; }
}));
app.post("/api/coach", requireAuth, wrap(async (req, res) => {
  const b = req.body || {}, f = {};
  for (const k of ["win", "grateful", "book", "chapter", "notes", "apply", "point", "tomorrow"]) if (k in b) f[k] = String(b[k] || "").slice(0, 4000);
  if (b.habits && typeof b.habits === "object") { f.habits = {}; for (const h of coach.HABITS) if (h in b.habits) f.habits[h] = !!b.habits[h]; }
  if ("water" in b) f.water = b.water === "" || b.water == null ? null : Math.max(0, Math.min(20, Number(b.water) || 0));
  if ("mood" in b) { if (b.mood && !["Great", "Good", "Okay", "Rough"].includes(b.mood)) throw bad("mood"); f.mood = b.mood || null; }
  if ("checkedOut" in b) f.checkedOut = !!b.checkedOut;
  if (DEMO) return res.json({ ok: true });
  const saved = await coach.save(localDate(req), f);
  // Roger asked about one point: keep Eric's answer on that takeaway or quote too, for /libri.
  if (b.quoteId && /^[0-9a-f-]{32,36}$/i.test(String(b.quoteId)) && f.apply && f.apply.trim())
    await libri.applyTo(String(b.quoteId), localDate(req), f.apply).catch((e) => console.error("libri apply", e.message));
  res.json(saved);
}));
app.get(["/coach", "/coach/*"], (req, res) => {
  res.set("Cache-Control", "no-cache");
  res.sendFile(path.join(__dirname, "public", "coach.html"));
});

// ---------- /techstack ----------
// Claude skills (with their flow diagrams), the apps Eric built, and his software and SaaS. Read live from Notion:
// Apps & AI Projects and Tech Stack Inventory. Diagrams are private Notion files, so they come through here.
app.get("/api/techstack", requireAuth, wrap(async (req, res) => { res.set("Cache-Control", "no-store"); res.json(await techstack.list(req.query.fresh === "1")); }));
app.get("/api/techstack/img/:id", requireAuth, wrap(async (req, res) => {
  if (!/^[0-9a-z-]{4,40}$/i.test(req.params.id)) throw bad("id");
  const img = await techstack.image(req.params.id);
  if (!img) { res.set("Content-Type", "image/svg+xml"); res.set("Cache-Control", "no-store"); return res.send(PLACEHOLDER); }
  res.set("Content-Type", img.type);
  res.set("Cache-Control", "private, max-age=600");
  res.send(img.buf);
}));
app.get(["/techstack", "/techstack/"], (req, res) => {
  res.set("Cache-Control", "no-cache");
  res.sendFile(path.join(__dirname, "public", "techstack.html"));
});

// ---------- /libri (books) ----------
// The cover shelf and a page per book: takeaways, Eric's lines, Roger's answers, notes, quiz. Notion: Books, Quotes, Daily Log.
const isId = (s) => /^[0-9a-f-]{32,36}$/i.test(String(s || "")) || (DEMO && /^[a-z0-9]{2,8}$/i.test(String(s || "")));
app.get("/api/libri", requireAuth, wrap(async (req, res) => { res.set("Cache-Control", "no-store"); res.json(await libri.list()); }));
app.get("/api/libri/:id", requireAuth, wrap(async (req, res) => {
  if (!isId(req.params.id)) throw bad("id");
  res.set("Cache-Control", "no-store");
  res.json(await libri.get(req.params.id));
}));
app.post("/api/libri/:id/quote", requireAuth, wrap(async (req, res) => {
  if (!isId(req.params.id)) throw bad("id");
  const b = req.body || {}, text = String(b.text || "").trim();
  if (!text) throw bad("text");
  res.json(await libri.addQuote(req.params.id, { text: text.slice(0, 1900), chapter: String(b.chapter || "").slice(0, 60), page: String(b.page || "").slice(0, 30), why: String(b.why || "").slice(0, 1900) }));
}));
app.patch("/api/libri/quote/:id", requireAuth, wrap(async (req, res) => {
  if (!isId(req.params.id)) throw bad("id");
  const b = req.body || {}, f = {};
  if ("favorite" in b) f.favorite = !!b.favorite;
  if ("why" in b) f.why = String(b.why || "").slice(0, 1900);
  res.json(await libri.updateQuote(req.params.id, f));
}));
app.post("/api/libri/:id/quiz", requireAuth, wrap(async (req, res) => {
  if (!isId(req.params.id)) throw bad("id");
  const pct = Math.round(Number((req.body || {}).pct));
  if (!Number.isFinite(pct) || pct < 0 || pct > 100) throw bad("pct");
  res.json(await libri.saveQuiz(req.params.id, localDate(req), pct));
}));
app.post("/api/libri/:id/club", requireAuth, wrap(async (req, res) => res.json(await libri.requestClub(req.params.id))));
app.post("/api/libri/:id/club/answer", requireAuth, wrap(async (req, res) => {
  const q = String(req.body.q || "").trim(), text = String(req.body.text || "").trim();
  if (!q || !text) throw bad("answer");
  res.json(await libri.clubAnswer(req.params.id, localDate(req), q.slice(0, 600), text.slice(0, 1500)));
}));
app.get(["/libri", "/libri/", "/libri/:id"], (req, res) => {
  res.set("Cache-Control", "no-cache");
  res.sendFile(path.join(__dirname, "public", "libri.html"));
});

// ---------- /curious (Curious Conversations; was /parli, then /HeyGrok) ----------
// Eric's talks with Grok, read live from one Notion page, with a picture, a quiz and his own reflections on each.
const isTalk = (s) => /^[a-z0-9-]{1,90}$/.test(String(s || ""));
app.get("/api/parli", requireAuth, wrap(async (req, res) => { res.set("Cache-Control", "no-store"); res.json(await parli.list(req.query.fresh === "1")); }));
app.get("/api/parli/media/:row/:i", requireAuth, wrap(async (req, res) => {
  if (!/^[0-9a-z-]{4,40}$/i.test(req.params.row) || !/^\d{1,2}$/.test(req.params.i)) throw bad("media");
  const img = await parli.media(req.params.row, Number(req.params.i));
  if (!img) return res.status(404).end();
  res.set("Content-Type", img.type);
  res.set("Cache-Control", "private, max-age=3600");
  res.send(img.buf);
}));
app.post("/api/parli/:key/reflect", requireAuth, wrap(async (req, res) => {
  const text = String((req.body || {}).text || "").trim();
  if (!isTalk(req.params.key) || !text) throw bad("reflection");
  res.json(await parli.reflect(req.params.key, localDate(req), text.slice(0, 1800)));
}));
app.post("/api/parli/:key/quiz", requireAuth, wrap(async (req, res) => {
  const pct = Math.round(Number((req.body || {}).pct));
  if (!isTalk(req.params.key) || !Number.isFinite(pct) || pct < 0 || pct > 100) throw bad("pct");
  res.json(await parli.saveQuiz(req.params.key, localDate(req), pct));
}));
// Renamed from /parli on 26 Dec 2026 and from /HeyGrok on 27 Dec 2026; old links still land on the right conversation.
app.get(["/parli", "/parli/", "/parli/:key", "/HeyGrok", "/HeyGrok/", "/HeyGrok/:key"], (req, res) => res.redirect(301, "/curious" + (req.params.key ? "/" + encodeURIComponent(req.params.key) : "")));
app.get(["/curious", "/curious/", "/curious/:key"], (req, res) => {
  res.set("Cache-Control", "no-cache");
  res.sendFile(path.join(__dirname, "public", "heygrok.html"));
});

// ---------- /fit (London) ----------
// Eric's training: one Workout Log row per set, a Sunday check-in (waist, photos taken, never weight),
// and the fitness habits on the Daily Log row Roger also reads. The program is public/fit-data.js.
const FIT_SESSIONS = ["Kahala A", "Beach B", "Maltas", "Kahala C", "Beach D", "Full Body A", "Full Body B", "Full Body C", "Full Body D", "Upper A", "Lower A", "Upper B", "Lower B", "Extra"];
const FIT_HABITS = ["Workout", "Walk", "Protein every meal", "No sugary drinks", "Veg at 2 meals", "Bed by 10"];
const isoDay = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : null);
const num = (v, lo, hi) => { if (v === "" || v == null) return null; const x = Number(v); if (!Number.isFinite(x)) throw bad("number"); return Math.max(lo, Math.min(hi, x)); };
app.get("/api/fit", requireAuth, wrap(async (req, res) => {
  res.set("Cache-Control", "no-store");
  try { res.json(await fitstore.getAll(localDate(req))); }
  catch (e) { if (e.status === 404 || e.status === 403) return res.json({ error: "share" }); throw e; }
}));
app.post("/api/fit/set", requireAuth, wrap(async (req, res) => {
  const b = req.body || {};
  const date = isoDay(b.date) || localDate(req);
  const ex = clip(b.ex, 60).replace(/[^a-z0-9-]/g, "");
  if (!ex || !FIT_SESSIONS.includes(b.session)) throw bad("ex and session");
  const set = Math.round(num(b.set, 1, 10) || 0); if (!set) throw bad("set");
  const reps = num(b.reps, 0, 100); if (reps == null) throw bad("reps");
  res.json(await fitstore.saveSet({ date, ex, session: b.session, exercise: clip(b.exercise, 80), set, weight: num(b.weight, -400, 2000) ?? 0, reps: Math.round(reps), week: Math.round(num(b.week, 0, 99) || 0) }));
}));
app.post("/api/fit/set/remove", requireAuth, wrap(async (req, res) => {
  const key = clip(req.body && req.body.key, 120);
  if (!/^\d{4}-\d{2}-\d{2}__[a-z0-9-]+__\d+$/.test(key)) throw bad("key");
  res.json(await fitstore.removeSet(key));
}));
app.post("/api/fit/checkin", requireAuth, wrap(async (req, res) => {
  const b = req.body || {}, f = {};
  const day = isoDay(b.day) || localDate(req);
  if ("waist" in b) f.waist = num(b.waist, 15, 80);
  if ("photos" in b) f.photos = !!b.photos;
  if ("note" in b) f.note = clip(b.note, 1000);
  res.json(await fitstore.saveCheckin(day, f));
}));
app.post("/api/fit/habits", requireAuth, wrap(async (req, res) => {
  const b = req.body || {}, f = {};
  if (b.habits && typeof b.habits === "object") { f.habits = {}; for (const h of FIT_HABITS) if (h in b.habits) f.habits[h] = !!b.habits[h]; }
  if ("water" in b) f.water = num(b.water, 0, 20);
  if ("walkMin" in b) f.walkMin = num(b.walkMin, 0, 600);
  if ("steps" in b) f.steps = num(b.steps, 0, 100000);
  res.json(await fitstore.saveHabits(localDate(req), f));
}));
// Meals: one Fuel Log row each, with London's note written by the page and stored beside it.
const FIT_MEALS = ["Breakfast", "Lunch", "Dinner", "Snack", "Shake"], FIT_HOWS = ["Plate", "Numbers", "Saved", "Claude"];
const FIT_MACROS = { cal: [0, 5000], protein: [0, 400], carbs: [0, 800], fat: [0, 400], fiber: [0, 200], sugar: [0, 600], added: [0, 600] };
function mealFields(b, creating) {
  const f = {};
  if ("name" in b || creating) { f.name = clip(b.name, 120); if (!f.name) throw bad("name"); }
  if ("at" in b || creating) { const at = String(b.at || ""); if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?([+-]\d{2}:\d{2}|Z)$/.test(at)) throw bad("at"); f.at = at; }
  if ("meal" in b) { if (b.meal && !FIT_MEALS.includes(b.meal)) throw bad("meal"); f.meal = b.meal || null; }
  if ("how" in b) { if (b.how && !FIT_HOWS.includes(b.how)) throw bad("how"); f.how = b.how || null; }
  if ("items" in b) f.items = clip(b.items, 1500);
  if ("london" in b) f.london = clip(b.london, 1000);
  if ("saved" in b) f.saved = !!b.saved;
  for (const [k, [lo, hi]] of Object.entries(FIT_MACROS)) if (k in b) f[k] = num(b[k], lo, hi);
  return f;
}
app.post("/api/fit/meal", requireAuth, wrap(async (req, res) => res.json(await fitstore.addMeal(mealFields(req.body || {}, true)))));
app.patch("/api/fit/meal/:id", requireAuth, wrap(async (req, res) => res.json(await fitstore.updateMeal(req.params.id, mealFields(req.body || {}, false)))));
app.delete("/api/fit/meal/:id", requireAuth, wrap(async (req, res) => res.json(await fitstore.removeMeal(req.params.id))));
app.get(["/fit", "/fit/*"], (req, res) => {
  res.set("Cache-Control", "no-cache");
  res.sendFile(path.join(__dirname, "public", "fit.html"));
});

// ---------- /italian ----------
// Eric's Italian lessons: the word index (counted once per day), the lessons, and a reader that
// marks the words he already knows in anything he pastes or uploads.
const clip = (v, n) => String(v || "").replace(/\s+/g, " ").trim().slice(0, n);
const IT_SESSIONS = ["Wednesday night", "Sunday morning", "Extra", "Self-study"];
app.get("/api/italian", requireAuth, wrap(async (req, res) => { res.set("Cache-Control", "no-store"); res.json({ ...(await istore.getAll(localDate(req))), teacherPin: !!(await teacherHash()) }); }));
app.post("/api/italian/word", requireAuth, wrap(async (req, res) => {
  const italian = clip(req.body.italian, 120);
  if (!italian || !/\p{L}/u.test(italian)) throw bad("italian");
  const lessonId = req.body.lessonId ? String(req.body.lessonId).slice(0, 64) : null;
  res.json(await istore.addWord({ italian, english: clip(req.body.english, 200), lessonId }, localDate(req)));
}));
app.patch("/api/italian/word/:id", requireAuth, wrap(async (req, res) => {
  const b = req.body, f = {};
  if ("status" in b) { if (!["New", "Learning", "Known"].includes(b.status)) throw bad("status"); f.status = b.status; }
  for (const [k, n] of [["english", 200], ["note", 600], ["example", 400]]) if (k in b) f[k] = clip(b[k], n);
  res.json(await istore.updateWord(req.params.id, f));
}));
app.post("/api/italian/seen", requireAuth, wrap(async (req, res) => {
  const ids = Array.isArray(req.body.ids) ? [...new Set(req.body.ids.map(String))].slice(0, 150) : [];
  res.json(await istore.markSeen(ids, localDate(req)));
}));
app.post("/api/italian/lesson", requireAuth, wrap(async (req, res) => {
  const session = IT_SESSIONS.includes(req.body.session) ? req.body.session : "Extra";
  const extra = {};
  if (session === "Self-study") {
    const m = Math.round(Number(req.body.minutes));
    if (!(m > 0 && m <= 600)) throw bad("minutes");
    extra.minutes = m;
    if (req.body.note) extra.note = clip(req.body.note, 300);
  }
  res.json(await istore.lessonFor(localDate(req), session, clip(req.body.name, 80) || "Lesson", extra));
}));
app.patch("/api/italian/lesson/:id", requireAuth, wrap(async (req, res) => res.json(await istore.updateLesson(req.params.id, { note: clip(req.body.note, 1500) }))));
// A PDF comes up as raw bytes; pdf.js pulls its text on the server so the page's CSP stays strict.
app.post("/api/italian/pdf", requireAuth, express.raw({ type: "application/pdf", limit: "15mb" }), wrap(async (req, res) => {
  if (!Buffer.isBuffer(req.body) || req.body.subarray(0, 5).toString() !== "%PDF-") throw bad("not a PDF");
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(req.body), disableFontFace: true, isEvalSupported: false, useSystemFonts: false }).promise;
  const pages = [];
  for (let i = 1; i <= Math.min(doc.numPages, 60); i++) {
    const c = await (await doc.getPage(i)).getTextContent();
    pages.push(c.items.map((it) => (it.str || "") + (it.hasEOL ? "\n" : " ")).join("").replace(/[ \t]+/g, " ").trim());
  }
  res.json({ text: pages.join("\n\n").slice(0, 200000), pages: doc.numPages });
}));
// ---- sources: transcripts, PDFs, screenshots, articles — the places Eric meets his words ----
// Text is kept whole (multi-line), so a transcript keeps its lines and the English can sit line by line beside it.
const longText = (v, n) => String(v || "").replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, n);
app.post("/api/italian/source", requireAuth, wrap(async (req, res) => {
  const b = req.body;
  const text = longText(b.text, 200000);
  if (!text || !/\p{L}/u.test(text)) throw bad("text");
  const link = String(b.link || "").trim();
  if (link && !/^https:\/\/\S+$/i.test(link)) throw bad("link must start with https://");
  const english = longText(b.english, 200000);
  res.json(await istore.createSource({ title: clip(b.title, 150) || "Untitled · " + localDate(req), kind: clip(b.kind, 20), link: link.slice(0, 1000),
    text, english, englishFrom: english ? (b.englishFrom === "Machine" ? "Machine" : "Human") : null, note: clip(b.note, 600) }, localDate(req)));
}));
app.patch("/api/italian/source/:id", requireAuth, wrap(async (req, res) => {
  const b = req.body, f = {};
  if ("archived" in b) f.archived = !!b.archived;
  if ("title" in b) f.title = clip(b.title, 150);
  if ("kind" in b) f.kind = clip(b.kind, 20);
  if ("note" in b) f.note = clip(b.note, 600);
  res.json(await istore.updateSource(req.params.id, f));
}));
// A screenshot of Italian text: read on the server with Tesseract (Italian model bundled, nothing leaves the server).
let ocrWorker = null, ocrBusy = Promise.resolve();
async function ocr(buf) {
  if (!ocrWorker) {
    const { createWorker } = require("tesseract.js");
    const langPath = require("path").join(require("path").dirname(require.resolve("@tesseract.js-data/ita/package.json")), "4.0.0_best_int");
    ocrWorker = createWorker("ita", 1, { langPath, cacheMethod: "none", gzip: true, logger: () => {}, errorHandler: () => {} });
  }
  const w = await ocrWorker;
  const run = ocrBusy.then(() => w.recognize(buf));
  ocrBusy = run.catch(() => {});
  const r = await run;
  return (r.data.text || "").replace(/-\n(?=\p{Ll})/gu, "").replace(/[ \t]+\n/g, "\n").trim();
}
app.post("/api/italian/ocr", requireAuth, express.raw({ type: ["image/png", "image/jpeg", "image/webp", "image/gif", "image/bmp"], limit: "10mb" }), wrap(async (req, res) => {
  if (!Buffer.isBuffer(req.body) || req.body.length < 64) throw bad("not an image");
  res.json({ text: (await ocr(req.body)).slice(0, 60000) });
}));
// Eric's side of assignments: requests to Claude (made on the next Italian brief), writing for the
// teacher to correct, answers and quiz scores.
const IT_KINDS_OWNER = ["Request", "Writing"];
app.post("/api/italian/assign", requireAuth, wrap(async (req, res) => {
  const kind = IT_KINDS_OWNER.includes(req.body.kind) ? req.body.kind : null;
  if (!kind) throw bad("kind");
  const body = String(req.body.body || "").slice(0, 6000).trim();
  if (!body) throw bad("body");
  res.json(await istore.createAssign({ kind, from: "Eric", status: kind === "Request" ? "Queued" : "Submitted", title: clip(req.body.title, 120) || clip(body, 60), body }));
}));
app.patch("/api/italian/assign/:id", requireAuth, wrap(async (req, res) => {
  const a = await istore.getAssign(req.params.id);
  if (!a || a.kind === "Access") throw bad("not found");
  const b = req.body, f = {};
  if ("answer" in b) f.answer = String(b.answer || "").slice(0, 6000);
  if ("status" in b) { if (!["Submitted", "Done", "Archived", "Assigned"].includes(b.status)) throw bad("status"); f.status = b.status; if (b.status === "Done" || b.status === "Submitted") f.doneOn = localDate(req); }
  if ("score" in b) { const n = Number(b.score); if (!(n >= 0 && n <= 100)) throw bad("score"); f.score = Math.round(n); }
  if (a.from === "Eric" && "body" in b) f.body = String(b.body || "").slice(0, 6000);
  res.json(await istore.updateAssign(a.id, f));
}));

// ---- the teacher: a PIN page at /italian/teacher, nothing else in Oggi ----
// The PIN is set by Eric on /italian and kept as a salted scrypt hash in Notion. A teacher session is
// its own cookie, scoped to /api/italian/t, and stops working the moment Eric changes or removes the PIN.
let tCache = { at: 0, hash: null };
async function teacherHash() {
  if (Date.now() - tCache.at < 60_000) return tCache.hash;
  const a = await istore.getAccess().catch(() => null);
  tCache = { at: Date.now(), hash: a && a.hash ? a.hash : null };
  return tCache.hash;
}
const pinVersion = (hash) => crypto.createHash("sha256").update(hash).digest("base64url").slice(0, 16);
function checkPin(pin, hash) {
  const [salt, want] = String(hash).split(":");
  if (!salt || !want) return false;
  const got = crypto.scryptSync(String(pin), Buffer.from(salt, "base64url"), 32);
  const w = Buffer.from(want, "base64url");
  return w.length === got.length && crypto.timingSafeEqual(got, w);
}
app.post("/api/italian/teacher-pin", requireAuth, wrap(async (req, res) => {
  if (req.body.off) { await istore.setAccess(""); tCache = { at: 0, hash: null }; return res.json({ on: false }); }
  const pin = String(req.body.pin || "").trim();
  if (!/^\d{6,8}$/.test(pin)) throw bad("Use 6 to 8 digits.");
  const salt = crypto.randomBytes(16);
  await istore.setAccess(salt.toString("base64url") + ":" + crypto.scryptSync(pin, salt, 32).toString("base64url"));
  tCache = { at: 0, hash: null };
  res.json({ on: true });
}));
const tFails = new Map(); // ip -> { n, until }
let tGlobal = { n: 0, since: Date.now(), until: 0 };
app.post("/auth/italian-teacher", wrap(async (req, res) => {
  const now = Date.now();
  if (now - tGlobal.since > 3600_000) tGlobal = { n: 0, since: now, until: 0 };
  if (tGlobal.until > now) return res.status(429).json({ error: "Too many wrong PINs. Try again in an hour." });
  const ip = req.ip || "?";
  const f = tFails.get(ip) || { n: 0, until: 0 };
  if (f.until > now) return res.status(429).json({ error: `Too many wrong tries. Try again in ${Math.ceil((f.until - now) / 60000)} minutes.` });
  const hash = await teacherHash();
  if (!hash) return res.status(503).json({ error: "Teacher access isn't turned on." });
  if (!checkPin(String(req.body.pin || "").trim(), hash)) {
    f.n += 1; if (f.n >= 5) { f.until = now + 15 * 60_000; f.n = 0; }
    tFails.set(ip, f);
    tGlobal.n += 1; if (tGlobal.n >= 20) tGlobal.until = now + 3600_000;
    return res.status(401).json({ error: "That PIN isn't right." });
  }
  tFails.delete(ip);
  const t = sign({ k: "teacher", v: pinVersion(hash), exp: now + 120 * 24 * 3600_000 });
  const secure = BASE_URL.startsWith("https") ? "; Secure" : "";
  res.set("Set-Cookie", `oggi_it=${encodeURIComponent(t)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${120 * 24 * 3600}${secure}`);
  res.json({ ok: true });
}));
app.post("/auth/italian-teacher/signout", (req, res) => { res.set("Set-Cookie", "oggi_it=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0"); res.json({ ok: true }); });
function requireTeacher(req, res, next) {
  const p = verify(cookie(req, "oggi_it"));
  if (!p || p.k !== "teacher") return res.status(401).json({ error: "pin" });
  teacherHash().then((hash) => (hash && p.v === pinVersion(hash) ? next() : res.status(401).json({ error: "pin" })), () => res.status(502).json({ error: "failed" }));
}
const T_EDIT = ["Assignment", "Text", "Writing", "Quiz"];
app.get("/api/italian/t", requireTeacher, wrap(async (req, res) => {
  res.set("Cache-Control", "no-store");
  const all = await istore.getAll(localDate(req));
  res.json({ words: all.words, lessons: all.lessons.map(({ plaud, ...l }) => l), events: all.events, assignments: all.assignments.filter((a) => T_EDIT.includes(a.kind)) });
}));
app.post("/api/italian/t/assign", requireTeacher, wrap(async (req, res) => {
  const kind = ["Assignment", "Text"].includes(req.body.kind) ? req.body.kind : "Assignment";
  const title = clip(req.body.title, 120), body = String(req.body.body || "").slice(0, 8000).trim();
  if (!title || !body) throw bad("title and text");
  const due = /^\d{4}-\d{2}-\d{2}$/.test(req.body.due || "") ? req.body.due : null;
  res.json(await istore.createAssign({ kind, from: "Teacher", status: "Assigned", title, body, due }));
}));
app.patch("/api/italian/t/assign/:id", requireTeacher, wrap(async (req, res) => {
  const a = await istore.getAssign(req.params.id);
  if (!a || !T_EDIT.includes(a.kind)) throw bad("not found");
  const b = req.body, f = {};
  if (a.from === "Teacher") {
    if ("title" in b) f.title = clip(b.title, 120);
    if ("body" in b) f.body = String(b.body || "").slice(0, 8000);
    if ("due" in b) f.due = /^\d{4}-\d{2}-\d{2}$/.test(b.due || "") ? b.due : null;
  }
  if ("correction" in b) f.correction = String(b.correction || "").slice(0, 8000);
  if ("feedback" in b) f.feedback = String(b.feedback || "").slice(0, 3000);
  if ("status" in b) { if (!["Reviewed", "Archived", "Assigned"].includes(b.status)) throw bad("status"); f.status = b.status; }
  res.json(await istore.updateAssign(a.id, f));
}));
app.post("/api/italian/t/word", requireTeacher, wrap(async (req, res) => {
  const italian = clip(req.body.italian, 120);
  if (!italian || !/\p{L}/u.test(italian)) throw bad("italian");
  res.json(await istore.addWord({ italian, english: clip(req.body.english, 200), lessonId: null }, localDate(req)));
}));
app.get(["/italian", "/italian/*"], (req, res) => {
  res.set("Cache-Control", "no-cache");
  res.sendFile(path.join(__dirname, "public", "italian.html"));
});

app.get(["/medicare", "/medicare/*"], (req, res) => {
  res.set("Cache-Control", "no-cache");
  res.sendFile(path.join(__dirname, "public", "medicare.html"));
});

// ---------- /cpa ----------
const CPA = {
  entity: ["S corp", "LLC", "Sole prop", "C corp", "Partnership", "Individual", "Trust"],
  cadence: ["Monthly", "Quarterly", "Annual", "As needed"],
  services: ["Bookkeeping", "Payroll", "GE tax", "Estimates", "Business return", "Personal return", "Advisory", "Sales tax"],
  cstatus: ["Active", "Paused", "Former", "Prospect"],
  type: ["Monthly", "Quarterly", "Year-end", "Annual", "Ad hoc", "Consulting"],
  mstatus: ["Planned", "Prepped", "Held", "Followed up", "Cancelled"],
};
const bad = (m) => Object.assign(new Error(m), { status: 400 });
const isUrl = (v) => v === null || /^https?:\/\/\S+$/.test(String(v));
const isWhen = (v) => v === null || /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?([+-]\d{2}:\d{2}|Z)?)?$/.test(String(v));
function cpaClientFields(b) {
  const f = {};
  if ("name" in b) { f.name = String(b.name || "").trim().slice(0, 140); if (!f.name) throw bad("name"); }
  if ("owner" in b) f.owner = String(b.owner || "").slice(0, 140);
  if ("short" in b) { f.short = String(b.short || "").trim().slice(0, 24); if (f.short && !/^[\w .&'-]+$/.test(f.short)) throw bad("short"); }
  for (const [k, list] of [["entity", CPA.entity], ["cadence", CPA.cadence], ["status", CPA.cstatus]]) if (k in b) { if (b[k] && !list.includes(b[k])) throw bad(k); f[k] = b[k] || null; }
  if ("services" in b) f.services = (Array.isArray(b.services) ? b.services : []).filter((x) => CPA.services.includes(x));
  if ("through" in b) { if (!isDay(b.through || null)) throw bad("through"); f.through = b.through || null; }
  for (const k of ["ytdRevenue", "ytdNet", "projectedNet", "priorTax", "fedPaid", "statePaid", "withholding"]) if (k in b) {
    const v = b[k] === "" || b[k] == null ? null : Number(b[k]); if (v !== null && (!Number.isFinite(v) || Math.abs(v) > 1e9)) throw bad(k); f[k] = v;
  }
  for (const k of ["estimateCall", "watch", "notes"]) if (k in b) f[k] = String(b[k] || "").slice(0, 4000);
  for (const k of ["qbo", "taxdome"]) if (k in b) { const v = b[k] || null; if (!isUrl(v)) throw bad(k); f[k] = v; }
  return f;
}
function cpaMeetingFields(b) {
  const f = {};
  if ("title" in b) { f.title = String(b.title || "").trim().slice(0, 140); if (!f.title) throw bad("title"); }
  if ("when" in b) { if (!isWhen(b.when || null)) throw bad("when"); f.when = b.when || null; }
  for (const [k, list] of [["type", CPA.type], ["status", CPA.mstatus]]) if (k in b) { if (!list.includes(b[k])) throw bad(k); f[k] = b[k]; }
  if ("link" in b) { const v = b.link || null; if (!isUrl(v)) throw bad("link"); f.link = v; }
  if ("client" in b) { const v = b.client || null; if (v !== null && !/^[\w-]{8,64}$/.test(String(v))) throw bad("client"); f.client = v; }
  if ("agenda" in b) {
    if (b.agenda === null) f.agenda = null;
    else { if (!Array.isArray(b.agenda) || b.agenda.length > 40) throw bad("agenda"); f.agenda = b.agenda.map((x) => ({ t: String((x && x.t) || "").slice(0, 160), done: !!(x && x.done) })).filter((x) => x.t); }
  }
  for (const k of ["notes", "decisions", "followups"]) if (k in b) f[k] = String(b[k] || "").slice(0, 20000);
  if ("choices" in b) {
    // Consulting decision boxes: {id: {pick, note}}
    const c = b.choices && typeof b.choices === "object" && !Array.isArray(b.choices) ? b.choices : {};
    const out = {};
    for (const [k, v] of Object.entries(c).slice(0, 60)) {
      if (!/^[\w-]{1,40}$/.test(k) || !v || typeof v !== "object") continue;
      out[k] = { pick: String(v.pick || "").slice(0, 160), note: String(v.note || "").slice(0, 2000) };
    }
    f.choices = out;
  }
  return f;
}
app.get("/api/cpa", requireAuth, wrap(async (req, res) => { res.set("Cache-Control", "no-store"); res.json(await cstore.getAll()); }));
// Hours: time per client against the flat fee (hours.js). Its own tab and route, so it never shows on a client's page.
const hMonth = (v) => { if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(v || "")) throw bad("month"); return v; };
const hMoney = (v) => { const n = Math.round(Number(v) || 0); if (!(n >= 0 && n <= 1e6)) throw bad("amount"); return n; };
app.get("/api/cpa/hours", requireAuth, wrap(async (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(await chours.view(hMonth(req.query.month), await cstore.getAll(), async (id) => store.toItem(await store.getPage(id))));
}));
app.put("/api/cpa/hours/rate", requireAuth, wrap(async (req, res) => { const n = hMoney(req.body.rate); if (!n) throw bad("rate"); await chours.setRate(n); res.json({ ok: true }); }));
app.put("/api/cpa/hours/fee/:id", requireAuth, wrap(async (req, res) => { await chours.setFee(mId(req.params.id), { monthly: hMoney(req.body.monthly), yearly: hMoney(req.body.yearly) }); res.json({ ok: true }); }));
app.put("/api/cpa/hours/assign", requireAuth, wrap(async (req, res) => { await chours.assign(hMonth(req.body.month), mId(req.body.item), req.body.client ? mId(req.body.client) : null); res.json({ ok: true }); }));
app.post("/api/cpa/hours/time", requireAuth, wrap(async (req, res) => { const min = Math.round(Number(req.body.min)); if (!(min >= 1 && min <= 1440)) throw bad("minutes"); await chours.addTime({ client: mId(req.body.client), min, date: mDate(req.body.date), note: String(req.body.note || "").slice(0, 120) }); res.json({ ok: true }); }));
app.delete("/api/cpa/hours/time/:month/:id", requireAuth, wrap(async (req, res) => { await chours.dropTime(hMonth(req.params.month), mId(req.params.id)); res.json({ ok: true }); }));

// ---------- /phone: the shared phone bill (phonebill.js) ----------
const hiToday = () => new Date(Date.now() - 10 * 3600_000).toISOString().slice(0, 10); // Hawaii has no daylight saving
const pCents = (v, neg) => { const n = Math.round(Number(v) * 100) / 100; if (v === "" || v == null || !Number.isFinite(n) || Math.abs(n) > 1e5 || (!neg && n < 0)) throw bad("That amount doesn't look right."); return n; };
const pText = (v, max) => String(v || "").replace(/[\r\n]+/g, " ").trim().slice(0, max);
const pNum = (v) => { const n = String(v || "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""); if (n && n.length !== 10 && n.length !== 4) throw bad("Use the full number with area code, or just the last four digits."); return n; };
const pSave = (fn) => wrap(async (req, res) => { const id = await fn(req); res.json({ ok: true, id: id || undefined, data: pbill.view((await pbill.load()).data, hiToday()) }); });
app.get("/api/phone", requireAuth, wrap(async (req, res) => { res.set("Cache-Control", "no-store"); res.json(Object.assign(pbill.view((await pbill.load()).data, hiToday()), { canEmail: DEMO || !!process.env.RESEND_API_KEY })); }));
function phonePerson(b) {
  const f = {};
  if ("name" in b) { f.name = pText(b.name, 60); if (!f.name) throw bad("Type a name first."); }
  if ("cell" in b) { f.cell = pNum(b.cell); if (f.cell.length === 4) throw bad("To text someone, Oggi needs the full number with area code."); }
  if ("email" in b) { f.email = pText(b.email, 120).toLowerCase(); if (f.email && !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[a-z]{2,}$/.test(f.email)) throw bad("That email address doesn't look right."); }
  if ("note" in b) f.note = pText(b.note, 300);
  if ("direct" in b) f.direct = b.direct === true || undefined;
  if ("since" in b) f.since = hMonth(b.since);
  if ("until" in b) f.until = b.until ? hMonth(b.until) : undefined;
  if ("amt" in b) { f.amt = b.amt === "" || b.amt == null ? null : pCents(b.amt); f.all = b.all === true; }
  return f;
}
app.post("/api/phone/person", requireAuth, pSave((req) => { const f = phonePerson(req.body); if (!f.name) throw bad("Type a name first."); return pbill.savePerson(null, f, hiToday().slice(0, 7)); }));
app.patch("/api/phone/person/:id", requireAuth, pSave((req) => pbill.savePerson(mId(req.params.id), phonePerson(req.body), hiToday().slice(0, 7))));
app.delete("/api/phone/person/:id", requireAuth, pSave((req) => pbill.dropPerson(mId(req.params.id))));
app.post("/api/phone/pay", requireAuth, pSave((req) => { const amt = pCents(req.body.amt); if (!amt) throw bad("Type the amount first."); return pbill.addPay({ p: mId(req.body.p), amt, d: mDate(req.body.d), how: pText(req.body.how, 30), note: pText(req.body.note, 120) || undefined }); }));
app.delete("/api/phone/pay/:id", requireAuth, pSave((req) => pbill.dropPay(mId(req.params.id))));
app.post("/api/phone/extra", requireAuth, pSave((req) => { const amt = pCents(req.body.amt, true); if (!amt) throw bad("Type the amount first."); return pbill.addExtra({ p: mId(req.body.p), amt, d: mDate(req.body.d), note: pText(req.body.note, 120) || "Extra charge" }); }));
app.delete("/api/phone/extra/:id", requireAuth, pSave((req) => pbill.dropExtra(mId(req.params.id))));
const phoneLine = (b) => { const f = {}; if ("num" in b) { f.num = pNum(b.num); if (!f.num) throw bad("Type the number, or its last four digits."); } if ("who" in b) f.who = pText(b.who, 60); if ("note" in b) f.note = pText(b.note, 160); if ("payer" in b) f.payer = b.payer ? mId(b.payer) : ""; if ("state" in b) { if (!["on", "off", "check"].includes(b.state)) throw bad("state"); f.state = b.state; } return f; };
app.post("/api/phone/line", requireAuth, pSave((req) => { const f = phoneLine(req.body); if (!f.num) throw bad("Type the number, or its last four digits."); return pbill.saveLine(null, f); }));
app.patch("/api/phone/line/:id", requireAuth, pSave((req) => pbill.saveLine(mId(req.params.id), phoneLine(req.body))));
app.delete("/api/phone/line/:id", requireAuth, pSave((req) => pbill.dropLine(mId(req.params.id))));
app.put("/api/phone/bill", requireAuth, pSave((req) => pbill.setBill(hMonth(req.body.month), req.body.amt === "" || req.body.amt == null ? null : pCents(req.body.amt))));
app.put("/api/phone/setup", requireAuth, pSave((req) => { const due = Math.round(Number(req.body.due)); if (!(due >= 1 && due <= 28)) throw bad("Pick a due day from 1 to 28."); return pbill.setup({ due, how: pText(req.body.how, 80), me: pText(req.body.me, 40) }); }));
// Text and copy happen on Eric's own phone; this only notes that a reminder went out.
app.post("/api/phone/sent", requireAuth, pSave((req) => { if (!["text", "copy"].includes(req.body.via)) throw bad("via"); return pbill.addSent({ p: mId(req.body.p), d: hiToday(), via: req.body.via }); }));
app.delete("/api/phone/sent/:id", requireAuth, pSave((req) => pbill.dropSent(mId(req.params.id))));
// Email: one message per person, each with only their own balance, and only to the address saved for them.
const phoneMailed = new Map();
app.post("/api/phone/email", requireAuth, wrap(async (req, res) => {
  const list = Array.isArray(req.body.items) ? req.body.items.slice(0, 20) : [], d = (await pbill.load(true)).data, out = [];
  if (!list.length) throw bad("Nobody was picked.");
  const addr = (/<([^>]+)>/.exec(MAIL_FROM) || [, MAIL_FROM])[1], me = (d.me || "Oggi").replace(/[<>"\r\n]/g, "");
  for (const it of list) {
    const p = d.people.find((x) => x.id === it.id), text = String(it.text || "").trim().slice(0, 2000);
    if (!p || !p.email || !text) { out.push({ id: it.id, ok: false, why: "No email address saved." }); continue; }
    if (Date.now() - (phoneMailed.get(p.id) || 0) < 60_000) { out.push({ id: p.id, ok: false, why: "Emailed less than a minute ago." }); continue; }
    phoneMailed.set(p.id, Date.now());
    let ok = DEMO, why = "";
    if (!DEMO) try {
      const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: `${me} <${addr}>`, to: [p.email], reply_to: ALLOWED[0] || undefined, subject: "Your phone bill balance", text }) });
      ok = r.ok; if (!ok) { console.error("phone bill email", r.status); why = "The email service turned it down."; }
    } catch (e) { console.error("phone bill email", e.message); why = "The email service didn't answer."; }
    if (ok) await pbill.addSent({ p: p.id, d: hiToday(), via: "email" }).catch((e) => console.error("phone bill log", e.message)); else phoneMailed.delete(p.id);
    out.push({ id: p.id, ok, why });
  }
  res.json({ results: out, data: pbill.view((await pbill.load()).data, hiToday()) });
}));

app.patch("/api/cpa/client/:id", requireAuth, wrap(async (req, res) => res.json(await cstore.updateClient(req.params.id, cpaClientFields(req.body)))));
app.post("/api/cpa/client", requireAuth, wrap(async (req, res) => { const f = cpaClientFields(req.body); if (!f.name) throw bad("name"); res.json(await cstore.createClient({ status: "Active", ...f })); }));
app.get("/api/cpa/client/:id/plan", requireAuth, wrap(async (req, res) => {
  if (!/^[\w-]{8,64}$/.test(req.params.id)) throw bad("id");
  res.set("Cache-Control", "no-store");
  const plan = await cstore.clientPlan(req.params.id);
  if (!plan) return res.status(404).json({ error: "No plan on that client page" });
  res.json(plan);
}));
app.get("/api/cpa/meeting/:id/plan", requireAuth, wrap(async (req, res) => {
  if (!/^[\w-]{8,64}$/.test(req.params.id)) throw bad("id");
  res.set("Cache-Control", "no-store");
  const plan = await cstore.meetingPlan(req.params.id);
  if (!plan) return res.status(404).json({ error: "No plan on that meeting page" });
  res.json(plan);
}));
app.patch("/api/cpa/meeting/:id", requireAuth, wrap(async (req, res) => res.json(await cstore.updateMeeting(req.params.id, cpaMeetingFields(req.body)))));
app.post("/api/cpa/meeting", requireAuth, wrap(async (req, res) => { const f = cpaMeetingFields(req.body); if (!f.title) throw bad("title"); res.json(await cstore.createMeeting({ status: "Planned", type: "Ad hoc", ...f })); }));
// /cpa/calc/<short name>: year-end tax decision calculator (gains, losses, stock and cash gifts).
// Signed in only. Holds no client figures: they live in the viewer's browser (see private/taxcalc.js).
app.get(["/cpa/calc/:code", "/cpa/calc/:code/"], (req, res) => {
  if (!authed(req)) return res.redirect("/");
  res.set("Cache-Control", "no-cache").set("X-Robots-Tag", "noindex");
  res.sendFile(path.join(__dirname, "private", "taxcalc.html"));
});
app.get("/taxcalc.js", (req, res) => {
  if (!authed(req)) return res.status(401).end();
  res.set("Cache-Control", "no-cache").type("application/javascript");
  res.sendFile(path.join(__dirname, "private", "taxcalc.js"));
});
app.get(["/cpa", "/cpa/*"], (req, res) => {
  res.set("Cache-Control", "no-cache");
  res.sendFile(path.join(__dirname, "public", "cpa.html"));
});

// ---------- /jw: the Kalihi galaxy ----------
// Not in the nav. Needs Oggi sign-in AND the /jw PIN. The PIN is a salted scrypt hash on the Access
// row of the JW Parts table in Notion (never in this repo); a right PIN sets oggi_jw for 30 days,
// which stops working the moment the hash in Notion changes. Every JW detail comes from Notion
// only after both checks pass.
let jCache = { at: 0, hash: null };
async function jwHash() {
  if (Date.now() - jCache.at < 60_000) return jCache.hash;
  const h = await jwstore.getAccess().catch((e) => { console.error("jw access", e.message); return null; });
  jCache = { at: Date.now(), hash: h };
  return h;
}
const jFails = new Map(); // ip -> { n, until }
let jGlobal = { n: 0, since: Date.now(), until: 0 };
app.post("/auth/jw", requireAuth, wrap(async (req, res) => {
  const now = Date.now();
  if (now - jGlobal.since > 3600_000) jGlobal = { n: 0, since: now, until: 0 };
  if (jGlobal.until > now) return res.status(429).json({ error: "Too many wrong PINs. Try again in an hour." });
  const ip = req.ip || "?";
  const f = jFails.get(ip) || { n: 0, until: 0 };
  if (f.until > now) return res.status(429).json({ error: `Too many wrong tries. Try again in ${Math.ceil((f.until - now) / 60000)} minutes.` });
  const hash = await jwHash();
  if (!hash) return res.status(503).json({ error: "The /jw PIN isn't set up in Notion." });
  if (!checkPin(String(req.body.pin || "").trim().slice(0, 12), hash)) {
    f.n += 1; if (f.n >= 5) { f.until = now + 15 * 60_000; f.n = 0; }
    jFails.set(ip, f);
    jGlobal.n += 1; if (jGlobal.n >= 15) jGlobal.until = now + 3600_000;
    return res.status(401).json({ error: "That PIN isn't right." });
  }
  jFails.delete(ip);
  const t = sign({ k: "jw", v: pinVersion(hash), exp: now + 30 * 24 * 3600_000 });
  const secure = BASE_URL.startsWith("https") ? "; Secure" : "";
  res.set("Set-Cookie", `oggi_jw=${encodeURIComponent(t)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${30 * 24 * 3600}${secure}`);
  res.json({ ok: true });
}));
app.post("/auth/jw/lock", (req, res) => { res.set("Set-Cookie", "oggi_jw=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0"); res.json({ ok: true }); });
function requireJw(req, res, next) {
  if (!authed(req)) return res.status(401).json({ error: "signin" });
  const p = verify(cookie(req, "oggi_jw"));
  if (!p || p.k !== "jw") return res.status(401).json({ error: "pin" });
  jwHash().then((hash) => (hash && p.v === pinVersion(hash) ? next() : res.status(401).json({ error: "pin" })), () => res.status(502).json({ error: "failed" }));
}
const JW_STATUS = ["Draft", "Preparing", "Ready", "Given"];
app.get("/api/jw", requireJw, wrap(async (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(await jwstore.getAll(localDate(req)));
}));
app.patch("/api/jw/part/:id", requireJw, wrap(async (req, res) => {
  if (!/^[\w-]{1,64}$/.test(req.params.id)) throw bad("id");
  const f = {};
  if ("deliverables" in req.body) f.deliverables = String(req.body.deliverables || "").slice(0, 6000);
  if ("status" in req.body) { if (req.body.status !== null && !JW_STATUS.includes(req.body.status)) throw bad("status"); f.status = req.body.status; }
  if ("notes" in req.body) f.notes = String(req.body.notes || "").slice(0, 6000);
  res.json(await jwstore.updatePart(req.params.id, f));
}));
app.get("/api/jw/project/:slug", requireJw, wrap(async (req, res) => {
  if (!/^[\w-]{1,64}$/.test(req.params.slug)) throw bad("slug");
  res.set("Cache-Control", "no-store");
  const p = await jwstore.getProject(req.params.slug);
  if (!p) return res.status(404).json({ error: "No such project." });
  res.json(p);
}));
const PI_STATUS = ["To do", "Doing", "Done"];
app.patch("/api/jw/pitem/:id", requireJw, wrap(async (req, res) => {
  if (!/^[\w-]{1,64}$/.test(req.params.id)) throw bad("id");
  const f = {};
  if ("status" in req.body) { if (req.body.status !== null && !PI_STATUS.includes(req.body.status)) throw bad("status"); f.status = req.body.status; }
  if ("steps" in req.body) f.steps = String(req.body.steps || "").slice(0, 6000);
  if ("notes" in req.body) f.notes = String(req.body.notes || "").slice(0, 6000);
  res.json(await jwstore.updatePItem(req.params.id, f));
}));
app.get(["/jw", "/jw/", "/jw/p/:slug"], (req, res) => {
  res.set("Cache-Control", "no-store");
  res.sendFile(path.join(__dirname, "public", "jw.html"));
});

// /leadhero: a ghost page for Aaron Burton (IFG). Public on purpose (no sign-in), not linked
// from the nav, noindex like everything else. No client names or contact details on it.
app.get(["/leadhero", "/leadhero/"], (req, res) => {
  res.set("Cache-Control", "no-cache");
  res.sendFile(path.join(__dirname, "public", "leadhero.html"));
});

// /vibrations: worksheet for the Vibrations Ohana (Murat) California-move meeting, 23 Nov 2026.
// Signed in only (client details). Saves to its CPA Meetings row through /api/cpa/meeting/:id.
app.get(["/vibrations", "/vibrations/"], (req, res) => {
  if (!authed(req)) return res.redirect("/");
  res.set("Cache-Control", "no-cache").set("X-Robots-Tag", "noindex");
  res.sendFile(path.join(__dirname, "private", "vibrations.html"));
});

app.get("/vibrations.js", (req, res) => {
  if (!authed(req)) return res.status(401).end();
  res.set("Cache-Control", "no-cache").type("application/javascript");
  res.sendFile(path.join(__dirname, "private", "vibrations.js"));
});

// ---------- /VisionBoard ----------
// Eric's yearly vision board: the board, a timeline with quarterly check-ins, habits and routines, and the
// 2026 review. Signed in only. The page code is public; its content comes decrypted from visionboard.js.
// /VisionBoard/share is where Eric picks what a mentor sees; /VisionBoard/preview shows it as they would.
app.get(["/VisionBoard/share", "/VisionBoard/preview"], (req, res) => {
  if (!authed(req)) return res.redirect("/");
  res.set("Cache-Control", "no-store");
  res.sendFile(path.join(__dirname, "public", req.path.endsWith("/share") ? "vbshare.html" : "vbview.html"));
});
// Net worth inside VisionBoard: the Net Worth page's own scripts under VisionBoard's header.
app.get(["/VisionBoard/networth", "/VisionBoard/networth/"], (req, res) => {
  if (!authed(req)) return res.redirect("/");
  res.set("Cache-Control", "no-cache").set("X-Robots-Tag", "noindex");
  res.sendFile(path.join(__dirname, "public", "vbnetworth.html"));
});
app.get(["/VisionBoard", "/VisionBoard/", "/VisionBoard/:sub"], (req, res) => {
  if (!authed(req)) return res.redirect("/");
  res.set("Cache-Control", "no-cache").set("X-Robots-Tag", "noindex");
  res.sendFile(path.join(__dirname, "public", "visionboard.html"));
});
app.get("/api/visionboard", requireAuth, wrap(async (req, res) => {
  res.set("Cache-Control", "no-store");
  const [d, p] = await Promise.all([vboard.getData(), vacts.progress().catch((e) => { console.error("vb progress", e.message); return { dots: {}, checkins: {} }; })]);
  res.json(Object.assign(d, p));
}));
const vbStr = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);
app.put("/api/visionboard/principles", requireAuth, wrap(async (req, res) => {
  const list = (Array.isArray((req.body || {}).list) ? req.body.list : []).map((r) => ({ t: vbStr(r && r.t, 60), d: vbStr(r && r.d, 300) })).filter((r) => r.t).slice(0, 8);
  await vboard.savePrinciples(list);
  res.json({ ok: true });
}));
app.put("/api/visionboard/goal/:id", requireAuth, wrap(async (req, res) => {
  if (!/^(new|[\w-]{1,40})$/.test(req.params.id)) throw bad("id");
  const b = req.body || {};
  const title = vbStr(b.title, 80);
  if (!title) throw bad("Give the card a title.");
  const how = (Array.isArray(b.how) ? b.how : []).map((x) => vbStr(x, 200)).filter(Boolean).slice(0, 8);
  const checks = (Array.isArray(b.checks) ? b.checks : []).map((c) => ({ t: vbStr(c && c.t, 120), d: String((c && c.d) || "") }))
    .filter((c) => c.t && /^\d{4}-\d{2}-\d{2}$/.test(c.d) && !isNaN(Date.parse(c.d))).slice(0, 10)
    .sort((x, y) => x.d.localeCompare(y.d));
  const id = await vboard.saveGoal(req.params.id, { title, area: vbStr(b.area, 20), metric: vbStr(b.metric, 120), now: vbStr(b.now, 60), target: vbStr(b.target, 80), how, checks });
  res.json({ id });
}));
app.delete("/api/visionboard/goal/:id", requireAuth, wrap(async (req, res) => {
  if (!/^[\w-]{1,40}$/.test(req.params.id)) throw bad("id");
  await vboard.deleteGoal(req.params.id);
  res.json({ ok: true });
}));
app.post("/api/visionboard/goal/:id/photo", requireAuth, wrap(async (req, res) => {
  if (!/^[\w-]{1,40}$/.test(req.params.id)) throw bad("id");
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String((req.body || {}).image || ""));
  if (!m) throw bad("image");
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > 5 * 1024 * 1024) return res.status(413).json({ error: "That photo is too large. Try a smaller one." });
  await vboard.setPhoto(req.params.id, buf, m[1]);
  res.json({ ok: true });
}));
app.get("/api/visionboard/img/:k", requireAuth, wrap(async (req, res) => {
  if (!/^[\w-]{1,40}$/.test(req.params.k)) throw bad("image");
  const buf = await vboard.getImage(req.params.k);
  if (!buf) { res.set("Content-Type", "image/svg+xml").set("Cache-Control", "no-store"); return res.send(PLACEHOLDER); }
  res.set("Content-Type", "image/jpeg").set("Cache-Control", "private, max-age=86400");
  res.send(buf);
}));

// Sharing with a mentor. Eric's side needs his sign-in; /v/<token> is public but answers only to the live
// token, and only with what vbshare.js lets through. It never sets or reads the Oggi session.
const vbNote = (v) => String(v == null ? "" : v).replace(/\r\n?/g, "\n").trim();
const vbGoal = (v) => { const g = String(v || ""); if (g && !/^[\w-]{1,40}$/.test(g)) throw bad("goal"); return g; };
const vbText = (v) => { const t = vbNote(v); if (!t) throw bad("Write a comment first."); if (t.length > 3000) throw bad("Keep it under 3,000 characters."); return t; };
app.get("/api/visionboard/share", requireAuth, wrap(async (req, res) => {
  res.set("Cache-Control", "no-store");
  const m = await vshare.mine();
  res.json({ ...m, token: undefined, link: m.token ? `${BASE_URL}/v/${m.token}` : "" });
}));
app.put("/api/visionboard/share", requireAuth, wrap(async (req, res) => { await vshare.save(req.body || {}); res.json({ ok: true }); }));
app.get("/api/visionboard/share/new", requireAuth, wrap(async (req, res) => { res.set("Cache-Control", "no-store"); res.json({ n: await vshare.unseen() }); }));
app.post("/api/visionboard/share/seen", requireAuth, wrap(async (req, res) => { await vshare.markSeen(); res.json({ ok: true }); }));
app.get("/api/visionboard/share/preview", requireAuth, wrap(async (req, res) => { res.set("Cache-Control", "no-store"); res.json(await vshare.preview()); }));
app.post("/api/visionboard/share/comment", requireAuth, wrap(async (req, res) => {
  await vshare.addComment({ by: "eric", name: "Eric", goal: vbGoal(req.body.goal), text: vbText(req.body.text) });
  res.json({ ok: true });
}));
app.delete("/api/visionboard/share/comment/:id", requireAuth, wrap(async (req, res) => {
  if (!/^[0-9a-f]{16}$/.test(req.params.id)) throw bad("id");
  await vshare.removeComment(req.params.id);
  res.json({ ok: true });
}));

const vTries = new Map(); // ip -> { n, since }, for comments
function vLimit(ip) {
  const now = Date.now();
  if (vTries.size > 5000) vTries.clear();
  const f = vTries.get(ip);
  if (!f || now - f.since > 10 * 60_000) { vTries.set(ip, { n: 1, since: now }); return true; }
  return ++f.n <= 20;
}
const vToken = (req) => { const t = req.params.token; if (!/^[\w-]{32}$/.test(t)) { const e = new Error("This link isn't active. Ask Eric for a new one."); e.status = 404; throw e; } return t; };
app.get("/v/:token", (req, res) => { res.set("Cache-Control", "no-store"); res.sendFile(path.join(__dirname, "public", "vbview.html")); });
// Visitors only ever see messages meant for them, never a raw Notion error.
const vWrap = (fn) => (req, res) => fn(req, res).catch((e) => {
  if (!e.status || e.status >= 500) { console.error("shared board", e.message); return res.status(503).json({ error: "The board can't load just now. Try again in a minute." }); }
  res.status(e.status).json({ error: e.message });
});
app.get("/api/v/:token", vWrap(async (req, res) => { res.set("Cache-Control", "no-store"); res.json(await vshare.publicView(vToken(req))); }));
app.get("/api/v/:token/img/:k", vWrap(async (req, res) => {
  const t = vToken(req);
  const buf = /^[\w-]{1,40}$/.test(req.params.k) ? await vshare.publicImage(t, req.params.k) : null;
  if (!buf) return res.status(404).end();
  res.set("Content-Type", "image/jpeg").set("Cache-Control", "private, max-age=600");
  res.send(buf);
}));
app.post("/api/v/:token/comment", vWrap(async (req, res) => {
  const t = vToken(req);
  if (!vLimit(req.ip || "?")) return res.status(429).json({ error: "That's a lot of comments at once. Try again in ten minutes." });
  const name = vbStr(req.body.name, 60);
  if (!name) throw bad("Add your name.");
  res.json({ comments: await vshare.publicComment(t, { name, goal: vbGoal(req.body.goal), text: vbText(req.body.text) }) });
}));

// The Net Worth page's view-only copy for whoever holds the live mentor link. Only when Eric has switched
// it on (Mentor view on Net Worth Goal); otherwise just { on: false }. Never card names, limits or Coin.
app.get("/api/v/:token/networth", vWrap(async (req, res) => {
  const t = vToken(req);
  await vshare.publicView(t); // throws 404 unless the link is live
  res.set("Cache-Control", "no-store");
  const v = await nworth.mentor();
  res.json(v.on ? v : { on: false, message: "Eric's net worth page is private right now. Contact Eric to request access." });
}));

// ---------- VisionBoard Actions log (vbactions.js) ----------
// Check-ins due soon, for the reminder on Oggi's Today page. d is the day on Eric's own clock.
app.get("/api/visionboard/today", requireAuth, wrap(async (req, res) => {
  const d = String(req.query.d || ""); if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(Date.parse(d))) throw bad("date");
  res.set("Cache-Control", "no-store"); res.json(await vacts.today(d));
}));
app.get("/api/visionboard/due", requireAuth, wrap(async (req, res) => {
  const d = String(req.query.d || ""); if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(Date.parse(d))) throw bad("date");
  res.set("Cache-Control", "no-store"); res.json(await vacts.due(d));
}));
const vaId = (v) => { const id = String(v || ""); if (!/^[\w-]{1,80}$/.test(id)) throw bad("id"); return id; };
app.get("/api/visionboard/actions", requireAuth, wrap(async (req, res) => { res.set("Cache-Control", "no-store"); res.json(await vacts.mine()); }));
app.post("/api/visionboard/actions", requireAuth, wrap(async (req, res) => {
  const did = vbStr(req.body.did, 200); if (!did) throw bad("Write what you did.");
  res.json({ id: await vacts.win({ did, goal: vbGoal(req.body.goal), n: typeof req.body.n === "number" ? req.body.n : undefined }) });
}));
app.put("/api/visionboard/actions/habit", requireAuth, wrap(async (req, res) => {
  const habit = vaId(req.body.habit); const date = String(req.body.date || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(date))) throw bad("date");
  await vacts.habit(habit, date, !!req.body.done); res.json({ ok: true });
}));
app.patch("/api/visionboard/actions/:id", requireAuth, wrap(async (req, res) => { await vacts.setMentor(vaId(req.params.id), !!req.body.mentor); res.json({ ok: true }); }));
app.delete("/api/visionboard/actions/:id", requireAuth, wrap(async (req, res) => { await vacts.remove(vaId(req.params.id)); res.json({ ok: true }); }));
app.post("/api/visionboard/actions/:id/react", requireAuth, wrap(async (req, res) => { await vacts.react(vaId(req.params.id), String(req.body.emoji || ""), "Eric"); res.json({ ok: true }); }));
app.post("/api/visionboard/actions/:id/comment", requireAuth, wrap(async (req, res) => { await vacts.comment(vaId(req.params.id), { by: "eric", name: "Eric", text: vbText(req.body.text) }); res.json({ ok: true }); }));
app.delete("/api/visionboard/actions/:id/comment/:cid", requireAuth, wrap(async (req, res) => { await vacts.uncomment(vaId(req.params.id), vaId(req.params.cid)); res.json({ ok: true }); }));
app.get("/api/visionboard/share/preview/actions", requireAuth, wrap(async (req, res) => { res.set("Cache-Control", "no-store"); res.json(await vshare.previewActions()); }));
app.get("/api/v/:token/actions", vWrap(async (req, res) => { res.set("Cache-Control", "no-store"); res.json(await vshare.publicActions(vToken(req), vbStr(req.query.name, 60))); }));
app.post("/api/v/:token/actions/:id/react", vWrap(async (req, res) => {
  const t = vToken(req);
  if (!vLimit(req.ip || "?")) return res.status(429).json({ error: "That's a lot at once. Try again in ten minutes." });
  const name = vbStr(req.body.name, 60); if (!name) throw bad("Add your name.");
  res.json(await vshare.publicReact(t, vaId(req.params.id), String(req.body.emoji || ""), name));
}));
app.post("/api/v/:token/actions/:id/comment", vWrap(async (req, res) => {
  const t = vToken(req);
  if (!vLimit(req.ip || "?")) return res.status(429).json({ error: "That's a lot of comments at once. Try again in ten minutes." });
  const name = vbStr(req.body.name, 60); if (!name) throw bad("Add your name.");
  res.json(await vshare.publicActionComment(t, vaId(req.params.id), name, vbText(req.body.text)));
}));

// ---------- static ----------
app.use(express.static(path.join(__dirname, "public"), {
  setHeaders(res, p) {
    if (p.endsWith("sw.js") || p.endsWith(".html")) res.set("Cache-Control", "no-cache");
  },
}));
app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

app.listen(PORT, () => console.log(`oggi on ${PORT}${DEMO ? " (demo data)" : ""}`));
if (!DEMO) leadsStore.start();
