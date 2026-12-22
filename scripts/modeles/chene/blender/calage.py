"""Chêne, étape 1 : ajuste les lobes de feuillage aux 4 silhouettes de l'image (recherche aléatoire, graine fixe).

Usage : python3 calage.py <reference.jpg> <lobes.json>. Les six masses du brief gardent leur centre et leur taille.
"""
import json, sys
import numpy as np
import cotes as C
from reference import vue, etiquettes, FOND, ECORCE, FEUILLE

PPM = 12
L, H = round(C.CADRE_L * PPM), round(C.CADRE_H * PPM)
U, Z = np.meshgrid((np.arange(L) + .5) / PPM - C.CADRE_L / 2, C.MI_HAUTEUR + C.CADRE_H / 2 - (np.arange(H) + .5) / PPM)
# Axes (droite de l'image, profondeur vers le fond) de chaque vue
AXES = {'face': ((1, 0), (0, 1)), 'profil_gauche': ((0, -1), (1, 0)), 'arriere': ((-1, 0), (0, -1)), 'profil_droit': ((0, 1), (-1, 0))}
POIDS = {'face': 1.6, 'profil_gauche': 1.0, 'arriere': .8, 'profil_droit': 1.0}


def ellipse(v, x, y, z, rx, ry, rz):
    (ux, uy), (px, py) = AXES[v]
    u, p = x * ux + y * uy, x * px + y * py
    ru, rp = abs(rx * ux) + abs(ry * uy), abs(rx * px) + abs(ry * py)
    k = C.DISTANCE / (C.DISTANCE + p)
    d = ((U - u * k) / (ru * k)) ** 2 + ((Z - C.MI_HAUTEUR - (z - C.MI_HAUTEUR) * k) / (rz * k)) ** 2
    return np.where(d < 1, p - rp * np.sqrt(np.clip(1 - d, 0, 1)), 99.)


def main(ref, sortie):
    cible = {v: etiquettes(np.asarray(vue(ref, v, PPM))) for v in AXES}
    bois = {v: np.min([ellipse(v, *p[:3], p[3], p[3], p[3]) for t in C.tiges().values() for p in C.spline(t, .12)], 0) for v in AXES}
    noms = [l[0] for l in C.LOBES]
    fils = np.array([p[:3] for b in C.BRANCHES.values() for p in C.spline(b, .2)])
    pointes = np.array([b[-1][:3] for b in C.BRANCHES.values()])
    P = np.array([l[1:] for l in C.LOBES], float)
    cartes = {v: np.array([ellipse(v, *p) for p in P]) for v in AXES}

    visibles = np.min([ellipse('face', *p[:3], p[3], p[3], p[3]) for b, (a, z, h) in C.VISIBLES.items()
                       for p in C.spline(C.BRANCHES[b], .1) if a < p[0] < z and p[2] < h], 0)

    def cout(P, cartes):
        s = 0
        for v in AXES:
            f = cartes[v].min(0)
            e = np.where((f > 90) & (bois[v] > 90), FOND, np.where(f < bois[v], FEUILLE, ECORCE))
            t = cible[v]
            s += POIDS[v] * (((e > 0) != (t > 0)).sum() + .5 * ((e != t) & (e > 0) & (t == FEUILLE)).sum() + 1.6 * ((e == FEUILLE) & (t == ECORCE)).sum())
        s += 7 * ((visibles < 90) & (cartes['face'].min(0) < visibles)).sum()
        for m, (cx, cz, l, h) in C.MASSES.items():
            q = P[[n == m for n in noms]]
            ecarts = [(q[:, 0] - q[:, 3]).min() - cx + l / 2, (q[:, 0] + q[:, 3]).max() - cx - l / 2,
                      (q[:, 2] - q[:, 5]).min() - cz + h / 2, (q[:, 2] + q[:, 5]).max() - cz - h / 2]
            s += 900 * sum(max(0, abs(e) - .04) for e in ecarts)
        for lo, hi, val, d in ((0, 3, -C.LARGEUR / 2, -1), (0, 3, C.LARGEUR / 2, 1), (1, 4, -C.PROFONDEUR / 2, -1), (1, 4, C.PROFONDEUR / 2, 1)):
            b = (P[:, lo] + d * P[:, hi])
            s += 900 * abs((b.min() if d < 0 else b.max()) - val)
        # lobes ni plats ni allongés : ils doivent rester des bouquets
        r = P[:, 3:]
        s += 1500 * (np.clip(r / r.mean(1, keepdims=True) - 1.3, 0, None) + np.clip(.72 - r / r.mean(1, keepdims=True), 0, None)).sum()
        # chaque lobe tient à une branche, et chaque bout de branche finit dans un lobe
        d = np.sqrt((((pointes[None] - P[:, None, :3]) / r[:, None]) ** 2).sum(2))
        s += 250 * np.clip(np.sqrt((((fils[None] - P[:, None, :3]) / r[:, None]) ** 2).sum(2)).min(1) - .75, 0, None).sum()
        s += 120 * np.clip(d.min(0) - .9, 0, None).sum()
        return s

    g = np.random.default_rng(7)
    c = debut = cout(P, cartes)
    N = 40000
    for i in range(N):
        t = 1 - i / N
        k = g.integers(len(P))
        q = P[k].copy()
        a = g.random(6) < .5
        q += a * g.normal(0, .04 + .3 * t, 6)
        q[3:] = np.clip(q[3:], .38, 1.35)
        neuf = {v: cartes[v].copy() for v in AXES}
        for v in AXES:
            neuf[v][k] = ellipse(v, *q)
        Q = P.copy(); Q[k] = q
        cq = cout(Q, neuf)
        if cq < c or g.random() < np.exp((c - cq) / (25 * t * t + .01)):
            P, cartes, c = Q, neuf, cq
        if i % 8000 == 0:
            print(i, round(c))
    print('coût', round(debut), '->', round(c))
    json.dump([[n, *map(lambda x: round(float(x), 3), p)] for n, p in zip(noms, P)] + [list(r) for r in C.RETOUCHES], open(sortie, 'w'), indent=0)


main(*sys.argv[1:3])
