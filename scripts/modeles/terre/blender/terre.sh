#!/bin/sh
# Terre des sentiers : terre.sh [taille=2048] [apercu] ; écrit captures/blender/terre/ (images cuites, terre.blend, aperçus),
# puis « terre.sh installer » copie les deux images dans public/textures/matieres/
cd "$(dirname "$0")/../../../.." || exit 1
R=captures/blender/terre; export PYTHONDONTWRITEBYTECODE=1; mkdir -p $R
[ "$1" = installer ] && { cp $R/terre-couleur.jpg $R/terre-relief.jpg public/textures/matieres/; exit; }
T=${1:-2048}; [ $# -gt 0 ] && shift
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/modeles/terre/blender/terre.py -- $R "$T" "$@" > $R/journal.txt 2>&1 || { grep -v "^Fra" $R/journal.txt | tail -15; exit 1; }
grep -E "^(TERRE|CUIT|ETAT|RENDU|ECRIT|CPU)" $R/journal.txt
