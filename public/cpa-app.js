// /cpa — Eric's CPA client meetings: Meetings, Clients, Deadlines.
// Reads /api/cpa (Notion: CPA Clients + CPA Meetings) and writes back what happens in the room.
(function () {
  "use strict";
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const claude = (prompt) => "https://claude.ai/new?q=" + encodeURIComponent(prompt);
  const money = (v) => (v == null || v === "" ? "—" : (v < 0 ? "−$" : "$") + Math.abs(Math.round(v)).toLocaleString("en-US"));
  const TZ = "Pacific/Honolulu";
  const main = $("#main");

  let data = { clients: [], meetings: [] };
  let open = null; // meeting id expanded
  let showNew = null; // "meeting" | "client" | null
  let dlFilter = "All";

  // ---------- agenda templates ----------
  const TEMPLATES = {
    Monthly: [
      "Bank feeds connected; every account reconciled",
      "P&L for the month vs last month and last year",
      "Uncategorized items cleared",
      "GE tax (G-45) for the month: figures and due date",
      "Payroll ran; federal and Hawaii deposits made",
      "Receivables and collections",
      "Cash on hand vs the next 60 days of bills",
      "Questions and next steps",
    ],
    Quarterly: [
      "Bank feeds connected; quarter reconciled",
      "YTD P&L: revenue, margin, net vs last year",
      "Full-year projection",
      "Estimated tax: next voucher (federal and Hawaii) vs safe harbor",
      "S corp: reasonable compensation and distributions",
      "941 and UC-B6 for the quarter filed",
      "GE tax filings current",
      "Big purchases planned (vehicles, equipment) and depreciation",
      "Questions and next steps",
    ],
    "Year-end": [
      "Bank feeds connected; books closed through last month",
      "YTD P&L and full-year projection",
      "Q4 estimate (federal Jan 15, Hawaii Jan 20) or extra December withholding",
      "Depreciation: assets bought this year (Section 179 / bonus)",
      "S corp: reasonable comp; shareholder health insurance in W-2 box 1",
      "Retirement contributions before Dec 31",
      "W-2s and 1099s: employee and vendor details complete (due Jan 31)",
      "Documents needed for the return; engagement letter and fee",
      "Next year: meeting cadence and estimate plan",
    ],
    Annual: [
      "Last year's return: results, refund or balance due",
      "This year's estimates and withholding plan",
      "Life and business changes",
      "Documents checklist and engagement letter",
      "Planning ideas for the year",
    ],
    "Ad hoc": ["Purpose of the meeting", "Decisions", "Next steps"],
    Consulting: ["Their goals", "Facts we need", "Options and trade-offs", "Decisions", "Next steps and who"],
  };
  const TYPES = Object.keys(TEMPLATES);
  const STEPS = ["Planned", "Prepped", "Held", "Followed up"];
  const SERVICES = ["Bookkeeping", "Payroll", "GE tax", "Estimates", "Business return", "Personal return", "Advisory", "Sales tax"];
  const ENTITIES = ["S corp", "LLC", "Sole prop", "C corp", "Partnership", "Individual", "Trust"];
  const CADENCES = ["Monthly", "Quarterly", "Annual", "As needed"];

  // ---------- dates (Honolulu) ----------
  const hstNow = () => new Date(new Date().toLocaleString("en-US", { timeZone: TZ }));
  const todayIso = () => { const d = hstNow(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
  const dayOf = (when) => (!when ? "" : String(when).length <= 10 ? String(when) : dayFmt.format(new Date(when)));
  const parseDay = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const isoDay = (d) => d.toISOString().slice(0, 10);
  const addDays = (s, n) => { const d = parseDay(s); d.setUTCDate(d.getUTCDate() + n); return isoDay(d); };
  const diffDays = (a, b) => Math.round((parseDay(a) - parseDay(b)) / 864e5);
  const fmtDay = (s, opts) => parseDay(s).toLocaleDateString("en-US", { timeZone: "UTC", ...opts });
  function fmtWhen(when) {
    if (!when) return "No date";
    const day = fmtDay(dayOf(when), { weekday: "short", month: "short", day: "numeric" });
    if (String(when).length <= 10) return day;
    const t = new Date(when).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
    return day + " · " + t;
  }

  // ---------- api ----------
  async function api(method, url, body) {
    const r = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined, credentials: "same-origin" });
    if (r.status === 401) { location.href = "/"; throw new Error("signin"); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "Couldn't save");
    return j;
  }
  async function load() {
    try { data = await api("GET", "/api/cpa"); render(); }
    catch (e) { if (e.message !== "signin") main.innerHTML = '<p class="err">Couldn\'t load from Notion. ' + esc(e.message) + "</p>"; }
  }
  const clientOf = (id) => data.clients.find((c) => c.id === id) || null;
  function replace(list, row) { const i = data[list].findIndex((x) => x.id === row.id); if (i >= 0) data[list][i] = row; else data[list].push(row); }
  const timers = {};
  function saveLater(key, fn, el) {
    clearTimeout(timers[key]);
    timers[key] = setTimeout(async () => {
      try { await fn(); if (el) flash(el); } catch (e) { alert(e.message); }
    }, 700);
  }
  function flash(el) {
    const s = document.createElement("span"); s.className = "saved"; s.textContent = "Saved";
    const lbl = el.closest("[data-wrap]")?.querySelector(".lbl") || el.previousElementSibling;
    if (lbl) { lbl.querySelector(".saved")?.remove(); lbl.appendChild(s); setTimeout(() => s.remove(), 1800); }
  }

  // ---------- tabs ----------
  function tab() { const p = location.pathname.replace(/\/+$/, ""); return /\/clients(\/|$)/.test(p) ? "clients" : p.endsWith("/deadlines") ? "deadlines" : p.endsWith("/hours") ? "hours" : /\/consulting(\/|$)/.test(p) ? "consulting" : "meetings"; }
  document.getElementById("tabs").addEventListener("click", (e) => {
    const a = e.target.closest("a[data-tab]"); if (!a) return;
    e.preventDefault(); history.pushState(null, "", a.getAttribute("href")); showNew = null; render(); window.scrollTo(0, 0);
  });
  window.addEventListener("popstate", render);

  function render() {
    const t = tab();
    document.querySelectorAll("#tabs a").forEach((a) => a.setAttribute("aria-current", a.dataset.tab === t ? "page" : "false"));
    { const nav = $("#tabs"), on = nav.querySelector("[aria-current=page]"); if (on && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = on.offsetLeft - nav.offsetLeft - 40; }
    const due = deadlines(todayIso(), 30).filter((d) => d.date >= todayIso())[0];
    $("#nextdue").innerHTML = due ? "Next due <b>" + esc(fmtDay(due.date, { month: "short", day: "numeric" })) + "</b> · " + esc(due.what) : "";
    if (t === "clients") renderClients(); else if (t === "deadlines") renderDeadlines(); else if (t === "hours") renderHours(); else if (t === "consulting") renderConsulting(); else renderMeetings();
  }

  // ---------- meetings ----------
  function snapshot(c) {
    if (!c) return "";
    const watch = (c.watch || "").split("\n").map((s) => s.trim()).filter(Boolean);
    const paid = (c.fedPaid || 0) + (c.statePaid || 0) + (c.withholding || 0);
    return '<div class="snap">' +
      '<div class="cp-spread"><b style="color:var(--ink)">' + esc(c.name) + '</b><span class="mt-sub">' + esc([c.entity, c.cadence].filter(Boolean).join(" · ")) + (c.through ? " · figures through " + esc(fmtDay(c.through, { month: "short", day: "numeric" })) : "") + "</span></div>" +
      '<div class="figs">' +
        '<div class="fig"><b>' + money(c.ytdRevenue) + "</b><span>YTD revenue</span></div>" +
        '<div class="fig"><b>' + money(c.ytdNet) + "</b><span>YTD net</span></div>" +
        '<div class="fig"><b>' + money(c.projectedNet) + "</b><span>Projected net</span></div>" +
        (c.priorTax != null ? '<div class="fig"><b>' + money(c.priorTax) + "</b><span>Prior-year tax</span></div>" : "") +
        (paid ? '<div class="fig"><b>' + money(paid) + "</b><span>Paid this year</span></div>" : "") +
      "</div>" +
      (c.estimateCall ? '<span class="lbl">Estimate call</span><p class="estcall">' + esc(c.estimateCall) + "</p>" : "") +
      (watch.length ? '<span class="lbl">Needs attention</span><ul class="watch">' + watch.map((w) => "<li>" + esc(w) + "</li>").join("") + "</ul>" : "") +
      '<p style="margin:10px 0 0"><a class="textlink" href="' + esc(clientPath(c)) + '">Client page</a>' + (c.qbo ? ' · <a class="textlink" href="' + esc(c.qbo) + '" target="_blank" rel="noopener">QuickBooks</a>' : "") + "</p>" +
      "</div>";
  }
  function prepPrompt(m, c) {
    return "Prep my " + m.type.toLowerCase() + " CPA meeting with " + (c ? c.name + (c.owner ? " (" + c.owner + ")" : "") : "a client") + " on " + fmtWhen(m.when) + ".\n" +
      "Meeting row: " + (m.url || "(CPA Meetings)") + "\nClient row: " + ((c && c.url) || "(CPA Clients)") + "\n\n" +
      "If I attach a P&L, read it. Update the client row (Through, YTD revenue, YTD net, Projected net, Watch, Estimate call), " +
      "tailor the meeting's Agenda (JSON list of {t, done}) for this client, and set Status to Prepped. Highlight anything that needs attention and whether the next estimated payment should change.";
  }
  function filePrompt(m, c) {
    return "File my CPA meeting with " + (c ? c.name : "a client") + " (" + fmtWhen(m.when) + ").\nMeeting row: " + (m.url || "(CPA Meetings)") + "\nClient row: " + ((c && c.url) || "(CPA Clients)") + "\n\n" +
      "Read the Notes, Decisions and Follow-ups. Make a QuickAction for each follow-up with a due date, update the client row (Estimate call, Watch, figures), " +
      "draft a short recap email to the client in my Gmail drafts, set the meeting Status to Followed up, and schedule the next meeting from the client's cadence if none exists.";
  }
  function rowLinks(m, c) {
    return "Meeting row: " + (m.url || "(CPA Meetings)") + "\nClient row: " + ((c && c.url) || "(CPA Clients)");
  }
  // Plaud → this meeting's Notes, Decisions, Follow-ups (and the client row). Oggi reads Notion, so it updates too.
  function voicePrompt(m, c) {
    const who = c ? c.name + (c.owner ? " (" + c.owner + ")" : "") : "a client";
    return "Retrieve my Plaud voice notes for my CPA meeting with " + who + " on " + fmtWhen(m.when) + ".\n" + rowLinks(m, c) + "\n\n" +
      "Read the process-captures skill and use its Plaud loop, but only for this meeting: the recording(s) made from an hour before to three hours after the meeting time, or that clearly mention " + (c ? (c.owner || c.name) : "the client") + ". " +
      "Work from the transcript, never Plaud's summary. If none matches, or one is still transcribing, say so and change nothing.\n\n" +
      "Then update the meeting row in Notion (Oggi reads it, so Oggi updates too):\n" +
      "- Notes: add a \"From Plaud\" section with the time of the recording and what was discussed, in plain sentences. Keep what I already typed; add below it.\n" +
      "- Decisions: add each decision made, one per line.\n" +
      "- Follow-ups: add each who-does-what-by-when, one per line.\n" +
      "- Agenda: tick the items that were covered (JSON list of {t, done}).\n" +
      "- Status: Held, if it is still Planned or Prepped.\n" +
      "If what was said changes the client's figures, estimate call or needs-attention list, update the client row too. Tax figures go only on these two CPA rows, never in Captures, QuickActions or Brief Items. " +
      "Mark the capture Processed, with What it produced pointing at the meeting row. Tell me in a few lines what you added and anything you need me to confirm.";
  }
  // For now Claude stages the update in Oggi's Outbox; an agent that types it into TaxDome comes later.
  function taxdomePrompt(m, c) {
    const who = c ? c.name + (c.owner ? " (" + c.owner + ")" : "") : "a client";
    return "Get my TaxDome update ready for " + who + " after our " + m.type.toLowerCase() + " meeting on " + fmtWhen(m.when) + ".\n" + rowLinks(m, c) +
      (c && c.taxdome ? "\nTaxDome: " + c.taxdome : "") + "\n\n" +
      "Read the meeting's Notes, Decisions and Follow-ups and the client row. Don't open or change TaxDome yet. " +
      "Stage it in Oggi's Outbox: with the barayuga-notion skill, find " + (c ? (c.owner || c.name) : "the client") + " in People (near matches stop and ask), set Push to TaxDome, and write What changed so I can enter it without opening another screen: " +
      "a short client note on the meeting, the tasks to create (title, who, due date), documents to request, and any deadline to note. " +
      "Keep tax figures out of People; point to the CPA meeting row for amounts instead. Leave Pushed empty. Tell me in a few lines what you staged.";
  }

  // ---------- print to PDF ----------
  // Builds a clean page of the meeting and opens the browser's print sheet (Save as PDF / Share → Save to Files on a phone).
  function printMeeting(m) {
    const c = clientOf(m.client);
    const ag = agendaOf(m);
    const lines = (s) => String(s || "").split("\n").map((x) => x.trim()).filter(Boolean);
    const block = (title, s) => (String(s || "").trim() ? '<h2>' + esc(title) + '</h2><p class="pre">' + esc(String(s).trim()) + "</p>" : "");
    const list = (title, s) => { const l = lines(s); return l.length ? "<h2>" + esc(title) + "</h2><ul>" + l.map((x) => "<li>" + esc(x.replace(/^[-•]\s*/, "")) + "</li>").join("") + "</ul>" : ""; };
    const fig = (label, v) => (v == null || v === "" ? "" : "<div><b>" + money(v) + "</b><span>" + esc(label) + "</span></div>");
    const paid = c ? (c.fedPaid || 0) + (c.statePaid || 0) + (c.withholding || 0) : 0;
    const figs = c ? fig("YTD revenue", c.ytdRevenue) + fig("YTD net", c.ytdNet) + fig("Projected net", c.projectedNet) + fig("Prior-year tax", c.priorTax) + (paid ? fig("Paid this year", paid) : "") : "";
    const printed = new Date().toLocaleString("en-US", { timeZone: TZ, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
    const html =
      '<header><p class="kick">Meeting notes</p><h1>' + esc(m.title) + "</h1>" +
      '<p class="meta">' + esc([c ? c.name : "", c && c.owner, fmtWhen(m.when), m.type, m.status].filter(Boolean).join(" · ")) + "</p></header>" +
      (ag.length ? "<h2>Agenda</h2><ul class=\"ag\">" + ag.map((x) => '<li class="' + (x.done ? "done" : "") + '"><span class="box">' + (x.done ? "✓" : "") + "</span>" + esc(x.t) + "</li>").join("") + "</ul>" : "") +
      choicesPrint(m) + block("Notes", m.notes) + list("Decisions", m.decisions) + list("Follow-ups", m.followups) +
      (c && (figs || c.estimateCall || c.watch) ? '<div class="client"><h2>' + esc(c.name) + (c.through ? " · figures through " + esc(fmtDay(c.through, { month: "short", day: "numeric", year: "numeric" })) : "") + "</h2>" +
        (figs ? '<div class="figs">' + figs + "</div>" : "") + block("Estimate call", c.estimateCall) + list("Needs attention", c.watch) + "</div>" : "") +
      '<footer>Printed ' + esc(printed) + "</footer>";
    let sheet = document.getElementById("print");
    if (!sheet) { sheet = document.createElement("article"); sheet.id = "print"; document.body.appendChild(sheet); }
    sheet.innerHTML = html;
    const title = document.title;
    const day = dayOf(m.when);
    document.title = (m.title + (day ? " " + day : "")).replace(/[\/\\:*?"<>|]+/g, "-");
    document.body.classList.add("printing");
    const done = () => { document.body.classList.remove("printing"); document.title = title; window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    setTimeout(() => { window.print(); setTimeout(() => { if (!window.matchMedia("print").matches) done(); }, 1500); }, 50);
  }

  // ---------- agenda as a PDF file ----------
  // A real file download (no print sheet): title, client, when and the agenda checklist, with a link to the full agenda doc.
  // No notes, figures or follow-ups, so it can be handed to the client. jsPDF (MIT) is vendored and loaded on first use.
  let jspdfLoad = null;
  function loadJsPDF() {
    if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf);
    if (!jspdfLoad) {
      jspdfLoad = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = "/vendor/jspdf.umd.min.js";
        s.onload = () => (window.jspdf && window.jspdf.jsPDF ? resolve(window.jspdf) : reject(new Error("The PDF maker didn't load.")));
        s.onerror = () => { jspdfLoad = null; reject(new Error("Couldn't load the PDF maker. Check the connection and try again.")); };
        document.head.appendChild(s);
      });
    }
    return jspdfLoad;
  }
  // The built-in PDF fonts only cover Latin-1, so curly quotes and dashes become plain ones and anything else is dropped.
  const pdfText = (s) => String(s == null ? "" : s)
    .replace(/[\u2018\u2019\u02BB]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2013\u2014\u2212]/g, "-")
    .replace(/\u2026/g, "...").replace(/[\u2022\u25CF]/g, "\u00B7").replace(/[^\x09\x0A\x20-\x7E\u00A0-\u00FF]/g, "").trim();
  function linkLabel(url) {
    if (/zoom\.us|meet\.google|teams\.microsoft|webex/i.test(url || "")) return "Join";
    if (/claude\.ai\/artifact|docs\.google\.com\/document/i.test(url || "")) return "Agenda doc";
    return "Open link";
  }
  async function downloadAgenda(m, btn) {
    const c = clientOf(m.client);
    const ag = agendaOf(m);
    const label = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "Making the PDF…"; }
    try {
      const { jsPDF } = await loadJsPDF();
      const doc = new jsPDF({ unit: "pt", format: "letter" });
      const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 56, CW = W - 2 * M;
      let y = M;
      const ink = [29, 29, 27], soft = [85, 85, 79], faint = [140, 140, 134];
      const room = (h) => { if (y + h > H - M - 18) { doc.addPage(); y = M; } };
      const write = (s, size, style, color, indent, after) => {
        doc.setFont("helvetica", style); doc.setFontSize(size); doc.setTextColor(color[0], color[1], color[2]);
        const lines = doc.splitTextToSize(pdfText(s), CW - (indent || 0));
        const lh = size * 1.32;
        lines.forEach((l) => { room(lh); doc.text(l, M + (indent || 0), y + size * 0.82); y += lh; });
        y += after || 0;
      };
      write("MEETING AGENDA", 8.5, "bold", faint, 0, 4);
      write(m.title || "Meeting", 19, "bold", ink, 0, 4);
      write([c ? c.name : "", c && c.owner && (!c.name || c.name.indexOf(c.owner) < 0) ? c.owner : "", fmtWhen(m.when), m.type].filter(Boolean).join("  \u00B7  "), 10, "normal", soft, 0, 8);
      doc.setDrawColor(ink[0], ink[1], ink[2]); doc.setLineWidth(1.2); doc.line(M, y, W - M, y); y += 18;
      write("AGENDA", 9, "bold", soft, 0, 6);
      if (!ag.length) write("No agenda lines yet.", 11, "italic", soft, 0, 0);
      ag.forEach((x, i) => {
        doc.setFont("helvetica", "normal"); doc.setFontSize(11.5);
        const lines = doc.splitTextToSize(pdfText(x.t), CW - 26);
        room(lines.length * 11.5 * 1.32 + 8);
        const top = y;
        doc.setDrawColor(soft[0], soft[1], soft[2]); doc.setLineWidth(0.9); doc.rect(M, top + 1.5, 10, 10);
        if (x.done) { doc.setLineWidth(1.4); doc.setDrawColor(ink[0], ink[1], ink[2]); doc.line(M + 2, top + 6.8, M + 4.4, top + 9.4); doc.line(M + 4.4, top + 9.4, M + 8.6, top + 3.4); }
        doc.setTextColor(x.done ? soft[0] : ink[0], x.done ? soft[1] : ink[1], x.done ? soft[2] : ink[2]);
        lines.forEach((l, j) => { doc.text(l, M + 22, top + 9.6 + j * 11.5 * 1.32); });
        y = top + lines.length * 11.5 * 1.32 + 7;
      });
      if (m.link && /^https:\/\//.test(m.link) && linkLabel(m.link) !== "Join") {
        y += 10; room(30);
        write("Full agenda and figures", 9, "bold", soft, 0, 2);
        doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(40, 90, 160);
        doc.textWithLink(pdfText(m.link), M, y + 8.2, { url: m.link }); y += 16;
      }
      const made = new Date().toLocaleString("en-US", { timeZone: TZ, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
      const pages = doc.getNumberOfPages();
      for (let p = 1; p <= pages; p++) {
        doc.setPage(p); doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(faint[0], faint[1], faint[2]);
        doc.text(pdfText("Eric Barayuga, CPA  \u00B7  Made " + made), M, H - M + 14);
        if (pages > 1) doc.text("Page " + p + " of " + pages, W - M, H - M + 14, { align: "right" });
      }
      const day = dayOf(m.when);
      doc.save(("Agenda - " + (m.title || "Meeting") + (day ? " " + day : "")).replace(/\s*:\s*/g, " - ").replace(/[\/\\*?"<>|]+/g, "-").slice(0, 120) + ".pdf");
    } catch (err) { alert(err.message || "Couldn't make the PDF."); }
    finally { if (btn) { btn.disabled = false; btn.textContent = label; } }
  }

  function agendaOf(m) { return m.agenda && m.agenda.length ? m.agenda : TEMPLATES[m.type] ? TEMPLATES[m.type].map((t) => ({ t, done: false })) : []; }

  function meetingCard(m, isNext) {
    const c = clientOf(m.client);
    const d = dayOf(m.when);
    const isOpen = open === m.id;
    const ag = agendaOf(m);
    const doneCount = ag.filter((x) => x.done).length;
    const head = '<button class="mt-head" data-open="' + esc(m.id) + '" aria-expanded="' + isOpen + '">' +
      '<div class="mt-date">' + (d ? "<span>" + esc(fmtDay(d, { month: "short" })) + "</span><b>" + esc(fmtDay(d, { day: "numeric" })) + "</b>" : "<b>—</b>") + "</div>" +
      "<div><p class=\"mt-title\">" + esc(m.title) + '</p><div class="mt-sub">' + esc([c ? c.owner || c.name : "", fmtWhen(m.when), m.status, ag.length ? doneCount + "/" + ag.length + " covered" : ""].filter(Boolean).join(" · ")) + "</div></div>" +
      '<span class="chip t-' + esc(m.type) + '">' + esc(m.type) + "</span></button>";
    if (!isOpen) return '<article class="mt' + (isNext ? " next" : "") + (m.status === "Followed up" || m.status === "Cancelled" ? " done" : "") + '">' + head + "</article>";
    const body = '<div class="mt-body"><div>' +
      '<div class="steps" role="group" aria-label="Status">' + STEPS.map((s) => '<button type="button" data-status="' + esc(s) + '" aria-pressed="' + (m.status === s) + '">' + esc(s) + "</button>").join("") + "</div>" +
      '<div class="actions">' +
        (m.link ? '<a class="btn primary" href="' + esc(m.link) + '" target="_blank" rel="noopener">' + linkLabel(m.link) + '</a>' : "") +
        '<button type="button" class="btn" data-agendapdf>⬇ Agenda PDF</button>' +
        '<a class="btn" href="' + esc(claude(prepPrompt(m, c))) + '" target="_blank" rel="noopener">Prep with Claude</a>' +
        '<a class="btn" href="' + esc(claude(filePrompt(m, c))) + '" target="_blank" rel="noopener">File with Claude</a>' +
        (m.brief ? '<a class="btn" href="' + esc(m.brief) + '" target="_blank" rel="noopener">Talking points</a>' : "") +
        (m.url ? '<a class="btn" href="' + esc(m.url) + '" target="_blank" rel="noopener">Notion</a>' : "") +
      "</div>" +
      '<div class="actions after" aria-label="After the meeting">' +
        '<a class="btn" href="' + esc(claude(voicePrompt(m, c))) + '" target="_blank" rel="noopener">🎙 Retrieve Voice Notes</a>' +
        '<button type="button" class="btn" data-print>⎙ Print to PDF</button>' +
        '<a class="btn" href="' + esc(claude(taxdomePrompt(m, c))) + '" target="_blank" rel="noopener" title="Claude stages it in the Outbox; the TaxDome agent comes later">Update TaxDome</a>' +
      "</div>" +
      '<span class="lbl">Agenda' + (m.agenda ? "" : " · " + esc(m.type) + " template") + "</span>" +
      '<ul class="agenda">' + ag.map((x, i) => '<li class="' + (x.done ? "done" : "") + '"><input type="checkbox" data-ag="' + i + '"' + (x.done ? " checked" : "") + ' aria-label="Covered"><span>' + esc(x.t) + '</span><button class="x" data-agdel="' + i + '" aria-label="Remove">×</button></li>').join("") + "</ul>" +
      '<div class="addline"><input type="text" placeholder="Add an agenda item" data-agnew maxlength="160"><button class="btn" data-agadd>Add</button></div>' +
      '<div class="cp-row" style="margin-top:10px"><label class="mt-sub" for="mt-type">Type</label><select id="mt-type" data-mtype style="width:auto">' + TYPES.map((t) => "<option" + (t === m.type ? " selected" : "") + ">" + esc(t) + "</option>").join("") + "</select>" +
      '<label class="mt-sub" for="mt-when">When</label><input id="mt-when" type="datetime-local" data-mwhen style="width:auto" value="' + esc(localInput(m.when)) + '"></div>' +
      '</div><div>' + snapshot(c) +
      '<div data-wrap><span class="lbl">Notes</span><textarea data-mf="notes" placeholder="What came up">' + esc(m.notes) + "</textarea></div>" +
      '<div data-wrap><span class="lbl">Decisions</span><textarea data-mf="decisions" placeholder="e.g. Pay $2,000 federal on the Jan 15 voucher">' + esc(m.decisions) + "</textarea></div>" +
      '<div data-wrap><span class="lbl">Follow-ups (one per line)</span><textarea data-mf="followups" placeholder="Who does what by when">' + esc(m.followups) + "</textarea></div>" +
      "</div></div>";
    return '<article class="mt' + (isNext ? " next" : "") + '" data-mid="' + esc(m.id) + '">' + head + body + "</article>";
  }
  function localInput(when) {
    if (!when) return "";
    if (String(when).length <= 10) return when + "T09:00";
    const d = new Date(when);
    const p = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d);
    const g = (t) => p.find((x) => x.type === t).value;
    return g("year") + "-" + g("month") + "-" + g("day") + "T" + (g("hour") === "24" ? "00" : g("hour")) + ":" + g("minute");
  }
  const fromLocalInput = (v) => (v ? v + ":00-10:00" : null);

  function newMeetingForm() {
    const active = data.clients.filter((c) => c.status !== "Former");
    return '<form class="newform" id="newMeeting">' +
      '<label class="full">Client<select name="client" required>' + active.map((c) => '<option value="' + esc(c.id) + '">' + esc(c.name) + "</option>").join("") + "</select></label>" +
      '<label>Type<select name="type">' + TYPES.map((t) => "<option>" + esc(t) + "</option>").join("") + "</select></label>" +
      '<label>When<input type="datetime-local" name="when" required></label>' +
      '<label class="full">Title (optional)<input type="text" name="title" maxlength="140" placeholder="Made from client and type if blank"></label>' +
      '<label class="full">Meet / Zoom link (optional)<input type="url" name="link" placeholder="https://"></label>' +
      '<div class="full cp-row"><button class="btn primary" type="submit">Add meeting</button><button class="btn" type="button" data-cancel>Cancel</button></div></form>';
  }

  function renderMeetings() {
    const today = todayIso();
    const ms = data.meetings.filter((m) => m.status !== "Cancelled" && m.type !== "Consulting");
    const upcoming = ms.filter((m) => !m.when || dayOf(m.when) >= today || (m.status !== "Followed up" && diffDays(today, dayOf(m.when)) <= 3)).sort((a, b) => String(a.when || "9").localeCompare(String(b.when || "9")));
    const past = ms.filter((m) => !upcoming.includes(m)).sort((a, b) => String(b.when).localeCompare(String(a.when)));
    if (open === null && upcoming[0]) open = upcoming[0].id;
    const owed = dueClients();
    main.innerHTML =
      '<section class="cp-sec"><div class="cp-spread"><h2 class="cp-h2">Coming up</h2><button class="btn" data-new="meeting">+ New meeting</button></div>' +
      (showNew === "meeting" ? newMeetingForm() : "") +
      (upcoming.length ? upcoming.map((m, i) => meetingCard(m, i === 0)).join("") : '<p class="quiet">Nothing scheduled.</p>') + "</section>" +
      (owed.length ? '<section class="cp-sec"><h2 class="cp-h2">Due for a meeting</h2>' + owed.map((o) =>
        '<div class="dl"><div class="dl-d">' + esc(o.when ? fmtDay(o.when, { month: "short", day: "numeric" }) : "Now") + '</div><div><div class="dl-what">' + esc(o.c.name) + '</div><div class="dl-who">' + esc(o.c.cadence + " · " + o.why) + '</div></div><button class="btn" data-schedule="' + esc(o.c.id) + '">Schedule ' + esc(o.type.toLowerCase()) + "</button></div>").join("") + "</section>" : "") +
      '<section class="cp-sec"><h2 class="cp-h2">Past</h2>' + (past.length ? past.map((m) => meetingCard(m, false)).join("") : '<p class="quiet">None yet.</p>') + "</section>";
  }

  // ---------- consulting ----------
  // Consulting meetings (Type "Consulting"): clients not on retainer. Each meeting's Notion page body
  // holds a JSON plan {attendees, purpose, sections:[{title, kind: talk|faq|table, items}], decisions:[{id, q, options?|kind:"text"}]};
  // the answers to the decision boxes save to the meeting's Choices property.
  const mplans = {};
  function loadMeetingPlan(m) {
    if (mplans[m.id] !== undefined) return;
    mplans[m.id] = "loading";
    fetch("/api/cpa/meeting/" + encodeURIComponent(m.id) + "/plan", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : false)).catch(() => false)
      .then((p) => { mplans[m.id] = p || false; if (tab() === "consulting") render(); });
  }
  // Client handout: the takeaways from the talking points, the limits table, what was decided and next steps.
  function printTakeaways(m) {
    const p = mplans[m.id];
    if (!p || p === "loading" || !Array.isArray(p.sections)) { alert("The talking points are still loading. Try again in a moment."); return; }
    const c = clientOf(m.client);
    const ch = m.choices || {};
    const lines = (s2) => String(s2 || "").split("\n").map((x) => x.trim()).filter(Boolean);
    const take = Array.isArray(p.takeaways) && p.takeaways.length ? p.takeaways : p.sections.filter((x) => x.kind === "talk").map((x) => (x.items || [])[0]).filter(Boolean);
    const table = p.sections.find((x) => x.kind === "table");
    const decided = (p.decisions || []).map((d) => { const a = ch[d.id] || {}; const v = [a.pick, a.note].filter(Boolean).join(" · "); return v ? "<li><b>" + esc(d.q) + ":</b> " + esc(v) + "</li>" : ""; }).join("");
    const other = lines(m.decisions).filter((x) => !/:\s*$/.test(x));
    const fu = lines(m.followups);
    const html =
      '<header><p class="kick">Meeting takeaways</p><h1>' + esc(m.title) + "</h1>" +
      '<p class="meta">' + esc([c && c.owner, fmtWhen(m.when)].filter(Boolean).join(" · ")) + "</p>" +
      (p.attendees ? '<p class="meta">With ' + esc(p.attendees.join(", ")) + "</p>" : "") + "</header>" +
      (p.purpose ? '<p class="pre">' + esc(p.purpose) + "</p>" : "") +
      "<h2>Key takeaways</h2><ol>" + take.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ol>" +
      (decided || other.length ? "<h2>What we decided</h2><ul>" + decided + other.map((x) => "<li>" + esc(x.replace(/^[-•]\s*/, "")) + "</li>").join("") + "</ul>" : "") +
      (fu.length ? "<h2>Next steps</h2><ul>" + fu.map((x) => "<li>" + esc(x.replace(/^[-•]\s*/, "")) + "</li>").join("") + "</ul>" : "") +
      (table ? "<h2>" + esc(table.title) + '</h2><table class="lim">' + table.items.map((r) => "<tr><th>" + esc(r[0]) + "</th><td>" + esc(r[1]) + "</td></tr>").join("") + "</table>" : "") +
      "<footer>Prepared by Eric Barayuga, CPA · for discussion, not legal advice · trust documents should be prepared by an attorney</footer>";
    let sheet = document.getElementById("print");
    if (!sheet) { sheet = document.createElement("article"); sheet.id = "print"; document.body.appendChild(sheet); }
    sheet.innerHTML = html;
    const title = document.title;
    document.title = (m.title + " - takeaways " + dayOf(m.when)).replace(/[\/\\:*?"<>|]+/g, "-");
    document.body.classList.add("printing");
    const done = () => { document.body.classList.remove("printing"); document.title = title; window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    setTimeout(() => { window.print(); setTimeout(() => { if (!window.matchMedia("print").matches) done(); }, 1500); }, 50);
  }
  function choicesPrint(m) {
    const p = mplans[m.id]; const ch = m.choices || {};
    if (!p || !Array.isArray(p.decisions)) return "";
    const rows = p.decisions.map((d) => { const a = ch[d.id] || {}; const v = [a.pick, a.note].filter(Boolean).join(" · "); return "<li><b>" + esc(d.q) + ":</b> " + (v ? esc(v) : "<span style=\"color:#999\">—</span>") + "</li>"; }).join("");
    return "<h2>Decisions made</h2><ul>" + rows + "</ul>";
  }
  function sectionHtml(sec, i) {
    const items = Array.isArray(sec.items) ? sec.items : [];
    let body = "";
    if (sec.kind === "faq") body = items.map((x) => '<details class="cs-faq"><summary>' + esc(x[0]) + "</summary><p>" + esc(x[1]) + "</p></details>").join("");
    else if (sec.kind === "table") body = '<table class="cs-table"><tbody>' + items.map((x) => "<tr><th>" + esc(x[0]) + "</th><td>" + esc(x[1]) + "</td></tr>").join("") + "</tbody></table>";
    else body = '<ul class="cs-talk">' + items.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>";
    return '<details class="rm-card cs-sec"' + (i < 2 ? " open" : "") + '><summary class="cs-h">' + esc(sec.title) + "</summary>" + body + "</details>";
  }
  function decisionBoxes(m, p) {
    const ch = m.choices || {};
    const done = p.decisions.filter((d) => { const a = ch[d.id]; return a && (a.pick || a.note); }).length;
    return '<div class="rm-card cs-dec"><span class="lbl" style="margin-top:0">Decisions · ' + done + " of " + p.decisions.length + " filled</span>" +
      p.decisions.map((d) => {
        const a = ch[d.id] || {};
        const opts = Array.isArray(d.options) ? d.options : [];
        return '<div class="cs-box' + (a.pick || a.note ? " filled" : "") + '" data-dec="' + esc(d.id) + '"><p class="cs-q">' + esc(d.q) + "</p>" +
          (opts.length ? '<div class="cs-opts" role="group">' + opts.map((o) => '<button type="button" data-pick="' + esc(o) + '" aria-pressed="' + (a.pick === o) + '">' + esc(o) + "</button>").join("") + "</div>" : "") +
          '<input type="text" data-decnote maxlength="2000" placeholder="' + (opts.length ? "Note (optional)" : "Answer") + '" value="' + esc(a.note || "") + '"></div>';
      }).join("") + "</div>";
  }
  function consultCard(m, isNext) {
    const c = clientOf(m.client);
    const d = dayOf(m.when);
    if (open !== m.id) {
      return '<article class="mt' + (isNext ? " next" : "") + (m.status === "Followed up" ? " done" : "") + '"><button class="mt-head" data-open="' + esc(m.id) + '" aria-expanded="false">' +
        '<div class="mt-date">' + (d ? "<span>" + esc(fmtDay(d, { month: "short" })) + "</span><b>" + esc(fmtDay(d, { day: "numeric" })) + "</b>" : "<b>—</b>") + "</div>" +
        '<div><p class="mt-title">' + esc(m.title) + '</p><div class="mt-sub">' + esc([c ? c.owner || c.name : "", fmtWhen(m.when), m.status].filter(Boolean).join(" · ")) + "</div></div>" +
        '<span class="chip t-Consulting">Consulting</span></button></article>';
    }
    loadMeetingPlan(m);
    const p = mplans[m.id];
    const ag = agendaOf(m);
    const planOk = p && p !== "loading" && Array.isArray(p.sections);
    return '<article class="mt cs-open" data-mid="' + esc(m.id) + '">' +
      '<div class="rm-head"><div><p class="rm-kick">' + esc(fmtWhen(m.when)) + (c ? " · " + esc(c.owner || c.name) : "") + '</p><h2 class="rm-name">' + esc(m.title) + "</h2>" +
        (planOk && p.attendees ? '<p class="mt-sub">With ' + esc(p.attendees.join(", ")) + "</p>" : "") + "</div>" +
        '<button class="btn" data-open="' + esc(m.id) + '">Close</button></div>' +
      (planOk && p.purpose ? '<p class="cs-purpose">' + esc(p.purpose) + "</p>" : "") +
      '<div class="steps" role="group" aria-label="Status">' + STEPS.map((s2) => '<button type="button" data-status="' + esc(s2) + '" aria-pressed="' + (m.status === s2) + '">' + esc(s2) + "</button>").join("") + "</div>" +
      '<div class="actions">' + (m.link ? '<a class="btn primary" href="' + esc(m.link) + '" target="_blank" rel="noopener">' + linkLabel(m.link) + '</a>' : "") +
        '<button type="button" class="btn" data-agendapdf>⬇ Agenda PDF</button>' +
        '<button type="button" class="btn primary" data-takeaways>⬇ Download takeaways PDF</button>' +
        '<button type="button" class="btn" data-print>⬇ Meeting notes PDF</button>' +
        '<a class="btn" href="' + esc(claude(voicePrompt(m, c))) + '" target="_blank" rel="noopener">🎙 Retrieve Voice Notes</a>' +
        (m.url ? '<a class="btn" href="' + esc(m.url) + '" target="_blank" rel="noopener">Notion</a>' : "") + "</div>" +
      '<div class="rm-grid"><div>' +
        (p === "loading" ? '<p class="quiet">Loading the talking points…</p>' : planOk ? p.sections.map(sectionHtml).join("") : '<div class="rm-card"><span class="lbl" style="margin-top:0">Notes to present</span><p class="pre">' + esc(m.notes || "Nothing prepped yet.") + "</p></div>") +
      "</div><div>" +
        '<div class="rm-card"><span class="lbl" style="margin-top:0">Agenda</span><ul class="agenda rm-agenda">' + ag.map((x, i) => '<li class="' + (x.done ? "done" : "") + '"><input type="checkbox" data-ag="' + i + '"' + (x.done ? " checked" : "") + ' aria-label="Covered"><span>' + esc(x.t) + '</span><button class="x" data-agdel="' + i + '" aria-label="Remove">×</button></li>').join("") + "</ul>" +
        '<div class="addline"><input type="text" placeholder="Add an agenda item" data-agnew maxlength="160"><button class="btn" data-agadd>Add</button></div></div>' +
        (planOk && Array.isArray(p.decisions) && p.decisions.length ? decisionBoxes(m, p) : "") +
        '<div class="rm-card"><div data-wrap><span class="lbl" style="margin-top:0">Other decisions</span><textarea data-mf="decisions">' + esc(m.decisions) + "</textarea></div>" +
        '<div data-wrap><span class="lbl">Notes from the meeting</span><textarea data-mf="notes" class="rm-notes">' + esc(m.notes) + "</textarea></div>" +
        '<div data-wrap><span class="lbl">Follow-ups (one per line)</span><textarea data-mf="followups" placeholder="Who does what by when">' + esc(m.followups) + "</textarea></div></div>" +
      "</div></div></article>";
  }
  function newConsultForm() {
    return '<form class="newform" id="newConsult">' +
      '<label class="full">Client<select name="client" required>' + data.clients.filter((c) => c.status !== "Former").map((c) => '<option value="' + esc(c.id) + '">' + esc(c.name) + "</option>").join("") + "</select></label>" +
      '<label>When<input type="datetime-local" name="when" required></label>' +
      '<label class="full">Title<input type="text" name="title" maxlength="140" required placeholder="e.g. Family trust and property tax"></label>' +
      '<div class="full cp-row"><button class="btn primary" type="submit">Add consulting meeting</button><button class="btn" type="button" data-cancel>Cancel</button></div></form>';
  }
  function renderConsulting() {
    const today = todayIso();
    const ms = data.meetings.filter((m) => m.type === "Consulting" && m.status !== "Cancelled");
    const upcoming = ms.filter((m) => !m.when || dayOf(m.when) >= today || (m.status !== "Followed up" && diffDays(today, dayOf(m.when)) <= 3)).sort((a, b) => String(a.when || "9").localeCompare(String(b.when || "9")));
    const past = ms.filter((m) => !upcoming.includes(m)).sort((a, b) => String(b.when).localeCompare(String(a.when)));
    if ((open === null || !ms.some((m) => m.id === open)) && open !== "" && upcoming[0]) open = upcoming[0].id;
    main.innerHTML =
      '<section class="cp-sec"><div class="cp-spread"><h2 class="cp-h2">Consulting</h2><button class="btn" data-new="consult">+ New consulting meeting</button></div>' +
      '<p class="mt-sub" style="margin:-4px 0 12px">Meetings with clients who aren\'t on retainer: what to present, and what they decided.</p>' +
      (showNew === "consult" ? newConsultForm() : "") +
      (upcoming.length ? upcoming.map((m, i) => consultCard(m, i === 0)).join("") : '<p class="quiet">Nothing scheduled.</p>') + "</section>" +
      (past.length ? '<section class="cp-sec"><h2 class="cp-h2">Past</h2>' + past.map((m) => consultCard(m, false)).join("") + "</section>" : "");
  }
  async function saveChoice(m, id, patch) {
    const ch = { ...(m.choices || {}) }; ch[id] = { ...(ch[id] || { pick: "", note: "" }), ...patch }; m.choices = ch;
    replace("meetings", await api("PATCH", "/api/cpa/meeting/" + m.id, { choices: ch }));
  }

  // next meeting owed per client cadence
  const CAD_DAYS = { Monthly: 30, Quarterly: 91, Annual: 365 };
  function nextType(c, day) { const m = Number(day.slice(5, 7)); if (c.cadence === "Monthly") return m === 12 || m === 1 ? "Year-end" : "Monthly"; if (c.cadence === "Quarterly") return m >= 11 || m === 1 ? "Year-end" : "Quarterly"; return "Annual"; }
  function dueClients() {
    const today = todayIso();
    return data.clients.filter((c) => c.status === "Active" && CAD_DAYS[c.cadence]).map((c) => {
      const mine = data.meetings.filter((m) => m.client === c.id && m.status !== "Cancelled" && m.when);
      if (mine.some((m) => dayOf(m.when) >= today)) return null;
      const last = mine.map((m) => dayOf(m.when)).sort().pop();
      const when = last ? addDays(last, CAD_DAYS[c.cadence]) : today;
      if (diffDays(when, today) > 21) return null;
      return { c, when: when < today ? today : when, type: nextType(c, when < today ? today : when), why: last ? "last met " + fmtDay(last, { month: "short", day: "numeric" }) : "no meetings yet" };
    }).filter(Boolean);
  }

  // ---------- clients ----------
  function safeHarbor(c) {
    if (c.priorTax == null) return '<p class="quiet">Add prior-year tax to see the safe harbor.</p>';
    const paid = (c.fedPaid || 0) + (c.statePaid || 0) + (c.withholding || 0);
    const pct = c.priorTax > 0 ? Math.min(100, (paid / c.priorTax) * 100) : 100;
    const gap = Math.max(0, c.priorTax - paid);
    return '<div class="meter' + (gap > 0 ? " short" : "") + '"><i style="width:' + pct.toFixed(0) + '%"></i></div>' +
      '<p class="mt-sub" style="margin:0">' + (gap > 0 ? money(gap) + " short of 100% of last year's tax (110% if last year's AGI was over $150K)." : "Safe harbor met: no underpayment penalty, any balance is due in April.") + "</p>";
  }
  function numField(c, k, label) { return '<label class="field">' + esc(label) + '<input type="number" step="1" data-cf="' + k + '" value="' + (c[k] == null ? "" : Math.round(c[k])) + '"></label>'; }
  function clientCard(c) {
    const mine = data.meetings.filter((m) => m.client === c.id && m.when).sort((a, b) => String(a.when).localeCompare(String(b.when)));
    const today = todayIso();
    const next = mine.find((m) => dayOf(m.when) >= today);
    const last = mine.filter((m) => dayOf(m.when) < today).pop();
    return '<article class="cl" id="' + esc(c.id) + '" data-cid="' + esc(c.id) + '">' +
      '<div class="cp-spread"><h3>' + esc(c.name) + '</h3><div class="cp-row">' + (c.qbo ? '<a class="btn" href="' + esc(c.qbo) + '" target="_blank" rel="noopener">QuickBooks</a>' : "") + (c.url ? '<a class="btn" href="' + esc(c.url) + '" target="_blank" rel="noopener">Notion</a>' : "") + "</div></div>" +
      '<p class="cl-meta">' + esc([c.owner, c.entity, c.cadence && c.cadence + " meetings"].filter(Boolean).join(" · ")) +
        (next ? " · next " + esc(fmtWhen(next.when)) : "") + (last ? " · last " + esc(fmtDay(dayOf(last.when), { month: "short", day: "numeric" })) : "") + "</p>" +
      '<div class="svc">' + SERVICES.map((s) => '<label><input type="checkbox" data-svc="' + esc(s) + '"' + (c.services.includes(s) ? " checked" : "") + ">" + esc(s) + "</label>").join("") + "</div>" +
      '<div class="cl-grid"><div>' +
        '<span class="lbl">Figures' + (c.through ? " · through " + esc(fmtDay(c.through, { month: "short", day: "numeric", year: "numeric" })) : "") + "</span>" +
        numField(c, "ytdRevenue", "YTD revenue") + numField(c, "ytdNet", "YTD net") + numField(c, "projectedNet", "Projected full-year net") +
        '<label class="field">Through<input type="date" data-cf="through" value="' + esc(c.through || "") + '"></label>' +
        '<span class="lbl">Estimates</span>' +
        numField(c, "priorTax", "Prior-year total tax") + numField(c, "fedPaid", "Federal estimates paid") + numField(c, "statePaid", "Hawaii estimates paid") + numField(c, "withholding", "Withholding") +
        safeHarbor(c) +
      '</div><div>' +
        '<label class="field">Short name (tile and link)<input type="text" data-cf="short" maxlength="24" value="' + esc(c.short || "") + '" placeholder="' + esc(codeOf(c)) + '"></label>' +
        '<div data-wrap><span class="lbl">Estimate call</span><textarea data-cf="estimateCall" placeholder="What to pay on the next voucher, and why">' + esc(c.estimateCall) + "</textarea></div>" +
        '<div data-wrap><span class="lbl">Needs attention (one per line)</span><textarea data-cf="watch" style="min-height:110px">' + esc(c.watch) + "</textarea></div>" +
        '<div data-wrap><span class="lbl">Notes</span><textarea data-cf="notes">' + esc(c.notes) + "</textarea></div>" +
        '<div class="cp-row" style="margin-top:8px"><select data-cf="cadence" style="width:auto">' + CADENCES.map((x) => "<option" + (x === c.cadence ? " selected" : "") + ">" + esc(x) + "</option>").join("") + "</select>" +
        '<select data-cf="entity" style="width:auto">' + ENTITIES.map((x) => "<option" + (x === c.entity ? " selected" : "") + ">" + esc(x) + "</option>").join("") + "</select>" +
        '<button class="btn" data-schedule="' + esc(c.id) + '">Schedule next meeting</button></div>' +
      "</div></div></article>";
  }
  function newClientForm() {
    return '<form class="newform" id="newClient">' +
      '<label>Business or client name<input type="text" name="name" required maxlength="140"></label>' +
      '<label>Owner<input type="text" name="owner" maxlength="140"></label>' +
      '<label>Short name (tile and link, e.g. JN)<input type="text" name="short" maxlength="24" pattern="[A-Za-z0-9 .&\'-]+"></label>' +
      '<label>Entity<select name="entity">' + ENTITIES.map((x) => "<option>" + esc(x) + "</option>").join("") + "</select></label>" +
      '<label>Cadence<select name="cadence">' + CADENCES.map((x) => "<option" + (x === "Quarterly" ? " selected" : "") + ">" + esc(x) + "</option>").join("") + "</select></label>" +
      '<div class="full cp-row"><button class="btn primary" type="submit">Add client</button><button class="btn" type="button" data-cancel>Cancel</button></div></form>';
  }
  // ---------- client room ----------
  // One client at a time, made to sit open on the screen during a meeting: the pills switch clients
  // (← → keys too), the meeting panel takes notes straight into the CPA Meetings row, Screen share hides
  // what the client shouldn't see.
  const WORKSHEETS = { "4228f469b67481e5ad82d75da19d3ac7": "/vibrations" }; // client row id → its own worksheet page
  // Client row id → year-end tax calculator (/cpa/calc/<short>). Shown as 🧮 on the tile and a button on the page.
  const CALCS = { "4338f469b674814cb4a4dcfd68add502": true };
  const calcOf = (c) => (CALCS[String(c.id).replace(/-/g, "")] ? "/cpa/calc/" + encodeURIComponent(slugOf(c)) : "");
  const plans = {}; // client id → plan JSON | false (none) | "loading"
  let cur = null;
  let shareMode = (() => { try { return localStorage.getItem("oggi_cpa_share") === "1"; } catch { return false; } })();
  const remember = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  document.body.classList.toggle("share", shareMode);

  function roomList() {
    const today = todayIso();
    const nextOf = (c) => { const n = data.meetings.filter((m) => m.client === c.id && m.when && m.status !== "Cancelled" && dayOf(m.when) >= today).map((m) => dayOf(m.when)).sort()[0]; return n || "9999"; };
    const active = data.clients.filter((c) => c.status === "Active" || c.status === "Paused").sort((a, b) => nextOf(a).localeCompare(nextOf(b)) || a.name.localeCompare(b.name));
    const props = data.clients.filter((c) => c.status === "Prospect").sort((a, b) => a.name.localeCompare(b.name));
    return { active, props, all: active.concat(props) };
  }
  // Each client has a short code (Notion "Short name": Ekahi, VB, JN…) that is its link: /cpa/clients/vb.
  const slugOf = (c) => String(c.short || String(c.name).replace(/^(dr\.?|the)\s+/i, "").split(/[\s(]/)[0] || c.id).toLowerCase().replace(/[^a-z0-9-]+/g, "");
  const codeOf = (c) => c.short || shortName(c.name).replace(/^(Dr\.?|The)\s+/i, "").split(/[\s(]/)[0];
  const clientPath = (c) => "/cpa/clients/" + encodeURIComponent(slugOf(c));
  function slugFromPath() { const m = location.pathname.match(/\/clients\/([^/]+)\/?$/); return m ? decodeURIComponent(m[1]).toLowerCase() : ""; }
  function pickCur(all) {
    const h = decodeURIComponent(location.hash.slice(1));
    const byHash = h && all.find((c) => c.id === h);
    if (byHash) { history.replaceState(null, "", clientPath(byHash)); return byHash.id; } // old #id links
    const slug = slugFromPath();
    const hit = slug && (all.find((c) => slugOf(c) === slug) || all.find((c) => c.id === slug));
    return hit ? hit.id : null;
  }
  function goClient(id) {
    const c = clientOf(id); if (!c) return;
    cur = id; showNew = null;
    history.pushState(null, "", clientPath(c));
    render(); window.scrollTo(0, 0);
  }
  const shortName = (n) => String(n).replace(/\s+(LLC|L\.L\.C\.|Inc\.?|Corp\.?|Co\.?)$/i, "");
  // The meeting worth having open: today's or a recent one not yet filed, else the next one.
  function roomMeeting(c) {
    const today = todayIso();
    const mine = data.meetings.filter((m) => m.client === c.id && m.status !== "Cancelled");
    const live = mine.filter((m) => m.when && m.status !== "Followed up" && diffDays(today, dayOf(m.when)) >= 0 && diffDays(today, dayOf(m.when)) <= 3).sort((a, b) => String(b.when).localeCompare(String(a.when)))[0];
    if (live) return { m: live, next: false };
    const next = mine.filter((m) => !m.when || dayOf(m.when) > today).sort((a, b) => String(a.when || "9").localeCompare(String(b.when || "9")))[0];
    return next ? { m: next, next: true } : { m: null, next: false };
  }
  function roomMeetingPanel(c) {
    const { m, next } = roomMeeting(c);
    const startBtn = (primary) => '<button type="button" class="btn' + (primary ? " clay" : "") + '" data-startnow="' + esc(c.id) + '">' + (primary ? "Start a meeting now" : "+ New meeting now") + "</button>";
    if (!m) return '<div class="rm-card rm-empty"><span class="lbl">Meeting</span><p class="rm-big">No meeting on the books.</p><p class="mt-sub">Start one and take notes here; it saves to CPA Meetings in Notion.</p><div class="actions">' + startBtn(true) + '<button type="button" class="btn" data-schedule="' + esc(c.id) + '">Schedule the next ' + esc(c.cadence ? c.cadence.toLowerCase() : "") + " one</button></div></div>";
    const ag = agendaOf(m);
    const doneCount = ag.filter((x) => x.done).length;
    const pct = ag.length ? Math.round((100 * doneCount) / ag.length) : 0;
    return '<div class="rm-card rm-meet" data-mid="' + esc(m.id) + '">' +
      '<div class="cp-spread"><span class="lbl" style="margin-top:0">' + (next ? "Next meeting" : "This meeting") + '</span><span class="chip t-' + esc(m.type) + '">' + esc(m.type) + "</span></div>" +
      '<p class="rm-big">' + esc(m.title) + '</p><p class="mt-sub" style="margin:0 0 10px">' + esc(fmtWhen(m.when)) + "</p>" +
      '<div class="steps" role="group" aria-label="Status">' + STEPS.map((s) => '<button type="button" data-status="' + esc(s) + '" aria-pressed="' + (m.status === s) + '">' + esc(s) + "</button>").join("") + "</div>" +
      '<div class="actions">' +
        (m.link ? '<a class="btn primary" href="' + esc(m.link) + '" target="_blank" rel="noopener">' + linkLabel(m.link) + '</a>' : "") +
        '<button type="button" class="btn" data-agendapdf>⬇ Agenda PDF</button>' +
        '<button type="button" class="btn" data-print>⎙ Print to PDF</button>' +
        '<a class="btn priv" href="' + esc(claude(prepPrompt(m, c))) + '" target="_blank" rel="noopener">Prep with Claude</a>' +
        '<a class="btn priv" href="' + esc(claude(voicePrompt(m, c))) + '" target="_blank" rel="noopener">🎙 Voice notes</a>' +
        '<a class="btn priv" href="' + esc(claude(filePrompt(m, c))) + '" target="_blank" rel="noopener">File with Claude</a>' +
        (next ? startBtn(false) : "") +
      "</div>" +
      '<span class="lbl">Agenda · ' + doneCount + " of " + ag.length + " covered</span>" +
      '<div class="meter rm-prog"><i style="width:' + pct + '%"></i></div>' +
      '<ul class="agenda rm-agenda">' + ag.map((x, i) => '<li class="' + (x.done ? "done" : "") + '"><input type="checkbox" data-ag="' + i + '"' + (x.done ? " checked" : "") + ' aria-label="Covered"><span>' + esc(x.t) + '</span><button class="x" data-agdel="' + i + '" aria-label="Remove">×</button></li>').join("") + "</ul>" +
      '<div class="addline"><input type="text" placeholder="Add an agenda item" data-agnew maxlength="160"><button class="btn" data-agadd>Add</button></div>' +
      '<div data-wrap><span class="lbl">Notes</span><textarea class="rm-notes" data-mf="notes" placeholder="What came up">' + esc(m.notes) + "</textarea></div>" +
      '<div data-wrap><span class="lbl">Decisions</span><textarea data-mf="decisions" placeholder="e.g. Pay $2,000 federal on the Jan 15 voucher">' + esc(m.decisions) + "</textarea></div>" +
      '<div data-wrap><span class="lbl">Follow-ups (one per line)</span><textarea data-mf="followups" placeholder="Who does what by when">' + esc(m.followups) + "</textarea></div>" +
      '<div class="cp-row" style="margin-top:10px"><label class="mt-sub" for="rm-type">Type</label><select id="rm-type" data-mtype style="width:auto">' + TYPES.map((t) => "<option" + (t === m.type ? " selected" : "") + ">" + esc(t) + "</option>").join("") + "</select>" +
      '<label class="mt-sub" for="rm-when">When</label><input id="rm-when" type="datetime-local" data-mwhen style="width:auto" value="' + esc(localInput(m.when)) + '"></div>' +
      "</div>";
  }
  function roomNumbers(c) {
    const watch = (c.watch || "").split("\n").map((s) => s.trim()).filter(Boolean);
    const margin = c.ytdRevenue ? Math.round((100 * (c.ytdNet || 0)) / c.ytdRevenue) : null;
    const fig = (v, label) => '<div class="fig"><b>' + v + "</b><span>" + esc(label) + "</span></div>";
    const hasFigs = c.ytdRevenue != null || c.ytdNet != null || c.projectedNet != null;
    return '<div class="rm-card">' +
      '<span class="lbl" style="margin-top:0">The numbers' + (c.through ? " · through " + esc(fmtDay(c.through, { month: "short", day: "numeric", year: "numeric" })) : "") + "</span>" +
      (hasFigs ? '<div class="figs rm-figs">' + fig(money(c.ytdRevenue), "YTD revenue") + fig(money(c.ytdNet), "YTD net") + (margin != null ? fig(margin + "%", "Net margin") : "") + fig(money(c.projectedNet), "Projected full-year net") + "</div>" : '<p class="quiet">No figures yet. Add them under Edit details, or Prep with Claude from a P&L.</p>') +
      (c.priorTax != null || c.fedPaid != null || c.statePaid != null ? '<span class="lbl">Estimates vs safe harbor</span>' + safeHarbor(c) : "") +
      (c.estimateCall ? '<span class="lbl">Estimate call</span><p class="estcall">' + esc(c.estimateCall) + "</p>" : "") +
      "</div>" +
      (watch.length ? '<div class="rm-card priv"><span class="lbl" style="margin-top:0">Needs attention · just for you</span><ul class="watch">' + watch.map((w) => "<li>" + esc(w) + "</li>").join("") + "</ul></div>" : "");
  }
  // Licenses tracker: plan JSON may carry "licenses": [{ area, summary, numbers:[{label,value,status,expires}],
  // requirements:[text], ce:[{label, done, need, unit, note}], dates:[{date:"YYYY-MM-DD", title, flags:["done"]}], links:[{label,url}] }].
  // One card per area (CPA, Life insurance, Securities), each with its numbers, rules, CE progress and dated deadlines.
  function licensesHtml(p) {
    const L = p && Array.isArray(p.licenses) ? p.licenses : [];
    if (!L.length) return "";
    const today = todayIso();
    const card = (a) => {
      const nums = (a.numbers || []).map((n) => '<li><span class="lc-k">' + esc(n.label) + '</span><span><b>' + esc(n.value || "—") + "</b>" +
        (n.status ? ' <span class="lc-st' + (/good standing|active|current|satisfied|complete|done/i.test(n.status) ? " ok" : /expired|lapsed|required|past due/i.test(n.status) ? " bad" : "") + '">' + esc(n.status) + "</span>" : "") +
        (n.expires ? '<span class="mt-sub"> · expires ' + esc(/^\d{4}-\d{2}-\d{2}$/.test(n.expires) ? fmtDay(n.expires, { month: "short", day: "numeric", year: "numeric" }) : n.expires) + "</span>" : "") + "</span></li>").join("");
      const ce = (a.ce || []).map((x) => {
        const has = typeof x.done === "number" && typeof x.need === "number";
        const pct = has && x.need ? Math.min(100, Math.round((100 * x.done) / x.need)) : null;
        return '<li><div class="cp-spread"><span>' + esc(x.label) + "</span>" + (has ? '<b class="' + (x.done >= x.need ? "lc-ok" : "") + '">' + esc(x.done) + " / " + esc(x.need) + (x.unit ? " " + esc(x.unit) : "") + "</b>" : x.status ? '<b class="' + (/done|complete|satisfied/i.test(x.status) ? "lc-ok" : "") + '">' + esc(x.status) + "</b>" : "") + "</div>" +
          (pct != null ? '<div class="meter rm-prog"><i style="width:' + pct + '%"></i></div>' : "") + (x.note ? '<p class="mt-sub" style="margin:2px 0 0">' + esc(x.note) + "</p>" : "") + "</li>";
      }).join("");
      const dates = (a.dates || []).slice().sort((x, y) => String(x.date).localeCompare(String(y.date))).map((d) => {
        const done = (d.flags || []).includes("done");
        const iso = /^\d{4}-\d{2}-\d{2}$/.test(d.date || "");
        const late = iso && !done && d.date < today;
        const soon = iso && !done && !late && diffDays(d.date, today) <= 30;
        return '<li class="' + (done ? "lc-done" : late ? "lc-late" : soon ? "lc-soon" : "") + '"><span class="rm-pd">' + esc(iso ? fmtDay(d.date, { month: "short", day: "numeric", year: "numeric" }) : d.date || "") + "</span><span>" + (done ? "✓ " : "") + esc(d.title) +
          (late ? ' <span class="lc-st bad">past due</span>' : soon ? ' <span class="lc-st">in ' + diffDays(d.date, today) + " days</span>" : "") + "</span></li>";
      }).join("");
      const links = (a.links || []).filter((l) => l && /^https:\/\//.test(l.url || "")).map((l) => '<a href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.label || l.url) + "</a>").join(" · ");
      return '<div class="rm-card lc"><span class="lbl" style="margin-top:0">' + esc(a.area) + "</span>" + (a.summary ? '<p class="mt-sub" style="margin:0 0 6px">' + esc(a.summary) + "</p>" : "") +
        (nums ? '<ul class="lc-nums">' + nums + "</ul>" : "") +
        ((a.requirements || []).length ? '<span class="lbl">Requirements</span><ul class="lc-req">' + a.requirements.map((r) => "<li>" + esc(r) + "</li>").join("") + "</ul>" : "") +
        (ce ? '<span class="lbl">Continuing education</span><ul class="lc-ce">' + ce + "</ul>" : "") +
        (dates ? '<span class="lbl">Key dates</span><ul class="rm-plan lc-dates">' + dates + "</ul>" : "") +
        (links ? '<p class="mt-sub" style="margin:8px 0 0">' + links + "</p>" : "") + "</div>";
    };
    return '<h3 class="cp-h2" style="font-size:18px;margin:4px 0 10px">Licenses &amp; CE</h3>' + L.map(card).join("");
  }
  function planHtml(c) {
    const p = plans[c.id];
    const ws = WORKSHEETS[String(c.id).replace(/-/g, "")];
    if (p === "loading") return '<div class="rm-card"><span class="lbl" style="margin-top:0">Plan</span><p class="quiet">Looking for a plan on the Notion page…</p></div>';
    const lic = licensesHtml(p);
    if (lic) return lic + planBody(c, p, ws);
    return planBody(c, p, ws);
  }
  function planBody(c, p, ws) {
    const links = p && Array.isArray(p.links) ? p.links.filter((l) => l && /^https:\/\//.test(l.url || "")) : [];
    const linksHtml = links.length ? '<div class="rm-card"><span class="lbl" style="margin-top:0">Links</span><ul class="rm-sites">' +
      links.map((l) => '<li><a href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.label || l.url) + "</a>" + (l.note ? '<span class="mt-sub"> · ' + esc(l.note) + "</span>" : "") + "</li>").join("") + "</ul></div>" : "";
    if (p && !Array.isArray(p.items) && links.length) return linksHtml;
    if (!p || !Array.isArray(p.items)) return ws ? '<div class="rm-card"><span class="lbl" style="margin-top:0">Worksheet</span><p><a class="btn" href="' + esc(ws) + '">Open the full worksheet</a></p></div>' : "";
    const isDone = (x) => (x.flags || []).includes("done");
    const done = p.items.filter(isDone).length;
    const open = p.items.filter((x) => !isDone(x)).slice(0, 5);
    return '<div class="rm-card"><div class="cp-spread"><span class="lbl" style="margin-top:0">Plan · ' + done + " of " + p.items.length + " done</span>" + (ws ? '<a class="textlink" href="' + esc(ws) + '">Full worksheet →</a>' : "") + "</div>" +
      '<div class="meter rm-prog"><i style="width:' + (p.items.length ? Math.round((100 * done) / p.items.length) : 0) + '%"></i></div>' +
      '<ul class="rm-plan">' + open.map((x) => '<li><span class="rm-pd">' + esc(x.date || "") + "</span><span>" + esc(x.title) + "</span></li>").join("") + "</ul>" +
      (p.items.length - done > open.length ? '<p class="mt-sub" style="margin:6px 0 0">and ' + (p.items.length - done - open.length) + " more</p>" : "") + "</div>" + linksHtml;
  }
  function loadPlan(c) {
    if (plans[c.id] !== undefined) return;
    plans[c.id] = "loading";
    fetch("/api/cpa/client/" + encodeURIComponent(c.id) + "/plan", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : false)).catch(() => false)
      .then((p) => { plans[c.id] = p || false; const el = document.getElementById("rmPlan"); if (el && cur === c.id) el.innerHTML = planHtml(c); });
  }
  function roomHistory(c) {
    const today = todayIso();
    const { m: shown } = roomMeeting(c);
    const past = data.meetings.filter((m) => m.client === c.id && m.status !== "Cancelled" && m !== shown && m.when && dayOf(m.when) <= today).sort((a, b) => String(b.when).localeCompare(String(a.when)));
    if (!past.length) return "";
    const pre = (label, s) => (String(s || "").trim() ? '<span class="lbl">' + esc(label) + '</span><p class="estcall">' + esc(String(s).trim()) + "</p>" : "");
    return '<section class="cp-sec rm-hist"><h3 class="cp-h2" style="font-size:18px">Past meetings</h3>' + past.map((m) =>
      '<details class="rm-past"><summary><b>' + esc(fmtDay(dayOf(m.when), { month: "short", day: "numeric", year: "numeric" })) + "</b> " + esc(m.title) + ' <span class="mt-sub">· ' + esc(m.status) + "</span></summary>" +
      pre("Decisions", m.decisions) + pre("Follow-ups", m.followups) + '<div class="priv">' + pre("Notes", m.notes) + "</div>" +
      '<p style="margin:8px 0 0"><button type="button" class="textlink" data-openmt="' + esc(m.id) + '">Open in Meetings</button></p></details>').join("") + "</section>";
  }
  function clientTile(c) {
    const today = todayIso();
    const mine = data.meetings.filter((m) => m.client === c.id && m.when && m.status !== "Cancelled");
    const next = mine.filter((m) => dayOf(m.when) >= today).sort((x, y) => String(x.when).localeCompare(String(y.when)))[0];
    const last = mine.filter((m) => dayOf(m.when) < today).sort((x, y) => String(y.when).localeCompare(String(x.when)))[0];
    const isToday = next && dayOf(next.when) === today;
    const open = (c.watch || "").split("\n").filter((x) => x.trim()).length;
    return '<a class="ct' + (c.status === "Prospect" ? " prospect" : "") + (isToday ? " today" : "") + '" href="' + esc(clientPath(c)) + '" data-room="' + esc(c.id) + '">' +
      '<span class="ct-code">' + esc(codeOf(c)) + (calcOf(c) ? ' <span class="ct-calc" title="Has a tax calculator" aria-label="Has a tax calculator">🧮</span>' : "") + "</span>" +
      '<span class="ct-name">' + esc(c.name) + "</span>" +
      '<span class="ct-meta">' + esc([c.entity, c.cadence].filter(Boolean).join(" · ")) + "</span>" +
      '<span class="ct-when">' + (isToday ? "<b>Today " + esc(fmtWhen(next.when).split(" · ")[1] || "") + "</b>" : next ? "Next " + esc(fmtDay(dayOf(next.when), { month: "short", day: "numeric" })) : last ? "Last met " + esc(fmtDay(dayOf(last.when), { month: "short", day: "numeric" })) : "No meetings yet") +
        (open ? '<span class="ct-flag priv">' + open + " to watch</span>" : "") + "</span>" +
      "</a>";
  }
  function renderClients() {
    const { active, props, all } = roomList();
    cur = pickCur(all);
    const c = clientOf(cur);
    const share = '<label class="rm-toggle"><input type="checkbox" data-share' + (shareMode ? " checked" : "") + "> Screen share</label>";
    if (!c) {
      const missing = slugFromPath();
      main.innerHTML = (missing ? '<p class="err">No client with the short name “' + esc(missing) + '”. Set it in Notion (CPA Clients → Short name).</p>' : "") +
        '<div class="cp-spread rm-tools"><h2 class="cp-h2" style="margin:0">Clients</h2><div class="cp-row">' + share + '<button class="btn" data-new="client">+ Add client</button></div></div>' +
        (showNew === "client" ? newClientForm() : "") +
        (active.length ? '<div class="ct-grid">' + active.map(clientTile).join("") + "</div>" : '<p class="quiet">No clients yet. Add the first one.</p>') +
        (props.length ? '<h3 class="ct-h">Proposals</h3><div class="ct-grid">' + props.map(clientTile).join("") + "</div>" : "");
      return;
    }
    const i = all.findIndex((x) => x.id === c.id);
    const nav = '<div class="cp-spread rm-tools"><a class="textlink rm-back" href="/cpa/clients" data-allclients>← All clients</a><div class="cp-row">' + share +
      (all.length > 1 ? '<button type="button" class="rm-arrow" data-step="-1" aria-label="Previous client" title="' + esc(codeOf(all[(i - 1 + all.length) % all.length])) + ' (←)">‹</button><button type="button" class="rm-arrow" data-step="1" aria-label="Next client" title="' + esc(codeOf(all[(i + 1) % all.length])) + ' (→)">›</button>' : "") + "</div></div>";
    const ws = WORKSHEETS[String(c.id).replace(/-/g, "")];
    const { m: rm } = roomMeeting(c);
    main.innerHTML = nav +
      '<article class="rm" data-room-of="' + esc(c.id) + '">' +
        '<header class="rm-head"><div>' +
          '<p class="rm-kick"><span class="rm-code">' + esc(codeOf(c)) + "</span>" + esc([c.owner, c.entity, c.cadence && c.cadence + " meetings", c.status !== "Active" ? c.status : ""].filter(Boolean).join(" · ")) + "</p>" +
          '<h2 class="rm-name">' + esc(c.name) + "</h2>" +
          (c.services.length ? '<div class="rm-svcs">' + c.services.map((s) => '<span class="chip">' + esc(s) + "</span>").join("") + "</div>" : "") +
        '</div><div class="rm-links">' +
          (rm && rm.link ? '<a class="btn primary" href="' + esc(rm.link) + '" target="_blank" rel="noopener">Join meeting</a>' : "") +
          (ws ? '<a class="btn" href="' + esc(ws) + '">Worksheet</a>' : "") +
          (calcOf(c) ? '<a class="btn clay" href="' + esc(calcOf(c)) + '">🧮 Tax calculator</a>' : "") +
          (c.qbo ? '<a class="btn" href="' + esc(c.qbo) + '" target="_blank" rel="noopener">QuickBooks</a>' : "") +
          (c.taxdome ? '<a class="btn" href="' + esc(c.taxdome) + '" target="_blank" rel="noopener">TaxDome</a>' : "") +
          (c.url ? '<a class="btn priv" href="' + esc(c.url) + '" target="_blank" rel="noopener">' + (c.status === "Prospect" ? "Proposal" : "Notion") + "</a>" : "") +
        "</div></header>" +
        '<div class="rm-grid"><div>' + roomMeetingPanel(c) + '</div><div>' + roomNumbers(c) + '<div id="rmPlan">' + planHtml(c) + "</div>" +
          (c.notes ? '<div class="rm-card priv"><span class="lbl" style="margin-top:0">About this client</span><p class="estcall">' + esc(c.notes) + "</p></div>" : "") +
        "</div></div>" +
        roomHistory(c) +
        '<details class="rm-edit priv"' + (editOpen ? " open" : "") + "><summary>Edit details</summary>" + clientCard(c) + "</details>" +
      "</article>";
    loadPlan(c);
  }
  let editOpen = false;
  main.addEventListener("toggle", (e) => { if (e.target.matches && e.target.matches(".rm-edit")) editOpen = e.target.open; }, true);
  document.addEventListener("keydown", (e) => {
    if (tab() !== "clients" || !cur || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest && e.target.closest("input, textarea, select, [contenteditable]")) return;
    if (e.key === "Escape") { history.pushState(null, "", "/cpa/clients"); cur = null; render(); return; }
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const { all } = roomList(); if (!all.length) return;
    const i = all.findIndex((x) => x.id === cur);
    goClient(all[(i + (e.key === "ArrowRight" ? 1 : -1) + all.length) % all.length].id);
  });

  // ---------- deadlines ----------
  function bizDay(s) { const d = parseDay(s); while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 1); return isoDay(d); }
  function deadlines(from, days) {
    const to = addDays(from, days);
    const start = parseDay(from); start.setUTCMonth(start.getUTCMonth() - 1);
    const out = [];
    const add = (date, what, svc, entities, note) => {
      const due = bizDay(date);
      if (due < from || due > to) return;
      const who = data.clients.filter((c) => c.status === "Active" && c.services.includes(svc) && (!entities || entities.includes(c.entity))).map((c) => c.name);
      if (who.length) out.push({ date: due, what, who, note });
    };
    for (let i = 0; i < 16; i++) {
      const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
      const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
      const ym = (mm, dd) => y + "-" + String(mm).padStart(2, "0") + "-" + String(dd).padStart(2, "0");
      const prev = new Date(Date.UTC(y, m - 2, 1)).toLocaleDateString("en-US", { timeZone: "UTC", month: "long" });
      add(ym(m, 20), "GE tax (G-45) for " + prev, "GE tax");
      if ([1, 4, 7, 10].includes(m)) add(ym(m, m === 4 ? 30 : 31), "941 and Hawaii UC-B6 for last quarter", "Payroll");
      if (m === 1) {
        add(ym(1, 15), "Q4 federal estimate (1040-ES)", "Estimates");
        add(ym(1, 20), "Q4 Hawaii estimate (N-1)", "Estimates");
        add(ym(1, 31), "W-2s / W-3 and Hawaii HW-2 / HW-3", "Payroll");
        add(ym(1, 31), "1099-NEC to contractors and IRS", "Bookkeeping");
      }
      if (m === 3) add(ym(3, 15), "1120-S / 1065 (or extension 7004)", "Business return", ["S corp", "Partnership", "LLC"]);
      if (m === 4) {
        add(ym(4, 15), "1040 (or extension 4868)", "Personal return");
        add(ym(4, 15), "1120 (or extension 7004)", "Business return", ["C corp"]);
        add(ym(4, 15), "Q1 federal estimate (1040-ES)", "Estimates");
        add(ym(4, 20), "Hawaii N-11", "Personal return");
        add(ym(4, 20), "Q1 Hawaii estimate (N-1)", "Estimates");
        add(ym(4, 20), "Hawaii N-35 / N-20", "Business return", ["S corp", "Partnership", "LLC"]);
        add(ym(4, 20), "GE annual reconciliation (G-49)", "GE tax");
      }
      if (m === 6) { add(ym(6, 15), "Q2 federal estimate (1040-ES)", "Estimates"); add(ym(6, 20), "Q2 Hawaii estimate (N-1)", "Estimates"); }
      if (m === 9) {
        add(ym(9, 15), "Q3 federal estimate (1040-ES)", "Estimates"); add(ym(9, 20), "Q3 Hawaii estimate (N-1)", "Estimates");
        add(ym(9, 15), "Extended 1120-S / 1065 due", "Business return", ["S corp", "Partnership", "LLC"]);
      }
      if (m === 10) add(ym(10, 15), "Extended 1040 due", "Personal return");
    }
    return out.sort((a, b) => a.date.localeCompare(b.date) || a.what.localeCompare(b.what));
  }
  function renderDeadlines() {
    const today = todayIso();
    const list = deadlines(today, 150);
    const names = ["All"].concat(data.clients.filter((c) => c.status === "Active").map((c) => c.name));
    const shown = list.filter((d) => dlFilter === "All" || d.who.includes(dlFilter));
    let month = "";
    let html = '<section class="cp-sec"><h2 class="cp-h2">Next five months</h2><p class="quiet" style="margin-top:-6px">From each client\'s services. Weekend due dates roll to Monday; holidays aren\'t adjusted. Monthly GE filers assumed.</p>' +
      '<div class="filters">' + names.map((n) => '<button data-dlf="' + esc(n) + '" aria-pressed="' + (n === dlFilter) + '">' + esc(n) + "</button>").join("") + "</div>";
    for (const d of shown) {
      const mo = fmtDay(d.date, { month: "long", year: "numeric" });
      if (mo !== month) { html += '<div class="dl-month">' + esc(mo) + "</div>"; month = mo; }
      const left = diffDays(d.date, today);
      html += '<div class="dl' + (left <= 7 ? " soon" : "") + '"><div class="dl-d">' + esc(fmtDay(d.date, { month: "short", day: "numeric" })) + "<small>" + (left === 0 ? "today" : left === 1 ? "tomorrow" : "in " + left + " days") + '</small></div><div class="dl-what">' + esc(d.what) + '</div><div class="dl-who">' + esc(d.who.join(", ")) + "</div></div>";
    }
    if (!shown.length) html += '<p class="quiet">Nothing due. Add services on the Clients tab.</p>';
    main.innerHTML = html + "</section>";
  }

  // ---------- hours ----------
  // What each client's flat fee works out to per hour, against the posted rate. A fee is a monthly retainer plus a yearly
  // amount (returns and the like) spread over the twelve months.
  let hr = null, hrMonth = "", hrBy = "month", hrOpen = null, hrLoading = false;
  const hrs = (min) => { const h = min / 60; return h >= 10 ? Math.round(h) + " h" : (Math.round(h * 10) / 10) + " h"; };
  const hrFee = (id) => { const f = (hr.fees || {})[id]; return f ? f.m + f.y / 12 : 0; };
  const hrN = () => hrBy === "month" ? 1 : Number(hrMonth.slice(5)) - Number(hr.since.slice(5)) + 1; // months of fees to set against the hours
  const shiftMonth = (m, n) => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 + n, 1)); return d.toISOString().slice(0, 7); };
  async function loadHours() {
    hrLoading = true;
    try { hr = await api("GET", "/api/cpa/hours?month=" + hrMonth); hrLoading = false; if (tab() === "hours") renderHours(); }
    catch (e) { hrLoading = false; if (e.message !== "signin") main.innerHTML = '<p class="err">Couldn\'t load the hours. ' + esc(e.message) + "</p>"; }
  }
  function hoursRow(c) {
    const r = (hr.rows[c.id] || {})[hrBy] || { min: 0, est: 0, meet: 0 }, fee = hrFee(c.id), n = hrN(), paid = fee * n;
    const covers = paid / hr.rate * 60, eff = r.min >= 15 && paid ? paid / (r.min / 60) : null, over = paid && r.min > covers, isOpen = hrOpen === c.id;
    const f = hr.fees[c.id] || { m: 0, y: 0 };
    let line = !fee ? "No fee entered yet" : money(paid) + " covers " + hrs(covers) + (eff == null ? "" : over ? " · " + hrs(r.min - covers) + " over" : " · " + hrs(covers - r.min) + " left");
    const list = (hr.rows[c.id] || {}).list || [];
    const from = { timer: "Meow timer", plan: "planned length", meeting: "meeting", added: "added" };
    return '<article class="hr' + (over ? " over" : "") + '" data-hc="' + esc(c.id) + '"><button class="hr-top" data-hropen="' + esc(c.id) + '" aria-expanded="' + isOpen + '"><span class="hr-n">' + esc(c.name) + '<small>' + esc(line) + '</small></span><span class="hr-h">' + hrs(r.min) + '</span><span class="hr-r">' + (eff == null ? "—" : money(eff) + "<small>an hour</small>") + "</span></button>" +
      (paid ? '<div class="hr-bar" role="img" aria-label="' + hrs(r.min) + " used of " + hrs(covers) + '"><i style="width:' + Math.min(100, r.min / covers * 100).toFixed(0) + '%"></i></div>' : "") +
      (isOpen ? '<div class="hr-in"><div class="hr-f"><label class="field">Monthly fee<input type="number" min="0" step="1" inputmode="numeric" data-hrfee="m" value="' + (f.m || "") + '"></label><label class="field">Yearly fees (returns and such)<input type="number" min="0" step="1" inputmode="numeric" data-hrfee="y" value="' + (f.y || "") + '"></label><button class="btn primary" data-hrsave>Save fee</button></div>' +
        '<form class="hr-f" data-hradd><label class="field">Add minutes<input type="number" name="min" min="1" max="1440" inputmode="numeric" required></label><label class="field">What for<input type="text" name="note" maxlength="120"></label><button class="btn" type="submit">Add time</button></form>' +
        (list.length ? '<ul class="hr-l">' + list.map((x) => "<li><span>" + esc(fmtDay(x.d, { month: "short", day: "numeric" })) + "</span><span>" + esc(x.note || from[x.from]) + (x.note ? ' <small>' + from[x.from] + "</small>" : "") + "</span><b>" + hrs(x.min) + "</b>" + (x.from === "added" ? '<button data-hrdel="' + esc(x.id) + '" aria-label="Remove this time">×</button>' : "<i></i>") + "</li>").join("") + "</ul>" : '<p class="quiet">No time this month.</p>') + "</div>" : "") + "</article>";
  }
  function renderHours() {
    if (!hrMonth) hrMonth = todayIso().slice(0, 7);
    if (!hr || hr.month !== hrMonth) { if (!hrLoading) loadHours(); if (!hr) { main.innerHTML = '<p class="quiet">Loading…</p>'; return; } if (hr.month !== hrMonth) return; }
    const eff = (c) => { const r = (hr.rows[c.id] || {})[hrBy], n = hrN(), p = hrFee(c.id) * n; return r && r.min >= 15 && p ? p / (r.min / 60) : Infinity; };
    const list = data.clients.filter((c) => c.status === "Active" || c.status === "Paused" || hr.rows[c.id]).sort((a, b) => eff(a) - eff(b) || a.name.localeCompare(b.name));
    let min = 0, est = 0, fees = 0; for (const c of list) { const r = (hr.rows[c.id] || {})[hrBy]; if (r) { min += r.min; est += r.est; if (hrFee(c.id)) fees += hrFee(c.id) * hrN(); } }
    const feeMin = list.reduce((s, c) => s + (hrFee(c.id) ? ((hr.rows[c.id] || {})[hrBy] || { min: 0 }).min : 0), 0);
    const label = hrBy === "month" ? fmtDay(hrMonth + "-01", { month: "long", year: "numeric" }) : hrMonth.slice(0, 4) + " so far", now = todayIso().slice(0, 7);
    main.innerHTML = '<section class="cp-sec"><div class="cp-spread"><h2 class="cp-h2">' + esc(label) + '</h2><div class="cp-row"><button class="btn" data-hrgo="-1" aria-label="Month before">‹</button><button class="btn" data-hrgo="1" aria-label="Month after"' + (hrMonth >= now ? " disabled" : "") + '>›</button><div class="filters" style="margin:0"><button data-hrby="month" aria-pressed="' + (hrBy === "month") + '">Month</button><button data-hrby="year" aria-pressed="' + (hrBy === "year") + '">Year</button></div></div></div>' +
      '<p class="hr-sum">' + (min ? "<b>" + hrs(min) + "</b> on clients" + (feeMin >= 15 ? ", which works out to <b>" + money(fees / (feeMin / 60)) + "</b> an hour" : "") + "." : "No client time yet. Run Meow\'s timer on a client\'s block and it lands here.") + ' Your posted rate is <label class="hr-rate">$<input type="number" min="1" step="1" data-hrrate value="' + hr.rate + '" aria-label="Posted hourly rate"></label> an hour.' + (est >= 15 ? " " + hrs(est) + " of this is planned length, because the timer wasn\'t running." : "") + "</p>" +
      (hrBy === "month" && hrMonth === now && min ? '<p class="quiet">The month isn\'t over, so these rates will come down as hours add up.</p>' : "") +
      (list.length ? list.map(hoursRow).join("") : '<p class="quiet">No clients yet.</p>') + "</section>" +
      (hr.loose.length ? '<section class="cp-sec"><h2 class="cp-h2">Whose time was this?</h2>' + hr.loose.map((x) => '<div class="hr-loose" data-item="' + esc(x.id) + '" data-m="' + esc(x.month) + '"><span>' + esc(x.title) + "<small>" + esc(fmtDay(x.d, { month: "short", day: "numeric" })) + " · " + hrs(x.min) + '</small></span><select data-hrwho aria-label="Client for ' + esc(x.title) + '"><option value="">Pick a client</option>' + data.clients.filter((c) => c.status !== "Former").map((c) => '<option value="' + esc(c.id) + '">' + esc(c.name) + "</option>").join("") + '<option value="none">Not client work</option></select></div>').join("") + "</section>" : "");
  }
  async function hrDo(p) { try { await p; await loadHours(); } catch (e) { if (e.message !== "signin") alert(e.message); } }
  main.addEventListener("click", (e) => {
    if (tab() !== "hours" || !hr) return; const t = e.target, q = (s) => t.closest(s), id = q("[data-hc]")?.dataset.hc;
    if (q("[data-hropen]")) { hrOpen = hrOpen === id ? null : id; renderHours(); main.querySelector('[data-hropen="' + CSS.escape(id) + '"]')?.focus(); }
    else if (q("[data-hrgo]")) { hrMonth = shiftMonth(hrMonth, Number(q("[data-hrgo]").dataset.hrgo)); loadHours(); }
    else if (q("[data-hrby]")) { hrBy = q("[data-hrby]").dataset.hrby; renderHours(); }
    else if (q("[data-hrsave]")) { const v = (k) => q("[data-hc]").querySelector('[data-hrfee="' + k + '"]').value; hrDo(api("PUT", "/api/cpa/hours/fee/" + id, { monthly: v("m"), yearly: v("y") })); }
    else if (q("[data-hrdel]")) hrDo(api("DELETE", "/api/cpa/hours/time/" + hrMonth + "/" + q("[data-hrdel]").dataset.hrdel));
  });
  main.addEventListener("submit", (e) => { const f = e.target.closest("[data-hradd]"); if (!f) return; e.preventDefault(); const now = todayIso(); hrDo(api("POST", "/api/cpa/hours/time", { client: f.closest("[data-hc]").dataset.hc, min: f.min.value, note: f.note.value, date: hrMonth === now.slice(0, 7) ? now : hrMonth + "-01" })); });
  main.addEventListener("change", (e) => {
    const w = e.target.closest("[data-hrwho]"), r = e.target.closest("[data-hrrate]");
    if (w && w.value) { const b = w.closest("[data-item]").dataset; hrDo(api("PUT", "/api/cpa/hours/assign", { month: b.m, item: b.item, client: w.value === "none" ? null : w.value })); }
    if (r && Number(r.value) > 0) hrDo(api("PUT", "/api/cpa/hours/rate", { rate: r.value }));
  });

  // ---------- events ----------
  main.addEventListener("click", async (e) => {
    const t = e.target;
    const openBtn = t.closest("[data-open]");
    if (openBtn) { open = open === openBtn.dataset.open ? "" : openBtn.dataset.open; render(); return; }
    if (t.closest("[data-new]")) { showNew = t.closest("[data-new]").dataset.new; render(); return; }
    if (t.closest("[data-cancel]")) { showNew = null; render(); return; }
    const dlf = t.closest("[data-dlf]"); if (dlf) { dlFilter = dlf.dataset.dlf; render(); return; }
    const room = t.closest("[data-room]"); if (room) { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); goClient(room.dataset.room); return; }
    if (t.closest("[data-allclients]")) { e.preventDefault(); history.pushState(null, "", "/cpa/clients"); cur = null; showNew = null; render(); window.scrollTo(0, 0); return; }
    const step = t.closest("[data-step]");
    if (step) { const { all } = roomList(); if (!all.length) return; const i = all.findIndex((x) => x.id === cur); goClient(all[(i + Number(step.dataset.step) + all.length) % all.length].id); return; }
    const omt = t.closest("[data-openmt]"); if (omt) { open = omt.dataset.openmt; history.pushState(null, "", "/cpa"); render(); window.scrollTo(0, 0); return; }
    const sn = t.closest("[data-startnow]");
    if (sn) {
      const c = clientOf(sn.dataset.startnow); if (!c) return;
      const type = c.status === "Active" && CAD_DAYS[c.cadence] ? nextType(c, todayIso()) : "Ad hoc";
      sn.disabled = true;
      try {
        const m = await api("POST", "/api/cpa/meeting", { title: shortName(c.name) + " · " + fmtDay(todayIso(), { month: "short", day: "numeric" }), client: c.id, type, status: "Held", when: fromLocalInput(localInput(new Date().toISOString())) });
        replace("meetings", m); render();
        const n = main.querySelector(".rm-notes"); if (n) n.focus();
      } catch (err) { alert(err.message); sn.disabled = false; }
      return;
    }
    const sched = t.closest("[data-schedule]");
    if (sched) {
      const c = clientOf(sched.dataset.schedule); if (!c) return;
      const o = dueClients().find((x) => x.c.id === c.id);
      const when = (o && o.when) || addDays(todayIso(), CAD_DAYS[c.cadence] || 30);
      const type = nextType(c, when);
      sched.disabled = true;
      try {
        const m = await api("POST", "/api/cpa/meeting", { title: c.name.replace(/\s+(LLC|Inc\.?|Corp\.?)$/i, "") + " " + type.toLowerCase() + " meeting", client: c.id, type, when });
        replace("meetings", m); open = m.id; if (tab() !== "clients") history.pushState(null, "", "/cpa"); render();
      } catch (err) { alert(err.message); sched.disabled = false; }
      return;
    }
    const card = t.closest("[data-mid]");
    if (card) {
      const m = data.meetings.find((x) => x.id === card.dataset.mid); if (!m) return;
      if (t.closest("[data-agendapdf]")) { downloadAgenda(m, t.closest("[data-agendapdf]")); return; }
      if (t.closest("[data-print]")) { printMeeting(m); return; }
      if (t.closest("[data-takeaways]")) { printTakeaways(m); return; }
      const pick = t.closest("[data-pick]");
      if (pick) {
        const id = pick.closest("[data-dec]").dataset.dec; const cur0 = (m.choices || {})[id] || {};
        const v = cur0.pick === pick.dataset.pick ? "" : pick.dataset.pick;
        try { await saveChoice(m, id, { pick: v }); } catch (err) { alert(err.message); }
        render(); return;
      }
      const st = t.closest("[data-status]");
      if (st) { const prev = m.status; m.status = st.dataset.status; render(); try { replace("meetings", await api("PATCH", "/api/cpa/meeting/" + m.id, { status: m.status })); } catch (err) { m.status = prev; render(); alert(err.message); } return; }
      const del = t.closest("[data-agdel]");
      if (del) { const ag = agendaOf(m).slice(); ag.splice(Number(del.dataset.agdel), 1); return saveAgenda(m, ag); }
      if (t.closest("[data-agadd]")) { const inp = card.querySelector("[data-agnew]"); const v = inp.value.trim(); if (v) saveAgenda(m, agendaOf(m).concat([{ t: v, done: false }])); }
    }
  });
  main.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.matches("[data-agnew]")) { e.preventDefault(); e.target.closest("[data-mid]").querySelector("[data-agadd]").click(); }
  });
  async function saveAgenda(m, ag) {
    const prev = m.agenda; m.agenda = ag; render();
    try { replace("meetings", await api("PATCH", "/api/cpa/meeting/" + m.id, { agenda: ag })); } catch (err) { m.agenda = prev; render(); alert(err.message); }
  }
  main.addEventListener("change", async (e) => {
    const t = e.target;
    if (t.matches("[data-share]")) { shareMode = t.checked; remember("oggi_cpa_share", shareMode ? "1" : "0"); document.body.classList.toggle("share", shareMode); return; }
    const card = t.closest("[data-mid]");
    if (card) {
      const m = data.meetings.find((x) => x.id === card.dataset.mid); if (!m) return;
      if (t.matches("[data-ag]")) { const ag = agendaOf(m).map((x) => ({ ...x })); ag[Number(t.dataset.ag)].done = t.checked; return saveAgenda(m, ag); }
      if (t.matches("[data-mtype]")) { m.type = t.value; const patch = { type: m.type }; render(); try { replace("meetings", await api("PATCH", "/api/cpa/meeting/" + m.id, patch)); } catch (err) { alert(err.message); } return; }
      if (t.matches("[data-mwhen]")) { m.when = fromLocalInput(t.value); render(); try { replace("meetings", await api("PATCH", "/api/cpa/meeting/" + m.id, { when: m.when })); } catch (err) { alert(err.message); } return; }
    }
    const cc = t.closest("[data-cid]");
    if (cc) {
      const c = clientOf(cc.dataset.cid); if (!c) return;
      if (t.matches("[data-svc]")) {
        c.services = Array.from(cc.querySelectorAll("[data-svc]")).filter((x) => x.checked).map((x) => x.dataset.svc);
        try { replace("clients", await api("PATCH", "/api/cpa/client/" + c.id, { services: c.services })); } catch (err) { alert(err.message); }
        return;
      }
      if (t.matches("input[type=text][data-cf]")) {
        const k = t.dataset.cf; c[k] = t.value.trim();
        try { replace("clients", await api("PATCH", "/api/cpa/client/" + c.id, { [k]: c[k] })); if (cur === c.id) history.replaceState(null, "", clientPath(clientOf(c.id))); render(); } catch (err) { alert(err.message); }
        return;
      }
      if (t.matches("select[data-cf], input[type=number][data-cf], input[type=date][data-cf]")) {
        const k = t.dataset.cf; const v = t.type === "number" ? (t.value === "" ? null : Number(t.value)) : t.value || null;
        c[k] = v;
        try { replace("clients", await api("PATCH", "/api/cpa/client/" + c.id, { [k]: v })); render(); } catch (err) { alert(err.message); }
      }
    }
  });
  main.addEventListener("input", (e) => {
    const t = e.target;
    if (t.matches("textarea[data-mf]")) {
      const m = data.meetings.find((x) => x.id === t.closest("[data-mid]").dataset.mid); const k = t.dataset.mf; m[k] = t.value;
      saveLater(m.id + k, async () => replace("meetings", await api("PATCH", "/api/cpa/meeting/" + m.id, { [k]: m[k] })), t);
    }
    if (t.matches("[data-decnote]")) {
      const m = data.meetings.find((x) => x.id === t.closest("[data-mid]").dataset.mid); const id = t.closest("[data-dec]").dataset.dec;
      const ch = { ...(m.choices || {}) }; ch[id] = { ...(ch[id] || { pick: "", note: "" }), note: t.value }; m.choices = ch;
      t.closest("[data-dec]").classList.toggle("filled", !!(ch[id].pick || ch[id].note));
      saveLater(m.id + "choices", async () => replace("meetings", await api("PATCH", "/api/cpa/meeting/" + m.id, { choices: m.choices })), null);
    }
    if (t.matches("textarea[data-cf]")) {
      const c = clientOf(t.closest("[data-cid]").dataset.cid); const k = t.dataset.cf; c[k] = t.value;
      saveLater(c.id + k, async () => replace("clients", await api("PATCH", "/api/cpa/client/" + c.id, { [k]: c[k] })), t);
    }
  });
  main.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target; const fd = new FormData(f); const btn = f.querySelector("[type=submit]"); btn.disabled = true;
    try {
      if (f.id === "newMeeting") {
        const c = clientOf(fd.get("client")); const type = fd.get("type");
        const m = await api("POST", "/api/cpa/meeting", { client: c.id, type, when: fromLocalInput(fd.get("when")), title: fd.get("title") || c.name.replace(/\s+(LLC|Inc\.?|Corp\.?)$/i, "") + " " + type.toLowerCase() + " meeting", link: fd.get("link") || null });
        replace("meetings", m); open = m.id;
      } else if (f.id === "newConsult") {
        const m = await api("POST", "/api/cpa/meeting", { client: fd.get("client"), type: "Consulting", when: fromLocalInput(fd.get("when")), title: fd.get("title") });
        replace("meetings", m); open = m.id;
      } else if (f.id === "newClient") {
        const c = await api("POST", "/api/cpa/client", { name: fd.get("name"), owner: fd.get("owner"), short: fd.get("short") || "", entity: fd.get("entity"), cadence: fd.get("cadence") });
        replace("clients", c); showNew = null; goClient(c.id); return;
      }
      showNew = null; render();
    } catch (err) { alert(err.message); btn.disabled = false; }
  });

  load();
  const idle = () => !document.hidden && !document.activeElement.matches("textarea, input, select");
  setInterval(() => { if (idle()) load(); }, 120000);
  // Coming back from a Claude chat (voice notes, prep, file): show what it wrote straight away.
  let lastFocusLoad = Date.now();
  const onReturn = () => { if (idle() && Date.now() - lastFocusLoad > 15000) { lastFocusLoad = Date.now(); load(); } };
  window.addEventListener("focus", onReturn);
  document.addEventListener("visibilitychange", onReturn);
})();
