"""Château, étapes 0 et 1 : cale les caméras des quatre vues et les volumes de volumes.py sur la référence (sans Blender).

Usage : python3 calage.py [iterations]. Écrit captures/blender/chateau/etape1/calage.json et les planches de contrôle.

La planche de référence n'est pas un objet unique vu sous quatre angles : la vue b reprend le haut de la vue a au pixel
près alors que son portail est décalé de 50 px. La vue de face (a) commande donc largeurs et hauteurs (poids fort, repères
de pointes) ; les vues b, c et d ne donnent que la profondeur (poids faible).
Caméra d'une vue : azimut (degrés, vers +X), plongée (degrés), échelle (px par mètre à la cible), u0, v0 (pixel de la
cible (0, 0, 60 m)), distance (m).
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.spatial import ConvexHull, QhullError

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
import volumes as V  # noqa: E402

RACINE = os.path.abspath(os.path.join(ICI, '../../../..'))
REF = os.path.join(RACINE, 'captures/blender/chateau/reference')
SORTIE = os.path.join(RACINE, 'captures/blender/chateau/etape1')
K = 0.5  # résolution de travail (moitié)
ZC = 60.0

# vue : (poids, ligne de coupe : la montagne est ignorée sous cette ligne, caméra initiale)
VUES = {
    'a': (3.0, 470, [-6, -5, 2.86, 332, 323.6, 865]),
    'b': (1.0, 465, [6, 13.6, 2.65, 329.7, 312.7, 529]),
    'c': (1.0, 455, [-76, -5, 2.95, 348.5, 310.8, 251]),
    'd': (1.0, 455, [74.8, -2.3, 2.8, 316.3, 309.3, 1004]),
}
# bornes d'azimut : b montre le portail, l'escalier descend vers la gauche ; c et d sont des vues de côté. Le château
# étant symétrique, une vue à +θ et sa jumelle à -θ donnent la même profondeur : seul compte l'avant ou l'arrière.
AZIMUTS = {'a': (-12, 12), 'b': (5, 45), 'c': (-115, -40), 'd': (40, 130)}
# repères de pointes (pixels de la vue) et volume correspondant ; relevés par la détection des cônes d'ardoise
REPERES = {
    'a': {'GT': (330, 50), 'TPG': (214.8, 315), 'TPD': (465.9, 332), 'TCG': (168, 367), 'TCD': (515, 383),
          'TLGav': (279.5, 226), 'TLDav': (383, 230), 'T2D': (413, 270)},
    'b': {'GT': (331, 49)}, 'c': {'GT': (335, 35)}, 'd': {'GT': (329.5, 38)},
}


def cible(v):
    a = np.asarray(Image.open(os.path.join(REF, f'vue_{v}.png')).convert('RGB')).astype(int)
    m = a.max(2) > 30
    rouge = (a[..., 0] > 110) & (a[..., 0] > 1.7 * a[..., 1]) & (a[..., 0] > 1.7 * a[..., 2])
    m = ndimage.binary_fill_holes(ndimage.binary_opening(m & ~rouge, iterations=2))
    m[VUES[v][1]:] = False
    return m


def projette(P, cam):
    th, ph, s, u0, v0, D = cam
    th, ph = np.radians(th), np.radians(ph)
    f = -np.array([np.sin(th) * np.cos(ph), -np.cos(th) * np.cos(ph), np.sin(ph)])
    r = np.array([np.cos(th), np.sin(th), 0.0])
    up = np.cross(r, f)
    C = np.array([0, 0, ZC]) - D * f
    q = P - C
    z = q @ f
    return np.stack([u0 + s * D * (q @ r) / z, v0 - s * D * (q @ up) / z], -1)


def rendu(vol, cam, taille, k=K):
    im = Image.new('L', (round(taille[1] * k), round(taille[0] * k)))
    d = ImageDraw.Draw(im)
    for _, P in vol:
        q = projette(P, cam) * k
        try:
            h = ConvexHull(q)
        except QhullError:
            continue
        d.polygon([tuple(q[i]) for i in h.vertices], fill=1)
    return np.asarray(im) > 0


class Calage:
    def __init__(self):
        self.pleine = {v: cible(v) for v in VUES}
        self.cible = {v: np.asarray(Image.fromarray(m).resize((round(m.shape[1] * K), round(m.shape[0] * K)))) > 0
                      for v, m in self.pleine.items()}
        self.coupe = {v: round(VUES[v][1] * K) for v in VUES}

    def ecarts(self, x, cams):
        vol, pointes = V.primitives(x)
        res = {}
        for v in VUES:
            m = rendu(vol, cams[v], self.pleine[v].shape)
            m[self.coupe[v]:] = False
            t = self.cible[v]
            rep = [np.hypot(*(projette(np.array(pointes[n]), cams[v]) - np.array(uv))) for n, uv in REPERES[v].items()]
            res[v] = ((m ^ t).sum() / t.sum(), (m & t).sum() / (m | t).sum(), rep)
        return res

    def cout(self, x, cams):
        c = 0
        for v, (xor, _, rep) in self.ecarts(x, cams).items():
            c += VUES[v][0] * xor + 3e-4 * sum(min(d, 30) ** 2 for d in rep)
        return c


def anneal(cal, x, cams, n, libres, graine, t0=1.0):
    g = np.random.default_rng(graine)
    c = cal.cout(x, cams)
    pas_cam = np.array([2.0, 1.0, .03, 3.0, 3.0, 40.0])
    for i in range(n):
        t = t0 * (1 - i / n) + .02
        x2, cams2 = x.copy(), {k: list(v) for k, v in cams.items()}
        if 'cam' in libres and (g.random() < .35 or 'vol' not in libres):
            v = list(VUES)[g.integers(len(VUES))]
            j = g.integers(6)
            cams2[v][j] += g.normal() * pas_cam[j] * t
            cams2[v][5] = float(np.clip(cams2[v][5], 150, 3000))
            cams2[v][1] = float(np.clip(cams2[v][1], -12, 25))
            cams2[v][0] = float(np.clip(cams2[v][0], *AZIMUTS[v]))
        else:
            j = g.integers(len(x))
            x2[j] = np.clip(x2[j] + g.normal() * (V.HAUT[j] - V.BAS[j]) * .05 * t, V.BAS[j], V.HAUT[j])
        c2 = cal.cout(x2, cams2)
        if c2 < c or g.random() < np.exp((c - c2) / (.004 * t)):
            x, cams, c = x2, cams2, c2
        if i % 500 == 0:
            print(i, round(c, 4), flush=True)
    return x, cams, c


def planche(cal, x, cams, chemin):
    vol, _ = V.primitives(x)
    cases = []
    for v in VUES:
        t = cal.pleine[v]
        m = rendu(vol, cams[v], t.shape, 1)
        m[VUES[v][1]:] = False
        ref = np.asarray(Image.open(os.path.join(REF, f'vue_{v}.png')).convert('RGB')).copy()
        ref[VUES[v][1]] = [255, 255, 0]
        e = np.zeros(t.shape + (3,), np.uint8)
        e[t & m] = (200, 200, 200)
        e[t & ~m] = (230, 40, 40)
        e[m & ~t] = (40, 90, 240)
        cases.append(np.hstack([ref[:599], e[:599]]))
    Image.fromarray(np.vstack([np.hstack(cases[:2]), np.hstack(cases[2:])])).save(chemin)


def main():
    os.makedirs(SORTIE, exist_ok=True)
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 6000
    cal = Calage()
    x = V.INIT.copy()
    cams = {v: list(c[2]) for v, c in VUES.items()}
    if n:
        x, cams, c = anneal(cal, x, cams, n // 4, {'cam'}, 1)
        x, cams, c = anneal(cal, x, cams, n, {'cam', 'vol'}, 2)
        x, cams, c = anneal(cal, x, cams, n // 2, {'cam', 'vol'}, 3, t0=.3)
    res = cal.ecarts(x, cams)
    rep_a = res['a'][2]
    sortie = {
        'cameras': cams,
        'params': dict(zip(V.NOMS, map(float, x))),
        'mesures': {v: {'iou': round(float(r[1]), 4), 'reperes_px': [round(float(d), 1) for d in r[2]]} for v, r in res.items()},
        'reperes_a': {'moyenne_px': round(float(np.mean(rep_a)), 2), 'max_px': round(float(np.max(rep_a)), 2)},
    }
    json.dump(sortie, open(os.path.join(SORTIE, 'calage.json'), 'w'), indent=1, ensure_ascii=False)
    planche(cal, x, cams, os.path.join(SORTIE, 'calage_ecarts.png'))
    print(json.dumps(sortie['mesures'], ensure_ascii=False), sortie['reperes_a'])


if __name__ == '__main__':
    main()
