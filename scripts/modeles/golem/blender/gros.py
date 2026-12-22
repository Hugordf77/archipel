"""Planche en grand, image à gauche, modèle à droite. Usage : python3 gros.py <reference.png> <dossier> [vue ...]"""
import sys

from PIL import Image

from cotes import VUES

ref, dos, vues = Image.open(sys.argv[1]).convert("RGB"), sys.argv[2], sys.argv[3:] or ["face", "dos"]
w = Image.new("RGB", (1560, 900 * len(vues)))
for i, n in enumerate(vues):
    _, ax, _, (x, y) = VUES[n]
    b = (ax - 260, 0, ax + 260, 500) if ax > 260 else (0, 0, 520, 500)
    m = Image.open(f"{dos}/{n}.png").convert("RGBA")
    f = Image.new("RGB", m.size)
    f.paste(m, mask=m.split()[3])
    k = m.size[0] / 768
    w.paste(ref.crop((x + b[0], y + b[1], x + b[2], y + b[3])).resize((780, 750), 3), (0, 900 * i))
    w.paste(f.crop([int(v * k) for v in b]).resize((780, 750), 3), (780, 900 * i))
w.save(f"{dos}/gros.png")
