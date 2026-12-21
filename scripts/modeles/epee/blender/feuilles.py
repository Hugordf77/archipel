"""Feuilles : limbe épais, galbé autour de la nervure, pointe qui retombe, tige plantée dans le rameau."""
import numpy as np

from atelier import objet, tour
from champ import courbe, lisse
from cotes import FEUILLES, PX, TIGES, pt
from garde import axes
from usure import pose


def limbe(base, pointe, largeur, roulis, graine=0, n=45, m=90):
    """Anneaux d'une feuille fermée (dessus et dessous), de la base à la pointe : nervures creusées dessus, saillantes dessous."""
    al = np.random.default_rng(300 + graine)
    a, b = pt(*base), pt(*pointe)
    d = b - a
    lon = np.linalg.norm(d)
    d /= lon
    n0 = np.array([0, -1.0, 0]) - d * -d[1]
    n0 /= np.linalg.norm(n0)
    t = np.linspace(0, 1, m)
    r = np.radians(roulis + al.uniform(-16, 16) * (t - .3))  # chaque feuille se vrille à sa façon
    nor = n0 * np.cos(r)[:, None] + np.cross(d, n0) * np.sin(r)[:, None]
    trav = np.cross(nor, d)
    w = largeur / PX / 2 * np.clip(np.sin(np.pi * t ** .78), 0, None) ** .85 * (1 - .18 * t) + .00015
    u = np.sin(np.linspace(-1, 1, n) * np.pi / 2)  # lignes plus serrées vers le bord
    q = np.abs(u)[None]
    fleche = al.uniform(.07, .13) * np.sin(np.pi * t) - al.uniform(.0, .10) * t ** 3
    vague = al.uniform(.012, .028) * np.sin(2 * np.pi * (t * al.uniform(1.6, 2.6) + al.random()))
    axe = a + d * (lon * t)[:, None] + nor * (lon * fleche)[:, None]
    galbe = al.uniform(.20, .34) * q * w[:, None] + lon * vague[:, None] * q ** 2 * np.sign(u)[None] * np.minimum(1, w / w.max() * 1.5)[:, None]
    plein = np.minimum(1, w / w.max() * 1.6)[:, None]
    nb = al.integers(6, 8)
    ph = (t[:, None] * nb - q * .34 * nb * largeur / PX / lon * 1.6 + np.where(u > 0, .5, 0)[None]) % 1  # nervures obliques, alternées
    nerv = np.clip(1 - np.abs(ph - .5) / .13, 0, 1) ** 1.5 * lisse(0, .10, q) * lisse(1, .80, q) * lisse(.97, .85, t)[:, None]
    coeur = np.exp(-((q * w[:, None]) / (largeur / PX * .035)) ** 2) * lisse(1, .9, t)[:, None]
    gonfle = np.sin(np.pi * ((ph + .5) % 1)) * np.sin(np.pi * q)
    ep = .00036 * np.sqrt(np.clip(1 - .80 * u ** 2, 0, 1))[None] * plein + .00010
    haut = ep + plein * (.00016 * gonfle - .00017 * nerv - .00030 * coeur)
    bas = ep + plein * (.00016 * nerv + .00034 * coeur) - plein * .00010 * gonfle
    plan = axe[:, None] + trav[:, None] * (w[:, None] * u[None])[..., None]
    dessus, dessous = plan + nor[:, None] * (galbe + haut)[..., None], plan + nor[:, None] * (galbe - bas)[..., None]
    veine = np.broadcast_to(np.clip(nerv * .6 + coeur, 0, 1), w.shape + u.shape)
    bord = np.broadcast_to(q, w.shape + u.shape)
    faces = [np.concatenate([v, v[:, ::-1]], 1)[:, ::-1] for v in (veine, bord)]
    return np.concatenate([dessus, dessous[:, ::-1]], 1)[:, ::-1], *faces


def tiges(g):
    """Tiges dans le champ du bois : du rameau le plus proche jusqu'à l'intérieur du limbe."""
    ax = axes()
    for nom, (base, pointe, *_rest) in FEUILLES.items():
        a, b = pt(*base), pt(*pointe)
        if nom in TIGES:
            c = [[*pt(x, y, p), r / PX, r / PX] for x, y, p, r in TIGES[nom]]
        else:
            q = ax[np.argmin(np.linalg.norm(ax - a, axis=1))]
            c = [[*q, 1.0 / PX, 1.0 / PX], [*(a * .6 + q * .4), .9 / PX, .9 / PX]]
        c.append([*(a + (b - a) * .10), .75 / PX, .75 / PX])
        g.tube(courbe(c, .0008) if len(c) > 2 else c, None, k=.0012)


def construire(col, mat):
    objs = []
    for i, (nom, f) in enumerate(FEUILLES.items()):
        anneaux, veine, bord = limbe(*f, graine=i)
        p, q, t = tour(anneaux)
        o = objet(col, "epee_feuille_" + nom, p, q, mat, t)
        for n, v in (("veine", veine), ("bord", bord)):
            pose(o, n, np.r_[v.ravel(), 0, 0])
        objs.append(o)
    return objs
