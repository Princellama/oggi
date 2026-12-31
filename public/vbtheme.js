/* Oggi · /VisionBoard themes, shared by every VisionBoard page (visionboard-pages.js).
   Colours here; textures, frames, brass plaques and fonts in visionboard.css under .vb-th-<key>.
   Lounge is the default. A theme saved on the device from the old set (Paper, Night, Riviera) opens as Lounge. */
"use strict";
(function () {
  const DISPLAY = "'Cormorant Garamond', 'Cormorant', Georgia, 'Times New Roman', serif";
  const BODY = "'EB Garamond', Garamond, Georgia, serif";
  const base = { display: DISPLAY, body: BODY, lines: "transparent" };
  const T = {
    // Gentleman's lounge: bottle-green leather, walnut, brass, lamplight.
    lounge: Object.assign({}, base, {
      key: "lounge", name: "Lounge", swatch: "#1E3529", dark: true,
      bg: "#121A16", card: "#1A231E", soft: "rgba(236,224,196,0.035)", tint: "rgba(236,224,196,0.07)",
      ink: "#EDE3CB", muted: "#B3A688", line: "rgba(201,164,92,0.32)",
      accent: "#C9A45C", accent2: "#97C2A3", onAccent: "#17120B",
      sel: "#C9A45C", onSel: "#17120B"
    }),
    // The library: ivory linen walls, walnut frames, oxblood leather, hunter green.
    library: Object.assign({}, base, {
      key: "library", name: "Library", swatch: "#EFE6D4", dark: false,
      bg: "#F2ECE0", card: "#FBF8F1", soft: "rgba(122,35,49,0.035)", tint: "#EFE6D6",
      ink: "#2A1D17", muted: "#6A584A", line: "rgba(42,29,23,0.22)",
      accent: "#7A2331", accent2: "#2E5A43", onAccent: "#FBF8F1",
      sel: "#2A1D17", onSel: "#F2ECE0"
    }),
    // Midnight: navy velvet and gilt, the hotel bar after dark.
    midnight: Object.assign({}, base, {
      key: "midnight", name: "Midnight", swatch: "#141B33", dark: true,
      bg: "#0E1322", card: "#161D31", soft: "rgba(236,228,207,0.035)", tint: "rgba(236,228,207,0.07)",
      ink: "#ECE4CF", muted: "#B2AC98", line: "rgba(212,175,99,0.30)",
      accent: "#D4AF63", accent2: "#9CC3A4", onAccent: "#12172A",
      sel: "#D4AF63", onSel: "#12172A"
    })
  };
  for (const k in T) T[k].mode = T[k].dark ? "vb-dark" : "vb-light";
  window.VB_THEMES = T;
  window.VB_THEME_LIST = ["lounge", "library", "midnight"];
  window.VB_TH = (k) => T[k] || T.lounge;
})();
