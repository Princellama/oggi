/* Curious Conversations labs for the Dec 29-30 talks on codes, added to window.ParliPictures. Loads after heygrok-clouds.js.
   curve: hop along an elliptic curve, then try to work out how many hops a secret took on a small curve with clock arithmetic.
   pad: a one-time pad whose scrambled text fits every message, and what happens when the same key is used twice.
   padlock: multiply two primes, then try to un-mix the answer by dividing.
   shor: fold the repeating rhythm of a^x mod n until it lines up, and the factors fall out.
   behave: move from dot to dot and see how a person's path differs from a bot's.
   Each is { draw, thumb(canvas), loop(canvas) -> stop, mount(el) -> stop }. */
(function () {
  "use strict";
  const P = window.ParliPictures = window.ParliPictures || {};
  const GOLD = "#F2C66D", PALE = "#EDEBE4", DIM = "#9AA2AF", BLUE = "#7EC3E6", ROSE = "#F0A58C", VIOLET = "#B494FF", GREEN = "#6FE0A0", RED = "#FF7A5C";
  const FONT = '13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const still = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const el = (t, a, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(a || {})) { if (n === "text") e.textContent = v; else if (n.startsWith("on")) e.addEventListener(n.slice(2), v); else e.setAttribute(n, v); } e.append(...k); return e; };
  function fit(cv) {
    const w = cv.clientWidth || cv.width || 260, h = cv.clientHeight || cv.height || 260, r = Math.min(3, window.devicePixelRatio || 1);
    if (cv.clientWidth && (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r))) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
    const g = cv.getContext("2d"), s = cv.clientWidth ? r : 1; g.setTransform(s, 0, 0, s, 0, 0); g.clearRect(0, 0, w, h); g.font = FONT; g.lineCap = "round"; return { g, w, h };
  }
  function frame(host, label) {
    const cv = el("canvas", { role: "img", "aria-label": label }), ctl = el("div", { class: "ctl" }), say = el("p", { class: "say", "aria-live": "polite" });
    host.append(el("div", { class: "pic" }, cv, ctl)); ctl.append(say); return { cv, ctl, say };
  }
  function loop(cv, draw) {
    let raf = 0, on = true, t0 = 0, last = -1, seen = true;
    const io = window.IntersectionObserver ? new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && on && !raf) raf = requestAnimationFrame(tick); }) : null;
    function tick(now) { raf = 0; if (!on) return; if (!t0) t0 = now; if (now - last > 40) { last = now; draw((now - t0) / 1000); } if (seen && !still()) raf = requestAnimationFrame(tick); }
    if (io) io.observe(cv); raf = requestAnimationFrame(tick); return () => { on = false; cancelAnimationFrame(raf); if (io) io.disconnect(); };
  }
  const chip = (text, on, onclick) => el("button", { type: "button", text, "aria-pressed": String(!!on), onclick });
  const row = (...k) => el("div", { class: "r" }, ...k);
  const dot = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const line = (g, pts, c, w, dash) => { g.strokeStyle = c; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); g.setLineDash([]); };
  const bold = (n) => `600 ${n}px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  const rnd = (n) => { const u = new Uint32Array(1); crypto.getRandomValues(u); return u[0] % n; };
  const gcd = (a, b) => b ? gcd(b, a % b) : a;

  // =================== curve ===================
  // The smooth picture: y² = x³ − 3x + 2.25 with P at x = −1.4. The secret: y² = x³ + 4x + 4 mod 67, which has 61 points
  // counting the point at infinity. 61 is prime, so P = (0, 2) reaches all 60 others before it comes home.
  const A = -3, B = 2.25, P0 = [-1.4, Math.sqrt((-1.4) ** 3 + 4.2 + B)];
  function addSmooth(p, q) { const l = p === q ? (3 * p[0] ** 2 + A) / (2 * p[1]) : (q[1] - p[1]) / (q[0] - p[0]), x = l * l - p[0] - q[0]; return [x, l * (p[0] - x) - p[1]]; }
  const HOPS = [P0]; HOPS.push(addSmooth(P0, P0)); while (HOPS.length < 8) HOPS.push(addSmooth(HOPS[HOPS.length - 1], P0));
  const M = 67, mod = (v) => ((v % M) + M) % M, inv = (v) => { let r = 1, b = mod(v), e = M - 2; while (e) { if (e & 1) r = r * b % M; b = b * b % M; e >>= 1; } return r; };
  const DOTS = [[0, 2]]; for (let k = 2; k <= 60; k++) { const p = DOTS[k - 2], q = DOTS[0], l = k === 2 ? mod((3 * p[0] * p[0] + 4) * inv(2 * p[1])) : mod((p[1] - q[1]) * inv(p[0] - q[0])), x = mod(l * l - p[0] - q[0]); DOTS.push([x, mod(l * (p[0] - x) - p[1])]); }
  // n = the hop being made (from n·P to (n+1)·P), k = how far along that hop is, 0 to 1
  function drawSmooth(cv, n, k, small) {
    const { g, w, h } = fit(cv), pad = small ? 8 : 16, x = (v) => pad + (v + 2.5) / 6.5 * (w - 2 * pad), y = (v) => h / 2 - v / 6.4 * (h / 2 - pad);
    line(g, [[x(-2.5), y(0)], [x(4), y(0)]], "rgba(237,235,228,.18)", 1);
    const top = [], bot = []; for (let i = 0; i <= 260; i++) { const v = -2.027279 + (i / 260) ** 2 * 6, f = v ** 3 + A * v + B; if (f > -1e-5) { const s = Math.sqrt(Math.max(0, f)); top.push([x(v), y(s)]); bot.push([x(v), y(-s)]); } }
    line(g, bot.reverse().concat(top), BLUE, small ? 2 : 2.5);
    const at = (p) => [x(p[0]), y(p[1])], cur = HOPS[n - 1], nx = HOPS[n];
    for (let i = 1; i < n - 1; i++) dot(g, ...at(HOPS[i]), small ? 2.5 : 4, "rgba(240,165,140,.55)");
    if (nx && k > 0) {
      const third = [nx[0], -nx[1]], a1 = ease(k / .5), a2 = ease((k - .55) / .4);
      const pts = [cur, HOPS[0], third].sort((p, q) => p[0] - q[0]), lo = pts[0], hi = pts[2], sl = (third[1] - cur[1]) / (third[0] - cur[0]), L0 = lo[0] - .25, L1 = hi[0] + .25;
      line(g, [[x(L0), y(cur[1] + sl * (L0 - cur[0]))], [x(L0 + (L1 - L0) * a1), y(cur[1] + sl * (L0 + (L1 - L0) * a1 - cur[0]))]], GOLD, small ? 1.2 : 1.6);
      if (a1 >= 1) { dot(g, ...at(third), small ? 2.5 : 4, PALE); line(g, [at(third), [x(third[0]), y(third[1] + (nx[1] - third[1]) * a2)]], VIOLET, small ? 1.2 : 1.6, [4, 4]); }
      if (a2 >= 1) dot(g, ...at(nx), small ? 4.5 : 7, ROSE);
    }
    if (n > 1) dot(g, ...at(cur), small ? 4 : 6, ROSE); dot(g, ...at(HOPS[0]), small ? 4 : 6, GOLD);
    if (small) return; g.font = bold(14); g.textAlign = "left"; g.fillStyle = GOLD; g.fillText("P", at(HOPS[0])[0] - 18, at(HOPS[0])[1] - 10);
    const lab = (p, m) => { const [a, b] = at(p); g.fillStyle = ROSE; g.fillText(m + "P", a > w - 50 ? a - 34 : a + 11, Math.max(16, Math.min(h - 8, b + (p[1] > 0 ? -9 : 18)))); };
    if (nx && k >= .95) lab(nx, n + 1); else if (n > 1) lab(cur, n); g.font = FONT;
  }
  // secret = where Q is; k = hops made so far
  function drawDots(cv, k, secret, small) {
    const { g, w, h } = fit(cv), pad = small ? 10 : 16, s = Math.min((w - 2 * pad) / (M - 1), (h - 2 * pad) / (M - 1)), sx = small ? s : (w - 2 * pad) / (M - 1), x0 = small ? (w - s * (M - 1)) / 2 : pad, X = (p) => x0 + p[0] * sx, Y = (p) => h - (h - s * (M - 1)) / 2 - p[1] * s;
    for (const p of DOTS) dot(g, X(p), Y(p), small ? 1.7 : 2.6, "rgba(126,195,230,.55)");
    const from = Math.max(0, k - 12); for (let i = from; i < k - 1; i++) { g.globalAlpha = .12 + .6 * (i - from + 1) / Math.max(1, k - 1 - from); line(g, [[X(DOTS[i]), Y(DOTS[i])], [X(DOTS[i + 1]), Y(DOTS[i + 1])]], VIOLET, 1.2); } g.globalAlpha = 1;
    if (secret) { const q = DOTS[secret - 1]; g.strokeStyle = ROSE; g.lineWidth = 2; g.beginPath(); g.arc(X(q), Y(q), small ? 6 : 10, 0, 7); g.stroke(); dot(g, X(q), Y(q), small ? 2.5 : 4, ROSE); if (!small) { g.font = bold(14); g.fillStyle = ROSE; g.textAlign = X(q) > w - 40 ? "right" : "left"; g.fillText("Q", X(q) + (X(q) > w - 40 ? -14 : 14), Y(q) + 5); } }
    const c = DOTS[k - 1], P1 = DOTS[0]; dot(g, X(c), Y(c), small ? 3.5 : 5.5, k === secret ? GREEN : VIOLET); dot(g, X(P1), Y(P1), small ? 3.5 : 5, GOLD);
    if (!small) { g.font = bold(14); g.fillStyle = GOLD; g.textAlign = "left"; g.fillText("P", X(P1) + 10, Y(P1) - 6); g.font = FONT; }
  }
  P.curve = {
    draw: drawSmooth, drawDots,
    thumb: (cv) => drawSmooth(cv, 1, 1, true),
    loop: (cv) => loop(cv, (t) => { const q = t % 14, n = 1 + Math.floor(q / 2); drawSmooth(cv, n, Math.min(1, (q % 2) / 1.5), true); }),
    mount(host) {
      const { cv, ctl, say } = frame(host, "An elliptic curve with a point hopping along it");
      let mode = "smooth", n = 1, anim = 1, first = true, secret = 0, k = 1, auto = false, tick = 0;
      const tabs = row(), acts = row(), lab = el("span"), r = el("input", { type: "range", min: 1, max: 60, step: 1, value: 1, "aria-label": "Your guess for the number of hops", oninput: () => { k = +r.value; auto = false; tell(); } }), sl = el("label", {}, lab, r);
      function fresh() { let s; do s = 8 + rnd(50); while (s === secret); secret = s; k = 1; r.value = 1; auto = false; tell(); }
      function tell() {
        tabs.replaceChildren(chip("How a hop works", mode === "smooth", () => { mode = "smooth"; tell(); }), chip("Find the secret", mode === "dots", () => { mode = "dots"; if (!secret) fresh(); tell(); }));
        sl.hidden = mode !== "dots";
        if (mode === "smooth") {
          const done = n >= 7 && anim >= 1;
          acts.replaceChildren(el("button", { type: "button", text: done ? "Start over" : "Hop again (add P)", onclick: () => { if (done) { n = 1; first = true; } else if (!first) n = Math.min(7, n + 1); if (!done) { first = false; anim = still() ? 1 : 0; } tell(); } }));
          say.textContent = first ? "P is the public starting point. Tap to make the first hop." : `Draw a line through ${n === 1 ? "P that just grazes the curve" : n + "P and P"}. It meets the curve once more. Flip that point over the middle line and you've landed on ${n + 1}P.`;
        } else {
          lab.textContent = `Your guess: ${k} hop${k > 1 ? "s" : ""}`;
          acts.replaceChildren(el("button", { type: "button", text: auto ? "Stop" : "Try every number", onclick: () => { if (auto) auto = false; else { if (k === secret) fresh(); k = 1; auto = true; } tell(); } }), el("button", { type: "button", text: "New secret", onclick: fresh }));
          say.textContent = k === secret ? `Found it: ${secret} hops, so ${secret} is the private key. This toy curve has only 60 answers to try. A real 256-bit curve has a number of answers 78 digits long.`
            : `Everyone can see P and Q. Only the owner knows how many hops it took. You're at ${k}P, and nothing about where it landed says whether you're close.`;
        }
      }
      ctl.prepend(tabs); ctl.append(sl, acts);
      host.append(el("p", { class: "pic-note", text: "Smooth curve: y² = x³ − 3x + 2.25. Real keys use the same hops with clock arithmetic, where numbers wrap around, so the curve turns into scattered dots. This one is y² = x³ + 4x + 4 on a 67-hour clock. The violet trail shows your last dozen hops." }));
      tell(); return loop(cv, () => { if (mode === "smooth") { if (anim < 1) { anim = Math.min(1, anim + .028); if (anim >= 1) tell(); } drawSmooth(cv, n, first ? 0 : anim); } else { if (auto && ++tick % 3 === 0) { k++; r.value = k; if (k === secret) auto = false; tell(); } drawDots(cv, k, secret); } });
    },
  };

  // =================== pad ===================
  const AZ = "ABCDEFGHIJKLMNOPQRSTUVWXYZ", ix = (c) => AZ.indexOf(c), randKey = (n) => Array.from({ length: n }, () => AZ[rnd(26)]).join("");
  const plus = (m, k) => [...m].map((c, i) => AZ[(ix(c) + ix(k[i])) % 26]).join(""), minus = (c, m) => [...c].map((x, i) => AZ[(ix(x) - ix(m[i]) + 26) % 26]).join("");
  function drawPad(cv, msg, key, small, hot) {
    const { g, w, h } = fit(cv), c = plus(msg, key), n = msg.length, L = small ? 8 : 16, cell = Math.min((w - 2 * L) / n, small ? 60 : 56), x0 = (w - cell * n) / 2, rows = [[msg, GREEN, "message"], [key, GOLD, "secret key"], [c, ROSE, "what everyone sees"]], gap = h / 3;
    rows.forEach(([s, col, name], r) => {
      const y = gap * r + gap * (small ? .5 : .62), bh = Math.min(cell - 4, gap * .56);
      if (!small) { g.font = FONT; g.textAlign = "left"; g.fillStyle = DIM; g.fillText((r === 1 ? "+ " : r === 2 ? "= " : "") + name, x0 + 2, y - bh / 2 - 9); }
      for (let i = 0; i < n; i++) { g.globalAlpha = hot == null || hot >= i ? 1 : .25; g.fillStyle = "rgba(237,235,228,.07)"; g.strokeStyle = col; g.lineWidth = 1.2; g.beginPath(); g.rect(x0 + i * cell + 2, y - bh / 2, cell - 4, bh); g.fill(); g.stroke(); g.fillStyle = col; g.font = bold(Math.round(Math.min(cell * .5, bh * .62))); g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(s[i], x0 + (i + .5) * cell, y + 1); g.textBaseline = "alphabetic"; }
      g.globalAlpha = 1;
    }); g.font = FONT;
  }
  const S = 44, heart = (() => { const m = new Uint8Array(S * S); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const x = (i - S / 2 + .5) / (S * .34), y = -(j - S / 2 - 1) / (S * .34); m[j * S + i] = (x * x + y * y - 1) ** 3 - x * x * y ** 3 < 0 ? 1 : 0; } return m; })();
  const key = (() => { const m = new Uint8Array(S * S); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const d = Math.hypot(i - 11, j - 22); m[j * S + i] = (d < 8 && d > 4) || (Math.abs(j - 22) < 2 && i > 17 && i < 40) || (i > 33 && i < 36 && j >= 22 && j < 30) || (i > 37 && i < 40 && j >= 22 && j < 28) ? 1 : 0; } return m; })();
  const noise = () => { const u = new Uint8Array(S * S); crypto.getRandomValues(u); return u.map((v) => v & 1); }, xor = (a, b) => a.map((v, i) => v ^ b[i]);
  const tile = document.createElement("canvas"); tile.width = tile.height = S;
  function bits(g, m, x, y, s, rgb) { const o = tile.getContext("2d"), im = o.createImageData(S, S); for (let i = 0; i < S * S; i++) { const v = m[i] ? rgb : [20, 18, 30]; im.data.set([...v, 255], i * 4); } o.putImageData(im, 0, 0); g.imageSmoothingEnabled = false; g.drawImage(tile, x, y, s, s); }
  // k1, k2 = the two keys; join 0..1 slides the two scrambled pictures together
  function drawReuse(cv, k1, k2, join, small) {
    const { g, w, h } = fit(cv), c1 = xor(heart, k1), c2 = xor(key, k2), s = Math.min(h - (small ? 16 : 62), (w - (small ? 20 : 48)) / 2), y = (h - s) / 2 - (small ? 0 : 6), a = w / 2 - s - (small ? 4 : 8), b = w / 2 + (small ? 4 : 8), mid = w / 2 - s / 2, e = ease(join);
    if (e < 1) { bits(g, c1, a + (mid - a) * e, y, s, [126, 195, 230]); g.globalAlpha = e > 0 ? .6 : 1; bits(g, c2, b + (mid - b) * e, y, s, [240, 165, 140]); g.globalAlpha = 1; } else bits(g, xor(c1, c2), mid, y, s, [242, 198, 109]);
    if (small) return; g.font = FONT; g.textAlign = "center"; g.fillStyle = DIM; if (e >= 1) g.fillText("one laid over the other", w / 2, y + s + 22); else if (!e) { g.fillText("scrambled picture 1", a + s / 2, y + s + 22); g.fillText("scrambled picture 2", b + s / 2, y + s + 22); }
  }
  const FITS = ["MEETATNOON", "STAYATHOME", "SENDPIZZAS"];
  P.pad = {
    draw: drawPad, drawReuse, noise, plus, minus,
    thumb: (cv) => drawPad(cv, "SECRET", "QKXVBJ", true),
    loop: (cv) => { let k = randKey(6), last = 0; return loop(cv, (t) => { const n = Math.floor(t / 1.1); if (n !== last) { last = n; k = randKey(6); } drawPad(cv, "SECRET", k, true); }); },
    mount(host) {
      const { cv, ctl, say } = frame(host, "A message, a random key and the scrambled result, letter by letter");
      let mode = "fits", secret = FITS[0], k = randKey(10), c = plus(secret, k), pick = secret, same = false, k1 = noise(), k2 = noise(), join = 0, going = false;
      const tabs = row(), acts = row(), inp = el("input", { type: "text", maxlength: 10, value: secret, autocomplete: "off", spellcheck: "false", "aria-label": "Your own message, up to 10 letters", style: "background:#0d0c14;color:#EDEBE4;border:1px solid #5B6470;border-radius:8px;padding:9px 12px;font:inherit;font-size:16px;width:100%;text-transform:uppercase;letter-spacing:.08em" });
      inp.addEventListener("input", () => { const v = inp.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 10); if (!v) return; secret = pick = v; k = randKey(v.length); c = plus(v, k); tell(); });
      const own = el("label", {}, el("span", { text: "Write a secret, up to 10 letters" }), inp);
      const opts = () => { const o = FITS.map((f) => f); if (!o.includes(secret)) o.unshift(secret); return o.filter((f) => f.length === c.length).length > 1 ? o : [secret, ...["HELP", "LLAMA", "SUNSET", "DOLPHIN", "BIRTHDAY", "PINEAPPLE", "GO", "CAT", "A", ...FITS].filter((f) => f.length === c.length && f !== secret)]; };
      function tell() {
        tabs.replaceChildren(chip("Every message fits", mode === "fits", () => { mode = "fits"; tell(); }), chip("Use a key twice", mode === "twice", () => { mode = "twice"; join = 0; going = false; tell(); }));
        own.hidden = mode !== "fits";
        if (mode === "fits") {
          acts.replaceChildren(...opts().map((f) => chip(f, f === pick, () => { pick = f; tell(); })), el("button", { type: "button", text: "New key", onclick: () => { pick = secret; k = randKey(secret.length); c = plus(secret, k); tell(); } }));
          say.textContent = pick === secret ? "Each letter moves forward by its own random amount. A spy sees only the bottom row. Now tap a different message." : `Same bottom row, but with a different key it reads ${pick}. That key is just as likely as the real one, so the spy learns nothing except how long the message is.`;
        } else {
          acts.replaceChildren(chip("A fresh key each", !same, () => { same = false; k1 = noise(); k2 = noise(); join = 0; going = false; tell(); }), chip("Same key twice", same, () => { same = true; k1 = noise(); k2 = k1; join = 0; going = false; tell(); }), el("button", { type: "button", text: join ? "Pull apart" : "Lay one over the other", onclick: () => { if (join) { join = 0; going = false; } else { going = true; join = still() ? 1 : .01; } tell(); } }));
          say.textContent = join < 1 ? (same ? "Two pictures scrambled with the same key. Each still looks like pure noise. Lay one over the other." : "Two pictures, each scrambled with its own random key. Lay one over the other.") : same ? "The noise cancels itself out, and both pictures show through. That's how Venona read Soviet messages: some key pages had been used twice." : "Still noise. With a fresh key each time, comparing messages tells you nothing.";
        }
      }
      ctl.prepend(tabs); ctl.append(own, acts);
      host.append(el("p", { class: "pic-note", text: "A = 0, B = 1 and so on; each key letter is added to the message letter, wrapping past Z. The pictures use the same rule with black and white dots. The keys come from your browser's random number generator, and nothing you type leaves this page." }));
      tell(); return loop(cv, () => { if (mode === "fits") drawPad(cv, pick, minus(c, pick)); else { if (going && join < 1) { join = Math.min(1, join + .025); if (join >= 1) { going = false; tell(); } } drawReuse(cv, k1, k2, join); } });
    },
  };

  // =================== padlock ===================
  const PR = []; for (let i = 101; i < 1000; i += 2) { let ok = true; for (let d = 3; d * d <= i; d += 2) if (i % d === 0) { ok = false; break; } if (ok) PR.push(i); } // the 143 three-digit primes
  function drawLock(cv, p, q, tried, small) {
    const { g, w, h } = fit(cv), cols = small ? 13 : w > 420 ? 24 : 16, rows = Math.ceil(PR.length / cols), top = small ? 8 : 62, cw = (w - (small ? 16 : 32)) / cols, ch = (h - top - (small ? 8 : 12)) / rows, hit = tried > 0 && (PR[tried - 1] === p || PR[tried - 1] === q);
    if (!small) { g.textAlign = "center"; g.font = bold(22); const s = `${p.toLocaleString("en-US")} × ${q.toLocaleString("en-US")} = ${(p * q).toLocaleString("en-US")}`; if (tried >= 0 && !hit) { g.fillStyle = GOLD; g.fillText(`? × ? = ${(p * q).toLocaleString("en-US")}`, w / 2, 32); } else { g.fillStyle = hit ? GREEN : PALE; g.fillText(s, w / 2, 32); } g.font = FONT; g.fillStyle = DIM; g.fillText("Every three-digit prime", w / 2, 52); }
    PR.forEach((v, i) => { const x = (small ? 8 : 16) + (i % cols) * cw, y = top + Math.floor(i / cols) * ch, is = v === p || v === q, show = is && (tried < 0 || i < tried || hit), t = i < tried; g.fillStyle = show ? (tried < 0 ? GOLD : GREEN) : t ? "rgba(255,122,92,.34)" : "rgba(237,235,228,.09)"; g.beginPath(); g.rect(x + 1, y + 1, cw - 2, ch - 2); g.fill(); if (!small && cw > 19) { g.font = '10px Inter, -apple-system, "Segoe UI", sans-serif'; g.textAlign = "center"; g.fillStyle = show ? "#14161C" : "rgba(237,235,228,.6)"; g.fillText(v, x + cw / 2, y + ch / 2 + 3.5); } });
  }
  // How many primes have d digits is about 0.9 × 10^d / (d ln 10). At a trillion divisions a second, how long is that?
  function howLong(d) { const lg = d + Math.log10(.9 / (d * Math.LN10)) - 12; if (lg < -3) return "less than a thousandth of a second"; if (lg < 0) return "less than a second"; const s = 10 ** Math.min(lg, 300), big = lg - Math.log10(3.156e7); if (s < 120) return `about ${Math.round(s)} seconds`; if (s < 7200) return `about ${Math.round(s / 60)} minutes`; if (s < 172800) return `about ${Math.round(s / 3600)} hours`; if (s < 3.156e7 * 2) return `about ${Math.round(s / 86400)} days`; if (big < 6) return `about ${(+(10 ** big).toPrecision(2)).toLocaleString("en-US")} years`; return `a number of years ${Math.floor(big) + 1} digits long. The universe's age has 11`; }
  P.padlock = {
    draw: drawLock,
    thumb: (cv) => drawLock(cv, 577, 811, -1, true),
    loop: (cv) => loop(cv, (t) => { const k = t % 9; drawLock(cv, 577, 811, k < 1.5 ? -1 : Math.min(PR.indexOf(577) + 1, Math.floor((k - 1.5) * 16)), true); }),
    mount(host) {
      const { cv, ctl, say } = frame(host, "Two primes multiplied, above a grid of every three-digit prime"); let a = PR.indexOf(577), b = PR.indexOf(811), tried = -1, run = false;
      const la = el("span"), lb = el("span"), ld = el("span"), size = el("p", { class: "say", style: "min-height:0" }), sl = (get, set, l, name) => el("label", {}, l, el("input", { type: "range", min: 0, max: PR.length - 1, step: 1, value: get, "aria-label": name, oninput: (e) => { set(+e.target.value); tried = -1; run = false; tell(); } }));
      const D = el("input", { type: "range", min: 3, max: 309, step: 1, value: 3, "aria-label": "Digits in each prime", oninput: () => tell() }), go = el("button", { type: "button", onclick: () => { if (run) run = false; else { tried = still() ? Math.min(a, b) + 1 : 0; run = !still(); } tell(); } });
      function tell() {
        const lo = Math.min(a, b); la.textContent = `First secret prime: ${PR[a]}`; lb.textContent = `Second secret prime: ${PR[b]}`; const hit = tried > lo; go.textContent = run ? "Stop" : "Un-mix it";
        say.textContent = tried < 0 ? "Multiplying takes one step. Now hide the two primes and try to get them back from the answer." : hit ? `Found after ${tried} division${tried > 1 ? "s" : ""}: ${PR[lo]} goes in evenly, and the other prime is ${PR[Math.max(a, b)]}.` : "Dividing by one prime after another, looking for one that goes in evenly.";
        const d = +D.value; ld.textContent = `Now give each prime ${d} digits`; size.textContent = `Trying them all, at a trillion divisions a second, takes ${howLong(d)}.` + (d >= 300 ? " That's the size RSA uses today. Cleverer methods exist, but they're still hopeless here." : "");
      }
      ctl.append(sl(a, (v) => { a = v; }, la, "First secret prime"), sl(b, (v) => { b = v; }, lb, "Second secret prime"), row(go), el("label", {}, ld, D), size);
      host.append(el("p", { class: "pic-note", text: "There are exactly 143 three-digit primes, so 142 divisions is the most you'd ever need here. The times count how many primes of each length there are, using the prime number theorem." }));
      tell(); return loop(cv, () => { if (run) { tried++; if (tried > Math.min(a, b)) run = false; tell(); } drawLock(cv, PR[a], PR[b], tried); });
    },
  };

  // =================== shor ===================
  const CASES = [[15, 7], [21, 2], [35, 3], [91, 3]], seq = (n, a, len) => { const s = [1]; while (s.length < len) s.push(s[s.length - 1] * a % n); return s; }, period = (n, a) => { let v = a % n, r = 1; while (v !== 1) { v = v * a % n; r++; } return r; };
  const LEN = 36;
  function drawShor(cv, n, a, fold, small) {
    const { g, w, h } = fit(cv), s = seq(n, a, LEN), L = small ? 8 : 16, base = h - (small ? 8 : 30), top = small ? 10 : 44, bw = (w - 2 * L) / LEN, mx = n - 1; let bad = 0;
    for (let i = 0; i < LEN; i++) { const ok = s[i] === s[i % fold], bh = Math.max(3, s[i] / mx * (base - top)); if (!ok) bad++; if (Math.floor(i / fold) % 2 === 0) { g.fillStyle = "rgba(180,148,255,.09)"; g.fillRect(L + i * bw, top - 6, bw + .5, base - top + 6); } g.fillStyle = i < fold ? VIOLET : ok ? GREEN : RED; g.globalAlpha = i < fold ? 1 : .85; g.fillRect(L + i * bw + bw * .14, base - bh, bw * .72, bh); g.globalAlpha = 1; }
    if (small) return bad; g.font = bold(15); g.textAlign = "left"; g.fillStyle = PALE; g.fillText(`${a} × ${a} × ${a}…, on a ${n}-hour clock`, L, 24); g.font = FONT; g.fillStyle = DIM; g.fillText("start", L, h - 10); g.textAlign = "right"; g.fillText("35 steps later", w - L, h - 10); return bad;
  }
  P.shor = {
    draw: drawShor, period,
    thumb: (cv) => drawShor(cv, 21, 2, 6, true),
    loop: (cv) => loop(cv, (t) => drawShor(cv, 21, 2, [2, 3, 4, 5, 6, 6, 6][Math.floor(t / 1.1) % 7], true)),
    mount(host) {
      const { cv, ctl, say } = frame(host, "Bars showing a repeating pattern of remainders, folded at the length you choose"); let c = 1, fold = 2;
      const tabs = row(), lab = el("span"), r = el("input", { type: "range", min: 1, max: 16, step: 1, value: 2, "aria-label": "Length of the repeat", oninput: () => { fold = +r.value; tell(); } });
      function tell() {
        const [n, a] = CASES[c], R = period(n, a), s = seq(n, a, LEN); let bad = 0; for (let i = 0; i < LEN; i++) if (s[i] !== s[i % fold]) bad++;
        tabs.replaceChildren(...CASES.map(([m], i) => chip("Factor " + m, i === c, () => { c = i; fold = 2; r.value = 2; tell(); }))); lab.textContent = `Repeats every ${fold} step${fold > 1 ? "s" : ""}?`;
        const half = Math.round(a ** (R / 2));
        say.textContent = fold === R ? `Locked in: the rhythm repeats every ${R}. Now take ${a} multiplied by itself ${R / 2} times, which is ${half}. Its neighbors ${half - 1} and ${half + 1} share a factor with ${n}: ${gcd(half - 1, n)} and ${gcd(half + 1, n)}. And ${gcd(half - 1, n)} × ${gcd(half + 1, n)} = ${n}.`
          : bad === 0 ? `It lines up, but so would a shorter repeat. Look for the smallest one that turns everything green.` : `${bad} bars don't match yet. Slide until every bar after the first group turns green.`;
      }
      ctl.prepend(tabs); ctl.append(el("label", {}, lab, r));
      host.append(el("p", { class: "pic-note", text: "Finding the repeat is the only hard step. For a 600-digit number it's far too long for an ordinary computer to find. A quantum computer makes the wrong repeats cancel out and the right one stand out, much like waves. The rest is schoolbook arithmetic." }));
      tell(); return loop(cv, () => { const [n, a] = CASES[c]; drawShor(cv, n, a, fold); });
    },
  };

  // =================== behave ===================
  // A path is a list of [x, y, seconds] with x and y as shares of the canvas.
  const START = [.12, .7], END = [.88, .3];
  const human = (seed = 1) => { const out = [], q = (n) => { const v = Math.sin((n + seed) * 127.1) * 43758.5; return v - Math.floor(v); }; for (let i = 0; i <= 60; i++) { const u = i / 60, e = u < .82 ? ease(u / .82) * 1.035 : 1.035 - .035 * ease((u - .82) / .18), wob = .012 * Math.sin(u * 19 + seed) + .008 * (q(i) - .5); out.push([START[0] + (END[0] - START[0]) * e, START[1] + (END[1] - START[1]) * e - .13 * Math.sin(Math.PI * Math.min(1, e)) + wob, u * 1.15]); } return out; };
  const robot = () => Array.from({ length: 31 }, (_, i) => [START[0] + (END[0] - START[0]) * i / 30, START[1] + (END[1] - START[1]) * i / 30, i / 30 * .6]);
  function read(p, w, h) { // how much longer than a straight line, and how uneven the speed was
    let len = 0; const v = []; for (let i = 1; i < p.length; i++) { const d = Math.hypot((p[i][0] - p[i - 1][0]) * w, (p[i][1] - p[i - 1][1]) * h), dt = p[i][2] - p[i - 1][2]; len += d; if (dt > .001) v.push([d / dt, dt]); }
    const a = p[0], z = p[p.length - 1], str = Math.hypot((z[0] - a[0]) * w, (z[1] - a[1]) * h), T = v.reduce((s, x) => s + x[1], 0) || 1, m = v.reduce((s, x) => s + x[0] * x[1], 0) / T, sd = Math.sqrt(v.reduce((s, x) => s + (x[0] - m) ** 2 * x[1], 0) / T);
    return { extra: Math.max(0, len / Math.max(1, str) - 1), uneven: m ? sd / m : 0, secs: z[2] - a[2] };
  }
  function drawPath(cv, paths, small) {
    const { g, w, h } = fit(cv);
    for (const [p, col, upto] of paths) { const q = upto == null ? p : p.filter((s) => s[2] <= upto); if (q.length > 1) line(g, q.map((s) => [s[0] * w, s[1] * h]), col, small ? 1.4 : 2); let last = -1; for (const s of q) if (s[2] - last >= .035) { last = s[2]; g.globalAlpha = .75; dot(g, s[0] * w, s[1] * h, small ? 1.8 : 3, col); g.globalAlpha = 1; } if (q.length && upto != null && upto < p[p.length - 1][2]) dot(g, q[q.length - 1][0] * w, q[q.length - 1][1] * h, small ? 4 : 6, col); }
    for (const [p, c] of [[START, GOLD], [END, GREEN]]) { g.strokeStyle = c; g.lineWidth = 2; g.beginPath(); g.arc(p[0] * w, p[1] * h, small ? 8 : 16, 0, 7); g.stroke(); dot(g, p[0] * w, p[1] * h, small ? 3 : 5, c); }
  }
  P.behave = {
    draw: drawPath, human, robot,
    thumb: (cv) => drawPath(cv, [[human(), GOLD], [robot(), BLUE]], true),
    loop: (cv) => loop(cv, (t) => { const k = t % 4.4; drawPath(cv, k < 2.2 ? [[human(), GOLD, k]] : [[human(), "rgba(242,198,109,.35)"], [robot(), BLUE, k - 2.2]], true); }),
    mount(host) {
      const { cv, ctl, say } = frame(host, "Two dots to move between, with your path drawn between them"); cv.style.touchAction = "none"; cv.style.cursor = "crosshair";
      let mine = null, bot = null, live = false, t0 = 0, play = null, at = 0; const stat = el("p", { class: "say", style: "min-height:0;color:#9AA2AF" });
      const pos = (e) => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height, (performance.now() - t0) / 1000]; };
      cv.addEventListener("pointerdown", (e) => { t0 = performance.now(); mine = [pos(e)]; bot = null; play = null; live = true; cv.setPointerCapture(e.pointerId); tell(); });
      cv.addEventListener("pointermove", (e) => { if (live) mine.push(pos(e)); });
      const end = () => { if (!live) return; live = false; const a = mine[0], z = mine[mine.length - 1]; if (Math.hypot(z[0] - a[0], z[1] - a[1]) < .3) mine = null; tell(); }; cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
      const words = (r) => `${Math.round(r.extra * 100)}% longer than a straight line, speed uneven by ${Math.round(r.uneven * 100)}%, ${r.secs.toFixed(1)} seconds`;
      function tell() {
        const w = cv.clientWidth || 300, h = cv.clientHeight || 300, m = mine && !live ? read(mine, w, h) : null, b = bot ? read(bot, w, h) : null;
        say.textContent = live ? "Keep going, over to the green dot." : bot ? "A simple bot goes dead straight at one steady speed. Nobody's hand does that." : m ? (m.uneven > .2 || m.extra > .02 ? "That looks like a person: you sped up, slowed down and curved a little without trying." : "That was almost machine-smooth. A real checker might want a second look.") : "Press on the gold dot and move to the green one, however you like.";
        stat.textContent = [m && `${mine.sample ? "Person" : "You"}: ${words(m)}.`, b && `Bot: ${words(b)}.`].filter(Boolean).join(" "); stat.hidden = !stat.textContent;
      }
      ctl.append(stat, row(el("button", { type: "button", text: "Send a bot", onclick: () => { bot = robot(); play = "bot"; at = 0; tell(); } }), el("button", { type: "button", text: "Show a person", onclick: () => { mine = human(1 + rnd(9)); mine.sample = true; bot = null; play = "mine"; at = 0; tell(); } }), el("button", { type: "button", text: "Clear", onclick: () => { mine = bot = play = null; tell(); } })));
      host.append(el("p", { class: "pic-note", text: "A toy version of the idea. Real services keep their signals private and weigh many at once, and smarter bots now copy human wobble. Your path is measured here on this page and goes nowhere. The person's path is a drawn example." }));
      tell(); let last = 0; return loop(cv, (t) => { at += Math.min(.1, t - last); last = t; const up = still() ? 9 : at; drawPath(cv, [mine && [mine, GOLD, play === "mine" ? up : null], bot && [bot, BLUE, play === "bot" ? up : null]].filter(Boolean)); });
    },
  };
})();
