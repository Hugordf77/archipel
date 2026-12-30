"""Parure de la taverne (demande de Hugo, 25/12/2026 : « fleurit et rajoute le max de détail ») : charpente sculptée, girouette, éclats d'enduit, mousse,
gouttière ; massifs, grimpantes, bacs et suspensions ; allée bordée, clôture, puits, charrette, pommiers en fleurs, pré.
Les plantes elles-mêmes sont dans jardin.py ; ici, leur place."""
from dehors import *  # noqa: F403
import dehors as D
import meubler as Q_

CUIVRE, BRIQUE, MOUSSE = (0.74, 0.44, 0.28), (0.86, 0.52, 0.40), (0.40, 0.54, 0.16)
z1, z0 = ZS + 1.25, ZN - 0.95  # bords du grand toit


def boule(x, y, z, r, mat="uni", c=(1, 1, 1), k=(1, 1, 1), nu=10, nv=7):
    for s in (1, -1):
        D.bulle(x, y, z, r * k[0], r * k[1], s * r * k[2], mat, c, nu, nv)


# ---------------------------------------------------------------- la charpente
def epis():
    """Épis de faîtage dorés aux cinq pignons."""
    P = [(0, 0), (0.17, 0), (0.15, 0.09), (0.07, 0.16), (0.06, 0.24), (0.13, 0.34), (0.15, 0.42), (0.10, 0.52), (0.045, 0.60), (0.035, 0.86), (0.07, 0.92), (0.035, 0.99), (0, 1.12)]
    for x, y, z, k in ((XM, hm(XM, z1), z1 - 0.05, 1.15), (XM, hm(XM, z0), z0 + 0.05, 1.1), (XE + 0.75, hc(XE, ZM), ZM, 0.95), (XO - 0.65, hc(XO, ZM), ZM, 0.95), (XA - 0.65, hw(XA, ZW), ZW, 0.85)):
        tour([(r * k, h * k) for r, h in P], 14, "uni", OR, O=(x, y + 0.16, z), pli=60)


def girouette():
    """Sur la croisée des toits : rose des vents, flèche et chope."""
    x, y, z = XM, hm(XM, ZM) + 0.12, ZM
    tour([(0.34, 0), (0.30, 0.16), (0.12, 0.26), (0.05, 0.34)], 14, "uni", CUIVRE, O=(x, y, z))
    tube([(x, y + 0.2, z), (x, y + 2.35, z)], 0.032, 8, c=(0.6, 0.55, 0.52))
    boule(x, y + 0.98, z, 0.11, c=OR)
    for i in range(4):
        d = V(math.cos(i * PI / 2), 0, math.sin(i * PI / 2))
        p = V(x, y + 1.15, z)
        tube([p, p + d * 0.62], 0.018, 6, c=(0.6, 0.55, 0.52))
        boule(*(p + d * 0.66), 0.055, c=OR, nu=8, nv=5)
    with a(x, y + 1.62, z, 0.55):
        tube([(-0.95, 0, 0), (0.95, 0, 0)], 0.022, 6, c=(0.6, 0.55, 0.52))
        contour([(0.90, 0.17), (1.32, 0), (0.90, -0.17), (0.99, 0)], (0, 0, -0.015), (1, 0, 0), Y, 0.03, "uni", OR, dos=True)
        contour([(-0.90, 0.03), (-1.22, 0.22), (-1.12, 0), (-1.22, -0.22), (-0.90, -0.03)], (0, 0, -0.015), (1, 0, 0), Y, 0.03, "uni", OR, dos=True)
        for c in (0, PI):
            with a(0, 0.40, 0, c, k=0.34):
                D.chope_relief(0.4, 0.6)


def dentelle():
    """Planches de rive découpées : une goutte sculptée sous chaque pan."""
    g = [(-0.13, 0.0), (0.13, 0.0), (0.145, -0.09), (0.10, -0.17), (0.05, -0.20), (0.06, -0.26), (0, -0.34), (-0.06, -0.26), (-0.05, -0.20), (-0.10, -0.17), (-0.145, -0.09)]
    grand, travers = (lambda q: hm(XM + q, 0)), (lambda q: hc(0, ZM + q))
    for f, L, pt, U in ((grand, DM + 1.05, lambda q, y: (XM + q, y, z1 + 0.05), (1, 0, 0)), (grand, DM + 1.05, lambda q, y: (XM + q, y, z0 - 0.05), (-1, 0, 0)),
                        (travers, DC + BT, lambda q, y: (XE + 0.90, y, ZM + q), (0, 0, -1)), (travers, DC + BT, lambda q, y: (XO - 0.80, y, ZM + q), (0, 0, 1))):
        for s in (-1, 1):
            q = 0.42
            while q < L - 0.2:
                contour(g, pt(s * q, f(s * q) - 0.40), U, Y, 0.075, c=BC, ch=0.014)
                e = (f(s * (q + 0.1)) - f(s * q)) / 0.1
                q += 0.34 / math.sqrt(1 + e * e) + 0.04


def corbeaux():
    """Corbeaux sculptés sous les grandes lisses."""
    g = [(0, 0), (0.36, 0), (0.36, -0.09), (0.27, -0.13), (0.25, -0.22), (0.16, -0.27), (0.13, -0.38), (0, -0.44)]

    def rang(U, y):
        for u in U:
            contour(g, (u + 0.09, y, 0.0), (0, 0, 1), Y, 0.18, c=BC, ch=0.02, dos=True)
    with a(0, 0, ZS + JET):
        rang([-8.6, -6.7, -4.7, 1.45, 3.4, 5.3], 8.40)
    with a(XE, 0, 0, PI / 2):
        rang([-3.4, -1.0, 3.2, 4.4, 6.0, 8.6, 10.5], 8.60)
    with a(0, 0, ZN, PI):
        rang([-4.9, -1.2, 0.2, 5.8, 9.0, 13.0], 8.55)
    with a(XA, 0, 0, -PI / 2):
        rang([-12.2, -8.9, -6.2], 8.60)


def ferrures():
    """Bandes de fer cloutées aux poteaux d'angle et au porche."""
    for x, zb, l in ((XO, ZS, 0.50), (XE, ZS, 0.50), (XE, ZN, 0.50), (XA, ZN, 0.50), (XA, ZA, 0.50), (XP - 2.45, ZS + 1.72, 0.36), (XP + 2.45, ZS + 1.72, 0.36)):
        for y in (1.95, 4.45, 7.2) if l > 0.4 else (0.75,):
            e = l / 2 + 0.012
            z = zb + (JET if zb == ZS and y > YE else 0)
            boite(x - e, x + e, y - 0.045, y + 0.045, z - e, z + e, "fer", (0.62, 0.56, 0.54), fil=0, ch=0.01, pas=9)
            for s in (-0.6, 0, 0.6):
                for ax, o in (((0, 0, 1), (x + s * e, y, z + e)), ((1, 0, 0), (x + e, y, z + s * e)), ((-1, 0, 0), (x - e, y, z + s * e))):
                    tour([(0.022, 0), (0.016, 0.014), (0, 0.018)], 6, "fer", (0.9, 0.84, 0.8), O=o, axe=ax)


def coussin(p, n, r):
    """Coussin de mousse."""
    n = unit(V(*n))
    u = unit(np.cross(n, V(0.2, 0.1, 1)))
    w = np.cross(n, u)
    c = np.array(MOUSSE) * rd.uniform(0.75, 1.2)
    P, N, C = [p + n * r * 0.34], [n], [c * 1.2]
    for k, h in ((0.55, 0.27), (1.0, -0.05)):
        for i in range(7):
            t = i / 7 * math.tau
            o = (u * math.cos(t) + w * math.sin(t)) * k * rd.uniform(0.8, 1.2)
            P.append(p + o * r + n * h * r)
            N.append(unit(n + o * 0.8))
            C.append(c * (1.05 if k < 0.9 else 0.7))
    F = [(0, i, i % 7 + 1) for i in range(1, 8)] + [t for i in range(7) for t in ((1 + i, 8 + i, 8 + (i + 1) % 7), (1 + i, 8 + (i + 1) % 7, 1 + (i + 1) % 7))]
    S.ajoute("feuille", P, N, np.zeros((15, 2)), np.clip(C, 0, 1), F)


def mousse():
    """Mousse au bas des toits et au pied des piles."""
    n = 0
    while n < 130:
        nom = rd.choice(("grand", "grand", "travers", "aile"))
        h, xa, xb, za, zb, _ = TOITS[nom]
        x, z = rd.uniform(xa + 0.2, xb - 0.2), rd.uniform(za + 0.2, zb - 0.2)
        y = h(x, z)
        if y > (11.2 if nom == "grand" else 10.6) or rd.random() < (y - 8.4) / 4 or any(f(x, z) > y + 0.05 for k, (f, a0, a1, b0, b1, _) in TOITS.items() if k != nom and a0 < x < a1 and b0 < z < b1):
            continue
        g = V(h(x - 0.1, z) - h(x + 0.1, z), 0.2, h(x, z - 0.1) - h(x, z + 0.1))
        for _ in range(rd.randint(1, 3)):
            e = V(rd.uniform(-0.22, 0.22), 0, rd.uniform(-0.22, 0.22))
            coussin(V(x, 0, z) + e + Y * (h(x + e[0], z + e[2]) + 0.07), g, rd.uniform(0.07, 0.17))
        n += 1
    for x, z in ((XO, ZS), (XE, ZS), (XE, ZN), (XA, ZN), (XA, ZA)):
        for _ in range(7):
            t = rd.uniform(0, 6)
            coussin(V(x + 0.55 * math.cos(t), COUR + 0.02, z + 0.55 * math.sin(t)), (math.cos(t) * 0.5, 1, math.sin(t) * 0.5), rd.uniform(0.08, 0.16))


def gouttiere():
    """Cuivre, le long du toit bas de l'arrière ; deux descentes."""
    y, z = 4.42, ZN - 1.52
    tube([(XA - 1.45, y, z), (XE + 0.5, y - 0.05, z)], 0.075, 8, "uni", CUIVRE)
    for x in np.arange(XA - 0.8, XE, 1.9):
        tube([(x, y - 0.09, z), (x, y + 0.02, z - 0.09), (x, y + 0.13, z + 0.02)], 0.013, 5, "uni", OR, bouts=False)
    for x in (XE - 0.75, XA + 0.75):
        tube(lisse([(x, y, z), (x, y - 0.35, z + 0.1), (x, y - 0.8, ZN - 0.14), (x, 2.4, ZN - 0.13), (x, 0.25, ZN - 0.16), (x, 0.0, ZN - 0.45)], 4), 0.058, 8, "uni", CUIVRE)
        for h in (3.2, 1.9):
            tour([(0.058, -0.03), (0.075, -0.03), (0.075, 0.03), (0.058, 0.03)], 10, "uni", OR, O=(x, h, ZN - 0.13))


def colombes():
    def oiseau(x, y, z, cap, k=1.0):
        with a(x, y, z, cap, k=k):
            c = (0.98, 0.97, 0.95)
            with a(0, 0.10, 0, rx=-0.35):
                boule(0, 0, 0, 0.10, c=c, k=(0.72, 0.72, 1.25))
                for s in (-1, 1):
                    boule(s * 0.055, 0.015, -0.04, 0.09, c=(0.86, 0.87, 0.92), k=(0.30, 0.55, 1.3), nu=8, nv=5)
            boule(0, 0.215, 0.085, 0.052, c=c, nu=8, nv=6)
            tour([(0.016, 0), (0, 0.045)], 6, "uni", (0.95, 0.62, 0.25), O=(0, 0.212, 0.13), axe=(0, -0.2, 1))
            contour([(-0.03, 0), (0.03, 0), (0.06, -0.17), (-0.06, -0.17)], (0, 0.075, -0.11), (1, 0, 0), (0, 0.25, 1), 0.012, "uni", c, 0.003, dos=True)
    for z, c in ((2.6, 1.2), (2.25, 1.9), (0.2, -1.0), (-7.0, 1.4), (-7.4, 1.7)):
        oiseau(XM + rd.uniform(-0.05, 0.05), hm(XM, z) + 0.17, z, c, 1.25)
    oiseau(3.2, hc(3.2, ZM) + 0.17, ZM, 0.3, 1.25)


# ---------------------------------------------------------------- fleurs de la maison
def grimpantes():
    r = lambda e: rd.uniform(-e, e)
    # rosiers aux angles de la façade, jusqu'aux lisses
    for x, s in ((XO, 1), (XE, -1)):
        for y in np.arange(-0.05, 4.62, 0.36):  # il serpente, s'épaissit, s'éclaircit
            z = ZS + (0.60 if y < 1.7 else 0.33)
            q = s * (0.16 + 0.26 * math.sin(y * 1.5 + x)) + r(0.18)
            semer("rosier_" + ("blanc" if math.sin(y * 2.3 + x) > 0.55 else "rose"), x + q, y + 0.1 + r(0.08), z + r(0.05), r(0.3), rd.uniform(0.55, 1.1))
            if rd.random() < 0.55:
                semer("ramure", x + q * 1.6 + r(0.2), y + 0.25, z - 0.06, r(0.4), rd.uniform(0.6, 0.95))
        for i in range(5):
            semer("rosier_rose", x + s * (0.35 + 0.42 * i), 5.02 + r(0.12) + 0.10 * math.sin(i), ZS + JET + 0.32, 0, rd.uniform(0.62, 0.85))
    # glycine sur la grande lisse, au-dessus des fenêtres
    for g, d in ((-7.55, -5.05), (1.85, 4.35)):
        for x in np.arange(g, d, 0.52):
            semer("ramure", x + r(0.1), 4.93, ZS + JET + 0.30, r(0.1), rd.uniform(0.95, 1.2))
        for x in np.arange(g, d, 0.27):
            semer("glycine", x + r(0.06), 4.86 + r(0.05), ZS + JET + 0.42 + r(0.05), r(3), rd.uniform(0.55, 0.95))
    # auvent de l'entrée : glycine des deux côtés, l'arc reste libre ; rosiers autour des poteaux
    F, bosse = 2.15, lambda x: 0.80 * math.cos(min(1, abs(x - XP) / 2.0) * PI / 2) ** 2
    for s in (-1, 1):
        for q in np.arange(1.25, 3.4, 0.42):
            x = XP + s * q
            semer("ramure", x, 3.56 + bosse(x) - 0.20, ZS + F + 0.10, r(0.1), rd.uniform(0.95, 1.2))
        for q in np.arange(1.35, 3.4, 0.19):
            x = XP + s * (q + r(0.04))
            semer("glycine", x, 3.52 + bosse(x) - 0.26 + r(0.04), ZS + F + 0.14 + r(0.05), r(3), rd.uniform(0.45, 0.70) + 0.30 * (q - 1.35) / 2)
        for z in np.arange(ZS + 0.3, ZS + F, 0.5):
            x = XP + s * 3.42
            semer("ramure", x, 4.3 - (z - ZS) * 0.42, z, s * PI / 2, 1.0)
            semer("glycine", x + s * 0.05, 4.2 - (z - ZS) * 0.42, z + r(0.1), r(3), 0.8)
        for i in range(8):
            c = i * 2.1 + s
            semer("rosier_" + ("rose" if i % 3 else "blanc"), XP + s * 2.45 + math.sin(c) * 0.20, 0.55 + i * 0.34, ZS + 1.72 + math.cos(c) * 0.20, c, rd.uniform(0.55, 0.75))
    # poutres des balcons ; les fanions se voient au milieu
    for P, Q, cap in (((XA, 3.86, ZS + 0.45), (-9.75, 3.86, ZS + 0.45), 0), ((XA - 0.05, 3.86, -5.2), (XA - 0.05, 3.86, 3.9), -PI / 2),
                      ((XE + 0.6, 3.86, ZS + 0.45), (XE + 4.95, 3.86, ZS + 0.45), 0), ((XE + 5.0, 3.86, 0.6), (XE + 5.0, 3.86, 4.0), PI / 2)):
        P, Q = V(*P), V(*Q)
        L = np.linalg.norm(Q - P)
        n = round(L / 0.5)
        o = V(math.sin(cap), 0, math.cos(cap))
        for i in range(n + 1):
            t = i / n
            if abs(t - 0.5) < 0.17 and L > 3.9:
                continue
            semer("ramure", *(P + (Q - P) * t), cap + r(0.1), rd.uniform(1.0, 1.25))
            for _ in range(2):
                semer("glycine", *(P + (Q - P) * min(1, max(0, t + r(0.4 / L))) + o * 0.12 - Y * 0.08), r(3), rd.uniform(0.6, 1.05))
    # la grande cheminée, les angles du fond
    for y in np.arange(4.4, 9.4, 0.5):
        semer("ramure", -10.05 + 0.35 * math.sin(y * 1.3), y, -2.42, 0, 1.25)
        if rd.random() < 0.6:
            semer("rosier_blanc", -9.95 + 0.4 * math.sin(y * 1.3 + 1), y + 0.2, -2.42, 0, 0.7)
    for y in np.arange(0.1, 4.2, 0.38):
        e, q = 0.60 if y < 1.7 else 0.33, 0.24 * math.sin(y * 1.6)
        semer("rosier_rouge", XE - 0.12 + q + r(0.16), y, ZN - e, PI + r(0.3), rd.uniform(0.55, 1.05))
        semer("rosier_rouge", XA - e, y, ZA + 0.10 - q + r(0.16), -PI / 2 + r(0.3), rd.uniform(0.55, 1.05))
        if rd.random() < 0.5:
            semer("ramure", XE - 0.12 + q * 1.8, y + 0.2, ZN - e + 0.05, PI + r(0.4), rd.uniform(0.6, 0.9))
            semer("ramure", XA - e + 0.05, y + 0.2, ZA + 0.10 - q * 1.8, -PI / 2 + r(0.4), rd.uniform(0.6, 0.9))


def bac(x, y, z, cap, l=1.15):
    """Jardinière accrochée à un garde-corps."""
    with a(x, y, z, cap):
        for s in (-1, 1):
            boite(-l / 2, l / 2, 0, 0.24, s * 0.13 - 0.016, s * 0.13 + 0.016, c=BC, fil=0, ch=0.01, pas=0.6)
            boite(s * l / 2 - 0.02, s * l / 2 + 0.02, 0, 0.24, -0.12, 0.12, c=BR, fil=2, ch=0.01)
            tube([(s * l * 0.32, 0.02, 0.155), (s * l * 0.32, 0.25, 0.155), (s * l * 0.32, 0.27, -0.2), (s * l * 0.32, 0.10, -0.2)], 0.011, 5, bouts=False)
        boite(-l / 2 + 0.02, l / 2 - 0.02, 0.15, 0.19, -0.115, 0.115, "terre", (0.24, 0.17, 0.11), fil=0)
        with a(0, 0.20, 0):
            garnir_bac(l)


def suspension(x, haut, z, y, t=("rose", "violet")):
    """Corbeille de fer et d'osier pendue à sa chaîne."""
    tube([(x, haut, z), (x, y + 0.45, z)], 0.010, 5, bouts=False)
    with a(x, y, z, rd.uniform(0, 6)):
        for i in range(3):
            c = i * math.tau / 3
            tube([(0.20 * math.cos(c), 0, 0.20 * math.sin(c)), (0, 0.45, 0)], 0.007, 4, bouts=False)
        tour([(0, -0.20), (0.10, -0.185), (0.18, -0.09), (0.215, 0.0), (0.225, 0.02), (0.205, 0.03), (0.19, -0.02), (0, -0.03)], 14, "bois", (1.0, 0.86, 0.62), ech=3)
        for i in range(3):
            c = i * math.tau / 3
            semer("geranium_" + t[0], 0.08 * math.cos(c), -0.02, 0.08 * math.sin(c), c, 0.95)
        for i in range(5):
            c = i * math.tau / 5
            semer("retombante_" + (t[1] if i % 2 else "blanc"), 0.13 * math.sin(c), 0.0, 0.13 * math.cos(c), c, rd.uniform(0.7, 0.95))


def fleurir():
    y = 4.10 + 0.52
    for x in (-13.6, -12.2, -10.85):
        bac(x, y, ZS + 0.40, 0)
    for z in (-3.9, -1.9, 0.1, 2.1):
        bac(XA - 0.12, y, z, -PI / 2, 1.3)
    for x in (6.9, 8.35, 9.8):
        bac(x, y, ZS + 0.40, 0)
    for z in (1.25, 2.8):
        bac(XE + 5.05, y, z, PI / 2)
    for z in (-2.2, -6.6):
        bac(XE + 5.05, 0.52, z, PI / 2, 1.5)
    for s in (-1, 1):
        suspension(XP + s * 1.45, 3.06, ZS + 1.72, 2.38, ("rose", "violet"))
    for x, h, z, t in ((-13.05, 3.85, ZS + 0.1, ("blanc", "violet")), (-10.6, 3.85, ZS + 0.1, ("corail", "rose")), (7.4, 3.85, ZS + 0.1, ("corail", "violet")), (9.35, 3.85, ZS + 0.1, ("blanc", "rose")), (XE + 4.78, 3.35, -1.95, ("rouge", "blanc")), (XE + 4.78, 3.35, -6.5, ("rose", "violet"))):
        suspension(x, h, z, 2.72, t)
    # tables des terrasses : un pot fleuri au bord, le milieu est à ceux qui trinquent
    for x, z, h in ((-12.62, 1.28, 0.76), (-12.42, -2.22, 0.76), (9.27, 2.1, 0.77), (9.0, -2.57, 0.77), (9.0, -6.97, 0.77)):
        with a(x, h, z):
            tour([(0, 0), (0.07, 0), (0.095, 0.11), (0.105, 0.13), (0.085, 0.13), (0, 0.11)], 12, "uni", TERRE)
            semer("geranium_" + rd.choice(("rose", "blanc", "corail")), 0, 0.09, 0, rd.uniform(0, 6), 0.72)


# ---------------------------------------------------------------- le jardin
def plate_bande(x0, x1, z_0, z_1, fond=(), milieu=(), dos="n"):
    """Massif bordé de pierres ; fond : plantes hautes contre le mur ; milieu : hortensias ; devant : lavande et géraniums. dos : côté du mur (n, s, e, o)."""
    n = 8
    U, W = np.linspace(0, 1, n + 1), np.linspace(0, 1, 5)
    b = lambda u, w: COUR + 0.02 + 0.15 * math.sin(u * PI) ** 0.4 * math.sin(w * PI) ** 0.5 if 0 < u < 1 and 0 < w < 1 else COUR + 0.02
    P = [(x0 + (x1 - x0) * u, b(u, w), z_0 + (z_1 - z_0) * w) for w in W for u in U]
    S.ajoute("terre", P, [(0, 1, 0)] * len(P), np.zeros((len(P), 2)), (0.30, 0.21, 0.13), mailles(4, n))
    for cote, p, q in (("s", (x0, z_1), (x1, z_1)), ("o", (x0, z_0), (x0, z_1)), ("e", (x1, z_0), (x1, z_1)), ("n", (x0, z_0), (x1, z_0))):
        if cote == dos:
            continue
        L, s = math.hypot(q[0] - p[0], q[1] - p[1]), 0.0
        while s < L - 0.1:
            e = min(rd.uniform(0.26, 0.46), L - s)
            t = (s + e / 2) / L
            with a(p[0] + (q[0] - p[0]) * t, COUR, p[1] + (q[1] - p[1]) * t, math.atan2(-(q[1] - p[1]), q[0] - p[0]) + rd.uniform(-0.10, 0.10)):
                boite(-e / 2 + 0.01, e / 2 - 0.01, -0.05, rd.uniform(0.13, 0.20), -0.11, 0.11, "pierre", PI2, fil=0, ch=0.055, pas=9)
            s += e
    lx, lz = x1 - x0, z_1 - z_0
    pt = {"n": lambda u, w: (x0 + lx * u, z_0 + lz * w), "s": lambda u, w: (x0 + lx * u, z_1 - lz * w), "o": lambda u, w: (x0 + lx * w, z_0 + lz * u), "e": lambda u, w: (x1 - lx * w, z_0 + lz * u)}[dos]
    for lot, w, y in ((fond, 0.20, 0.08), (milieu, 0.50, 0.10)):
        for u, nom, k in lot:
            x, z = pt(u, w)
            semer(nom, x, COUR + y, z, rd.uniform(0, 6), k)
    m = round((lx if dos in "ns" else lz) / 0.40)
    for i in range(m):
        x, z = pt((i + 0.5) / m, 0.82 + rd.uniform(-0.04, 0.04))
        g = i % 4 == 2
        semer("geranium_" + rd.choice(D.COULEURS) if g else "lavande", x, COUR + 0.08, z, rd.uniform(0, 6), rd.uniform(0.85, 1.1) * (1.25 if g else 1))


def massifs():
    H = lambda *c: [(u, "hortensia_" + n, k) for u, n, k in c]
    T = lambda *c: [(u, "tremiere_" + n, k) for u, n, k in c]
    plate_bande(-8.65, -4.75, ZS + 0.30, ZS + 1.42, T((0.10, "rose", 0.98), (0.19, "blanc", 0.86), (0.93, "corail", 0.9)), H((0.30, "bleu", 0.95), (0.52, "rose", 1.0), (0.75, "blanc", 0.95)))
    plate_bande(1.55, 5.35, ZS + 0.30, ZS + 1.42, T((0.90, "rose", 0.98), (0.80, "corail", 0.86), (0.05, "blanc", 0.85)), H((0.22, "rose", 0.95), (0.45, "bleu", 1.0), (0.68, "blanc", 0.95)))
    plate_bande(XA - 1.15, XA - 0.05, -4.6, 3.2, (), H((0.08, "blanc", 0.9), (0.27, "bleu", 1.05), (0.48, "rose", 1.0), (0.69, "bleu", 0.95), (0.90, "blanc", 1.0)), "e")
    plate_bande(XE + 5.05, XE + 6.15, -8.3, 3.4, (), H((0.06, "rose", 0.95), (0.2, "blanc", 1.0), (0.36, "bleu", 1.05), (0.54, "rose", 1.0), (0.72, "bleu", 0.95), (0.9, "blanc", 1.05)), "o")
    D.COULEURS = ("rouge", "blanc")
    plate_bande(-7.4, -5.4, ZN - 1.5, ZN - 0.35, T((0.1, "rose", 0.9), (0.9, "blanc", 0.9)), H((0.35, "rose", 0.9), (0.68, "bleu", 0.95)), "s")
    plate_bande(XA - 1.15, XA - 0.35, -13.2, -9.6, T((0.15, "corail", 1.0), (0.4, "rose", 0.95), (0.62, "blanc", 1.0), (0.85, "rose", 1.0)), (), "e")
    for i in range(13):
        semer("tournesol", -4.0 + (i % 7) * 0.62 + rd.uniform(-0.15, 0.15), COUR, -17.4 - (i // 7) * 0.7, PI + rd.uniform(-0.5, 0.5), rd.uniform(0.85, 1.2))


def pot_fleuri(x, z, k=1.0, nom="buis"):
    with a(x, COUR, z, k=k):
        tour([(0, 0), (0.22, 0), (0.24, 0.03), (0.31, 0.36), (0.35, 0.38), (0.35, 0.45), (0.29, 0.45), (0.28, 0.40), (0, 0.38)], 18, "uni", TERRE)
        if nom == "buis":
            tube([(0, 0.35, 0), (0.01, 0.62, 0)], 0.03, 6, "bois", BF, bouts=False)
            semer("buis", 0, 0.50, 0, rd.uniform(0, 6), 1.05 * k)
            for i in range(4):
                c = i * PI / 2 + 0.4
                semer("retombante_" + ("violet", "rose")[i % 2], 0.17 * math.sin(c), 0.40, 0.17 * math.cos(c), c, 0.55 * k)
        else:
            semer(nom, 0, 0.36, 0, rd.uniform(0, 6), 0.8 * k)
    bute(x - 0.33 * k, x + 0.33 * k, COUR, COUR + 1.0 * k, z - 0.33 * k, z + 0.33 * k)


def demi_tonneau(x, z, nom, r=0.44, h=0.46):
    with a(x, COUR, z, rd.uniform(0, 6)):
        n = 16
        for i in range(n):
            with a(cap=(i + 0.5) / n * math.tau):
                balaye([(0, 0, r * 0.88), (0, h * 0.5, r * 0.97), (0, h, r)], 2 * r * math.sin(PI / n), 0.035, c=(0.86, 0.66, 0.50), cote=(1, 0, 0), ch=0.008, pas=9)
        for y, k in ((0.10, 0.93), (h - 0.10, 1.01)):
            tour([(r * k, y - 0.03), (r * k + 0.022, y - 0.03), (r * k + 0.024, y + 0.03), (r * k, y + 0.03)], 20, "fer", (0.75, 0.75, 0.82), pli=50)
        tour([(0, h - 0.05), (r * 0.95, h - 0.08)], 16, "terre", (0.24, 0.17, 0.11))
        semer(nom, 0, h - 0.12, 0, 0, 0.98)
        for i in range(6):
            c = i * math.tau / 6
            semer("retombante_" + ("blanc", "violet", "rose")[i % 3], r * 0.70 * math.sin(c), h - 0.02, r * 0.70 * math.cos(c), c, 0.72)
    bute(x - r, x + r, COUR, COUR + h, z - r, z + r)


def allee():
    """Bordures de l'allée : pierres rondes, lavande, géraniums, hortensias."""
    for s in (-1, 1):
        z = 8.3 if s < 0 else 8.9
        while z < 33:
            e = rd.uniform(0.28, 0.46)
            with a(XP + s * 2.12 + rd.uniform(-0.04, 0.04), COUR, z + e / 2, rd.uniform(-0.15, 0.15)):
                boite(-0.12, 0.12, -0.06, rd.uniform(0.08, 0.16), -e / 2 + 0.012, e / 2 - 0.012, "pierre", PI2, fil=2, ch=0.05, pas=9)
            z += e
        z, i = 8.8 if s < 0 else 9.3, 0
        while z < 32.5:
            if not 16.6 < z < 22.4:  # la palissade respire
                nom = "lavande" if i % 5 < 3 else "geranium_" + ("rose", "blanc", "corail")[i % 3]
                semer(nom, XP + s * (2.55 + rd.uniform(-0.06, 0.06)), COUR, z, rd.uniform(0, 6), rd.uniform(0.9, 1.15) * (1 if nom == "lavande" else 1.35))
                if i % 7 == 3:
                    semer("hortensia_" + ("bleu", "rose", "blanc")[(i // 7) % 3], XP + s * 3.35, COUR, z, rd.uniform(0, 6), rd.uniform(0.85, 1.05))
            z += 0.58
            i += 1


def cloture(z=19.5):
    """Palissade basse, peinte en blanc, de part et d'autre de l'allée (l'arceau de roses a été retiré à la demande de Hugo, 25/12/2026)."""
    g = lambda h: [(-0.055, 0), (0.055, 0), (0.055, h - 0.09), (0, h), (-0.055, h - 0.09)]
    for s in (-1, 1):
        x0, x1 = XP + s * 2.5, XP + s * 14.3
        for y in (0.28, 0.66):
            balaye([(x0, COUR + y, z), (x1, COUR + y, z)], 0.06, 0.09, "blanc", (0.96, 0.96, 0.96), (0, 0, 1), 0.015, pas=1.2, libre=0.012)
        balaye([(x0, COUR - 0.05, z), (x0, COUR + 1.10, z)], 0.17, 0.17, "blanc", (0.96, 0.96, 0.96), (1, 0, 0), 0.025, pas=9)  # poteau d'entrée
        tour([(0.13, 0), (0.13, 0.05), (0, 0.19)], 4, "blanc", (1, 1, 1), O=(x0, COUR + 1.10, z), pli=20)
        for i in range(round(abs(x1 - x0) / 0.235)):
            x = x0 + s * (i + 0.5) * 0.235
            if i % 9 == 8:
                balaye([(x, COUR - 0.05, z), (x, COUR + 1.02, z)], 0.14, 0.14, "blanc", (0.96, 0.96, 0.96), (1, 0, 0), 0.02, pas=9)
                tour([(0.10, 0), (0.10, 0.04), (0, 0.15)], 4, "blanc", (1, 1, 1), O=(x, COUR + 1.02, z), pli=20)
                continue
            contour(g(0.90 + rd.uniform(-0.02, 0.03)), (x, COUR + 0.05, z + 0.032), (1, 0, 0), Y, 0.028, "blanc", (0.97, 0.97, 0.97), 0.007, dos=True)
        bute(x0, x1, COUR, COUR + 0.95, z - 0.08, z + 0.08, "fin")
        # presque nue (demande de Hugo, 25/12/2026 : « moins de fleurs près des barrières blanches ») : deux rosiers et un hortensia par côté
        for u, nom, dz in ((3.4, "rosier_blanc", 0.10), (6.9, "hortensia_" + ("bleu" if s < 0 else "blanc"), -0.62), (9.6, "rosier_rose", 0.10)):
            semer(nom, x0 + s * u, COUR + (0.55 if dz > 0 else 0), z + dz, rd.uniform(-0.2, 0.2), rd.uniform(0.9, 1.05))


def puits(x=-9.6, z=11.6):
    """Puits de pierre à petit toit bleu, seau et rosiers."""
    R = 0.95
    for j in range(4):
        for i in range(12):
            with a(x, COUR + j * 0.22, z, (i + (j % 2) * 0.5) / 12 * math.tau + rd.uniform(-0.02, 0.02)):
                boite(-0.235, 0.235, -0.016, 0.216, R - 0.24, R + rd.uniform(-0.015, 0.035), "pierre", PI1 if rd.random() < 0.7 else PI2, fil=0, ch=0.05, pas=9)
    for i in range(10):
        with a(x, COUR + 0.88, z, i / 10 * math.tau):
            boite(-0.32, 0.32, 0.004, 0.12, R - 0.30, R + 0.09, "pierre", PI2, fil=0, ch=0.045, pas=9)
    tour([(0, 0), (R - 0.2, 0)], 20, "uni", (0.10, 0.20, 0.26), O=(x, COUR + 0.45, z))
    lz = 0.95
    for s in (-1, 1):
        balaye([(x + s * 0.92, COUR + 0.7, z), (x + s * 0.92, COUR + 2.95, z)], 0.17, 0.17, c=BR, cote=(1, 0, 0), ch=0.03)
        for q in (-1, 1):
            balaye([(x + s * 0.92, COUR + 2.0, z), (x + s * 0.92, COUR + 2.62, z + q * 0.55)], 0.09, 0.10, c=BC, cote=(1, 0, 0), ch=0.02, pas=9)
            rive([(x + s * 1.38, COUR + 3.12 - t * 0.78 + 0.10 * t * t, z + q * lz * t) for t in np.linspace(0, 1, 6)], (1, 0, 0), BC, 0.09, 0.16)
    h = lambda u, w: COUR + 3.18 - 0.78 * abs(w - z) / lz + 0.10 * (abs(w - z) / lz) ** 2
    for q in (-1, 1):
        tuiles(h, z + q * 1.02, z + q * 0.02, x - 1.42, x + 1.42, "z", None, 0.27, (0.24, 0.38))
        dessous(h, x - 1.4, x + 1.4, *sorted((z, z + q * 1.0)), 1, 3, 0.03)
    faitage([(u, COUR + 3.24, z) for u in np.linspace(x - 1.45, x + 1.45, 7)], (0, 0, 1))
    tube([(x - 1.12, COUR + 1.95, z), (x + 1.12, COUR + 1.95, z)], 0.075, 10, "bois", BR, cb=BC)
    tube([(x + 1.12, COUR + 1.95, z), (x + 1.24, COUR + 1.95, z), (x + 1.24, COUR + 1.62, z), (x + 1.42, COUR + 1.62, z)], 0.022, 6)
    for i in range(7):
        tour([(0.085, -0.02), (0.098, 0), (0.085, 0.02)], 10, "toile", (0.78, 0.66, 0.44), O=(x - 0.13 + i * 0.042, COUR + 1.95, z), axe=(1, 0, 0))
    tube([(x, COUR + 1.9, z + 0.08), (x, COUR + 1.38, z + 0.08)], 0.014, 5, "toile", (0.78, 0.66, 0.44), bouts=False)
    with a(x, COUR + 1.02, z + 0.08, k=1.35):
        Q_.seau()
    with a(x - 1.55, COUR, z + 0.7, 0.4, k=1.5):
        Q_.seau()
    bute(x - R - 0.05, x + R + 0.05, COUR, COUR + 1.0, z - R - 0.05, z + R + 0.05)
    bute(x - 1.3, x + 1.3, COUR + 2.3, COUR + 3.1, z - 0.9, z + 0.9, "fin")
    for i in range(7):
        c = i * 0.9 + 1.2
        semer("rosier_rose" if i % 2 else "rosier_blanc", x + math.sin(c) * (R + 0.08), COUR + 0.42, z + math.cos(c) * (R + 0.08), c, 0.85)
    for i in range(12):
        c = i * math.tau / 12
        semer(("lavande", "geranium_rose", "geranium_blanc")[i % 3], x + math.sin(c) * (R + 0.55), COUR, z + math.cos(c) * (R + 0.55), c, 1.05)
    for i in range(4):
        semer("rosier_rose", x + 0.92, COUR + 1.1 + i * 0.42, z + 0.10, 0.2 * i, 0.55)


def roue(x, y, z, R):
    """Roue à rayons, dans le plan (y, z) ; axe le long de x."""
    n = 10
    for i in range(n):
        t0, t1 = i / n * math.tau, (i + 1) / n * math.tau
        P = [(x, y + R * math.sin(t), z + R * math.cos(t)) for t in np.linspace(t0 + 0.01, t1 - 0.01, 4)]
        balaye(P, 0.09, 0.09, c=BR, cote=(1, 0, 0), ch=0.014, pas=9)
        balaye([(x, y, z), (x, y + R * math.sin(t0), z + R * math.cos(t0))], 0.05, 0.045, c=BC, cote=(1, 0, 0), ch=0.01, pas=9)
    tour([(R + 0.042, -0.04), (R + 0.058, -0.04), (R + 0.058, 0.04), (R + 0.042, 0.04)], 30, "fer", (0.8, 0.8, 0.85), O=(x, y, z), axe=(1, 0, 0), pli=50)
    tour([(0, -0.12), (0.08, -0.12), (0.10, -0.05), (0.10, 0.05), (0.08, 0.12), (0, 0.12)], 12, "bois", BF, O=(x, y, z), axe=(1, 0, 0))


def charrette(x=6.4, z=11.4, cap=-0.65):
    """Charrette à bras débordante de fleurs."""
    with a(x, COUR, z, cap):
        for s in (-1, 1):
            roue(s * 0.72, 0.54, -0.1, 0.48)
            for i in range(3):
                boite(s * 0.56 - 0.02, s * 0.56 + 0.02, 0.62 + i * 0.15, 0.755 + i * 0.15, -0.95, 0.85, c=BC, fil=2, ch=0.012, pas=0.6)
            balaye([(s * 0.44, 0.60, -0.9), (s * 0.42, 0.58, 1.0), (s * 0.30, 0.42, 1.95)], 0.08, 0.09, c=BR, cote=(1, 0, 0), ch=0.018)
            for w in (-0.9, 0.0, 0.8):
                boite(s * 0.60 - 0.03, s * 0.60 + 0.03, 0.56, 1.12, w - 0.04, w + 0.04, c=BR, fil=1, ch=0.012)
        for i in range(3):
            for w in (-0.95, 0.85):
                boite(-0.54, 0.54, 0.62 + i * 0.15, 0.755 + i * 0.15, w - 0.02, w + 0.02, c=BC, fil=0, ch=0.012)
        boite(-0.55, 0.55, 0.58, 0.63, -0.95, 0.85, c=BF, fil=2)
        boite(-0.54, 0.54, 0.86, 0.90, -0.92, 0.82, "terre", (0.24, 0.17, 0.11), fil=2)
        tube([(-0.72, 0.54, -0.1), (0.72, 0.54, -0.1)], 0.045, 8, "bois", BF)
        balaye([(0, 0.6, 1.1), (0, 0, 1.25)], 0.08, 0.08, c=BR, cote=(1, 0, 0), ch=0.015)
        for i in range(3):
            semer("hortensia_" + ("rose", "bleu", "blanc")[i], rd.uniform(-0.12, 0.12), 0.80, -0.60 + i * 0.55, i, 0.85)
        for i in range(12):
            c = i * math.tau / 12
            semer("geranium_" + ("rouge", "corail", "rose")[i % 3] if i % 2 else "retombante_" + ("violet", "blanc", "rose")[i // 2 % 3], math.sin(c) * 0.46, 1.0, -0.05 + math.cos(c) * 0.80, c, 1.0)
    bute(x - 0.95, x + 0.95, COUR, COUR + 1.05, z - 0.95, z + 0.95)


def arbre(x, z, t, k=1.0, graine=0):
    """Pommier en fleurs : tronc tordu, charpentières, bouquets de fleurs au bout des branches."""
    rd.seed(500 + graine)
    O = V(x, COUR - 0.1, z)
    c = (0.80, 0.70, 0.62)
    P = lisse([O, O + V(0.12, 1.0, 0.05) * k, O + V(-0.10, 1.9, 0.14) * k, O + V(0.06, 2.7, 0.0) * k], 4)
    tube(P, lambda q: (0.27 - 0.09 * q + 0.10 * (1 - q) ** 6) * k, 11, "bois", c)
    for i in range(5):  # racines
        q = i * 1.26 + 0.3
        tube(lisse([O + V(0, 0.38, 0) * k, O + V(math.cos(q) * 0.35, 0.16, math.sin(q) * 0.35) * k, O + V(math.cos(q) * 0.75, 0.02, math.sin(q) * 0.75) * k], 3), lambda q: (0.12 - 0.08 * q) * k, 6, "bois", c, bouts=False)
    H, B = P[-1], []
    for i in range(8):
        q, e = i * 2.4, 0.35 + 0.65 * ((i * 0.618) % 1)
        v = V(math.cos(q) * 1.75 * e, 0.9 + 1.5 * (1 - e), math.sin(q) * 1.75 * e) * k
        R = lisse([H - Y * 0.15 * k * (i % 3), H + v * V(0.5, 0.28, 0.5), H + v + Y * 0.2 * k], 4)
        tube(R, lambda q: (0.115 - 0.08 * q) * k, 7, "bois", c, bouts=False)
        B.append(R[-1])
        for s in (-1, 1):
            m, o = R[5], unit(V(-v[2] * s, 0.5 * abs(v[0] + v[2]) + 0.4, v[0] * s))
            T = lisse([m, m + (o * 0.5 + unit(v) * 0.3) * k, m + (o * 0.95 + unit(v) * 0.55) * k], 3)
            tube(T, lambda q: (0.055 - 0.035 * q) * k, 5, "bois", c, bouts=False)
            B.append(T[-1])
    M = H + Y * 1.0 * k
    for j in range(8):  # ramure : huit masses de bouquets, du vide entre elles
        q, e = j * 2.4 + graine, (0.0 if j == 0 else 1.35 if j < 6 else 1.75)
        m = M + V(math.cos(q) * e, 0.95 if j == 0 else 0.35 * math.sin(j * 1.9) - (0.25 if j > 5 else 0), math.sin(q) * e) * k
        R = rd.uniform(0.80, 1.05) * (1.12 if j == 0 else 1)
        n = 16
        for i in range(n):
            h, w = 1 - 1.75 * (i + 0.5) / n, i * 2.39996
            d = V(math.cos(w) * math.sqrt(1 - h * h), h, math.sin(w) * math.sqrt(1 - h * h))
            semer("rameau_" + t, *(m + d * V(1, 0.72, 1) * R * k * rd.uniform(0.72, 1.12)), rd.uniform(0, 6), rd.uniform(1.1, 1.6) * k)
    for b in B:
        semer("rameau_" + t, *b, rd.uniform(0, 6), 1.2 * k)
    for _ in range(170):  # pétales tombés
        q, e = rd.uniform(0, math.tau), math.sqrt(rd.random()) * 3.1 * k
        p, s, g = V(x + math.cos(q) * e, COUR + 0.005, z + math.sin(q) * e), rd.uniform(0.03, 0.05), rd.uniform(0, 6)
        u, w = V(math.cos(g), rd.uniform(0, 0.3), math.sin(g)), V(-math.sin(g), rd.uniform(0, 0.3), math.cos(g))
        S.ajoute("feuille", [p, p + (u + w * 0.6) * s, p + u * s * 1.7, p + (u - w * 0.6) * s], [Y] * 4, np.zeros((4, 2)), (1.0, 0.86, 0.90), [(0, 1, 2), (0, 2, 3)])
    bute(x - 0.28 * k, x + 0.28 * k, COUR, 2.0 * k, z - 0.28 * k, z + 0.28 * k)


def lampadaire(x, z, s):
    """Mât de bois, lanterne d'un côté, corbeille fleurie de l'autre."""
    for y0, y1, e in ((COUR - 0.05, COUR + 0.16, 0.56), (COUR + 0.16, COUR + 0.40, 0.42)):
        boite(x - e / 2, x + e / 2, y0, y1 - 0.004, z - e / 2, z + e / 2, "pierre", PI2, fil=1, ch=0.05, pas=9)
    balaye([(x, COUR + 0.4, z), (x, 3.35, z)], 0.19, 0.19, c=BR, cote=(1, 0, 0), ch=0.03, libre=0.008)
    tour([(0.17, 0), (0.17, 0.07), (0, 0.24)], 4, "tuile", BLEU, O=(x, 3.35, z), pli=20)
    balaye([(x - 0.72, 3.05, z), (x + 0.72, 3.05, z)], 0.10, 0.12, c=BC, cote=(0, 0, 1), ch=0.02, pas=9)
    for q in (-1, 1):
        arc((x + q * 0.08, 2.55, z), (x + q * 0.55, 3.0, z), None, (0, 0, 1), 0.07, 0.08, 7, c=BC)
    pose("lanterne", x - s * 0.60, 2.99, z, 0.3, 1.3)
    suspension(x + s * 0.60, 3.0, z, 2.35, ("rose", "violet"))
    bute(x - 0.24, x + 0.24, COUR, 0.1, z - 0.24, z + 0.24)
    bute(x - 0.1, x + 0.1, 0.1, 3.4, z - 0.1, z + 0.1, "fin")
    for i in range(5):
        c = i * math.tau / 5
        semer("geranium_" + ("rose", "blanc")[i % 2], x + 0.42 * math.sin(c), COUR, z + 0.42 * math.cos(c), c, 1.15)


def objets_du_jardin():
    # carte du jour devant la porte
    for s in (-1, 1):
        Q_.ardoise(-5.6, 0.16, 7.85 + s * 0.13, 0.62, 0.84, 0.0 if s > 0 else PI, 0, -0.22)
    bute(-6.0, -5.2, COUR, 0.7, 7.55, 8.15, "fin")
    # poteau indicateur au bord du chemin
    x, z = XP - 3.4, 23.4
    balaye([(x, COUR - 0.1, z), (x + 0.04, 1.95, z)], 0.15, 0.15, c=BR, cote=(1, 0, 0), ch=0.03, libre=0.012)
    with a(x + 0.05, 1.55, z + 0.09, 0.12):
        contour([(-0.42, -0.17), (0.62, -0.17), (0.86, 0), (0.62, 0.17), (-0.42, 0.17)], (0, 0, 0), (1, 0, 0), Y, 0.05, c=BC, ch=0.014, dos=True, fil=0)
        with a(0.12, -0.01, 0.05, k=0.105):
            D.chope_relief(0.5, 0.5)
    semer("rosier_rose", x + 0.02, 0.15, z + 0.10, 0, 0.7)
    # bancs sous les pommiers, arrosoir, cageots de pommes
    for x, z, c in ((-16.2, 13.6, 2.4), (13.6, 13.0, -2.3)):
        with a(x, COUR, z, c, k=1.15):
            Q_.banc(1.7)
        bute(x - 0.75, x + 0.75, COUR, COUR + 0.5, z - 0.75, z + 0.75)
    fer_bleu = (0.42, 0.60, 0.72)
    with a(-7.75, COUR, 12.1, 0.9):
        tour([(0, 0), (0.15, 0), (0.155, 0.02), (0.15, 0.26), (0.12, 0.30), (0.10, 0.30), (0.10, 0.27), (0, 0.25)], 16, "uni", fer_bleu)
        tube([(0.13, 0.06, 0), (0.30, 0.22, 0), (0.40, 0.36, 0)], lambda q: 0.032 - 0.012 * q, 8, "uni", fer_bleu)
        tour([(0.018, 0), (0.05, 0.05), (0, 0.055)], 10, "uni", OR, O=(0.40, 0.36, 0), axe=(0.8, 0.9, 0))
        tube(lisse([(-0.14, 0.05, 0), (-0.27, 0.16, 0), (-0.22, 0.33, 0), (-0.05, 0.40, 0), (0.08, 0.31, 0)], 3), 0.012, 6, "uni", fer_bleu, bouts=False)
    for x, y, z, c, t in ((-11.5, COUR + 0.57, 5.2, -0.1, (0.86, 0.16, 0.12)), (9.95, COUR + 0.61, 5.3, 0.15, (0.55, 0.72, 0.20))):  # sur les caisses
        with a(x, y, z, c):
            Q_.caisse(0.66, 0.48, 0.30, couvercle=False)
            for i in range(20):
                boule((i % 5 - 2) * 0.118 + (i // 5 % 2) * 0.03, 0.27 + rd.uniform(-0.01, 0.05), (i // 5 - 1.5) * 0.105, 0.058, c=np.array(t) * rd.uniform(0.85, 1.1), nu=7, nv=4)
        bute(x - 0.35, x + 0.35, y, y + 0.32, z - 0.3, z + 0.3)
    # pots : à l'entrée des deux chemins de terrasse, et contre le porche
    for s in (-1, 1):
        pot_fleuri(XP + s * 2.62, 7.86, 1.0)
        pot_fleuri(XP + s * 2.62, 4.86, 0.75, "hortensia_" + ("bleu" if s < 0 else "rose"))
    for x, z, n in ((-14.75, 5.15, "hortensia_rose"), (11.75, 5.2, "hortensia_bleu"), (7.55, -14.7, "hortensia_blanc"), (-16.6, -5.3, "hortensia_bleu")):
        demi_tonneau(x, z, n)
    # guirlandes de fanions, des mâts à la maison
    fanions((XP - 3.55, 3.2, 13.0), (-8.9, 4.75, ZS + 1.05), 21, 0.30)
    fanions((XP + 3.55, 3.2, 13.0), (5.6, 4.75, ZS + 1.05), 21, 0.30)


def pre():
    """Le pré autour : chaque espèce par grandes taches, comme dans la nature."""
    E = ("coquelicot", "marguerite", "bleuet", "bouton", "cosmos", "lupin")
    onde = lambda i, x, z: math.sin(x * 0.31 + i * 2.1 + 1.3 * math.sin(z * 0.19 + i)) * math.cos(z * 0.27 - i * 1.7 + math.sin(x * 0.23))
    n = 0
    while n < 560:
        x, z = rd.uniform(-27, 24), rd.uniform(-26, 41)
        d = max(XA - 1.4 - x, x - XE - 6.4, ZN - 1.9 - z, z - ZS - 2.4)
        if d < 0.2 or (z > ZS and abs(x - XP) < 3.0 + (0.8 if z > 20 else 0)) or math.hypot(x + 9.6, z - 11.6) < 1.9 or math.hypot(x - 6.4, z - 11.4) < 1.5 or abs(z - 19.5) < 2.6 or (0.5 < x < 4 and 6 < z < 8.4):
            continue
        q = [onde(i, x, z) for i in range(6)]
        i = int(np.argmax(q))
        if q[i] < rd.uniform(0.25, 0.85) or rd.random() < 0.06 * max(0, z - 30):
            continue
        i = rd.randrange(6) if rd.random() < 0.13 else i
        semer("pre_" + E[i], x, COUR - 0.02, z, rd.uniform(0, 6), rd.uniform(0.8, 1.25))
        n += 1


def parer():
    rd.seed(11)
    epis()
    girouette()
    dentelle()
    corbeaux()
    ferrures()
    mousse()
    gouttiere()
    colombes()
    grimpantes()
    D.COULEURS = ("rose", "blanc", "corail")
    fleurir()
    D.COULEURS = ("rose", "blanc")
    massifs()
    allee()
    cloture()
    puits()
    charrette()
    for s in (-1, 1):
        lampadaire(XP + s * 3.6, 13.0, s)
    objets_du_jardin()
    pre()
    for i, (x, z, t, k) in enumerate(((15.6, 10.6, "rose", 1.15), (-18.6, 11.4, "blanc", 1.2), (-20.5, -8.5, "rose", 1.25), (14.6, -14.5, "blanc", 1.1))):
        arbre(x, z, t, k, i)
