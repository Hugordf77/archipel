"""Architecture de la taverne d'après docs/taverne/reference.webp (demande de Hugo, 25/12/2026 : « je veux que tu refasses entièrement la pièce selon la
photo »). Repère du jeu : l'œil de l'image est en (0, 1,25, 0), tourné de 35° vers la gauche de −z ; x vers la droite, z vers l'œil, sol à 0.
Les cotes viennent de la perspective de l'image (focale 950 points pour 1672 de large, horizon à la ligne 632)."""
from maillage import *  # noqa: F403

X0, XR, X1 = -8.8, -14.0, 5.5  # mur de la cheminée, mur du renfoncement de l'escalier, mur est
Z0, ZR, Z1 = -13.2, -6.0, 3.5  # mur du comptoir, bord du renfoncement, mur de l'entrée
EGOUT, FAITE, ZC = 8.6, 12.0, -4.85
GAL, ZG = 4.5, -10.0  # galerie : plancher, rive
LOFT, XL = 4.95, -7.35  # passerelle au-dessus de la cheminée
LB = -5.35  # bout de la passerelle
FERMES = (-8.6, -4.2, 0.6, 5.2)
toit = lambda z: FAITE - (FAITE - EGOUT) / (Z1 - ZC) * abs(z - ZC)

BOIS, FONCE, CLAIR, ROUX = (0.70, 0.66, 0.64), (0.50, 0.46, 0.46), (0.95, 0.90, 0.84), (0.80, 0.68, 0.62)
PIERRE, PALE, BRIQUE, DALLE = (0.80, 0.67, 0.74), (0.98, 0.84, 0.82), (0.36, 0.20, 0.17), (0.74, 0.58, 0.56)
Y = V(0, 1, 0)

BOITES = []  # collisions : x0, x1, y0, y1, z0, z1, genre
def bute(x0, x1, y0, y1, z0, z1, genre="plein"):
    BOITES.append([round(float(v), 3) for v in (min(x0, x1), max(x0, x1), y0, y1, min(z0, z1), max(z0, z1))] + [genre])


class Mur:
    """Face intérieure d'un mur : O en bas à gauche, U le long, N vers la salle. haut(u) : hauteur, ou nombre."""

    def __init__(s, O, U, N, L, H):
        s.O, s.U, s.N, s.L, s.H, s.f = V(*O), V(*U), V(*N), L, H, []

    def p(s, u, y, n=0.0):
        return s.O + s.U * u + Y * y + s.N * n

    def fenetre(s, x, y0, l, h, vitre=True):
        """x : place le long du mur, en coordonnée de la salle."""
        u = float(np.dot(V(x, 0, x) - s.O, np.abs(s.U)) * np.sum(s.U))
        s.f.append(dict(u=u, y0=y0, l=l, h=h))
        w, ys = l / 2, y0 + h - 0.866 * l
        demi = lambda y: 0 if y < y0 or y > y0 + h else w if y <= ys else max(0.0, math.sqrt(max(0.0, l * l - (y - ys) ** 2)) - w)
        s.f[-1]["demi"] = demi
        k = 0
        y = y0
        while y < ys - 0.05:  # chaînes d'angle
            e = min(0.31, ys - y)
            g = 0.30 if k % 2 else 0.20
            for c in (-1, 1):
                balaye([s.p(u + c * (w + g / 2), y + e / 2, -0.52), s.p(u + c * (w + g / 2), y + e / 2, 0.055)], g, e - 0.012, "pierre", PALE, s.U, 0.022, pas=9, bouts=True)
            y, k = y + e, k + 1
        n = max(3, round(l * 3.2))
        for c in (-1, 1):  # arc brisé : chaque côté tourne autour de la naissance opposée
            for i in range(n):
                t = (i + 0.5) / n * math.pi / 3
                d = s.U * (c * math.cos(t)) + Y * math.sin(t)
                m = s.p(u - c * w, ys) + d * (l + 0.12)
                balaye([m - s.N * 0.52, m + s.N * 0.06], 0.24, l * math.pi / 3 / n * 1.16, "pierre", PALE, d, 0.022, pas=9)
        balaye([s.p(u - w - 0.24, y0 - 0.06, -0.16), s.p(u + w + 0.24, y0 - 0.06, -0.16)], 0.86, 0.13, "pierre", PALE, s.N, 0.03, pas=9)
        # remplage : meneau, deux lancettes, plombs
        F, pr = (0.40, 0.34, 0.38), -0.30
        balaye([s.p(u, y0, pr), s.p(u, ys + 0.05, pr)], 0.075, 0.09, "pierre", PIERRE, s.U, 0.018, pas=3)
        for c in (-1, 1):
            L = [s.p(u + c * (w / 2 + math.copysign(1, q) * (w * math.cos(abs(q) * math.pi / 3) - w / 2)), ys - w * 0.35 + w * math.sin(abs(q) * math.pi / 3), pr) for q in (-1e-6, -0.33, -0.66, -0.98, 0.98, 0.66, 0.33, 1e-6)]
            balaye(L, 0.06, 0.055, "pierre", PIERRE, s.N, 0.014)
            balaye([s.p(u + c * w / 2, y0, pr), s.p(u + c * w / 2, ys + 0.1, pr)], 0.016, 0.022, "fer", F, s.U, 0.004, pas=9, bouts=False)
        y = y0 + 0.34
        while y < y0 + h - 0.3:
            d = demi(y)
            balaye([s.p(u - d, y, pr), s.p(u + d, y, pr)], 0.022, 0.016, "fer", F, s.N, 0.004, pas=9, bouts=False)
            y += 0.34
        if vitre:
            FENETRES.append(dict(c=[round(float(v), 3) for v in s.p(u, y0 + h * 0.48, pr)], n=[float(v) for v in s.N], t=[float(v) for v in s.U], l=l, h=h))

    def trous(s, marge):
        return [lambda y, f=f: (f["u"] - f["demi"](y) - marge, f["u"] + f["demi"](y) + marge) if f["demi"](y) > 0 else None for f in s.f]

    def monte(s, y0=0.0, y1=None, c=PIERRE, rang=0.45, plus=()):
        H = y1 or (s.H if not callable(s.H) else None)
        base = [lambda h, t=t: t(h + y0) for t in s.trous(0.10)] + list(plus)
        parement(s.p(0, y0), s.p(s.L, y0), s.p(s.L, H), s.p(0, H), s.N, "pierre", c, rang, trous=base)

    def voile(s, y0, y1, plus=()):
        """Ce qui porte l'ombre du mur, derrière les pierres : jamais dessiné."""
        n = math.ceil((y1 - y0) / 0.16)
        T = s.trous(0.02) + list(plus)
        for i in range(n):
            a_, b_ = y0 + (y1 - y0) * i / n, y0 + (y1 - y0) * (i + 1) / n
            x = 0.0
            for q in sorted(t for t in (f((a_ + b_) / 2) for f in T) if t) + [(s.L, s.L)]:
                if q[0] > x:
                    plat([s.p(x, a_, -0.12), s.p(q[0], a_, -0.12), s.p(q[0], b_, -0.12), s.p(x, b_, -0.12)], s.N, "ombre", (1, 1, 1))
                x = max(x, q[1])


def vide_porte(y, m=0.16):
    """Vide de la porte et de son imposte à la hauteur y ; l'encadrement est dans dehors.py."""
    if y > 2.66 + 0.86 + m:
        return None
    w = 0.86 + m if y < 2.66 else math.sqrt(max(0.0, (0.86 + m) ** 2 - (y - 2.66) ** 2))
    return (-1.6 - w, -1.6 + w) if w > 0.05 else None


FENETRES = []


def arc(p, q, fleche, cote, w, h, n=9, **k):
    """Lien courbe de p à q : quart d'ellipse qui part à la verticale de p et finit à plat en q (fleche None), ou arc surbaissé."""
    p, q = np.array(p, float), np.array(q, float)
    P = []
    for i in range(n):
        t = i / (n - 1)
        if fleche is None:
            a_ = t * math.pi / 2
            d = q - p
            P.append(p + V(d[0], 0, d[2]) * (1 - math.cos(a_)) + V(0, d[1], 0) * math.sin(a_))
        else:
            P.append(p + (q - p) * t + Y * fleche * (1 - (2 * t - 1) ** 2) ** 0.75)
    balaye(P, w, h, "bois", k.pop("c", BOIS), cote, 0.022, **k)


def poteau(x, z, y0, y1, chapiteau=2.87, s=0.42, base=True, genre="fin"):
    if base:
        for h0, h1, l in ((0, 0.24, 0.66), (0.24, 0.42, 0.55)):
            balaye([(x, y0 + h0, z), (x, y0 + h1, z)], l, l, "pierre", PALE, (1, 0, 0), 0.035, pas=9)
    b = y0 + (0.42 if base else 0)
    balaye([(x, b, z), (x, chapiteau, z)], s, s, c=CLAIR, cote=(1, 0, 0), ch=0.03, pas=0.6)
    for h0, h1, l in ((0, 0.09, s + 0.10), (0.09, 0.22, s + 0.24)):
        balaye([(x, chapiteau + h0, z), (x, chapiteau + h1, z)], l, l, c=CLAIR, cote=(1, 0, 0), ch=0.022, pas=9)
    if y1 > chapiteau + 0.24:
        balaye([(x, chapiteau + 0.22, z), (x, y1, z)], s * 0.86, s * 0.86, c=BOIS, cote=(1, 0, 0), ch=0.026, pas=0.6)
    bute(x - s / 2 - 0.05, x + s / 2 + 0.05, 0 if y0 < 0.1 else y0, y1, z - s / 2 - 0.05, z + s / 2 + 0.05, genre)


def garde(p, q, premier=True, dernier=True, h=0.98, pas=1.55, collision=True):
    """Garde-corps : poteaux carrés à chapeau, deux lisses épaisses, petits montants."""
    p, q = V(*p), V(*q)
    L = np.linalg.norm((q - p)[[0, 2]])
    n = max(1, round(L / pas))
    d = unit((q - p) * V(1, 0, 1))
    c = V(-d[2], 0, d[0])
    for i in range(n + 1):
        if (i == 0 and not premier) or (i == n and not dernier):
            continue
        m = p + (q - p) * i / n
        balaye([m, m + Y * (h + 0.08)], 0.15, 0.15, c=BOIS, cote=d, ch=0.014, pas=0.6)
        balaye([m + Y * (h + 0.08), m + Y * (h + 0.16)], 0.21, 0.21, c=CLAIR, cote=d, ch=0.022, pas=9)
    for i in range(n):
        for f in (0.5,):
            m = p + (q - p) * (i + f) / n
            balaye([m, m + Y * (h - 0.05)], 0.07, 0.07, c=BOIS, cote=d, ch=0.01, pas=9, bouts=False)
    balaye([p + Y * h, q + Y * h], 0.15, 0.11, c=CLAIR, cote=c, ch=0.02, pas=1.0)
    balaye([p + Y * h * 0.5, q + Y * h * 0.5], 0.08, 0.10, c=BOIS, cote=c, ch=0.014, pas=1.0)
    if collision and abs(p[1] - q[1]) < 0.01:
        e = 0.07
        bute(min(p[0], q[0]) - e, max(p[0], q[0]) + e, p[1], p[1] + h, min(p[2], q[2]) - e, max(p[2], q[2]) + e, "fin")


def planches(x0, x1, z0, z1, y, N, c=BOIS, large=0.26, ep=0.02, sens="x"):
    """Plancher ou plafond : lames jointives, longueurs croisées."""
    A0, A1, B0, B1 = (x0, x1, z0, z1) if sens == "x" else (z0, z1, x0, x1)
    n = max(1, round((B1 - B0) / large))
    for i in range(n):
        b0, b1 = B0 + (B1 - B0) * i / n + 0.004, B0 + (B1 - B0) * (i + 1) / n - 0.004
        t = A0 - rd.uniform(0, 2.0) if A1 - A0 > 3 else A0
        while t < A1 - 1e-6:
            f = t + (rd.uniform(2.2, 4.2) if A1 - A0 > 3 else 99)
            g, h = max(t, A0) + 0.003, min(f, A1) - 0.003
            if h - g > 0.05:
                Q = [(b0, g), (b0, h), (b1, h), (b1, g)]
                carreau([((v, y, u) if sens == "x" else (u, y, v)) for u, v in Q], N, "bois", c, ep, 0.008, tourne=True, bombe=0.05)
            t = f


def sols():
    plat([(X0 - 0.4, -0.03, ZR), (X1 + 0.4, -0.03, ZR), (X1 + 0.4, -0.03, Z1 + 0.4), (X0 - 0.4, -0.03, Z1 + 0.4)], Y, "dalle", (0.26, 0.20, 0.20))
    plat([(XR - 0.4, -0.031, Z0 - 0.4), (X1 + 0.4, -0.031, Z0 - 0.4), (X1 + 0.4, -0.031, ZR + 0.4), (XR - 0.4, -0.031, ZR + 0.4)], Y, "dalle", (0.26, 0.20, 0.20))
    z = Z0
    while z < Z1 - 0.05:
        h = rd.uniform(0.42, 0.62)
        z2 = z + h if Z1 - z - h > 0.4 else Z1
        a_, x = (XR if z2 < ZR + 0.2 else X0), 0
        x = a_ - rd.uniform(0, 0.6)
        while x < X1:
            w = rd.uniform(0.40, 0.86)
            g, d = max(x, a_), min(x + w, X1)
            if d - g > 0.12:
                j = lambda: rd.uniform(0.006, 0.020)
                carreau([(g + j(), -0.03, z2 - j()), (d - j(), -0.03, z2 - j()), (d - j(), -0.03, z + j()), (g + j(), -0.03, z + j())], Y, "dalle", DALLE, rd.uniform(0.024, 0.036), 0.018, bombe=0.10)
            x += w
        z = z2


def murs():
    nord = Mur((XR, 0, Z0), (1, 0, 0), (0, 0, 1), X1 - XR, EGOUT)
    for x, y, l, h in ((-12.75, 5.5, 1.05, 2.4), (-10.75, 5.45, 0.95, 2.0), (-6.4, 5.9, 1.05, 2.1), (-2.2, 6.0, 1.3, 2.42), (2.6, 6.0, 1.3, 2.42), (-7.35, 1.05, 0.95, 1.85)):
        nord.fenetre(x, y, l, h)
    nord.monte()
    nord.voile(-0.2, EGOUT + 0.1)
    ouestR = Mur((XR, 0, ZR), (0, 0, -1), (1, 0, 0), ZR - Z0, EGOUT)
    ouestR.fenetre(-10.1, 5.5, 1.35, 2.7)
    ouestR.fenetre(-7.6, 5.5, 1.2, 2.5)
    ouestR.monte()
    ouestR.voile(-0.2, EGOUT + 0.1)
    sudR = Mur((X0, 0, ZR), (-1, 0, 0), (0, 0, -1), X0 - XR, 10.9)
    sudR.monte()
    sudR.voile(-0.2, 11.0)
    # tranche du mur de la cheminée, au bord du renfoncement : gros blocs
    y = 0.0
    while y < 10.6:
        h = rd.uniform(0.34, 0.46)
        boite(X0 - 0.42, X0 + 0.06, y + 0.006, y + h - 0.006, ZR - 0.05, ZR + rd.choice((0.30, 0.48)), "pierre", PALE, ch=0.03, pas=9)
        y += h
    ouest = Mur((X0, 0, Z1), (0, 0, -1), (1, 0, 0), Z1 - ZR, EGOUT)
    ouest.monte()
    ouest.voile(-0.2, EGOUT + 0.1)
    est = Mur((X1, 0, Z0), (0, 0, 1), (-1, 0, 0), Z1 - Z0, EGOUT)
    est.fenetre(-6.5, 5.2, 1.3, 2.7)
    est.fenetre(-1.0, 2.0, 1.2, 2.6)
    est.monte()
    est.voile(-0.2, EGOUT + 0.1)
    sud = Mur((X1, 0, Z1), (-1, 0, 0), (0, 0, -1), X1 - X0, EGOUT)
    for x in (-5.6, 2.6):
        sud.fenetre(x, 1.5, 1.2, 2.5)
        sud.fenetre(x, 5.4, 1.2, 2.4)
    # porte de la rue : le vide de l'encadrement (dehors.py)
    porte = lambda y: (X1 - q[1], X1 - q[0]) if (q := vide_porte(y)) else None
    sud.monte(plus=[porte])
    sud.voile(-0.2, EGOUT + 0.1)
    # pignons : rangs de pierre jusqu'au toit
    for x, N, z0, z1 in ((X0, 1, ZR, Z1), (X1, -1, Z0, Z1), (XR, 1, Z0, ZR)):
        y = EGOUT
        while y < FAITE - 0.1:
            h = min(0.36, FAITE - y)
            d = (FAITE - y) / (FAITE - EGOUT) * (Z1 - ZC)
            a_, b_ = max(z0, ZC - d), min(z1, ZC + d)
            if b_ - a_ > 0.3:
                q = [(x, y, b_), (x, y, a_), (x, y + h, a_), (x, y + h, b_)] if N > 0 else [(x, y, a_), (x, y, b_), (x, y + h, b_), (x, y + h, a_)]
                parement(*q, (N, 0, 0), "pierre", PIERRE, 0.36)
                plat([(p[0] - N * 0.12, p[1], p[2]) for p in q], (N, 0, 0), "ombre", (1, 1, 1))
            y += h
    # collisions des murs
    e = 0.5
    bute(XR - e, X1 + e, 0, 12, Z0 - e, Z0)
    bute(XR - e, XR, 0, 12, Z0, ZR + e)
    bute(XR - e, X0, 0, 12, ZR, ZR + e)
    bute(X0 - e, X0, 0, 12, ZR, Z1 + e)
    bute(X1, X1 + e, 0, 12, Z0, Z1 + e)
    for x0, x1, y0 in ((X0 - e, -2.46, 0), (-0.74, X1 + e, 0), (-2.46, -0.74, 2.42)):
        bute(x0, x1, y0, 12, Z1, Z1 + 0.47)


def charpente():
    # voliges
    for s in (-1, 1):
        zb = Z0 if s < 0 else Z1
        L = math.hypot(zb - ZC, FAITE - EGOUT)
        n = round(L / 0.30)
        N = unit(V(0, -(abs(zb - ZC)), -s * (FAITE - EGOUT)))
        for i in range(n):
            z0, z1 = ZC + (zb - ZC) * i / n, ZC + (zb - ZC) * (i + 1) / n
            xa = XR if min(z0, z1) < ZR - 0.15 else X0
            x = xa - rd.uniform(0, 2)
            while x < X1:
                f = x + rd.uniform(2.4, 4.4)
                g, h = max(x, xa) + 0.004, min(f, X1) - 0.004
                e = 0.004 * s
                if h - g > 0.05:
                    carreau([(g, toit(z0 + e), z0 + e), (g, toit(z1 - e), z1 - e), (h, toit(z1 - e), z1 - e), (h, toit(z0 + e), z0 + e)], N, "bois", FONCE, 0.022, 0.012, tourne=True, bombe=0.05)
                x = f
        plat([(XR - 0.6, toit(zb) + 0.05, zb + s * 0.1), (X1 + 0.6, toit(zb) + 0.05, zb + s * 0.1), (X1 + 0.6, FAITE + 0.1, ZC), (XR - 0.6, FAITE + 0.1, ZC)], N, "ombre", (1, 1, 1))
        plat([(XR - 0.3, toit(zb) + 0.02, zb), (X1 + 0.3, toit(zb) + 0.02, zb), (X1 + 0.3, FAITE + 0.03, ZC), (XR - 0.3, FAITE + 0.03, ZC)], N, "bois", (0.12, 0.10, 0.11))
        # pannes et chevrons
        for t in (0.34, 0.68):
            z = ZC + (zb - ZC) * t
            balaye([(XR if s < 0 and t > 0.5 else X0, toit(z) - 0.17, z), (X1, toit(z) - 0.17, z)], 0.24, 0.28, c=BOIS, ch=0.02, pas=1.4)
        for i in range(14):
            x = XR + 0.7 + i * 1.42
            if min(abs(x - f) for f in FERMES) < 0.4:
                continue
            z1 = ZC if x > X0 else ZR
            if x < X0 and s > 0:
                continue
            balaye([(x, toit(z1) - 0.07, z1), (x, toit(zb) - 0.07, zb)], 0.13, 0.13, c=BOIS, cote=(1, 0, 0), ch=0.014, pas=1.2)
    balaye([(X0, FAITE - 0.2, ZC), (X1, FAITE - 0.2, ZC)], 0.26, 0.36, c=BOIS, ch=0.02, pas=1.4)
    for x in FERMES:
        balaye([(x, 8.32, Z0), (x, 8.32, Z1)], 0.36, 0.44, c=BOIS, cote=(1, 0, 0), ch=0.03, pas=0.9)
        balaye([(x, 8.5, ZC), (x, FAITE - 0.3, ZC)], 0.30, 0.30, c=BOIS, cote=(1, 0, 0), ch=0.025, pas=0.8)
        for s, zb in ((-1, Z0), (1, Z1)):
            balaye([(x, 8.5, zb - s * 0.2), (x, FAITE - 0.42, ZC + s * 0.1)], 0.28, 0.32, c=BOIS, cote=(1, 0, 0), ch=0.024, pas=0.9)
            arc((x, 9.0, ZC + s * 0.12), (x, 9.95, ZC + s * 2.6), None, (1, 0, 0), 0.18, 0.22)
            arc((x, 5.9, zb - s * 0.36), (x, 8.16, zb - s * 2.7), None, (1, 0, 0), 0.24, 0.28, 11, c=ROUX)
            y0 = GAL if s < 0 else 0
            balaye([(x, y0, zb - s * 0.18), (x, 8.12, zb - s * 0.18)], 0.44, 0.36, c=BOIS, cote=(1, 0, 0), ch=0.03, pas=0.7)
            if s > 0:
                bute(x - 0.24, x + 0.24, 0, 8, zb - 0.36, zb)


def galerie():
    P = dict(c=BOIS)
    # planchers et dessous
    for x0, x1, z0, z1 in ((-8.3, X1 + 0.15, Z0 - 0.15, ZG + 0.1), (XR - 0.15, -8.3, Z0 - 0.15, -12.1), (XR - 0.15, -13.0, -12.1, ZR + 0.15)):
        planches(x0, x1, z0, z1, GAL - 0.03, Y, ROUX, 0.24, 0.03)
        planches(x0, x1, z0, z1, GAL - 0.14, -Y, FONCE, 0.26, 0.02)
        bute(x0, x1, GAL - 0.3, GAL, z0, z1, "sol")
    x = -7.7
    while x < X1:
        balaye([(x, GAL - 0.25, Z0), (x, GAL - 0.25, ZG)], 0.15, 0.18, c=FONCE, cote=(1, 0, 0), ch=0.014, pas=1.1)
        x += 0.88
    for x in np.arange(XR + 0.6, -8.4, 0.9):
        balaye([(x, GAL - 0.23, Z0), (x, GAL - 0.23, -12.1)], 0.13, 0.15, c=FONCE, cote=(1, 0, 0), ch=0.014, pas=1.1)
    # poutres de rive, moulurées en deux pièces
    for p, q, c in (((-8.42, ZG), (X1, ZG), (0, 0, 1)), ((-8.3, -12.1), (-8.3, ZG), (1, 0, 0)), ((-13.0, -12.1), (-8.3, -12.1), (0, 0, 1)), ((-13.0, -12.1), (-13.0, ZR), (1, 0, 0))):
        balaye([(p[0], GAL - 0.24, p[1]), (q[0], GAL - 0.24, q[1])], 0.30, 0.50, c=ROUX, cote=c, ch=0.03, pas=0.8)
        balaye([(p[0], GAL + 0.02, p[1]), (q[0], GAL + 0.02, q[1])], 0.40, 0.10, c=CLAIR, cote=c, ch=0.02, pas=0.8)
    G = GAL + 0.06
    garde((-8.3, G, ZG), (X1 - 0.1, G, ZG))
    garde((-8.3, G, -12.1), (-8.3, G, ZG), dernier=False)
    garde((-12.9, G, -12.1), (-8.3, G, -12.1), dernier=False)
    garde((-13.0, G, -10.25), (-13.0, G, ZR + 0.1))
    # poteaux du comptoir : leur base est posée dessus
    for x, y0 in ((-5.2, 1.08), (-0.84, 1.08), (3.4, 0.0)):
        poteau(x, ZG - 0.28, y0, GAL - 0.45)
    z = ZG - 0.28
    for a_, b_, f in ((-5.2, -0.84, 0.52), (-0.84, 3.4, 0.52)):
        arc((a_ + 0.18, 2.95, z), (b_ - 0.18, 3.12, z), f, (0, 0, 1), 0.30, 0.26, 17, c=CLAIR, pas=9)
        balaye([(a_, 3.98, z), (b_, 3.98, z)], 0.24, 0.26, c=BOIS, ch=0.02, pas=0.9)
    for x, s in ((-5.2, -1), (3.4, 1)):
        arc((x + s * 0.18, 3.05, z), (x + s * 1.35, 3.98, z), None, (0, 0, 1), 0.24, 0.24, 9, c=CLAIR)
    for x in (-5.2, -0.84, 3.4):  # liens vers le mur
        arc((x, 3.1, z - 0.2), (x, 4.08, z - 1.35), None, (1, 0, 0), 0.20, 0.22, 9)
        balaye([(x, 0, Z0 + 0.12), (x, GAL - 0.3, Z0 + 0.12)], 0.30, 0.24, c=BOIS, cote=(1, 0, 0), ch=0.022, pas=0.7)


def escalier():
    """Volée tournée de 12° vers le fond : depuis la salle on voit ses contremarches entre deux rampes."""
    n, L, w, cap = 24, 4.62, 0.84, math.radians(-12)
    P = V(-8.42, 0, -10.42)
    g, m = L / n, GAL / n
    d = V(-math.cos(cap), 0, math.sin(cap))
    e = V(d[2], 0, -d[0])  # vers la salle
    en = lambda u, y, v: P + d * u + Y * y + e * v
    for i in range(n):
        u, y = g * i, m * (i + 1)
        # la dernière marche arrive au ras du palier
        balaye([en(u + g / 2 - 0.02, y - 0.035, -w), en(u + g / 2 - 0.02, y - 0.035, w)], g + 0.07, 0.07, c=CLAIR, cote=d, ch=0.02, pas=0.6)
        for v in (-0.63, -0.21, 0.21, 0.63):
            c = en(u + g / 2, 0, v)
            bute(c[0] - 0.24, c[0] + 0.24, 0 if i < 12 else y - 0.3, y, c[2] - 0.24, c[2] + 0.24, "marche")
        balaye([en(u, y - m / 2 - 0.035, -w), en(u, y - m / 2 - 0.035, w)], 0.03, m - 0.06, c=ROUX, cote=d, ch=0.004, pas=0.6)
    for v in (-w - 0.06, w + 0.06):  # limons, mains courantes, poteaux
        balaye([en(-0.04, 0.03, v), en(L, GAL - 0.16, v)], 0.13, 0.30, c=ROUX, cote=e, ch=0.024, pas=0.8)
        for h, l, ep, c in ((0.98, 0.15, 0.12, CLAIR), (0.55, 0.09, 0.10, BOIS)):
            balaye([en(-0.06, h + m, v), en(L, GAL + h + 0.04, v)], l, ep, c=c, cote=e, ch=0.02, pas=0.9)
        for i in range(5):
            t = i / 4
            s = 0.22 if i in (0, 4) else 0.14
            c = en(-0.06 + (L + 0.06) * t, GAL * t, v)
            balaye([c - Y * (0.05 if i else 0), c + Y * 1.18], s, s, c=BOIS, cote=d, ch=0.018, pas=0.6)
            balaye([c + Y * 1.18, c + Y * 1.28], s + 0.08, s + 0.08, c=CLAIR, cote=d, ch=0.026, pas=9)
        for i in range(n):
            c = en(g * (i + 0.5), 0, v)
            bute(c[0] - 0.12, c[0] + 0.12, m * i, m * i + 1.0, c[2] - 0.06, c[2] + 0.06, "fin")
    for v in (-w - 0.02, w + 0.02):  # socles de pierre au pied des rampes
        for y0, y1, l in ((0, 0.18, 0.56), (0.18, 0.32, 0.44)):
            balaye([en(-0.06, y0, v), en(-0.06, y1, v)], l, l, "pierre", PALE, d, 0.035, pas=9)
        c = en(-0.06, 0, v)
        bute(c[0] - 0.28, c[0] + 0.28, 0, 0.32, c[2] - 0.28, c[2] + 0.28)


def passerelle():
    """Au-dessus de la cheminée : grand arc entre deux poteaux, passerelle et garde-corps (G6)."""
    for z in (-1.9, -4.95, 2.0):
        poteau(XL - 0.02, z, 0, LOFT - 0.4, chapiteau=3.02, s=0.48)
    planches(X0, XL + 0.1, LB, Z1, LOFT - 0.03, Y, ROUX, 0.24, 0.03, "z")
    planches(X0, XL + 0.1, LB, Z1, LOFT - 0.2, -Y, BOIS, 0.24, 0.02, "z")
    balaye([(XL, LOFT - 0.17, LB), (XL, LOFT - 0.17, Z1)], 0.30, 0.40, c=ROUX, cote=(1, 0, 0), ch=0.03, pas=0.8)
    balaye([(XL, LOFT + 0.05, LB), (XL, LOFT + 0.05, Z1)], 0.40, 0.10, c=CLAIR, cote=(1, 0, 0), ch=0.02, pas=0.8)
    garde((XL, LOFT + 0.1, LB), (XL, LOFT + 0.1, Z1 - 0.1), collision=False)
    garde((X0 + 0.1, LOFT + 0.1, LB), (XL, LOFT + 0.1, LB), dernier=False, collision=False)
    # l'arc : deux épaisseurs, dessous de planches
    for a_, b_, f in ((-1.68, -4.73, 1.05), (1.78, -1.68, 0.95)):
        arc((XL + 0.02, 3.28, a_), (XL + 0.02, 3.28, b_), f, (1, 0, 0), 0.40, 0.30, 21, c=CLAIR)
        arc((XL + 0.05, 3.50, a_), (XL + 0.05, 3.50, b_), f + 0.02, (1, 0, 0), 0.24, 0.16, 21, c=ROUX)
        n = 15
        for i in range(n):  # écoinçons
            t0, t1 = i / n, (i + 1) / n
            tm = (t0 + t1) / 2
            y = 3.45 + f * (1 - (2 * tm - 1) ** 2) ** 0.75
            if y < LOFT - 0.36:
                z = a_ + (b_ - a_) * tm
                balaye([(XL - 0.03, y, z), (XL - 0.03, LOFT - 0.34, z)], abs(b_ - a_) / n - 0.008, 0.05, c=BOIS, cote=(0, 0, 1), ch=0.01, pas=0.5, bouts=False)
    for z, s in ((-4.95, -0.62), (2.0, 1)):
        arc((XL, 3.25, z + s * 0.2), (XL, 4.3, z + s * 1.0), None, (1, 0, 0), 0.24, 0.24, 9, c=CLAIR)
    bute(X0, XL + 0.15, LOFT - 0.3, LOFT, LB, Z1, "sol")


def cheminee():
    zc = -3.45
    F = -7.68  # face du bas
    larg, naiss, L = 0.70, 1.22, 1.17  # demi-ouverture, naissance de l'arc, demi-largeur du massif
    BAS = 0.62  # âtre surélevé, on voit le feu par-dessus les tables
    ar = lambda y: 0 if y < BAS - 0.02 else larg if y < naiss else (larg * math.sqrt(max(0, 1 - ((y - naiss) / 0.62) ** 2)))
    trou = lambda y: (L - ar(y) - 0.12, L + ar(y) + 0.12) if BAS - 0.02 < y < naiss + 0.62 + 0.1 else None
    parement((F, 0, zc + L), (F, 0, zc - L), (F, 2.3, zc - L), (F, 2.3, zc + L), (1, 0, 0), "pierre", PALE, 0.36, (0.36, 0.7), ep=0.05, b=0.03, trous=[trou])
    for s in (-1, 1):
        q = [(X0, 0, zc + s * L), (F, 0, zc + s * L), (F, 2.3, zc + s * L), (X0, 2.3, zc + s * L)]
        parement(*(q if s > 0 else [q[1], q[0], q[3], q[2]]), (0, 0, s), "pierre", PIERRE, 0.36, ep=0.05, b=0.03)
        # jambages : gros blocs, un sur deux déborde
        y, k = 0.0, 0
        while y < 2.25:
            h = min(rd.uniform(0.34, 0.50), 2.28 - y)
            if h < 0.2:
                h = 2.28 - y
            w, d = (0.62, 0.15) if k % 2 == 0 else (0.48, 0.10)
            z = zc + s * (L - 0.24)
            boite(F - 0.25, F + d, y + 0.008, y + h - 0.008, z - w / 2, z + w / 2, "pierre", PALE, fil=1, ch=0.04, pas=9)
            y, k = y + h, k + 1
    n = 11  # claveaux
    for i in range(n):
        t = (i + 0.5) / n * math.pi
        d = unit(V(0, math.sin(t) * 0.62, math.cos(t) * larg) * V(0, 1 / 0.62**2 * 0.45, 1 / larg**2 * 0.6))
        m = V(F, naiss + math.sin(t) * 0.62, zc + math.cos(t) * larg)
        e = rd.uniform(0.26, 0.33)
        m = m + d * e / 2
        balaye([m - V(0.32, 0, 0), m + V(rd.uniform(0.06, 0.10), 0, 0)], e, 0.255, "pierre", PALE, d, 0.032, pas=9)
    for s in (-1, 1):  # piédroits du foyer
        for y0, y1 in ((BAS, 0.92), (0.92, 1.22)):
            boite(F - 0.30, F + 0.09, y0 + 0.008, y1 - 0.008, zc + s * (larg + 0.14) - 0.15, zc + s * (larg + 0.14) + 0.15, "pierre", PALE, fil=1, ch=0.03, pas=9)
    # foyer de brique, noirci en haut
    b = dict(mat="pierre", c=BRIQUE, rang=0.14, large=(0.2, 0.34), joint=0.008, ep=0.012, b=0.012, fond=(0.16, 0.08, 0.07))
    fx, w, h = X0 + 0.12, larg + 0.02, naiss + 0.68
    parement((fx, BAS, zc + w), (fx, BAS, zc - w), (fx, h, zc - w), (fx, h, zc + w), (1, 0, 0), **b)
    parement((fx, BAS, zc - w), (F, BAS, zc - w), (F, h, zc - w), (fx, h, zc - w), (0, 0, 1), **b)
    parement((F, BAS, zc + w), (fx, BAS, zc + w), (fx, h, zc + w), (F, h, zc + w), (0, 0, -1), **b)
    plat([(fx, h, zc - w), (F, h, zc - w), (F, h, zc + w), (fx, h, zc + w)], -Y, "pierre", (0.10, 0.06, 0.06))
    plat([(fx, BAS + 0.03, zc - w), (F, BAS + 0.03, zc - w), (F, BAS + 0.03, zc + w), (fx, BAS + 0.03, zc + w)], Y, "pierre", (0.30, 0.18, 0.16))
    # hotte qui se resserre, corniche de bois
    a_, b_ = (F + 0.02, L - 0.12), (F - 0.42, L - 0.52)
    y0, y1 = 2.6, 4.62
    q = [(a_[0], y0, zc + a_[1]), (a_[0], y0, zc - a_[1]), (b_[0], y1, zc - b_[1]), (b_[0], y1, zc + b_[1])]
    parement(*q, (1, 0.21, 0), "pierre", PIERRE, 0.36, (0.42, 0.9), ep=0.05, b=0.035)
    for s in (-1, 1):
        q = [(X0, y0, zc + s * a_[1]), (a_[0], y0, zc + s * a_[1]), (b_[0], y1, zc + s * b_[1]), (X0, y1, zc + s * b_[1])]
        parement(*(q if s > 0 else [q[1], q[0], q[3], q[2]]), (0, 0.2, s), "pierre", PIERRE, 0.36, (0.42, 0.9), ep=0.05, b=0.035)
    for s in (-1, 1):  # chaînes d'angle de la hotte
        p, q = V(a_[0] - 0.02, y0, zc + s * (a_[1] - 0.02)), V(b_[0] - 0.02, y1, zc + s * (b_[1] - 0.02))
        for i in range(6):
            balaye([p + (q - p) * (i + 0.02) / 6, p + (q - p) * (i + 0.98) / 6], 0.30 if i % 2 else 0.22, 0.20 if i % 2 else 0.28, "pierre", PALE, (0, 0, 1), 0.03, pas=9)
    boite(X0, b_[0] + 0.14, y1 - 0.14, y1 + 0.02, zc - b_[1] - 0.12, zc + b_[1] + 0.12, c=ROUX, fil=2, ch=0.024)
    # tablette : une seule poutre, sur corbeaux
    boite(X0, F + 0.42, 2.27, 2.62, zc - L - 0.16, zc + L + 0.16, c=CLAIR, fil=2, ch=0.045, pas=0.4, libre=0.008, ech=0.8)
    for s in (-1, 1):
        boite(F - 0.1, F + 0.30, 1.98, 2.27, zc + s * (L - 0.26) - 0.13, zc + s * (L - 0.26) + 0.13, c=ROUX, fil=0, ch=0.035)
    # banquette de pierre devant le feu : on s'y assoit
    for i in range(4):
        z, l = zc - L - 0.05 + i * (2 * L + 0.1) / 4, (2 * L + 0.1) / 4
        boite(F - 0.1, F + 0.72, BAS - 0.13, BAS, z + 0.005, z + l - 0.005, "pierre", PALE, fil=2, ch=0.035, pas=9)
        for y0, y1 in ((0, 0.25), (0.25, BAS - 0.13)):
            boite(F + 0.05, F + 0.62, y0 + 0.004, y1 - 0.004, z + 0.006 + (0.12 if y0 and i else 0), z + l - 0.006 + (0.12 if y0 and i < 3 else 0), "pierre", PIERRE, fil=2, ch=0.03, pas=9)
    bute(X0, F + 0.12, 0, 5, zc - L, zc + L)
    bute(X0, F + 0.72, 0, BAS, zc - L - 0.05, zc + L + 0.05)


def batir():
    sols()
    murs()
    charpente()
    galerie()
    escalier()
    passerelle()
    cheminee()
