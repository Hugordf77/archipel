"""Épée : champs de distance (numpy) et maillage OpenVDB. Le bois pousse d'un seul tenant : tout se fond par union douce."""
from concurrent.futures import ThreadPoolExecutor

import numpy as np

F = np.float32


def pchip(x, y, q):
    """Interpolation cubique monotone (Fritsch-Carlson) : aucune bosse entre deux cotes relevées."""
    x, y, q = (np.asarray(v, float) for v in (x, y, q))
    h, d = np.diff(x), np.diff(y) / np.diff(x)
    p = np.zeros_like(y)
    if len(x) > 2:
        w1, w2 = 2 * h[1:] + h[:-1], h[1:] + 2 * h[:-1]
        ok = d[:-1] * d[1:] > 0
        p[1:-1][ok] = ((w1 + w2)[ok]) / (w1[ok] / d[:-1][ok] + w2[ok] / d[1:][ok])
    p[0], p[-1] = d[0], d[-1]
    i = np.clip(np.searchsorted(x, q) - 1, 0, len(x) - 2)
    t = (q - x[i]) / h[i]
    return ((1 + 2 * t) * (1 - t) ** 2) * y[i] + t * (1 - t) ** 2 * h[i] * p[i] + t * t * (3 - 2 * t) * y[i + 1] + t * t * (t - 1) * h[i] * p[i + 1]


def lisse(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def courbe(pts, pas):
    """Catmull-Rom centripète puis rééchantillonnage régulier ; pts (n, k), les 3 premières colonnes sont la position."""
    p = np.asarray(pts, float)
    if len(p) > 2:
        e = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
        t = np.r_[0, np.cumsum(np.sqrt(np.linalg.norm(np.diff(e[:, :3], axis=0), axis=1)) + 1e-9)]
        res = []
        for i in range(1, len(e) - 2):
            u = np.linspace(t[i], t[i + 1], 24, endpoint=False)[:, None]
            a1, a2, a3 = (((t[i + k] - u) * e[i + k - 1] + (u - t[i + k - 1]) * e[i + k]) / (t[i + k] - t[i + k - 1]) for k in (0, 1, 2))
            b1 = ((t[i + 1] - u) * a1 + (u - t[i - 1]) * a2) / (t[i + 1] - t[i - 1])
            b2 = ((t[i + 2] - u) * a2 + (u - t[i]) * a3) / (t[i + 2] - t[i])
            res.append(((t[i + 1] - u) * b1 + (u - t[i]) * b2) / (t[i + 1] - t[i]))
        p = np.vstack(res + [p[-1:]])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p[:, :3], axis=0), axis=1))]
    q = np.linspace(0, s[-1], max(2, int(s[-1] / pas) + 1))
    return np.stack([np.interp(q, s, p[:, k]) for k in range(p.shape[1])], 1)


def bruit(p, graine=0):
    """Bruit de valeur lissé, 0 à 1 ; p (n, 3) en unités de maille."""
    i = np.floor(p).astype(np.int64)
    f = (p - i).astype(F)
    f = f * f * (3 - 2 * f)
    r = np.zeros(len(p), F)
    for c in range(8):
        d = np.array([c & 1, c >> 1 & 1, c >> 2 & 1])
        q = i + d
        h = (q[:, 0] * 73856093 ^ q[:, 1] * 19349663 ^ q[:, 2] * 83492791 ^ graine * 2654435761) & 0xffffffff
        h = ((h ^ h >> 15) * 2246822519) & 0xffffffff
        h = ((h ^ h >> 13) * 3266489917) & 0xffffffff
        r += ((h ^ h >> 16) & 0xffff).astype(F) / 65535 * np.prod(np.where(d, f, 1 - f), axis=1)
    return r


def adoucit(c, sigma, pas):
    """Lisse une ligne échantillonnée au pas donné ; les bouts ne bougent pas."""
    n = min(int(3 * sigma / pas) + 1, len(c) - 2)
    g = np.exp(-.5 * (np.arange(-n, n + 1) * pas / sigma) ** 2)
    g /= g.sum()
    e = np.vstack([2 * c[0] - c[n:0:-1], c, 2 * c[-1] - c[-2:-n - 2:-1]])
    return np.stack([np.convolve(e[:, k], g, "valid") for k in range(c.shape[1])], 1)


def repere(p, n0=None):
    """Tangentes et normales le long d'une ligne ; sans normales données, elles sont transportées sans torsion."""
    t = np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    if n0 is None:
        v = np.array([0, -1., 0]) if abs(t[0, 1]) < .9 else np.array([1., 0, 0])
        n0 = np.empty_like(p)
        for i in range(len(p)):
            v = v - t[i] * (v @ t[i])
            v /= np.linalg.norm(v)
            n0[i] = v
    n = n0 - t * (n0 * t).sum(1)[:, None]
    return t, n / np.linalg.norm(n, axis=1)[:, None]


class Grille:
    def __init__(self, bas, haut, voxel):
        self.o, self.v = np.asarray(bas, float), voxel
        self.n = tuple(int(np.ceil(k)) + 1 for k in (np.asarray(haut) - self.o) / voxel)
        self.loin = 6 * voxel
        self.f = np.full(self.n, self.loin, F)

    def boite(self, bas, haut):
        i0 = np.clip(((bas - self.o) / self.v).astype(int), 0, self.n)
        i1 = np.clip(((haut - self.o) / self.v).astype(int) + 2, 0, self.n)
        return tuple(slice(a, b) for a, b in zip(i0, i1))

    @staticmethod
    def douce(f, d, k):
        """Union douce de d dans f, sur place : k = largeur du congé, en mètres."""
        if k <= 0:
            np.minimum(f, d, out=f)
            return
        h = np.clip(k - np.abs(f - d), 0, None) / k
        f[...] = np.minimum(f, d) - h * h * k * .25

    def zone(self, c, k):
        c = np.asarray(c, float)
        marge = c[:, 3:5].max() * 1.3 + self.loin + k
        return self.boite(c[:, :3].min(0) - marge, c[:, :3].max(0) + marge)

    def brin(self, c, normales, zone, k, fibre, marge=None):
        """Distance à un tube (x, y, z, b, a), a suivant la normale ; `fibre` = (profondeur relative, nombre de sillons, torsion, graine).
        `marge` : distance utile autour du tube, si elle est plus courte que le congé k."""
        c = np.asarray(c, float)
        T, N = repere(c[:, :3], normales)
        o = [q.start for q in zone]
        forme = [q.stop - q.start for q in zone]
        loin = self.loin + (k if marge is None else marge)
        loc = np.full(forme, self.loin + k, F)
        if fibre:
            long, angle = np.zeros(forme, F), np.zeros(forme, np.float16)
        s0 = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c[:, :3], axis=0), axis=1))]
        for i in range(len(c) - 1):
            p0, p1 = c[i, :3], c[i + 1, :3]
            l = s0[i + 1] - s0[i]
            d = (p1 - p0) / l
            r = c[i:i + 2, 3:5].max() + loin
            b = self.boite(np.minimum(p0, p1) - r, np.maximum(p0, p1) + r)
            b = tuple(slice(max(q.start, w.start), min(q.stop, w.stop)) for q, w in zip(b, zone))
            if min(q.stop - q.start for q in b) <= 0:
                continue
            x, y, z = (np.arange(q.start, q.stop).reshape([-1 if j == m else 1 for m in range(3)]).astype(F) * F(self.v) + F(self.o[j] - p0[j])
                       for j, q in enumerate(b))
            t = np.clip(x * F(d[0]) + y * F(d[1]) + z * F(d[2]), 0, l)
            x, y, z = x - t * F(d[0]), y - t * F(d[1]), z - t * F(d[2])
            u1 = t / F(l)
            rb, ra = (F(c[i, j]) * (1 - u1) + F(c[i + 1, j]) * u1 for j in (3, 4))
            n = N[i] - d * (N[i] @ d)
            n /= np.linalg.norm(n)
            m = np.cross(d, n)
            u = x * F(n[0]) + y * F(n[1]) + z * F(n[2])
            w = x * F(m[0]) + y * F(m[1]) + z * F(m[2])
            # la normale tourne le long du tronçon : sans cela, chaque tronçon décale le fil et l'écorce se strie en peigne
            n2 = N[i + 1] - d * (N[i + 1] @ d)
            v = F(np.arctan2(n2 @ m, n2 @ n)) * u1
            u, w = u * (1 - v * v / 2) + w * v, w * (1 - v * v / 2) - u * v
            q2 = x * x + y * y + z * z
            g = np.sqrt(u * u / (ra * ra) + np.maximum(q2 - u * u, 0) / (rb * rb))
            e = np.where(g < .2, -np.minimum(ra, rb) * (1 - g), (g - 1) * np.sqrt(q2 + 1e-14) / np.maximum(g, 1e-3))
            v = tuple(slice(q.start - o[j], q.stop - o[j]) for j, q in enumerate(b))
            vue = loc[v]
            pres = e < vue
            if fibre:
                utile = pres & (np.abs(e) < self.loin)
                long[v][utile] = (np.broadcast_to(t, e.shape)[utile] + F(s0[i]))
                angle[v][utile] = np.arctan2(w[utile], u[utile])
            vue[pres] = e[pres]
        if fibre:
            amp, nb, tors, graine = fibre
            idx = np.nonzero(np.abs(loc) < self.loin * .95)
            s, th = long[idx].astype(F), angle[idx].astype(F)
            rm = c[:, 3:5].mean(1)
            av0 = np.r_[0, np.cumsum(np.diff(s0) / rm[:-1])]  # longueur comptée en rayons : le grain suit l'épaisseur
            r, av = np.interp(s, s0, rm).astype(F), np.interp(s, s0, av0).astype(F)
            ph, ray = th + tors * av, nb / (2 * np.pi)
            co, si = np.cos(ph) * ray, np.sin(ph) * ray
            n1 = bruit(np.stack([co, si, av * .10], 1), graine)
            n2 = bruit(np.stack([co * .45 + 9, si * .45, av * .13], 1), graine + 1)
            n3 = bruit(np.stack([co * 2.3, si * 2.3 + 5, av * .34], 1), graine + 2)
            # une fente plus étroite que deux voxels se crénelle : elle s'élargit, et le fil le plus fin s'efface
            maille = nb * F(self.v) / (2 * np.pi * r)
            l1, l3 = np.clip(1.4 * maille, .11, .40), np.clip(1.4 * 2.3 * maille, .16, .45)
            sillon = 1 - lisse(0, l1, np.abs(n1 - .5))  # fentes longues, là où le bruit étiré passe par sa moyenne
            fin = (1 - lisse(0, l3, np.abs(n3 - .5))) * lisse(.45, .30, l3)
            loc[idx] += amp * r * (1.25 * sillon * (.5 + 1.0 * n2) + .36 * fin + .6 * (.5 - n2))
        return loc

    def tube(self, c, normales=None, k=.006, fibre=None):
        z = self.zone(c, k)
        self.douce(self.f[z], self.brin(c, normales, z, k, fibre), k)

    def torsade(self, c, normales, k, cordons, tours, fibre, serre=.0008, ame=.84, gros=.46):
        """Racine en torsade : une âme et des cordons qui tournent autour, chacun avec son fil ; fondue ensuite dans le bois."""
        c = np.asarray(c, float)
        z = self.zone(c, k)
        T, N = repere(c[:, :3], normales)
        M = np.cross(T, N)
        a = c.copy()
        a[:, 3:5] *= ame
        s = np.linspace(0, 1, len(c))
        alea = np.random.default_rng(fibre[3])
        lots = [(a, N, fibre, None)]
        for j in range(cordons):
            ph = 2 * np.pi * (j / cordons + tours * s) + alea.uniform(-.25, .25) + .22 * np.sin(2 * np.pi * (s * alea.uniform(1.5, 3) + alea.random()))
            f = gros * alea.uniform(.82, 1.12) * (1 + .07 * np.sin(2 * np.pi * (s * alea.uniform(2, 4) + alea.random())))
            q = c.copy()
            q[:, :3] += N * (np.cos(ph) * c[:, 4] * (1.02 - f))[:, None] + M * (np.sin(ph) * c[:, 3] * (1.02 - f))[:, None]
            q[:, 3:5] *= np.asarray(f)[:, None]
            lots.append((q, None, (fibre[0] * 1.1, max(5, fibre[1] * .6), fibre[2], fibre[3] + 10 + j * 3), serre))
        g = None
        with ThreadPoolExecutor(2) as ex:
            for d in ex.map(lambda l: self.brin(l[0], l[1], z, k, l[2], l[3]), lots):
                if g is None:
                    g = d
                else:
                    self.douce(g, d, serre)
        self.douce(self.f[z], g, k)

    def creuse(self, c, k):
        """Retire un tube, bords adoucis."""
        z = self.zone(c, k)
        d = -self.brin(c, None, z, k, None)
        f = self.f[z]
        h = np.clip(k - np.abs(f - d), 0, None) / k
        f[...] = np.maximum(f, d) + h * h * k * .25

    def polit(self):
        """Filtre 1-2-1 sur les trois axes : efface les marches d'un voxel, garde les sillons."""
        for k in range(3):
            v = np.moveaxis(self.f, k, 0)
            avant = v[0].copy()
            for i in range(1, len(v) - 1):
                ici = v[i].copy()
                v[i] = (avant + 2 * ici + v[i + 1]) * F(.25)
                avant = ici

    def valeur(self, p):
        """Champ aux points p (voxel le plus proche)."""
        i = np.clip(np.round((np.asarray(p) - self.o) / self.v).astype(int), 0, np.array(self.n) - 1)
        return self.f[tuple(i.T)]

    def maille(self):
        import openvdb as vdb
        g = vdb.FloatGrid(self.loin)
        g.copyFromArray(np.clip(self.f, -self.loin, self.loin))
        pts, quads = g.convertToQuads(0.0)
        return pts * self.v + self.o, quads
