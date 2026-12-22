#!/bin/sh
# Dentelle d'écume de l'eau : ecume.sh écrit ecume.webp et bruit.webp dans public/textures/eau
cd "$(dirname "$0")/../../.." || exit 1
R=captures/blender/eau; export PYTHONDONTWRITEBYTECODE=1; mkdir -p $R public/textures/eau
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/monde/eau/ecume.py -- "$PWD/public/textures/eau" > $R/journal.txt 2>&1 || { tail -15 $R/journal.txt; exit 1; }
grep -E "^(ETAT|ECRIT)" $R/journal.txt
