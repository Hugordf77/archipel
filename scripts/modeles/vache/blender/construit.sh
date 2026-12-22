#!/bin/sh
# Maillages, dépliage et cartes de travail : construit.sh [taille des textures]
cd "$(dirname "$0")/../../../.." || exit 1
export PYTHONDONTWRITEBYTECODE=1; O=captures/blender/vache/jeu; mkdir -p $O
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python scripts/modeles/vache/blender/construit.py -- "$PWD/$O" "${1:-2048}" > $O/construit.txt 2>&1
grep -E "^VACHE|Error|line |rror:" $O/construit.txt
