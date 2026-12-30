#!/bin/sh
# Objets du bar : bar.sh rendus <objets…> [ech=48] [cote=900] (matière procédurale, captures/blender/bar/), ou bar.sh jeu <lots…>
# (cuit les textures et écrit public/modeles/bar/<lot>.glb). Objets et lots : objets.py. Une seule tâche Blender à la fois (8 Go).
cd "$(dirname "$0")/../../../.." || exit 1
R=captures/blender/bar; export PYTHONDONTWRITEBYTECODE=1; mkdir -p $R public/modeles/bar
J=$R/journal-$1.txt
nice /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/modeles/bar/blender/objets.py -- "$PWD/$R" "$@" > $J 2>&1 || { grep -v "^Fra" $J | tail -25; exit 1; }
grep -E "^(OBJET|RENDU|CUIT|ECRIT|LOT)" $J
