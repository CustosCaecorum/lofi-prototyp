/* ÖPNV-Begleiter Simulator – Münchner U-Bahn U1 bis U8 mit Umstieg
 * Eingabe per Mikrofon (Spracherkennung im Browser) oder Textfeld, Ausgabe als Ansage, im Ausgabefeld und im Log.
 * Uhr-Tasten: oben = Info, unten = Spracheingabe, beide zusammen gedrückt halten = Notfall
 */

// ---------- Netz ----------
// Linien und Haltestellen kommen aus netz.js (echte MVG-Daten, erzeugt mit geraete/netz-erzeugen.js).
// U7 und U8 sind Verstärkerlinien (zweifarbig): Bei gleich langen Wegen nimmt die Route die Stammlinie.
const LINES = {};
for (const [id, l] of Object.entries(NETZ.lines)) {
  LINES[id] = { ends: [l.st[0], l.st[l.st.length - 1]], st: l.st, color: l.color, color2: l.color2 || null, min: l.min };
}
const LINE_IDS = Object.keys(LINES);

// Schematische Lage im Netzplan (x, y in Rastereinheiten). Die Beschriftung setzt der Plan selbst
// (dort, wo sie nichts überdeckt). Optional dritter Wert = feste Seite: r, l, a (oben), b (unten),
// d (schräg nach unten), u (schräg nach oben), dl (schräg links unten), ul (schräg links oben).
const POS = {
  // U2 Nord (Beschriftung rechts) und U2 Süd bis Hauptbahnhof (links)
  "Feldmoching": [17, -0.5, "r"], "Hasenbergl": [17, 1, "r"], "Dülferstraße": [17, 2.5, "r"], "Harthof": [17, 4, "r"],
  "Am Hart": [17, 5.5, "r"], "Frankfurter Ring": [17, 7, "r"], "Milbertshofen": [17, 8.5, "r"], "Scheidplatz": [17, 10, "r"],
  "Hohenzollernplatz": [17, 11.5, "l"], "Josephsplatz": [17, 13, "l"], "Theresienstraße": [17, 14.5, "l"], "Königsplatz": [17, 16, "l"],
  "Hauptbahnhof": [17, 17.5],
  // U3 West (schräg nach links oben) und U1 Nord (links)
  "Petuelring": [15, 10, "ul"], "Olympiazentrum": [13, 10, "ul"], "Oberwiesenfeld": [11, 10, "ul"], "Olympia-Einkaufszentrum": [9, 10, "ul"],
  "Moosacher St.-Martins-Platz": [7, 10, "ul"], "Moosach": [5, 10, "ul"],
  "Georg-Brauchle-Ring": [9, 11.5, "l"], "Westfriedhof": [9, 13, "l"], "Gern": [9, 14.5, "l"], "Rotkreuzplatz": [9, 16, "l"],
  "Maillingerstraße": [10.5, 17.5, "dl"], "Stiglmaierplatz": [13.5, 17.5, "a"],
  // U3/U6 Stammstrecke
  "Bonner Platz": [20.5, 11], "Münchner Freiheit": [24, 12], "Giselastraße": [24, 13.5, "r"], "Universität": [24, 15, "r"],
  "Odeonsplatz": [24, 17.5, "d"], "Marienplatz": [24, 21.5, "r"], "Sendlinger Tor": [22, 23.5, "l"],
  // U6 Nord (rechts)
  "Dietlindenstraße": [25.5, 10.5, "r"], "Nordfriedhof": [27, 9, "r"], "Alte Heide": [27, 7.5, "r"], "Studentenstadt": [27, 6, "r"],
  "Freimann": [27, 4.5, "r"], "Kieferngarten": [27, 3, "r"], "Fröttmaning": [27, 1.5, "r"], "Garching-Hochbrück": [27, 0, "r"],
  "Garching": [27, -1.5, "r"], "Garching, Forschungszentrum": [27, -3, "r"],
  // U4/U5 Mitte und Ost
  "Karlsplatz (Stachus)": [20.5, 17.5, "a"], "Lehel": [26, 17.5], "Max-Weber-Platz": [28, 17.5], "Prinzregentenplatz": [30, 17.5],
  "Böhmerwaldplatz": [31.5, 16, "r"], "Richard-Strauss-Straße": [33, 14.5, "r"], "Arabellapark": [34.5, 13, "r"],
  // U4/U5 West
  "Theresienwiese": [15.5, 19, "l"], "Schwanthalerhöhe": [14, 20.5, "l"], "Heimeranplatz": [12.5, 22, "r"], "Westendstraße": [11, 23.5, "l"],
  "Friedenheimer Straße": [9.5, 22, "l"], "Laimer Platz": [8, 20.5, "l"],
  // U5 Ost und Süd (rechts)
  "Ostbahnhof": [31.5, 21, "r"], "Innsbrucker Ring": [31.5, 26.5], "Michaelibad": [32.75, 27.75, "r"], "Quiddestraße": [34, 29, "r"],
  "Neuperlach Zentrum": [35.25, 30.25, "r"], "Therese-Giehse-Allee": [36.5, 31.5, "r"], "Neuperlach Süd": [37.75, 32.75, "r"],
  // U1/U2 Süd: U1 senkrecht (links), U2 waagrecht (schräg nach unten) und weiter nach Messestadt (schräg nach oben)
  "Fraunhoferstraße": [23.5, 25, "r"], "Kolumbusplatz": [25, 26.5],
  "Candidplatz": [25, 29.5, "l"], "Wettersteinplatz": [25, 31, "l"], "St.-Quirin-Platz": [25, 32.5, "l"], "Mangfallplatz": [25, 34, "l"],
  "Silberhornstraße": [26.3, 26.5, "d"], "Untersbergstraße": [27.6, 26.5, "d"], "Giesing": [28.9, 26.5, "d"], "Karl-Preis-Platz": [30.2, 26.5, "d"],
  "Josephsburg": [33, 26.5, "u"], "Kreillerstraße": [34.5, 26.5, "u"], "Trudering": [36, 26.5, "u"], "Moosfeld": [37.5, 26.5, "u"],
  "Messestadt West": [39, 26.5, "u"], "Messestadt Ost": [40.5, 26.5, "u"],
  // U3/U6 Süd
  "Goetheplatz": [20.5, 25, "l"], "Poccistraße": [19, 26.5, "l"], "Implerstraße": [17.5, 28, "r"],
  "Brudermühlstraße": [17.5, 31, "l"], "Thalkirchen": [17.5, 32.5, "l"], "Obersendling": [17.5, 34, "l"], "Aidenbachstraße": [17.5, 35.5, "l"],
  "Machtlfinger Straße": [17.5, 37, "l"], "Forstenrieder Allee": [17.5, 38.5, "l"], "Basler Straße": [17.5, 40, "l"], "Fürstenried West": [17.5, 41.5, "l"],
  "Harras": [16, 29.5, "ul"], "Partnachplatz": [14.5, 29.5, "ul"], "Westpark": [13, 29.5, "ul"], "Holzapfelkreuth": [11.5, 29.5, "ul"],
  "Haderner Stern": [10, 29.5, "ul"], "Großhadern": [8.5, 29.5, "ul"], "Klinikum Großhadern": [7, 29.5, "ul"]
};
const ALL = [...new Set(LINE_IDS.flatMap(l => LINES[l].st))].sort((a, b) => a.localeCompare(b, "de"));

// Besondere Infos an Haltestellen, gesagt beim Umsteigen und auf Info (BEISPIELDATEN – vor Ort prüfen!)
// Je Haltestelle und Linie, in die man umsteigt: der Weg dorthin und auf welcher Seite das Gleis der jeweiligen
// Richtung liegt (Schlüssel = Endhaltestelle). Annahme: Die Person läuft immer rechts. Die Uhr sagt deshalb, ob sie
// auf ihrer Seite schon richtig ist oder auf die andere Seite wechseln muss.
const STATION_INFO = {
  "Scheidplatz": {
    U2: { way: "Gleicher Bahnsteig.", side: { "Feldmoching": "links", "Messestadt Ost": "rechts" } },
    U3: { way: "Gleicher Bahnsteig.", side: { "Moosach": "rechts", "Fürstenried West": "links" } }
  },
  "Sendlinger Tor": {
    U2: { way: "Rolltreppe nach unten.", side: { "Feldmoching": "links", "Messestadt Ost": "rechts" } },
    U3: { way: "Rolltreppe nach oben.", side: { "Moosach": "rechts", "Fürstenried West": "links" } }
  }
};
// Alle anderen Haltestellen (Beispiel): Richtung zur zweiten Endhaltestelle rechts, Gegenrichtung links
const DEFAULT_SIDE = dir => (dir > 0 ? "rechts" : "links");
// Hinweis, wohin man muss: beim Einsteigen (Ziel gespeichert, Info) und beim Umsteigen
// withWay: den Weg (Rolltreppe, gleicher Bahnsteig …) nur beim Umsteigen nennen, er gilt vom anderen Gleis aus
function stationHint(station, line, dir, withWay) {
  const info = STATION_INFO[station] && STATION_INFO[station][line];
  const side = (info && info.side[dirName(line, dir)]) || DEFAULT_SIDE(dir);
  const where = side === "rechts" ? "Dein Gleis ist rechts, du bist richtig." : "Dein Gleis ist links, wechsle auf die linke Seite.";
  return ((info && withWay ? info.way + " " : "") + where).trim();
}

// Zeiten in Simulations-Sekunden = echte Sekunden. Tempo 1× ist Echtzeit, 10× zehnmal so schnell.
// Fahrzeit zwischen zwei Haltestellen: echte Minuten aus netz.js (aus MVG-Fahrten ermittelt).
const segTime = (line, a, b) => (LINES[line].min[Math.min(a, b)] || 1.5) * 60;
const DWELL = 30;       // normaler Halt (echt ca. eine halbe Minute)
// Halte, bei denen die Person beteiligt ist, dauern mindestens einige Sekunden am Bildschirm, damit man folgen
// und Testfehler auslösen kann (bei hohem Tempo hält die Bahn dafür etwas länger als in echt)
const dwellKey = () => Math.max(DWELL, Math.min(120, 6 * S.speed));    // Person steigt ein, aus oder um (höchstens 2 Min, kürzer als der Takt)
const dwellNear = () => Math.max(DWELL, Math.min(60, 3 * S.speed));   // Person am Bahnsteig oder in der Bahn
const HEADWAY = { U7: 1200, U8: 1200 };                 // Takt je Richtung in Sekunden (U7/U8 alle 20 Minuten)
const headway = l => HEADWAY[l] || 300;                 // sonst alle 5 Minuten
const SIM_MIN = 60;     // 60 Sim-Sekunden = 1 angezeigte Minute
const HOLD_MS = 1200;   // so lange beide Tasten halten für Notfall
const TEMP_MS = 5000;   // so lange bleibt eine Antwort auf dem Display

// ---------- Vibrationsmuster ----------
// pattern: [vibrieren, Pause, vibrieren, Pause, ...] in Millisekunden
// loop: true  = wiederholt sich, solange die Situation andauert (Schleifen am besten mit einer Pause enden lassen)
//       false = spielt einmal
// state: true = gehört zu einer Situation (Bahn fährt ein, gleich aussteigen), spielt aber nur einmal und hört dann auf
const BOARD_PULSES = [200, 100, 200, 100, 200];   // 3 kurze Pulse
const BOARD_REPEAT = 3;                           // so oft hintereinander, mit Pause dazwischen
const BOARD_PATTERN = Array.from({ length: BOARD_REPEAT }, (_, i) => i ? [900, ...BOARD_PULSES] : BOARD_PULSES).flat();
const PATTERNS = {
  board:    { label: "Einsteigen",  pattern: BOARD_PATTERN,                         loop: false, state: true },
  alight:   { label: "Aussteigen",  pattern: BOARD_PATTERN,                         loop: false, state: true },  // gleich wie Einsteigen, auch vor dem Umstieg
  sos:      { label: "Notfall",     pattern: [1000, 500],                           loop: true },  // wie ein Anruf
  confirm:  { label: "Bestätigung", pattern: [150],                                 loop: false },  // 1× kurz: Ziel erfasst
  warning:  { label: "Fehler",      pattern: [100, 120, 100],                       loop: false },  // 2× kurz: Eingabe falsch / nicht verstanden
  announce: { label: "Ansage kommt", pattern: [250],                                 loop: false }  // nur einmal vor der Umstiegs-Info
};
const SOS_MAX_MS = 10 * 60 * 1000;  // Sicherheitsgrenze: so lange klingelt der Notfall höchstens auf der echten Uhr
const BRIDGE_URL = "ws://" + (location.hostname || "localhost") + ":" + (location.port || "3000") + "/ws?role=simulator"; // watch-bridge auf dem Mac

// ---------- Netz-Hilfen ----------
const idx = (line, name) => LINES[line].st.indexOf(name);
const linesAt = name => LINE_IDS.filter(l => idx(l, name) >= 0);
// Umsteigehaltestelle = hier verzweigen oder kreuzen sich Linien (mehr als zwei Nachbarhaltestellen)
const NEIGHBORS = {};
for (const l of LINE_IDS) LINES[l].st.forEach((n, k, st) => {
  const set = (NEIGHBORS[n] ||= new Set());
  if (k > 0) set.add(st[k - 1]);
  if (k < st.length - 1) set.add(st[k + 1]);
});
const isHub = name => NEIGHBORS[name].size > 2;
// Richtung = Endhaltestelle der Linie; im Live-Modus das echte Fahrtziel der gewählten Fahrt (z. B. Fröttmaning)
function dirName(line, d) {
  const g = L.on && L.plan && L.plan.legs.find(g => g.line === line && g.dir === d);
  return g && g.dest ? g.dest : (d > 0 ? LINES[line].ends[1] : LINES[line].ends[0]);
}
const short = (line, d) => dirName(line, d).split(" ")[0];
function gleis(line, d, station) {
  const g = L.on && L.plan && L.plan.legs.find(g => g.line === line && g.from === station && g.dir === d);
  if (g && g.platform != null) return "Gleis " + g.platform;   // echtes Gleis der MVG
  // U2 hält an Scheidplatz und Sendlinger Tor an Gleis 3/4 (übrige Haltestellen: Gleis 1/2)
  const base = line === "U2" && ["Scheidplatz", "Sendlinger Tor"].includes(station) ? 2 : 0;
  return "Gleis " + (base + (d > 0 ? 2 : 1));
}
function leg(line, from, to) {
  const a = idx(line, from), b = idx(line, to);
  return { line, from, to, dir: b > a ? 1 : -1, stops: Math.abs(b - a) };
}
// Route mit möglichst wenig Umstiegen (höchstens zwei), dann möglichst wenig Haltestellen
function route(from, to) {
  if (from === to) return [];
  // Live: die gewählte echte Fahrt gilt, solange die Person auf ihr unterwegs ist
  if (L.on && L.plan && to === L.planDest) {
    const k = L.plan.legs.findIndex(g => g.from === from);
    if (k >= 0) return L.plan.legs.slice(k);
  }
  const useAt = name => linesAt(name).filter(lineOn);   // nur Linien, die der Filter zeigt
  let best = null, cost = Infinity;
  for (const l of useAt(from)) {
    if (idx(l, to) >= 0) {
      const g = leg(l, from, to);
      if (g.stops < cost) { cost = g.stops; best = [g]; }
    }
  }
  if (best) return best;
  for (const la of useAt(from)) for (const lb of useAt(to)) {
    if (la === lb) continue;
    for (const x of LINES[la].st) {
      if (x === from || idx(lb, x) < 0) continue;
      const g1 = leg(la, from, x), g2 = leg(lb, x, to), c = g1.stops + g2.stops + 2;
      // gleich lang: lieber länger in der ersten Bahn bleiben (spät umsteigen, z. B. U6 bis Implerstraße)
      if (c < cost || (c === cost && g1.stops > best[0].stops)) { cost = c; best = [g1, g2]; }
    }
  }
  if (best) return best;
  for (const la of useAt(from)) for (const x of LINES[la].st) {
    if (x === from) continue;
    for (const lb of useAt(x)) {
      if (lb === la) continue;
      for (const y of LINES[lb].st) {
        if (y === x) continue;
        for (const lc of useAt(to)) {
          if (lc === lb || idx(lc, y) < 0 || y === to) continue;
          const g1 = leg(la, from, x), g2 = leg(lb, x, y), g3 = leg(lc, y, to), c = g1.stops + g2.stops + g3.stops + 4;
          if (c < cost) { cost = c; best = [g1, g2, g3]; }
        }
      }
    }
  }
  return best;
}

// ---------- Zustand ----------
const START = "Marienplatz";
const S = {
  run: "stopped", speed: 20, t: 0,   // Tempo: 20× = eine Minute Fahrt dauert 3 Sekunden
  home: START, dest: null,
  person: { where: "station", station: START, train: null },
  leg: null,              // Teilstrecke, die gerade gefahren wird: { line, dir, to }
  transfer: false,        // Person steht gerade beim Umsteigen
  trains: [], nextId: 1, nextSpawn: {},
  vib: null, boardTrain: null, sos: false, temp: null, log: [], quiet: false,
  speech: true,           // Sprachausgabe an/aus (Knopf „Ton“ unter der Uhr), am Anfang an
  listening: false,       // Uhr hört gerade zu (Spracheingabe)
  wrongTrain: false,      // Testfehler: Person sitzt in der falschen Bahn (Warnung bei Abfahrt)
  missed: false,          // Testfehler: Person bleibt sitzen, obwohl sie aussteigen sollte
  device: "watch",        // Gerät im Simulator: "watch" (Smartwatch) oder "phone" (Smartphone), vorerst entweder oder
  nfc: null               // Smartphone an den NFC-Tag gehalten: { station, until }
};
// Live-Modus: echte Daten der MVG (siehe Abschnitt „Live-Daten“ weiter unten)
const L = { on: false, plan: null, planDest: null, options: [], deps: {}, positions: [], posTime: 0 };
function resetSpawns() {
  S.nextSpawn = {};
  LINE_IDS.forEach((l, k) => { S.nextSpawn[l] = { 1: k * 37, "-1": headway(l) / 2 + k * 37 }; });
}
resetSpawns();

const $ = id => document.getElementById(id);

// ---------- Hilfen ----------
function clock() {
  if (L.on) return hhmm(Date.now());
  const m = 8 * 60 + 30 + Math.floor(S.t / SIM_MIN);
  return String(Math.floor(m / 60) % 24).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
}
function log(type, text) {
  if (S.quiet) return;
  S.log.unshift({ time: clock(), type, text });
  if (S.log.length > 300) S.log.length = 300;
  renderLog();
}
// Ansage der Uhr. Mit { announce: true } kommt vorher eine kurze Hinweis-Vibration („Ansage kommt“) und nach
// einer kurzen Pause die Ansage. Das gibt es nur noch vor der Umstiegs-Info: Ein-/Aussteigen und Fehler haben
// schon ihre eigene Vibration, und Antworten auf Tastendrücke erwartet man ja.
// { ear: true }: Ohr-Screen zeigen, auch wenn das Display schon etwas zeigt (nur „Ziel gespeichert“).
const ANNOUNCE_GAP_MS = 700;   // Pause zwischen Hinweis-Vibration und Ansage
let lastInput = -1e9, announceTimers = [];
const userAction = () => { lastInput = performance.now(); };
function say(text, big, small, opts = {}) {
  $("output").textContent = text;
  log("Uhr", text + (S.speech ? "" : " (stumm)"));
  if (!opts.announce || !S.speech || S.quiet) speak(text);
  else {
    announceTimers.forEach(clearTimeout);
    // eine laufende Einmal-Vibration erst ausklingen lassen
    const wait = V.shot ? Math.max(0, V.shotUntil - performance.now()) : 0;
    speechBusyUntil = performance.now() + wait + ANNOUNCE_GAP_MS + estimateMs(text);
    announceTimers = [
      setTimeout(() => pulse("announce"), wait),
      setTimeout(() => speak(text), wait + ANNOUNCE_GAP_MS)
    ];
  }
  if (big) S.temp = { big, small: small || "", until: performance.now() + TEMP_MS, ear: !!opts.ear };
}
const trainById = id => S.trains.find(t => t.id === id);
const myTrain = () => (S.person.where === "train" ? trainById(S.person.train) : null);
const nextIdx = tr => (tr.state === "dwell" ? tr.at + tr.dir : tr.next);
function norm(s) { return s.toLowerCase().replace(/ß/g, "ss").replace(/[^a-zäöü0-9]/g, ""); }
// Linienfilter im Netzplan: Ist er gesetzt, gibt es nur die Haltestellen und Fahrten dieser Linien
const lineOn = l => shown.size === 0 || shown.has(l);
const served = name => linesAt(name).some(lineOn);
const stationPool = () => (shown.size === 0 ? ALL : ALL.filter(served));
// Gesprochenes Ziel: Die Spracherkennung schreibt Haltestellen oft anders („Josefsplatz“, „Marien Platz“,
// „Münchener Freiheit“). Deshalb erst normal suchen, dann ähnlich klingende Namen: für jedes Stück des Satzes
// (1–4 Wörter) Abstand der Buchstaben und der Kölner Phonetik zu jedem Haltestellennamen.
function colognePhonetic(w) {
  w = w.toLowerCase().replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u").replace(/ß/g, "s").replace(/[^a-z]/g, "");
  let out = "";
  for (let i = 0; i < w.length; i++) {
    const c = w[i], p = w[i - 1] || "", n = w[i + 1] || "";
    let d = "";
    if ("aeijouy".includes(c)) d = "0";
    else if (c === "b" || (c === "p" && n !== "h")) d = "1";
    else if ((c === "d" || c === "t") && !"csz".includes(n)) d = "2";
    else if ("fvw".includes(c) || (c === "p" && n === "h")) d = "3";
    else if ("gkq".includes(c)) d = "4";
    else if (c === "c") d = i === 0 ? ("ahkloqrux".includes(n) ? "4" : "8") : ("sz".includes(p) || !"ahkoqux".includes(n) ? "8" : "4");
    else if (c === "x") d = "ck".includes(p) ? "8" : "48";
    else if (c === "l") d = "5";
    else if ("mn".includes(c)) d = "6";
    else if (c === "r") d = "7";
    else if ("sz".includes(c) || ((c === "d" || c === "t") && "csz".includes(n))) d = "8";
    out += d;
  }
  return out.replace(/(.)\1+/g, "$1").replace(/(?!^)0/g, "");
}
function lev(a, b) {
  const m = a.length, n = b.length, d = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = d[0]; d[0] = i;
    for (let j = 1; j <= n; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; }
  }
  return d[n];
}
const SPOKEN = {};   // Haltestelle → { n: Buchstaben ohne Leerzeichen, k: Phonetik }
function spokenStation(texts) {
  for (const t of texts) { const hit = t && findStation(t); if (hit) return hit; }
  let best = null, score = Infinity;
  for (const t of texts) {
    const words = (t || "").toLowerCase().split(/[\s-]+/).filter(Boolean);
    for (let i = 0; i < words.length; i++) for (let len = 1; len <= 4 && i + len <= words.length; len++) {
      const piece = norm(words.slice(i, i + len).join("")), pk = colognePhonetic(piece);
      if (piece.length < 3) continue;
      for (const s of stationPool()) {
        const ref = SPOKEN[s] ||= { n: norm(s), k: colognePhonetic(s) };
        const d1 = lev(piece, ref.n) / Math.max(piece.length, ref.n.length);
        const d2 = lev(pk, ref.k) / Math.max(pk.length, ref.k.length, 1);
        const sc = 0.55 * d1 + 0.45 * d2;
        if (sc < score) { score = sc; best = s; }
      }
    }
  }
  if (score <= 0.3) return best;
  SPOKEN_GUESS = score <= 0.45 ? best : null;   // unsicher: nachfragen („Meinst du …?“)
  return null;
}
let SPOKEN_GUESS = null;
// Eingegebene Haltestelle gibt es, sie liegt aber auf einer ausgeblendeten Linie
function hiddenStation(q) {
  if (shown.size === 0) return null;
  const n = norm(q), hit = n && (ALL.find(s => norm(s) === n) || ALL.find(s => norm(s).startsWith(n)));
  return hit && !served(hit) ? hit : null;
}
// Kurzformen und andere Reihenfolgen, wie man sie sagt (auch wie die Spracherkennung sie schreibt: „ÖZ“, „O E Z“)
const ALIAS = { oez: "Olympia-Einkaufszentrum", öz: "Olympia-Einkaufszentrum", öez: "Olympia-Einkaufszentrum", oz: "Olympia-Einkaufszentrum",
  hbf: "Hauptbahnhof", forschungszentrumgarching: "Garching, Forschungszentrum", forschungszentrum: "Garching, Forschungszentrum",
  hauptbahnhofmünchen: "Hauptbahnhof", stquirinplatz: "St.-Quirin-Platz", sanktquirinplatz: "St.-Quirin-Platz" };
function aliasStation(q) {
  const w = q.toLowerCase().replace(/ß/g, "ss").split(/[^a-zäöü0-9]+/).filter(Boolean);
  let best = null;
  for (let i = 0; i < w.length; i++) for (let k = 1; k <= 3 && i + k <= w.length; k++) {
    const key = w.slice(i, i + k).join("");
    if (ALIAS[key] && (!best || key.length > best.length)) best = key;
  }
  return best && ALIAS[best];
}
function findStation(q) {
  const n = norm(q), pool = stationPool();
  if (!n) return null;
  const al = aliasStation(q);
  if (al && pool.includes(al)) return al;
  return pool.find(s => norm(s) === n) || pool.find(s => norm(s).startsWith(n)) || pool.find(s => norm(s).includes(n))
    // ganzer Satz gesprochen („Ich will zum Marienplatz“): längsten Haltestellennamen im Satz nehmen
    || pool.filter(s => n.includes(norm(s))).sort((a, b) => b.length - a.length)[0] || null;
}
function firstLeg(station) {
  if (S.dest == null || S.dest === station) return null;
  const r = route(station, S.dest);
  return r && r[0];
}

// ---------- Züge ----------
function spawn(line, dir) {
  const st = LINES[line].st, start = dir > 0 ? 0 : st.length - 1;
  const tr = { id: S.nextId++, line, dir, pos: start, state: "dwell", at: start, wait: DWELL, next: start + dir };
  S.trains.push(tr);
  addTrainShape(tr);
  arrive(tr, start);   // an der Endhaltestelle bereitgestellt: wie eine Einfahrt behandeln (sonst kann dort niemand einsteigen)
}
function stepTrains(dt) {
  for (const l of LINE_IDS) for (const d of [1, -1]) {
    while (S.t >= S.nextSpawn[l][d]) { spawn(l, d); S.nextSpawn[l][d] += headway(l); }
  }
  for (const tr of [...S.trains]) {
    if (tr.state === "dwell") {
      tr.wait -= dt;
      if (tr.wait <= 0) depart(tr);
    } else {
      tr.pos += (tr.dir * dt) / segTime(tr.line, tr.at, tr.next);
      if ((tr.dir > 0 && tr.pos >= tr.next) || (tr.dir < 0 && tr.pos <= tr.next)) {
        tr.pos = tr.next;
        arrive(tr, tr.next);
      }
    }
  }
}
function arrive(tr, i) {
  tr.state = "dwell"; tr.at = i; tr.wait = DWELL;
  if (S.quiet) return;
  const p = S.person, name = LINES[tr.line].st[i];
  if (p.where === "station" && p.station === name) {
    const f = firstLeg(name);
    if (f && f.line === tr.line && f.dir === tr.dir && S.transfer && speaking() && !L.on) {
      // Umstiegsansage läuft noch: Person ist noch auf dem Weg zum Bahnsteig, diese Bahn ist verpasst.
      // Keine Einsteige-Ansage – erst die nächste Bahn wird angesagt.
      tr.wait = dwellNear();
      log("Bahnsteig", tr.line + " Richtung " + dirName(tr.line, tr.dir) + " fährt ein – Umstiegsansage läuft noch, Bahn verpasst. Person wartet auf die nächste.");
    } else if (f && f.line === tr.line && f.dir === tr.dir) {
      S.vib = "board"; S.boardTrain = tr.id; tr.wait = dwellKey();
      log("Vibration", "Deine " + tr.line + " Richtung " + dirName(tr.line, tr.dir) + " ist da: einsteigen");
      // Richtung immer über die Endhaltestelle ansagen (wie auf der Zuganzeige)
      say("Deine " + tr.line + " Richtung " + dirName(tr.line, tr.dir) + ". Einsteigen.");
    } else {
      tr.wait = dwellNear();
      log("Bahnsteig", tr.line + " Richtung " + dirName(tr.line, tr.dir) + " fährt ein" + (f ? " (nicht deine Bahn)" : ""));
    }
  }
  if (p.where === "train" && p.train === tr.id) {
    log("Durchsage", name);
    tr.wait = dwellNear();
    if (S.leg && name === S.leg.to) {
      tr.wait = dwellKey();
      log("Vibration", (name === S.dest ? "Jetzt aussteigen: " : "Jetzt umsteigen: ") + name);
    }
  }
}
function depart(tr) {
  const st = LINES[tr.line].st, i = tr.at, name = st[i], p = S.person;
  let warn = null;   // Warnung, die bei dieser Abfahrt gesagt wird (Testfehler)
  if (!S.quiet) {
    if (S.vib === "board" && S.boardTrain === tr.id && p.where === "station" && p.station === name) {
      const f = firstLeg(name);
      p.where = "train"; p.train = tr.id; S.vib = null; S.boardTrain = null; S.transfer = false;
      S.leg = { line: tr.line, dir: tr.dir, to: f ? f.to : name };
      log("System", "Eingestiegen in " + tr.line + " Richtung " + dirName(tr.line, tr.dir));
    } else if (p.where === "train" && p.train === tr.id && S.leg && name === S.leg.to) {
      if (S.missed) { S.missed = false; S.vib = null; warn = "Ausstieg verpasst. Nächste Haltestelle aussteigen."; }
      else {
        alightAt(name);
        if (S.transfer) say(transferText(name), null, "", { announce: true });   // Phase Umsteigen beginnt
      }
    }
  }
  const n = i + tr.dir;
  if (n < 0 || n >= st.length) {
    if (!S.quiet && p.where === "train" && p.train === tr.id) {
      log("System", "Endhaltestelle " + name);
      alightAt(name);
    }
    removeTrain(tr);
    return;
  }
  tr.next = n; tr.state = "move";
  if (!S.quiet && p.where === "train" && p.train === tr.id) {
    log("Durchsage", "Nächster Halt: " + st[n]);
    if (S.wrongTrain) { S.wrongTrain = false; warn = "Falsche Bahn. Nächste Haltestelle aussteigen."; }
    if (warn && S.leg) S.leg.to = st[n];   // nach einem Fehler: an der nächsten Haltestelle raus
    if (S.leg && st[n] === S.leg.to) {
      S.vib = "alight";
      log("Vibration", (st[n] === S.dest ? "Gleich aussteigen: " : "Gleich umsteigen: ") + st[n]);
      if (warn) { pulse("warning"); say(warn, "Falsch", "Nächste aussteigen"); }
      else say(announceBefore(st[n]));
    }
  }
}
// ---------- Testfehler auslösen ----------
// Liefert den Fehler, der gerade möglich ist (oder null). Der Knopf neben "Abbrechen" zeigt ihn an.
const hasNext = tr => { const k = tr.at + tr.dir; return k >= 0 && k < LINES[tr.line].st.length; };
function errorAction() {
  if (S.run === "stopped" || S.dest == null || S.sos) return null;
  const p = S.person, tr = myTrain();
  if (p.where === "station") {
    if (p.station === S.dest) return null;
    const f = firstLeg(p.station);
    const w = S.trains.find(t => t.state === "dwell" && LINES[t.line].st[t.at] === p.station && hasNext(t)
      && !(f && t.line === f.line && t.dir === f.dir));
    return w ? { label: "Fehler: falsche Bahn", run: () => wrongBoard(w) } : null;
  }
  if (tr && tr.state === "dwell" && S.leg && !S.wrongTrain) {   // nicht direkt nach "falsche Bahn"
    if (LINES[tr.line].st[tr.at] === S.leg.to) {
      return hasNext(tr) && !S.missed ? { label: "Fehler: Ausstieg verpassen", run: missExit } : null;
    }
    return { label: "Fehler: zu früh aussteigen", run: earlyExit };
  }
  return null;
}
function wrongBoard(tr) {
  const p = S.person, st = LINES[tr.line].st;
  log("Test", "Fehler: falsche Bahn eingestiegen (" + tr.line + " Richtung " + dirName(tr.line, tr.dir) + ")");
  p.where = "train"; p.train = tr.id; S.vib = null; S.boardTrain = null; S.transfer = false;
  S.leg = { line: tr.line, dir: tr.dir, to: st[tr.at + tr.dir] };
  S.wrongTrain = true;   // die Uhr merkt es bei der Abfahrt
}
function missExit() {
  log("Test", "Fehler: Ausstieg verpasst, Person bleibt sitzen");
  S.missed = true;       // die Uhr merkt es bei der Abfahrt
}
function earlyExit() {
  const tr = myTrain(), name = LINES[tr.line].st[tr.at];
  log("Test", "Fehler: zu früh ausgestiegen in " + name);
  alightAt(name);
  const f = firstLeg(name);
  pulse("warning");
  say("Falsche Haltestelle." + (f ? " Warte auf die nächste " + f.line + " Richtung " + dirName(f.line, f.dir) + "." : ""), "Falsch", "Warten");
}
$("errBtn").addEventListener("click", () => { const a = errorAction(); if (a) a.run(); });
// Alternative zum gleichzeitigen Halten beider Tasten (Tastatur, Schaltersteuerung, eine Hand)
// Notfall-Knopf: gedrückt halten (wie die beiden Uhr-Tasten), roter Ring um die Uhr füllt sich. Abbrechen geht sofort.
const sosHold = { timer: null };
function sosDown() {
  if (S.sos) return cancelSos();
  if (sosHold.timer) return;
  devEl().classList.add("holding"); $("sosBtn").classList.add("holding");
  sosHold.timer = setTimeout(() => { sosUp(); if (!S.sos) startSos("Notfall-Knopf gehalten"); }, HOLD_MS);
}
function sosUp() {
  clearTimeout(sosHold.timer); sosHold.timer = null;
  if (!both) { $("watch").classList.remove("holding"); $("phone").classList.remove("holding"); }
  $("sosBtn").classList.remove("holding");
}
$("sosBtn").addEventListener("pointerdown", e => {
  if (e.button) return;
  e.preventDefault(); userAction();
  try { $("sosBtn").setPointerCapture(e.pointerId); } catch (err) {}
  sosDown();
});
$("sosBtn").addEventListener("pointerup", sosUp);
$("sosBtn").addEventListener("pointercancel", sosUp);
$("sosBtn").addEventListener("keydown", e => {
  if (e.key !== " " && e.key !== "Enter") return;
  e.preventDefault(); if (!e.repeat) { userAction(); sosDown(); }
});
$("sosBtn").addEventListener("keyup", e => { if (e.key === " " || e.key === "Enter") sosUp(); });

// Automatische Ansage eine Station vor dem Umstieg bzw. vor dem Ziel
function announceBefore(name) {
  if (name === S.dest) return "Nächster Halt: " + name + ". Dort aussteigen.";
  const r = S.dest != null ? route(name, S.dest) : null;
  const f = r && r[0];
  return "Nächster Halt: " + name + ". Dort umsteigen" + (f ? " in die " + f.line + " Richtung " + dirName(f.line, f.dir) : "") + ".";
}
// Beim Umsteigen: Anschluss mit Richtung + Besonderheiten der Haltestelle (Rolltreppe, Handlauf …)
function transferText(name) {
  const f = firstLeg(name);
  if (!f) return "";
  const hint = stationHint(name, f.line, f.dir, true);
  return "Umsteigen in die " + f.line + " Richtung " + dirName(f.line, f.dir) + ", " + gleis(f.line, f.dir, name) + "." + (hint ? " " + hint : "");
}
function alightAt(name) {
  const p = S.person;
  p.where = "station"; p.station = name; p.train = null; S.vib = null; S.leg = null;
  if (name === S.dest) { S.transfer = false; log("System", "Ausgestiegen in " + name + " (Ziel)"); }
  else if (S.dest != null) {
    const f = firstLeg(name);
    S.transfer = true;
    log("System", "Ausgestiegen in " + name + (f ? ", weiter mit " + f.line + " Richtung " + dirName(f.line, f.dir) : ""));
  } else log("System", "Ausgestiegen in " + name);
}
function removeTrain(tr) {
  S.trains = S.trains.filter(t => t !== tr);
  const g = trainShapes.get(tr.id);
  if (g) { g.remove(); trainShapes.delete(tr.id); }
}
// Reine Fahrzeit (ohne Halte) von Position p bis Haltestelle s
function runTime(line, p, s) {
  let t = 0;
  const dir = Math.sign(s - p);
  while (dir && Math.abs(s - p) > 1e-6) {
    const a = dir > 0 ? Math.floor(p + 1e-6) : Math.ceil(p - 1e-6), b = a + dir;
    const frac = Math.min(1, Math.abs(b - p));
    t += frac * segTime(line, a, b);
    p = b;
  }
  return t;
}
// Zeit, bis eine Bahn der Linie in Richtung dir an der Haltestelle ist
function eta(line, station, dir) {
  const s = idx(line, station);
  let best = Infinity;
  for (const tr of S.trains) {
    if (tr.line !== line || tr.dir !== dir) continue;
    if (tr.state === "dwell" && tr.at === s) return 0;
    const ahead = dir > 0 ? s - tr.pos : tr.pos - s;
    if (ahead <= 0) continue;
    const from = tr.state === "dwell" ? tr.at : tr.next;
    const stops = Math.max(0, Math.abs(s - from) - (tr.state === "dwell" ? 1 : 0));
    best = Math.min(best, runTime(line, tr.pos, s) + stops * DWELL + (tr.state === "dwell" ? tr.wait : 0));
  }
  const start = dir > 0 ? 0 : LINES[line].st.length - 1;
  return Math.min(best, (S.nextSpawn[line][dir] - S.t) + DWELL + runTime(line, start, s) + Math.abs(s - start) * DWELL);
}
function minText(line, station, d) {
  if (L.on) return liveMinText(line, station, d, true);
  const e = eta(line, station, d);
  if (e < 0.5) return "fährt gerade ein.";
  const m = Math.max(1, Math.round(e / SIM_MIN));
  return "in " + m + (m === 1 ? " Minute." : " Minuten.");
}
function minShort(line, station, d) {
  if (L.on) return liveMinText(line, station, d, false);
  const e = eta(line, station, d);
  return e < 0.5 ? "jetzt" : Math.max(1, Math.round(e / SIM_MIN)) + " Min";
}

// ---------- Tasten ----------
function pressInfo() {
  log("Taste", "Info gedrückt");
  if (S.sos) return cancelSos();
  if (S.listening) stopListening();
  const p = S.person, tr = myTrain();
  if (p.where === "station") {
    const s = p.station;
    if (S.vib === "board") {
      const b = trainById(S.boardTrain);
      return say("Deine " + b.line + " Richtung " + dirName(b.line, b.dir) + ". Jetzt einsteigen.");
    }
    if (S.run === "stopped" && !L.on) return say(s + ". Keine Bahn unterwegs.", s, "Keine Bahn unterwegs");
    const r = S.dest != null && S.dest !== s ? route(s, S.dest) : null;
    if (r) {
      const f = r[0], g = gleis(f.line, f.dir, s);
      const xfer = r.length > 1 ? " Umstieg in " + f.to + "." : "";
      const hint = stationHint(s, f.line, f.dir, S.transfer);   // beim Einsteigen wie beim Umsteigen: wohin, welche Seite
      return say(f.line + " Richtung " + dirName(f.line, f.dir) + ", " + g + ", " + minText(f.line, s, f.dir) + " " + hint + xfer,
        s, f.line + " " + short(f.line, f.dir) + ": " + minShort(f.line, s, f.dir) + "<br>" + g);
    }
    // Ohne Ziel (oder am Ziel): alle Linien und Richtungen
    const deps = [];
    for (const l of linesAt(s)) {
      const k = idx(l, s);
      if (k > 0) deps.push([l, -1]);
      if (k < LINES[l].st.length - 1) deps.push([l, 1]);
    }
    const txt = deps.map(([l, d]) => l + " Richtung " + dirName(l, d) + " " + minText(l, s, d)).join(" ");
    const scr = deps.map(([l, d]) => l + " " + short(l, d) + ": " + minShort(l, s, d)).join("<br>");
    return say(txt, s, scr);
  }
  if (tr) {
    const st = LINES[tr.line].st, n = st[nextIdx(tr)];
    if (S.vib === "alight" && tr.state === "dwell") return say((st[tr.at] === S.dest ? "Jetzt aussteigen: " : "Jetzt umsteigen: ") + st[tr.at] + ".");
    if (S.dest == null || !S.leg) return say("Nächster Halt: " + n + ".", n, "Nächste Haltestelle");
    const left = remaining(tr), xfer = S.leg.to !== S.dest;
    const count = "Noch " + left + (left === 1 ? " Station" : " Stationen");
    return say("Nächster Halt: " + n + ". " + count + (xfer ? " bis zum Umstieg in " + S.leg.to : "") + ".",
      n, count + (xfer ? "<br>bis Umstieg " + S.leg.to : ""));
  }
}
// Stationen bis zum Ende der aktuellen Teilstrecke: bis zum nächsten Umstieg, sonst bis zum Ziel
function remaining(tr) {
  return Math.abs(idx(tr.line, S.leg.to) - nextIdx(tr)) + 1;
}
function startSos(how = "Beide Tasten gehalten") {
  if (S.listening) stopListening();
  S.sos = true;
  log("Notfall", how + ": Notfallkontakt wird angerufen");
  say("Notfallkontakt wird angerufen.");
  updateVibration(performance.now());
}
function cancelSos() { S.sos = false; say("Notruf abgebrochen."); updateVibration(performance.now()); }

// Sprachausgabe an/aus: Knopf „Ton“ unter der Uhr (Simulator-Einstellung, keine Uhr-Taste mehr)
function toggleSpeech() {
  S.speech = !S.speech;
  if (!S.speech) stopSpeech();
  log("System", S.speech ? "Sprachausgabe an" : "Sprachausgabe aus");
  renderSound();
  if (S.speech) speak("Sprache an.");
}

// ---------- Spracheingabe (Mikrofon): gedrückt halten, sprechen, loslassen ----------
// Nutzt die Spracherkennung des Browsers (Chrome, Edge, Safari). Ohne Spracherkennung oder ohne
// Mikrofon-Erlaubnis springt der Cursor ins Textfeld – dann tippt man ein, was die Person sagt.
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const LISTEN_MAX_MS = 15000;  // Sicherheitsgrenze: so lange hört die Uhr höchstens zu
const TAP_MS = 350;           // kürzer gedrückt = nur angetippt, nicht gesprochen
let rec = null, listenTimer = null;

// Untere Taste runter: Zuhören startet (oder laufenden Notruf abbrechen)
function micDown() {
  log("Taste", "Spracheingabe gedrückt");
  if (S.sos) { cancelSos(); return false; }
  if (S.listening) stopListening();
  startListening();
  return true;
}
// Untere Taste losgelassen: Zuhören beenden und das Gesagte auswerten
function micUp(heldMs) {
  if (!S.listening || !rec) return;   // Fallback Textfeld: Eingabe läuft bis „Senden“
  if (heldMs < TAP_MS) {
    stopListening();
    pulse("warning");
    return say("Zum Sprechen Taste gedrückt halten.", "Gedrückt halten", "");
  }
  log("Taste", "Spracheingabe losgelassen");
  finishListening();
}
// Tastatur (Enter/Leertaste auf der Taste): einmal = Zuhören an, nochmal = fertig
function micKey() {
  if (S.listening) return rec ? finishListening() : stopListening();
  micDown();
}

function startListening() {
  S.listening = true; S.temp = null;
  stopSpeech();                       // die Uhr soll sich nicht selbst hören
  clearTimeout(listenTimer);
  listenTimer = setTimeout(() => {
    if (!S.listening) return;
    log("Uhr", "Zuhören nach " + LISTEN_MAX_MS / 1000 + " s beendet");
    rec ? finishListening() : stopListening();
  }, LISTEN_MAX_MS);
  if (!Recognition) return typeInstead("Browser kann keine Spracherkennung");
  const r = new Recognition(), heard = [];
  r.lang = SPEECH.lang; r.interimResults = false; r.continuous = true; r.maxAlternatives = 5;
  r.onresult = e => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      if (e.results[i].isFinal) heard.push([...e.results[i]].map(a => a.transcript.trim()));
    }
  };
  r.onerror = e => {
    if (["not-allowed", "service-not-allowed", "network", "audio-capture"].includes(e.error)) {
      typeInstead("Spracherkennung nicht verfügbar (" + e.error + ")");
    }
  };
  r.onend = () => {
    if (rec !== r) return;            // abgebrochen oder auf Textfeld umgestiegen
    rec = null;
    userAction();                     // Antwort auf die Spracheingabe = selbst abgerufen
    if (!S.listening) return;
    stopListening();
    const full = heard.map(a => a[0]).join(" ").trim();
    if (!full) { pulse("warning"); return say("Nicht verstanden. Bitte nochmal.", "Nicht verstanden", ""); }
    handleSpoken(full, heard.flat(), "Gesprochen");
  };
  rec = r;
  try { r.start(); log("Uhr", "Hört zu … (Taste gedrückt halten)"); }
  catch (err) { typeInstead("Spracherkennung startet nicht"); }
}
// Loslassen: Erkennung sauber beenden, das Ergebnis kommt danach in onend
function finishListening() {
  if (rec) { try { rec.stop(); } catch (e) {} }
}
// Fallback: ins Textfeld tippen, die Uhr zeigt solange das Mikrofon
function typeInstead(reason) {
  log("System", reason + " – bitte ins Textfeld tippen");
  if (rec) { const r = rec; rec = null; try { r.abort(); } catch (e) {} }
  $("dest").focus(); $("dest").select();
}
// Abbrechen ohne Auswertung
function stopListening() {
  S.listening = false;
  clearTimeout(listenTimer);
  if (rec) { const r = rec; rec = null; try { r.abort(); } catch (e) {} }
}

// ---------- KI-Assistent (lokal über Ollama, läuft über die Bridge) ----------
// Nennt die Person nur eine Haltestelle, wird sie wie bisher direkt als Ziel genommen. Fragen, Befehle und Orte
// („Wann kommt meine Bahn?“, „Fahrt abbrechen“, „zur Allianz Arena“, „Ich bin gestürzt“) gehen an den Assistenten.
// Er erkennt nur die Absicht; Zeiten, Gleise und Wege sagt weiter der Simulator. Ohne Bridge oder Ollama: wie bisher.
const ASK_WORDS = /\b(wann|wie|wo|wohin|woher|welche[rsnm]?|was|warum|wieso|weshalb|muss|kann|soll|ist|bin|sind|gibt|hilfe|helfen|notfall|notruf|abbrechen|abbruch|stopp?|beenden|aufhören|nicht mehr|gestürzt|hingefallen|verletzt|angst|schwindelig|ankunft|fahrzeit|minuten|uhrzeit)\b/i;
const ASSIST_MS = 7000;   // länger nicht warten: dann lieber „Das weiß ich leider nicht.“
let assistToken = 0;
const DONT_KNOW = "Das weiß ich leider nicht. Frag mich nach deiner Fahrt oder sag mir eine Haltestelle.";
let S_ASK = null;   // Haltestelle, nach der die Uhr gerade gefragt hat („Meinst du …?“)
function handleSpoken(full, alts, how) {
  if (S_ASK && !S.sos) {
    const ask = S_ASK; S_ASK = null;
    if (/^\s*(ja|jawohl|genau|richtig|stimmt|korrekt|ja bitte|jap|jo)\b/i.test(full)) { log("Eingabe", how + ": „" + full + "“ → " + ask); return setDestination(ask); }
    if (/^\s*(nein|nee|ne|falsch|stimmt nicht)\b/i.test(full)) { log("Eingabe", how + ": „" + full + "“"); return say("Okay. Sag die Haltestelle bitte nochmal.", "Nochmal", "Haltestelle sagen"); }
  }
  SPOKEN_GUESS = null;
  const pick = spokenStation([full, ...alts]);
  if (!pick && SPOKEN_GUESS && !S.sos && !ASK_WORDS.test(full) && !ruleIntent(full)) {
    S_ASK = SPOKEN_GUESS;
    log("Eingabe", how + ": „" + full + "“ → unsicher, Rückfrage: " + S_ASK);
    pulse("warning");
    return say("Meinst du " + S_ASK + "? Sag Ja oder Nein.", S_ASK + "?", "Ja oder Nein");
  }
  if (S.sos || (pick && !ASK_WORDS.test(full))) {
    log("Eingabe", how + ": „" + full + "“" + (pick && pick !== full ? " → " + pick : ""));
    return setDestination(pick || full);
  }
  log("Eingabe", how + ": „" + full + "“ → an den Assistenten");
  askAssistant(full, () => setDestination(pick || full));
}
// Fragen nach der Ankunft: „Wann komme ich an?“, „In wie vielen Minuten bin ich da?“, „Wie lange dauert die Fahrt?“.
// Nicht gemeint ist die Ankunft der Bahn („Wann kommt meine Bahn?“), das beantwortet Info.
const ASK_ARRIVAL = /ankunft|ankomm|\bkomme? ich\b.*\b(an|da|hin)\b|\b(wann|uhr|minuten|lange?)\b.*\b(bin ich|sind wir|kommen wir|komme ich)\b|\b(bin ich|sind wir)\b.*\b(wann|minuten)\b|wann.*aussteigen|wie ?lange?\b.*(noch|dauer|fahr|brauch|unterwegs)|fahrzeit|fahrtdauer/;
const ASK_TRAIN = /\b(bahn|u-bahn|zug|u ?\d)\b.*\b(kommt|fährt|ankommt|abfährt)\b|\b(kommt|fährt)\b.*\b(bahn|u-bahn|zug|u ?\d)\b/;
// Halt, während die Person mitfährt: in der Demo bei hohem Tempo länger als in echt (siehe dwellNear)
const rideDwell = () => (L.on ? DWELL : dwellNear());
// Fahrzeit einer Teilstrecke mit Halten, in Sekunden
const legTime = g => runTime(g.line, idx(g.line, g.from), idx(g.line, g.to)) + Math.max(0, Math.abs(idx(g.line, g.to) - idx(g.line, g.from)) - 1) * rideDwell();
// Teilstrecken ab einer Haltestelle: Fahrzeit plus bei jedem Umstieg im Schnitt ein halber Takt Warten
function legsTime(from, legs) {
  let t = 0, at = from;
  for (const g of legs) { t += legTime({ ...g, from: at }); at = g.to; }
  return t + legs.slice(1).reduce((n, g) => n + headway(g.line) / 2, 0);
}
function arrivalAnswer() {
  const p = S.person, tr = myTrain();
  if (S.dest == null) return "Du hast noch kein Ziel. Sag mir, wohin du möchtest.";
  if (p.where === "station" && p.station === S.dest) return "Du bist schon an deinem Ziel " + S.dest + ".";
  const mins = sec => { const m = Math.max(1, Math.round(sec / 60)); return m + (m === 1 ? " Minute" : " Minuten"); };
  const arrive = (sec, time) => "Du bist ungefähr um " + time + " Uhr am Ziel " + S.dest + ", in etwa " + mins(sec) + ".";
  // Live: Ankunft der gewählten echten Fahrt
  if (L.on && L.plan && L.planDest === S.dest) {
    const arr = L.plan.legs.at(-1).arr, left = (arr - Date.now()) / 1000;
    if (left > 0) return arrive(left, hhmm(arr));
  }
  let sec;
  if (p.where === "station") {
    const legs = route(p.station, S.dest);
    if (!legs || !legs.length) return null;
    sec = legsTime(p.station, legs);
    // Noch keine Bahn unterwegs (Demo steht) oder Live ohne gewählte Fahrt: nur die Dauer ist bekannt
    if (L.on || S.run === "stopped") return "Die Fahrt nach " + S.dest + " dauert etwa " + mins(sec) + ".";
    sec += eta(legs[0].line, p.station, legs[0].dir) + dwellKey();
  } else if (tr && S.leg) {
    const to = idx(tr.line, S.leg.to);
    sec = runTime(tr.line, tr.pos, to) + (remaining(tr) - 1) * rideDwell() + (tr.state === "dwell" ? Math.max(0, tr.wait) : 0);
    if (S.leg.to !== S.dest) {
      const rest = route(S.leg.to, S.dest) || [];
      if (rest.length) sec += headway(rest[0].line) / 2 + legsTime(S.leg.to, rest);
    }
  } else return null;
  const m = 8 * 60 + 30 + Math.round((S.t + sec) / SIM_MIN);
  return arrive(sec, L.on ? hhmm(Date.now() + sec * 1000) : String(Math.floor(m / 60) % 24).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"));
}
// Häufige Fragen beantwortet der Simulator selbst – genau und ohne KI (das kleine Modell ordnet sie oft falsch ein)
function quickAnswer(text) {
  const t = text.toLowerCase(), p = S.person, tr = myTrain();
  const st = tr && LINES[tr.line].st;
  if (/wo bin ich|wo sind wir|wo stehe ich/.test(t)) {
    if (p.where === "station") return "Du bist an der Haltestelle " + p.station + ".";
    if (tr) return "Du fährst in der " + tr.line + " Richtung " + dirName(tr.line, tr.dir) + ". "
      + (tr.state === "dwell" ? "Die Bahn hält gerade an " + st[tr.at] + "." : "Nächster Halt: " + st[nextIdx(tr)] + ".");
  }
  if (/wie ?viel uhr (ist|haben)|wie spät/.test(t)) return "Es ist " + clock() + " Uhr.";
  const askTransfer = /umsteig|umstieg/.test(t), askCount = /wie ?viele.*(station|halt)|stationen noch|noch.*stationen|wie weit noch/.test(t);
  if (!askTransfer && !askCount && ASK_ARRIVAL.test(t) && !ASK_TRAIN.test(t)) return arrivalAnswer();
  if (!askTransfer && !askCount) return null;
  if (S.dest == null) return "Du hast noch kein Ziel. Sag mir, wohin du möchtest.";
  let legs, first = 0;   // Teilstrecken ab hier und Stationen bis zum Ende der aktuellen
  if (p.where === "station") { legs = route(p.station, S.dest) || []; first = legs.length ? legs[0].stops : 0; }
  else if (tr && S.leg) { legs = [{ to: S.leg.to }, ...(S.leg.to !== S.dest ? route(S.leg.to, S.dest) || [] : [])]; first = remaining(tr); }
  else return null;
  if (!legs.length) return "Du bist schon an deinem Ziel " + S.dest + ".";
  const total = first + legs.slice(1).reduce((n, g) => n + g.stops, 0);
  const xfers = legs.slice(0, -1).map(g => g.to);
  const xferText = xfers.length ? "Du steigst in " + xfers.join(" und ") + " um." : "Du musst nicht umsteigen.";
  const countText = "Noch " + total + (total === 1 ? " Station" : " Stationen") + " bis " + S.dest + ".";
  return askTransfer ? xferText + " " + countText : countText + (xfers.length ? " " + xferText : "");
}
// Bekannte Orte → nächste U-Bahn-Haltestelle (fest zugeordnet, ohne KI)
const ORTE = {
  "Allianz Arena, Fußballstadion, FC Bayern": "Fröttmaning",
  "Olympiapark, Olympiastadion, Olympiahalle, BMW Welt, BMW Museum": "Olympiazentrum",
  "Englischer Garten, Chinesischer Turm, LMU, Uni München": "Universität",
  "Oktoberfest, Wiesn, Bavaria": "Theresienwiese",
  "Tierpark Hellabrunn, Tierpark, Zoo": "Thalkirchen",
  "Deutsches Museum": "Fraunhoferstraße",
  "Viktualienmarkt, Neues Rathaus, Frauenkirche, Innenstadt, Fußgängerzone": "Marienplatz",
  "Stachus": "Karlsplatz (Stachus)",
  "Hofgarten, Residenz, Feldherrnhalle": "Odeonsplatz",
  "Pinakotheken, Pinakothek, TU München, Technische Universität": "Theresienstraße",
  "Glyptothek, Lenbachhaus": "Königsplatz",
  "Hochschule München, HM, Lothstraße": "Maillingerstraße",
  "Messe München, Messe, ICM": "Messestadt West",
  "Uniklinik Großhadern": "Klinikum Großhadern",
  "Forschungszentrum Garching": "Garching, Forschungszentrum",
};
const normWords = t => t.toLowerCase().replace(/ß/g, "ss").replace(/[^a-zäöü0-9]+/g, " ").trim().split(" ");
// Jedes Wort des Ortsnamens muss vorkommen; die ersten 6 Buchstaben reichen, damit gebeugte Formen passen („zum Englischen Garten“)
function findOrt(text) {
  const words = normWords(text);
  const has = w => words.some(x => (w.length <= 6 ? x === w : x.slice(0, 6) === w.slice(0, 6) && Math.abs(x.length - w.length) <= 2));
  for (const [names, station] of Object.entries(ORTE)) {
    for (const n of names.split(", ")) if (normWords(n).every(has)) return { ort: n, station };
  }
  return null;
}
// Absicht über Schlüsselwörter (ohne KI, läuft auch online). Reihenfolge: Notfall vor allem anderen.
const KEYWORDS = [
  ["notfall", /gestürzt|hingefallen|umgefallen|verletzt|hilfe|helfen|notfall|notruf|nicht gut|schlecht|schwindel|bewusstlos|blute|schmerz|angst|bedroht|überfall|krankenwagen|arzt|polizei/],
  ["abbrechen", /abbrechen|abbruch|\bstopp?\b|beenden|aufhören|nicht mehr hin|ziel löschen|vergiss/],
  ["info", /wann (kommt|fährt)|(bahn|zug) (kommt|fährt|abfährt)|nächste[rn]? (bahn|u-bahn|zug|abfahrt|halt|haltestelle)|gleis|abfahrt|welche richtung/],
];
function ruleIntent(text) {
  const ort = findOrt(text);
  if (ort) return { absicht: "ziel", haltestelle: ort.station, ort: ort.ort };
  const t = text.toLowerCase();
  for (const [absicht, re] of KEYWORDS) if (re.test(t)) return { absicht };
  return null;
}
async function askAssistant(text, fallback) {
  const quick = quickAnswer(text);
  if (quick) { log("System", "Antwort aus dem Simulator (ohne KI)"); return say(quick); }
  const rule = ruleIntent(text);
  if (rule) { log("System", "Assistent (Schlüsselwort): " + rule.absicht + (rule.ort ? " → " + rule.haltestelle + " (" + rule.ort + ")" : "")); return actOn(rule); }
  const token = ++assistToken;
  S.temp = { big: "…", small: "", until: performance.now() + ASSIST_MS, ear: true };   // Ohr: die Uhr antwortet gleich
  let r;
  try { r = await api("/api/assistant?text=" + encodeURIComponent(text) + "&ctx=" + encodeURIComponent(assistContext()), ASSIST_MS); }
  catch (err) {
    if (token !== assistToken) return;
    S.temp = null;
    // Ohne KI (online oder Ollama aus): Fragen ehrlich beantworten, sonst wie bisher als Haltestelle auswerten
    log("System", "KI nicht erreichbar (" + err.message + ")");
    if (ASK_WORDS.test(text)) return say(DONT_KNOW);
    return fallback();
  }
  if (token !== assistToken || S.listening) return;   // inzwischen neue Eingabe
  S.temp = null;
  // Die KI hält manche fremde Frage für „Info“: nur gelten lassen, wenn es wirklich um Bahn oder Halt geht
  if (r.absicht === "info" && !/bahn|zug|\bu ?\d|abfahr|fährt|gleis|halt|station|richtung|linie/i.test(text)) r = { absicht: "antwort" };
  log("System", "Assistent (KI): " + r.absicht + (r.haltestelle ? " → " + r.haltestelle : ""));
  actOn(r);
}
function actOn(r) {
  if (S.sos) return;
  switch (r.absicht) {
    case "ziel": return setDestination(r.haltestelle);
    case "info": return pressInfo();
    case "abbrechen": return cancelTrip();
    case "notfall":
      return say(S.device === "phone"
        ? "Wenn du Hilfe brauchst: Halte die Glocke oben gedrückt. Dann wird ein Notruf ausgelöst."
        : "Wenn du Hilfe brauchst: Halte beide Tasten gedrückt. Dann wird ein Notruf ausgelöst.", "Hilfe", "Beide Tasten halten");
    case "unklar":   // Rückfrage der KI („Wohin möchtest du?“) – enthält keine Fakten
      pulse("warning");
      return say(r.antwort || "Das habe ich nicht verstanden. Bitte nochmal.");
    default:   // freie Antworten der KI nicht vorlesen: ein kleines Modell erfindet sonst Fakten (z. B. Aufzüge)
      return say(DONT_KNOW);
  }
}
// Anzeige unter dem Plan: KI aktiv (lokal) oder nur Schlüsselwörter, mit Link zur Anleitung
const ASSIST_HELP = "https://github.com/CustosCaecorum/lofi-prototyp#ki-assistent-lokal-ollama";
async function checkAssistant() {
  let st = null;
  try { st = await api("/api/assistant/status", 3000); } catch (e) {}
  $("assistStatus").innerHTML = st && st.ok ? "KI-Assistent: aktiv (lokal, " + esc(st.model) + ")."
    : `KI-Assistent: nur Schlüsselwörter (Notfall, Abbrechen, Orte). Mit KI auf dem eigenen Mac: `
      + `<a href="https://ollama.com/download" target="_blank" rel="noopener">Ollama</a> installieren, `
      + `<a href="${ASSIST_HELP}" target="_blank" rel="noopener">Anleitung</a>.`;
}
setTimeout(checkAssistant, 0);   // erst nach dem Laden (API steht weiter unten)
// Fahrt per Sprache abbrechen (anders als der Knopf „Abbrechen“, der alles zurücksetzt):
// an der Haltestelle das Ziel löschen; in der Bahn an der nächsten Haltestelle aussteigen (wird zum neuen Ziel)
function cancelTrip() {
  if (S.dest == null) return say("Du hast gerade kein Ziel.");
  const d = S.dest, tr = myTrain();
  S.leg = null; S.transfer = false; S.vib = null; S.boardTrain = null; S.wrongTrain = false; S.missed = false;
  L.plan = null; L.options = []; L.planDest = null; renderTrips();
  if (tr) {
    const st = LINES[tr.line].st, now = tr.state === "dwell", stop = now ? st[tr.at] : st[nextIdx(tr)];
    S.dest = stop; S.leg = { line: tr.line, dir: tr.dir, to: stop }; S.vib = "alight";
    log("System", "Fahrt zu " + d + " per Sprache abgebrochen, aussteigen in " + stop);
    updateVibration(performance.now());
    return say("Fahrt zu " + d + " abgebrochen. " + (now ? "Steig jetzt aus: " : "Steig an der nächsten Haltestelle aus: ") + stop + ".",
      "Abgebrochen", "Aussteigen: " + stop);
  }
  S.dest = null;
  log("System", "Ziel per Sprache gelöscht: " + d);
  updateVibration(performance.now());
  say("Fahrt zu " + d + " abgebrochen. Ich begleite dich nicht mehr dorthin.", "Abgebrochen", "");
}
// Lage für den Assistenten: nur Fakten, die der Simulator sicher weiß
function assistContext() {
  const p = S.person, tr = myTrain(), out = ["Uhrzeit " + clock() + "."];
  if (p.where === "station") {
    out.push("Die Person steht an der Haltestelle " + p.station + " (Linien " + linesAt(p.station).join(", ") + ").");
  } else if (tr) {
    const st = LINES[tr.line].st;
    out.push("Die Person fährt in der " + tr.line + " Richtung " + dirName(tr.line, tr.dir) + ". "
      + (tr.state === "dwell" ? "Die Bahn hält gerade an " + st[tr.at] + ". " : "") + "Nächster Halt: " + st[nextIdx(tr)] + ".");
  }
  if (S.dest == null) out.push("Noch kein Ziel.");
  else {
    out.push("Ziel: " + S.dest + ".");
    const from = p.where === "station" ? p.station : null;
    const r = from && from !== S.dest ? route(from, S.dest) : null;
    if (r) {
      out.push("Route: " + r.map(g => g.line + " Richtung " + dirName(g.line, g.dir) + " bis " + g.to).join(", dann ") + ".");
      out.push(r.length > 1 ? "Umstieg in " + r.slice(0, -1).map(g => g.to).join(" und ") + "." : "Kein Umstieg.");
      const f = r[0];
      out.push("Nächste passende Abfahrt: " + f.line + " Richtung " + dirName(f.line, f.dir) + ", " + gleis(f.line, f.dir, from) + ", " + minText(f.line, from, f.dir));
    }
    if (tr && S.leg) {
      const left = remaining(tr);
      out.push(S.leg.to === S.dest ? "Noch " + left + " Stationen bis zum Ziel, kein Umstieg mehr."
        : "Noch " + left + " Stationen bis zum Umstieg in " + S.leg.to + ".");
    }
  }
  if (L.on) out.push("Zeiten sind echte Live-Daten der MVG.");
  return out.join("\n");
}

// ---------- Uhr-Tasten ----------
// Oben = Info (beim Loslassen). Unten = Spracheingabe (gedrückt halten, sprechen, loslassen).
// Beide Tasten zusammen gedrückt halten = Notfall (mit der Maus: Shift gedrückt halten und eine Taste halten).
const BTN = [
  { el: $("btnInfo"), down: false, used: false, t0: 0, onUp: (ms, ok) => { if (ok) pressInfo(); }, key: () => pressInfo() },
  { el: $("btnMic"),  down: false, used: false, t0: 0, onDown: micDown, onUp: ms => micUp(ms), key: micKey }
];
let both = null;   // läuft gerade „beide Tasten halten“?
function startBoth() {
  BTN.forEach(b => { b.used = true; });   // kein Einzel-Druck mehr auslösen
  if (S.listening) stopListening();
  if (both) return;
  $("watch").classList.add("holding");
  both = { timer: setTimeout(() => { $("watch").classList.remove("holding"); if (!S.sos) startSos(); }, HOLD_MS) };
}
function endBoth() {
  if (!both) return;
  clearTimeout(both.timer); $("watch").classList.remove("holding");
  if (!BTN.some(b => b.down)) both = null;
}
for (const b of BTN) {
  b.el.addEventListener("pointerdown", e => {
    e.preventDefault();
    userAction();
    try { b.el.setPointerCapture(e.pointerId); } catch (err) {}   // Maus darf beim Halten von der Taste rutschen
    b.down = true; b.used = false; b.t0 = performance.now(); b.el.classList.add("down");
    if (e.shiftKey || BTN.some(o => o !== b && o.down)) return startBoth();
    if (b.onDown && b.onDown() === false) b.used = true;
  });
  const end = ok => {
    if (!b.down) return;
    userAction();
    b.down = false; b.el.classList.remove("down");
    if (both) return endBoth();
    if (!b.used) b.onUp(performance.now() - b.t0, ok);
  };
  b.el.addEventListener("pointerup", () => end(true));
  b.el.addEventListener("pointercancel", () => end(false));
  b.el.addEventListener("click", e => { if (e.detail === 0) { userAction(); b.key(); } }); // Tastatur
}

// ---------- Ziel setzen (Spracheingabe oder Textfeld) ----------
$("stations").innerHTML = ALL.map(s => `<option value="${s}">`).join("");
$("form").addEventListener("submit", e => {
  e.preventDefault();
  userAction();
  const q = $("dest").value.trim();
  if (!q) return;
  stopListening();
  log("Eingabe", "„" + q + "“");
  const typed = () => {
    if (!findStation(q) && !S.sos) showDestError(q); else { clearDestError(); $("dest").value = ""; }
    setDestination(q);
  };
  // Eine Haltestelle wie bisher direkt; Fragen und alles andere an den KI-Assistenten (ohne ihn: wie bisher)
  if (S.sos || (findStation(q) && !ASK_WORDS.test(q))) return typed();
  clearDestError(); $("dest").value = "";
  askAssistant(q, typed);
});
// Eingabefehler als Text am Feld, mit Vorschlag (die Uhr meldet ihn zusätzlich)
function showDestError(q) {
  const d = $("dest"), hit = similarStation(q), off = hiddenStation(q);
  $("destError").textContent = off ? "Fehler: " + off + " liegt nicht auf den gezeigten Linien."
    : "Fehler: „" + q + "“ nicht gefunden." + (hit ? " Meintest du " + hit + "?" : " Bitte eine Haltestelle der Münchner U-Bahn eingeben.");
  d.setAttribute("aria-invalid", "true"); d.focus(); d.select();
}
function clearDestError() { $("destError").textContent = ""; $("dest").removeAttribute("aria-invalid"); }
function similarStation(q) {
  const dist = (a, b) => {
    let row = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      row = next;
    }
    return row[b.length];
  };
  const n = norm(q), best = stationPool().map(s => [dist(n, norm(s)), s]).sort((a, b) => a[0] - b[0])[0];
  return n && best[0] <= Math.max(2, Math.floor(n.length / 3)) ? best[1] : null;
}
$("dest").addEventListener("input", clearDestError);

function setDestination(q) {
  if (S.sos) return say("Notruf läuft. Taste drücken zum Abbrechen.");
  const name = findStation(q);
  if (!name) {
    pulse("warning");
    if (hiddenStation(q)) return say("Diese Haltestelle liegt nicht auf deiner Linie.", "Nicht auf der Linie", "Bitte erneut");
    return say("Haltestelle nicht gefunden.", "Nicht gefunden", "Bitte erneut");
  }
  const p = S.person, tr = myTrain();
  if (p.where === "station") {
    if (p.station === name) return say("Du bist schon an " + name + ".", "Schon da", name);
    S.dest = name; S.vib = null; S.boardTrain = null;
    if (L.on) {   // Live: echte Verbindung suchen, die Uhr sagt sie an, sobald sie da ist
      pulse("confirm");
      say("Ziel gespeichert: " + name + ".", name, "Ziel gespeichert", { ear: true });
      loadTrips();
      return;
    }
    const r = route(p.station, name), f = r && r[0];
    if (!f) { S.dest = null; pulse("warning"); return say("Keine Verbindung auf den gezeigten Linien.", "Keine Verbindung", "Bitte erneut"); }
    const dir = " " + f.line + " Richtung " + dirName(f.line, f.dir) + ", " + gleis(f.line, f.dir, p.station) + ".";
    const how = r.length > 1 ? " Umstieg in " + f.to + "." : "";
    pulse("confirm");
    return say("Ziel gespeichert: " + name + "." + dir + " " + stationHint(p.station, f.line, f.dir) + how, name, "Ziel gespeichert", { ear: true });
  }
  if (tr) {
    S.dest = name;
    const st = LINES[tr.line].st, n = nextIdx(tr);
    const ahead = st.filter((_, k) => (tr.dir > 0 ? k >= n : k <= n));
    let to, msg, wrong = false;
    if (ahead.includes(name)) { to = name; msg = ""; }
    else {
      // nächster Umsteigebahnhof in Fahrtrichtung, von dem aus das Ziel erreichbar ist
      const order = tr.dir > 0 ? ahead : [...ahead].reverse();
      const hub = order.find(x => isHub(x) && linesAt(x).some(l => idx(l, name) >= 0));
      if (hub) { to = hub; msg = " Umstieg in " + hub + "."; }
      else { to = st[n]; wrong = true; msg = " Falsche Richtung: nächste Haltestelle aussteigen."; }
    }
    S.leg = { line: tr.line, dir: tr.dir, to };
    S.vib = st[n] === to && tr.state === "move" ? "alight" : (tr.state === "dwell" && st[tr.at] === to ? "alight" : null);
    pulse(wrong ? "warning" : "confirm");
    return say("Ziel gespeichert: " + name + "." + msg, name, "Ziel gespeichert");
  }
}

// ---------- Steuerung ----------
function play() {
  if (S.run === "stopped") {
    // Vorlauf: Linien füllen sich mit Zügen, damit sofort Betrieb ist
    S.quiet = true;
    for (let k = 0; k < 4200; k++) { S.t += 1; stepTrains(1); }   // gut eine Stunde Betrieb vorab
    S.quiet = false;
    for (const l of LINE_IDS) for (const d of [1, -1]) S.nextSpawn[l][d] -= S.t;
    S.t = 0;
    log("System", "Simulation gestartet an " + S.person.station);
  } else if (S.run === "paused") log("System", "Weiter");
  S.run = "running";
}
function pause() {
  if (S.run !== "running") return;
  S.run = "paused"; log("System", "Pausiert");
  updateVibration(performance.now());
}
// Abbrechen = alles abbrechen: Fahrt, Ziel, Notruf, Zuhören, Ansage, Vibration. Die Person steht wieder an der Starthaltestelle.
function stop() {
  S.run = "stopped";
  [...S.trains].forEach(removeTrain);
  S.t = 0; resetSpawns();
  S.person = { where: "station", station: S.home, train: null };
  S.dest = null; S.leg = null; S.transfer = false; S.vib = null; S.boardTrain = null;
  S.sos = false; S.temp = null; S.wrongTrain = false; S.missed = false; S.nfc = null;
  stopListening(); stopSpeech();
  V.shot = null; V.lastShot = null;
  $("dest").value = ""; $("dest").blur(); clearDestError(); $("startStation").removeAttribute("aria-invalid");
  $("output").textContent = "Noch keine Ansage.";
  L.plan = null; L.options = []; L.planDest = null; renderTrips();
  log("System", "Abgebrochen: alles zurückgesetzt. Haltestelle kann gewechselt werden.");
  updateVibration(performance.now());
}
$("play").addEventListener("click", () => (S.run === "running" ? pause() : play()));
$("stop").addEventListener("click", stop);
if ($("soundBtn")) $("soundBtn").addEventListener("click", toggleSpeech);   // Ton-Knopf ist derzeit ausgeblendet, Ton bleibt an
function renderSound() {
  const b = $("soundBtn");
  if (!b) return;
  b.setAttribute("aria-pressed", String(S.speech));
}
$("speed").addEventListener("change", e => { S.speed = +e.target.value; });
if ($("clearLog")) $("clearLog").addEventListener("click", () => { S.log = []; renderLog(); });

// ---------- Karte ----------
const NS = "http://www.w3.org/2000/svg";
const U = 36;
const P = name => [POS[name][0] * U, POS[name][1] * U];
const map = $("map");
function el(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}
// Linienfarbe als CSS-Variable: die Farben je Farbschema (hell, dunkel, Kontrast) stehen in style.css
const lineVar = l => { const v = l.toLowerCase(); return `--lc:var(--${v});--lc-on:var(--on-${v});--lc-train:var(--train-${v},var(--on-${v}));--lc2:var(--${v}b,var(--${v}))`; };

// Abschnitte, auf denen mehrere Linien fahren: dort liegen die Linien nebeneinander (wie im MVG-Plan)
const GAP = 8;
const segKey = (a, b) => (a < b ? a + "|" + b : b + "|" + a);
const SEG_LINES = {};
for (const l of LINE_IDS) LINES[l].st.forEach((n, k, st) => { if (k) (SEG_LINES[segKey(st[k - 1], n)] ||= []).push(l); });
const bandOffset = (line, a, b) => { const ls = SEG_LINES[segKey(a, b)] || [line]; return (ls.indexOf(line) - (ls.length - 1) / 2) * GAP; };
function segNormal(a, b) {   // quer zum Abschnitt, immer in dieselbe Richtung (unabhängig von der Fahrtrichtung)
  const [p, q] = a < b ? [a, b] : [b, a];
  const [x1, y1] = P(p), [x2, y2] = P(q), len = Math.hypot(x2 - x1, y2 - y1) || 1;
  return [-(y2 - y1) / len, (x2 - x1) / len];
}
const bandsAt = name => Math.max(1, ...Object.entries(SEG_LINES).filter(([k]) => k.split("|").includes(name)).map(([, ls]) => ls.length));
const stationR = name => Math.max(isHub(name) ? 9 : 6, (bandsAt(name) - 1) / 2 * GAP + 7);

// Größe des Plans
{
  const xs = Object.values(POS).map(p => p[0] * U), ys = Object.values(POS).map(p => p[1] * U);
  const x0 = Math.min(...xs) - 230, y0 = Math.min(...ys) - 70;
  map.setAttribute("viewBox", `${x0} ${y0} ${Math.max(...xs) + 230 - x0} ${Math.max(...ys) + 70 - y0}`);
}

// Hindernisse für die automatische Beschriftung: Linien (Strecken), Haltestellen und Schilder (Kreise)
const OBST = { segs: [], dots: [], labels: [] };
function distPointSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
function distSegSeg(a, b) {
  const cross = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const [p1, p2] = a, [q1, q2] = b;
  if (cross(p1, p2, q1) * cross(p1, p2, q2) < 0 && cross(q1, q2, p1) * cross(q1, q2, p2) < 0) return 0;
  return Math.min(distPointSeg(...p1, ...q1, ...q2), distPointSeg(...p2, ...q1, ...q2), distPointSeg(...q1, ...p1, ...p2), distPointSeg(...q2, ...p1, ...p2));
}

// Linien zeichnen
const routeLayer = el("g", {}, map);
for (const l of LINE_IDS) {
  const st = LINES[l].st;
  let d = "";
  for (let k = 1; k < st.length; k++) {
    const a = st[k - 1], b = st[k], [nx, ny] = segNormal(a, b), o = bandOffset(l, a, b);
    const [x1, y1] = P(a), [x2, y2] = P(b);
    const A = [x1 + nx * o, y1 + ny * o], B = [x2 + nx * o, y2 + ny * o];
    d += (k === 1 ? "M" : "L") + A.join(" ") + " L" + B.join(" ") + " ";
    OBST.segs.push([A, B]);
  }
  el("path", { class: "route " + l, style: lineVar(l), d }, routeLayer);
  if (LINES[l].color2) el("path", { class: "route dash " + l, style: lineVar(l), d }, routeLayer);   // U7/U8 zweifarbig
}
for (const name of ALL) OBST.dots.push([...P(name), stationR(name)]);

const trainLayer = el("g", {}, map);
const stationG = {}, labelAt = {};
// Mögliche Lagen der Beschriftung: Richtung der Schrift und Vorzug (kleiner = lieber)
const SIDES = {
  r: { dir: [1, 0], cost: 0 }, l: { dir: [-1, 0], cost: .2 }, d: { dir: [.7071, .7071], cost: .6 }, u: { dir: [.7071, -.7071], cost: .6 },
  dl: { dir: [-.7071, .7071], cost: .8 }, ul: { dir: [-.7071, -.7071], cost: .8 }, a: { dir: [1, 0], cost: 1 }, b: { dir: [1, 0], cost: 1 }
};
function labelSeg(name, side, w) {
  const [x, y] = P(name), off = stationR(name) + 14, s = SIDES[side];
  if (side === "a" || side === "b") { const yy = side === "a" ? y - off - 4 : y + off + 4; return [[x - w / 2, yy], [x + w / 2, yy]]; }
  return [[x + s.dir[0] * off, y + s.dir[1] * off], [x + s.dir[0] * (off + w), y + s.dir[1] * (off + w)]];
}
function labelCost(name, seg) {
  let c = 0;
  for (const S2 of OBST.segs) if (distSegSeg(seg, S2) < 14) c += 10;
  for (const [cx, cy, cr] of OBST.dots) if ((cx !== P(name)[0] || cy !== P(name)[1]) && distPointSeg(cx, cy, ...seg[0], ...seg[1]) < cr + 12) c += 10;
  for (const L of OBST.labels) if (distSegSeg(seg, L) < 22) c += 10;
  return c;
}
function drawLabel(name, side) {
  const g = stationG[name], t = g.querySelector("text.lbl"), [x, y] = P(name), off = stationR(name) + 14;
  const rot = { d: 45, u: -45, dl: -45, ul: 45 }[side];
  t.removeAttribute("transform");
  if (rot != null) {
    const back = side === "dl" || side === "ul";
    Object.entries({ x: back ? -off : off, y: 7, "text-anchor": back ? "end" : "start", transform: `translate(${x},${y}) rotate(${rot})` }).forEach(([k, v]) => t.setAttribute(k, v));
  } else if (side === "a" || side === "b") {
    Object.entries({ x, y: side === "a" ? y - off + 3 : y + off + 11, "text-anchor": "middle" }).forEach(([k, v]) => t.setAttribute(k, v));
  } else {
    Object.entries({ x: side === "r" ? x + off : x - off, y: y + 7, "text-anchor": side === "r" ? "start" : "end" }).forEach(([k, v]) => t.setAttribute(k, v));
  }
}
// Beschriftungen setzen: Umsteige- und Endhaltestellen zuerst, dann der Rest
function layoutLabels() {
  OBST.labels = [];
  OBST.dots = OBST.dots.filter(d => !d.badge);   // Schilder werden danach neu gesetzt
  const order = [...ALL].sort((a, b) => (isHub(b) || isTerm(b)) - (isHub(a) || isTerm(a)));
  for (const name of order) {
    const w = stationG[name].querySelector("text.lbl").getComputedTextLength() || name.length * 10;
    const fixed = POS[name][2];
    let best = null;
    for (const side of fixed ? [fixed] : Object.keys(SIDES)) {
      const seg = labelSeg(name, side, w), c = labelCost(name, seg) + SIDES[side].cost;
      if (!best || c < best.c) best = { side, seg, c };
    }
    labelAt[name] = best;
    OBST.labels.push(best.seg);
    drawLabel(name, best.side);
  }
}
const isTerm = name => LINE_IDS.some(l => LINES[l].ends.includes(name));
for (const name of ALL) {
  const [x, y] = P(name), hub = isHub(name);
  const g = el("g", { class: "sg" }, map);
  el("circle", { class: "hit", cx: x, cy: y, r: Math.max(12, stationR(name) + 4) }, g);
  el("circle", { class: "st" + (hub ? " ic" : ""), cx: x, cy: y, r: stationR(name) }, g);
  const t = el("text", { class: "lbl", x: x + 24, y: y + 7 }, g);
  t.textContent = name;
  if (isTerm(name)) t.classList.add("term");
  if (hub) t.classList.add("ic");
  g.addEventListener("click", () => pickStation(name));
  stationG[name] = g;
}
// Liniennamen an den Enden: Linien sind so nicht nur an der Farbe zu erkennen
const BADGE_R = 30;
// Feste Lage für Schilder an engen Stellen (Rastereinheiten): "Linie:Endhaltestelle"
const BADGE_AT = { "U1:Olympia-Einkaufszentrum": [10.75, 12.25], "U7:Olympia-Einkaufszentrum": [10.75, 13.6] };
const freeAt = (x, y, r) => !OBST.segs.some(([A, B]) => distPointSeg(x, y, ...A, ...B) < r + 4)
  && !OBST.dots.some(([cx, cy, cr]) => Math.hypot(x - cx, y - cy) < r + cr + 2)
  && !OBST.labels.some(([A, B]) => distPointSeg(x, y, ...A, ...B) < r + 10);
const badgeLayer = el("g", {}, map);
function placeBadges() {
badgeLayer.replaceChildren();
OBST.dots = OBST.dots.filter(d => !d.badge);
for (const l of LINE_IDS) {
  const st = LINES[l].st;
  for (const [end, prev] of [[st[0], st[1]], [st[st.length - 1], st[st.length - 2]]]) {
    const [x, y] = P(end), [px, py] = P(prev), len = Math.hypot(x - px, y - py) || 1;
    const ux = (x - px) / len, uy = (y - py) / len, base = stationR(end) + BADGE_R + 4;
    // zuerst in Verlängerung der Linie, sonst rundherum, sonst weiter weg
    let spot = null;
    for (const dist of [base, base + 30, base + 60, base + 100]) {
      for (const ang of [0, 30, -30, 60, -60, 90, -90, 120, -120, 150, -150, 180]) {
        const r = ang * Math.PI / 180, vx = ux * Math.cos(r) - uy * Math.sin(r), vy = ux * Math.sin(r) + uy * Math.cos(r);
        if (freeAt(x + vx * dist, y + vy * dist, BADGE_R)) { spot = [x + vx * dist, y + vy * dist]; break; }
      }
      if (spot) break;
    }
    spot = spot || [x + ux * base, y + uy * base];
    if (BADGE_AT[l + ":" + end]) spot = BADGE_AT[l + ":" + end].map(v => v * U);
    const g = el("g", { class: "endlb " + l, style: lineVar(l), transform: `translate(${spot[0]},${spot[1]})` }, badgeLayer);
    el("rect", { x: -27, y: -17, width: 54, height: 34, rx: 8 }, g);
    if (LINES[l].color2) el("path", { class: "half", d: "M27 -17 L27 9 Q27 17 19 17 L-5 17 Z" }, g);
    el("text", { y: 9, "text-anchor": "middle" }, g).textContent = l;
    const dot = [spot[0], spot[1], BADGE_R]; dot.badge = true;
    OBST.dots.push(dot);
  }
}
}

layoutLabels(); placeBadges();
// Schrift Atkinson Hyperlegible lädt nach: dann Breiten neu messen, Beschriftung und Schilder neu setzen
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { layoutLabels(); placeBadges(); });

function makeFlag(text, cls) {
  const g = el("g", { class: "flag " + cls, visibility: "hidden" }, map);
  const w = text.length * 10 + 16;
  el("rect", { x: 0, y: -11, width: w, height: 22, rx: 5 }, g);
  el("text", { x: w / 2, y: 5, "text-anchor": "middle" }, g).textContent = text;
  g.w = w;
  return g;
}
const flagDest = makeFlag("ZIEL", "dest");
const flagXfer = makeFlag("UMSTIEG", "xfer");
const personG = el("g", { class: "person" }, map);
el("circle", { class: "bg", r: 13 }, personG);
el("circle", { class: "fig", cy: -3.5, r: 3 }, personG);
el("path", { class: "fig", d: "M-5.5 7 Q-5.5 0 0 0 Q5.5 0 5.5 7 Z" }, personG);

const trainShapes = new Map();
function addTrainShape(tr) {
  const g = el("g", { class: "train " + tr.line, style: lineVar(tr.line) }, trainLayer);
  el("circle", { class: "body", r: 10 }, g);
  el("text", { y: 5, "text-anchor": "middle" }, g).textContent = tr.line.slice(1);   // Ziffer zusätzlich zur Farbe
  trainShapes.set(tr.id, g);
}
// Lage eines Zugs auf seiner Linie (pos = Haltestellennummer mit Nachkommastelle)
function lineXY(line, pos, dir) {
  const st = LINES[line].st;
  const a = Math.floor(Math.max(0, Math.min(pos, st.length - 1))), b = Math.min(a + 1, st.length - 1), f = Math.max(0, pos - a);
  const A = st[a], B = st[b === a ? Math.max(a - 1, 0) : b];
  const [x1, y1] = P(A), [x2, y2] = P(B);
  const x = b === a ? x1 : x1 + (x2 - x1) * f, y = b === a ? y1 : y1 + (y2 - y1) * f;
  const [nx, ny] = segNormal(A, B), o = bandOffset(line, A, B);
  let dx = x2 - x1, dy = y2 - y1;
  if (b === a) { dx = -dx; dy = -dy; }
  const len = Math.hypot(dx, dy) || 1, off = 4 * dir;   // Richtungen leicht versetzt
  return [x + nx * o - (dy / len) * off, y + ny * o + (dx / len) * off];
}
const trainXY = tr => lineXY(tr.line, tr.pos, tr.dir);
function pickStation(name) {
  if (S.run !== "stopped") return;
  S.home = name;
  S.person = { where: "station", station: name, train: null };
  if (S.dest === name) S.dest = null;
  log("System", "Person an " + name + " platziert");
}
// Starthaltestelle eintippen (mit Vorschlagsliste) = gleichwertige Alternative zum Anklicken der Karte
const startInput = $("startStation");
startInput.value = START;
function commitStart() {
  const q = startInput.value.trim();
  if (S.run !== "stopped" || !q) { startInput.value = S.home; clearStartError(); return; }
  const name = findStation(q);
  if (!name) {
    const hit = similarStation(q), off = hiddenStation(q);
    $("startError").textContent = off ? "Fehler: " + off + " liegt nicht auf den gezeigten Linien."
      : "Fehler: Starthaltestelle „" + q + "“ nicht gefunden." + (hit ? " Meintest du " + hit + "?" : " Bitte eine Haltestelle der Münchner U-Bahn eingeben.");
    startInput.setAttribute("aria-invalid", "true");
    return;
  }
  clearStartError();
  startInput.value = name;
  if (name !== S.home) pickStation(name);
}
function clearStartError() { $("startError").textContent = ""; startInput.removeAttribute("aria-invalid"); }
startInput.addEventListener("change", () => { userAction(); commitStart(); });
startInput.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); userAction(); commitStart(); } });
startInput.addEventListener("focus", () => startInput.select());
startInput.addEventListener("input", clearStartError);
// ---------- Netzplan: Linien filtern, zoomen, verschieben ----------
// Liniennamen oben in der Überschrift sind zugleich der Filter: antippen = nur diese Linie, weitere dazu oder weg.
const shown = new Set();   // leer = alle Linien
$("lineBadges").innerHTML = LINE_IDS.map(l => `<button type="button" class="lb${LINES[l].color2 ? " dual" : ""}" style="${lineVar(l)}" data-l="${l}" aria-pressed="false" aria-label="Nur ${l} zeigen">${l}</button>`).join("")
  + `<button type="button" class="btn small" id="allLines" hidden>Alle Linien</button>`;
document.head.appendChild(Object.assign(document.createElement("style"), {
  textContent: LINE_IDS.map(l => `.map.hide-${l} .${l}:not(.mine)`).join(",") + "{display:none}"
}));
for (const name of ALL) stationG[name].dataset.lines = linesAt(name).join(" ");
function applyFilter(fit) {
  const all = shown.size === 0;
  for (const l of LINE_IDS) map.classList.toggle("hide-" + l, !all && !shown.has(l));
  for (const b of $("lineBadges").querySelectorAll(".lb")) {
    const on = shown.has(b.dataset.l);
    b.setAttribute("aria-pressed", String(on));
    b.setAttribute("aria-label", all ? "Nur " + b.dataset.l + " zeigen" : (on ? b.dataset.l + " ausblenden" : b.dataset.l + " dazunehmen"));
  }
  $("lineBadges").classList.toggle("filtered", !all);
  $("allLines").hidden = all;
  for (const name of ALL) stationG[name].classList.toggle("off", !all && !stationG[name].dataset.lines.split(" ").some(l => shown.has(l)));
  $("stations").innerHTML = stationPool().map(s => `<option value="${s}">`).join("");   // Vorschläge nur von gezeigten Linien
  fitStops();
  if (fit) fitTo(all ? null : ALL.filter(n => linesAt(n).some(l => shown.has(l))));
}
// Vor der Fahrt: Start und Ziel müssen auf den gezeigten Linien liegen. Sonst rückt die Person an die
// nächstgelegene Haltestelle dieser Linien, ein Ziel außerhalb wird gelöscht.
function fitStops() {
  if (S.run !== "stopped" || L.on) return;
  if (!served(S.home)) {
    const [x0, y0] = P(S.home);
    const near = stationPool().map(n => { const [x, y] = P(n); return [Math.hypot(x - x0, y - y0), n]; }).sort((a, b) => a[0] - b[0])[0];
    if (near) pickStation(near[1]);
  }
  if (S.dest != null && !served(S.dest)) {
    log("System", "Ziel " + S.dest + " liegt nicht auf den gezeigten Linien, gelöscht");
    S.dest = null; $("dest").value = "";
  }
}
$("lineBadges").addEventListener("click", e => {
  if (e.target.id === "allLines") { shown.clear(); applyFilter(true); $("lineBadges").querySelector(".lb").focus(); return; }
  const b = e.target.closest(".lb");
  if (!b) return;
  const l = b.dataset.l;
  shown.has(l) ? shown.delete(l) : shown.add(l);
  if (shown.size === LINE_IDS.length) shown.clear();
  applyFilter(true);
});

// Ausschnitt des Plans (viewBox). Zoomen: Knöpfe, Mausrad, Trackpad; verschieben: ziehen.
let markScale = 1;
const FULLV = (({ x, y, width, height }) => ({ x, y, w: width, h: height }))(map.viewBox.baseVal);
const view = { ...FULLV };
let follow = false;
// Seitenverhältnis der sichtbaren Fläche: der Plan füllt die ganze Fläche, auch wenn sie breiter ist als der Plan
const ratio = () => { const r = map.getBoundingClientRect(); return r.width > 50 && r.height > 50 ? r.height / r.width : FULLV.h / FULLV.w; };
const fullW = () => Math.max(FULLV.w, FULLV.h / ratio());
function setView(x, y, w) {
  const R = ratio(), maxW = fullW();
  w = Math.min(maxW, Math.max(FULLV.w / 10, w));
  const h = w * R;
  // Mitte des Ausschnitts bleibt auf dem Plan
  const cx = Math.min(FULLV.x + FULLV.w, Math.max(FULLV.x, x + w / 2)), cy = Math.min(FULLV.y + FULLV.h, Math.max(FULLV.y, y + h / 2));
  x = w >= FULLV.w ? FULLV.x + (FULLV.w - w) / 2 : Math.min(FULLV.x + FULLV.w - w, Math.max(FULLV.x, cx - w / 2));
  y = h >= FULLV.h ? FULLV.y + (FULLV.h - h) / 2 : Math.min(FULLV.y + FULLV.h - h, Math.max(FULLV.y, cy - h / 2));
  Object.assign(view, { x, y, w, h });
  // Bahnen und Person bleiben auch in der Gesamtansicht sichtbar: mindestens ca. 13 px groß auf dem Bildschirm
  const px = map.getBoundingClientRect().width;
  markScale = px > 50 ? Math.max(1, Math.min(5, (w / px) * 13 / 20)) : 1;   // Kreis 20 Einheiten → mind. 13 px
  map.setAttribute("viewBox", `${x} ${y} ${w} ${h}`);
  const full = w >= maxW - 0.5;
  $("zoomOut").setAttribute("aria-disabled", String(full));
  $("zoomFit").setAttribute("aria-disabled", String(full && shown.size === 0));
  $("zoomIn").setAttribute("aria-disabled", String(w <= FULLV.w / 10 + 0.5));
}
function zoomAt(f, cx = view.x + view.w / 2, cy = view.y + view.h / 2) {
  const w = Math.min(fullW(), Math.max(FULLV.w / 10, view.w / f)), k = w / view.w;
  setView(cx - (cx - view.x) * k, cy - (cy - view.y) * k, w);
}
function centerOn(x, y, w = view.w) { setView(x - w / 2, y - w * ratio() / 2, w); }
// Ausschnitt so wählen, dass alle Haltestellen zu sehen sind (null = ganzer Plan)
function fitTo(names) {
  if (!names || !names.length) return setView(FULLV.x, FULLV.y, fullW());
  const pts = names.map(P), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs) - 200, x1 = Math.max(...xs) + 260, y0 = Math.min(...ys) - 80, y1 = Math.max(...ys) + 80;
  const w = Math.max(x1 - x0, (y1 - y0) / ratio());
  centerOn((x0 + x1) / 2, (y0 + y1) / 2, w);
}
function svgPoint(e) {
  const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(map.getScreenCTM().inverse());
  return [pt.x, pt.y];
}
map.addEventListener("wheel", e => {
  e.preventDefault();
  const [x, y] = svgPoint(e);
  zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0025)), x, y);   // ctrlKey = Trackpad-Zoom mit zwei Fingern
}, { passive: false });
let drag = null, dragged = false;
map.addEventListener("pointerdown", e => {
  if (e.button !== 0) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, k: view.w / map.getBoundingClientRect().width };
  dragged = false;
});
map.addEventListener("pointermove", e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!dragged && Math.hypot(dx, dy) < 6) return;
  if (!dragged) { dragged = true; map.setPointerCapture(e.pointerId); map.classList.add("dragging"); follow = false; renderFollow(); }
  setView(drag.vx - dx * drag.k, drag.vy - dy * drag.k, view.w);
});
const endDrag = () => { drag = null; map.classList.remove("dragging"); };
map.addEventListener("pointerup", endDrag);
map.addEventListener("pointercancel", endDrag);
// Nach dem Verschieben kein Klick auf eine Haltestelle auslösen
map.addEventListener("click", e => { if (dragged) { e.stopPropagation(); dragged = false; } }, true);
$("zoomIn").addEventListener("click", () => zoomAt(1.6));
$("zoomOut").addEventListener("click", () => zoomAt(1 / 1.6));
$("zoomFit").addEventListener("click", () => { follow = false; renderFollow(); applyFilter(true); });
$("follow").addEventListener("click", () => {
  follow = !follow; renderFollow();
  if (follow && view.w > FULLV.w / 2.5) zoomAt(view.w / (FULLV.w / 3));
  followPerson(true);
});
function renderFollow() { $("follow").setAttribute("aria-pressed", String(follow)); }
// Mitfahren: Ausschnitt folgt der Person (an der Haltestelle oder in der Bahn)
function followPerson(now) {
  if (!follow) return;
  const p = S.person, tr = myTrain();
  const [x, y] = p.where === "station" ? P(p.station) : tr ? trainXY(tr) : [null, null];
  if (x == null) return;
  const cx = view.x + view.w / 2, cy = view.y + view.h / 2;
  if (Math.hypot(x - cx, y - cy) > 1) centerOn(now ? x : cx + (x - cx) * 0.15, now ? y : cy + (y - cy) * 0.15);   // weich hinterher
}
setView(FULLV.x, FULLV.y, fullW());
// Fenstergröße ändert sich: Ausschnitt an die neue Fläche anpassen (Mitte und Maßstab bleiben)
new ResizeObserver(() => centerOn(view.x + view.w / 2, view.y + view.h / 2, Math.min(view.w, fullW()))).observe(map.parentElement);
function placeFlag(flag, name) {
  if (!name) { flag.setAttribute("visibility", "hidden"); return; }
  const [x, y] = P(name), lab = labelAt[name], r = stationR(name);
  let tx, ty = y;
  if (lab && lab.side === "r") tx = lab.seg[1][0] + 8;
  else if (lab && lab.side === "l") tx = lab.seg[1][0] - 8 - flag.w;
  else { tx = x - flag.w / 2; ty = lab && lab.side === "a" ? y + r + 18 : y - r - 18; }
  flag.setAttribute("visibility", "visible");
  flag.setAttribute("transform", `translate(${tx},${ty})`);
}

// ---------- Live-Daten (MVG über die Bridge) ----------
// Der Browser fragt nur die Bridge (geraete/bridge.js), die Bridge fragt die MVG und speichert zwischen.
// Im Live-Modus gibt es keine simulierten Züge: Wer den Simulator bedient, löst jeden Schritt selbst aus
// (Bahn fährt ein, Abfahrt, Ankunft …). Die Uhr bekommt dabei die echten Daten der gewählten Fahrt.
// Antwortet die Bridge oder die MVG nicht, bleibt bzw. geht der Simulator in den Demo-Modus.
const API = location.protocol.startsWith("http") ? "" : "http://localhost:3000";
const STATION_ID = Object.fromEntries(Object.entries(NETZ.stations).map(([n, s]) => [n, s.id]));
const STATION_BY_ID = Object.fromEntries(Object.entries(NETZ.stations).map(([n, s]) => [s.id, n]));
const LIVE_POLL_MS = 20000;
const hhmm = t => new Date(t).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
async function api(path, ms = 12000) {
  const res = await fetch(API + path, { signal: AbortSignal.timeout(ms) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || "Bridge antwortet mit " + res.status);
  return j;
}
function setLiveStatus(text) { if ($("liveStatus").textContent !== text) $("liveStatus").textContent = text; }

$("dataMode").addEventListener("change", e => { userAction(); e.target.value === "live" ? goLive() : goDemo(); });
async function goLive() {
  setLiveStatus(" Verbinde mit der MVG …");
  try { await api("/api/status"); }
  catch (err) {
    $("dataMode").value = "demo";
    setLiveStatus(" Live nicht verfügbar (" + err.message + "). Demo läuft weiter.");
    log("System", "Live-Daten nicht erreichbar – weiter mit Demo-Daten");
    return;
  }
  stop();
  L.on = true;
  log("System", "Live: echte Abfahrten der MVG. Schritte mit „Nächster Schritt“ auslösen.");
  setLiveStatus(" Live: Abfahrten der MVG.");
  pollLive();
}
function goDemo() {
  L.on = false;
  stop();
  L.positions = []; renderLiveTrains();
  setLiveStatus("");
  log("System", "Demo: feste Daten, simulierte Züge.");
}

// Abfahrten der aktuellen Haltestelle und geschätzte Zugpositionen regelmäßig holen
let livePollTimer = null;
async function pollLive() {
  clearTimeout(livePollTimer);
  if (!L.on) return;
  const here = S.person.where === "station" ? S.person.station : null;
  const want = [...new Set([here, ...(L.plan ? L.plan.legs.map(g => g.from) : [])].filter(Boolean))];
  let ok = true;
  for (const name of want) {
    try { L.deps[name] = (await api("/api/departures?station=" + STATION_ID[name])).departures.map(d => ({ ...d, dir: depDir(d, name) })); }
    catch (err) { ok = false; }
  }
  try { const j = await api("/api/positions", 45000); L.positions = j.trains; L.posTime = j.at; }
  catch (err) { ok = false; }
  if (!L.on) return;
  setLiveStatus(ok ? " Live: Abfahrten der MVG, Stand " + hhmm(Date.now()) + "."
    : " MVG gerade nicht erreichbar" + (L.posTime ? " – letzte Daten von " + hhmm(L.posTime) : "") + ". Die Fahrt läuft mit dem Netzplan weiter.");
  livePollTimer = setTimeout(pollLive, LIVE_POLL_MS);
}
// Richtung einer Abfahrt aus ihrem Ziel bestimmen (+1 = Richtung Ende der Liste in netz.js)
function depDir(d, station) {
  if (!LINES[d.line]) return 0;
  const st = LINES[d.line].st, here = st.indexOf(station), n = norm(d.destination);
  const k = st.findIndex(x => norm(x) === n || norm(x).startsWith(n) || n.startsWith(norm(x)));
  return k < 0 || here < 0 ? 0 : Math.sign(k - here);
}
// Nächste echte Abfahrt (Zeitpunkt in ms) – zuerst aus den Live-Abfahrten, sonst aus der gewählten Fahrt
function liveNext(line, station, dir) {
  const now = Date.now();
  const deps = (L.deps[station] || []).filter(x => x.line === line && x.dir === dir && !x.cancelled);
  // Gewählte Fahrt zuerst: dieselbe Bahn in den Live-Abfahrten suchen (gleiche Planzeit), sonst Zeit aus der Fahrt
  const g = L.plan && L.plan.legs.find(g => g.line === line && g.from === station && g.dir === dir);
  if (g && g.dep >= now - 60000) return syncLeg(g).dep;
  const d = deps.find(x => x.time >= now - 30000);
  return d ? d.time : null;
}
function liveMinText(line, station, d, long) {
  const t = liveNext(line, station, d);
  if (t == null) return long ? "Abfahrtszeit unbekannt." : "?";
  const m = Math.round((t - Date.now()) / 60000);
  if (!long) return m <= 0 ? "jetzt" : m + " Min";
  return m <= 0 ? "fährt jetzt, " + hhmm(t) + "." : "um " + hhmm(t) + ", in " + m + (m === 1 ? " Minute." : " Minuten.");
}

// Echte Verbindungen von der Haltestelle der Person zum Ziel laden
async function loadTrips() {
  const from = S.person.station, to = S.dest;
  L.options = []; L.plan = null; L.planDest = to;
  renderTrips("Suche echte Verbindungen …");
  let routes;
  try { routes = (await api(`/api/trip?from=${STATION_ID[from]}&to=${STATION_ID[to]}`)).routes; }
  catch (err) {
    if (S.dest === to) renderTrips("Keine Live-Verbindung (" + err.message + "). Es gilt die Route aus dem Netzplan.");
    return;
  }
  if (S.dest !== to || S.person.station !== from || !L.on) return;   // inzwischen geändert
  const now = Date.now();
  L.options = routes.map(toPlan).filter(p => p && p.legs[0].dep >= now - 60000).slice(0, 4);
  if (!L.options.length) return renderTrips("Keine passende U-Bahn-Verbindung gefunden. Es gilt die Route aus dem Netzplan.");
  choosePlan(0);
  pollLive();
}
// Fahrt der MVG in Teilstrecken des Simulators umrechnen (nur wenn alles zum Netzplan passt)
// Abfahrt einer Teilstrecke mit den Live-Abfahrten abgleichen (gleiche Planzeit = dieselbe Bahn). Die Abfahrten
// werden öfter abgefragt als die Fahrten und haben die aktuellere Verspätung; so sagen Liste und Uhr dieselbe Zeit.
function syncLeg(g) {
  const same = (L.deps[g.from] || []).find(x => x.line === g.line && !x.cancelled && Math.abs(x.planned - g.planned) < 60000);
  if (same && same.time !== g.dep) { g.arr += same.time - g.dep; g.dep = same.time; g.delay = Math.round((same.time - g.planned) / 60000); }
  return g;
}
// echte Zeit einer Haltestelle: Planzeit plus Verspätung (wenn die MVG eine meldet)
const real = st => st.planned + (st.delay || 0) * 60000;
function toPlan(r) {
  const legs = [];
  for (const p of r.parts) {
    const names = p.stops.map(s => STATION_BY_ID[s.globalId]);
    if (!LINES[p.line] || p.cancelled || names.some(n => !n)) return null;
    const a = idx(p.line, names[0]), b = idx(p.line, names[names.length - 1]);
    if (a < 0 || b < 0 || a === b) return null;
    if (legs.length && legs[legs.length - 1].to !== names[0]) return null;
    legs.push({ line: p.line, from: names[0], to: names[names.length - 1], dir: b > a ? 1 : -1, stops: Math.abs(b - a),
      dest: p.destination, planned: p.stops[0].planned, dep: real(p.stops[0]), arr: real(p.stops[p.stops.length - 1]), delay: p.stops[0].delay || 0, platform: p.stops[0].platform, realtime: p.realtime });
  }
  return legs.length ? { legs } : null;
}
function choosePlan(i) {
  L.plan = L.options[i];
  renderTrips();
  const f = L.plan.legs[0], s = S.person.station;
  const xfer = L.plan.legs.length > 1 ? " Umstieg in " + L.plan.legs.slice(0, -1).map(g => g.to).join(" und ") + "." : "";
  log("System", "Echte Fahrt gewählt: " + L.plan.legs.map(g => `${hhmm(g.dep)} ${g.line} ${g.from} → ${g.to}`).join(", "));
  say(f.line + " Richtung " + dirName(f.line, f.dir) + ", " + gleis(f.line, f.dir, s) + ", Abfahrt " + liveMinText(f.line, s, f.dir, true) + xfer,
    s, f.line + " " + short(f.line, f.dir) + ": " + hhmm(f.dep));
}
// Auswahl nur zeigen, solange die Person noch an der Starthaltestelle der Verbindungen steht
const tripsWanted = () => L.on && S.dest != null && L.planDest === S.dest && S.person.where === "station"
  && L.options.length > 0 && L.options[0].legs[0].from === S.person.station;
function renderTrips(message) {
  const box = $("liveTrips");
  for (const p of L.options) syncLeg(p.legs[0]);
  const show = message ? L.on && S.dest != null : tripsWanted();
  box.hidden = !show;
  if (!show) { box.replaceChildren(); return; }
  if (message) { box.innerHTML = `<p class="help">${esc(message)}</p>`; return; }
  box.innerHTML = `<label>Echte Fahrt (MVG) <select id="tripSel">` + L.options.map((p, i) => {
    const f = p.legs[0], x = p.legs.length - 1;
    const text = `${hhmm(f.dep)}${f.delay > 0 ? " (+" + f.delay + ")" : ""} ${f.line} → ${f.dest}, Gleis ${f.platform}` + (x ? ` · ${x} Umstieg${x > 1 ? "e" : ""} (${p.legs.slice(0, -1).map(g => g.to).join(", ")})` : "") + ` · an ${hhmm(p.legs[x].arr)}`;
    return `<option value="${i}"${p === L.plan ? " selected" : ""}>${esc(text)}</option>`;
  }).join("") + `</select></label>`;
}
$("liveTrips").addEventListener("change", e => {
  if (e.target.id !== "tripSel" || S.person.where !== "station") return;
  userAction(); choosePlan(+e.target.value);
});

// Nächster Schritt im Live-Modus: wer den Simulator bedient, entscheidet, wann etwas passiert
function liveStep() {
  if (!L.on || S.sos || S.dest == null) return null;
  const p = S.person, tr = myTrain();
  if (p.where === "station") {
    if (p.station === S.dest) return null;
    const f = firstLeg(p.station);
    if (!f) return null;
    const here = S.trains.find(t => t.state === "dwell" && LINES[t.line].st[t.at] === p.station && t.line === f.line && t.dir === f.dir);
    if (here && S.vib === "board") return { label: "Abfahrt – Person steigt ein", run: () => { departManual(here); } };
    return { label: "Bahn fährt ein: " + f.line + " " + short(f.line, f.dir), run: () => {
      S.run = "running";
      S.trains.filter(t => t.id !== (myTrain() || {}).id).forEach(removeTrain);
      spawnAt(f.line, f.dir, idx(f.line, p.station));
    } };
  }
  if (tr) {
    const st = LINES[tr.line].st;
    if (tr.state === "move") return { label: "Ankunft: " + st[tr.next], run: () => { tr.pos = tr.next; arrive(tr, tr.next); } };
    const out = S.leg && st[tr.at] === S.leg.to;
    return { label: out ? "Abfahrt – Person steigt aus" : "Abfahrt: nächster Halt " + (st[tr.at + tr.dir] || "–"), run: () => departManual(tr) };
  }
  return null;
}
function spawnAt(line, dir, i) {
  const tr = { id: S.nextId++, line, dir, pos: i, state: "dwell", at: i, wait: DWELL, next: i + dir };
  S.trains.push(tr);
  addTrainShape(tr);
  arrive(tr, i);
}
function departManual(tr) {
  S.run = "running";
  depart(tr);
  if (tr.state === "move") tr.pos = tr.at + tr.dir * 0.5;   // auf dem Plan zwischen den Haltestellen zeigen
  if (S.person.train !== tr.id) removeTrain(tr);           // ausgestiegen: Bahn verschwindet vom Plan
}
$("stepBtn").addEventListener("click", () => { const a = liveStep(); if (a) { userAction(); a.run(); } });

// Geschätzte Positionen der echten Züge (aus Abfahrtszeiten, siehe geraete/positionen.js)
const liveLayer = el("g", { class: "live" }, map);
map.insertBefore(liveLayer, trainLayer);
function renderLiveTrains() {
  const list = L.on ? L.positions : [];
  while (liveLayer.children.length > list.length) liveLayer.lastChild.remove();
  // seit dem letzten Abruf weitergefahren (mit den Fahrzeiten aus netz.js)
  const gone = (Date.now() - L.posTime) / 60000;
  list.forEach((t, k) => {
    let g = liveLayer.children[k];
    if (!g || g.dataset.line !== t.line) {
      const ng = el("g", { class: "train est " + t.line, style: lineVar(t.line) });
      el("circle", { class: "body", r: 9 }, ng);
      el("text", { y: 5, "text-anchor": "middle" }, ng).textContent = t.line.slice(1);
      el("title", {}, ng).textContent = `${t.line} → ${t.dest} (Position geschätzt)`;
      ng.dataset.line = t.line;
      g ? liveLayer.replaceChild(ng, g) : liveLayer.appendChild(ng);
      g = ng;
    }
    const pos = advance(t.line, t.pos, t.dir, gone);
    const [x, y] = lineXY(t.line, pos, t.dir);
    g.setAttribute("transform", `translate(${x},${y}) scale(${markScale})`);
  });
}
function advance(line, pos, dir, minutes) {
  const min = LINES[line].min, n = LINES[line].st.length;
  let p = pos, left = minutes;
  while (left > 0) {
    const a = dir > 0 ? Math.floor(p) : Math.ceil(p), b = a + dir;
    if (b < 0 || b >= n) break;
    const seg = min[Math.min(a, b)] || 1.5, frac = Math.abs(p - a), need = seg * (1 - frac);
    if (left >= need) { p = b; left -= need; } else { p += dir * (left / seg); left = 0; }
    if (Math.abs(p - Math.round(p)) < 1e-6) p = Math.round(p);
  }
  return p;
}

// ---------- Vibration ----------
// Schleifen ergeben sich aus dem Zustand (Bahn fährt ein, gleich aussteigen, Notfall).
// Einmal-Muster (pulse) unterbrechen eine laufende Schleife kurz, danach läuft sie weiter.
const V = { on: false, id: null, key: null, start: 0, shot: null, shotId: 0, shotUntil: 0, shown: null, lastShot: null, lastShotUntil: 0 };
// Kurze Einmal-Vibrationen (Bestätigung, Fehler, Ansage kommt) dauern nur Sekundenbruchteile. Damit man sie im
// Simulator mitbekommt, bleiben Text, Balken und Zickzack-Linien so lange stehen. Die Uhr selbst vibriert nur kurz.
const VIB_SHOW_MS = 3000;
const patternMs = p => p.reduce((a, b) => a + b, 0);
function continuousKey() {
  if (S.sos) return "sos";
  if (S.run !== "running") return null;
  if (S.vib === "board") return "board";
  if (S.vib === "alight") return "alight";   // vor dem Umstieg wie vor dem Ziel: erst mal aussteigen
  return null;
}
function pulse(key) {
  if (S.quiet) return;
  V.shot = key; V.shotId++;
  V.shotUntil = performance.now() + patternMs(PATTERNS[key].pattern) + 100;
  if (key !== "tick") log("Vibration", "Muster: " + PATTERNS[key].label);
  updateVibration(performance.now());   // sofort senden, nicht erst im nächsten Frame
}
// Ist das Muster nach t Millisekunden gerade an (vibrieren) oder aus (Pause)?
function isOn(def, t) {
  const total = patternMs(def.pattern);
  if (def.loop) t %= total; else if (t >= total) return false;
  for (let i = 0; i < def.pattern.length; i++) {
    if (t < def.pattern[i]) return i % 2 === 0;
    t -= def.pattern[i];
  }
  return false;
}
function vibrateCmd(key) {
  const def = PATTERNS[key];
  return { cmd: "vibrate", label: def.label, pattern: def.pattern, continuous: def.loop, maxMs: key === "sos" ? SOS_MAX_MS : undefined };
}
// Vibration als Text und Balken zeigen, damit man sie auch ohne Uhr am Arm mitbekommt
const vibHead = document.createElement("b");
function renderVibration(key) {
  if (key === "tick") return;
  const def = key && PATTERNS[key];
  $("vibro").classList.toggle("on", !!key);
  $("vibText").textContent = def ? "Vibration: " + def.label : "Keine Vibration";
  $("srVib").textContent = def ? "Vibration: " + def.label : "";
  $("vibBars").replaceChildren();
  if (!def) return;
  def.pattern.forEach((ms, i) => {
    const bar = document.createElement("i");
    bar.style.flex = ms + " 1 0"; if (i % 2) bar.className = "pause";
    $("vibBars").append(bar);
  });
  $("vibBars").append(vibHead);
}
function updateVibration(now) {
  if (V.shot && now >= V.shotUntil) V.shot = null;
  const key = V.shot || continuousKey();
  const id = V.shot ? V.shot + "#" + V.shotId : key;
  if (id !== V.id) {
    const prev = V.key;
    V.id = id; V.key = key; V.start = now;
    if (key) { sendToWatch(vibrateCmd(key)); sendToPhone(vibrateCmd(key)); }
    else if (prev && (PATTERNS[prev].loop || PATTERNS[prev].state)) { sendToWatch({ cmd: "stopVibration" }); sendToPhone({ cmd: "stopVibration" }); }
    if (key && !PATTERNS[key].loop) { V.lastShot = key; V.lastShotUntil = now + patternMs(PATTERNS[key].pattern) + VIB_SHOW_MS; }
  }
  // Angezeigt wird die laufende Vibration, sonst noch eine Weile die letzte kurze
  // (Muster mit state laufen nur einmal durch, danach gilt die Situation als „still“)
  const live = key && (PATTERNS[key].loop || now - V.start < patternMs(PATTERNS[key].pattern));
  const shown = live ? key : (V.lastShot && now < V.lastShotUntil ? V.lastShot : null);
  if (shown !== V.shown) { V.shown = shown; renderVibration(shown); }
  if (key) {   // Zeiger läuft über das Muster
    const total = patternMs(PATTERNS[key].pattern), t = now - V.start;
    vibHead.style.left = Math.min(100, ((PATTERNS[key].loop ? t % total : t) / total) * 100) + "%";
  } else if (shown) vibHead.style.left = "100%";
  const on = !!key && isOn(PATTERNS[key], now - V.start);
  if (on && !V.on) wave(segMs(PATTERNS[key], now - V.start));   // jeder Impuls schickt eine Welle los
  V.on = on;
  for (const el of [$("watch"), $("phone")]) {
    el.classList.toggle("vibrating", !!shown && shown !== "tick");
    el.classList.toggle("vib", on);
  }
}
// Länge des Impulses, der nach t Millisekunden gerade läuft
function segMs(def, t) {
  if (def.loop) t %= patternMs(def.pattern);
  for (const ms of def.pattern) { if (t < ms) return ms; t -= ms; }
  return def.pattern[0];
}
// Welle hinter der Uhr: ein Kreis (Umriss wie die Uhr) läuft nach außen, wie bei einem Tropfen im Wasser.
// Jeder Impuls schickt einen Kreis los: dreimal kurz vibrieren = drei Kreise.
// Nur transform und opacity animieren: das läuft auf der Grafikkarte weiter, auch wenn die Sprachausgabe
// (Piper rechnet im Browser) den Rest der Seite kurz blockiert. Sonst bliebe der Kreis am Rand der Uhr stehen.
function wave(ms) {
  const d = parseFloat(getComputedStyle($("stage")).getPropertyValue("--w")) || 300;
  // Uhr: Kreis startet am Gehäuse. Handy: startet so breit wie das Handy und läuft weiter hinaus.
  const ph = S.device === "phone" ? $("phone").getBoundingClientRect() : null;
  const size = ph ? ph.height * 2.2 : d * 3, s0 = ph ? (ph.width + 24) / size : 1.09 / 3, dur = 1800 + Math.min(ms, 800);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const r = document.createElement("i");
  r.style.width = r.style.height = size + "px";
  $("rings").append(r);
  const at = s => `translate(-50%, -50%) scale(${s})`;
  const a = r.animate(reduce
    ? [{ transform: at(s0 * 1.3), opacity: 1 }, { transform: at(s0 * 1.3), opacity: 0 }]
    : [{ transform: at(s0), opacity: 1 }, { opacity: .8, offset: .55 }, { transform: at(1), opacity: 0 }],
    { duration: dur, easing: "cubic-bezier(.3, .5, .6, 1)" });
  a.onfinish = () => r.remove();
}
// Uhr so groß wie möglich: Durchmesser des Displays aus der Breite der Spalte berechnen
// (Platz für die Tasten und ihre Beschriftung links und rechts; die Höhe der Bühne folgt aus --w)
function fitWatch() {
  const st = $("stage"), w = st.clientWidth;
  const d = Math.min((w / 2 - 88) / .5, (w / 2 - 12) / .62, 420);
  if (d > 0) st.style.setProperty("--w", Math.round(Math.max(150, Math.min(460, d))));
  // Handy: Displayhöhe nach Fensterhöhe und Spaltenbreite
  const ph = Math.round(Math.max(360, Math.min(620, innerHeight - 300, (w - 80) * 874 / 402)));
  $("phone").style.setProperty("--ph", ph); st.style.setProperty("--ph", ph);
}
if (window.ResizeObserver) new ResizeObserver(fitWatch).observe($("stage")); else addEventListener("resize", fitWatch);
addEventListener("resize", fitWatch);
fitWatch();

// ---------- Uhr-Verbindung (watch-bridge) ----------
// Ohne laufende Bridge funktioniert der Simulator wie gehabt, nur ohne echte Uhr.
const bridge = { ws: null, watches: 0, phones: 0, noTts: false };
// Echtes Handy (handy.html auf dem iPhone, über die Bridge): bekommt im Smartphone-Modus Screen, Ansagen und Vibration
function sendToPhone(msg) {
  if (S.device !== "phone" || !bridge.phones) return;
  if (bridge.ws && bridge.ws.readyState === WebSocket.OPEN) bridge.ws.send(JSON.stringify({ ...msg, to: "phone" }));
}
function sendToWatch(msg) {
  if (S.device === "phone") return;   // Smartphone-Modus: die echte Uhr bleibt still (vorerst entweder oder)
  if (bridge.ws && bridge.ws.readyState === WebSocket.OPEN) bridge.ws.send(JSON.stringify(msg));
}
let watchScreen = null;   // zuletzt gesendeter Uhr-Bildschirm (wird einer neu verbundenen Uhr nachgereicht)
function resendLoop() {
  if (V.key && PATTERNS[V.key].loop) { sendToWatch(vibrateCmd(V.key)); sendToPhone(vibrateCmd(V.key)); }
  if (watchScreen) sendToWatch(watchScreen);
  if (phoneScreen) sendToPhone(phoneScreen);
}
function connectBridge() {
  if (location.protocol === "https:") return;   // online (z. B. GitHub Pages) läuft keine Bridge, also gar nicht erst versuchen
  let ws;
  try { ws = new WebSocket(BRIDGE_URL); } catch (e) { setTimeout(connectBridge, 3000); return; }
  ws.onopen = () => { bridge.ws = ws; if (document.visibilityState === "visible") claimPhone(); renderBridge(); resendLoop(); checkAssistant(); };
  ws.onmessage = e => {
    let m;
    try { m = JSON.parse(e.data); } catch (err) { return; }
    if (m.event === "watches") {
      const before = bridge.watches;
      bridge.watches = m.count || 0;
      if (bridge.watches > before) { bridge.noTts = false; resendLoop(); }   // Uhr kam neu dazu: laufende Schleife nachreichen
      // Uhr meldet ihre Stimme als bereit (lädt nach dem Start ein paar Sekunden): ab jetzt wieder die Uhr sprechen lassen
      if ((m.watches || []).some(w => w.tts === "ok") && bridge.noTts) { bridge.noTts = false; log("System", "Uhr-Stimme bereit, die Uhr spricht wieder"); }
      renderBridge();
    } else if (m.event === "watch-status" && m.status === "button") {
      // Tasten der echten Uhr, wie im Simulator: obere Taste = Info, untere Taste halten und sprechen = Spracheingabe,
      // beide Tasten halten = Notfall. Display antippen = Spracheingabe an/aus.
      // (Ältere Uhr-Apps melden die untere Taste als „sos“: kurz = Spracheingabe, gehalten = Notfall.)
      userAction();
      const what = m.action ? { down: "untere Taste gedrückt", up: "untere Taste losgelassen", cancel: "untere Taste (beide Tasten)" }[m.action]
        : ({ info: "obere Taste", sos: m.hold && m.button === "sos" ? "beide Tasten" : "untere Taste", mic: "Display" }[m.button] || m.button) + (m.hold ? " gehalten" : " gedrückt");
      log("Taste", "Echte Uhr: " + what);
      if (m.button === "info") pressInfo();
      else if (m.button === "mic" && m.action === "down") micDown();
      else if (m.button === "mic" && m.action === "up") micUp(m.ms || 0);
      else if (m.button === "mic" && m.action === "cancel") stopListening();
      else if (m.button === "sos" && m.hold) { stopListening(); if (S.sos) cancelSos(); else startSos("Beide Uhr-Tasten gehalten"); }
      else if (m.button === "sos" || m.button === "mic") micKey();
    } else if (m.event === "phones") {
      const before = bridge.phones;
      bridge.phones = m.count || 0;
      if (bridge.phones > before) {   // Handy kam dazu: Smartphone-Modus, aktuellen Stand nachreichen
        log("System", "Handy verbunden");
        if (S.device !== "phone") setDevice("phone");
        lastPhoneSent = ""; renderScreen(); resendLoop();
      } else if (bridge.phones < before) {
        log("System", "Handy getrennt");
        if (!bridge.phones && S.device === "phone" && !rec) S.listening = false;   // mitten im Sprechen getrennt: nicht ewig weiter „zuhören“
      }
      renderBridge();
    } else if (m.event === "phone-status") {
      phoneEvent(m);
    } else if (m.event === "watch-status" && m.status === "speech-unavailable") {
      bridge.noTts = true;                         // Uhr hat keine deutsche Stimme: ab jetzt spricht der Mac
      log("System", "Uhr kann nicht sprechen, der Mac spricht stattdessen");
      speakLocal(lastSpoken);
    }
  };
  ws.onclose = () => {
    if (bridge.ws === ws) bridge.ws = null;
    bridge.watches = 0; bridge.phones = 0; renderBridge();
    checkAssistant();   // Bridge weg (z. B. Programm beendet): KI-Hinweis nicht mehr „aktiv“ zeigen
    setTimeout(connectBridge, 3000);
  };
}
// Sind mehrere Simulator-Fenster offen, steuert nur das zuletzt benutzte das Handy (sonst antworten alle gleichzeitig)
function claimPhone() {
  if (bridge.ws && bridge.ws.readyState === WebSocket.OPEN) bridge.ws.send(JSON.stringify({ event: "active" }));
}
addEventListener("focus", claimPhone);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") claimPhone(); });
function renderBridge() {
  const el = $("bridgeStatus");
  const on = !!bridge.ws && bridge.watches > 0;
  const text = on ? "Uhr: verbunden" : bridge.ws ? "Uhr: Bridge ok, keine Uhr" : "Uhr: nicht verbunden";
  if (el.textContent !== text) el.textContent = text;   // sonst liest der Screenreader alle 3 s vor
  el.classList.toggle("on", on);
  const pe = $("phoneStatus"), pon = !!bridge.ws && bridge.phones > 0;
  const ptext = pon ? "Handy: verbunden" : bridge.ws ? "Handy: nicht verbunden (Link mit „Handy-Link-starten“)" : "Handy: nur im Simulator (Bridge läuft nicht)";
  if (pe.textContent !== ptext) pe.textContent = ptext;
  pe.classList.toggle("on", pon);
}
let phoneMicErr = "";   // letzter Fehler der Spracherkennung am Handy (z. B. Mikrofon nicht erlaubt)
// Meldungen vom echten Handy: Knöpfe, erkannter Text (die Spracherkennung läuft auf dem Handy), NFC
function phoneEvent(m) {
  if (m.status !== "tts") userAction();
  if (m.status === "hello") return log("System", "Handy: " + (m.device || "verbunden") + (m.speech === false ? " (ohne Spracherkennung)" : ""));
  if (m.status === "speech-error") phoneMicErr = m.error;
  if (m.status === "speech-error") return log("System", "Spracherkennung am Handy: " + m.error
    + ({ "not-allowed": " (Mikrofon nicht erlaubt)", "service-not-allowed": " (Diktieren/Siri am iPhone einschalten)", "no-speech": " (nichts gehört)" }[m.error] || ""));
  if (m.status === "tts") {   // Ton am Handy: kommt er nicht, spricht der Mac
    if (m.state === "failed") { log("System", "Handy kann nicht sprechen, der Mac spricht stattdessen"); speakLocal(m.text); }
    return;
  }
  if (m.status !== "button") return;
  const b = m.button, a = m.action;
  log("Taste", "Handy: " + ({ info: "Info", mic: "Sprechen", bell: "Glocke", cancel: "Notruf abbrechen", nfc: "NFC-Tag" }[b] || b)
    + (a === "down" ? " gedrückt" : a === "up" ? " losgelassen" : m.hold ? " gehalten" : ""));
  if (b === "info") { pressInfo(); return; }
  if (b === "nfc") { scanNfc(); return; }
  if (b === "cancel") { if (S.sos) cancelSos(); return; }
  if (b === "bell" && m.action === "tap") return say("Für einen Notruf die Glocke gedrückt halten.", "Gedrückt halten", "");
  if (b === "bell" && m.hold) { stopListening(); if (S.sos) cancelSos(); else startSos("Glocke am Handy gehalten"); return; }
  if (b !== "mic") return;
  if (a === "down") {
    if (S.sos) return cancelSos();
    phoneMicErr = "";
    stopListening(); S.listening = true; S.temp = null; stopSpeech();   // das Handy hört zu, nicht der Mac
    return;
  }
  if (a === "cancel") { S.listening = false; return; }
  if (a === "up") {
    if (!S.listening) return;
    S.listening = false;
    if ((m.ms || 0) < TAP_MS) { pulse("warning"); return say("Zum Sprechen Taste gedrückt halten.", "Gedrückt halten", ""); }
    const full = (m.text || "").trim(), alts = m.alts || [];
    log("System", "Handy: " + (full ? "verstanden „" + full + "“" : "nichts verstanden")
      + (m.ready != null ? ", Mikrofon bereit nach " + (m.ready / 1000).toFixed(1).replace(".", ",") + " s" : ", Mikrofon war nicht bereit")
      + (m.trace && m.trace.length ? " (" + m.trace.join(", ") + ")" : ""));
    if (!full) {
      pulse("warning");
      if (/not-allowed/.test(phoneMicErr)) return say("Das Mikrofon ist nicht erlaubt. Bitte in den Einstellungen Mikrofon und Diktieren für Safari erlauben.", "Mikrofon aus", "");
      return say("Nicht verstanden. Bitte nochmal.", "Nicht verstanden", "");
    }
    phoneMicErr = "";
    handleSpoken(full, alts, "Gesprochen (Handy)");
  }
}

// ---------- Sprachausgabe ----------
// Uhr verbunden -> die Uhr spricht. Sonst (oder ohne deutsche Stimme auf der Uhr) spricht der Mac.
const SPEECH = { lang: "de-DE", rate: 1.05, pitch: 1 };
const canSpeakLocal = "speechSynthesis" in window;
let lastSpoken = "", germanVoice = null, lastUtter = null;
// Thorsten (Piper-Modell, assets/tts/thorsten.js) erzeugt jeden Satz live im Browser
const THORSTEN = "thorsten";
const hasThorsten = typeof Thorsten !== "undefined";
let useThorsten = hasThorsten;
// Beste deutsche Stimme zuerst: Premium/Enhanced/Natural (Mac, Edge), dann Google (Chrome), dann lokale Stimmen
function voiceScore(v) {
  let s = 0;
  if (/premium|enhanced|erweitert|natural|neural|online/i.test(v.name)) s += 4;
  if (/google/i.test(v.name)) s += 3;
  if (/anna|petra|helena|katja|markus|yannick|conrad|amala/i.test(v.name)) s += 1;
  if (/eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|albert|bad news|bells|boing|bubbles|cellos|jester|organ|trinoids|whisper|zarvox/i.test(v.name)) s -= 5;
  return s;
}
function pickVoice() {
  const de = (canSpeakLocal ? speechSynthesis.getVoices() : []).filter(v => (v.lang || "").toLowerCase().startsWith("de"))
    .sort((a, b) => voiceScore(b) - voiceScore(a));
  let saved = "";
  try { saved = localStorage.getItem("voice") || ""; } catch (e) {}
  useThorsten = hasThorsten && (!saved || saved === THORSTEN);
  germanVoice = de.find(v => v.name === saved) || de[0] || null;
  const sel = $("voice");
  if (!sel) return;   // Feedback-Version: keine Stimmauswahl
  const opts = (hasThorsten ? [`<option value="${THORSTEN}"${useThorsten ? " selected" : ""}>Thorsten</option>`] : [])
    .concat(de.map(v => `<option${!useThorsten && v === germanVoice ? " selected" : ""}>${v.name}</option>`));
  sel.innerHTML = opts.length ? opts.join("") : "<option>Keine deutsche Stimme</option>";
  sel.disabled = !opts.length;
}
pickVoice();
if (canSpeakLocal) speechSynthesis.onvoiceschanged = pickVoice;
if ($("voice")) $("voice").addEventListener("change", e => {
  useThorsten = e.target.value === THORSTEN;
  if (!useThorsten) germanVoice = speechSynthesis.getVoices().find(v => v.name === e.target.value) || germanVoice;
  try { localStorage.setItem("voice", e.target.value); } catch (err) {}
  if (S.speech) { stopSpeech(); speakLocal("So klingt diese Stimme."); }
});
// Thorsten-Modell beim Start im Hintergrund laden; bis es fertig ist, spricht die Mac-Stimme
if (hasThorsten) {
  const t0 = performance.now();
  Thorsten.load().then(() => log("System", `Stimme Thorsten bereit (${((performance.now() - t0) / 1000).toFixed(1)} s geladen)`))
    .catch(e => { console.error(e); log("System", "Stimme Thorsten konnte nicht geladen werden – Mac-Stimme spricht"); });
}
// Text für die Sprachausgabe aufbereiten (Abkürzungen ausschreiben)
function speakable(t) {
  return t.replace(/St\.-/g, "Sankt-").replace(/\bMin\b/g, "Minuten").replace(/\bU(\d)\b/g, "U $1");
}
// Läuft gerade eine Ansage? Wichtig beim Umsteigen: Solange die Umstiegsansage läuft, wird keine Bahn zum Einsteigen angesagt.
// Mac spricht: genau über onstart/onend. Uhr spricht: geschätzt aus der Textlänge (~14 Zeichen pro Sekunde).
let speechBusyUntil = 0;
const estimateMs = text => 800 + (text.length / (14 * SPEECH.rate)) * 1000;
const speaking = () => S.speech && performance.now() < speechBusyUntil;
function speak(text) {
  if (!S.speech || S.quiet || !text) return;
  text = speakable(text);
  lastSpoken = text;
  speechBusyUntil = performance.now() + estimateMs(text);
  if (S.device === "phone" && bridge.phones > 0) {   // echtes Handy spricht selbst
    sendToPhone({ cmd: "speak", label: "Ansage", text, lang: SPEECH.lang, rate: SPEECH.rate, pitch: SPEECH.pitch });
  } else if (S.device === "watch" && bridge.ws && bridge.watches > 0 && !bridge.noTts) {
    sendToWatch({ cmd: "speak", label: "Ansage", text, lang: SPEECH.lang, rate: SPEECH.rate, pitch: SPEECH.pitch });
  } else speakLocal(text);
}
function speakLocal(text) {
  if (!text || S.listening) return;
  if (useThorsten && Thorsten.ready) { speakThorsten(text); return; }
  if (!canSpeakLocal) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = SPEECH.lang; u.rate = SPEECH.rate; u.pitch = SPEECH.pitch;
  if (germanVoice) u.voice = germanVoice;
  u.onstart = () => { speechBusyUntil = performance.now() + 30000; };
  u.onend = u.onerror = () => { if (lastUtter === u) speechBusyUntil = performance.now(); };
  lastUtter = u;
  // Chrome verschluckt manchmal eine Ansage direkt nach cancel(), deshalb kurz warten
  if (speechSynthesis.speaking || speechSynthesis.pending) { speechSynthesis.cancel(); setTimeout(() => speechSynthesis.speak(u), 100); }
  else speechSynthesis.speak(u);
}
// Thorsten: Satz erzeugen (fertige Sätze bleiben im Speicher) und abspielen
let audioCtx = null, thorstenSrc = null, thorstenTurn = 0;
const thorstenCache = new Map();
async function speakThorsten(text) {
  const turn = ++thorstenTurn;
  stopThorstenAudio();
  if (canSpeakLocal) speechSynthesis.cancel();
  audioCtx = audioCtx || new AudioContext();
  if (audioCtx.state === "suspended") audioCtx.resume();
  let buf = thorstenCache.get(text);
  if (!buf) {
    try {
      const { samples, sampleRate } = await Thorsten.synth(text, SPEECH.rate);
      buf = audioCtx.createBuffer(1, samples.length, sampleRate);
      buf.copyToChannel(samples, 0);
      if (thorstenCache.size > 200) thorstenCache.delete(thorstenCache.keys().next().value);
      thorstenCache.set(text, buf);
    } catch (e) { console.error(e); return; }
  }
  if (turn !== thorstenTurn || S.listening) return;   // inzwischen gestoppt oder neue Ansage
  const src = audioCtx.createBufferSource();
  src.buffer = buf; src.connect(audioCtx.destination);
  src.onended = () => { if (thorstenSrc === src) { thorstenSrc = null; speechBusyUntil = performance.now(); } };
  thorstenSrc = src;
  speechBusyUntil = performance.now() + buf.duration * 1000;
  src.start();
}
function stopThorstenAudio() {
  if (!thorstenSrc) return;
  const src = thorstenSrc; thorstenSrc = null;
  try { src.stop(); } catch (e) {}
}
function stopSpeech() {
  announceTimers.forEach(clearTimeout); announceTimers = [];
  speechBusyUntil = 0; lastUtter = null;
  thorstenTurn++; stopThorstenAudio();
  if (canSpeakLocal) speechSynthesis.cancel();
  sendToWatch({ cmd: "stopSpeech" });
  sendToPhone({ cmd: "stopSpeech" });
}

// ---------- Symbole fürs Uhr-Display ----------
// Eigene Vektor-Piktogramme (Farbe = currentColor: weiß, beim Vibrieren gelb)
const ICONS = {
  // Person geht zur Bahn und greift nach ihr
  board: `<svg viewBox="0 0 100 100" aria-hidden="true">
    <rect x="4" y="10" width="48" height="80" rx="12" fill="currentColor"/>
    <rect x="11" y="20" width="34" height="26" rx="4" fill="#000"/>
    <circle cx="38" cy="70" r="6" fill="#000"/>
    <g stroke="#000" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" fill="none">
      <path d="M73 41 L68 62 M71 45 L56 50 M74 45 L84 58 M68 62 L62 86 M68 62 L82 84"/></g>
    <g stroke="currentColor" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none">
      <path d="M71 45 L56 50 M74 45 L84 58 M68 62 L62 86 M68 62 L82 84"/>
      <path d="M73 41 L68 62" stroke-width="15"/></g>
    <circle cx="76" cy="25" r="10" fill="currentColor"/>
  </svg>`,
  // Zwei Pfeile, die sich kreuzen
  transfer: `<svg viewBox="0 0 100 100" aria-hidden="true">
    <path d="M6 30 H26 C46 30 50 70 72 70 H78" stroke="currentColor" stroke-width="11" fill="none" stroke-linecap="round"/>
    <path d="M6 70 H26 C46 70 50 30 72 30 H78" stroke="#000" stroke-width="23" fill="none"/>
    <path d="M6 70 H26 C46 70 50 30 72 30 H78" stroke="currentColor" stroke-width="11" fill="none" stroke-linecap="round"/>
    <path d="M76 14 L96 30 L76 46 Z M76 54 L96 70 L76 86 Z" fill="currentColor"/>
  </svg>`,
  // Person läuft aus der offenen Tür
  alight: `<svg viewBox="0 0 100 100" aria-hidden="true">
    <rect x="38" y="14" width="30" height="74" fill="none" stroke="currentColor" stroke-width="6"/>
    <path d="M64 8 L94 18 L94 84 L64 94 Z" fill="currentColor"/>
    <circle cx="71" cy="53" r="3.5" fill="#000"/>
    <g stroke="#000" stroke-width="15" stroke-linecap="round" stroke-linejoin="round" fill="none">
      <path d="M46 46 L40 64 M45 49 L57 55 M44 49 L32 51 L26 59 M40 64 L28 70 L14 70 M40 64 L50 74 L50 86"/></g>
    <g stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none">
      <path d="M46 46 L40 64 M45 49 L57 55 M44 49 L32 51 L26 59 M40 64 L28 70 L14 70 M40 64 L50 74 L50 86"/></g>
    <circle cx="49" cy="33" r="8" fill="currentColor"/>
  </svg>`
};
const ICON_LABEL = { board: "Einsteigen", transfer: "Umsteigen", alight: "Aussteigen" };

// ---------- Darstellung ----------
// ---------- Uhr-Display nach Figma (UI-Watch, Frames „Ready for dev“) ----------
// Alle Screens sind 416 × 416 px aufgebaut wie in Figma und werden auf die Uhrgröße skaliert.
const LINE_COLOR = Object.fromEntries(LINE_IDS.map(l => [l, LINES[l].color]));   // Uhr-Display: Hauptfarbe der Linie
const WATCH_ASSET = "assets/watch/";
// Welcher Figma-Screen gerade gilt
function screenContent() {
  if (S.sos) return { face: "notfall" };
  if (S.listening) return { face: "sprache" };
  const p = S.person, tr = myTrain();
  if (S.vib === "board") {
    const b = trainById(S.boardTrain);
    return { face: "einsteigen", line: b ? b.line : null, mode: "vib" };
  }
  if (S.vib === "alight" && S.leg) {
    const final = S.leg.to === S.dest;
    const atStop = tr && tr.state === "dwell" && LINES[tr.line].st[tr.at] === S.leg.to;
    if (final) return atStop ? { face: "aussteigen", mode: "vib" } : { face: "aussteigenFz", num: 1, mode: "vib" };
    const nx = nextLineAfter(S.leg.to);
    return atStop ? { face: "umsteigenHst", line: nx, mode: "vib" } : { face: "umsteigenFz", line: nx, num: 1, mode: "vib" };
  }
  // Smartphone an den NFC-Tag gehalten: Linien der Haltestelle, solange die Ansage läuft
  if (S.device === "phone" && S.nfc && performance.now() < S.nfc.until && p.where === "station" && p.station === S.nfc.station)
    return { face: "nfc", station: S.nfc.station };
  // Antwort der Uhr (Info, Wo bin ich?, Eingabe …) = Ohr-Screen
  // Ohr-Screen nur, solange das Display sonst nichts zeigt (Start, Fehler bei der Eingabe).
  // Steht schon Linie, Farbe oder Zahl drauf, bleibt der Screen.
  const showsInfo = S.dest != null && !(p.where === "station" && p.station === S.dest);
  if (S.temp && performance.now() < S.temp.until && (S.temp.ear || !showsInfo)) return { face: "info" };
  if (S.dest == null) return { face: "idle" };
  if (p.where === "station") {
    if (p.station === S.dest) return { face: "idle" };
    const f = firstLeg(p.station);
    if (!f) return { face: "idle" };
    return S.transfer ? { face: "umsteigenHst", line: f.line } : { face: "einsteigen", line: f.line };
  }
  if (tr && S.leg) {
    if (S.leg.to !== S.dest) return { face: "umsteigenFz", line: nextLineAfter(S.leg.to), num: remaining(tr) };
    return { face: "aussteigenFz", num: remaining(tr) };
  }
  return { face: "idle" };
}
// Linie, in die man an der Umsteigehaltestelle wechselt
function nextLineAfter(station) {
  if (S.dest == null) return null;
  const r = route(station, S.dest);
  return r && r[0] ? r[0].line : null;
}
const FACE_LABEL = {
  idle: "Bereit: Info links, Spracheingabe rechts, Notfall beide Tasten", einsteigen: "Einsteigen", umsteigenHst: "Umsteigen",
  umsteigenFz: "Umsteigen", aussteigen: "Aussteigen", aussteigenFz: "Aussteigen", info: "Ansage", notfall: "Notfall",
  sprache: "Spracheingabe: Uhr hört zu", nfc: "NFC-Info"
};
function faceHtml(c) {
  const img = (file, cls) => `<img class="${cls}" src="${WATCH_ASSET}${file}?v=fb9" alt="">`;
  const line = c.line ? `<span class="t line">${c.line}</span>` : "";
  // U7/U8: schräg geteilt, unten rechts die zweite Farbe (wie die Linienschilder und die echte Uhr)
  const bg = !c.line ? "#000" : LINES[c.line] && LINES[c.line].color2
    ? `linear-gradient(135deg, ${LINES[c.line].color} 50%, ${LINES[c.line].color2} 50%)` : LINE_COLOR[c.line];
  switch (c.face) {
    case "idle":        return `<div class="face">${img("idle.svg", "full")}</div>`;
    case "info":        return `<div class="face">${img("info.svg", "full")}</div>`;
    case "sprache":     return `<div class="face">${img("spracheingabe.svg", "full")}</div>`;
    case "aussteigen":  return `<div class="face">${img("aussteigen.svg", "full")}</div>`;
    case "einsteigen":  return `<div class="face" style="background:${bg}">${line}${img("icon-einsteigen.svg", "i-einsteigen")}</div>`;
    case "umsteigenHst":return `<div class="face" style="background:${bg}">${line}${img("icon-umsteigen.svg", "i-umsteigen")}</div>`;
    case "umsteigenFz": return `<div class="face" style="background:${bg}"><div class="fzrow">${img("icon-umsteigen.svg", "i-umsteigen-klein")}<span class="t num-top">${c.num}</span></div>${line}</div>`;
    case "aussteigenFz":return `<div class="face"><span class="t num-bottom">${c.num}</span>${img("icon-aussteigen.svg", "i-aussteigen")}</div>`;
    case "notfall":     return `<div class="face sos"><span class="t sos-text">SOS</span>${img("icon-notfall.svg", "i-notfall")}</div>`;
  }
  return `<div class="face"></div>`;
}
let lastScreen = "";
function renderScreen() {
  const c = screenContent();
  const html = faceHtml(c);
  const key = html + c.mode;
  if (key !== lastScreen) {
    watchScreen = { cmd: "screen", label: "Display", face: c.face, line: c.line || "", num: c.num != null ? c.num : null, mode: c.mode || "" };
    sendToWatch(watchScreen);
    const sc = $("screen");
    sc.className = "screen" + (c.mode ? " " + c.mode : "");
    const num = c.num != null ? ", noch " + c.num + (c.num === 1 ? " Station" : " Stationen") : "";
    sc.setAttribute("aria-label", FACE_LABEL[c.face] + (c.line ? " " + c.line : "") + num);
    sc.innerHTML = html;
    lastScreen = key;
  }
  if (S.device === "phone") renderPhone();
}

// ---------- Smartphone (Figma „UI Handy“, 402 × 874) ----------
// Gleicher Ablauf wie die Uhr, aber Info und Sprechen sind große Knöpfe auf dem Display (oben Info, unten
// Sprechen), auf dem Startbildschirm dazu die Glocke für den Notfall (gedrückt halten). Neu: NFC-Info an der
// Haltestelle. Das Handy an den NFC-Tag halten, dann sagt es alle Linien und Richtungen an (auch ohne Netz).
const devEl = () => $(S.device === "phone" ? "phone" : "watch");
const ph = { act: null, t0: 0, timer: null, info: false };   // gedrückter Knopf; info = Antwort auf Info läuft noch
// Bildschirm fürs Handy: wie screenContent(), aber Sprechen während der Fahrt behält den Screen
// (den Sprech-Screen gibt es nur am Start), NFC mit den Linien-Kacheln
function phoneContent() {
  let c = screenContent();
  if (c.face === "sprache") {
    const l = S.listening, t = S.temp;
    S.listening = false; S.temp = null;
    const base = screenContent();
    S.listening = l; S.temp = t;
    if (base.face !== "idle") c = base;
  }
  if (c.face === "nfc") c = { ...c, lines: nfcTiles(c.station) };
  return c;
}
function phoneHtml(c) {
  // Ausgefüllt (ohne weißen Ring): solange gedrückt, Sprechen solange zugehört wird, Info solange die Antwort läuft
  if (ph.info && !speaking() && ph.act !== "info") ph.info = false;
  return phoneFaceHtml(c, { info: ph.act === "info" || ph.info, mic: ph.act === "mic" || S.listening, bell: ph.act === "bell" });
}
let lastPhone = "";
let phoneScreen = null, lastPhoneSent = "";   // zuletzt ans echte Handy geschickter Bildschirm
function renderPhone() {
  const c = phoneContent();
  // echtes Handy (handy.html über die Bridge): bekommt denselben Bildschirm
  phoneScreen = { cmd: "screen", label: "Handy-Display", face: c.face, line: c.line || "", num: c.num != null ? c.num : null, mode: c.mode || "", lines: c.lines || [] };
  const sent = JSON.stringify(phoneScreen);
  if (sent !== lastPhoneSent) { lastPhoneSent = sent; sendToPhone(phoneScreen); }
  const html = phoneHtml(c);
  if (html === lastPhone) return;
  lastPhone = html;
  const sc = $("pscreen"), had = sc.contains(document.activeElement) && document.activeElement.dataset.act;
  sc.innerHTML = html;
  const num = c.num != null ? ", noch " + c.num + (c.num === 1 ? " Station" : " Stationen") : "";
  sc.setAttribute("aria-label", "Smartphone: " + (c.face === "nfc" ? "NFC-Info " + c.station + ", Linien " + c.lines.join(", ")
    : FACE_LABEL[c.face].replace(/^Bereit: .*/, "Bereit") + (c.line ? " " + c.line : "") + num));
  if (had) { const b = sc.querySelector(`[data-act="${had}"]`); if (b) b.focus(); }   // Fokus bleibt beim Neuzeichnen
}
// Linien an einer Haltestelle (nur die, die der Linienfilter zeigt)
const nfcLines = station => linesAt(station).filter(lineOn);
// Kacheln auf dem NFC-Screen: höchstens 4. Sind es mehr, fallen zuerst U7 und U8 weg (fahren auf den Gleisen
// von U1/U2/U3 mit); angesagt werden trotzdem alle Linien.
function nfcTiles(station) {
  let ls = nfcLines(station);
  if (ls.length > 4) ls = ls.filter(l => !["U7", "U8"].includes(l)).concat(ls.filter(l => ["U7", "U8"].includes(l)));
  return ls.slice(0, 4);
}
// NFC-Tag an der Haltestelle: Station, alle Linien mit Richtung und Gleis, Abfahrt sofern Bahnen fahren
function scanNfc() {
  userAction();
  if (S.device !== "phone") return;
  const p = S.person;
  if (S.sos) return;
  if (p.where !== "station") { pulse("warning"); return say("Kein NFC-Tag in der Nähe. Die Tags hängen an den Haltestellen.", null, ""); }
  const s = p.station, times = S.run === "running" || L.on;
  const parts = [];
  for (const l of nfcLines(s)) {
    const k = idx(l, s);
    for (const d of [-1, 1]) {
      if ((d < 0 && k === 0) || (d > 0 && k === LINES[l].st.length - 1)) continue;
      parts.push(l + " Richtung " + dirName(l, d) + ", " + gleis(l, d, s) + (times ? ", " + minText(l, s, d) : "."));
    }
  }
  const text = "Haltestelle " + s + ". " + parts.join(" ");
  log("NFC", "Tag gelesen: " + s);
  pulse("confirm");
  S.temp = null;
  S.nfc = { station: s, until: performance.now() + Math.max(8000, estimateMs(text) + 1500) };
  say(text);
}
$("nfcBtn").addEventListener("click", scanNfc);
// Knöpfe auf dem Handy-Display (Zeigerereignisse am Display, weil es sich beim Drücken neu zeichnet)
$("pscreen").addEventListener("pointerdown", e => {
  const b = e.target.closest("[data-act]");
  if (!b || e.button) return;
  e.preventDefault(); userAction();
  try { $("pscreen").setPointerCapture(e.pointerId); } catch (err) {}
  ph.act = b.dataset.act; ph.t0 = performance.now();
  if (ph.act === "cancel") { ph.act = null; if (S.sos) cancelSos(); return; }
  if (ph.act === "mic" && micDown() === false) ph.act = null;
  if (ph.act === "bell") {   // Notfall: Glocke gedrückt halten, roter Ring um das Handy füllt sich
    if (S.sos) { ph.act = null; return cancelSos(); }
    $("phone").classList.add("holding");
    ph.timer = setTimeout(() => { $("phone").classList.remove("holding"); ph.act = null; if (!S.sos) startSos("Glocke am Handy gehalten"); }, HOLD_MS);
  }
  renderScreen();
});
function phoneUp(ok) {
  const a = ph.act;
  if (!a) return;
  ph.act = null; clearTimeout(ph.timer); $("phone").classList.remove("holding");
  userAction();
  if (a === "info" && ok) { pressInfo(); ph.info = true; }
  if (a === "mic") micUp(performance.now() - ph.t0);
  renderScreen();
}
$("pscreen").addEventListener("pointerup", () => phoneUp(true));
$("pscreen").addEventListener("pointercancel", () => phoneUp(false));
$("pscreen").addEventListener("click", e => {   // Tastatur: Enter/Leertaste auf einem Knopf
  const b = e.target.closest("[data-act]");
  if (!b || e.detail !== 0) return;
  userAction();
  if (b.dataset.act === "info") { pressInfo(); ph.info = true; }
  else if (b.dataset.act === "mic") micKey();
  else if (b.dataset.act === "cancel" && S.sos) cancelSos();
  else if (b.dataset.act === "bell") S.sos ? cancelSos() : startSos("Glocke am Handy (Tastatur)");
});
// Gerät wählen: Smartwatch oder Smartphone
function setDevice(dev) {
  if (dev === S.device && $(dev).hidden === false) return;
  if (dev === "phone") { sendToWatch({ cmd: "stopVibration" }); }   // echte Uhr verstummt
  S.device = dev;
  try { localStorage.setItem("device", dev); } catch (e) {}
  const phone = dev === "phone";
  $("watch").hidden = phone; $("phone").hidden = !phone;
  $("stage").classList.toggle("phone-mode", phone);
  $("nfcRow").hidden = !phone;
  $("bridgeStatus").hidden = phone;
  $("hWatch").textContent = phone ? "Smartphone" : "Smartwatch";
  for (const b of document.querySelectorAll(".mode")) b.setAttribute("aria-pressed", String(b.dataset.device === dev));
  $("sosNote").innerHTML = phone
    ? "<strong>Notfall:</strong> Glocke auf dem Startbildschirm gedrückt halten oder hier gedrückt halten:"
    : '<strong>Notfall:</strong> beide Uhr-Tasten gedrückt halten<span class="mouse"> (Maus: Shift + Taste halten)</span> oder hier gedrückt halten:';
  S.nfc = null; lastPhone = ""; lastScreen = "";
  fitWatch(); renderScreen();
  if (!phone) resendLoop();   // zurück zur Uhr: laufende Schleife und Bildschirm nachreichen
  log("System", "Gerät: " + (phone ? "Smartphone" : "Smartwatch"));
}
for (const b of document.querySelectorAll(".mode")) b.addEventListener("click", () => { userAction(); setDevice(b.dataset.device); });
const esc = t => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function renderLog() {
  if (!$("log")) return;   // Protokoll ist ausgeblendet (läuft weiter in S.log)
  $("log").innerHTML = S.log.map(l => `<li><span class="time">${l.time}</span><span class="type t-${l.type}">${l.type}</span><span>${esc(l.text)}</span></li>`).join("");
}
function renderMap() {
  const p = S.person, tr = myTrain();
  map.classList.toggle("pick", S.run === "stopped");
  for (const name of ALL) {
    stationG[name].classList.toggle("here", p.where === "station" && p.station === name);
    stationG[name].classList.toggle("dest", name === S.dest);
  }
  placeFlag(flagDest, S.dest);
  let xfer = null;
  if (S.dest != null) {
    if (p.where === "station" && p.station !== S.dest) { const r = route(p.station, S.dest); if (r && r.length > 1) xfer = r[0].to; }
    else if (tr && S.leg && S.leg.to !== S.dest) xfer = S.leg.to;
  }
  placeFlag(flagXfer, xfer);
  for (const t of S.trains) {
    const g = trainShapes.get(t.id);
    if (!g) continue;
    const [x, y] = trainXY(t);
    g.setAttribute("transform", `translate(${x},${y}) scale(${markScale})`);
    g.classList.toggle("mine", p.where === "train" && p.train === t.id);
  }
  if (p.where === "station") {
    const [x, y] = P(p.station);
    personG.setAttribute("visibility", "visible");
    personG.setAttribute("transform", `translate(${x},${y}) scale(${markScale})`);
  } else personG.setAttribute("visibility", "hidden");
  followPerson();
}
function renderControls() {
  const r = S.run, p = S.person;
  const running = r === "running";
  // nur bei Änderung schreiben: diese Funktion läuft in jedem Bild
  const set = (id, text) => { const e = $(id); if (e.textContent !== text) e.textContent = text; };
  const playText = $("play").querySelector("span"), playLabel = running ? "Pause" : r === "paused" ? "Weiter" : "Start";
  if (playText.textContent !== playLabel) playText.textContent = playLabel;
  set("sosBtn", S.sos ? "Notruf abbrechen" : "Notfall halten");
  $("sosBtn").classList.toggle("active", S.sos);
  $("startStation").disabled = r !== "stopped";
  if (document.activeElement !== startInput && !startInput.hasAttribute("aria-invalid") && startInput.value !== S.home) startInput.value = S.home;
  $("playIcon").setAttribute("d", running ? "M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" : "M7 4.5v15l12.5-7.5z");
  let hint;
  if (r === "stopped") hint = "Person steht an " + S.home + ". Ziel sagen oder tippen, dann Start.";
  else if (p.where === "train") hint = "Person fährt mit der " + myTrain().line + ". Die Uhr vibriert vor dem " + (S.leg && S.leg.to !== S.dest ? "Umsteigen." : "Aussteigen.");
  else if (S.dest == null) hint = "Person wartet an " + p.station + ". Ziel sagen (rechte Uhr-Taste) oder tippen.";
  else if (p.station === S.dest) hint = "Person ist am Ziel " + S.dest + " angekommen. Neues Ziel eingeben oder abbrechen.";
  else if (S.transfer) hint = "Person steigt an " + p.station + " um. Die Uhr vibriert, wenn die Anschlussbahn einfährt.";
  else hint = "Person wartet an " + p.station + ". Die Uhr vibriert, wenn die richtige Bahn einfährt.";
  if ($("maphint").textContent !== hint) $("maphint").textContent = hint;
  // Live: statt Start/Tempo der Knopf „Nächster Schritt“
  $("play").hidden = L.on; $("speedLabel").hidden = L.on;
  document.body.classList.toggle("live-on", L.on);
  if (!$("liveTrips").hidden !== tripsWanted() && !(!$("liveTrips").hidden && !L.options.length)) renderTrips();
  const step = L.on ? liveStep() : null, sb = $("stepBtn");
  sb.hidden = !L.on;
  sb.setAttribute("aria-disabled", String(!step));
  set("stepLabel", step ? step.label : (S.dest == null ? "Erst Ziel eingeben" : S.person.station === S.dest ? "Ziel erreicht" : "Nächster Schritt"));
  if (L.on && r === "stopped") hint = "Live: Person steht an " + S.home + ". Ziel sagen oder tippen, dann Fahrt wählen und Schritt für Schritt auslösen.";
  if (hint !== $("maphint").textContent) $("maphint").textContent = hint;
  const ea = errorAction(), eb = $("errBtn");
  eb.setAttribute("aria-disabled", String(!ea));   // bleibt sichtbar, damit der Tastaturfokus nicht verloren geht
  set("errBtn", ea ? ea.label : "Testfehler: gerade keiner");
}

// ---------- Schleife ----------
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000) * S.speed;
  last = now;
  if (S.run === "running" && !L.on) { S.t += dt; stepTrains(dt); }   // Live: keine simulierten Züge
  renderScreen(); renderMap(); renderLiveTrains(); renderControls(); updateVibration(now);
  requestAnimationFrame(loop);
}
// ---------- Anzeige: Farben und Schriftgröße ----------
for (const [id, attr, def] of [["theme", "data-theme", "auto"], ["textSize", "data-size", "100"]]) {
  if (!$(id)) continue;   // Feedback-Version: keine Auswahl, Systemeinstellung gilt
  const sel = $(id), apply = v => document.documentElement.setAttribute(attr, v);
  let saved = def;
  try { saved = localStorage.getItem(id) || def; } catch (e) {}
  sel.value = saved; if (!sel.value) sel.value = def;
  apply(sel.value);
  sel.addEventListener("change", () => { apply(sel.value); try { localStorage.setItem(id, sel.value); } catch (e) {} });
}

renderLog();
renderSound();
renderBridge();
connectBridge();
requestAnimationFrame(loop);
// zuletzt gewähltes Gerät wiederherstellen
{ let d = "watch"; try { d = localStorage.getItem("device") || "watch"; } catch (e) {} setDevice(d === "phone" ? "phone" : "watch"); }
