# Uhr-App „WoZ Watch" (Quellcode)

`src/de/woz/watch/MainActivity.java` ist die komplette Uhr-App. Sie

- findet den Mac per UDP-Ruf (Port 47800) und verbindet sich mit der Bridge (`/ws?role=watch`),
- vibriert (`vibrate`, `stopVibration`) und spricht (`speak`, `stopSpeech`),
- **zeichnet den Bildschirm des Simulators** (`screen`: Symbol, Stationszahl, große/kleine Schrift, Hinweis),
- hält das Display an, solange die App offen ist.

Testen ohne Simulator (Uhr per adb verbunden):
`adb shell am start -n de.woz.watch/.MainActivity --es cmd '{"cmd":"screen","icon":"transfer","num":3}'`

Bilder der Anzeige: `screenshots/uebersicht.png`.

`build.sh` und `build_apk.py` bauen die APK neu (nutzt Manifest, Ressourcen und OkHttp der vorherigen APK; braucht
Java, die Android-Build-Tools 30.0.3 mit `d8.jar`/`apksigner.jar`, `android.jar` und den Eclipse-Compiler `ecj`).
Pfade und Schlüssel sind auf die Arbeitsumgebung zugeschnitten, in der die APK gebaut wurde.

## Bildschirme und Tasten (Stand: drei Tasten)

Die Uhr zeigt die Figma-Frames des Simulators (`face`: idle, info, einsteigen, umsteigenHst, umsteigenFz, aussteigen, aussteigenFz, notfall). Die Grafiken liegen in `assets/watch/` (mit `render_assets.py` aus den SVGs erzeugt) und werden beim Bauen (`build.sh`) in die APK gepackt.

| Bedienelement | Taste im Simulator | Druck | Halten (1,2 s) |
|---|---|---|---|
| oberer Knopf (STEM_1) | Info | Info | – |
| unterer Knopf (STEM_2) | Notfall | Notfall | Notruf starten |
| Display antippen | Spracheingabe | Spracheingabe | Sprache an/aus |

Die Krone drücken gehört dem System (Startbildschirm / Assistent) und ist nicht belegbar. Das Drehen der Krone kommt als `crown` an.
