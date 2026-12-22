#!/bin/sh
# Squelette et fichiers du jeu : jeu.sh <animal>, d'où public/modeles/<animal>/ (après construit.sh et peinture.sh)
cd "$(dirname "$0")/../../../.." || exit 1
export PYTHONDONTWRITEBYTECODE=1; O=captures/blender/$1/jeu
/Applications/Blender.app/Contents/MacOS/Blender -b $O/base.blend --python-exit-code 1 --python scripts/modeles/animaux/blender/jeu.py -- $1 "$PWD/$O" "$PWD/public/modeles/$1" 2>&1 | grep -E "^BETE|Error|line |rror:"
