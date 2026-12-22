"""Bottes, mains, ceinture, métal et peau du personnage, sculptés d'après la planche du 06/12/2026 (étape 4 du renfort
de PER-001). Se pose sur le personnage de l'étape 3 (vetements.py) : squelette et pose de liaison inchangés.

Bottes : les pièces de cuir sont des contours relevés sur la vue de profil, en (z, y) dans le repère de la botte :
z = (972 − px) · 1,643 mm + 0,060 ; y = (950 − py) · 1,643 mm.
"""
import os

import bpy
import numpy as np

import atelier as A
import corps as C
import vetements as V

LEGER = False
CUIR, GOMME, LACET, LAITON, FIL_CUIR = "#a85826", "#f0d5b4", "#f2e4cd", "#cf8a38", "#e2ac6e"
ROUGE_C, PASSANT, ORANGE = "#c23a28", "#b5682f", "#dc5c2e"
PEAU, ROSE = "#f0b487", "#e07f5c"


# ---- contours ---------------------------------------------------------------------------------------------------------
def contour2d(poly, u, v):
    """Distance signée (négative dedans) des points (u, v) au polygone."""
    p = np.asarray(poly, float)
    u, v = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float))
    d, dedans = np.full(u.shape, 1e9), np.zeros(u.shape, bool)
    for a, b in zip(p, np.roll(p, -1, 0)):
        e = b - a
        t = np.clip(((u - a[0]) * e[0] + (v - a[1]) * e[1]) / max(e @ e, 1e-12), 0, 1)
        d = np.minimum(d, np.hypot(u - a[0] - t * e[0], v - a[1] - t * e[1]))
        c = (a[1] > v) != (b[1] > v)
        dedans ^= c & (u < a[0] + (v - a[1]) * e[0] / (e[1] if e[1] else 1e-12))
    return np.where(dedans, -d, d).astype(A.F32)


def arc(*pts, n=40):
    return C.courbe([(*p, 0.0) for p in pts], n)[:, :2]


# bord avant du quartier (il porte les œillets), puis aile qui redescend vers la semelle
BORD = arc((0.0490, 0.2320), (0.0500, 0.2000), (0.0505, 0.1640), (0.0640, 0.1400), (0.0820, 0.1180), (0.0868, 0.1010), n=50)
AILE = arc((0.0868, 0.1010), (0.0765, 0.0765), (0.0600, 0.0775), (0.0400, 0.0800), (0.0250, 0.0740), (0.0120, 0.0600), (0.0020, 0.0360), n=50)
QUARTIER = np.concatenate([[(-0.2, 0.30), (0.030, 0.30), (0.0400, 0.2460)], BORD, AILE, [(0.0020, 0.0), (-0.2, 0.0)]])
DOS_GARANT = arc((0.0190, 0.2600), (0.0190, 0.2000), (0.0190, 0.1480), (0.0300, 0.1210), (0.0520, 0.0990), (0.0720, 0.0890), n=50)
GARANT = np.concatenate([DOS_GARANT, [(0.0868, 0.0890), (0.12, 0.10), (0.12, 0.30), (0.0190, 0.30)]])
TALON = arc((-0.0800, 0.1440), (-0.0640, 0.1420), (-0.0430, 0.1250), (-0.0290, 0.0990), (-0.0200, 0.0690), (-0.0156, 0.0360), n=50)
CONTREFORT = np.concatenate([[(-0.2, 0.1440)], TALON, [(-0.0156, 0.0), (-0.2, 0.0)]])
OEILLETS = ((0.0340, 0.2120), (0.0335, 0.1820), (0.0345, 0.1480), (0.0490, 0.1265), (0.0680, 0.1080))


def fente(x, y, z):
    """Écart à l'ouverture de devant, vue de face (positif dans la fente) : elle s'élargit vers le haut."""
    g = A.pchip([0.118, 0.140, 0.170, 0.210, 0.250], [-0.004, 0.0215, 0.0270, 0.0320, 0.0350])
    return np.where(z > 0.0, g(y) - np.abs(x), -1.0)


# ---- semelle ------------------------------------------------------------------------------------------------------------
def semelle2d(x, z, marge=0.0):
    """Contour vu de dessus : talon rond, avant large et presque carré."""
    w = A.pchip([-0.05, -0.02, 0.02, 0.06, 0.11], [0.0655, 0.0655, 0.0680, 0.0770, 0.0810])
    ax = np.abs(x)
    za, zt = 0.1080, -0.0290
    flanc = ax - w(np.clip(z, zt, za))
    avant = ((ax / 0.0810) ** 3.4 + (np.maximum(z - za, 0) / 0.0810) ** 3.4) ** (1 / 3.4)
    arriere = np.sqrt((ax / 0.0655) ** 2.3 + (np.maximum(zt - z, 0) / 0.0590) ** 2.3 + 1e-12)
    d = np.where(z > za, (avant - 1) * 0.081, np.where(z < zt, (arriere - 1) * 0.0625, flanc))
    return d - marge


def haut_semelle(z):
    return 0.0435 + 0.0015 * A.lisse(0.09, 0.19, z) + 0.0055 * A.lisse(0.015, -0.05, z)


# crans du bord : angle autour de la botte, largeur, hauteur (peu nombreux, comme sur l'image)
CRANS = ((0.14, 0.0022, 0.0130), (0.62, 0.0026, 0.0150), (-0.50, 0.0026, 0.0150), (-0.93, 0.0018, 0.0120), (1.08, 0.0018, 0.0120), (1.55, 0.0022, 0.0130),
         (-1.55, 0.0022, 0.0130), (2.45, 0.0020, 0.0120), (-2.45, 0.0020, 0.0120), (2.78, 0.0020, 0.0130), (3.10, 0.0026, 0.0140), (-2.80, 0.0018, 0.0110))


def champ_semelle(g, fin=True):
    """fin : avec crans et encoches (la version légère les reçoit par la cuisson)."""
    d = semelle2d(g.X, g.Z, 0.0068)
    haut = haut_semelle(g.Z)
    # flanc à peine bombé, bords adoucis
    d = d + 0.0016 * A.lisse(0.016, 0.0, g.Y) + 0.0012 * A.lisse(0.030, 0.045, g.Y)
    ro = 0.0048
    qx, qy = d + ro, np.abs(g.Y - haut / 2) - (haut / 2 - ro)
    f = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - ro
    # trépointe : la semelle remonte en lèvre autour du cuir, séparée du bord par un filet
    levre = np.maximum(np.abs(d + 0.0062) - 0.0026, np.abs(g.Y - haut - 0.0002) - 0.0030)
    f = A.union(f.astype(A.F32), levre.astype(A.F32), 0.0022)
    # cambrure en trapèze entre talon et avant
    voute = np.maximum(np.abs(g.Z - 0.0130) - 0.0240 + 0.40 * g.Y, g.Y - 0.0215)
    f = A.creuse(f, (voute * 0.92).astype(A.F32), 0.0045)
    if not fin:
        return f
    a = np.arctan2(g.X, g.Z - 0.045)
    for i, (th, larg, h) in enumerate(CRANS):
        dd = np.angle(np.exp(1j * (a - th))) * np.hypot(g.X, g.Z - 0.045)
        fente = np.maximum(np.abs(dd + (g.Y - 0.006) * (0.35 if i % 2 else -0.30)) - larg * (1.25 - 27 * g.Y), np.maximum(g.Y - h, -(d + 0.0100)))
        f = A.creuse(f, fente.astype(A.F32), 0.0016)
    # petites encoches de la lèvre
    enc = np.maximum(np.abs((a * 3.25) % 1 - 0.5) * 0.050 - 0.0007, np.maximum(haut - 0.0016 - g.Y, np.abs(d + 0.0062) - 0.0060))
    return A.creuse(f, enc.astype(A.F32), 0.0012)


# ---- botte -----------------------------------------------------------------------------------------------------------------
def champ_botte(g):
    x, y, z = g.X, g.Y, g.Z
    ax = np.abs(x)
    # bout rond, large et bas
    plan = ((ax / 0.0830) ** 2.5 + (np.abs(z - 0.1050) / 0.0825) ** 2.5 + 1e-9) ** (1 / 2.5)
    yb = np.where(y < 0.0660, (0.0660 - y) / 0.0680, (y - 0.0660) / 0.0480)
    f = g.normalise(np.clip(((plan ** 2.4 + yb ** 2.4 + 1e-9) ** (1 / 2.4) - 1) * 0.062, -0.05, 0.05).astype(A.F32))
    cou = g.capsule((0, 0.0790, 0.0840), (0, 0.1630, 0.0060), 0.0370, 0.0440, (0.80, 1, 1))
    f = A.union(f, cou, 0.013)
    f = A.union(f, g.ellipsoide((0, 0.0880, -0.0290), (0.0640, 0.0660, 0.0525)), 0.018)
    f = A.union(f, np.maximum(semelle2d(x, z, -0.0060), np.abs(y - 0.040) - 0.0080).astype(A.F32), 0.010)
    W = A.pchip([0.06, 0.10, 0.148, 0.19, 0.225, 0.255], [0.0600, 0.0605, 0.0562, 0.0595, 0.0620, 0.0625])
    D = A.pchip([0.06, 0.10, 0.148, 0.19, 0.225, 0.255], [0.0620, 0.0625, 0.0580, 0.0600, 0.0620, 0.0625])
    rho = np.sqrt((x / W(y)) ** 2 + ((z + 0.0120) / D(y)) ** 2)
    tige = np.maximum((rho - 1) * 0.060, y - 0.2460).astype(A.F32)
    f = A.union(f, tige, 0.014)
    # pièces de cuir, en épaisseurs franches
    yy, zz = g.Y[0], g.Z[0]
    q = np.maximum(contour2d(QUARTIER, zz, yy)[None], fente(x, y, z)).astype(A.F32)
    ga = contour2d(GARANT, zz, yy)[None]
    ct = contour2d(CONTREFORT, zz, yy)[None]
    net = 0.0011

    def piece(dm, h, n=net):
        return h * A.lisse(n, -n, dm)
    # fente : entre les garants, la tige s'efface et laisse voir la languette
    f = f + piece(np.maximum(0.0002 - q, 0.142 - y), 1.0, 0.0016) * (0.0050 + 0.0130 * A.lisse(0.150, 0.176, y))
    f = f - piece(q, 0.0030)
    f = f - piece(np.maximum(ga, q), 0.0013)
    f = f - piece(ct, 0.0026)
    # bourrelet du haut : rembourré, rond
    col = np.maximum(np.abs(y - 0.2270) - 0.0180, z - 0.0185)
    f = f - 0.0052 * C.arrondi(np.maximum(-col, 0), 0.0075)
    # patte du talon
    pa = np.maximum(np.maximum(ax - 0.0145, np.abs(y - 0.1960) - 0.0520), z + 0.04)
    f = f - piece(pa, 0.0024)
    f = f + 0.0010 * A.cloche(y - 0.1890, 0.0016) * (pa < -0.0015)
    # couture du contrefort, derrière
    f = f + 0.0014 * A.cloche(x, 0.0013) * (z < -0.04) * A.lisse(0.140, 0.136, y)
    # plis de marche : arêtes couchées à la cheville, griffes derrière le bout
    zone = A.cloche(y - 0.140, 0.030) * A.cloche(z - 0.002, 0.034) * A.lisse(0.020, 0.040, ax)
    on = np.sin((y + 0.55 * z) * 250 + 2.2 * np.sin(z * 70 + 1) + 1.3 * np.sin(x * 60)) * np.sin((y - 0.4 * z) * 90 + 0.7)
    f = f - 0.0021 * on * zone
    for z0, k in ((0.0330, 0.55), (0.0470, 0.8), (0.0620, 1.0), (0.0760, 0.7)):
        pli = z - z0 + 0.35 * (y - 0.058) + 6 * (y - 0.062) ** 2
        f = f + 0.0010 * k * A.cloche(pli, 0.0016) * A.cloche(y - 0.060, 0.013) * A.lisse(0.0, 0.002, q)
    # creux de la tige
    trou = np.maximum((rho - 0.895) * 0.060, 0.186 - y).astype(A.F32)
    f = A.creuse(f.astype(A.F32), trou, 0.0055)
    # languette : lame épaisse qui s'évase et bascule vers l'avant, bord du haut roulé
    zl = A.pchip([0.150, 0.180, 0.205, 0.228, 0.246, 0.262], [0.0350, 0.0330, 0.0360, 0.0420, 0.0490, 0.0530])
    wl = A.pchip([0.150, 0.180, 0.215, 0.240, 0.252, 0.2605], [0.0250, 0.0300, 0.0345, 0.0365, 0.0330, 0.0200])
    pl = 0.0022 * np.sin(y * 190 + 1.4 * np.cos(x * 70)) * A.cloche(y - 0.190, 0.020)
    ep = 0.0036 + 0.0014 * A.lisse(0.236, 0.250, y)
    lang = np.maximum(np.abs(z - zl(y) - pl + 5.2 * x ** 2) - ep, np.maximum(ax - wl(y), np.maximum(y - 0.2590, 0.150 - y)))
    lang = g.normalise(np.clip(np.broadcast_to(lang, g.n), -0.01, 0.01).astype(A.F32)) - 0.0012
    f = A.union(f, lang.astype(A.F32), 0.0030)
    return np.maximum(f, 0.0360 - y).astype(A.F32)


POSE = dict(x=0.1000, z=-0.0125, lacet=0.31)


def corde(pts, r, n=12, pas=0.0042, creux=0.07):
    """Lacet : trois brins tordus."""
    if LEGER:
        return C.tube(None, pts, r, 5, bouts=False)
    P, F = C.tube(None, pts, r, n)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    k = 1 + creux * np.cos(3 * a[None] + 2 * np.pi * s[:, None] / pas)
    m = len(pts) * n
    c = np.repeat(np.asarray(pts), n, 0)
    P[:m] = c + (P[:m] - c) * k.reshape(-1, 1)
    return P, F


def ecarte_du_cuir(sup, L, garde):
    """Le lacet passe au-dessus du cuir : au moins `garde` de jeu, sans angle."""
    L = np.array(L, float)
    g = np.broadcast_to(np.asarray(garde, float), len(L))
    for _ in range(3):
        Q, N = sup.proche(L)
        d = ((L - Q) * N).sum(1)
        L = L + N * np.maximum(g - d, 0)[:, None]
        M = L.copy()
        M[1:-1] = 0.5 * L[1:-1] + 0.25 * (L[:-2] + L[2:])
        L = M
    return L


def patine(p, graine, base, clair, fonce):
    """Cuir patiné : nuages de teinte, par point."""
    b = np.clip(C.bruit(p, 16, graine) * 0.6 + C.bruit(p, 42, graine + 1) * 0.4, -1, 1)[:, None]
    c = np.tile(A.hexa(base), (len(p), 1))
    return c + (A.hexa(clair) - c) * np.clip(b, 0, 1) * 0.55 + (A.hexa(fonce) - c) * np.clip(-b, 0, 1) * 0.55


def eraflures(p, n, graine, ou, nombre):
    """Éraflures : (creux en m, part de teinte) le long de courts traits tirés au hasard là où `ou` le dit."""
    rg = np.random.default_rng(graine)
    h, t = np.zeros(len(p)), np.zeros(len(p))
    for i in rg.choice(len(p), nombre, p=ou / ou.sum()):
        a = np.cross(n[i], rg.normal(size=3))
        a /= np.linalg.norm(a)
        l, e = rg.uniform(0.0008, 0.0075) * rg.uniform(0.3, 1), rg.uniform(0.0005, 0.0012)
        m = np.nonzero((np.abs(p - p[i]) < 0.016).all(1))[0]
        d = p[m] - p[i]
        s = d @ a
        f = np.exp(-(np.linalg.norm(d - s[:, None] * a, axis=1) / e) ** 2) * A.lisse(l, l * 0.5, np.abs(s))
        h[m] = np.maximum(h[m], f * rg.uniform(0.0002, 0.0006))
        t[m] = np.where(f > np.abs(t[m]), f * rg.choice([1, 1, -1]), t[m])
    return h, t


def faces(o):
    return np.array([list(q.vertices) for q in o.data.polygons])


def bottes():
    C.BOTTE.update(POSE)
    g = A.Grille((-0.096, 0.030, -0.104), (0.096, 0.272, 0.200), 0.00125)
    h = g.maille(champ_botte(g), "Tmp", 1)
    p, n = V.points(h), V.norm(h)
    # éraflures et patine : surtout au bout et au talon
    ou = 0.04 + A.lisse(0.09, 0.14, p[:, 2]) * A.lisse(0.035, 0.06, p[:, 1]) + 0.25 * A.lisse(-0.06, -0.08, p[:, 2])
    e, t = eraflures(p, n, 5, ou, 70)
    p = p - n * e[:, None]
    A.pose_sommets(h.data, A.vers_blender(p))
    F = faces(h)
    sup = C.Support(h)
    col = patine(p, 31, CUIR, "#c47a3c", "#7c3d1a")
    f2 = np.maximum(contour2d(QUARTIER, p[:, 2], p[:, 1]), fente(*p.T))
    f3 = contour2d(CONTREFORT, p[:, 2], p[:, 1])

    def mele(c, k):
        nonlocal col
        k = np.clip(k, 0, 1)[:, None]
        col = col * (1 - k) + A.hexa(c) * k
    # creux entre les pièces plus sombres, arêtes usées plus claires
    mele("#4d2410", 0.75 * A.cloche(f2 - 0.0016, 0.0016) + 0.65 * A.cloche(f3 - 0.0016, 0.0016))
    mele("#d08a4c", 0.40 * A.cloche(f2 + 0.0022, 0.0016) + 0.35 * A.cloche(f3 + 0.0022, 0.0016))
    mele("#7a4020", 0.5 * A.lisse(0.0600, 0.0440, p[:, 1]))
    mele("#d39a68", 0.50 * np.maximum(t, 0))
    mele("#5f3d2e", 0.65 * np.maximum(-t, 0))
    usure = np.clip(C.bruit(p, 55, 35) * 0.6 + C.bruit(p, 120, 36) * 0.5 - 0.50, 0, 1) * A.lisse(0.10, 0.15, p[:, 2])
    mele("#6b5348", 0.6 * usure)
    # languette et doublure
    mele("#8a4521", 0.75 * A.lisse(0.140, 0.165, p[:, 1]) * (f2 > 0.001))
    dedans = (np.hypot(p[:, 0] / 0.0590, (p[:, 2] + 0.012) / 0.0590) < 1) & (p[:, 1] > 0.187) & (f2 < 0.001) & ((n[:, 0] * p[:, 0] + n[:, 2] * (p[:, 2] + 0.012)) < 0)
    mele("#4a2614", 0.9 * dedans)
    C.miroir("Bottes", [(p, F, CUIR)])
    A.peint(bpy.data.objects["Bottes"], np.concatenate([col, col]))
    # semelle
    gs = A.Grille((-0.100, -0.004, -0.108), (0.100, 0.060, 0.206), 0.00125)
    s = gs.maille(champ_semelle(gs, not LEGER), "Tmp2", 2)
    q, m = V.points(s), V.norm(s)
    F2 = faces(s)
    cs = np.tile(A.hexa(GOMME), (len(q), 1))
    b = np.clip(0.5 * C.bruit(q, 22, 41) + 0.5 * C.bruit(q, 60, 42), -1, 1)
    cs = cs * (1 + 0.09 * b)[:, None]
    k = (0.45 * A.lisse(0.010, 0.0, q[:, 1]) + 0.25 * np.clip(b - 0.35, 0, 1))[:, None]
    cs = cs * (1 - k) + A.hexa("#b08e6c") * k
    q = q - m * (0.0002 * np.abs(C.bruit(q * [1, 3, 1], 60, 43)))[:, None]
    C.miroir("Semelles", [(q, F2, GOMME)])
    A.peint(bpy.data.objects["Semelles"], np.concatenate([cs, cs]))
    # œillets
    oeil, trous = [], {}
    for i, (z, y) in enumerate(OEILLETS):
        for c in (-1, 1):
            P, N = sup.rayon([(c * 0.4, y, z)], (-c, 0, 0))
            P, N = P[0], N[0]
            trous[i, c] = (P, N)
            t1 = np.cross(N, [0, 1, 0])
            t1 /= np.linalg.norm(t1)
            t2 = np.cross(N, t1)
            na = 8 if LEGER else 22
            a = np.linspace(0, 2 * np.pi, na, endpoint=False)
            cercle = np.cos(a)[:, None] * t1 + np.sin(a)[:, None] * t2
            oeil.append((*C.tube(None, P + N * 0.0007 + 0.0043 * cercle, 0.0015, 3 if LEGER else 8, ferme=True), LAITON))
            D = np.concatenate([P + N * 0.0005 + 0.0038 * cercle, [P + N * 0.0005]])
            u = np.arange(na)
            oeil.append((D, np.stack([u, (u + 1) % na, np.full(na, na), np.full(na, na)], -1), "#1c0f08"))
    # lacets
    R = 0.0035
    lac = []

    def nb(k):
        return max(k // 8, 6) if LEGER else k

    def passe(a, b, haut):
        (p0, n0), (p1, n1) = a, b
        L = C.courbe([p0 + n0 * 0.0005, p0 + n0 * 0.0045 + (p1 - p0) * 0.07, (p0 + p1) / 2 + (n0 + n1) * 0.004, p1 + n1 * 0.0045 + (p0 - p1) * 0.07, p1 + n1 * 0.0005], 70)
        t_ = np.linspace(0, 1, 70)
        L = ecarte_du_cuir(sup, L, R * 0.8 * np.sin(np.pi * t_) ** 0.35 + haut * np.sin(np.pi * t_) ** 2)
        L[0], L[-1] = p0 - n0 * 0.002, p1 - n1 * 0.002
        return C.courbe(np.concatenate([L[:-1:6], L[-1:]]), nb(70))
    lac.append((*corde(passe(trous[4, -1], trous[4, 1], 0.0), R), LACET))
    for i in (4, 3):
        lac.append((*corde(passe(trous[i, -1], trous[i - 1, 1], 0.0012), R), LACET))
        lac.append((*corde(passe(trous[i, 1], trous[i - 1, -1], 0.0062), R), LACET))
    # nœud : au-dessus du troisième rang, deux boucles qui retombent, deux bouts courts
    Q, _ = sup.rayon([(0.0, 0.1640, 0.4)], (0, 0, -1))
    nd, haut = np.array([0.0, 0.45, 0.89]), np.array([0.0, 0.89, -0.45])
    c = Q[0] + nd * 0.0105
    for k in (-1, 1):
        e = np.array([k, 0, 0.0])

        def pt(a, b_, o=0.0, e=e):
            return c + (e * a + haut * b_ + nd * o) * 1e-3
        P, N = trous[2, k]
        L = C.courbe([P + N * 0.0005, P + N * 0.005 + (c - P) * 0.12, (P + c) / 2 + nd * 0.004, c], 50)
        L = ecarte_du_cuir(sup, L, R * 0.9)
        L[0] = P - N * 0.002
        lac.append((*corde(C.courbe(np.concatenate([L[:-1:7], L[-1:]]), nb(50)), R), LACET))
        dv = 1.0 if k > 0 else 0.88
        B = [pt(0, 0, 1), pt(16, 5, 6), pt(36 * dv, 4, 6), pt(54 * dv, -7, 0), pt(61 * dv, -25, -9), pt(52 * dv, -36, -9), pt(34 * dv, -25, 1), pt(13, -7, 4), pt(0, 0, 1)]
        L = ecarte_du_cuir(sup, C.courbe(B, 110), R * 1.1)
        lac.append((*corde(C.courbe(np.concatenate([L[:-1:6], L[-1:]]), nb(110)), R), LACET))
        L = C.courbe([pt(0, 0, -1), pt(10, 6, 1), pt(22, 8, 1), pt(31 + 3 * k, 7 + 2 * k, -2)], nb(44))
        lac.append((*corde(L, R * np.interp(np.linspace(0, 1, len(L)), [0, 0.8, 1], [0.92, 0.85, 0.45])), LACET))
    a = np.linspace(-1, 1, 6 if LEGER else 15)
    lac.append((*corde(c + nd * 0.0022 + a[:, None] * 0.0062 * (haut + [0.25, 0, 0]), 0.0062 * np.sqrt(1 - 0.55 * a ** 2), 14, 0.0060, 0.08), LACET))
    C.miroir("Oeillets", oeil)
    C.miroir("Lacets", lac)
    # coutures
    if LEGER:
        A.retire("FilCuir")
    else:
        fil = []

        def cout(L, k, dz=0.0, dy=0.0, pas=0.0062, trait=0.0040):
            L = np.asarray(L)
            return V.piqure(sup, np.column_stack([np.full(len(L), k * 0.4), L[:, 1] + dy, L[:, 0] + dz]), 0.0, pas, trait, 0.00095, sens=(-k, 0, 0), cotes=5)

        def derriere(L, pas=0.0056, trait=0.0036, h=0.0):
            return V.piqure(sup, np.column_stack([L, np.full(len(L), -0.4)]), h, pas, trait, 0.0009, sens=(0, 0, 1), cotes=5)
        z = np.linspace(0.016, -0.0715, 40)
        for k in (-1, 1):
            fil += cout(BORD[BORD[:, 1] < 0.136], k, dz=-0.0048)
            yy = np.linspace(0.236, 0.142, 40)
            xx = A.pchip([0.140, 0.170, 0.210, 0.250], [0.0215, 0.0270, 0.0320, 0.0350])(yy) + 0.0052
            fil += V.piqure(sup, np.column_stack([k * xx, yy, np.full(40, 0.4)]), 0.0, 0.0062, 0.0040, 0.00095, sens=(0, 0, -1), cotes=5)
            fil += cout(AILE[8:], k, dy=0.0045, dz=-0.002)
            fil += cout(DOS_GARANT[8:], k, dz=0.0026)
            fil += cout(TALON[4:], k, dz=-0.0050, dy=-0.0035, pas=0.0078, trait=0.0046)
            fil += cout(np.column_stack([z, np.full(40, 0.2125)]), k)
            fil += derriere(np.column_stack([np.full(40, k * 0.0118), np.linspace(0.246, 0.146, 40)]))
        for y in (0.1460, 0.1850, 0.1930):
            fil += derriere(np.column_stack([np.linspace(-0.0115, 0.0115, 12), np.full(12, y)]))
        fil += derriere(np.column_stack([np.zeros(40), np.linspace(0.134, 0.056, 40)]), 0.0085, 0.0034, 0.0006)
        C.miroir("FilCuir", [(*q_, FIL_CUIR) for q_ in fil])
    for k in ("Tmp", "Tmp2"):
        A.retire(k)


def chevilles():
    """Cheville et haut de la chaussette crème qui dépasse de la botte."""
    xc = (float(C.jambe_axe(np.float32(0.28))) + C.JAMBE) / 2
    y = np.array([0.170, 0.200, 0.230, 0.2480, 0.2600, 0.2625, 0.2630, 0.2700, 0.300])
    r = np.array([0.0425, 0.0425, 0.0430, 0.0440, 0.0440, 0.0428, 0.0412, 0.0410, 0.0415])
    if LEGER:
        y, r = y[[1, 4, 5, 6, 8]], r[[1, 4, 5, 6, 8]]
    P, F = C.tube(None, np.column_stack([np.full(len(y), xc), y, np.full(len(y), -0.0205)]), r, 14 if LEGER else 40, bouts=False)
    o = C.assemble("Chevilles", [(P, F), (P * [-1, 1, 1], F[:, ::-1])], "#e9a97c")
    k = A.lisse(0.2629, 0.2626, V.points(o)[:, 1])[:, None]
    A.peint(o, A.hexa("#d9956a") * (1 - k) + A.hexa("#ead6b8") * k)


# ---- mains -----------------------------------------------------------------------------------------------------------------
# quatre doigts : z du milieu, rayon, remontée (m), retrait du dos (m)
DOIGTS = ((0.0400, 0.0132, 0.0000, 0.0020), (0.0148, 0.0136, -0.0010, 0.0000), (-0.0106, 0.0131, 0.0010, 0.0012), (-0.0322, 0.0108, 0.0062, 0.0046))
POUCE = dict(base=(0.1500, 0.6400, 0.0200), joint=(0.1280, 0.6160, 0.0470), bout=(0.1225, 0.5935, 0.0545))


def champ_main(g):
    """Poing de droite (x > 0) : le dos de la main dehors, les doigts repliés sous la paume, le pouce posé devant."""
    f = g.capsule((0.1585, 0.7000, -0.0010), (0.1640, 0.6420, 0.0000), 0.0265, 0.0282, (1, 1, 0.96))
    # dos et paume d'un seul volume, en éventail vers les jointures
    f = A.union(f, g.ellipsoide((0.1650, 0.6130, 0.0030), (0.0305, 0.0430, 0.0430)), 0.026)
    f = A.union(f, g.ellipsoide((0.1655, 0.5960, 0.0040), (0.0345, 0.0300, 0.0480)), 0.016)
    doigts = None
    for z, r, b, ret in DOIGTS:
        # doigt enroulé en arc : jointure, sous la main, bout contre la paume
        L = [(0.1815 - ret, 0.5870 + b * 0.4, z * 0.97), (0.1735 - ret * 0.6, 0.5735 + b, z), (0.1580, 0.5665 + b, z), (0.1415, 0.5665 + b, z * 0.99), (0.1310, 0.5755 + b, z * 0.97), (0.1335, 0.5880 + b, z * 0.95)]
        d = None
        for i in range(5):
            c = g.capsule(L[i], L[i + 1], r * (1.04 - 0.02 * i), r * (1.02 - 0.02 * i))
            d = c if d is None else A.union(d, c, 0.005)
        doigts = d if doigts is None else A.union(doigts, d, 0.0024)
    f = A.union(f, doigts, 0.0120)
    # creux entre le pouce, la paume et l'index
    f = A.creuse(f, g.ellipsoide((0.1450, 0.6010, 0.0600), (0.0100, 0.0135, 0.0320)), 0.0060)
    # pouce : éminence charnue, deux phalanges, pulpe large
    p = POUCE
    po = g.capsule(p["base"], p["joint"], 0.0200, 0.0158)
    po = A.union(po, g.capsule(p["joint"], p["bout"], 0.0152, 0.0146), 0.009)
    haut_ = A.lisse(0.600, 0.625, g.Y)
    return (A.union(f, po, 0.0035) * (1 - haut_) + A.union(f, po, 0.0150) * haut_).astype(A.F32)


def mains():
    g = A.Grille((0.095, 0.540, -0.056), (0.212, 0.700, 0.084), 0.0010)
    o = g.maille(champ_main(g), "Mains", 3)
    p, n = V.points(o), V.norm(o)
    h = np.zeros(len(p))
    # plis des phalanges : rides fines au-dessus de chaque articulation ; jointures rondes
    for z, r, b, ret in DOIGTS:
        lat = A.lisse(r * 0.95, r * 0.5, np.abs(p[:, 2] - z))
        for dy, k in ((0.0075, 0.55), (0.0035, 0.7)):
            lig = p[:, 1] - (0.5640 + b + dy + 12 * (p[:, 2] - z) ** 2 * (1 if dy > 0.004 else -1))
            h -= 0.00032 * k * A.cloche(lig, 0.0008) * lat * A.lisse(0.160, 0.170, p[:, 0])
        h += 0.0005 * A.cloche(np.hypot(p[:, 1] - 0.5900 - b * 0.4, p[:, 2] - z * 0.95), 0.0085) * A.lisse(0.170, 0.185, p[:, 0])
    # sillons entre les doigts, du bas des jointures jusque sous la main
    for (za, ra, *_), (zb, rb, *_) in zip(DOIGTS[:-1], DOIGTS[1:]):
        zg = (za - ra + zb + rb) / 2
        h -= 0.0030 * A.cloche(p[:, 2] - zg - 0.0008, 0.0012 + 0.0010 * A.lisse(0.590, 0.570, p[:, 1])) * A.lisse(0.5960, 0.5740, p[:, 1]) * A.lisse(0.142, 0.155, p[:, 0])
    # ongle du pouce : plaque lisse, bordée d'un sillon
    ax = np.array([-0.10, 0.10, 1.0])
    ax /= np.linalg.norm(ax)
    u = np.cross([0, 1, 0], ax)
    u /= np.linalg.norm(u)
    w = np.cross(ax, u)
    d = p - [0.1222, 0.5895, 0.0545]
    rr = np.sqrt(((d @ u) / 0.0074) ** 2 + ((d @ w) / 0.0076) ** 2) + 9 * (d @ ax < 0.004)
    ong = A.lisse(1.06, 0.94, rr)
    h += 0.0007 * ong - 0.0007 * A.cloche(rr - 1.14, 0.10)
    h -= 0.0005 * A.cloche(p[:, 1] - 0.6120 - 0.1 * (p[:, 0] - 0.1265), 0.0011) * A.lisse(0.058, 0.063, p[:, 2])
    p = p + n * h[:, None]
    c = np.tile(A.hexa(PEAU), (len(p), 1))

    def mele(t, k):
        nonlocal c
        k = np.clip(k, 0, 1)[:, None]
        c = c * (1 - k) + A.hexa(t) * k
    j = np.zeros(len(p))
    for z, r, b, ret in DOIGTS:
        j = np.maximum(j, A.cloche(np.hypot(p[:, 1] - 0.5900, p[:, 2] - z), 0.013) * A.lisse(0.165, 0.185, p[:, 0]))
        j = np.maximum(j, 0.9 * A.cloche(p[:, 1] - 0.5620 - b, 0.010))
    mele(ROSE, 0.30 * j + 0.28 * A.cloche(np.linalg.norm(p - np.array(POUCE["bout"]), axis=1), 0.018))
    mele("#c96c4a", np.clip(-h / 0.0005, 0, 1) * 0.35)
    mele("#f7cba8", 0.60 * ong)
    # l'intérieur du poignet de laine reste dans l'ombre
    m = bpy.data.objects["Manches"]
    k = A.lisse(0.672, 0.666, V.points(m)[:, 1])[:, None]
    A.peint(m, teintes(m) * (1 - k) + A.hexa("#5a3f2a") * k)
    return C.symetrie(o, p, c)


# ---- ceinture -----------------------------------------------------------------------------------------------------------------
BOMBE = [(0.0108, -0.0008), (0.0110, 0.0010), (0.0102, 0.0022), (0.0090, 0.0023), (0.0084, 0.0029), (0.0064, 0.0038), (0.0034, 0.0043), (0.0003, 0.0044)]


def ceinture():
    """Cuir rouge usé aux bords, boucle de laiton, passants rivetés, deux passants bruns sur les côtés ; derrière, toile et
    empiècements de cuir clair."""
    n = 76 if LEGER else 360
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)

    def tour_(y, e):
        w = np.interp(y, C.TORSE[:, 0], np.maximum(np.interp(C.TORSE[:, 0], C.BASSIN[:, 0], C.BASSIN[:, 1]), 0.128)) + e
        d = 0.0995 + e
        q = 2 / 2.2
        return np.stack([w * np.sign(np.sin(a)) * np.abs(np.sin(a)) ** q, np.full(n, y), d * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** q], 1)
    yb, yh = 0.7600, 0.8030
    # bords roulés, filet en creux le long de chaque bord
    bord = [(0.001, -0.004), (0.0, 0.0024), (0.0012, 0.0052), (0.0032, 0.0066), (0.0054, 0.0066), (0.0068, 0.0056), (0.0082, 0.0052), (0.0100, 0.0058)]
    milieu = [(y, 0.0060 + 0.0009 * np.sin(np.pi * (y - yb) / (yh - yb))) for y in np.linspace(yb + 0.0125, yh - 0.0125, 2 if LEGER else 14)]
    if LEGER:
        bord = [bord[i] for i in (0, 1, 3)]
    prof = [(yb + t, e) for t, e in bord] + milieu + [(yh - t, e) for t, e in bord[::-1]]
    P = np.concatenate([tour_(y, e) for y, e in prof])
    # cuir porté : ondule à peine
    nn = P * [1, 0, 1]
    nn /= np.linalg.norm(nn, axis=1)[:, None]
    P = P + nn * (0.0011 * C.bruit(P, 14, 61) + 0.0003 * C.bruit(P, 60, 62))[:, None]
    P[:, 1] += 0.0009 * np.sin(3 * np.tile(a, len(prof)) + 1)
    cuir = [(P, C.grille_faces(n, len(prof), True), ROUGE_C)]
    sc = C.Support(C.assemble("TmpC", cuir, ROUGE_C))
    haute = [(y, 0.0066) for y in (0.7350, 0.7600, 0.7820, 0.8030, 0.8250)]
    sh = C.Support(C.assemble("TmpH", [(np.concatenate([tour_(0.782, e) * [1, 0, 1] + [0, y, 0] for y, e in haute]), C.grille_faces(n, len(haute), True), ROUGE_C)], ROUGE_C))
    pant = C.Support(bpy.data.objects["Pantalon"])
    passants, metal, toile, fil = [], [], [], []
    for k in (-1, 1):
        x = k * 0.0795

        # passant de cuir : un peu penché, plus étroit en bas ; il déborde de la ceinture
        def pas_(u, v, x=x, k=k):
            return x + (2 * u - 1) * (0.0120 + 0.0014 * v) + k * 0.0016 * (v - 0.5), 0.7545 + v * 0.0545
        passants.append((*C.plaque(sh, pas_, 22, 34, 0.0056, 0.0036), PASSANT))
        Q, N = sc.rayon([(x, 0.7840, 0.4)], (0, 0, -1))
        passants.append(C.tourne_bouton(Q[0] + N[0] * 0.0046, N[0], BOMBE, 14 if LEGER else 40, ORANGE))
        toile.append((*C.plaque(pant, lambda u, v, x=x: (x + (2 * u - 1) * 0.0108, 0.7330 + v * 0.0290), 14, 18, 0.0046, 0.0025), C.JEAN))
        if not LEGER:
            st = C.Support(C.assemble("TmpS", toile[-1:], C.JEAN))
            for L in (((x - 0.0075, 0.7375), (x + 0.0075, 0.7375)), ((x - 0.0068, 0.7420), (x + 0.0068, 0.7505)), ((x + 0.0068, 0.7420), (x - 0.0068, 0.7505))):
                fil += V.piqure(st, C.ligne(*L, n=12), 0.0, 0.0050, 0.0036, 0.0010)
        toile.append((*C.plaque(sh, lambda u, v, x=x: (x * 1.03 + (2 * u - 1) * 0.0070, 0.7480 + v * 0.0590), 14, 26, 0.0046, 0.0025, dos=True), C.JEAN))
        # passant brun sur le côté
        uv = np.array([(u, v) for v in np.linspace(0, 1, 12) for u in np.linspace(0, 1, 8)])
        Q, N = sh.rayon(np.column_stack([np.full(96, k * 0.4), 0.7560 + uv[:, 1] * 0.0510, 0.0270 + (1 - 2 * uv[:, 0]) * 0.0068 * k]), (-k, 0, 0))
        bd = np.minimum(np.minimum(uv[:, 0], 1 - uv[:, 0]) * 0.0136, np.minimum(uv[:, 1], 1 - uv[:, 1]) * 0.051)
        Q = Q + N * (-0.0015 + 0.0060 * C.arrondi(bd, 0.0030))[:, None]
        passants.append((Q, C.oriente(Q, C.grille_faces(8, 12), N), "#7c4a26"))
        if not LEGER:
            for x0, x1 in ((0.0290, 0.0640), (0.0960, 0.1200)):
                for yy in (yb + 0.0082,):
                    fil += V.piqure(sc, C.ligne((k * x0, yy), (k * x1, yy), n=30), 0.0, 0.0064, 0.0044, 0.0011)
    toile.append((*C.plaque(sh, lambda u, v: ((2 * u - 1) * 0.0090, 0.7500 + v * 0.0570), 16, 26, 0.0050, 0.0025, dos=True), C.JEAN))
    # boucle : cadre plus épais en bas et en haut, barre droite fine, ardillon court
    m = 28 if LEGER else 72
    an = np.linspace(0, 2 * np.pi, m, endpoint=False)

    def sg(t):
        return np.sign(t) * np.abs(t) ** 0.34
    X, Y = 0.0015 + 0.0222 * sg(np.cos(an)), 0.7822 + 0.0218 * sg(np.sin(an))
    Q, N = sc.rayon(np.column_stack([X, Y, np.full(m, 0.4)]), (0, 0, -1))
    z = np.maximum(Q[:, 2], Q[:, 2].max() - 0.0012) + 0.0032
    ep = 0.0030 + 0.0006 * np.abs(np.sin(an)) - 0.0003 * np.cos(an)
    metal.append((*C.tube(None, np.column_stack([X, Y, z]), ep, 6 if LEGER else 14, ferme=True), LAITON))
    zt = z.max()
    L = C.courbe([(-0.0245, 0.7822, zt - 0.001), (-0.0215, 0.7822, zt + 0.0032), (-0.0140, 0.7824, zt + 0.0020), (-0.0055, 0.7826, zt - 0.0006)], 5 if LEGER else 20)
    metal.append((*C.tube(None, L, np.linspace(0.0027, 0.0018, len(L)), 6 if LEGER else 12), LAITON))
    # derrière : cuir clair à bout rond entre les passants
    for x0, x1, r0, r1 in ((-0.0740, -0.0200, 0, 1), (0.0400, 0.0730, 1, 0), (0.0150, 0.0310, 0, 0), (0.0905, 0.1120, 0, 0), (-0.1120, -0.0905, 0, 0)):
        def cl(u, v, x0=x0, x1=x1, r0=r0, r1=r1, hh=0.0088):
            s = 2 * v - 1
            rb = hh * (1 - np.sqrt(max(1 - s * s, 0)))
            return x0 + r0 * rb + u * (x1 - r1 * rb - x0 - r0 * rb), 0.7810 + s * hh
        passants.append((*C.plaque(sc, cl, 16, 14, 0.0024, 0.0018, dos=True), "#86604a" if x0 == 0.0150 else "#c9813a"))
        if not LEGER:
            for yy in (0.7675, 0.7950):
                fil += V.piqure(sc, np.column_stack([np.linspace(x0, x1, 16), np.full(16, yy)]), 0.0, 0.0064, 0.0044, 0.0011, dos=True)
    o = C.assemble("Ceinture", cuir, ROUGE_C)
    q = V.points(o)
    c = patine(q, 71, ROUGE_C, "#d2452f", "#86201a")
    usure = np.maximum(A.cloche(q[:, 1] - yb - 0.0040, 0.0026), A.cloche(q[:, 1] - yh + 0.0040, 0.0026)) * (0.45 + 0.55 * np.clip(C.bruit(q, 50, 73) + 0.3, 0, 1))
    k = (0.62 * usure)[:, None]
    c = c * (1 - k) + A.hexa("#e0703f") * k
    k = A.lisse(-0.018, -0.022, q[:, 2])[:, None]
    A.peint(o, c * (1 - k) + A.hexa(C.JEAN) * k)
    C.assemble("Passants", passants, PASSANT)
    C.assemble("PassantsJean", toile, C.JEAN)
    C.assemble("BoucleCeinture", metal, LAITON)
    if LEGER:
        A.retire("FilCeinture")
    else:
        C.assemble("FilCeinture", [(*f, "#d9803f") for f in fil], C.FIL)
    for k in ("TmpC", "TmpH", "TmpS"):
        A.retire(k)


def teintes(o):
    a = np.empty(len(o.data.vertices) * 4, A.F32)
    o.data.color_attributes["Col"].data.foreach_get("color", a)
    return a.reshape(-1, 4)[:, :3].astype(float)


def vieillit():
    """Laiton et cuir des passants : teinte irrégulière."""
    for nom, gr, f in (("Boutons", 81, 0.28), ("BoucleBretelle", 82, 0.28), ("BoucleCeinture", 83, 0.25), ("Oeillets", 84, 0.2), ("Passants", 85, 0.30)):
        o = bpy.data.objects[nom]
        p = V.points(o)
        c = np.tile(A.hexa(LAITON), (len(p), 1)) if nom in ("Boutons", "BoucleBretelle") else teintes(o)
        A.peint(o, c * (1 + f * np.clip(C.bruit(p, 60, gr), -1, 1))[:, None])


# ---- tête : oreilles et rougeurs -------------------------------------------------------------------------------------------------
def oreille(g, s):
    """Pavillon : ourlet rond, gouttière nette dessous, pli intérieur, conque profonde en virgule, tragus, lobe plein."""
    import tete as T
    ang = np.radians(40)
    v = np.array([0.30, 0.94, -0.14])
    v = v / np.linalg.norm(v)
    n = np.array([np.cos(ang), 0.0, np.sin(ang)])
    n = n - (n @ v) * v
    n = n / np.linalg.norm(n)
    u = np.cross(v, n)
    u = u * np.sign(u @ np.array([np.sin(ang), 0.0, -np.cos(ang)]))
    c = np.array([0.1570, 1.1695, -0.0150])
    x, y, z = g.X * s - c[0], g.Y - c[1], g.Z - c[2]
    U, W, N = (a[0] * x + a[1] * y + a[2] * z for a in (u, v, n))
    demi = 0.0335 + 0.0055 * np.clip(W / 0.045, -1, 1)
    demi = np.where(U < 0, demi * 1.12, demi)
    r = np.sqrt((U / demi) ** 2 + (W / 0.0440) ** 2 + 1e-9)
    base = 0.0070 * np.minimum(r, 1.2) ** 2 - 0.0035 - 0.0150 * A.lisse(-0.018, -0.040, U)   # (devant, la coupe plonge dans la joue)
    ep = 0.0090 * np.sqrt(np.maximum(1.0 - np.clip(r, 0, 1) ** 5, 0)) + 0.0002
    f = np.maximum(np.abs(N - base) - ep, (r - 1) * 0.034)
    f = g.normalise(np.clip(f, -0.02, 0.02).astype(A.F32))
    dev = A.lisse(0.0, 0.004, N - base)
    lobe = A.lisse(-0.014, -0.030, W)
    # fond de la coupe, puis gouttière étroite sous l'ourlet (du haut de l'attache au bas du bord arrière)
    ri = np.sqrt((U / demi) ** 2 + ((W - 0.004) / 0.0420) ** 2 + 1e-9)
    f = f + 0.0042 * (1 - A.lisse(0.50, 0.80, ri)) * (1 - lobe) * dev
    f = f + 0.0034 * A.cloche(ri - 0.66, 0.085) * A.lisse(-0.020, 0.004, W + 0.45 * U) * dev
    # pli intérieur, large et rond
    ra = np.sqrt(((U + 0.003) / 0.0165) ** 2 + ((W + 0.002) / 0.0235) ** 2 + 1e-9)
    f = f - 0.0020 * A.cloche(ra - 1.06, 0.24) * A.lisse(-0.014, 0.006, U + 0.25 * W) * dev
    # conque en virgule : haute contre l'attache, elle s'enroule vers le lobe
    f = A.creuse(f, T.g_ell(U + 0.0050, W + 0.0030, N - 0.0055, 0.0150, 0.0185, 0.0140), 0.0080)
    f = A.creuse(f, T.g_ell(U + 0.0095, W + 0.0145, N - 0.0060, 0.0085, 0.0090, 0.0105), 0.0070)
    # (le champ s'éteint au bord de la boîte où la tête l'évalue : pas de marche sur la joue)
    f = f + 0.03 * A.lisse(0.026, 0.042, g.Z) + 0.03 * A.lisse(0.125, 0.112, g.X * s)
    f = A.union(f, T.g_ell(U + 0.0245, W + 0.0060, N - 0.0035, 0.0082, 0.0110, 0.0066), 0.012)
    f = A.union(f, T.g_ell(U + 0.0365, W + 0.0020, N + 0.0020, 0.0120, 0.0330, 0.0105), 0.016)
    return A.union(f, T.g_ell(U + 0.0050, W + 0.0330, N - 0.0008, 0.0165, 0.0120, 0.0080), 0.011)


def tete():
    """Tête du fichier refaite avec les oreilles creusées ; mêmes cotes des yeux, de la bouche, du nez et des joues."""
    import tete as T
    T.oreille = oreille
    vieux = T.couleurs

    def couleurs(p):
        c = vieux(p)
        x, y, z = p.T
        ax = np.abs(x)
        peau = np.linalg.norm(c - A.hexa(T.PEAU), axis=1) < 0.28   # (les yeux, sourcils et lèvres restent tels quels)

        def mele(t, k):
            nonlocal c
            k = (np.clip(k, 0, 1) * peau)[:, None]
            c = c * (1 - k) + A.hexa(t) * k
        devant = z > 0.05
        mele(ROSE, 0.34 * A.cloche(np.hypot((ax - 0.094) / 1.45, y - 1.134), 0.0240) * devant)
        mele(ROSE, 0.30 * A.cloche(np.hypot(x, y - 1.1440), 0.0120) * (z > 0.150))
        mele(ROSE, 0.42 * A.cloche(np.hypot(ax - 0.160, y - 1.1680), 0.0300) * (ax > 0.140))
        mele("#e79a70", 0.22 * A.cloche(y - 1.075, 0.018) * devant)
        return c
    T.couleurs = couleurs
    import visage
    traits = T.traits
    T.traits = visage.traits_doux(traits)
    T.construit(pas=0.0012, avec_cou=False)   # (le cou est une pièce à part, « Cou »)
    T.couleurs, T.traits = vieux, traits
    visage.peau()
    visage.traits()


# ---- matières -------------------------------------------------------------------------------------------------------------------------
def tuile(nom, cote, prof, h):
    """Enregistre un relief répétable de plus à côté de ceux des étoffes."""
    n = len(h)
    im = bpy.data.images.get("relief-" + nom)
    if im:
        bpy.data.images.remove(im)
    im = bpy.data.images.new("relief-" + nom, n, n, float_buffer=True, is_data=True)
    h = np.clip(h, 0, 1)
    im.pixels.foreach_set(np.concatenate([np.repeat(h[..., None], 3, 2), np.ones((n, n, 1))], 2).astype(A.F32).ravel())
    im.file_format = "OPEN_EXR"
    im.filepath_raw = os.path.join(V.RELIEFS, nom + ".exr")
    im.save()
    im.source = "FILE"
    im.reload()
    im.colorspace_settings.name = "Non-Color"
    V.TUILES[nom] = im, cote, prof


def tuiles(n=1024):
    if "cuir" in V.TUILES:
        return
    fx, fy = np.meshgrid(np.fft.fftfreq(n, 1 / n), np.fft.fftfreq(n, 1 / n))
    fr = np.hypot(fx, fy)

    def bande(k, l, g):
        b = np.fft.fft2(np.random.default_rng(g).normal(size=(n, n)))
        h = np.fft.ifft2(b * np.exp(-((fr - k) / l) ** 2)).real
        return h / h.std()
    i = np.arange(n) / n
    X, Y = np.meshgrid(i, i)
    # cuir : grain en petites cellules, veines molles, quelques griffures fines
    cel = 1 - np.abs(np.tanh(bande(95, 26, 21) * 0.9))
    vei = 1 - np.abs(np.tanh(bande(14, 7, 22) * 1.3))
    h = 0.60 - 0.22 * cel ** 3 - 0.11 * vei ** 6 + 0.06 * bande(6, 4, 23) + 0.02 * bande(220, 60, 24)
    rg = np.random.default_rng(25)
    for _ in range(70):
        x0, y0, a, l = rg.uniform(0, 1), rg.uniform(0, 1), rg.uniform(0, np.pi), rg.uniform(0.02, 0.10)
        dx, dy = (X - x0 + 0.5) % 1 - 0.5, (Y - y0 + 0.5) % 1 - 0.5
        s, t = dx * np.cos(a) + dy * np.sin(a), -dx * np.sin(a) + dy * np.cos(a) + 2.0 * (dx ** 2 + dy ** 2)
        h -= rg.uniform(0.08, 0.26) * np.exp(-(t / 0.0016) ** 2) * np.clip(1 - np.abs(s) / l, 0, 1)
    tuile("cuir", 0.09, 0.0007, h)
    # peau : pores très fins et lignes croisées à peine visibles
    tuile("peau", 0.05, 0.00022, 0.55 - 0.22 * (1 - np.abs(np.tanh(bande(70, 22, 26)))) ** 3 + 0.07 * bande(150, 50, 27) + 0.05 * bande(20, 10, 28))
    # gomme : mate, un peu grenue, traces de moulage
    tuile("gomme", 0.08, 0.0004, 0.5 + 0.11 * bande(60, 30, 29) + 0.06 * bande(160, 50, 30) - 0.22 * (1 - np.abs(np.tanh(bande(9, 5, 31)))) ** 8)


def matieres():
    import rendu as R
    tuiles()

    def regle(m, **k):
        b = next(q for q in m.node_tree.nodes if q.type == "BSDF_PRINCIPLED")
        for a, v in k.items():
            b.inputs[a.replace("_", " ")].default_value = v
        return m
    cuir = regle(V.etoffe("CuirPatine", "cuir", 0.43, 0, sombre=0.30, force=1.0, creux=1.5), Specular_IOR_Level=0.5, Coat_Weight=0.10, Coat_Roughness=0.35)
    gomme = regle(V.etoffe("GommeMate", "gomme", 0.72, 0, sombre=0.12, force=1.0, creux=1.2), Specular_IOR_Level=0.3)
    peau = regle(V.etoffe("PeauFine", "peau", 0.50, 0, sombre=0.04, force=0.8, creux=0.45), Specular_IOR_Level=0.35, Subsurface_Weight=0.35, Subsurface_Radius=(0.012, 0.005, 0.003), Subsurface_Scale=1.0)
    laiton = regle(R.matiere("LaitonVieilli", 0.46, 0, 0.70), Specular_IOR_Level=0.5)
    fil, lacet = R.matiere("Fil", 0.75), R.matiere("Lacet", 0.85)
    for noms, m in (("Bottes Ceinture Passants Bague", cuir), ("Semelles", gomme), ("Tete Cou Mains Chevilles", peau), ("Boutons BoucleBretelle BoucleCeinture Oeillets", laiton),
                    ("FilCuir FilCeinture", fil), ("Lacets", lacet), ("PassantsJean", bpy.data.materials.get("Denim"))):
        for n in noms.split():
            o = bpy.data.objects.get(n)
            if o and m:
                R.donne(o, m)
    # yeux, cils, sourcils et lèvres : pièces à part, la peau est percée de deux fentes
    import visage
    if bpy.data.objects.get("Yeux"):
        visage.matieres()
    # derrière, la ceinture est de toile
    o = bpy.data.objects["Ceinture"]
    if bpy.data.materials.get("Denim"):
        o.data.materials.append(bpy.data.materials["Denim"])
        c = np.empty(len(o.data.polygons) * 3, A.F32)
        o.data.polygons.foreach_get("center", c)
        o.data.polygons.foreach_set("material_index", (A.vers_jeu(c.reshape(-1, 3))[:, 2] < -0.020).astype(np.int32))


def construit():
    """Pose les finitions sur le personnage de l'étape 3, déjà ouvert."""
    import time
    t0 = time.time()

    def dit(x):
        print("FIN %s %.0f s" % (x, time.time() - t0), flush=True)
    C.jambe_axe = lambda y: 0.0850 + (0.0985 - 0.0850) * A.lisse(0.57, 0.36, y)
    bottes()
    chevilles()
    dit("bottes")
    mains()
    dit("mains")
    ceinture()
    vieillit()
    dit("ceinture")
    tete()
    dit("tête")
    matieres()


BUDGET = {"Tete": (5300, True), "Cou": (160, False), "Mains": (2500, True), "Bottes": (3900, True), "Semelles": (1300, True)}


def allege():
    """Version légère : mêmes formes, peu de triangles (grain, patine et coutures se cuiront à l'étape 5)."""
    import exporte as E
    global LEGER
    LEGER = C.LEGER = True
    for n in ("Tete", "Cou", "Mains", "Bottes"):
        E.decime(bpy.data.objects[n], *BUDGET[n])
    garde = bpy.data.objects["Bottes"].data.copy()
    bottes()   # (refait semelles sans crans, lacets et œillets légers)
    bpy.data.objects["Bottes"].data = garde
    E.decime(bpy.data.objects["Semelles"], *BUDGET["Semelles"])
    chevilles()
    ceinture()
    vieillit()
    matieres()
    tot = 0
    for n in (*BUDGET, "Chevilles", "Oeillets", "Lacets", "Ceinture", "Passants", "PassantsJean", "BoucleCeinture"):
        t = len(A.triangles(bpy.data.objects[n].data))
        tot += t
        print("FIN leger", n, t, flush=True)
    print("FIN leger total", tot, flush=True)
