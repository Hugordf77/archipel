#!/bin/sh
# Aigle, tout refaire : construit.sh [taille des textures] ; puis apercu.sh (rendus) et jeu.sh (fichiers du jeu)
cd "$(dirname "$0")/../../../.." || exit 1
export PYTHONDONTWRITEBYTECODE=1; O=captures/blender/aigle; mkdir -p $O
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python scripts/modeles/aigle/blender/construit.py -- "$PWD/$O" "${1:-2048}" > $O/construit.txt 2>&1
grep -E "^AIGLE|Error|line |rror:" $O/construit.txt
