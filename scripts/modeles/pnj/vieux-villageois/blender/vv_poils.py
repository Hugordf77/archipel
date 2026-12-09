"""Barbe, moustache, sourcils, favoris et couronne de cheveux du vieux villageois : mèches sculptées, pointues,
superposées en écailles. Chaque mèche est une surface le long d'une courbe ; la version du jeu est la même surface,
échantillonnée plus large, avec les normales exactes de la mèche. Les pointes viennent des vues recoupées de la planche."""
import numpy as np

import vv_cotes as K
import vv_tete as T
import atelier as A
import corps as C

GAUCHE_DROITE = (1, -1)


def peau_crane(az, y, e=0.0):
    """Point du crâne à l'azimut az (0 : derrière, + vers x > 0, rad) et à la hauteur y, à e de la surface ; normale."""
    W2, Cc, D2 = T.contour()
    az, y = np.asarray(az, float), np.asarray(y, float)
    w, c, d = np.sqrt(W2(y)), Cc(y), np.sqrt(D2(y))
    p = np.stack([w * np.sin(az), y, c - d * np.cos(az)], -1)
    h = 1e-3
    dy = (np.stack([np.sqrt(W2(y + h)) * np.sin(az), y + h, Cc(y + h) - np.sqrt(D2(y + h)) * np.cos(az)], -1) - p) / h
    da = np.stack([w * np.cos(az), 0 * y, d * np.sin(az)], -1)
    n = np.cross(dy, da)
    n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12
    n = np.where((n * (p - np.stack([0 * y, y, c], -1))).sum(-1, keepdims=True) < 0, -n, n)
    return p + n * np.asarray(e)[..., None], n


def visage_z(x, y):
    """Devant du crâne en (x, y)."""
    W2, Cc, D2 = T.contour()
    y = np.asarray(y, float)
    n = T.carrure(y, 0.14)
    return Cc(y) + np.sqrt(D2(y)) * np.maximum(1 - (np.abs(np.asarray(x)) / np.sqrt(W2(y))) ** n, 0.02) ** (1 / n)


class Meche:
    """axe : points de la courbe ; large, epais : demi-mesures au plus fort ; dehors : direction du dessus de la mèche
    (un vecteur, ou un par point de l'axe) ; racine : part de la largeur au départ ; ventre : place du plus large ;
    pointe : finesse du bout (plus grand : plus long effilé) ; tour : vrille (rad) ; arete : 1 bombé, plus : en toit."""

    def __init__(self, groupe, axe, large, epais, dehors, racine=0.62, ventre=0.36, pointe=0.80, tour=0.0, dos=0.55, sillons=5, graine=0, mince=0.35):
        self.__dict__.update(locals())
        self.axe = np.asarray(axe, float)

    def surface(self, nu, nv, creux=0.0):
        """Points [v][u], normales, (travers, long) : u tourne autour de la mèche, v va de la racine à la pointe."""
        n = 64
        ax = C.courbe(self.axe, n)
        t = np.gradient(ax, axis=0)
        t /= np.linalg.norm(t, axis=1)[:, None]
        de = np.asarray(self.dehors, float)
        if de.ndim == 2:
            s = np.linspace(0, 1, len(de))
            de = np.stack([np.interp(np.linspace(0, 1, n), s, de[:, k]) for k in range(3)], 1)
        else:
            de = np.tile(de, (n, 1))
        nn = de - (de * t).sum(1)[:, None] * t
        nn /= np.linalg.norm(nn, axis=1)[:, None]
        b = np.cross(t, nn)
        # rangs serrés à la racine et à la pointe
        v = np.linspace(0, 1, nv)
        v = v + 0.10 * np.sin(2 * np.pi * v) * -0.5
        S = np.linspace(0, 1, n)

        def at(q, v):
            return np.stack([np.interp(v, S, q[:, k]) for k in range(3)], -1)

        def forme(v):
            # départ rond, ventre, pointe effilée
            debut = self.racine + (1 - self.racine) * A.lisse(0, self.ventre, v)
            rond = np.sqrt(np.clip(1 - (1 - np.clip(v / 0.10, 0, 1)) ** 2, 0.0, 1))
            return debut * rond * np.maximum(1 - v ** (1.5 + self.ventre * 2.6), 0) ** self.pointe

        def pos(u, v):
            k = forme(v)
            a = u + 0.0
            ca, sa = np.cos(a), np.sin(a)
            # dessus bombé, dessous plus plat
            w = self.large * k
            e = self.epais * k ** 0.75 * (self.mince + (1 - self.mince) * A.lisse(0, 0.30, v)) * np.where(sa > 0, 1.0, self.dos)
            X = w * ca
            # section en galet : dos bombé, bords ronds
            Y = e * np.sign(sa) * np.abs(sa) ** 1.08
            if creux:
                g = self.relief(ca, v) * (sa > -0.2)
                Y = Y - creux * g * np.minimum(k * 1.6, 1)
            if self.tour:
                r = self.tour * (v - 0.4)
                X, Y = X * np.cos(r) - Y * np.sin(r), X * np.sin(r) + Y * np.cos(r)
            return at(ax, v) + at(b, v) * X[..., None] + at(nn, v) * Y[..., None]
        u = np.linspace(0, 2 * np.pi, nu, endpoint=False) + (np.pi / 2 if nu % 2 else 0)
        V, U = np.meshgrid(v, u, indexing="ij")
        P = pos(U, V)
        h = 2e-3
        du = pos(U + h, V) - pos(U - h, V)
        dv = pos(U, np.minimum(V + h, 1 - 1e-4)) - pos(U, np.maximum(V - h, 0.004))
        N = np.cross(dv, du)
        l = np.linalg.norm(N, axis=-1, keepdims=True)
        N = N / np.maximum(l, 1e-12)
        m = at(ax, V)
        faux = ((P - m) * N).sum(-1).sum() < 0
        N = -N if faux else N
        # bouts refermés en un point : la normale suit la mèche (sinon elle est nulle, et le bout noir)
        N[0] = -at(t, V[:1])[0]
        N[-1] = at(t, V[-1:])[0]
        # travers (m, depuis l'axe) et long (m) : portent les stries de la matière
        L = np.linalg.norm(np.diff(ax, axis=0), axis=1).sum()
        uv = np.stack([np.cos(U) * np.maximum(forme(V), 0.25) * self.large + self.graine * 0.013, V * L], -1)
        return P, N, uv

    def relief(self, ca, v):
        """Sillons en long : quelques grandes gouttières et des stries fines."""
        g = self.graine
        s = self.sillons
        x = ca * s * 0.32 + 0.25 * np.sin(v * 3 + g)
        gros = np.exp(-((np.abs((x + g * 0.37) % 1 - 0.5) - 0.0) / 0.13) ** 2) * (0.55 + 0.45 * np.sin(g * 2.1 + np.floor(x + g * 0.37) * 2.6))
        fin = 0.5 + 0.5 * np.cos(ca * s * 6.0 + g + 1.5 * np.sin(v * 4 + g))
        return gros + 0.11 * fin

    def maille(self, nu, nv, creux=0.0):
        P, N, uv = self.surface(nu, nv, creux)
        F = C.grille_faces(nu, nv, True)
        P, N, uv = P.reshape(-1, 3), N.reshape(-1, 3), uv.reshape(-1, 2)
        n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
        if (n * N[F[:, 0]]).sum() < 0:
            F = F[:, ::-1]
        return P, F, N, uv


def miroir(v, s):
    return np.asarray(v, float) * [s, 1, 1]


def cheveux():
    """Couronne : rangs d'écailles dans le dos, longues mèches couchées vers l'arrière sur les côtés, tempes vrillées."""
    out = []
    g = 0

    def scalp(groupe, pts, large, epais, lift=(0.010, 0.013, 0.011, 0.005), s=1, **k):
        nonlocal g
        g += 1
        q = np.asarray(pts, float)
        az, y = np.radians(q[:, 0]) * s, q[:, 1]
        P, N = peau_crane(az, y, np.interp(np.linspace(0, 1, len(q)), np.linspace(0, 1, len(lift)), lift))
        out.append(Meche(groupe, P, large, epais, N, graine=g, **k))
    # dos, du bas vers le haut : les rangs du haut recouvrent ceux du bas (azimut en degrés, hauteur)
    for a, y0, y1, w in ((-57, 1.160, 1.066, 0.0271), (-43, 1.160, 1.057, 0.0295), (-27, 1.165, 1.053, 0.0307), (-12, 1.165, 1.051, 0.0307), (4, 1.165, 1.048, 0.0319), (20, 1.165, 1.051, 0.0307), (35, 1.160, 1.054, 0.0307), (50, 1.160, 1.062, 0.0283)):
        h = 0.034 * (abs(a) / 57) ** 2
        scalp("Cheveux", [(a * 0.97, y0), (a * 0.96, (y0 + y1 + h) / 2 + 0.012), (a * 0.88, y1 + h + 0.020), (a * 0.78, y1 + h)], w, 0.0100, (0.004, 0.009, 0.008, 0.002))
    for a, b, y0, y1, w in ((-66, -60, 1.225, 1.140, 0.0271), (-47, -42, 1.240, 1.112, 0.0307), (-27, -21, 1.245, 1.092, 0.0330), (-7, -3, 1.235, 1.085, 0.0330), (14, 17, 1.240, 1.080, 0.0330), (33, 31, 1.245, 1.096, 0.0319), (52, 49, 1.235, 1.122, 0.0307), (68, 62, 1.225, 1.135, 0.0271)):
        scalp("Cheveux", [(a, y0), (a * 0.6 + b * 0.4, y0 * 0.62 + y1 * 0.38), (b, y0 * 0.25 + y1 * 0.75), (b, y1)], w, 0.0095, (0.005, 0.013, 0.015, 0.011))
    for a, b, y0, y1, w in ((-55, -52, 1.287, 1.228, 0.0271), (-38, -37, 1.290, 1.196, 0.0319), (-15, -10, 1.287, 1.136, 0.0319), (4, 2, 1.288, 1.108, 0.0342), (24, 23, 1.288, 1.162, 0.0319), (42, 44, 1.290, 1.197, 0.0307), (57, 57, 1.287, 1.232, 0.0271)):
        scalp("Cheveux", [(a, y0), (a * 0.7 + b * 0.3, y0 * 0.64 + y1 * 0.36), (b, y0 * 0.28 + y1 * 0.72), (b, y1)], w, 0.0105, (0.003, 0.017, 0.020, 0.015), racine=0.74, ventre=0.42)
    # côtés : mèches qui partent de la tempe et se couchent vers l'arrière, au-dessus de l'oreille puis derrière elle
    for s in GAUCHE_DROITE:
        k = dict(s=s, racine=0.74, ventre=0.36, mince=0.85, dos=0.8)
        scalp("Cheveux", [(64, 1.196), (62, 1.172), (57, 1.125), (52, 1.066)], 0.0250, 0.0120, (0.006, 0.011, 0.012, 0.004), **k)
        scalp("Cheveux", [(97, 1.216), (82, 1.224), (66, 1.190), (54, 1.112)], 0.0230, 0.0165, (0.010, 0.021, 0.017, 0.010), **k)
        scalp("Cheveux", [(99, 1.238), (82, 1.251), (63, 1.224), (47, 1.150)], 0.0225, 0.0165, (0.009, 0.022, 0.020, 0.013), **k)
        scalp("Cheveux", [(99, 1.256), (80, 1.277), (60, 1.256), (42, 1.196)], 0.0215, 0.0155, (0.006, 0.017, 0.020, 0.015), **k)
        # tempe : deux grosses mèches vrillées devant l'oreille, en torsade
        for y in (1.152, 1.192):
            scalp("Cheveux", [(107, y + 0.012), (101, y + 0.003), (95, y - 0.014), (89, y - 0.036)], 0.0275, 0.0130, (0.004, 0.010, 0.011, 0.004), tour=0.45 * s, **k)
    return out


def barbe():
    out = []
    g = 40

    def m(groupe, pts, large, epais, dehors, s=1, **k):
        nonlocal g
        g += 1
        de = np.asarray(dehors, float)
        out.append(Meche(groupe, miroir(pts, s), large, epais, miroir(de, s), graine=g, **k))
    for s in GAUCHE_DROITE:
        k = dict(s=s, racine=0.80, ventre=0.40, mince=0.75, dos=0.8)
        # mâchoire, de l'arrière vers l'avant : larges lames qui se recouvrent
        m("Barbe", [(0.1270, 1.1000, 0.0700), (0.1390, 1.0650, 0.0720), (0.1470, 1.0220, 0.0690), (0.1480, 0.9820, 0.0600)], 0.0300, 0.0140, (1, 0.1, 0.25), **k)
        m("Barbe", [(0.0950, 1.0500, 0.1300), (0.1060, 1.0250, 0.1420), (0.1060, 0.9750, 0.1460), (0.1000, 0.9220, 0.1420)], 0.0330, 0.0150, (0.75, 0.1, 0.70), **k)
        m("Barbe", [(0.0860, 1.0300, 0.1050), (0.0960, 0.9950, 0.1200), (0.0900, 0.9500, 0.1320), (0.0720, 0.9050, 0.1480)], 0.0420, 0.0150, (1, -0.15, 0.2), **k)
        # grande lame de la joue
        m("Barbe", [(0.1230, 1.1060, 0.1120), (0.1380, 1.0640, 0.1170), (0.1420, 1.0020, 0.1160), (0.1310, 0.9460, 0.1120)], 0.0420, 0.0190, (0.85, 0.1, 0.55), sillons=7, **k)
        # lame de devant, sous le coin de la moustache
        m("Barbe", [(0.0640, 1.0680, 0.1400), (0.0820, 1.0260, 0.1620), (0.0880, 0.9600, 0.1680), (0.0780, 0.9000, 0.1740)], 0.0450, 0.0200, (0.66, 0.12, 0.75), sillons=7, **k)
        # petite mèche posée dessus, au coin de la bouche
        m("Barbe", [(0.0840, 1.0760, 0.1580), (0.1000, 1.0500, 0.1740), (0.1140, 1.0140, 0.1740), (0.1220, 0.9770, 0.1640)], 0.0190, 0.0120, (0.65, 0.15, 0.78), **{**k, "racine": 0.6})
        # favori : la grande mèche qui s'écarte sous l'oreille
        m("Barbe", [(0.1330, 1.1330, 0.0680), (0.1450, 1.1050, 0.0580), (0.1610, 1.0700, 0.0380), (0.1800, 1.0330, 0.0120)], 0.0330, 0.0140, [(1, 0.1, 0.35), (1, 0.15, 0.35), (1, 0.4, 0.3), (1, 0.5, 0.3)], sillons=6, **k)
    # centre : la plus longue, et celle du dessus
    k = dict(racine=0.72, ventre=0.46, mince=0.75, dos=0.8)
    m("Barbe", [(0.0000, 1.0260, 0.1600), (0.0000, 0.9850, 0.1840), (0.0000, 0.9200, 0.1920), (0.0000, 0.8590, 0.2060)], 0.0690, 0.0330, (0, 0.15, 1), sillons=12, **k)
    m("Barbe", [(0.0260, 1.0240, 0.1900), (0.0290, 1.0010, 0.2060), (0.0270, 0.9800, 0.2110), (0.0200, 0.9620, 0.2160)], 0.0150, 0.0080, (0.2, 0.3, 1), **k)
    m("Barbe", [(-0.0040, 1.0440, 0.1780), (-0.0020, 1.0160, 0.2030), (0.0000, 0.9760, 0.2180), (0.0010, 0.9350, 0.2320)], 0.0360, 0.0190, (0, 0.3, 1), sillons=6, **k)
    return out


def moustache():
    out = []
    g = 80
    for s in GAUCHE_DROITE:
        g += 1
        # deux masses symétriques : pleines sous le nez, relevées en pointe
        out.append(Meche("Barbe", miroir([(-0.0030, 1.0860, 0.2020), (0.0330, 1.0880, 0.2130), (0.0740, 1.0710, 0.1990), (0.1080, 1.0660, 0.1690), (0.1300, 1.0860, 0.1450)], s), 0.0285, 0.0185,
                         miroir([(0.1, 0.25, 1), (0.25, 0.25, 0.95), (0.55, 0.22, 0.8), (0.75, 0.2, 0.6), (0.8, 0.1, 0.55)], s), racine=0.62, ventre=0.36, pointe=0.85, graine=g, sillons=8, dos=0.8, mince=0.8))
        g += 1
        out.append(Meche("Barbe", miroir([(0.0020, 1.0890, 0.2120), (0.0200, 1.0800, 0.2260), (0.0400, 1.0680, 0.2240), (0.0570, 1.0560, 0.2090)], s), 0.0145, 0.0085,
                         miroir([(0.2, 0.2, 1), (0.3, 0.1, 1), (0.5, 0.0, 0.9), (0.6, 0, 0.8)], s), racine=0.60, graine=g, sillons=4, mince=0.7))
    return out


def sourcils():
    out = []
    g = 90

    def m(s, pts, e, large, epais, **k):
        nonlocal g
        g += 1
        q = np.asarray(pts, float)
        z = visage_z(q[:, 0], q[:, 1]) + np.asarray(e)
        de = np.column_stack([q[:, 0] * 5.5, np.full(len(q), 0.12), np.ones(len(q))])
        out.append(Meche("Barbe", miroir(np.column_stack([q, z]), s), large, epais, miroir(de, s), graine=g, **{"mince": 0.8, **k}))
    for s in GAUCHE_DROITE:
        # bout intérieur rond et bas ; le corps monte puis file vers la tempe, quatre mèches en éventail
        k = dict(dos=0.9)
        m(s, [(0.0560, 1.2440), (0.0800, 1.2465), (0.1050, 1.2360), (0.1270, 1.2150)], (0.001, 0.006, 0.007, 0.004), 0.0140, 0.0105, racine=0.60, **k)
        m(s, [(0.0215, 1.2330), (0.0450, 1.2440), (0.0800, 1.2570), (0.1230, 1.2490)], (0.006, 0.013, 0.014, 0.006), 0.0200, 0.0150, racine=1.0, ventre=0.24, pointe=0.70, sillons=6, **k)
        m(s, [(0.0300, 1.2470), (0.0460, 1.2580), (0.0640, 1.2680), (0.0850, 1.2740)], (0.006, 0.014, 0.015, 0.009), 0.0130, 0.0100, racine=0.70, **k)
        m(s, [(0.0700, 1.2560), (0.0880, 1.2640), (0.1040, 1.2660), (0.1200, 1.2620)], (0.006, 0.013, 0.012, 0.007), 0.0100, 0.0085, racine=0.70, **k)
    return out


def fonds(g):
    """Masses sous les mèches (aucun jour entre elles) : couronne épousant le crâne, fond de barbe."""
    cr = T.crane(g, 0.0055)
    # zone de la couronne : derrière la tempe, sous le haut du crâne, au-dessus de la nuque
    az = np.arctan2(np.abs(g.X), -(g.Z - 0.035))
    haut = 1.2860 - g.Y
    lim = np.minimum(haut, np.minimum(g.Y - 1.070 - 0.034 * (az / np.radians(57)) ** 2 * A.lisse(90, 60, np.degrees(az)), (np.radians(54) + np.radians(8) * A.lisse(1.075, 1.160, g.Y) + np.radians(34) * A.lisse(1.180, 1.215, g.Y) - az) * 0.13))
    couronne = A.inter(cr, (-lim).astype(A.F32), 0.010)
    b = g.ellipsoide((0, 0.990, 0.1120), (0.1230, 0.0500, 0.0680))
    b = A.union(b, g.ellipsoide((0, 0.950, 0.1500), (0.0740, 0.0600, 0.0450)), 0.03)
    for s in (-1, 1):
        b = A.union(b, g.ellipsoide((s * 0.1130, 1.060, 0.0900), (0.0240, 0.0560, 0.0360)), 0.02)
    return couronne, b


def meches():
    return cheveux() + barbe() + moustache() + sourcils()


TONS = ("#b8ada2", "#b1a69b", "#aa9e93", "#bdb3a9")


def construit(nu=88, nv=56, creux=0.0021, pas=0.003):
    """Version détaillée : sillons et stries sculptés."""
    morceaux = {"Cheveux": [], "Barbe": []}
    for m in meches():
        P, F, N, _ = m.maille(nu, nv, creux)
        morceaux[m.groupe].append((P, F, TONS[m.graine % 4]))
    for n, v in morceaux.items():
        C.assemble("V" + n, v, K.POIL)
    g = A.Grille((-0.165, 0.880, -0.150), (0.165, 1.300, 0.220), pas)
    c, b = fonds(g)
    A.peint(g.maille(c, "VFondCheveux", 2), "#aa9e93")
    A.peint(g.maille(b, "VFondBarbe", 2), "#aa9e93")
