"""Tables de devant (demandes de Hugo, 25/12/2026 : « met des tables devant style un peu italien », puis « j'imaginais des tables en metal style
italien parisien avec architecture belle ») : tables et chaises de fer forgé (bistrot.py), bouteille clissée en bougeoir, pâtes et gressins, serviettes
à carreaux, deux parasols, citronniers en pot. Sur des dalles, de part et d'autre de l'allée, qui reste libre, comme les chemins des terrasses.
Les convives lisent leurs places dans dehors.json (« tables »)."""
import meubler as Q_
from dehors import *  # noqa: F403
from bistrot import DORE, H, PIECES, R, VERT
from parure import boule

POSES.update({k: [] for k in PIECES})
TUILES.update(nappe=(0.32, 0.32))
PAILLE, SAUGE, LIN = (0.86, 0.70, 0.42), (0.42, 0.52, 0.36), (0.95, 0.91, 0.80)
TERRE, CREME = Q_.TERRE, Q_.CREME
# x, z, sièges occupés, sièges libres (direction depuis la table, 0 vers +z), parasol, couvert
TABLES = [
    (-6.70, 9.50, (1.35, 4.60), (), False, "pates"),
    (-6.80, 11.80, (), (0.55, 3.75), False, "basilic"),
    (-12.70, 9.40, (), (1.15, 3.20, 5.20), True, "citrons"),
    (3.30, 10.15, (1.70, 4.85), (), False, "pates"),
    (3.85, 12.60, (), (0.95, 4.10), False, "basilic"),
    (9.75, 9.70, (1.45, 4.55), (3.05,), True, "pates"),
]
PLACE = 0.68


def fiasque(x, z):
    """Bouteille ronde clissée de paille ; la bougie a coulé sur le goulot."""
    with a(x, H + 0.006, z, rd.uniform(0, 6)):
        for i in range(6):
            q = (i + 0.5) / 6
            r = 0.056 * math.sin(PI * (0.20 + 0.66 * q)) ** 0.7
            tour([(r - 0.004, i * 0.017), (r + 0.003, i * 0.017 + 0.008), (r - 0.004, i * 0.017 + 0.017)], 12, "toile", np.array(PAILLE) * (0.86 if i % 2 else 1.02), pli=80)
        tour([(0.040, 0.100), (0.026, 0.125), (0.0155, 0.150), (0.0145, 0.205), (0.0185, 0.208), (0.0185, 0.220), (0, 0.221)], 12, "uni", (0.12, 0.24, 0.10))
        for i in range(5):  # cire
            t = i * 1.3
            l = rd.uniform(0.03, 0.09)
            tube([(math.cos(t) * 0.014, 0.222, math.sin(t) * 0.014), (math.cos(t) * 0.020, 0.212, math.sin(t) * 0.020), (math.cos(t) * 0.0185, 0.212 - l, math.sin(t) * 0.0185)], lambda q: 0.0045 + 0.002 * q, 5, "uni", (0.96, 0.92, 0.82))
        pose("bougie_basse", 0, 0.219, 0, 0, 0.62)


def spaghettis():
    Q_.assiette(0.13)
    # un seul long fil qui tourne en nid, en boucles décentrées
    P = []
    for i in range(54):
        t, e = i * 1.21, (0.036 + 0.026 * math.sin(i * 0.83)) * (1 - i / 160)
        o, b = i * 0.37, 0.014
        P.append((math.cos(t) * e + math.cos(o) * b, 0.017 + 0.0006 * i + 0.004 * math.sin(i * 2.3), math.sin(t) * e + math.sin(o) * b))
    tube(lisse(P, 2), 0.0042, 3, "uni", (0.95, 0.80, 0.46), bouts=False)
    boule(0, 0.050, 0, 0.030, "uni", (0.72, 0.13, 0.06), (1, 0.42, 0.9), 9, 5)
    for i in range(3):
        Q_.feuille((0, 0.060, 0), (math.cos(i * 2.1), 0.35, math.sin(i * 2.1)), Y, 0.030, (0.28, 0.46, 0.14), 0.7, 3)


def couvert(genre, gens, parasol):
    fiasque(*((0.14, -0.10) if genre == "citrons" else (0.09, 0.16) if parasol else (0.02, 0.0)))  # à côté du mât
    if genre == "pates":
        for t in gens:
            with a(math.sin(t) * 0.265, H + 0.006, math.cos(t) * 0.265, t):
                spaghettis()
            for s in (-1, 1):  # couverts
                with a(math.sin(t) * 0.27, H + 0.007, math.cos(t) * 0.27, t):
                    boite(s * 0.150 - 0.005, s * 0.150 + 0.005, 0.004 * (s < 0), 0.004 + 0.004 * (s < 0), -0.085, 0.085, "fer", (1.0, 1.0, 1.0), fil=2, ch=0.001, pas=9)
                    if s < 0:  # serviette pliée
                        boite(-0.185, -0.125, 0, 0.004, -0.075, 0.080, "nappe", (1, 1, 1), fil=2, ch=0.001, pas=9)
    if genre in ("pates", "citrons"):  # gressins dans leur pot
        with a(-0.15, H + 0.006, -0.13):
            tour([(0, 0), (0.030, 0), (0.036, 0.075), (0.031, 0.075), (0, 0.030)], 12, "uni", CREME)
            for i in range(8):
                t = i * 0.785
                tube([(math.cos(t) * 0.010, 0.03, math.sin(t) * 0.010), (math.cos(t) * 0.040, rd.uniform(0.19, 0.23), math.sin(t) * 0.040)], 0.0045, 5, "uni", np.array((0.86, 0.62, 0.34)) * rd.uniform(0.85, 1.1))
    if genre == "citrons":
        with a(0.10, H + 0.006, 0.18):
            tour([(0, 0), (0.05, 0), (0.055, 0.010), (0.11, 0.050), (0.105, 0.054), (0, 0.022)], 18, "uni", CREME)
            for i in range(5):
                boule(math.cos(i * 1.57) * 0.048 * (i < 4), 0.055 + 0.035 * (i == 4), math.sin(i * 1.57) * 0.048 * (i < 4), 0.029, "uni", (0.97, 0.80, 0.16), (1.24, 1, 1), 9, 6)
    if genre == "basilic":
        with a(-0.13, H + 0.006, 0.12):
            tour([(0, 0), (0.042, 0), (0.056, 0.075), (0.062, 0.076), (0.062, 0.092), (0.052, 0.092), (0, 0.080)], 14, "uni", TERRE)
            for i in range(20):
                t, q = i * 2.4, math.sqrt((i + 0.5) / 20)
                Q_.feuille((math.cos(t) * q * 0.030, 0.085 + 0.05 * (1 - q), math.sin(t) * q * 0.030), (math.cos(t) * q, 0.9 - 0.5 * q, math.sin(t) * q), unit(V(-math.cos(t) * 0.4, 1, -math.sin(t) * 0.4)), 0.055, (0.26, 0.48, 0.13), 0.66, 3)
        with a(0.17, H + 0.006, -0.10):  # huile
            tour([(0, 0), (0.026, 0), (0.028, 0.10), (0.012, 0.135), (0.011, 0.175), (0.014, 0.178), (0, 0.186)], 10, "uni", (0.56, 0.54, 0.14))


def parasol():
    """Toile de lin à huit pans, un sur deux vert sauge, bord festonné, mât de fer."""
    n, E, y0, y1 = 8, 1.42, 2.30, 2.86
    tour([(0, 0), (0.20, 0), (0.205, 0.012), (0.19, 0.026), (0.10, 0.036), (0.045, 0.060), (0.030, 0.13), (0.022, 0.14)], 20, "fer", VERT, pli=30)  # sous les pieds de la table
    tube([(0, 0.1, 0), (0, y1 + 0.02, 0)], 0.022, 10, "fer", VERT)
    for y in (H + 0.02, 1.50, 2.02):  # bagues dorées du mât
        tour([(0.021, -0.022), (0.030, -0.014), (0.026, 0), (0.030, 0.014), (0.021, 0.022)], 10, "fer", DORE, O=(0, y, 0), pli=60)
    tour([(0.030, 0), (0.045, 0.03), (0.03, 0.07), (0, 0.10)], 9, "fer", DORE, O=(0, y1, 0))
    toit = lambda q, r: V(math.sin(q) * r * E, y1 - (y1 - y0) * r ** 0.88, math.cos(q) * r * E)
    for i in range(n):
        q0, q1 = i / n * math.tau, (i + 1) / n * math.tau
        c = np.array(LIN if i % 2 else SAUGE)
        # entre deux baleines, la toile est tendue droite, un peu creusée
        P = [toit(q0, r) * (1 - w) + toit(q1, r) * w - Y * 0.035 * math.sin(PI * w) * r for r in np.linspace(0.02, 1, 6) for w in np.linspace(0, 1, 5)]
        m = (q0 + q1) / 2
        N0 = unit(V(math.sin(m) * 0.42, 1, math.cos(m) * 0.42))
        for s in (1, -1):
            S.ajoute("toile", [p + N0 * 0.003 * s for p in P], [N0 * s] * len(P), np.zeros((len(P), 2)), c * (1 if s > 0 else 0.86), mailles(5, 4))
        W = np.linspace(0, 1, 7)
        o = V(math.sin(m), 0, math.cos(m))
        B = [toit(q0, 1) * (1 - w) + toit(q1, 1) * w - Y * (0.035 * math.sin(PI * w) + e * (0.10 + 0.075 * abs(math.sin(PI * 2 * w)))) for e in (0, 1) for w in W]
        for s in (1, -1):
            S.ajoute("toile", [p + o * 0.003 * s for p in B], [o * s] * 14, np.zeros((14, 2)), c * (1 if s > 0 else 0.86), [t for k in range(6) for t in ((k, k + 1, k + 8), (k, k + 8, k + 7))])
        tube([V(0, y1 - 0.06, 0), toit(q0, 0.55) - Y * 0.02, toit(q0, 0.99) - Y * 0.012], 0.007, 5, "fer", VERT, bouts=False)
        tube([V(0, y0 - 0.22, 0), toit(q0, 0.55) - Y * 0.025], 0.006, 5, "fer", VERT, bouts=False)
    tour([(0.026, -0.03), (0.042, -0.03), (0.042, 0.03), (0.026, 0.03)], 9, "fer", DORE, O=(0, y0 - 0.22, 0))


def citronnier(x, z, k=1.0):
    """Citronnier taillé en boule dans son grand pot de terre cuite."""
    with a(x, COUR, z, rd.uniform(0, 6), k=k):
        tour([(0, 0), (0.20, 0), (0.22, 0.03), (0.29, 0.30), (0.285, 0.34), (0.33, 0.36), (0.335, 0.44), (0.275, 0.44), (0.27, 0.39), (0, 0.38)], 20, "uni", TERRE)
        tube([(0.294 * math.cos(t), 0.27 + 0.025 * math.sin(6 * t), 0.294 * math.sin(t)) for t in np.linspace(0, math.tau, 25)], 0.014, 5, "uni", TERRE, bouts=False)
        tube(lisse([(0, 0.36, 0), (0.025, 0.65, 0.01), (-0.01, 0.95, 0), (0, 1.15, 0)], 3), lambda q: 0.032 - 0.010 * q, 7, "bois", (0.80, 0.72, 0.62), bouts=False)
        for d, e in (((0, 0.90, 0), 1.15), ((0.14, 0.93, 0.06), 0.75), ((-0.13, 0.98, -0.08), 0.75)):
            semer("buis", *d, rd.uniform(0, 6), e * k)
        for i in range(15):
            h, t = 0.75 - 1.45 * (i + 0.5) / 15, i * 2.4
            r = 0.45 * math.sqrt(1 - h * h)  # à fleur du feuillage (buis : boule de 0,44 m, son pied à 0)
            boule(math.cos(t) * r, 1.32 + h * 0.42, math.sin(t) * r, 0.034, "uni", np.array((0.98, 0.80, 0.14)) * rd.uniform(0.92, 1.03), (1, 1.32, 1), 7, 4)
    bute(x - 0.31 * k, x + 0.31 * k, COUR, COUR + 1.7 * k, z - 0.31 * k, z + 0.31 * k)


def dresser():
    """Pose les six tables ; rend leurs places pour dehors.json."""
    rd.seed(77)
    pres = lambda x, z: min(math.hypot(x - t[0], z - t[1]) for t in TABLES)
    for n in list(PLANTES):  # le pré s'écarte
        if n.startswith("pre_"):
            PLANTES[n] = [p for p in PLANTES[n] if pres(p[0], p[2]) > 1.75]
    for x0, x1, z0, z1 in ((-8.6, -4.75, 7.5, 13.5), (1.65, 5.35, 8.3, 14.3), (-14.5, -10.9, 7.5, 11.2), (7.95, 11.55, 7.9, 11.5)):
        pave(x0, x1, z0, z1, lambda x, z: 1.0 - max(0, min(1, (pres(x, z) - 1.10) / 0.55)))
    for x, z, gens, libres, ombre, genre in TABLES:
        cap = rd.uniform(0, 6)
        with a(x, COUR, z):
            pose("table_bistrot", 0, 0, 0, cap)
            couvert(genre, gens, ombre)
            if ombre:
                parasol()
            for t in (*gens, *libres):
                e = PLACE + (0 if t in gens else rd.uniform(-0.04, 0.10))
                c = t + PI + (0 if t in gens else rd.uniform(-0.25, 0.25))
                for n in ("chaise_bistrot", "coussin_bistrot"):
                    pose(n, math.sin(t) * e, 0, math.cos(t) * e, c)
                bute(x + math.sin(t) * e - 0.20, x + math.sin(t) * e + 0.20, COUR, COUR + 0.9, z + math.cos(t) * e - 0.20, z + math.cos(t) * e + 0.20, "fin")
        bute(x - 0.36, x + 0.36, COUR, COUR + H, z - 0.36, z + 0.36)
        if ombre:
            bute(x - 0.05, x + 0.05, COUR + H, COUR + 2.3, z - 0.05, z + 0.05, "fin")
    citronnier(-8.35, 8.55)
    citronnier(4.95, 8.75, 0.95)
    return [dict(x=x, z=z, h=H, place=PLACE, gens=list(gens), libres=list(libres)) for x, z, gens, libres, *_ in TABLES]
