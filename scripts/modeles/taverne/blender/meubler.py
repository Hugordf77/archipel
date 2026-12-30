"""Mobilier, vaisselle, tissus et plantes de la taverne, posés d'après docs/taverne/reference.webp. Repère du jeu (batir.py).
POSES : pièces témoins répétées par le jeu (lanternes, bougies, tabourets, tonneau, bannière rouge), avec leur place."""
import embleme
from batir import *  # noqa: F403

POSES = {k: [] for k in ("lanterne", "potence", "chainon", "bougie", "bougie_haute", "bougie_basse", "tabouret_rouge", "tonneau", "banniere_rouge")}
PI = math.pi
CREME, OCRE, GRES, VERT, TERRE = (0.90, 0.82, 0.66), (0.72, 0.46, 0.20), (0.55, 0.48, 0.44), (0.36, 0.42, 0.24), (0.66, 0.36, 0.22)
VERTV, BRUNV, CLAIRV, AMBREV = (0.16, 0.30, 0.14), (0.34, 0.16, 0.06), (0.62, 0.66, 0.52), (0.72, 0.38, 0.10)


def pose(nom, x, y, z, cap=0.0, k=1.0):
    POSES[nom].append([round(float(v), 3) for v in (x, y, z, cap, k)])


def murale(x, y, z, cap):
    """Lanterne tenue par sa potence ; cap : direction du bras."""
    pose("potence", x, y, z, cap)
    pose("lanterne", x + 0.27 * math.sin(cap), y + 0.004, z + 0.27 * math.cos(cap), cap + 0.3)


def pendue(x, haut, z, y, cap=0.2):
    n = max(1, round((haut - y) / 0.104))
    for i in range(n):
        pose("chainon", x, haut - (i + 1) * 0.104, z, cap)
    pose("lanterne", x, haut - n * 0.104 + 0.012, z, cap)


# ---------------------------------------------------------------- petits objets : origine au pied, face à +z
def bouteille(genre, c, h=1.0, etiquette=True):
    P = {
        "vin": [(0, 0), (0.036, 0), (0.040, 0.006), (0.040, 0.175), (0.034, 0.205), (0.017, 0.235), (0.0145, 0.30), (0.018, 0.303), (0.018, 0.315), (0.012, 0.316)],
        "trapue": [(0, 0), (0.050, 0), (0.056, 0.008), (0.056, 0.115), (0.046, 0.150), (0.020, 0.175), (0.018, 0.225), (0.023, 0.228), (0.023, 0.242), (0.014, 0.243)],
        "conique": [(0, 0), (0.056, 0), (0.060, 0.010), (0.050, 0.080), (0.026, 0.175), (0.016, 0.225), (0.016, 0.275), (0.021, 0.278), (0.021, 0.290), (0.012, 0.291)],
        "ronde": [(0, 0), (0.030, 0), (0.052, 0.022), (0.062, 0.062), (0.052, 0.102), (0.024, 0.128), (0.0155, 0.150), (0.0155, 0.245), (0.021, 0.250), (0.021, 0.262), (0.012, 0.263)],
        "carree": [(0, 0), (0.048, 0), (0.051, 0.006), (0.051, 0.150), (0.042, 0.168), (0.018, 0.182), (0.017, 0.225), (0.022, 0.228), (0.022, 0.240), (0.013, 0.241)],
        "bonbonne": [(0, 0), (0.060, 0), (0.090, 0.030), (0.098, 0.085), (0.082, 0.145), (0.040, 0.185), (0.026, 0.200), (0.025, 0.240), (0.034, 0.244), (0.034, 0.258), (0.020, 0.259)],
    }[genre]
    P = [(r, y * h) for r, y in P]
    n = 4 if genre == "carree" else 12
    tour(P, n, "verre", c, pli=30)
    r, y = P[-1]
    tour([(r, y - 0.012), (r * 1.02, y + 0.020), (r * 0.8, y + 0.026), (0, y + 0.027)], 8, "bois", (0.95, 0.80, 0.62))
    if etiquette and genre != "bonbonne":
        R, k = P[2][0] + 0.0012, 0.36 if genre in ("ronde", "conique") else 0.55
        r0, r1 = (np.interp(v, [p[1] for p in P], [p[0] for p in P]) + 0.0014 for v in (h * 0.045, h * (0.045 + 0.13 * k * 1.6)))
        if genre == "carree":
            q = R * 0.7071
            plat([(-q * 0.8, 0.04, q + 0.001), (q * 0.8, 0.04, q + 0.001), (q * 0.8, 0.13, q + 0.001), (-q * 0.8, 0.13, q + 0.001)], (0, 0, 1), "uni", nuance(CREME))
        else:
            tour([(r0, h * 0.045), (r1, h * (0.045 + 0.13 * k * 1.6))], 7, "uni", CREME, arc=(PI / 2 - 1.05, PI / 2 + 1.05))


def pot(c=TERRE, r=0.07, h=0.12, couvercle=False, anse=False):
    P = [(0, 0), (r * 0.72, 0), (r * 0.78, h * 0.05), (r, h * 0.35), (r * 0.96, h * 0.65), (r * 0.72, h * 0.88), (r * 0.80, h), (r * 0.70, h), (r * 0.64, h * 0.86), (0, h * 0.80)]
    tour(P, 14, "uni", c)
    if couvercle:
        tour([(r * 0.86, h), (r * 0.80, h * 1.08), (r * 0.25, h * 1.18), (r * 0.16, h * 1.22), (r * 0.22, h * 1.30), (0, h * 1.36)], 14, "bois", (0.9, 0.78, 0.62), ech=2)
    if anse:
        tube(lisse([(r * 0.92, h * 0.78, 0), (r * 1.45, h * 0.80, 0), (r * 1.5, h * 0.5, 0), (r * 0.98, h * 0.32, 0)], 4), r * 0.10, 6, "uni", c, bouts=False)


def cruche(c=GRES, r=0.075, h=0.24):
    tour([(0, 0), (r * 0.75, 0), (r, h * 0.28), (r * 0.92, h * 0.5), (r * 0.52, h * 0.76), (r * 0.60, h), (r * 0.50, h), (r * 0.44, h * 0.8), (0, h * 0.7)], 14, "uni", c)
    tube(lisse([(r * 0.55, h * 0.92, 0), (r * 1.25, h * 0.9, 0), (r * 1.4, h * 0.6, 0), (r * 0.95, h * 0.38, 0)], 4), r * 0.12, 6, "uni", c, bouts=False)


def chope(metal=True, r=0.062, h=0.145):
    n = 12
    for i in range(n):  # douelles
        with a(cap=(i + 0.5) / n * math.tau):
            balaye([(0, 0.004, r * 1.04), (0, h - 0.004, r * 0.92)], 2 * r * math.sin(PI / n) * 1.02, 0.013, c=ROUX, cote=(1, 0, 0), ch=0.003, ech=2.4, pas=9, bouts=i % 2 == 0)
    tour([(0, 0.012), (r * 0.98, 0.012)], 14, "bois", FONCE, axe=(0, -1, 0))
    tour([(0, h - 0.045), (r * 0.9, h - 0.045)], 14, "uni", (0.5, 0.24, 0.08)) if metal else tour([(0, h * 0.4), (r * 0.9, h * 0.4)], 14, "bois", FONCE)
    m, c = ("fer", (0.95, 0.92, 0.92)) if metal else ("bois", CLAIR)
    for y, k, e in ((0.0, 1.06, 0.020), (h - 0.018, 0.94, 0.020)):
        R = r * k
        tour([(R - 0.012, y), (R + 0.010, y), (R + 0.013, y + 0.004), (R + 0.012, y + e - 0.004), (R + 0.008, y + e), (R - 0.012, y + e)], 18, m, c, ech=2, pli=50)
    P = [(r * 0.95, h * 0.86, 0), (r * 1.75, h * 0.84, 0), (r * 1.95, h * 0.55, 0), (r * 1.72, h * 0.24, 0), (r * 1.02, h * 0.18, 0)]
    balaye(lisse(P, 4), 0.020, 0.012 if metal else 0.022, m, c, (0, 0, 1), 0.004, ech=2)


def assiette(r=0.125):
    tour([(0, 0.004), (r * 0.55, 0.004), (r * 0.62, 0), (r * 0.68, 0.006), (r * 0.98, 0.022), (r, 0.026), (r * 0.97, 0.028), (r * 0.66, 0.013), (r * 0.55, 0.010), (0, 0.010)], 26, "uni", CREME)
    tour([(r * 0.955, 0.0275), (r * 0.90, 0.0252)], 26, "uni", (0.55, 0.38, 0.28), axe=(0, 1, 0))


def fleur(p, d, r=0.05):
    """Cinq pétales larges un peu recourbés, cœur jaune."""
    p, d = np.array(p, float), unit(np.array(d, float))
    u = unit(np.cross(d, V(0.3, 1, 0.2)))
    w = np.cross(d, u)
    t0 = rd.uniform(0, 1)
    f = rd.uniform(0.15, 0.5)
    for i in range(5):
        t = t0 + i * math.tau / 5
        o, l = u * math.cos(t) + w * math.sin(t), -u * math.sin(t) + w * math.cos(t)
        P = [p, p + o * r * 0.45 + l * r * 0.30 + d * r * f * 0.6, p + o * r * 0.45 - l * r * 0.30 + d * r * f * 0.6, p + o * r * 0.85 + l * r * 0.34 + d * r * f, p + o * r * 0.85 - l * r * 0.34 + d * r * f, p + o * r * 1.12 + d * r * f * 0.75, p + o * r * 0.55 + d * r * f * 0.35]
        c = np.array([(0.80, 0.80, 0.58)] + [(0.97, 0.95, 0.88)] * 6) * rd.uniform(0.92, 1.0)
        S.ajoute("feuille", P, [d, unit(d + l * 0.5), unit(d - l * 0.5), unit(d + l * 0.5), unit(d - l * 0.5), d, d], np.zeros((7, 2)), c, [(0, 1, 6), (0, 6, 2), (1, 3, 6), (6, 4, 2), (3, 5, 6), (6, 5, 4)])
    tour([(r * 0.20, 0), (r * 0.16, r * 0.12), (0, r * 0.17)], 7, "feuille", (0.95, 0.70, 0.16), O=p + d * r * 0.05, axe=d)


def feuille(p, d, n, l, c, large=0.42, k=5):
    """Feuille longue, pliée le long de sa nervure."""
    p, d, n = np.array(p, float), unit(np.array(d, float)), unit(np.array(n, float))
    s = unit(np.cross(d, n))
    P, N, C, F = [], [], [], []
    for i in range(k):
        t = i / (k - 1)
        m = p + d * l * t - n * l * 0.35 * t * t
        w = l * large * 0.5 * math.sin(PI * min(1, t * 0.92 + 0.08)) ** 0.8
        for q in (-1, 0, 1):
            P.append(m + s * q * w + n * abs(q) * w * 0.35)
            N.append(unit(n - s * q * 0.4))
            C.append(np.array(c) * (1.0 if q else 0.82) * (0.85 + 0.25 * t))
    for i in range(k - 1):
        for j in (0, 1):
            q = i * 3 + j
            F += [(q, q + 1, q + 4), (q, q + 4, q + 3)]
    S.ajoute("feuille", P, N, np.zeros((len(P), 2)), np.clip(C, 0, 1), F)


def bouquet(n, R, H, r=0.05, bas=0.0):
    for i in range(n):
        t, q = i * 2.39996, math.sqrt((i + 0.5) / n)
        d = unit(V(math.cos(t) * q * 1.1, 1.05 - 0.6 * q, math.sin(t) * q * 1.1))
        p = V(math.cos(t) * q * R, bas + H * (1 - 0.42 * q * q) + rd.uniform(-0.015, 0.015), math.sin(t) * q * R)
        tube(lisse([(p[0] * 0.15, bas - 0.05, p[2] * 0.15), p * V(0.6, 0.62, 0.6) + V(0, bas * 0.38, 0), p], 3), 0.0035, 5, "feuille", (0.34, 0.46, 0.18), bouts=False)
        fleur(p, d, r * rd.uniform(0.85, 1.15))
    for i in range(int(n * 0.9)):
        t = i * 2.1 + 0.4
        o = V(math.cos(t), 0, math.sin(t))
        feuille(o * R * 0.12 + V(0, bas, 0), unit(o * 0.9 + Y * rd.uniform(0.4, 1.1)), unit(Y - o * 0.3), H * rd.uniform(0.62, 0.95), rd.choice([(0.34, 0.50, 0.16), (0.26, 0.42, 0.14), (0.44, 0.56, 0.20)]), 0.34)


def vase():
    r = 0.098
    tour([(0, 0), (r * 0.62, 0), (r * 0.66, 0.008), (r * 0.92, 0.060), (r, 0.105), (r * 0.90, 0.150), (r * 0.70, 0.178), (r * 0.66, 0.192), (r * 0.80, 0.205), (r * 0.82, 0.212), (r * 0.72, 0.212), (r * 0.58, 0.190), (0, 0.170)], 26, "uni", OCRE)
    for s in (-1, 1):
        tube(lisse([(s * r * 0.66, 0.190, 0), (s * r * 1.08, 0.198, 0), (s * r * 1.22, 0.160, 0), (s * r * 0.94, 0.128, 0)], 5), 0.0085, 7, "uni", OCRE, bouts=False)
    bouquet(15, 0.15, 0.19, 0.052, 0.20)


def coupe_fleurie():
    tour([(0, 0), (0.06, 0), (0.065, 0.012), (0.11, 0.035), (0.135, 0.055), (0.130, 0.060), (0.10, 0.045), (0, 0.030)], 24, "uni", OCRE)
    bouquet(9, 0.095, 0.12, 0.052, 0.06)


def panier(r=0.13, h=0.13):
    for i in range(6):
        y = i * h / 6
        k = 0.82 + 0.18 * (i / 5) ** 0.7
        tube([(math.cos(t) * r * k, y + 0.012 + 0.004 * math.sin(t * 9 + i * PI), math.sin(t) * r * k * 0.8) for t in np.linspace(0, math.tau, 19)], 0.013, 5, "bois", (0.95, 0.74, 0.48), ech=3, bouts=False)
    tour([(0, 0.02), (r * 0.9, 0.02)], 12, "bois", FONCE)
    tube(lisse([(-r, h * 0.9, 0), (-r * 0.8, h * 1.9, 0), (0, h * 2.3, 0), (r * 0.8, h * 1.9, 0), (r, h * 0.9, 0)], 4), 0.010, 6, "bois", (0.95, 0.74, 0.48), ech=3, bouts=False)


def caisse(l=0.5, p=0.4, h=0.32, couvercle=True):
    for s in (-1, 1):
        for i in range(2):
            boite(-l / 2, l / 2, i * h / 2 + 0.004, (i + 1) * h / 2 - 0.004, s * p / 2 - 0.014, s * p / 2 + 0.014, c=ROUX, fil=0, ch=0.007)
            boite(s * l / 2 - 0.014, s * l / 2 + 0.014, i * h / 2 + 0.004, (i + 1) * h / 2 - 0.004, -p / 2 + 0.016, p / 2 - 0.016, c=ROUX, fil=2, ch=0.007)
        for t in (-1, 1):
            boite(t * (l / 2 - 0.02) - 0.035, t * (l / 2 - 0.02) + 0.035, 0, h, s * p / 2 + 0.010, s * p / 2 + s * 0.034 + 0.0, c=CLAIR, fil=1, ch=0.007) if s > 0 else None
    if couvercle:
        for i in range(3):
            q = -p / 2 - 0.03 + i * (p + 0.06) / 3
            boite(-l / 2 - 0.035, l / 2 + 0.035, h, h + 0.05, q + 0.003, q + (p + 0.06) / 3 - 0.003, c=CLAIR, fil=0, ch=0.012)
    else:
        boite(-l / 2, l / 2, 0.02, 0.04, -p / 2, p / 2, c=FONCE, fil=0)


def boite_ronde(r=0.17, h=0.26):
    tour([(0, 0), (r * 0.96, 0), (r, 0.008), (r, h * 0.72)], 26, "bois", CLAIR, pli=50)
    tour([(r * 1.0, h * 0.70), (r * 1.08, h * 0.70), (r * 1.09, h * 0.74), (r * 1.09, h * 0.94), (r * 1.05, h), (0, h)], 26, "bois", CLAIR, pli=50)


def fut(r=0.17, L=0.45):
    """Tonnelet couché le long de x."""
    n = 14
    for i in range(n):
        t = (i + 0.5) / n * math.tau
        o = V(0, math.cos(t), math.sin(t))
        P = [V(x * L / 2, 0, 0) + o * r * (1 - 0.20 * abs(x) ** 2.1) for x in np.linspace(-1, 1, 6)]
        balaye(P, 2 * r * math.sin(PI / n) * 1.0, 0.024, c=ROUX, cote=np.cross(V(1, 0, 0), o), ch=0.005, effile=lambda q: 1 - 0.19 * abs(2 * q - 1) ** 2.1, bouts=True)
    for s in (-1, 1):
        tour([(0, 0), (r * 0.78, 0)], 18, "bois", ROUX, O=(s * (L / 2 - 0.02), 0, 0), axe=(s, 0, 0))
        for x in (0.88, 0.42):
            R = r * (1 - 0.20 * x**2.1) + 0.013
            tour([(R - 0.02, -0.018), (R, -0.018), (R + 0.004, -0.013), (R + 0.004, 0.013), (R, 0.018), (R - 0.02, 0.018)], 22, "fer", (0.8, 0.8, 0.86), O=(s * x * L / 2, 0, 0), axe=(1, 0, 0), pli=50)


def seau(r=0.10, h=0.19):
    n = 11
    for i in range(n):
        with a(cap=(i + 0.5) / n * math.tau):
            balaye([(0, 0, r * 0.84), (0, h, r)], 2 * r * math.sin(PI / n), 0.012, c=ROUX, cote=(1, 0, 0), ch=0.003, ech=2, pas=9)
    tour([(0, 0.02), (r * 0.85, 0.02)], 12, "bois", FONCE)
    for y, k in ((0.03, 0.88), (h - 0.04, 0.98)):
        tour([(r * k, y), (r * k + 0.010, y), (r * k + 0.011, y + 0.022), (r * k, y + 0.022)], 16, "fer", (0.7, 0.7, 0.76), pli=50)
    tube(lisse([(-r, h * 0.9, 0), (-r * 0.8, h * 1.6, 0), (r * 0.8, h * 1.6, 0), (r, h * 0.9, 0)], 4), 0.006, 6, "fer", bouts=False)


def bibelot(k):
    """Un objet d'étagère au hasard."""
    if k == 0: pot(rd.choice([TERRE, GRES, OCRE, VERT]), rd.uniform(0.055, 0.085), rd.uniform(0.09, 0.15), rd.random() < 0.4)
    elif k == 1: cruche(rd.choice([GRES, TERRE, OCRE]), rd.uniform(0.06, 0.08), rd.uniform(0.19, 0.25))
    elif k == 2: pot(CREME, 0.045, 0.075, anse=True)
    elif k == 3: chope(False, 0.05, 0.12)
    elif k == 4: bouteille(rd.choice(["trapue", "ronde", "conique"]), rd.choice([VERTV, BRUNV, AMBREV, CLAIRV]), rd.uniform(0.75, 0.95))
    elif k == 5: panier(0.10, 0.09)
    elif k == 6: caisse(0.2, 0.16, 0.13)


# ---------------------------------------------------------------- meubles
def table_ronde(R=1.0, H=0.76, simple=False):
    ep, r = 0.085, R - 0.13
    n = 7
    L = np.cumsum([0] + [rd.uniform(0.85, 1.2) for _ in range(n)])
    L = L / L[-1] * 2 * r - r
    for x0, x1 in zip(L, L[1:]):
        x0, x1 = x0 + 0.003, x1 - 0.003
        X = np.linspace(x0, x1, 5)
        Q = [(x, math.sqrt(max(r * r - x * x, 0))) for x in X]
        contour([(x, -z) for x, z in Q[::-1]] + Q, (0, H - ep + rd.uniform(-0.002, 0.002), 0), (0, 0, 1), (1, 0, 0), ep, "bois", CLAIR, 0.008, fil=0) if False else contour([(z, x) for x, z in Q] + [(-z, x) for x, z in Q[::-1]], (0, H - ep, 0), (0, 0, 1), (1, 0, 0), ep + rd.uniform(-0.002, 0.002), "bois", CLAIR, 0.008, fil=0)
    k = 8
    for i in range(k):  # chant en quartiers, brides de bois à cheval sur les joints
        t0, t1 = i / k * math.tau + 0.004, (i + 1) / k * math.tau - 0.004
        balaye([(math.cos(t) * (R - 0.065), H - 0.055, math.sin(t) * (R - 0.065)) for t in np.linspace(t0, t1, 7)], 0.12, 0.13, c=ROUX, cote=None if True else 0, ch=0.02)
    for i in range(k):
        t = i / k * math.tau
        with a(cap=t):
            boite(-0.045, 0.045, H - 0.135, H + 0.022, R - 0.14, R + 0.022, c=BOIS, fil=2, ch=0.014)
    tour([(0.16, 0.10), (0.20, 0.13), (0.20, 0.24), (0.145, 0.32), (0.135, H - 0.26), (0.20, H - 0.16), (0.30, H - 0.10)], 8, "bois", ROUX, pli=20)
    for i in range(4):
        with a(cap=i * PI / 2 + PI / 4):
            balaye([(0, 0.075, 0.05), (0, 0.075, R * 0.62)], 0.15, 0.13, c=BOIS, cote=(1, 0, 0), ch=0.022, effile=lambda q: 1 - 0.15 * q)
            boite(-0.09, 0.09, 0, 0.06, R * 0.54, R * 0.68, c=BOIS, fil=2, ch=0.016)
            if not simple:
                arc((0, 0.16, 0.50), (0, 0.30, 0.10), None, (1, 0, 0), 0.10, 0.09, 6, c=ROUX)
                balaye([(0, H - 0.30, 0.10), (0, H - 0.11, R * 0.55)], 0.09, 0.09, c=ROUX, cote=(1, 0, 0), ch=0.014)


def chaise(w=0.47, H=0.98):
    s, d = 0.45, 0.44
    for x in (-1, 1):
        balaye([(x * (w / 2 - 0.035), 0, d / 2 - 0.035), (x * (w / 2 - 0.035), s - 0.03, d / 2 - 0.035)], 0.07, 0.07, c=ROUX, cote=(1, 0, 0), ch=0.010, pas=0.3)
        balaye([(x * (w / 2 - 0.035), 0, -d / 2 + 0.01), (x * (w / 2 - 0.035), s, -d / 2 + 0.035), (x * (w / 2 - 0.035), H, -d / 2 - 0.07)], 0.072, 0.072, c=ROUX, cote=(1, 0, 0), ch=0.012, clair=1.3)
        boite(x * (w / 2 - 0.035) - 0.017, x * (w / 2 - 0.035) + 0.017, 0.16, 0.215, -d / 2 + 0.05, d / 2 - 0.06, c=BOIS, fil=2, ch=0.007)
        boite(x * (w / 2 - 0.035) - 0.02, x * (w / 2 - 0.035) + 0.02, s - 0.10, s - 0.03, -d / 2 + 0.05, d / 2 - 0.06, c=BOIS, fil=2, ch=0.007)
    for z in (d / 2 - 0.035, -d / 2 + 0.035):
        boite(-w / 2 + 0.06, w / 2 - 0.06, s - 0.10, s - 0.03, z - 0.02, z + 0.02, c=BOIS, fil=0, ch=0.007)
    boite(-w / 2 + 0.06, w / 2 - 0.06, 0.20, 0.25, d / 2 - 0.05, d / 2 - 0.02, c=BOIS, fil=0, ch=0.007)
    for i in range(4):
        q = w / 4
        boite(-w / 2 + i * q + 0.002, -w / 2 + (i + 1) * q - 0.002, s - 0.03, s + 0.012, -d / 2 + 0.02, d / 2 + 0.02, c=CLAIR, fil=2, ch=0.010)
    fz = lambda y: -d / 2 + 0.035 - (y - s) / (H - s) * 0.105
    for y, h in ((H - 0.10, 0.14), (s + 0.17, 0.075)):
        balaye([(-w / 2 + 0.06, y, fz(y)), (0, y, fz(y) - 0.012), (w / 2 - 0.06, y, fz(y))], 0.034, h, c=CLAIR, cote=(0, 0, 1), ch=0.010)
    for x in (-0.11, 0, 0.11):
        balaye([(x, s + 0.19, fz(s + 0.19) - 0.005), (x, H - 0.15, fz(H - 0.15) - 0.008)], 0.075, 0.022, c=ROUX, cote=(1, 0, 0), ch=0.006)


def banc(L=1.35):
    for x in (-1, 1):
        X = x * (L / 2 - 0.05)
        balaye([(X, 0, -0.17), (X, 0.45, -0.17), (X, 0.92, -0.23)], 0.10, 0.09, c=ROUX, cote=(1, 0, 0), ch=0.014, clair=1.3)
        boite(X - 0.045, X + 0.045, 0, 0.42, 0.13, 0.22, c=ROUX, fil=1, ch=0.012)
        boite(X - 0.03, X + 0.03, 0.32, 0.41, -0.15, 0.15, c=BOIS, fil=2, ch=0.01)
    for i in range(2):
        boite(-L / 2, L / 2, 0.42, 0.47, -0.19 + i * 0.215, 0.02 + i * 0.215, c=CLAIR, fil=0, ch=0.012)
    boite(-L / 2 + 0.05, L / 2 - 0.05, 0.62, 0.84, -0.235, -0.19, c=CLAIR, fil=0, ch=0.014)
    boite(-L / 2 + 0.05, L / 2 - 0.05, 0.14, 0.20, -0.04, 0.0, c=BOIS, fil=0, ch=0.01)


def etagere(L, H, n, p=0.30, garnir=True, dos=True, bas=0.0, choix=(0, 0, 1, 2, 3, 4, 5, 6)):
    """Adossée : dos à z = 0, vers +z."""
    for x in (-L / 2, L / 2):
        balaye([(x, 0, p / 2), (x, H, p / 2)], 0.09, p, c=BOIS, cote=(1, 0, 0), ch=0.014, pas=0.6)
    if dos:
        k = max(2, round(L / 0.24))
        for i in range(k):
            boite(-L / 2 + i * L / k + 0.003, -L / 2 + (i + 1) * L / k - 0.003, 0, H, 0, 0.022, c=FONCE, fil=1, ch=0.006, pas=0.6)
    for i in range(n + 1):
        y = bas + (H - bas) * i / n
        boite(-L / 2 - (0.06 if i == n else 0), L / 2 + (0.06 if i == n else 0), y - 0.025, y + 0.025, 0.0, p + (0.05 if i == n else 0.02), c=CLAIR, fil=0, ch=0.010, pas=0.5)
        if garnir and i < n:
            x = -L / 2 + 0.16
            while x < L / 2 - 0.12:
                if rd.random() < 0.85:
                    with a(x, y + 0.025, p * rd.uniform(0.45, 0.62), rd.uniform(-0.5, 0.5)):
                        bibelot(rd.choice(choix))
                x += rd.uniform(0.17, 0.30)


def bouteilles(L, p, genre=None):
    x = -L / 2
    while x < L / 2:
        with a(x, 0, p + rd.uniform(-0.03, 0.03), rd.uniform(-0.25, 0.25)):
            if rd.random() < 0.10:
                pot(rd.choice([GRES, OCRE, CREME]), 0.06, 0.14, True)
            else:
                g = rd.choice(["vin", "vin", "trapue", "conique", "ronde", "carree"])
                bouteille(g, rd.choice([VERTV, VERTV, BRUNV, BRUNV, AMBREV, CLAIRV]), rd.uniform(0.9, 1.12))
        x += rd.uniform(0.115, 0.185)


HC = 1.12


def comptoir():
    x0, x1, zf, zb = -5.8, 0.1, -9.95, -10.72  # façade vers la salle, dos vers l'arrière-bar
    H = HC
    for i, (u, v) in enumerate(((zf + 0.10, zf - 0.34), (zf - 0.34, zb - 0.06))):  # plateau : deux madriers
        x = x0 - 0.12
        for L in ((3.3, 9) if i else (2.4, 9)):
            e = min(x + L, x1 + 0.12)
            boite(x + 0.002, e - 0.002, H - 0.10, H, v + 0.002, u - 0.002, c=CLAIR, fil=0, ch=0.022, pas=0.45)
            x = e
    def face(p, q, N):
        p, q = V(*p), V(*q)
        L = np.linalg.norm(q - p)
        d = (q - p) / L
        n = max(1, round(L / 0.98))
        for i in range(n + 1):
            m = p + d * L * i / n
            balaye([m, m + Y * (H - 0.10)], 0.15, 0.10, c=ROUX, cote=d, ch=0.016, pas=0.4)
        for i in range(n):
            k = 4
            for j in range(k):
                m = p + d * L * (i + (j + 0.5) / k) / n
                balaye([m + Y * 0.1, m + Y * (H - 0.14)], L / n / k - 0.008, 0.035, c=BOIS, cote=d, ch=0.010, pas=0.4, bouts=False)
        nn = V(*N)
        balaye([p + Y * 0.09 + nn * 0.045, q + Y * 0.09 + nn * 0.045], 0.10, 0.18, c=ROUX, cote=nn, ch=0.024, pas=0.5)
        balaye([p + Y * (H - 0.155) + nn * 0.04, q + Y * (H - 0.155) + nn * 0.04], 0.07, 0.11, c=ROUX, cote=nn, ch=0.016, pas=0.5)
        balaye([p + Y * 0.72 + nn * 0.03, q + Y * 0.72 + nn * 0.03], 0.03, 0.05, c=ROUX, cote=nn, ch=0.010, pas=0.5) if False else None
    face((x0, 0, zf), (x1, 0, zf), (0, 0, 1))
    face((x0, 0, zb), (x0, 0, zf), (-1, 0, 0))
    face((x1, 0, zf), (x1, 0, zb), (1, 0, 0))
    plat([(x1, 0, zb), (x0, 0, zb), (x0, H - 0.1, zb), (x1, H - 0.1, zb)], (0, 0, -1), "bois", FONCE)
    bute(x0 - 0.1, x1 + 0.1, 0, H, zb - 0.05, zf + 0.08)
    # dessus : bougies, pots à couverts, linge, boîtes, planchettes, chopes
    for x, t in ((-5.75, 0), (-3.05, 1), (-1.35, 0)):
        pose("bougie" if t else "bougie_haute", x, H, -9.98, x, 1.35)
    for x, z, f in ((-5.45, -10.2, lambda: cruche(CREME, 0.07, 0.2)), (-4.55, -10.25, lambda: pot(GRES, 0.07, 0.15)), (-4.35, -10.05, lambda: caisse(0.24, 0.18, 0.14)), (-4.05, -10.2, lambda: pot(CREME, 0.075, 0.13)), (-3.6, -10.1, lambda: boite(-0.17, 0.17, 0, 0.03, -0.11, 0.11, c=CLAIR)),
                    (-2.45, -10.05, lambda: boite(-0.2, 0.2, 0, 0.03, -0.12, 0.12, c=CLAIR)), (-2.42, -10.05, lambda: chope(True)), (-2.0, -10.2, lambda: chope(False)), (-1.72, -10.05, lambda: bouteille("bonbonne", AMBREV, 0.9)), (-0.25, -10.1, lambda: caisse(0.36, 0.26, 0.16)), (-0.2, -10.3, lambda: seau())):
        with a(x, H, z, rd.uniform(-0.3, 0.3)):
            f()
    with a(-4.55, H + 0.10, -10.25):
        for i in range(6):
            t = i * 1.1
            tube([(0.02 * math.cos(t), 0, 0.02 * math.sin(t)), (0.05 * math.cos(t), 0.16, 0.05 * math.sin(t))], 0.006, 5, "bois", CLAIR, ech=3)
    # niche du poteau
    boite(-0.94, -0.74, 1.95, 2.02, ZG - 0.05, ZG + 0.06, c=CLAIR, fil=0, ch=0.012)
    for x in (-4.95, -4.2, -2.85, -1.75):
        pose("tabouret_rouge", x, 0, -9.42 + rd.uniform(-0.05, 0.05), rd.uniform(0, 6))
        bute(x - 0.2, x + 0.2, 0, 0.76, -9.62, -9.22, "fin")


def arriere_bar():
    z = -12.72
    zf = z + 0.34
    for x in (-6.0, -4.45, -2.9, -1.3, 0.15):
        balaye([(x, 0, z + 0.17), (x, 3.3, z + 0.17)], 0.17, 0.36, c=BOIS, cote=(1, 0, 0), ch=0.02, pas=0.5)
        balaye([(x, 3.02, z + 0.2), (x, 3.14, z + 0.2)], 0.27, 0.46, c=CLAIR, cote=(1, 0, 0), ch=0.02, pas=9)
    for a_, b_ in ((-6.0, -4.45), (-4.45, -2.9), (-2.9, -1.3), (-1.3, 0.15)):
        m, L = (a_ + b_) / 2, b_ - a_ - 0.17
        n = 7
        for i in range(n):
            boite(m - L / 2 + i * L / n + 0.003, m - L / 2 + (i + 1) * L / n - 0.003, 0, 3.4, z - 0.02, z + 0.01, c=FONCE, fil=1, ch=0.006, pas=0.6)
        for y in (0.95, 1.52, 2.1, 2.66):
            boite(m - L / 2, m + L / 2, y - 0.05, y, z + 0.01, zf + (0.12 if y < 1 else 0.02), c=CLAIR, fil=0, ch=0.012, pas=0.4)
        for y in (0.95, 1.52, 2.1):
            with a(m, y, z):
                bouteilles(L - 0.16, 0.20)
        with a(m, 2.66, z):
            x = -L / 2 + 0.15
            while x < L / 2 - 0.1:
                with a(x, 0, 0.2, rd.uniform(-0.4, 0.4)):
                    bibelot(rd.choice((0, 1, 5, 6, 0)))
                x += rd.uniform(0.24, 0.36)
        for i in range(2):  # portes basses
            w = L / 2
            boite(m - L / 2 + i * w + 0.006, m - L / 2 + (i + 1) * w - 0.006, 0.06, 0.88, zf, zf + 0.03, c=ROUX, fil=1, ch=0.012, pas=0.4)
        arc((a_ + 0.08, 2.95, zf - 0.05), (b_ - 0.08, 2.95, zf - 0.05), 0.26, (0, 0, 1), 0.12, 0.16, 11, c=ROUX, pas=9)
    bute(-6.1, 0.25, 0, 3.4, Z0, zf + 0.12)


def ardoise(x, y, z, l, h, cap, k, incl=0.06):
    with a(x, y, z, cap, rx=incl):
        plat([(-l / 2, -h / 2, 0.012), (l / 2, -h / 2, 0.012), (l / 2, h / 2, 0.012), (-l / 2, h / 2, 0.012)], (0, 0, 1), "ardoise", (1, 1, 1), uv=[(k * 0.5, 1), (k * 0.5 + 0.5, 1), (k * 0.5 + 0.5, 0), (k * 0.5, 0)])
        plat([(l / 2, -h / 2, -0.02), (-l / 2, -h / 2, -0.02), (-l / 2, h / 2, -0.02), (l / 2, h / 2, -0.02)], (0, 0, -1), "bois", FONCE)
        for s in (-1, 1):
            boite(-l / 2 - 0.10, l / 2 + 0.10, s * h / 2 - 0.045, s * h / 2 + 0.045, -0.03, 0.055, c=CLAIR, fil=0, ch=0.014)
            boite(s * l / 2 - 0.045, s * l / 2 + 0.045, -h / 2 - 0.08, h / 2 + 0.08, -0.025, 0.045, c=CLAIR, fil=1, ch=0.014)


def ecu():
    """Écu de la cheminée : bord de bois épais, champ rouge sombre, emblème en relief."""
    d = [(-0.33, 0.38), (-0.16, 0.345), (0, 0.41), (0.16, 0.345), (0.33, 0.38), (0.345, 0.12), (0.31, -0.10), (0.20, -0.29), (0, -0.43), (-0.20, -0.29), (-0.31, -0.10), (-0.345, 0.12)]
    contour([(x * 0.93, y * 0.93) for x, y in d], (0, 0, 0), (1, 0, 0), (0, 1, 0), 0.035, "bois", (0.62, 0.20, 0.20), 0.004)
    P = [V(x, y, 0.03) for x, y in d]
    for i in range(len(P)):
        p, q = P[i], P[(i + 1) % len(P)]
        balaye([p, q], 0.075, 0.075, c=CLAIR, cote=(0, 0, 1), ch=0.018, pas=9)
    h = 0.52
    for c in embleme.contours(7):
        q = [(x * h, y * h - h / 2 + 0.01) for x, y in c]
        q = [p for i, p in enumerate(q) if math.dist(p, q[i - 1]) > 0.004]
        contour(q, (0, 0, 0.034), (1, 0, 0), (0, 1, 0), 0.026, "uni", (0.90, 0.76, 0.56), 0.005)


def feu():
    with a(0, 0.62, 0):
        _feu()


def _feu():
    B, C = (0.34, 0.22, 0.18), (0.95, 0.62, 0.36)
    z = -3.45
    for p, q, r in (((-8.15, 0.10, z - 0.52), (-7.86, 0.13, z + 0.10), 0.075), ((-7.95, 0.09, z + 0.55), (-8.15, 0.11, z - 0.12), 0.08), ((-8.42, 0.11, z - 0.40), (-8.38, 0.12, z + 0.42), 0.085),
                    ((-7.88, 0.17, z - 0.50), (-8.22, 0.36, z + 0.12), 0.070), ((-7.90, 0.18, z + 0.48), (-8.25, 0.40, z - 0.10), 0.072), ((-7.78, 0.075, z - 0.62), (-7.80, 0.08, z - 0.12), 0.062), ((-7.77, 0.07, z + 0.16), (-7.80, 0.075, z + 0.62), 0.06)):
        p, q = V(*p), V(*q)
        P = [p + (q - p) * t + V(0, rd.uniform(-0.008, 0.008), 0) for t in np.linspace(0, 1, 5)]
        tube(P, lambda t, r=r: r * (1 + 0.06 * math.sin(t * 9)), 9, "bois", B, cb=C, ech=1.6)
    for i in range(110):  # braises
        t, d = rd.uniform(0, math.tau), math.sqrt(rd.random())
        s = rd.uniform(0.018, 0.045)
        p = V(-8.12 + math.cos(t) * d * 0.34, 0.045 + 0.08 * (1 - d), z + math.sin(t) * d * 0.60)
        c = np.array([(1.0, 0.36, 0.06), (1.0, 0.55, 0.14), (0.55, 0.12, 0.04), (0.22, 0.08, 0.06)][rd.choice((0, 0, 1, 2, 3))])
        with a(*p, rd.uniform(0, 3), rx=rd.uniform(-0.6, 0.6)):
            tour([(0, -s * 0.7), (s, -s * 0.3), (s * 0.9, s * 0.4), (0, s * 0.7)], 5, "braise", c, pli=10)


def lustre(x=-4.2, z=-5.58, y=4.13, R=1.36):
    """Roue de quartiers de bois à ferrures, moyeu, chaînes (A6, A7)."""
    with a(x, y, z, 0.2):
        for i in range(8):
            t0, t1 = i / 8 * math.tau + 0.003, (i + 1) / 8 * math.tau - 0.003
            balaye([(math.cos(t) * R, 0, math.sin(t) * R) for t in np.linspace(t0, t1, 7)], 0.20, 0.17, c=CLAIR, ch=0.03)
            t = i / 8 * math.tau
            with a(cap=t):  # bride de fer et coupelle
                boite(-0.055, 0.055, -0.105, 0.105, R - 0.12, R + 0.12, "fer", (0.62, 0.50, 0.46), fil=2, ch=0.012)
                tube(lisse([(0, -0.04, R + 0.10), (0, -0.10, R + 0.20), (0, -0.02, R + 0.27), (0, 0.06, R + 0.24)], 4), 0.016, 7, c=(0.62, 0.50, 0.46))
                tour([(0, 0.05), (0.05, 0.05), (0.11, 0.085), (0.125, 0.115), (0.115, 0.12), (0.05, 0.095), (0, 0.095)], 16, "bois", ROUX, O=(0, 0, R + 0.24))
                tour([(0, -0.16), (0.02, -0.14), (0.028, -0.115), (0.016, -0.10)], 8, "fer", (0.62, 0.50, 0.46), O=(0, 0, R + 0.2))
        for i in range(2):  # croisillon sous le moyeu
            with a(cap=i * PI / 2 + PI / 8):
                balaye([(0, -0.02, -R + 0.08), (0, -0.02, R - 0.08)], 0.10, 0.09, c=ROUX, cote=(1, 0, 0), ch=0.016)
        tour([(0, -0.22), (0.05, -0.20), (0.07, -0.15), (0.05, -0.11), (0.17, -0.08), (0.20, -0.03), (0.20, 0.05), (0.15, 0.09), (0, 0.09)], 18, "bois", CLAIR)
        for i in range(8):  # chaînes vers l'anneau
            t = (i + 0.5) / 8 * math.tau
            p, q = V(math.sin(t) * R, 0.08, math.cos(t) * R), V(math.sin(t) * 0.12, 1.92, math.cos(t) * 0.12)
            if i % 2:
                continue
            chaine(p, q, 0.10)
        tour([(0.02, 1.80), (0.13, 1.84), (0.15, 1.90), (0.15, 1.98), (0.10, 2.03), (0.05, 2.06), (0.04, 2.14), (0, 2.16)], 14, "fer", (0.62, 0.50, 0.46))
        chaine(V(0, 0.09, 0), V(0, 1.82, 0), 0.10)
        chaine(V(0, 2.12, 0), V(0, 8.12 - y, 0), 0.13)
        for i in range(8):
            t = i / 8 * math.tau
            c, s = math.cos(0.2), math.sin(0.2)
            f = lambda u, w: (x + u * c + w * s, z - u * s + w * c)
            u, w = f(math.sin(t) * (R + 0.24), math.cos(t) * (R + 0.24))
            pose("bougie_haute", u, y + 0.095, w, t, 1.95)
            if i % 4 != 1:
                t += math.tau / 16
                u, w = f(math.sin(t) * R, math.cos(t) * R)
                pose("bougie_basse", u, y + 0.082, w, t, 2.05)
        pose("bougie_haute", x, y + 0.09, z, 0, 2.1)


def chaine(p, q, l):
    d = unit(q - p)
    n = max(1, round(np.linalg.norm(q - p) / (l * 0.74)))
    s = unit(np.cross(d, V(0.3, 0.1, 1)))
    w = np.cross(d, s)
    for i in range(n):
        m = p + (q - p) * (i + 0.5) / n
        o = s if i % 2 else w
        tube([m + d * math.sin(t) * l * 0.5 + o * math.cos(t) * l * 0.24 for t in np.linspace(0, math.tau, 8)], l * 0.085, 4, "fer", (0.62, 0.50, 0.46), bouts=False)


# ---------------------------------------------------------------- tissus : places dans l'image commune (tissus.py)
from tissus import CASES  # noqa: E402


def case(nom):
    x0, y0, x1, y1 = CASES[nom]
    return lambda u, v: (x0 + (x1 - x0) * u, y0 + (y1 - y0) * v)


def banniere(nom, l, h, pointe, cap, x, y, z, vent=0.0, hampe=True):
    """v = 0 en haut. Pointe au centre, petites dents de côté ; plis en V."""
    dent = 0.10
    def bas(u):
        q = abs(u - 0.5) * 2
        return h + (pointe * 0.30 * (1 - q) / dent if q > 1 - dent else pointe * (1 - q / (1 - dent)))
    H = h + pointe
    f = case(nom)
    with a(x, y, z, cap):
        pli = lambda u, v: 0.022 * math.sin(u * 13 + v * 1.5) * (0.25 + v) + 0.03 * v * math.cos((u - 0.5) * 6) + vent * v * v
        us = [0, 0.05, 0.0501, 0.15, 0.25, 0.35, 0.43, 0.5, 0.57, 0.65, 0.75, 0.85, 0.9499, 0.95, 1]
        nu = len(us) - 1
        def P(u, v):
            i = u * nu
            k = us[min(int(round(i)), nu)]
            t = v * bas(k)
            return V((k - 0.5) * l, -t, pli(k, t / H))
        def UV(u, v):
            k = us[min(int(round(u * nu)), nu)]
            return f(k, v * bas(k) / H)
        grille(P, nu, 10, "tissu", (1, 1, 1), UV, deux=True)
        if hampe:
            tube([(-l / 2 - 0.10, 0.012, 0), (l / 2 + 0.10, 0.012, 0)], 0.017, 8, "bois", CLAIR, ech=2)
            for s in (-1, 1):
                tour([(0.017, 0), (0.030, 0.012), (0.026, 0.03), (0, 0.045)], 9, "uni", (0.80, 0.58, 0.24), O=(s * (l / 2 + 0.09), 0.012, 0), axe=(s, 0, 0))
                tube([(s * l * 0.32, 0.012, 0), (s * l * 0.32, 0.03, -0.09)], 0.008, 6)


def tapis(x=-3.0, z=-7.55, L=4.5, P=2.35, cap=0.0):
    f = case("tapis")
    with a(x, 0, z, cap):
        ond = lambda u, v: 0.030 + 0.003 * math.sin(u * 9 + v * 5) + (0.010 * max(0, abs(u - 0.5) * 2 - 0.93) / 0.07 if v > 0.6 else 0)
        grille(lambda u, v: V((0.5 - u) * L, ond(u, v), (v - 0.5) * P), 24, 12, "tissu", (1, 1, 1), lambda u, v: f(1 - u, v))
        for s in (-1, 1):  # franges
            for i in range(70):
                w = (i + 0.5) / 70 * P - P / 2
                plat([(s * L / 2, 0.026, w - 0.011), (s * L / 2, 0.026, w + 0.011), (s * (L / 2 + 0.07), 0.012, w + 0.006 + rd.uniform(-0.01, 0.01)), (s * (L / 2 + 0.07), 0.012, w - 0.006)], Y, "tissu", (1, 1, 1), uv=[f(0.02, 0.022)] * 4)


def chemin(R, H, cap, l=0.44, pend=0.52):
    """Chemin de table : traverse le plateau et tombe devant."""
    f = case("chemin")
    T = 2 * R - 0.1 + pend
    def P(u, v):
        s = v * T
        x = (u - 0.5) * l
        bord = R + 0.028
        d = s - (T - pend) + 0.0
        e = 0.006
        if d < -0.02:
            return V(x, H + e, bord - (T - pend) + s)
        if d < 0.03:
            q = (d + 0.02) / 0.05
            return V(x, H + e - q * q * 0.02, bord - 0.02 + q * 0.03)
        return V(x * (1 + 0.04 * d), H - 0.014 - (d - 0.03), bord + 0.012 + 0.012 * math.sin(u * 7) * d)
    with a(cap=cap):
        grille(P, 8, 44, "tissu", (1, 1, 1), f, deux=True)


# ---------------------------------------------------------------- lierre
def lierre(P, n, large, tombe, graine=0, dens=1.0):
    """Masse au bord d'une poutre : P ligne d'accroche ; brins qui pendent, feuilles à cinq lobes tournées vers le jour."""
    P = [V(*p) for p in P]
    N = unit(V(*large))
    for i in range(n):
        t = (i + rd.random()) / n * (len(P) - 1)
        k = min(int(t), len(P) - 2)
        p = P[k] + (P[k + 1] - P[k]) * (t - k)
        L = tombe * rd.choice((0.35, 0.5, 0.6, 0.8, 1.0)) * rd.uniform(0.8, 1.15)
        d = V(rd.uniform(-0.12, 0.12), 0, rd.uniform(-0.12, 0.12))
        q = [p + N * 0.02 - Y * 0.0, p + N * rd.uniform(0.08, 0.2) + Y * 0.03]
        m = max(3, int(L / 0.16))
        for j in range(1, m + 1):
            q.append(q[1] + d * j / m - Y * L * j / m + N * 0.05 * math.sin(j * 1.3 + i))
        c = lisse(q, 3)
        tube(c, 0.0055, 4, "feuille", (0.30, 0.22, 0.12), bouts=False)
        lon = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))])
        s = 0.0
        while s < lon[-1]:
            o = np.array([np.interp(s, lon, c[:, w]) for w in range(3)])
            for _ in range(2 if s < lon[-1] * 0.5 else 1):
                u = rd.uniform(-1.3, 1.3)
                h = unit(N * math.cos(u) + np.cross(Y, N) * math.sin(u) + Y * rd.uniform(0.1, 0.9))
                r = rd.uniform(0.055, 0.095) * (1 - 0.3 * s / lon[-1])
                feuille5(o + h * rd.uniform(0.02, 0.07) + V(rd.uniform(-0.04, 0.04), rd.uniform(-0.03, 0.03), rd.uniform(-0.04, 0.04)), h, r)
            s += rd.uniform(0.045, 0.075) / dens


def feuille5(p, n, r):
    bas = unit(-Y + n * np.dot(Y, n) + V(rd.uniform(-0.4, 0.4), 0, rd.uniform(-0.4, 0.4)))
    n = unit(n - bas * np.dot(n, bas))
    s = np.cross(bas, n)
    D = [(-0.42, 0.0), (-0.38, 0.55), (0.05, 0.42), (0.15, 0.98), (0.50, 0.42), (1.15, 0.0), (0.50, -0.42), (0.15, -0.98), (0.05, -0.42), (-0.38, -0.55)]
    P = [p + n * r * 0.12] + [p + (bas * x + s * y) * r - n * r * 0.22 * (x * x + y * y) for x, y in D]
    c = np.array(rd.choice([(0.30, 0.44, 0.10), (0.38, 0.52, 0.13), (0.24, 0.36, 0.09), (0.52, 0.60, 0.17), (0.34, 0.47, 0.11)])) * rd.uniform(0.85, 1.12)
    N = [n] + [unit(n + (bas * x + s * y) * 0.35) for x, y in D]
    C = np.clip([c * 1.18] + [c * (1.0 if i % 2 else 0.86) for i in range(10)], 0, 1)
    S.ajoute("feuille", P, N, np.zeros((11, 2)), C, [(0, i, i % 10 + 1) for i in range(1, 11)])


# ---------------------------------------------------------------- la salle
def garnir_table(x, z, R, cap, grand=False):
    H = 0.76
    bute(x - R * 0.80, x + R * 0.80, 0, H, z - R * 0.80, z + R * 0.80)
    if not grand:
        pose("bougie", x + rd.uniform(-0.1, 0.1), H, z + rd.uniform(-0.1, 0.1), cap, 1.5)
        for i in range(3):
            t = cap + 1.0 + i * 2.0
            with a(x + math.sin(t) * R * 0.55, H, z + math.cos(t) * R * 0.55, t):
                rd.choice([chope, assiette, lambda: pot(CREME, 0.06, 0.08), chope])()


def assise(f, x, z, cap, w=0.27):
    with a(x, 0, z, cap):
        f()
    bute(x - w, x + w, 0, 0.9, z - w, z + w, "fin")


def meubler():
    comptoir()
    arriere_bar()
    # table du premier plan (D1 à D9)
    tx, tz, R = -3.10, -1.68, 1.0
    with a(tx, 0, tz, 0.5):
        table_ronde(R)
    garnir_table(tx, tz, R, 0, True)
    with a(tx, 0, tz):
        chemin(R, 0.76, 1.36, 0.40, 0.50)
    for f, x, z, c in ((vase, -3.16, -1.08, 0.6), (assiette, -3.02, -1.92, 0), (lambda: chope(True, 0.075, 0.175), -2.42, -1.78, -0.65), (lambda: chope(False, 0.07, 0.16), -3.52, -1.02, 2.6)):
        with a(x, 0.762, z, c):
            f()
    pose("bougie", -2.88, 0.76, -1.26, 0.3, 1.45)
    assise(chaise, -2.22, -2.56, -0.80)
    assise(chaise, -3.55, -2.88, 0.36)
    assise(banc, -4.42, -1.40, 1.35, 0.35)
    # deux tables devant le feu
    for x, z, r, cs in ((-5.35, -3.75, 0.95, (0.5, 2.4, 4.0, 5.4)), (-6.0, -6.55, 0.90, (1.2, 2.9, 4.4, 5.8)), (2.9, -3.4, 0.95, (0.3, 1.9, 3.6, 5.1)), (2.7, 0.6, 0.72, (0.8, 2.3, 3.9, 5.4)), (-5.4, 1.2, 0.95, (0.2, 1.7, 3.4, 4.9))):
        with a(x, 0, z, rd.uniform(0, 1)):
            table_ronde(r, simple=True)
        garnir_table(x, z, r, rd.uniform(0, 6))
        for t in cs:
            d = r + 0.10
            c = t + PI + rd.uniform(-0.2, 0.2)
            c = t + PI + {2.4: -0.42, 4.0: 0.42}[t] if (x, t) in ((-5.35, 2.4), (-5.35, 4.0)) else t + PI if x == 2.7 else c  # chaises occupées (plan.js)
            assise(chaise, x + math.sin(t) * d, z + math.cos(t) * d, c)
    with a(-5.35, 0, -3.75):
        chemin(0.95, 0.76, 0.7, 0.40, 0.30)
    # réserve au premier plan à droite
    pose("tonneau", 0.18, 0, -5.15, 2.5, 1.08)
    bute(-0.22, 0.58, 0, 0.88, -5.55, -4.75)
    with a(0.18, 0.832, -5.15):
        coupe_fleurie()
    with a(0.62, 0, -4.02, 0.5):
        caisse(0.62, 0.5, 0.40)
    with a(0.70, 0.45, -4.12, 0.2):
        boite_ronde(0.19, 0.28)
    bute(0.25, 1.0, 0, 0.45, -4.35, -3.7)
    # desserte de droite, caissette et seau
    with a(1.75, 0, -8.3):
        for i in range(3):
            boite(-0.75, 0.75, 0.93, 1.0, -0.36 + i * 0.24 + 0.003, -0.12 + i * 0.24 - 0.003, c=ROUX, fil=0, ch=0.014, pas=0.4)
        for u in (-0.66, 0.66):
            for w in (-0.27, 0.27):
                boite(u - 0.05, u + 0.05, 0, 0.93, w - 0.05, w + 0.05, c=BOIS, fil=1, ch=0.012, pas=0.4)
        for i in range(5):
            boite(-0.6 + i * 0.24 + 0.004, -0.36 + i * 0.24 - 0.004, 0.14, 0.92, 0.24, 0.27, c=BOIS, fil=1, ch=0.01, pas=0.4)
        boite(-0.62, 0.62, 0.12, 0.17, -0.3, 0.3, c=BOIS, fil=0)
    with a(1.45, 1.0, -8.3, 0.2):
        caisse(0.45, 0.32, 0.2, False)
        for i in range(7):
            tour([(0, -0.045), (0.035, -0.03), (0.047, 0.0), (0.035, 0.035), (0, 0.04)], 9, "uni", (0.62, 0.20, 0.10) if i % 3 else (0.66, 0.60, 0.20), O=(-0.15 + (i % 4) * 0.10, 0.12 + (i // 4) * 0.05, -0.07 + (i % 2) * 0.13))
    with a(2.05, 1.0, -8.35):
        seau()
    bute(0.95, 2.55, 0, 1.0, -8.7, -7.9)
    # étagères : renfoncement de l'escalier, fond à droite, mur est, mur de la cheminée
    for x, y, z, cap, L, H, n in ((XR + 0.05, 0.9, -9.6, PI / 2, 2.0, 2.3, 4), (1.9, 0, Z0 + 0.05, 0, 2.2, 3.1, 5), (X1 - 0.05, 0, -4.0, -PI / 2, 2.4, 2.5, 4), (X1 - 0.05, 0, 1.6, -PI / 2, 2.0, 2.2, 4), (-11.4, 0, ZR - 0.05, PI, 2.6, 2.6, 4), (X0 + 0.05, 0, -0.9, PI / 2, 1.1, 2.2, 4)):
        with a(x, y, z, cap):
            etagere(L, H, n)
        c, s = abs(math.cos(cap)), abs(math.sin(cap))
        u, w = c * L / 2 + s * 0.32, s * L / 2 + c * 0.32
        bute(x - u, x + u, 0, H, z - w, z + w)
    # sous l'étagère du renfoncement, coffre et fûts ; tonnelet sur chevalet au fond (E3)
    with a(XR + 0.35, 0, -9.6, PI / 2):
        caisse(1.3, 0.5, 0.55)
    for x, z, cap in ((-7.45, -12.3, 0.2), (-6.75, -11.6, 0.5)):
        with a(x, 0, z, cap):
            with a(0, 0.52, 0):
                fut(0.20, 0.52)
            for u in (-0.17, 0.17):
                for w in (-1, 1):
                    balaye([(u, 0, w * 0.24), (u, 0.42, w * 0.10)], 0.06, 0.06, c=BOIS, cote=(1, 0, 0), ch=0.01)
                boite(u - 0.03, u + 0.03, 0.24, 0.32, -0.24, 0.24, c=ROUX, fil=2, ch=0.01)
        bute(x - 0.3, x + 0.3, 0, 0.75, z - 0.3, z + 0.3)
    # hotte à lattes au premier plan à gauche (E7)
    with a(-6.55, 0, -1.55, 0.35):
        for i in range(5):
            y = 0.12 + i * 0.17
            for s in (-1, 1):
                boite(-0.36, 0.36, y, y + 0.115, s * 0.24 - 0.015, s * 0.24 + 0.015, c=ROUX, fil=0, ch=0.008)
                boite(s * 0.345 - 0.015, s * 0.345 + 0.015, y, y + 0.115, -0.22, 0.22, c=ROUX, fil=2, ch=0.008)
        for u in (-1, 1):
            for w in (-1, 1):
                boite(u * 0.37 - 0.035, u * 0.37 + 0.035, 0, 1.02, w * 0.27 - 0.03, w * 0.27 + 0.03, c=CLAIR, fil=1, ch=0.012)
        for i in range(9):
            tube([(-0.28 + i * 0.07, 0.3, rd.uniform(-0.15, 0.15)), (-0.28 + i * 0.07 + rd.uniform(-0.05, 0.05), 1.12 + rd.uniform(-0.1, 0.1), rd.uniform(-0.15, 0.15))], 0.045, 7, "bois", BOIS, cb=CLAIR, ech=2)
    bute(-6.95, -6.15, 0, 1.0, -1.85, -1.25)
    # cheminée : feu, écu, dessus de tablette (B9)
    feu()
    with a(-7.74, 3.55, -3.45, PI / 2, rx=-0.21):
        ecu()
    ty, tx = 2.62, -7.52
    for z, f in ((-2.39, lambda: pot(GRES, 0.09, 0.12)), (-2.65, lambda: pot(VERT, 0.075, 0.14)), (-2.83, lambda: chope(False, 0.065, 0.16)), (-3.03, lambda: caisse(0.24, 0.18, 0.12)), (-3.75, lambda: boite(-0.16, 0.16, 0, 0.035, -0.09, 0.09, c=CLAIR)), (-4.01, lambda: chope(True)), (-4.18, lambda: cruche(TERRE)), (-4.37, lambda: pot(OCRE, 0.07, 0.10)), (-4.59, lambda: pot(CREME, 0.06, 0.10))):
        with a(tx + rd.uniform(-0.04, 0.04), ty, z, PI / 2 + rd.uniform(-0.3, 0.3)):
            f()
    with a(tx - 0.06, ty + 0.14, -3.40, PI / 2 + 0.15):
        fut(0.14, 0.34)
    pose("bougie", tx + 0.05, ty + 0.10, -2.39, 0, 1.3)
    pose("bougie_basse", tx + 0.02, ty + 0.035, -3.71, 1, 1.4)
    pose("bougie_basse", tx + 0.04, ty + 0.035, -3.79, 2, 1.2)
    pose("bougie_basse", tx, ty + 0.085, -4.59, 2, 1.2)
    for z, n in ((-4.42, "bougie_haute"), (-4.54, "bougie_basse"), (-2.42, "bougie_basse")):
        pose(n, -7.15, 0.62, z, 0, 1.5)
    lustre()
    tapis()
    # ardoises et bannières
    ardoise(-4.2, GAL + 0.12, ZG + 0.24, 1.12, 0.84, 0.0, 0)
    ardoise(-3.0, 2.98, -10.05, 1.35, 0.72, 0.0, 1)
    for x in (-3.6, -2.5):
        chaine(V(x, 3.34, -10.07), V(x, 3.9, -10.25), 0.07)
    banniere("bleue", 0.74, 1.45, 0.34, 0.0, 0.66, 4.70, ZG + 0.30)
    banniere("bleue", 0.56, 1.15, 0.28, 0.0, -5.42, 4.42, ZG + 0.28)
    for x in (-6.9, -6.42, -5.94):
        banniere("petite", 0.42, 1.0, 0.24, 0.0, x - 0.25, 4.38, ZG + 0.26)
    banniere("violette", 0.8, 1.9, 0.4, 0.0, -11.9, 8.1, Z0 + 0.25)
    banniere("violette", 0.8, 1.9, 0.4, 0.0, -9.7, 8.0, Z0 + 0.25)
    banniere("violette", 0.8, 1.9, 0.4, PI / 2, XR + 0.25, 8.0, -8.6)
    pose("banniere_rouge", -0.88, 6.28, -7.93, 0.25, 0.92)
    pose("banniere_rouge", -6.1, 5.76, -3.66, 1.0, 0.78)
    pose("banniere_rouge", 3.4, 7.7, -2.0, -0.6, 1.0)
    for x, y, z, cap in ((-0.88, 6.28, -7.93, 0.25), (-6.1, 5.76, -3.66, 1.0), (3.4, 7.7, -2.0, -0.6)):
        for s in (-1, 1):
            u = V(math.cos(cap), 0, -math.sin(cap)) * s * 0.42
            chaine(V(x, y, z) + u, V(x + u[0], toit(z + u[2]) - 0.12, z + u[2]), 0.08)
    # lierre (F6 à F9)
    lierre([(-3.0, GAL + 0.12, ZG + 0.22), (-1.9, GAL + 0.14, ZG + 0.24), (-0.75, GAL + 0.12, ZG + 0.22)], 34, (0, 0, 1), 0.85)
    lierre([(0.05, GAL + 0.12, ZG + 0.22), (0.4, GAL + 0.12, ZG + 0.22)], 6, (0, 0, 1), 0.75)
    lierre([(XL + 0.25, 5.2, -1.2), (XL + 0.27, 5.2, -2.0), (XL + 0.25, 5.2, -2.9)], 34, (1, 0, 0), 1.35)
    lierre([(XL + 0.25, 5.1, -4.5), (XL + 0.27, 5.1, -5.05)], 11, (1, 0, 0.2), 0.95)
    lierre([(-6.4, GAL + 0.12, ZG + 0.22), (-4.9, GAL + 0.12, ZG + 0.2)], 12, (0, 0, 1), 0.22)
    lierre([(X1 - 2.0, GAL + 0.12, ZG + 0.22), (X1 - 0.8, GAL + 0.12, ZG + 0.2)], 14, (0, 0, 1), 0.6)
    # la galerie vit aussi : tonneaux, caisses, étagères et tables basses
    for x, z, f in ((-6.9, -12.95, lambda: etagere(1.4, 1.6, 3)), (-4.3, -12.95, lambda: etagere(1.5, 1.5, 3)), (0.9, -12.95, lambda: etagere(1.8, 1.8, 3)), (4.3, -12.95, lambda: etagere(1.6, 1.6, 3))):
        with a(x, GAL, z):
            f()
        bute(x - 0.8, x + 0.8, GAL, GAL + 1.6, z - 0.25, z + 0.34)
    for x, z in ((-2.4, -11.2), (1.9, -11.3)):
        with a(x, GAL, z, 0.3):
            table_ronde(0.7, simple=True)
        with a(x + 0.2, GAL + 0.76, z + 0.1):
            chope()
        pose("bougie", x - 0.1, GAL + 0.76, z, 0, 1.4)
        bute(x - 0.55, x + 0.55, GAL, GAL + 0.76, z - 0.55, z + 0.55)
        for t in (0.9, 4.0):
            with a(x + math.sin(t) * 0.8, GAL, z + math.cos(t) * 0.8, t + PI):
                chaise()
    for x, z in ((-5.6, -10.8), (-0.4, -10.6), (3.9, -10.7)):
        with a(x, GAL, z, rd.uniform(-0.4, 0.4)):
            caisse(0.55, 0.42, 0.36)
        with a(x + 0.05, GAL + 0.41, z):
            bibelot(rd.choice((0, 1, 5)))
        bute(x - 0.3, x + 0.3, GAL, GAL + 0.4, z - 0.25, z + 0.25)
    # lanternes
    e = 0.24
    murale(XL + e - 0.02, 3.02, -1.9, PI / 2)
    murale(XL + e - 0.02, 2.86, -4.95, PI / 2)
    murale(XL + e - 0.02, 2.9, 2.0, PI / 2)
    murale(-13.0 + 0.16, 4.2, -9.0, PI / 2)
    pendue(-4.35, 3.52, ZG - 0.28, 2.80)
    pendue(-1.95, 3.56, ZG - 0.28, 3.0)
    murale(-5.2, 2.42, ZG - 0.05, 0)
    murale(-0.84 + 0.2, 2.62, ZG - 0.28, PI / 2)
    pendue(-3.65, 4.1, ZG - 1.45, 3.05)
    pendue(-0.6, 4.1, ZG - 1.5, 3.05)
    pendue(0.95, 4.2, ZG - 1.4, 2.6)
    pendue(0.42, 4.0, ZG + 0.02, 3.4)
    murale(1.0, 2.75, Z0 + 0.42, 0)
    murale(-8.62, 2.2, Z0 + 0.07, 0)
    murale(-6.55, 2.2, Z0 + 0.07, 0)
    murale(-4.2, 6.7, Z0 + 0.40, 0)
    murale(0.6, 6.7, Z0 + 0.40, 0)
    murale(-9.6, 6.3, Z0 + 0.07, 0)
    pendue(-6.9, 4.1, ZG - 0.9, 2.9)
    for z in (-7.8, -2.4, 3.0):
        murale(X1 - 0.07, 2.4, min(z, 2.9), -PI / 2)
    murale(-3.6, 2.6, Z1 - 0.07, PI)
    murale(0.5, 2.6, Z1 - 0.07, PI)
    murale(-10.6, 2.4, ZR - 0.07, PI)
    murale(3.62, 2.5, Z0 + 0.07, 0)  # éclaire la cible des fléchettes
    murale(X0 + 0.07, 2.35, 0.5, PI / 2)  # et la partie d'échecs
