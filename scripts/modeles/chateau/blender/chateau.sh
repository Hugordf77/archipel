#!/bin/sh
# Château du Sommet givré : construit (modules et assemblage), version jeu (chateau.glb, chateau_loin.glb, collisions),
# puis rendus de contrôle. Usage : chateau.sh [construit|jeu|rendu] (sans argument : les trois).
cd "$(dirname "$0")/../../../.." || exit 1
D=scripts/modeles/chateau/blender; R=captures/blender/chateau; export PYTHONDONTWRITEBYTECODE=1
B=/Applications/Blender.app/Contents/MacOS/Blender
mkdir -p $R
etape() { [ -z "$1" ] || [ "$1" = "$2" ]; }
if etape "$1" construit; then
  $B --background --factory-startup --python-exit-code 1 --python $D/construit.py -- $R > $R/construit.txt 2>&1 || { tail -20 $R/construit.txt; exit 1; }
  grep -E "^CONSTRUIT|Warn" $R/construit.txt
fi
if etape "$1" jeu; then
  $B --background --factory-startup $R/chateau.blend --python-exit-code 1 --python $D/jeu.py -- $R public/modeles > $R/jeu.txt 2>&1 || { tail -20 $R/jeu.txt; exit 1; }
  grep -E "^JEU" $R/jeu.txt
fi
if etape "$1" rendu; then
  $B --background --factory-startup $R/chateau_jeu.blend --python-exit-code 1 --python $D/rendu.py -- $R > $R/rendu.txt 2>&1 || { tail -20 $R/rendu.txt; exit 1; }
  grep -E "^RENDU" $R/rendu.txt
fi
# Plan de construction (docs/chateau/PLAN.md), étapes 0 et 1 : chateau.sh etape1 [itérations du calage]
if [ "$1" = etape2 ]; then
  mkdir -p $R/etape2
  $B --background --factory-startup --python-exit-code 1 --python $D/etape2.py ${2:+-- $2} > $R/etape2/blender.txt 2>&1 || { tail -20 $R/etape2/blender.txt; exit 1; }
  grep "^MODULE" $R/etape2/blender.txt | cut -c1-160
fi
if [ "$1" = etape3 ]; then
  mkdir -p $R/etape3
  $B --background --factory-startup --python-exit-code 1 --python $D/etape3.py ${2:+-- $2} > $R/etape3/blender.txt 2>&1 || { tail -20 $R/etape3/blender.txt; exit 1; }
  grep "^ETAPE3" $R/etape3/blender.txt | cut -c1-200
  [ "$2" = sans_rendu ] || python3 $D/planche3.py
fi
if [ "$1" = etape1 ]; then
  mkdir -p $R/etape1
  python3 $D/calage.py "${2:-8000}" > $R/etape1/calage.txt 2>&1 || { tail -20 $R/etape1/calage.txt; exit 1; }
  $B --background --factory-startup --python-exit-code 1 --python $D/etape1.py > $R/etape1/blender.txt 2>&1 || { tail -20 $R/etape1/blender.txt; exit 1; }
  python3 $D/compare.py
fi
# Étape 4 : chateau.sh etape4 [ensemble|hd] ["NOM1 NOM2 ..."] (pièces une à une, un Blender par pièce), puis
# chateau.sh etape4 assemble [sans_rendu] (assemblage, contrôles, rendus), la planche (planche4.py) et les teintes (teintes5.py)
if [ "$1" = etape4 ]; then
  mkdir -p $R/etape4/journaux
  if [ "$2" = assemble ]; then
    $B --background --factory-startup --python-exit-code 1 --python $D/etape4.py -- assemble $3 > $R/etape4/journaux/assemble.txt 2>&1 || { tail -20 $R/etape4/journaux/assemble.txt; exit 1; }
    grep "^ETAPE4" $R/etape4/journaux/assemble.txt
    [ "$3" = sans_rendu ] || { python3 $D/planche4.py; python3 $D/teintes5.py; }
  else
    N=${2:-ensemble}
    L=${3:-$($B --background --factory-startup --python $D/etape4.py -- liste 2>/dev/null | grep "^ETAPE4 PIECES" | cut -d' ' -f3-)}
    e=0
    for p in $L; do
      if $B --background --factory-startup --python-exit-code 1 --python $D/etape4.py -- piece $p $N > $R/etape4/journaux/${p}_$N.txt 2>&1; then
        grep -E "^ETAPE4 .*(appuis|fin)" $R/etape4/journaux/${p}_$N.txt | cut -c1-220
      else
        echo "ECHEC $p"; grep -E "Error|line [0-9]+" $R/etape4/journaux/${p}_$N.txt | tail -4; e=1
      fi
    done
    exit $e
  fi
fi

# Étape 6 : chateau.sh etape6 [essai] (rendus de présentation dans etape6/, puis les planches de planche6.py)
if [ "$1" = etape6 ]; then
  mkdir -p $R/etape6
  $B --background --factory-startup --python-exit-code 1 --python $D/etape6.py -- $2 > $R/etape6/journal.txt 2>&1 || { tail -20 $R/etape6/journal.txt; exit 1; }
  grep "^ETAPE6" $R/etape6/journal.txt
  [ "$2" = essai ] || python3 $D/planche6.py
fi
