"""Gravures : relief calculé point par point (traits, feuilles, plumes, oiseau), en pixels de l'image, x compté depuis l'axe."""
import numpy as np

from champ import bruit, courbe, lisse

AXE_FACE = 167.7


def ligne(pts, pas=.35):
    p = np.asarray(pts, float)
    return courbe(np.c_[p[:, :2], np.zeros(len(p)), p[:, 2:]], pas)[:, [0, 1] + list(range(3, p.shape[1] + 1))]


def spirale(cx, cy, r, tours, depart, sens, n=40, fin=.16):
    """Points d'une volute qui se resserre vers son centre ; depart en degrés (0 = droite, 90 = bas de l'image)."""
    t = np.linspace(0, 1, n)
    a = np.radians(depart) + sens * 2 * np.pi * tours * t
    q = r * (1 - t * (1 - fin))
    return np.stack([cx + q * np.cos(a), cy + q * np.sin(a)], 1)


class Relief:
    def __init__(self, x, y):
        """x (lignes, colonnes), y (lignes,) : la hauteur est tenue en pixels au-dessus du fond."""
        self.x, self.y = x.astype(np.float32), y.astype(np.float32)
        self.h = np.zeros(x.shape, np.float32)

    def bande(self, y0, y1):
        return slice(*np.searchsorted(self.y, (y0, y1)))

    def trait(self, pts, w0, w1=None, h=.75, perle=0):
        """Cordon en relief qui s'affine de w0 à w1 ; `perle` : rayon du bouton au bout."""
        c = ligne(pts)
        w1 = w0 if w1 is None else w1
        w = np.linspace(w0, w1, len(c)) * np.minimum(1, np.arange(len(c)) / 3 + .4)
        for i in range(len(c) - 1):
            (ax, ay), (bx, by) = c[i, :2], c[i + 1, :2]
            r = max(w[i], w[i + 1])
            s = self.bande(min(ay, by) - r, max(ay, by) + r)
            X, Y = self.x[s] - ax, (self.y[s] - ay)[:, None]
            dx, dy = bx - ax, by - ay
            t = np.clip((X * dx + Y * dy) / (dx * dx + dy * dy + 1e-9), 0, 1)
            d = np.hypot(X - t * dx, Y - t * dy) / w[i]
            self.h[s] = np.maximum(self.h[s], h * (.55 + .45 * w[i] / w0) * np.sqrt(np.clip(1 - d * d, 0, 1)))
        if perle:
            self.perle(*c[-1, :2], perle, h * 1.1)

    def perle(self, x, y, r, h):
        s = self.bande(y - r, y + r)
        d = np.hypot(self.x[s] - x, (self.y[s] - y)[:, None]) / r
        self.h[s] = np.maximum(self.h[s], h * np.sqrt(np.clip(1 - d * d, 0, 1)))

    def feuille(self, base, pointe, larg, h=.6, nerv=5, socle=0, masque=None, plume=False, monte=0, sur=None):
        """Feuille (ou plume) : limbe bombé, nervure centrale et nervures obliques creusées."""
        a, b = np.asarray(base, float), np.asarray(pointe, float)
        l = np.linalg.norm(b - a)
        d = (b - a) / l
        r = larg + .5
        s = self.bande(min(a[1], b[1]) - r, max(a[1], b[1]) + r)
        X, Y = self.x[s] - a[0], (self.y[s] - a[1])[:, None]
        t, u = (X * d[0] + Y * d[1]) / l, -X * d[1] + Y * d[0]
        prof = np.sqrt(np.clip(1 - np.clip((t - .62) / .38, 0, 1) ** 2.4, 0, 1)) * np.clip(t / .12, 0, 1) ** .5 if plume else np.clip(np.sin(np.pi * np.clip(t, 0, 1) ** .8), 0, None) ** .8
        w = larg / 2 * prof
        q = np.abs(u) / np.maximum(w, 1e-3)
        dedans = (t > 0) & (t < 1) & (q < 1)
        v = h * (np.clip(1 - q ** (4 if plume else 2.6), 0, 1) ** .5)
        rayure = np.abs(((t * nerv - q * (.35 if plume else .5) * larg / l * nerv) % 1) - .5) * 2
        v = v - h * (.16 if plume else .26) * lisse(.55, 1, rayure) * lisse(.05, .25, q)
        v = v + h * .28 * np.clip(1 - np.abs(u) / (larg * .07 + .08), 0, 1) * (t < .93)
        v = v + socle + monte * t + (0 if sur is None else sur[s])  # `sur` : surface que la plume recouvre
        if masque is not None:
            dedans &= masque[s]
        self.h[s] = np.where(dedans, np.maximum(self.h[s], v) if not plume else v, self.h[s])

    def contour(self, pts):
        """Distance au bord d'un contour fermé, positive dedans."""
        p = np.asarray(pts, float)
        p = courbe(np.c_[np.vstack([p, p[:1]]), np.zeros(len(p) + 1)], .5)[:, :2]
        d = np.full(self.h.shape, 99, np.float32)
        dedans = np.zeros(self.h.shape, bool)
        s = self.bande(p[:, 1].min() - 2, p[:, 1].max() + 2)
        X, Y = self.x[s], np.broadcast_to(self.y[s][:, None], self.x[s].shape)
        for (ax, ay), (bx, by) in zip(p, np.roll(p, -1, 0)):
            dx, dy = bx - ax, by - ay
            if dx * dx + dy * dy < 1e-9:
                continue
            t = np.clip(((X - ax) * dx + (Y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
            d[s] = np.minimum(d[s], np.hypot(X - ax - t * dx, Y - ay - t * dy))
            if dy:
                dedans[s] ^= ((ay > Y) != (by > Y)) & (X < dx * (Y - ay) / dy + ax)
        return np.where(dedans, d, -d)


def dome(d, r):
    """Passe de 0 au bord à 1 à la distance r, en quart de rond."""
    t = np.clip(d / r, 0, 1)
    return np.sqrt(1 - (1 - t) ** 2)


def oiseau(R):
    """Oiseau perché de la face avant, tracé sur l'image : tête à droite, aile repliée, queue, pattes serrées sur un rameau."""
    g = lambda l: [(x - AXE_FACE, y) for x, y in l]  # noqa: E731
    queue = g([(173.5, 307), (176, 310), (178, 315), (178.7, 320), (178.2, 324.3), (176.6, 326.2), (174.4, 323.6), (172.6, 318.6), (171.7, 313), (171.4, 308.5)])
    corps = g([(167, 265.8), (169.8, 266.6), (172.2, 268.3), (170.6, 272.6), (169.4, 275.4), (169.8, 278.6), (173, 283), (176, 290), (177, 298), (175.8, 306), (173.6, 311), (171, 310.4),
               (168.9, 306.8), (166.9, 303), (164.2, 299.8), (161.3, 296.8), (158.9, 293.6), (157.3, 290), (156.9, 286.2), (157.6, 283), (159.2, 280.2), (160.2, 277), (160.6, 273.4), (161.4, 270), (163.6, 267.2)])
    aile = g([(169.6, 278.2), (167, 280.8), (165.6, 284.8), (165.8, 289.6), (167.3, 294.8), (169.6, 299.8), (172.2, 304.6), (175.2, 309.2), (178.8, 314.4), (179.5, 308), (179.8, 300), (179.4, 292.4), (178, 286.2),
              (175.2, 281), (172.2, 278.4)])
    # rameau sous les pattes, puis pattes et doigts
    R.trait(g([(156.8, 312.6), (160, 315.6), (164.5, 316.2), (168.5, 314.6), (170.6, 311.8)]), .95, .6, .62)
    for p in ([(164.4, 299.6), (165.4, 303.6), (165, 307.4), (163.6, 310.6), (163, 313.4)], [(168, 304.6), (168.6, 308.4), (168, 311.4), (167.2, 313.4)]):
        R.trait(g(p), .85, .55, .80)
    for p in ([(163.6, 311), (161.4, 312), (160.2, 314.2), (160.6, 316.6)], [(163.4, 311.4), (162.8, 314), (162.8, 317)], [(163.6, 311), (165, 313), (165.2, 316.8)],
              [(167.6, 311.6), (169.6, 312.8), (170.2, 315)], [(167.6, 311.8), (167.4, 314), (167.6, 316.4)]):
        R.trait(g(p), .5, .22, .92)
    # queue : trois rectrices
    m = R.contour(queue)
    R.h = np.maximum(R.h, np.where(m > 0, .62 * dome(m, 1.2), 0))
    for b, e, z in (((172.2, 307), (174.2, 323.6), .30), ((175.4, 308), (178.2, 323), .30), ((173.6, 306), (176.6, 326), .42)):
        R.feuille(*g([b, e]), 3.1, .40, 13, z, m > .12, True)
    # corps : volume rond, plus épais au poitrail
    m = R.contour(corps)
    yy = np.broadcast_to(R.y[:, None], R.h.shape)
    R.h = np.where(m > 0, np.maximum(R.h * (yy > 300), 1.12 * dome(m, 4.6) + .12 * dome(m, .6)), R.h)
    # plumes du poitrail, en écailles, rang par rang ; les plus hautes recouvrent les suivantes
    nu = R.h.copy()
    c = (168.1 - AXE_FACE, 270.3)
    d = np.hypot(R.x - c[0], yy - c[1])
    bec = R.contour(g([(170.6, 267.5), (172.8, 268.6), (174.8, 270.8), (176, 273.9), (174.6, 273.3), (172.6, 272.7), (170.2, 272.9), (169.4, 270.2)]))
    poitrail = (m > .25) & (R.contour(aile) < -.1) & (d > 1.9) & (bec < -.3)
    for k, y in enumerate(np.arange(303, 267, -2.7)):
        for x in np.arange(157.5, 172, 2.3):
            x1 = x + (k % 2) * 1.15 + (y - 285) * .10
            p = 1 if y > 277 else .62  # plumes courtes sur la tête
            R.feuille(*g([(x1 - .35, y - 2.2), (x1 + .55, y + 2.0)]), 2.35, .20 * p, 5, -.10 * p, poitrail, True, .18 * p, nu)
    # aile : rémiges longues, puis couvertures sur trois rangs, posées sur le corps
    m = R.contour(aile)
    R.h = np.where(m > 0, np.maximum(1.0 + .38 * dome(m, 2.2), 0), R.h)
    dans = m > .10
    for i, (b, e) in enumerate((((176.8, 287), (179.2, 312.6)), ((175, 288), (178.6, 313.6)), ((173, 288.5), (177.4, 312)), ((171, 288), (175.6, 309.4)), ((169.2, 286.5), (173.4, 306)), ((167.6, 285), (171.2, 302)))):
        R.feuille(*g([b, e]), 3.2, .42, 15, 1.06 + .05 * i, dans, True, .10)
    for y, x0, x1, l, n, z in ((291.5, 167, 179, 7.6, 6, 1.28), (287, 166.4, 178.4, 6.4, 6, 1.42), (283, 166.6, 176.6, 5.4, 5, 1.54)):
        for k in range(n):
            x = x0 + (x1 - x0) * (k + .5) / n
            R.feuille(*g([(x - 1.2, y - l * .5), (x + .9, y + l * .5 + .5 * np.sin(k))]), 2.9, .30, 8, z, dans, True, .12)
    R.h = np.where((m > 0) & (m < .55), np.maximum(R.h, 1.62 * dome(m, .4)), R.h)  # bourrelet de l'épaule et du bord d'attaque
    # tête : bec crochu, œil cerclé, joue
    R.h = np.where(bec > 0, np.maximum(R.h, .95 * dome(bec, 1.5) + .15), R.h)
    b = R.contour(g([(167.4, 272.4), (170, 273.3), (172.6, 273.3), (174.0, 274.0), (172.2, 275.0), (170.2, 276.3), (167.6, 278)]))
    R.h = np.where(b > 0, np.maximum(R.h, .80 * dome(b, 1.0)), R.h)  # mandibule, fondue dans la gorge
    R.h -= .30 * np.exp(-((yy - 273.05 - .05 * (R.x - 3)) / .32) ** 2) * ((bec > -.5) | (b > 0)) * lisse(1.2, 2.4, R.x)  # fente du bec
    R.h += .22 * np.exp(-((d - 1.35) / .30) ** 2) - .30 * np.exp(-((d - .88) / .24) ** 2)
    R.h = np.where(d < .70, np.maximum(R.h, 1.16 + .26 * np.sqrt(np.clip(1 - (d / .70) ** 2, 0, 1))), R.h)


def paire(R, pts, w0, w1, h, perle=0, ecart=0.0):
    """Même trait à droite et à gauche ; `ecart` (px) : la main ne refait jamais tout à fait le même geste."""
    p = np.asarray(pts, float)
    R.trait(p, w0, w1, h, perle)
    q = p * [-1, 1]
    q[:, 1] += ecart
    R.trait(q, w0, w1, h, perle)


def feuille2(R, b, e, l, h=.6, ecart=0.0):
    R.feuille(b, e, l, h)
    R.feuille((-b[0], b[1] + ecart), (-e[0], e[1] + ecart), l, h)


def motif(R, y, e, graine):
    """Une maille de 60 px : cœur de deux volutes, crosses de fougère, tige en S, feuilles nervurées. y = haut du cœur."""
    a = np.random.default_rng(graine)
    j = lambda: a.uniform(-.5, .5)  # noqa: E731
    Y = lambda l: [(x, y + v * e) for x, v in l]  # noqa: E731
    vol = spirale(5.1, y + 5.2 * e, 4.5, 1.25, -8, -1)
    paire(R, Y([(.9, 27), (3.0, 22), (6.6, 15.5), (9.4, 10)]) + [tuple(q) for q in vol], .78, .42, .84, .85, j())
    R.trait(Y([(0, 34), (0, 22), (0, 9)]), .62, .42, .72)                    # tige centrale et son bouton
    R.feuille((0, y + 11 * e), (0, y + 3.2 * e), 2.9, .74, 4)
    feuille2(R, (.4, y + 19 * e), (4.0, y + 11.6 * e), 2.5, .62, j() * .6)
    cro = spirale(8.6, y + 24.2 * e, 3.5, 1.35, 150, 1)                      # crosse de fougère, vers le bord
    paire(R, Y([(1.0, 36), (3.6, 31), (4.9, 27)]) + [tuple(q) for q in cro], .66, .36, .74, .7, j())
    for ang in (-100, -55, -10, 35):                                         # folioles de la crosse
        q = np.radians(ang)
        c, s = np.cos(q), np.sin(q)
        feuille2(R, (8.6 + 2.9 * c, y + 24.2 * e + 2.9 * s), (min(8.6 + 5.6 * c, 12.9), y + 24.2 * e + 5.6 * s), 1.25, .5)
    paire(R, Y([(9.6, 17.2), (6.4, 21.6), (2.6, 28)]), .5, .34, .6, 0, j())     # second brin, parallèle au cœur
    paire(R, Y([(1.0, 34), (2.4, 41), (4.6, 47), (8.4, 54), (9.6, 60), (9.0, 64)]), .68, .55, .78, 0, j())  # tige en S vers la maille suivante
    vol = spirale(8.2, y + 46 * e, 3.3, 1.3, 120, -1)
    paire(R, Y([(3.0, 43.0), (4.4, 47.6)]) + [tuple(q) for q in vol], .58, .34, .7, .7, j())
    R.feuille((0, y + 40 * e), (0, y + 50.5 * e), 3.2, .70, 5)
    feuille2(R, (3.6, y + 45 * e), (1.5, y + 54 * e), 2.1, .55, j() * .6)
    feuille2(R, (7.4, y + 53 * e), (4.2, y + 58.5 * e), 2.2, .58, j() * .6)


def ogive(R):
    """Fleuron du haut, sous la pointe de l'ogive."""
    paire(R, [(10.6, 268), (8.6, 263.6), (5.2, 260.9), (1.6, 260.2), (0, 260.9)], .55, .5, .7)
    R.trait([(0, 260), (0, 254), (0, 248.6)], .55, .35, .78, .5)
    paire(R, [(0, 259.4), (2.0, 257.6)] + [tuple(q) for q in spirale(3.5, 256.4, 1.9, 1.1, 160, 1)], .5, .3, .72, .5)
    feuille2(R, (.3, 254.6), (2.6, 250.6), 1.7, .62)


def pied(R, y):
    """Bas du panneau : le décor se referme en pointe sur un bouton."""
    paire(R, [(1.0, y - 20), (4.8, y - 15), (8.6, y - 9.6), (9.4, y - 5), (6.4, y + 1), (2.2, y + 5.4), (0, y + 8)], .7, .5, .8)
    paire(R, [(0, y + 2), (2.4, y - 1.6)] + [tuple(q) for q in spirale(4.6, y - 4.4, 2.6, 1.2, 120, -1)], .55, .34, .74, .6)
    R.perle(0, y - 13, 1.5, .95)
    R.trait([(0, y - 11.6), (0, y - 5), (0, y + 2)], .55, .4, .72)
    feuille2(R, (.3, y - 3), (2.4, y - 9.6), 1.9, .6)


def fond(R, graine):
    """Métal battu au fond du creux, et filet en relief le long du bord."""
    p = np.stack([R.x.ravel(), np.repeat(R.y, R.x.shape[1]), np.zeros(R.x.size)], 1)
    R.h += (.16 * (bruit(p * .9, graine) - .5) + .07 * (bruit(p * 3.1, graine + 1) - .5)).reshape(R.x.shape) * (R.h < .15)


def decor(x, y, face):
    R = Relief(x, y)
    ogive(R)
    if face == "avant":
        paire(R, [(11.2, 331), (9.2, 335.6), (6.0, 340.6), (5.4, 343), (7.6, 346.5)], .6, .5, .7)
        feuille2(R, (6.6, 339.4), (1.8, 333.6), 2.6, .6)
        motif(R, 346, 1, 1)
        motif(R, 406, 1, 2)
        pied(R, 479)
        oiseau(R)
    else:
        # cœur renversé du haut, puis la maille du devant décalée
        haut = spirale(5.6, 271.2, 4.3, 1.2, 170, 1)
        paire(R, [(.8, 291), (1.0, 284), (1.2, 277)] + [tuple(q) for q in haut], .74, .4, .84, .8)
        bas = spirale(6.6, 284, 3.5, 1.3, 175, -1)
        paire(R, [(8.8, 277), (5.6, 279), (3.2, 282)] + [tuple(q) for q in bas], .66, .36, .76, .7)
        feuille2(R, (1.0, 287), (3.8, 292.6), 2.2, .6)
        R.feuille((0, 283), (0, 296), 3.2, .72, 5)
        paire(R, [(.6, 290), (3.4, 296), (7.4, 302), (9.8, 307), (9.4, 311)], .64, .5, .76)
        motif(R, 307, .66, 5)
        motif(R, 347, 1, 6)
        motif(R, 407, 1, 7)
        pied(R, 479)
    fond(R, 11 if face == "avant" else 23)
    return R.h
