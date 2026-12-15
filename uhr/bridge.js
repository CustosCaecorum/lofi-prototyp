// =====================================================================
//  Uhr-Bridge für den ÖPNV-Begleiter-Simulator (läuft auf dem Mac)
//
//  - liefert den Simulator aus:        http://localhost:3000
//  - WebSocket /ws?role=simulator ← der Simulator im Browser
//  - WebSocket /ws?role=watch   ← die Wear-OS-App auf der Uhr
//  - WebSocket /ws?role=phone   ← das Handy (handy.html im Browser des iPhones, über „Handy-Link-starten“)
//  - /api/…                     ← MVG-Live-Daten für den Simulator (über mvg.js, mit Cache)
//  - ruft alle 2 s per UDP ins WLAN "ich bin hier" (Port 47800),
//    damit die Uhr den Mac von selbst findet
//
//  Befehle vom Simulator gehen an alle Uhren (mit to:"phone" an alle Handys), Meldungen von Uhr und Handy
//  an alle Simulatoren.
//  Start: Doppelklick auf "Simulator-starten.command" (oder: node bridge.js)
// =====================================================================
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const dgram = require('dgram');
const { WebSocketServer } = require('ws');
const mvg = require('./mvg');
const positionen = require('./positionen');
const assistent = require('./assistent');

const PORT = Number(process.env.PORT) || 3000;
const DISCOVERY_PORT = 47800;
const SIM_DIR = path.join(__dirname, '..');   // Ordner mit index.html, app.js, style.css

// Nur diese Dateien werden ausgeliefert – sonst nichts von der Festplatte.
const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/netz.js': ['netz.js', 'text/javascript; charset=utf-8'],
  '/handy': ['handy.html', 'text/html; charset=utf-8'],
  '/handy.html': ['handy.html', 'text/html; charset=utf-8'],
  '/handy.js': ['handy.js', 'text/javascript; charset=utf-8'],
  '/handy-screens.js': ['handy-screens.js', 'text/javascript; charset=utf-8'],
  '/handy-screens.css': ['handy-screens.css', 'text/css; charset=utf-8'],
};

// Thorsten-Stimme (assets/tts/): nur Dateien mit diesen Endungen, direkt aus diesem Ordner
const TTS_DIR = path.join(SIM_DIR, 'assets', 'tts');
const TTS_TYPES = {
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.wasm': 'application/wasm', '.onnx': 'application/octet-stream', '.data': 'application/octet-stream',
};
function serveTts(name, res) {
  const type = TTS_TYPES[path.extname(name)];
  if (!type || name !== path.basename(name)) return false;
  const file = path.join(TTS_DIR, name);
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Cache-Control': 'max-age=86400' });
    fs.createReadStream(file).pipe(res);
  });
  return true;
}

// Grafiken fürs Uhr- und Handy-Display (assets/watch/*.svg, assets/phone/*.svg)
function serveWatch(name, res, dir = 'watch') {
  if (!/^[a-z0-9-]+\.svg$/.test(name)) return false;
  fs.readFile(path.join(SIM_DIR, 'assets', dir, name), (err, data) => {
    if (err) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'max-age=86400' }).end(data);   // Version steht in ?v=; no-store liess die Icons beim Neuzeichnen verschwinden
  });
  return true;
}

// ---------------------------------------------------------------------
// MVG-Live-Daten: Der Browser fragt nur die Bridge, die Bridge fragt die MVG (mit Cache).
//   /api/status                       → MVG erreichbar?
//   /api/stations?q=Marienplatz       → U-Bahn-Haltestellen suchen
//   /api/departures?station=de:09162:2 → U-Bahn-Abfahrten einer Haltestelle
//   /api/trip?from=de:…&to=de:…        → Fahrt mit allen Haltestellen und Zeiten
//   /api/positions                    → geschätzte Positionen aller U-Bahnen (aus Abfahrtszeiten)
// ---------------------------------------------------------------------
const SOURCE = 'Daten: MVG, inoffizielle Schnittstelle, nur für Studienzwecke';
function sendApi(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
    .end(JSON.stringify({ source: SOURCE, time: Date.now(), ...body }));
}
async function handleApi(url, res) {
  const q = url.searchParams;
  try {
    switch (url.pathname) {
      case '/api/status': {
        await mvg.departures('de:09162:2', 3);
        return sendApi(res, 200, { ok: true });
      }
      case '/api/stations': {
        const text = (q.get('q') || '').trim();
        if (text.length < 2 || text.length > 60) return sendApi(res, 400, { error: 'Suchtext mit 2 bis 60 Zeichen angeben' });
        const list = (await mvg.findStations(text)).filter((s) => s.transportTypes.includes('UBAHN'));
        return sendApi(res, 200, { stations: list });
      }
      case '/api/departures': {
        const id = q.get('station');
        if (!mvg.isStationId(id)) return sendApi(res, 400, { error: 'station=de:09162:… angeben' });
        return sendApi(res, 200, { station: id, departures: await mvg.departures(id) });
      }
      case '/api/trip': {
        const from = q.get('from'), to = q.get('to');
        if (!mvg.isStationId(from) || !mvg.isStationId(to)) return sendApi(res, 400, { error: 'from=de:… und to=de:… angeben' });
        return sendApi(res, 200, { routes: await mvg.trip(from, to) });
      }
      case '/api/assistant/status': {   // Läuft Ollama mit dem Modell? (für die Anzeige im Simulator)
        try { return sendApi(res, 200, await assistent.status()); }
        catch (err) { return sendApi(res, 200, { ok: false, model: assistent.MODEL, error: 'Ollama läuft nicht' }); }
      }
      case '/api/assistant': {   // KI-Assistent (lokal, Ollama): ?text=…&ctx=…
        const text = (q.get('text') || '').trim(), ctx = q.get('ctx') || '';
        if (!text || text.length > 300 || ctx.length > 3000) return sendApi(res, 400, { error: 'text (bis 300 Zeichen) und ctx angeben' });
        try { return sendApi(res, 200, await assistent.ask(text, ctx)); }
        catch (err) {
          console.log(`${time()}  🤖 Assistent nicht erreichbar: ${err.message}`);
          return sendApi(res, 503, { error: 'Assistent nicht erreichbar (läuft Ollama?): ' + err.message });
        }
      }
      case '/api/positions': {
        const r = await positionen.positions();
        return sendApi(res, 200, { estimated: true, at: r.time, trains: r.trains });
      }
    }
    return sendApi(res, 404, { error: 'Unbekannter Pfad' });
  } catch (err) {
    console.log(`${time()}  🚇 MVG nicht erreichbar (${url.pathname}): ${err.message}`);
    return sendApi(res, 502, { error: 'MVG nicht erreichbar: ' + err.message });
  }
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) { handleApi(url, res); return; }
  if (url.pathname.startsWith('/assets/tts/') && serveTts(decodeURIComponent(url.pathname.slice(12)), res)) return;
  if (url.pathname.startsWith('/assets/watch/') && serveWatch(url.pathname.slice(14), res)) return;
  if (url.pathname.startsWith('/assets/phone/') && serveWatch(url.pathname.slice(14), res, 'phone')) return;
  const entry = FILES[url.pathname];
  if (!entry) {
    res.writeHead(404).end('Not found');
    return;
  }
  fs.readFile(path.join(SIM_DIR, entry[0]), (err, data) => {
    if (err) {
      res.writeHead(500).end('Could not read ' + entry[0]);
      return;
    }
    res.writeHead(200, { 'Content-Type': entry[1], 'Cache-Control': 'no-store' }).end(data);
  });
});

const wss = new WebSocketServer({ server, path: '/ws' });
const watches = new Map(); // Socket → Infos aus dem "hello" der Uhr
const simulators = new Set();
const phones = new Map(); // Socket → Infos aus dem "hello" des Handys

const time = () => new Date().toLocaleTimeString('de-DE');
function sendJson(socket, obj) {
  if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(obj));
}
const watchSummary = () => ({ event: 'watches', count: watches.size, watches: [...watches.values()] });
const phoneSummary = () => ({ event: 'phones', count: phones.size, phones: [...phones.values()] });
function broadcastToSimulators(obj) {
  for (const w of simulators) sendJson(w, obj);
}

wss.on('connection', (socket, req) => {
  const role = new URL(req.url, 'http://localhost').searchParams.get('role');
  const who = req.socket.remoteAddress?.replace('::ffff:', '');
  socket.isAlive = true;
  socket.on('pong', () => { socket.isAlive = true; });

  if (role === 'watch') {
    watches.set(socket, { address: who });
    console.log(`${time()}  ⌚ Uhr verbunden (${who})`);
    broadcastToSimulators(watchSummary());

    socket.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      if (msg.event === 'hello') {
        watches.set(socket, { address: who, ...msg });
        const voice = msg.tts === 'ok' ? 'deutsche Stimme ok' : `keine deutsche Stimme (${msg.tts}) – der Mac spricht`;
        console.log(`${time()}  ⌚ ${msg.device} · Android ${msg.android} · ${voice}`);
        broadcastToSimulators(watchSummary());
      } else {
        broadcastToSimulators({ ...msg, event: 'watch-status' });
      }
    });

    socket.on('close', () => {
      watches.delete(socket);
      console.log(`${time()}  ⌚ Uhr getrennt (${who})`);
      broadcastToSimulators(watchSummary());
    });
    return;
  }

  if (role === 'phone') {
    phones.set(socket, { address: who });
    console.log(`${time()}  📱 Handy verbunden (${who})`);
    broadcastToSimulators(phoneSummary());
    socket.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      if (msg.status === 'hello') phones.set(socket, { address: who, ...msg });
      broadcastToSimulators({ ...msg, event: 'phone-status' });
    });
    socket.on('close', () => {
      phones.delete(socket);
      console.log(`${time()}  📱 Handy getrennt (${who})`);
      broadcastToSimulators(phoneSummary());
    });
    return;
  }

  // Alles andere ist ein Simulator im Browser
  simulators.add(socket);
  console.log(`${time()}  🖥  Simulator verbunden`);
  sendJson(socket, watchSummary());
  sendJson(socket, phoneSummary());

  socket.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg.cmd) return;
    let delivered = 0;
    const targets = msg.to === 'phone' ? phones : watches;   // to:"phone" → Handys, sonst Uhren (wie bisher)
    for (const w of targets.keys()) {
      sendJson(w, msg);
      delivered++;
    }
    if (msg.to === 'phone') return;   // Handy-Befehle nicht einzeln mitschreiben
    const what = msg.cmd === 'speak' ? `spricht: "${msg.text}"` : msg.cmd + (msg.label ? ' ' + msg.label : '');
    console.log(`${time()}  → ${what}${delivered ? '' : '   (keine Uhr verbunden)'}`);
    sendJson(socket, { event: 'sent', cmd: msg.cmd, delivered });
  });

  socket.on('close', () => {
    simulators.delete(socket);
    console.log(`${time()}  🖥  Simulator getrennt`);
  });
});

// Tote Verbindungen aufräumen (z. B. Uhr hat das WLAN verlassen)
setInterval(() => {
  for (const socket of wss.clients) {
    if (!socket.isAlive) { socket.terminate(); continue; }
    socket.isAlive = false;
    socket.ping();
  }
}, 10000);

// ---------------------------------------------------------------------
// Auto-Suche: "ich bin hier" per UDP an alle WLAN-Netze des Macs
// ---------------------------------------------------------------------
function lanInterfaces() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal);
}
function broadcastAddress({ address, netmask }) {
  const a = address.split('.').map(Number), m = netmask.split('.').map(Number);
  return a.map((part, k) => (part | (~m[k] & 255))).join('.');
}
const beacon = dgram.createSocket({ type: 'udp4', reuseAddr: true });
const beaconMsg = Buffer.from(JSON.stringify({ woz: 'bridge', port: PORT }));
function sendBeacon() {
  const targets = new Set(['255.255.255.255', ...lanInterfaces().map(broadcastAddress)]);
  for (const t of targets) beacon.send(beaconMsg, DISCOVERY_PORT, t, () => {});
}
beacon.on('error', () => {});   // Auto-Suche ist nur eine Hilfe – Fehler ignorieren

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\nPort ${PORT} ist schon belegt. Läuft der Simulator schon in einem anderen Fenster?`);
    console.error('Das andere Fenster schließen und nochmal starten.\n');
  } else console.error(err);
  process.exit(1);
});

server.listen(PORT, '0.0.0.0', () => {
  beacon.bind(() => {
    beacon.setBroadcast(true);
    sendBeacon();
    setInterval(sendBeacon, 2000);
  });
  const ips = lanInterfaces().map((i) => i.address);
  console.log('\nUhr-Bridge läuft.\n');
  console.log(`Simulator:  http://localhost:${PORT}`);
  console.log(`Mac im WLAN: ${ips.join(', ') || '(kein WLAN gefunden)'}`);
  console.log('\nJetzt die App "Begleiter" auf der Uhr öffnen – sie findet den Mac von selbst.');
  assistent.status().then(
    (st) => console.log(st.ok ? `🤖 KI-Assistent bereit (Ollama, ${st.model}).`
      : `🤖 KI-Assistent: Modell ${st.model} fehlt. Im Terminal einmal ausführen:  ollama pull ${st.model}`),
    () => console.log('🤖 KI-Assistent aus (Ollama läuft nicht). Optional: https://ollama.com/download installieren, '
      + `dann einmal  ollama pull ${assistent.MODEL}  und den Simulator neu starten. Ohne KI gehen Schlüsselwörter trotzdem.`));
  console.log('Zum Beenden dieses Fenster schließen (oder Ctrl+C).\n');
  checkMvg();
});

// ---------------------------------------------------------------------
// Live-Daten der MVG (uhr/mvg.js): beim Start einmal prüfen, ob sie erreichbar sind
// ---------------------------------------------------------------------
async function checkMvg() {
  try {
    const deps = (await mvg.departures('de:09162:2', 3)).filter((d) => !d.cancelled);
    const list = deps.map((d) => `${d.line} ${d.destination} ${new Date(d.time).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`);
    console.log(`${time()}  🚇 MVG-Live-Daten erreichbar. Marienplatz: ${list.join(' · ')}`);
  } catch (err) {
    console.log(`${time()}  🚇 MVG-Live-Daten nicht erreichbar (${err.message}) – Simulator läuft mit festen Daten.`);
  }
}
