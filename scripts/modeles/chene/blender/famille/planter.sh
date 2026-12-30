#!/bin/sh
# Met en jeu les cinq sculptures retenues, après finir.sh : fichiers allégés, puis pied de chacune (obstacle, racines, dossier).
cd "$(dirname "$0")" || exit 1
R=../../../../..
python3 alleger.py $R/captures/blender/chene/famille/jeu $R/public/modeles/chenes h83=tors h68=fourche h119=penche h130=coude h37=etage && python3 pieds.py $R
