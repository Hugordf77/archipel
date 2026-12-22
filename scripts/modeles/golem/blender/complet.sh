#!/bin/sh
# Étape 6 complète : complet.sh <échantillons> <% taille des vues> [px des gros plans]
cd "$(dirname "$0")/../../../.." || exit 1
export PYTHONDONTWRITEBYTECODE=1; D=scripts/modeles/golem/blender; O=captures/blender/golem/etape6; mkdir -p $O
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python $D/complet.py -- $O "$@" > $O/journal.txt 2>&1
grep -E "Error|error|line |^RUNE|COQUE|MECHES|VELOURS|LIERRE|FLEURS|ECLATS" $O/journal.txt
python3 $D/compare.py captures/blender/golem/reference.png $O && python3 $D/gros.py captures/blender/golem/reference.png $O face dos && python3 $D/couleurs.py captures/blender/golem/reference.png $O/face.png
