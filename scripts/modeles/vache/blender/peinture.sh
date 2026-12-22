#!/bin/sh
# Textures puis planche de contrôle : peinture.sh [vues séparées par des virgules]
cd "$(dirname "$0")/../../../.." || exit 1
export PYTHONDONTWRITEBYTECODE=1; O=captures/blender/vache/jeu; D=scripts/modeles/vache/blender; B=/Applications/Blender.app/Contents/MacOS/Blender
$B -b --factory-startup --python-exit-code 1 --python $D/peinture.py -- "$PWD/$O" 2>&1 | grep -E "^VACHE|Error|line |rror:"
$B -b $O/vache_base.blend --python-exit-code 1 --python $D/apercu.py -- "$PWD/$O" 24 ${1:-} 2>&1 | grep -E "Error|line |rror:"
cd $O && ffmpeg -v error -y -i vue_profil.png -i vue_trois_quarts.png -i vue_dos.png -i vue_tete.png -i vue_oeil.png -i vue_flanc.png -filter_complex "[0][1][2]hstack=3[a];[3][4][5]hstack=3[b];[a][b]vstack,scale=2000:-1" planche.png
