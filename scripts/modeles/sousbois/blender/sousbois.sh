#!/bin/sh
# Sous-bois de la forêt de sapins ; images dans captures/blender/sousbois/
#   sousbois.sh rendus [vue,vue…] [échantillons=28] [taille en %=100]   carré témoin de 3 × 3 m ; vues : pres enfant jeu
#   sousbois.sh pieces [vue,vue…] [échantillons=28] [taille en %=100]   planches de la famille A ; vues : mousses racines fougeres myrtilles champignons cones branches
#   sousbois.sh jeu [litiere,photos,cuisson]   photos et cuissons, puis public/modeles/sousbois.glb et la litière (« jeu rien » : fichiers seuls)
cd "$(dirname "$0")/../../../.." || exit 1
R=captures/blender/sousbois; D=scripts/modeles/sousbois/blender; export PYTHONDONTWRITEBYTECODE=1; mkdir -p $R
case "$1" in
  rendus) S=temoin.py; V=pres,enfant,jeu ;;
  pieces) S=pieces.py; V=mousses,racines,fougeres,myrtilles,champignons,cones,branches ;;
  jeu) E=${2:-litiere,photos,cuisson}
    [ "$E" = rien ] || /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python $D/jeu.py -- $R/jeu "$E" > $R/journal-jeu.txt 2>&1 || { grep -E "Error|line [0-9]" $R/journal-jeu.txt; exit 1; }
    grep "^SOUSBOIS" $R/journal-jeu.txt | tail -4
    exec python3 $D/jeu_glb.py $R/jeu public ;;
  *) sed -n 2,5p "$D/sousbois.sh"; exit 1 ;;
esac
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python $D/$S -- $R "${2:-$V}" "${3:-28}" "${4:-100}" > $R/journal-$1.txt 2>&1 || { grep -E "Error|line [0-9]" $R/journal-$1.txt; exit 1; }
grep "^SOUSBOIS" $R/journal-$1.txt
