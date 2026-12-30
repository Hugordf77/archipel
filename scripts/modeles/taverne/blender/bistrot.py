"""Mobilier de bistrot en fer forgé (demande de Hugo, 25/12/2026 : « j'imaginais des tables en metal style italien parisien avec architecture belle »).
Table : plateau ajouré, arcature sous le plateau, quatre jambes cintrées qui se resserrent dans un nœud doré, arches entre les pieds.
Chaise : dossier en ballon, arabesques et lys de l'enseigne. Peinture vert bronze, dorures aux nœuds ; galette de toile à carreaux sur l'assise.
Chaque pièce n'est modelée qu'une fois ; le jeu la répète (dehors.json, « poses »). taverne.sh dehors bistrot, quelques secondes."""
from dehors import *  # noqa: F403
from parure import boule

R, H = 0.41, 0.75  # plateau
ASSISE = 0.425
VERT, DORE = (0.20, 0.33, 0.28), (1.0, 0.70, 0.26)
FER = "fonte"
TUILES.update(fonte=(0.5, 0.5), nappe=(0.32, 0.32))


def crosse(A, B, en_c=False, tours=1.15, n=26, m=2.4, miroir=False):
    """Volute double entre deux yeux A et B (plan) : en S, ou en C. La courbure croît vers les bouts, comme un fer enroulé à la main."""
    u = np.linspace(-1, 1, 1601)
    k = tours * math.tau * (m + 1) * np.abs(u) ** m * (1 if en_c else np.sign(u))
    th = np.concatenate([[0], np.cumsum((k[1:] + k[:-1]) / 2 * np.diff(u))])
    z = np.concatenate([[0], np.cumsum(np.exp(1j * (th[1:] + th[:-1]) / 2) * np.diff(u))])
    if miroir:
        z = z.conj()
    a_, b_ = complex(*A), complex(*B)
    z = a_ + (z - z[0]) / (z[-1] - z[0]) * (b_ - a_)
    pas = np.concatenate([[0], np.cumsum(np.abs(np.diff(th)) + np.abs(np.diff(u)) * 1.6)])  # points serrés où la courbe tourne
    q = np.interp(np.linspace(0, pas[-1], n), pas, np.arange(len(u)))
    return [(float(np.interp(i, np.arange(len(u)), z.real)), float(np.interp(i, np.arange(len(u)), z.imag))) for i in q]


def fil(P, r=0.0055, c=VERT, n=5, bouts=True):
    """Fer rond, aminci aux bouts."""
    tube(P, lambda q: r * (0.62 + 0.38 * min(1, 6 * min(q, 1 - q))), n, FER, c, bouts=bouts)


def anneau(rayon, y, r, c=VERT, n=40, k=5):
    tube([(math.cos(t) * rayon, y, math.sin(t) * rayon) for t in np.linspace(0, math.tau, n + 1)], r, k, FER, c, bouts=False)


def plat(P, w, e, c=VERT, effile=None):
    """Fer plat cintré, arêtes usées."""
    balaye(P, w, e, FER, c, cote=(0, 0, 1), ch=0.003, pas=9, libre=0, effile=effile, clair=1.35)


def table():
    # plateau : disque mouluré, couronne ajourée, jonc
    tour([(0, H), (0.050, H), (0.055, H + 0.002), (0.062, H), (0.200, H), (0.204, H + 0.002), (0.212, H + 0.002), (0.216, H), (0.268, H), (0.272, H + 0.003), (0.284, H + 0.003), (0.290, H - 0.004), (0.284, H - 0.012), (0, H - 0.012)], 40, FER, VERT, pli=20)
    tour([(0.386, H - 0.014), (0.392, H - 0.001), (0.400, H + 0.004), (0.410, H + 0.001), (0.414, H - 0.008), (0.408, H - 0.018), (0.396, H - 0.021), (0.386, H - 0.014)], 48, FER, VERT, pli=70)
    n = 14
    for i in range(n):
        with a(cap=i / n * math.tau):
            fil([(x, H - 0.008, z) for x, z in crosse((-0.026, 0.314), (0.026, 0.362), tours=1.0, n=15)], 0.0048, n=4)
            fil([(0.080, H - 0.008, 0.281), (0.082, H - 0.008, 0.330), (0.086, H - 0.008, 0.383)], 0.0042, n=4, bouts=False)
            boule(0.082, H - 0.006, 0.334, 0.0085, FER, DORE, (1, 0.7, 1), 6, 3)
    # arcature : petites arches sous le plateau, une perle dorée à chaque retombée
    y0, y1, r, n = H - 0.075, H - 0.020, 0.365, 18
    anneau(r, y1, 0.0055)
    for i in range(n):
        t0, t1 = i / n * math.tau, (i + 1) / n * math.tau
        P = [(math.cos(t0 + (t1 - t0) * (0.5 - 0.5 * math.cos(q))) * r, y0 + (y1 - y0 - 0.004) * math.sin(q) ** 0.8, math.sin(t0 + (t1 - t0) * (0.5 - 0.5 * math.cos(q))) * r) for q in np.linspace(0, PI, 9)]
        fil(P, 0.0048, n=4, bouts=False)
        boule(math.cos(t0) * r, y0 - 0.004, math.sin(t0) * r, 0.0088, FER, DORE, (1, 1.15, 1), 6, 3)
    # quatre jambes : elles descendent du plateau, se serrent dans le nœud et s'ouvrent vers le sol
    bas = lisse([(0.050, 0.42), (0.062, 0.33), (0.115, 0.215), (0.205, 0.115), (0.290, 0.052), (0.330, 0.020)], 3)
    haut = lisse([(0.050, 0.42), (0.070, 0.50), (0.140, 0.590), (0.240, 0.655), (0.335, 0.700)], 3)
    for i in range(4):
        with a(cap=i * PI / 2 + PI / 4):
            plat([(x, y, 0) for x, y in bas], 0.026, 0.013)
            plat([(x, y, 0) for x, y in haut], 0.024, 0.012)
            fil([(x, y, 0) for x, y in crosse((0.340, 0.040), (0.150, 0.235), tours=1.15, n=30, miroir=True)], 0.0078)
            fil([(x, y, 0) for x, y in crosse((0.262, 0.592), (0.098, 0.452), en_c=True, tours=1.1, n=28)], 0.0068)
            fil([(x, y, 0) for x, y in crosse((0.110, 0.655), (0.215, 0.692), en_c=True, tours=0.9, n=20, miroir=True)], 0.0055)
            tour([(0, 0), (0.021, 0), (0.024, 0.006), (0.016, 0.014), (0, 0.016)], 10, FER, VERT, O=(0.336, 0, 0))
            boule(0.340, 0.040, 0, 0.0125, FER, DORE, nu=7, nv=4)
            boule(0.262, 0.592, 0, 0.0110, FER, DORE, nu=7, nv=4)
            for s in (-1, 1):  # feuilles d'acanthe au nœud
                D_ = [(0.052, 0.42 + s * 0.030, 0), (0.078, 0.42 + s * 0.072, 0), (0.108, 0.42 + s * 0.088, 0), (0.124, 0.42 + s * 0.074, 0)]
                balaye(lisse(D_, 3), 0.030, 0.005, FER, DORE, cote=(0, 0, 1), ch=0.0015, pas=9, libre=0, effile=lambda q: 1.05 - 0.85 * q, clair=1.1)
        with a(cap=i * PI / 2):  # arche entre deux pieds
            c = 0.205 * 0.7071
            fil([(math.cos(q) * c, 0.108 + 0.105 * math.sin(q), c - 0.045 * math.sin(q)) for q in np.linspace(0, PI, 13)], 0.0065, bouts=False)
            boule(0, 0.213, c - 0.045, 0.011, FER, DORE, nu=7, nv=4)
    # nœud, tige et pendeloque
    tour([(0, 0.475), (0.020, 0.470), (0.046, 0.455), (0.058, 0.440), (0.050, 0.432), (0.066, 0.420), (0.050, 0.408), (0.058, 0.400), (0.046, 0.385), (0.020, 0.370), (0.014, 0.330), (0.024, 0.312), (0.030, 0.290), (0.022, 0.262), (0.008, 0.244), (0.010, 0.234), (0, 0.226)][::-1], 16, FER, DORE, pli=45)
    tube([(0, 0.46, 0), (0, H - 0.010, 0)], 0.013, 8, FER, VERT, bouts=False)
    tour([(0.013, 0.60), (0.030, 0.62), (0.016, 0.64), (0.026, 0.70), (0.075, H - 0.012)], 14, FER, VERT, pli=40)


def lys(y, z, k):
    """Le lys de l'enseigne, découpé dans une plaque dorée."""
    with a(0, y, z, k=k):
        contour([(0, 1.0), (0.17, 0.72), (0.20, 0.50), (0.09, 0.22), (-0.09, 0.22), (-0.20, 0.50), (-0.17, 0.72)], (0, 0, -0.06), (1, 0, 0), Y, 0.12, FER, DORE, 0.03, dos=True)
        for s in (-1, 1):
            contour([(s * 0.08, 0.20), (s * 0.24, 0.40), (s * 0.34, 0.62), (s * 0.50, 0.68), (s * 0.62, 0.54), (s * 0.58, 0.40), (s * 0.48, 0.46), (s * 0.40, 0.36), (s * 0.28, 0.14)], (0, 0, -0.05), (1, 0, 0), Y, 0.10, FER, DORE, 0.025, dos=True)
        contour([(-0.34, 0.08), (0.34, 0.08), (0.34, 0.20), (-0.34, 0.20)], (0, 0, -0.08), (1, 0, 0), Y, 0.16, FER, DORE, 0.03, dos=True)
        contour([(-0.16, 0.08), (0.16, 0.08), (0.05, -0.20), (-0.05, -0.20)], (0, 0, -0.05), (1, 0, 0), Y, 0.10, FER, DORE, 0.025, dos=True)


def chaise():
    s, r = ASSISE, 0.195
    # assise : jonc, petite arcature dessous, plaque sous la galette
    tour([(r - 0.012, s - 0.010), (r - 0.004, s + 0.004), (r + 0.008, s + 0.002), (r + 0.012, s - 0.008), (r + 0.002, s - 0.016), (r - 0.012, s - 0.010)], 32, FER, VERT, pli=70)
    tour([(0, s - 0.008), (r - 0.006, s - 0.008), (r - 0.006, s - 0.002), (0, s - 0.002)], 24, FER, VERT)
    n = 12
    for i in range(n):
        t0, t1 = i / n * math.tau, (i + 1) / n * math.tau
        fil([(math.cos(t0 + (t1 - t0) * (0.5 - 0.5 * math.cos(q))) * r, s - 0.052 + 0.040 * math.sin(q) ** 0.8, math.sin(t0 + (t1 - t0) * (0.5 - 0.5 * math.cos(q))) * r) for q in np.linspace(0, PI, 7)], 0.0042, n=4, bouts=False)
        boule(math.cos(t0) * r, s - 0.056, math.sin(t0) * r, 0.0072, FER, DORE, nu=6, nv=4)
    # pieds de devant galbés, roulés au sol
    for x in (-1, 1):
        fil(lisse([(x * 0.128, s - 0.012, 0.142), (x * 0.150, 0.320, 0.166), (x * 0.146, 0.180, 0.164), (x * 0.152, 0.070, 0.176), (x * 0.166, 0.016, 0.200), (x * 0.171, 0.010, 0.212)], 4), 0.0105, n=7)
        boule(x * 0.171, 0.013, 0.214, 0.0125, FER, VERT, nu=8, nv=5)
    # montants de derrière : du sol au ballon du dossier, d'un seul fer
    recul = lambda y: -0.150 - max(0, y - s) * 0.20 - max(0, 0.30 - y) * 0.16
    demi = [(0.168, 0.0), (0.150, 0.16), (0.134, 0.32), (0.130, s), (0.152, s + 0.12), (0.186, s + 0.24), (0.190, s + 0.34), (0.150, s + 0.425), (0.075, s + 0.462), (0, s + 0.470)]
    fil([(x, y, recul(y)) for x, y in lisse(demi + [(-x, y) for x, y in demi[-2::-1]], 4)], 0.0112, n=7)
    plan = lambda P: [(x, y, recul(y)) for x, y in P]
    # arabesques du dossier
    for x in (-1, 1):
        m = x < 0
        fil(plan(crosse((x * 0.052, s + 0.105), (x * 0.108, s + 0.318), tours=1.15, n=30, miroir=not m)), 0.0068)
        fil(plan(crosse((x * 0.040, s + 0.268), (x * 0.045, s + 0.392), en_c=True, tours=0.95, n=24, miroir=m)), 0.0058)
        boule(x * 0.108, s + 0.318, recul(s + 0.318), 0.0110, FER, DORE, nu=7, nv=4)
        boule(x * 0.052, s + 0.105, recul(s + 0.105), 0.0100, FER, DORE, nu=7, nv=4)
        # goussets sous l'assise
        fil([(x * 0.144, y, z) for z, y in crosse((0.128, s - 0.090), (0.070, s - 0.038), tours=0.9, n=16, miroir=True)], 0.0050, n=4)
        fil([(x * 0.134, y, z) for z, y in crosse((-0.118, s - 0.090), (-0.060, s - 0.038), tours=0.9, n=16)], 0.0050, n=4)
    # deux traverses cintrées, d'un montant à l'autre : les volutes s'y appuient, la seconde passe derrière le lys
    for y, x, f, r_ in ((0.082, 0.140, 0.012, 0.0070), (0.178, 0.168, 0.020, 0.0056)):
        fil([(x * u, s + y + f * (1 - u * u), recul(s + y) - 0.004) for u in np.linspace(-1, 1, 9)], r_, bouts=False)
    lys(s + 0.150, recul(s + 0.18) + 0.004, 0.105)
    lys(s + 0.478, recul(s + 0.48), 0.072)
    # entretoise ronde et ses quatre bras
    tube([(math.cos(t) * 0.112, 0.205, 0.008 + math.sin(t) * 0.112) for t in np.linspace(0, math.tau, 29)], 0.0068, 5, FER, VERT, bouts=False)
    for x in (-1, 1):
        for p, q in (((x * 0.146, 0.205, 0.165), (x * 0.079, 0.205, 0.087)), ((x * 0.145, 0.205, recul(0.205)), (x * 0.079, 0.205, -0.071))):
            tube([p, q], 0.0068, 5, FER, VERT, bouts=False)


def coussin():
    """Galette de toile, piquée au milieu, bourrelet au bord."""
    R0, y = 0.182, ASSISE + 0.004

    def f(v, u):
        r, t = u * R0, v * math.tau
        p = 0.030 * (1 - max(0, (u - 0.80) / 0.20) ** 2.4) - 0.014 * math.exp(-(u / 0.16) ** 2) + 0.0025 * math.sin(6 * t) * u * (1 - u) * 3
        return V(math.cos(t) * r, y + max(0, p), math.sin(t) * r)

    grille(f, 28, 9, "nappe", (1, 1, 1), lambda v, u: (math.cos(v * math.tau) * u * R0 / 0.32, math.sin(v * math.tau) * u * R0 / 0.32))
    tube([(math.cos(t) * R0, y + 0.007, math.sin(t) * R0) for t in np.linspace(0, math.tau, 33)], 0.0055, 5, "nappe", (0.80, 0.16, 0.14), bouts=False)


PIECES = {"table_bistrot": table, "chaise_bistrot": chaise, "coussin_bistrot": coussin}


def modeler():
    lots = {}
    for i, (nom, f) in enumerate(PIECES.items()):
        rd.seed(300 + i)
        S.lots = {}
        f()
        assert len(S.lots) == 1, (nom, list(S.lots))
        lots[nom] = next(iter(S.lots.values()))
    S.lots = lots
    return lots
