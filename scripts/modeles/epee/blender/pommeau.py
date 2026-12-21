"""Pommeau : sphère d'ambre et racines en griffes qui sortent du cuir et l'épousent."""
import numpy as np

from atelier import objet, tour
from champ import Grille, adoucit, courbe
from cotes import AMBRE, GRIFFES, PX, pt, z


def rayon(y):
    """Distance à l'axe de la surface que suit une griffe : le col du cuir, puis la sphère."""
    x0, y0, r = AMBRE
    s = np.sqrt(np.clip(r * r - (y - y0) ** 2, 0, None))
    return s if y > y0 else np.logaddexp(s / 1.2, np.interp(y, (646, 651, 656.5), (6.4, 9.0, 12.2)) / 1.2) * 1.2


def axes():
    """Axes des griffes : position, demi-largeur, demi-épaisseur, normale."""
    x0, y0, r = AMBRE
    for l in GRIFFES:
        pts = []
        for az, y, e in l:
            a = np.radians(az)
            ha = e * .74
            rho, n = rayon(y), np.array([np.cos(a), np.sin(a), 0])
            if y > 660:                                    # sur la sphère, la griffe suit sa normale
                pente = np.clip((y - 660) / 6, 0, 1) * np.arcsin(np.clip((y - y0) / r, -1, 1))
                n = np.array([np.cos(a) * np.cos(pente), np.sin(a) * np.cos(pente), -np.sin(pente)])
            o = np.array([np.cos(a) * rho, np.sin(a) * rho, 0]) / PX + pt(x0 * min(1, max(0, (y - 655) / 10)), y)
            pts.append([*(o + n * ha * (.50 + .34 * np.clip((y - 656) / 8, 0, 1)) / PX), e / PX, ha / PX, *n])
        yield adoucit(courbe(pts, .0006), .0018, .0006)


def construire(col, mat_ambre, mat_bois, voxel=.00032):
    x0, y0, r = AMBRE
    la = np.linspace(-np.pi / 2, np.pi / 2, 98)[1:-1]
    lo = np.linspace(0, 2 * np.pi, 192, endpoint=False)
    c = pt(x0, y0)
    p = c + r / PX * np.stack([np.cos(la)[:, None] * np.cos(lo), np.cos(la)[:, None] * np.sin(lo), np.broadcast_to(np.sin(la)[:, None], (96, 192))], -1)
    v, q, t = tour(p)
    ambre = objet(col, "epee_ambre", v, q, mat_ambre, t)
    g = Grille((-.050, -.050, float(z(698))), (.050, .050, float(z(644))), voxel)
    g.tube(courbe([[*pt(0, y), a / PX, a / PX] for y, a in ((647, 11), (651, 10.2), (655, 7.4), (658, 6.2), (660.4, 4.2))], .001), None, k=0, fibre=(.05, 22, 0, 7))
    for i, k in enumerate(axes()):
        g.torsade(k[:, :5], k[:, 5:] / np.linalg.norm(k[:, 5:], axis=1)[:, None], .0022, 3, .30, (.15, 9, .04, 400 + 20 * i), serre=.0005, ame=.86, gros=.52)
    g.polit()
    # au bord du cuir, les griffes rentrent dans le col
    x, y, h = (g.o[i] + g.v * np.arange(g.n[i], dtype=np.float32) for i in range(3))
    e = ((np.hypot(x[:, None] / 14.6, y[None] / 13.5) * PX - 1) * 13.5 / PX).astype(np.float32)[..., None]
    f, c, k = g.f, (e - 1.6 * np.clip(float(z(650.2)) - h, 0, None)) * np.float32(.6), np.float32(.0010)
    d = np.clip(k - np.abs(f - c), 0, None) / k
    f[...] = np.maximum(f, c) + d * d * k * .25
    v, q = g.maille()
    return ambre, objet(col, "epee_griffes", v, q, mat_bois)
