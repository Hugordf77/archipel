#!/bin/sh
# Famille de chênes, étape 2 : planche des cinq silhouettes. Usage : silhouettes.sh [échantillons] [vues…] (environ une minute)
cd "$(dirname "$0")/../../../../.." || exit 1
D=scripts/modeles/chene/blender/famille; R=captures/blender/chene/famille/etape2; export PYTHONDONTWRITEBYTECODE=1
python3 $D/calcule.py $R || exit 1
E=${1:-24}; [ $# -gt 0 ] && shift
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python $D/planche.py -- $R "$E" "$@" 2>&1 \
  | grep --line-buffered -E "Error|error|line [0-9]|ARBRE|VUE|indisponible"
python3 $D/composer.py $R $R/../planche-1-ombres.png ombre:face ombre:cote
python3 $D/composer.py $R $R/../planche-2-volumes.png volume:face volume:cote volume:bois
