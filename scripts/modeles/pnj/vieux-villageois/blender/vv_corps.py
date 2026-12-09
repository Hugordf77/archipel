"""Corps habillé du vieux villageois : tunique, manches, mains, pantalon, bandes, bottines (pose de liaison)."""
import numpy as np

import vv_cotes as K
import atelier as A
import corps as C  # outils du personnage principal (courbe, tube, plaque, points, Support, assemble, bruit)

COL = "Vieux villageois"


def solide(g, prof, n=2.15, normalise=True):
    """Solide de sections ovales ; prof : [hauteur, demi-largeur, devant, derrière]."""
    W, F, B = (A.pchip(prof[:, 0], prof[:, k]) for k in (1, 2, 3))
    w, f, b = W(g.Y), F(g.Y), B(g.Y)
    c, d = (f + b) / 2, np.maximum((f - b) / 2, 1e-3)
    rho = (np.maximum(np.abs(g.X) / np.maximum(w, 1e-3), 1e-5) ** n + np.maximum(np.abs(g.Z - c) / d, 1e-5) ** n) ** (1 / n)
    q = (rho - 1) * np.minimum(w, d)
    if normalise:
        q = g.normalise(np.clip(np.broadcast_to(q, g.n), -0.06, 0.06).astype(A.F32))
    return np.maximum(q, np.maximum(prof[0, 0] - g.Y, g.Y - prof[-1, 0])).astype(A.F32)


# ---- tunique -----------------------------------------------------------------------------------------------------
TUNIQUE = np.array([
    [0.4250, 0.1780, 0.1760, -0.1240],
    [0.4550, 0.1860, 0.1850, -0.1290],
    [0.4850, 0.1920, 0.1960, -0.1340],
    [0.5200, 0.1950, 0.2080, -0.1360],
    [0.5600, 0.1920, 0.2190, -0.1340],
    [0.6000, 0.1850, 0.2270, -0.1280],
    [0.6300, 0.1800, 0.2300, -0.1220],
    [0.6600, 0.1810, 0.2380, -0.1210],
    [0.6950, 0.1810, 0.2390, -0.1210],
    [0.7300, 0.1770, 0.2300, -0.1200],
    [0.7700, 0.1680, 0.2070, -0.1170],
    [0.8100, 0.1560, 0.1740, -0.1120],
    [0.8500, 0.1400, 0.1350, -0.1040],
    [0.9000, 0.1120, 0.0980, -0.0880],
    [0.9450, 0.0750, 0.0720, -0.0680],
])


def bas_tunique(x, z):
    """Hauteur de l'ourlet : plus bas devant, remonte sur les côtés."""
    return 0.4400 + 0.75 * np.abs(x) ** 2 + 0.06 * np.maximum(0.05 - z, 0)


def plis_tunique(p):
    """Maille tendue sur le ventre ; plis en étoile sous la ceinture, tirés vers la boucle et les hanches."""
    x, y, z = p.T
    th = np.arctan2(x, z - 0.05)
    sous = A.lisse(0.612, 0.590, y) * A.lisse(0.480, 0.580, y)
    o = np.sin(th * 13 + 1.3 * np.sin(th * 3 + 0.7)) * (0.6 + 0.4 * np.sin(th * 5 + 2))
    h = 0.0026 * sous * o
    dessus = A.lisse(0.650, 0.668, y) * A.lisse(0.735, 0.675, y)
    h += 0.0018 * dessus * np.sin(th * 11 + 2.0 * np.sin(th * 2)) * A.lisse(0.16, 0.03, z)
    # travers au creux des reins et des flancs
    h += 0.0030 * np.sin((y + 0.10 * z) * 150 + 2 * x) * A.lisse(0.02, -0.07, z) * A.lisse(0.64, 0.70, y) * A.lisse(0.86, 0.76, y)
    h += 0.0026 * C.bruit(p * [1, 0.8, 1], 9, 3) + 0.0010 * C.bruit(p, 22, 5)
    # serrée par la ceinture
    h = h * A.lisse(0.478, 0.515, y)
    return h - 0.0085 * A.cloche(y - 0.6300, 0.023)


def tunique(pas=0.003):
    g = A.Grille((-0.22, 0.42, -0.16), (0.22, 0.96, 0.26), pas)
    f = solide(g, TUNIQUE, 2.2)
    # la laine retombe au-dessus des côtes de l'ourlet
    b = bas_tunique(g.X, g.Z) + 0.031
    f = A.inter(f, (b - g.Y).astype(A.F32), 0.016)
    o = g.maille(f, "VTunique", 3)
    p, n = A.vers_jeu(A.sommets(o.data)), A.vers_jeu(A.normales(o.data))
    A.pose_sommets(o.data, A.vers_blender(p + n * plis_tunique(p)[:, None]))
    A.peint(o, K.TUNIQUE)
    # ourlet : côtes verticales (relief dans la matière), un peu rentré, bord rond
    h = A.Grille((-0.21, 0.42, -0.15), (0.21, 0.54, 0.24), min(pas, 0.002))
    d = solide(h, TUNIQUE + np.array([0, -0.0045, -0.0045, 0.0045]), 2.2)
    y0 = bas_tunique(h.X, h.Z)
    f = A.inter(np.abs(d + 0.0060) - 0.0060, np.maximum(y0 - h.Y, h.Y - y0 - 0.060).astype(A.F32), 0.006)
    o = h.maille(f, "VOurlet", 2)
    p, n = A.vers_jeu(A.sommets(o.data)), A.vers_jeu(A.normales(o.data))
    A.pose_sommets(o.data, A.vers_blender(p + n * (0.0016 * C.bruit(p, 12, 8))[:, None]))
    A.peint(o, K.COTES)


# ---- manches -----------------------------------------------------------------------------------------------------
def ovale(g, xc, y, rx, rz, zc):
    """Tube vertical d'axe (xc, zc(y)), demi-axes rx(y) et rz(y)."""
    x, z = g.X - xc, g.Z - zc(g.Y)
    a, b = rx(g.Y), rz(g.Y)
    rho = np.sqrt((x / a) ** 2 + (z / b) ** 2)
    return (rho - 1) * np.sqrt(x * x + z * z) / np.maximum(rho, 1e-5)


SX, SY, SZ = K.REST[K.ARM_R]
COUDE = K.REST[K.FORE_R][1]
POIGNET = (0.5620, 0.6060)  # bas et haut des côtes du poignet


def manches(pas=0.0026):
    g = A.Grille((0.045, 0.585, -0.120), (0.225, 0.950, 0.080), pas)
    cst = A.pchip([0, 1], [SZ, SZ])
    rx = A.pchip([0.590, 0.612, 0.640, 0.700, 0.760, 0.820, 0.870, 0.94], [0.0490, 0.0590, 0.0610, 0.0620, 0.0630, 0.0640, 0.0630, 0.052])
    rz = A.pchip([0.590, 0.612, 0.640, 0.700, 0.760, 0.820, 0.870, 0.94], [0.0600, 0.0690, 0.0690, 0.0680, 0.0670, 0.0690, 0.0680, 0.056])
    f = ovale(g, SX, None, rx, rz, cst)
    f = A.inter(f.astype(A.F32), (0.5950 - g.Y).astype(A.F32), 0.014)
    f = A.inter(f, (g.Y - 0.9280).astype(A.F32), 0.05)
    o = g.maille(f, "VManches", 3)
    p, n = A.vers_jeu(A.sommets(o.data)), A.vers_jeu(A.normales(o.data))
    th = np.arctan2(p[:, 2] - SZ, p[:, 0] - SX)
    y = p[:, 1]
    # coude : plis serrés à la saignée (devant), tassement au-dessus du poignet, torsion légère de la manche
    avant = A.lisse(-0.4, 0.7, np.sin(th))
    h = 0.0042 * avant * np.cos((y - COUDE) * 190 + 1.2 * np.cos(th)) * A.cloche(y - COUDE, 0.032)
    h += 0.0034 * np.sin((y + 0.012 * np.sin(th + 1)) * 210) * A.lisse(0.680, 0.625, y) * (0.6 + 0.4 * np.sin(2 * th + 1))
    h += 0.0030 * np.sin(2 * th + (y - 0.7) * 22) * A.lisse(0.60, 0.68, y) + 0.0022 * C.bruit(p, 12, 4)
    q = p + n * h[:, None]
    paire(o, "VManches", q, K.TUNIQUE)
    g = A.Grille((0.070, 0.550, -0.100), (0.200, 0.625, 0.060), 0.0018)
    f = C.bande(g, SX, SZ, 0.0455, 0.0600, sum(POIGNET) / 2, (POIGNET[1] - POIGNET[0]) / 2 + 0.004, 0.0058, 0.0050)
    o = g.maille(f, "VPoignets", 2)
    p = A.vers_jeu(A.sommets(o.data))
    paire(o, "VPoignets", p + A.vers_jeu(A.normales(o.data)) * (0.0014 * C.bruit(p, 14, 9))[:, None], K.COTES)


def paire(o, nom, p, couleur):
    """Pièce x > 0 et son reflet, dans un seul objet."""
    F = np.array([list(q.vertices) for q in o.data.polygons])
    r = C.assemble(nom, [(p, F), (p * [-1, 1, 1], F[:, ::-1])], couleur if isinstance(couleur, str) else "#ffffff")
    if not isinstance(couleur, str):
        A.peint(r, np.concatenate([couleur, couleur]))
    return r


# ---- mains -------------------------------------------------------------------------------------------------------
# dessinées dans la pose de la planche (main gauche du personnage, x > 0) : paume vers la cuisse, pouce devant
DOIGTS = [  # z de la racine, articulations (x, y), z du bout, rayons
    (0.0265, [(0.3080, 0.5080), (0.3095, 0.4630), (0.2930, 0.4300), (0.2700, 0.4170)], 0.0235, (0.0190, 0.0178, 0.0152)),
    (-0.0060, [(0.3100, 0.5060), (0.3115, 0.4560), (0.2940, 0.4210), (0.2680, 0.4100)], -0.0065, (0.0192, 0.0180, 0.0155)),
    (-0.0385, [(0.3080, 0.5080), (0.3080, 0.4610), (0.2890, 0.4270), (0.2640, 0.4170)], -0.0360, (0.0186, 0.0174, 0.0150)),
    (-0.0680, [(0.3020, 0.5140), (0.3010, 0.4750), (0.2840, 0.4470), (0.2620, 0.4370)], -0.0625, (0.0168, 0.0152, 0.0134)),
]
POUCE = [(0.2760, 0.5600, 0.0240), (0.2600, 0.5240, 0.0500), (0.2390, 0.4920, 0.0565)]


def champ_main(g):
    # mains grandes et souples : volumes charnus, articulations fondues ; poignet dans l'axe de la manche
    f = g.capsule((0.2420, 0.6350, -0.008), (0.2760, 0.5700, -0.006), 0.0370, 0.0380, (1, 1, 0.80))
    dos = g.capsule((0.2800, 0.5640, -0.008), (0.3030, 0.5020, -0.020), 0.0330, 0.0260, (1.0, 1.0, 0.50))
    f = A.union(f, dos, 0.030)
    f = A.union(f, g.ellipsoide((0.2700, 0.5420, 0.0180), (0.0270, 0.0360, 0.0270)), 0.022)  # éminence du pouce
    f = A.union(f, g.ellipsoide((0.2740, 0.5330, -0.0460), (0.0240, 0.0340, 0.0240)), 0.022)
    doigts = None
    plat = (1, 1, 1.10)
    for z0, art, z1, r in DOIGTS:
        P = [(x, y, z0 + (z1 - z0) * k / 3) for k, (x, y) in enumerate(art)]
        rr = (r[0], r[0] * 0.99, r[1], r[2])
        d = g.capsule((P[0][0] - 0.004, P[0][1] + 0.024, P[0][2] * 0.92), P[0], rr[0] * 0.95, rr[0], plat)
        for k in range(3):
            d = A.union(d, g.capsule(P[k], P[k + 1], rr[k], rr[k + 1], plat), 0.012)
        doigts = d if doigts is None else A.union(doigts, d, 0.0042)
    f = A.union(f, doigts, 0.0180)
    pouce = A.union(g.capsule(POUCE[0], POUCE[1], 0.0240, 0.0200), g.capsule(POUCE[1], POUCE[2], 0.0198, 0.0172), 0.012)
    return A.union(f, pouce, 0.0160)


def ongles():
    """Centre, axes (travers, long, dehors) et demi-tailles des ongles, pose de la planche."""
    out = []
    for z0, art, z1, r in DOIGTS:
        a, b = np.array([*art[2], z1]), np.array([*art[3], z1])
        t = (b - a) / np.linalg.norm(b - a)
        n = np.cross(t, [0, 0, 1.0])
        n *= np.sign(n @ [0.5, -1, 0])
        out.append((b + n * r[2] * 0.90 + t * r[2] * 0.22, np.array([0, 0, 1.0]), t, n, r[2] * 0.74, r[2] * 0.86))
    a, b = np.array(POUCE[1]), np.array(POUCE[2])
    t = (b - a) / np.linalg.norm(b - a)
    n = np.array([0.25, 0.0, 1.0])
    n -= (n @ t) * t
    n /= np.linalg.norm(n)
    out.append((b + n * 0.0160 + t * 0.0030, np.cross(t, n), t, n, 0.0108, 0.0122))
    return out


def mains(pas=0.0014):
    g = A.Grille((0.195, 0.375, -0.105), (0.340, 0.665, 0.095), pas)
    f = champ_main(g)
    for c, u, t, n, a, b in ongles():
        x, y, z = g.X - c[0], g.Y - c[1], g.Z - c[2]
        U, V, N = (q[0] * x + q[1] * y + q[2] * z for q in (u, t, n))
        e = (np.abs(U / a) ** 2.6 + np.abs(V / b) ** 2.6 + 1e-9) ** (1 / 2.6)
        pres = A.lisse(0.010, 0.004, np.abs(N))
        # l'ongle : plaque à peine en relief, bordée d'un sillon
        f = f - pres * (0.0007 * A.lisse(1.0, 0.85, e) - 0.0011 * A.cloche(e - 1.06, 0.11))
    # plis aux articulations des doigts, côté dos
    o = g.maille(f.astype(A.F32), "VMains", 2)
    p = A.vers_jeu(A.sommets(o.data))
    c = np.tile(A.hexa(K.PEAU), (len(p), 1))

    def mele(teinte, k):
        nonlocal c
        k = np.clip(k, 0, 1)[:, None]
        c = c * (1 - k) + A.hexa(teinte) * k
    mele("#e0a88c", np.full(len(p), 0.45))
    mele("#dc9a80", 0.60 * A.lisse(0.500, 0.415, p[:, 1]))
    for z0, art, z1, r in DOIGTS:
        for k in (0, 1):
            q = np.array([*art[k], z0])
            mele("#d8937c", 0.38 * A.cloche(np.linalg.norm(p - q - [0.012, 0, 0], axis=1), 0.015))
    for cc, u, t, n, a, b in ongles():
        d = p - cc
        e = (np.abs(d @ u / a) ** 2.6 + np.abs(d @ t / b) ** 2.6) ** (1 / 2.6)
        mele("#e9bda6", 0.75 * A.lisse(1.0, 0.88, e) * (np.abs(d @ n) < 0.006))
    paire(o, "VMains", K.vers_liaison(p, K.HAND_R), c)


# ---- pantalon, bandes --------------------------------------------------------------------------------------------
def pantalon(pas=0.003):
    g = A.Grille((-0.205, 0.262, -0.115), (0.205, 0.580, 0.145), pas)
    ax = np.abs(g.X)
    y = g.Y
    xc = A.pchip([0.27, 0.32, 0.40, 0.50], [0.1060, 0.1080, 0.1010, 0.0920])
    zc = A.pchip([0.27, 0.32, 0.40, 0.50], [0.0040, 0.0080, 0.0140, 0.0150])
    rx = A.pchip([0.268, 0.285, 0.310, 0.345, 0.400, 0.460, 0.540], [0.0580, 0.0680, 0.0755, 0.0750, 0.0740, 0.0790, 0.0800])
    rz = A.pchip([0.268, 0.285, 0.310, 0.345, 0.400, 0.460, 0.540], [0.0660, 0.0770, 0.0850, 0.0850, 0.0860, 0.0900, 0.0900])
    X, Z = ax - xc(y), g.Z - zc(y)
    a, b = rx(y), rz(y)
    rho = np.sqrt((X / a) ** 2 + (Z / b) ** 2)
    j = (rho - 1) * np.sqrt(X * X + Z * Z) / np.maximum(rho, 1e-5)
    j = A.inter(j.astype(A.F32), np.maximum(0.2745 - y, y - 0.540).astype(A.F32), 0.020)
    bassin = g.ellipsoide((0, 0.520, 0.018), (0.158, 0.075, 0.118))
    o = g.maille(A.union(j, bassin, 0.030), "VPantalon", 3)
    p, n = A.vers_jeu(A.sommets(o.data)), A.vers_jeu(A.normales(o.data))
    s = np.sign(p[:, 0])
    th = np.arctan2(p[:, 2] - 0.008, np.abs(p[:, 0]) - 0.106)
    y = p[:, 1]
    # fronces du lien sous le genou, bouffant, plis mous à l'arrière du genou
    h = 0.0017 * np.sin(th * 9 + s * 1.1 + 1.5 * np.sin(th * 2)) * A.lisse(0.330, 0.286, y)
    h += 0.0036 * np.sin((y + 0.010 * np.sin(th * 2 + s)) * 130 + s) * A.lisse(0.0, -0.8, np.sin(th)) * A.cloche(y - 0.345, 0.045)
    h += 0.0034 * C.bruit(p * [1, 0.7, 1], 10, 6)
    A.pose_sommets(o.data, A.vers_blender(p + n * h[:, None]))
    A.peint(o, K.PANTALON)


def mollet(y, th, e=0.0):
    """Point du mollet (x > 0) à la hauteur y et à l'angle th, à e de la surface."""
    rx = np.interp(y, [0.14, 0.20, 0.24, 0.29], [0.0455, 0.0485, 0.0525, 0.0540]) + e
    rz = np.interp(y, [0.14, 0.20, 0.24, 0.29], [0.0530, 0.0555, 0.0590, 0.0600]) + e
    zc = np.interp(y, [0.14, 0.20, 0.29], [-0.0120, -0.0080, -0.0010])
    return np.stack([0.1060 + rx * np.sin(th), y, zc + rz * np.cos(th)], -1)


# bandes : hauteur du milieu, pente (cosinus, sinus : hauteur gagnée devant, dehors), demi-hauteur, épaisseur
TOURS = [(0.1700, 0.004, -0.006, 0.0250, 0.0012), (0.2020, -0.006, 0.013, 0.0215, 0.0026), (0.2660, 0.003, -0.007, 0.0230, 0.0020),
         (0.2380, 0.004, -0.015, 0.0200, 0.0046), (0.2110, 0.002, 0.016, 0.0160, 0.0058)]


def bandes(nu=72, nv=9):
    """Cinq tours de toile superposés, qui se croisent ; un reflet et des pentes inversées pour l'autre jambe."""
    out = []
    for s in (1, -1):
        # chaussette de toile sous les bandes : aucun jour entre les tours
        U, Y = np.meshgrid(np.linspace(0, 2 * np.pi, nu // 2, endpoint=False), np.linspace(0.135, 0.292, 3))
        F = C.grille_faces(nu // 2, 3, True)
        out.append((mollet(Y, U, -0.0012).reshape(-1, 3) * [s, 1, 1], F if s > 0 else F[:, ::-1], "#a39273"))
        for k, (y0, c, d, demi, e) in enumerate(TOURS):
            # version du jeu (peu de rangs) : serrés aux deux bords, le pli de la bande reste net
            U, V = np.meshgrid(np.linspace(0, 2 * np.pi, nu, endpoint=False), np.linspace(-1, 1, nv) if nv > 5 else [-1, -0.9, 0.9, 1])
            nl = V.shape[0]
            dd = d * (1 if s > 0 else -0.8)
            y = y0 + c * np.cos(U) + dd * np.sin(U) + 0.0016 * np.sin(3 * U + k * 2) + V * demi * (1 + 0.10 * np.sin(2 * U + k))
            # bord de la bande : épaisseur franche, ourlée ; tension en travers
            ep = e + 0.0030 * C.arrondi(1 - np.abs(V), 0.16) - 0.0030 + 0.0007 * np.sin(V * 5 + U * 2 + k) * (1 - V * V)
            ep = np.where(np.abs(V) > 0.999, -0.003, ep)
            P = mollet(y, U, ep).reshape(-1, 3)
            F = C.grille_faces(nu, nl, True)
            out.append((P * [s, 1, 1], F if s > 0 else F[:, ::-1], K.BANDES))
    return C.assemble("VBandes", out, K.BANDES)


# ---- bottines ----------------------------------------------------------------------------------------------------
BOTTE = dict(x=0.1060, z=-0.0100, lacet=0.36)  # pointe ouverte vers l'extérieur


def pose_botte(p, s=1):
    c, sn = np.cos(BOTTE["lacet"]), np.sin(BOTTE["lacet"])
    q = np.asarray(p, float)
    return np.stack([s * (BOTTE["x"] + c * q[:, 0] + sn * q[:, 2]), q[:, 1], BOTTE["z"] - sn * q[:, 0] + c * q[:, 2]], 1)


def semelle2d(x, z, marge=0.0):
    """Contour de la semelle vue de dessus : talon rond, cambrure, avant très large et rond."""
    zz = np.clip(z, -0.0300, 0.1330)
    w = A.pchip([-0.03, 0.02, 0.06, 0.10, 0.133], [0.0530, 0.0520, 0.0570, 0.0640, 0.0640])(zz)
    return np.hypot(x - 0.004 * A.lisse(0.02, 0.10, z), z - zz) - (w + marge)


def champ_semelle(g):
    d = semelle2d(g.X, g.Z, 0.0055)
    haut = 0.0290 + 0.0035 * A.lisse(0.08, 0.19, g.Z)
    rond = 0.0042
    qx, qy = d + rond, np.abs(g.Y - haut / 2) - (haut / 2 - rond)
    f = (np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - rond).astype(A.F32)
    # talon détaché de l'avant, crans dans l'épaisseur
    creux = np.maximum(np.maximum(0.004 - g.Z, g.Z - 0.052 - 0.4 * g.Y), g.Y - 0.0125)
    f = A.creuse(f, creux.astype(A.F32), 0.003)
    a = np.arctan2(g.X, g.Z - 0.075)
    cran = np.maximum(np.abs((a * 14 / (2 * np.pi)) % 1 - 0.5) * 0.075 - 0.0052, np.maximum(g.Y - 0.0130, -(d + 0.014)))
    return A.creuse(f, cran.astype(A.F32), 0.0020)


def champ_bottine(g):
    x, y, z = g.X, g.Y, g.Z
    # bout très rond, cou-de-pied bas, talon, tige courte
    f = g.ellipsoide((0.004, 0.0640, 0.1270), (0.0655, 0.0520, 0.0680))
    f = A.union(f, g.ellipsoide((0.002, 0.0640, 0.0620), (0.0610, 0.0560, 0.0760)), 0.030)
    f = A.union(f, g.ellipsoide((0, 0.0680, -0.0220), (0.0560, 0.0620, 0.0570)), 0.028)
    f = A.union(f, g.capsule((0, 0.0840, 0.0620), (0, 0.1250, 0.0080), 0.0440, 0.0510), 0.032)
    tige = ovale(g, 0.0, None, A.pchip([0.05, 0.10, 0.16, 0.20], [0.050, 0.0500, 0.0520, 0.0540]), A.pchip([0.05, 0.10, 0.16, 0.20], [0.0560, 0.0560, 0.0580, 0.0600]), A.pchip([0, 1], [-0.002, -0.002]))
    f = A.union(f, np.maximum(tige, y - 0.1720).astype(A.F32), 0.018)
    # plis de marche sur le cou-de-pied, couture du contrefort au talon
    f = f - 0.0024 * np.sin((y - 0.55 * z) * 190 + 1.4 * np.sin(x * 40)) * A.cloche(y - 0.103, 0.022) * A.cloche(z - 0.055, 0.032)
    cf = y - 0.1290 + 46.0 * np.maximum(z + 0.060, 0) ** 2 * 0.55
    f = f - 0.0020 * A.lisse(0.0015, -0.0015, np.maximum(cf + 2.2 * np.maximum(z + 0.032, 0), z + 0.004))
    # tige creuse, les bandes y descendent
    trou = np.maximum(tige + 0.0055, 0.110 - y).astype(A.F32)
    f = A.creuse(f.astype(A.F32), trou, 0.003)
    return np.maximum(f, 0.0230 - y).astype(A.F32)


def champ_revers(g):
    """Revers rabattu : large bande évasée autour de la tige, ouverte devant, coins ronds."""
    x, y, z = g.X, g.Y, g.Z
    yh = 0.1870 + 0.0080 * A.lisse(0.03, -0.05, z)
    bas = 0.1330 - 0.0030 * A.lisse(0.0, -0.05, z)
    ev = 0.0085 * A.lisse(0.185, 0.130, y)
    r = ovale(g, 0.0, None, A.pchip([0, 1], [0.0555, 0.0555]), A.pchip([0, 1], [0.0620, 0.0620]), A.pchip([0, 1], [-0.002, -0.002]))
    q = np.abs(r - ev) - 0.0055
    # rond du pli, en haut
    f = A.inter(q.astype(A.F32), (y - yh).astype(A.F32), 0.009)
    f = A.inter(f, (bas - y).astype(A.F32), 0.005)
    ouvert = np.where(z > 0, 0.0235 - 0.10 * (0.190 - y) - np.abs(x + 0.004), -1.0)
    return A.inter(f, ouvert.astype(A.F32), 0.007)


def bottines(pas=0.0018):
    def pose(nom, champ, boite, couleur, pas_, lissage=2, rel=None):
        g = A.Grille(*boite, pas_)
        o = g.maille(champ(g), nom, lissage)
        p, n = A.vers_jeu(A.sommets(o.data)), A.vers_jeu(A.normales(o.data))
        if rel:
            p = p + n * rel(p)[:, None]
        F = np.array([list(q.vertices) for q in o.data.polygons])
        o = C.assemble(nom, [(pose_botte(p), F), (pose_botte(p, -1), F[:, ::-1])], couleur)
        if couleur == K.CUIR:
            # cuir usé : bout et arêtes éclaircis par le frottement, bas et creux plus sombres, taches larges
            k = 0.45 * A.lisse(0.10, 0.17, p[:, 2]) * A.lisse(0.05, 0.10, p[:, 1]) + 0.30 * A.lisse(0.160, 0.192, p[:, 1]) + 0.30 * C.bruit(p, 16, 41)
            t = A.hexa(couleur)[None] * (1 - np.clip(k, 0, 1))[:, None] + A.hexa("#97613f")[None] * np.clip(k, 0, 1)[:, None]
            b = np.clip(0.55 * A.lisse(0.055, 0.028, p[:, 1]) - 0.35 * C.bruit(p, 11, 42), 0, 1)[:, None]
            t = t * (1 - b) + A.hexa("#5d3624") * b
            A.peint(o, np.concatenate([t, t]))
        return o
    cuir = lambda p: 0.0016 * C.bruit(p, 14, 12) + 0.0005 * C.bruit(p, 40, 13)
    pose("VBottines", champ_bottine, ((-0.085, 0.015, -0.095), (0.09, 0.185, 0.205)), K.CUIR, pas, rel=cuir)
    pose("VRevers", champ_revers, ((-0.085, 0.115, -0.090), (0.085, 0.205, 0.085)), K.CUIR, pas, rel=lambda p: 0.0026 * C.bruit(p, 11, 14))
    pose("VSemelles", champ_semelle, ((-0.085, -0.006, -0.100), (0.09, 0.040, 0.210)), K.SEMELLE, pas)
