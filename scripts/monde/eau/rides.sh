#!/bin/sh
# Rides et taches de lumière : rides.sh écrit rides.webp et taches.webp dans public/textures/eau, et deux aperçus dans captures/blender/eau/
cd "$(dirname "$0")/../../.." || exit 1
R=captures/blender/eau; export PYTHONDONTWRITEBYTECODE=1; mkdir -p $R public/textures/eau
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/monde/eau/rides.py -- "$PWD/public/textures/eau/rides.webp" "$PWD/$R/rides-apercu.png" "$PWD/public/textures/eau/taches.webp" > $R/journal.txt 2>&1 || { tail -15 $R/journal.txt; exit 1; }
grep -E "^(ETAT|ECRIT)" $R/journal.txt
