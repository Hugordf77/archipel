"""Peinture des animaux : cartes de travail, sens du poil, matières communes (œil, sabots, cuir, laiton) et écriture des textures.
Tout est calculé point par point dans l'espace du modèle : aucune couture visible. Les peintures (peint_<animal>.py) complètent les
tableaux C (couleur), H (hauteur du relief, m), R (rugosité), MET (métal), tache, detail et duvet, puis appellent finit()."""
import importlib
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import bpy
import numpy as np

import champ as ch
from champ import bruit, lisse

F = np.float32
_a = sys.argv[sys.argv.index("--") + 1:]
an, SORTIE = importlib.import_module(_a[0]), os.path.abspath(_a[1])
T0 = time.time()
d = np.load(os.path.join(SORTIE, "cartes.npz"))
couvert, MAT = d["couvert"], d["matiere"]
n = couvert.shape[0]
ij = np.flatnonzero(couvert)
P, N = d["position"].reshape(-1, 3)[ij].astype(F), d["normale"].reshape(-1, 3)[ij].astype(F)
M, AO, REL = MAT.ravel()[ij], d["occlusion"].ravel()[ij].astype(F), d["relief"].reshape(-1, 3)[ij].astype(F) * 2 - 1
N /= np.maximum(np.linalg.norm(N, axis=1), 1e-6)[:, None]
x, y, z = P.T
ax = np.abs(x)


def dit(*a):
    print("BETE %4.0f s" % (time.time() - T0), *a, flush=True)


def hexa(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], F)


def norme(v):
    return v / np.maximum(np.linalg.norm(v, axis=1), 1e-6)[:, None]


def melange(a, b, t):
    t = np.asarray(t, F)[:, None]
    return a * (1 - t) + b * t


PEAU = np.flatnonzero((M == 0) | (M == 6))
C, H, R, MET = np.zeros((len(P), 3), F), np.zeros(len(P), F), np.full(len(P), .7, F), np.zeros(len(P), F)
tache, detail, duvet = np.zeros(len(P), F), np.full(len(P), .5, F), np.zeros(len(P), F)


def couche(flux):
    """Sens du poil : couché sur la peau, un peu ondulé."""
    f = norme(flux) + .26 * np.stack([bruit(P, 9, k) for k in (1, 2, 3)], 1) + .12 * np.stack([bruit(P, 31, k) for k in (4, 5, 6)], 1)
    return norme(f - N * (f * N).sum(1)[:, None])


def poil(flux, freq, longueur, pas, graine):
    """Bruit étiré le long du poil, sur `longueur` (m) ; ramené à moyenne 0, écart 1."""
    r = np.zeros(len(P), F)

    def lot(g):
        t = np.zeros(len(g), F)
        for k in np.linspace(-.5, .5, pas):
            t += bruit(P[g] + flux[g] * F(k * longueur), freq, graine) * (1 - abs(k))
        r[g] = t
    with ThreadPoolExecutor(3) as e:
        list(e.map(lot, np.array_split(PEAU, 24)))
    v = r[PEAU]
    r[PEAU] = (v - v.mean()) / v.std()
    return r


def paves(p, taille, graine):
    """Distances aux deux germes les plus proches (Worley) : (f1, f2 − f1) en cellules."""
    q = p / F(taille)
    b = np.floor(q).astype(np.int64)
    a1, a2 = np.full(len(p), 9, F), np.full(len(p), 9, F)
    for i in range(-1, 2):
        for j in range(-1, 2):
            for k in range(-1, 2):
                c = b + (i, j, k)
                h = (c[:, 0] * 73856093 ^ c[:, 1] * 19349663 ^ c[:, 2] * 83492791 ^ graine * 7919) & 0x7fffffff
                g = np.stack([(h * m % 1000003) / 1000003 for m in (16807, 48271, 69621)], 1).astype(F)
                e = np.linalg.norm(c + g - q, axis=1).astype(F)
                a2 = np.where(e < a1, a1, np.minimum(a2, e))
                a1 = np.minimum(a1, e)
    return a1, a2 - a1


def finit():
    """Œil, sabots, cuir, laiton, puis relief et textures."""
    global REL, AO
    oe = np.stack([ax, y, z], 1) - an.OEIL.centre.astype(F)
    g = np.flatnonzero(M == 1)
    v = (oe[g] / an.OEIL.rayon) @ an.OEIL.haut.astype(F)
    C[g] = melange(np.tile(hexa("#070506"), (len(g), 1)), hexa("#1c1210"), .7 * lisse(.0, -.8, v))
    R[g], H[g] = .05, 0
    AO[g] = 1
    g = np.flatnonzero(M == 3)
    w = bruit(P[g] * np.array([1, .12, 1], F), 420, 83)
    c = melange(np.tile(hexa("#3f3532"), (len(g), 1)), hexa("#6b5a4d"), np.clip(.30 + .35 * bruit(P[g], 35, 84) + .4 * lisse(.03, .06, y[g]), 0, 1)) * (1 + .13 * w)[:, None]
    c = melange(c, hexa("#8b7150"), .55 * lisse(.020, .002, y[g] + .008 * bruit(P[g], 50, 85)))
    C[g], H[g], R[g] = c, .00035 * w, .52
    g = np.flatnonzero(M == 4)
    k = an.TAILLE_COLLIER
    h = (P[g] - an.COL.astype(F)) @ an.AXE.astype(F) / k
    w = bruit(P[g], 260, 86)
    an_ = np.arctan2(P[g, 0], -((P[g] - an.COL.astype(F)) @ np.cross(an.AXE, [1., 0, 0]).astype(F)))
    c = np.tile(hexa("#3f6cae"), (len(g), 1)) * (1 + .10 * w + .12 * bruit(P[g], 24, 87))[:, None]
    use = lisse(.0165, .0205, np.abs(h)) * (.55 + .45 * bruit(P[g], 60, 88))
    c = melange(c, hexa("#9fb4cf"), .55 * np.clip(use, 0, 1))
    fil = lisse(.0016, .0008, np.abs(np.abs(h) - .0140))  # surpiqûre
    pt = fil * (np.sin(an_ * 112) > -.35)
    c = melange(c, hexa("#e9dcc0"), .9 * pt)
    C[g], R[g] = c, .60 - .12 * np.clip(use, 0, 1)
    H[g] = .00022 * w - .0006 * fil + .0011 * pt
    g = np.flatnonzero(M == 5)
    w = bruit(P[g], 55, 89)
    creux = lisse(.85, .35, AO[g])
    c = melange(np.tile(hexa("#d9a441"), (len(g), 1)), hexa("#f1cd78"), np.clip(.5 + .5 * w, 0, 1))
    c = melange(c, hexa("#6a4a22"), np.clip(.75 * creux + .10 * (bruit(P[g], 170, 90) > .45), 0, .9))
    C[g], R[g], MET[g], H[g] = c, .34 + .16 * creux + .07 * w, 1 - .5 * creux, .00025 * bruit(P[g] * np.array([1, .3, 1], F), 240, 91)
    duvet[(M != 0) & (M != 6)] = 0
    carte = np.zeros(n * n, F)
    carte[ij] = H
    carte = carte.reshape(n, n)
    pos = np.zeros((n * n, 3), F)
    pos[ij] = P
    pos = pos.reshape(n, n, 3)


    def pente(axe):
        a, b = np.roll(carte, -1, axe), np.roll(carte, 1, axe)
        l = np.linalg.norm(np.roll(pos, -1, axe) - np.roll(pos, 1, axe), axis=2)
        ok = np.roll(couvert, -1, axe) & np.roll(couvert, 1, axe) & (l < .02)
        return np.where(ok, (a - b) / np.maximum(l, 2e-4), 0).ravel()[ij]


    REL[:, 2] = np.maximum(REL[:, 2], .2)
    REL[:, 0] -= np.clip(pente(1), -.8, .8)
    REL[:, 1] -= np.clip(pente(0), -.8, .8)
    REL = norme(REL)
    AO = np.clip(AO, 0, 1) ** .85
    for nom, val in (("couleur", C), ("relief", REL * .5 + .5), ("masques", np.stack([AO, R, MET], 1)), ("robe", np.stack([tache, detail, duvet], 1))):
        ecrit(nom, val)
    dit("textures écrites")


def ecrit(nom, v):
    """Remplit le vide entre les îlots de proche en proche, puis enregistre."""
    im = np.zeros((n * n, 3), F)
    im[ij] = np.clip(v, 0, 1)
    pyr = [(im.reshape(n, n, 3), couvert[..., None].astype(F))]
    while pyr[-1][0].shape[0] > 4:
        c, w = pyr[-1]
        k = c.shape[0] // 2
        pyr.append((c.reshape(k, 2, k, 2, 3).sum((1, 3)), w.reshape(k, 2, k, 2, 1).sum((1, 3))))
    r = pyr[-1][0] / np.maximum(pyr[-1][1], 1e-6)
    for c, w in pyr[-2::-1]:
        r = np.where(w > 0, c / np.maximum(w, 1e-6), r.repeat(2, 0).repeat(2, 1))
    b = bpy.data.images.new(nom, n, n, alpha=False)
    b.colorspace_settings.name = "Non-Color"
    b.pixels.foreach_set(np.concatenate([r, np.ones((n, n, 1), F)], 2).ravel())
    b.filepath_raw, b.file_format = os.path.join(SORTIE, nom + ".png"), "PNG"
    b.save()
