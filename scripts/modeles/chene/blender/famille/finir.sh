#!/bin/sh
# Sculptures finies : habillage, écorce, rendus, cuisson, .glb (environ deux minutes par arbre, un seul Blender à la fois).
# Usage : finir.sh <échantillons> <h…>. Après sculptures.sh. Voir sous la lumière du jeu : banc.html?arbres=<h…> (npm run dev).
cd "$(dirname "$0")" || exit 1
R=../../../../../captures/blender/chene/famille; E=$1; shift; export PYTHONDONTWRITEBYTECODE=1
python3 habille.py $R/sculptures "$@" || exit 1
for n in "$@"; do
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python sculpte.py -- $R/sculptures $n "$E" .02 face,trois_quarts,pied jeu 2>&1 | grep --line-buffered -E "Error|line [0-9]|SCULPTE"
  python3 glb.py $R/sculptures $R/jeu $n && rm -f $R/sculptures/${n}_couleur.npy $R/sculptures/${n}_relief.npy $R/sculptures/${n}_occlusion.npy
done
# mettre en jeu les cinq retenues (public/modeles/chenes, src/world/chenes/pieds.js) : sh planter.sh
