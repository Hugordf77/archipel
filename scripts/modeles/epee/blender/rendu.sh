#!/bin/sh
# Matières et rendus, sur une épée déjà construite.
# Usage : rendu.sh <épée .blend> <dossier d'étape> <échantillons> <échelle : 1 = 4K> <fichier .blend ou -> [rendus, séparés par des virgules]
cd "$(dirname "$0")/../../../.." || exit 1
R=captures/blender/epee; export PYTHONDONTWRITEBYTECODE=1
mkdir -p "$R/$2"
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup "$R/$1" --python-exit-code 1 --python scripts/modeles/epee/blender/rendu.py -- "$R/$2" "$3" "$4" "$5" $6 2>&1 | grep -E "Error|error|line |RENDU"
