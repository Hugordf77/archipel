#!/bin/sh
# Grand sapin : scène et rendus. Usage : sapin.sh [échantillons] [vue,vue…]  (vues : entier branche rameau tronc cime dessous)
cd "$(dirname "$0")/../../../.." || exit 1
D=scripts/modeles/sapin/blender; S=captures/blender/sapin; export PYTHONDONTWRITEBYTECODE=1; mkdir -p $S
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python $D/sapin.py -- $S "${1:-64}" $2 > $S/journal.txt 2>&1 || { grep -E "Error|line [0-9]" $S/journal.txt; exit 1; }
grep "^SAPIN" $S/journal.txt
