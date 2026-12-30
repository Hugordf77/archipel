"""Butte de roche, de terre et d'herbe sous le buffle, pour le rendu de présentation (ne part pas dans le jeu)."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from champ import *  # noqa: E402, F403

if __name__ == "__main__":
    n = 420
    x, y = np.meshgrid(np.linspace(-2.6, 2.6, n), np.linspace(-1.9, 2.2, n), indexing="ij")
    P = np.stack([x, y, 0 * x], -1).reshape(-1, 3)
    pied = np.min([np.hypot(P[:, 0] - s * .45, P[:, 1] + .06) for s in (-1, 1)], 0)
    b = .10 * fbm(P, 1.6, 3) + .045 * np.abs(bruit(P, 5, 4)) - .06 * np.clip(bruit(P, 2.6, 5) - .2, 0, 1)
    z = (b - .02) * lisse(.24, .55, pied) - .004 - .16 * np.maximum(np.hypot(P[:, 0] / 1.5, P[:, 1] / 1.2) - .8, 0) ** 1.6
    v, f, _ = nappe((P + np.c_[0 * z, 0 * z, z]).reshape(n, n, 3))
    v = facettes(v, f, .16, .9, 6, .08)
    c = peint(v, f, hexa("#5d4a3e") + (hexa("#75614f") - hexa("#5d4a3e")) * lisse(-.3, .4, bruit(v, 3, 7))[:, None], .4, .5, .25, 8, 6, None, 6)
    r = np.random.default_rng(4)
    ps = [piece("sol", v, f, c, .95, 0, "sol", "sol")]
    k = []
    while len(k) < 34:
        q = np.array([r.uniform(-1.7, 1.7), r.uniform(-1.1, 1.0)])
        if min(np.hypot(q[0] - s * .45, q[1] + .1) for s in (-1, 1)) > .34:
            k.append(q)
    touffes = []
    for q in k:
        m = r.integers(16, 30)
        a, e = r.uniform(0, 2 * np.pi, m), r.uniform(.2, 1.05, m)
        i = ((v[:, :2] - q) ** 2).sum(1).argmin()
        d = np.stack([np.cos(a) * e, np.sin(a) * e, np.ones(m)], 1)
        w, g, t, _ = meches(v[i] + np.stack([np.cos(a), np.sin(a), 0 * a], 1) * .018, d, r.uniform(.06, .13), .0085, .12, int(r.integers(1e6)), 6, .3, .1, np.stack([np.cos(a), np.sin(a), 0 * a], 1))
        touffes.append(piece("t", w, g, hexa("#4b4f26") + (hexa("#a39a48") - hexa("#4b4f26")) * (t ** 1.2)[:, None], .7, 0, "sol", "tissu"))
    ps.append(soude("herbe", touffes))
    range_("socle", ps)
