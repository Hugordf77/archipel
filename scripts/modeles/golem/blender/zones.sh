#!/bin/sh
# zones.sh <échantillons> <nu|complet> zone ... : gros plans à côté de l'image, dans etape6/zones.png
cd "$(dirname "$0")/../../../.." || exit 1
export PYTHONDONTWRITEBYTECODE=1; D=scripts/modeles/golem/blender; O=captures/blender/golem/etape6
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python $D/zones.py -- $O "$@" 2>&1 | grep -E "Error|error|line |COQUE|MECHES|VELOURS|LIERRE|FLEURS"
shift 2
python3 - $O "$@" <<'P'
import re
import sys
from PIL import Image
sys.path.insert(0, "scripts/modeles/golem/blender")
from cotes import VUES
src = open("scripts/modeles/golem/blender/zones.py").read()
Z = eval(re.search(r"ZONES = (\{.*?\n\})", src, re.S).group(1))
o, R = sys.argv[1], Image.open("captures/blender/golem/reference.png").convert("RGB")
L = []
for n in sys.argv[2:]:
    v, b = Z[n]
    X, Y = VUES[v][3]
    m = Image.open(f"{o}/zone_{n}.png")
    r = R.crop((X + b[0], Y + b[1], X + b[2], Y + b[3])).resize(m.size, 3)
    w = Image.new("RGB", (m.size[0] * 2 + 10, m.size[1]))
    w.paste(r, (0, 0))
    w.paste(m, (m.size[0] + 10, 0), m.split()[3])
    L.append(w)
W = Image.new("RGB", (max(w.size[0] for w in L), sum(w.size[1] + 10 for w in L)), "white")
y = 0
for w in L:
    W.paste(w, (0, y))
    y += w.size[1] + 10
W.save(f"{o}/zones.png")
P
