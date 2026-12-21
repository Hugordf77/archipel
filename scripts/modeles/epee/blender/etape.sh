#!/bin/sh
# Construit l'épée puis la compare à l'image.
# Usage : etape.sh <dossier d'étape> <échantillons> <voxel du bois en mm> <fichier .blend ou -> [rendus, séparés par des virgules]
cd "$(dirname "$0")/../../../.." || exit 1
D=scripts/modeles/epee/blender; R=captures/blender/epee; export PYTHONDONTWRITEBYTECODE=1
mkdir -p "$R/$1"
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python $D/assemble.py -- "$R/$1" "$2" "$3" "$4" $5 2>&1 | grep -E "Error|error|line |CONSTRUIT|CONTACT|PIECE|ENCOMB|FLOTT|FINI"
[ -n "$5" ] || python3 $D/compare.py $R/reference.png "$R/$1"
