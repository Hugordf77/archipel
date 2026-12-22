"""Cale les blocs sur les 4 silhouettes de l'image (sans Blender) et écrit calage.json.

Usage : python3 calage.py <reference.png>
Vues orthographiques. La silhouette visée est celle de la pierre : fleurs et feuilles fines sont effacées (ouverture).
D'abord l'angle et l'axe de chaque vue, puis de petits déplacements de blocs, chacun borné et freiné.
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cotes import BLOCS, PX, VUES  # noqa: E402
from roches import plans  # noqa: E402

ref = Image.open(sys.argv[1]).convert("RGB")
NOMS = list(VUES)
vues = {n: list(v[:3]) for n, v in VUES.items()}
cible = {}
for n, (_, _, _, (x, y)) in VUES.items():
    g = Image.fromarray((np.asarray(ref.crop((x, y, x + 768, y + 512))).max(2) > 26).astype("uint8") * 255)
    g = g.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MinFilter(13)).filter(ImageFilter.MaxFilter(13))
    cible[n] = np.asarray(g) > 0

corps = [plans(b) for b in BLOCS]
C = np.array([c[0] for c in corps])
P = [c[3] for c in corps]
D = np.zeros((len(P), 6))  # dx dy dz (m), échelles x y z


def contour(q):
    q = sorted(map(tuple, q))
    def demi(it):
        h = []
        for p in it:
            while len(h) > 1 and (h[-1][0] - h[-2][0]) * (p[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (p[0] - h[-2][0]) <= 0:
                h.pop()
            h.append(p)
        return h[:-1]
    return demi(q) + demi(reversed(q))


def masque(i, n, d, v=None):
    az, ax, sol = v or vues[n]
    p = C[i] + d[:3] + P[i] * (1 + d[3:])
    a = np.radians(az)
    u = ax + PX * (p[:, 0] * np.cos(a) + p[:, 1] * np.sin(a))
    w = np.minimum(sol - PX * p[:, 2], sol)
    im = Image.new("1", (768, 512))
    ImageDraw.Draw(im).polygon(contour(np.stack([u, w], 1)), fill=1)
    return np.asarray(im)


def note(m, n):
    c = cible[n]
    return (c & ~m).sum() * .8 + (m & ~c).sum()


def recouvrement(n):
    m = np.any([masque(i, n, D[i]) for i in range(len(P))], 0)
    return (m & cible[n]).sum() / (m | cible[n]).sum()


def cale_vue(n):
    best = None
    az0, ax0, sol0 = vues[n]
    angles = [az0]  # l'écartement des pieds fixe le trois-quarts à -28° ; le laisser libre fausse la pose
    for az in angles:
        m = np.any([masque(i, n, D[i], (az, 384, sol0)) for i in range(len(P))], 0)
        for dx in range(-60, 61, 2):
            for dy in (-4, -2, 0, 2, 4):
                e = note(np.roll(m, (dy, dx), (0, 1)), n)
                if best is None or e < best[0]:
                    best = (e, az, 384 + dx, sol0 + dy)
    vues[n] = list(best[1:])


print("avant", {n: round(recouvrement(n), 3) for n in NOMS})
for n in NOMS:
    cale_vue(n)
print("vues ", vues)
print("vues calées", {n: round(recouvrement(n), 3) for n in NOMS})
PAS = np.array([.03, .03, .03, .05, .05, .05])
LIM = np.array([.15, .22, .10, .18, .20, .15])
rng = np.random.default_rng(1)
for tour in range(8):
    M = {n: np.array([masque(i, n, D[i]) for i in range(len(P))]) for n in NOMS}
    S = {n: M[n].sum(0).astype(int) for n in NOMS}
    bouge = 0
    for i in rng.permutation(len(P)):
        if BLOCS[i][0].startswith(("crane", "visage", "nez", "trapeze", "dos_haut", "doigt", "pouce", "orteil", "talon")):
            continue  # la tête donne la hauteur totale ; doigts et orteils gardent leur rangement
        frein = lambda d: 260 * ((d / LIM) ** 2).sum()  # noqa: E731
        sans = {n: S[n] - M[n][i] for n in NOMS}
        e0 = sum(note(S[n] > 0, n) for n in NOMS) + frein(D[i])
        meilleur = None
        for k in range(6):
            for s in (-1, 1):
                d = D[i].copy()
                d[k] = np.clip(d[k] + s * PAS[k], -LIM[k], LIM[k])
                m = {n: masque(i, n, d) for n in NOMS}
                e = sum(note((sans[n] + m[n]) > 0, n) for n in NOMS) + frein(d)
                if e < e0 - 4:
                    e0, meilleur = e, (d, m)
        if meilleur:
            D[i], m = meilleur
            for n in NOMS:
                S[n] = sans[n] + m[n]
                M[n][i] = m[n]
            bouge += 1
    if tour == 3:
        for n in NOMS:
            cale_vue(n)
    print("tour", tour, "blocs déplacés", bouge, {n: round(recouvrement(n), 3) for n in NOMS})
json.dump({"vues": vues, "blocs": {b[0]: [round(float(x), 3) for x in D[i]] for i, b in enumerate(BLOCS)}},
          open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "calage.json"), "w"), indent=0)
for i in np.argsort(-np.abs(D / LIM).max(1))[:14]:
    print(f"  {BLOCS[i][0]:18s}", D[i].round(2))
