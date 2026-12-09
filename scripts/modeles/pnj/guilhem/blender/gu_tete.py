"""Tête de Guilhem : crâne, visage, oreilles, cou et haut de poitrine ; barbe et moustache (volume mince) ; globes des
yeux et paupières mobiles."""
import numpy as np

import gu_cotes as K
import gu_outils as G
import atelier as A
import corps as C

# hauteur, demi-largeur (face), devant, derrière (profil), sans la barbe
PROFILS = np.array([
    [1.3180, 0.0000, 0.1060, 0.1060],
    [1.3205, 0.0170, 0.1220, 0.0900],
    [1.3255, 0.0300, 0.1320, 0.0750],
    [1.3335, 0.0415, 0.1395, 0.0580],
    [1.3450, 0.0530, 0.1455, 0.0420],
    [1.3600, 0.0640, 0.1500, 0.0200],
    [1.3800, 0.0750, 0.1490, -0.0120],
    [1.4000, 0.0825, 0.1500, -0.0420],
    [1.4250, 0.0880, 0.1510, -0.0740],
    [1.4500, 0.0920, 0.1490, -0.0960],
    [1.4750, 0.0945, 0.1475, -0.1080],
    [1.5000, 0.0950, 0.1490, -0.1140],
    [1.5300, 0.0935, 0.1530, -0.1160],
    [1.5600, 0.0915, 0.1520, -0.1140],
    [1.5950, 0.0870, 0.1440, -0.1060],
    [1.6250, 0.0760, 0.1240, -0.0880],
    [1.6450, 0.0600, 0.0980, -0.0640],
    [1.6570, 0.0400, 0.0680, -0.0360],
    [1.6620, 0.0000, 0.0160, 0.0160],
])
BOUCHE, COIN = 1.4022, 0.0505  # ligne entre les lèvres, demi-largeur
NEZ = np.array([0.0, 1.4430, 0.1700])


def contour():
    y, w, f, b = PROFILS.T
    return A.pchip(y, w ** 2), A.pchip(y, (f + b) / 2), A.pchip(y, ((f - b) / 2) ** 2)


def carrure(y, z):
    """Exposant du contour : visage un peu carré devant, ovale derrière."""
    return 2.0 + 0.42 * A.lisse(0.02, 0.11, z) * A.lisse(1.33, 1.39, y) * A.lisse(1.64, 1.58, y)


def crane(g, marge=0.0):
    W2, Cc, D2 = contour()
    w = np.sqrt(np.maximum(W2(g.Y), 1e-6)) + marge
    d = np.sqrt(np.maximum(D2(g.Y), 1e-6)) + marge
    n = carrure(g.Y, g.Z)
    u, v = np.abs(g.X) / w, np.abs(g.Z - Cc(g.Y)) / d
    rho = (np.maximum(u, 1e-5) ** n + np.maximum(v, 1e-5) ** n) ** (1 / n)
    f = (rho - 1) * 0.08
    dehors = np.maximum(PROFILS[0, 0] - marge - g.Y, g.Y - PROFILS[-1, 0] - marge)
    f = np.where(dehors > 0, np.maximum(f, dehors), f)
    return g.normalise(np.clip(f, -0.08, 0.08).astype(A.F32))


def visage_x(y, z):
    """Demi-largeur du crâne à la hauteur y et à la profondeur z."""
    W2, Cc, D2 = contour()
    y, z = np.asarray(y, float), np.asarray(z, float)
    n = carrure(y, z)
    return np.sqrt(W2(y)) * np.maximum(1 - (np.abs(z - Cc(y)) / np.sqrt(D2(y))) ** n, 0.02) ** (1 / n)


def trait_bouche(x):
    """Hauteur de la ligne des lèvres : presque droite au milieu, coins relevés (sourire fermé)."""
    t = np.minimum(np.abs(x) / COIN, 1.25)
    return BOUCHE + 0.0118 * t ** 2.0 - 0.0005 * A.cloche(x, 0.009)


def ride(x, y, pts, prof, large, bord=0.5):
    """Ride : sillon doux qui s'éteint aux deux bouts, bordé de bourrelets légers."""
    d, s = G.segment(x, y, pts)
    k = np.sin(np.pi * np.clip(s, 0.0, 1.0)) ** 0.7
    return k * prof * (-A.cloche(d, large) + bord * A.cloche(d - 2.1 * large, 1.1 * large))


FRONT = [
    [(-0.0330, 1.5745), (-0.0170, 1.5762), (0.0, 1.5738), (0.0170, 1.5762), (0.0330, 1.5745)],
    [(-0.0290, 1.5610), (-0.0150, 1.5622), (0.0, 1.5600), (0.0150, 1.5622), (0.0290, 1.5610)],
]
# pli de sourire : de l'aile du nez au dehors de la bouche
SOURIRE = [(0.0300, 1.4440), (0.0410, 1.4370), (0.0530, 1.4270), (0.0610, 1.4150), (0.0630, 1.4040)]
PLI_HAUT = [(0.0250, 1.5010), (0.0330, 1.5110), (0.0460, 1.5158), (0.0610, 1.5138), (0.0750, 1.5040)]
CERNE = [(0.0270, 1.4880), (0.0400, 1.4800), (0.0530, 1.4785), (0.0680, 1.4840)]


def traits(g, f):
    x, y, z = g.X, g.Y, g.Z
    ax = np.abs(x)
    O = K.OEIL
    devant = A.lisse(0.035, 0.085, z)
    h = np.zeros(1, A.F32)
    # pommettes hautes et douces, remontées par le sourire ; creux léger sous elles ; mâchoire nette
    h = h + 0.0062 * A.cloche(ax - 0.0600, 0.0220) * A.cloche(y - 1.4560, 0.0200)
    h = h - 0.0022 * A.cloche(ax - 0.0760, 0.0180) * A.cloche(y - 1.4170, 0.0180)
    h = h + 0.0024 * A.cloche(ax - 0.0660, 0.0160) * A.cloche(y - 1.3700, 0.0140)
    # orbites ; arcade sous les sourcils ; racine du nez
    h = h - 0.0075 * A.cloche(ax - 0.0470, 0.0230) * A.cloche(y - O["y"] - 0.0040, 0.0165)
    h = h - 0.0045 * A.cloche(ax - 0.0230, 0.0085) * A.cloche(y - 1.5060, 0.0150)
    h = h + 0.0040 * A.cloche(ax - 0.0460, 0.0300) * A.cloche(y - 1.5330, 0.0100)
    h = h - 0.0016 * A.cloche(x, 0.0120) * A.cloche(y - 1.5480, 0.0140)
    h = h - 0.0024 * A.cloche(ax - 0.0900, 0.0160) * A.cloche(y - 1.5450, 0.0260)  # tempe
    # museau, lèvres : celle du haut mince, celle du bas pleine ; menton
    yb = trait_bouche(x)
    dans = A.lisse(COIN + 0.002, COIN - 0.014, ax)
    h = h + 0.0050 * A.cloche(x, 0.0330) * A.cloche(y - 1.4060, 0.0190)
    h = h + 0.0050 * A.cloche(x, 0.0290) * A.cloche(y - yb + 0.0066, 0.0052) * dans
    h = h + 0.0030 * A.cloche(x, 0.0290) * A.cloche(y - yb - 0.0046, 0.0038) * dans
    h = h - 0.0052 * A.lisse(COIN + 0.004, COIN - 0.006, ax) * A.cloche(y - yb, 0.0017)
    h = h - 0.0040 * A.cloche(np.hypot(ax - COIN - 0.0030, y - trait_bouche(COIN) - 0.0005), 0.0055)
    h = h + 0.0026 * A.cloche(np.hypot(ax - COIN - 0.0120, y - 1.4150), 0.0090)
    h = h - 0.0030 * A.cloche(x, 0.0300) * A.cloche(y - 1.3885 + 4.0 * x * x, 0.0055)
    h = h + 0.0046 * A.cloche(x, 0.0230) * A.cloche(y - 1.3600, 0.0160)
    h = h - 0.0012 * A.cloche(x, 0.0030) * A.cloche(y - 1.4205, 0.0065)  # sillon sous le nez
    for r in FRONT:
        h = h + ride(x, y, r, 0.00042, 0.0016)
    h = h + ride(ax, y, SOURIRE, 0.0030, 0.0034, 0.85)
    return (f - h * devant).astype(A.F32)


def ouverture(ax, y):
    """Distance au bord de l'œil ouvert : amande, coin du dehors un peu plus haut, paupière du haut plus arquée."""
    O = K.OEIL
    u = (ax - O["x"]) / O["a"]
    c = 0.0010 * u  # axe de l'amande, relevé vers le dehors
    d = y - O["y"] - c
    # coins effilés, un peu sous le milieu : la paupière du haut est plus arquée que celle du bas
    w = np.clip(u, -1, 1)
    haut = O["b"] * (1.17 * (1 - np.abs(w) ** 1.95) - 0.16 + 0.10 * w * (1 - w ** 2))
    bas = O["b"] * (0.80 * (1 - np.abs(w) ** 2.1) + 0.16)
    e = np.maximum(d - haut, -d - bas) * 0.82
    loin = np.hypot((np.abs(u) - 1) * O["a"], np.maximum(np.abs(d + 0.16 * O["b"]) - 0.0004, 0))
    return np.where(np.abs(u) > 1, np.maximum(loin, 0.0002), e)


def yeux(g, f):
    """Paupières : une coque autour du globe, ouverte en amande ; pli de la paupière du haut, cerne léger."""
    O = K.OEIL
    ax = np.abs(g.X)
    r = np.sqrt((ax - O["x"]) ** 2 + (g.Y - O["y"]) ** 2 + (g.Z - O["z"]) ** 2)
    haut = A.lisse(-0.002, 0.010, g.Y - O["y"])
    f = A.union(f, (r - O["r"] - 0.0014 - 0.0018 * haut).astype(A.F32), 0.0130)
    dev = A.lisse(0.075, 0.10, g.Z)
    f = f - dev * ride(ax, g.Y, PLI_HAUT, 0.0015, 0.0012, 0.25) - dev * ride(ax, g.Y, CERNE, 0.0006, 0.0018, 0.4)
    return A.creuse(f, np.maximum(ouverture(ax, g.Y), O["z"] - g.Z).astype(A.F32), 0.0020)


def nez(g, f):
    """Droit, assez long, pointe ronde ; ailes et narines."""
    f = A.union(f, g.capsule((0, 1.5180, 0.1430), (0, 1.4580, 0.1640), 0.0108, 0.0130), 0.0210)
    f = A.union(f, g.ellipsoide(NEZ, (0.0172, 0.0140, 0.0158)), 0.0140)
    for s in (-1, 1):
        f = A.union(f, g.ellipsoide((s * 0.0168, 1.4385, 0.1545), (0.0118, 0.0108, 0.0150)), 0.0135)
        # sillon au-dessus et derrière l'aile
        f = f + 0.0016 * A.cloche(np.sqrt((g.X * s - 0.0285) ** 2 + (g.Y - 1.4450) ** 2 + (g.Z - 0.1530) ** 2), 0.0055)
        f = A.creuse(f, g.ellipsoide((s * 0.0098, 1.4285, 0.1620), (0.0058, 0.0036, 0.0080)), 0.0035)
    return f


def ell(x, y, z, a, b, c):
    k0 = np.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2)
    k1 = np.sqrt((x / a ** 2) ** 2 + (y / b ** 2) ** 2 + (z / c ** 2) ** 2)
    return (k0 * (k0 - 1) / np.maximum(k1, 1e-6)).astype(A.F32)


OREILLE = np.array([0.1040, 1.4620, -0.0060])


def oreille(g, s):
    """Pavillon : ourlet roulé, anthélix, conque, tragus, lobe."""
    ang = np.radians(24)  # normale du pavillon : entre le dehors (0) et l'avant (90)
    v = np.array([0.12, 0.985, -0.13])
    v /= np.linalg.norm(v)
    n = np.array([np.cos(ang), 0.0, np.sin(ang)])
    n -= (n @ v) * v
    n /= np.linalg.norm(n)
    u = np.cross(v, n)
    u *= np.sign(u @ np.array([np.sin(ang), 0.0, -np.cos(ang)]))
    x, y, z = g.X * s - OREILLE[0], g.Y - OREILLE[1], g.Z - OREILLE[2]
    U, V, N = (a[0] * x + a[1] * y + a[2] * z for a in (u, v, n))
    H = 0.0355
    demi = 0.0235 + 0.0045 * np.clip(V / H, -1, 1) - 0.0040 * A.lisse(-0.2, -1.0, V / H)
    r = np.sqrt((U / demi) ** 2 + (V / H) ** 2 + 1e-9)
    base = 0.0060 * np.minimum(r, 1.2) ** 2 - 0.0030
    ep = 0.0066 * np.sqrt(np.maximum(1.0 - np.clip(r, 0, 1) ** 5, 0)) + 0.0002
    f = np.maximum(np.abs(N - base) - ep, (r - 1) * 0.022)
    f = g.normalise(np.clip(f, -0.02, 0.02).astype(A.F32))
    face = A.lisse(0.0, 0.0026, N - base)
    lobe = A.lisse(-0.015, -0.026, V)
    ri = np.sqrt((U / demi) ** 2 + ((V - 0.0025) / (H * 0.95)) ** 2 + 1e-9)
    f = f + 0.0056 * (1 - A.lisse(0.56, 0.86, ri)) * (1 - lobe) * face
    ra = np.sqrt(((U + 0.002) / 0.0138) ** 2 + ((V + 0.001) / 0.0205) ** 2 + 1e-9)
    f = f - 0.0036 * A.cloche(ra - 1.00, 0.24) * A.lisse(-0.008, 0.004, U + 0.25 * V) * face
    f = A.creuse(f, ell(U + 0.0050, V + 0.0035, N - 0.0040, 0.0090, 0.0140, 0.0115), 0.005)
    f = A.union(f, ell(U + 0.0150, V + 0.0060, N - 0.0020, 0.0050, 0.0072, 0.0042), 0.007)
    return A.union(f, ell(U + 0.0040, V + 0.0265, N - 0.0005, 0.0094, 0.0080, 0.0054), 0.006)


def cou(g, f):
    """Cou, creux de la gorge et haut de la poitrine, vus dans l'ouverture de la chemise."""
    c = g.capsule((0, 1.2200, 0.0020), (0, 1.4000, -0.0060), 0.0640, 0.0600, (1, 1, 0.94))
    c = A.union(c, g.capsule((0, 1.3100, 0.0560), (0, 1.3300, 0.0500), 0.0120), 0.020)
    p = g.ellipsoide((0, 1.1500, 0.0300), (0.1150, 0.1100, 0.0960))
    c = A.union(c, p, 0.030)
    for s in (-1, 1):  # muscles du cou vers les clavicules
        c = A.union(c, g.capsule((s * 0.0560, 1.3650, 0.0000), (s * 0.0140, 1.2300, 0.0600), 0.0100, 0.0090), 0.026)
    c = np.maximum(c, 1.1350 - g.Y).astype(A.F32)
    return A.union(f, c, 0.012)


def champ(g):
    f = traits(g, crane(g))
    q, t = g.sous((-0.058, 1.405, 0.10), (0.058, 1.555, 0.20))
    f[t] = nez(q, f[t])
    q, t = g.sous((-0.100, 1.445, 0.05), (0.100, 1.550, 0.18))
    f[t] = yeux(q, f[t])
    for s in (-1, 1):
        q, t = g.sous((min(s * 0.080, s * 0.140), 1.415, -0.045), (max(s * 0.080, s * 0.140), 1.510, 0.035))
        f[t] = A.union(f[t], oreille(q, s), 0.006)
    return cou(g, f)


# ---- barbe : volume mince posé sur la mâchoire ------------------------------------------------------------------------
AZ0 = 0.020
# bord du haut : azimut (degrés, 0 devant), hauteur
BORD = A.pchip([0, 18, 27, 33, 40, 49, 58, 67, 74, 80, 88, 95], [1.4050, 1.4050, 1.4060, 1.4070, 1.4090, 1.4170, 1.4280, 1.4420, 1.4590, 1.4720, 1.4760, 1.4760])
# moustache : un seul volume, mince au milieu, qui descend aux coins et rejoint la barbe
MOUSTACHE = [(0.0, 1.4242), (0.0080, 1.4262), (0.0200, 1.4292), (0.0330, 1.4290), (0.0450, 1.4255), (0.0550, 1.4190), (0.0610, 1.4090), (0.0630, 1.3960), (0.0520, 1.3900), (0.0520, 1.4060), (0.0500, 1.4130)]


def zone_barbe(x, y, z):
    """Distance au bord de la barbe, vue en plan (< 0 dedans)."""
    ax = np.abs(x)
    az = np.degrees(np.arctan2(ax, np.maximum(z - AZ0, -0.2)))
    haut = (y - BORD(az)) * 0.80
    # derrière : devant l'oreille, le long de la mâchoire
    arr = (0.0235 - 0.10 * (y - 1.44) - z) * 0.9
    f = A.inter(haut, arr, 0.0060)
    # sous la lèvre : deux jours de peau, la mouche au milieu
    jour = G.poly(ax, y, [(0.0175, 1.4040), (0.0190, 1.3930), (0.0235, 1.3830), (0.0310, 1.3785), (0.0390, 1.3800), (0.0455, 1.3890), (0.0485, 1.4040), (0.0440, 1.4200), (0.0100, 1.4200)])
    levre = np.maximum(ax - 0.0490, np.abs(y - 1.4080) - 0.0135 - 0.0050 * A.lisse(0.016, 0.006, ax) * 0)
    levre = np.where(z > 0.09, levre, 1.0)
    f = A.creuse(f, np.where(z > 0.06, jour, 1.0), 0.0040)
    f = A.creuse(f, levre, 0.0025)
    # (polygone symétrique : pas de fente au milieu)
    q = MOUSTACHE + [(-a, b) for a, b in MOUSTACHE[::-1][:-1]]
    i = MOUSTACHE[:]
    ferme = i + [(0.0400, 1.4092), (0.0250, 1.4060), (0.0, 1.4045)]
    q = ferme + [(-a, b) for a, b in ferme[::-1][1:-1]]
    m = np.where(z > 0.06, G.poly(x, y, q), 1.0)
    # la lèvre du haut reste nue : la moustache s'arrête sur elle
    bord = trait_bouche(x) + 0.0036 * (1 - np.clip(ax / COIN, 0, 1) ** 3)
    m = np.where(ax < COIN, A.inter(m, bord - y, 0.0015), m)
    return A.union(f, m, 0.0040)


def gorge(y, z):
    """Dessous : la barbe s'efface derrière le menton, sur la gorge (> 0 dehors)."""
    return (1.3060 + 0.56 * np.maximum(0.1250 - z, 0) - y) * 0.85


def champ_barbe(g, f):
    """f : champ de la tête. La barbe : la peau gonflée de 3 mm dans la zone, bord rond et net."""
    z = np.maximum(zone_barbe(g.X, g.Y, g.Z), gorge(g.Y, g.Z))
    ep = 0.0030 + 0.0014 * A.cloche(g.X, 0.034) * A.lisse(1.385, 1.355, g.Y)
    ep = ep * np.sqrt(np.clip(-z / 0.0042, 0, 1)) + 0.0002
    return np.maximum(np.maximum(f - ep, z), -(f + 0.0050)).astype(A.F32)


def couleurs(p):
    """Couleur par point (jeu, n × 3), sans ombre : peau, rose des joues, du nez, des oreilles, lèvres."""
    x, y, z = p.T
    ax = np.abs(x)
    c = np.tile(A.hexa(K.PEAU), (len(p), 1))

    def mele(teinte, k):
        nonlocal c
        k = np.clip(k, 0, 1)[:, None]
        c = c * (1 - k) + A.hexa(teinte) * k
    dev = A.lisse(0.035, 0.08, z)
    mele("#df8d6c", 0.90 * A.cloche(np.hypot((ax - 0.0640) / 1.25, y - 1.4500), 0.0240) * dev)
    mele("#cf8063", 0.35 * A.cloche(G.segment(ax, y, SOURIRE)[0], 0.0032) * dev)
    mele("#df8d6c", 0.90 * A.cloche(np.sqrt(x ** 2 + (y - 1.4420) ** 2 + (z - 0.1740) ** 2), 0.0200))
    mele("#dd9474", 0.35 * A.cloche(np.sqrt(x ** 2 + (y - 1.4380) ** 2 + (z - 0.184) ** 2), 0.0110))
    o = A.lisse(0.098, 0.108, ax) * A.lisse(1.41, 1.425, y)
    mele("#e2967a", 0.75 * o)
    mele("#cc7159", 0.70 * o * A.cloche(np.hypot(y - 1.4600, z - 0.0000), 0.0150))
    # paupières un peu plus chaudes, ligne des cils
    d = ouverture(ax, y)
    hau = A.lisse(-0.004, 0.004, y - K.OEIL["y"])
    mele("#cf8d6b", 0.65 * A.cloche(d - 0.0040, 0.0055) * dev * hau)
    mele("#d99a7a", 0.30 * A.cloche(d - 0.0040, 0.0050) * dev * (1 - hau))
    mele("#4b2f26", 0.95 * A.lisse(0.0027, 0.0015, d) * dev * hau)
    mele("#a8674f", 0.60 * A.lisse(0.0016, 0.0006, d) * dev * (1 - hau))
    # lèvres
    yb = trait_bouche(x)
    t = np.clip(ax / COIN, 0, 1)
    bas = 0.0112 * (1 - t ** 1.8) ** 0.9
    haut = 0.0044 * (1 - t ** 3) ** 0.8
    dans = A.lisse(COIN + 0.0005, COIN - 0.003, ax) * dev
    lev = np.where(y < yb, A.lisse(bas + 0.0012, bas - 0.0012, yb - y), A.lisse(haut + 0.0010, haut - 0.0010, y - yb)) * dans
    mele("#d5836a", 0.85 * lev)
    mele("#8c4638", 0.80 * A.cloche(y - yb, 0.0013) * A.lisse(COIN + 0.003, COIN - 0.003, ax) * dev)
    for s in (-1, 1):
        mele("#8d4a3a", 0.8 * A.lisse(0.0075, 0.0045, np.sqrt((x - s * 0.0100) ** 2 + ((y - 1.4310) * 1.2) ** 2 + (z - 0.1650) ** 2)))
    return c


def couleurs_barbe(p):
    """Brun, éclairci de gris au menton ; bord à peine fondu dans la peau ; favori gris vers la tempe."""
    x, y, z = p.T
    c = np.tile(A.hexa(K.BARBE), (len(p), 1))

    def mele(teinte, k):
        nonlocal c
        k = np.clip(k, 0, 1)[:, None]
        c = c * (1 - k) + A.hexa(teinte) * k
    mele("#654636", 0.60 * A.lisse(1.404, 1.415, y) * A.lisse(0.070, 0.058, np.abs(x)) * A.lisse(0.09, 0.11, z))
    mele("#654636", 0.40 * A.cloche(np.hypot(x, y - 1.3850), 0.0120) * A.lisse(0.10, 0.12, z))
    mele("#a99c8f", 0.80 * A.cloche(np.hypot(x, (y - 1.344) * 1.05), 0.036) * A.lisse(0.07, 0.11, z) + 0.10 * C.bruit(p, 60, 3))
    mele(K.TEMPES, 0.85 * A.lisse(1.446, 1.472, y))
    mele("#b9836a", 0.45 * A.lisse(-0.0036, -0.0002, np.maximum(zone_barbe(x, y, z), gorge(y, z))))
    return c


def sens_poil(p):
    """Sens du poil (unitaire, tangent) : vers le bas et l'avant sur la joue, vers le bas au menton, de côté à la moustache."""
    x, y, z = p.T
    s = np.sign(x)
    d = np.stack([0.25 * s * A.lisse(0.0, 0.02, np.abs(x)), -np.ones(len(p)), 0.45 * A.lisse(0.11, 0.05, z)], 1)
    m = (A.lisse(1.400, 1.412, y) * A.lisse(0.070, 0.055, np.abs(x)) * A.lisse(0.09, 0.11, z))[:, None]
    d = d * (1 - m) + np.stack([0.95 * s, -0.55 * np.ones(len(p)), np.zeros(len(p))], 1) * m
    return d


def construit(pas=0.0014):
    g = A.Grille((-0.145, 1.125, -0.130), (0.145, 1.675, 0.200), pas)
    f = champ(g)
    o = g.maille(f, "GTete", 2 if pas < 0.0025 else 1)
    A.peint(o, couleurs(A.vers_jeu(A.sommets(o.data))))
    q, t = g.sous((-0.115, 1.290, 0.000), (0.115, 1.505, 0.190))
    b = q.maille(champ_barbe(q, f[t]), "GBarbe", 3)
    p, n = A.vers_jeu(A.sommets(b.data)).astype(float), A.vers_jeu(A.normales(b.data)).astype(float)
    # poils courts gravés : un bruit étiré dans le sens du poil
    d = sens_poil(p)
    d -= (d * n).sum(1)[:, None] * n
    d /= np.linalg.norm(d, axis=1)[:, None] + 1e-9
    tr = np.cross(n, d)
    e = np.stack([(p * tr).sum(1) * 1.0, (p * d).sum(1) * 0.16, 0 * p[:, 0]], 1)
    h = 0.00040 * C.bruit(e, 230, 5, 9) + 0.00025 * C.bruit(e, 420, 6, 9)
    h = h * A.lisse(-0.0002, -0.0040, np.maximum(zone_barbe(*p.T), gorge(p[:, 1], p[:, 2])))  # bord net
    A.pose_sommets(b.data, A.vers_blender(p + n * h[:, None]))
    A.peint(b, couleurs_barbe(p) * (1 + 0.20 * np.clip(h / 0.0005, -1, 1))[:, None])
    return o


# ---- globes et paupières mobiles ---------------------------------------------------------------------------------
R_IRIS, R_PUPILLE = 0.0122, 0.0056


def globe(s, seg=32):
    """Œil (s : côté) : pupille, iris noisette à dégradé, cerne, blanc, reflets ; points, faces, couleurs. Le bord de
    chaque teinte est une arête du maillage : il reste net de près."""
    O = K.OEIL
    R = O["r"]
    ai, ap = np.arcsin(R_IRIS / R), np.arcsin(R_PUPILLE / R)
    noir, cerne, blanc = "#33261f", "#4a3424", "#efe8df"
    bandes = [([0.0, ap * 0.6, ap], [noir] * 3), ([ap, ap + 0.35 * (ai - ap), ap + 0.80 * (ai - ap)], ["#75583c", "#a07f5c", "#866448"]),
              ([ap + 0.80 * (ai - ap), ai], [cerne, cerne]), ([ai, ai + 0.08, ai + 0.35, 1.30], ["#e6ddd2", blanc, blanc, "#dfcdbf"])]
    P, F, Cc, k = [], [], [], 0
    th = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    for angs, teintes in bandes:
        for a, t in zip(angs, teintes):
            r = R + 0.0008 * A.lisse(ai * 1.15, ai * 0.6, a)  # cornée à peine bombée
            P.append(np.stack([r * np.sin(a) * np.cos(th), r * np.sin(a) * np.sin(th), np.full(seg, r * np.cos(a))], 1))
            c = np.tile(A.hexa(t), (seg, 1))
            if teintes[0] not in (noir, cerne) and a <= ai:
                c = c * (0.85 + 0.45 * np.clip(-np.sin(th), -0.8, 1))[:, None]  # la lumière traverse l'iris vers le bas
            Cc.append(c)
        u = np.arange(seg)
        for i in range(len(angs) - 1):
            a_, b_ = k + i * seg + u, k + i * seg + (u + 1) % seg
            F.append(np.stack([a_, a_ + seg, b_ + seg, b_], 1))
        k += seg * len(angs)
    for (dx, dy), rr in (((0.0038, 0.0042), 0.0022), ((-0.0044, -0.0040), 0.0009)):
        m = 10
        t2 = np.linspace(0, 2 * np.pi, m, endpoint=False)
        q = np.concatenate([[[dx, dy]], np.stack([dx + rr * np.cos(t2), dy + rr * np.sin(t2)], 1)])
        z = np.sqrt((R + 0.0012) ** 2 - (q ** 2).sum(1))
        P.append(np.column_stack([q, z]))
        Cc.append(np.tile(A.hexa("#fdf9f2"), (m + 1, 1)))
        u = np.arange(m)
        F.append(np.stack([np.full(m, k), k + 1 + u, k + 1 + (u + 1) % m, np.full(m, k)], 1))
        k += m + 1
    P = np.concatenate(P) @ K.rot("y", -s * 0.02).T + [s * O["x"], O["y"], O["z"]]
    return P, np.concatenate(F), np.concatenate(Cc)


PAUPIERE_OUVERTE, PAUPIERE_FERMEE = 0.62, -0.46  # élévation du bord de la paupière mobile (rad)


def paupiere(s, nu=14, nv=8):
    """Paupière du haut qui se ferme (os PAUPIERE, axe commun des deux yeux) ; ouverte, elle est cachée dans l'épaisseur
    de la paupière sculptée."""
    O = K.OEIL
    R = O["r"] + 0.0013
    U, V = np.meshgrid(np.linspace(-1.15, 1.15, nu), np.linspace(0, 1, nv))
    e = PAUPIERE_OUVERTE + V * 1.35
    P = np.stack([R * np.sin(U), R * np.cos(U) * np.sin(e), R * np.cos(U) * np.cos(e)], -1).reshape(-1, 3) + [s * O["x"], O["y"], O["z"]]
    c = np.tile(A.hexa("#dda383"), (len(P), 1))
    c[:nu] = A.hexa("#4b2f26")
    return P, C.grille_faces(nu, nv), c


def cils(n=13):
    """Ligne sombre des cils du haut, posée sur le bord de la paupière sculptée (os de la tête) : le regard se lit de loin."""
    import bpy
    O, sup, L = K.OEIL, C.Support(bpy.data.objects["GTete"]), []
    w = np.linspace(-0.96, 1.07, n)
    k = np.clip(w, -1, 1)
    bord = O["y"] + 0.0010 * w + O["b"] * (1.17 * (1 - np.abs(k) ** 1.95) - 0.16 + 0.10 * k * (1 - k ** 2)) + 0.0020 * np.maximum(w - 0.97, 0) / 0.1
    large = 0.0026 * A.lisse(-1.02, -0.2, w) * A.lisse(1.08, 0.92, w) + 0.0003
    for s in (1, -1):
        x = s * (O["x"] + w * O["a"])
        Q, N = sup.rayon(np.column_stack([x, bord + 0.0012, np.full(n, 0.4)]), (0, 0, -1))
        z = Q[:, 2] + 0.0007
        P = np.concatenate([np.column_stack([x, bord - 0.0004, z - 0.0004]), np.column_stack([x, bord + large * 0.5, z + 0.0004]), np.column_stack([x, bord + large, z - 0.0009])])
        L.append((P, C.oriente(P, C.grille_faces(n, 3), np.tile([0, 0, 1.0], (3 * n, 1))), "#3d2820"))
    return L


def yeux_objets():
    G.objet("GCils", cils())
    G.objet("GYeux", [globe(s) for s in (1, -1)])
    G.objet("GPaupieres", [paupiere(s) for s in (1, -1)])
