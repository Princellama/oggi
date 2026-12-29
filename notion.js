// Thin Notion client for the two Brief tables and QuickActions.
// Uses the data-sources API (Notion-Version 2025-09-03) with plain fetch.

const API = "https://api.notion.com/v1";
const VERSION = "2025-09-03";

const DS = {
  days: process.env.NOTION_DAYS_DS || "292f1929-9158-4c3f-8e80-80ad70cd4b13",
  items: process.env.NOTION_ITEMS_DS || "56605421-1249-4338-9a43-4ac9edc3bddc",
  tasks: process.env.NOTION_TASKS_DS || "15f8f469-b674-81ae-bbef-000bb207a508",
  people: process.env.NOTION_PEOPLE_DS || "47d42794-febb-4efb-9173-14a22ce848cb",
  partners: process.env.NOTION_PARTNERS_DS || "fe50f233-8c9a-4d3c-bce1-ceab5dd05653",
  events: process.env.NOTION_EVENTS_DS || "a288323e-c3f0-447b-a638-afee934fb069",
};

async function call(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.NOTION_TOKEN}`,
      "Notion-Version": VERSION,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json.message || `Notion ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return json;
}

// ---- property helpers ----
const plain = (rt) => (rt || []).map((t) => t.plain_text).join("");
function read(p) {
  if (!p) return null;
  switch (p.type) {
    case "title": return plain(p.title);
    case "rich_text": return plain(p.rich_text);
    case "select": return p.select ? p.select.name : null;
    case "number": return p.number;
    case "url": return p.url;
    case "date": return p.date ? p.date.start : null;
    case "multi_select": return (p.multi_select || []).map((o) => o.name);
    default: return null;
  }
}
// Notion caps one text object at 2000 chars; split long strings.
function rich(text) {
  const s = String(text || "");
  const out = [];
  for (let i = 0; i < s.length; i += 1900) out.push({ type: "text", text: { content: s.slice(i, i + 1900) } });
  return out;
}

function toItem(page) {
  const p = page.properties;
  const status = read(p["Status"]) || "Open";
  return {
    id: page.id,
    key: read(p["Key"]),
    title: read(p["Title"]),
    mapLabel: read(p["Map label"]),
    place: read(p["Place"]) || "Skyline",
    area: read(p["Area"]),
    list: read(p["List"]),
    status,
    order: read(p["Order"]) ?? 99,
    sentence: read(p["Sentence"]),
    sourcePhrase: read(p["Source phrase"]),
    link: read(p["Link"]),
    task: read(p["Task"]),
    carries: read(p["Carries"]) || 0,
    firstSeen: read(p["First seen"]),
    lastSeen: read(p["Last seen"]),
    note: read(p["Note"]) || "",
    decision: read(p["Decision"]),
    decidedAt: read(p["Decided at"]),
    delegatedTo: read(p["Delegated to"]),
    // the Key of the parent item this one revolves around; empty when it stands alone
    orbits: read(p["Orbits"]) || null,
    // the Key of the other half when one matter is split across two areas (a bill and its work)
    twin: read(p["Twin"]) || null,
    // the ball is with someone outside (a client, a CFP): who, and since when
    waitingOn: read(p["Waiting on"]) || null,
    waitingSince: read(p["Waiting since"]),
    person: read(p["Person"]) || null,
    // the evening Eric set this aside for: a 🌙 Tonight tag on that date only
    tonight: read(p["Tonight"]) || null,
    amount: read(p["Amount"]),
    invoice: read(p["Invoice"]),
    delegatedOn: read(p["Delegated on"]),
    handoffEmailed: read(p["Handoff emailed"]),
    // the delegate flow: Eric's notes, where it stands, what Claude sent, and what came back
    handoffNotes: read(p["Handoff notes"]) || "",
    handoffStep: read(p["Handoff step"]) || null,
    handoffChecklist: read(p["Handoff checklist"]) || "",
    handoffThread: read(p["Handoff thread"]) || null,
    handoffReply: read(p["Handoff reply"]) || "",
    statusAsked: read(p["Status asked"]),
    novaStart: read(p["Supernova"]),
    novaCooled: read(p["Cooled off"]),
    // The day it was finished. Older rows (and rows the brief closed) have no Closed on;
    // a closed item's Last seen is the day it closed.
    closedOn: read(p["Closed on"]) || (status === "Closed" ? read(p["Last seen"]) : null),
  };
}

function toDay(page) {
  const p = page.properties;
  return {
    id: page.id,
    date: read(p["Name"]),
    pass: read(p["Pass"]) || "Morning",
    shape: read(p["Shape"]),
    headline: read(p["Headline"]),
    mapCaption: read(p["Map caption"]),
    intentions: read(p["Intentions"]) || "",
    log: read(p["Log"]) || "",
    edits: read(p["Edits since brief"]) || "",
    published: read(p["Published"]),
    mailChecked: read(p["Mail checked"]),
  };
}

// The day's structured data (acts, events, motifs, tomorrow) lives in the
// first JSON code block of the page body.
async function dayData(pageId) {
  const res = await call("GET", `/blocks/${pageId}/children?page_size=50`);
  for (const b of res.results) {
    if (b.type === "code") {
      const txt = plain(b.code.rich_text);
      try { return JSON.parse(txt); } catch { return {}; }
    }
  }
  return {};
}

async function queryDS(ds, body) {
  return call("POST", `/data_sources/${ds}/query`, body);
}

async function getBrief(date) {
  // Latest day on or before the requested date.
  const q = await queryDS(DS.days, {
    filter: date ? { property: "Date", date: { on_or_before: date } } : undefined,
    sorts: [{ property: "Date", direction: "descending" }],
    page_size: 2,
  });
  if (!q.results.length) return null;
  const day = toDay(q.results[0]);
  const previous = q.results[1] ? toDay(q.results[1]) : null;
  const [data, itemsRes] = await Promise.all([
    dayData(day.id),
    // Rows added after the last brief (from a Claude chat, say) carry today's date: include those too.
    queryDS(DS.items, {
      filter: date && date > day.date
        ? { and: [{ property: "Last seen", date: { on_or_after: day.date } }, { property: "Last seen", date: { on_or_before: date } }] }
        : { property: "Last seen", date: { equals: day.date } },
      sorts: [{ property: "Order", direction: "ascending" }],
      page_size: 100,
    }),
  ]);
  const items = itemsRes.results.map(toItem);
  const recent = await getRecent(day.date, items).catch(() => []);
  return {
    day: { ...day, ...data, previousIntentions: previous ? previous.intentions : "" },
    items,
    recent,
  };
}

const isoDay = (s, add) => { const d = new Date(s + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + add); return d.toISOString().slice(0, 10); };
// Notices the brief files straight into Resolved (keys like r-state-payments) were never jobs.
const isJob = (it) => !String(it.key || "").startsWith("r-");

// Finished in the last three days but no longer on the day's list: they stay in the sky, faded and crossed out.
async function getRecent(date, today) {
  const have = new Set(today.map((i) => i.key || i.id));
  const rows = await queryAll(DS.items, {
    filter: { and: [
      { property: "Status", select: { equals: "Closed" } },
      { property: "Last seen", date: { on_or_after: isoDay(date, -3) } },
      { property: "Last seen", date: { before: date } },
    ] },
  });
  return rows.map(toItem).filter((i) => isJob(i) && !have.has(i.key || i.id) && i.closedOn >= isoDay(date, -3));
}

// Star History: every job seen in the window, open or done, one per key (its latest row).
async function getHistory(date, days) {
  const from = isoDay(date, -days);
  const rows = await queryAll(DS.items, {
    filter: { or: [
      { property: "Last seen", date: { on_or_after: from } },
      { property: "Closed on", date: { on_or_after: from } },
    ] },
  });
  const byKey = new Map();
  for (const it of rows.map(toItem)) {
    if (!isJob(it)) continue;
    const k = it.key || it.id, prev = byKey.get(k);
    if (!prev || (it.lastSeen || "") > (prev.lastSeen || "")) byKey.set(k, it);
  }
  return [...byKey.values()].map((i) => ({
    id: i.id, key: i.key, title: i.title, mapLabel: i.mapLabel, place: i.place, area: i.area, list: i.list,
    status: i.status, decision: i.decision, firstSeen: i.firstSeen, lastSeen: i.lastSeen, closedOn: i.closedOn,
    delegatedTo: i.delegatedTo, link: i.link,
  }));
}

async function updateItem(id, fields) {
  const props = {};
  if ("title" in fields) props["Title"] = { title: rich(fields.title) };
  if ("note" in fields) props["Note"] = { rich_text: rich(fields.note) };
  if ("place" in fields) props["Place"] = { select: { name: fields.place } };
  if ("area" in fields) props["Area"] = { select: { name: fields.area } };
  if ("order" in fields) props["Order"] = { number: fields.order };
  if ("status" in fields) props["Status"] = { select: { name: fields.status } };
  if ("decision" in fields) {
    props["Decision"] = fields.decision ? { select: { name: fields.decision } } : { select: null };
    props["Decided at"] = fields.decision ? { date: { start: new Date().toISOString() } } : { date: null };
  }
  if ("delegatedTo" in fields) {
    props["Delegated to"] = fields.delegatedTo ? { select: { name: fields.delegatedTo } } : { select: null };
    props["Delegated on"] = fields.delegatedTo ? { date: { start: fields.delegatedOn } } : { date: null };
    if (!fields.delegatedTo) props["Handoff emailed"] = { date: null };
  }
  if ("handoffNotes" in fields) props["Handoff notes"] = { rich_text: rich(fields.handoffNotes || "") };
  if ("handoffStep" in fields) props["Handoff step"] = fields.handoffStep ? { select: { name: fields.handoffStep } } : { select: null };
  if ("handoffEmailed" in fields) props["Handoff emailed"] = fields.handoffEmailed ? { date: { start: fields.handoffEmailed } } : { date: null };
  if ("invoice" in fields) props["Invoice"] = fields.invoice ? { select: { name: fields.invoice } } : { select: null };
  if ("waitingOn" in fields) {
    props["Waiting on"] = { rich_text: rich(fields.waitingOn || "") };
    props["Waiting since"] = fields.waitingOn ? { date: { start: fields.waitingSince } } : { date: null };
  }
  if ("twin" in fields) props["Twin"] = { rich_text: rich(fields.twin || "") };
  if ("closedOn" in fields) props["Closed on"] = fields.closedOn ? { date: { start: fields.closedOn } } : { date: null };
  if ("novaStart" in fields) props["Supernova"] = fields.novaStart ? { date: { start: fields.novaStart } } : { date: null };
  if ("novaCooled" in fields) props["Cooled off"] = fields.novaCooled ? { date: { start: fields.novaCooled } } : { date: null };
  const page = await call("PATCH", `/pages/${id}`, { properties: props });
  return toItem(page);
}

async function getPage(id) {
  return call("GET", `/pages/${id}`);
}

async function updateDay(id, fields) {
  const props = {};
  if ("intentions" in fields) props["Intentions"] = { rich_text: rich(fields.intentions) };
  if ("log" in fields) props["Log"] = { rich_text: rich(fields.log) };
  if ("edits" in fields) props["Edits since brief"] = { rich_text: rich(fields.edits) };
  const page = await call("PATCH", `/pages/${id}`, { properties: props });
  return toDay(page);
}

// Append one line to the day's change log (kept to the last ~60 lines).
async function logEdit(dayId, line, mergeKey) {
  const page = await getPage(dayId);
  const cur = read(page.properties["Edits since brief"]) || "";
  let lines = cur ? cur.split("\n") : [];
  // A note typed in bursts saves several times; keep only its latest wording.
  if (mergeKey && lines.length && lines[lines.length - 1].includes(mergeKey)) lines.pop();
  lines = lines.concat(line).slice(-60);
  await updateDay(dayId, { edits: lines.join("\n") });
  return lines.join("\n");
}

// The evening decision moves the matching QuickAction too.
// Tomorrow -> tomorrow's date; This week -> coming Friday; Let go -> a line in the body, nothing deleted.
function taskId(url) {
  const m = String(url || "").match(/([0-9a-f]{32})/i);
  return m ? m[1] : null;
}
async function applyDecisionToTask(taskUrl, decision, localDate) {
  const id = taskId(taskUrl);
  if (!id) return;
  const d = new Date(localDate + "T12:00:00Z");
  if (decision === "Tomorrow" || decision === "This week") {
    if (decision === "Tomorrow") d.setUTCDate(d.getUTCDate() + 1);
    else {
      const add = (5 - d.getUTCDay() + 7) % 7 || 7; // coming Friday
      d.setUTCDate(d.getUTCDate() + add);
    }
    const due = d.toISOString().slice(0, 10);
    await call("PATCH", `/pages/${id}`, { properties: { "Due Date": { date: { start: due } } } });
  } else if (decision === "Let go") {
    await call("PATCH", `/blocks/${id}/children`, {
      children: [{ object: "block", type: "paragraph", paragraph: { rich_text: rich(`Set down from the brief on ${localDate}. The task stays; the brief stops carrying it.`) } }],
    });
  }
}

async function createTask(text, localDate) {
  const page = await call("POST", "/pages", {
    parent: { type: "data_source_id", data_source_id: DS.tasks },
    properties: {
      Name: { title: rich(text) },
      Status: { status: { name: "To Do" } },
      "Due Date": { date: { start: localDate } },
    },
    children: [{ object: "block", type: "paragraph", paragraph: { rich_text: rich(`Captured in Oggi on ${localDate}.`) } }],
  }).catch(async (e) => {
    // Status may be a select rather than a status property; retry with select.
    if (e.status !== 400) throw e;
    return call("POST", "/pages", {
      parent: { type: "data_source_id", data_source_id: DS.tasks },
      properties: {
        Name: { title: rich(text) },
        Status: { select: { name: "To Do" } },
        "Due Date": { date: { start: localDate } },
      },
      children: [{ object: "block", type: "paragraph", paragraph: { rich_text: rich(`Captured in Oggi on ${localDate}.`) } }],
    });
  });
  return { id: page.id, url: page.url };
}

// ---- the outbox: People and Partners rows with "Push to" set and "Pushed" empty ----
// "Pushed" is Eric's claim that he typed the change into GHL / TaxDome / Axcess; nothing reads those back.
function toOutbox(page, table) {
  const p = page.properties;
  const title = Object.values(p).find((x) => x.type === "title");
  return {
    id: page.id,
    url: page.url,
    table,
    name: title ? plain(title.title) : "",
    pushTo: read(p["Push to"]) || [],
    what: read(p["What changed"]) || "",
    pushed: read(p["Pushed"]),
  };
}
async function queryAll(ds, body) {
  const out = [];
  let cursor;
  do {
    const r = await queryDS(ds, { ...body, page_size: 100, start_cursor: cursor });
    out.push(...r.results);
    cursor = r.has_more ? r.next_cursor : undefined;
  } while (cursor && out.length < 1000);
  return out;
}
async function getOutbox() {
  const body = {
    filter: { and: [
      { property: "Push to", multi_select: { is_not_empty: true } },
      { property: "Pushed", date: { is_empty: true } },
    ] },
  };
  const [people, partners] = await Promise.all([queryAll(DS.people, body), queryAll(DS.partners, body)]);
  const rows = people.map((pg) => toOutbox(pg, "people")).concat(partners.map((pg) => toOutbox(pg, "partners")));
  rows.sort((a, b) => a.name.localeCompare(b.name));
  return rows;
}
async function setPushed(id, date) {
  const page = await call("PATCH", `/pages/${id}`, { properties: { Pushed: { date: date ? { start: date } : null } } });
  return toOutbox(page, null);
}

// ---- Events: the master list across every calendar (Claude syncs it; the app reads it) ----
function toEvent(page) {
  const p = page.properties;
  const when = p["When"] && p["When"].date;
  return {
    id: page.id,
    url: page.url,
    title: read(p["Name"]),
    start: when ? when.start : null,
    end: when ? when.end : null,
    allDay: !!when && !/T/.test(when.start || ""),
    calendar: read(p["Calendar"]) || "Practice",
    where: read(p["Where"]) || "",
    onCalendar: !!(p["On calendar"] && p["On calendar"].checkbox),
    itemKey: read(p["Item key"]) || null,
    note: read(p["Note"]) || "",
  };
}
async function getEvents(fromDate) {
  const rows = await queryAll(DS.events, {
    filter: { property: "When", date: { on_or_after: fromDate } },
    sorts: [{ property: "When", direction: "ascending" }],
  });
  return rows.map(toEvent).filter((e) => e.start);
}

module.exports = { getEvents, getHistory, getOutbox, setPushed, getBrief, updateItem, updateDay, logEdit, applyDecisionToTask, createTask, getPage, toItem, _call: call, _read: read, _rich: rich, _plain: plain, _queryAll: queryAll, _queryDS: queryDS, API, VERSION };
