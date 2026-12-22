#!/bin/sh
# Squelette et fichiers du jeu : public/modeles/aigle/ (après construit.sh)
cd "$(dirname "$0")/../../../.." || exit 1
export PYTHONDONTWRITEBYTECODE=1; O=captures/blender/aigle
/Applications/Blender.app/Contents/MacOS/Blender -b $O/base.blend --python-exit-code 1 --python scripts/modeles/aigle/blender/jeu.py -- "$PWD/$O" "$PWD/public/modeles/aigle" 2>&1 | grep -E "^AIGLE|Error|line |rror:"
