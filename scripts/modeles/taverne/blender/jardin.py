"""Jardin de la taverne (demande de Hugo, 25/12/2026 : « j'aimerais l'extérieur plus clair, fleuri et rajoute le max de détail »).
Chaque plante est modelée une fois, pétale par pétale (jardin.glb), puis semée : dehors.json, « plantes » : nom → [x, y, z, cap, taille].
Les plantes de mur poussent vers +z, celles qui pendent descendent depuis 0."""
from dehors import *  # noqa: F403
import dehors as D
import meubler as M_

VERTS = [(0.34, 0.49, 0.18), (0.27, 0.42, 0.15), (0.42, 0.55, 0.23), (0.22, 0.36, 0.14)]
TEINTES = {  # clair, foncé, cœur
    "rouge": ((0.93, 0.16, 0.13), (0.72, 0.07, 0.09), (0.98, 0.80, 0.30)),
    "rose": ((0.95, 0.60, 0.69), (0.80, 0.32, 0.47), (1.0, 0.86, 0.45)),
    "blanc": ((1.0, 0.98, 0.94), (0.93, 0.86, 0.80), (0.98, 0.80, 0.25)),
    "corail": ((0.95, 0.62, 0.48), (0.84, 0.36, 0.26), (1.0, 0.84, 0.35)),
    "violet": ((0.66, 0.50, 0.84), (0.42, 0.27, 0.64), (0.98, 0.92, 0.55)),
    "bleu": ((0.48, 0.62, 0.98), (0.26, 0.38, 0.86), (0.92, 0.95, 1.0)),
    "jaune": ((1.0, 0.85, 0.20), (0.96, 0.66, 0.08), (0.86, 0.50, 0.08)),
}


def al(k=0.0):
    return V(rd.gauss(0, 1), rd.gauss(0, 1) + k, rd.gauss(0, 1))


def base(d):
    d = unit(np.array(d, float))
    u = unit(np.cross(d, V(0.31, 1, 0.23)))
    return d, u, np.cross(d, u)


def etoile(p, d, r, t, n=5, creux=0.25, large=0.36, f=1.0, disque=0.0):
    """Petite fleur à n pétales larges ; disque : cœur jaune bien net."""
    d, u, w = base(d)
    c, g, m = (np.array(q) * f for q in t)
    t0 = rd.uniform(0, 6)
    P, N, C, F = [p], [d], [g if disque else m], []
    for i in range(n):
        q = t0 + i * math.tau / n
        o, l = u * math.cos(q) + w * math.sin(q), -u * math.sin(q) + w * math.cos(q)
        k = len(P)
        for a_, b_, e in ((0.62, -large, 0.6), (1.0, 0.0, 1.0), (0.62, large, 0.6)):
            P.append(p + (o * a_ + l * b_ + d * creux * e) * r)
            N.append(unit(d + o * 0.35 + l * b_))
            C.append(c * rd.uniform(0.94, 1.04) if a_ > 0.9 else c * 0.7 + g * 0.3)
        F += [(0, k, k + 1), (0, k + 1, k + 2)]
    if disque:
        k = len(P)
        P += [p + d * r * 0.24] + [p + (u * math.cos(q) + w * math.sin(q)) * r * disque + d * r * 0.10 for q in np.arange(6) * math.tau / 6]
        N += [d] * 7
        C += [m * 1.1] + [m * 0.85] * 6
        F += [(k, k + i, k + i % 6 + 1) for i in range(1, 7)]
    S.ajoute("feuille", P, N, np.zeros((len(P), 2)), np.clip(C, 0, 1), F)


def rose(p, d, r, t, f=1.0):
    """Rose ouverte : trois rangs de pétales arrondis autour d'un cœur serré."""
    d, u, w = base(d)
    c, g, _ = (np.array(q) * f for q in t)
    P, N, C, F = [], [], [], []
    t0 = rd.uniform(0, 6)
    for n, r0, r1, h0, h1, large, k in ((5, 0.12, 1.0, 0.0, 0.30, 0.52, 0.0), (5, 0.10, 0.72, 0.08, 0.52, 0.42, 0.3), (3, 0.06, 0.40, 0.14, 0.66, 0.36, 0.65)):
        for i in range(n):
            q = t0 + i * math.tau / n + r1 * 2
            o, l = u * math.cos(q) + w * math.sin(q), -u * math.sin(q) + w * math.cos(q)
            a_ = len(P)
            for x, y, h, j in ((r0, 0, h0, 1.0), (r1 * 0.78, -large, h1 * 0.85, 0.3), (r1, -large * 0.45, h1, 0.0), (r1, large * 0.45, h1, 0.0), (r1 * 0.78, large, h1 * 0.85, 0.3)):
                P.append(p + (o * x + l * y + d * h) * r)
                N.append(unit(d + o * (0.7 - k) + l * y * 0.8))
                C.append((c * (1 - j) + g * j) * (1 - 0.22 * k) * rd.uniform(0.96, 1.03))
            F += [(a_, a_ + 1, a_ + 2), (a_, a_ + 2, a_ + 3), (a_, a_ + 3, a_ + 4)]
    S.ajoute("feuille", P, N, np.zeros((len(P), 2)), np.clip(C, 0, 1), F)


def folioles(L):
    """Feuilles pliées, en un lot : (point, direction, envers, longueur, largeur, couleur)."""
    P, N, C, F = [], [], [], []
    for p, u, n, l, w, c in L:
        u = unit(np.array(u, float))
        n = unit(np.array(n, float) - u * np.dot(n, u))
        s = np.cross(u, n)
        k, c = len(P), np.array(c)
        P += [p, p + u * l * 0.45 + s * w / 2 + n * w * 0.22, p + u * l - n * l * 0.12, p + u * l * 0.45 - s * w / 2 + n * w * 0.22]
        N += [n, unit(n - s * 0.45), n, unit(n + s * 0.45)]
        C += [c * 0.78, c * 1.02, c * 1.12, c * 0.95]
        F += [(k, k + 1, k + 2), (k, k + 2, k + 3)]
    if P:
        S.ajoute("feuille", P, N, np.zeros((len(P), 2)), np.clip(C, 0, 1), F)


def ronde(p, n, r, c):
    """Feuille ronde et crénelée du géranium, zone sombre au milieu."""
    n, u, w = base(n)
    t0 = rd.uniform(0, 6)
    c = np.array(c)
    P, N, C = [p - n * r * 0.22], [n], [c * 0.62]
    for i in range(7):
        t = t0 + i * math.tau / 8 + 0.4
        o = u * math.cos(t) + w * math.sin(t)
        P.append(p + o * r * (1.0 if i % 2 else 0.86))
        N.append(unit(n + o * 0.35))
        C.append(c * (1.1 if i % 2 else 0.96))
    S.ajoute("feuille", P, N, np.zeros((8, 2)), np.clip(C, 0, 1), [(0, i, i + 1) for i in range(1, 7)])


def brin(P, r, c):
    tube(P, r, 3, "feuille", c, bouts=False)


# ---------------------------------------------------------------- les plantes
def geranium(t):
    for i in range(15):
        q, e = i * 2.4, math.sqrt((i + 0.5) / 15)
        p = V(math.cos(q) * e * 0.21, 0.05 + 0.17 * (1 - e * e) + rd.uniform(0, 0.05), math.sin(q) * e * 0.17)
        ronde(p, V(math.cos(q) * e, 0.9, math.sin(q) * e) + al() * 0.15, rd.uniform(0.07, 0.095), rd.choice(VERTS))
    for i in range(7):
        q, e = i * 2.4 + 1, math.sqrt((i + 0.5) / 7)
        o = V(math.cos(q) * e * 0.18, 0.27 - 0.08 * e + rd.uniform(-0.02, 0.05), math.sin(q) * e * 0.14)
        for j in range(6):
            d = unit(V(math.cos(j * 2.4), 0, math.sin(j * 2.4)) * math.sqrt(j / 5) + Y * (1.05 - 0.15 * j) + V(math.cos(q), 0, math.sin(q)) * e * 0.4)
            etoile(o + d * 0.034, d, 0.037, (t[0], t[1], t[1]), 4, 0.12, 0.50)


def retombante(t, L=0.62):
    """Pétunias qui débordent de leur bac et pendent."""
    for i in range(7):
        x = (i - 3) * 0.066 + rd.uniform(-0.02, 0.02)
        l = L * rd.uniform(0.5, 1.0)
        c = lisse([(x * 0.6, 0.02, -0.05), (x, 0.06, 0.04), (x * 1.15, -0.06, 0.13), (x * 1.2 + rd.uniform(-0.04, 0.04), -l * 0.6, 0.13), (x * 1.2 + rd.uniform(-0.06, 0.06), -l, 0.10)], 3)
        F = []
        for j, p in enumerate(c):
            for _ in range(1 + j % 2):
                F.append((p, V(rd.uniform(-1, 1), rd.uniform(-0.7, 0.4), rd.uniform(0.1, 1)), V(0, 0.4, 1), rd.uniform(0.08, 0.11), 0.058, rd.choice(VERTS)))
            if j % 3 == i % 3 or j == len(c) - 1:
                d = unit(V(rd.uniform(-0.7, 0.7), rd.uniform(-0.1, 0.6), 1))
                etoile(p + d * 0.035, d, rd.uniform(0.046, 0.062), t, 5, 0.42, 0.46)
        folioles(F)


def glycine(L=0.62):
    """Grappe : violet foncé en pointe, lilas pâle en haut."""
    n = 74
    P, N, C, F = [], [], [], []
    for i in range(n):
        v = (i + 0.5) / n
        y, r = -0.05 - v * L, 0.112 * (1 - v) ** 0.7 * min(1, 0.45 + v * 5) + 0.008
        q = i * 2.39996
        o = V(math.cos(q), 0, math.sin(q))
        l = V(-math.sin(q), 0, math.cos(q))
        p = V(0.02 * math.sin(v * 5), y, 0) + o * r
        e = 0.041 * (1 - 0.42 * v)
        c = np.array((0.88, 0.76, 0.98)) * (1 - v) + np.array((0.54, 0.34, 0.86)) * v
        k = len(P)
        P += [p - o * 0.01, p - l * e + Y * e * 0.5, p + o * e * 0.9 + Y * e * 0.7, p + l * e + Y * e * 0.5, p + o * e * 0.6 - Y * e * 1.1]
        N += [o, unit(o - l * 0.6), unit(o + Y), unit(o + l * 0.6), unit(o - Y * 0.5)]
        C += [c * 0.72, c * 0.98, c * 1.08, c * 0.98, c * V(0.86, 0.80, 0.98)]
        F += [(k, k + 1, k + 2), (k, k + 2, k + 3), (k, k + 1, k + 4), (k, k + 4, k + 3)]
    S.ajoute("feuille", P, N, np.zeros((len(P), 2)), np.clip(C, 0, 1), F)
    brin([(0, 0.06, 0), (0.01, -L * 0.5, 0), (0, -L, 0)], 0.005, (0.42, 0.50, 0.24))


def ramure():
    """Feuillage de glycine le long d'une poutre : 0,8 m de large, feuilles composées qui retombent."""
    F = []
    for i in range(26):
        p = V(rd.uniform(-0.42, 0.42), rd.uniform(-0.07, 0.15), rd.uniform(0.0, 0.14))
        d = unit(V(rd.uniform(-0.9, 0.9), rd.uniform(-0.7, 0.35), rd.uniform(0.35, 1)))
        s = unit(np.cross(d, Y))
        c = np.array(rd.choice(VERTS)) * V(1.12, 1.06, 0.95) * rd.uniform(0.9, 1.1)
        for j in range(4):
            q = p + d * (0.05 + j * 0.055) - Y * 0.010 * j * j
            for k in (-1, 1):
                F.append((q, s * k + d * 0.45 - Y * 0.25, Y + d * 0.4, 0.105, 0.050, c))
        F.append((p + d * 0.24 - Y * 0.10, d - Y * 0.5, Y + d * 0.4, 0.11, 0.052, c))
    folioles(F)


def rosier(t):
    """Pan de rosier grimpant : 0,8 m sur 0,8 m, contre un mur."""
    for i in (0, 2):
        x = (i - 1) * 0.2
        brin(lisse([(x * 0.6, -0.45, 0.02), (x + 0.05, -0.1, 0.06), (x * 1.3 - 0.04, 0.2, 0.05), (x * 1.6, 0.42, 0.03)], 2), 0.009, (0.42, 0.36, 0.20))
    F = []
    for i in range(120):
        q, e = i * 2.4, math.sqrt((i + 0.5) / 120)
        p = V(math.cos(q) * e * 0.42, math.sin(q) * e * 0.44, 0.04 + 0.14 * (1 - e * e) * rd.uniform(0.3, 1))
        F.append((p, V(math.cos(q), math.sin(q) - 0.5, 0.25) + al() * 0.5, V(math.cos(q) * 0.4, 0.45 + math.sin(q) * 0.3, 1) + al() * 0.2, rd.uniform(0.11, 0.155), rd.uniform(0.075, 0.10), np.array(rd.choice(VERTS)) * rd.uniform(0.85, 1.1)))
    folioles(F)
    for i in range(12):
        q, e = i * 2.4 + 0.7, math.sqrt((i + 0.4) / 12)
        p = V(math.cos(q) * e * 0.36, math.sin(q) * e * 0.38, 0.13 + 0.08 * (1 - e))
        rose(p, V(math.cos(q) * 0.45, math.sin(q) * 0.35 + 0.25, 1) + al() * 0.18, rd.uniform(0.066, 0.100), t)


def hortensia(t):
    F = []
    for i in range(70):
        q, e = i * 2.4, math.sqrt((i + 0.5) / 70)
        o = V(math.cos(q) * e, 0, math.sin(q) * e)
        p = o * 0.42 + Y * (0.12 + 0.42 * math.sqrt(max(0, 1 - e * e * 0.9)))
        F.append((p, o + Y * rd.uniform(-0.2, 0.3) + al() * 0.25, Y + o * 0.6, rd.uniform(0.15, 0.21), rd.uniform(0.09, 0.12), np.array(rd.choice(VERTS)) * rd.uniform(0.8, 1.05)))
    for i in range(46):  # jupe de feuilles jusqu'au sol
        o = V(math.cos(i * 2.4), 0, math.sin(i * 2.4))
        y = rd.uniform(0.04, 0.34)
        F.append((o * rd.uniform(0.26, 0.40) + Y * y, o - Y * 0.35 + al() * 0.25, Y * 0.5 + o, rd.uniform(0.15, 0.20), 0.11, np.array(rd.choice(VERTS)) * (0.55 + y)))
    folioles(F)
    for i in range(11):
        q, e = i * 2.4 + 0.5, math.sqrt((i + 0.3) / 11)
        o = V(math.cos(q) * e, 0, math.sin(q) * e)
        m = o * 0.41 + Y * (0.24 + 0.46 * math.sqrt(max(0, 1 - e * e * 0.85)))
        r = rd.uniform(0.105, 0.135)
        v = rd.uniform(0.92, 1.06)
        for j in range(15):
            h = 1 - 1.5 * (j + 0.5) / 15
            a_ = j * 2.4
            d = V(math.cos(a_) * math.sqrt(1 - h * h), h, math.sin(a_) * math.sqrt(1 - h * h))
            if np.dot(d, o) < -0.55:
                continue
            etoile(m + d * r, d, 0.060, (t[0], t[1], t[0]), 4, 0.10, 0.48, v * (0.80 + 0.20 * (h * 0.5 + 0.5)))


def lavande():
    for i in range(24):
        q, e = i * 2.4, math.sqrt((i + 0.5) / 24)
        o = V(math.cos(q) * e, 0, math.sin(q) * e)
        h = rd.uniform(0.40, 0.58) * (1 - 0.22 * e)
        a_, b_ = o * 0.07, o * 0.27 + Y * h
        m = (a_ + b_) / 2 + Y * 0.05
        d = unit(b_ - m)
        n, u, w = base(d)
        for v in (u, w):
            S.ajoute("feuille", [a_ - v * 0.005, a_ + v * 0.005, b_], [n + Y] * 3, np.zeros((3, 2)), (0.44, 0.54, 0.34), [(0, 1, 2)])
        for j in range(4):
            c = np.array((0.58, 0.42, 0.90)) * rd.uniform(0.85, 1.12)
            p, r = b_ + d * (j * 0.034 - 0.04), 0.017 * (1.05 - 0.17 * j)
            K = [p + (u * math.cos(t) + w * math.sin(t)) * r for t in np.arange(3) * math.tau / 3 + j]
            S.ajoute("feuille", K + [p + d * 0.036], [unit(k - p) for k in K] + [d], np.zeros((4, 2)), np.clip([c * 0.8] * 3 + [c * 1.15], 0, 1), [(0, 1, 3), (1, 2, 3), (2, 0, 3)])
    folioles([(V(0, 0, 0), V(math.cos(i * 2.4), rd.uniform(0.5, 1.6), math.sin(i * 2.4)), V(-math.cos(i * 2.4), 1, -math.sin(i * 2.4)), rd.uniform(0.18, 0.28), 0.022, (0.52, 0.62, 0.42)) for i in range(26)])


def tremiere(t):
    """Rose trémière, 1,9 m."""
    H = 1.9
    X = lambda y: V(0.05 * math.sin(y * 1.6), y, 0.04 * math.sin(y * 1.1))
    brin([X(y) for y in np.linspace(0, H, 7)], 0.014, VERTS[0])
    for i in range(11):
        q, y = i * 2.4, 0.06 + 0.075 * i
        o = V(math.cos(q), 0, math.sin(q))
        l = 0.26 - 0.012 * i
        ronde(X(y) + o * l * 0.75 + Y * 0.05, Y + o * 0.5 + al() * 0.1, l * 0.55, rd.choice(VERTS))
    for i in range(26):
        v = i / 25
        y, q = 0.72 + 1.1 * v, i * 2.4
        o = V(math.cos(q), 0.2, math.sin(q))
        etoile(X(y) + o * 0.045, o, 0.125 * (1 - 0.66 * v), t, 5, 0.42, 0.52)


def buis():
    """Boule taillée : de vraies feuilles sur deux épaisseurs, la seconde dans l'ombre ; ni parfaitement ronde, ni lisse."""
    F = []
    for n, R, l, w, c0 in ((170, 0.27, 0.135, 0.105, (0.10, 0.17, 0.06)), (840, 0.345, 0.062, 0.042, (0.25, 0.41, 0.13))):
        for i in range(n):
            h = 1 - 2 * (i + 0.5) / n
            q = i * 2.39996
            d = V(math.cos(q) * math.sqrt(1 - h * h), h, math.sin(q) * math.sqrt(1 - h * h))
            creux = 0.5 + 0.5 * math.sin(d[0] * 7 + 1.3) * math.sin(d[1] * 8 + 0.4) * math.sin(d[2] * 7.5 + 2)
            p = Y * 0.36 + d * R * (0.90 + 0.13 * creux + rd.uniform(-0.03, 0.03))
            jeune = n > 500 and rd.random() < 0.16
            c = np.array((0.46, 0.60, 0.20) if jeune else c0) * rd.uniform(0.78, 1.2) * (0.72 + 0.36 * creux)
            F.append((p - d * 0.02, d * (0.9 if jeune else 0.5) + al() * 0.75, d + al() * 0.45, l * rd.uniform(0.8, 1.2), w, c))
    folioles(F)


def lierre():
    """Brins de lierre qui pendent sur un mètre."""
    M_.lierre([(-0.20, 0, 0), (0.20, 0, 0)], 5, (0, 0, 1), 0.95)


def tournesol():
    X = lambda y: V(0.07 * math.sin(y * 1.2), y, 0.05 * y)
    brin([X(y) for y in np.linspace(0, 1.75, 6)], 0.017, VERTS[0])
    for i in range(8):
        q, y = i * 2.4, 0.25 + 0.17 * i
        o = V(math.cos(q), 0, math.sin(q))
        folioles([(X(y), o + Y * 0.35, Y - o * 0.2, 0.34 - 0.02 * i, 0.22 - 0.013 * i, rd.choice(VERTS))])
    d = unit(V(0.05, 0.25, 1))
    p = X(1.75) + d * 0.04
    for r, k, n in ((0.24, 0.10, 15), (0.20, 0.22, 13)):
        etoile(p, d, r, ((1.0, 0.80, 0.10), (0.96, 0.58, 0.06), (0.42, 0.24, 0.08)), n, k, 0.13)
    tour([(0.095, -0.01), (0.088, 0.025), (0.05, 0.038), (0, 0.03)], 12, "feuille", (0.36, 0.20, 0.08), O=p + d * 0.02, axe=d, couleurs=[(0.6, 0.38, 0.1), (0.40, 0.22, 0.08), (0.28, 0.15, 0.06), (0.42, 0.30, 0.10)])


def rameau(t):
    """Bouquet de fleurs de pommier au bout d'une branche."""
    for i in range(21):
        h, q = 1 - 1.7 * (i + 0.5) / 21, i * 2.4
        d = V(math.cos(q) * math.sqrt(1 - h * h), h, math.sin(q) * math.sqrt(1 - h * h))
        etoile(d * V(0.30, 0.21, 0.30) * rd.uniform(0.45, 1.15), d + al() * 0.35, rd.uniform(0.044, 0.060), t, 5, 0.25, 0.33, 0.86 + 0.14 * (h * 0.5 + 0.5))
    folioles([(al() * 0.13, al(0.2), al(1.0), rd.uniform(0.12, 0.17), 0.070, np.array(rd.choice(VERTS)) * 1.15) for _ in range(13)])


def pre(t, h, r, n, forme="etoile", m=8):
    """Touffe de fleurs des prés : tiges fines, feuilles au pied, têtes au soleil."""
    F = []
    for i in range(m):
        q, e = i * 2.4 + rd.uniform(-0.3, 0.3), math.sqrt((i + 0.5) / m)
        o = V(math.cos(q) * e * 0.48, 0, math.sin(q) * e * 0.48)
        l = h * rd.uniform(0.72, 1.12)
        s = o + V(rd.uniform(-0.07, 0.07), l, rd.uniform(-0.07, 0.07))
        a_ = unit(V(rd.uniform(-1, 1), 0, rd.uniform(-1, 1)))
        S.ajoute("feuille", [o - a_ * 0.005, o + a_ * 0.005, s], [unit(Y + al() * 0.2)] * 3, np.zeros((3, 2)), [np.array(VERTS[1]), np.array(VERTS[1]), np.array(VERTS[2])], [(0, 1, 2)])
        for k in range(2):
            u = V(math.cos(q + k * 2.1), rd.uniform(0.6, 1.5), math.sin(q + k * 2.1))
            F.append((o, u, Y - u * V(1, 0, 1), l * rd.uniform(0.4, 0.66), 0.036, rd.choice(VERTS)))
        d = unit(V(rd.uniform(-0.5, 0.5), 1, rd.uniform(-0.3, 0.7)))
        if forme == "epi":
            for j in range(8):
                a2 = j * 2.4
                d2 = V(math.cos(a2), 0.35, math.sin(a2))
                etoile(s + Y * (j * 0.030 - 0.10) + d2 * 0.022 * (1 - j / 12), d2, r * (1 - j / 14), t, 3, 0.3, 0.5)
        else:
            etoile(s, d, r * rd.uniform(0.85, 1.15), t, n, 0.42 if n == 4 else 0.10, 0.5 if n == 4 else 0.62 / n * 2.2, disque=0.30 if n > 7 else 0)
    folioles(F)


MODELES = {
    **{f"geranium_{c}": (lambda c=c: geranium(TEINTES[c])) for c in ("rouge", "rose", "blanc", "corail")},
    **{f"retombante_{c}": (lambda c=c: retombante(TEINTES[c])) for c in ("violet", "rose", "blanc")},
    "glycine": glycine, "ramure": ramure,
    **{f"rosier_{c}": (lambda c=c: rosier(TEINTES[c])) for c in ("rose", "blanc", "rouge")},
    **{f"hortensia_{c}": (lambda c=c: hortensia(TEINTES[c])) for c in ("bleu", "rose", "blanc")},
    "lavande": lavande, "buis": buis, "tournesol": tournesol,
    **{f"tremiere_{c}": (lambda c=c: tremiere(TEINTES[c])) for c in ("rose", "corail", "blanc")},
    "rameau_rose": lambda: rameau(((1.0, 0.80, 0.86), (0.97, 0.56, 0.70), (0.96, 0.62, 0.66))),
    "rameau_blanc": lambda: rameau(((1.0, 0.96, 0.95), (0.98, 0.80, 0.85), (0.96, 0.80, 0.66))),
    "pre_coquelicot": lambda: pre(((0.95, 0.20, 0.12), (0.62, 0.06, 0.06), (0.10, 0.05, 0.08)), 0.46, 0.075, 4),
    "pre_marguerite": lambda: pre(((1.0, 0.99, 0.95), (0.96, 0.92, 0.80), (0.99, 0.76, 0.12)), 0.40, 0.062, 9),
    "pre_bleuet": lambda: pre(((0.36, 0.50, 0.98), (0.26, 0.28, 0.82), (0.38, 0.22, 0.62)), 0.42, 0.052, 8),
    "pre_bouton": lambda: pre(((1.0, 0.86, 0.12), (0.98, 0.70, 0.06), (0.92, 0.62, 0.06)), 0.32, 0.044, 5, m=9),
    "pre_cosmos": lambda: pre(((0.98, 0.62, 0.80), (0.90, 0.34, 0.60), (0.98, 0.80, 0.20)), 0.56, 0.078, 8),
    "pre_lupin": lambda: pre(((0.72, 0.52, 0.96), (0.52, 0.30, 0.80), (0.94, 0.88, 0.98)), 0.60, 0.048, 3, "epi", 6),
    "lierre": lierre,
}


def modeler():
    """Toutes les plantes, une fois chacune, dans des lots « nom-feuille »."""
    lots = {}
    for i, (nom, f) in enumerate(MODELES.items()):
        rd.seed(100 + i)
        S.lots = {}
        f()
        l = S.lots["feuille"]
        assert len(S.lots) == 1, nom
        lots[f"{nom}-feuille"] = l
    S.lots = lots
    return lots
