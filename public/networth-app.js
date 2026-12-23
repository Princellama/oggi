/* Oggi · /networth: draws the page with NetWorthView and adds Eric's Edit panel (accounts, the goal,
   money in and out by month, and the mentor view switch). Figures go to Notion through /api/networth. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v; else if (k === "text") el.textContent = v; else if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else if (k === "value") el.value = v; else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false && kid !== "") el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  }
  const usd = (v) => (v < 0 ? "−$" : "$") + Math.round(Math.abs(v)).toLocaleString("en-US");
  const MON = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  const OWN_TYPES = ["Cash", "Investments", "Retirement", "Real estate", "Business", "Vehicle", "Other"];
  const OWE_TYPES = ["Mortgage", "Loan", "Other debt"];
  let toastT;
  function toast(t) { const el = $("toast"); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (el.hidden = true), 2600); }
  async function api(method, url, body) {
    const r = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined, credentials: "same-origin" });
    if (r.status === 401) { location.href = "/"; throw new Error("signin"); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "That didn't save. Try again.");
    return j;
  }

  let view = null, set = null;
  async function load() {
    try {
      [view, set] = await Promise.all([api("GET", "/api/networth"), api("GET", "/api/networth/settings")]);
      $("asof").textContent = view.cardsAsOf ? "Cards as of " + MON[+view.cardsAsOf.slice(5, 7) - 1] + " " + +view.cardsAsOf.slice(8, 10) : "";
      NetWorthView.render($("view"), view, { coin: true });
      editor();
    } catch (e) { if (e.message !== "signin") $("view").replaceChildren(h("p", { class: "quiet", text: "Net worth can't load just now. " + e.message })); }
  }
  async function act(btn, fn, done) {
    if (btn) btn.disabled = true;
    try { await fn(); toast(done); await load(); } catch (e) { toast(e.message); } finally { if (btn) btn.disabled = false; }
  }

  function editor() {
    const box = $("edit"); box.replaceChildren();
    box.append(h("h2", { text: "Edit" }), h("p", { text: "Your figures stay in Notion behind your Oggi sign-in. Cards come from Coin, so they aren't listed here." }));

    // mentor switch
    const on = !!view.mentorOn;
    const tog = h("button", { class: "nwe-tog", type: "button", role: "switch", "aria-checked": String(on), "aria-label": "Show a view-only copy to mentors" });
    tog.addEventListener("click", () => act(tog, () => api("PUT", "/api/networth/goal", { mentor: !on }), on ? "Mentors now see “Contact Eric to request access.”" : "Mentors with your link can now see a view-only copy."));
    box.append(h("h3", { text: "Mentor view" }), h("div", { class: "nwe-box nwe-switch" },
      h("div", {}, h("b", { text: on ? "On: mentors see a view-only copy" : "Off: mentors see “Contact Eric to request access”", style: "color:var(--ink)" }),
        h("p", { text: "Shown on your mentor page, with accounts grouped by type and cards as one line. No card names, no Coin, no editing." })), tog));

    // goal
    const g = set.goal || {};
    const tgt = h("input", { id: "nwTarget", inputmode: "decimal", placeholder: "500,000", value: g.target != null ? String(g.target) : "" });
    const by = h("input", { id: "nwBy", type: "date", value: g.by || "" });
    const inc = h("input", { id: "nwIncome", inputmode: "decimal", placeholder: "300,000", value: g.incomeGoal != null ? String(g.incomeGoal) : "" });
    const gs = h("button", { type: "button", text: "Save goal" });
    gs.addEventListener("click", () => act(gs, () => api("PUT", "/api/networth/goal", { target: tgt.value.trim(), by: by.value, incomeGoal: inc.value.trim() }), "Goal saved."));
    box.append(h("h3", { text: "Goal" }), h("div", { class: "nwe-box nwe-grid" },
      h("label", {}, "Net worth target ($)", tgt), h("label", {}, "By", by), h("label", {}, "Income goal a year ($)", inc), gs));

    // accounts
    const list = h("div", { class: "nwe-box" }, h("div", { class: "nwe-acct head" }, h("span", { text: "Account" }), h("span", { text: "Own or owe" }), h("span", { text: "Type" }), h("span", { text: "Value ($)" }), h("span")));
    const row = (a) => {
      const id = a.id || "new";
      const name = h("input", { id: "nwName-" + id, value: a.name || "", placeholder: a.id ? "" : "e.g. Brokerage", "aria-label": "Account name" });
      const kind = h("select", { id: "nwKind-" + id, "aria-label": "Own or owe" }, ["Own", "Owe"].map((k) => h("option", { value: k, text: k })));
      kind.value = a.kind || "Own";
      const type = h("select", { id: "nwType-" + id, "aria-label": "Type" });
      const fill = () => { const t = kind.value === "Owe" ? OWE_TYPES : OWN_TYPES; type.replaceChildren(...t.map((x) => h("option", { value: x, text: x }))); type.value = t.includes(a.type) ? a.type : t[0]; };
      fill(); kind.addEventListener("change", fill);
      const val = h("input", { id: "nwVal-" + id, inputmode: "decimal", value: a.id ? String(a.value) : "", placeholder: "0", "aria-label": "Value in dollars" });
      const save = h("button", { type: "button", text: a.id ? "Save" : "Add" });
      save.addEventListener("click", () => act(save, () => api("PUT", "/api/networth/account/" + id, { name: name.value, kind: kind.value, type: type.value, value: val.value }), a.id ? "Saved." : "Added."));
      const kids = [name, kind, type, val, h("span", { style: "display:flex;gap:6px" }, save)];
      if (a.id) { const del = h("button", { type: "button", class: "q", text: "Delete", "aria-label": "Delete " + a.name }); del.addEventListener("click", () => { if (del.dataset.sure) act(del, () => api("DELETE", "/api/networth/account/" + id), "Deleted."); else { del.dataset.sure = "1"; del.textContent = "Sure?"; } }); kids[4].append(del); }
      return h("div", { class: "nwe-acct" }, kids);
    };
    (set.accounts || []).slice().sort((x, y) => (x.kind === y.kind ? 0 : x.kind === "Own" ? -1 : 1) || (x.order ?? 99) - (y.order ?? 99)).forEach((a) => list.append(row(a)));
    list.append(row({}));
    box.append(h("h3", { text: "What you own and owe" }), list);

    // money in and out by month
    const now = new Date(), thisM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const fm = h("input", { id: "nwfMonth", type: "month", value: thisM });
    const fk = h("select", { id: "nwfKind" }, h("option", { value: "In", text: "Money in" }), h("option", { value: "Out", text: "Money out" }));
    const lines = Array.from(new Set((set.flow || []).map((f) => f.line))).sort();
    const dl = h("datalist", { id: "nwfLines" }, ["CPA retainers", "Tax season", "Medicare", "Other sales"].concat(lines).filter((x, i, a) => a.indexOf(x) === i).map((x) => h("option", { value: x })));
    const fl = h("input", { id: "nwfLine", list: "nwfLines", placeholder: "CPA retainers" });
    const fa = h("input", { id: "nwfAmt", inputmode: "decimal", placeholder: "0" });
    const fs = h("button", { type: "button", text: "Add" });
    fs.addEventListener("click", () => act(fs, () => api("PUT", "/api/networth/flow/new", { month: fm.value, kind: fk.value, line: fl.value, amount: fa.value }), "Added."));
    const flowBox = h("div", { class: "nwe-box" }, h("div", { class: "nwe-grid" }, h("label", {}, "Month", fm), h("label", {}, "In or out", fk), h("label", {}, "Stream or category", fl, dl), h("label", {}, "Amount ($)", fa), fs));
    const recent = (set.flow || []).slice().sort((a, b) => b.month.localeCompare(a.month) || a.kind.localeCompare(b.kind) || b.amount - a.amount).slice(0, 40);
    if (recent.length) flowBox.append(h("div", { style: "margin-top:12px" }, recent.map((f) => {
      const del = h("button", { type: "button", class: "q", text: "Delete", "aria-label": `Delete ${f.line}, ${f.month}` });
      del.addEventListener("click", () => act(del, () => api("DELETE", "/api/networth/flow/" + f.id), "Deleted."));
      return h("div", { class: "nwe-flow" }, h("span", { text: `${MON[+f.month.slice(5, 7) - 1]} ${f.month.slice(0, 4)} · ${f.kind === "In" ? "In" : "Out"} · ${f.line}` }), h("span", { class: "amt", text: usd(f.amount) }), del);
    })));
    box.append(h("h3", { text: "Money in and out by month" }), flowBox);
  }

  // tabs follow the scroll
  const secs = ["overview", "sheet", "flow", "path", "edit"];
  addEventListener("scroll", () => {
    let cur = "overview";
    for (const id of secs) { const el = $(id); if (el && el.getBoundingClientRect().top < 150) cur = id; }
    document.querySelectorAll("#tabs a").forEach((a) => a.classList.toggle("on", a.getAttribute("href") === "#" + cur));
  }, { passive: true });
  load();
})();
