/* ÖPNV-Begleiter Simulator – U2 + U3 mit Umstieg
 * Eingabe per Mikrofon (Spracherkennung im Browser) oder Textfeld, Ausgabe als Ansage, im Ausgabefeld und im Log.
 * Uhr-Tasten: oben = Info, unten = Spracheingabe, beide zusammen gedrückt halten = Notfall
 */

// ---------- Netz ----------
const LINES = {
  U2: {
    ends: ["Feldmoching", "Messestadt Ost"],
    st: ["Feldmoching", "Hasenbergl", "Dülferstraße", "Harthof", "Am Hart", "Frankfurter Ring", "Milbertshofen",
      "Scheidplatz", "Hohenzollernplatz", "Josephsplatz", "Theresienstraße", "Königsplatz", "Hauptbahnhof",
      "Sendlinger Tor", "Fraunhoferstraße", "Kolumbusplatz", "Silberhornstraße", "Untersbergstraße", "Giesing",
      "Karl-Preis-Platz", "Innsbrucker Ring", "Josephsburg", "Kreillerstraße", "Trudering", "Moosfeld",
      "Messestadt West", "Messestadt Ost"]
  },
  U3: {
    ends: ["Moosach", "Fürstenried West"],
    st: ["Moosach", "Moosacher St.-Martins-Platz", "Oberwiesenfeld", "Olympiazentrum", "Petuelring",
      "Scheidplatz", "Bonner Platz", "Münchner Freiheit", "Giselastraße", "Universität", "Odeonsplatz",
      "Marienplatz", "Sendlinger Tor", "Goetheplatz", "Poccistraße", "Implerstraße", "Brudermühlstraße",
      "Thalkirchen", "Obersendling", "Aidenbachstraße", "Machtlfinger Straße", "Forstenrieder Allee",
      "Basler Straße", "Fürstenried West"]
  }
};
const LINE_IDS = Object.keys(LINES);

// Schematische Lage (x, y in Rastereinheiten) und Beschriftungsseite: r = rechts, l = links, d = schräg nach unten
const POS = {
  "Feldmoching": [10, 1, "r"], "Hasenbergl": [10, 2, "r"], "Dülferstraße": [10, 3, "r"], "Harthof": [10, 4, "r"],
  "Am Hart": [10, 5, "r"], "Frankfurter Ring": [10, 6, "r"], "Milbertshofen": [10, 7, "r"], "Scheidplatz": [10, 8, "r"],
  "Hohenzollernplatz": [9, 9, "l"], "Josephsplatz": [8, 10, "l"], "Theresienstraße": [8, 11.33, "l"],
  "Königsplatz": [8, 12.67, "l"], "Hauptbahnhof": [8, 14, "l"], "Sendlinger Tor": [10, 16, "l"],
  "Fraunhoferstraße": [11, 17, "r"], "Kolumbusplatz": [12, 18, "r"], "Silberhornstraße": [13, 19, "r"],
  "Untersbergstraße": [14, 20, "r"], "Giesing": [15, 21, "r"], "Karl-Preis-Platz": [16, 22, "r"],
  "Innsbrucker Ring": [17, 23, "d"], "Josephsburg": [18.3, 23, "d"], "Kreillerstraße": [19.6, 23, "d"],
  "Trudering": [20.9, 23, "d"], "Moosfeld": [22.2, 23, "d"], "Messestadt West": [23.5, 23, "d"], "Messestadt Ost": [24.8, 23, "d"],
  "Moosach": [5, 3, "l"], "Moosacher St.-Martins-Platz": [6, 4, "l"], "Oberwiesenfeld": [7, 5, "l"],
  "Olympiazentrum": [8, 6, "l"], "Petuelring": [9, 7, "l"], "Bonner Platz": [11, 9, "r"],
  "Münchner Freiheit": [12, 10, "r"], "Giselastraße": [12, 11, "r"], "Universität": [12, 12, "r"],
  "Odeonsplatz": [12, 13, "r"], "Marienplatz": [12, 14, "r"], "Goetheplatz": [10, 17, "l"], "Poccistraße": [10, 18, "l"],
  "Implerstraße": [10, 19, "l"], "Brudermühlstraße": [10, 20, "l"], "Thalkirchen": [9, 21, "l"], "Obersendling": [8, 22, "l"],
  "Aidenbachstraße": [7, 23, "l"], "Machtlfinger Straße": [6, 24, "l"], "Forstenrieder Allee": [5, 25, "l"],
  "Basler Straße": [4, 26, "l"], "Fürstenried West": [3, 27, "l"]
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

// Zeiten in Simulations-Sekunden (bei Tempo 1× = echte Sekunden)
const SEG = 3;          // Fahrt zwischen zwei Haltestellen
const DWELL = 1.5;      // normaler Halt
const DWELL_KEY = 6;    // Halt, wenn die Person ein-, aus- oder umsteigt (= Zeit für "Fehler: Ausstieg verpassen")
const DWELL_NEAR = 4;   // Halt, wenn die Person am Bahnsteig steht oder in der Bahn sitzt (= Zeit für die anderen Fehler-Knöpfe)
const HEADWAY = 21;     // Takt je Linie und Richtung (7 Minuten)
const SIM_MIN = 3;      // 3 Sim-Sekunden = 1 angezeigte Minute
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
const BRIDGE_URL = "ws://" + (location.hostname || "localhost") + ":3000/ws?role=wizard"; // watch-bridge auf dem Mac

// ---------- Netz-Hilfen ----------
const idx = (line, name) => LINES[line].st.indexOf(name);
const linesAt = name => LINE_IDS.filter(l => idx(l, name) >= 0);
const isHub = name => linesAt(name).length > 1;
const dirName = (line, d) => (d > 0 ? LINES[line].ends[1] : LINES[line].ends[0]);
const short = (line, d) => dirName(line, d).split(" ")[0];
function gleis(line, d, station) {
  const base = line === "U2" && isHub(station) ? 2 : 0;
  return "Gleis " + (base + (d > 0 ? 2 : 1));
}
function leg(line, from, to) {
  const a = idx(line, from), b = idx(line, to);
  return { line, from, to, dir: b > a ? 1 : -1, stops: Math.abs(b - a) };
}
// Route mit höchstens einem Umstieg
function route(from, to) {
  if (from === to) return [];
  let best = null, cost = Infinity;
  for (const l of linesAt(from)) {
    if (idx(l, to) >= 0) {
      const g = leg(l, from, to);
      if (g.stops < cost) { cost = g.stops; best = [g]; }
    }
  }
  if (best) return best;
  for (const la of linesAt(from)) for (const lb of linesAt(to)) {
    if (la === lb) continue;
    for (const x of LINES[la].st) {
      if (x === from || idx(lb, x) < 0) continue;
      const g1 = leg(la, from, x), g2 = leg(lb, x, to), c = g1.stops + g2.stops + 2;
      if (c < cost) { cost = c; best = [g1, g2]; }
    }
  }
  return best;
}

// ---------- Zustand ----------
const START = "Marienplatz";
const S = {
  run: "stopped", speed: 1, t: 0,
  home: START, dest: null,
  person: { where: "station", station: START, train: null },
  leg: null,              // Teilstrecke, die gerade gefahren wird: { line, dir, to }
  transfer: false,        // Person steht gerade beim Umsteigen
  trains: [], nextId: 1, nextSpawn: {},
  vib: null, boardTrain: null, sos: false, temp: null, log: [], quiet: false,
  speech: true,           // Sprachausgabe an/aus (Knopf „Ton“ unter der Uhr), am Anfang an
  listening: false,       // Uhr hört gerade zu (Spracheingabe)
  wrongTrain: false,      // Wizard-Fehler: Person sitzt in der falschen Bahn (Warnung bei Abfahrt)
  missed: false           // Wizard-Fehler: Person bleibt sitzen, obwohl sie aussteigen sollte
};
function resetSpawns() {
  S.nextSpawn = {};
  LINE_IDS.forEach((l, k) => { S.nextSpawn[l] = { 1: k * 5, "-1": HEADWAY / 2 + k * 5 }; });
}
resetSpawns();

const $ = id => document.getElementById(id);

// ---------- Hilfen ----------
function clock() {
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
function findStation(q) {
  const n = norm(q);
  if (!n) return null;
  return ALL.find(s => norm(s) === n) || ALL.find(s => norm(s).startsWith(n)) || ALL.find(s => norm(s).includes(n))
    // ganzer Satz gesprochen („Ich will zum Marienplatz“): längsten Haltestellennamen im Satz nehmen
    || ALL.filter(s => n.includes(norm(s))).sort((a, b) => b.length - a.length)[0] || null;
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
}
function stepTrains(dt) {
  for (const l of LINE_IDS) for (const d of [1, -1]) {
    while (S.t >= S.nextSpawn[l][d]) { spawn(l, d); S.nextSpawn[l][d] += HEADWAY; }
  }
  for (const tr of [...S.trains]) {
    if (tr.state === "dwell") {
      tr.wait -= dt;
      if (tr.wait <= 0) depart(tr);
    } else {
      tr.pos += (tr.dir * dt) / SEG;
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
    if (f && f.line === tr.line && f.dir === tr.dir && S.transfer && speaking()) {
      // Umstiegsansage läuft noch: Person ist noch auf dem Weg zum Bahnsteig, diese Bahn ist verpasst.
      // Keine Einsteige-Ansage – erst die nächste Bahn wird angesagt.
      tr.wait = DWELL_NEAR;
      log("Bahnsteig", tr.line + " Richtung " + dirName(tr.line, tr.dir) + " fährt ein – Umstiegsansage läuft noch, Bahn verpasst. Person wartet auf die nächste.");
    } else if (f && f.line === tr.line && f.dir === tr.dir) {
      S.vib = "board"; S.boardTrain = tr.id; tr.wait = DWELL_KEY;
      log("Vibration", "Deine " + tr.line + " Richtung " + dirName(tr.line, tr.dir) + " ist da: einsteigen");
      // Richtung immer über die Endhaltestelle ansagen (wie auf der Zuganzeige)
      say("Deine " + tr.line + " Richtung " + dirName(tr.line, tr.dir) + ". Einsteigen.");
    } else {
      tr.wait = DWELL_NEAR;
      log("Bahnsteig", tr.line + " Richtung " + dirName(tr.line, tr.dir) + " fährt ein" + (f ? " (nicht deine Bahn)" : ""));
    }
  }
  if (p.where === "train" && p.train === tr.id) {
    log("Durchsage", name);
    tr.wait = DWELL_NEAR;
    if (S.leg && name === S.leg.to) {
      tr.wait = DWELL_KEY;
      log("Vibration", (name === S.dest ? "Jetzt aussteigen: " : "Jetzt umsteigen: ") + name);
    }
  }
}
function depart(tr) {
  const st = LINES[tr.line].st, i = tr.at, name = st[i], p = S.person;
  let warn = null;   // Warnung, die bei dieser Abfahrt gesagt wird (Wizard-Fehler)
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
// ---------- Wizard: Fehler auslösen ----------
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
  log("Wizard", "Fehler: falsche Bahn eingestiegen (" + tr.line + " Richtung " + dirName(tr.line, tr.dir) + ")");
  p.where = "train"; p.train = tr.id; S.vib = null; S.boardTrain = null; S.transfer = false;
  S.leg = { line: tr.line, dir: tr.dir, to: st[tr.at + tr.dir] };
  S.wrongTrain = true;   // die Uhr merkt es bei der Abfahrt
}
function missExit() {
  log("Wizard", "Fehler: Ausstieg verpasst, Person bleibt sitzen");
  S.missed = true;       // die Uhr merkt es bei der Abfahrt
}
function earlyExit() {
  const tr = myTrain(), name = LINES[tr.line].st[tr.at];
  log("Wizard", "Fehler: zu früh ausgestiegen in " + name);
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
  $("watch").classList.add("holding"); $("sosBtn").classList.add("holding");
  sosHold.timer = setTimeout(() => { sosUp(); if (!S.sos) startSos("Notfall-Knopf gehalten"); }, HOLD_MS);
}
function sosUp() {
  clearTimeout(sosHold.timer); sosHold.timer = null;
  if (!both) $("watch").classList.remove("holding");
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
    best = Math.min(best, ahead * SEG + stops * DWELL + (tr.state === "dwell" ? tr.wait : 0));
  }
  const start = dir > 0 ? 0 : LINES[line].st.length - 1;
  return Math.min(best, (S.nextSpawn[line][dir] - S.t) + DWELL + Math.abs(s - start) * (SEG + DWELL));
}
function minText(line, station, d) {
  const e = eta(line, station, d);
  if (e < 0.5) return "fährt gerade ein.";
  const m = Math.max(1, Math.round(e / SIM_MIN));
  return "in " + m + (m === 1 ? " Minute." : " Minuten.");
}
function minShort(line, station, d) {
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
    if (S.run === "stopped") return say(s + ". Keine Bahn unterwegs.", s, "Keine Bahn unterwegs");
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
// Mikrofon-Erlaubnis springt der Cursor ins Textfeld – dann tippt der Wizard, was die Person sagt.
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
    const pick = [full, ...heard.flat()].find(c => findStation(c)) || full;
    log("Eingabe", "Gesprochen: „" + full + "“");
    setDestination(pick);
  };
  rec = r;
  try { r.start(); log("Uhr", "Hört zu … (Taste gedrückt halten)"); }
  catch (err) { typeInstead("Spracherkennung startet nicht"); }
}
// Loslassen: Erkennung sauber beenden, das Ergebnis kommt danach in onend
function finishListening() {
  if (rec) { try { rec.stop(); } catch (e) {} }
}
// Fallback: Wizard tippt ins Textfeld, die Uhr zeigt solange das Mikrofon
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
$("form").addEventListener("submit", e => {   // Enter in einem der Felder
  e.preventDefault();
  if (document.activeElement === $("startStation")) submitStart(); else submitDest();
});
// Eingabefehler als Text am Feld, mit Vorschlag (die Uhr meldet ihn zusätzlich)
function showDestError(q) {
  const d = $("dest"), hit = similarStation(q);
  $("destError").textContent = "Fehler: „" + q + "“ nicht gefunden." + (hit ? " Meintest du " + hit + "?" : " Bitte Haltestelle der U2 oder U3 eingeben.");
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
  const n = norm(q), best = ALL.map(s => [dist(n, norm(s)), s]).sort((a, b) => a[0] - b[0])[0];
  return n && best[0] <= Math.max(2, Math.floor(n.length / 3)) ? best[1] : null;
}
$("dest").addEventListener("input", clearDestError);

// ---------- Start und Ziel ohne Senden-Knopf ----------
// Ein Feld wird übernommen, sobald ein Haltestellenname vollständig dasteht (Vorschlag aus der Liste gewählt
// oder ausgetippt, ohne dass ein längerer Name genauso anfängt), mit Enter oder beim Verlassen des Feldes.
function exactStation(q) {
  const n = norm(q);
  const hit = ALL.find(s => norm(s) === n);
  return hit && !ALL.some(s => s !== hit && norm(s).startsWith(n)) ? hit : null;
}
function submitDest() {
  const q = $("dest").value.trim(), name = findStation(q);
  if (!q || (name && name === S.dest)) return;
  userAction();
  stopListening();
  log("Eingabe", "„" + q + "“");
  if (!findStation(q) && !S.sos) showDestError(q); else clearDestError();
  setDestination(q);
}
$("dest").addEventListener("input", () => { if (exactStation($("dest").value)) submitDest(); });
$("dest").addEventListener("change", submitDest);
function submitStart() {
  const f = $("startStation"), q = f.value.trim(), name = findStation(q);
  if (S.run !== "stopped") return;
  if (!name) {
    if (!q) { f.value = S.home; return; }
    const hit = similarStation(q);
    $("destError").textContent = "„" + q + "“ nicht gefunden." + (hit ? " Meintest du " + hit + "?" : "");
    f.setAttribute("aria-invalid", "true");
    return;
  }
  f.removeAttribute("aria-invalid"); $("destError").textContent = "";
  if (name !== S.home) { userAction(); pickStation(name); }
  f.value = name;
}
$("startStation").addEventListener("input", () => {
  $("startStation").removeAttribute("aria-invalid");
  if (exactStation($("startStation").value)) submitStart();
});
$("startStation").addEventListener("change", submitStart);
// Felder zeigen immer den aktuellen Stand (Karte angeklickt, Ziel gesagt, Abbrechen …), außer man tippt gerade
function syncFields() {
  const a = document.activeElement;
  for (const [f, v] of [[$("startStation"), S.home], [$("dest"), S.dest || ""]]) {
    if (f !== a && f.getAttribute("aria-invalid") !== "true" && f.value !== v) f.value = v;
  }
}
function setDestination(q) {
  if (S.sos) return say("Notruf läuft. Taste drücken zum Abbrechen.");
  const name = findStation(q);
  if (!name) {
    pulse("warning");
    return say("Haltestelle nicht gefunden.", "Nicht gefunden", "Bitte erneut");
  }
  const p = S.person, tr = myTrain();
  if (p.where === "station") {
    if (p.station === name) return say("Du bist schon an " + name + ".", "Schon da", name);
    S.dest = name; S.vib = null; S.boardTrain = null;
    const r = route(p.station, name), f = r[0];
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
    for (let k = 0; k < 1500; k++) { S.t += 0.1; stepTrains(0.1); }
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
  S.sos = false; S.temp = null; S.wrongTrain = false; S.missed = false;
  stopListening(); stopSpeech();
  V.shot = null; V.lastShot = null;
  $("dest").value = ""; $("dest").blur(); clearDestError(); $("startStation").removeAttribute("aria-invalid");
  $("output").textContent = "Noch keine Ansage.";
  log("System", "Abgebrochen: alles zurückgesetzt. Haltestelle kann gewechselt werden.");
  updateVibration(performance.now());
}
$("play").addEventListener("click", () => (S.run === "running" ? pause() : play()));
$("stop").addEventListener("click", stop);
$("soundBtn").addEventListener("click", toggleSpeech);
function renderSound() {
  const b = $("soundBtn");
  b.setAttribute("aria-pressed", String(S.speech));
  b.textContent = S.speech ? "Ton an" : "Ton aus";
}
$("speed").addEventListener("change", e => { S.speed = +e.target.value; });

// ---------- Karte ----------
const NS = "http://www.w3.org/2000/svg";
const U = 28;
const P = name => [POS[name][0] * U, POS[name][1] * U];
const map = $("map");
function el(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}
{
  const xs = Object.values(POS).map(p => p[0] * U), ys = Object.values(POS).map(p => p[1] * U);
  const x0 = Math.min(...xs) - 225, y0 = Math.min(...ys) - 56;
  map.setAttribute("viewBox", `${x0} ${y0} ${Math.max(...xs) + 135 - x0} ${Math.max(...ys) + 58 - y0}`);
}
for (const l of LINE_IDS) {
  el("polyline", { class: "route " + l, points: LINES[l].st.map(n => P(n).join(",")).join(" ") }, map);
}
// Liniennamen an den Enden: Linien sind so nicht nur an der Farbe zu erkennen
for (const [l, name, dx, dy] of [["U2", "Feldmoching", 0, -32], ["U2", "Messestadt Ost", 44, 0], ["U3", "Moosach", 0, -32], ["U3", "Fürstenried West", 0, 34]]) {
  const [x, y] = P(name), g = el("g", { class: "endlb " + l, transform: `translate(${x + dx},${y + dy})` }, map);
  el("rect", { x: -27, y: -17, width: 54, height: 34, rx: 8 }, g);
  el("text", { y: 9, "text-anchor": "middle" }, g).textContent = l;
}
const trainLayer = el("g", {}, map);
const stationG = {};
for (const name of ALL) {
  const [x, y] = P(name), side = POS[name][2], hub = isHub(name);
  const term = LINE_IDS.some(l => LINES[l].ends.includes(name));
  const g = el("g", { class: "sg" }, map);
  el("circle", { class: "hit", cx: x, cy: y, r: 12 }, g);
  el("circle", { class: "st" + (hub ? " ic" : ""), cx: x, cy: y, r: hub ? 9 : 6 }, g);
  let t;
  if (side === "d") {
    t = el("text", { class: "lbl", x: 24, y: 6, transform: `translate(${x},${y}) rotate(45)` }, g);
  } else {
    const off = hub ? 26 : 24;
    t = el("text", { class: "lbl", x: side === "r" ? x + off : x - off, y: y + 7, "text-anchor": side === "r" ? "start" : "end" }, g);
  }
  t.textContent = name;
  if (term) t.classList.add("term");
  if (hub) t.classList.add("ic");
  g.addEventListener("click", () => pickStation(name));
  stationG[name] = g;
}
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
  const g = el("g", { class: "train " + tr.line }, trainLayer);
  el("circle", { class: "body", r: 10 }, g);
  el("text", { y: 5, "text-anchor": "middle" }, g).textContent = tr.line.slice(1);   // Ziffer zusätzlich zur Farbe
  trainShapes.set(tr.id, g);
}
function trainXY(tr) {
  const st = LINES[tr.line].st;
  const a = Math.floor(Math.min(tr.pos, st.length - 1)), b = Math.min(a + 1, st.length - 1), f = tr.pos - a;
  const [x1, y1] = P(st[a]), [x2, y2] = P(st[b === a ? Math.max(a - 1, 0) : b]);
  const x = b === a ? x1 : x1 + (x2 - x1) * f, y = b === a ? y1 : y1 + (y2 - y1) * f;
  let dx = x2 - x1, dy = y2 - y1;
  if (b === a) { dx = -dx; dy = -dy; }
  const len = Math.hypot(dx, dy) || 1, off = 11 * tr.dir;
  return [x - (dy / len) * off, y + (dx / len) * off];
}
function pickStation(name) {
  if (S.run !== "stopped") return;
  S.home = name;
  S.person = { where: "station", station: name, train: null };
  if (S.dest === name) S.dest = null;
  log("System", "Person an " + name + " platziert");
}
// Starthaltestelle: Textfeld wie beim Ziel (Alternative zum Anklicken der Karte)
$("startStation").value = START;
function placeFlag(flag, name) {
  if (!name) { flag.setAttribute("visibility", "hidden"); return; }
  const [x, y] = P(name), side = POS[name][2];
  let w = 80;
  try { w = stationG[name].querySelector("text").getComputedTextLength(); } catch (e) {}
  const off = isHub(name) ? 26 : 24;
  let tx, ty = y;
  if (side === "r") tx = x + off + w + 8;
  else if (side === "l") tx = x - off - w - 8 - flag.w;
  else { tx = x - flag.w / 2; ty = y - 24; }
  flag.setAttribute("visibility", "visible");
  flag.setAttribute("transform", `translate(${tx},${ty})`);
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
    if (key) sendToWatch(vibrateCmd(key));
    else if (prev && (PATTERNS[prev].loop || PATTERNS[prev].state)) sendToWatch({ cmd: "stopVibration" });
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
  $("watch").classList.toggle("vibrating", !!shown && shown !== "tick");
  $("watch").classList.toggle("vib", on);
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
  const size = d * 3, s0 = 1.09 / 3, dur = 1800 + Math.min(ms, 800);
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
// Uhr so groß wie möglich: Durchmesser des Displays aus der freien Fläche links berechnen
function fitWatch() {
  const st = $("stage"), w = st.clientWidth, h = st.clientHeight;
  const d = Math.min((w / 2 - 88) / .5, (w / 2 - 12) / .62, h / 1.22);
  if (d > 0) st.style.setProperty("--w", Math.round(Math.max(150, Math.min(460, d))));
}
if (window.ResizeObserver) new ResizeObserver(fitWatch).observe($("stage")); else addEventListener("resize", fitWatch);
fitWatch();

// ---------- Uhr-Verbindung (watch-bridge) ----------
// Ohne laufende Bridge funktioniert der Simulator wie gehabt, nur ohne echte Uhr.
const bridge = { ws: null, watches: 0, noTts: false };
function sendToWatch(msg) {
  if (bridge.ws && bridge.ws.readyState === WebSocket.OPEN) bridge.ws.send(JSON.stringify(msg));
}
let watchScreen = null;   // zuletzt gesendeter Uhr-Bildschirm (wird einer neu verbundenen Uhr nachgereicht)
function resendLoop() {
  if (V.key && PATTERNS[V.key].loop) sendToWatch(vibrateCmd(V.key));
  if (watchScreen) sendToWatch(watchScreen);
}
function connectBridge() {
  if (location.protocol === "https:") return;   // online (z. B. GitHub Pages) läuft keine Bridge, also gar nicht erst versuchen
  let ws;
  try { ws = new WebSocket(BRIDGE_URL); } catch (e) { setTimeout(connectBridge, 3000); return; }
  ws.onopen = () => { bridge.ws = ws; renderBridge(); resendLoop(); };
  ws.onmessage = e => {
    let m;
    try { m = JSON.parse(e.data); } catch (err) { return; }
    if (m.event === "watches") {
      const before = bridge.watches;
      bridge.watches = m.count || 0;
      if (bridge.watches > before) { bridge.noTts = false; resendLoop(); }   // Uhr kam neu dazu: laufende Schleife nachreichen
      renderBridge();
    } else if (m.event === "watch-status" && m.status === "button") {
      // Tasten der echten Uhr. Die Uhr-App ist noch auf dem Stand mit drei Tasten: Sie meldet nur „gedrückt“ oder
      // „1,2 s gehalten“, kein Loslassen und keine zwei Tasten gleichzeitig. Deshalb so zugeordnet:
      // obere Taste = Info; untere Taste kurz = Spracheingabe starten, nochmal = beenden; untere Taste halten = Notfall
      // (hält man beide und drückt die untere zuletzt, kommt das hier an); Display antippen = Spracheingabe wie unten.
      userAction();
      log("Taste", "Echte Uhr: " + ({ info: "obere Taste", sos: "untere Taste", mic: "Display" }[m.button] || m.button) + (m.hold ? " gehalten" : " gedrückt"));
      if (m.button === "info") pressInfo();
      else if (m.button === "sos" && m.hold) { if (S.sos) cancelSos(); else startSos("Untere Taste der Uhr gehalten"); }
      else if (m.button === "sos" || m.button === "mic") micKey();
    } else if (m.event === "watch-status" && m.status === "speech-unavailable") {
      bridge.noTts = true;                         // Uhr hat keine deutsche Stimme: ab jetzt spricht der Mac
      log("System", "Uhr kann nicht sprechen, der Mac spricht stattdessen");
      speakLocal(lastSpoken);
    }
  };
  ws.onclose = () => {
    if (bridge.ws === ws) bridge.ws = null;
    bridge.watches = 0; renderBridge();
    setTimeout(connectBridge, 3000);
  };
}
function renderBridge() {
  const el = $("bridgeStatus");
  const on = !!bridge.ws && bridge.watches > 0;
  const text = on ? "Uhr: verbunden" : bridge.ws ? "Uhr: Bridge ok, keine Uhr" : "Uhr: nicht verbunden";
  if (el.textContent !== text) el.textContent = text;   // sonst liest der Screenreader alle 3 s vor
  el.classList.toggle("on", on);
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
  if (bridge.ws && bridge.watches > 0 && !bridge.noTts) {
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
const LINE_COLOR = { U2: "#C4122F", U3: "#EC6C1C" };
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
  sprache: "Spracheingabe: Uhr hört zu"
};
function faceHtml(c) {
  const img = (file, cls) => `<img class="${cls}" src="${WATCH_ASSET}${file}?v=fb9" alt="">`;
  const line = c.line ? `<span class="t line">${c.line}</span>` : "";
  const bg = c.line ? LINE_COLOR[c.line] : "#000";
  switch (c.face) {
    case "idle":        return `<div class="face">${img("idle.svg", "full")}</div>`;
    case "info":        return `<div class="face">${img("info.svg", "full")}</div>`;
    case "sprache":     return `<div class="face">${img("spracheingabe.svg", "full")}</div>`;
    case "aussteigen":  return `<div class="face">${img("aussteigen.svg", "full")}</div>`;
    case "einsteigen":  return `<div class="face" style="background:${bg}">${line}${img("icon-einsteigen.svg", "i-einsteigen")}</div>`;
    case "umsteigenHst":return `<div class="face" style="background:${bg}">${line}${img("icon-umsteigen.svg", "i-umsteigen")}</div>`;
    case "umsteigenFz": return `<div class="face" style="background:${bg}"><span class="t num-top">${c.num}</span>${line}${img("icon-umsteigen.svg", "i-umsteigen-klein")}</div>`;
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
}
const esc = t => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function renderLog() {
  if (!$("log")) return;   // Feedback-Version: Protokoll ist ausgeblendet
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
    g.setAttribute("transform", `translate(${x},${y})`);
    g.classList.toggle("mine", p.where === "train" && p.train === t.id);
  }
  if (p.where === "station") {
    const [x, y] = P(p.station);
    personG.setAttribute("visibility", "visible");
    personG.setAttribute("transform", `translate(${x},${y})`);
  } else personG.setAttribute("visibility", "hidden");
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
  syncFields();
  $("playIcon").setAttribute("d", running ? "M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" : "M7 4.5v15l12.5-7.5z");
  let hint;
  if (r === "stopped") hint = S.dest ? "Auf Start drücken." : "Ziel eingeben oder an der Uhr sagen, dann Start.";
  else if (p.where === "train") hint = "Person fährt mit der " + myTrain().line + ". Die Uhr vibriert vor dem " + (S.leg && S.leg.to !== S.dest ? "Umsteigen." : "Aussteigen.");
  else if (S.dest == null) hint = "Person wartet an " + p.station + ". Ziel sagen (rechte Uhr-Taste) oder tippen.";
  else if (p.station === S.dest) hint = "Person ist am Ziel " + S.dest + " angekommen. Neues Ziel eingeben oder abbrechen.";
  else if (S.transfer) hint = "Person steigt an " + p.station + " um. Die Uhr vibriert, wenn die Anschlussbahn einfährt.";
  else hint = "Person wartet an " + p.station + ". Die Uhr vibriert, wenn die richtige Bahn einfährt.";
  if ($("maphint").textContent !== hint) $("maphint").textContent = hint;
  const ea = errorAction(), eb = $("errBtn");
  eb.setAttribute("aria-disabled", String(!ea));   // bleibt sichtbar, damit der Tastaturfokus nicht verloren geht
  set("errBtn", ea ? ea.label : "Testfehler: gerade keiner");
}

// ---------- Schleife ----------
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000) * S.speed;
  last = now;
  if (S.run === "running") { S.t += dt; stepTrains(dt); }
  renderScreen(); renderMap(); renderControls(); updateVibration(now);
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
