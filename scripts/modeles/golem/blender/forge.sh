#!/bin/sh
# Sculpte tous les blocs qui ont changé, sur 3 processus.
cd "$(dirname "$0")/../../../.." || exit 1
export PYTHONDONTWRITEBYTECODE=1
for i in 0 1 2; do
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/modeles/golem/blender/forge.py -- captures/blender/golem/cache $i 3 "$@" 2>&1 | grep -E "Error|error|line |FORGE" &
done
wait
