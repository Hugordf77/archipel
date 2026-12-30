#!/bin/sh
# tout.sh [module…] : sculpte les modules demandés (tous par défaut), trois à la fois.
cd "$(dirname "$0")" || exit 1
[ $# -eq 0 ] && set -- tete torse jambes bras poings arme etoffes cape ceinture collier
for m in "$@"; do
  case $m in tete) echo tete.py;; arme) echo arme.py;; socle) echo socle.py;; poil) echo poil.py;; cri|grogne) echo "cri.py $m";; torse|jambes|bras|poings) echo "corps.py $m";; *) echo "tenue.py $m";; esac
done | xargs -P 3 -I{} sh -c './b.sh {}' | grep -vE "^PIECE"
