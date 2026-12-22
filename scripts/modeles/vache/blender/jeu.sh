#!/bin/sh
# Squelette et fichiers du jeu (public/modeles/vache/) ; jeu.sh tout : refait aussi maillages et textures
cd "$(dirname "$0")/../../../.." || exit 1
export PYTHONDONTWRITEBYTECODE=1; O=captures/blender/vache/jeu; D=scripts/modeles/vache/blender
[ "$1" = tout ] && { sh $D/construit.sh; sh $D/peinture.sh; }
/Applications/Blender.app/Contents/MacOS/Blender -b $O/vache_base.blend --python-exit-code 1 --python $D/jeu.py -- "$PWD/$O" "$PWD/public/modeles/vache" 2>&1 | grep -E "^VACHE|Error|line |rror:"
