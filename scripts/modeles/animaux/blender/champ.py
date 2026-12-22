"""Animaux : champ de distance (numpy) et maillage par OpenVDB. Repère du jeu : x à gauche de la bête, y en haut, z devant ;
mètres du modèle avant l'échelle du jeu. Tout est symétrique : le champ se calcule sur x >= 0."""
import numpy as np
import openvdb

F = np.float32


def rot(ax, ay=0, az=0):
    """Rotation X, puis Y, puis Z (rad)."""
    c, s = np.cos([ax, ay, az]), np.sin([ax, ay, az])
    X = np.array([[1, 0, 0], [0, c[0], -s[0]], [0, s[0], c[0]]])
    Y = np.array([[c[1], 0, s[1]], [0, 1, 0], [-s[1], 0, c[1]]])
    Z = np.array([[c[2], -s[2], 0], [s[2], c[2], 0], [0, 0, 1]])
    return Z @ Y @ X


def lisse(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def bruit(p, freq, graine):
    """Bruit de valeurs lissé, de -1 à 1, aux points p (n×3)."""
    r = np.random.default_rng(graine)
    tab = r.uniform(-1, 1, (32, 32, 32)).astype(F)
    q = np.asarray(p, F) * np.asarray(freq, F) + r.uniform(0, 32, 3).astype(F)
    i = np.floor(q).astype(np.int32)
    t = q - i
    t = t * t * (3 - 2 * t)
    i &= 31
    j = (i + 1) & 31
    res = np.zeros(len(q), F)
    for a in (0, 1):
        wa = t[:, 0] if a else 1 - t[:, 0]
        xa = j[:, 0] if a else i[:, 0]
        for b in (0, 1):
            wb = wa * (t[:, 1] if b else 1 - t[:, 1])
            yb = j[:, 1] if b else i[:, 1]
            res += wb * ((1 - t[:, 2]) * tab[xa, yb, i[:, 2]] + t[:, 2] * tab[xa, yb, j[:, 2]])
    return res


def ellipsoide(p, c, r, R=None):
    q = p - np.asarray(c, F)
    if R is not None:
        q = q @ np.asarray(R, F)
    r = np.asarray(r, F)
    a = np.linalg.norm(q / r, axis=1)
    b = np.linalg.norm(q / (r * r), axis=1)
    return np.where(a < 1e-3, -r.min(), a * (a - 1) / np.maximum(b, 1e-6))


def super_ellipsoide(p, c, r, n, R=None):
    """Ellipsoïde aux joues pleines (exposant n > 2), comme `surface` du kit des modèles ; distance le long du rayon."""
    q = p - np.asarray(c, F)
    if R is not None:
        q = q @ np.asarray(R, F)
    a = (np.abs(q / np.asarray(r, F)) ** n).sum(1) ** (1 / n)
    return np.where(a < 1e-3, -min(r), (1 - 1 / np.maximum(a, 1e-3)) * np.linalg.norm(q, axis=1))


def tube(p, pts):
    """Tube à rayons variables : points (x, y, z, r) ou (x, y, z, rx, r) ; rx : demi-largeur en x."""
    d = np.full(len(p), 9, F)
    for a, b in zip(pts[:-1], pts[1:]):
        a, b = np.asarray(a, F), np.asarray(b, F)
        u = b[:3] - a[:3]
        t = np.clip(((p - a[:3]) @ u) / (u @ u), 0, 1)
        q = p - a[:3] - t[:, None] * u
        r = a[-1] + (b[-1] - a[-1]) * t
        if len(a) == 5:
            rx = a[3] + (b[3] - a[3]) * t
            k = np.sqrt((q[:, 0] / rx) ** 2 + (q[:, 1] ** 2 + q[:, 2] ** 2) / r ** 2)
            e = (k - 1) * np.minimum(rx, r)
        else:
            e = np.linalg.norm(q, axis=1) - r
        d = np.minimum(d, e)
    return d


def union(f, d, k):
    h = np.clip(k - np.abs(f - d), 0, None) / k
    return np.minimum(f, d) - h * h * k * .25


def retrait(f, d, k):
    """Creuse d dans f, bords adoucis."""
    h = np.clip(k - np.abs(f + d), 0, None) / k
    return np.maximum(f, -d) + h * h * k * .25


def champ(p, formes):
    """formes : ('e', centre, rayons, congé[, rotation]) ; ('t', points, congé) ; ('s', centre, rayons, n, congé) ; ('-e', …) et ('-t', …) creusent ;
    ('g', formes, congé) : groupe calculé à part (laine, peau), puis réuni."""
    f = np.full(len(p), .2, F)
    for s in formes:
        if s[0] == "g":
            f = union(f, champ(p, s[1]), s[2])
            continue
        if s[0] == "s":
            c, r, n, k = s[1:5]
            m = max(r) + k + .05
            g = np.flatnonzero((np.abs(p - np.asarray(c, F)) < m).all(1))
            d = super_ellipsoide(p[g], c, r, n, s[5] if len(s) > 5 else None)
        elif s[0].endswith("e"):
            c, r, k = s[1:4]
            m = max(r) + k + .05
            g = np.flatnonzero((np.abs(p - np.asarray(c, F)) < m).all(1))
            d = ellipsoide(p[g], c, r, s[4] if len(s) > 4 else None)
        else:
            pts, k = s[1:3]
            a = np.array([q[:3] for q in pts])
            m = max(max(q[3:]) for q in pts) + k + .05
            g = np.flatnonzero(((p > a.min(0) - m) & (p < a.max(0) + m)).all(1))
            d = tube(p[g], pts)
        f[g] = retrait(f[g], d, k) if s[0][0] == "-" else union(f[g], d, k)
    return f


def maille(formes, bas, haut, v, deforme=None, polit=1):
    """Surface du champ (points, quads), dans une boîte [bas, haut] ; pas v (m) ; x calculé d'un seul côté."""
    nx = int(np.ceil(haut[0] / v)) + 2
    ny, nz = (int(np.ceil((haut[i] - bas[i]) / v)) for i in (1, 2))
    y, z = np.meshgrid(bas[1] + np.arange(ny) * v, bas[2] + np.arange(nz) * v, indexing="ij")
    f = np.empty((nx, ny, nz), F)
    for i in range(nx):
        p = np.stack([np.full(y.size, i * v), y.ravel(), z.ravel()], 1).astype(F)
        g = champ(p, formes)
        if deforme is not None:
            pres = np.flatnonzero(np.abs(g) < 6 * v)
            if len(pres):
                g[pres] += deforme(p[pres])
        f[i] = g.reshape(ny, nz)
    f = np.concatenate([f[:0:-1], f])  # miroir
    for _ in range(polit):
        for k in range(3):
            m = np.moveaxis(f, k, 0)
            m[1:-1] = (m[:-2] + 2 * m[1:-1] + m[2:]) * F(.25)
    g = openvdb.FloatGrid(6 * v)
    g.copyFromArray(np.clip(f, -6 * v, 6 * v))
    pts, quads = g.convertToQuads(0.0)
    return (pts * v + np.array([-(nx - 1) * v, bas[1], bas[2]])).astype(F), quads
