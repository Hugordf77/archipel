#!/bin/sh
# Chêne, étape 1 : calage des masses, volumes, comparaison. Usage : etape1.sh [échantillons] ; CALAGE=0 garde lobes.json.
cd "$(dirname "$0")/../../../.." || exit 1
D=scripts/modeles/chene/blender; R=captures/blender/chene; export PYTHONDONTWRITEBYTECODE=1
[ "$CALAGE" = 0 ] || python3 $D/calage.py $R/reference.jpg $D/lobes.json || exit 1
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python $D/volumes.py -- $R/etape1 "${1:-64}" 2>&1 \
  | grep -E "Error|error|line |MESURES|indisponible"
python3 $D/compare.py $R/reference.jpg $R/etape1
