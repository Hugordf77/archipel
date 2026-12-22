#!/bin/sh
# Enchaîne calage, construction et comparaison. Usage : etape.sh <script.py> <dossier d'étape> <échantillons>
cd "$(dirname "$0")/../../../.." || exit 1
D=scripts/modeles/golem/blender; R=captures/blender/golem; export PYTHONDONTWRITEBYTECODE=1
python3 $D/calage.py $R/reference.png | grep -E "tour 7"
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python $D/$1 -- $R/$2 $3 2>&1 | grep -E "Error|error|line |BLOCS|ENCOMB|ECLATS"
python3 $D/compare.py $R/reference.png $R/$2 && python3 $D/gros.py $R/reference.png $R/$2 face dos
