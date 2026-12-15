#!/bin/zsh
# =====================================================================
#  Handy-Link: macht den Simulator über einen Cloudflare-Tunnel per https erreichbar,
#  damit das iPhone die Handy-Screens zeigt (https braucht Safari fürs Mikrofon).
#  Kostenlos und ohne Anmeldung. Doppelklick genügt.
#  Der Link wird in die Zwischenablage kopiert (am iPhone einfügen oder per AirDrop/Nachricht schicken).
#  Zum Beenden: dieses Terminal-Fenster schließen. Bei jedem Start gibt es einen neuen Link.
# =====================================================================
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

# 1) Bridge (Simulator) läuft? Sonst in eigenem Fenster starten.
#    Nur die Bridge antwortet unter /api/… mit „Unbekannter Pfad“. Läuft auf Port 3000 etwas anderes
#    (z. B. „npx serve“), fehlt die Verbindung zum Handy (WebSocket) – dann abbrechen und Bescheid geben.
if curl -s -o /dev/null http://localhost:3000/ && ! curl -s http://localhost:3000/api/bridge-check | grep -q "Unbekannter Pfad"; then
  echo ""
  echo "Auf Port 3000 läuft schon etwas anderes als die Bridge (z. B. „npx serve“ oder „npm start“)."
  echo "Dann kann sich das Handy nicht verbinden. Bitte das andere Terminal-Fenster schließen"
  echo "und dieses Skript nochmal doppelklicken (es startet dann den Simulator richtig)."
  read "?Enter drücken zum Schließen…"; exit 1
fi
if ! curl -s -o /dev/null http://localhost:3000/; then
  echo "Simulator läuft noch nicht – ich starte ihn in einem eigenen Fenster …"
  open "Simulator-starten.command"
  for i in {1..40}; do sleep 1; curl -s -o /dev/null http://localhost:3000/ && break; done
  if ! curl -s -o /dev/null http://localhost:3000/; then
    echo "Der Simulator startet nicht. Erst „Simulator-starten“ doppelklicken, dann nochmal hier."
    read "?Enter drücken zum Schließen…"; exit 1
  fi
fi

# 2) cloudflared besorgen (einmalig, liegt dann in uhr/.cloudflared/)
CF="$(command -v cloudflared)"
if [[ -z "$CF" ]]; then
  CF="$PWD/.cloudflared/cloudflared"
  if [[ ! -x "$CF" ]]; then
    echo "Einmalige Einrichtung: lade cloudflared (Cloudflare-Tunnel) …"
    mkdir -p .cloudflared
    case "$(uname -m)" in arm64) ARCH=arm64 ;; *) ARCH=amd64 ;; esac
    if ! curl -fsSL -o .cloudflared/cf.tgz "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-darwin-$ARCH.tgz"; then
      echo "Download fehlgeschlagen. Ist der Mac mit dem Internet verbunden?"
      read "?Enter drücken zum Schließen…"; exit 1
    fi
    tar -xzf .cloudflared/cf.tgz -C .cloudflared && rm -f .cloudflared/cf.tgz
    chmod +x "$CF"
  fi
fi

# 3) Tunnel starten und Link abwarten
LOG="$(mktemp -t handy-link)"
"$CF" tunnel --no-autoupdate --url http://localhost:3000 >"$LOG" 2>&1 &
PID=$!
trap 'kill $PID 2>/dev/null; rm -f "$LOG"' EXIT INT TERM
URL=""
for i in {1..45}; do
  URL="$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' "$LOG" | head -1)"
  [[ -n "$URL" ]] && break
  sleep 1
done
if [[ -z "$URL" ]]; then
  echo "Kein Link bekommen. Ausgabe von cloudflared:"; cat "$LOG"
  read "?Enter drücken zum Schließen…"; exit 1
fi
LINK="$URL/handy"
print -n "$LINK" | pbcopy

echo ""
echo "=============================================================="
echo "  Handy-Link (in der Zwischenablage):"
echo ""
echo "      $LINK"
echo ""
echo "  Auf dem iPhone in Safari öffnen (Spracherkennung geht nur dort),"
echo "  „Starten“ antippen. Tipp: Teilen → „Zum Home-Bildschirm“."
echo "  Der Simulator auf dem Mac schaltet dann auf „Smartphone“."
echo "  Fenster offen lassen – schließen beendet den Link."
echo "=============================================================="
echo ""
wait $PID
