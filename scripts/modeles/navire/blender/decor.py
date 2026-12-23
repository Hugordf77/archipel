"""Navire médiéval : seconde feuille, 2048 x 2048. Quarts : voile au lion, voile à la fleur de lys, voile nue, puis dragon (haut, 1024 x 768,
rempli par dragon.py) et flamme (bas, 1024 x 256). Écrit decor-couleur, decor-normale, decor-orm (.png)
    blender --background --python decor.py -- <travaux>
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atlas as A  # noqa: E402

N, Q = 2048, 1024
VOILE = {'lion': (0, 0), 'lys': (Q, 0), 'nue': (0, Q)}
DRAGON, FLAMME = (Q, Q, Q, 768), (Q, Q + 768, Q, 256)
FLAMME_M = 6.7  # longueur de la flamme sur la feuille, en hauteurs de flamme


def uv(x, y):
    return x / N, 1 - y / N


def fabrique():
    import emblemes as E
    B, pas, lin, mele = A.bruit, A.pas, A.lin, A.mele
    c, h = np.zeros((N, N, 3), np.float32), np.zeros((N, N), np.float32)
    orm = np.zeros((N, N, 3), np.float32) + np.array([1, .9, 0], np.float32)
    Y, X = np.mgrid[0:Q, 0:Q].astype(np.float32) + .5
    cr = lambda *a, **k: B(*a, **k)[:Q, :Q]
    # --- toile : seize laizes cousues, deux bandes de ris, taches, plis
    tis, tac, gra, fin = cr(.05, .05, 40, 3), cr(1.1, 1.1, 41, 4), cr(.35, .9, 42, 4), cr(.012, .012, 43, 1)
    x = X + 1.2 * cr(.05, 1.0, 44, 2)
    lz = np.floor(X / 64)
    ton = np.random.default_rng(6).normal(0, .035, 17)[lz.astype(int)]
    co = np.abs((x + 32) % 64 - 32)
    bas = lambda y, l: np.abs(Y + 1.5 * tac - y) - l
    toile = np.broadcast_to(lin('#d6bf96'), (Q, Q, 3)) * (1 + ton + .05 * tac + .035 * gra + .03 * tis + .025 * fin)[..., None]
    toile = mele(pas(tac + .5 * gra, .9, 2.6) * .42, toile, '#96764c')
    toile = mele(pas(gra + .4 * tis, 1.1, 2.5) * .25, toile, '#e0d3b4')
    bord = np.minimum(np.minimum(X, Q - X), np.minimum(Y, Q - Y))
    toile = mele(pas(bord + 10 * tac, 60, 0) * .45, toile, '#7a6242')
    toile = mele(pas(bord, 13, 11) * .3, toile, '#a48c64')
    cout = np.maximum(pas(np.abs(co - 3.2), 1.3, .3) * (.5 + .5 * ((Y // 5) % 2)), pas(co, 1.4, .2) * .8)
    ht = pas(co, 6, 4) * 1.6 - pas(co, 1.6, .2) * 1.5
    for y in (150, 262):
        b = bas(y, 7)
        cout = np.maximum(cout, pas(np.abs(b), 1.4, .3) * .75)
        ht = ht + pas(b, 1.5, -1) * 1.8
        # garcettes : petits œillets
        oe = np.hypot((X % 64) - 32, Y + 1.5 * tac - y)
        cout = np.maximum(cout, pas(oe, 4.2, 3) * .9)
    toile = mele(cout * .55, toile, '#5c472d')
    ang = np.arctan2(Y + 40, X - Q / 2)
    plis = cr(.35, 1.6, 45, 3) * 2.2 + np.sin(ang * 34 + tac) * 2.0 * pas(Y, 420, 0) + cr(.9, .22, 46, 3) * 1.3 * pas(Y, 500, 1000)
    ht = ht + plis * 1.4 + tis * .25 + fin * .12
    cre = 1 - .16 * pas(plis, -.6, -4.5) - .22 * cout
    peint = cr(.2, .5, 57, 5)
    use = np.clip(pas(peint + .5 * tis, .95, 2.1) * .45 + pas(co, 3.5, 1) * .22, 0, 1)
    for nom, (qx, qy) in VOILE.items():
        t = toile
        if nom != 'nue':
            tr, tl, w = ([[(x, y, r * 1.1 + .001) for x, y, r in l] for l in E.LION], [[(x, y, r * 1.35) for x, y, r in l] for l in E.LION_TRAITS], 690) if nom == 'lion' else (E.LYS, E.LYS_TRAITS, 560)
            hh = w * 1.06 if nom == 'lion' else w
            x0 = (Q - w) / 2 + (10 if nom == 'lion' else 0)
            m, d = E.masque(tr, Q, Q, x0, Q / 2 + hh / 2 + 25, w, hh, 1.6)
            i, _ = E.masque(tl, Q, Q, x0, Q / 2 + hh / 2 + 25, w, hh, 1.6)
            teint = np.broadcast_to(lin('#8c241c'), (Q, Q, 3)) * (1 + .13 * tac + .12 * peint + .05 * fin + ton)[..., None]
            teint = mele(pas(d, -9, -1) * .55, teint, '#4d120f')
            teint = mele(i * .9, teint, '#360b09')
            t = mele(m * (1 - use * .62), t, teint * (1 - .25 * cout[..., None]))
        c[qy:qy + Q, qx:qx + Q], h[qy:qy + Q, qx:qx + Q] = t, ht
        orm[qy:qy + Q, qx:qx + Q, 0] = cre
    # --- flamme : fleur de lys crème près du mât, liseré
    a, b, w, hh = FLAMME
    Y, X = Y[:hh], X[:hh]
    s = np.s_[b:b + hh, a:a + w]
    f1, f2, f3 = B(.5, .12, 50, 4)[:hh, :Q], B(.06, .06, 51, 3)[:hh, :Q], B(1.2, .6, 52, 3)[:hh, :Q]
    f = np.broadcast_to(lin('#87201c'), (hh, w, 3)) * (1 + .12 * f1 + .05 * f2 + .1 * f3)[..., None]
    px = w / FLAMME_M  # pixels d'une hauteur de flamme, le long
    m, d = E.masque(E.LYS, w, hh, px * .22, hh * .87, px * .74, hh * .74, 1.6)
    f = mele(m * (.92 - .3 * pas(f1, .8, 2)), f, '#cdb98c')
    f = mele(pas(np.abs(d - 2), 3, 0) * .5, f, '#470f0e')
    f = mele(pas(np.minimum(Y, hh - Y), 11, 8) * .55, f, '#5a1412')
    f = mele(pas(X, 16, 12) * .8, f, '#b9a57c')
    c[s], h[s] = f, f1 * 2.2 + f2 * .3
    orm[s] = [1, .82, 0]
    return c, h, orm


def relief(h, m):
    """hauteur (mm) -> normale OpenGL ; m : mètres pour toute la feuille"""
    k = N / m / 1000
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k / 2
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k / 2
    n = np.stack([-gx, gy, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5


def srgb(c):
    return np.clip(np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, 1) ** (1 / 2.4) - .055), 0, 1)


def ecrit(t, nom, a):
    import bpy
    im = bpy.data.images.new(nom, N, N, alpha=False)
    im.pixels.foreach_set(np.dstack([a[::-1], np.ones((N, N))]).astype(np.float32).ravel())
    im.filepath_raw, im.file_format = f'{t}/{nom}.png', 'PNG'
    im.save()


if __name__ == '__main__':
    t = sys.argv[sys.argv.index('--') + 1]
    c, h, o = fabrique()
    for nom, a in (('decor-couleur', srgb(c)), ('decor-normale', relief(h, 5)), ('decor-orm', o)):
        ecrit(t, nom, a)
        print('DECOR', nom)
