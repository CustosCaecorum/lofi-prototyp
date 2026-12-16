// Geschätzte Positionen der U-Bahnen – nur aus Abfahrtszeiten berechnet, keine echten Ortungsdaten.
// Idee: An einigen „Messpunkten“ (etwa jede 4. Haltestelle) werden die Abfahrten geholt.
// Für jede Fahrt (tripCode) nimmt man die nächste Abfahrt an einem Messpunkt und rechnet mit den
// Fahrzeiten aus netz.js zurück, wo die Bahn jetzt ungefähr ist.
const fs = require('fs');
const path = require('path');
const mvg = require('./mvg');

const NETZ = new Function(fs.readFileSync(path.join(__dirname, '..', 'netz.js'), 'utf8') + ';return NETZ')();
const CACHE_MS = 45 * 1000;
const STEP = 4;   // jede 4. Haltestelle ist Messpunkt (plus die Enden)

const norm = (s) => s.toLowerCase().replace(/ß/g, 'ss').replace(/[^a-zäöü0-9]/g, '');

// Messpunkte: auf jeder Linie jede STEP-te Haltestelle und die Endhaltestellen; geteilte zählen einmal
const anchors = new Set();
for (const l of Object.values(NETZ.lines)) {
  l.st.forEach((s, i) => { if (i % STEP === 0 || i === l.st.length - 1) anchors.add(s); });
}

// Richtung einer Fahrt aus ihrem Ziel: +1 = zum Ende der Liste in netz.js, -1 = zum Anfang
function direction(line, station, destination) {
  const st = NETZ.lines[line].st, here = st.indexOf(station), n = norm(destination);
  const k = st.findIndex((x) => norm(x) === n || norm(x).startsWith(n) || n.startsWith(norm(x)));
  return k < 0 || here < 0 || k === here ? 0 : Math.sign(k - here);
}

// Von Haltestelle i aus „minutes“ Minuten entgegen der Fahrtrichtung zurückgehen
function back(line, i, dir, minutes) {
  const min = NETZ.lines[line].min;
  let p = i, left = minutes;
  while (left > 0) {
    const prev = p - dir;
    if (prev < 0 || prev >= NETZ.lines[line].st.length) return null;   // noch nicht auf der Strecke
    const seg = min[Math.min(p, prev)] || 1.5;
    if (left >= seg) { p = prev; left -= seg; } else { return p - dir * (left / seg); }
  }
  return p;
}

let last = null, running = null;
async function positions() {
  if (last && Date.now() - last.time < CACHE_MS) return last;
  if (running) return running;
  running = (async () => {
    const now = Date.now();
    const next = new Map();   // Fahrt → nächste Abfahrt an einem Messpunkt
    let ok = 0;
    for (const name of anchors) {
      let deps;
      try { deps = await mvg.departures(NETZ.stations[name].id, 30); ok++; } catch (e) { continue; }
      for (const d of deps) {
        if (!NETZ.lines[d.line] || d.cancelled || d.time < now - 20000) continue;
        const i = NETZ.lines[d.line].st.indexOf(name);
        const dir = direction(d.line, name, d.destination);
        if (i < 0 || !dir) continue;
        const key = d.line + '|' + (d.trip || d.destination + d.planned);
        const old = next.get(key);
        if (!old || d.time < old.time) next.set(key, { line: d.line, dir, i, time: d.time, dest: d.destination });
      }
    }
    if (!ok) throw new Error('keine Abfahrten erhalten');
    const trains = [];
    for (const t of next.values()) {
      const pos = back(t.line, t.i, t.dir, Math.max(0, (t.time - now) / 60000));
      if (pos != null) trains.push({ line: t.line, dir: t.dir, pos: Math.round(pos * 100) / 100, dest: t.dest });
    }
    last = { time: now, trains, anchors: anchors.size };
    return last;
  })();
  try { return await running; } finally { running = null; }
}

module.exports = { positions };

if (require.main === module) {
  positions().then((r) => {
    console.log(`${r.trains.length} Züge geschätzt (aus ${r.anchors} Messpunkten):`);
    for (const t of r.trains) {
      const st = NETZ.lines[t.line].st, a = st[Math.floor(t.pos)], b = st[Math.ceil(t.pos)];
      console.log(`  ${t.line} → ${t.dest.padEnd(26)} ${a === b ? 'an ' + a : 'zwischen ' + a + ' und ' + b}`);
    }
  }).catch((e) => { console.error('Fehler:', e.message); process.exit(1); });
}
