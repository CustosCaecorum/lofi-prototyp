// =====================================================================
//  KI-Assistent für die Spracheingabe (lokal über Ollama, ohne Internet)
//
//  Die KI erkennt nur, WAS die Person will (Ziel, Info, abbrechen, Notfall, Frage).
//  Zeiten, Gleise und Haltestellen kommen weiter aus dem Simulator; frei antworten darf
//  die KI nur mit den Fakten, die der Simulator ihr als KONTEXT mitschickt.
//
//  Voraussetzung: Ollama läuft (App installiert) und das Modell ist geladen:  ollama pull qwen3.5:4b
//  Anderes Modell:  OLLAMA_MODEL=… node bridge.js
//  Test im Terminal:  node assistent.js "Ich will zur Allianz Arena"
// =====================================================================
const fs = require('fs');
const path = require('path');

const OLLAMA = process.env.OLLAMA_URL || 'http://localhost:11434';
const MODEL = process.env.OLLAMA_MODEL || 'qwen3.5:4b';
const TIMEOUT_MS = 15000;

// Alle Haltestellen aus netz.js (dieselbe Liste wie im Simulator)
const NETZ = new Function(fs.readFileSync(path.join(__dirname, '..', 'netz.js'), 'utf8') + ';return NETZ')();
const STATIONS = [...new Set(Object.values(NETZ.lines).flatMap((l) => l.st))];

// Bekannte Orte → nächste U-Bahn-Haltestelle (ein kleines Modell kennt München nicht gut genug)
const ORTE = {
  'Allianz Arena, Fußballstadion, FC Bayern': 'Fröttmaning',
  'Olympiapark, Olympiastadion, Olympiahalle, BMW Welt, BMW Museum': 'Olympiazentrum',
  'Englischer Garten, Chinesischer Turm, LMU, Uni München': 'Universität',
  'Oktoberfest, Wiesn, Theresienwiese, Bavaria': 'Theresienwiese',
  'Tierpark Hellabrunn, Zoo': 'Thalkirchen',
  'Deutsches Museum': 'Fraunhoferstraße',
  'Viktualienmarkt, Neues Rathaus, Frauenkirche, Innenstadt, Fußgängerzone': 'Marienplatz',
  'Stachus, Karlsplatz': 'Karlsplatz (Stachus)',
  'Hofgarten, Residenz, Feldherrnhalle': 'Odeonsplatz',
  'Pinakotheken, TU München, Technische Universität': 'Theresienstraße',
  'Königsplatz, Glyptothek, Lenbachhaus': 'Königsplatz',
  'Hochschule München, HM, Lothstraße': 'Maillingerstraße',
  'Messe München, ICM': 'Messestadt West',
  'Klinikum Großhadern, Uniklinik': 'Klinikum Großhadern',
  'Forschungszentrum Garching': 'Garching, Forschungszentrum',
};

const SYSTEM = `Du bist die Sprachsteuerung einer Smartwatch, die blinde Menschen durch die Münchner U-Bahn begleitet.
Die Person hat die Mikrofon-Taste gedrückt und etwas gesagt. Bestimme, was sie will, und antworte als JSON.

absicht:
- "ziel": Sie will zu einer Haltestelle fahren, die sie beim Namen nennt. "haltestelle" = diese Haltestelle, exakt so
  geschrieben wie in der LISTE. Nennt sie einen Ort, aber keine Haltestelle: absicht "unklar" und nach der Haltestelle fragen.
- "info": NUR die Frage, wann die nächste Bahn kommt oder abfährt, auf welchem Gleis, oder was der nächste Halt ist.
  Fragen zu Umsteigen, Anzahl der Stationen, Ziel, Route oder wo sie gerade ist sind "antwort".
- "abbrechen": Fahrt oder Ziel abbrechen, nicht mehr hinfahren, stopp, aufhören.
- "notfall": Sie ist gestürzt, verletzt, fühlt sich schlecht, hat Angst, wird bedroht, braucht Hilfe.
- "antwort": eine andere Frage. Antworte NUR mit Fakten aus dem KONTEXT, höchstens zwei kurze Sätze, du-Form, kein "Sie".
  Steht die Antwort nicht im KONTEXT (z. B. Wetter, Uhrzeit anderer Bahnen, Aufzüge): "Das weiß ich leider nicht."
- "unklar": nicht verstanden. "antwort" = kurze Rückfrage in du-Form (z. B. "Wohin möchtest du? Sag mir bitte die Haltestelle.").
Sprich die Person immer mit "du" an, nie mit "Sie". Erfinde nie Zeiten, Gleise, Verspätungen, Haltestellen oder Wege. "haltestelle" bleibt leer, außer bei "ziel".

LISTE: ${STATIONS.join(', ')}`;

const SCHEMA = {
  type: 'object',
  properties: {
    absicht: { type: 'string', enum: ['ziel', 'info', 'abbrechen', 'notfall', 'antwort', 'unklar'] },
    haltestelle: { type: 'string' },
    antwort: { type: 'string' },
  },
  required: ['absicht', 'haltestelle', 'antwort'],
};

// text = was die Person gesagt hat, kontext = Lage aus dem Simulator (Text, Zeile für Zeile)
const norm = (t) => t.toLowerCase().replace(/ß/g, 'ss').replace(/[^a-zäöü0-9]+/g, ' ').trim();
// Bekannter Ort im Satz? (fest zugeordnet, ohne KI)
// Jedes Wort des Ortsnamens muss im Satz vorkommen; verglichen werden die ersten 6 Buchstaben,
// damit auch gebeugte Formen passen („zum Englischen Garten“).
function findOrt(text) {
  const words = norm(text).split(' ');
  const has = (w) => words.some((x) => (w.length <= 6 ? x === w : x.slice(0, 6) === w.slice(0, 6) && Math.abs(x.length - w.length) <= 2));
  for (const [names, station] of Object.entries(ORTE)) {
    for (const n of names.split(', ')) if (norm(n).split(' ').every(has)) return { ort: n, station };
  }
  return null;
}
// Kommt die Haltestelle im Gesagten vor? (ganzer Name oder ein langes Wort daraus)
function mentioned(station, text) {
  const t = norm(text).replace(/ /g, ''), s = norm(station);
  return t.includes(s.replace(/ /g, '')) || s.split(' ').some((w) => w.length >= 5 && t.includes(w));
}

async function ask(text, kontext) {
  const ort = findOrt(text);
  if (ort) return { absicht: 'ziel', haltestelle: ort.station, antwort: '', ort: ort.ort };
  const body = {
    model: MODEL, stream: false, think: false, format: SCHEMA, keep_alive: '30m',
    options: { temperature: 0 },
    messages: [
      { role: 'system', content: SYSTEM },
      { role: 'user', content: `KONTEXT:\n${kontext || 'keiner'}\n\nDie Person sagt: „${text}“` },
    ],
  };
  const res = await fetch(OLLAMA + '/api/chat', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error('Ollama antwortet mit ' + res.status + ' (Modell ' + MODEL + ' geladen?)');
  const out = JSON.parse((await res.json()).message.content);
  // Haltestelle nur durchlassen, wenn es sie wirklich gibt
  // Ziel nur, wenn es die Haltestelle gibt und die Person sie genannt hat (die KI soll kein Ziel raten)
  if (out.absicht === 'ziel' && !(STATIONS.includes(out.haltestelle) && mentioned(out.haltestelle, text))) {
    return { absicht: 'unklar', haltestelle: '', antwort: 'Diese Haltestelle kenne ich nicht. Welche U-Bahn-Haltestelle meinst du?' };
  }
  return { absicht: out.absicht, haltestelle: out.absicht === 'ziel' ? out.haltestelle : '', antwort: String(out.antwort || '').trim() };
}

// Läuft Ollama und ist das Modell da?
async function status() {
  const res = await fetch(OLLAMA + '/api/tags', { signal: AbortSignal.timeout(2000) });
  const models = (await res.json()).models.map((m) => m.name);
  return { ok: models.includes(MODEL), model: MODEL, models };
}

module.exports = { ask, status, MODEL };

if (require.main === module) {
  const text = process.argv.slice(2).join(' ') || 'Ich will zur Allianz Arena';
  const t0 = Date.now();
  ask(text, 'Uhrzeit 17:40. Die Person steht an der Haltestelle Marienplatz. Noch kein Ziel.')
    .then((r) => console.log(((Date.now() - t0) / 1000).toFixed(1) + ' s', r))
    .catch((e) => console.error('Fehler:', e.message));
}
