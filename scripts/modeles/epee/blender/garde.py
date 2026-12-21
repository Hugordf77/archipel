"""Garde : tronc noueux fait de brins, œil du bois, branches et rameaux, fondus dans le même champ que les racines."""
import numpy as np

from champ import adoucit, courbe
from cotes import BRANCHES, BRINS, NOEUD, NOEUDS, OEIL, PX, pt, z


def ligne(l, pas=.0011, lissage=0):
    c = courbe([[*pt(x, y, p), r / PX, r / PX] for x, y, p, r in l], pas)
    return adoucit(c, lissage, pas) if lissage else c


def tronc(g):
    t = courbe(np.array([[*pt(0, y), b * .93 / PX, a * .93 / PX] for y, b, a in NOEUD]), .0015)
    g.tube(t, np.repeat([[0., -1, 0]], len(t), 0), k=0, fibre=(.05, 17, .05, 3))


def pousse(g):
    """À appeler après les racines : les brins du nœud viennent se poser dessus."""
    for i, (nom, l) in enumerate(BRANCHES.items()):
        if nom in ("G", "D"):
            g.torsade(ligne(l, .0007, lissage=.004), None, .009, 4, 1.1 if nom == "G" else -1.0, (.20, 12, .10, 31 + i), serre=.0008)
        else:
            gros = nom.startswith(("coeur", "G_aisselle"))
            g.tube(ligne(l, .0009), None, k=.008 if gros else .0035, fibre=(.07, 9, .12, 31 + i))
    for i, l in enumerate(BRINS.values()):
        g.tube(ligne(l, .00045, lissage=.004), None, k=.0009, fibre=(.15, 8, .12, 90 + 3 * i))


def pose(g, centre, regard):
    """Repère d'un nœud, posé sur la surface réelle du bois : la première matière rencontrée en venant du dehors."""
    d = np.array([regard[0], -regard[2], regard[1]], float)
    d /= np.linalg.norm(d)
    u = np.cross(d, [0, 0, 1.0])
    u /= np.linalg.norm(u)
    c = pt(*centre)
    t = np.arange(.012, -.012, -g.v / 2)
    return c + d * t[np.argmax(g.valeur(c + d * t[:, None]) < 0)], d, u, np.cross(u, d)


def anneau(c, d, u, v, ray, gros, haut, ovale=1.0, dx=0.0, dy=0.0, phase=0.0):
    """Bourrelet fermé, légèrement irrégulier ; haut : hauteur au-dessus du repère."""
    a = np.linspace(0, 2 * np.pi, 56)
    onde = 1 + .05 * np.sin(2 * a + 1 + phase) + .035 * np.sin(3 * a + phase * 2.3)
    q = c + d * haut + u * (np.cos(a) * ray * onde + dx)[:, None] + v * (np.sin(a) * ray * ovale * onde + dy)[:, None]
    return np.c_[q, np.full((56, 2), gros) * (1 + .15 * np.sin(a * 2 + .6 + phase))[:, None]]


def oeil(g):
    """Œil du bois : cavité en amande entre les brins, et au fond le moignon d'une branche morte, scié, avec ses cernes."""
    centre, regard, r = OEIL
    d = pose(g, centre, regard)[1:]
    c, d, u, v = pt(*centre), *d
    r /= PX
    bille = [[*(c + d * r * .45 + u * r * k * .12 + v * r * k * .45), r * .78, r * .78] for k in (-1, 0, 1)]
    g.creuse(bille, k=.0016)
    m = c + u * r * .16 - v * r * .02
    g.tube([[*(m - d * r * .9), r * .70, r * .70], [*(m - d * r * .62), r * .70, r * .70]], None, k=.0012, fibre=(.06, 11, 0, 301))
    for i, (ray, gros) in enumerate(((.60, .10), (.43, .075), (.29, .065), (.16, .055))):  # cernes, sur la tranche bombée
        g.tube(anneau(m, d, u, v, r * ray, r * gros, r * (-.63 + np.sqrt(.70 ** 2 - ray ** 2)), 1.04, phase=i * 1.1), None, k=r * .035)
    g.tube([[*m, r * .07, r * .07], [*(m + d * r * .09), r * .06, r * .06]], None, k=r * .03)


def noeuds(g):
    """Œil du bois, puis petits nœuds de branche : bourrelet pris dans le fil, cuvette peu profonde, cœur affleurant."""
    oeil(g)
    for n, (centre, regard, r) in enumerate(NOEUDS):
        c, d, u, v = pose(g, centre, regard)
        r /= PX
        c = c - d * r * .30
        g.tube(anneau(c, d, u, v, r, r * .42, r * .06, 1.18, phase=n), None, k=r * 1.1, fibre=(.12, 6, .5, 200 + n))
        g.creuse([[*(c + d * r * .56), r * .62, r * .62], [*(c + d * r * .63), r * .62, r * .62]], k=r * .25)
        g.tube(anneau(c, d, u, v, r * .40, r * .12, r * .01, 1.1, phase=n + 2), None, k=r * .05)
        g.tube([[*(c - d * r * .19), r * .25, r * .25], [*(c - d * r * .05), r * .2, r * .2]], None, k=r * .08)


def gaine(g):
    """Au bord du cuir, le bois se resserre et rentre dans le fourreau : aucun brin ne le perce."""
    zb = float(z(535.4))
    n = int((zb + .006 - g.o[2]) / g.v) + 1
    x = (g.o[0] + g.v * np.arange(g.n[0]))[:, None] * PX / 17.6
    y = (g.o[1] + g.v * np.arange(g.n[1]))[None] * PX / 15.6
    e = ((np.hypot(x, y) - 1) * 15.6 / PX).astype(np.float32)[..., None]
    haut = np.clip(g.o[2] + g.v * np.arange(n) - zb, 0, None).astype(np.float32)
    f, c, k = g.f[..., :n], (e - 2.2 * haut) * .5, np.float32(.0012)
    h = np.clip(k - np.abs(f - c), 0, None) / k
    f[...] = np.maximum(f, c) + h * h * k * .25
    # pied plein derrière les sillons : pas de jour entre le bois et le cuir
    np.minimum(g.f[..., :n], e + np.float32(.5 / PX) - .7 * haut * np.clip(1 - haut / .006, 0, 1), out=g.f[..., :n])


def axes():
    """Points des axes des branches, pour y attacher les feuilles."""
    return np.vstack([ligne(l, .001)[:, :3] for l in BRANCHES.values()])
