# Hinweis für Claude (und alle, die mergen)

Stand 15.12.2026, von Luca. `mvg-live-daten` und Laurins `feedback-version` (neue Vibrationen, reduzierte
Oberfläche, Smartphone-Modus) sind in `main` gemergt. Die Regeln unten gelten weiter für alle künftigen Merges.

## Was sich durch Laurins Version ändern darf

- **Vibrationsmuster:** `PATTERNS` in `app.js` und wann welches Muster kommt, außerdem die Tabelle dazu im `README.md`.
- **Gestaltung der Oberfläche:** Layout, Farben, Schrift und Anordnung in `index.html` und `style.css`, das Aussehen der
  Uhr im Simulator und welche Bedienelemente sichtbar sind.
- **Texte der Ansagen** und die Haltestellen-Hinweise (`STATION_INFO`, Gleisseite).

## Was bleiben muss (Lucas Ergänzungen)

Der Ordner `geraete/` hieß bis 16.12.2026 `uhr/`. Beim Mergen älterer Branches gehören Änderungen an `uhr/…` dorthin.

Beim Mergen nichts davon löschen. Wenn die Feedback-Version etwas nicht zeigen soll, dann ausblenden (`hidden`,
CSS), aber den Code drin lassen.

1. **Verbindung zur echten Uhr:** `geraete/bridge.js` (WebSocket auf Port 3000, `/ws?role=watch`, `role=simulator` und `role=phone`,
   UDP-Beacon auf Port 47800) und der Code in `app.js`, der sich mit der Bridge verbindet. Laurins Commit
   „Removed Bridge to physical watch“ darf das in `main` **nicht** entfernen.
2. **Uhr-Protokoll bleibt gleich:** `vibrate`, `speak`, `screen{face,line,num,mode}`. Die Uhr meldet die Tasten
   `info`, `mic` (`action` down / up / cancel, `ms`) und `sos` (`hold`). Neue Vibrationsmuster gehen ohne neue
   Uhr-App, weil das Muster mitgeschickt wird.
3. **MVG-Live-Daten:** `geraete/mvg.js`, `geraete/positionen.js` und die Pfade `/api/status`, `/api/stations`,
   `/api/departures`, `/api/trip` und `/api/positions` in der Bridge. In `app.js` gehören dazu:
   - der Schalter „Daten“ (Live/Demo, `#dataMode`),
   - die Auswahl einer echten Fahrt (`#tripSel`),
   - „Nächster Schritt“ (`#stepBtn`),
   - die geschätzten Zugpositionen (`.train.est`),
   - der Hinweis zur Quelle (`#liveStatus`).
4. **Ganzes U-Bahn-Netz U1–U8:** `netz.js` (erzeugt mit `geraete/netz-erzeugen.js`), MVG-Linienfarben, U7 und U8 schräg
   zweifarbig, Fahrzeiten zwischen den Haltestellen.
5. **Netzplan:**
   - Zoomen, Verschieben und „Mitfahren“ (`.mapzoom`, `#zoomIn`, `#zoomOut`, `#zoomFit`, `#follow`).
   - Linien filtern (Linien-Badges `.lb[data-l]`, `#allLines`).
   - Bahnen und Person bleiben auch in der Gesamtansicht sichtbar (`markScale`).
6. **Starthaltestelle eintippen:** Feld `#startStation` mit Vorschlägen und Fehlermeldung `#startError`.
7. **Demo-Zeiten:** echte Fahrzeiten zwischen den Haltestellen. Tempo 1× ist Echtzeit, 2×, 4×, 5×, 10×, 20×
   (Standard) und 60× sind wählbar.
8. **Uhr-App „Begleiter“:**
   - `geraete/app/src/de/woz/watch/MainActivity.java`, das fertige `geraete/begleiter-uhr.apk` und die Uhr-Bilder
     `geraete/app/assets/watch/*.png`.
   - Funktionen: Linienfarben, SOS-Screen, Tasten oben Info / unten Mikrofon / beide halten = SOS, Lautstärke beim
     Start, Uhr-Stimme.
   - Bauen auf dem Mac ohne Gradle: `geraete/app/build.sh` und `build_apk.py`. Die Werkzeuge liegen in
     `geraete/app/.werkzeuge/`, die nicht im Repo ist.
9. **Installation und Start:**
   - `geraete/Uhr-installieren.command` mit dem Umweg über `geraete/uhr-weiterleitung.py`, falls macOS adb im WLAN blockiert.
   - `geraete/Simulator-starten.command` und `Begleiter-Simulator.app` (ein Klick: Bridge im Hintergrund, Ollama, Fenster).
   - `geraete/ANLEITUNG.md`.
10. **KI-Assistent:** `geraete/assistent.js`, Pfad `/api/assistant` in der Bridge und in `app.js` `handleSpoken`,
    `askAssistant`, `quickAnswer`, `findOrt`/`ORTE`, `ruleIntent`/`KEYWORDS` (laufen auch online ohne KI), `cancelTrip`, `assistContext`. Regel: Die KI erkennt nur die Absicht, ihre freien Antworten werden nicht vorgelesen, Fakten kommen
    aus dem Simulator, sie löst nie selbst einen Notruf aus.
11. **Handy und Spracheingabe:**
    - `handy.html`/`handy.js`, `geraete/Handy-Link-starten.command` (Cloudflare-Link, Ersatz über Pinggy, wenn Cloudflare hängt).
    - Spracherkennung fürs Handy auf dem Mac: `geraete/hoeren.js`, `geraete/hoeren.py` (Whisper), Pfad `/api/hoeren`.
      Grund: Unter iOS 27 bleibt die Spracherkennung von Safari nach dem ersten Stoppen taub (WebKit-Fehler 321436).
    - Häufige Fragen ohne KI, auch die Ankunft (`arrivalAnswer`); die KI darf höchstens 7 s brauchen.
12. **Benennung:** In sichtbaren Texten nie „Wizard of Oz“, „WoZ“ oder „Wizard“. Die Uhr-App heißt „Begleiter“.

## Vorgehen beim Mergen von `feedback-version`

- Bei Konflikten in `app.js`, `index.html` und `style.css` gilt:
  - Laurins Fassung für Vibrationen und Gestaltung.
  - Lucas Fassung für alles aus der Liste oben.
  - Nicht pauschal eine Seite übernehmen.
- Danach prüfen:
  - Simulator startet.
  - Live und Demo laufen.
  - Netzplan zoomt.
  - Die Uhr verbindet sich über die Bridge, vibriert und spricht.
- `_to_delete/` und `.DS_Store` gehören nicht ins Repo.

## Wenn jemand den KI-Assistenten ausprobieren will

Schritt für Schritt begleiten, jeweils sagen, auf welchem Gerät (Mac, Browser):
1. Prüfen: `node -v` (sonst https://nodejs.org LTS installieren lassen) und `curl -s localhost:11434/api/version`
   (keine Antwort: Ollama von https://ollama.com/download installieren und öffnen lassen; Installieren macht die Person selbst).
2. Modell: `ollama list`; fehlt `qwen3.5:4b`, dann `ollama pull qwen3.5:4b` (ca. 3,5 GB, vorher Bescheid geben).
3. Starten: `Begleiter-Simulator.app` oder `geraete/Simulator-starten.command` (oder `cd geraete && npm install && node bridge.js`), dann http://localhost:3000.
   Die Bridge meldet „🤖 KI-Assistent bereit“; im Simulator steht unter dem Plan „KI-Assistent: aktiv“.
4. Test ohne Browser: `node geraete/assistent.js "Ich will zum Odeonsplatz"`.
Online (GitHub Pages) läuft nur der Teil ohne KI (Orte, Schlüsselwörter, häufige Fragen).

