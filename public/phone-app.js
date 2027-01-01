/* Oggi · /phone: who owes what on the shared phone bill, payments, and reminders. Plain JS; everything saved is shown with textContent. */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v; else if (k === "text") el.textContent = v; else if (k === "value") el.value = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat(3)) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  }
  const put = (el, ...kids) => el.replaceChildren(...h("div", {}, kids).childNodes);
  const money = (v) => (v < 0 ? "−$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const at = (iso) => new Date(iso + "T12:00:00");
  const md = (iso) => at(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: iso.slice(0, 4) === S.data.today.slice(0, 4) ? undefined : "numeric" });
  const mon = (m, o) => at(m + "-01").toLocaleDateString("en-US", o || { month: "long" });
  const nth = (n) => n + (n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th");
  const num = (n) => (n.length === 10 ? `${n.slice(0, 3)}-${n.slice(3, 6)}-${n.slice(6)}` : "ends " + n);
  async function api(method, path, body) {
    const r = await fetch("/api/phone" + path, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined, credentials: "same-origin" });
    if (r.status === 401) { location.href = "/"; throw new Error("signin"); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "That didn't save. Check your signal and try again.");
    if (j.data) { S.data = Object.assign({ canEmail: S.data.canEmail }, j.data); render(); }
    return j;
  }
  function toast(t) { const el = $("#toast"); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), 3200); }
  const S = { data: null, open: {} };
  const dlg = $("#dlg");
  dlg.addEventListener("click", (e) => { if (e.target === dlg && !dlg.querySelector("form")) dlg.close(); });

  // "August to December 2026", "March and May 2026"
  function span(ms) {
    if (!ms.length) return "";
    const y = { month: "long", year: "numeric" }, a = ms[0], b = ms[ms.length - 1];
    if (ms.length === 1) return mon(a, y);
    return `${mon(a, a.slice(0, 4) === b.slice(0, 4) ? undefined : y)} ${ms.length === 2 ? "and" : "to"} ${mon(b, y)}`;
  }
  const open = (p) => p.rows.filter((r) => r.left > 0);
  const late = (p) => open(p).filter((r) => r.due < S.data.today);
  function why(p) { // the parts of what is past due, in words
    const L = late(p), ms = L.filter((r) => r.m).map((r) => r.m), ex = L.filter((r) => !r.m);
    return [span(ms), ...ex.map((r) => (r.note || "an extra charge"))].filter(Boolean).join(", plus ");
  }
  function message(p) {
    const d = S.data, next = open(p).filter((r) => r.due >= d.today), first = p.name.split(" ")[0];
    const t = [`Hi ${first}, it's ${d.me || "me"}, about the phone bill.`];
    if (p.past && p.soon) t.push(`Your balance is ${money(p.balance)}. ${money(p.past)} of that is past due (${why(p)}), and ${money(p.soon)} is due ${md(next[0].due)}.`);
    else if (p.past) t.push(`Your balance is ${money(p.balance)}, past due for ${why(p)}.`);
    else t.push(`Your ${money(p.soon)} for ${next[0].m ? mon(next[0].m) : next[0].note || "the phone bill"} is due ${md(next[0].due)}.`);
    t.push(`Could you ${p.direct ? "pay it to T-Mobile" : /^venmo$/i.test(d.how) ? "Venmo me" : "send it" + (d.how ? " by " + d.how : "")} when you get a chance? If you already paid some of this, let me know and I'll fix it. Thank you!`);
    return t.join(" ");
  }

  // ---------------- dialogs ----------------
  const field = (label, input, hint) => h("label", {}, label, hint && h("small", { text: hint }), input);
  function form(title, fields, save, extra) {
    const err = h("p", { class: "err", role: "alert", hidden: true }), ok = h("button", { class: "btn main", type: "submit", text: "Save" });
    const f = h("form", { onsubmit: async (e) => { e.preventDefault(); ok.disabled = true; err.hidden = true; try { const t = await save(Object.fromEntries(new FormData(f))); dlg.close(); if (t) toast(t); } catch (x) { if (x.message !== "signin") { err.textContent = x.message; err.hidden = false; } } ok.disabled = false; } },
      fields, err, h("div", { class: "foot" }, ok, h("button", { class: "btn", type: "button", text: "Cancel", onclick: () => dlg.close() }), extra));
    put(dlg, h("h2", { id: "dlgT", text: title }), f); if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
  }
  // Deleting asks a second tap on the same button
  function twice(label, sure, fn) { let armed = false; const b = h("button", { class: "txt bad", type: "button", text: label, onclick: async () => { if (!armed) { armed = true; b.textContent = sure; setTimeout(() => { armed = false; b.textContent = label; }, 4000); return; } try { await fn(); dlg.close(); } catch (e) { toast(e.message); } } }); return b; }
  const dollars = (name, value, o) => h("input", Object.assign({ name, type: "number", inputmode: "decimal", step: "0.01", value: value == null ? "" : value }, o));
  function pay(p) {
    form(`Payment from ${p.name}`, [h("div", { class: "two" }, field("Amount", dollars("amt", p.balance > 0 ? p.monthly || "" : p.monthly || "", { min: "0.01", required: true })), field("Date", h("input", { name: "d", type: "date", value: S.data.today, max: S.data.today, required: true }))),
      field("How", h("select", { name: "how" }, ["Venmo", "Zelle", "Cash", "Check", "Paid T-Mobile directly", "Other"].map((x) => h("option", { text: x, selected: p.direct && x === "Paid T-Mobile directly" }))))],
    async (v) => { await api("POST", "/pay", Object.assign({ p: p.id }, v)); return `${money(Number(v.amt))} from ${p.name} saved.`; });
  }
  function charge(p) {
    form(`Extra charge for ${p.name}`, [h("div", { class: "two" }, field("Amount", dollars("amt", "", { required: true }), "Minus takes money off"), field("Due", h("input", { name: "d", type: "date", value: S.data.today, required: true }), "Date")), field("What for", h("input", { name: "note", maxlength: 120, placeholder: "New phone, old balance, roaming" }))],
      async (v) => { await api("POST", "/extra", Object.assign({ p: p.id }, v)); return "Saved."; });
  }
  function edit(p) {
    const now = S.data.today.slice(0, 7), had = p && p.monthly != null;
    form(p ? p.name : "Add a person", [field("Name", h("input", { name: "name", value: p ? p.name : "", maxlength: 60, required: true })),
      h("div", { class: "two" }, field("Pays each month", dollars("amt", p && p.monthly, { min: "0", placeholder: "Not set" }), "For all their lines"), field("Counting from", h("input", { name: "since", type: "month", value: p ? p.since : now, max: now, required: true }), "First month they owe")),
      had && h("label", { class: "chk" }, h("input", { type: "checkbox", name: "all" }), "A new amount also changes past months"),
      h("label", { class: "chk" }, h("input", { type: "checkbox", name: "direct", checked: p && p.direct }), "Pays T-Mobile directly, not me"),
      field("Cell number", h("input", { name: "cell", type: "tel", value: p && p.cell ? num(p.cell) : "", autocomplete: "off" }), "For texting. Leave it empty to pick them in your phone."),
      field("Email", h("input", { name: "email", type: "email", value: p ? p.email : "", autocomplete: "off" })),
      field("Note to yourself", h("input", { name: "note", value: p ? p.note || "" : "", maxlength: 300 }))],
    async (v) => { v.all = !!v.all; v.direct = !!v.direct; await (p ? api("PATCH", "/person/" + p.id, v) : api("POST", "/person", v)); return "Saved."; },
    p && twice("Remove", `Remove ${p.name} and their payments?`, () => api("DELETE", "/person/" + p.id)));
  }
  function line(l) {
    const opts = [["", "Nobody yet"], ["me", "Me"], ...S.data.people.map((p) => [p.id, p.name])];
    form(l ? "Line " + num(l.num) : "Add a line", [field("Number", h("input", { name: "num", type: "tel", value: l ? (l.num.length === 10 ? num(l.num) : l.num) : "", required: true }), "Full number or last four digits"), field("Who uses it", h("input", { name: "who", value: l ? l.who : "", maxlength: 60 })),
      h("div", { class: "two" }, field("Who pays", h("select", { name: "payer" }, opts.map(([v, t]) => h("option", { value: v, text: t, selected: l && l.payer === v })))), field("Status", h("select", { name: "state" }, [["on", "Active"], ["check", "Need to check"], ["off", "Canceled"]].map(([v, t]) => h("option", { value: v, text: t, selected: l && l.state === v }))))),
      field("Note", h("input", { name: "note", value: l ? l.note || "" : "", maxlength: 160 }))],
    async (v) => { await (l ? api("PATCH", "/line/" + l.id, v) : api("POST", "/line", v)); return "Saved."; }, l && twice("Delete", "Delete this line?", () => api("DELETE", "/line/" + l.id)));
  }
  function setup() {
    const d = S.data;
    form("Settings", [h("div", { class: "two" }, field("Due day", h("input", { name: "due", type: "number", min: 1, max: 28, value: d.due, required: true }), "Each month"), field("Your name", h("input", { name: "me", value: d.me, maxlength: 40 }), "In reminders")), field("How people pay you", h("input", { name: "how", value: d.how, maxlength: 80 }), "For example Venmo, or Zelle at your number")],
      async (v) => { await api("PUT", "/setup", v); return "Saved."; });
  }
  // One person or everyone. Each message has only that person's own balance.
  function remind(list) {
    const d = S.data, boxes = {}, marks = {};
    const done = (p, t) => { marks[p.id].textContent = t; };
    const log = (p, via, t) => { done(p, t); api("POST", "/sent", { p: p.id, via }).catch((e) => toast(e.message)); };
    const mail = async (ps, btn) => {
      btn.disabled = true;
      try { const r = await api("POST", "/email", { items: ps.map((p) => ({ id: p.id, text: boxes[p.id].value })) }); for (const x of r.results) { const p = ps.find((q) => q.id === x.id); if (x.ok) done(p, "Emailed ✓"); else toast(`${p.name}: ${x.why}`); } }
      catch (e) { toast(e.message); } btn.disabled = false;
    };
    const withMail = list.filter((p) => p.email), all = list.length > 1;
    const sms = (p) => h("a", { class: "btn main", href: "#", text: "Text", onclick: (e) => { e.currentTarget.href = `sms:${p.cell ? "+1" + p.cell : ""}?body=${encodeURIComponent(boxes[p.id].value)}`; log(p, "text", "Opened in Messages ✓"); } });
    put(dlg, h("h2", { id: "dlgT", tabindex: "-1", autofocus: true, text: all ? "Remind everyone who owes" : `Remind ${list[0].name}` }),
      h("p", { text: all ? "Each person sees only their own balance. Text opens your Messages app with the words filled in, so you press send." : "Text opens your Messages app with the words filled in, so you press send." }),
      all && d.canEmail && withMail.length > 1 && h("button", { class: "btn", type: "button", text: `Email all ${withMail.length} who have an address`, onclick: (e) => mail(withMail, e.currentTarget) }),
      list.map((p) => {
        boxes[p.id] = h("textarea", { "aria-label": "Message to " + p.name, value: message(p) }); marks[p.id] = h("span", { class: "done", role: "status" });
        return h("section", { class: "msg" }, h("div", { class: "msg-h" }, h("b", { text: `${p.name}, ${money(p.balance)}` }), marks[p.id]), boxes[p.id],
          h("div", { class: "acts" }, sms(p), p.email && d.canEmail && h("button", { class: "btn", type: "button", text: "Email", onclick: (e) => mail([p], e.currentTarget) }),
            h("button", { class: "btn", type: "button", text: "Copy", onclick: async () => { try { await navigator.clipboard.writeText(boxes[p.id].value); log(p, "copy", "Copied ✓"); } catch { boxes[p.id].select(); toast("Press and hold to copy."); } } })),
          !p.cell && h("p", { text: `No cell number saved, so you'll pick ${p.name} in Messages.` }));
      }), h("div", { class: "foot", style: "margin-top:18px" }, h("button", { class: "btn", type: "button", text: "Done", onclick: () => dlg.close() })));
    if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
  }

  // ---------------- the page ----------------
  function card(p) {
    const d = S.data, L = d.lines.filter((l) => l.payer === p.id && l.state !== "off"), lastPay = d.pays.filter((x) => x.p === p.id).sort((a, b) => b.d.localeCompare(a.d))[0], lastSent = d.sent.filter((x) => x.p === p.id).slice(-1)[0];
    const bal = h("div", { class: "bal n" + (!p.set ? "" : p.past ? " late" : p.balance <= 0 ? " ok" : "") }, !p.set && !p.rows.length ? "—" : p.balance === 0 ? "Paid up" : money(Math.abs(p.balance)), h("small", { text: !p.set && !p.rows.length ? "no amount set" : p.balance < 0 ? "paid ahead" : p.balance === 0 ? "" : p.past ? "owes you" : "due " + md(open(p)[0].due) }));
    const say = !p.set ? null : p.past && p.soon ? `${money(p.past)} is past due, for ${why(p)}. ${money(p.soon)} more is due ${md(open(p).find((r) => r.due >= d.today).due)}.` : p.past ? `Past due for ${why(p)}.` : null;
    const ms = p.rows.filter((r) => r.m).slice(-13);
    const hist = d.pays.filter((x) => x.p === p.id).map((x) => ({ d: x.d, w: x.how || "Payment", s: x.note, a: x.amt, del: "/pay/" + x.id, n: "payment" })).concat(d.extra.filter((x) => x.p === p.id).map((x) => ({ d: x.d, w: x.note, a: -x.amt, del: "/extra/" + x.id, n: "charge" }))).concat(d.sent.filter((x) => x.p === p.id).map((x) => ({ d: x.d, w: { text: "Texted", email: "Emailed", copy: "Message copied" }[x.via], del: "/sent/" + x.id, n: "reminder" }))).sort((a, b) => b.d.localeCompare(a.d));
    return h("article", { class: "who" },
      h("div", { class: "who-h" }, h("div", {}, h("h3", { text: p.name }), h("p", { text: L.map((l) => (l.who && !p.name.startsWith(l.who) ? l.who + " " : "") + num(l.num)).join(", ") || "No line yet" }), p.monthly != null && h("p", { text: `${money(p.monthly)} a month${L.length > 1 ? ` for ${L.length} lines` : ""}` })), bal),
      say && h("p", { class: "state", text: say }),
      h("p", { class: "state", text: [lastPay ? `Last paid ${money(lastPay.amt)} on ${md(lastPay.d)}` : "No payments logged", lastSent && `${{ text: "texted", email: "emailed", copy: "message copied" }[lastSent.via]} ${md(lastSent.d)}`].filter(Boolean).join(", ") + "." }),
      p.note && h("p", { class: "ask", text: p.note }),
      ms.length > 1 && h("ul", { class: "months", "aria-label": "Months covered by payments" }, ms.map((r) => { const st = r.left === 0 ? "" : r.due >= d.today ? "soon" : r.left < r.amt ? "part" : "open"; return h("li", { class: st, "aria-label": `${mon(r.m, { month: "long", year: "numeric" })}: ${{ "": "paid", soon: "not due yet", part: "partly paid", open: "not paid" }[st]}` }, h("i"), mon(r.m, { month: "narrow" })); })),
      h("div", { class: "acts" }, !p.set ? h("button", { class: "btn main", type: "button", text: "Set amount", onclick: () => edit(p) }) : p.balance > 0 && h("button", { class: "btn main", type: "button", text: "Remind", onclick: () => remind([p]) }),
        h("button", { class: "btn", type: "button", text: "Log a payment", onclick: () => pay(p) }), h("button", { class: "txt", type: "button", "aria-expanded": String(!!S.open[p.id]), text: S.open[p.id] ? "Less" : "More", onclick: () => { S.open[p.id] = !S.open[p.id]; render(); } })),
      S.open[p.id] && h("div", { class: "hist" }, hist.length ? hist.map((x) => h("div", { class: "row" }, h("span", { class: "n", text: md(x.d) }), h("span", { class: "w", text: x.w + (x.s ? ". " + x.s : "") }), h("span", { class: "a n" + (x.a > 0 ? " in" : ""), text: x.a == null ? "" : (x.a > 0 ? "+" : "") + money(x.a) }), h("button", { class: "x", type: "button", "aria-label": `Delete the ${x.n} from ${md(x.d)}`, text: "×", onclick: (e) => { const b = e.currentTarget; if (b.dataset.a) return api("DELETE", x.del).then(() => toast("Deleted."), (er) => toast(er.message)); b.dataset.a = 1; b.textContent = "✓"; toast("Tap again to delete it."); setTimeout(() => { delete b.dataset.a; b.textContent = "×"; }, 4000); } }))) : h("p", { text: "Nothing logged yet." }),
        h("div", { class: "acts" }, h("button", { class: "btn", type: "button", text: "Add a charge", onclick: () => charge(p) }), h("button", { class: "btn", type: "button", text: `Edit ${p.name}`, onclick: () => edit(p) }))));
  }
  function render() {
    const d = S.data, owing = d.people.filter((p) => p.set && p.balance > 0).sort((a, b) => b.past - a.past || b.balance - a.balance), rest = d.people.filter((p) => !owing.includes(p)).sort((a, b) => a.set - b.set);
    const total = owing.reduce((n, p) => n + p.balance, 0), past = owing.reduce((n, p) => n + p.past, 0), m = d.today.slice(0, 7), unset = d.people.filter((p) => !p.set);
    const bill = d.bills[m], share = d.people.reduce((n, p) => n + (p.monthly || 0), 0);
    const order = { check: 0, on: 1, off: 2 };
    put($("#main"), h("h1", { text: "Phone bill" }),
      h("div", { class: "owed" }, h("div", {}, h("b", { class: "n", text: money(total) }), h("p", { text: total ? `owed to you${past ? `, ${money(past)} of it past due` : ""}${unset.length ? `. Not counting ${unset.map((p) => p.name).join(" and ")}, who ${unset.length > 1 ? "have" : "has"} no amount yet` : ""}.` : unset.length ? `owed so far. ${unset.map((p) => p.name).join(" and ")} still need${unset.length > 1 ? "" : "s"} an amount.` : "owed to you. Everyone is paid up." })),
        owing.length > 1 && h("button", { class: "btn main", type: "button", text: `Remind all ${owing.length}`, onclick: () => remind(owing) })),
      owing.concat(rest).map(card), h("button", { class: "btn", type: "button", text: "Add a person", onclick: () => edit(null) }),
      h("section", { class: "ph-sec" }, h("div", { class: "ph-sec-h" }, h("h2", { text: `${mon(m)}'s bill` }), h("button", { class: "txt", type: "button", text: bill == null ? "Enter the total" : "Change", onclick: () => form(`${mon(m)}'s bill`, [field("T-Mobile total", dollars("amt", bill, { min: "0" }))], async (v) => { await api("PUT", "/bill", { month: m, amt: v.amt }); return "Saved."; }) })),
        h("div", { class: "bill n" }, h("div", {}, h("span", { text: "T-Mobile total" }), h("span", { text: bill == null ? "Not entered" : money(bill) })), h("div", {}, h("span", { text: "Others should cover" }), h("span", { text: money(share) })), bill != null && h("div", {}, h("span", { text: "Left for you" }), h("span", { text: money(Math.round((bill - share) * 100) / 100) })))),
      h("section", { class: "ph-sec" }, h("div", { class: "ph-sec-h" }, h("h2", { text: "Lines" }), h("button", { class: "txt", type: "button", text: "Add a line", onclick: () => line(null) })),
        d.lines.slice().sort((a, b) => order[a.state] - order[b.state]).map((l) => { const p = l.payer === "me" ? "You" : (d.people.find((x) => x.id === l.payer) || {}).name; return h("button", { class: "line " + l.state, type: "button", onclick: () => line(l) }, h("span", { class: "n", text: num(l.num) }), h("span", {}, h("b", { text: l.who || "Whose is this?" }), l.note && h("small", { text: l.note })), l.state === "off" ? "Canceled" : l.state === "check" ? h("em", { class: "tag", style: "font-style:normal", text: "Check" }) : p ? (p === "You" ? "You pay" : l.who && p.startsWith(l.who) ? "" : p + " pays") : "Nobody pays"); })),
      h("p", { class: "ph-sec" }, `Due on the ${nth(d.due)} each month. `, h("button", { class: "txt", type: "button", text: "Settings", onclick: setup })));
  }
  api("GET", "").then((j) => { S.data = j; render(); }).catch((e) => { if (e.message !== "signin") put($("#main"), h("h1", { text: "Phone bill" }), h("p", { class: "err", text: e.message }), h("button", { class: "btn", text: "Try again", onclick: () => location.reload() })); });
})();
