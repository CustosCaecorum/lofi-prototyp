#!/bin/zsh
# =====================================================================
#  Installiert die App "Begleiter" auf der Fossil-Uhr (nur einmal nötig).
#  Doppelklick genügt. Vorher an der Uhr: Entwickleroptionen,
#  ADB-Debugging und Debugging über WLAN einschalten (siehe ANLEITUNG.md).
# =====================================================================
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

pause_and_exit() { echo ""; read "?Enter drücken zum Schließen…"; exit "${1:-0}"; }

echo ""
echo "=== Begleiter-Uhr: App auf die Uhr installieren ==="
echo ""

# 1) adb (Android-Werkzeug) finden oder einmalig von Google laden
if command -v adb >/dev/null 2>&1; then
  ADB="$(command -v adb)"
elif [[ -x tools/platform-tools/adb ]]; then
  ADB="$PWD/tools/platform-tools/adb"
else
  echo "1/4  Lade das Android-Werkzeug adb von Google (ca. 10 MB)…"
  mkdir -p tools
  if ! curl -fsSL -o tools/platform-tools.zip https://dl.google.com/android/repository/platform-tools-latest-darwin.zip; then
    echo "     Download fehlgeschlagen. Ist der Mac mit dem Internet verbunden?"
    pause_and_exit 1
  fi
  unzip -q -o tools/platform-tools.zip -d tools && rm tools/platform-tools.zip
  ADB="$PWD/tools/platform-tools/adb"
fi
echo "1/4  adb ist bereit."

# 2) Adresse der Uhr abfragen (wird für das nächste Mal gemerkt)
SAVED="$(cat .uhr-adresse 2>/dev/null)"
echo ""
echo "2/4  Adresse der Uhr eingeben."
echo "     Steht auf der Uhr unter Einstellungen › Entwickleroptionen › Debugging über WLAN,"
echo "     z. B. 192.168.1.50:5555"
if [[ -n "$SAVED" ]]; then
  read "ADDR?     Adresse [Enter = $SAVED]: "
  ADDR="${ADDR:-$SAVED}"
else
  read "ADDR?     Adresse: "
fi
ADDR="${ADDR// /}"
if [[ -z "$ADDR" ]]; then echo "     Keine Adresse eingegeben."; pause_and_exit 1; fi
[[ "$ADDR" != *:* ]] && ADDR="$ADDR:5555"
echo "$ADDR" > .uhr-adresse

# 3) Mit der Uhr verbinden (beim ersten Mal muss man auf der Uhr bestätigen)
echo ""
echo "3/4  Verbinde mit der Uhr ($ADDR)…"
echo "     Erscheint auf der Uhr \"Debugging zulassen?\": mit OK bestätigen (am besten \"Immer zulassen\")."
# macOS lässt den adb-Dienst manchmal nicht ins WLAN ("No route to host"), obwohl die Uhr erreichbar ist.
# Dann läuft die Verbindung über eine kleine Weiterleitung auf diesem Mac (uhr-weiterleitung.py).
if "$ADB" connect "$ADDR" 2>&1 | grep -q "No route to host" && nc -z -G 3 "${ADDR%%:*}" "${ADDR##*:}" 2>/dev/null; then
  echo "     macOS blockiert adb im WLAN – nehme den Umweg über localhost."
  pkill -f uhr-weiterleitung.py 2>/dev/null
  python3 uhr-weiterleitung.py "$ADDR" >/dev/null 2>&1 &
  RELAY_PID=$!
  trap 'kill $RELAY_PID 2>/dev/null' EXIT
  sleep 1
  WATCH_ADDR="$ADDR"; ADDR="127.0.0.1:15555"
fi
"$ADB" connect "$ADDR" >/dev/null 2>&1
STATE=""
for i in {1..30}; do
  STATE="$("$ADB" -s "$ADDR" get-state 2>/dev/null)"
  [[ "$STATE" == "device" ]] && break
  sleep 2
  "$ADB" connect "$ADDR" >/dev/null 2>&1
done
if [[ "$STATE" != "device" ]]; then
  echo ""
  echo "     Keine Verbindung zur Uhr. Bitte prüfen:"
  echo "     - Uhr und Mac im selben WLAN?"
  echo "     - \"Debugging über WLAN\" auf der Uhr noch an? (Adresse kann sich ändern)"
  echo "     - Auf der Uhr \"Debugging zulassen\" bestätigt?"
  echo "     Dann dieses Skript nochmal starten."
  pause_and_exit 1
fi
echo "     Verbunden."

# 4) App installieren und mit der Adresse dieses Macs starten
echo ""
echo "4/4  Installiere die App…"
# Frühere Versionen der App sind mit einem anderen Schlüssel signiert: erst entfernen, sonst lehnt die Uhr das Update ab
"$ADB" -s "$ADDR" uninstall de.woz.watch >/dev/null 2>&1
if ! "$ADB" -s "$ADDR" install -r begleiter-uhr.apk; then
  echo "     Installation fehlgeschlagen (siehe Meldung oben)."
  pause_and_exit 1
fi
# Thorsten-Stimme (sherpa-onnx) dazu installieren, falls die Datei da ist und die Uhr sie noch nicht hat
VOICE_APK=(tools/stimme/*thorsten*.apk(N))
if [[ -n "$VOICE_APK" ]] && ! "$ADB" -s "$ADDR" shell pm list packages 2>/dev/null | grep -q com.k2fsa.sherpa.onnx.tts.engine; then
  echo "     Installiere die Thorsten-Stimme (ca. 90 MB, dauert etwas)…"
  "$ADB" -s "$ADDR" install -r "${VOICE_APK[1]}" || echo "     Stimme nicht installiert – die Uhr spricht mit ihrer eigenen Stimme."
fi
WATCH_IP="${${WATCH_ADDR:-$ADDR}%%:*}"
IFACE="$(route -n get "$WATCH_IP" 2>/dev/null | awk '/interface:/ {print $2}')"
MAC_IP="$(ipconfig getifaddr "${IFACE:-en0}" 2>/dev/null || ipconfig getifaddr en0)"
"$ADB" -s "$ADDR" shell am start -n de.woz.watch/.MainActivity --es server "ws://$MAC_IP:3000/ws" >/dev/null 2>&1

echo ""
echo "Fertig! Die App \"Begleiter\" ist auf der Uhr und gestartet."
echo "Jetzt \"Simulator-starten.command\" doppelklicken."
pause_and_exit 0
