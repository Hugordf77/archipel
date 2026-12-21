"""Épée : détoure les 4 vues de l'image de référence et relève les cotes brutes.

Usage : python3 mesure_image.py <reference.png> <dossier de sortie>
Écrit masque_<vue>.png (silhouette) et imprime les bords, ligne par ligne.
"""
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd

CASES = {"face": (10, 325), "trois_quarts": (345, 660), "profil": (690, 990), "dos": (1020, 1335)}  # colonnes de l'image
Y0, Y1 = 20, 716


def silhouette(ref, x0, x1, fin=1):
    """Écart au fond (estimé par une surface lisse sur les bords de la case), trous bouchés, ombre au sol écartée.
    `fin` : finesse du masque, en sous-pixels par pixel."""
    a = np.asarray(ref, float)[Y0:Y1, x0:x1]
    h, w, _ = a.shape
    yy, xx = np.mgrid[0:h, 0:w]
    u, v = xx / w - .5, yy / h - .5
    base = np.stack([np.ones_like(u), u, v, u * v, u * u, v * v, v ** 3, u * u * v], -1)
    libre = np.ones((h, w), bool)
    for _ in range(6):
        fond = np.stack([base @ np.linalg.lstsq(base[libre], a[..., c][libre], rcond=None)[0] for c in range(3)], -1)
        e = np.abs(a - fond).max(-1)
        libre = e < 12
    ombre = (yy > 655) & (a.max(-1) - a.min(-1) < 18) & (a.max(-1) < 70)
    e = np.where(ombre, 0, e)
    seuil = np.maximum(15, .5 * np.minimum(nd.maximum_filter(e, 5), 90))  # bord à mi-contraste : ni halo, ni bavure
    if fin > 1:  # centres des sous-pixels, comme un rendu à `fin` fois la taille
        q = np.meshgrid((np.arange(h * fin) + .5) / fin - .5, (np.arange(w * fin) + .5) / fin - .5, indexing="ij")
        e, seuil = (nd.map_coordinates(v, q, order=1, mode="nearest") for v in (e, seuil))
    m = nd.binary_closing(e > seuil, iterations=fin)
    # une fissure sombre du bois ou du cuir n'est pas du fond : le cœur vient d'un masque plus tolérant, rogné d'un pixel
    m |= nd.binary_erosion(nd.binary_fill_holes(nd.binary_closing(e > 15, iterations=2 * fin)), iterations=round(1.4 * fin))
    m = nd.binary_fill_holes(m)
    lab, n = nd.label(m, np.ones((3, 3)))
    tailles = nd.sum(m, lab, range(1, n + 1))
    return np.isin(lab, 1 + np.where(tailles >= 14 * fin * fin)[0])


if __name__ == "__main__":
    ref = Image.open(sys.argv[1]).convert("RGB")
    os.makedirs(sys.argv[2], exist_ok=True)
    for nom, (x0, x1) in CASES.items():
        m = silhouette(ref, x0, x1)
        plein = np.zeros((ref.height, ref.width), bool)
        plein[Y0:Y1, x0:x1] = m
        Image.fromarray(plein.astype("uint8") * 255).save(os.path.join(sys.argv[2], f"masque_{nom}.png"))
        ys = np.where(plein.any(1))[0]
        xs = np.where(plein.any(0))[0]
        print(nom, "y", ys.min(), ys.max() + 1, "x", xs.min(), xs.max() + 1)
        for y in list(range(36, 60, 4)) + list(range(60, 704, 12)):
            c = np.where(np.diff(np.r_[0, plein[y].astype(int), 0]))[0].reshape(-1, 2)
            print("  ", y, " ".join(f"{p}-{q}" for p, q in c))
