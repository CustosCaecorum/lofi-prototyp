# ÖPNV-Begleiter Simulator

Prototyp für Service Design II: Eine Fahrt mit der Münchner U2 und U3 (inklusive Umstieg) durchspielen und sehen, was die Smartwatch anzeigt und wann sie vibriert. Alles läuft über Text, es gibt keine Sprachein- oder -ausgabe.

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
- **Untere Uhr-Taste – Wo bin ich?:** aktuelle Haltestelle oder Position in der Bahn. Gedrückt halten = Notfall.
- **Vibration:** wenn die richtige Bahn einfährt (einsteigen), vor dem Umsteigebahnhof (umsteigen) und vor dem Ziel (aussteigen).
- **Umsteigen:** Liegt das Ziel auf der anderen Linie, plant die Uhr den Umstieg an Scheidplatz oder Sendlinger Tor.
- **Log:** alle Tastendrücke, Eingaben, Ausgaben der Uhr, Durchsagen und Vibrationen.

## Dateien

- `index.html` – Aufbau der Seite
- `style.css` – Gestaltung
- `app.js` – Simulation und Logik (Zeiten und Takt oben in der Datei einstellbar)

Takt, Fahrzeiten und Gleise sind Beispieldaten.
