"""Tête du personnage (crâne, visage, oreilles, cou), sculptée aux cotes de la planche du 06/12/2026.

Le contour vient de trois courbes relevées sur la planche : demi-largeur (vue de face), devant et derrière (profil),
en fonction de la hauteur. Les traits (nez, lèvres, orbites, joues) se posent dessus. Mètres affichés, repère du jeu.
"""
import numpy as np

import atelier as A

# yeux : centre, demi-axes ; sourcils ; bouche ; nez ; joues (m)
OEIL = dict(x=0.0700, y=1.1850, a=0.0365, b=0.0360)
BOUCHE = dict(y=1.1075, demi=0.0285, releve=0.0048)
NEZ = dict(y=1.1465, z=0.1615)
JOUE = dict(x=0.090, y=1.1330)

# hauteur, demi-largeur, devant, derrière
PROFILS = np.array([
    [1.0605, 0.000, 0.0900, 0.0900],
    [1.0660, 0.0400, 0.1170, 0.0480],
    [1.0730, 0.0590, 0.1260, 0.0180],
    [1.0830, 0.0790, 0.1335, -0.0180],
    [1.0950, 0.0955, 0.1400, -0.0520],
    [1.1120, 0.1125, 0.1460, -0.0860],
    [1.1300, 0.1245, 0.1500, -0.1110],
    [1.1500, 0.1330, 0.1520, -0.1290],
    [1.1780, 0.1390, 0.1525, -0.1450],
    [1.2100, 0.1435, 0.1560, -0.1550],
    [1.2400, 0.1470, 0.1590, -0.1590],
    [1.2700, 0.1470, 0.1580, -0.1590],
    [1.3050, 0.1380, 0.1465, -0.1480],
    [1.3350, 0.1165, 0.1220, -0.1240],
    [1.3570, 0.0850, 0.0890, -0.0905],
    [1.3680, 0.0540, 0.0560, -0.0570],
    [1.3730, 0.0000, 0.0000, 0.0000],
])


def contour():
    y, w, f, b = PROFILS.T
    c = (f + b) / 2
    d = (f - b) / 2
    return A.pchip(y, w ** 2), A.pchip(y, c), A.pchip(y, d ** 2)


def crane(g):
    W2, C, D2 = contour()
    w2 = np.maximum(W2(g.Y), 1e-6)
    d2 = np.maximum(D2(g.Y), 1e-6)
    c = C(g.Y)
    # section : ellipse un peu carrée vers l'avant (le plan du visage), ronde derrière
    n = 2.0 + 0.35 * A.lisse(0.02, 0.12, g.Z) * A.lisse(1.075, 1.13, g.Y)
    u = np.abs(g.X) / np.sqrt(w2)
    v = np.abs(g.Z - c) / np.sqrt(d2)
    rho = (np.maximum(u, 1e-5) ** n + np.maximum(v, 1e-5) ** n) ** (1 / n)
    dehors = np.maximum(PROFILS[0, 0] - g.Y, g.Y - PROFILS[-1, 0])
    f = (rho - 1) * 0.1
    f = np.where(dehors > 0, np.maximum(f, dehors), f)
    return g.normalise(np.clip(f, -0.08, 0.08).astype(A.F32))


def trace_bouche(x):
    b = BOUCHE
    return b["y"] + b["releve"] * (np.abs(x) / b["demi"]) ** 2.2


def oeil_e(x, y):
    """Ovale de l'œil : 1 au bord ; le haut plus bombé côté intérieur, le bas un peu plus étroit."""
    o = OEIL
    dx = (np.abs(x) - o["x"]) / o["a"]
    dy = (y - o["y"]) / o["b"]
    return np.sqrt(dx ** 2 + dy ** 2 * (1 + 0.10 * np.minimum(dy, 0) ** 2) + 1e-9)


def traits(g, f):
    """Reliefs du visage : déplacements de la surface, devant seulement."""
    x, y = g.X, g.Y
    ax = np.abs(x)
    devant = A.lisse(0.03, 0.09, g.Z)
    h = np.zeros(1, A.F32)
    # joues pleines, pommette sous l'œil, creux léger entre joue et bouche
    h = h + 0.0050 * A.cloche(ax - JOUE["x"], 0.034) * A.cloche(y - 1.126, 0.026)
    h = h - 0.0016 * A.cloche(ax - 0.046, 0.012) * A.cloche(y - 1.106, 0.016)
    # arcades et racine du nez
    h = h + 0.0022 * A.cloche(ax - 0.068, 0.040) * A.cloche(y - 1.234, 0.012)
    h = h - 0.0020 * A.cloche(x, 0.030) * A.cloche(y - 1.186, 0.020)
    # museau : volume doux qui porte les lèvres
    h = h + 0.0048 * A.cloche(x, 0.034) * A.cloche(y - 1.110, 0.018)
    # lèvres et pli
    ym = trace_bouche(x)
    bord = 1 - A.lisse(0.72, 1.12, ax / BOUCHE["demi"])
    h = h + 0.0013 * A.cloche(x, 0.017) * A.cloche(y - ym - 0.0056, 0.0050)
    h = h + 0.0018 * A.cloche(x, 0.015) * A.cloche(y - ym + 0.0066, 0.0058)
    h = h - 0.0022 * bord * A.cloche(y - ym, 0.0016)
    h = h - 0.0022 * A.cloche(ax - BOUCHE["demi"], 0.0038) * A.cloche(y - trace_bouche(np.float32(BOUCHE["demi"])), 0.0034)
    h = h - 0.0016 * A.cloche(x, 0.020) * A.cloche(y - 1.0900, 0.0065)
    # menton rond
    h = h + 0.0030 * A.cloche(x, 0.026) * A.cloche(y - 1.0760, 0.010)
    # sillon du nez à la lèvre
    h = h - 0.0010 * A.cloche(x, 0.0035) * A.cloche(y - 1.1225, 0.006)
    # orbites : l'œil est rentré, bombé, bordé d'une paupière en bourrelet et d'un pli au-dessus
    e = oeil_e(x, y)
    dedans = 1 - A.lisse(0.93, 1.05, e)
    h = h + dedans * (-0.0030 + 0.0030 * np.maximum(1 - e * e, 0))
    haut = A.lisse(-0.2, 0.5, (y - OEIL["y"]) / OEIL["b"])
    h = h + (0.0007 + 0.0012 * haut) * A.cloche(e - 1.10, 0.055)
    h = h - 0.0011 * haut * A.cloche(e - 1.24, 0.030)
    return (f - h * devant).astype(A.F32)


def nez(g, f):
    n = NEZ
    # arête à peine marquée, pointe ronde et relevée, dessous net
    arete = g.capsule((0, 1.180, 0.1395), (0, n["y"] + 0.004, n["z"] - 0.006), 0.0070, 0.0085)
    f = A.union(f, arete, 0.030)
    pointe = g.ellipsoide((0, n["y"], n["z"]), (0.0086, 0.0080, 0.0108))
    f = A.union(f, pointe, 0.014)
    for s in (-1, 1):
        aile = g.ellipsoide((s * 0.0080, n["y"] - 0.0030, n["z"] - 0.0075), (0.0060, 0.0056, 0.0070))
        f = A.union(f, aile, 0.009)
    return f


def oreille(g, s):
    """Pavillon en coupe ouverte vers l'avant : ourlet, gouttière, conque, lobe. s : côté (−1, 1)."""
    # plan de l'oreille : u vers l'arrière et le dehors, v vers le haut, n vers l'avant et le dehors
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
    U = u[0] * x + u[1] * y + u[2] * z
    V = v[0] * x + v[1] * y + v[2] * z
    N = n[0] * x + n[1] * y + n[2] * z
    # contour en œuf : large en haut, étroit au lobe, l'attache plus droite
    demi = 0.0335 + 0.0055 * np.clip(V / 0.045, -1, 1)
    demi = np.where(U < 0, demi * 1.12, demi)
    r = np.sqrt((U / demi) ** 2 + (V / 0.0440) ** 2 + 1e-9)
    # coupe : le bord revient vers l'avant, derrière bombé
    base = 0.0070 * np.minimum(r, 1.2) ** 2 - 0.0035
    ep = 0.0085 * np.sqrt(np.maximum(1.0 - np.clip(r, 0, 1) ** 5, 0)) + 0.0002
    f = np.maximum(np.abs(N - base) - ep, (r - 1) * 0.034)
    f = g.normalise(np.clip(f, -0.02, 0.02).astype(A.F32))
    # gouttière : tout l'intérieur descend d'un cran sous l'ourlet (pas dans le lobe)
    lobe = A.lisse(-0.016, -0.034, V)
    ri = np.sqrt((U / demi) ** 2 + ((V - 0.004) / 0.0420) ** 2 + 1e-9)
    f = f + 0.0050 * (1 - A.lisse(0.45, 0.90, ri)) * (1 - lobe) * A.lisse(0.0, 0.004, N - base)
    # pli intérieur large et doux, en croissant, parallèle au bord arrière
    ra = np.sqrt(((U + 0.004) / 0.0190) ** 2 + ((V + 0.001) / 0.0275) ** 2 + 1e-9)
    f = f - 0.0016 * A.cloche(ra - 0.95, 0.34) * A.lisse(-0.012, 0.006, U + 0.25 * V) * A.lisse(0.0, 0.004, N - base)
    # conque : creux profond vers l'attache
    f = A.creuse(f, g_ell(U + 0.0060, V + 0.0040, N - 0.0065, 0.0130, 0.0200, 0.0110), 0.013)
    # tragus devant le conduit, lobe plein
    f = A.union(f, g_ell(U + 0.0240, V + 0.0080, N - 0.0030, 0.0080, 0.0110, 0.0060), 0.014)
    return A.union(f, g_ell(U + 0.0060, V + 0.0335, N - 0.0010, 0.0150, 0.0115, 0.0075), 0.010)


def g_ell(x, y, z, a, b, c):
    k0 = np.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2)
    k1 = np.sqrt((x / a ** 2) ** 2 + (y / b ** 2) ** 2 + (z / c ** 2) ** 2)
    return (k0 * (k0 - 1) / np.maximum(k1, 1e-6)).astype(A.F32)


def champ_cou(g):
    return g.capsule((0, 0.985, -0.004), (0, 1.110, -0.016), 0.0425, 0.0430)


def champ(g, avec_cou=True):
    f = crane(g)
    f = traits(g, f)
    # dessous du menton : plat doux (la section s'y ferme en pointe)
    f = A.inter(f, 1.0628 - g.Y, 0.006)
    q, t = g.sous((-0.05, 1.10, 0.10), (0.05, 1.21, 0.19))
    f[t] = nez(q, f[t])
    for s in (-1, 1):
        q, t = g.sous((min(s * 0.11, s * 0.21), 1.105, -0.070), (max(s * 0.11, s * 0.21), 1.235, 0.045))
        f[t] = A.union(f[t], oreille(q, s), 0.014)
    return A.union(f, champ_cou(g), 0.020) if avec_cou else f


# ---- couleurs de contrôle (le jeu peint les traits dans son atlas, entities/character/face.js) --------------------
PEAU = "#f0b487"


def couleurs(p):
    """Couleur par point (jeu, n × 3) : peau, rose des joues et des oreilles, yeux, sourcils, bouche."""
    x, y, z = p.T
    ax = np.abs(x)
    s = np.sign(x)
    c = np.tile(A.hexa(PEAU), (len(p), 1))

    def mele(teinte, k):
        nonlocal c
        k = np.clip(k, 0, 1)[:, None]
        c = c * (1 - k) + A.hexa(teinte) * k

    devant = z > 0.06
    # rose : joues, bout du nez, creux des oreilles
    mele("#e9805f", 0.62 * A.cloche(np.hypot((ax - 0.090) / 1.25, y - 1.133), 0.0185) * devant)
    mele("#e58a63", 0.5 * A.cloche(np.hypot(x, y - 1.146), 0.011) * (z > 0.155))
    mele("#df8460", 0.45 * A.cloche(np.hypot(ax - 0.160, y - 1.166), 0.020) * (ax > 0.142))
    net = 0.0009

    def plein(d):
        return 1 - A.lisse(-net, net, d)
    o = OEIL
    e = oeil_e(x, y)
    d = (e - 1) * o["b"]
    dx, dy = ax - o["x"], y - o["y"]
    mele("#f4f1ee", plein(d + 0.001) * devant)
    # iris : grand ovale sous la paupière, un peu vers l'intérieur
    ix, iy = dx + 0.0050, dy - 0.0005
    r = np.hypot(ix / 0.0248, iy / 0.0345)
    dr = np.maximum((r - 1) * 0.025, d + 0.0012)
    mele("#2a1510", plein(dr) * devant)
    di = np.maximum((np.hypot(ix / 0.0228, iy / 0.0325) - 1) * 0.022, d + 0.002)
    t = A.lisse(-0.030, 0.016, iy)[:, None]
    g = A.hexa("#e58a2a") * (1 - t) + A.hexa("#3a1a12") * t
    k = (plein(di) * devant)[:, None]
    c = c * (1 - k) + g * k
    mele("#120b0c", plein((np.hypot(ix / 0.0108, (iy - 0.0005) / 0.0165) - 1) * 0.011) * devant)
    # paupière : ombre sur le haut de l'œil, trait de cils épais en haut et dehors, fin en bas
    mele("#2a1510", 0.55 * plein(d + 0.001) * A.lisse(0.012, 0.030, dy) * devant)
    epais = 0.0012 + 0.0062 * A.lisse(-0.10, 0.75, dy / o["b"]) + 0.0010 * A.lisse(0.2, 0.9, dx / o["a"]) * (dy > -0.01)
    mele("#1c1113", plein(np.abs(d + epais * 0.12) - epais * 0.60) * devant * (0.35 + 0.65 * A.lisse(-0.9, -0.1, dy / o["b"])))
    for dy0, l in ((0.0045, 0.0075), (-0.0035, 0.0055)):
        # deux cils au coin extérieur
        q = np.clip((dx - o["a"] * 0.97) / l, 0, 1)
        dc = np.hypot(dx - o["a"] * 0.97 - q * l, dy - dy0 - q * l * 0.42) - 0.0017 * (1 - q * 0.8)
        mele("#1c1113", plein(dc) * devant)
    # reflets (même côté pour les deux yeux) : un grand, un petit
    gx = x - s * o["x"]
    mele("#ffffff", plein(np.hypot(gx - 0.0075 * np.where(s > 0, 0.4, 1), dy - 0.0150) - 0.0050) * devant)
    mele("#f6c9a0", 0.8 * plein(np.hypot(gx + 0.0130, dy - 0.0100) - 0.0026) * devant)
    # sourcils : fuseau arqué, épais vers l'intérieur
    u = (ax - 0.0365) / 0.0720
    yb = 1.2290 + 0.0125 * np.sin(np.pi * np.clip(u, 0, 1) ** 0.82) - 0.002 * u
    e2 = 0.0066 * np.clip(1 - u, 0, 1) ** 0.50 * A.lisse(-0.02, 0.05, u)
    mele("#42231d", plein(np.abs(y - yb) - e2) * devant * (u > -0.02) * (u < 1))
    # trait de la bouche
    ym = trace_bouche(x)
    em = 0.0011 * (1 - 0.55 * (ax / 0.030) ** 2)
    mele("#7d3527", 0.85 * plein(np.abs(y - ym) - em) * (ax < 0.0295) * devant)
    mele("#dd8264", 0.35 * A.cloche(y - ym + 0.005, 0.0045) * A.cloche(x, 0.014) * devant)
    return c


def construit(pas=0.0014, avec_cou=True):
    g = A.Grille((-0.205, 0.990, -0.175), (0.205, 1.385, 0.190), pas)
    f = champ(g, avec_cou)
    o = g.maille(f, "Tete", lissage=2)
    A.peint(o, couleurs(A.vers_jeu(A.sommets(o.data))))
    return o
