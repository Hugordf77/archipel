#!/bin/sh
# Objets de la taverne (docs/taverne/PROMPT.md). Une seule tâche Blender à la fois ; rien ne s'ouvre sous 700 Mo libres.
#   taverne.sh etude                                         agrandissements de l'image et emblème (sans Blender)
#   taverne.sh rendus <objets…|groupe> [ech=] [cote=] [pres=1] [chaud=1]   captures/blender/taverne/
#   taverne.sh compte <objets…>                             triangles de la version du jeu
#   taverne.sh salle <croquis|forme|jeu>                     toute la salle (salle.py) : vue rapide ; formes seules ; formes et lumière
#   taverne.sh dehors <croquis|jeu|bistrot>                 toute la maison vue de la rue (exterieur.py) ; tables et chaises de fer seules
#   taverne.sh jeu <temoins|tissus> [taille=2048] [garder=1]               public/modeles/taverne/<lot>.glb
cd "$(dirname "$0")/../../../.." || exit 1
R=captures/blender/taverne; export PYTHONDONTWRITEBYTECODE=1; mkdir -p $R public/modeles/taverne
[ "$1" = etude ] && { python3 scripts/modeles/taverne/blender/embleme.py && python3 scripts/modeles/taverne/blender/etude.py; exit; }
L=$(df -m /System/Volumes/Data | awk 'END{print $4}')
[ "$L" -lt 700 ] && { echo "Disque : $L Mo libres, il en faut 700. Rien n'est lancé."; exit 1; }
J=$R/journal-$1.txt
F=salle; [ "$1" = dehors ] && F=exterieur
if [ "$1" = salle ] || [ "$1" = dehors ]; then
  nice /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/modeles/taverne/blender/$F.py -- "$PWD/$R" "$2" > $J 2>&1 || { grep -v "^Fra" $J | tail -25; exit 1; }
  grep "^SALLE" $J; exit
fi
nice /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/modeles/taverne/blender/taverne.py -- "$PWD/$R" "$@" > $J 2>&1 || { grep -v "^Fra" $J | tail -25; exit 1; }
grep -E "^(OBJET|RENDU|CUIT|ECRIT|LOT)" $J
