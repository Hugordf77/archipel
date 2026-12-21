#!/bin/sh
# Fleurs des prés : fleurs.sh rendus [vue=especes|gros|pre], ou fleurs.sh jeu (cuit l'image commune et écrit
# captures/blender/fleurs/fleurs.glb, à copier dans public/modeles/)
cd "$(dirname "$0")/../../../.." || exit 1
R=captures/blender/fleurs; export PYTHONDONTWRITEBYTECODE=1; mkdir -p $R
[ "$1" = jeu ] && { shift; set -- jeu $R/fleurs.glb "$@"; }
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/modeles/fleurs/blender/fleurs.py -- $R "$@" > $R/journal.txt 2>&1 || { tail -15 $R/journal.txt; exit 1; }
grep -E "^(FINE|RENDU|CUIT|PORTRAIT|PLANTE|ECRIT)" $R/journal.txt
