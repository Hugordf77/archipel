"""Compare les 4 rendus à l'image de référence : recouvrement des silhouettes, proportions, planche.

Usage : python3 compare.py <reference.png> <dossier des rendus>
"""
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cotes import VUES  # noqa: E402

ref = Image.open(sys.argv[1]).convert("RGB")
dos = sys.argv[2]


def bornes(m, y0, y1):
    c = np.where(m[y0:y1].any(0))[0]
    return c.min(), c.max() + 1


planche = Image.new("RGB", (768 * 2, 512 * 4))
masques = {}
for i, (nom, (_, _, sol, (x, y))) in enumerate(VUES.items()):
    r = ref.crop((x, y, x + 768, y + 512))
    g = Image.fromarray((np.asarray(r).max(2) > 26).astype("uint8") * 255)
    a = np.asarray(g.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))) > 0
    rendu = Image.open(os.path.join(dos, nom + ".png")).convert("RGBA").resize((768, 512), 3)
    b = np.asarray(rendu)[..., 3] > 127
    masques[nom] = (a, b)
    print(f"{nom:13s} recouvrement {(a & b).sum() / (a | b).sum():.3f}  image seule {(a & ~b).sum() / a.sum():.3f}  modele seul {(b & ~a).sum() / a.sum():.3f}")
    o = np.zeros((512, 768, 3), "uint8")
    o[a & b] = (120, 120, 120)
    o[a & ~b] = (230, 60, 40)
    o[b & ~a] = (50, 120, 255)
    fond = Image.new("RGB", (768, 512))
    fond.paste(rendu, mask=rendu.split()[3])
    planche.paste(fond, (0, 512 * i))
    planche.paste(Image.fromarray(o), (768, 512 * i))
planche.save(os.path.join(dos, "ecarts.png"))
duo = Image.new("RGB", (768 * 3, 2048), "white")  # image | modèle | silhouette du modèle en noir uni
for i, (nom, (_, _, _, (x, y))) in enumerate(VUES.items()):
    duo.paste(ref.crop((x, y, x + 768, y + 512)), (0, 512 * i))
    duo.paste(planche.crop((0, 512 * i, 768, 512 * i + 512)), (768, 512 * i))
    duo.paste(Image.fromarray((~masques[nom][1]).astype("uint8") * 255), (1536, 512 * i))
duo = duo.resize((1536, 1365), 3)
duo.save(os.path.join(dos, "comparaison.png"))

H = 480
a, b = masques["face"]
pa, pb = masques["profil_droit"]


def largeur(m, y0, y1):
    p, q = bornes(m, y0, y1)
    return (q - p) / H


def tronc(m, y):
    """largeur du plein qui contient l'axe, à la ligne y"""
    l = m[y]
    c = 415
    g = c
    while l[g]:
        g -= 1
    d = c
    while l[d]:
        d += 1
    return (d - g - 1) / H


def entrejambe(m):
    return max((488 - min(y for y in range(260, 400) if not m[y, x])) / H for x in range(405, 432) if not m[330, x]) if any(not m[330, x] for x in range(405, 432)) else 0


print(f"{'mesure':26s} cible  image  modele")
for n, cible, f in [
    ("envergure", 1.05, lambda m, p: largeur(m, 0, 512)),
    ("largeur aux epaules", .76, lambda m, p: largeur(m, 60, 160)),
    ("profondeur de profil", .44, lambda m, p: largeur(p, 60, 400)),
    ("taille", .26, lambda m, p: min(tronc(m, y) for y in range(215, 245))),
    ("entrejambe", .37, lambda m, p: entrejambe(m)),
    ("bas du poing droit", .16, lambda m, p: (488 - np.where(m[:430, 170:255].any(1))[0].max()) / H),
    ("bas du poing gauche", .20, lambda m, p: (488 - np.where(m[:430, 595:660].any(1))[0].max()) / H),
    ("ecart des pieds", .69, lambda m, p: largeur(m, 455, 490)),
]:
    print(f"{n:26s} {cible:.2f}   {f(a, pa):.3f}  {f(b, pb):.3f}")
