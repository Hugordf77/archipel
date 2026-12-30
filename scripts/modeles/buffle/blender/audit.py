"""Mesures du modèle (rapportées à la hauteur du crâne) et couleurs moyennes, image de référence contre rendu."""
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from champ import carrure, lit  # noqa: E402

P = {p["nom"]: carrure(p)["v"] for m in ("tete", "torse", "bras", "poings", "jambes", "etoffes", "cape", "ceinture", "collier") for p in lit(m)}
print("MES noms", " ".join(P))
H = np.percentile(P["criniere"][:, 2], 99)
print("MES hauteur crâne", round(H, 3))
for n, v in P.items():
    a, b = np.percentile(v, .3, 0) / H, np.percentile(v, 99.7, 0) / H
    print("MES %-16s x %.2f %.2f  y %.2f %.2f  z %.2f %.2f" % (n, a[0], b[0], a[1], b[1], a[2], b[2]))


def lire(f):
    im = bpy.data.images.load(f)
    w, h = im.size
    p = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(p)
    return p.reshape(h, w, 4)[::-1, :, :3]


A = sys.argv[sys.argv.index("--") + 1]
im = {k: lire(f"{A}/{k}.png") for k in ("r_face", "m_face", "r_dos", "m_dos", "r_profil", "m_profil", "tetes")}
for nom, a, b in (("cape", ("r_dos", 202, 380), ("m_dos", 258, 450)), ("mante", ("r_profil", 174, 200), ("m_profil", 171, 230)),
                  ("chemise crème", ("r_face", 85, 300), ("m_face", 30, 325)), ("jupe", ("r_face", 130, 480), ("m_face", 157, 500)),
                  ("pantalon", ("r_face", 130, 600), ("m_face", 127, 650)), ("fond", ("r_face", 20, 60), ("m_face", 20, 60)),
                  ("front", ("tetes", 310, 220), ("tetes", 950, 310)), ("corne", ("tetes", 140, 220), ("tetes", 760, 310)),
                  ("mufle", ("tetes", 275, 445), ("tetes", 905, 590)), ("écharpe", ("tetes", 130, 600), ("tetes", 690, 480)),
                  ("perle", ("tetes", 215, 555), ("tetes", 780, 745)), ("gorge", ("tetes", 310, 520), ("tetes", 860, 690))):
    o = []
    for k, x, y in (a, b):
        s = im[k].shape[0] / (831 if k == "tetes" else 759)
        z = im[k][int((y - 9) * s):int((y + 9) * s), int((x - 9) * s):int((x + 9) * s)].reshape(-1, 3)
        l = z @ [.2126, .7152, .0722]
        o.append("#%02x%02x%02x clarté %3d grain %.1f" % (*(z.mean(0) * 255).astype(int), l.mean() * 255, l.std() * 255))
    print("COUL %-14s image %s | modèle %s" % (nom, *o))
