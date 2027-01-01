// Cache the app shell so the brief opens with a weak signal.
// The brief data itself is cached by the page (last good copy), never here.
const SHELL = "oggi-shell-v95";
const FILES = ["/", "/index.html", "/styles.css", "/theme.css", "/theme.js", "/app.js", "/fonts/fraunces-latin-600-normal.woff2", "/icons/icon.svg", "/manifest.webmanifest", "/medicare", "/medicare.css", "/medicare-app.js", "/medicare-data.js", "/medicare-present.js", "/flown", "/flown.css", "/flown-app.js", "/cpa", "/cpa.css", "/cpa-app.js", "/italian", "/italian.css", "/italian-app.js", "/italian-freq.json", "/feeding", "/feeding.css", "/feeding-app.js", "/coach", "/coach.css", "/coach-app.js", "/icons/roger.svg", "/fit", "/fit.css", "/fit-app.js", "/fit-data.js", "/icons/london.svg", "/icons/loris.svg", "/typewriter.js", "/curious", "/heygrok.css", "/heygrok-voice.js", "/heygrok-labs.js", "/heygrok-webb.js", "/heygrok-clouds.js", "/heygrok-keys.js", "/heygrok-inspire.js", "/heygrok-board.js", "/parli.css", "/parli-app.js", "/parli-pictures.js", "/meow.css", "/meow-app.js", "/coin", "/coin.css", "/coin-app.js", "/icons/covey.svg", "/phone", "/phone.css", "/phone-app.js"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/") || url.pathname.startsWith("/v/")) return; // always live
  // network first, cache as fallback
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match(url.pathname.startsWith("/medicare") ? "/medicare" : url.pathname.startsWith("/flown") ? "/flown" : url.pathname.startsWith("/cpa") ? "/cpa" : url.pathname.startsWith("/italian") ? "/italian" : url.pathname.startsWith("/feeding") ? "/feeding" : url.pathname.startsWith("/fit") ? "/fit" : url.pathname.startsWith("/phone") ? "/phone" : url.pathname.toLowerCase().startsWith("/curious") ? "/curious" : "/index.html")))
  );
});
