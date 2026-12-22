#!/bin/sh
# Chêne, étape 4 : écorce en relief, mousse et matières. Usage : etape4.sh [échantillons]
cd "$(dirname "$0")/../../../.." || exit 1
D=scripts/modeles/chene/blender; R=captures/blender/chene; export PYTHONDONTWRITEBYTECODE=1
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python $D/ecorce.py -- $R/etape3/chene_03_feuillage.blend $R/etape2/squelette.json $R/etape4 "${1:-96}" 2>&1 \
  | grep --line-buffered -E "Error|error|line [0-9]|MESURES|VALLEE|ECORCE|indisponible"
[ "$1" = 0 ] || { python3 $D/compare.py $R/reference.jpg $R/etape4; python3 $D/couleurs.py $R/reference.jpg $R/etape4; }
