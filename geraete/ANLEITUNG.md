# Simulator mit der echten Uhr (Fossil Gen 5)

Du brauchst: die Uhr, einen Mac und ein WLAN, in dem beide sind
(Zuhause-WLAN oder iPhone-Hotspot mit „Maximale Kompatibilität“ an, weil die Uhr nur 2,4 GHz kann).

## Einmal einrichten (ca. 5 Minuten)

### An der Uhr
1. **WLAN:** Einstellungen › Konnektivität › WLAN: dasselbe WLAN wie der Mac wählen.
2. **Entwickleroptionen freischalten:** Einstellungen › System › Info › **7× auf „Build-Nummer“ tippen**.
3. **Debugging einschalten:** Einstellungen › Entwickleroptionen:
   - **ADB-Debugging** an
   - **Debugging über WLAN** an. Darunter erscheint eine Adresse, z. B. `192.168.1.50:5555`. Die brauchst du gleich.

### Am Mac
4. Doppelklick auf **`Uhr-installieren.command`** und die Adresse von der Uhr eintippen.
5. Auf der Uhr erscheint **„Debugging zulassen?“**: mit OK bestätigen (am besten „Immer zulassen“).
6. Das Skript installiert die App „Begleiter“ und startet sie. Fertig.

> Meldet macOS beim Doppelklick „kann nicht geöffnet werden“: Rechtsklick auf die Datei › **Öffnen** › Öffnen.

## Bei jedem Test (30 Sekunden)

1. Am Mac: Doppelklick auf **`Simulator-starten.command`**. Der Simulator öffnet sich im Browser.
2. An der Uhr: App **„Begleiter“** öffnen. Sie findet den Mac von selbst, auf der Uhr steht dann „Connected ✓“.
3. Im Simulator steht oben rechts über der Uhr **„Uhr: verbunden“**. Ab jetzt vibriert und spricht die echte Uhr.

**Echte Daten:** Im Simulator rechts oben bei „Daten“ auf **Live (MVG)** stellen (Mac braucht Internet).
Die Uhr bekommt dann echte Linie, Richtung, Gleis und Abfahrtszeit. Mehr dazu im README unter „Live-Daten“.

Zum Beenden das Terminal-Fenster schließen.

**Stimme:** Der Simulator am Mac spricht mit der Thorsten-Stimme (Modell in `assets/tts/`, läuft ohne Internet).
Auf der Uhr spricht Thorsten, wenn `Uhr-installieren.command` die Datei `tools/stimme/…thorsten-low.apk` gefunden
und mitinstalliert hat; sonst nimmt die Uhr ihre eigene Stimme.

Beim ersten Start lädt das Skript einmal ein kleines Paket aus dem Internet. Fehlt Node.js auf dem Mac,
öffnet es die Download-Seite (nodejs.org, LTS-Version installieren, dann nochmal doppelklicken).

## Wenn etwas nicht klappt

| Problem | Lösung |
|---|---|
| Uhr zeigt lange „Looking for the Mac…“ | Sind Uhr und Mac im selben WLAN? Läuft `Simulator-starten.command`? Falls ja: `Uhr-installieren.command` nochmal starten, das gibt der Uhr die Adresse direkt. |
| Uhr meldet sich nicht, im Terminal steht „No route to host“ | macOS lässt adb nicht ins WLAN. `Uhr-installieren.command` nimmt dann selbst den Umweg über `uhr-weiterleitung.py`. Auf der Uhr „Debugging zulassen“ → „Immer zulassen“. |
| `Uhr-installieren.command` findet die Uhr nicht | „Debugging über WLAN“ auf der Uhr nochmal an- und ausschalten, die Adresse kann sich geändert haben. |
| „Port 3000 ist schon belegt“ | Der Simulator läuft schon in einem anderen Terminal-Fenster: das schließen. |
| Uhr vibriert, spricht aber nicht | Die Uhr hat keine deutsche Stimme. Dann spricht automatisch der Mac (Lautsprecher an lassen). |
| Sprache ist aus | Im Simulator ist die Sprache am Anfang an. Obere Uhr-Taste **gedrückt halten** schaltet sie aus und wieder ein. |

## Was in diesem Ordner liegt

- `begleiter-uhr.apk`: die Uhr-App (fertig gebaut)
- `bridge.js`: verbindet Simulator und Uhr, liefert den Simulator aus und ruft im WLAN „hier bin ich“, damit die Uhr den Mac findet
- `mvg.js`, `positionen.js`: holen die Live-Daten der MVG (mit Zwischenspeicher) und schätzen daraus die Zugpositionen
- `netz-erzeugen.js`: erzeugt `../netz.js` (U-Bahn-Netz) aus MVG-Daten
- `Uhr-installieren.command`, `Simulator-starten.command`: die beiden Doppelklick-Skripte

## Anzeige auf der Uhr

Die Uhr zeigt dieselben Bildschirme wie die gezeichnete Uhr im Simulator (Einsteigen, Umsteigen, Aussteigen,
Stationszahl, Texte, Notruf) und lässt das Display an, solange die App „Begleiter“ offen ist.
Oben steht „keine Verbindung", wenn die Uhr den Mac verloren hat. Quellcode: `app/`.
Ein- und Umsteigen zeigt die Uhr in der Farbe der Linie (U1–U8, U7 und U8 zweifarbig).
Tasten wie im Simulator: **obere Taste = Info**, **untere Taste halten und sprechen = Spracheingabe**,
**beide Tasten etwa 1 Sekunde halten = Notfall**. Display antippen startet bzw. beendet die Spracheingabe ebenfalls.
**Neue Version auf die Uhr bringen:** einmal `Uhr-installieren.command` doppelklicken – es entfernt die alte App selbst
(nötig, weil die neue mit einem anderen Schlüssel signiert ist).
