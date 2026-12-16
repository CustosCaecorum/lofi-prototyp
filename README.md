# ÖPNV-Begleiter Simulator

Prototyp für Service Design II: Eine Fahrt mit der Münchner U-Bahn (U1 bis U8, inklusive Umstieg) durchspielen und sehen, was die Smartwatch anzeigt und wann sie vibriert. Das Ziel wird per Mikrofon gesagt (oder getippt), die Antworten der Uhr werden vorgelesen.

## Starten

**Am einfachsten (Mac):** Doppelklick auf **`Begleiter-Simulator.app`** im Projektordner. Das startet die Bridge im
Hintergrund (ohne Terminal), öffnet Ollama, falls installiert (KI-Assistent), und den Simulator in einem eigenen
Fenster (Chrome, sonst Standardbrowser). Die App bleibt im Dock, solange der Simulator läuft: Klick aufs Dock-Symbol
öffnet das Fenster wieder, **Beenden** (⌘Q oder Rechtsklick im Dock) stoppt alles. Das Fenster schließen allein beendet nichts. Beim ersten Mal nach einem
ZIP-Download meldet macOS evtl. „nicht verifiziert“: Rechtsklick → Öffnen. Fehlermeldungen stehen in `geraete/.bridge.log`.

Mit Terminal-Fenster (zeigt mit, was an die Uhr geht): `geraete/Simulator-starten.command`.

Nur die Oberfläche, ohne Bridge (kein Live, keine KI, keine Uhr), im Terminal in diesem Ordner:

```
npx serve
```

Dann im Browser die angezeigte Adresse öffnen (meist http://localhost:3000).
Alternativ: `npm start`.

## Online (GitHub Pages)

- Alte Feedback-Version (Branch `feedback-version`): https://custoscaecorum.github.io/lofi-prototyp/
- Aktuelle Version (`main`): https://custoscaecorum.github.io/lofi-prototyp/neu/

Beide kommen aus dem Branch `pages`: der Inhalt von `feedback-version`, darin der Ordner `neu/` mit `main`
(einmalig: Settings → Pages → Branch `pages`, Ordner `/ (root)`). Nach Änderungen an `main` neu bauen und hochladen:
Doppelklick auf `geraete/Pages-aktualisieren.command`.
Online läuft nur der Demo-Modus; Live-Daten, echtes Handy und echte Uhr brauchen die Bridge auf dem Mac.

## Bedienung

- **Haltestelle wählen:** Solange die Simulation gestoppt ist, bei „Starthaltestelle“ eintippen (mit Vorschlägen, Enter übernimmt) oder auf der Karte anklicken.
- **Linien filtern:** Die Linienschilder neben „Netzplan München“ antippen: erst nur diese Linie, weitere dazu oder weg; „Alle Linien“ zeigt wieder alles. Der Plan zoomt auf die gewählten Linien. Andere Linien und ihre Haltestellen verschwinden ganz; Start, Ziel und Umstiege gehen dann nur über die gezeigten Linien (Start außerhalb → Person rückt an die nächste Haltestelle der Linie, Ziel außerhalb → Fehler „liegt nicht auf den gezeigten Linien“).
- **Zoomen und verschieben:** Knöpfe + / − / „Ganzer Plan“ oben rechts im Plan, Mausrad oder Trackpad; mit gedrückter Maus ziehen. „Mitfahren“ hält die Person in der Mitte des Ausschnitts.
- **Ziel eingeben:** rechte Uhr-Taste gedrückt halten und das Ziel sagen (z. B. „Obersendling“ oder „Ich will zum Marienplatz“). Alternativ ins Feld „Zielhaltestelle“ über der Karte tippen.
- **Start / Pause / Abbrechen:** oben rechts. „Abbrechen“ bricht alles ab: Fahrt, Ziel, Notruf, Zuhören, Ansage und Vibration; die Person steht wieder an der Starthaltestelle und man kann die Haltestelle wechseln.
- **Linke Uhr-Taste – Info** (an der echten Uhr die obere)**:** Abfahrt, Gleis und Gleisseite an der Haltestelle, nächste Haltestelle während der Fahrt. Die Info-Taste vibriert nicht.
- **Rechte Uhr-Taste – Spracheingabe** (an der echten Uhr die untere)**:** gedrückt halten, Ziel sagen, loslassen (wie ein Walkie-Talkie). Solange die Taste gedrückt ist, zeigt das Display das Mikrofon. Nur kurz angetippt → „Zum Sprechen Taste gedrückt halten.“ Per Tastatur: Enter startet, nochmal Enter beendet. Funktioniert in Chrome, Edge und Safari (Mikrofon erlauben). Ohne Spracherkennung springt der Cursor ins Textfeld, dann tippt man ein, was die Person sagt.
- **Notfall:** beide Tasten zusammen gedrückt halten (ca. 1 s). Mit der Maus: Shift gedrückt halten und eine Taste halten. Im Simulator auch: Knopf „Notfall halten“ über der Uhr gedrückt halten (der rote Ring um die Uhr füllt sich). Jeder Tastendruck bricht einen laufenden Notruf ab.
- **Ton und Stimme, Protokoll:** derzeit ausgeblendet. Die Uhr spricht immer (Thorsten, sonst Systemstimme); das Protokoll läuft im Hintergrund weiter (`S.log` in der Browser-Konsole).
- **Display:** runder Screen, 1:1 nach den Figma-Frames „Ready for dev“ (Datei UI-Watch): Idle, Einsteigen und Umsteigen in der Farbe der Linie (MVG-Farben U1–U8, U7 und U8 zweifarbig), Umsteigen bzw. Aussteigen in der Bahn mit Zahl der Stationen, Aussteigen, Ohr bei einer Antwort der Uhr, Mikrofon bei der Spracheingabe, SOS beim Notfall (SOS und Glocke etwas kleiner als in Figma). Grafiken liegen in `assets/watch/`.
- **Vibration:** wenn die richtige Bahn einfährt (einsteigen) und eine Station vor dem Umstieg bzw. dem Ziel (aussteigen), dazu Bestätigung, Fehler und einmal „Ansage kommt“ vor der Umstiegs-Info. Nur 5 Muster, siehe unten.
- **Umsteigen:** Liegt das Ziel auf einer anderen Linie, plant die Uhr den Umstieg (höchstens zwei Umstiege). Nach dem Aussteigen sagt die Uhr Anschluss, Richtung, Gleis und Besonderheiten der Haltestelle (z. B. „Rolltreppe nach oben“), auch auf Info. Fährt die Anschlussbahn ein, während diese Umstiegsansage noch läuft, gilt sie als verpasst (die Person ist noch auf dem Weg): keine Einsteige-Ansage, erst die nächste Bahn wird angesagt.
- **Richtung:** wird immer über die Endhaltestelle angesagt („U3 Richtung Fürstenried West, Gleis 2“) – beim Speichern des Ziels, auf Info, wenn die richtige Bahn einfährt und beim Umsteigen.
- **Besondere Infos an Haltestellen:** `STATION_INFO` oben in `app.js` (Beispieldaten, vor Ort prüfen): der Weg zum Anschluss (z. B. „Rolltreppe nach unten“) und auf welcher Seite das Gleis liegt. Annahme: Die Person läuft immer rechts. Die Uhr sagt deshalb „Dein Gleis ist rechts, du bist richtig“ oder „Dein Gleis ist links, wechsle auf die linke Seite“. Das kommt beim Umsteigen und schon beim Einsteigen (bei „Ziel gespeichert“ und auf Info); für Haltestellen ohne eigenen Eintrag gilt als Beispiel: Richtung zur zweiten Endhaltestelle rechts, Gegenrichtung links.
- **Fehler auslösen:** In der Präsentationsversion ausgeblendet (in `index.html` bei `errBtn` das Attribut `hidden` entfernen). Der Knopf zeigt an, welcher Fehler gerade möglich ist:
  „falsche Bahn“ (fremde Bahn hält am Bahnsteig), „Ausstieg verpassen“ (Bahn hält an der Umsteige-/Zielhaltestelle, ca. 6 s bei 1×)
  und „zu früh aussteigen“ (Bahn hält an einer anderen Haltestelle). Die Uhr warnt und leitet die Person danach zum Ziel.

## Smartphone-Modus und NFC-Info

Oben rechts in der Uhr-Karte zwischen **Smartwatch** und **Smartphone** umschalten (vorerst entweder oder; die Wahl
bleibt im Browser gespeichert). Der Ablauf, die Ansagen und die Vibrationen sind gleich, nur die Bedienung ist anders:

- **Screens:** nach Figma „UI Handy“ (402 × 874). Startbildschirm mit Glocke (Notfall), großem Info- und Sprechen-Knopf;
  während der Fahrt oben Info, unten Sprechen, dazwischen Linie bzw. Stationszahl in der Linienfarbe; Ohr (ohne Knöpfe) bei einer
  Antwort; beim Sprechen am Start nur der Mikrofon-Knopf, während der Fahrt bleibt der Screen und nur der Knopf wird ausgefüllt
  (ohne weißen Ring). Info bleibt ausgefüllt, solange die Antwort gesprochen wird.
- **Bedienung:** Info antippen, Sprechen gedrückt halten, Glocke 1,2 s halten = Notfall (roter Ring ums Handy),
  im Notfall-Screen irgendwo antippen = abbrechen.
- **NFC-Info:** An jeder Haltestelle hängt ein NFC-Tag. Knopf „Handy an den NFC-Tag halten“ unter dem Handy: kurze
  Bestätigungs-Vibration, der NFC-Screen zeigt die Linien der Haltestelle (höchstens 4 Kacheln, immer mittig; bei mehr fallen U7/U8 weg), die Ansage nennt jede Linie mit Richtung und
  Gleis (und der Abfahrt, sobald Bahnen fahren). Idee: funktioniert auch ohne Internet und GPS im Untergrund. In der
  Bahn gibt es keinen Tag („Kein NFC-Tag in der Nähe“).
- **Echte Uhr:** Im Smartphone-Modus schickt der Simulator nichts an die Uhr; beim Zurückschalten bekommt sie den
  aktuellen Stand wieder.
- Grafiken: `assets/phone/` (Info, Mikrofon, Glocke, Ohr), die übrigen Symbole aus `assets/watch/`.
- Die Screens selbst stehen in `handy-screens.js` / `handy-screens.css` und werden vom Simulator und von `handy.html` genutzt.

## Test mit echtem Handy (iPhone)

Die Handy-Screens laufen auf dem iPhone, Karte und Steuerung bleiben auf dem Mac.

1. Auf dem Mac `geraete/Handy-Link-starten.command` doppelklicken. Es startet bei Bedarf den Simulator, lädt einmalig
   `cloudflared` (Cloudflare-Tunnel, kostenlos, ohne Anmeldung) und kopiert einen Link wie
   `https://….trycloudflare.com/handy` in die Zwischenablage. Mac und iPhone brauchen Internet.
2. Link auf dem iPhone in **Safari** öffnen, „Starten“ antippen und
   das Mikrofon erlauben (bei jedem neuen Link wieder).
   Zum Sprechen den grünen Knopf halten, kurz warten (Tick = Mikrofon hört zu), sprechen, loslassen.
3. Der Simulator schaltet von selbst auf „Smartphone“. Das iPhone zeigt den Screen, spricht die Ansagen und hört beim
   Halten von „Sprechen“ zu; Info, Glocke (halten) und Notruf-Abbruch gehen an den Mac. NFC löst die Versuchsleitung
   am Mac aus („Handy an den NFC-Tag halten“), oder ein NFC-Aufkleber mit dem Link `…/handy?nfc=1`.
4. Fenster offen lassen. Jeder Start gibt einen neuen Link.
   Schaltet Cloudflare den Link nicht gleich frei („Server nicht gefunden“), holt das Skript von selbst einen Ersatz-Link
   von Pinggy (gilt 60 Minuten, zuerst kommt eine englische Hinweisseite zum Wegtippen).
5. Versteht das Handy etwas falsch: Im Protokoll des Simulators steht, was es verstanden hat und wann das Mikrofon
   bereit war. Sind mehrere Simulator-Fenster offen, steuert nur das zuletzt angeklickte das Handy.

**Spracherkennung:** Das Handy nimmt nur auf, der Mac macht daraus Text (`geraete/hoeren.js`, Whisper, lokal, 1–2 s; die
Aufnahme wird danach gelöscht). Grund: Seit iOS 27 bleibt die Spracherkennung von Safari nach dem ersten Stoppen taub
([WebKit-Fehler 321436](https://bugs.webkit.org/show_bug.cgi?id=321436)). Einmalig einrichten, Mac mit Apple-Chip:

```bash
brew install uv ffmpeg && uv tool install mlx-whisper
```

```bash
say -o /tmp/test.aiff "Hallo" && ~/.local/bin/mlx_whisper /tmp/test.aiff --model mlx-community/whisper-large-v3-turbo --language de --output-dir /tmp
```

Der zweite Befehl lädt das Modell (ca. 1,6 GB). Danach meldet die Bridge „Spracherkennung fürs Handy läuft auf diesem Mac“.
Ohne Whisper erkennt das Handy selbst; auf iPhones mit iOS 27 geht das oft nicht (Safari ganz schließen hilft kurz).

Vibration: Safari auf dem iPhone kann nicht richtig vibrieren. Die Seite gibt ab iOS 18 kurze Haptik-Ticks
(Schalter-Trick), Android-Handys vibrieren normal. Für echte Muster am iPhone braucht es eine eigene App (Xcode).

## Live-Daten (MVG)

Rechts neben „Tempo“ steht der Schalter **Daten: Demo / Live (MVG)**. Live funktioniert nur, wenn der Simulator über die Bridge läuft (`geraete/Simulator-starten.command`) und der Mac Internet hat.

- **Demo:** wie bisher – simulierte Züge, feste Fahrzeiten, Start/Pause/Tempo. Läuft ohne Internet.
- **Live:** echte Abfahrten der MVG. Ziel eingeben, dann erscheint **„Echte Fahrt (MVG)“** mit den nächsten Verbindungen (die erste ist gewählt). Die Uhr sagt echte Linie, Richtung, Gleis und Abfahrtszeit an. Statt Start gibt es den Knopf **„Nächster Schritt“**: Wer den Simulator bedient, löst damit Einfahrt, Abfahrt und Ankunft an jeder Haltestelle selbst aus. Vibration und Ansagen kommen wie in der Demo.
- **Geschätzte Züge:** Im Live-Modus zeigt der Plan Kreise mit gestricheltem Rand. Das sind die echten U-Bahnen, ihre Lage ist aber nur aus den Abfahrtszeiten geschätzt (`geraete/positionen.js`), keine Ortung.
- **Ohne Internet:** Antwortet die MVG nicht, springt der Schalter zurück auf Demo. Fällt sie während der Fahrt aus, bleiben die letzten Daten stehen; die Uhrzeit dazu steht unter dem Plan.
- **Quelle:** Daten: MVG, inoffizielle Schnittstelle, nur für Studienzwecke. Die Bridge fragt die MVG höchstens alle 30 Sekunden je Haltestelle (Zwischenspeicher in `geraete/mvg.js`).
- **Im Terminal testen:** `node geraete/mvg.js Marienplatz` (Abfahrten), `node geraete/positionen.js` (geschätzte Züge).
- **Netz neu erzeugen** (wenn sich Linien ändern): `node geraete/netz-erzeugen.js` schreibt `netz.js` neu und prüft die Reihenfolge gegen echte Fahrten.

## KI-Assistent (lokal, Ollama)

Mit der Spracheingabe kann man mehr sagen als nur eine Haltestelle. Ablauf:

- **Nur eine Haltestelle** („Olympiazentrum“, „Hauptbahnhof bitte“): wie bisher sofort als Ziel, ohne KI.
- **Häufige Fragen** beantwortet der Simulator selbst, genau und ohne KI: „Muss ich umsteigen?“, „Wie viele Stationen noch?“, „Wo bin ich?“, „Wann komme ich an?“, „In wie vielen Minuten bin ich da?“, „Wie viel Uhr ist es?“. Die Ankunft ist ungefähr (Fahrzeiten aus dem Netzplan, beim Umstieg im Schnitt ein halber Takt; live die Ankunft der gewählten Fahrt).
- **Bekannte Orte** werden fest zugeordnet: Allianz Arena → Fröttmaning, Olympiapark → Olympiazentrum, Englischer Garten → Universität, Zoo → Thalkirchen, Deutsches Museum → Fraunhoferstraße, Wiesn → Theresienwiese usw. (Liste `ORTE` in `app.js`).
- **Schlüsselwörter** (auch online, ohne KI): Notfall („gestürzt“, „Hilfe“, „mir geht es nicht gut“, „schwindelig“ …), Abbrechen („abbrechen“, „stopp“, „beenden“ …), Info („wann kommt“, „Gleis“, „nächste Bahn“ …). Liste `KEYWORDS` in `app.js`.
  - Abbrechen an der Haltestelle löscht das Ziel. In der Bahn sagt die Uhr: „Steig an der nächsten Haltestelle aus“ und führt dorthin.
- **Unsicher gehörte Haltestelle** (z. B. „Fröhlich Manning“): Die Uhr fragt „Meinst du Fröttmaning? Sag Ja oder Nein.“
  Kurzformen gehen auch: OEZ (auch „ÖZ“, „O E Z“), Hbf, Forschungszentrum Garching (Liste `ALIAS` in `app.js`).
- **Alles andere** geht an eine lokale KI (Ollama, Modell `qwen3.5:4b`, ca. 2–4 s). Sie erkennt nur die Absicht:
  - Ziel: nur, wenn die Haltestelle wirklich genannt wurde.
  - Info: wie die Info-Taste.
  - Abbrechen: Ziel löschen, die Person bleibt, wo sie ist.
  - Notfall: „Ich bin gestürzt“, „Mir geht es nicht gut“. Die Uhr erklärt, wie man den Notruf auslöst (beide Tasten halten bzw. Glocke halten); die KI löst ihn nie selbst aus.
  - Sonstige Fragen: „Das weiß ich leider nicht.“ Freie Antworten der KI werden nicht vorgelesen, weil das kleine Modell Fakten erfindet (getestet: „Die U-Bahn ist rollstuhlgerecht“). Nur Rückfragen („Wohin möchtest du?“) kommen von der KI.
  Zeiten, Gleise und Wege kommen immer aus dem Simulator, die KI erfindet nichts. Solange sie nachdenkt, zeigt die Uhr das Ohr.
- **Ohne Ollama** (oder online auf GitHub Pages): Haltestellen, Orte, Schlüsselwörter und häufige Fragen gehen trotzdem; andere Fragen → „Das weiß ich leider nicht.“

### KI-Assistent selbst ausprobieren (Mac, ca. 10 Minuten)

Online (GitHub Pages) gibt es nur die Schlüsselwörter. Mit KI läuft es auf dem eigenen Mac:

1. Projekt laden: auf GitHub „Code → Download ZIP“ und entpacken (oder `git clone https://github.com/CustosCaecorum/lofi-prototyp.git`).
2. [Node.js](https://nodejs.org) (LTS) installieren, falls noch nicht da.
3. [Ollama](https://ollama.com/download) installieren und öffnen (läuft dann im Hintergrund, oben in der Menüleiste).
4. Modell einmalig laden (ca. 3,5 GB): im Terminal `ollama pull qwen3.5:4b`. Mindestens 8 GB Arbeitsspeicher, besser 16 GB.
5. `Begleiter-Simulator.app` (oder `geraete/Simulator-starten.command`) doppelklicken. Im Simulator steht dann unter dem
   Plan „KI-Assistent: aktiv“. Der Browser öffnet http://localhost:3000 (Chrome für die Spracheingabe).
6. Mikrofon-Taste halten und frei sprechen, oder Sätze ins Zielfeld tippen.

Mit Claude Code: Projektordner öffnen und sagen „Richte mir den KI-Assistenten ein“ – die Schritte stehen auch in `CLAUDE.md`.
Test im Terminal: `node geraete/assistent.js "Ich will zur Allianz Arena"`. Anderes Modell: `OLLAMA_MODEL=… node bridge.js`.
Auch Text im Zielfeld geht diesen Weg (gut zum Testen).

## Barrierefreiheit (Präsentationsversion)

Ziel ist WCAG 2.2 Stufe AA (Grundlage für EN 301 549 / BITV). Umgesetzt:

- **Sehen:** Text mindestens 4,5:1 (gemessen 5,8:1 oder besser; Ausnahme: große weiße „U3“ auf Orange mit 3,1:1, für große Schrift zulässig), Grundschrift 18 px, Schrift Atkinson Hyperlegible. Farben folgen der Systemeinstellung (hell/dunkel); die Auswahl für Farben und Schriftgröße ist derzeit ausgeblendet (Code noch in `app.js`). Zoom und schmale Fenster ohne Querscrollen (außer der Karte).
- **Nicht nur Farbe:** Linien haben Namen, Züge eine Ziffer, Zustände immer auch Text.
- **Zwei Sinne:** Jede Ansage steht als Text da. Jede Vibration wird als Text und Balkenmuster gezeigt.
- **Tastatur:** alles bedienbar, sichtbarer Fokus, Sprunglink. Starthaltestelle als Liste statt nur auf der Karte, Notfall auch als Knopf.
- **Screenreader:** Überschriften, Bereiche, Statusmeldungen.
- **Bewegung:** Vibration blitzt nicht, „Bewegung reduzieren“ wird beachtet. Tempo 0,5× und Pause geben mehr Zeit.
- **Fehler:** Meldung am Eingabefeld mit Vorschlag.

Offen: Test mit echten Screenreadern (VoiceOver, NVDA) und mit blinden und sehbehinderten Personen. Die Wear-OS-App wurde dabei nicht verändert.

## Sprachausgabe

Gesprochen wird auf Abruf (Antworten auf die Tasten, auf die Zieleingabe und beim Notfall) und automatisch eine Station
vor dem Umsteigen bzw. Aussteigen („Nächster Halt: Sendlinger Tor. Dort umsteigen in die U2 Richtung Messestadt Ost.“ /
„Nächster Halt: Obersendling. Dort aussteigen.“). Die Ansagen sind bewusst kurz.

- Beim Start ist die Sprache **an**; Knopf „Ton“ unter der Uhr schaltet sie aus.
- Stimme: **Thorsten** (Piper-Modell `de_DE-thorsten-medium`, Aufnahmen CC0). Jeder Satz wird live im Browser erzeugt, ohne Internet; Modell und WebAssembly-Dateien liegen in `assets/tts/` (ca. 100 MB, lädt beim Start in etwa 1 s). Bis das Modell geladen ist, spricht die Systemstimme.
- Im Auswahlfeld daneben sind auch die deutschen Systemstimmen wählbar (Premium/Enhanced/Natural vor Google vor Standard).
- Abkürzungen werden ausgeschrieben („St.-Martins-Platz“ → „Sankt-Martins-Platz“). Während die Uhr zuhört, spricht sie nicht.
- Echte Uhr verbunden → die Uhr spricht.
- Keine Uhr (oder die Uhr hat keine deutsche Stimme) → der Mac spricht.
- Thorsten auf der Uhr: siehe `geraete/ANLEITUNG.md` (eigene Sprachausgabe-App für die Uhr, wird mitinstalliert).

Sprache, Tempo und Tonhöhe: `SPEECH` in `app.js`.

## Vibrationsmuster

Die gezeichnete Uhr wackelt im Rhythmus des Musters, und pro Impuls läuft ein Kreis von der Uhr nach außen. Ist eine echte Uhr verbunden, vibriert sie mit.
Muster = `[vibrieren, Pause, vibrieren, …]` in Millisekunden, einstellbar oben in `app.js` (`PATTERNS`).

| Muster | Wann | Art | Werte (ms) |
|---|---|---|---|
| Einsteigen / Aussteigen | richtige Bahn fährt ein; eine Station vor dem Umstieg und vor dem Ziel (ein gemeinsames Muster, kein eigenes Umsteigen-Muster) | 3× hintereinander, dann Ruhe | 200, 100, 200, 100, 200, Pause 900 |
| Notfall | beide Tasten bzw. Notfall-Knopf gehalten, bis eine Taste gedrückt wird | Schleife | 1000, 500 (wie ein Anruf) |
| Bestätigung | Ziel erfasst (1× kurz) | einmal | 150 |
| Fehler | Eingabe falsch, nicht verstanden, nur angetippt, falsche Bahn (2× kurz) | einmal | 100, 120, 100 |
| Ansage kommt | nur einmal nach dem Aussteigen am Umstieg, danach 0,7 s Pause und die Umstiegs-Info | einmal | 250 |

Keine Vibration bei der Info-Taste und beim Drücken der Spracheingabe (man drückt bewusst), keine Bestätigung nach dem
Einsteigen und am Ziel. Bei Pause stoppt die Vibration (außer Notfall). „Ansage kommt“ gibt es nur bei eingeschaltetem Ton.

**Ohr-Screen:** nur, solange das Display sonst nichts zeigt (Start, Fehler bei der Eingabe) und bei „Ziel gespeichert“.
Steht schon Linie, Farbe oder Zahl drauf (z. B. Info am Bahnsteig), bleibt der Screen.

## Mit echter Uhr (Wear OS)

Alles Nötige liegt im Ordner `geraete/`: fertige Uhr-App, Bridge und zwei Doppelklick-Skripte.
Schritt-für-Schritt-Anleitung: [geraete/ANLEITUNG.md](geraete/ANLEITUNG.md).

Kurz: einmal `geraete/Uhr-installieren.command`, danach bei jedem Test `geraete/Simulator-starten.command`
doppelklicken und auf der Uhr die App „Begleiter“ öffnen. Die Uhr findet den Mac im WLAN von selbst.

Tasten der echten Uhr: Die Uhr-App ist noch auf dem Stand mit drei Tasten und meldet nur „gedrückt“ oder „1,2 s gehalten“
(kein Loslassen, keine zwei Tasten gleichzeitig). Der Simulator ordnet das deshalb so zu:

| Uhr | kurz drücken | halten |
|---|---|---|
| obere Taste | Info | Info |
| untere Taste | Spracheingabe starten, nochmal drücken = beenden | Notfall |
| Display antippen | wie untere Taste kurz | wie untere Taste kurz |

Halten und Sprechen wie im Simulator sowie Notfall mit beiden Tasten brauchen ein Update der Uhr-App (`geraete/app/`).

## Dateien

- `index.html` – Aufbau der Seite
- `style.css` – Gestaltung
- `app.js` – Simulation und Logik (Zeiten und Takt oben in der Datei einstellbar)
- `netz.js` – U-Bahn-Netz U1–U8 (Haltestellen, Farben, Fahrzeiten), aus MVG-Daten erzeugt
- `geraete/` (hieß früher `uhr/`) – alles, was auf dem Mac läuft und Uhr und Handy verbindet: Bridge, Startdateien,
  Uhr-App, MVG-Daten und `geraete/assistent.js` (KI-Assistent über Ollama)

Im Demo-Modus sind die Fahrzeiten zwischen den Haltestellen echt (aus MVG-Fahrten, `netz.js`); Takt (5 Minuten, U7/U8 20 Minuten) und Gleise sind Beispieldaten. Tempo 1× ist Echtzeit, 20× (Voreinstellung) macht aus einer Minute Fahrt 3 Sekunden.
