#!/bin/sh
# Rochers sculptés : rochers.sh rendus [vue=pre|gros|jeu], ou rochers.sh jeu (écrit src/models/rochers/blocs/sculptes.js)
cd "$(dirname "$0")/../../../.." || exit 1
R=captures/blender/rochers; export PYTHONDONTWRITEBYTECODE=1; mkdir -p $R
[ "$1" = jeu ] && { shift; set -- jeu src/models/rochers/blocs/sculptes.js "$@"; }
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/modeles/rochers/blender/rochers.py -- $R "$@" > $R/journal.txt 2>&1 || { tail -15 $R/journal.txt; exit 1; }
grep -E "^(RENDU|JEU|ECRIT)" $R/journal.txt
