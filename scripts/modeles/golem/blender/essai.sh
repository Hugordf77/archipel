#!/bin/sh
# Essai de matériau et de lumière : essai.sh <fichier.blend> <dossier> <échantillons> ; planche essai.png (image, face, gros plan)
cd "$(dirname "$0")/../../../.." || exit 1
export PYTHONDONTWRITEBYTECODE=1; D=scripts/modeles/golem/blender
/Applications/Blender.app/Contents/MacOS/Blender --background $1 --python-exit-code 1 --python $D/essai.py -- $2 $3 REF_face GP_pectoral 2>&1 | grep -E "Error|error|line "
python3 $D/couleurs.py captures/blender/golem/reference.png $2/essai_REF_face.png
python3 - $2 <<'P'
import sys
from PIL import Image
o = sys.argv[1]
W = Image.new("RGB", (1760, 700))
W.paste(Image.open("captures/blender/golem/reference.png").convert("RGB").crop((140, 0, 670, 500)), (0, 0))
for n, x, b in (("REF_face", 530, (140, 0, 670, 500)), ("GP_pectoral", 1060, None)):
    m = Image.open(f"{o}/essai_{n}.png")
    m = m.crop(b) if b else m
    W.paste(m, (x, 0), m.split()[3])
W.save(f"{o}/essai.png")
P
