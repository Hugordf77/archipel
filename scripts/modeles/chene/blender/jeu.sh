#!/bin/sh
# Chêne, version jeu : bois allégé et textures cuites (Blender, 30 s), puis public/modeles/chene.glb. Après etape4.sh.
cd "$(dirname "$0")/../../../.." || exit 1
D=scripts/modeles/chene/blender; R=captures/blender/chene; export PYTHONDONTWRITEBYTECODE=1; mkdir -p $R/jeu
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python $D/jeu.py -- $R/etape4/chene_04_matieres.blend $R/etape2/chene_02_bois.blend $R/etape2/squelette.json $R/jeu > $R/jeu/journal.txt 2>&1 \
  || { grep -E "Error|line [0-9]" $R/jeu/journal.txt; exit 1; }
grep "^JEU" $R/jeu/journal.txt
python3 $D/jeu_glb.py $R/jeu $R/etape3/rameaux.npz $D/lobes.json $R/etape2/squelette.json public/modeles/chene.glb
