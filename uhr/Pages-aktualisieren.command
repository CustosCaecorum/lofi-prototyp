#!/bin/zsh
# =====================================================================
#  Baut den Branch „pages“ für GitHub Pages neu und lädt ihn hoch:
#    /           → aktueller Stand von main
#    /feedback/  → Branch feedback-version (alte Feedback-Version)
#  Der Arbeitsordner wird dabei nicht verändert. Doppelklick genügt.
# =====================================================================
cd "${0:A:h}/.."
git fetch -q origin main feedback-version || { echo "GitHub nicht erreichbar."; read "?Enter drücken zum Schließen…"; exit 1; }
IDX="$(mktemp -t pages-index)"; rm -f "$IDX"
GIT_INDEX_FILE="$IDX" git read-tree origin/main
GIT_INDEX_FILE="$IDX" git read-tree --prefix=feedback/ origin/feedback-version
TREE="$(GIT_INDEX_FILE="$IDX" git write-tree)"; rm -f "$IDX"
PARENT="$(git rev-parse -q --verify refs/heads/pages)"
COMMIT="$(git commit-tree "$TREE" ${PARENT:+-p "$PARENT"} -m "Pages: main unter /, feedback-version unter /feedback/")"
git update-ref refs/heads/pages "$COMMIT"
if git push -q origin pages; then
  echo ""
  echo "Fertig. In 1–2 Minuten online:"
  echo "  Neu:  https://custoscaecorum.github.io/laurin-erste-demo/"
  echo "  Alt:  https://custoscaecorum.github.io/laurin-erste-demo/feedback/"
else
  echo "Hochladen fehlgeschlagen."
fi
read "?Enter drücken zum Schließen…"
