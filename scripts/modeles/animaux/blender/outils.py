"""Outils communs aux animaux : tubes balayés, courbes, sabots, mèches (points, faces)."""
import numpy as np
import openvdb

import champ as ch

F = np.float32


def unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


def balaye(pts, rayons, cotes, aplati=None, haut=(0, 1, 0), bouts=True):
    """Tube le long de pts : (points, faces). aplati : rapport de l'épaisseur à la largeur, par point."""
    pts = np.asarray(pts, float)
    t = np.gradient(pts, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    n = np.asarray(haut, float)
    v, f = [], []
    for i, p in enumerate(pts):
        n = unit(n - t[i] * (n @ t[i]))
        b = np.cross(t[i], n)
        a = np.arange(cotes) * 2 * np.pi / cotes
        k = 1 if aplati is None else aplati[i]
        v.append(p + rayons[i] * (np.cos(a)[:, None] * b + np.sin(a)[:, None] * n * k))
        if i:
            o, q = (i - 1) * cotes, i * cotes
            f += [(o + j, o + (j + 1) % cotes, q + (j + 1) % cotes, q + j) for j in range(cotes)]
    v = np.concatenate(v)
    if bouts:
        m = len(v)
        v = np.concatenate([v, pts[:1], pts[-1:]])
        f += [(m, (j + 1) % cotes, j) for j in range(cotes)]
        q = (len(pts) - 1) * cotes
        f += [(m + 1, q + j, q + (j + 1) % cotes) for j in range(cotes)]
    return v, f


def courbe(pts, n):
    """Spline de Catmull-Rom par les points."""
    p = np.asarray(pts, float)
    p = np.concatenate([2 * p[:1] - p[1:2], p, 2 * p[-1:] - p[-2:-1]])
    r = []
    for u in np.linspace(0, len(p) - 3 - 1e-6, n):
        i = int(u)
        t = u - i
        a, b, c, d = p[i:i + 4]
        r.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(r)


def sabot(x, z, v=.0016):
    """Deux onglons : champ à part, plus fin ; semelle plate, fente au milieu, pince arrondie vers l'avant."""
    f = []
    bas, haut = np.array([x - .068, -.004, z - .075]), np.array([x + .068, .075, z + .095])
    n = [int(k) for k in np.ceil((haut - bas) / v)]
    g = np.stack(np.meshgrid(*[bas[i] + np.arange(n[i]) * v for i in range(3)], indexing="ij"), -1).reshape(-1, 3).astype(F)
    d = np.full(len(g), .1, F)
    for s in (-1, 1):
        q = g - np.array([x + s * .0265, 0, z], F)
        h = np.clip(q[:, 1] / .058, 0, 1)
        # muraille inclinée : plus large et plus longue au sol qu'à la couronne
        q[:, 0] /= 1 - .17 * h
        q[:, 2] = (q[:, 2] - .016 * (1 - h)) / (1 - .20 * h)
        e = ch.super_ellipsoide(q, (0, .018, .004), (.0275, .046, .058), 2.6)
        e = np.maximum(e, .0022 - (g[:, 0] - x) * s)  # face interne droite
        d = np.minimum(d, e)
    d = np.maximum(d, -g[:, 1] + .0005)
    d = np.maximum(d, g[:, 1] - .060)
    d -= .0009 * np.sin(g[:, 1] * 2 * np.pi / .0092) * ch.lisse(.052, .02, g[:, 1])  # cernes de la corne
    d = d.reshape(n)
    for _ in range(2):
        for k in range(3):
            m = np.moveaxis(d, k, 0)
            m[1:-1] = (m[:-2] + 2 * m[1:-1] + m[2:]) * F(.25)
    o = openvdb.FloatGrid(5 * v)
    o.copyFromArray(np.clip(d, -5 * v, 5 * v))
    p, q = o.convertToQuads(0.0)
    return p * v + bas, [tuple(int(a) for a in k) for k in q]


def assemble(lots):
    v, f, k = [], [], 0
    for p, q in lots:
        v.append(np.asarray(p, float))
        f += [tuple(int(a) + k for a in t) for t in q]
        k += len(p)
    return np.concatenate(v), f


def meche(pts, large, cotes=5, n=7):
    """Mèche effilée : ventre au tiers, pointe fine."""
    u = np.linspace(0, 1, n)
    r = large * (.55 + 1.5 * u * (1 - u) + .25 * (1 - u)) * np.clip((1 - u) * 3.2, .05, 1)
    return balaye(courbe(pts, n), r, cotes)


# ---- œil, collier et cloche, à la taille de la bête ----
def sur(formes, c, d, loin=.35):
    """Point de la peau et normale, vus de c dans la direction d."""
    c, d = np.asarray(c, float), np.asarray(d, float)
    d = d / np.linalg.norm(d)
    r = np.linspace(.01, loin, 1600)
    f = ch.champ((c + d * r[:, None]).astype(F), formes)
    p = c + d * r[np.flatnonzero(f < 0)[-1]]
    e = .003
    n = np.array([np.diff(ch.champ(np.array([p - e * u, p + e * u], F), formes))[0] for u in np.eye(3)])
    return p, n / np.linalg.norm(n)


class Oeil:
    """Perle noire à fleur de peau (côté gauche, x > 0) et ses paupières, sans cils ; mêmes proportions que l'œil de la vache."""

    def __init__(self, formes, centre, vers, rayon, haut=.70, bas=.66, enfonce=.60, gonfle=1.16):
        p, n = sur(formes, centre, np.asarray(vers) - centre)
        self.rayon, self.centre = rayon, p - n * rayon * enfonce
        self.regard = unit(n + np.array([0, -.10, .10]))
        self.haut = unit(np.array([0, 1, 0]) - self.regard[1] * self.regard)
        self.dehors = np.cross(self.haut, self.regard)
        self.cadre = np.stack([self.dehors, self.haut, self.regard], 1)
        r, k, c, q = rayon, rayon / .0315, self.centre, self.cadre
        self.formes = [
            ("e", tuple(c), (r * gonfle,) * 3, .022 * k),
            ("e", tuple(c + self.haut * .020 * k + self.regard * .012 * k), (.034 * k, .012 * k, .020 * k * (gonfle / 1.16) ** 3), .020 * k, q),
            ("-e", tuple(c + self.regard * r * 1.02), (r * .90, r * .63, r * .62), .006 * k, q),
            ("-e", tuple(c), (r * .985,) * 3, .001),
            ("t", self.bord(haut, .0040 * k), .005 * k),
            ("t", self.bord(-bas, .0034 * k), .005 * k),
        ]

    def bord(self, ouv, epais, n=13):
        pts = []
        for i in range(n):
            a = -1 + 2 * i / (n - 1)
            th, ph = a * 1.02, ouv * (1 - abs(a) ** 2.1) + .05 * a
            d = self.regard * np.cos(th) * np.cos(ph) + self.dehors * np.sin(th) * np.cos(ph) + self.haut * np.sin(ph)
            pts.append((*(self.centre + d * self.rayon * 1.07).tolist(), epais * (1 - .35 * abs(a) ** 3)))
        return pts

    def billes(self):
        """Les deux billes ; seule la face visible sert."""
        u, v = np.meshgrid(np.linspace(0, np.pi * .62, 14), np.arange(28) * 2 * np.pi / 28, indexing="ij")
        b = self.centre + self.rayon * (np.cos(u)[..., None] * self.regard + np.sin(u)[..., None] * (np.cos(v)[..., None] * self.dehors + np.sin(v)[..., None] * self.haut))
        b = b.reshape(-1, 3)
        f = [(i * 28 + j, (i + 1) * 28 + j, (i + 1) * 28 + (j + 1) % 28, i * 28 + (j + 1) % 28) for i in range(13) for j in range(28)]
        s = np.cross(b[f[90][1]] - b[f[90][0]], b[f[90][2]] - b[f[90][0]]) @ (b[f[90][0]] - self.centre)
        f = f if s > 0 else [q[::-1] for q in f]
        return assemble([(b, f), (b * (-1, 1, 1), [q[::-1] for q in f])])


class Collier:
    """Collier de cuir bleu, boucle et cloche de laiton (la marque des bêtes du troupeau), taille k ; col, axe : son plan ; corps :
    volumes qu'il entoure."""

    def __init__(self, col, axe, corps, k=.8, marge=0., n=144, evase=1.):
        self.col, self.axe, self.k, self.n = np.asarray(col, float), unit(axe), k, n
        e1, e2 = np.array([1., 0, 0]), np.cross(self.axe, [1., 0, 0])
        a = np.arange(n) * 2 * np.pi / n
        self.d = np.cos(a)[:, None] * e1 + np.sin(a)[:, None] * e2
        r = np.linspace(.04, .34, 260)
        self.r = {}
        for h in (-1, 0, 1):
            res = np.zeros(n)
            c = self.col + self.axe * h * .019 * k
            for i in range(n):
                p = (c + self.d[i] * r[:, None]).astype(F)
                p[:, 0] = np.abs(p[:, 0])
                dehors = np.flatnonzero(ch.champ(p, corps) > 0)
                res[i] = r[dehors[0]] if len(dehors) else r[-1]
            q = self.lisse(res, 6)
            for _ in range(6):
                q = self.lisse(np.maximum(q, res), 8)
            self.r[h] = np.maximum(q, res - .001) + marge
        for h in (-1, 1):  # evase (m) : la bande reste presque droite, la laine déborde autour
            self.r[h] = np.clip(self.r[h], self.r[0] - evase, self.r[0] + evase)

    def lisse(self, x, m):
        k = np.fft.rfft(x)
        k[m:] = 0
        return np.fft.irfft(k, self.n)

    def tour(self, h, e):
        """Contour à la hauteur h (−1 à 1, demi-largeur) et à e de la peau."""
        r = np.interp(h, [-1, 0, 1], [0, 1, 2])
        i = int(min(r, 1))
        q = self.r[i - 1] * (1 - r + i) + self.r[i] * (r - i)
        return self.col + self.axe * h * .019 * self.k + self.d * (q + e)[:, None]

    def pieces(self):
        k, n = self.k, self.n
        profil = [(-1, .0015), (-1.08, .005), (-.95, .0083), (-.5, .0089), (0, .0091), (.5, .0089), (.95, .0083), (1.08, .005), (1, .0015)]
        v = np.concatenate([self.tour(np.clip(h, -1, 1), e * k) + self.axe * (h - np.clip(h, -1, 1)) * .019 * k for h, e in profil])
        m = len(profil)
        bande = (v, [(i * n + j, i * n + (j + 1) % n, ((i + 1) % m) * n + (j + 1) % n, ((i + 1) % m) * n + j) for i in range(m) for j in range(n)])
        p = self.tour(0, .0105 * k)
        i = 6
        c, no, t = p[i], self.d[i], unit(p[i + 1] - p[i - 1])
        b = np.cross(no, t)
        a = np.linspace(0, 2 * np.pi, 49)[:-1]
        s = lambda w: np.sign(w) * np.abs(w) ** .5  # noqa: E731
        cadre = c + s(np.cos(a))[:, None] * t * .021 * k + s(np.sin(a))[:, None] * b * .0275 * k
        boucle = assemble([balaye(np.concatenate([cadre, cadre[:2]]), [.0036 * k] * 50, 10, haut=no, bouts=False),
                           balaye([c - t * .021 * k + no * .003 * k, c + no * .0055 * k, c + t * .023 * k + no * .003 * k], [.0028 * k] * 3, 8, haut=no)])
        g = p[np.argmin(p[:, 1])]
        haut = g + np.array([0, -.014, .010]) * k
        prof = [(.0, .001), (.0, .012), (.001, .0215), (.005, .0265), (.014, .0290), (.030, .0320), (.050, .0362), (.066, .0402), (.073, .0432), (.0765, .0448), (.079, .0430),
                (.0785, .0395), (.070, .0365), (.050, .0325), (.020, .0275), (.012, .015), (.011, .001)]
        m, v, f = 40, [], []
        a = np.arange(m) * 2 * np.pi / m
        cx, cz = (np.sign(w) * np.abs(w) ** (2 / 4.2) for w in (np.cos(a), np.sin(a)))
        for i, (y, r) in enumerate(prof):
            v.append(np.stack([haut[0] + cx * r * k, np.full(m, haut[1] - y * k), haut[2] + cz * r * .80 * k], 1))
            if i:
                f += [((i - 1) * m + j, (i - 1) * m + (j + 1) % m, i * m + (j + 1) % m, i * m + j) for j in range(m)]
        b = np.linspace(-.35, np.pi + .35, 26)
        anse = haut + np.stack([.0145 * np.cos(b), .0145 * np.sin(b) - .001, np.zeros(26)], 1) * k
        bat = [haut + np.array([0, y, .002]) * k for y in (-.012, -.060, -.070, -.082, -.092)]
        cloche = assemble([(np.concatenate(v), f), balaye(anse, [.0042 * k] * 26, 10, haut=(0, 0, 1)), balaye(bat, np.array([.003, .003, .0105, .0125, .006]) * k, 12, haut=(0, 0, 1))])
        return {"collier": (*bande, "cuir"), "boucle": (*boucle, "laiton"), "cloche": (*cloche, "laiton")}


def semis(formes, pas, garde, graine=1, n=9000, boite=((-.4, 0, -.7), (.4, 1.1, .7))):
    """Points à peu près équidistants (pas) sur la surface des formes, moitié x >= 0, avec leur normale."""
    r = np.random.default_rng(graine)
    p = r.uniform((0, boite[0][1], boite[0][2]), boite[1], (n * 40, 3)).astype(F)
    f = ch.champ(p, formes)
    p = p[np.abs(f) < .02]
    e = .004
    for _ in range(4):
        g = np.stack([ch.champ(p + e * u, formes) - ch.champ(p - e * u, formes) for u in np.eye(3, dtype=F)], 1) / (2 * e)
        p = p - (g * ch.champ(p, formes)[:, None] / np.maximum((g * g).sum(1), .2)[:, None]).astype(F)
        p[:, 0] = np.abs(p[:, 0])
    p[p[:, 0] < pas * .30, 0] = 0
    g /= np.linalg.norm(g, axis=1)[:, None]
    ok = garde(p, g) & ((p[:, 0] == 0) | (p[:, 0] > pas * .46))
    p, g = p[ok], g[ok]
    pris = [int(np.argmax(p[:, 1]))]
    d = np.linalg.norm(p - p[pris[0]], axis=1)
    while d.max() > pas * .86:
        pris.append(int(np.argmax(d)))
        d = np.minimum(d, np.linalg.norm(p - p[pris[-1]], axis=1))
    return p[pris], g[pris]


def sabot_petit(x, z, k):
    """Le sabot de la vache, à l'échelle k."""
    v, f = sabot(0, 0, .0018)
    return np.asarray(v) * k + (x, 0, z), f


def ergot_petit(s, x, z, k):
    p = [(s * .024, .082, 0), (s * .027, .070, -.012), (s * .029, .056, -.016)]
    return balaye([np.array(q) * k + (x, 0, z) for q in p], np.array([.012, .0115, .006]) * k, 12)
