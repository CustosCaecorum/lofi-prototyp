// =====================================================================
//  Handy-Screens (Figma „UI Handy“, 402 × 874) als HTML.
//  Gemeinsam für den Simulator (index.html, app.js) und das echte Handy (handy.html, handy.js).
//  Braucht netz.js (Linienfarben). Styles: handy-screens.css.
//
//  phoneFaceHtml(c, down)
//    c    = { face, line, num, lines }   face: idle | sprache | info | einsteigen | umsteigenFz | umsteigenHst |
//                                              aussteigenFz | aussteigen | notfall | nfc   (lines nur bei nfc)
//    down = { info, mic, bell }          gedrückt bzw. aktiv = Knopf ausgefüllt (ohne weißen Ring)
// =====================================================================
(function () {
  const WATCH = "assets/watch/", PHONE = "assets/phone/";
  const BG = { info: "#A619F1", nfc: "#FFFFFF", dark: "#252222", notfall: "#C1121C", light: "#FCFBF7" };
  const lineBg = l => {
    const n = l && NETZ.lines[l];
    if (!n) return BG.dark;
    return n.color2 ? `linear-gradient(135deg, ${n.color} 50%, ${n.color2} 50%)` : n.color;
  };
  window.phoneLineBg = lineBg;
  window.phoneFaceHtml = function (c, down = {}) {
    const wimg = (file, cls, style = "") => `<img class="${cls}" src="${WATCH}${file}?v=fb9" alt="" style="${style}">`;
    const pimg = (file, style = "") => `<img src="${PHONE}${file}?v=1" alt="" style="${style}">`;
    const d = a => (down[a] ? " down" : "");
    const top = `<button type="button" class="pbtn top${d("info")}" data-act="info" style="--c:#2156DC" aria-label="Info">${pimg("icon-info.svg")}</button>`;
    const bottom = `<button type="button" class="pbtn bottom${d("mic")}" data-act="mic" style="--c:#287F36" aria-label="Sprechen, gedrückt halten">${pimg("icon-mic.svg")}</button>`;
    const face = (bg, inner, cls = "") => `<div class="pface ${cls}" style="background:${bg}">${inner}</div>`;
    const txt = (t, y, size) => `<span class="t" style="top:${y}px;font-size:${size}px">${t}</span>`;
    switch (c.face) {
      case "idle": return face(BG.light,
        `<button type="button" class="pbtn bell${down.bell ? " holding" : ""}" data-act="bell" aria-label="Notfall, gedrückt halten">${pimg("icon-bell.svg")}</button>`
        + `<button type="button" class="pbtn big info${d("info")}" data-act="info" style="--c:#2156DC" aria-label="Info">${pimg("icon-info.svg")}</button>`
        + `<button type="button" class="pbtn big mic${d("mic")}" data-act="mic" style="--c:#287F36" aria-label="Sprechen, gedrückt halten">${pimg("icon-mic.svg")}</button>`);
      case "sprache": return face(BG.light,   // Spracheingabe am Start: die oberen Knöpfe verschwinden beim Halten
        `<button type="button" class="pbtn big mic down" data-act="mic" style="--c:#287F36" aria-label="Spracheingabe läuft, loslassen zum Beenden">${pimg("icon-mic.svg")}</button>`);
      // Ohr: Das Handy spricht gerade, also keine Knöpfe
      case "info": return face(BG.info, pimg("icon-ear.svg", "left:99px;top:288px;width:204px;height:298px"));
      case "einsteigen": return face(lineBg(c.line),
        top + wimg("icon-einsteigen.svg", "ic", "top:295px;width:161px;height:144px") + txt(c.line || "", 440, 170) + bottom);
      case "umsteigenFz": return face(lineBg(c.line), top
        + `<div style="position:absolute;left:0;top:286px;width:402px;display:flex;justify-content:center;align-items:center;gap:18px">`
        + wimg("icon-umsteigen.svg", "", "position:static;width:99px;height:88px") + `<span style="font-size:116px;line-height:1">${c.num}</span></div>`
        + txt(c.line || "", 432, 170) + bottom);
      case "umsteigenHst": return face(lineBg(c.line),
        top + wimg("icon-umsteigen.svg", "ic", "top:279px;width:232px;height:207px") + txt(c.line || "", 488, 100) + bottom);
      case "aussteigenFz": return face(BG.dark,
        top + wimg("icon-aussteigen.svg", "ic", "top:272px;width:177px;height:219px") + txt(c.num, 495, 100) + bottom);
      case "aussteigen": return face(BG.dark,
        top + wimg("icon-aussteigen.svg", "ic", "top:300px;width:214px;height:264px") + bottom);
      case "notfall": return face(BG.notfall,
        wimg("icon-notfall.svg", "ic", "top:220px;width:202px;height:160px") + txt("SOS", 420, 150)
        + `<button type="button" class="cancel" data-act="cancel" aria-label="Notruf abbrechen"></button>`);
      case "nfc": {   // höchstens 4 Kacheln, immer mittig (Auswahl macht der Simulator)
        const tiles = (c.lines || []).slice(0, 4).map(l => `<span class="tile" style="background:${lineBg(l)}">${l}</span>`).join("");
        return face(BG.nfc, `<div class="tiles">${tiles}</div>`, "nfc");
      }
    }
    return face(BG.light, "");
  };
})();
