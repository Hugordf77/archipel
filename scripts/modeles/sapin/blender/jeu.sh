#!/bin/sh
# Grand sapin, version jeu : photos et écorce cuite (Blender, 90 s ; « glb » saute cette partie), puis public/modeles/sapin.glb. Après sapin.sh.
cd "$(dirname "$0")/../../../.." || exit 1
D=scripts/modeles/sapin/blender; S=captures/blender/sapin; export PYTHONDONTWRITEBYTECODE=1; mkdir -p $S/jeu
[ "$1" = glb ] || /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python $D/jeu.py -- $S/sapin.blend $S/jeu > $S/jeu/journal.txt 2>&1 \
  || { grep -E "Error|line [0-9]" $S/jeu/journal.txt; exit 1; }
python3 $D/jeu_glb.py $S/jeu public/modeles/sapin.glb
