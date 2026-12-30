"""CHÂTEAU-CITÉ, étape 2 : morceau témoin au niveau final (docs/chateau/CITE.md). Une tour d'enceinte, deux travées de
rempart à arcades et contreforts, deux maisons à colombages, le haut de la falaise. Ne touche pas au jeu.

  Blender --background --factory-startup --python cite_temoin.py -- <dossier> [vues] [échantillons] [échelle %]
Repère : axe de la tour en x = y = 0 ; le rempart part vers +X, sa face regarde -Y ; z = 0 au pied des arcades ;
chemin de ronde à 20 m, sol de la ville basse à 17,5 m. Réutilise la tour témoin (temoin.py) et ses matières.
"""
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import etape3 as E3  # noqa: E402
import modules as M  # noqa: E402
import temoin as T  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:]
DOS = os.path.abspath(ARGS[0])
P, A, O, TI, B, V, N, G, TU, CR, PO, RO, FL, VI = range(14)  # huit matières du château, puis tuile, crépi, poutre, roche, fleur, vitre
rng = np.random.default_rng(20261223)
T0 = time.time()
FACE, HAUT, VILLE, PIED = -1.4, 20.0, 17.5, -7.0  # face du rempart (y), chemin de ronde, sol de la ville, pied du mur
X0, X1 = 4.2, 57.5  # deux travées à juger, deux autres pour que la coupe sorte du cadre
MORT, LISSE = (0, 0, .5, 0), (0, 0, .5, .85)


def note(m):
    print('CITE2', round(time.time() - T0, 1), m, flush=True)


# ---------------------------------------------------------------- pierre de taille sur un plan quelconque
GAB = {}
ECLATS = 1.0


def bloc(lot, av, ar, mat=P, ton=None, cou=0.0, hum=0.0, casse=1.2, nat=1.0):
    """Pierre à face un peu bombée et arêtes épaufrées : av, ar = quatre coins (bas gauche, bas droit, haut droit,
    haut gauche) de la face vue et de la face cachée."""
    av, ar = np.asarray(av, float), np.asarray(ar, float)
    lg = np.linalg.norm(av[1] - av[0])
    nu = min(8, max(2, math.ceil(lg / .3)))
    if nu not in GAB:
        GAB[nu] = T._gabarit(nu, 2)
    F, bord = GAB[nu]
    U, W = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, 3))
    U, W = U.ravel()[:, None], W.ravel()[:, None]

    def nappe(q):
        return (q[0] * (1 - U) + q[1] * U) * (1 - W) + (q[3] * (1 - U) + q[2] * U) * W
    f, r = nappe(av), nappe(ar)
    n = np.cross(av[1] - av[0], av[3] - av[0])
    n /= np.linalg.norm(n) + 1e-9
    d = rng.uniform(0, .012) * np.sin(np.pi * U) * np.sin(np.pi * W) + rng.normal(0, .005) + rng.normal(0, .002, U.shape)
    for _ in range(rng.poisson(casse)):
        i = rng.integers(len(bord))
        p = rng.uniform(.015, .045) * ECLATS
        d[bord[i]] -= p
        d[bord[i - 1]] -= p * .35
        d[bord[(i + 1) % len(bord)]] -= p * .35
    k = len(f)
    C = np.empty((2 * k, 4))
    C[:] = (cou, hum, rng.beta(2.2, 2.2) if ton is None else ton, nat)
    lot.ajoute(np.concatenate([f + n * d, r]), F, mat, C)


def mur(lot, x0, x1, z0, z1, mat4=Matrix(), trous=(), h=(.30, .42), lg=(.45, .95), y0=0.0, y1=None, humide=PIED, coule=()):
    """Assises de blocs sur la face y = y0 (qui regarde -Y ; y1 : la face en haut, pour un fruit). trous : fonctions
    (za, zb) -> (xa, xb) ou None. coule : hauteurs des ressauts sous lesquels la pierre se tache."""
    y1 = y0 if y1 is None else y1
    n = max(1, round((z1 - z0) / (sum(h) / 2)))
    hs = rng.uniform(*h, n)
    zs = z0 + np.concatenate([[0], np.cumsum(hs * (z1 - z0) / hs.sum())])
    y = lambda z: y0 + (y1 - y0) * (z - z0) / (z1 - z0)
    j = T.JOINT / 2
    R = np.array(mat4)
    for za, zb in zip(zs, zs[1:]):
        libres = [(x0, x1)]
        for t in trous:
            q = t(za, zb)
            if q:
                libres = [s for a, b in libres for s in ((a, min(b, q[0])), (max(a, q[1]), b)) if s[1] - s[0] > .06]
        for a, b in libres:
            x = a
            while b - x > .05:
                l = rng.uniform(*lg)
                if b - x - l < lg[0] * .6:
                    l = b - x if b - x < lg[1] * 1.25 else (b - x) / 2
                q = [(x + j, y(za), za + j), (x + l - j, y(za), za + j), (x + l - j, y(zb), zb - j), (x + j, y(zb), zb - j)]
                av = [(u, v - T.CREUX, w) for u, v, w in q]
                ar = [(u, v + .06, w) for u, v, w in q]
                zm = (za + zb) / 2
                cou = sum(math.exp(-(c - zm) / 1.3) for c in coule if c > zm) * rng.uniform(.3, .9)
                bloc(lot, [R[:3, :3] @ p + R[:3, 3] for p in av], [R[:3, :3] @ p + R[:3, 3] for p in ar],
                     cou=min(1, cou), hum=math.exp(-(zm - humide) / 2.2) * .8)
                x += l


def plein(lot, x0, x1, y0, y1, z0, z1, mat4=Matrix(), mat=P, c=MORT):
    bm = M.boite(x0, x1, y0, y1, z0, z1, mat)
    bm.transform(mat4)
    lot.ajoute_bm(bm, c)


def pose(lot, bm, mat4=Matrix(), c=LISSE):
    bm.transform(mat4)
    lot.ajoute_bm(bm, c)


def trou_ogive(cx, w, zb, zs):
    """Baie en ogive équilatérale : demi-ouverture w, appui zb, naissance zs."""
    def f(za, zz):
        if zz < zb or za > zs + w * math.sqrt(3):
            return None
        z = max(za, zs)
        d = w if z <= zs else math.sqrt(max(0, 4 * w * w - (z - zs) ** 2)) - w
        return (cx - d - .02, cx + d + .02) if d > .05 else None
    return f


def claveaux(lot, cx, w, zb, zs, y, prof, ep=.5, saillie=.07, mat4=Matrix()):
    """Arc de claveaux et piédroits en vraies pierres : tableau profond de prof."""
    R = np.array(mat4)
    g = lambda ps: [R[:3, :3] @ np.array(p, float) + R[:3, 3] for p in ps]
    k = max(5, round(w * 1.05 * 2 / .42))
    for cote in (-1, 1):
        a = [(math.pi - (math.pi / 3) * i / k) for i in range(k + 1)]
        for a0, a1 in zip(a, a[1:]):
            c = cx - w + 2 * w
            pts = [(c + 2 * w * math.cos(t), zs + 2 * w * math.sin(t)) for t in (a0, a1)]
            ext = [(c + (2 * w + ep) * math.cos(t), zs + (2 * w + ep) * math.sin(t)) for t in (a0, a1)]
            if a1 == a[-1]:  # le dernier claveau monte jusqu'à l'axe : pas de trou à la clé
                ext[1] = (cx, zs + math.sqrt((2 * w + ep) ** 2 - w * w))
            q = [ext[0], pts[0], pts[1], ext[1]]
            q = [(cx + (x - cx) * (1 if cote < 0 else -1), z) for x, z in q]
            if cote > 0:
                q = [q[1], q[0], q[3], q[2]]
            bloc(lot, g([(x, y - T.CREUX - saillie, z) for x, z in q]), g([(x, y + prof, z) for x, z in q]), casse=.6)
        z, i = zb, 0
        while zs - z > .1:
            hh = min(.46, zs - z)
            if zs - z - hh < .2:
                hh = zs - z
            l = ep * (1.35 if i % 2 else .85)
            xa, xb = (cx - w - l, cx - w) if cote < 0 else (cx + w, cx + w + l)
            q = [(xa, z + .006), (xb, z + .006), (xb, z + hh - .006), (xa, z + hh - .006)]
            bloc(lot, g([(x, y - T.CREUX - saillie * .6, w_) for x, w_ in q]), g([(x, y + prof, w_) for x, w_ in q]), casse=.8)
            z, i = z + hh, i + 1


# ---------------------------------------------------------------- rempart
def contrefort(lot, cx, l=2.3):
    """Contrefort à deux retraits, glacis de pierre, petit pinacle au sommet."""
    for za, zb, s in ((PIED, 8.2, 2.3), (8.9, 14.6, 1.45)):
        plein(lot, cx - l / 2, cx + l / 2, FACE - s, FACE + .1, za - .3, zb)
        mur(lot, cx - l / 2 - T.CREUX, cx + l / 2 + T.CREUX, za, zb, Matrix.Translation((0, FACE - s, 0)), lg=(.5, 1.2), coule=(zb,))
        for c in (-1, 1):
            m = Matrix.Translation((cx + c * l / 2, FACE - s / 2, 0)) @ Matrix.Rotation(c * math.pi / 2, 4, 'Z')
            mur(lot, -s / 2, s / 2, za, zb, m, lg=(.5, 1.0), coule=(zb,))
        pose(lot, M.prisme_x([(FACE - s - .16, zb), (FACE + .05, zb), (FACE + .05, zb + 1.5), (FACE - s + .55, zb + .32), (FACE - s - .16, zb + .16)], l + .24, P),
             Matrix.Translation((cx, 0, 0)), (.25, 0, .55, .85))


def rempart():
    lot, det = T.Lot(), T.Lot()
    BAIES = [(x, 2.0, 2.6, 9.6) for x in (10.3, 15.3, 22.1, 27.1, 33.9, 38.9, 45.7, 50.7)]
    trous = [trou_ogive(*b) for b in BAIES]
    # fond de joint percé, tableau de 1,5 m, mur du fond avec une lancette éclairée
    contour = [[(X0, 0), (X1, 0), (X1, HAUT - .2), (X0, HAUT - .2)]] + [M.ouverture(w + .02, zs, zb, cx=cx) for cx, w, zb, zs in BAIES]
    pose(lot, M.plaque(contour, 1.5, P, FACE), c=MORT)
    pose(lot, M.prisme_x([(FACE - 1.1, PIED - .5), (FACE + 1.5, PIED - .5), (FACE + 1.5, 0), (FACE, 0)], X1 - X0, P), Matrix.Translation(((X0 + X1) / 2, 0, 0)), MORT)
    mur(lot, X0, X1, 0, 15.0, Matrix.Translation((0, FACE, 0)), trous, coule=(15.0,))
    mur(lot, X0, X1, 15.4, HAUT - 1.3, Matrix.Translation((0, FACE, 0)), coule=(HAUT - 1.35,))
    mur(lot, X0, X1, PIED, -.35, Matrix.Translation((0, FACE, 0)), y0=-1.05, y1=-.12, h=(.4, .55), lg=(.6, 1.3))
    plein(lot, X0, X1, FACE + 1.5, 3.4, PIED, HAUT - .2)
    for cx, w, zb, zs in BAIES:
        claveaux(lot, cx, w, zb, zs, FACE, 1.45)
        F2 = Matrix.Translation((0, FACE + 1.5, 0))
        mur(lot, cx - w - .1, cx + w + .1, zb, zs + 3.5, F2, [trou_ogive(cx, .5, 5.2, 8.4)], coule=(5.2, zs + 3))
        claveaux(lot, cx, .5, 5.2, 8.4, FACE + 1.5, .03, .28, .06)
        pose(det, M.plaque([M.ouverture(.5, 8.4, 5.2, cx=cx)], .04, V, FACE + 1.45), c=(0, 0, .5, 1))
        for zz in (6.2, 7.2, 8.3):
            plein(det, cx - .5, cx + .5, FACE + 1.40, FACE + 1.46, zz, zz + .05, mat=B, c=(0, 0, .3, 1))
        plein(det, cx - .03, cx + .03, FACE + 1.39, FACE + 1.46, 5.2, 9.2, mat=B, c=(0, 0, .3, 1))
        pose(det, M.prisme_x([(FACE - .28, zb - .3), (FACE + 1.5, zb - .3), (FACE + 1.5, zb + .12), (FACE - .28, zb - .06)], 2 * w + .9, P), Matrix.Translation((cx, 0, 0)))
    for x in (6.6, 18.7, 30.8, 42.3, 54.1):
        contrefort(lot, x)
    # cordons, mâchicoulis sur consoles, parapet crénelé
    L, xm = X1 - X0, (X0 + X1) / 2
    for z, s in ((-.35, .3), (15.0, .26)):
        pose(det, M.prisme_x([(FACE + .05, z), (FACE - s, z + .08), (FACE - s, z + .26), (FACE - .06, z + .4), (FACE + .05, z + .4)], L, P), Matrix.Translation((xm, 0, 0)), (.1, 0, .5, .85))
    n = int(L // M.PAS_CONSOLE)
    for i in range(n):
        x = X0 + .9 + M.PAS_CONSOLE * (i + .5)
        pose(det, M.console(), Matrix.Translation((x, FACE - T.CREUX, HAUT - 1.35)), (.3, 0, float(rng.random()), .85))
        if i < n - 1:
            pose(det, M.plaque([M.arcature((M.PAS_CONSOLE - .55) / 2)], .25, P), Matrix.Translation((x + M.PAS_CONSOLE / 2, FACE - .82, HAUT)))
    pose(det, M.prisme_x([(FACE - .4, HAUT), (FACE - 1.0, HAUT), (FACE - 1.06, HAUT + .08), (FACE - 1.06, HAUT + .24), (FACE - .95, HAUT + .3), (FACE - .95, HAUT + .42), (FACE - .4, HAUT + .42)], L, P), Matrix.Translation((xm, 0, 0)))
    plein(lot, X0, X1, FACE - .9, FACE - .45, HAUT + .3, HAUT + 1.15)
    mur(lot, X0, X1, HAUT + .42, HAUT + 1.15, Matrix.Translation((0, FACE - .9, 0)))
    mur(lot, -X1, -X0, HAUT, HAUT + 1.15, Matrix.Translation((0, FACE - .45, 0)) @ Matrix.Rotation(math.pi, 4, 'Z'))
    for i in range(int(L // M.PAS_MERLON)):
        pose(det, M.merlon(i % 2 == 0, ep=.5), Matrix.Translation((X0 + .9 + M.PAS_MERLON * (i + .5), FACE - .68, HAUT + 1.15)), (.15, 0, float(rng.random()), .85))
    # chemin de ronde dallé, garde côté ville
    dalles(lot, X0, X1, FACE - .45, 3.0, HAUT, .62)
    plein(lot, X0, X1, 3.0, 3.35, VILLE, HAUT + .7)
    mur(lot, -X1, -X0, VILLE, HAUT + .7, Matrix.Translation((0, 3.35, 0)) @ Matrix.Rotation(math.pi, 4, 'Z'), humide=VILLE - 1)
    plein(det, X0, X1, 2.9, 3.5, HAUT + .7, HAUT + .88, c=LISSE)
    return lot, det


def dalles(lot, x0, x1, y0, y1, z, t, hum=.15, bosse=.0):
    """Sol de pierre : rangs de dalles (t en mètres) ; bosse > 0 : pavés bombés, chaussée usée."""
    y = y0
    while y < y1 - .05:
        l = min(t * rng.uniform(.8, 1.15), y1 - y)
        x = x0 - rng.uniform(0, t)
        while x < x1:
            w = t * rng.uniform(.8, 1.7 if not bosse else 1.2)
            a, b = max(x, x0), min(x + w, x1)
            if b - a > .05:
                e = rng.normal(0, .006 + bosse * .15)
                j = .008 + bosse * .15
                q = [(a + j, y + j), (b - j, y + j), (b - j, y + l - j), (a + j, y + l - j)]
                bloc(lot, [(u, v, z + e) for u, v in q], [(u, v, z - .12) for u, v in q], hum=hum * rng.uniform(.3, 1.6), casse=2)
            x += w
        y += l
    plein(lot, x0, x1, y0, y1, z - .2, z - .035)


# ---------------------------------------------------------------- maisons
def poutre(lot, a, b, l, e, M4, c=None):
    """Pièce de bois équarrie à la main, de a à b dans le plan de la façade (x, z), saillante de e."""
    a, b = np.array(a, float), np.array(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    n = np.array([-d[1], d[0]]) * l / 2
    f = [1 + rng.uniform(-.12, .12) for _ in range(4)]
    q = [a - n * f[0], b - n * f[1], b + n * f[2], a + n * f[3]]
    R = np.array(M4)
    g = lambda y: [R[:3, :3] @ np.array((x, y, z)) + R[:3, 3] for x, z in q]
    bloc(lot, g(-e), g(.12), PO, casse=1.0)


def fenetre(lot, x, z, w, h, M4, volets=True, fleurs=True):
    plein(lot, x - w / 2, x + w / 2, -.02, .03, z, z + h, M4, VI, (0, 0, .5, 1))
    for u in (-w / 2, 0, w / 2):
        poutre(lot, (x + u, z), (x + u, z + h), .07 if u == 0 else .12, .1 if u == 0 else .15, M4)
    for v in (0, h * .62, h):
        poutre(lot, (x - w / 2 - .08, z + v), (x + w / 2 + .08, z + v), .07 if 0 < v < h else .13, .1 if 0 < v < h else .17, M4)
    if volets:
        for s in (-1, 1):
            c = Matrix.Translation((x + s * (w / 2 + .08), -.16, z + .02)) @ Matrix.Rotation(s * rng.uniform(.05, .3), 4, 'Z')
            for k in range(4):
                u = s * (.02 + k * .125)
                plein(lot, min(u, u + s * .118), max(u, u + s * .118), -.03, .012, 0, h - .04, M4 @ c, PO, (.6, 0, float(rng.random()), 1))
            for v in (.18, h - .3):
                plein(lot, min(0, s * .5), max(0, s * .5), -.055, -.028, v, v + .09, M4 @ c, B, (0, 0, .3, 1))
    if fleurs:
        plein(lot, x - w / 2 - .05, x + w / 2 + .05, -.48, -.17, z - .3, z - .08, M4, PO, (0, 0, .4, 1))
        for _ in range(int(130 * w)):
            p = M4 @ Vector((x + rng.uniform(-w / 2, w / 2), -.33 + rng.normal(0, .11), z - .06 + abs(rng.normal(0, .11)) - (.18 if rng.random() < .25 else 0)))
            nn = Vector((rng.normal(0, .6), -.8, rng.normal(.5, .5)))
            if rng.random() < .55:
                T._feuille(lot, p, nn, Vector(rng.normal(0, 1, 3)), .05, rng.random())
            else:
                petale(lot, p, M4.to_3x3() @ nn, .042, rng.random())


def petale(lot, p, n, r, ton):
    n = Vector(n).normalized()
    a = n.orthogonal().normalized()
    b = n.cross(a)
    ps = [p + n * r * .35] + [p + (a * math.cos(t) + b * math.sin(t)) * r * (1 if i % 2 else .62) for i, t in enumerate(np.linspace(0, 2 * math.pi, 11)[:-1])]
    lot.ajoute([tuple(q) for q in ps], [[0, 1 + i, 1 + (i + 1) % 10] for i in range(10)], FL, (0, 0, ton, 1))


def pan(lot, a, b, haut, M4, larg=.2, pureau=.15, lon=.34):
    """Pan de tuiles plates à bout arrondi : égout de a à b (de gauche à droite vu du dehors), haut = vecteur de
    l'égout au faîte. Le pan ondule un peu : la charpente a travaillé."""
    a, b, haut = Vector(a), Vector(b), Vector(haut)
    L, H = (b - a).length, haut.length
    ux, uz = (b - a) / L, haut / H
    nn = ux.cross(uz)
    R = np.array(M4)
    ux, uz, nn, a = (np.array(v) for v in (ux, uz, nn, a))
    bout = [(-.5, .3), (-.38, .1), (-.15, 0), (.15, 0), (.38, .1), (.5, .3), (.5, 1), (-.5, 1)]
    k = len(bout)
    F = [list(range(k)), [2 * k - 1 - i for i in range(k)]] + [[(i + 1) % k, i, k + i, k + (i + 1) % k] for i in range(k)]
    tailles, plat = [len(f) for f in F], np.array(sum(F, []))
    ph = rng.uniform(0, 6)
    onde = lambda x, z: .035 * np.sin(x * .9 + ph) * np.sin(z / H * math.pi) - .06 * np.sin(x / L * math.pi) * z / H
    Vs, Cs, nb = [], [], 0
    for r in range(int((H - .05) / pureau)):
        z0 = r * pureau - .1
        n = round(L / larg) + 1
        for i in range(n):
            x = min(max((i + .5 * (r % 2)) * L / (n - 1), .0), L)
            if rng.random() < .004:
                continue
            w, rot, dz, lv = larg * rng.uniform(.9, .97), rng.normal(0, .025), rng.normal(0, .008), rng.uniform(0, .008)
            t = rng.beta(2, 2)
            for ep in (.018, 0):
                for u, v in bout:
                    xx = x + u * w + rot * (v - .5) * lon
                    zz = z0 + dz + v * lon
                    if zz > H:
                        zz = H
                    h = .012 + .045 * (1 - v) + lv + ep + onde(xx, zz)
                    Vs.append(a + ux * xx + uz * zz + nn * h)
                    Cs.append((0, 0, t, 1))
            nb += 1
    Vs = np.array(Vs) @ R[:3, :3].T + R[:3, 3]
    lot.ajoute(Vs, (np.tile(tailles, nb), (plat[None] + 2 * k * np.arange(nb)[:, None]).ravel()), TU, np.array(Cs))
    q = [a, b, np.array(b) + uz * H, a + uz * H]
    q2 = [np.array(p) - nn * .12 for p in q]
    g = lambda ps: [R[:3, :3] @ np.array(p) + R[:3, 3] for p in ps]
    bloc(lot, g([np.array(p) - nn * .05 for p in q]), g(q2), PO, casse=0)


def faitiere(lot, a, b, M4, r=.15):
    a, b = Vector(a), Vector(b)
    L = (b - a).length
    n = round(L / .38)
    for i in range(n):
        p = a.lerp(b, (i + .5) / n)
        bm = M.plaque([[(r * 1.15 * math.cos(t), r * math.sin(t)) for t in np.linspace(0, math.pi, 9)] + [(-r * .8, 0), (r * .8, 0)][:0]], .43, TU)
        an = math.atan2((b - a).y, (b - a).x) - math.pi / 2
        pose(lot, bm, M4 @ Matrix.Translation(p + Vector((0, 0, -.05 - .06 * math.sin((i + .5) / n * math.pi)))) @ Matrix.Rotation(an, 4, 'Z') @ Matrix.Rotation(rng.normal(.03, .015), 4, 'X'), (0, 0, float(rng.random()), 1))


def facade(lot, l, z0, z1, M4, baies, croix, fleurs=True):
    """Façade à pans de bois : sablières, poteaux, croix de Saint-André, crépi entre les bois."""
    plein(lot, -l / 2, l / 2, .02, .16, z0, z1, M4, CR, (0, 0, float(rng.uniform(.2, .8)), 1))
    for z in (z0 + .13, z1 - .12):
        poutre(lot, (-l / 2 - .06, z), (l / 2 + .06, z), .28, .1, M4)
    xs = sorted({-l / 2 + .13, l / 2 - .13} | {x + s * (w / 2 + .1) for x, _, w, _ in baies for s in (-1, 1)} | set(croix))
    for x in xs:
        poutre(lot, (x, z0 + .2), (x, z1 - .2), .22, .075, M4)
    for a, b in zip(xs, xs[1:]):
        if b - a < .5:
            continue
        if any(a < x < b for x, *_ in baies):
            x, zf, w, h = next(q for q in baies if a < q[0] < b)
            for z in (z0 + zf - .12, z0 + zf + h + .1):
                if z < z1 - .3:
                    poutre(lot, (a, z), (b, z), .17, .07, M4)
        else:
            m = z0 + (z1 - z0) * .52
            poutre(lot, (a + .08, z0 + .28), (b - .08, z1 - .28), .17, .06, M4)
            poutre(lot, (b - .08, z0 + .28), (a + .08, z1 - .28), .17, .055, M4)
    for x, zf, w, h in baies:
        fenetre(lot, x, z0 + zf, w, h, M4, volets=w < 1.5, fleurs=fleurs)


def cheminee(lot, x, y, z0, z1, M4, l=.95):
    plein(lot, x - l / 2, x + l / 2, y - .35, y + .35, z0, z1, M4)
    for k in range(4):
        c, d = (l, .7) if k % 2 == 0 else (.7, l)
        m = M4 @ Matrix.Translation((x, y, 0)) @ Matrix.Rotation(k * math.pi / 2, 4, 'Z')
        mur(lot, -c / 2, c / 2, z0, z1, m, h=(.2, .28), lg=(.25, .5), y0=-d / 2, humide=-99, coule=(z1,))
    plein(lot, x - l / 2 - .14, x + l / 2 + .14, y - .5, y + .5, z1, z1 + .16, M4, c=LISSE)
    for u in (-.22, .22):
        bm = M.revolution([(0, 0), (.16, 0), (.12, .5), (.17, .55), (.17, .65), (0, .65)], 16, TU)
        pose(lot, bm, M4 @ Matrix.Translation((x + u, y, z1 + .16)), (0, 0, .4, 1))


def maison(cx, cy, l, p, etages, pente, pignon_face, porte_x, angle=0.0):
    """Maison de ville : rez-de-chaussée de pierre, étages de bois en encorbellement, grand toit de tuiles.
    l : largeur de la façade sur rue (qui regarde -Y), p : profondeur."""
    lot = T.Lot()
    M4 = Matrix.Translation((cx, cy, VILLE)) @ Matrix.Rotation(angle, 4, 'Z')
    face = [M4 @ Matrix.Rotation(k * math.pi / 2, 4, 'Z') for k in range(4)]
    h0 = 3.3
    # rez-de-chaussée
    plein(lot, -l / 2 + .02, l / 2 - .02, -p / 2 + .45, p / 2 - .02, 0, h0, M4)
    fx = -porte_x * .9
    trous = [trou_ogive(porte_x, .62, 0, 1.7), lambda a, b: (fx - .85, fx + .85) if b > 1.05 and a < 2.35 else None]
    F = face[0] @ Matrix.Translation((0, -p / 2, 0))
    c = [[(-l / 2, 0), (l / 2, 0), (l / 2, h0), (-l / 2, h0)], M.ouverture(.63, 1.7, .01, cx=porte_x), [(fx - .8, 1.1), (fx + .8, 1.1), (fx + .8, 2.3), (fx - .8, 2.3)]]
    pose(lot, M.plaque(c, .45, P, 0), F, MORT)
    mur(lot, -l / 2 - T.CREUX, l / 2 + T.CREUX, 0, h0, F, trous, h=(.24, .36), lg=(.35, .8), humide=-.6)
    for k, (c_, d) in ((1, (p, l)), (2, (l, p)), (3, (p, l))):
        mur(lot, -c_ / 2, c_ / 2, 0, h0, face[k], h=(.24, .36), lg=(.35, .8), y0=-d / 2, humide=-.6)
    claveaux(lot, porte_x, .62, 0, 1.7, 0, .3, .32, .05, F)
    for k in range(6): # porte de planches, pentures, heurtoir
        u = porte_x - .62 + k * 1.24 / 6
        zt = 1.7 + math.sqrt(max(0, 1.24 ** 2 - (abs(u + .1 - porte_x) + .62) ** 2)) + .06
        plein(lot, u + .004, u + 1.24 / 6 - .004, .24, .3, .02, zt, F, PO, (.3, 0, float(rng.random()), 1))
    for z in (.45, 1.75):
        plein(lot, porte_x - .6, porte_x + .45, .215, .24, z, z + .09, F, B, (0, 0, .2, 1))
    pose(lot, M.sphere((porte_x + .42, .2, 1.1), .05, O), F)
    plein(lot, porte_x - .95, porte_x + .95, -.55, .3, -.1, .14, F, c=LISSE)
    fenetre(lot, fx, 1.12, 1.55, 1.15, F @ Matrix.Translation((0, .1, 0)), volets=False)
    # étages en encorbellement
    z, s = h0, 0.0
    for e, he in enumerate(etages):
        s2 = s + .42
        n = round(l / .62)
        for i in range(n + 1): # abouts de solives
            x = -l / 2 + .12 + (l - .24) * i / n
            plein(lot, x - .09, x + .09, -p / 2 - s2 - .06, -p / 2 + .3, z, z + .2, M4, PO, (0, 0, float(rng.random()), 1))
        for u in (-l / 2 + .2, l / 2 - .2): # corbeaux
            bm = M.prisme_x([(0, 0), (0, -.75), (-.12, -.72), (-.2, -.45), (-s2 + s - .1, -.12), (-s2 + s - .1, 0)], .2, PO)
            pose(lot, bm, M4 @ Matrix.Translation((u, -p / 2 - s, z)), (0, 0, .5, 1))
        z += .2
        s = s2
        w = l + .1
        plein(lot, -w / 2 + .1, w / 2 - .1, -p / 2 - s + .1, p / 2, z, z + he, M4, CR, (0, 0, .5, 1))
        if e == 0:
            b0 = [(-w * .24, .95, 1.15, 1.3), (w * .24, .95, 1.15, 1.3)]
        else:
            b0 = [(0, .85, 1.7, 1.25)]
        facade(lot, w, z, z + he, face[0] @ Matrix.Translation((0, -p / 2 - s, 0)), b0, [0] if e == 0 else [-w * .3, w * .3])
        for k in (1, 3):
            m = face[k] @ Matrix.Translation(((-s / 2 if k == 1 else s / 2), -w / 2, 0))
            facade(lot, p + s, z, z + he, m, [(0, .95, .95, 1.2)], [-p * .25, p * .25], fleurs=False)
        facade(lot, w, z, z + he, face[2] @ Matrix.Translation((0, -p / 2, 0)), [(0, .95, .95, 1.2)], [-w * .25, w * .25], fleurs=False)
        z += he
    # toit
    w, y0, y1 = l + .1, -p / 2 - s, p / 2
    if pignon_face: # faîte perpendiculaire à la rue
        L2, demi, base = y1 - y0, w / 2, M4 @ Matrix.Translation((0, (y0 + y1) / 2, z))
    else:
        L2, demi, base = w, (y1 - y0) / 2, M4 @ Matrix.Translation((0, (y0 + y1) / 2, z)) @ Matrix.Rotation(math.pi / 2, 4, 'Z')
    hf, deb, dp = demi * pente, .55, .5
    for k in (0, 2): # pignons à colombages
        m = base @ Matrix.Rotation(k * math.pi / 2, 4, 'Z') @ Matrix.Translation((0, -L2 / 2, 0))
        pose(lot, M.plaque([[(-demi, 0), (demi, 0), (0, hf)]], .14, CR, .02), m, (0, 0, .5, 1))
        for q in (-1, 1):
            poutre(lot, (q * demi, .02), (0, hf - .06), .26, .1, m)
        for f in (.05, .42, .74):
            poutre(lot, (-demi * (1 - f), hf * f + .06), (demi * (1 - f), hf * f + .06), .2, .08, m)
        poutre(lot, (0, hf * .45), (0, hf - .2), .2, .07, m)
        for q in (-1, 1):
            poutre(lot, (q * demi * .62, .1), (q * demi * .3, hf * .42), .17, .06, m)
        fenetre(lot, 0, hf * .13, .95, 1.1, m, fleurs=k == 0 and pignon_face)
        for q in (-1, 1): # planche de rive
            poutre(lot, (q * (demi + deb * .9), -deb * pente * .9 - .24), (0, hf - .16), .24, dp + .06, m @ Matrix.Translation((0, .0, 0)))
    for q in (0, 1):
        m = base @ Matrix.Rotation(q * math.pi, 4, 'Z')
        hv = Vector((-(demi + deb), 0, (demi + deb) * pente))
        pan(lot, (demi + deb, -L2 / 2 - dp, -deb * pente + .12), (demi + deb, L2 / 2 + dp, -deb * pente + .12), hv, m)
    faitiere(lot, (0, -L2 / 2 - dp, hf + .14), (0, L2 / 2 + dp, hf + .14), base)
    cheminee(lot, demi * .45, L2 * .22, hf * .3, hf + 1.5, base)
    if not pignon_face: # deux lucarnes sur la rue (le pan de rue regarde le +X local du repère tourné)
        for u in (-l * .24, l * .24):
            m = M4 @ Matrix.Translation((u, y0 + 1.0, z + .55))
            plein(lot, -.7, .7, .1, 2.4, -.2, 1.5, m, CR, (0, 0, .5, 1))
            fenetre(lot, 0, .1, .9, 1.15, m @ Matrix.Translation((0, .08, 0)), volets=False)
            for x in (-.66, .66):
                poutre(lot, (x, -.2), (x, 1.5), .16, -.02, m)
            pose(lot, M.plaque([[(-.75, 1.42), (.75, 1.42), (0, 2.35)]], .1, CR, .08), m, (0, 0, .5, 1))
            for q in (-1, 1):
                poutre(lot, (q * .98, 1.14), (0, 2.42), .15, .2, m)
                a, b = ((.95, -.25, 1.2), (.95, 2.9, 1.2)) if q > 0 else ((-.95, 2.9, 1.2), (-.95, -.25, 1.2))
                pan(lot, a, b, (-.95 * q, 0, 1.2), m)
            faitiere(lot, (0, -.25, 2.45), (0, 2.9, 2.45), m, .11)
    return lot


def rue(lot):
    """Chaussée pavée, tonneaux, caisses, lanternes."""
    dalles(lot, X0 + .2, X1, 3.4, 9.6, VILLE, .27, .35, .06)
    for x, y, r in ((9.6, 7.35, .36), (10.35, 7.5, .33), (10.0, 6.85, .3), (28.6, 7.6, .36)):
        h = r * 2.5
        pro = [(0, 0), (r * .8, 0), (r * .94, h * .25), (r, h * .5), (r * .94, h * .75), (r * .8, h), (r * .72, h), (r * .72, h - .05), (0, h - .05)]
        pose(lot, M.revolution(pro, 22, PO), Matrix.Translation((x, y, VILLE)), (.3, 0, float(rng.random()), 1))
        for f, k in ((.12, .9), (.36, 1.0), (.64, 1.0), (.88, .9)):
            pose(lot, M.revolution([(r * k - .03, h * f - .025), (r * k + .012, h * f - .025), (r * k + .012, h * f + .025), (r * k - .03, h * f + .025)], 22, B, boucle=True), Matrix.Translation((x, y, VILLE)), (0, 0, .2, 1))
    for x, y in ((18.6, 6.9), (31.6, 7.3)): # lanternes sur poteau
        plein(lot, x - .08, x + .08, y - .08, y + .08, VILLE, VILLE + 3.1, mat=PO, c=(0, 0, .4, 1))
        plein(lot, x - .06, x + .06, y - .75, y, VILLE + 2.9, VILLE + 3.02, mat=PO, c=(0, 0, .4, 1))
        plein(lot, x - .13, x + .13, y - .82, y - .56, VILLE + 2.3, VILLE + 2.68, mat=V, c=(0, 0, .5, 1))
        for u in (-.14, .14):
            for v in (-.83, -.55):
                plein(lot, x + u - .018, x + u + .018, y + v - .018, y + v + .018, VILLE + 2.26, VILLE + 2.72, mat=B, c=(0, 0, .2, 1))
        pose(lot, M.revolution([(0, 0), (.24, 0), (.05, .2), (0, .22)], 8, B), Matrix.Translation((x, y - .69, VILLE + 2.7)), (0, 0, .2, 1))


# ---------------------------------------------------------------- falaise et herbe
def falaise():
    """Replat herbeux au pied du mur, puis paroi fracturée : une nappe (s le long du mur, t vers le bas) déplacée."""
    lot = T.Lot()
    ns, nt = 560, 330
    xs, ts = np.linspace(-42, 74, ns), np.linspace(0, 1, nt)
    f = lambda p, o=5: noise.fractal(p, 1.0, 2.1, o)
    VV, C, sommet = np.empty((nt, ns, 3)), np.empty((nt, ns, 4)), []
    for j, x in enumerate(xs):
        bord = -9.5 + 2.6 * noise.noise((x * .09, 3, 0)) + 1.0 * noise.noise((x * .35, 9, 0)) - .012 * min(x + 6, 0) ** 2
        for i, t in enumerate(ts):
            if t < .3: # replat
                u = t / .3
                y = 1.5 + (bord - 1.5) * u
                z = PIED + 1.4 - 1.5 * u ** 1.6 + .35 * f((x * .22, y * .22, 0))
                VV[i, j], C[i, j] = (x, y, z), (0, 0, .5 + .5 * noise.noise((x * .3, y * .3, 5)), 1 if u < .93 else .4)
            else:
                u = (t - .3) / .7
                z = PIED - .1 - 40 * u
                # colonnes verticales fracturées, bancs horizontaux
                col = noise.cell((x * .23 + .5 * noise.noise((x * .1, z * .08, 1)), z * .05, 2.0)) * 1.8
                col += noise.cell((x * .55 + 7, z * .14 + .3 * noise.noise((x * .2, z * .1, 4)), 5.0)) * .8
                y = bord - 1.2 * u ** .3 - 7 * u - col * min(1, u * 9) - 1.3 * f((x * .16, z * .1, 7)) * min(1, u * 9) - .35 * f((x * .9, z * .7, 1), 4)
                VV[i, j], C[i, j] = (x, y, z), (0, 0, .5, 0)
    idx = np.arange(ns * nt).reshape(nt, ns)
    F = np.stack([idx[:-1, 1:], idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:]], -1).reshape(-1, 4)
    lot.ajoute(VV.reshape(-1, 3), F, RO, C.reshape(-1, 4))
    herbe = T.Lot()
    Vs, Cs = [], []
    n = 90000
    I, J = rng.random(n) ** .9 * .285 * (nt - 1), rng.random(n) * (ns - 2)
    for a, b in zip(I, J):
        i, j = int(a), int(b)
        p = VV[i, j] + (VV[i + 1, j] - VV[i, j]) * (a - i) + (VV[i, j + 1] - VV[i, j]) * (b - j)
        d = .5 + noise.noise((p[0] * .45, p[1] * .45, 2))
        if rng.random() > .25 + d:
            continue
        h, an, w = rng.uniform(.16, .5) * (.6 + d), rng.uniform(0, 6.28), rng.uniform(.008, .016)
        c, s = math.cos(an), math.sin(an)
        pl = h * rng.uniform(.2, .8)
        Vs += [p + (c * w, s * w, -.03), p - (c * w, s * w, .03), p + (-s * pl * .35 - c * w * .7, c * pl * .35 - s * w * .7, h * .6), p + (-s * pl * .35 + c * w * .7, c * pl * .35 + s * w * .7, h * .6), p + (-s * pl, c * pl, h)]
        Cs += [(0, 0, rng.random(), 1)] * 5
    m = len(Vs) // 5
    q = np.array([0, 1, 2, 3, 3, 2, 4])
    herbe.ajoute(np.array(Vs), (np.tile([4, 3], m), (q[None] + 5 * np.arange(m)[:, None]).ravel()), G, np.array(Cs))
    for _ in range(26): # buissons au pied du mur et touffes accrochées à la paroi
        i, j = (int(rng.uniform(.02, .28) * nt), rng.integers(ns)) if rng.random() < .6 else (int(rng.uniform(.33, .8) * nt), rng.integers(ns))
        c, r = Vector(VV[i, j]), rng.uniform(.45, 1.3)
        for _ in range(int(900 * r)):
            d = Vector(rng.normal(0, 1, 3)).normalized()
            q = c + Vector((d.x * r, d.y * r, abs(d.z) * r * .8)) * rng.uniform(.75, 1.05)
            T._feuille(herbe, q, d + Vector((0, 0, .5)), Vector(rng.normal(0, 1, 3)), rng.uniform(.06, .11), rng.random())
            if rng.random() < .025:
                petale(herbe, q + d * .05, d, .07, .9)
    return lot, herbe


# ---------------------------------------------------------------- matières de la cité
def matieres(patine=True):
    """patine : grandes coulures et mousse du pied (faux pour cuire des images répétables, cite_matieres.py)."""
    T.PIERRE_CREME, T.PIERRE_ROSE, T.PIERRE_OCRE = (.58, .385, .195), (.49, .305, .15), (.53, .375, .215)  # pierre miel
    T.MORTIER = (.21, .145, .085)
    T.ARDOISE = ((.050, .062, .085), (.095, .112, .145), (.135, .14, .15))
    mats = T.matieres()
    for nom, avant, apres in (('CHA_pierre', (.78, .8, .86), (.66, .50, .29)), ('CHA_ardoise', (.8, .84, .92), (.17, .16, .10))):
        for nd in bpy.data.materials[nom].node_tree.nodes: # le givre devient pierre blanchie au soleil, et lichen
            if nd.type == 'MIX':
                for e in nd.inputs:
                    if e.type == 'RGBA' and max(abs(a - b) for a, b in zip(e.default_value[:3], avant)) < 1e-3:
                        e.default_value = (*apres, 1)

    # le temps sur la pierre : grandes coulures grises et nappes plus dorées, à l'échelle du mur
    nt = bpy.data.materials['CHA_pierre'].node_tree
    b = nt.nodes['Principled BSDF']
    c = b.inputs['Base Color'].links[0].from_socket
    co = T._n(nt, 'ShaderNodeTexCoord').outputs['Object']
    mp = T._n(nt, 'ShaderNodeMapping')
    nt.links.new(co, mp.inputs['Vector'])
    mp.inputs['Scale'].default_value = (.55, .55, .07)
    c = T._mix(nt, T._plage(nt, T._bruit(nt, mp.outputs[0], 1.0, 7, .62), .48, .70, 0, .55), c, (.20, .15, .10))
    c = T._mix(nt, T._plage(nt, T._bruit(nt, co, .16, 4), .5, .72, 0, .35), c, (.62, .40, .17))
    sz = T._n(nt, 'ShaderNodeSeparateXYZ')
    nt.links.new(co, sz.inputs[0])
    pied = T._maths(nt, 'MULTIPLY', T._plage(nt, sz.outputs['Z'], 1.5, PIED, 0, 1), T._plage(nt, T._bruit(nt, co, .7, 7, .65), .38, .6))
    c = T._mix(nt, T._maths(nt, 'MULTIPLY', pied, .75), c, (.10, .115, .045))
    if patine:
        nt.links.new(c, b.inputs['Base Color'])
    ard = bpy.data.materials['CHA_ardoise'].node_tree.nodes['Principled BSDF'].inputs
    for l in list(ard['Roughness'].links):
        bpy.data.materials['CHA_ardoise'].node_tree.links.remove(l)
    ard['Roughness'].default_value, ard['Specular IOR Level'].default_value = .68, .35

    def teintee(nom, couleurs, rug, relief, ech):
        nt, b, out, att, co = T._base(nom)
        cou, _, ton = T._canaux(nt, att)
        c = T._rampe(nt, ton, [(i / (len(couleurs) - 1), k) for i, k in enumerate(couleurs)])
        b.inputs['Roughness'].default_value = rug
        if relief:
            T._relief(nt, b, T._bruit(nt, co, ech, 6), relief, .012)
        return nt, b, out, cou, ton, co, c
    # tuile plate brune, chaque tuile sa cuisson, mousse et suie par plaques
    nt, b, out, cou, ton, co, c = teintee('CIT_tuile', [(.10, .038, .022), (.22, .082, .042), (.30, .125, .062), (.36, .18, .10)], .8, .4, 30)
    c = T._mix(nt, T._plage(nt, T._bruit(nt, co, .55, 6), .5, .68, 0, .6), c, (.085, .078, .038))
    c = T._mix(nt, T._plage(nt, T._bruit(nt, co, 5, 6), .5, .7, 0, .4), c, (.34, .22, .14))
    nt.links.new(c, b.inputs['Base Color'])
    # crépi à la chaux, taché sous les bois
    nt, b, out, cou, ton, co, c = teintee('CIT_crepi', [(.62, .47, .30), (.72, .60, .42), (.66, .50, .36)], .92, .5, 14)
    c = T._mix(nt, T._plage(nt, T._bruit(nt, co, 1.1, 7, .65), .45, .72, 0, .55), c, (.40, .29, .18))
    ao = T._n(nt, 'ShaderNodeAmbientOcclusion')
    ao.inputs['Distance'].default_value = .35
    c = T._mix(nt, T._plage(nt, ao.outputs['AO'], .4, .95, .6, 0), c, (.20, .13, .08))
    nt.links.new(c, b.inputs['Base Color'])
    # chêne vieilli ; R > 0 : volets peints en bleu passé
    nt, b, out, cou, ton, co, c = teintee('CIT_poutre', [(.10, .056, .029), (.17, .098, .052), (.23, .145, .082)], .78, 0, 1)
    veine = T._bruit(nt, _tordu(nt, co), 1, 8, .7)
    c = T._mix(nt, T._plage(nt, veine, .35, .65, 0, .6), c, (.035, .020, .012))
    c = T._mix(nt, T._maths(nt, 'MULTIPLY', T._plage(nt, cou, .5, .6), T._plage(nt, veine, .62, .5, .15, .95)), c, (.06, .16, .22))
    nt.links.new(c, b.inputs['Base Color'])
    T._relief(nt, b, veine, .5, .012)
    # roche chaude ; A = 1 : terre et herbe rase
    nt, b, out, att, co = T._base('CIT_roche')
    gros, fin = T._bruit(nt, co, .22, 8, .6), T._bruit(nt, co, 2.4, 9, .68)
    mp = T._n(nt, 'ShaderNodeMapping')
    nt.links.new(co, mp.inputs['Vector'])
    mp.inputs['Scale'].default_value = (.7, .7, .1)
    trainee = T._bruit(nt, mp.outputs[0], 1.4, 7)
    c = T._rampe(nt, T._maths(nt, 'ADD', T._maths(nt, 'MULTIPLY', gros, .5), T._maths(nt, 'MULTIPLY', fin, .5)), [(.3, (.13, .10, .08)), (.46, (.30, .21, .13)), (.6, (.44, .32, .20)), (.75, (.54, .42, .28))])
    c = T._mix(nt, T._plage(nt, trainee, .5, .68, 0, .6), c, (.15, .12, .10))
    sz = T._n(nt, 'ShaderNodeSeparateXYZ')
    nt.links.new(T._n(nt, 'ShaderNodeNewGeometry').outputs['Normal'], sz.inputs[0])
    vert = T._maths(nt, 'MAXIMUM', T._maths(nt, 'MULTIPLY', T._plage(nt, sz.outputs['Z'], .5, .75), T._plage(nt, fin, .4, .55)), T._plage(nt, att.outputs['Alpha'], .4, .9))
    c = T._mix(nt, vert, c, T._rampe(nt, fin, [(.3, (.05, .075, .018)), (.7, (.13, .17, .045))]))
    nt.links.new(c, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = .92
    T._relief(nt, b, T._maths(nt, 'ADD', fin, T._bruit(nt, co, 11, 6)), .7, .08)
    # vitre : losanges de plomb, verre verdâtre qui reflète le ciel, lueur chaude au fond
    nt, b, out, cou, ton, co, c = teintee('CIT_vitre', [(.03, .045, .045), (.05, .07, .065)], .12, 0, 1)
    x = T._n(nt, 'ShaderNodeSeparateXYZ')
    nt.links.new(co, x.inputs[0])
    h = T._maths(nt, 'ADD', x.outputs[0], x.outputs[1])
    d = [T._maths(nt, 'ABSOLUTE', T._maths(nt, 'SUBTRACT', T._maths(nt, 'FRACT', T._maths(nt, 'MULTIPLY', T._maths(nt, k, T._maths(nt, 'MULTIPLY', h, 1.5), x.outputs[2]), 4.6)), .5)) for k in ('ADD', 'SUBTRACT')]
    plomb = T._plage(nt, T._maths(nt, 'MAXIMUM', *d), .43, .46)
    nt.links.new(T._mix(nt, plomb, c, (.02, .02, .02)), b.inputs['Base Color'])
    nt.links.new(T._plage(nt, plomb, 0, 1, .10, .6), b.inputs['Roughness'])
    nt.links.new(T._mix(nt, plomb, (1, .50, .16), (0, 0, 0)), b.inputs['Emission Color'])
    nt.links.new(T._plage(nt, T._bruit(nt, co, .9, 3), .35, .65, .08, .75), b.inputs['Emission Strength'])
    # fleurs de fenêtre
    nt, b, out, cou, ton, co, c = teintee('CIT_fleur', [(.75, .035, .04), (.80, .12, .22), (.85, .75, .70), (.80, .30, .05)], .6, 0, 1)
    nt.links.new(c, b.inputs['Base Color'])
    # végétal plus clair que le lierre d'ombre du château
    for nd in bpy.data.materials['CHA_vegetal'].node_tree.nodes:
        if nd.type == 'VALTORGB' and nd.color_ramp.elements[1].color[1] < .07:
            nd.color_ramp.elements[0].color, nd.color_ramp.elements[1].color = (.035, .085, .014, 1), (.19, .27, .05, 1)
    return mats + [bpy.data.materials[k] for k in ('CIT_tuile', 'CIT_crepi', 'CIT_poutre', 'CIT_roche', 'CIT_fleur', 'CIT_vitre')]


def _tordu(nt, co):
    """Fil du bois : bruit très étiré, sur les trois axes à la fois (les pièces vont en tous sens)."""
    mp = T._n(nt, 'ShaderNodeMapping')
    nt.links.new(co, mp.inputs['Vector'])
    mp.inputs['Scale'].default_value = (16, 16, 3)
    return mp.outputs[0]


# ---------------------------------------------------------------- scène
def main():
    os.makedirs(DOS, exist_ok=True)
    sc, cam = E3.scene()
    E3.SORTIE = DOS
    so = bpy.data.objects['soleil']
    so.data.energy, so.data.color = 5.2, (1, .83, .60)
    so.rotation_euler = (-Vector((-.62, -.62, .56))).to_track_quat('-Z', 'Y').to_euler()
    nt = sc.world.node_tree
    nt.nodes['Background'].inputs['Color'].default_value = (.30, .44, .78, 1)
    for nd in nt.nodes:
        if nd.type == 'VALTORGB':
            for e, c in zip(nd.color_ramp.elements, ((.70, .80, .92), (.36, .56, .86), (.13, .32, .72))):
                e.color = (*c, 1)
    sc.view_settings.exposure = .45
    sc.cycles.samples = int(ARGS[2]) if len(ARGS) > 2 else 48
    ech = int(ARGS[3]) if len(ARGS) > 3 else 100
    mats = matieres()
    col = bpy.data.collections.new('CIT_temoin')
    sc.collection.children.link(col)
    tri = {}

    def objet(nom, lot, biseau=None):
        me = lot if isinstance(lot, bpy.types.Mesh) else lot.maillage(nom)
        ob = E3.objet(col, nom, me, mats, biseau, 2)
        tri[nom] = sum(len(p.vertices) - 2 for p in ob.data.polygons)
        note('%s : %d triangles' % (nom, tri[nom]))
        return ob
    t = T.Tour(R=5.4, H=29.0, hd=4.0, hc=17.5, pied=PIED - 1)
    t.archeres = [(-60, 24.0), (-120, 24.0), (180, 8.0), (30, 24.0), (150, 24.0)]
    bm = T.noyau(t)
    me = bpy.data.meshes.new('noyau')
    bm.to_mesh(me)
    T.usure_noyau(t, me)
    noyau = objet('tour_noyau', me, .03)
    objet('tour_details', T.lot_bm(T.details(t)), .025)
    lot, _ = T.appareil(t, rng)
    app = objet('tour_blocs', lot, .018)
    objet('tour_ardoises', T.ardoises(t, rng, .20, .46, .34, .022)[0])
    arbres = [E3.arbre(noyau), E3.arbre(app)]
    lm, _ = T.mousse(t, arbres, rng, 20000)
    ll, _ = T.lierre(t, arbres, rng, [(-150, 9.0), (-135, 13.0), (-60, 4.0), (-48, 7.5)])
    objet('tour_vegetal', E3.fusion_lots(lm, ll))
    lot, det = rempart()
    objet('rempart_blocs', lot, .018)
    objet('rempart_details', det, .025)
    rue_ = T.Lot()
    rue(rue_)
    objet('rue', rue_, .02)
    objet('maison_a', maison(13.6, 12.6, 7.4, 8.4, (2.7, 2.6), 1.55, True, -1.7), .012)
    objet('maison_b', maison(24.6, 12.4, 9.6, 7.8, (2.75,), 1.35, False, 2.3, .03), .012)
    roche, herbe = falaise()
    objet('falaise', roche)
    objet('herbe', herbe)
    note('total %d triangles' % sum(tri.values()))
    VUES = dict(ensemble=((13, 0, 19.0), (.34, -1, .13), 72, 33, (1200, 900)), arcades=((13.5, -1, 9.5), (.62, -1, -.10), 21, 28, (1200, 900)),
                rue=((14.5, 8.0, 21.6), (1, -.30, .06), 17.5, 22, (1200, 900)), maisons=((18, 9, 24.5), (.35, -1, .28), 25, 28, (1200, 900)))
    for v in (ARGS[1].split(',') if len(ARGS) > 1 else VUES):
        c, d, dist, lens, res = VUES[v]
        E3.vue(sc, cam, v + '.jpg', c, d, dist, lens, tuple(r * ech // 100 for r in res))
        note('vue ' + v)


if __name__ == '__main__':
    bpy.context.scene.render.image_settings.file_format = 'JPEG'
    bpy.context.scene.render.image_settings.quality = 90
    main()
