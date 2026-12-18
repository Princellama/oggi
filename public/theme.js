/* Oggi theme: runs in <head> so the right theme is set before the page draws. */
(function () {
  var KEY = "oggi-theme", root = document.documentElement;
  var mq = window.matchMedia ? matchMedia("(prefers-color-scheme: dark)") : null;
  function saved() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function current() { return saved() || (mq && mq.matches ? "dark" : "light"); }
  var SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  function paint() {
    var t = current(); root.dataset.theme = t;
    var m = document.querySelector('meta[name="theme-color"]');
    if (m && !document.body?.classList.contains("vice")) m.setAttribute("content", t === "dark" ? "#181816" : "#F9F9F7");
    document.querySelectorAll(".theme-btn").forEach(function (b) {
      b.innerHTML = t === "dark" ? SUN : MOON;
      b.setAttribute("aria-label", t === "dark" ? "Switch to light mode" : "Switch to dark mode");
      b.title = b.getAttribute("aria-label");
    });
  }
  window.oggiTheme = { set: function (t) { try { localStorage.setItem(KEY, t); } catch (e) {} paint(); }, get: current };
  paint();
  if (mq && mq.addEventListener) mq.addEventListener("change", function () { if (!saved()) paint(); });
  function addButton() {
    if (document.querySelector(".theme-btn") || document.body.classList.contains("mc-screen")) return;
    var b = document.createElement("button"); b.type = "button"; b.className = "theme-btn";
    var host = document.querySelector(".nav, [data-theme-slot]");
    if (host) host.appendChild(b); else { b.classList.add("float"); document.body.appendChild(b); }
    b.addEventListener("click", function () { window.oggiTheme.set(current() === "dark" ? "light" : "dark"); });
    paint();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addButton); else addButton();
})();
