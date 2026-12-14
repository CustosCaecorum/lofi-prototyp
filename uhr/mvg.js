// =====================================================================
//  MVG-Abfragen für die Uhr-Bridge (läuft auf dem Mac)
//
//  Daten: MVG, inoffizielle Schnittstelle von mvg.de – nur für Studienzwecke.
//  Jede Antwort wird zwischengespeichert, damit die MVG nicht zu oft gefragt wird:
//  Abfahrten pro Haltestelle höchstens alle 30 s, Fahrten 30 s, Haltestellen-Suche 1 Stunde.
//  Außerdem geht höchstens alle 0,4 s eine Anfrage an die MVG raus (Bremse).
//
//  Test im Terminal (Mac, Ordner uhr):  node mvg.js Marienplatz
// =====================================================================
const BASE = 'https://www.mvg.de/api/bgw-pt/v3';
const DEPARTURES_TTL_MS = 30 * 1000;
const SEARCH_TTL_MS = 60 * 60 * 1000;
const TRIP_TTL_MS = 30 * 1000;
const TIMEOUT_MS = 8000;
const MIN_GAP_MS = 400;    // Bremse: Abstand zwischen zwei Anfragen an die MVG

const cache = new Map();   // URL → { time, data } oder { time, pending }

// Bremse: Anfragen nacheinander, mit Mindestabstand
let nextSlot = 0;
async function throttle() {
  const now = Date.now(), wait = Math.max(0, nextSlot - now);
  nextSlot = Math.max(now, nextSlot) + MIN_GAP_MS;
  if (wait) await new Promise((r) => setTimeout(r, wait));
}
// Alte Einträge ab und zu wegräumen, damit der Speicher nicht wächst
setInterval(() => {
  for (const [url, e] of cache) if (!e.pending && Date.now() - e.time > SEARCH_TTL_MS) cache.delete(url);
}, 10 * 60 * 1000).unref();

async function getJson(url, ttl) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.time < ttl) return hit.pending || hit.data;
  const pending = (async () => {
    await throttle();
    const res = await fetch(url, {
      headers: { 'User-Agent': 'OEPNV-Begleiter-Studienprojekt', Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`MVG antwortet mit ${res.status}`);
    const text = await res.text();
    if (!text.trim()) throw new Error('MVG hat eine leere Antwort geschickt');
    return JSON.parse(text);
  })();
  cache.set(url, { time: Date.now(), pending });
  try {
    const data = await pending;
    cache.set(url, { time: Date.now(), data });
    return data;
  } catch (err) {
    // Fehler nicht zwischenspeichern; eine ältere gute Antwort ist besser als keine
    if (hit && hit.data) { cache.set(url, hit); return hit.data; }
    cache.delete(url);
    throw err;
  }
}

// Haltestelle suchen → [{ name, place, globalId, transportTypes }]
async function findStations(query) {
  const url = `${BASE}/locations?query=${encodeURIComponent(query)}&locationTypes=STATION`;
  const list = await getJson(url, SEARCH_TTL_MS);
  return list
    .filter((s) => s.type === 'STATION')
    .map((s) => ({ name: s.name, place: s.place, globalId: s.globalId, transportTypes: s.transportTypes || [] }));
}

// Abfahrten einer Haltestelle (nur U-Bahn) → kompakt aufbereitet
async function departures(globalId, limit = 20) {
  const url = `${BASE}/departures?globalId=${encodeURIComponent(globalId)}&limit=${limit}&transportTypes=UBAHN`;
  const list = await getJson(url, DEPARTURES_TTL_MS);
  return list.map((d) => ({
    line: d.label,
    destination: d.destination,
    planned: d.plannedDepartureTime,
    time: d.realtimeDepartureTime,
    realtime: !!d.realtime,
    delay: d.delayInMinutes || 0,
    platform: d.platform,
    cancelled: !!d.cancelled,
    trip: d.tripCode,
    lineId: d.lineId,
  }));
}

// Fahrt mit der U-Bahn von A nach B → Teilstrecken mit allen Haltestellen und Zeiten.
// Zeit auf die Minute gerundet, damit gleiche Anfragen aus dem Zwischenspeicher kommen.
async function trip(fromId, toId, when = Date.now()) {
  const at = new Date(Math.floor(when / 60000) * 60000).toISOString();
  const url = `${BASE}/routes?originStationGlobalId=${encodeURIComponent(fromId)}&destinationStationGlobalId=${encodeURIComponent(toId)}`
    + `&routingDateTime=${encodeURIComponent(at)}&routingDateTimeIsArrival=false&transportTypes=UBAHN`;
  const list = await getJson(url, TRIP_TTL_MS);
  const stop = (s) => ({
    name: s.name, globalId: s.stationGlobalId, platform: s.platform ?? null, lat: s.latitude, lon: s.longitude,
    planned: s.plannedDeparture ? Date.parse(s.plannedDeparture) : null,
    delay: s.departureDelayInMinutes ?? s.arrivalDelayInMinutes ?? null,
  });
  return list.map((r) => ({
    parts: r.parts.filter((p) => p.line && p.line.transportType === 'UBAHN').map((p) => ({
      line: p.line.label,
      destination: p.line.destination,
      realtime: !!p.realTime,
      cancelled: !!p.isCancelled,
      stops: [stop(p.from), ...(p.intermediateStops || []).map(stop), stop(p.to)],
    })),
  })).filter((r) => r.parts.length);
}

// Nur echte MVG-Haltestellen-IDs durchlassen (z. B. de:09162:2)
const isStationId = (id) => typeof id === 'string' && /^de:\d{5}:\d{1,7}$/.test(id);

module.exports = { findStations, departures, trip, isStationId };

// ---------------------------------------------------------------------
// Test im Terminal: node mvg.js Marienplatz
// ---------------------------------------------------------------------
if (require.main === module) {
  const query = process.argv.slice(2).join(' ') || 'Marienplatz';
  const hhmm = (ms) => new Date(ms).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  (async () => {
    const hits = (await findStations(query)).filter((s) => s.transportTypes.includes('UBAHN'));
    if (!hits.length) { console.log(`Keine U-Bahn-Haltestelle zu „${query}“ gefunden.`); return; }
    const st = hits[0];
    const deps = await departures(st.globalId, 12);
    console.log(`\nNächste U-Bahnen ab ${st.name} (${st.globalId})\n`);
    for (const d of deps) {
      const min = Math.max(0, Math.round((d.time - Date.now()) / 60000));
      const extra = d.cancelled ? '  fällt aus' : d.delay > 0 ? `  +${d.delay}` : d.delay < 0 ? `  ${d.delay}` : '';
      console.log(`${hhmm(d.time)}  ${d.line.padEnd(3)} ${d.destination.padEnd(28)} Gleis ${d.platform}  in ${String(min).padStart(2)} Min${d.realtime ? '' : ' (Plan)'}${extra}`);
    }
    console.log('\nDaten: MVG, inoffizielle Schnittstelle, nur für Studienzwecke.\n');
  })().catch((err) => { console.error('Fehler:', err.message); process.exit(1); });
}
