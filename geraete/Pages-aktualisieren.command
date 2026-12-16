#!/bin/zsh
# =====================================================================
#  Baut den Branch „pages“ für GitHub Pages neu und lädt ihn hoch:
#    /       → Branch feedback-version (alte Feedback-Version)
#    /neu/   → aktueller Stand von main
#  Der Arbeitsordner wird dabei nicht verändert. Doppelklick genügt.
# =====================================================================
cd "${0:A:h}/.."
git fetch -q origin main feedback-version || { echo "GitHub nicht erreichbar."; read "?Enter drücken zum Schließen…"; exit 1; }
IDX="$(mktemp -t pages-index)"; rm -f "$IDX"
GIT_INDEX_FILE="$IDX" git read-tree origin/feedback-version
GIT_INDEX_FILE="$IDX" git read-tree --prefix=neu/ origin/main
TREE="$(GIT_INDEX_FILE="$IDX" git write-tree)"; rm -f "$IDX"
# Vorheriger Stand: der von GitHub (falls es lokal keinen Branch „pages“ gibt oder er veraltet ist)
git fetch -q origin pages 2>/dev/null
PARENT="$(git rev-parse -q --verify refs/remotes/origin/pages)"
PARENT_ARGS=(); [[ -n "$PARENT" ]] && PARENT_ARGS=(-p "$PARENT")   # zsh: als zwei Wörter übergeben
COMMIT="$(git commit-tree "$TREE" "${PARENT_ARGS[@]}" -m "Pages: feedback-version unter /, main unter /neu/")"
if [[ -z "$COMMIT" ]] || ! git update-ref refs/heads/pages "$COMMIT"; then
  echo "Bauen fehlgeschlagen."; read "?Enter drücken zum Schließen…"; exit 1
fi
if git push -q origin pages; then
  echo ""
  echo "Fertig. In 1–2 Minuten online:"
  echo "  Alt:  https://custoscaecorum.github.io/lofi-prototyp/"
  echo "  Neu:  https://custoscaecorum.github.io/lofi-prototyp/neu/"
else
  echo "Hochladen fehlgeschlagen."
fi
read "?Enter drücken zum Schließen…"
