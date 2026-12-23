#!/bin/sh
# Catalogue de matières : matieres.sh [noms…] (toutes par défaut) ; cuit dans Blender et écrit captures/blender/matieres/
# (<nom>.npz, aperçus) ; « matieres.sh installer » empile les matières cuites dans public/textures/matieres/catalogue-*.jpg
cd "$(dirname "$0")/../.." || exit 1
R=captures/blender/matieres; export PYTHONDONTWRITEBYTECODE=1; mkdir -p $R
[ "$1" = installer ] && exec python3 scripts/matieres/empile.py $R
[ $# -eq 0 ] && set -- roche taille mortier enduit chene ardoise fer verre
J=$R/journal-$1.txt
nice /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/matieres/cuire.py -- "$PWD/$R" "$@" > $J 2>&1 || { grep -v "^Fra" $J | tail -15; exit 1; }
grep "^CUIT" $J
