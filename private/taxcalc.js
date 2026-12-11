// Year-end tax decision calculator (/cpa/calc/<short name>), signed in only.
// Figures live on this device only (localStorage), never in this repo, Notion or the server:
// a fill-in link carries them once in the hash (#d=<base64url JSON>), which never reaches the server.
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const code = (location.pathname.match(/\/cpa\/calc\/([^/]+)/) || [])[1] || "client";
  const KEY = "oggi_taxcalc_" + decodeURIComponent(code).toLowerCase();
  const FIELDS = ["gain", "loss", "ltype", "stock", "gpct", "cash", "xcash", "charity", "st", "lt", "div", "qpct", "mi", "fs", "ss", "rent", "oth", "salt", "med", "hir"];
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; } },
    set(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch {} },
    clear() { try { localStorage.removeItem(KEY); } catch {} },
  };

  // Fill-in link: #d=<base64url JSON>. Save it, then take it out of the address bar.
  if (location.hash.startsWith("#d=")) {
    try {
      const b = location.hash.slice(3).replace(/-/g, "+").replace(/_/g, "/");
      const o = JSON.parse(decodeURIComponent(escape(atob(b))));
      if (o && typeof o === "object") store.set(Object.assign(store.get() || {}, o));
    } catch {}
    history.replaceState(null, "", location.pathname);
  }
  const saved = store.get();
  if (saved) FIELDS.forEach((f) => { if (saved[f] != null && $(f)) $(f).value = saved[f]; });
  $("empty").hidden = !!(saved && (saved.div || saved.st || saved.lt));
  if (saved && saved.name) $("who").textContent = saved.name;

  // Client name from the CPA Clients table, by short name.
  fetch("/api/cpa", { credentials: "same-origin" }).then((r) => (r.ok ? r.json() : null)).then((d) => {
    const c = d && (d.clients || []).find((x) => String(x.short || "").toLowerCase() === decodeURIComponent(code).toLowerCase());
    if (c) { $("who").textContent = c.name; document.title = c.name + " · Tax calculator"; $("back").href = "/cpa/clients/" + encodeURIComponent(code); $("back").textContent = "← " + (c.short || c.name); }
  }).catch(() => {});

  const v = (id) => { const n = parseFloat($(id).value); return isFinite(n) ? n : 0; };
  const m = (n) => (n < 0 ? "−$" : "$") + Math.round(Math.abs(n)).toLocaleString("en-US");
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // 2026 federal figures (verify each year).
  const BR = { S: [[0, .10], [12400, .12], [50400, .22], [105700, .24], [201775, .32], [256225, .35], [640600, .37]],
               J: [[0, .10], [24800, .12], [100800, .22], [211400, .24], [403550, .32], [512450, .35], [768700, .37]] };
  const CG = { S: [49450, 545500], J: [98900, 613700] }, STD = { S: 16100, J: 32200 }, NT = { S: 200000, J: 250000 };
  function ord(x, fs) { let t = 0; const b = BR[fs]; for (let i = 0; i < b.length; i++) { const lo = b[i][0], hi = i + 1 < b.length ? b[i + 1][0] : Infinity; if (x > lo) t += (Math.min(x, hi) - lo) * b[i][1]; } return t; }

  function base() {
    return { fs: $("fs").value, st: v("st"), lt: v("lt"), div: v("div"), q: v("qpct") / 100, mi: v("mi"), ss: v("ss"), rent: v("rent"), oth: v("oth"), salt: v("salt"), med: v("med"), hi: v("hir") / 100,
      gain: v("gain"), loss: v("loss"), ltype: $("ltype").value, stock: v("stock"), gp: v("gpct") / 100, cash: v("cash") + v("xcash") };
  }
  function calc(p) {
    const nst = p.st - (p.ltype === "ST" ? p.loss : 0), nlt = p.lt + p.gain - (p.ltype === "LT" ? p.loss : 0);
    const net = nst + nlt; let stG = 0, ltG = 0, allowed = 0, carry = 0;
    if (net >= 0) { if (nst >= 0 && nlt >= 0) { stG = nst; ltG = nlt; } else if (nst < 0) ltG = net; else stG = net; }
    else { allowed = Math.max(net, -3000); carry = net - allowed; }
    const capIn = net >= 0 ? net : allowed;
    const qd = p.div * p.q, od = p.div - qd;
    const agi = od + qd + capIn + p.ss + p.rent + p.oth;
    const intDed = Math.min(p.mi, Math.max(0, od + stG));
    const cashA = Math.max(0, Math.min(p.cash, 0.6 * agi));
    const stockRoom = Math.max(0, Math.min(0.3 * agi, 0.5 * agi - cashA));
    const stockA = Math.min(p.stock, stockRoom);
    const floor = Math.max(0, 0.005 * agi);
    const char = Math.max(0, cashA + stockA - floor);
    const cfwd = p.cash + p.stock - cashA - stockA;
    const item = intDed + p.salt + p.med + char;
    const ded = Math.max(item, STD[p.fs]);
    const taxable = Math.max(0, agi - ded);
    const pref = Math.min(taxable, qd + ltG), ot = taxable - pref;
    const [t0, t15] = CG[p.fs];
    const z = Math.max(0, Math.min(taxable, t0) - ot), f = Math.max(0, Math.min(taxable, t15) - Math.max(ot, t0)), tw = Math.max(0, pref - z - f);
    const fed = ord(ot, p.fs) + 0.15 * f + 0.20 * tw;
    const nii = Math.max(0, od + qd + Math.max(0, net) + Math.max(0, p.rent) - intDed);
    const niit = 0.038 * Math.max(0, Math.min(nii, agi - NT[p.fs]));
    const hiT = (ot + Math.min(qd, pref)) * p.hi + Math.max(0, pref - qd) * Math.min(p.hi, 0.0725);
    return { nst, nlt, net, allowed, carry, agi, cashA, stockRoom, stockA, floor, char, cfwd, taxable, fed, niit, hiT, total: fed + niit + hiT };
  }
  function room(p) {
    const t0 = calc(Object.assign({}, p, { gain: 0 })).total; let lo = 0, hi = 3000000;
    if (calc(Object.assign({}, p, { gain: hi })).total - t0 <= 50) return hi;
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (calc(Object.assign({}, p, { gain: mid })).total - t0 <= 50) lo = mid; else hi = mid; }
    return Math.floor(lo / 1000) * 1000;
  }
  const rows = (el, list) => { el.innerHTML = list.map(([a, b, k]) => "<div" + (k ? ' class="k"' : "") + ">" + esc(a) + "</div><div" + (k ? ' class="k"' : "") + ">" + esc(b) + "</div>").join(""); };

  function draw() {
    const p = base(), r = calc(p), none = Object.assign({}, p, { gain: 0, loss: 0, stock: 0, cash: v("cash") }), r0 = calc(none);
    const who = $("charity").value;
    const gRoom = room(Object.assign({}, p, { gain: 0 }));
    $("hT").textContent = m(r.total);
    $("hD").textContent = (r.total - r0.total > 0 ? "+" : "") + m(r.total - r0.total);
    $("hR").textContent = m(Math.max(0, gRoom - p.gain));
    $("gainH").textContent = "Free room before this sale: " + m(gRoom) + ". Gains above that are taxed.";
    $("stockH").textContent = "Room for stock gifts this year: " + m(r.stockRoom) + ".";
    rows($("choiceRows"), [["Gain taken on long-term stock", m(p.gain)], ["Losses sold (" + (p.ltype === "ST" ? "short-term" : "long-term") + ")", m(p.loss)],
      ["Stock given to " + who, m(p.stock)], ["Cash given so far", m(v("cash"))], ["More cash by Dec 31", m(v("xcash"))]]);
    rows($("capRows"), [["Net short-term after plan", m(r.nst)], ["Net long-term after plan", m(r.nlt)], ["Net capital gain (loss)", m(r.net), true],
      ["Loss used against other income (cap $3,000)", m(r.allowed)], ["Loss carried to next year", m(r.carry)],
      ["Estimated AGI", m(r.agi)], ["Taxable income", m(r.taxable)], ["Federal tax", m(r.fed)], ["Net investment income tax (3.8%)", m(r.niit)], ["Hawaii tax (est.)", m(r.hiT)]]);
    const avail = Math.max(0, r.stockRoom - p.stock);
    rows($("donRows"), [["Cash given so far", m(v("cash"))], ["More cash planned", m(v("xcash"))],
      ["Stock gift limit (30% of AGI, within 50% with cash)", m(r.stockRoom)], ["Stock planned", m(p.stock)],
      ["Still available for stock this year", m(avail), true], ["First 0.5% of AGI not deductible (from 2026)", m(r.floor)],
      ["Gifts deducted this year", m(r.char)], ["Carried forward (5 years)", m(r.cfwd)]]);
    const mx = Math.max(r.stockRoom + r.cashA, p.stock + r.cashA, 1), bar = $("donBar");
    bar.querySelector("i").style.width = (r.cashA / mx) * 100 + "%";
    const u = bar.querySelector("u"); u.style.left = (r.cashA / mx) * 100 + "%"; u.style.width = (Math.min(p.stock, r.stockRoom) / mx) * 100 + "%";

    const g = p.stock * p.gp, noGift = Object.assign({}, p, { stock: 0 }), rNo = calc(noGift), rSell = calc(Object.assign({}, noGift, { gain: p.gain + g }));
    const top = g * (0.20 + 0.038 + 0.0725), thisYr = rSell.total - rNo.total, dedV = rNo.total - r.total;
    $("sInh").textContent = m(top);
    $("sInhT").textContent = "Tax on " + m(g) + " of gain if those shares were sold in a normal year (20% + 3.8% + Hawaii 7.25%). Sold this year instead: " + m(thisYr) + ", because this year's losses soak up gains.";
    $("sAct").textContent = m(dedV + thisYr);
    $("sActT").textContent = "The gift lowers this year's tax by " + m(dedV) + ", plus " + m(thisYr) + " of tax on gain never owed because the shares go straight to " + who + ".";

    const sc = [], add = (n, pp, me) => { const x = calc(pp); sc.push("<tr" + (me ? ' class="me"' : "") + "><td>" + esc(n) + "</td><td>" + m(pp.gain) + "</td><td>" + m(pp.stock) + "</td><td>" + m(x.total) + "</td><td>" + m(x.total - r0.total) + "</td><td>" + m(x.carry) + "</td></tr>"); };
    add("Do nothing more", none);
    add("Take gains up to the free room", Object.assign({}, none, { gain: room(none) }));
    const lim = Math.round(calc(none).stockRoom), maxGift = Object.assign({}, none, { stock: lim });
    add("Give stock up to the limit", maxGift);
    add("Give max stock, then free gains", Object.assign({}, maxGift, { gain: room(maxGift) }));
    add("This plan", p, true);
    $("scen").innerHTML = sc.join("");

    const s = [];
    if (p.gain > 0) s.push("Sell long-term winners (held over one year) to realize about " + m(p.gain) + " of gain. He can buy them back the same day: the wash-sale rule only stops losses, and the new cost basis is higher.");
    if (p.gain > gRoom) s.push(m(p.gain - gRoom) + " of that gain is above the free room and is taxed. Trim the sale or pair it with loss sales.");
    if (r.net > 0) { const st = r.nst > 0; s.push("Sell losing " + (st ? "short-term" : "long-term") + " positions worth about " + m(r.net) + " in losses to offset the remaining gain" + (st ? " (short-term gain is taxed at ordinary rates, so offset it first)" : "") + ". Do not buy the same or a substantially identical holding within 30 days before or after, or the loss is disallowed."); }
    else if (p.loss > 0) s.push("The " + m(p.loss) + " loss sale saves nothing this year: losses already exceed gains, so it only adds to the carryforward. Skip it unless he wants out of those positions.");
    if (r.net < 0 && gRoom - p.gain >= 1000) s.push("About " + m(gRoom - p.gain) + " of gain can still be taken at no extra tax this year: sell more long-term winners and buy back to step up basis.");
    if (r.carry < 0) s.push(m(-r.carry) + " of loss carries to next year as a " + (r.nst < 0 ? "short-term" : "long-term") + " loss.");
    if (p.stock > 0) {
      s.push("Transfer " + m(p.stock) + " of long-term shares with the lowest basis directly from the brokerage to " + who + ". Do not sell them first. Start the transfer by Dec 22 so it lands by Dec 31.");
      s.push("Get a written receipt from " + who + " showing the shares, the date and that nothing was received in return. File Form 8283, Section A (publicly traded stock, no appraisal).");
    }
    if (p.stock > r.stockRoom) s.push(m(p.stock - r.stockRoom) + " of stock is over this year's limit and carries forward up to 5 years.");
    else if (avail > 1000 && p.stock > 0) s.push("He could give up to " + m(avail) + " more stock this year within the limit.");
    if (v("xcash") > 0) s.push("Give the extra " + m(v("xcash")) + " cash to " + who + " by Dec 31 and keep the receipt.");
    if (!s.length) s.push("No action chosen yet: move a slider.");
    s.push("After the December brokerage statements arrive, run the final numbers in an Axcess projection.");
    $("steps").innerHTML = s.map((t) => "<li>" + esc(t) + "</li>").join("");
    $("foot").textContent = "Prepared " + new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) + " by Barayuga CPA. 2026 federal brackets (" + (p.fs === "S" ? "single" : "married joint") + "), $3,000 capital loss cap, 0.5% charitable floor, 30% stock limit, investment interest limited to investment income. Hawaii uses one rate plus the 7.25% cap on capital gains. Estimates, not a filed return.";
  }

  function save() { const o = store.get() || {}; FIELDS.forEach((f) => { o[f] = $(f).value; }); store.set(o); }
  [["gain", "gainR"], ["loss", "lossR"], ["stock", "stockR"]].forEach(([a, b]) => {
    $(b).addEventListener("input", () => { $(a).value = $(b).value; draw(); save(); });
    $(a).addEventListener("input", () => { $(b).value = $(a).value; });
  });
  document.querySelectorAll("#ctl input, #ctl select").forEach((e) => e.addEventListener("input", () => { draw(); save(); }));
  ["gain", "loss", "stock"].forEach((a) => { $(a + "R").value = $(a).value; });
  draw();

  $("bpdf").addEventListener("click", () => window.print());
  $("bpng").addEventListener("click", () => {
    if (!window.html2canvas) return;
    const ctl = $("ctl"), prt = document.querySelectorAll(".prt-only");
    ctl.style.display = "none"; prt.forEach((e) => (e.style.display = "block"));
    html2canvas($("rep"), { scale: 2, backgroundColor: "#ffffff" }).then((c) => {
      const a = document.createElement("a");
      a.download = ($("who").textContent || "Tax calculator").replace(/[^\w .-]+/g, "") + " decisions.png";
      a.href = c.toDataURL("image/png"); a.click();
    }).finally(() => { ctl.style.display = ""; prt.forEach((e) => (e.style.display = "")); });
  });
  $("breset").addEventListener("click", () => {
    if (!$("breset").dataset.sure) { $("breset").dataset.sure = "1"; $("breset").textContent = "Tap again to clear"; setTimeout(() => { delete $("breset").dataset.sure; $("breset").textContent = "Clear figures"; }, 3000); return; }
    store.clear(); location.reload();
  });
})();
