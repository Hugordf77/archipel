#!/bin/sh
# Version jeu : epee.glb et epee_loin.glb. Usage : jeu.sh <épée construite .blend, depuis captures/blender/epee> [epee ou epee_loin]
cd "$(dirname "$0")/../../../.." || exit 1
R=captures/blender/epee; export PYTHONDONTWRITEBYTECODE=1; mkdir -p $R/etape5
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup "$R/$1" --python-exit-code 1 --python scripts/modeles/epee/blender/jeu.py -- $R/etape5 $R $2 > $R/etape5/journal.txt 2>&1 || { tail -15 $R/etape5/journal.txt; exit 1; }
grep -E "^JEU|Warn|Error" $R/etape5/journal.txt
