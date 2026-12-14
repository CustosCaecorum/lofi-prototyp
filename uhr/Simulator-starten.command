#!/bin/zsh
# =====================================================================
#  Startet die Uhr-Bridge und öffnet den Simulator im Browser.
#  Doppelklick genügt. Danach auf der Uhr die App "Begleiter" öffnen.
#  Zum Beenden: dieses Terminal-Fenster schließen.
# =====================================================================
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
# Node über nvm installiert? Dann laden.
if ! command -v node >/dev/null 2>&1 && [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  source "$HOME/.nvm/nvm.sh" >/dev/null 2>&1
fi

if ! command -v node >/dev/null 2>&1; then
  echo ""
  echo "Node.js fehlt auf diesem Mac."
  echo "Bitte von https://nodejs.org die LTS-Version installieren und dann nochmal doppelklicken."
  open "https://nodejs.org"
  read "?Enter drücken zum Schließen…"
  exit 1
fi

if [[ ! -d node_modules/ws ]]; then
  echo "Einmalige Einrichtung (lädt ein kleines Paket aus dem Internet)…"
  if ! npm install --silent --no-audit --no-fund; then
    echo "Einrichtung fehlgeschlagen. Ist der Mac mit dem Internet verbunden?"
    read "?Enter drücken zum Schließen…"
    exit 1
  fi
fi

# Browser kurz nach dem Start öffnen
( sleep 1.5; open "http://localhost:3000" ) &
node bridge.js
