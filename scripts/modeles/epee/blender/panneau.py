"""Panneau gravé : plaque de métal vert logée dans le creux de la lame, une par face, décor en vrai relief (gravure.py)."""
import numpy as np

from atelier import objet, tour
from champ import lisse
from cotes import PANNEAU, PX, z
from gravure import decor
from lame import demi_epaisseur
from usure import pose



def relief(h):
    """Pixels de gravure -> relief : les traits fins gagnent en hauteur, le dos de l'oiseau reste juste sous la bordure d'acier."""
    return np.sign(h) * np.minimum(1.5 * (np.abs(h) / 2.05) ** .78, .74 * np.abs(h) + .12 * lisse(.15, .5, h))


def demi_largeur(y, jeu=.15):
    P = PANNEAU
    w = P["demi_largeur"]
    res = np.full_like(y, w)
    for yb, ye, sens in ((P["haut"], P["epaules"], 1), (P["bas"], P["bas_droit"], -1)):
        h = abs(ye - yb)
        r = (w * w + h * h) / (2 * w)
        k = (ye - y) * sens > 0
        res = np.where(k, (w - r) + np.sqrt(np.clip(r * r - (y - ye) ** 2, 0, None)), res)
    return np.maximum(res - jeu, .05)


def construire(col, mat, pas=.14):
    objs = []
    y = np.arange(PANNEAU["haut"] + .3, PANNEAU["bas"] - .3, pas)
    l = demi_largeur(y)[:, None]
    u = np.linspace(-1, 1, int(27 / pas))[None]
    v = np.linspace(1, -1, 9)[None]
    for nom, s in (("avant", -1), ("arriere", 1)):
        t = demi_epaisseur(y)[:, None] - PANNEAU["creux"] + .25
        # x de la vue concernée : au dos, la droite de la vue est le -X de l'épée
        h = relief(decor(np.broadcast_to(l * u, (len(y), u.shape[1])), y, nom))
        Z = z(y)[:, None]
        pile = lambda x, e: np.stack([x * -s / PX, np.broadcast_to(s * e / PX, x.shape), np.broadcast_to(Z, x.shape)], -1)  # noqa: E731
        p, q, tr = tour(np.concatenate([pile(l * u, t + h), pile(l * v, t - 1.2)], 1)[::-1])
        o = objet(col, "epee_panneau_" + nom, p, q, mat, tr)
        pose(o, "relief", np.r_[np.concatenate([h, np.zeros((len(y), v.shape[1]))], 1)[::-1].ravel(), 0, 0])
        objs.append(o)
    return objs
