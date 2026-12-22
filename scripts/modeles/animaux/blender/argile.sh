#!/bin/sh
# Aperçu en argile des volumes : argile.sh <animal> [pas en mm]
cd "$(dirname "$0")/../../../.." || exit 1
export PYTHONDONTWRITEBYTECODE=1; O=captures/blender/$1/argile; mkdir -p $O
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python scripts/modeles/animaux/blender/argile.py -- $1 "$PWD/$O" "${2:-5}" 2>&1 | grep -E "^BETE|Error|line "
cd $O && ffmpeg -v error -y -i profil.png -i face.png -i trois_quarts.png -i dos.png -i tete.png -i tete_profil.png -filter_complex "[0][1][2]hstack=3[a];[3][4][5]hstack=3[b];[a][b]vstack,scale=1800:-1" planche.png
