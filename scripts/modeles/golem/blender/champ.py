"""Champ du corps entier (numpy) : distance aux blocs, joints, et zones où pousse la mousse."""
import numpy as np

from cotes import AXE, BLOCS, PX, SOL
from roches import plans
from sculpture import bruit

F = np.float32
TETE = ("crane", "visage", "nez")


def corps(calage):
    return {b[0]: plans(b, calage["blocs"].get(b[0])) for b in BLOCS}


def distances(cps, p, sauf=None, lim=.35):
    """Distance signée (approchée) de chaque point au bloc le plus proche, hors `sauf`."""
    f = np.full(len(p), lim, F)
    for nom, (c, n, d, s) in cps.items():
        if nom == sauf:
            continue
        pres = np.flatnonzero(((p > c + s.min(0) - lim) & (p < c + s.max(0) + lim)).all(1))
        if len(pres):
            f[pres] = np.minimum(f[pres], ((p[pres] - c) @ n.T - d).max(1))
    return f


def lisse(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def px(x, y):
    return (x - AXE) / PX, (SOL - y) / PX


# coussins de mousse : (x, y) sur la vue de face, Y en m, rayons (m), force ; relevés sur l'image
COUSSINS = [
    ((214, 206), .25, (.50, .70, .26), 1.0),   # avant-bras droit, dessus et coude
    ((176, 262), .55, (.34, .55, .50), .55),   # avant-bras droit, dehors
    ((262, 190), .20, (.28, .40, .18), .5),
    ((226, 306), .10, (.40, .55, .16), .85),   # poignet droit
    ((372, 232), -.05, (.30, .50, .14), .65),   # hanche droite
    ((470, 256), -.02, (.34, .55, .20), 1.0),  # hanche gauche
    ((398, 276), -.05, (.14, .50, .30), .6),
    ((350, 286), -.10, (.30, .50, .10), .6),
    ((334, 372), .0, (.34, .55, .20), .6),     # tibia droit
    ((330, 432), .0, (.50, .65, .14), .9),     # cheville droite
    ((512, 360), .0, (.28, .60, .18), .9),     # sous le genou gauche
    ((524, 404), .0, (.28, .60, .20), .75),
    ((530, 432), .0, (.44, .65, .16), .9),     # cheville gauche
    ((590, 204), .20, (.46, .60, .14), .9),    # coude gauche
    ((546, 246), .25, (.26, .50, .30), .6),
    ((606, 262), .10, (.44, .60, .14), .7),
    ((570, 290), .10, (.30, .50, .14), .7),
    ((500, 92), -.05, (.26, .50, .22), .8),    # entre pectoral et épaule gauches
    ((556, 108), .05, (.16, .50, .34), .55),
    ((340, 108), -.05, (.20, .45, .34), .8),   # entre épaule et pectoral droits
    ((440, 238), .35, (.60, .40, .18), .5),    # reins
    ((420, 160), .60, (.20, .40, .55), .6),    # creux du dos
]


def mousse(p, n, joint, graine=5):
    """Densité de mousse (0 à 1) : manteau des épaules, coussins et filets dans les joints, sur ce qui regarde le haut."""
    x, y, z = p.T
    nz = n[:, 2]
    b1, b2 = bruit(p.astype(F), 3.2, graine), bruit(p.astype(F), 11, graine + 1)
    # bord du manteau : plus bas à droite et dans le dos, remonté devant les pectoraux et à gauche
    bas = np.interp(x, [-1.6, -1.2, -.75, -.35, .1, .5, .9, 1.5], [3.26, 3.28, 3.28, 3.26, 3.56, 3.50, 3.50, 3.36])
    dos = lisse(.15, .6, y)
    bas = bas * (1 - dos) + dos * np.interp(x, [-1.6, -1, -.4, .1, .6, 1.0, 1.5], [3.16, 3.22, 3.32, 3.14, 3.30, 3.34, 3.55])
    m = lisse(-.07, .10, z - bas + .17 * b1 + .07 * b2) * lisse(-.45, .10, nz + .12 * b2)
    m *= 1 - .75 * lisse(.80, 1.15, x) * lisse(.30, -.10, b1)  # épaule gauche : plaques
    for (cx, cy), yy, (rx, ry, rz), k in COUSSINS:
        wx, wz = px(cx, cy)
        e = 1 - np.sqrt(((x - wx) / rx) ** 2 + ((y - yy) / ry) ** 2 + ((z - wz) / rz) ** 2)
        envie = .55 * nz + .9 * np.clip(1 - joint / .10, 0, 1) + .55 * b1 + .4 * b2 - .30
        m = np.maximum(m, k * lisse(0, .30, e) * lisse(-.05, .35, envie))
    filet = np.clip(1 - joint / .045, 0, 1) * lisse(.05, .45, b1 + .5 * b2 + .4 * nz)
    m = np.maximum(m, .55 * filet)
    # le visage et les poings restent nus
    dx = np.abs(x - px(417, 0)[0])
    m *= 1 - lisse(.36, .29, dx) * lisse(-.02, -.12, y) * lisse(3.30, 3.38, z)
    m *= 1 - lisse(.36, .30, dx) * lisse(.60, .50, y) * lisse(3.70, 3.78, z)  # le crâne se voit aussi de dos
    poing = ((x < px(300, 0)[0]) & (z < px(0, 330)[1])) | ((x > px(545, 0)[0]) & (z < px(0, 318)[1]) & (z > .6))
    return np.where(poing, m * .12, m)
