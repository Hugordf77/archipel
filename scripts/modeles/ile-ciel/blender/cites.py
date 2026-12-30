# Plan des cités célestes (terrasses) : partagé par la sculpture du sol (sculpt.py) et la construction (batir.py)
import numpy as np
PLANS = dict(
 cite=dict(c=(5, 25), R=[214, 185, 158, 132, 106, 79], H=[14, 22, 25, 28, 31, 36], y=.80, ph=(.6, 2.1, .3)),
 cite2=dict(c=(0, 8), R=[96, 74, 53, 33], H=[16, 26, 32, 40], y=.86, ph=(2.0, .4, 1.2)))
def rayon(P, k, a): f, g, h = P['ph']; return P['R'][k] * (1 + .065 * np.sin(2 * a + f) + .04 * np.sin(3 * a + g) + .018 * np.sin(7 * a + h + k))
def bord(P, k, a, dr=0): r = rayon(P, k, a) + dr; return P['c'][0] + r * np.cos(a), P['c'][1] + r * np.sin(a) * P['y']
niveau = lambda P, k: float(sum(P['H'][:k + 1]))
def hauteur(P, X, Y):
    x, y = X - P['c'][0], (Y - P['c'][1]) / P['y']; a, r = np.arctan2(y, x), np.hypot(x, y); h = np.zeros_like(r)
    for k in range(len(P['R'])): h = h + P['H'][k] * np.clip((rayon(P, k, a) - r) / 2.5 + .5, 0, 1)
    return h
