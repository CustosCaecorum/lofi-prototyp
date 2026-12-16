// =====================================================================
//  Begleiter auf dem echten Handy (handy.html), z. B. im Browser des iPhones.
//  Zeigt nur die Handy-Screens. Der Ablauf läuft im Simulator auf dem Mac (Karte, Züge, Versuchsleitung);
//  beide sind über die Bridge verbunden (WebSocket /ws?role=phone, über den Handy-Link per https).
//
//  Vom Mac:  screen {face, line, num, lines}, speak {text}, stopSpeech, vibrate {pattern, continuous}, stopVibration
//  Zum Mac:  {status:"button", button:"info"|"mic"|"bell"|"cancel"|"nfc", action:"down"|"up"|"cancel", ms, text, alts, hold}
//  Die Sprachausgabe läuft auf dem Handy. Beim Zuhören nimmt das Handy auf und der Mac macht daraus Text (hoeren.js in
//  der Bridge). Geht das am Mac nicht, erkennt das Handy selbst (Spracherkennung des Browsers).
// =====================================================================
const $ = id => document.getElementById(id);
const HOLD_MS = 1200;            // Glocke so lange halten = Notfall
const st = {
  c: { face: "idle" },           // aktueller Bildschirm vom Mac
  act: null, t0: 0, timer: null, // gedrückter Knopf
  infoWait: false,               // nach Info: Knopf bleibt ausgefüllt, bis die Antwort gesprochen ist
  listening: false, rec: null, rounds: [], recEnded: false, micReady: null, trace: [],   // Spracheingabe, siehe unten
  ws: null, started: false
};

// ---------- Anzeige ----------
function fit() {   // Screen (402 × 874) so groß wie möglich, mittig
  const k = Math.min(innerWidth / 402, innerHeight / 874);
  $("screen").style.transform = `scale(${k}) translate(-50%, -50%)`;
}
addEventListener("resize", fit);
let lastHtml = "";
function render() {
  const down = { info: st.act === "info" || st.infoWait, mic: st.act === "mic" || st.listening, bell: st.act === "bell" };
  // Solange ein Finger auf einem Knopf liegt, den Knopf NICHT neu erzeugen: Safari auf dem iPhone schickt das
  // Loslassen an genau diesen Knopf; wäre er ersetzt, käme es nie an. Dann nur „gedrückt“ umschalten.
  if (st.act) {
    for (const b of $("screen").querySelectorAll("[data-act]")) {
      const a = b.dataset.act;
      if (a === "bell") b.classList.toggle("holding", down.bell);
      else if (a === "info" || a === "mic") b.classList.toggle("down", !!down[a]);
    }
    lastHtml = "";
    return;
  }
  const html = phoneFaceHtml(st.c, down);
  if (html !== lastHtml) { $("screen").innerHTML = html; lastHtml = html; }
}

// ---------- Verbindung zum Mac ----------
function send(obj) { if (st.ws && st.ws.readyState === WebSocket.OPEN) st.ws.send(JSON.stringify(obj)); }
const button = (b, extra = {}) => send({ status: "button", button: b, ...extra });
function connect() {
  const ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws?role=phone");
  ws.onopen = () => {
    st.ws = ws; $("status").hidden = true;
    send({ status: "hello", v: 8, device: navigator.platform || "Handy", speech: !!Recognition });
    const nfc = new URLSearchParams(location.search).get("nfc");   // NFC-Aufkleber mit Link …/handy?nfc=1
    if (nfc) { button("nfc"); history.replaceState(null, "", location.pathname); }
  };
  ws.onmessage = e => {
    let m; try { m = JSON.parse(e.data); } catch (err) { return; }
    if (m.cmd === "hoeren") macHears = m.ok;
    else if (m.cmd === "screen") { st.c = m; render(); }
    else if (m.cmd === "speak") speak(m.text, m.lang, m.rate);
    else if (m.cmd === "stopSpeech") stopSpeech();
    else if (m.cmd === "vibrate") vibrate(m.pattern, m.continuous);
    else if (m.cmd === "stopVibration") stopVibration();
  };
  ws.onclose = () => { if (st.ws === ws) st.ws = null; $("status").hidden = false; setTimeout(connect, 2000); };
}

// ---------- Sprachausgabe ----------
let voice = null;
function pickVoice() {
  const de = speechSynthesis.getVoices().filter(v => (v.lang || "").toLowerCase().startsWith("de"));
  voice = de.find(v => /anna/i.test(v.name)) || de.find(v => /de-DE/i.test(v.lang)) || de[0] || null;
}
if ("speechSynthesis" in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
// Safari spielt eine Ansage direkt nach cancel() oder nach der Spracherkennung manchmal nicht ab. Deshalb kurz warten,
// prüfen, ob sie wirklich anfängt, einmal wiederholen und sonst dem Mac melden (dann spricht der Mac).
let utter = null, ttsTimer = null;   // utter festhalten: Safari vergisst sie sonst und onend kommt nie
function audioMode(type) {   // „playback“: Ansagen über den Lautsprecher; „auto“: das Mikrofon darf zuhören
  try { if (navigator.audioSession) navigator.audioSession.type = type; } catch (e) {}
}
function speak(text, lang = "de-DE", rate = 1, attempt = 1) {
  if (!text || st.listening) return;
  if (!("speechSynthesis" in window)) return send({ status: "tts", state: "failed", text });
  const busy = speechSynthesis.speaking || speechSynthesis.pending;
  stopSpeech();
  audioMode("playback");
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang; u.rate = rate; if (voice) u.voice = voice;
  let started = false;
  u.onstart = () => { started = true; if (utter === u) send({ status: "tts", state: "start", attempt }); };
  u.onend = u.onerror = e => {
    if (utter !== u) return;
    if (!started && e && e.type === "error") send({ status: "tts", state: "error", error: e.error || "" });
    if (started) { utter = null; st.infoWait = false; render(); }
  };
  utter = u;
  ttsTimer = setTimeout(() => {
    speechSynthesis.resume();
    speechSynthesis.speak(u);
    ttsTimer = setTimeout(() => {
      if (started || utter !== u) return;
      if (attempt < 2) return speak(text, lang, rate, attempt + 1);
      stopSpeech(); st.infoWait = false; render();
      send({ status: "tts", state: "failed", text });
    }, 1500);
  }, busy || attempt > 1 ? 150 : 0);
}
function stopSpeech() {
  clearTimeout(ttsTimer); utter = null;
  if ("speechSynthesis" in window) speechSynthesis.cancel();
}

// ---------- Vibration ----------
// Android: navigator.vibrate. iPhone (Safari kann nicht vibrieren): ein Schalter-Häkchen umschalten gibt ab iOS 18
// einen kurzen Haptik-Tick. Lange Pulse werden zu mehreren Ticks.
let vibTimers = [], vibLoop = null;
function tick() { $("hapBox").click(); }
function vibrate(pattern, continuous) {
  stopVibration();
  const total = pattern.reduce((a, b) => a + b, 0);
  const play = () => {
    if (navigator.vibrate) { navigator.vibrate(pattern); return; }
    let t = 0;
    pattern.forEach((ms, i) => {
      if (i % 2 === 0) for (let k = 0; k < ms; k += 90) vibTimers.push(setTimeout(tick, t + k));
      t += ms;
    });
  };
  play();
  if (continuous) vibLoop = setInterval(play, total);
}
function stopVibration() {
  vibTimers.forEach(clearTimeout); vibTimers = [];
  clearInterval(vibLoop); vibLoop = null;
  if (navigator.vibrate) navigator.vibrate(0);
}

// ---------- Spracheingabe (auf dem Handy) ----------
// Ablauf: Finger drauf → Erkennung startet, kurzer Tick, sobald das Mikrofon wirklich zuhört → Finger weg → noch
// TAIL_MS weiterhören (letzte Silbe) → Text an den Mac. Safari beendet eine Runde nach einer Pause von selbst;
// solange der Finger noch auf „Sprechen“ liegt, startet die nächste, das Gehörte wird gesammelt.
//
// Weg 1 (macHears): Aufnahme an den Mac. Weg 2: Spracherkennung des Browsers. Auf dem iPhone ist Weg 2 nur ein Notbehelf:
// Seit iOS 27 bleibt sie taub, sobald sie einmal mit stop() oder abort() beendet wurde, bis Safari neu gestartet wird
// (https://bugs.webkit.org/show_bug.cgi?id=321436). Deshalb dort nie abbrechen, sondern auslaufen lassen.
let macHears = false;
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent || "") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const endRec = r => { if (!IOS) { try { r.abort(); } catch (e) {} } };
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const TAIL_MS = 400;             // nach dem Loslassen weiterhören, sonst fehlt das Wortende
const RESULT_MS = 3000;          // so lange höchstens auf das Endergebnis warten
const FATAL = ["not-allowed", "service-not-allowed", "audio-capture", "network", "language-not-supported"];
let speechBlocked = !Recognition;   // Browser kann oder darf keine Spracherkennung: Ziel eintippen
let upInfo = null;                  // losgelassen, das Ergebnis kommt gleich: { ms }
let tailTimer = null, resultTimer = null, hangTimer = null;
const HANG_MS = 2000;               // meldet sich die Erkennung so lange nicht, neu starten
const trace = what => st.trace.push(what + " " + ((performance.now() - st.t0) / 1000).toFixed(1));   // Ablauf für das Protokoll am Mac

function startListening() {
  dropRec();                        // Reste der letzten Eingabe dürfen die neue nicht beenden
  stopSpeech(); audioMode("auto");
  st.listening = true; st.rounds = []; st.recEnded = false; st.micReady = null; st.trace = [];
  if (macHears) startRecording(); else startRec();
}

// ----- Weg 1: aufnehmen, der Mac erkennt -----
const MAX_REC_S = 30;
async function openMic() {
  return navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
}
async function startRecording() {
  const c = st.cap = { chunks: [], len: 0, peak: 0, closed: false };
  try {
    const stream = await openMic();
    if (c.closed) return stream.getTracks().forEach(t => t.stop());   // schon losgelassen
    c.stream = stream;
    c.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (c.ctx.state !== "running") c.ctx.resume();
    c.node = c.ctx.createScriptProcessor(2048, 1, 1);
    c.node.onaudioprocess = e => {
      const d = e.inputBuffer.getChannelData(0);
      if (c.closed || c.len > MAX_REC_S * c.ctx.sampleRate) return;
      let peak = 0; for (const x of d) peak = Math.max(peak, Math.abs(x));
      if (!peak && !c.len) return;   // Safari liefert am Anfang kurz reine Nullen
      if (st.micReady == null) {     // jetzt hört das Mikrofon wirklich zu
        st.micReady = performance.now() - st.t0; trace("bereit");
        if (st.act === "mic") tick();
      }
      c.peak = Math.max(c.peak, peak); c.len += d.length; c.chunks.push(new Float32Array(d));
    };
    c.ctx.createMediaStreamSource(stream).connect(c.node);
    c.node.connect(c.ctx.destination);   // ohne Ziel ruft Safari onaudioprocess nicht auf (Ausgabe bleibt stumm)
  } catch (err) {
    closeMic(c);
    const error = err.name === "NotAllowedError" ? "not-allowed" : (err.name || "Fehler") + ": " + err.message;
    trace(error); send({ status: "speech-error", error });
    if (upInfo && st.cap === c) finish();
  }
}
function closeMic(c) {
  if (!c || c.closed) return;
  c.closed = true;
  if (c.node) { c.node.onaudioprocess = null; c.node.disconnect(); }
  if (c.stream) c.stream.getTracks().forEach(t => t.stop());
  if (c.ctx) { c.rate = c.ctx.sampleRate; c.ctx.close().catch(() => {}); }
}
async function sendRecording() {
  const c = st.cap;
  closeMic(c);
  if (c.len) trace((c.len / c.rate).toFixed(1) + " s Ton, Pegel " + Math.round(c.peak * 100) + " %,");
  else trace("kein Ton");
  if (c.len && upInfo && upInfo.ms >= 350) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 15000);
    try {
      const res = await fetch("api/hoeren", { method: "POST", headers: { "Content-Type": "audio/wav" }, body: wav16k(c), signal: stop.signal });
      const r = await res.json();
      if (st.cap !== c) return;      // inzwischen neu gedrückt
      if (r.text) st.rounds.push([[r.text]]);
      trace(r.error ? "Mac: " + r.error : "Text");
    } catch (err) {
      if (st.cap !== c) return;
      trace("Mac: " + err.message);
    } finally { clearTimeout(timer); }
  }
  finish();
}
// Aufnahme als WAV (16 kHz, mono, 16 Bit); je Zielwert der Mittelwert der Originalwerte, das dämpft Störtöne
function wav16k(c) {
  const all = new Float32Array(c.len); let o = 0;
  for (const d of c.chunks) { all.set(d, o); o += d.length; }
  const step = c.rate / 16000, n = Math.floor(c.len / step), v = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (at, t) => [...t].forEach((ch, i) => v.setUint8(at + i, ch.charCodeAt(0)));
  str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const a = Math.floor(i * step), b = Math.max(a + 1, Math.floor((i + 1) * step));
    let sum = 0; for (let k = a; k < b; k++) sum += all[k];
    v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sum / (b - a))) * 32767, true);
  }
  return v.buffer;
}

// ----- Weg 2: Spracherkennung des Browsers -----
// Laufende Erkennung verwerfen (ohne Ergebnis)
function dropRec() {
  clearTimeout(tailTimer); clearTimeout(resultTimer); clearTimeout(hangTimer); upInfo = null;
  const r = st.rec; st.rec = null;
  if (r) endRec(r);
  closeMic(st.cap); st.cap = null;
}
function newRec() {
  const r = new Recognition();
  r.lang = "de-DE"; r.interimResults = true; r.continuous = false; r.maxAlternatives = 5;
  return r;
}
// Eine Erkennungsrunde
function startRec() {
  if (speechBlocked) { st.recEnded = true; return; }
  const r = newRec(), round = [];   // Abschnitte dieser Runde, je eine Liste mit Varianten (beste zuerst)
  st.rounds.push(round);
  let fatal = false;
  let alive = false;
  r.onstart = r.onaudiostart = () => {
    alive = true;
    if (st.rec !== r || st.micReady != null) return;
    trace("bereit");
    st.micReady = performance.now() - st.t0;
    if (st.act === "mic") tick();   // spürbar: jetzt sprechen
  };
  r.onspeechstart = () => { if (st.rec === r) trace("Stimme"); };
  r.onresult = e => {
    if (st.rec !== r) return;
    alive = true;
    if (!round.length) trace("Text");
    // Immer die ganze Liste übernehmen: Safari meldet dasselbe Ergebnis mehrfach und manchmal zuletzt leer
    for (let i = 0; i < e.results.length; i++) {
      const alts = [...e.results[i]].map(a => a.transcript.trim()).filter(Boolean);
      if (alts.length) round[i] = alts;
    }
  };
  r.onerror = e => {
    if (st.rec !== r) return;
    alive = true; trace(e.error);
    if (e.error === "no-speech" || e.error === "aborted") return;
    fatal = FATAL.includes(e.error);
    if (e.error === "service-not-allowed") speechBlocked = true;
    send({ status: "speech-error", error: e.error || "unbekannt" });
  };
  r.onend = () => {
    if (st.rec !== r) return;
    alive = true; trace("Ende");
    st.recEnded = true;
    if (upInfo) return finish();
    if (st.act === "mic" && !fatal) { st.recEnded = false; startRec(); }
  };
  st.rec = r;
  clearTimeout(hangTimer);
  hangTimer = setTimeout(() => {
    if (alive || st.rec !== r || st.act !== "mic") return;
    trace("hängt, neu");
    st.rec = null; endRec(r);
    startRec();
  }, HANG_MS);
  try { r.start(); } catch (err) { st.rec = null; st.recEnded = true; send({ status: "speech-error", error: "start: " + err.message }); }
}
function stopListening(ms) {
  upInfo = { ms };
  if (st.cap) {
    if (st.cap.closed) return finish();   // Mikrofon ging nicht auf
    tailTimer = setTimeout(sendRecording, ms < 350 ? 0 : TAIL_MS);
    return;
  }
  if (!st.rec || st.recEnded) return finish();
  tailTimer = setTimeout(() => {
    if (!upInfo) return;
    if (!st.rec || st.recEnded) return finish();
    resultTimer = setTimeout(finish, IOS ? 6000 : RESULT_MS);
    if (IOS) return;                // nicht stoppen: Safari beendet die Runde nach der Pause selbst
    try { st.rec.stop(); } catch (e) { finish(); }
  }, ms < 350 ? 0 : TAIL_MS);       // nur angetippt: nicht weiterhören
}
// Abschnitte aller Runden zu ganzen Sätzen verbinden. Wiederholt ein Abschnitt den vorigen („Marien“, „Marienplatz“),
// zählt nur der längere.
function heardSentences() {
  const segs = [];
  for (const alts of st.rounds.flat()) {
    if (!alts) continue;
    const prev = segs.at(-1), a = alts[0].toLowerCase(), b = prev && prev[0].toLowerCase();
    if (prev && (a === b || a.startsWith(b + " ") || (b.length >= 4 && a.startsWith(b)))) segs[segs.length - 1] = alts;
    else segs.push(alts);
  }
  const n = Math.max(0, ...segs.map(a => a.length));
  return [...new Set(Array.from({ length: n }, (_, k) => segs.map(a => a[k] || a[0]).join(" ")))];
}
function finish() {
  if (!upInfo) return;
  const ms = upInfo.ms;
  dropRec();
  st.listening = false;
  let alts = heardSentences();
  // Ohne Spracherkennung (z. B. Chrome auf dem iPhone, Home-Bildschirm): Ziel eintippen
  if (speechBlocked && !macHears && !alts.length && ms >= 350) {
    const typed = (prompt("Ziel eingeben (Spracherkennung nicht verfügbar):") || "").trim();
    if (typed) alts = [typed];
  }
  button("mic", { action: "up", ms, text: alts[0] || "", alts, ready: st.micReady, trace: st.trace });
  render();
}
// Mikrofon schon beim Start erlauben lassen. Sonst kommt die Abfrage erst beim ersten Halten von „Sprechen“, unterbricht
// den Druck und der erste Satz geht verloren. (Nicht mit der Spracherkennung testen: danach ist sie unter iOS 27 taub.)
async function askMic(done) {
  audioMode("auto");
  try { (await openMic()).getTracks().forEach(t => t.stop()); }
  catch (err) { return done(err.name === "NotAllowedError" ? "not-allowed" : (err.name || "Fehler") + ": " + err.message); }
  done(speechBlocked && !macHears ? "service-not-allowed" : "");
}

// ---------- Knöpfe auf dem Display ----------
const scr = $("screen");
scr.addEventListener("pointerdown", e => {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  e.preventDefault();
  try { b.setPointerCapture(e.pointerId); } catch (err) {}
  st.act = b.dataset.act; st.t0 = performance.now();
  if (st.act === "cancel") { st.act = null; button("cancel"); return; }
  if (st.act === "mic") { button("mic", { action: "down" }); startListening(); }
  if (st.act === "bell") st.timer = setTimeout(() => { st.act = null; button("bell", { hold: true }); render(); }, HOLD_MS);
  render();
});
function up(ok) {
  const a = st.act; if (!a) return;
  st.act = null; clearTimeout(st.timer);
  const ms = performance.now() - st.t0;
  if (a === "info" && ok) { st.infoWait = true; button("info"); setTimeout(() => { if (!speechSynthesis.speaking) { st.infoWait = false; render(); } }, 4000); }
  if (a === "mic") stopListening(ms);
  if (a === "bell" && ok) button("bell", { action: "tap", ms });   // zu kurz für den Notruf: der Mac erklärt es
  render();
}
scr.addEventListener("pointerup", () => up(true));
scr.addEventListener("pointercancel", () => up(false));
addEventListener("pointerup", () => up(true));
addEventListener("pointercancel", () => up(false));
addEventListener("touchend", () => up(true));
addEventListener("touchcancel", () => up(false));
scr.addEventListener("contextmenu", e => e.preventDefault());

// ---------- Start: einmal tippen (iOS erlaubt Ton und Haptik erst nach einer Berührung) ----------
let asked = false;
$("go").addEventListener("click", async () => {
  if (asked) { $("start").hidden = true; return; }   // Hinweis gelesen (oder Abfrage hängt): trotzdem weiter
  asked = true;
  if ("speechSynthesis" in window) speechSynthesis.speak(new SpeechSynthesisUtterance(""));
  tick();
  $("startText").textContent = "Bitte das Mikrofon erlauben.";
  $("go").textContent = "Weiter";
  askMic(err => {
    if (!err) {   // hörbarer Beweis, dass der Ton geht
      $("start").hidden = true;
      return speak("Bereit. Zum Sprechen den grünen Knopf gedrückt halten.");
    }
    send({ status: "speech-error", error: err });
    $("startText").textContent = err === "not-allowed"
      ? "Das Mikrofon ist nicht erlaubt. In Safari links in der Adressleiste auf das Seitenmenü tippen, Website-Einstellungen, Mikrofon: Erlauben. Dann die Seite neu laden."
      : err === "service-not-allowed"
        ? "Hier geht keine Spracherkennung. Bitte den Link direkt in Safari öffnen, nicht vom Home-Bildschirm und nicht in WhatsApp oder Chrome. In den iPhone-Einstellungen muss außerdem Diktieren eingeschaltet sein."
        : "Das Mikrofon startet nicht (" + err + "). Bitte die Seite neu laden.";
  });
  try { if (navigator.wakeLock) await navigator.wakeLock.request("screen"); } catch (e) {}   // Bildschirm bleibt an
});
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState === "visible") { try { if (navigator.wakeLock) await navigator.wakeLock.request("screen"); } catch (e) {} }
});

fit(); render(); connect();
