#!/bin/sh
# Maillages, dépliage et cartes de travail : construit.sh <animal> [taille des textures]
cd "$(dirname "$0")/../../../.." || exit 1
export PYTHONDONTWRITEBYTECODE=1; O=captures/blender/$1/jeu; mkdir -p $O
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python scripts/modeles/animaux/blender/construit.py -- $1 "$PWD/$O" "${2:-2048}" > $O/construit.txt 2>&1
grep -E "^BETE|Error|line |rror:" $O/construit.txt
