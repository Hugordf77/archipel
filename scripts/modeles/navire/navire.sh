#!/bin/sh
# Navires médiévaux (docs/navires-medievaux/PROMPT.md). navire.sh etude [vue...] : volumes en argile, étape 1
#   navire.sh matieres : feuille de matières (atlas) ; navire.sh temoin [vue...] : pièce témoin, étape 2
#   navire.sh rendus [vue...] : navire complet, étape 3 (bas haut face dos proue poupe pont mature)
#   navire.sh flotte [flotte|niveaux] : les trois navires et les trois niveaux, étape 4
#   navire.sh jeu : fichiers du jeu, dans public/modeles/navire (matières refaites si elles manquent)
# TRAVAUX et SORTIE : autres dossiers, pour tout refaire à côté sans rien toucher
cd "$(dirname "$0")/../../.." || exit 1
D=scripts/modeles/navire/blender; T=${TRAVAUX:-captures/blender/navire}; export PYTHONDONTWRITEBYTECODE=1
B=/Applications/Blender.app/Contents/MacOS/Blender
mkdir -p $T
if [ "$1" = etude ]; then
  shift
  python3 $D/calage.py $T > $T/calage.txt 2>&1 || { tail -5 $T/calage.txt; exit 1; }
  $B --background --factory-startup --python-exit-code 1 --python $D/etape1.py -- $T "$@" > $T/etude.txt 2>&1 || { grep -E "Error|line [0-9]+" $T/etude.txt | tail -8; exit 1; }
  grep -E "^ETAPE1" $T/etude.txt
  [ -z "$1" ] && python3 $D/compare.py $T
fi
if [ "$1" = matieres ]; then
  $B --background --factory-startup --python-exit-code 1 --python $D/atlas.py -- $T > $T/atlas.txt 2>&1 || { tail -8 $T/atlas.txt; exit 1; }
  for s in decor dragon; do
    $B --background --factory-startup --python-exit-code 1 --python $D/$s.py -- $T > $T/$s.txt 2>&1 || { tail -8 $T/$s.txt; exit 1; }
  done
fi
if [ "$1" = temoin ]; then
  shift
  [ -f $T/couleur.png ] || sh "$0" matieres
  $B --background --factory-startup --python-exit-code 1 --python $D/temoin.py -- $T "$@" > $T/temoin.txt 2>&1 || { grep -E "Error|line [0-9]+" $T/temoin.txt | tail -8; exit 1; }
  grep -E "^ETAPE2" $T/temoin.txt
fi
if [ "$1" = rendus ]; then
  shift
  [ -f $T/dragon.npz ] || sh "$0" matieres
  $B --background --factory-startup --python-exit-code 1 --python $D/etape3.py -- $T "$@" > $T/rendus.txt 2>&1 || { grep -E "Error|line [0-9]+" $T/rendus.txt | tail -8; exit 1; }
  grep -E "^ETAPE3" $T/rendus.txt
  [ -z "$1" ] && python3 $D/compare.py $T e3 && python3 $D/planche3.py $T
fi
if [ "$1" = flotte ]; then
  shift
  $B --background --factory-startup --python-exit-code 1 --python $D/etape4.py -- $T "$@" > $T/flotte.txt 2>&1 || { grep -E "Error|line [0-9]+" $T/flotte.txt | tail -8; exit 1; }
  grep -E "^ETAPE4" $T/flotte.txt
  [ -z "$1" ] && python3 $D/planche4.py $T
fi
if [ "$1" = jeu ]; then
  J=${SORTIE:-public/modeles/navire}
  [ -f $T/dragon.npz ] || sh "$0" matieres
  $B --background --factory-startup --python-exit-code 1 --python $D/jeu.py -- $T $J > $T/jeu.txt 2>&1 || { grep -E "Error|line [0-9]+" $T/jeu.txt | tail -8; exit 1; }
  grep -E "^JEU" $T/jeu.txt
  python3 $D/images_jeu.py $T $J
fi
exit 0
