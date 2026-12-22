#!/bin/sh
# Rendus de l'épaule droite et planche. Usage : epaule.sh <échantillons> <taille px>
cd "$(dirname "$0")/../../../.." || exit 1
export PYTHONDONTWRITEBYTECODE=1
O=captures/blender/golem/etape3
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/modeles/golem/blender/epaule.py -- $O $1 $2 2>&1 | grep -E "Error|error|line |BLOCS"
python3 - "$O" "$2" <<'P'
import sys
from PIL import Image
o, n = sys.argv[1], int(sys.argv[2])
W = Image.new("RGB", (3 * n, 2 * n))
r = Image.open("captures/blender/golem/reference.png").convert("RGB").crop((208, 62, 358, 212)).resize((n, n), 3)
W.paste(r, (0, 0))
for i, v in enumerate(["face", "exterieur", "dessous", "detail", "contexte"], 1):
    m = Image.open(f"{o}/gp_{v}.png")
    W.paste(m, (n * (i % 3), n * (i // 3)), m.split()[3])
W.save(f"{o}/planche.png")
P
