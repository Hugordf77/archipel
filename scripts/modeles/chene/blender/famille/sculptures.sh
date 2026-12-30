#!/bin/sh
# Sculptures tirées au sort : volumes et ombres de neuf graines, trois par ligne. Usage : sculptures.sh <échantillons> <9 graines>
cd "$(dirname "$0")/../../../../.." || exit 1
D=scripts/modeles/chene/blender/famille; R=captures/blender/chene/famille/sculptures; export PYTHONDONTWRITEBYTECODE=1
E=$1; shift; mkdir -p $R; N=""; for g in "$@"; do N="$N h$g"; done
python3 $D/calcule.py $R $N || exit 1
python3 -c "
import json,sys
n=sys.argv[2:]; json.dump({'place':{k:12.5*i for i,k in enumerate(n)},'largeur':37.5,'ppm':84,'centres':[12.5*(3*j+1) for j in range(-(-len(n)//3))]},open(sys.argv[1]+'/dispo.json','w'))" $R $N
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python $D/planche.py -- $R "$E" face cote 2>&1 \
  | grep --line-buffered -E "Error|error|line [0-9]|ARBRE|VUE|indisponible"
python3 $D/galerie.py $R
