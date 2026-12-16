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

# 2) cloudflared besorgen (einmalig, liegt dann in geraete/.cloudflared/)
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
PGPID=""; PGLOG="$(mktemp -t handy-ersatz)"
trap 'kill $PID $BRIDGE_PID $PGPID 2>/dev/null; rm -f "$LOG" "$PGLOG"' EXIT INT TERM
URL=""
for i in {1..45}; do
  URL="$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' "$LOG" | head -1)"
  [[ -n "$URL" ]] && break
  sleep 1
done

# Ist die Adresse schon eingetragen? Cloudflare braucht dafür manchmal viele Minuten (bekannter Fehler seit 15.12.2026:
# github.com/cloudflare/cloudflared/issues/1835). Direkt bei Cloudflare fragen: Fragt man zu früh den normalen DNS,
# merkt er sich „gibt es nicht“.
linkReady() {
  [[ -n "$URL" ]] || return 1
  local h="${URL#https://}"
  [[ -n "$(dig +short +time=2 +tries=1 @kevin.ns.cloudflare.com "$h" A 2>/dev/null | grep -E '^[0-9.]+$')" ]] && return 0
  curl -s -m 4 "https://dns.google/resolve?name=$h&type=A" | grep -q '"Answer"'
}
showLink() {   # $1 = Link, $2 = zusätzlicher Hinweis
  print -n "$1" | pbcopy
  echo ""
  echo "=============================================================="
  echo "  Handy-Link (in der Zwischenablage):"
  echo ""
  echo "      $1"
  echo ""
  [[ -n "$2" ]] && echo "$2\n"
  echo "  Auf dem iPhone direkt in Safari öffnen (nicht in WhatsApp oder Chrome, nicht"
  echo "  vom Home-Bildschirm: dort geht die Spracherkennung oft nicht)."
  echo "  „Starten“ antippen und das Mikrofon erlauben."
  echo "  Zum Sprechen den grünen Knopf halten, nach dem kurzen Tick sprechen."
  echo "  Simulator mit Karte auf dem Mac: http://localhost:$PORT"
  echo "  (schaltet auf „Smartphone“, sobald das iPhone verbunden ist)"
  echo "  Fenster offen lassen – schließen beendet den Link."
  echo "=============================================================="
  echo ""
}

echo "Warte, bis der Link freigeschaltet ist …"
READY=""
for i in {1..12}; do linkReady && { READY=1; break; }; [[ -z "$URL" ]] && break; sleep 2; done
if [[ -n "$READY" ]]; then
  showLink "$URL/handy"
  wait $PID
  exit
fi

# 4) Ersatz, solange Cloudflare hängt: Pinggy (kostenlos, ohne Anmeldung, über das SSH von macOS, ohne eigene Schlüssel)
echo "Cloudflare schaltet den Link gerade nicht frei. Hole einen Ersatz-Link …"
ssh -p 443 -F /dev/null -T -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile="$PWD/.cloudflared/known_hosts" \
  -o IdentityFile=/dev/null -o IdentitiesOnly=yes -o IdentityAgent=none -o NumberOfPasswordPrompts=0 \
  -o ServerAliveInterval=20 -o ExitOnForwardFailure=yes -R0:127.0.0.1:$PORT free.pinggy.io >"$PGLOG" 2>&1 </dev/null &
PGPID=$!
PURL=""
for i in {1..20}; do
  PURL="$(grep -oE 'https://[a-z0-9.-]+\.pinggy[a-z-]*\.[a-z]+' "$PGLOG" | grep -v dashboard | head -1)"
  [[ -n "$PURL" ]] && break
  sleep 1
done
if [[ -n "$PURL" ]]; then
  showLink "$PURL/handy" "  Ersatz-Link, gilt 60 Minuten. Auf dem iPhone kommt zuerst eine englische\n  Hinweisseite von Pinggy: dort auf den Knopf zum Weitergehen tippen."
elif [[ -z "$URL" ]]; then
  echo "Kein Link bekommen. Ist der Mac mit dem Internet verbunden?"; cat "$LOG" "$PGLOG"
  read "?Enter drücken zum Schließen…"; exit 1
else
  echo "Auch der Ersatz geht gerade nicht. Ich warte weiter auf Cloudflare (kann über 20 Minuten dauern) …"
fi
if [[ -n "$URL" ]]; then   # Cloudflare-Link nachreichen, sobald er geht
  while kill -0 $PID 2>/dev/null && ! linkReady; do sleep 10; done
  if kill -0 $PID 2>/dev/null; then
    echo "Der Cloudflare-Link geht jetzt auch (ohne Zeitgrenze):  $URL/handy"
    [[ -z "$PURL" ]] && showLink "$URL/handy"
  fi
fi
wait
