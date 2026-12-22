#!/bin/sh
# Chêne, étape 3 : rameaux et feuillage, comparaison. Usage : etape3.sh [échantillons]
cd "$(dirname "$0")/../../../.." || exit 1
D=scripts/modeles/chene/blender; R=captures/blender/chene; export PYTHONDONTWRITEBYTECODE=1
mkdir -p $R/etape3
python3 $D/rameaux.py $R/reference.jpg $R/etape2/squelette.json $R/etape3/rameaux.npz || exit 1
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python $D/feuillage.py -- $R/etape2/chene_02_bois.blend $R/etape3/rameaux.npz $R/etape3 "${1:-64}" 2>&1 \
  | grep -E "Error|error|line |MESURES|indisponible|Warning"
[ "$1" = 0 ] || python3 $D/compare.py $R/reference.jpg $R/etape3
