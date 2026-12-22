"""Étoffe les côtés plats du chêne (version jeu) : des branches maîtresses déjà sculptées sont reprises avec leur bois, leurs
rameaux et leurs feuilles, puis tournées autour du tronc vers l'avant (-Y) et l'arrière (+Y). Les textures servent telles quelles.
"""
import numpy as np

# branche reprise, azimut voulu (degrés, 0 = +X, 90 = arrière), échelle, montée (m)
REPRISES = [('B', -78, 1.0, .55), ('C', -104, .88, -.35), ('E', -84, 1.0, -.35), ('A', 84, .86, .1), ('D', 68, 1.05, -.5)]
ENFONCE = .16  # m : la coupe entre dans le tronc


def plus_proche(p, q, r=None, paquet=2000):
    """Indice du point de q le plus proche de chaque p (à la surface si les rayons r sont donnés)."""
    o = np.empty(len(p), int)
    for a in range(0, len(p), paquet):
        d = np.linalg.norm(p[a:a + paquet, None] - q[None], axis=2)
        o[a:a + paquet] = (d if r is None else d - r).argmin(1)
    return o


class Etoffe:
    def __init__(s, tiges):
        s.tiges = {t['nom']: t for t in tiges}
        noms = list(s.tiges); s.enfants = {n: {n} for n in noms}
        for n in noms:
            p = s.tiges[n]['parent']
            while p in s.enfants:
                s.enfants[p].add(n); p = s.tiges[p]['parent']
        P, R, T = [], [], []
        for k, n in enumerate(noms):  # points resserrés à 4 cm
            p, r = np.array(s.tiges[n]['p'], float), np.array(s.tiges[n]['r'], float)
            l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
            x = np.linspace(0, l[-1], max(2, int(l[-1] / .04)))
            P.append(np.stack([np.interp(x, l, p[:, c]) for c in range(3)], 1)); R.append(np.interp(x, l, r)); T += [k] * len(x)
        s.P, s.R, s.T, s.noms = np.concatenate(P), np.concatenate(R), np.array(T), noms
        tr = np.array(s.tiges['tronc']['p'], float)
        axe = lambda z: np.array([np.interp(z, tr[:, 2], tr[:, 0]), np.interp(z, tr[:, 2], tr[:, 1]), z])
        s.reprises = []
        for n, az, e, dz in REPRISES:
            p = np.array(s.tiges[n]['p'], float); v = p[-1] - p[0]
            a = np.radians(az) - np.arctan2(v[1], v[0]); co, si = np.cos(a), np.sin(a)
            vers = np.array([np.cos(np.radians(az)), np.sin(np.radians(az)), 0])
            s.reprises.append((s.enfants[n], np.array([[co, -si, 0], [si, co, 0], [0, 0, 1]]), e, p[0], axe(p[0][2] + dz) - vers * ENFONCE))

    def tige(s, p, surface=False):
        return np.array(s.noms)[s.T[plus_proche(p, s.P, s.R if surface else None, 400)]]

    def bois(s, v, i):
        """Maillage (x y z, normale, uv) avec ses branches reprises."""
        n = s.tige(v[:, :3].astype(float), True); f = i.reshape(-1, 3); V, I = [v], [f]; base = len(v)
        for fam, R, e, o, b in s.reprises:
            g = f[np.isin(n, list(fam))[f].all(1)]
            u, g = np.unique(g, return_inverse=True); w = v[u].copy()
            w[:, :3] = ((v[u, :3] - o) * e) @ R.T + b; w[:, 3:6] = v[u, 3:6] @ R.T
            V.append(w); I.append(g.reshape(-1, 3) + base); base += len(w)
        return np.concatenate(V).astype(np.float32), np.concatenate(I).ravel()

    def tubes(s, tubes):
        n = s.tige(np.array([t[0][0] for t in tubes])); s.depart = n
        s.pts = np.concatenate([t[0] for t in tubes]); s.de = np.repeat(n, [len(t[0]) for t in tubes])
        return tubes + [(((p - o) * e) @ R.T + b, r, k) for fam, R, e, o, b in s.reprises for (p, r, k), m in zip(tubes, n) if m in fam]

    def feuilles(s, M, *autres):
        """Matrices et attributs (un par feuille) ; chaque feuille suit le rameau qui la porte. Rend aussi l'indice d'origine et la rotation."""
        n = s.de[plus_proche(M[:, :3, 3], s.pts, None, 300)]; MM, O, RR = [M], [np.arange(len(M))], [np.broadcast_to(np.eye(3), (len(M), 3, 3))]
        for fam, R, e, o, b in s.reprises:
            k = np.flatnonzero(np.isin(n, list(fam))); m = M[k].copy()
            m[:, :3, :3] = R @ M[k, :3, :3]; m[:, :3, 3] = ((M[k, :3, 3] - o) * e) @ R.T + b
            MM.append(m); O.append(k); RR.append(np.broadcast_to(R, (len(k), 3, 3)))
            print('  reprise', len(k), 'feuilles')
        return np.concatenate(MM), np.concatenate(O), np.concatenate(RR)
