#!/bin/sh
# Textures puis planche de contrôle : peinture.sh <animal> <teinte de la robe> [vues séparées par des virgules]
cd "$(dirname "$0")/../../../.." || exit 1
export PYTHONDONTWRITEBYTECODE=1; O=captures/blender/$1/jeu; D=scripts/modeles/animaux/blender; B=/Applications/Blender.app/Contents/MacOS/Blender
PYTHONPATH=$PWD/$D $B -b --factory-startup --python-use-system-env --python-exit-code 1 --python $D/peint_$1.py -- $1 "$PWD/$O" 2>&1 | grep -E "^BETE|Error|line |rror:"
$B -b $O/base.blend --python-exit-code 1 --python $D/apercu.py -- $1 "$PWD/$O" 24 "$2" ${3:-} 2>&1 | grep -E "Error|line |rror:"
cd $O && ffmpeg -v error -y -i vue_profil.png -i vue_trois_quarts.png -i vue_dos.png -i vue_tete.png -i vue_face.png -i vue_tete_profil.png -filter_complex "[0][1][2]hstack=3[a];[3][4][5]hstack=3[b];[a][b]vstack,scale=2000:-1" planche.png
