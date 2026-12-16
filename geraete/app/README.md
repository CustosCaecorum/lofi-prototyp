# Uhr-App „Begleiter“ (Quellcode)

`src/de/woz/watch/MainActivity.java` ist die komplette Uhr-App. Sie

- findet den Mac per UDP-Ruf (Port 47800) und verbindet sich mit der Bridge (`/ws?role=watch`),
- vibriert (`vibrate`, `stopVibration`) und spricht (`speak`, `stopSpeech`),
- **zeichnet den Bildschirm des Simulators** (`screen`: Symbol, Stationszahl, große/kleine Schrift, Hinweis),
- hält das Display an, solange die App offen ist.

Testen ohne Simulator (Uhr per adb verbunden):
`adb shell am start -n de.woz.watch/.MainActivity --es cmd '{"cmd":"screen","icon":"transfer","num":3}'`

Bilder der Anzeige: `screenshots/uebersicht.png`.

## Neu bauen

Am Mac im Terminal: `geraete/app/build.sh` → schreibt `geraete/begleiter-uhr.apk` neu.

- Nimmt die zuletzt eingecheckte APK als Grundlage (Manifest, Ressourcen, OkHttp, Bilder) und tauscht nur den eigenen Code aus.
- Braucht den Ordner `geraete/app/.werkzeuge/` (nicht im Repo): `jdk/` (Temurin 17), `build-tools/` (Android Build-Tools 34),
  `platform/android.jar` (Android 34), `libs/` (okhttp 4.12.0, okio-jvm 3.6.0, kotlin-stdlib 1.8.21 von Maven Central).
- Der Signierschlüssel `.werkzeuge/begleiter.p12` wird beim ersten Bau angelegt. Mit einem neuen Schlüssel muss die
  alte App vorher von der Uhr runter – das macht `Uhr-installieren.command` automatisch.

## Bildschirme und Tasten

Die Uhr zeigt die Figma-Frames des Simulators (`face`: idle, info, sprache, einsteigen, umsteigenHst, umsteigenFz, aussteigen, aussteigenFz, notfall). Die Grafiken liegen als PNG in `assets/watch/` (aus `../../assets/watch/*.svg`, siehe `render_assets.py`) und werden beim Bauen in die APK gepackt.

| Bedienelement | wie im Simulator | Meldung an den Simulator |
|---|---|---|
| obere Taste (STEM_1) | Info | `button: info` |
| untere Taste (STEM_2) | Spracheingabe: halten, sprechen, loslassen | `button: mic, action: down / up (ms)` |
| beide Tasten 1,2 s halten | Notfall | `button: sos, hold: true` |
| Display antippen | Spracheingabe an/aus | `button: mic` |

Die Krone drücken gehört dem System (Startbildschirm / Assistent) und ist nicht belegbar. Das Drehen der Krone kommt als `crown` an.
