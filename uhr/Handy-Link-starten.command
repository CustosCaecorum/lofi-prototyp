#!/bin/zsh
# =====================================================================
#  Handy-Link: startet eine eigene Bridge (Port 3030) und macht sie über einen Cloudflare-Tunnel per https erreichbar,
#  damit das iPhone die Handy-Screens zeigt (https braucht Safari fürs Mikrofon).
#  Kostenlos und ohne Anmeldung. Doppelklick genügt.
#  Der Link wird in die Zwischenablage kopiert (am iPhone einfügen oder per AirDrop/Nachricht schicken).
#  Zum Beenden: dieses Terminal-Fenster schließen. Bei jedem Start gibt es einen neuen Link.
# =====================================================================
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

# 1) Eigene Bridge für den Handy-Test auf Port 3030 starten (unabhängig davon, was auf 3000 läuft).
#    Der Simulator dazu öffnet sich unter http://localhost:3030.
PORT=3030
if ! command -v node >/dev/null 2>&1 && [[ -s "$HOME/.nvm/nvm.sh" ]]; then source "$HOME/.nvm/nvm.sh" >/dev/null 2>&1; fi
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js fehlt auf diesem Mac. Bitte von https://nodejs.org die LTS-Version installieren."
  open "https://nodejs.org"; read "?Enter drücken zum Schließen…"; exit 1
fi
if [[ ! -d node_modules/ws ]]; then
  echo "Einmalige Einrichtung (lädt ein kleines Paket aus dem Internet)…"
  npm install --silent --no-audit --no-fund || { echo "Einrichtung fehlgeschlagen."; read "?Enter drücken zum Schließen…"; exit 1; }
fi
BRIDGE_PID=""
if curl -s "http://localhost:$PORT/api/bridge-check" | grep -q "Unbekannter Pfad"; then
  echo "Bridge läuft schon auf Port $PORT."
else
  BLOG="$(mktemp -t handy-bridge)"
  PORT=$PORT node bridge.js >"$BLOG" 2>&1 &
  BRIDGE_PID=$!
  for i in {1..20}; do sleep 0.5; curl -s "http://localhost:$PORT/api/bridge-check" | grep -q "Unbekannter Pfad" && break; done
  if ! curl -s "http://localhost:$PORT/api/bridge-check" | grep -q "Unbekannter Pfad"; then
    echo "Die Bridge startet nicht:"; cat "$BLOG"; read "?Enter drücken zum Schließen…"; exit 1
  fi
fi
open "http://localhost:$PORT"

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
"$CF" tunnel --no-autoupdate --url "http://localhost:$PORT" >"$LOG" 2>&1 &
PID=$!
trap 'kill $PID $BRIDGE_PID 2>/dev/null; rm -f "$LOG"' EXIT INT TERM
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
echo "  Simulator mit Karte auf dem Mac: http://localhost:$PORT"
echo "  (schaltet auf „Smartphone“, sobald das iPhone verbunden ist)"
echo "  Fenster offen lassen – schließen beendet den Link."
echo "=============================================================="
echo ""
wait $PID
