#!/bin/sh
# Étape 8 : version jeu du golem, public/modeles/golem.glb.
#   jeu.sh [fichier .blend de l'étape 6]   allège, cuit les textures (11 min), puis pose le squelette et exporte
#   jeu.sh rig                             squelette et export seulement
cd "$(dirname "$0")/../../../.." || exit 1
export PYTHONDONTWRITEBYTECODE=1; O=captures/blender/golem/etape8; D=scripts/modeles/golem/blender; mkdir -p $O
B="/Applications/Blender.app/Contents/MacOS/Blender --background"
if [ "$1" != rig ]; then
  $B "${1:-captures/blender/golem/etape6/golem_06_vegetation.blend}" --python-exit-code 1 --python $D/jeu.py -- $O > $O/journal.txt 2>&1 || { grep -E "Error|line " $O/journal.txt; exit 1; }
  grep -E "^JEU" $O/journal.txt
fi
$B $O/golem_08_jeu.blend --python-exit-code 1 --python $D/rig.py -- $O public/modeles/golem.glb > $O/rig.txt 2>&1
grep -E "^RIG|Error|line " $O/rig.txt
