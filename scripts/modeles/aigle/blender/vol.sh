#!/bin/sh
# Un battement en huit instants, l'assise, le virage et le piqué, avec les poses du jeu : captures/blender/aigle/vol.png
cd "$(dirname "$0")/../../../.." || exit 1
export PYTHONDONTWRITEBYTECODE=1; O=captures/blender/aigle
node scripts/modeles/aigle/blender/vol.mjs $O/vol.json || exit 1
/Applications/Blender.app/Contents/MacOS/Blender -b $O/jeu.blend --python-exit-code 1 --python scripts/modeles/aigle/blender/vol.py -- "$PWD/$O" "$PWD/$O/vol.json" 2>&1 | grep -E "Error|line |rror:"
ffmpeg -v error -y -i $O/vol_%02d.png -filter_complex "tile=4x4,scale=1920:-1" -frames:v 1 $O/vol.png
