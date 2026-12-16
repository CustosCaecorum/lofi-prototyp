// =====================================================================
//  Erzeugt ../netz.js: das Münchner U-Bahn-Netz U1–U8 für den Simulator
//  (Haltestellen in Fahrtreihenfolge, MVG-IDs, Koordinaten, Fahrzeiten).
//
//  Nur einmal nötig (oder wenn sich das Netz ändert). Braucht Internet.
//  Mac, Terminal, Ordner uhr:  node netz-erzeugen.js
//
//  Die Reihenfolge der Haltestellen steht hier fest im Skript; das Skript holt
//  dazu von der MVG die IDs und Koordinaten und prüft die Reihenfolge gegen
//  echte Fahrten. Daten: MVG, inoffizielle Schnittstelle, nur für Studienzwecke.
// =====================================================================
const fs = require('fs');
const path = require('path');
const mvg = require('./mvg');

// Offizielle Linienfarben (U2/U3 wie bisher im Prototyp). U7 und U8 sind im Original
// zweifarbig: color = Hauptfarbe (auch fürs Uhr-Display), color2 = zweite Farbe im Netzplan.
const LINES = {
  U1: { color: '#52822F', st: ['Olympia-Einkaufszentrum', 'Georg-Brauchle-Ring', 'Westfriedhof', 'Gern', 'Rotkreuzplatz',
    'Maillingerstraße', 'Stiglmaierplatz', 'Hauptbahnhof', 'Sendlinger Tor', 'Fraunhoferstraße', 'Kolumbusplatz',
    'Candidplatz', 'Wettersteinplatz', 'St.-Quirin-Platz', 'Mangfallplatz'] },
  U2: { color: '#C4122F', st: ['Feldmoching', 'Hasenbergl', 'Dülferstraße', 'Harthof', 'Am Hart', 'Frankfurter Ring',
    'Milbertshofen', 'Scheidplatz', 'Hohenzollernplatz', 'Josephsplatz', 'Theresienstraße', 'Königsplatz', 'Hauptbahnhof',
    'Sendlinger Tor', 'Fraunhoferstraße', 'Kolumbusplatz', 'Silberhornstraße', 'Untersbergstraße', 'Giesing',
    'Karl-Preis-Platz', 'Innsbrucker Ring', 'Josephsburg', 'Kreillerstraße', 'Trudering', 'Moosfeld',
    'Messestadt West', 'Messestadt Ost'] },
  U3: { color: '#EC6C1C', st: ['Moosach', 'Moosacher St.-Martins-Platz', 'Olympia-Einkaufszentrum', 'Oberwiesenfeld',
    'Olympiazentrum', 'Petuelring', 'Scheidplatz', 'Bonner Platz', 'Münchner Freiheit', 'Giselastraße', 'Universität',
    'Odeonsplatz', 'Marienplatz', 'Sendlinger Tor', 'Goetheplatz', 'Poccistraße', 'Implerstraße', 'Brudermühlstraße',
    'Thalkirchen', 'Obersendling', 'Aidenbachstraße', 'Machtlfinger Straße', 'Forstenrieder Allee', 'Basler Straße',
    'Fürstenried West'] },
  U4: { color: '#00A984', st: ['Westendstraße', 'Heimeranplatz', 'Schwanthalerhöhe', 'Theresienwiese', 'Hauptbahnhof',
    'Karlsplatz (Stachus)', 'Odeonsplatz', 'Lehel', 'Max-Weber-Platz', 'Prinzregentenplatz', 'Böhmerwaldplatz',
    'Richard-Strauss-Straße', 'Arabellapark'] },
  U5: { color: '#BC7A00', st: ['Laimer Platz', 'Friedenheimer Straße', 'Westendstraße', 'Heimeranplatz', 'Schwanthalerhöhe',
    'Theresienwiese', 'Hauptbahnhof', 'Karlsplatz (Stachus)', 'Odeonsplatz', 'Lehel', 'Max-Weber-Platz', 'Ostbahnhof',
    'Innsbrucker Ring', 'Michaelibad', 'Quiddestraße', 'Neuperlach Zentrum', 'Therese-Giehse-Allee', 'Neuperlach Süd'] },
  U6: { color: '#0065B0', st: ['Garching, Forschungszentrum', 'Garching', 'Garching-Hochbrück', 'Fröttmaning',
    'Kieferngarten', 'Freimann', 'Studentenstadt', 'Alte Heide', 'Nordfriedhof', 'Dietlindenstraße', 'Münchner Freiheit',
    'Giselastraße', 'Universität', 'Odeonsplatz', 'Marienplatz', 'Sendlinger Tor', 'Goetheplatz', 'Poccistraße',
    'Implerstraße', 'Harras', 'Partnachplatz', 'Westpark', 'Holzapfelkreuth', 'Haderner Stern', 'Großhadern',
    'Klinikum Großhadern'] },
  // Verstärkerlinien: fahren nur zu bestimmten Zeiten (U7 Hauptverkehrszeit, U8 vor allem samstags)
  U7: { color: '#52822F', color2: '#C4122F', st: ['Olympia-Einkaufszentrum', 'Georg-Brauchle-Ring', 'Westfriedhof', 'Gern',
    'Rotkreuzplatz', 'Maillingerstraße', 'Stiglmaierplatz', 'Hauptbahnhof', 'Sendlinger Tor', 'Fraunhoferstraße',
    'Kolumbusplatz', 'Silberhornstraße', 'Untersbergstraße', 'Giesing', 'Karl-Preis-Platz', 'Innsbrucker Ring',
    'Michaelibad', 'Quiddestraße', 'Neuperlach Zentrum'] },
  U8: { color: '#C4122F', color2: '#EC6C1C', st: ['Olympiazentrum', 'Petuelring', 'Scheidplatz', 'Hohenzollernplatz',
    'Josephsplatz', 'Theresienstraße', 'Königsplatz', 'Hauptbahnhof', 'Sendlinger Tor', 'Fraunhoferstraße', 'Kolumbusplatz',
    'Silberhornstraße', 'Untersbergstraße', 'Giesing', 'Karl-Preis-Platz', 'Innsbrucker Ring', 'Michaelibad',
    'Quiddestraße', 'Neuperlach Zentrum'] },
};

// Suchbegriffe, wo der Name allein nicht eindeutig ist
const SEARCH = { 'Ostbahnhof': 'München Ostbahnhof', 'Hauptbahnhof': 'Hauptbahnhof München' };
// Für die Prüfung der Reihenfolge: Werktag 10 Uhr bzw. Samstag 12 Uhr (U8), Hauptverkehrszeit (U7)
function nextDay(weekday, hourUtc) {
  const d = new Date(); d.setUTCHours(hourUtc, 0, 0, 0);
  while (d.getUTCDay() !== weekday || d < new Date()) d.setUTCDate(d.getUTCDate() + 1);
  return d.getTime();
}
const CHECK_TIME = { U7: nextDay(2, 6), U8: nextDay(6, 11) };
// Wo der Routenplaner keine durchgehende Fahrt anbietet: zusätzlich diese Teilstrecken prüfen
const CHECK_PARTS = { U4: [['Hauptbahnhof', 'Arabellapark'], ['Westendstraße', 'Hauptbahnhof']], U7: [['Rotkreuzplatz', 'Neuperlach Zentrum'], ['Olympia-Einkaufszentrum', 'Rotkreuzplatz']] };

const norm = (s) => s.toLowerCase().replace(/ß/g, 'ss').replace(/[^a-z0-9äöü]/g, '');

async function resolve(name) {
  const hits = (await mvg.findStations(SEARCH[name] || name)).filter((s) => s.transportTypes.includes('UBAHN'));
  const exact = hits.find((s) => norm(s.name) === norm(name) || norm(s.name) === norm('München ' + name));
  const hit = exact || hits.find((s) => s.place === 'München' || s.place.startsWith('Garching')) || hits[0];
  if (!hit) throw new Error('Haltestelle nicht gefunden: ' + name);
  return hit;
}

(async () => {
  const names = [...new Set(Object.values(LINES).flatMap((l) => l.st))];
  console.log(`Suche ${names.length} Haltestellen bei der MVG …`);
  const stations = {};
  for (const name of names) {
    const s = await resolve(name);
    stations[name] = { id: s.globalId, mvgName: s.name };
    if (norm(s.name) !== norm(name)) console.log(`  ${name} → ${s.name} (${s.globalId})`);
  }
  // Koordinaten aus der Fahrtauskunft (die Suche liefert sie nicht in der kompakten Form)
  const seg = {};   // "idA|idB" → Minuten
  const problems = [];
  for (const [line, def] of Object.entries(LINES)) {
    const pairs = [[def.st[0], def.st[def.st.length - 1]], ...(CHECK_PARTS[line] || [])];
    let checked = false;
    for (const [a, b] of pairs) {
      if (checked && a === def.st[0] && b === def.st[def.st.length - 1]) continue;
      const routes = await mvg.trip(stations[a].id, stations[b].id, CHECK_TIME[line] || nextDay(2, 9));
      const part = routes.map((r) => r.parts).find((p) => p.length === 1 && p[0].line === line)?.[0];
      if (!part) continue;
      const ids = part.stops.map((s) => s.globalId), want = def.st.slice(def.st.indexOf(a), def.st.indexOf(b) + 1).map((n) => stations[n].id);
      if (ids.join() !== want.join()) problems.push(`${line} ${a}–${b}: Reihenfolge weicht ab:\n    MVG:  ${part.stops.map((s) => s.name).join(', ')}`);
      if (a === def.st[0] && b === def.st[def.st.length - 1]) checked = true;
      else if (pairs.indexOf(pairs.find((p) => p[0] === a && p[1] === b)) === pairs.length - 1) checked = true;
      part.stops.forEach((s, k) => {
        const st = Object.values(stations).find((x) => x.id === s.globalId);
        if (st && s.lat) { st.lat = s.lat; st.lon = s.lon; }
        const n = part.stops[k + 1];
        if (n && s.planned && n.planned) seg[s.globalId + '|' + n.globalId] = seg[n.globalId + '|' + s.globalId] = (n.planned - s.planned) / 60000;
      });
      console.log(`  ${line} ${a} – ${b}: geprüft`);
    }
    if (!checked) problems.push(`${line}: keine durchgehende Fahrt gefunden – Reihenfolge nur teilweise geprüft`);
  }
  // Fahrzeiten je Linie (Minuten zwischen zwei Haltestellen; fehlt eine, 1,5 Minuten)
  const out = { source: 'Daten: MVG, inoffizielle Schnittstelle, nur für Studienzwecke', created: new Date().toISOString().slice(0, 10), lines: {}, stations: {} };
  for (const [line, def] of Object.entries(LINES)) {
    const ids = def.st.map((n) => stations[n].id);
    out.lines[line] = { color: def.color, ...(def.color2 ? { color2: def.color2 } : {}), st: def.st,
      min: ids.slice(1).map((id, k) => seg[ids[k] + '|' + id] ?? 1.5) };
  }
  for (const [name, s] of Object.entries(stations)) {
    if (s.lat == null) problems.push(`${name}: keine Koordinaten`);
    out.stations[name] = { id: s.id, lat: s.lat, lon: s.lon };
  }
  const file = path.join(__dirname, '..', 'netz.js');
  fs.writeFileSync(file, '// Erzeugt mit geraete/netz-erzeugen.js – nicht von Hand ändern.\n'
    + '// Daten: MVG, inoffizielle Schnittstelle, nur für Studienzwecke.\n'
    + 'const NETZ = ' + JSON.stringify(out, null, 1) + ';\n');
  console.log(`\nGeschrieben: ${file}`);
  console.log(problems.length ? '\nBitte prüfen:\n  ' + problems.join('\n  ') : 'Alle Linien stimmen mit echten Fahrten überein.');
})().catch((err) => { console.error('Fehler:', err.message); process.exit(1); });
