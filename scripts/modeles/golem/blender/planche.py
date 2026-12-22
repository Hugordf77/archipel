"""Planche de présentation : image et modèle côte à côte, quatre vues. Usage : python3 planche.py <dossier> <sortie.png>"""
import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cotes import VUES  # noqa: E402

o, sortie = sys.argv[1:3]
R = Image.open(os.path.join(o, "..", "reference.png")).convert("RGB")
CADRES = {"face": (140, 0, 670, 495), "trois_quarts": (120, 0, 600, 495), "dos": (80, 0, 620, 495), "profil_droit": (265, 0, 555, 495)}
H, bandes = 800, []
for v, b in CADRES.items():
    X, Y = VUES[v][3]
    m = Image.open(os.path.join(o, v + ".png"))
    k = m.size[0] / 768
    t = (int((b[2] - b[0]) * H / (b[3] - b[1])), H)
    w = Image.new("RGB", (2 * t[0] + 6, H))
    w.paste(R.crop((X + b[0], Y + b[1], X + b[2], Y + b[3])).resize(t, 3), (0, 0))
    c = m.crop(tuple(int(q * k) for q in b)).resize(t, 3)
    w.paste(c, (t[0] + 6, 0), c.split()[3])
    bandes.append(w)
l1, l2 = bandes[:2], bandes[2:]
W = Image.new("RGB", (max(sum(w.size[0] + 12 for w in l) for l in (l1, l2)), 2 * H + 12), "#333")
for j, l in enumerate((l1, l2)):
    x = 0
    for w in l:
        W.paste(w, (x, j * (H + 12)))
        x += w.size[0] + 12
W.save(sortie)
