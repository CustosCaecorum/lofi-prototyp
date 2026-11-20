# ÖPNV-Begleiter Simulator

Prototyp für Service Design II: Eine Fahrt mit der Münchner U2 und U3 (inklusive Umstieg) durchspielen und sehen, was die Smartwatch anzeigt und wann sie vibriert. Die Eingabe läuft über Text (statt Spracheingabe), die Antworten der Uhr werden vorgelesen.

## Starten

Im Terminal in diesem Ordner:

```
npx serve
```

Dann im Browser die angezeigte Adresse öffnen (meist http://localhost:3000).
Alternativ: `npm start`.

## Bedienung

- **Haltestelle wählen:** Solange die Simulation gestoppt ist, auf der Karte eine Haltestelle anklicken.
- **Ziel eingeben:** Im Textfeld unter der Uhr (ersetzt die Spracheingabe).
- **Play / Pause / Abbrechen:** oben rechts. Nach „Abbrechen“ kann man die Haltestelle wieder wechseln.
- **Obere Uhr-Taste – Info:** Abfahrt und Gleis an der Haltestelle, nächste Haltestelle während der Fahrt.
- **Mittlere Uhr-Taste – Spracheingabe:** springt ins Eingabefeld (ersetzt im Simulator das Sprechen). Gedrückt halten = Sprache an/aus (bei „aus“ steht unter der Uhr „Sprache aus“, Antworten erscheinen weiter im Log mit „(stumm)“).
- **Untere Uhr-Taste – Notfall:** gedrückt halten = Notfall, kurz drücken bricht einen laufenden Notruf ab. Wo man gerade ist, sagt die Info-Taste.
- **Display:** runder Screen, 1:1 nach den Figma-Frames „Ready for dev“ (Datei UI-Watch): Idle, Einsteigen und Umsteigen in Linienfarbe (U2 rot, U3 orange), Umsteigen bzw. Aussteigen in der Bahn mit Zahl der Stationen, Aussteigen, Ohr bei einer Antwort der Uhr, SOS beim Notfall. Grafiken liegen in `assets/watch/`.
- **Vibration:** wenn die richtige Bahn einfährt (einsteigen), vor dem Umsteigebahnhof (umsteigen) und vor dem Ziel (aussteigen). Jede Situation hat ein eigenes Muster, siehe unten.
- **Umsteigen:** Liegt das Ziel auf der anderen Linie, plant die Uhr den Umstieg an Scheidplatz oder Sendlinger Tor.
- **Fehler auslösen (Wizard):** Neben „Abbrechen“ erscheint ein roter Knopf, sobald ein Fehler möglich ist:
  „falsche Bahn“ (fremde Bahn hält am Bahnsteig), „Ausstieg verpassen“ (Bahn hält an der Umsteige-/Zielhaltestelle, ca. 6 s bei 1×)
  und „zu früh aussteigen“ (Bahn hält an einer anderen Haltestelle). Die Uhr warnt und leitet die Person danach zum Ziel.
- **Log:** alle Tastendrücke, Eingaben, Ausgaben der Uhr, Durchsagen und Vibrationen.

## Sprachausgabe

Gesprochen wird auf Abruf (Antworten auf die Tasten, auf die Zieleingabe und beim Notfall) und automatisch eine Station
vor dem Umsteigen bzw. Aussteigen („Nächster Halt: Sendlinger Tor. Dort umsteigen in die U2 Richtung Messestadt Ost.“ /
„Nächster Halt: Obersendling. Dort aussteigen.“). Die Ansagen sind bewusst kurz.

- Beim Start ist die Sprache **aus**; Spracheingabe-Taste gedrückt halten schaltet sie ein.
- Echte Uhr verbunden → die Uhr spricht.
- Keine Uhr (oder die Uhr hat keine deutsche Stimme) → der Mac spricht.

Stimme, Tempo und Tonhöhe: `SPEECH` in `app.js`.

## Vibrationsmuster

Die gezeichnete Uhr wackelt im Rhythmus des Musters. Ist eine echte Uhr verbunden, vibriert sie mit.
Muster = `[vibrieren, Pause, vibrieren, …]` in Millisekunden, einstellbar oben in `app.js` (`PATTERNS`).

| Muster | Wann | Art | Werte (ms) |
|---|---|---|---|
| Einsteigen | richtige Bahn fährt ein | Schleife | 200, 100, 200, 100, 200, 900 |
| Aussteigen | vor/an der Zielhaltestelle | Schleife | wie Einsteigen |
| Umsteigen | vor/an der Umsteigehaltestelle | Schleife | 500, 200, 500, 900 |
| Notfall | untere Taste gehalten, bis eine Taste gedrückt wird | Schleife | 1000, 500 (wie ein Anruf) |
| Bestätigung | richtig eingestiegen, Ziel erreicht | einmal | 120, 80, 120 |
| Warnung | Haltestelle nicht gefunden, Ziel in Gegenrichtung | einmal | 80, 60, 80, 60, 80, 60, 80, 60, 80 |
| Quittung | Tastendruck, Ziel gespeichert | einmal | 40 |

Bei Pause stoppt die Vibration (außer Notfall).

## Mit echter Uhr (Wear OS)

Alles Nötige liegt im Ordner `uhr/`: fertige Uhr-App, Bridge und zwei Doppelklick-Skripte.
Schritt-für-Schritt-Anleitung: [uhr/ANLEITUNG.md](uhr/ANLEITUNG.md).

Kurz: einmal `uhr/Uhr-installieren.command`, danach bei jedem Test `uhr/Simulator-starten.command`
doppelklicken und auf der Uhr die App „WoZ Watch“ öffnen. Die Uhr findet den Mac im WLAN von selbst.

## Dateien

- `index.html` – Aufbau der Seite
- `style.css` – Gestaltung
- `app.js` – Simulation und Logik (Zeiten und Takt oben in der Datei einstellbar)
- `uhr/` – alles für die echte Uhr (siehe oben)

Takt, Fahrzeiten und Gleise sind Beispieldaten.
