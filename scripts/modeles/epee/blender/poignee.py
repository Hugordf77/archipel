"""Poignée : fût gainé d'une vraie bande de cuir enroulée en hélice, chaque tour recouvrant le suivant, serrée par deux cols."""
import numpy as np

from atelier import objet, tour
from champ import bruit, lisse, pchip
from cotes import BANDE, COLS, POIGNEE, PX, z

P = np.array(POIGNEE, float)


def surface(a, y, saillie):
    """Point du fût à l'angle a (270° = avant) et à la ligne y, décalé vers le dehors de `saillie` pixels."""
    y2 = np.clip(y, P[0, 0], P[-1, 0])
    rx, ry = pchip(P[:, 0], P[:, 1], y2.ravel()).reshape(y2.shape), pchip(P[:, 0], P[:, 2], y2.ravel()).reshape(y2.shape)
    return np.stack([(rx + saillie) * np.cos(a) / PX, (ry + saillie) * np.sin(a) / PX, z(y)], -1)


def grain(a, y, graine, fa, fy):
    """Bruit continu autour du fût."""
    a, y = np.broadcast_arrays(a, y)
    q = np.stack([np.cos(a) * fa, np.sin(a) * fa, y * fy], -1).reshape(-1, 3)
    return bruit(q + 40, graine).reshape(a.shape)


def couture(p):
    """Quadrillage refermé dans les deux sens (col de cuir)."""
    k, n, _ = p.shape
    i, j = np.meshgrid(np.arange(k), np.arange(n), indexing="ij")
    i2, j2 = (i + 1) % k, (j + 1) % n
    return p.reshape(-1, 3), np.stack([i * n + j, i * n + j2, i2 * n + j2, i2 * n + j], -1).reshape(-1, 4)


def dehors(p, q, t):
    """Retourne les faces si le volume est négatif."""
    t = np.asarray(t, int).reshape(-1, 3)
    f = np.vstack([q[:, [0, 1, 2]], q[:, [0, 2, 3]], t])
    v = np.einsum("ij,ij->i", p[f[:, 0]], np.cross(p[f[:, 1]], p[f[:, 2]])).sum()
    return (p, q, t) if v > 0 else (p, q[:, ::-1], t[:, ::-1])


def bande():
    pas, y0, rec, ep = BANDE
    larg = pas * (1 + rec)
    haut, bas = COLS[0][1] - 5, COLS[1][0] + 5
    av = 1.5 * np.pi
    phi = np.arange(av - 2 * np.pi * (bas + larg - y0) / pas, av + 2 * np.pi * (y0 + larg - haut) / pas, np.radians(1.6))[:, None]
    v = np.r_[0, np.linspace(.01, .80, 34), np.linspace(.815, 1, 17)][None]
    onde = .55 * (bruit(np.c_[phi * 1.3, phi * 0, phi * 0 + 7], 61) - .5)[:, None]
    bord = y0 - pas * (phi - av) / (2 * np.pi) + onde          # bord bas du tour, celui qu'on voit
    y = bord - larg * (1 - v)
    a = np.broadcast_to(phi, y.shape)
    # profil : le haut passe sous le tour précédent, le bas remonte par-dessus le suivant et son bord se relève
    prof = -.95 - .45 * lisse(590, 640, y) + 1.15 * lisse(.12, .85, v) + .40 * np.sin(np.pi * np.clip((v - .2) / .8, 0, 1)) ** 1.5 + .42 * np.exp(-((v - .95) / .035) ** 2) - .5 * lisse(.975, 1.01, v)
    libre = lisse(.22, .40, v)
    plis = np.zeros_like(y)
    al = np.random.default_rng(5)
    for c in np.arange(phi[0, 0], phi[-1, 0], .42):             # plis de tension : ils partent du bord et meurent dans la bande
        c, l, f, pente = c + al.uniform(-.2, .2), al.uniform(.25, .62), al.uniform(.10, .34), al.uniform(-.5, .5)
        e = (phi - c - pente * (1 - v)) / al.uniform(.035, .075)
        plis += f * (np.exp(-(e - .9) ** 2) * .7 - np.exp(-e ** 2)) * lisse(1 - l, 1 - l * .3, v) * lisse(1.0, .93, v)
    peau = .34 * (grain(a, y, 71, 2.2, .16) - .5) + .16 * (grain(a, y, 72, 7, .45) - .5)
    s = prof + libre * (plis + peau)
    cache = np.maximum(lisse(COLS[0][1] + 1.5, COLS[0][1] - 1.5, y), lisse(COLS[1][0] - 1.5, COLS[1][0] + 1.5, y))  # écrasée sous les cols
    s = s * (1 - cache) - .9 * cache
    serre = lambda y: haut + (y - haut) * np.where(y < haut, .02, 1) + np.where(y > bas, (bas - y) * .98, 0)  # noqa: E731
    e = ep * (.55 + .45 * lisse(0, .3, v))
    return dehors(*tour(np.concatenate([surface(a, serre(y), s), surface(a, serre(y), s - e)[:, ::-1]], 1)))


def col_de_cuir(i):
    h, b, pente = COLS[i]
    a = np.linspace(0, 2 * np.pi, 240, endpoint=False)[None]
    v = np.linspace(0, 1, 44)[:, None]
    tilt = pente * np.cos(a + (0 if i == 0 else 1.2)) + .35 * (grain(a, a * 0, 81 + i, 1.6, 0) - .5)
    y0, y1 = (h + 0 * a, b + tilt) if i == 0 else (h + tilt, b + 0 * a)
    y = y0 + (y1 - y0) * v
    l1, l2 = (.75, .42) if i == 0 else (.45, .55)
    s = (.15 if i == 0 else -.55) + .30 * np.sin(np.pi * v) + l1 * np.exp(-((v - .10) / .075) ** 2) + l2 * np.exp(-((v - .92) / .06) ** 2) - .55 * (lisse(.05, -.01, v) + lisse(.95, 1.01, v))
    s = s + (.34 * (grain(a, y, 91 + i, 2.4, .2) - .5) + .16 * (grain(a, y, 93 + i, 7, .5) - .5)) * np.sin(np.pi * v) ** .5
    for k in range(9):
        c, pen, f = k * .7 + .25 * np.sin(k * 5.1), .35 * np.sin(k * 2.3), .12 + .10 * np.sin(k * 3.7) ** 2
        e = (np.angle(np.exp(1j * (a - c - pen * v)))) / .05
        s = s - f * np.exp(-e ** 2) * np.sin(np.pi * np.clip(v * 1.4 - .2 * (k % 3), 0, 1))
    A = np.broadcast_to(a, y.shape)
    q = np.concatenate([surface(A, y, s), surface(A, y, np.full_like(y, -2.2))[::-1]], 0)
    q[..., 2] = np.r_[z(y), z(y)[::-1]]
    return dehors(*couture(q), [])


def fut():
    y = np.arange(P[0, 0] + .6, P[-1, 0] - .4, 1.0)[:, None]
    a = np.linspace(0, 2 * np.pi, 96, endpoint=False)[None]
    y, a = np.broadcast_arrays(y, a)
    return dehors(*tour(surface(a, y, -1.5)[::-1]))


def construire(col, mat):
    pts, quads, tris, n = [], [], [], 0
    for p, q, t in (fut(), bande(), col_de_cuir(0), col_de_cuir(1)):
        pts.append(p)
        quads.append(q + n)
        tris.append(np.asarray(t, int).reshape(-1, 3) + n)
        n += len(p)
    return objet(col, "epee_poignee", np.vstack(pts), np.vstack(quads), mat, np.vstack(tris))
