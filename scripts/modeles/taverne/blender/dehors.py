"""Extérieur de la taverne (demande de Hugo, 25/12/2026 : « avec l'intérieur déjà existant fait l'extérieur »), dans l'esprit de
docs/taverne/reference-exterieur.webp, qui est une idée et non un plan : toit bleu courbe, pignon à la chope, colombages, terrasses. La maison enveloppe
la salle de batir.py : porte, cheminée, renfoncement de l'escalier et fenêtres tombent au même endroit dedans et dehors.
Repère de la salle : plancher à 0, sol dehors à COUR. Dans une façade (with a(...)) : x le long du mur, y vers le haut, z vers dehors."""
import meubler as Q_
from meubler import *  # noqa: F403
import maillage as K_
from maconnerie import *  # noqa: F403
from collections import defaultdict

COUR = -0.34
XO, XE, XA = X0 - 0.5, X1 + 0.5, XR - 0.5  # murs dehors : ouest, est, aile de l'escalier
ZN, ZS, ZA = Z0 - 0.5, Z1 + 0.47, ZR + 0.5  # nord, sud, devant de l'aile
XP, LP, HP, RA, YA = -1.6, 0.86, 2.42, 0.86, 2.66  # porte : milieu, demi-passage, dessous du linteau ; imposte
XM, ZM = (XO + XE) / 2, (ZN + ZS) / 2
DM, DC = XE - XM, ZS - ZM
EG = 8.95
JET, YE = 0.36, 4.72  # au sud, l'étage avance de JET sur les bouts de ses solives (YE : dessous de la sablière)
BLEU, CREPI, BLEU_P = (0.64, 0.71, 0.92), (1.0, 0.97, 0.92), (0.62, 0.80, 0.98)
BR, BC, BF = (0.80, 0.74, 0.68), (0.94, 0.88, 0.80), (0.58, 0.52, 0.48)  # bois : courant, clair, foncé
PI1, PI2 = (0.86, 0.80, 0.76), (0.98, 0.92, 0.86)
OR, OLIVE = (0.95, 0.68, 0.20), (0.50, 0.52, 0.18)
TUILES.update(enduit=(1.8, 1.8), tuile=(1.0, 1.0), peint=(0.8, 2.4), blanc=(0.8, 2.4))
POSES = {k: [] for k in ("lanterne", "potence", "chainon", "tonneau", "bougie_basse")}
BOITES = []
PLANTES = defaultdict(list)  # jardin.py : nom → x, y, z, cap, taille


def boite(x0, x1, y0, y1, z0, z1, mat="bois", c=(0.66, 0.66, 0.66), fil=None, **k):
    """La pièce droite de maillage.py ; en pierre, c'est un bloc usé (maconnerie.py)."""
    if mat == "pierre":
        return bloc(x0, x1, y0, y1, z0, z1, c, use=min(0.034, k.get("ch", 0.02) * 1.1))
    K_.boite(x0, x1, y0, y1, z0, z1, mat, c, fil, **k)


def bute(x0, x1, y0, y1, z0, z1, genre="plein"):
    BOITES.append([round(float(v), 3) for v in (min(x0, x1), max(x0, x1), y0, y1, min(z0, z1), max(z0, z1))] + [genre])


def ici(p):
    p = V(*p)
    for R, t in reversed(S.pile):
        p = R @ p + t
    return p


def pose(nom, x, y, z, cap=0.0, k=1.0):
    p, q = ici((x, y, z)), ici((x + math.sin(cap), y, z + math.cos(cap)))
    POSES[nom].append([round(float(v), 3) for v in (*p, math.atan2(q[0] - p[0], q[2] - p[2]), k)])


def semer(nom, x, y, z, cap=0.0, k=1.0):
    p, q = ici((x, y, z)), ici((x + math.sin(cap), y, z + math.cos(cap)))
    PLANTES[nom].append([round(float(v), 3) for v in (*p, math.atan2(q[0] - p[0], q[2] - p[2]), k)])


def lierre(P, n, large, tombe, dens=1.0):
    """Lierre qui retombe d'une ligne d'accroche : des brins d'un mètre (jardin.py), l'un sous l'autre."""
    P = [V(*p) for p in P]
    N = unit(V(*large))
    for i in range(round(n * dens * 0.8)):
        t = (i + rd.random()) / (n * dens * 0.8) * (len(P) - 1)
        q = min(int(t), len(P) - 2)
        p, reste = P[q] + (P[q + 1] - P[q]) * (t - q), tombe * rd.choice((0.35, 0.5, 0.7, 1.0))
        while reste > 0.15:
            k = rd.uniform(0.75, 1.15)
            semer("lierre", *(p + N * rd.uniform(0.02, 0.10)), math.atan2(N[0], N[2]) + rd.uniform(-0.25, 0.25), k)
            p = p - Y * 0.72 * k + np.cross(Y, N) * rd.uniform(-0.16, 0.16)
            reste -= 0.72 * k


def carreaux(P, u, y0):
    """Vitre : la couleur de chaque point dit sa place dans la fenêtre (± 1,6 m, appui) et son numéro ; le jeu y peint la pièce derrière."""
    n = (len(S.lots.get("vitre", {}).get("P", [])) * 0.37 + 0.13) % 1
    C = [((p[0] - u) / 3.2 + 0.5, (p[1] - y0) / 3.2, n) for p in P]
    S.ajoute("vitre", P, [(0, 0, 1)] * len(P), np.zeros((len(P), 2)), C, [(0, i, i % (len(P) - 1) + 1) for i in range(1, len(P))])


def applique(x, y, z=0.12, k=1.35):
    """Lanterne tenue par sa potence, plus grosse que dedans : elle se lit de loin."""
    pose("potence", x, y, z, 0, k)
    pose("lanterne", x, y + 0.004, z + 0.27 * k, 0.3, k)


def mailles(nv, nu):
    """Triangles d'une grille de (nv + 1) rangs de (nu + 1) points."""
    k = nu + 1
    return [t for j in range(nv) for i in range(nu) for q in (j * k + i,) for t in ((q, q + 1, q + k + 1), (q, q + k + 1, q + k))]


# ---------------------------------------------------------------- toits : hauteur en (x, z)
def pli(t):  # raide au faîte, il s'adoucit et s'évase au bord
    return 0.35 * (1 - t) + 0.65 * (1 - t) ** 2 if t < 1 else 0.35 * (1 - t)


ZW = -7.2  # faîte de l'aile
hm = lambda x, z: EG + (7.3 + 0.9 * ((z - ZM) / 10) ** 2) * pli(abs(x - XM) / DM)
hc = lambda x, z: EG + (5.3 + 0.5 * ((x - XM) / 8.3) ** 2) * pli(abs(z - ZM) / DC)
hw = lambda x, z: 11.65 + 1.6 * pli((z - ZW) / (ZA - ZW)) if z > ZW else EG + 4.3 * pli((ZW - z) / (ZW - ZN))
BT = 0.22  # le grand toit avance au-dessus des deux longs côtés du toit de travers
TOITS = {  # hauteur, x0, x1, z0, z1, avance quand deux toits se touchent
    "grand": (hm, XM - DM - 1.05, XM + DM + 1.05, ZN - 0.95, ZS + 1.25, 0.10),
    "travers": (hc, XO - 0.75, XE + 0.85, ZM - DC - BT, ZM + DC + BT, 0.05),
    "aile": (hw, XA - 0.75, -3.4, ZN - 0.95, ZA + 0.75, 0.0),
}


def cache(nom):
    h, *_, e = TOITS[nom]
    return lambda x, z: any(k != nom and a0 <= x <= a1 and b0 <= z <= b1 and f(x, z) + g > h(x, z) + e for k, (f, a0, a1, b0, b1, g) in TOITS.items())


def couvert(h, x, z):
    """Un autre toit passe-t-il au-dessus ?"""
    return any(f is not h and a0 < x < a1 and b0 < z < b1 and f(x, z) > h(x, z) + 0.03 for f, a0, a1, b0, b1, _ in TOITS.values())


def tuiles(h, d0, d1, u0, u1, axe, vu=None, expo=0.47, large=(0.46, 0.76), c=BLEU):
    """Rangs d'ardoises épaisses, du bord (d0) vers le faîte (d1). axe : 'z' si la pente court selon z."""
    P = (lambda u, d: V(u, h(u, d), d)) if axe == "z" else (lambda u, d: V(d, h(d, u), u))
    um = (u0 + u1) / 2
    D = np.linspace(d0, d1, 160)
    lon = np.concatenate([[0], np.cumsum([np.linalg.norm(P(um, b) - P(um, a_)) for a_, b in zip(D, D[1:])])])
    n = max(1, round(lon[-1] / expo))
    en = lambda s: float(np.interp(min(max(s, 0), lon[-1]), lon, D))
    for r in range(n):
        s0, s1 = lon[-1] * r / n, lon[-1] * (r + 1) / n + 0.10
        u = u0 - rd.uniform(0, 0.4)
        while u < u1:
            w = rd.uniform(*large)
            g, d = max(u, u0) + 0.006, min(u + w, u1) - 0.006
            u += w
            if d - g < 0.12:
                continue
            m = P((g + d) / 2, en((s0 + s1) / 2))
            if vu and vu(m[0], m[2]):
                continue
            a_ = P(g, en(s1)) - P(g, en(s0))
            N = unit(np.cross(a_, P(d, en(s0)) - P(g, en(s0))))
            N = N if N[1] > 0 else -N
            b = s0 + rd.uniform(-0.035, 0.035)
            t = rd.uniform(-0.012, 0.012)
            Q = [P(g, en(b)) + N * (0.065 + t), P(d, en(b)) + N * (0.065 - t), P(d, en(s1)) + N * 0.005, P(g, en(s1)) + N * 0.005]
            if b < 0:
                Q[0], Q[1] = Q[0] - unit(a_) * -b, Q[1] - unit(a_) * -b
            f = 1.22 if rd.random() < 0.10 else 0.82 if rd.random() < 0.16 else 1.0
            carreau(Q, N, "tuile", np.clip(np.array(c) * f, 0, 1), rd.uniform(0.045, 0.065), 0.028, bombe=0.16)


def dessous(h, x0, x1, z0, z1, nx=2, nz=2, bas=0.09):
    X, Z = np.linspace(x0, x1, nx + 1), np.linspace(z0, z1, nz + 1)
    P = [(x, h(x, z) - bas, z) for z in Z for x in X]
    F = [f for f in mailles(nz, nx) if not (h in (hm, hc, hw) and couvert(h, *np.mean([P[i] for i in f], 0)[[0, 2]]))]
    S.ajoute("bois", P, [(0, -1, 0)] * len(P), [(p[0] / 0.8, p[2] / 2.4) for p in P], BF, F)


def fond(h, x0, x1, z0, z1):
    """Voliges sombres sous les ardoises : rien ne se voit à travers les noues."""
    nx, nz = round((x1 - x0) / 0.7), round((z1 - z0) / 0.5)
    X, Z = np.linspace(x0 + 0.05, x1 - 0.05, nx + 1), np.linspace(z0 + 0.05, z1 - 0.05, nz + 1)
    P = [(x, h(x, z) - 0.03, z) for z in Z for x in X]
    F = [f for f in mailles(nz, nx) if not couvert(h, *np.mean([P[i] for i in f], 0)[[0, 2]])]
    S.ajoute("tuile", P, [(0, 1, 0)] * len(P), [(p[0], p[2]) for p in P], np.array(BLEU) * 0.45, F)


def rive(pts, cote, c=BC, w=0.20, h=0.42):
    balaye(pts, w, h, c=c, cote=cote, ch=0.035, libre=0.012)


def faitage(P, cote):
    """Chaperons d'ardoise à cheval sur le faîte."""
    P = np.array(P, float)
    lon = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    n = round(lon[-1] / 0.56)
    q = lambda s: V(*[np.interp(s, lon, P[:, k]) for k in range(3)])
    for i in range(n):
        g, d = q(lon[-1] * i / n - 0.03), q(lon[-1] * (i + 1) / n + 0.03)
        k = np.clip(np.array(BLEU) * rd.uniform(0.9, 1.2), 0, 1)
        for s in (-1, 1):
            x = np.array(cote, float) * s * 0.17 - Y * 0.10 + Y * rd.uniform(-0.01, 0.015)
            balaye([g + x, d + x], 0.42, 0.085, "tuile", k, unit(np.array(cote, float) * s - Y * 0.95), 0.03, pas=9)


def toits():
    z0, z1 = ZN - 0.95, ZS + 1.25
    for f, a0, a1, b0, b1, _ in TOITS.values():
        fond(f, a0, a1, b0, b1)
    for s in (-1, 1):
        tuiles(hm, XM + s * (DM + 1.05), XM + s * 0.05, z0, z1, "x", cache("grand"))
        tuiles(hc, ZM + s * (DC + BT), ZM + s * 0.05, XO - 0.75, XE + 0.85, "z", cache("travers"))
    tuiles(hw, ZN - 0.95, ZW - 0.05, XA - 0.75, -3.4, "z", cache("aile"))
    tuiles(hw, ZA + 0.75, ZW + 0.05, XA - 0.75, -3.4, "z", cache("aile"))
    faitage([(XM, hm(XM, z) + 0.10, z) for z in np.linspace(z0, z1, 24)], (1, 0, 0))
    faitage([(x, hc(x, ZM) + 0.10, ZM) for x in np.linspace(XO - 0.75, XM - 1.6, 9)], (0, 0, 1))
    faitage([(x, hc(x, ZM) + 0.10, ZM) for x in np.linspace(XM + 1.6, XE + 0.85, 9)], (0, 0, 1))
    faitage([(x, hw(x, ZW) + 0.10, ZW) for x in np.linspace(XA - 0.75, -4.0, 14)], (0, 0, 1))
    # dessous des débords, bouts de chevrons
    for s in (-1, 1):
        dessous(hm, *sorted((XM + s * (DM - 0.1), XM + s * (DM + 1.04))), z0 + 0.02, z1 - 0.02, 2, 40)
        for z in np.arange(z0 + 0.35, z1, 0.74):
            if couvert(hm, XM + s * (DM + 0.5), z):
                continue
            balaye([(XM + s * (DM - 0.1), hm(XM + s * DM, z) - 0.2, z), (XM + s * (DM + 0.93), hm(XM + s * (DM + 0.93), z) - 0.2, z)], 0.15, 0.18, c=BR, cote=(0, 0, 1), ch=0.02, pas=9)
    dessous(hm, XM - DM - 1, XM + DM + 1, ZS - 0.1, z1 - 0.02, 22, 1)
    dessous(hm, XM - DM - 1, XM + DM + 1, z0 + 0.02, ZN + 0.1, 22, 1)
    dessous(hc, XO - 0.74, XO + 0.1, ZM - DC - BT, ZM + DC + BT, 1, 22)
    dessous(hc, XE - 0.1, XE + 0.84, ZM - DC - BT, ZM + DC + BT, 1, 22)
    dessous(hw, XA - 0.74, XA + 0.1, ZN - 0.9, ZA + 0.7, 1, 22)
    dessous(hw, XA - 0.7, XO, ZA - 0.1, ZA + 0.74, 6, 2)
    dessous(hw, XA - 0.7, XO, ZN - 0.94, ZN + 0.1, 6, 2)
    for x in np.arange(XA - 0.4, XO - 0.8, 0.74):
        for zb, s in ((ZA, 1), (ZN, -1)):
            balaye([(x, hw(x, zb) - 0.2, zb - s * 0.1), (x, hw(x, zb + s * 0.66) - 0.2, zb + s * 0.66)], 0.15, 0.18, c=BR, cote=(1, 0, 0), ch=0.02, pas=9)
    # planches de rive en deux épaisseurs
    X = np.linspace(-1, 1, 41)
    for z, s in ((z1, 1), (z0, -1)):
        for b, e, w, k in ((0.20, 0.0, 0.40, BC), (0.50, 0.20, 0.24, BR)):
            for c in (-1, 1):
                rive([(XM + c * t * (DM + 1.05), hm(XM + c * t * (DM + 1.05), z) - b, z - s * e) for t in np.linspace(0.02, 1, 22)], (0, 0, 1), k, 0.2, w)
    for x, s in ((XE + 0.85, 1), (XO - 0.75, -1)):
        for b, e, w, k in ((0.20, 0.0, 0.40, BC), (0.48, 0.20, 0.22, BR)):
            for c in (-1, 1):
                rive([(x - s * e, hc(x, ZM + c * t * (DC + BT)) - b, ZM + c * t * (DC + BT)) for t in np.linspace(0.02, 1, 20)], (1, 0, 0), k, 0.2, w)
    for b, e, w, k in ((0.20, 0.0, 0.40, BC), (0.46, 0.20, 0.22, BR)):
        for zb, n in ((ZA + 0.75, 8), (ZN - 0.95, 16)):
            rive([(XA - 0.75 + e, hw(XA, z) - b, z) for z in np.linspace(ZW + (0.03 if zb > ZW else -0.03), zb, n)], (1, 0, 0), k, 0.2, w)
    # têtes de poutres : faîte et pannes
    for x, y, z, d, l in ((XM, hm(XM, z1) - 0.42, z1 + 0.22, (0, 0.10, 1), 0.52), (XM, hm(XM, z0) - 0.42, z0 - 0.22, (0, 0.10, -1), 0.52), (XE + 1.05, hc(XE, ZM) - 0.40, ZM, (1, 0.10, 0), 0.46), (XO - 0.95, hc(XO, ZM) - 0.40, ZM, (-1, 0.10, 0), 0.46), (XA - 0.95, hw(XA, ZW) - 0.36, ZW, (-1, 0.10, 0), 0.40)):
        d = unit(V(*d))
        p = V(x, y, z)
        balaye([p - d * 1.5, p], l, l * 1.7, c=BC, cote=np.cross(Y, d), ch=0.05, pas=0.6)
        balaye([p - d * 0.42 + Y * (l * 0.85 + 0.07), p + d * 0.07 + Y * (l * 0.85 + 0.07)], l + 0.16, 0.12, "tuile", BLEU, np.cross(Y, d), 0.03, pas=9)
    for t in (0.30, 0.62):
        for c in (-1, 1):
            x, z = XM + c * t * DM, ZM + c * t * DC
            for zz, s in ((ZS, 1), (ZN, -1)):
                balaye([(x, hm(x, zz) - 0.50, zz - s * 0.1), (x, hm(x, zz) - 0.50, zz + s * 1.02)], 0.28, 0.42, c=BR, cote=(1, 0, 0), ch=0.04, pas=9)
            for xx, s in ((XE, 1), (XO, -1)):
                balaye([(xx - s * 0.1, hc(xx, z) - 0.48, z), (xx + s * 0.62, hc(xx, z) - 0.48, z)], 0.26, 0.36, c=BR, cote=(0, 0, 1), ch=0.04, pas=9)


# ---------------------------------------------------------------- façades
def crepi(u0, u1, haut, bas=lambda u: 0.3, nu=None, pas=0.45, plus=(), eclats=()):
    """Enduit à la chaux ; eclats : plaques tombées (u, y, largeur, hauteur)."""
    U = sorted({round(float(u), 3) for u in [*np.linspace(u0, u1, nu or max(2, round((u1 - u0) / pas) + 1)), *plus]})
    H = max(haut(u) for u in U) - min(bas(u) for u in U)
    nv = max(2, round(H / pas))
    teint = lambda u, y: np.array(CREPI) * (0.94 + 0.06 * math.sin(u * 1.3 + y * 0.8)) * (0.80 + 0.20 * min(1, max(0, (y - 0.3) / 1.6)))
    P = [(u, bas(u) + (haut(u) - bas(u)) * j / nv) for j in range(nv + 1) for u in U]
    k, F = len(U), []
    trous = [boite_eclat(*q) for q in eclats]
    for A, B, C2 in mailles(nv, k - 1):
        t = [P[A], P[B], P[C2]]
        if not any(max(p[0] for p in t) > q[0][0] and min(p[0] for p in t) < q[1][0] and max(p[1] for p in t) > q[0][1] and min(p[1] for p in t) < q[2][1] for q in trous):
            F.append((A, B, C2))
            continue
        t = [t] if (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) > (t[2][0] - t[0][0]) * (t[1][1] - t[0][1]) else [[t[0], t[2], t[1]]]
        for q in trous:
            t = soustraire(t, q)
        for m in t:
            n = len(P)
            P += m
            F += [(n, n + i, n + i + 1) for i in range(1, len(m) - 1)]
    S.ajoute("enduit", [(u, y, bosse(u, y)) for u, y in P], [pente(*p) for p in P], [(p[0] / 1.8, p[1] / 1.8) for p in P], [teint(*p) for p in P], F)
    for q in eclats:
        eclat(*q, teint)


def montant(u, y0, y1, w=0.30, c=BR, z=0.05):
    balaye([(u, y0, z), (u, y1, z)], w, 0.24, c=c, cote=(1, 0, 0), ch=0.035, pas=0.7, libre=0.016)
    if y1 - y0 > 1.6:  # chevilles
        for y in (y0 + 0.17, y1 - 0.17):
            for s in (-0.055, 0.055):
                tour([(0.027, 0), (0.024, 0.016), (0, 0.020)], 7, "bois", BF, O=(u + s, y + s * 0.6, z + 0.115), axe=(0, 0, 1))


def lisse_(u0, u1, y, h=0.28, c=BR, z=0.06, e=0.26):
    balaye([(u0, y, z), (u1, y, z)], e, h, c=c, cote=(0, 0, 1), ch=0.035, pas=0.8, libre=0.016)


def lien(p, q, f=0.12, w=0.22, z=0.04):
    p, q = V(*p, z), V(*q, z)
    n = V(-(q - p)[1], (q - p)[0], 0)
    balaye([p + (q - p) * t + n * f * math.sin(t * PI) for t in np.linspace(0, 1, 8)], 0.20, w, c=BR, cote=(0, 0, 1), ch=0.03, libre=0.006)


HS = 1.06  # dessus du soubassement : la sablière basse le couvre


def soubassement(u0, u1, trous=()):
    mur_de_pierre(u0, u1, COUR - 0.08, HS, trous, l=0.60, h=0.40)


def solives(U, e=JET, y=YE):
    """Bouts de solives sous l'étage qui avance."""
    for u in U:
        w, h = rd.uniform(0.19, 0.24), rd.uniform(0.25, 0.29)
        l = e + rd.uniform(0.14, 0.22)
        balaye([(u, y - h / 2, -0.1), (u, y - h / 2, l * 0.7), (u, y - h / 2 + rd.uniform(-0.008, 0.008), l)], w, h, c=BR, cote=(1, 0, 0), ch=0.035, libre=0.006, clair=1.35)


def baie(u, y0, l, h, fleurs=False, volets=False, barres=3, ouverts=False):
    """Fenêtre cintrée à cadre de bois, carreaux dorés ; ou volets clos."""
    w, ys = l / 2, y0 + h - l / 2
    n = 9
    arcs = [(math.cos(t), math.sin(t)) for t in np.linspace(0, PI, 13)]
    if not volets:
        P = [(u - w, y0), (u + w, y0)] + [(u + w * x, ys + w * y) for x, y in arcs]
        c = V(u, (y0 + ys) / 2 + 0.1)
        A = [(c[0], c[1], 0.055)] + [(*p, 0.055) for p in P]
        carreaux(A, u, y0)
        balaye([(u, y0, 0.09), (u, ys + w, 0.09)], 0.075, 0.08, c=BF, cote=(1, 0, 0), ch=0.014, pas=9)
        for i in range(1, barres + 1):
            y = y0 + (ys + w * 0.35 - y0) * i / barres
            b = w if y <= ys else math.sqrt(max(0, w * w - (y - ys) ** 2))
            balaye([(u - b, y, 0.085), (u + b, y, 0.085)], 0.06, 0.065, c=BF, cote=(0, 0, 1), ch=0.012, pas=9)
    else:
        for s in (-1, 1):
            for i in range(3):
                x0, x1 = sorted((u + s * (0.02 + i * (w - 0.02) / 3), u + s * (0.02 + (i + 1) * (w - 0.02) / 3)))
                xm = max(abs(x0 - u), abs(x1 - u))
                boite(x0 + 0.006, x1 - 0.006, y0, ys + math.sqrt(max(0.0, w * w - xm * xm)) * 0.98 + 0.03, 0.06, 0.12, c=BR, fil=1, ch=0.014, pas=0.6)
            for y in (y0 + 0.25, ys - 0.1):
                boite(*sorted((u + s * 0.05, u + s * (w - 0.03))), y - 0.05, y + 0.05, 0.12, 0.155, c=BF, fil=0, ch=0.012)
    for s in (-1, 1):
        balaye([(u + s * (w + 0.10), y0 - 0.02, 0.10), (u + s * (w + 0.10), ys, 0.10)], 0.24, 0.26, c=BC, cote=(1, 0, 0), ch=0.04, pas=0.6)
    for i in range(n):
        t0, t1 = i / n * PI + 0.012, (i + 1) / n * PI - 0.012
        e = 0.06 if i == n // 2 else 0
        balaye([(u + (w + 0.10 + e / 2) * math.cos(t), ys + (w + 0.10 + e / 2) * math.sin(t), 0.10 + e / 2) for t in (t0, (t0 + t1) / 2, t1)], 0.26 + e, 0.24 + e, c=BC, cote=(0, 0, 1), ch=0.035)
    boite(u - w - 0.34, u + w + 0.34, y0 - 0.17, y0 - 0.01, -0.02, 0.34, c=BC, fil=0, ch=0.035, pas=0.5)
    for s in (-1, 1):
        boite(u + s * w - 0.08, u + s * w + 0.08, y0 - 0.40, y0 - 0.17, 0, 0.22, c=BR, fil=1, ch=0.03)
    if fleurs:
        L = w + 0.18
        boite(u - L, u + L, y0 - 0.02, y0 + 0.20, 0.16, 0.48, c=BR, fil=0, ch=0.02)
        with a(u, y0 + 0.17, 0.33):
            garnir_bac(2 * L)
    for s in (-1, 1) if ouverts else ():
        persienne(u + s * (w + 0.25), y0 - 0.02, ys - y0 + w * 0.62, s)


COULEURS = ("rose", "blanc")  # géraniums des bacs, changé d'une façade à l'autre


def garnir_bac(l, bas=True):
    """Géraniums serrés, pétunias qui débordent devant."""
    n = max(2, round(l / 0.27))
    for i in range(n):
        x = (i - (n - 1) / 2) * l / n
        semer(f"geranium_{COULEURS[i % len(COULEURS)]}", x, -0.03, -0.03 + rd.uniform(-0.03, 0.03), rd.uniform(0, 6), rd.uniform(1.0, 1.25))
    n = max(2, round(l / 0.42))
    for i in range(n if bas else 0):
        semer("retombante_" + rd.choice(("violet", "violet", "rose", "blanc")), (i - (n - 1) / 2) * l / n, 0.04, 0.05, rd.uniform(-0.15, 0.15), rd.uniform(0.75, 1.05))


def persienne(u, y0, h, s, l=0.44):
    """Volet ouvert, peint en bleu, un cœur au milieu."""
    with a(u, y0, 0.16, -s * 0.20):
        for i in range(3):
            boite(*sorted((s * (i * l / 3 + 0.004), s * ((i + 1) * l / 3 - 0.004))), 0, h - 0.09 * i, 0, 0.05, "peint", BLEU_P, fil=1, ch=0.012, pas=0.7)
        for y in (0.22, h - 0.42):
            boite(*sorted((s * 0.02, s * (l - 0.02))), y - 0.055, y + 0.055, 0.05, 0.085, "peint", BLEU_P, fil=0, ch=0.012)
            boite(*sorted((-s * 0.05, s * 0.24)), y - 0.018, y + 0.018, 0.085, 0.10, "fer", (0.5, 0.46, 0.44), fil=0, ch=0.005)
        c = [(0.075 * 1.1 * math.sin(q) ** 3, 0.075 * (0.85 * math.cos(q) - 0.33 * math.cos(2 * q) - 0.13 * math.cos(3 * q))) for q in np.arange(14) * math.tau / 14]
        contour(c, (s * l / 2, h * 0.52, 0.05), (1, 0, 0), Y, 0.022, "peint", (1.0, 0.98, 0.92), 0.006)


def porte_haute(u, y, l=1.0, h=2.05):
    """Porte du balcon : planches, pentures, cadre."""
    for i in range(4):
        boite(u - l / 2 + i * l / 4 + 0.006, u - l / 2 + (i + 1) * l / 4 - 0.006, y, y + h, 0.02, 0.09, c=BF, fil=1, ch=0.014, pas=0.6)
    for k in (0.35, 1.6):
        boite(u - l / 2, u + l / 2 - 0.18, y + k - 0.035, y + k + 0.035, 0.09, 0.115, "fer", (0.5, 0.46, 0.44), fil=0, ch=0.01)
    for s in (-1, 1):
        montant(u + s * (l / 2 + 0.12), y, y + h + 0.05, 0.24, BC, 0.09)
    lisse_(u - l / 2 - 0.36, u + l / 2 + 0.36, y + h + 0.16, 0.28, BC, 0.11, 0.34)


def poteau(x, z, y0, y1, s=0.95):
    balaye([(x, y0, z), (x, y1, z)], s * 0.52, s * 0.52, c=BR, cote=(1, 0, 0), ch=0.045, pas=0.8, libre=0.010)
    balaye([(x, y1 - 0.02, z), (x, y1 + 0.24, z)], s * 0.74, s * 0.74, c=BC, cote=(1, 0, 0), ch=0.05, pas=9)


def angle(x, z, y0=1.78, y1=EG - 0.2, s=0.95):
    """Pile de pierre et poteau d'angle : carreaux et boutisses qui se croisent, aucun lit pareil."""
    y, k = COUR - 0.08, 0
    while y < y0 - 0.05:
        h = hz.uniform(0.27, 0.50)
        h = y0 - y if y0 - y - h < 0.22 else h
        e = s * (1.16 - 0.18 * (y - COUR) / (y0 - COUR))
        q = hz.uniform(0.36, 0.64) * e
        for g, d in ((-e / 2, -e / 2 + q - 0.012), (-e / 2 + q + 0.012, e / 2)):
            m, n = hz.uniform(-0.035, 0.030), hz.uniform(-0.035, 0.030)
            g, d = g - m * (g < -e / 4), d + m * (d > e / 4)
            b = (x + g, x + d, z - e / 2 - n, z + e / 2 + n) if k % 2 else (x - e / 2 - n, x + e / 2 + n, z + g, z + d)
            bloc(b[0], b[1], y + 0.012, y + h - 0.012, b[2], b[3], use=0.042, bouge=0.026)
        y, k = y + h, k + 1
    w = s * 0.46
    K_.boite(x - w, x + w, COUR, y0 - 0.06, z - w, z + w, "enduit", MORTIER, fil=1, ch=0.02, pas=9)
    poteau(x, z, y0, y1, s)
    bute(x - s * 0.55, x + s * 0.55, COUR, y0, z - s * 0.55, z + s * 0.55)
    bute(x - s * 0.3, x + s * 0.3, y0, y1, z - s * 0.3, z + s * 0.3, "fin")


def facades():
    # sud : l'entrée. Rez-de-chaussée ; la travée de la porte est toute de moellons
    with a(0, 0, ZS):
        for g, d in ((XO, -4.05), (0.85, XE)):
            crepi(g, d, lambda u: YE + 0.05, lambda u: HS, eclats=((-6.78, 2.0, 0.62, 0.95),) if g < -5 else ())
            lisse_(g, d, 1.17, 0.26, BR, 0.08, 0.28)
        soubassement(XO + 0.3, -4.05)
        soubassement(0.85, XE - 0.3)
        mur_de_pierre(-4.05, 0.85, COUR - 0.08, YE + 0.05, [cintre(XP, COUR - 0.3, YA - 0.08, 1.0)], d=(0.10, 0.15), l=0.62, h=0.40)
        for u in (-7.35, 4.15):
            montant(u, 1.28, YE, 0.32)
            arc((u, 3.72, 0.14), (u, YE - 0.05, JET + 0.10), None, (1, 0, 0), 0.20, 0.22, 8, c=BR)
        for u in (-4.05, 0.85):
            montant(u, COUR - 0.05, YE, 0.36, BR, 0.09)
        solives([u + rd.uniform(-0.03, 0.03) for u in np.arange(XO + 0.62, XE - 0.4, 0.60) if abs(u - XP) > 3.5 and min(abs(u + 7.35), abs(u - 4.15)) > 0.24])
        for x in (-5.6, 2.6):
            baie(x, 1.5, 1.2, 2.3, fleurs=True, ouverts=True)
    # l'étage, en avant ; ses deux joues et son dessous
    for x, s in ((XO, -1), (XE, 1)):
        q = [(x, YE, ZS - 0.02), (x, YE, ZS + JET), (x, hm(x, ZS + JET) - 0.06, ZS + JET), (x, hm(x, ZS) - 0.06, ZS - 0.02)]
        S.ajoute("enduit", q, [(s, 0, 0)] * 4, [(p[2] / 1.8, p[1] / 1.8) for p in q], CREPI, [(0, 1, 2), (0, 2, 3)])
    P = [(x, YE, z) for z in (ZS - 0.02, ZS + JET) for x in np.linspace(XO, XE, 16)]
    S.ajoute("bois", P, [(0, -1, 0)] * len(P), [(p[2] / 0.8, p[0] / 2.4) for p in P], BF, mailles(1, 15))
    with a(0, 0, ZS + JET):
        crepi(XO, XE, lambda u: hm(u, ZS + JET) - 0.08, lambda u: YE, plus=[XM], eclats=((-4.72, 6.35, 0.72, 1.25), (1.50, 7.45, 0.78, 0.85), (-4.1, 10.0, 1.05, 0.85)))
        for u in (-7.35, -4.05, 0.85, 4.15):
            montant(u, 5.05, hm(u, ZS + JET) - 0.3)
        lisse_(XO - 0.22, XE + 0.22, 4.93, 0.44, BC, 0.08, 0.40)
        for g, d in ((XO, -4.05), (0.85, XE)):
            lisse_(g, d, 8.55, 0.30)
        for s in (-1, 1):
            lien((XM + s * 7.2, 5.15), (XM + s * 5.95, 6.9), -0.10 * s)
            lien((XM + s * 7.2, 7.95 + 0.4), (XM + s * 5.95, 7.0), 0.10 * s)
        for x in (-5.6, 2.6):
            baie(x, 5.5, 1.1, 2.25, fleurs=True, ouverts=True)
        # pignon : entrait haut, poinçon, contrefiches courbes
        lisse_(XM - 3.05, XM + 3.05, 11.55, 0.34, BC, 0.10, 0.34)
        montant(XM, 11.6, hm(XM, ZS) - 0.5, 0.42, BC, 0.12)
        for s in (-1, 1):
            lien((XM + s * 1.7, 11.7), (XM + s * 0.25, 13.9), -0.16 * s, 0.26, 0.07)
            lien((XM + s * 4.35, 8.7), (XM + s * 2.75, 11.35), -0.12 * s, 0.26, 0.05)
        boite(XM - 0.55, XM + 0.55, 11.25, 11.72, 0.1, 0.55, c=BC, fil=0, ch=0.05)
    # est : la terrasse
    with a(XE, 0, 0, PI / 2):
        crepi(-ZS, -ZN, lambda u: hc(XE, -u) - 0.08, plus=[-ZM], eclats=((-1.0, 7.3, 1.1, 1.0), (3.9, 2.35, 1.2, 1.15), (8.8, 6.8, 1.0, 1.2)))
        soubassement(-ZS + 0.3, -ZN - 0.3)
        for z in (2.95, 0.35, -2.35, -5.1, -7.9, -9.6, -12.0):
            montant(-z, 1.26, 4.75)
            montant(-z, 5.05, hc(XE, z) - 0.3)
        lisse_(-ZS, -ZN, 4.92, 0.40, BC, 0.08, 0.32)
        lisse_(-ZS, -ZN, 1.17, 0.26, BR, 0.07, 0.27)
        lisse_(-ZS + 0.2, -ZN - 0.2, 8.75, 0.32, BC, 0.08, 0.30)
        lisse_(-ZM - 3.2, -ZM + 3.2, 11.0, 0.28)
        montant(-ZM, 8.8, hc(XE, ZM) - 0.4, 0.38, BC, 0.08)
        for s in (-1, 1):
            lien((-ZM + s * 3.9, 8.95), (-ZM + s * 0.3, 12.4), -0.10 * s, 0.26)
            lien((-ZM + s * 5.6, 5.2), (-ZM + s * 4.6, 8.55), 0.06 * s)
        baie(6.5, 5.45, 1.25, 2.4, fleurs=True)
        baie(1.0, 1.75, 1.2, 2.45, fleurs=True)
        baie(7.0, 1.45, 1.2, 2.2, volets=True)
        porte_haute(-1.65, 4.32)
        baie(3.9, 5.75, 0.9, 1.7, volets=True)
    # nord : l'arrière
    with a(0, 0, ZN, PI):
        crepi(-XE, -XA, lambda u: (hm(-u, ZN) if -u > XO else hw(-u, ZN)) - 0.08, plus=[-XM, -XO], eclats=((-4.0, 2.2, 1.0, 1.1), (0.2, 6.8, 1.0, 1.3), (10.5, 2.6, 1.3, 1.0)))
        soubassement(-XE + 0.3, -XA - 0.3, [rect(6.72, 7.98, 0.84, 3)])  # une baie descend plus bas
        for x in (4.4, 1.0, -0.55, -3.9, -5.2, -8.55, -9.35, -11.7, -13.9):
            montant(-x, 1.26, 4.1)
            montant(-x, 5.3, (hm(x, ZN) if x > XO else hw(x, ZN)) - 0.3)
        for g, d in ((-XE, 6.72), (7.98, -XA)):
            lisse_(g, d, 1.17, 0.26, BR, 0.07, 0.27)
        lisse_(-XE, -XA, 8.72, 0.34, BC, 0.08, 0.30)
        lisse_(-XM - 3.0, -XM + 3.0, 11.7, 0.30, BC, 0.08, 0.30)
        montant(-XM, 8.8, 11.7, 0.34)
        montant(-XM, 14.4, hm(XM, ZN) - 0.4, 0.38, BC)
        for s in (-1, 1):
            lien((-XM + s * 4.4, 8.9), (-XM + s * 0.25, 11.4), 0.10 * s, 0.26)
            lien((-XM + s * 2.3, 11.85), (-XM + s * 0.95, 13.7), -0.08 * s, 0.22)
        for x, y, l, h in ((-12.75, 5.6, 1.0, 2.2), (-10.75, 5.6, 0.95, 1.95), (-6.4, 5.9, 1.05, 2.1), (-2.2, 6.0, 1.25, 2.3), (2.6, 6.0, 1.25, 2.3), (-7.35, 1.05, 0.95, 1.85), (XM, 12.3, 1.0, 1.75)):
            baie(-x, y, l, h, fleurs=y > 1.1, ouverts=x in (-2.2, 2.6))
        for x in (2.7, -2.2, -11.9):
            baie(-x, 1.35, 1.15, 2.1, volets=True, fleurs=True)
    # ouest : mur de la cheminée, au-dessus du porche
    with a(XO, 0, 0, -PI / 2):
        crepi(ZA, ZS, lambda u: hc(XO, u) - 0.08)
        soubassement(ZA, ZS - 0.3)
        for z in (-1.9, 0.55, 2.95):
            montant(z, 1.26, 4.0)
            montant(z, 4.3, hc(XO, z) - 0.3)
        lisse_(ZA, ZS, 1.17, 0.26, BR, 0.07, 0.27)
        lisse_(ZA, ZS - 0.2, 8.6, 0.30, BC)
        lien((-1.75, 4.5), (0.35, 8.4), 0.08)
        porte_haute(1.75, 4.32)
        baie(-0.7, 1.4, 1.15, 2.1, volets=True, fleurs=True)
    # aile de l'escalier : devant, puis côté
    with a(0, 0, ZA):
        crepi(XA, XO, lambda u: 11.62)
        soubassement(XA + 0.3, XO)
        for x in (-14.3, -12.85, -10.95, -9.45):
            montant(x, 1.26, 11.5)
        for y in (1.17, 3.95, 8.35, 11.4):
            lisse_(XA, XO, y, 0.30 if y > 2 else 0.26, BC if y > 8 else BR)
        for g, d in ((-12.75, -11.05), ):
            lien((g, 8.55), (d, 11.2), 0.03)
            lien((d, 8.55), (g, 11.2), 0.03)
        for g, d in ((-14.2, -12.95), (-9.55, -10.85)):
            lien((g, 8.55), (d, 11.2), 0.10 if g < d else -0.10)
        baie(-11.9, 5.3, 1.2, 2.3, volets=True, fleurs=True)
        baie(-11.9, 1.3, 1.15, 2.0, fleurs=True)
    with a(XA, 0, 0, -PI / 2):
        crepi(ZN, ZA, lambda u: hw(XA, u) - 0.08, plus=[ZW], eclats=((-12.1, 6.2, 1.1, 1.3), (-7.6, 2.55, 1.35, 1.0)))
        soubassement(ZN + 0.3, ZA - 0.3)
        for z in (-13.0, -11.3, -8.85, -6.4):
            montant(z, 1.26, 4.1)
            montant(z, 5.3, hw(XA, z) - 0.3)
        lisse_(ZN, ZA, 1.17, 0.26, BR, 0.07, 0.27)
        lisse_(ZN, ZA, 8.75, 0.32, BC, 0.08, 0.30)
        montant(ZW, 8.8, hw(XA, ZW) - 0.4, 0.34, BC)
        lien((-11.0, 8.95), (-7.5, 12.2), 0.07, 0.26)
        for z, l, h in ((-10.1, 1.3, 2.5), (-7.6, 1.15, 2.4)):
            baie(z, 5.55, l, h, fleurs=True)
        baie(-10.1, 1.35, 1.15, 2.1, volets=True, fleurs=True)
    for x, z in ((XO, ZS), (XE, ZS), (XE, ZN), (XA, ZN), (XA, ZA)):
        angle(x, z, y1=11.2 if (x, z) == (XA, ZA) else YE if z == ZS else EG - 0.25)
        if z == ZS:  # au sud, le poteau de l'étage avance avec lui
            with a(0, 0, JET):
                poteau(x, z, 4.75, EG - 0.25)


def auvents():
    """Toit bas de l'arrière et de l'aile, sur consoles."""
    f = lambda e: 5.22 - 0.62 * e - 0.10 * math.sin(min(1, max(0, e / 1.45)) * PI)
    hn = ho = lambda x, z: f(max(ZN - z, XA - x))
    tuiles(hn, ZN - 1.45, ZN, XA - 1.35, XE + 0.45, "z", lambda x, z: XA - x > ZN - z + 0.3, 0.44)
    tuiles(ho, XA - 1.45, XA, ZN - 1.35, ZA + 0.35, "x", lambda x, z: ZN - z > XA - x + 0.3, 0.44)
    dessous(hn, XA - 1.3, XE + 0.44, ZN - 1.44, ZN + 0.05, 8, 2)
    dessous(ho, XA - 1.44, XA + 0.05, ZN - 1.3, ZA + 0.34, 2, 5)
    balaye([(XA - 1.4, f(1.4) - 0.16, ZN - 1.38), (XE + 0.45, f(1.4) - 0.16, ZN - 1.38)], 0.16, 0.24, c=BC, cote=(0, 0, 1), ch=0.03, pas=0.9)
    balaye([(XA - 1.38, f(1.4) - 0.16, ZN - 1.4), (XA - 1.38, f(1.4) - 0.16, ZA + 0.35)], 0.16, 0.24, c=BC, cote=(1, 0, 0), ch=0.03, pas=0.9)
    for i in range(5):
        e0, e1 = 1.5 - i * 0.29, 1.5 - (i + 1) * 0.29 - 0.05
        balaye([(XA - e0, f(e0) + 0.10, ZN - e0), (XA - e1, f(e1) + 0.13, ZN - e1)], 0.34, 0.10, "tuile", BLEU, unit(V(1, 0, -1)), 0.035, pas=9)
    for x in (5.2, 1.0, -3.9, -8.4, -12.6):
        with a(x, 0, ZN, PI):
            arc((0, 2.95, 0.12), (0, f(1.2) - 0.30, 1.2), None, (1, 0, 0), 0.20, 0.22, 9, c=BR)
            balaye([(0, 2.7, 0.12), (0, 5.0, 0.12)], 0.24, 0.20, c=BR, cote=(1, 0, 0), ch=0.03)
    for z in (-12.6, -9.0, -6.2):
        with a(XA, 0, z, -PI / 2):
            arc((0, 2.95, 0.12), (0, f(1.2) - 0.30, 1.2), None, (1, 0, 0), 0.20, 0.22, 9, c=BR)
            balaye([(0, 2.7, 0.12), (0, 5.0, 0.12)], 0.24, 0.20, c=BR, cote=(1, 0, 0), ch=0.03)


def souche(x0, x1, z0, z1, haut, epaule):
    """Cheminée de moellons : pied large, épaule, conduit, couronne et mitrons."""
    y, k = COUR - 0.06, 0
    xm, zm, a0, b0 = (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2
    for y0, y1, w, d in ((COUR, epaule + 0.2, a0 - 0.07, b0 - 0.07), (epaule, haut - 0.05, a0 * 0.82 - 0.07, b0 * 0.74 - 0.07)):
        K_.boite(xm - w, xm + w, y0, y1, zm - d, zm + d, "enduit", MORTIER, fil=1, ch=0.02, pas=9)
    while y < haut - 0.05:
        h = min(rd.uniform(0.36, 0.54), haut - y)
        t = min(1, max(0, (y - epaule) / 1.3))
        w, d = a0 * (1 - 0.18 * t), b0 * (1 - 0.26 * t)
        e = lambda: rd.uniform(-0.05, 0.05)
        p = rd.uniform(-0.25, 0.25)
        if k % 2:
            g, h_ = w * (p - 0.34), w * (p + 0.34)
            bl = [(-w + e(), g, -d + e(), d + e()), (g, h_, -d + e(), d + e()), (h_, w + e(), -d + e(), d + e())]
        else:
            bl = [(-w + e(), w + e(), -d + e(), d * p), (-w + e(), w * p, d * p, d + e()), (w * p, w + e(), d * p, d + e())]
        for g, r, f, b in bl:
            bloc(xm + g + 0.012, xm + r - 0.012, y + 0.012, y + h - 0.012, zm + f + 0.012, zm + b - 0.012, use=0.045, bouge=0.028)
        y, k = y + h, k + 1
    w, d = a0 * 0.82, b0 * 0.74
    for y0, y1, e in ((haut, haut + 0.16, 0.10), (haut + 0.16, haut + 0.46, 0.24), (haut + 0.46, haut + 0.60, 0.05)):
        boite(xm - w - e, xm + w + e, y0 + 0.004, y1 - 0.004, zm - d - e, zm + d + e, "pierre", PI2, fil=2, ch=0.055, pas=0.6)
    for s, r, h in ((-1, 0.20, 0.62), (1, 0.17, 0.44)):
        tour([(r, 0), (r * 1.1, 0.06), (r, 0.12), (r * 0.94, h - 0.12), (r * 1.18, h - 0.08), (r * 1.18, h), (r * 0.8, h), (r * 0.76, h - 0.2), (0, h - 0.2)], 14, "pierre", (0.60, 0.44, 0.38), O=(xm, haut + 0.58, zm + s * d * 0.45))
    bute(x0, x1, COUR, haut, z0, z1)


# ---------------------------------------------------------------- la chope
def bulle(x, y, z, rx, ry, rz, mat="uni", c=(0.98, 0.93, 0.82), nu=16, nv=10):
    P, N, C = [], [], []
    for j in range(nv + 1):
        for i in range(nu + 1):
            t, f = i / nu * PI - PI / 2, j / nv * PI - PI / 2
            n = V(math.cos(f) * math.sin(t), math.sin(f), math.cos(f) * math.cos(t))
            P.append(V(x, y, z) + n * V(rx, ry, rz))
            N.append(n / V(rx, ry, rz))
            C.append(np.array(c) * (0.86 + 0.14 * (n[1] * 0.5 + 0.5)))
    F = mailles(nv, nu)
    S.ajoute(mat, P, N, np.zeros((len(P), 2)), np.clip(C, 0, 1), F)


def chope_relief(prof=1.0, fin=1.0):
    """Chope de bière en demi-relief : corps à pans dorés, mousse, anse, laurier. Haute de 2,3 m, large de 1,9 ; prof : épaisseur."""
    R, B, H = 0.70, -1.12, 1.52
    nu, nv = round(48 * fin), round(18 * fin)
    pans = 5
    P, C = [], []
    for j in range(nv + 1):
        for i in range(nu + 1):
            v, f = j / nv, i / nu * PI - PI / 2
            q = (f / PI + 0.5) * pans
            w = abs(q - math.floor(q) - 0.5) * 2
            k = max(w, abs(v - 0.5) * 2.05 if w < 0.9 else 1)
            m = 1 - min(1, max(0, (k - 0.62) / 0.22))
            r = R * (1 + 0.02 * math.cos(v * PI * 2)) - 0.045 * m * m * (3 - 2 * m)
            P.append((r * math.sin(f), B + 0.14 + v * H, r * math.cos(f) * 0.72 * prof))
            C.append(np.array((0.98, 0.72, 0.16)) * (1 - m) + np.array((0.86, 0.42 + 0.16 * v, 0.02)) * m)
    G = np.array(P).reshape(nv + 1, nu + 1, 3)
    N = np.cross(np.gradient(G, axis=1), np.gradient(G, axis=0)).reshape(-1, 3)
    F = mailles(nv, nu)
    S.ajoute("uni", P, N, np.zeros((len(P), 2)), np.clip(C, 0, 1), F)
    n = round(20 * fin)
    for y, r, e in ((B + 0.10, 0.76, 0.10), (B + H + 0.10, 0.73, 0.06)):
        tube([(r * math.sin(t), y, r * math.cos(t) * 0.72 * prof) for t in np.linspace(-PI / 2, PI / 2, n)], e if prof > 0.5 else e * 0.6, 8, "uni", (0.90, 0.82, 0.68), bouts=False)
    e = 0.115 if prof > 0.5 else 0.06
    tube(lisse([(0.64, 0.30, 0.16 * prof), (0.98, 0.36, 0.18 * prof), (1.18, 0.10, 0.18 * prof), (1.16, -0.44, 0.18 * prof), (0.94, -0.76, 0.18 * prof), (0.64, -0.70, 0.16 * prof)], 5), e, 9, "uni", (0.90, 0.82, 0.68), bouts=False)
    for x, y, z, rx, ry, rz in ((0, 0.62, 0.10, 0.80, 0.26, 0.52), (-0.50, 0.80, 0.12, 0.40, 0.34, 0.42), (0.02, 0.98, 0.10, 0.48, 0.40, 0.44), (0.50, 0.80, 0.12, 0.38, 0.32, 0.42), (-0.24, 0.72, 0.30, 0.36, 0.28, 0.34), (0.30, 0.70, 0.30, 0.38, 0.27, 0.34), (-0.46, 0.38, 0.34, 0.17, 0.34, 0.19), (-0.18, 0.46, 0.42, 0.14, 0.22, 0.15), (0.34, 0.46, 0.40, 0.16, 0.18, 0.16)):
        bulle(x, y, z * prof, rx, ry, rz * prof, nu=round(16 * fin), nv=round(10 * fin))


def laurier(R, a0, a1, s, taille=0.34, e=0.05):
    """Rameau en arc : s = ±1 selon le côté."""
    n = 6
    pt = lambda t: V(s * R * math.cos(t), R * math.sin(t), e)
    tube([pt(a0 + (a1 - a0) * i / 10) for i in range(11)], 0.022, 5, "uni", OLIVE)
    for i in range(n):
        t = a0 + (a1 - a0) * (i + 0.7) / n
        d = unit(pt(t + 0.01) - pt(t))
        o = unit(pt(t) * V(1, 1, 0))
        for c in (-1, 1):
            u = unit(d + o * c * 0.75)
            w = np.cross(V(0, 0, 1), u)
            l = taille * (1 - 0.06 * i)
            p = pt(t) + u * 0.02
            c0 = np.array(OR if (i + (c > 0)) % 3 else (0.62, 0.62, 0.22))
            P = [p, p + u * l * 0.5 + w * l * 0.2, p + u * l, p + u * l * 0.5 - w * l * 0.2, p + u * l * 0.5 + V(0, 0, 0.05)]
            S.ajoute("uni", P, [(0, 0, 1), unit(w + V(0, 0, 1)), unit(u * 0.5 + V(0, 0, 1)), unit(-w + V(0, 0, 1)), (0, 0, 1)], np.zeros((5, 2)), [c0 * 0.8, c0 * 0.85, c0, c0 * 0.85, np.clip(c0 * 1.15, 0, 1)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)])


def medaillon():
    R = 2.35
    with a(XM, 8.55, ZS + JET + 0.20):
        for i in range(9):  # fond de planches sombres
            x0, x1 = -R + i * 2 * R / 9, -R + (i + 1) * 2 * R / 9
            f = lambda x: math.sqrt(max(0.0, (R - 0.1) ** 2 - x * x))
            X = np.linspace(x0 + 0.006, x1 - 0.006, 6)
            contour([(x, -f(x)) for x in X] + [(x, f(x)) for x in X[::-1]], (0, 0, -0.1), (1, 0, 0), (0, 1, 0), 0.16, "bois", (0.40, 0.38, 0.42), 0.012, fil=1)
        for i in range(8):
            t0, t1 = (i + 0.25) / 8 * math.tau + 0.006, (i + 1.25) / 8 * math.tau - 0.006
            balaye([(R * math.cos(t), R * math.sin(t), 0.06) for t in np.linspace(t0, t1, 9)], 0.42, 0.44, c=BC, cote=(0, 0, 1), ch=0.06, libre=0.004)
            balaye([((R - 0.27) * math.cos(t), (R - 0.27) * math.sin(t), 0.08) for t in np.linspace(t0, t1, 9)], 0.16, 0.12, c=BF, cote=(0, 0, 1), ch=0.03, libre=0.002)
        with a(-0.10, -0.08, 0.06, k=1.08):
            chope_relief()
        for s in (-1, 1):
            laurier(1.68, -1.05, 0.62, s, 0.42, 0.10)


def enseigne(x, y, z):
    """Panneau pendu à sa perche, chope en relief des deux côtés."""
    F = [(-0.78, 0.95), (0.78, 0.95), (0.86, 0.80), (0.80, -0.62), (0.46, -0.92), (0, -1.28), (-0.46, -0.92), (-0.80, -0.62), (-0.86, 0.80)]
    for cap in (0, PI):
        with a(x, y, z, cap):
            contour(F, (0, 0, 0), (1, 0, 0), (0, 1, 0), 0.07, "bois", (0.50, 0.42, 0.40), 0.02)
            for p, q in zip(F, F[1:] + F[:1]):
                balaye([(p[0], p[1], 0.05), (q[0], q[1], 0.05)], 0.14, 0.14, c=BC, cote=(0, 0, 1), ch=0.025, pas=9)
            with a(-0.06, -0.02, 0.07, k=0.52):
                chope_relief(0.45, 0.6)
            for s in (-1, 1):
                laurier(0.70, -1.25, 0.10, s, 0.20, 0.10)


def etendard(x, y, z, cap=0.0, l=1.25, h=2.9):
    """Bannière bleue à liseré, chope brodée ; pend d'une hampe."""
    f = lambda u, v: 0.05 * math.sin(u * 7 + 0.6) * (0.3 + v) + 0.03 * math.sin(u * 13 + v * 3) * v
    bas = lambda u: h - 0.55 * abs(2 * u - 1)
    pt = lambda u, v, e=0.0: V((u - 0.5) * l, -v * bas(u), f(u, v) + e)
    with a(x, y, z, cap):
        for s, k in ((0, 1.0), (1, 0.7)):
            U, W = np.linspace(0, 1, 13), np.linspace(0, 1, 11)
            P = [pt(u, w, -0.012 * s) for w in W for u in U]
            C = [np.array((0.10, 0.22, 0.52)) * k * (0.9 + 0.5 * f(u, w) / 0.08 * 0.2) for w in W for u in U]
            S.ajoute("toile", P, [unit(V(-(f(u + 0.01, w) - f(u - 0.01, w)) / 0.02 / l, 0, 1)) * (1 - 2 * s) for w in W for u in U], np.zeros((len(P), 2)), np.clip(C, 0, 1),
                     mailles(10, 12))
        bord = [(0.045, w) for w in np.linspace(0, 0.955, 9)] + [(u, 0.955) for u in np.linspace(0.045, 0.955, 13)[1:-1]] + [(0.955, w) for w in np.linspace(0.955, 0, 9)]
        balaye([pt(u, w, 0.012) for u, w in bord], 0.012, 0.075, "toile", (0.88, 0.76, 0.48), (0, 0, 1), 0.003, libre=0)
        with a(-0.03, -h * 0.46, 0.03, k=0.40):
            chope_relief(0.16, 0.5)
        with a(0, -h * 0.47, 0.03):
            for s in (-1, 1):
                laurier(0.46, -1.35, 0.25, s, 0.17, 0.03)
        balaye([(-l / 2 - 0.28, 0.05, 0), (l / 2 + 0.28, 0.05, 0)], 0.13, 0.13, c=BC, ch=0.04, cote=(0, 0, 1), pas=0.5)
        for u in (0.06, 0.94):
            balaye([((u - 0.5) * l, 0.13, 0), ((u - 0.5) * l, -0.10, 0.0)], 0.12, 0.17, "toile", (0.88, 0.76, 0.48), (1, 0, 0), 0.03, pas=9)


def fanions(p, q, n, creux_=0.35):
    p, q = V(*p), V(*q)
    pt = lambda t: p + (q - p) * t - Y * creux_ * 4 * t * (1 - t)
    tube([pt(i / 14) for i in range(15)], 0.014, 5, "toile", (0.60, 0.50, 0.36), bouts=False)
    d = unit((q - p) * V(1, 0, 1))
    N = np.cross(d, Y)
    for i in range(n):
        m = pt((i + 0.5) / n)
        c = [(0.90, 0.84, 0.70), (0.16, 0.30, 0.62), (0.92, 0.70, 0.30)][i % 3]
        t = N * rd.uniform(-0.07, 0.07)
        for s in (1, -1):
            S.ajoute("toile", [m - d * 0.15 + N * 0.004 * s, m + d * 0.15 + N * 0.004 * s, m - Y * 0.36 + t + N * 0.004 * s], [N * s] * 3, np.zeros((3, 2)), c, [(0, 1, 2)])


# ---------------------------------------------------------------- entrée, porche, terrasses
def entree():
    """Encadrement qui traverse le mur : piédroits, linteau de chêne, imposte en éventail. Vu de la salle et de dehors."""
    for s in (-1, 1):
        y, k = 0.0, 0
        while y < HP - 0.01:
            h = min(0.40, HP - y)
            l = 0.40 if k % 2 else 0.28
            boite(*sorted((XP + s * LP, XP + s * (LP + l))), y + 0.005, y + h - 0.005, Z1 - 0.07, ZS + (0.24 if k % 2 else 0.21), "pierre", PI2, fil=2, ch=0.028, pas=9)
            y, k = y + h, k + 1
    balaye([(XP - LP - 0.34, HP + 0.12, (Z1 + ZS) / 2), (XP + LP + 0.34, HP + 0.12, (Z1 + ZS) / 2)], 0.66, 0.24, c=BC, cote=(0, 0, 1), ch=0.03, pas=0.4)
    n = 11
    for i in range(n):
        t = (i + 0.5) / n * PI
        d = V(math.cos(t), math.sin(t), 0)
        m = V(XP, YA - 0.08, 0) + d * (RA + 0.15)
        balaye([m + V(0, 0, Z1 - 0.07), m + V(0, 0, ZS + 0.23)], 0.30, 0.30, "pierre", PI2, d, 0.026, pas=9)
    z = Z1 + 0.22
    for i in range(1, 8):
        t = i / 8 * PI
        balaye([(XP + 0.2 * math.cos(t), HP + 0.24 + 0.2 * math.sin(t), z), (XP + RA * 1.02 * math.cos(t), YA - 0.08 + RA * 1.02 * math.sin(t), z)], 0.024, 0.03, "fer", (0.45, 0.4, 0.4), (0, 0, 1), 0.005, pas=9, bouts=False)
    for r in (0.2, 0.52):
        tube([(XP + r * math.cos(t), HP + 0.24 + r * math.sin(t), z) for t in np.linspace(0, PI, 15)], 0.013, 6, bouts=False)
    boite(XP - LP, XP + LP, -0.17, 0.0, Z1 - 0.03, ZS + 0.02, "pierre", PI2, fil=0, ch=0.02, pas=9)
    for (y0, y1), l, z in (((-0.34, -0.17), 2.05, ZS + 1.56), ((-0.17, 0.0), 1.65, ZS + 1.15)):
        X = np.cumsum([0] + [rd.uniform(0.7, 1.3) for _ in range(4)])
        X = XP - l + X / X[-1] * 2 * l
        for g, d in zip(X, X[1:]):
            boite(g + 0.005, d - 0.005, y0, y1 - 0.004, ZS - 0.02, z + rd.uniform(-0.03, 0.05), "pierre", PI2, fil=0, ch=0.04, pas=9)
        bute(XP - l, XP + l, COUR, y1, ZS, z, "marche")
    # vitres de l'imposte, vues de dehors seulement
    P = [(XP, HP + 0.21, Z1 + 0.2)] + [(XP + 0.86 * math.cos(t), max(HP + 0.2, YA - 0.08 + 0.86 * math.sin(t)), Z1 + 0.2) for t in np.linspace(0, PI, 17)]
    carreaux(P, XP, 1.6)


def porche():
    """Auvent de l'entrée, à sourcil (l'arc au-dessus de la porte)."""
    L, F = 3.35, 2.15
    bosse = lambda x: 0.80 * math.cos(min(1, abs(x - XP) / 2.0) * PI / 2) ** 2
    h = lambda x, z: (lambda e: 4.78 - 1.22 * e ** 0.85 + bosse(x) * (0.25 + 0.75 * e))(min(1.05, max(0, (z - ZS) / F)))
    tuiles(h, ZS + F, ZS + 0.02, XP - L, XP + L, "z", None, 0.42, (0.36, 0.58))
    dessous(h, XP - L + 0.02, XP + L - 0.02, ZS, ZS + F - 0.02, 22, 3, 0.10)
    X = np.linspace(XP - L - 0.06, XP + L + 0.06, 31)
    rive([(x, h(x, ZS + F) - 0.15, ZS + F + 0.02) for x in X], (0, 0, 1), BC, 0.24, 0.34)
    boite(XP - 0.24, XP + 0.24, h(XP, ZS + F) - 0.42, h(XP, ZS + F) + 0.20, ZS + F - 0.1, ZS + F + 0.24, c=BC, fil=1, ch=0.05)
    for s in (-1, 1):
        rive([(XP + s * L, h(XP + s * L, z) - 0.14, z) for z in np.linspace(ZS, ZS + F + 0.1, 6)], (1, 0, 0), BR, 0.20, 0.30)
        x, z = XP + s * 2.45, ZS + 1.72
        for y0, y1, e in ((COUR - 0.05, 0.08, 0.80), (0.08, 0.40, 0.64)):
            boite(x - e / 2, x + e / 2, y0, y1 - 0.004, z - e / 2, z + e / 2, "pierre", PI2, fil=1, ch=0.06, pas=9)
        balaye([(x, 0.4, z), (x, 3.12, z)], 0.36, 0.36, c=BR, cote=(1, 0, 0), ch=0.04, pas=0.6, libre=0.008)
        balaye([(x, 3.02, z - 0.02), (x, 3.18, z - 0.02)], 0.56, 0.56, c=BC, cote=(1, 0, 0), ch=0.045, pas=9)
        balaye([(x, 3.22, ZS), (x, 3.22, ZS + F + 0.12)], 0.26, 0.28, c=BR, cote=(1, 0, 0), ch=0.035, pas=0.7)
        arc((x - s * 0.16, 2.35, z), (x - s * 0.95, 3.16, z), None, (0, 0, 1), 0.18, 0.20, 9, c=BC)
        arc((x + s * 0.02, 2.35, z - 0.18), (x + s * 0.02, 3.10, z - 0.95), None, (1, 0, 0), 0.18, 0.20, 9, c=BC)
        bute(x - 0.34, x + 0.34, COUR, 0.4, z - 0.34, z + 0.34)
        bute(x - 0.18, x + 0.18, 0.4, 3.1, z - 0.18, z + 0.18, "fin")
        with a(x, 0, z):
            applique(0, 2.72, 0.18)
        with a(0, 0, ZS):
            applique(XM + s * 6.55, 3.95, 0.16)
    balaye([(XP - L + 0.3, 3.20, ZS + 1.72), (XP + L - 0.3, 3.20, ZS + 1.72)], 0.30, 0.32, c=BR, cote=(0, 0, 1), ch=0.04, pas=0.8)
    for x in np.linspace(XP - 1.5, XP + 1.5, 5):
        balaye([(x, 3.36, ZS + 1.4), (x, 3.36, ZS + F)], 0.20, 0.22, c=BC, cote=(1, 0, 0), ch=0.04, pas=9)


def plancher(x0, x1, z0, z1, y=0.0, bord=True):
    """Terrasse de bois sur une bordure de pierre."""
    planches(x0, x1, z0, z1, y - 0.03, Y, BR, 0.27, 0.03, "z")
    if bord:
        for p, q in (((x0, z1), (x1, z1)), ((x1, z1), (x1, z0)), ((x1, z0), (x0, z0)), ((x0, z0), (x0, z1))):
            p, q = V(p[0], 0, p[1]), V(q[0], 0, q[1])
            L = np.linalg.norm(q - p)
            d = (q - p) / L
            n = V(-d[2], 0, d[0]) * -1
            s = 0.0
            while s < L - 0.05:
                e = min(rd.uniform(0.5, 1.0), L - s)
                m = [p + d * (s + 0.008), p + d * (s + e - 0.008)]
                l_ = np.abs(np.cross(Y, d)) * hz.uniform(0.15, 0.20)
                b, f = np.minimum(*m) - l_, np.maximum(*m) + l_
                bloc(b[0], f[0], COUR - 0.06, COUR + 0.34 - hz.uniform(0, 0.02), b[2], f[2], use=0.05, bouge=0.03)
                s += e
        bute(x0, x1, COUR, y, z0, z1, "marche")


def marche(x0, x1, z):
    """Accès d'une terrasse : large marche de pierre entre deux bornes à lanterne."""
    X = np.linspace(x0, x1, 4) + np.array([0, rd.uniform(-0.12, 0.12), rd.uniform(-0.12, 0.12), 0])
    for g, d in zip(X, X[1:]):
        boite(g + 0.005, d - 0.005, COUR - 0.04, -0.17, z + 0.1, z + 0.76 + rd.uniform(-0.02, 0.03), "pierre", PI2, fil=0, ch=0.045, pas=9)
    boite(x0 - 0.03, x1 + 0.03, -0.075, 0.016, z - 0.19, z + 0.07, c=BC, fil=0, ch=0.022, pas=0.6)  # seuil : les bouts des planches
    bute(x0, x1, COUR, -0.17, z, z + 0.78, "marche")
    for x in (x0 - 0.19, x1 + 0.19):
        w = z + 0.46
        for y0, y1, e in ((COUR - 0.05, -0.06, 0.40), (-0.06, 0.26, 0.31), (0.26, 0.34, 0.42)):
            boite(x - e / 2, x + e / 2, y0, y1 - 0.004, w - e / 2, w + e / 2, "pierre", PI2, fil=1, ch=0.035, pas=9)
        pose("lanterne", x, 0.34 + 0.48 * 1.15, w, 0.3, 1.15)
        bute(x - 0.17, x + 0.17, COUR, 0.7, w - 0.17, w + 0.17)


def table_banc(x, z, cap, L=1.7):
    with a(x, 0, z, cap):
        for i in range(4):
            boite(-L / 2, L / 2, 0.70, 0.77, -0.40 + i * 0.20 + 0.004, -0.20 + i * 0.20 - 0.004, c=BC, fil=0, ch=0.018, pas=0.5)
        for s in (-1, 1):
            for k in (-1, 1):
                balaye([(s * (L / 2 - 0.22), 0, k * 0.32), (s * (L / 2 - 0.22), 0.70, k * 0.12)], 0.12, 0.12, c=BR, cote=(1, 0, 0), ch=0.02, pas=9)
            boite(s * (L / 2 - 0.22) - 0.05, s * (L / 2 - 0.22) + 0.05, 0.60, 0.70, -0.36, 0.36, c=BR, fil=2, ch=0.018)
        boite(-L / 2 + 0.2, L / 2 - 0.2, 0.28, 0.36, -0.04, 0.04, c=BR, fil=0, ch=0.014)
        for k in (-1, 1):
            boite(-L / 2, L / 2, 0.40, 0.46, k * 0.72 - 0.15, k * 0.72 + 0.15, c=BC, fil=0, ch=0.02, pas=0.5)
            for s in (-1, 1):
                boite(s * (L / 2 - 0.25) - 0.05, s * (L / 2 - 0.25) + 0.05, 0, 0.40, k * 0.72 - 0.12, k * 0.72 + 0.12, c=BR, fil=1, ch=0.018)
    c, s = abs(math.cos(cap)), abs(math.sin(cap))
    bute(x - c * L / 2 - s * 0.88, x + c * L / 2 + s * 0.88, 0, 0.77, z - s * L / 2 - c * 0.88, z + s * L / 2 + c * 0.88)


def rampe(p, q, y=0.0, **k):
    """Garde-corps rustique : lisses épaisses, poteaux trapus."""
    P, R = V(p[0], y, p[1]), V(q[0], y, q[1])
    L = np.linalg.norm(R - P)
    d = (R - P) / L
    n = max(1, round(L / 1.35))
    for i in range(n + 1):
        m = P + d * L * i / n
        balaye([m - Y * 0.05, m + Y * 0.98], 0.24, 0.24, c=BR, cote=d, ch=0.035, pas=9)
        balaye([m + Y * 0.98, m + Y * 1.08], 0.32, 0.32, c=BC, cote=d, ch=0.04, pas=9)
    c = np.cross(Y, d)
    for h, w, e in ((0.84, 0.17, 0.16), (0.48, 0.13, 0.13), (0.14, 0.13, 0.13)):
        balaye([P + Y * h, R + Y * h], w, e, c=BC if h > 0.8 else BR, cote=c, ch=0.03, pas=0.8, libre=0.010)
    e = 0.09
    bute(min(p[0], q[0]) - e, max(p[0], q[0]) + e, y, y + 1.0, min(p[1], q[1]) - e, max(p[1], q[1]) + e, "fin")


def pied(x, z, haut, y0=0.95):
    """Poteau de terrasse sur sa pile."""
    angle(x, z, y0, haut, 0.72)


def balcon(x0, x1, z0, z1, mur, y=4.06):
    planches(x0, x1, z0, z1, y, Y, BR, 0.26, 0.03, "x")
    planches(x0, x1, z0, z1, y - 0.12, -Y, BF, 0.28, 0.02, "x")
    bute(x0, x1, y - 0.3, y + 0.03, z0, z1, "sol")
    for z in np.arange(z0 + 0.3, z1, 0.8):
        balaye([(x0 - 0.12, y - 0.2, z), (x1 + 0.12, y - 0.2, z)], 0.16, 0.18, c=BF, cote=(0, 0, 1), ch=0.03, pas=1.2)
    xb = x1 if mur < 0 else x0
    balaye([(x0 - 0.2, y - 0.26, z1), (x1 + 0.2, y - 0.26, z1)], 0.30, 0.42, c=BC, cote=(0, 0, 1), ch=0.045, pas=0.8)
    balaye([(xb, y - 0.26, z0 - 0.1), (xb, y - 0.26, z1 + 0.25)], 0.30, 0.42, c=BC, cote=(1, 0, 0), ch=0.045, pas=0.8)


def ouest():
    """Porche de la cheminée, balcon au-dessus."""
    x0, x1, z0, z1 = XA + 0.05, XO, ZA, ZS + 0.25
    plancher(x0, x1, z0, z1)
    balcon(x0, x1, z0, z1, 1)
    for x, z in ((x0 + 0.1, z1 - 0.15), (x0 + 0.1, -1.0), (-11.6, z1 - 0.15)):
        pied(x, z, 3.55)
        for s in (-1, 1):
            if x > -13:
                arc((x + s * 0.18, 2.75, z), (x + s * 0.95, 3.58, z), None, (0, 0, 1), 0.18, 0.20, 8, c=BC)
            elif not (z > 0 and s > 0):
                arc((x, 2.75, z + s * 0.18), (x, 3.58, z + s * 0.95), None, (1, 0, 0), 0.18, 0.20, 8, c=BC)
    y = 4.10
    rampe((x0 + 0.08, z1 - 0.1), (x1 + 0.3, z1 - 0.1), y)
    rampe((x0 + 0.08, z1 - 0.1), (x0 + 0.08, z0 + 0.3), y)
    rampe((x0 + 0.08, -1.4), (x0 + 0.08, z0 + 0.4))
    rampe((x0 + 0.08, z1 - 0.6), (x0 + 0.08, -0.6))
    rampe((-11.2, z1 - 0.15), (x1 - 0.5, z1 - 0.15))
    marche(-13.86, -12.08, z1)
    for x, z in ((-12.4, 0.9), (-12.2, -2.6)):
        with a(x, 0, z, 0.3):
            table_ronde(0.8, simple=True)
            for t in (0.4, 2.5, 4.4):
                with a(math.sin(t) * 0.95, 0, math.cos(t) * 0.95, t + PI):
                    chaise()
        bute(x - 0.62, x + 0.62, 0, 0.76, z - 0.62, z + 0.62)
    with a(0, 0, z1 - 0.15):
        applique(x0 + 0.1, 3.0, 0.24)
        applique(-11.6, 3.0, 0.24)
    with a(x0 + 0.1, 0, -1.0, -PI / 2):
        applique(0, 3.0, 0.24)
    fanions((x0, 3.45, z1 + 0.05), (x1, 3.5, z1 + 0.05), 15)


def est():
    """Terrasse des buveurs : balcon devant, store rayé au-delà."""
    x0, x1, z0, z1, zb = XE, XE + 4.9, -8.9, ZS + 0.25, 0.35
    plancher(x0, x1, z0, z1)
    balcon(x0, x1, zb, z1, -1)
    for z in (z1 - 0.15, zb, -4.2, z0 + 0.2):
        pied(x1 - 0.12, z, 3.35 if z < 0 else 3.55)
        for s in (-1, 1):
            if (z > 3 and s > 0) or (z < -8 and s < 0):
                continue
            arc((x1 - 0.12, 2.65, z + s * 0.18), (x1 - 0.12, 3.36, z + s * 0.9), None, (1, 0, 0), 0.18, 0.20, 8, c=BC)
    y = 4.10
    rampe((x0 - 0.3, z1 - 0.1), (x1 - 0.08, z1 - 0.1), y)
    rampe((x1 - 0.08, z1 - 0.1), (x1 - 0.08, zb), y)
    rampe((x1 - 0.08, zb), (x0 + 0.2, zb), y)
    rampe((x0 + 2.2, z1 - 0.15), (x1 - 0.5, z1 - 0.15))
    rampe((x1 - 0.12, z1 - 0.6), (x1 - 0.12, zb + 0.45))
    rampe((x1 - 0.12, zb - 0.45), (x1 - 0.12, -3.75))
    rampe((x1 - 0.12, -4.65), (x1 - 0.12, z0 + 0.65))
    rampe((x1 - 0.55, z0 + 0.2), (x0 + 0.4, z0 + 0.2))
    marche(6.38, 8.06, z1)
    # store : toile creuse entre ses chevrons
    ye, yi, xe = 3.62, 4.72, x1 + 0.55
    balaye([(x1 - 0.12, 3.48, zb), (x1 - 0.12, 3.48, z0)], 0.24, 0.28, c=BC, cote=(1, 0, 0), ch=0.04, pas=0.9)
    P = lambda u, w: V(x0 + 0.1 + (xe - x0 - 0.1) * u, yi + (ye - yi) * u - 0.13 * math.sin(u * PI) * (0.55 + 0.45 * abs(math.sin(w * PI * 4))), zb - 0.12 + (z0 - 0.1 - zb) * w)
    n = 13
    for i in range(n):
        c = (0.16, 0.30, 0.60) if i in (1, 6, 11) else (0.93, 0.88, 0.76)
        for s in (1, -1):
            U, W = np.linspace(0, 1, 9), np.linspace(i / n, (i + 1) / n, 4)
            A = [P(u, w) + Y * 0.006 * s for w in W for u in U]
            S.ajoute("toile", A, [(0.22 * s, s, 0)] * len(A), np.zeros((len(A), 2)), np.array(c) * (1 if s > 0 else 0.86), mailles(3, 8))
        # lambrequin festonné
        W = np.linspace(i / n, (i + 1) / n, 7)
        A = [P(1, w) + V(0.0, -e * (0.20 + 0.10 * math.sin((w * n - i) * PI)), 0) for e in (0, 1) for w in W]
        for s in (1, -1):
            S.ajoute("toile", [p + V(0.005 * s, 0, 0) for p in A], [(s, 0, 0)] * 14, np.zeros((14, 2)), c, [t for k in range(6) for t in ((k, k + 1, k + 8), (k, k + 8, k + 7))])
    for z in np.linspace(zb - 0.15, z0 - 0.08, 5):
        balaye([(x0 + 0.05, yi - 0.26, z), (xe - 0.05, ye - 0.20, z)], 0.11, 0.13, c=BR, cote=(0, 0, 1), ch=0.02, pas=1.2)
    fanions((x1 + 0.1, 3.3, zb - 0.2), (x1 + 0.1, 3.3, -4.0), 11)
    fanions((x1 + 0.1, 3.3, -4.4), (x1 + 0.1, 3.3, z0 + 0.3), 11)
    for x, z, c in ((8.6, 2.1, 0.0), (9.0, -1.9, PI / 2), (9.0, -6.3, PI / 2)):
        table_banc(x, z, c)
    with a(x1 - 0.12, 0, 0, PI / 2):
        for z in (zb, -4.2):
            applique(-z, 2.85, 0.24)
    with a(0, 0, z1 - 0.15):
        applique(x1 - 0.12, 3.0, 0.24)
    pendue_(8.4, 4.3, -3.2, 3.2)
    # perche de l'enseigne
    p, q = V(XE - 0.2, 7.55, ZS + 0.1), V(XE + 5.6, 8.35, ZS + 0.55)
    balaye([p, q], 0.20, 0.22, c=BC, ch=0.05, pas=0.8, libre=0.012)
    tour([(0, -0.1), (0.13, -0.05), (0.16, 0.05), (0.10, 0.16), (0, 0.2)], 10, "uni", OR, O=q + V(0.1, 0.02, 0), axe=unit(q - p))
    tube([q - (q - p) * 0.12 + Y * 0.1, V(XE - 0.1, 9.0, ZS + 0.12)], 0.022, 5, "toile", (0.60, 0.50, 0.36))
    m = p + (q - p) * 0.80
    enseigne(m[0], m[1] - 1.42, m[2])
    for s in (-1, 1):
        o = p + (q - p) * (0.80 + s * 0.095)
        chaine(o - Y * 0.08, V(o[0], m[1] - 0.44, m[2]), 0.09)


def pendue_(x, haut, z, y):
    n = max(1, round((haut - y) / 0.104))
    for i in range(n):
        pose("chainon", x, haut - (i + 1) * 0.104, z, 0.2)
    pose("lanterne", x, haut - n * 0.104 + 0.012, z, 0.2, 1.3)


def lucarne(x, zf=2.35, w=0.86):
    """Lucarne à capuche ronde sur le grand toit."""
    y0, y1 = hc(x, zf) - 0.15, hc(x, zf) + 1.25
    f = lambda u: y1 + 0.62 * math.cos(min(1, abs(u) / (w + 0.42)) * PI / 2) ** 1.3
    with a(x, 0, zf):
        crepi(-w, w, lambda u: f(u) - 0.05, lambda u: y0, 7)
        baie(0, y0 + 0.42, 0.78, 1.25, barres=2)
        for s in (-1, 1):
            montant(s * w, y0, y1 + 0.1, 0.24, BR, 0.02)
        rive([(u, f(u) - 0.02, 0.36) for u in np.linspace(-w - 0.42, w + 0.42, 17)], (0, 0, 1), BC, 0.20, 0.26)
        boite(-0.14, 0.14, f(0) - 0.22, f(0) + 0.22, 0.26, 0.56, c=BC, fil=1, ch=0.04)
    for s in (-1, 1):  # joues
        n = 9
        P = [(x + s * w, min(y1 + 0.2, hc(x, z) - 0.1) if k == 0 else y1 + 0.2, z) for k in (0, 1) for z in np.linspace(zf, zf - 4.2, n + 1)]
        S.ajoute("tuile", P, [(s, 0, 0)] * len(P), [(p[2], p[1]) for p in P], np.array(BLEU) * 0.8, mailles(1, n))
    h = lambda u, z: f(u - x) + 0.02
    tuiles_capuche(x, w + 0.42, h, zf + 0.42)


def tuiles_capuche(x, L, h, zf):
    """Ardoises dans le sens de la pente du dôme, coupées où le toit les recouvre."""
    X = np.linspace(-L, L, 13)
    z = zf
    while z > zf - 5:
        e = rd.uniform(0.42, 0.52)
        for g, d in zip(X, X[1:]):
            m = (g + d) / 2
            if max(hc(x + m, z - e * 0.7), hm(x + m, z - e * 0.7)) > h(x + m, z) + 0.06:
                continue
            k = 0.05
            Q = [(x + g + 0.005, h(x + g, z) + 0.05, z), (x + d - 0.005, h(x + d, z) + 0.05, z), (x + d - 0.005, h(x + d, z), z - e - k), (x + g + 0.005, h(x + g, z), z - e - k)]
            s = (h(x + d, z) - h(x + g, z)) / (d - g)
            carreau(Q, (-s, 1, 0.1), "tuile", BLEU, 0.05, 0.024, bombe=0.16)
        z -= e


def pave(x0, x1, z0, z1, garde_):
    """Dalles irrégulières ; garde_(x, z) : part de dalles gardées à cet endroit."""
    z = z0
    while z < z1 - 0.05:
        h = rd.uniform(0.42, 0.66)
        x = x0 - rd.uniform(0, 0.4)
        while x < x1:
            w = rd.uniform(0.45, 0.95)
            g, d = max(x, x0), min(x + w, x1)
            x += w
            m = ((g + d) / 2, z + h / 2)
            if d - g < 0.2 or rd.random() > garde_(*m):
                continue
            j = lambda: rd.uniform(0.015, 0.055)
            carreau([(g + j(), COUR - 0.03, z + h - j()), (d - j(), COUR - 0.03, z + h - j()), (d - j(), COUR - 0.03, z + j()), (g + j(), COUR - 0.03, z + j())], Y, "dalle", (0.86, 0.80, 0.74), rd.uniform(0.02, 0.04), 0.035, bombe=0.35)
        z += h


def abords():
    """Sol : allée de dalles, pierres du pourtour, herbe."""
    n, R = 60, 42.0
    U = np.linspace(-1, 1, n + 1)
    X, Z = np.meshgrid(-2 + U * R, 6 + U * R)
    X, Z = X.ravel(), Z.ravel()
    C = []
    for x, z in zip(X, Z):
        d = max(XA - x, x - XE - 5, ZN - z, z - ZS - 0.5, 0)
        t = min(1, d / 3.2 + 0.25 * math.sin(x * 1.7) * math.sin(z * 1.3))
        al = min(1, max(0, (abs(x - XP) - 1.8) / 1.6)) if z > ZS else 1
        t = max(0, min(t, al))
        k = 1 + 0.10 * math.sin(x * 0.9 + z * 0.4) * math.sin(z * 0.7 - x * 0.3)
        C.append((np.array((0.44, 0.37, 0.25)) * (1 - t) + np.array((0.38, 0.47, 0.19)) * t) * k)
    F = mailles(n, n)
    S.ajoute("terre", np.column_stack([X, np.full(len(X), COUR - 0.03), Z]), [(0, 1, 0)] * len(X), np.zeros((len(X), 2)), C, F)

    pave(XP - 2.0, XP + 2.0, ZS + 1.4, 34, lambda x, z: (0.97 if abs(x - XP) < 1.4 else 0.6) * min(1, (36 - z) / 6))
    # devant la maison : du perron, un chemin mène aux marches de chaque terrasse
    chemin = lambda x, z: 6.0 < z < 7.35 and -13.9 < x < 8.1 or z <= 6.0 and (-13.9 < x < -12.05 or 6.35 < x < 8.1)
    pave(XA - 1.0, XE + 5.8, ZS + 0.3, ZS + 3.4, lambda x, z: 0 if abs(x - XP) < 2.0 else 1 if chemin(x, z) else 0.6 if z < ZS + 1.6 else 0.12)
    pave(XA - 1.6, XE + 1.2, ZN - 1.8, ZN, lambda x, z: 0.7 if z > ZN - 1.1 else 0.35)
    e = 1.0
    X0_, X1_, Z0_, Z1_ = -26, 23, -25, 40
    for b in ((X0_ - e, X0_, Z0_ - e, Z1_ + e), (X1_, X1_ + e, Z0_ - e, Z1_ + e), (X0_ - e, X1_ + e, Z0_ - e, Z0_), (X0_ - e, X1_ + e, Z1_, Z1_ + e)):
        bute(b[0], b[1], COUR, 6, b[2], b[3], "borne")


def objets():
    def fut_(x, z, k=1.25, cap=None):
        pose("tonneau", x, COUR, z, rd.uniform(0, 6) if cap is None else cap, k)
        bute(x - 0.42 * k, x + 0.42 * k, COUR, COUR + 0.8 * k, z - 0.42 * k, z + 0.42 * k)
    for x, z in ((-9.4, 5.15), (-10.45, 5.42), (5.9, 5.42), (9.0, 5.42), (-13.2, -15.0), (-11.9, -15.1), (3.9, -14.6), (5.0, -14.7), (7.3, -13.1)):
        fut_(x, z)
    for x, z, l, c in ((9.95, 5.3, 0.8, 0.15), (-11.5, 5.2, 0.75, -0.1), (0.2, -14.5, 0.9, 0.05), (-4.6, -14.5, 0.8, -0.1), (-15.7, -8.6, 0.8, 1.5), (8.6, -12.9, 0.8, 0.3)):
        with a(x, COUR, z, c):
            caisse(l, l * 0.75, l * 0.75)
        bute(x - l * 0.55, x + l * 0.55, COUR, COUR + l * 0.75, z - l * 0.5, z + l * 0.5)
    with a(-9.0, COUR, -14.35, PI):
        for i in range(24):  # bûches sous l'auvent
            r = 0.11
            tube([((i % 8 - 3.5) * 0.235 + (i // 8 % 2) * 0.11, 0.11 + i // 8 * 0.20, 0), ((i % 8 - 3.5) * 0.235 + (i // 8 % 2) * 0.11 + 0.01, 0.11 + i // 8 * 0.20, 0.62)], r, 7, "bois", BF, cb=BC, ech=2)
    bute(-10.1, -7.9, COUR, 0.4, -15.0, ZN)
    etendard(-8.35, 5.05, ZS + 0.92)
    etendard(5.05, 5.05, ZS + 0.92)
    for x in (-8.35, 5.05):
        for s in (-1, 1):
            balaye([(x + s * 0.62, 5.12, ZS), (x + s * 0.62, 5.10, ZS + 1.0)], 0.09, 0.10, c=BR, cote=(1, 0, 0), ch=0.02, pas=9)
    with a(0, 0, ZN, PI):
        applique(8.55, 3.55, 0.16)
        applique(-1.0, 3.55, 0.16)
    lierre([(XE - 0.5, 8.3, ZS + JET + 0.1), (XE - 0.9, 8.4, ZS + JET + 0.1), (3.9, 8.4, ZS + JET + 0.1)], 14, (0, 0, 1), 1.3, dens=0.7)
    lierre([(XO + 0.02, 7.9, 2.9), (XO + 0.02, 8.2, 1.4), (XO, 8.3, 0.0)], 14, (-1, 0, 0), 1.8, dens=0.7)
    lierre([(XA + 0.5, 11.2, ZA + 0.1), (XA + 1.6, 11.25, ZA + 0.1)], 16, (0, 0, 1), 3.2, dens=0.7)
    lierre([(XA - 0.1, 8.6, -12.9), (XA - 0.1, 8.7, -11.6)], 12, (-1, 0, 0), 2.6, dens=0.7)


def batir_dehors():
    rd.seed(7)
    Q_.pose, Q_.bute = pose, bute
    entree()
    S.lots = {f"seuil-{k}": l for k, l in S.lots.items()}  # reste visible de la salle, porte ouverte
    facades()
    toits()
    auvents()
    souche(XO - 1.45, XO, -4.4, -2.5, 15.3, 6.2)
    souche(XE, XE + 1.3, -11.6, -10.1, 14.6, 5.6)
    for x in (XM - 6.3, XM + 6.3):
        lucarne(x)
    medaillon()
    porche()
    ouest()
    est()
    abords()
    objets()
