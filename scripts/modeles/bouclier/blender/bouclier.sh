#!/bin/sh
# Bouclier : bouclier.sh rendus [vue=face|pres|dos|biais] [fin], ou bouclier.sh jeu [taille=1024] [vue=…] (cuit les textures, environ 4 minutes, et écrit captures/blender/bouclier/bouclier.glb, à copier dans public/modeles/)
cd "$(dirname "$0")/../../../.." || exit 1
R=captures/blender/bouclier; export PYTHONDONTWRITEBYTECODE=1; mkdir -p $R
[ "$1" = jeu ] && { shift; set -- jeu $R/bouclier.glb "$@"; }
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/modeles/bouclier/blender/bouclier.py -- $R "$@" > $R/journal.txt 2>&1 || { tail -15 $R/journal.txt; exit 1; }
grep -E "^(BOUCLIER|PROFONDEUR|RENDU|CUIT|JEU|ECRIT)" $R/journal.txt
