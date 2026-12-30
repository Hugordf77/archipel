"""Sculpture, étape 1/3 : un rameau sous chaque touffe, puis les feuilles en rosette autour de lui. Rien ne flotte.

Usage : python3 habille.py <dossier> <h…>. Lit <nom>.npz (calcule.py), écrit <nom>_habit.npz : rameaux (pts, ray, debut) et feuilles
(pos, quat : x y z w, limbe vers +Y et dessus vers +Z ; taille, teinte, var, norm : normale du nuage qui porte la feuille).
"""
import math, os, sys
import numpy as np
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from squelette import unit, sinue

FIN = .042  # m : en dessous, une branche est un tube, pas de la peau sculptée
uni = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)
SERRE = 1.55  # touffes ajoutées autour de celles du tirage : un nuage plein, pas une dentelle


def habille(D, graine):
    g = np.random.default_rng(graine)
    deb = np.r_[0, np.cumsum(D['n'])]
    L = [(D['p'][a:b].astype(float), D['r'][a:b].astype(float)) for a, b, k in zip(deb, deb[1:], D['genre']) if k == 2]
    P, R = np.concatenate([p for p, _ in L]), np.concatenate([r for _, r in L])
    T = uni(np.concatenate([np.gradient(p, axis=0) for p, _ in L]))
    tronc = np.concatenate([np.c_[D['p'][a:b], D['r'][a:b]] for a, b, k in zip(deb, deb[1:], D['genre']) if k == 0]).astype(float)
    lobes = D['lobes'].astype(float)
    V = np.unique(D['f_pos'], axis=0).astype(float)
    # touffes en plus, dans l'écorce haute des nuages, près d'une touffe existante
    n = int(len(V) * (SERRE - 1) * 6)
    q = V[g.integers(0, len(V), n)] + g.normal(size=(n, 3)) * (.24, .24, .15)
    e = np.linalg.norm((q[:, None] - lobes[None, :, :3]) / lobes[None, :, 3:6], axis=2).min(1)
    but = len(V) * SERRE
    for p in q[(e > .5) & (e < 1.06)]:
        if len(V) >= but:
            break
        if ((V - p) ** 2).sum(1).min() > .17 ** 2:
            V = np.r_[V, p[None]]
    # une feuille ne traverse pas une grosse branche
    G = np.r_[np.c_[P, R][R > .07], tronc]
    kd = cKDTree(G[:, :3]); d, i = kd.query(V, k=12)
    V = V[(d - G[i, 3]).min(1) > .15]
    k = np.linalg.norm((V[:, None] - lobes[None, :, :3]) / lobes[None, :, 3:6], axis=2)
    lobe, bord = k.argmin(1), np.minimum(k.min(1), 1.05)
    dehors = uni((V - lobes[lobe, :3]) / lobes[lobe, 3:6])
    # rameaux : du plus proche du bois au plus lointain, chacun peut porter les suivants
    d0 = cKDTree(P).query(V)[0]
    pts, ray, debut, touffes = [], [], [0], []
    for lot in np.array_split(np.argsort(d0), 14):
        A = cKDTree(P); dd, vv = A.query(V[lot], k=32)
        plus = []
        for o, d, j in zip(lot, dd, vv):
            v = V[o]
            e = v - P[j]
            cosinus = (e * T[j]).sum(1) / (d + 1e-9)
            q = int((d * (1 + .8 * np.clip(.45 - cosinus, 0, None)) + np.where(R[j] > .06, .18, 0)).argmin())
            j, l = j[q], d[q]
            axe = unit(.4 * T[j] + .5 * dehors[o] + np.array((0, 0, .42)))
            if l < .05:
                touffes.append((P[j], T[j], axe, bord[o], lobe[o])); continue
            dep, arr = unit(.6 * T[j] + .8 * unit(v - P[j]) + .15 * g.normal(size=3)), unit(.75 * dehors[o] + .5 * unit(v - P[j]) + np.array((0, 0, .4)) + .22 * g.normal(size=3))
            s = np.linspace(0, 1, max(5, math.ceil(l * 1.2 / .05)))[:, None]
            c = (2 * s ** 3 - 3 * s ** 2 + 1) * P[j] + (s ** 3 - 2 * s ** 2 + s) * dep * l + (3 * s ** 2 - 2 * s ** 3) * v + (s ** 3 - s ** 2) * arr * l * .85
            c = sinue(c, g, .022 * min(1, l / .5), .22)
            long = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
            r = np.minimum(.0055 + .010 * (long[-1] - long), max(.006, .8 * R[j]))
            pts.append(c); ray.append(r); debut.append(debut[-1] + len(c)); plus.append((c, r, uni(np.gradient(c, axis=0))))
            touffes.append((c[-1], plus[-1][2][-1], axe, bord[o], lobe[o]))
        if plus:
            P, R, T = np.r_[P, np.concatenate([a for a, _, _ in plus])], np.r_[R, np.concatenate([b for _, b, _ in plus])], np.r_[T, np.concatenate([c for _, _, c in plus])]
    # rosettes : angle d'or, la première feuille au bout et dressée, les suivantes plus ouvertes et plus basses sur le rameau
    pos, tan, axe, bd, lo = (np.array(x) for x in zip(*touffes))
    nb = g.integers(6, 10, len(pos)); o = np.repeat(np.arange(len(pos)), nb); idx = np.concatenate([np.arange(k) for k in nb])
    a, b, c = 1.12 - .17 * idx + g.uniform(-.26, .26, len(o)), g.uniform(-.45, .45, len(o)), idx * 2.39996 + g.uniform(0, 6.28, len(pos))[o] + g.uniform(-.35, .35, len(o))
    z = uni(axe)[o]; x = uni(np.cross(np.where(abs(z[:, :1]) < .9, [[1., 0, 0]], [[0, 1., 0]]), z)); B = np.stack([x, np.cross(z, x), z], 2)
    ca, sa, cb, sb, cc, sc, O, I = np.cos(a), np.sin(a), np.cos(b), np.sin(b), np.cos(c), np.sin(c), 0 * a, 0 * a + 1
    M = lambda *l: np.stack(l, 1).reshape(-1, 3, 3)
    Q = B @ M(cc, -sc, O, sc, cc, O, O, O, I) @ M(cb, O, sb, O, I, O, -sb, O, cb) @ M(I, O, O, O, ca, -sa, O, sa, ca)
    p = pos[o] - tan[o] * .004 * idx[:, None]
    ctr = lobes[lo[o], :3]
    milieu = lobes[:, :3].mean(0)
    # lumière : chaque nuage est un volume, l'arbre entier à peine
    norm = uni(uni((p - ctr) / lobes[lo[o], 3:6]) + .35 * uni(p - milieu) + (0, 0, .25))
    haut = np.clip((p - ctr)[:, 2] / lobes[lo[o], 5], -1, 1)
    for c, r in L:
        k = np.flatnonzero(r > FIN)
        a = max(0, k[-1] - 2) if len(k) > 3 else 0
        if len(c) - a > 2:
            pts.append(c[a:]); ray.append(np.minimum(r[a:], FIN * 1.15)); debut.append(debut[-1] + len(c) - a)
    return dict(rameaux=len(pts) - len(L), pts=np.concatenate(pts).astype('f'), ray=np.concatenate(ray).astype('f'), debut=np.array(debut), pos=p.astype('f'), quat=Rotation.from_matrix(Q).as_quat().astype('f'),
                taille=(.262 * g.uniform(.76, 1.16, len(o)) * (.80 + .06 * np.minimum(idx, 4))).astype('f'), var=g.integers(0, 6, len(o)).astype('i4'), norm=norm.astype('f'),
                teinte=np.clip(bd[o] * .44 + .13 * haut + g.uniform(-.08, .32, len(o)) + (2 - idx) * .03, 0, 1).astype('f'))


if __name__ == '__main__':
    d = sys.argv[1]
    for nom in sys.argv[2:]:
        h = habille(np.load(f'{d}/{nom}.npz'), int(nom[1:]) + 500)
        np.savez(f'{d}/{nom}_habit.npz', **h)
        print(nom, 'touffes', len(np.unique(np.round(h['pos'], 2), axis=0)), 'feuilles', len(h['pos']), 'rameaux', len(h['debut']) - 1, 'longueur max', round(max(np.linalg.norm(h['pts'][b - 1] - h['pts'][a]) for a, b in zip(h['debut'], h['debut'][1:])), 2))
