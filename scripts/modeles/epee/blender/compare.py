"""Superpose les 4 rendus à l'image et chiffre les écarts de silhouette.

Usage : python3 compare.py <reference.png> <dossier des rendus>
"""
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cotes import CADRE, PX, VUES  # noqa: E402
from mesure_image import CASES, silhouette  # noqa: E402

ref, dos = Image.open(sys.argv[1]).convert("RGB"), sys.argv[2]
larg, y0, y1 = CADRE
K = 3  # sous-pixels par pixel de l'image : c'est aussi la taille des rendus
W, H = 2 * larg * K, (y1 - y0) * K
M = {}


def bandes(m, lignes):
    """Largeur moyenne, en pixels de l'image, sur quelques lignes de l'image."""
    return np.median([np.ptp(np.where(r)[0]) + 1 for y in lignes for r in m[(y - y0) * K:(y - y0 + 1) * K] if r.any()]) / K


for nom, (_, axe, _) in VUES.items():
    x0, x1 = CASES[nom]
    s = silhouette(ref, x0, x1, K)
    a = np.zeros((H, W), bool)
    d = round((x0 - .5 - axe + larg) * K) + K // 2  # l'axe de l'épée au milieu, comme la caméra
    g, h = max(0, d), min(W, d + s.shape[1])
    a[:, g:h] = s[:, g - d:h - d]
    vue = Image.new("RGB", (W, H), (20, 20, 20))
    vue.paste(ref.crop((x0, y0, x1, y1)).resize(((x1 - x0) * K, H), 3), (d, 0))
    r = Image.open(os.path.join(dos, nom + ".png")).convert("RGBA")
    b = np.asarray(r)[..., 3] > 127
    M[nom] = (a, b)
    da, db = nd.distance_transform_edt(~a), nd.distance_transform_edt(~b)
    ca, cb = a & ~nd.binary_erosion(a), b & ~nd.binary_erosion(b)
    ec = np.r_[db[ca], da[cb]] / K / PX * 100
    print(f"{nom:13s} recouvrement {(a & b).sum() / (a | b).sum():.3f}  image seule {(a & ~b).sum() / a.sum():.3f}  modèle seul {(b & ~a).sum() / a.sum():.3f}"
          f"  écart de contour, en % de la longueur : moyen {ec.mean():.2f}, 95e centile {np.percentile(ec, 95):.2f}, maximum {ec.max():.2f}")
    o = np.full((H, W, 3), 18, "uint8")
    o[a & b], o[a & ~b], o[b & ~a] = (125, 125, 125), (235, 60, 40), (50, 120, 255)
    fond = Image.new("RGB", r.size, (58, 60, 63))
    fond.paste(r, mask=r.split()[3])
    trio = Image.new("RGB", (W * 3, H))
    for j, v in enumerate((vue, fond, Image.fromarray(o))):
        trio.paste(v, (W * j, 0))
    trio.save(os.path.join(dos, f"trio_{nom}.png"))

f, p = M["face"], M["profil"]
print(f"{'cote (en m)':34s} image   modèle  écart")
for n, v, fn in [
    ("longueur totale", f, lambda m: (np.ptp(np.where(m.any(1))[0]) + 1) / K),
    ("envergure de la garde", f, lambda m: (np.ptp(np.where(m.any(0))[0]) + 1) / K),
    ("lame, largeur en haut (l. 120-140)", f, lambda m: bandes(m, range(120, 141, 4))),
    ("lame, largeur au panneau (260-290)", f, lambda m: bandes(m, range(260, 291, 4))),
    ("ogive de la pointe (l. 48-80)", f, lambda m: bandes(m, range(48, 81, 4))),
    ("spirale, largeur (l. 345-460)", f, lambda m: bandes(m, range(345, 461, 5))),
    ("nœud, largeur (l. 518-530)", f, lambda m: bandes(m[:, 120 * K:220 * K], range(518, 531, 3))),
    ("poignée, largeur en haut", f, lambda m: bandes(m, range(545, 566, 4))),
    ("poignée, largeur en bas", f, lambda m: bandes(m, range(620, 645, 4))),
    ("pommeau avec griffes, largeur", f, lambda m: bandes(m, range(672, 689, 4))),
    ("lame, épaisseur (l. 130-240)", p, lambda m: bandes(m, range(130, 241, 8))),
    ("spirale, épaisseur (l. 345-460)", p, lambda m: bandes(m, range(345, 461, 5))),
    ("nœud, épaisseur (l. 480-520)", p, lambda m: bandes(m, range(480, 521, 5))),
    ("poignée, épaisseur", p, lambda m: bandes(m, range(550, 641, 6))),
]:
    a, b = fn(v[0]), fn(v[1])
    print(f"{n:34s} {a / PX:.3f}   {b / PX:.3f}   {(b / a - 1) * 100:+.1f} %{'   <-- plus de 3 %' if abs(b / a - 1) > .03 else ''}")
