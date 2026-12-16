#!/bin/zsh
# Hilfsskript für Begleiter-Simulator.app:  start | open | stop
cd "${0:A:h}"
PORT=3000; URL="http://localhost:$PORT"; LOG="$PWD/.bridge.log"; PIDFILE="$PWD/.bridge.pid"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
[[ -s "$HOME/.nvm/nvm.sh" ]] && ! command -v node >/dev/null && source "$HOME/.nvm/nvm.sh" >/dev/null 2>&1
running() { curl -s -m 1 "$URL/api/bridge-check" | grep -q "Unbekannter Pfad"; }
openWindow() {   # eigenes Fenster in Chrome/Edge/Brave, sonst Standardbrowser
  for app in "Google Chrome" "Microsoft Edge" "Brave Browser"; do
    if open -Ra "$app" 2>/dev/null; then open -na "$app" --args --app="$URL" --window-size=1400,900; return; fi
  done
  open "$URL"
}
case "$1" in
  start)
    if running; then openWindow; exit 0; fi   # läuft schon (z. B. über Simulator-starten.command)
    command -v node >/dev/null || { echo "Node.js fehlt. Bitte von nodejs.org die LTS-Version installieren."; exit 2; }
    if [[ ! -d node_modules/ws ]] && ! npm install --silent --no-audit --no-fund >"$LOG" 2>&1; then
      echo "Einrichtung fehlgeschlagen. Ist der Mac mit dem Internet verbunden?"; exit 1
    fi
    # KI-Assistent: Ollama öffnen, falls installiert (sonst laufen nur die Schlüsselwörter)
    if ! curl -s -m 1 localhost:11434/api/version >/dev/null && open -Ra Ollama 2>/dev/null; then open -ga Ollama; fi
    PORT=$PORT nohup node bridge.js </dev/null >"$LOG" 2>&1 &
    echo $! >"$PIDFILE"
    for i in {1..30}; do running && break; sleep 0.3; done
    running || { echo "Der Simulator startet nicht. Details in geraete/.bridge.log"; exit 1; }
    openWindow ;;
  open) running && openWindow ;;
  stop) [[ -f "$PIDFILE" ]] && kill "$(cat "$PIDFILE")" 2>/dev/null; rm -f "$PIDFILE" ;;
esac
