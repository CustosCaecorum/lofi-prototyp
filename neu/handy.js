// =====================================================================
//  Begleiter auf dem echten Handy (handy.html), z. B. im Browser des iPhones.
//  Zeigt nur die Handy-Screens. Der Ablauf läuft im Simulator auf dem Mac (Karte, Züge, Versuchsleitung);
//  beide sind über die Bridge verbunden (WebSocket /ws?role=phone, über den Handy-Link per https).
//
//  Vom Mac:  screen {face, line, num, lines}, speak {text}, stopSpeech, vibrate {pattern, continuous}, stopVibration
//  Zum Mac:  {status:"button", button:"info"|"mic"|"bell"|"cancel"|"nfc", action:"down"|"up"|"cancel", ms, text, alts, hold}
//  Spracherkennung und Sprachausgabe laufen auf dem Handy.
// =====================================================================
const $ = id => document.getElementById(id);
const HOLD_MS = 1200;            // Glocke so lange halten = Notfall
const st = {
  c: { face: "idle" },           // aktueller Bildschirm vom Mac
  act: null, t0: 0, timer: null, // gedrückter Knopf
  infoWait: false,               // nach Info: Knopf bleibt ausgefüllt, bis die Antwort gesprochen ist
  listening: false, rec: null, heard: [], interim: "",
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
    send({ status: "hello", device: navigator.platform || "Handy", speech: !!Recognition });
    const nfc = new URLSearchParams(location.search).get("nfc");   // NFC-Aufkleber mit Link …/handy?nfc=1
    if (nfc) { button("nfc"); history.replaceState(null, "", location.pathname); }
  };
  ws.onmessage = e => {
    let m; try { m = JSON.parse(e.data); } catch (err) { return; }
    if (m.cmd === "screen") { st.c = m; render(); }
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
function speak(text, lang = "de-DE", rate = 1) {
  if (!("speechSynthesis" in window) || !text || st.listening) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang; u.rate = rate; if (voice) u.voice = voice;
  u.onend = u.onerror = () => { if (!speechSynthesis.speaking) { st.infoWait = false; render(); } };
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}
function stopSpeech() { if ("speechSynthesis" in window) speechSynthesis.cancel(); }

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
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
function startListening() {
  stopSpeech();
  st.listening = true; st.heard = []; st.interim = ""; st.recEnded = false;
  startRec();
}
// Eine Erkennungsrunde. Safari beendet sie nach einer kurzen Pause von selbst; solange der Finger noch auf
// „Sprechen“ liegt, startet sofort die nächste, das Gehörte wird gesammelt.
function startRec() {
  if (!Recognition) return;
  const r = new Recognition();
  r.lang = "de-DE"; r.interimResults = true; r.continuous = false; r.maxAlternatives = 5;
  r.onresult = e => {
    st.interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const alts = [...e.results[i]].map(a => a.transcript.trim());
      if (e.results[i].isFinal) st.heard.push(alts); else st.interim = alts[0];
    }
  };
  r.onerror = e => { if (e.error !== "no-speech" && e.error !== "aborted") send({ status: "speech-error", error: e.error || "unbekannt" }); };
  r.onend = () => {
    if (st.rec !== r) return;
    if (st.interim) { st.heard.push([st.interim]); st.interim = ""; }   // Zwischenstand nicht verlieren
    if (upInfo) return finish();
    if (st.act === "mic") return startRec();
    st.recEnded = true;
  };
  st.rec = r;
  try { r.start(); } catch (err) { st.rec = null; send({ status: "speech-error", error: "start: " + err.message }); }
}
let upInfo = null;   // Loslassen gemeldet, Ergebnis der Erkennung kommt gleich
function stopListening(ms) {
  upInfo = { ms };
  if (st.rec && !st.recEnded) { try { st.rec.stop(); } catch (e) { finish(); } setTimeout(() => { if (upInfo) finish(); }, 3000); }
  else finish();
}
function finish() {
  if (!upInfo) return;
  const ms = upInfo.ms; upInfo = null;
  const r = st.rec; st.rec = null; if (r) { try { r.abort(); } catch (e) {} }
  st.listening = false;
  let text = st.heard.map(a => a[0]).join(" ").trim() || st.interim;
  // Ohne Spracherkennung (z. B. Chrome auf dem iPhone): Ziel eintippen
  if (!Recognition && ms >= 350) text = prompt("Ziel eingeben (Spracherkennung nicht verfügbar):") || "";
  button("mic", { action: "up", ms, text, alts: st.heard.flat() });
  render();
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
$("go").addEventListener("click", async () => {
  $("start").hidden = true;
  if ("speechSynthesis" in window) speechSynthesis.speak(new SpeechSynthesisUtterance(""));
  tick();
  try { if (navigator.wakeLock) await navigator.wakeLock.request("screen"); } catch (e) {}   // Bildschirm bleibt an
});
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState === "visible") { try { if (navigator.wakeLock) await navigator.wakeLock.request("screen"); } catch (e) {} }
});

fit(); render(); connect();
