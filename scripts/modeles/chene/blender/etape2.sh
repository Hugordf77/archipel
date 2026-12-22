#!/bin/sh
# Chêne, étape 2 : bois définitif sans feuilles, comparaison. Usage : etape2.sh [échantillons] [voxel en m]
cd "$(dirname "$0")/../../../.." || exit 1
D=scripts/modeles/chene/blender; R=captures/blender/chene; export PYTHONDONTWRITEBYTECODE=1
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python $D/bois.py -- $R/etape2 "${1:-64}" "${2:-.014}" 2>&1 \
  | grep -E "Error|error|line |MESURES|BLOCS|indisponible"
python3 $D/compare_bois.py $R/reference.jpg $R/etape2
