/* Oggi · /ce — continuing education and license renewals for Eric, Virgilio (Dad) and Eden (Mom).
   Rows come from the CE Tracker table in Notion. Hours done, ethics done, status and notes save as they're edited;
   "Checked today" stamps Last checked. Grouped by person, then by license (Insurance, CPA, FINRA, Real estate). */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  }
  function toast(t) { const el = $("#toast"); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), 2200); }
  async function api(method, url, body) {
    const r = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined, credentials: "same-origin" });
    if (r.status === 401) { location.href = "/"; throw new Error("signin"); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `failed (${r.status})`);
    return j;
  }

  const LABEL = { Eric: "Eric", Virgilio: "Virgilio Barayuga (Dad)", Eden: "Eden Barayuga (Mom)" };
  const S = { data: null, who: "all" };
  try { S.who = localStorage.getItem("ce-who") || "all"; } catch (e) { /* private window */ }

  const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const fmtDay = (iso) => (iso ? new Date(String(iso).slice(0, 10) + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");
  function daysTo(iso) { if (!iso) return null; return Math.round((Date.parse(String(iso).slice(0, 10) + "T12:00:00") - Date.parse(todayISO() + "T12:00:00")) / 864e5); }
  function dueChip(r) {
    if (!r.due || r.status === "Done" || r.status === "Not needed") return null;
    const d = daysTo(r.due);
    const cls = d < 0 ? "over" : d <= 14 ? "soon" : "";
    const txt = d < 0 ? `${-d} days overdue` : d === 0 ? "due today" : d <= 60 ? `${d} days left` : "due " + fmtDay(r.due);
    return h("span", { class: "ce-due " + cls, text: txt });
  }

  // One write at a time per row so fast edits land in order.
  const queue = new Map();
  function save(r, patch, msg) {
    const prev = queue.get(r.id) || Promise.resolve();
    const p = prev.then(() => api("POST", "/api/ce/" + encodeURIComponent(r.id), patch))
      .then((row) => { Object.assign(r, row); if (msg) toast(msg); })
      .catch((e) => toast("Didn't save: " + e.message));
    queue.set(r.id, p);
    return p;
  }

  function bar(done, req) {
    if (req == null) return null;
    const pct = Math.max(0, Math.min(100, Math.round(((done || 0) / req) * 100)));
    return h("div", { class: "ce-bar", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(req), "aria-valuenow": String(done || 0) },
      h("span", { style: `width:${pct}%` }));
  }

  function numField(r, key, label, of) {
    const inp = h("input", { type: "number", inputmode: "decimal", step: "0.5", min: "0", value: r[key] == null ? "" : r[key], "aria-label": label });
    inp.addEventListener("change", () => save(r, { [key]: inp.value }, "Saved").then(render));
    return h("label", { class: "ce-num" }, h("span", { text: label }), inp, of != null ? h("em", { text: "of " + of }) : null);
  }

  function card(r) {
    const status = h("select", { class: "ce-status s-" + r.status.replace(/\s/g, "-").toLowerCase(), "aria-label": "Status" },
      S.data.statuses.map((s) => h("option", { value: s, selected: s === r.status, text: s })));
    status.addEventListener("change", () => save(r, { status: status.value }, "Status saved").then(render));
    const notes = h("textarea", { rows: "2", placeholder: "Notes: courses taken, what's left…", "aria-label": "Notes" });
    notes.value = r.notes || "";
    let t;
    notes.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => save(r, { notes: notes.value }), 900); });
    const left = r.req != null ? Math.max(0, r.req - (r.done || 0)) : null;
    return h("article", { class: "ce-card" },
      h("div", { class: "ce-top" },
        h("span", { class: "ce-kind k-" + (r.kind || "").replace(/\s/g, "-").toLowerCase(), text: r.kind || "—" }),
        dueChip(r), status),
      h("h4", { text: r.name }),
      h("p", { class: "ce-meta" }, [r.license && "#" + r.license, r.period, r.due && "Due " + fmtDay(r.due)].filter(Boolean).join(" · ")),
      r.req != null ? h("div", { class: "ce-hours" },
        h("div", { class: "ce-big" }, h("b", { text: r.done == null ? "?" : String(r.done) }), h("span", { text: ` / ${r.req} hours` }),
          left != null && r.done != null ? h("em", { text: left ? ` · ${left} to go` : " · complete" }) : null),
        bar(r.done, r.req)) : null,
      h("div", { class: "ce-edit" },
        r.req != null ? numField(r, "done", "Hours done", r.req) : null,
        r.ethReq != null ? numField(r, "ethDone", "Ethics done", r.ethReq) : null),
      r.rule ? h("p", { class: "ce-rule", text: r.rule }) : null,
      notes,
      h("div", { class: "ce-links" },
        r.link ? h("a", { href: r.link, target: "_blank", rel: "noopener", text: "Check transcript ↗" }) : null,
        h("button", { type: "button", class: "ce-linkbtn", onclick: () => save(r, { checked: todayISO() }, "Marked checked today").then(render), text: "✓ Checked today" }),
        r.checked ? h("span", { class: "quiet", text: "Last checked " + fmtDay(r.checked) }) : null,
        r.notion ? h("a", { href: r.notion, target: "_blank", rel: "noopener", text: "Notion ↗" }) : null));
  }

  function render() {
    const main = $("#main");
    main.replaceChildren();
    const d = S.data;
    const open = d.rows.filter((r) => r.status !== "Done" && r.status !== "Not needed");
    const urgent = open.filter((r) => r.due && daysTo(r.due) <= 30).length;
    main.append(h("div", { class: "ts-head" },
      h("div", null, h("h1", { text: "CE & licenses" }),
        h("p", { text: `${open.length} open · ${urgent} due within 30 days · ${d.rows.filter((r) => r.status === "Check").length} still to check` })),
      h("div", { class: "r" }, h("button", { class: "ts-btn", type: "button", onclick: () => load(), text: "↻ Refresh" }))));

    const tab = (k, label, n) => h("button", { type: "button", "aria-pressed": String(S.who === k), onclick: () => { S.who = k; try { localStorage.setItem("ce-who", k); } catch (e) { /* ok */ } render(); } }, label, n != null ? h("b", { text: n }) : null);
    main.append(h("div", { class: "ts-bar" }, h("div", { class: "ts-tabs", role: "group", "aria-label": "Whose" },
      tab("all", "Everyone"), d.who.map((w) => tab(w, w === "Eden" ? "Mom" : w === "Virgilio" ? "Dad" : w, d.rows.filter((r) => r.who === w && r.status !== "Done" && r.status !== "Not needed").length)))));

    for (const w of d.who) {
      if (S.who !== "all" && S.who !== w) continue;
      const rows = d.rows.filter((r) => r.who === w);
      main.append(h("h2", { class: "sec" }, LABEL[w] || w, h("small", { text: [...new Set(rows.map((r) => r.kind))].join(" · ") })));
      if (!rows.length) { main.append(h("p", { class: "ts-empty", text: "Nothing tracked yet." })); continue; }
      main.append(h("div", { class: "ce-grid" }, rows.map(card)));
    }
  }

  async function load() {
    try { S.data = await api("GET", "/api/ce"); render(); }
    catch (e) { $("#main").replaceChildren(h("p", { class: "ts-note", text: "Couldn't load CE Tracker: " + e.message + ". Share CE Tracker with the oggi integration in Notion (••• → Connections) if it isn't already." })); }
  }
  load();
})();
