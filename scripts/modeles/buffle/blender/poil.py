"""Pelage de tout le corps : poitrail et nuque, avant-bras, mains, pattes. À lancer après le torse, les bras, les poings et les jambes."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from champ import *  # noqa: E402, F403
from champ import V, lit  # noqa: E402
from corps import ARME_DIR  # noqa: E402
from cotes import *  # noqa: E402, F403


def tout():
    ps = {p["nom"]: p for m in ("torse", "bras", "poings", "jambes") for p in lit(m)}
    r, B, C = [], POIL * .85, POIL_CLAIR
    un = lambda p: np.ones(len(p))
    # poitrail et cou : long, vers le bas et le milieu ; dos : vers l'arrière et le bas
    p = ps["torse"]
    v = p["v"]
    sens = lambda q, n: np.stack([-q[:, 0] * .8, np.where(q[:, 1] > .05, .5, -.2), -un(q)], 1)
    r.append(pelage("poil_torse", v, p["f"], (v[:, 2] > 1.93), 6500, sens, .055, .0056, 101, B, C, "tronc", .5, .13, .09, .30, .4, .05))
    for s, c in ((1, "G"), (-1, "D")):
        E, K, H = (q * V(s, 1, 1) for q in (COUDE, POIGNET, POING))
        # avant-bras : le long du bras, frange plus longue derrière et au poignet
        p = ps["avantbras_" + c]
        t = unit(K - E)
        sens = lambda q, n, t=t: t + V(0, .35, 0) * (n[:, 1:2] > 0)
        r.append(pelage("poil_avantbras_" + c, p["v"], p["f"], np.ones(len(p["v"])), 17000, sens, .034, .0040, 110 + s, B, C, "avantbras_" + c, .45, .12, .08, .16, .4, .10))
        m = (p["v"] - E) @ t > np.linalg.norm(K - E) * .78
        r.append(pelage("frange_" + c, p["v"], p["f"], m, 9000, sens, .074, .0058, 114 + s, B, C, "avantbras_" + c, .65, .14, .16, .3, .4, .10))
        # main : dos de la main et phalanges, court, vers les doigts ; ni la paume ni le bout des doigts
        p = ps["poing_" + c]
        g = ARME_DIR if s < 0 else unit(V(.10, -.98, -.16))
        w = unit(H - K)
        w = unit(w - (w @ g) * g)
        n0 = np.cross(g, w)
        n0 = n0 if n0 @ V(s, 0, 0) > 0 else -n0
        q, nn = p["v"] - H, normales(p["v"], p["f"])
        dos = (q @ w < .055) & (q @ n0 > -.035) & (nn @ n0 > -.25)
        sens = lambda q_, n, w=w, n0=n0: w - .15 * n0
        r.append(pelage("poil_main_" + c, p["v"], p["f"], dos, 34000, sens, .017, .0026, 120 + s, B, C, "main_" + c, .40, .10, .05, .10, .4))
        # patte : long depuis la cheville, couché vers l'avant sur les doigts, traîne au talon
        p = ps["pied_" + c]
        v = p["v"]
        cx = v[v[:, 2] < .1, 0].mean()
        haut = v[:, 2] > .13
        av = lambda q, n, cx=cx: np.stack([(q[:, 0] - cx) * 4, np.where(q[:, 1] > .06, .7, -1.0), -.75 * un(q)], 1)
        a = pelage("a", v, p["f"], (v[:, 2] > .16) & (v[:, 2] < .27), 11000, av, .042, .0052, 130 + s, B, C, "pied_" + c, .45, .15, .12, .28, .4, .18)
        b = pelage("b", v, p["f"], (v[:, 2] > .035) & (v[:, 2] <= .18) & (v[:, 1] > -.27), 16000, av, .015, .0030, 134 + s, B, C, "pied_" + c, .35, .11, .05, .14, .4, .05)
        a = soude("poil_patte_" + c, [a, b])
        a["v"][:, 2] = np.maximum(a["v"][:, 2], .004)
        r.append(a)
    return r


if __name__ == "__main__":
    range_("poil", tout())
