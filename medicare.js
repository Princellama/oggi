// /medicare — the Medicare marketing tables in Notion.
// Claude writes Pulse rows, campaign counts, field days and post drafts; the app reads them and
// writes back what Eric does (read / acted, costs, post status, a partner's next step, new photos).

const N = require("./notion");
const { _call: call, _read: baseRead, _rich: rich, _plain: plain, _queryAll: queryAll, API, VERSION } = N;

const DS = {
  pulse: process.env.NOTION_PULSE_DS || "290fedaf-813c-421d-a310-f91bb7106d1f",
  campaigns: process.env.NOTION_CAMPAIGNS_DS || "0415f919-2f07-4930-b8e6-477d807ae3c6",
  content: process.env.NOTION_CONTENT_DS || "16fd1657-cc30-405b-a388-20b6d62f67be",
  field: process.env.NOTION_FIELD_DS || "e11838f2-f914-45b1-b478-8dea9e96f56e",
  partners: process.env.NOTION_PARTNERS_DS || "fe50f233-8c9a-4d3c-bce1-ceab5dd05653",
  portals: process.env.NOTION_PORTALS_DS || "e94d3fc0-0caa-461a-b01a-8974241c9c40",
  log: process.env.NOTION_ACTIVITY_DS || "4239afa2-8b29-47a7-99a7-1dd1ffa76284",
  people: process.env.NOTION_PEOPLE_DS || "47d42794-febb-4efb-9173-14a22ce848cb",
  calls: process.env.NOTION_CALLS_DS || "243be2d4-fdf7-48c5-899a-568749b3cb42",
  callSessions: process.env.NOTION_CALL_SESSIONS_DS || "15f4273f-7ab9-439d-8178-de3f14147f36",
  team: process.env.NOTION_TEAM_MEETINGS_DS || "4198f469-b674-81ad-9cc2-000b1f3828ae",
  announce: process.env.NOTION_ANNOUNCEMENTS_DS || "4198f469-b674-8172-91fc-000b197e6166",
  comms: process.env.NOTION_COMMS_DS || "41e8f469-b674-8108-9e1e-000b25582876",
  playbook: process.env.NOTION_PLAYBOOK_DS || "4378f469-b674-81ab-9310-000b47ca046e",
};

function read(p) {
  if (!p) return null;
  if (p.type === "checkbox") return !!p.checkbox;
  if (p.type === "files") return (p.files || []).map((f) => ({ name: f.name }));
  if (p.type === "relation") return (p.relation || []).map((r) => r.id);
  if (p.type === "email") return p.email;
  if (p.type === "phone_number") return p.phone_number;
  return baseRead(p);
}
const dateEnd = (p) => (p && p.type === "date" && p.date ? p.date.end : null);

function toPulse(pg) {
  const p = pg.properties;
  return {
    id: pg.id, url: pg.url, headline: read(p["Headline"]), date: read(p["Date"]), scope: read(p["Scope"]),
    carriers: read(p["Carrier"]) || [], kind: read(p["Kind"]), summary: read(p["Summary"]) || "",
    why: read(p["Why it matters"]) || "", action: read(p["Action"]) || "", link: read(p["Link"]),
    source: read(p["Source"]) || "", key: read(p["Key"]), status: read(p["Status"]) || "New",
    contentIdea: read(p["Content idea"]), created: pg.created_time,
  };
}
function toCampaign(pg) {
  const p = pg.properties;
  return {
    id: pg.id, url: pg.url, name: read(p["Name"]), channel: read(p["Channel"]), carriers: read(p["Carrier"]) || [],
    start: read(p["Start"]), end: read(p["End"]), cost: read(p["Cost"]), pieces: read(p["Pieces"]),
    match: read(p["GHL source match"]) || "", leads: read(p["Leads"]), appointments: read(p["Appointments"]),
    enrollments: read(p["Enrollments"]), countedOn: read(p["Counted on"]), status: read(p["Status"]) || "Running",
    notes: read(p["Notes"]) || "", tracking: read(p["Tracking"]) || "",
  };
}
// Campaign Playbook: venues, rules and best practices, carrier slide decks.
function toPlay(pg) {
  const p = pg.properties;
  const files = ((p["File"] || {}).files || []).map((f) => ({ name: f.name }));
  return {
    id: pg.id, url: pg.url, name: read(p["Name"]) || "", kind: read(p["Kind"]) || "Rule", channel: read(p["Channel"]) || "All",
    area: read(p["Area"]) || "", room: read(p["Room"]) || "", capacity: read(p["Capacity"]), phone: read(p["Phone"]) || "",
    email: read(p["Email"]) || "", website: read(p["Website"]) || "", cost: read(p["Cost"]) || "", av: read(p["AV"]) || "",
    parking: read(p["Parking"]) || "", status: read(p["Status"]) || "", body: read(p["Body"]) || "", carrier: read(p["Carrier"]) || "",
    link: read(p["Link"]) || "", campaigns: read(p["Campaign"]) || [], order: read(p["Order"]), checked: read(p["Checked"]),
    files, edited: pg.last_edited_time,
  };
}
function playProps(f) {
  const props = {};
  const txt = (k, name) => { if (k in f) props[name] = { rich_text: rich(f[k] || "") }; };
  if ("name" in f) props["Name"] = { title: rich(f.name) };
  for (const [k, name] of [["kind", "Kind"], ["channel", "Channel"], ["status", "Status"], ["carrier", "Carrier"]]) if (k in f) props[name] = sel(f[k]);
  for (const [k, name] of [["area", "Area"], ["room", "Room"], ["cost", "Cost"], ["av", "AV"], ["parking", "Parking"], ["body", "Body"]]) txt(k, name);
  if ("capacity" in f) props["Capacity"] = num(f.capacity);
  if ("order" in f) props["Order"] = num(f.order);
  if ("phone" in f) props["Phone"] = { phone_number: f.phone || null };
  if ("email" in f) props["Email"] = { email: f.email || null };
  for (const [k, name] of [["website", "Website"], ["link", "Link"]]) if (k in f) props[name] = { url: f[k] || null };
  if ("checked" in f) props["Checked"] = day(f.checked);
  if ("campaigns" in f) props["Campaign"] = { relation: (f.campaigns || []).map((id) => ({ id })) };
  return props;
}
async function createPlay(f) {
  return toPlay(await call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: DS.playbook }, properties: playProps(f) }));
}
async function updatePlay(id, f) {
  return toPlay(await call("PATCH", `/pages/${id}`, { properties: playProps(f) }));
}
async function attachPlayFile(id, { buf, type, name }) {
  const fid = await uploadFile(buf, type, name);
  return toPlay(await call("PATCH", `/pages/${id}`, { properties: { File: { files: [{ type: "file_upload", file_upload: { id: fid }, name }] } } }));
}

function toContent(pg) {
  const p = pg.properties;
  return {
    id: pg.id, url: pg.url, title: read(p["Title"]), kind: read(p["Kind"]),
    photos: (read(p["Photo"]) || []).length, thumbs: (read(p["Thumbnail"]) || []).length,
    brief: read(p["Brief"]) || "", ig: read(p["IG caption"]) || "", fb: read(p["FB caption"]) || "",
    summary: read(p["Summary"]) || "", cta: read(p["Call to action"]) || "", disclaimer: read(p["Disclaimer"]) || "",
    compliance: read(p["Compliance"]), materialId: read(p["Material ID"]) || "", status: read(p["Status"]) || "Requested",
    postDate: read(p["Post date"]), campaign: (read(p["Campaign"]) || [])[0] || null, created: pg.created_time,
  };
}
function toPartner(pg) {
  const p = pg.properties;
  return {
    id: pg.id, url: pg.url, name: read(p["Name"]), channel: read(p["Channel"]), type: read(p["Type"]), phase: read(p["Phase"]),
    contact: read(p["Contact person"]) || "", phone: read(p["Phone"]), email: read(p["Email"]),
    networks: read(p["Networks"]) || [], disruption: read(p["Disruption"]), nextStep: read(p["Next step"]) || "",
    lastContact: read(p["Last contact"]), leads: read(p["Leads in GHL"]), notes: read(p["Notes"]) || "",
  };
}
function toField(pg) {
  const p = pg.properties;
  return {
    id: pg.id, name: read(p["Name"]), start: read(p["When"]), end: dateEnd(p["When"]), kind: read(p["Kind"]),
    site: read(p["Site"]), address: read(p["Address"]) || "", carrier: read(p["Carrier"]),
    peopleMet: read(p["People met"]), notes: read(p["Notes"]) || "", campaign: (read(p["Campaign"]) || [])[0] || null,
  };
}

// Carrier Portals: the sites Eric signs in to. Login is the email or username only; Password hint
// says where the password lives. The password itself never goes in Notion or through this app.
function toPortal(pg) {
  const p = pg.properties;
  return {
    id: pg.id, url: pg.url, name: read(p["Name"]), carrier: read(p["Carrier"]), what: read(p["What it does"]) || "",
    kinds: read(p["Kind"]) || [], website: read(p["Website"]), login: read(p["Login"]) || "", hint: read(p["Password hint"]) || "",
    emailsTo: read(p["Emails go to"]), rts: read(p["RTS 2027"]), lastChecked: read(p["Last checked"]),
    support: read(p["Support"]) || "", notes: read(p["Notes"]) || "",
  };
}

// Medicare Activity Log: one row per thing Claude did. GHL status is not stored on the row; it is
// worked out from the person's People row each time, so a push made later shows straight away.
function toLog(pg) {
  const p = pg.properties;
  return {
    id: pg.id, url: pg.url, summary: read(p["Summary"]) || "", when: read(p["When"]), kind: read(p["Kind"]),
    person: (read(p["Person"]) || [])[0] || null, who: read(p["Who"]) || "", tags: read(p["Tags"]) || [],
    source: read(p["Source"]), details: read(p["Details"]) || "", notionUrl: read(p["Notion link"]),
    ghlContact: read(p["GHL contact ID"]) || "", gmail: read(p["Gmail thread"]), created: pg.created_time,
  };
}
// In Outbox: People says GHL is owed and not yet pushed. In GHL: pushed, created in GHL, or a contact id
// on file. Not in GHL: a person we met with none of those. Emails and notes about no one get no status.
function ghlStatus(row, person) {
  if (person) {
    const owed = (person.pushTo || []).includes("GHL");
    if (owed && !person.pushed) return "In Outbox";
    if (person.pushed || /created in ghl|ghl contact/i.test(person.changed || "") || row.ghlContact) return "In GHL";
    return "Not in GHL";
  }
  if (row.ghlContact) return "In GHL";
  return ["Prospect met", "Client review", "Phone call", "Plan comparison"].includes(row.kind) ? "Not in GHL" : null;
}
async function getLog() {
  const [logRows, people] = await Promise.all([
    queryAll(DS.log, { sorts: [{ property: "When", direction: "descending" }] }),
    queryAll(DS.people, {}).catch(() => []),
  ]);
  const byId = new Map(people.map((pg) => {
    const p = pg.properties;
    return [pg.id, { name: read(p["Name"]), url: pg.url, pushTo: read(p["Push to"]) || [], pushed: read(p["Pushed"]), changed: read(p["What changed"]) || "" }];
  }));
  return logRows.slice(0, 400).map(toLog).map((r) => {
    const person = r.person ? byId.get(r.person) : null;
    return { ...r, personName: person ? person.name : "", personUrl: person ? person.url : null, ghl: ghlStatus(r, person) };
  });
}

// Medicare Calls: one row per call on a day's list. Claude (the medicare-calls skill) writes the list;
// Eric's call log (checklist, outcome, notes, corrections) is written from the Calls tab. Claude files
// the log into People, Encounters and GHL and ticks Filed. Medicare numbers never go in this table.
function toCall(pg) {
  const p = pg.properties;
  return {
    id: pg.id, url: pg.url, name: read(p["Name"]) || "", key: read(p["Key"]) || "", date: read(p["Date"]),
    band: read(p["Band"]) || "Lead", order: read(p["Order"]), tag: read(p["Tag"]) || "",
    phone: read(p["Phone"]) || "", email: read(p["Email"]) || "", address: read(p["Address"]) || "",
    mbiOn: read(p["Medicare on file"]) || "", person: (read(p["Person"]) || [])[0] || null, ghlContact: read(p["GHL contact ID"]) || "",
    why: read(p["Why"]) || "", say: read(p["Say"]) || "", ready: read(p["Have ready"]) || "",
    outcome: read(p["Outcome"]), recording: read(p["Recording on"]), verified: read(p["Identity verified"]),
    disclaimer: read(p["Disclaimer read"]), soa: read(p["SOA"]), nextStep: read(p["Next step"]) || "", nextDate: read(p["Next date"]),
    notes: read(p["Notes"]) || "", newEmail: read(p["New email"]) || "", newAddress: read(p["New address"]) || "", newPhone: read(p["New phone"]) || "",
    calledAt: read(p["Called at"]), filed: read(p["Filed"]), setting: read(p["Setting"]) || "Phone call",
    plaud: read(p["Plaud note"]), dialedAt: read(p["Dialed at"]), session: read(p["Session"]) || "",
    plaudMatch: read(p["Plaud match"]) || "", claudeNext: read(p["Claude next"]) || "",
    // The script for this person (Agent Tools wizard or Claude's script-builder skill).
    type: read(p["Type"]) || null, context: read(p["Context"]) || "", script: read(p["Script"]) || "",
    voicemail: read(p["Voicemail"]) || "", missing: read(p["Missing"]) || "", scriptBy: read(p["Script by"]) || null,
    // Present mode (in-person and video visits): the needs outline and close-out, as JSON text.
    presentation: read(p["Presentation"]) || "",
  };
}
async function getCalls(today) {
  const rows = await queryAll(DS.calls, {
    filter: { property: "Date", date: { on_or_after: isoDay(today, -7) } },
    sorts: [{ property: "Date", direction: "descending" }, { property: "Order", direction: "ascending" }],
  });
  return rows.map(toCall);
}
const CALL_TEXT = [["nextStep", "Next step"], ["notes", "Notes"], ["newEmail", "New email"], ["newAddress", "New address"], ["newPhone", "New phone"],
  ["context", "Context"], ["script", "Script"], ["voicemail", "Voicemail"], ["missing", "Missing"], ["presentation", "Presentation"]];
const CALL_BOX = [["recording", "Recording on"], ["verified", "Identity verified"], ["disclaimer", "Disclaimer read"], ["soa", "SOA"], ["plaud", "Plaud note"]];
async function updateCall(id, f) {
  const props = {};
  for (const [k, name] of CALL_TEXT) if (k in f) props[name] = { rich_text: rich(f[k] || "") };
  for (const [k, name] of CALL_BOX) if (k in f) props[name] = { checkbox: !!f[k] };
  if ("outcome" in f) props["Outcome"] = { select: f.outcome ? { name: f.outcome } : null };
  if ("type" in f) props["Type"] = { select: f.type ? { name: f.type } : null };
  if ("setting" in f) props["Setting"] = { select: f.setting ? { name: f.setting } : null };
  if ("scriptBy" in f) props["Script by"] = { select: f.scriptBy ? { name: f.scriptBy } : null };
  if ("nextDate" in f) props["Next date"] = { date: f.nextDate ? { start: f.nextDate } : null };
  if ("calledAt" in f) props["Called at"] = { date: f.calledAt ? { start: f.calledAt } : null };
  if ("dialedAt" in f) props["Dialed at"] = { date: f.dialedAt ? { start: f.dialedAt } : null };
  if ("session" in f) props["Session"] = { rich_text: rich(f.session || "") };
  return toCall(await call("PATCH", `/pages/${id}`, { properties: props }));
}

// Medicare Communications: texts, emails, calls and voicemails with a person, snipped verbatim by Claude
// (source, when, who said what, what it changes). Shown on the Calls tab under Communication and on
// that person's call card. Medicare numbers never go in this table.
function toComm(pg) {
  const p = pg.properties;
  return {
    id: pg.id, url: pg.url, name: read(p["Name"]) || "", when: read(p["When"]), source: read(p["Source"]) || "",
    direction: read(p["Direction"]) || "", snippet: read(p["Snippet"]) || "", takeaways: read(p["Takeaways"]) || "",
    person: (read(p["Person"]) || [])[0] || null, ghlContact: read(p["GHL contact ID"]) || "", ghl: read(p["Logged to GHL"]), key: read(p["Key"]) || "",
  };
}
async function getComms(today) {
  const rows = await queryAll(DS.comms, {
    filter: { property: "When", date: { on_or_after: isoDay(today, -60) } },
    sorts: [{ property: "When", direction: "descending" }],
  });
  return rows.map(toComm);
}

// Medicare Call Sessions: Start/End from the Calls tab. Calls dialed in a session carry its Key, and
// Claude uses Started/Ended to find the Plaud recordings made during it.
function toCallSession(pg) {
  const p = pg.properties;
  return {
    id: pg.id, name: read(p["Name"]) || "", key: read(p["Key"]) || "", started: read(p["Started"]), ended: read(p["Ended"]),
    dialed: read(p["Dialed"]), reached: read(p["Reached"]), voicemail: read(p["Voicemail"]), noAnswer: read(p["No answer"]),
    booked: read(p["Booked"]), plaudNotes: read(p["Plaud notes"]), minutes: read(p["Minutes"]), note: read(p["Note"]) || "",
  };
}
async function getCallSessions(today) {
  const rows = await queryAll(DS.callSessions, {
    filter: { property: "Started", date: { on_or_after: isoDay(today, -14) } },
    sorts: [{ property: "Started", direction: "descending" }],
  });
  return rows.map(toCallSession);
}
const SESSION_NUM = [["dialed", "Dialed"], ["reached", "Reached"], ["voicemail", "Voicemail"], ["noAnswer", "No answer"], ["booked", "Booked"], ["plaudNotes", "Plaud notes"], ["minutes", "Minutes"]];
function sessionProps(f) {
  const props = {};
  if ("name" in f) props["Name"] = { title: rich(f.name) };
  if ("key" in f) props["Key"] = { rich_text: rich(f.key) };
  if ("started" in f) props["Started"] = { date: f.started ? { start: f.started } : null };
  if ("ended" in f) props["Ended"] = { date: f.ended ? { start: f.ended } : null };
  for (const [k, name] of SESSION_NUM) if (k in f) props[name] = { number: f[k] == null ? null : Number(f[k]) };
  if ("note" in f) props["Note"] = { rich_text: rich(f.note || "") };
  return props;
}
async function createCallSession(f) {
  return toCallSession(await call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: DS.callSessions }, properties: sessionProps(f) }));
}
async function updateCallSession(id, f) {
  return toCallSession(await call("PATCH", `/pages/${id}`, { properties: sessionProps(f) }));
}

// Team Meetings: high-level meetings with uplines, carriers and the team (agenda, strategy, goals,
// team building). Plaud recorded is Eric's tick; Claude finds the recording on the next brief, writes
// Plaud match, folds the transcript in and ticks Processed.
function parseAgenda(s) {
  if (!s) return [];
  try { const a = JSON.parse(s); return Array.isArray(a) ? a.filter((x) => x && typeof x.t === "string").map((x) => ({ t: x.t, done: !!x.done })) : []; } catch { return []; }
}
function toTeamMeeting(pg) {
  const p = pg.properties;
  return {
    id: pg.id, url: pg.url, title: read(p["Title"]) || "", when: read(p["When"]), with: read(p["With"]) || "", org: read(p["Org"]) || "",
    kind: read(p["Kind"]) || "Other", status: read(p["Status"]) || "Planned", agenda: parseAgenda(read(p["Agenda"])),
    strategy: read(p["Strategy"]) || "", goals: read(p["Goals"]) || "", team: read(p["Team building"]) || "",
    notes: read(p["Notes"]) || "", decisions: read(p["Decisions"]) || "", followups: read(p["Follow-ups"]) || "",
    plaud: read(p["Plaud recorded"]), plaudMatch: read(p["Plaud match"]) || "", processed: read(p["Processed"]),
    brief: read(p["Brief item"]), key: read(p["Key"]) || "",
  };
}
const TEAM_TEXT = [["with", "With"], ["org", "Org"], ["strategy", "Strategy"], ["goals", "Goals"], ["team", "Team building"],
  ["notes", "Notes"], ["decisions", "Decisions"], ["followups", "Follow-ups"], ["key", "Key"]];
function teamProps(f) {
  const o = {};
  if ("title" in f) o["Title"] = { title: rich(f.title) };
  if ("when" in f) o["When"] = { date: f.when ? { start: f.when } : null };
  if ("kind" in f) o["Kind"] = { select: f.kind ? { name: f.kind } : null };
  if ("status" in f) o["Status"] = { select: f.status ? { name: f.status } : null };
  if ("agenda" in f) o["Agenda"] = { rich_text: rich(f.agenda && f.agenda.length ? JSON.stringify(f.agenda) : "") };
  if ("plaud" in f) o["Plaud recorded"] = { checkbox: !!f.plaud };
  for (const [k, name] of TEAM_TEXT) if (k in f) o[name] = { rich_text: rich(f[k] || "") };
  return o;
}
async function updateTeamMeeting(id, f) { return toTeamMeeting(await call("PATCH", `/pages/${id}`, { properties: teamProps(f) })); }
async function createTeamMeeting(f) {
  return toTeamMeeting(await call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: DS.team }, properties: teamProps(f) }));
}

// Team Announcements: messages for the team WhatsApp chat, copied from Overview. Nothing is sent from here.
function toAnnouncement(pg) {
  const p = pg.properties;
  return {
    id: pg.id, url: pg.url, title: read(p["Title"]) || "", message: read(p["Message"]) || "", date: read(p["Date"]),
    status: read(p["Status"]) || "Draft", postedOn: read(p["Posted on"]), pinned: read(p["Pinned"]), from: read(p["From"]) || null,
    created: pg.created_time,
  };
}
function announceProps(f) {
  const o = {};
  if ("title" in f) o["Title"] = { title: rich(f.title) };
  if ("message" in f) o["Message"] = { rich_text: rich(f.message || "") };
  if ("date" in f) o["Date"] = { date: f.date ? { start: f.date } : null };
  if ("status" in f) o["Status"] = { select: f.status ? { name: f.status } : null };
  if ("postedOn" in f) o["Posted on"] = { date: f.postedOn ? { start: f.postedOn } : null };
  if ("pinned" in f) o["Pinned"] = { checkbox: !!f.pinned };
  if ("from" in f) o["From"] = { select: f.from ? { name: f.from } : null };
  return o;
}
async function updateAnnouncement(id, f) { return toAnnouncement(await call("PATCH", `/pages/${id}`, { properties: announceProps(f) })); }
async function createAnnouncement(f) {
  return toAnnouncement(await call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: DS.announce }, properties: announceProps(f) }));
}
async function archivePage(id) { await call("PATCH", `/pages/${id}`, { in_trash: true }); return { ok: true }; }

const isoDay = (s, add) => { const d = new Date(s + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + add); return d.toISOString().slice(0, 10); };

// Each table loads on its own, so one table not yet shared with the integration doesn't blank the page.
async function part(fn) {
  try { return { rows: await fn() }; } catch (e) {
    const share = e.status === 404 || /could not find|not shared|object_not_found/i.test(e.message || "");
    return { rows: [], error: share ? "share" : (e.message || "failed") };
  }
}

async function getAll(today) {
  const [pulse, campaigns, content, partners, field, portals, log, calls, callSessions, team, announcements, comms, playbook] = await Promise.all([
    part(async () => (await queryAll(DS.pulse, {
      filter: { property: "Status", select: { does_not_equal: "Archived" } },
      sorts: [{ property: "Date", direction: "descending" }],
    })).map(toPulse)),
    part(async () => (await queryAll(DS.campaigns, { sorts: [{ property: "Start", direction: "descending" }] })).map(toCampaign)),
    part(async () => (await queryAll(DS.content, { sorts: [{ timestamp: "created_time", direction: "descending" }] })).slice(0, 120).map(toContent)),
    part(async () => (await queryAll(DS.partners, {})).map(toPartner)),
    part(async () => (await queryAll(DS.field, {
      filter: { property: "When", date: { on_or_after: isoDay(today, -14) } },
      sorts: [{ property: "When", direction: "ascending" }],
    })).map(toField)),
    part(async () => (await queryAll(DS.portals, {})).map(toPortal)),
    part(getLog),
    part(() => getCalls(today)),
    part(() => getCallSessions(today)),
    part(async () => (await queryAll(DS.team, { sorts: [{ property: "When", direction: "descending" }] })).slice(0, 80).map(toTeamMeeting)),
    part(async () => (await queryAll(DS.announce, { sorts: [{ property: "Date", direction: "descending" }] })).slice(0, 40).map(toAnnouncement)),
    part(() => getComms(today)),
    part(async () => (await queryAll(DS.playbook, { sorts: [{ property: "Order", direction: "ascending" }] })).map(toPlay)),
  ]);
  return { pulse, campaigns, content, partners, field, portals, log, calls, callSessions, team, announcements, comms, playbook };
}

// ---------- writes ----------
const sel = (v) => ({ select: v ? { name: v } : null });
const num = (v) => ({ number: v == null || v === "" ? null : Number(v) });
const day = (v) => ({ date: v ? { start: v } : null });

async function setPulse(id, { status }) {
  return toPulse(await call("PATCH", `/pages/${id}`, { properties: { Status: sel(status) } }));
}

function campaignProps(f) {
  const props = {};
  if ("name" in f) props["Name"] = { title: rich(f.name) };
  if ("channel" in f) props["Channel"] = sel(f.channel);
  if ("carriers" in f) props["Carrier"] = { multi_select: (f.carriers || []).map((name) => ({ name })) };
  if ("start" in f) props["Start"] = day(f.start);
  if ("end" in f) props["End"] = day(f.end);
  if ("cost" in f) props["Cost"] = num(f.cost);
  if ("pieces" in f) props["Pieces"] = num(f.pieces);
  if ("status" in f) props["Status"] = sel(f.status);
  if ("notes" in f) props["Notes"] = { rich_text: rich(f.notes) };
  if ("tracking" in f) props["Tracking"] = { rich_text: rich(f.tracking) };
  if ("match" in f) props["GHL source match"] = { rich_text: rich(f.match) };
  return props;
}
async function updateCampaign(id, f) {
  return toCampaign(await call("PATCH", `/pages/${id}`, { properties: campaignProps(f) }));
}
async function createCampaign(f) {
  return toCampaign(await call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: DS.campaigns }, properties: campaignProps(f) }));
}

async function updateContent(id, f) {
  const props = {};
  if ("status" in f) props["Status"] = sel(f.status);
  if ("postDate" in f) props["Post date"] = day(f.postDate);
  if ("materialId" in f) props["Material ID"] = { rich_text: rich(f.materialId) };
  if ("compliance" in f) props["Compliance"] = sel(f.compliance);
  if ("brief" in f) props["Brief"] = { rich_text: rich(f.brief) };
  for (const [k, name] of [["ig", "IG caption"], ["fb", "FB caption"], ["cta", "Call to action"], ["summary", "Summary"]]) {
    if (k in f) props[name] = { rich_text: rich(f[k]) };
  }
  return toContent(await call("PATCH", `/pages/${id}`, { properties: props }));
}

// Upload one image to Notion (single part), returning the file upload id.
async function uploadFile(buf, type, filename) {
  const up = await call("POST", "/file_uploads", { filename, content_type: type });
  const form = new FormData();
  form.append("file", new Blob([buf], { type }), filename);
  const res = await fetch(`${API}/file_uploads/${up.id}/send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.NOTION_TOKEN}`, "Notion-Version": VERSION },
    body: form,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(json.message || `Upload ${res.status}`); e.status = res.status; throw e; }
  return up.id;
}

async function createContent({ title, kind, brief, campaign, image }) {
  const props = {
    Title: { title: rich(title) },
    Kind: sel(kind),
    Brief: { rich_text: rich(brief || "") },
    Status: sel("Requested"),
  };
  if (campaign) props["Campaign"] = { relation: [{ id: campaign }] };
  if (image) {
    const fid = await uploadFile(image.buf, image.type, image.name);
    props["Photo"] = { files: [{ type: "file_upload", file_upload: { id: fid }, name: image.name }] };
  }
  return toContent(await call("POST", "/pages", { parent: { type: "data_source_id", data_source_id: DS.content }, properties: props }));
}

async function updatePartner(id, f) {
  const props = {};
  if ("nextStep" in f) props["Next step"] = { rich_text: rich(f.nextStep) };
  if ("disruption" in f) props["Disruption"] = sel(f.disruption);
  if ("networks" in f) props["Networks"] = { multi_select: (f.networks || []).map((name) => ({ name })) };
  if ("lastContact" in f) props["Last contact"] = day(f.lastContact);
  return toPartner(await call("PATCH", `/pages/${id}`, { properties: props }));
}

async function updatePortal(id, f) {
  const props = {};
  if ("rts" in f) props["RTS 2027"] = sel(f.rts);
  if ("lastChecked" in f) props["Last checked"] = day(f.lastChecked);
  for (const [k, name] of [["login", "Login"], ["hint", "Password hint"], ["notes", "Notes"], ["support", "Support"]]) {
    if (k in f) props[name] = { rich_text: rich(f[k]) };
  }
  if ("website" in f) props["Website"] = { url: f.website || null };
  return toPortal(await call("PATCH", `/pages/${id}`, { properties: props }));
}

// A photo or thumbnail's signed URL (they expire after an hour, so the server fetches it fresh).
const urlCache = new Map();
async function fileUrl(id, prop, i) {
  const k = `${id}:${prop}:${i}`, hit = urlCache.get(k);
  if (hit && hit.exp > Date.now() + 60_000) return hit.url;
  const pg = await call("GET", `/pages/${id}`);
  const f = ((pg.properties[prop] || {}).files || [])[i];
  if (!f) return null;
  const url = f.type === "external" ? f.external.url : f.file.url;
  const exp = f.type === "file" && f.file.expiry_time ? Date.parse(f.file.expiry_time) : Date.now() + 30 * 60_000;
  urlCache.set(k, { url, exp });
  return url;
}

module.exports = { getAll, setPulse, updateCampaign, createCampaign, updateContent, createContent, updatePartner, updatePortal, updateCall, createCallSession, updateCallSession,
  updateTeamMeeting, createTeamMeeting, updateAnnouncement, createAnnouncement, archiveAnnouncement: archivePage, fileUrl, DS,
  createPlay, updatePlay, attachPlayFile, archivePlay: archivePage };
