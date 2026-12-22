#!/bin/sh
# Matière de laine, brin par brin : laine.sh [taille] [échantillons], d'où captures/blender/mouton/laine/
cd "$(dirname "$0")/../../../.." || exit 1
export PYTHONDONTWRITEBYTECODE=1; O=captures/blender/mouton/laine; mkdir -p $O
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python scripts/modeles/animaux/blender/laine.py -- "$PWD/$O" ${1:-1024} ${2:-32} 2>&1 | grep -E "^LAINE|Error|line |rror:"
cd $O && ffmpeg -v error -y -i laine_teinte.png -i laine_hauteur.png -i laine_relief.png -filter_complex "[0]format=rgb24[a];[1]format=rgb24[b];[2]format=rgb24[c];[a][b][c]hstack=3,scale=1950:-1" planche.png
