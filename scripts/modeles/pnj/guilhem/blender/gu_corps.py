"""Corps habillé de Guilhem : manteau (buste, pans, col, revers), chemise et lacet, manches, mains, pantalon, bottes.
Pose de liaison (bras à la verticale), sauf les mains, dessinées dans la pose de la planche."""
import numpy as np

import gu_cotes as K
import gu_outils as G
import atelier as A
import corps as C

# ---- manteau -----------------------------------------------------------------------------------------------------
# hauteur, demi-largeur, devant, derrière
MANTEAU = np.array([
    [0.4900, 0.2240, 0.1680, -0.1560],
    [0.5400, 0.2150, 0.1680, -0.1470],
    [0.6170, 0.2010, 0.1660, -0.1360],
    [0.6800, 0.1890, 0.1640, -0.1280],
    [0.7200, 0.1800, 0.1620, -0.1210],
    [0.7600, 0.1705, 0.1595, -0.1130],
    [0.8000, 0.1610, 0.1565, -0.1050],
    [0.8500, 0.1480, 0.1520, -0.0950],
    [0.8950, 0.1350, 0.1470, -0.0880],
    [0.9400, 0.1350, 0.1490, -0.0880],
    [0.9800, 0.1375, 0.1530, -0.0900],
    [1.0300, 0.1410, 0.1560, -0.0930],
    [1.0800, 0.1450, 0.1550, -0.0960],
    [1.1300, 0.1490, 0.1480, -0.0980],
    [1.1800, 0.1480, 0.1360, -0.0970],
    [1.2200, 0.1330, 0.1200, -0.0930],
    [1.2500, 0.1120, 0.1010, -0.0870],
    [1.2750, 0.0920, 0.0840, -0.0790],
    [1.2950, 0.0800, 0.0740, -0.0720],
])
EP = 0.0085  # épaisseur de la laine (pans)
# ouverture en V sous la ceinture : sommet et coins du bas (x, hauteur), fente du dos
V_HAUT, V_DROIT, V_GAUCHE = (-0.0255, 0.8260), (-0.1120, 0.5640), (0.0940, 0.5610)
FENTE = dict(y=0.7740, x=0.0350, bas=0.5280)
COTE = 0.6170  # hauteur de l'ourlet sur les côtés


def ourlet(x, z):
    """Hauteur de l'ourlet : bas aux coins de devant et de la fente, remonté sur les hanches."""
    ax = np.abs(x)
    av = np.where(x < 0, np.interp(ax, [0, 0.112, 0.202], [0.5060, 0.5640, COTE]), np.interp(ax, [0, 0.094, 0.202], [0.5080, 0.5610, COTE]))
    ar = np.interp(ax, [0, 0.035, 0.202], [0.5130, 0.5290, COTE])
    return av + (ar - av) * A.lisse(0.030, -0.030, z)


def bord_v(y):
    """x des deux bords de l'ouverture de devant à la hauteur y."""
    t = (V_HAUT[1] - y)
    return (V_HAUT[0] + t * (V_DROIT[0] - V_HAUT[0]) / (V_HAUT[1] - V_DROIT[1]), V_HAUT[0] + t * (V_GAUCHE[0] - V_HAUT[0]) / (V_HAUT[1] - V_GAUCHE[1]))


def bord_fente(y):
    t = np.clip(FENTE["y"] - y, 0, 1)
    return 0.0015 + FENTE["x"] * (t / (FENTE["y"] - FENTE["bas"])) ** 0.9


def dist_bords(x, y, z):
    """Distance au bord des pans le plus proche (ourlet, ouverture, fente), > 0 dans l'étoffe."""
    xd, xg = bord_v(y)
    av = np.where(z > 0.02, np.where(y > V_HAUT[1], np.hypot(x - V_HAUT[0], y - V_HAUT[1]), np.where(x < (xd + xg) / 2, xd - x, x - xg) * 0.94), 1.0)
    ar = np.where(z < 0.0, np.where(y > FENTE["y"], np.hypot(x, y - FENTE["y"]), np.abs(x) - bord_fente(y)), 1.0)
    return np.minimum(np.minimum(av, ar), (y - ourlet(x, z)) * 0.95)


# revers : coin du haut (bord du col), coin du dehors, pointe ; x > 0 : celui de gauche, qui passe dessus
REVERS_G = [(0.0640, 1.2420), (0.1080, 1.1920), (0.0560, 1.1290), (-0.0430, 1.0640), (-0.0300, 1.1060), (0.0060, 1.1500), (0.0420, 1.1990)]
REVERS_D = [(-0.0640, 1.2420), (-0.1080, 1.1920), (-0.0640, 1.1480), (-0.0180, 1.1020), (0.0020, 1.1250), (-0.0180, 1.1520), (-0.0440, 1.1990)]
# jour entre les revers, où se voient la chemise et la gorge
JOUR = [(-0.0640, 1.2420), (-0.0440, 1.1990), (-0.0210, 1.1540), (-0.0030, 1.1280), (0.0060, 1.1500), (0.0420, 1.1990), (0.0640, 1.2420), (0.0900, 1.3400), (-0.0900, 1.3400)]


def buste(g, marge=0.0):
    f = G.solide(g, MANTEAU, 2.25, marge)
    # carrure : du cou à la pointe des épaules
    for s in (-1, 1):
        e = g.capsule((s * 0.0600, 1.2330, -0.0060), (s * 0.1580, 1.2030, -0.0160), 0.0480 + marge, 0.0500 + marge, (1, 1, 0.86))
        f = A.union(f, e, 0.030)
    return f


def plis_manteau(p):
    """Laine épaisse : tension autour des fermoirs, plis mous à la taille, vagues larges des pans."""
    x, y, z = p.T
    th = np.arctan2(x, z - 0.03)
    h = 0.0012 * np.sin(th * 9 + 1.5 * np.sin(2 * th)) * A.lisse(0.975, 0.945, y) * A.lisse(0.900, 0.925, y)
    h += 0.0016 * np.sin((y + 0.25 * np.abs(x)) * 120 + 1) * A.cloche(y - 0.955, 0.022) * A.lisse(0.06, 0.12, np.abs(x))
    h += 0.0030 * np.sin(th * 5 + 0.6) * A.lisse(0.82, 0.60, y)
    # tirants des fermoirs
    for yf in FERMOIRS:
        h += 0.0012 * np.sin(np.arctan2(y - yf, x + 0.055) * 7) * A.cloche(np.hypot(x + 0.055, y - yf) - 0.030, 0.020) * A.lisse(0.08, 0.12, z)
    h += 0.0018 * C.bruit(p * [1, 0.6, 1], 7, 3) * A.lisse(1.2, 1.1, y)
    return h - 0.0040 * A.cloche(y - 0.895, 0.022)


FERMOIRS = (1.0280, 0.9710)


def champ_manteau(g):
    d = buste(g)
    # pan gauche par-dessus le droit : une épaisseur de plus, le long d'une ligne verticale
    ligne = np.interp(g.Y, [0.82, 0.90, 1.00, 1.064], [-0.0300, -0.0500, -0.0520, -0.0440])
    dessus = A.lisse(-0.0014, 0.0014, g.X - ligne) * A.lisse(0.10, 0.02, g.X) * A.lisse(0.08, 0.12, g.Z) * A.lisse(1.075, 1.060, g.Y)
    d = d - 0.0030 * dessus
    # plein au-dessus de la taille, creux dessous
    coque = np.where(g.Y > 0.86, d, np.maximum(d, -(d + EP)))
    coque = np.where((g.Y <= 0.865) & (g.Y > 0.855), np.maximum(d, -(d + EP + (g.Y - 0.855) * 6)), coque)
    f = A.inter(coque.astype(A.F32), (ourlet(g.X, g.Z) - g.Y).astype(A.F32), 0.0060)
    xd, xg = bord_v(g.Y)
    v = np.maximum(np.maximum(xd - g.X, g.X - xg) * 0.94, np.maximum(g.Y - V_HAUT[1], 0.02 - g.Z))
    f = A.creuse(f, v.astype(A.F32), 0.0060)
    t = np.maximum(np.maximum(np.abs(g.X) - bord_fente(g.Y), g.Y - FENTE["y"]), g.Z)
    f = A.creuse(f, t.astype(A.F32), 0.0060)
    # encolure : la gorge et la chemise passent dedans
    j = np.maximum(G.poly(g.X, g.Y, JOUR), 0.015 - g.Z)
    f = A.creuse(f, j.astype(A.F32), 0.0040)
    tr = G.tube(g, 0.0, 0.0, A.pchip([1.20, 1.30], [0.072, 0.078]), A.pchip([1.20, 1.30], [0.066, 0.070]))
    return A.creuse(f, np.maximum(tr, 1.205 - g.Y).astype(A.F32), 0.0040)


def manteau(pas=0.0028):
    g = A.Grille((-0.235, 0.495, -0.170), (0.235, 1.300, 0.185), pas)
    o = g.maille(champ_manteau(g), "GManteau", 2)
    p, n = A.vers_jeu(A.sommets(o.data)).astype(float), A.vers_jeu(A.normales(o.data)).astype(float)
    b = dist_bords(*p.T)
    h = plis_manteau(p) * A.lisse(0.0, 0.02, b)
    # bord épais : bourrelet, puis le creux de la surpiqûre ; couture du milieu du dos
    h += np.where(p[:, 1] < 0.84, 0.0010 * A.lisse(0.0120, 0.0100, b) - 0.0010 * A.cloche(b - 0.0120, 0.0016), 0)
    h -= 0.0011 * A.cloche(p[:, 0], 0.0022) * (p[:, 2] < -0.03) * A.lisse(0.770, 0.785, p[:, 1])
    dehors = (np.abs(n[:, 1]) < 0.9)
    A.pose_sommets(o.data, A.vers_blender(p + n * (h * dehors)[:, None]))
    A.peint(o, K.MANTEAU)
    return o


def revers(pas=0.0018):
    """Revers rabattus : une patte bleue au bord épais, le corail un peu en creux dedans."""
    bleu, rouge = [], []
    for k, poly in enumerate((REVERS_D, REVERS_G)):
        g = A.Grille((-0.125, 1.045, 0.030), (0.125, 1.255, 0.190), pas)
        d = buste(g)
        q = G.poly(g.X, g.Y, poly)
        # le revers de gauche passe sur l'autre ; il décolle un peu vers son coin
        haut = 0.0050 + 0.0034 * k + 0.0050 * A.lisse(0.05, 0.11, np.abs(g.X)) * A.lisse(1.15, 1.20, g.Y)
        c = np.abs(d - haut * 0.5) - (haut * 0.5 + 0.0010)
        f = A.inter(np.maximum(c, 0.03 - g.Z).astype(A.F32), q.astype(A.F32), 0.0040)
        f = f + 0.0016 * A.lisse(-0.0050, -0.0075, q) * (d > haut * 0.5)
        bleu.append((*G.brut(g.maille(f.astype(A.F32), "Tmp", 2)), K.MANTEAU))
        c = np.abs(d - haut * 0.5) - (haut * 0.5 + 0.0006)
        f = A.inter(np.maximum(c, 0.03 - g.Z).astype(A.F32), (q + 0.0068).astype(A.F32), 0.0012)
        rouge.append((*G.brut(g.maille(f.astype(A.F32), "Tmp", 2)), K.CORAIL))
    A.retire("Tmp")
    G.objet("GRevers", bleu)
    G.objet("GCorail", rouge)


# ---- col droit évasé ------------------------------------------------------------------------------------------------
# du milieu du dos au coin de devant : bord du haut et pied
COL_HAUT = [(0, 1.3610, -0.0790), (0.0560, 1.3620, -0.0700), (0.0960, 1.3590, -0.0270), (0.1110, 1.3490, 0.0320), (0.1030, 1.3280, 0.0840), (0.0860, 1.3080, 0.1140)]
COL_PIED = [(0, 1.2680, -0.0800), (0.0560, 1.2670, -0.0700), (0.0880, 1.2610, -0.0280), (0.0930, 1.2500, 0.0280), (0.0830, 1.2420, 0.0740), (0.0660, 1.2330, 0.1030)]


def col_surface(u, v, e=0.0):
    """u : 0 coin de devant droit (x < 0) … 1 coin gauche ; v : 0 pied … 1 bord du haut."""
    t = np.abs(2 * u - 1)
    s = np.where(u < 0.5, -1.0, 1.0)
    h, p = G.spline(COL_HAUT, t), G.spline(COL_PIED, t)
    k = v + 0.10 * np.sin(np.pi * v) * 0.0
    q = p + (h - p) * k[:, None]
    # galbe : droit au pied, évasé vers le haut
    o = q * [1, 0, 1] - [0, 0, 0.010]
    o /= np.linalg.norm(o, axis=1)[:, None] + 1e-9
    q = q - o * (0.0050 * np.sin(np.pi * v))[:, None]
    q[:, 0] *= s
    return q


def col(nu=97, nv=25):
    S = G.surface(col_surface, nu, nv)
    P, F, c = G.feuille(S, 0.0085, K.MANTEAU, K.CORAIL, rond=6, cote=-1)
    import gu_decor as D
    D.pose_uv(G.objet("GCol", [(P, F, c)]), G.uv_feuille(nu, nv, 6))


# ---- chemise, lacet ---------------------------------------------------------------------------------------------------
# fente de la chemise : de la base du cou au creux de la poitrine
CHEMISE_FENTE = [(-0.0300, 1.2420), (-0.0270, 1.2150), (-0.0140, 1.1820), (0.0030, 1.1540), (0.0190, 1.1820), (0.0310, 1.2150), (0.0340, 1.2420), (0.0750, 1.3500), (-0.0710, 1.3500)]
# bord de la fente où passe le lacet (côté droit, côté gauche), puis pans du col
COL_CH_HAUT = [(0.030, 1.3350, -0.0640), (0.0640, 1.3360, -0.0380), (0.0800, 1.3370, 0.0100), (0.0770, 1.3330, 0.0500), (0.0660, 1.3140, 0.0880)]
COL_CH_PIED = [(0.030, 1.2600, -0.0620), (0.0600, 1.2560, -0.0380), (0.0700, 1.2460, 0.0100), (0.0600, 1.2320, 0.0600), (0.0330, 1.2160, 0.1000)]


def chemise(pas=0.0020):
    g = A.Grille((-0.100, 1.105, -0.02), (0.100, 1.262, 0.160), pas)
    d = buste(g, -0.0075)
    f = np.maximum(np.abs(d + 0.0030) - 0.0030, 0.0 - g.Z)
    q = G.poly(g.X, g.Y, CHEMISE_FENTE)
    f = A.creuse(f.astype(A.F32), q.astype(A.F32), 0.0030)
    # ourlet de la fente
    f = f - 0.0012 * A.lisse(0.0075, 0.0060, q) * (d > -0.004)
    f = np.maximum(f, g.Y - 1.2560)
    m = [(*G.brut(g.maille(f.astype(A.F32), "Tmp", 2)), K.CHEMISE)]
    A.retire("Tmp")
    for s in (1, -1):
        def pan(u, v):
            h, p = G.spline(COL_CH_HAUT, u), G.spline(COL_CH_PIED, u)
            q = p + (h - p) * v[:, None]
            q[:, 0] -= 0.004 * np.sin(np.pi * v) * (1 - u)
            return q * [s, 1, 1]
        P, F, c = G.feuille(G.surface(pan, 33, 15), 0.0042, K.CHEMISE, K.CHEMISE, rond=4, cote=s)
        m.append((P, F, c))
    G.objet("GChemise", m)
    # lacet de cuir : deux croix, un nœud bas, passé dans le bord de la fente
    import bpy
    sup = C.Support(bpy.data.objects["GChemise"], bpy.data.objects["GTete"])
    L = []
    pts = lambda l, h: sup.rayon([(x, y, 0.4) for x, y in l], (0, 0, -1))[0] + [0, 0, h]
    for a, b in (((-0.0290, 1.2250), (0.0270, 1.2000)), ((0.0330, 1.2250), (-0.0240, 1.2000)), ((-0.0230, 1.1960), (0.0180, 1.1740)), ((0.0250, 1.1960), (-0.0140, 1.1740))):
        a, b = np.array(a), np.array(b)
        l = [a + (b - a) * t for t in np.linspace(0, 1, 7)]
        q = pts(l, 0.0024)
        # tendu d'un bord à l'autre : ne suit pas le creux de la gorge
        z = np.maximum(q[:, 2], np.linspace(q[0, 2], q[-1, 2], 7))
        z[[0, -1]] -= 0.0030
        L.append((*C.tube(None, np.column_stack([q[:, :2], z]), 0.0020, 8), "#5e3626"))
    for s, x in ((1, 0.0315), (-1, -0.0275)):
        q = pts([(x + s * 0.002, 1.2350), (x + s * 0.001, 1.2100), (x - s * 0.002, 1.1960), (x - s * 0.006, 1.1780)], 0.0020)
        L.append((*C.tube(None, C.courbe(q, 10), 0.0015, 6), "#5e3626"))
    G.objet("GLacet", L)


# ---- manches (bras gauche du personnage, x > 0, et son reflet) ---------------------------------------------------------
SX, SY, SZ = K.REST[K.ARM_R]
COUDE = K.REST[K.FORE_R][1]


def paire(o, nom, p, couleur):
    F = G.brut(o)[1]
    c = np.tile(A.hexa(couleur), (len(p), 1)) if isinstance(couleur, str) else couleur
    return G.objet(nom, [(p, F, c), (p * [-1, 1, 1], F[:, ::-1], c)])


def manches(pas=0.0024):
    g = A.Grille((0.085, 0.915, -0.100), (0.240, 1.262, 0.062), pas)
    y = [0.915, 0.945, 0.965, 0.990, 1.020, 1.060, 1.110, 1.160, 1.205, 1.250]
    rx = A.pchip(y, [0.0500, 0.0560, 0.0580, 0.0545, 0.0480, 0.0455, 0.0470, 0.0500, 0.0500, 0.0400])
    rz = A.pchip(y, [0.0520, 0.0570, 0.0585, 0.0560, 0.0510, 0.0510, 0.0540, 0.0570, 0.0560, 0.0440])
    f = G.tube(g, SX, SZ, rx, rz)
    f = A.inter(f, (g.Y - 1.2460).astype(A.F32), 0.060)
    f = A.inter(f, (0.9220 - g.Y).astype(A.F32), 0.010)
    o = g.maille(f, "Tmp", 3)
    p, n = A.vers_jeu(A.sommets(o.data)).astype(float), A.vers_jeu(A.normales(o.data)).astype(float)
    th = np.arctan2(p[:, 2] - SZ, p[:, 0] - SX)
    yy = p[:, 1]
    # au coude : la laine se tasse en bourrelets au-dessus du brassard ; saignée devant
    b = (yy + 0.010 * np.sin(th + 0.6) + 0.004 * np.sin(2 * th)) / 0.0300
    roul = np.abs(np.sin(np.pi * b)) ** 0.7 * 2 - 1.25
    h = 0.0034 * roul * A.lisse(1.035, 0.985, yy) * (0.65 + 0.35 * np.sin(th - 0.8))
    h += 0.0030 * np.sin((yy - COUDE) * 150 + np.cos(th)) * A.cloche(yy - COUDE - 0.01, 0.030) * A.lisse(-0.2, 0.8, np.sin(th))
    h += 0.0026 * np.sin(2 * th + (yy - 1.1) * 18) * A.lisse(1.00, 1.06, yy) + 0.0014 * C.bruit(p, 9, 4)
    paire(o, "GManches", p + n * h[:, None], K.MANTEAU)
    A.retire("Tmp")


# ---- mains (pose de la planche, main gauche du personnage, x > 0) -------------------------------------------------------
DOIGTS = [  # z de la racine, articulations (x, hauteur), z du bout, rayons
    (0.0790, [(0.2960, 0.6980), (0.3020, 0.6600), (0.2895, 0.6330), (0.2700, 0.6210)], 0.0745, (0.0136, 0.0124, 0.0106)),
    (0.0520, [(0.2990, 0.6960), (0.3050, 0.6530), (0.2910, 0.6240), (0.2690, 0.6130)], 0.0500, (0.0140, 0.0127, 0.0108)),
    (0.0250, [(0.2975, 0.6980), (0.3025, 0.6570), (0.2885, 0.6300), (0.2670, 0.6190)], 0.0265, (0.0134, 0.0122, 0.0104)),
    (0.0000, [(0.2920, 0.7050), (0.2960, 0.6720), (0.2840, 0.6490), (0.2660, 0.6390)], 0.0050, (0.0118, 0.0107, 0.0094)),
]
POUCE = [(0.2690, 0.7520, 0.0700), (0.2560, 0.7120, 0.0960), (0.2440, 0.6760, 0.1010)]


def champ_main(g):
    # poignet dans l'axe de l'avant-bras, dos de main plat, articulations douces
    f = g.capsule((0.2600, 0.8300, 0.0130), (0.2770, 0.7680, 0.0300), 0.0262, 0.0270, (1, 1, 0.76))
    dos = g.capsule((0.2800, 0.7600, 0.0340), (0.2950, 0.7060, 0.0400), 0.0240, 0.0190, (1.0, 1.0, 0.43))
    f = A.union(f, dos, 0.022)
    f = A.union(f, g.ellipsoide((0.2700, 0.7360, 0.0680), (0.0180, 0.0270, 0.0210)), 0.018)  # éminence du pouce
    f = A.union(f, g.ellipsoide((0.2740, 0.7300, 0.0120), (0.0160, 0.0270, 0.0170)), 0.018)
    doigts = None
    for z0, art, z1, r in DOIGTS:
        P = [(x, y, z0 + (z1 - z0) * k / 3) for k, (x, y) in enumerate(art)]
        rr = (r[0], r[0] * 0.98, r[1], r[2])
        d = g.capsule((P[0][0] - 0.004, P[0][1] + 0.020, 0.040 + (P[0][2] - 0.040) * 0.90), P[0], rr[0] * 0.92, rr[0])
        for k in range(3):
            d = A.union(d, g.capsule(P[k], P[k + 1], rr[k], rr[k + 1]), 0.0070)
        doigts = d if doigts is None else A.union(doigts, d, 0.0026)
    f = A.union(f, doigts, 0.0110)
    pouce = A.union(g.capsule(POUCE[0], POUCE[1], 0.0170, 0.0140), g.capsule(POUCE[1], POUCE[2], 0.0140, 0.0116), 0.0080)
    return A.union(f, pouce, 0.0110)


def ongles():
    """Centre, axes (travers, long, dehors) et demi-tailles des ongles."""
    out = []
    for z0, art, z1, r in DOIGTS:
        a, b = np.array([*art[2], z1]), np.array([*art[3], z1])
        t = (b - a) / np.linalg.norm(b - a)
        n = np.cross(t, [0, 0, 1.0])
        n *= np.sign(n @ [0.5, -1, 0])
        out.append((b + n * r[2] * 0.90 + t * r[2] * 0.20, np.array([0, 0, 1.0]), t, n, r[2] * 0.72, r[2] * 0.86))
    a, b = np.array(POUCE[1]), np.array(POUCE[2])
    t = (b - a) / np.linalg.norm(b - a)
    n = np.array([0.35, 0.0, 1.0])
    n -= (n @ t) * t
    n /= np.linalg.norm(n)
    out.append((b + n * 0.0108 + t * 0.0020, np.cross(t, n), t, n, 0.0078, 0.0092))
    return out


def mains(pas=0.0012):
    g = A.Grille((0.215, 0.592, -0.030), (0.335, 0.845, 0.125), pas)
    f = champ_main(g)
    for c, u, t, n, a, b in ongles():
        x, y, z = g.X - c[0], g.Y - c[1], g.Z - c[2]
        U, V, N = (q[0] * x + q[1] * y + q[2] * z for q in (u, t, n))
        e = (np.abs(U / a) ** 2.6 + np.abs(V / b) ** 2.6 + 1e-9) ** (1 / 2.6)
        pres = A.lisse(0.007, 0.003, np.abs(N))
        f = f - pres * (0.0005 * A.lisse(1.0, 0.85, e) - 0.0008 * A.cloche(e - 1.06, 0.12))
    o = g.maille(f.astype(A.F32), "Tmp", 2)
    p = A.vers_jeu(A.sommets(o.data)).astype(float)
    c = np.tile(A.hexa(K.PEAU), (len(p), 1))

    def mele(teinte, k):
        nonlocal c
        k = np.clip(k, 0, 1)[:, None]
        c = c * (1 - k) + A.hexa(teinte) * k
    mele("#e0a283", 0.50 * A.lisse(0.700, 0.625, p[:, 1]))
    for z0, art, z1, r in DOIGTS:
        for k in (0, 1):
            mele("#dc9475", 0.36 * A.cloche(np.linalg.norm(p - np.array([*art[k], z0]) - [0.010, 0, 0], axis=1), 0.011))
    for cc, u, t, n, a, b in ongles():
        d = p - cc
        e = (np.abs(d @ u / a) ** 2.6 + np.abs(d @ t / b) ** 2.6) ** (1 / 2.6)
        mele("#eec3a6", 0.75 * A.lisse(1.0, 0.88, e) * (np.abs(d @ n) < 0.005))
    paire(o, "GMains", K.vers_liaison(p, K.HAND_R), c)
    A.retire("Tmp")


# ---- pantalon -----------------------------------------------------------------------------------------------------------
JAMBE_X = A.pchip([0.30, 0.40, 0.45, 0.56, 0.70, 0.80], [0.1200, 0.1120, 0.1050, 0.1000, 0.0900, 0.0800])
JAMBE_Z = A.pchip([0.30, 0.40, 0.45, 0.56, 0.70, 0.80], [-0.0250, -0.0130, -0.0040, 0.0180, 0.0240, 0.0260])


# plis du genou : azimut (0 dehors, + devant), hauteur, pente, étalement (rad), demi-hauteur (m), relief (m)
PLIS_GENOU = ((-0.4, 0.415, 0.012, 0.95, 0.011, 0.0058), (2.7, 0.422, -0.014, 0.80, 0.011, 0.0056), (-1.6, 0.448, 0.016, 0.90, 0.013, 0.0090), (0.5, 0.455, -0.016, 0.60, 0.010, 0.0040),
              (2.4, 0.470, 0.018, 0.65, 0.011, 0.0042), (-2.0, 0.492, -0.026, 0.75, 0.013, 0.0065), (-0.7, 0.505, 0.026, 0.50, 0.011, 0.0030), (1.5, 0.408, 0.006, 0.60, 0.009, 0.0030))


def pantalon(pas=0.0028):
    g = A.Grille((-0.195, 0.318, -0.110), (0.195, 0.905, 0.140), pas)
    y = [0.318, 0.370, 0.405, 0.440, 0.500, 0.560, 0.640, 0.720, 0.800]
    rx = A.pchip(y, [0.0560, 0.0620, 0.0690, 0.0675, 0.0655, 0.0690, 0.0705, 0.0710, 0.0740])  # cuisses minces sous le manteau : il ne doit pas être percé en marche
    rz = A.pchip(y, [0.0600, 0.0660, 0.0720, 0.0730, 0.0750, 0.0775, 0.0760, 0.0740, 0.0780])
    ax = np.abs(g.X)
    x, z = ax - JAMBE_X(g.Y), g.Z - JAMBE_Z(g.Y)
    a, b = rx(g.Y), rz(g.Y)
    rho = np.sqrt((x / a) ** 2 + (z / b) ** 2)
    j = ((rho - 1) * np.sqrt(x * x + z * z) / np.maximum(rho, 1e-5)).astype(A.F32)
    j = A.inter(j, np.maximum(0.3240 - g.Y, g.Y - 0.770).astype(A.F32), 0.010)
    f = A.union(j, g.ellipsoide((0, 0.7750, 0.0250), (0.1280, 0.1100, 0.0960)), 0.022)
    f = np.maximum(f, g.Y - 0.8850)
    o = g.maille(f, "GPantalon", 3)
    p, n = A.vers_jeu(A.sommets(o.data)).astype(float), A.vers_jeu(A.normales(o.data)).astype(float)
    s = np.sign(p[:, 0])
    th = np.arctan2(p[:, 2] + 0.004, np.abs(p[:, 0]) - 0.105)
    yy = p[:, 1]
    # toile tassée au-dessus de la botte : des plis courts, en biais, qui meurent devant ; jamais un anneau complet
    ecart = lambda a: (th - a + np.pi) % (2 * np.pi) - np.pi
    h = np.zeros(len(p))
    for a, y0, pente, large, haut, part in PLIS_GENOU:
        e = ecart(a)
        t = (yy - y0 - pente * e - 0.004 * s * np.sin(a * 3)) / haut
        h += part * (np.exp(-t * t) - 0.55 * np.exp(-(t + 1.5) ** 2)) * A.cloche(e, large)
    h += 0.0030 * np.sin((yy + 0.35 * np.abs(p[:, 0])) * 95 + s) * A.cloche(yy - 0.640, 0.045) * A.lisse(0.10, 0.04, np.abs(p[:, 0]))
    h += 0.0020 * C.bruit(p * [1, 0.6, 1], 8, 6)
    A.pose_sommets(o.data, A.vers_blender(p + n * h[:, None]))
    A.peint(o, K.PANTALON)


# ---- bottes (repère du pied, x > 0 : dehors ; puis posées et reflétées) ---------------------------------------------------
BOTTE = dict(x=0.1250, z=-0.0340, lacet=0.33)


def pose_botte(p, s=1):
    """Le pied s'ouvre vers le dehors ; la tige suit la jambe."""
    q = np.asarray(p, float)
    a = BOTTE["lacet"] * A.lisse(0.230, 0.110, q[:, 1])
    c, sn = np.cos(a), np.sin(a)
    x = BOTTE["x"] + c * q[:, 0] + sn * q[:, 2]
    z = BOTTE["z"] - sn * q[:, 0] + c * q[:, 2]
    return np.stack([s * x, q[:, 1], z], 1)


def uv_revers(p):
    """Revers de botte : place autour de la jambe (0 devant, 1 derrière, les deux côtés pareils), du bord du bas au haut."""
    x, y, z = p.T
    bas = 0.2960 - 0.22 * (z - 0.010) * 1.15 - 0.004 * np.cos(x * 30)
    r = np.hypot((x + 0.008) / 0.064, (z - 0.012) / 0.072)
    return np.column_stack([np.abs(np.arctan2(x + 0.008, z - 0.012)) / np.pi, np.where(r > 1.02, (y - bas) / 0.092, 0.6)])


def uv_botte(p):
    """Botte : place autour de la tige (0 derrière, 1 devant, les deux côtés pareils), hauteur."""
    x, y, z = p.T
    return np.column_stack([np.abs(np.arctan2(x - T_X(y), T_Z(y) - z)) / np.pi, (y - 0.020) / 0.300])


def pied(g):
    """Le pied seul, sans la tige : bout rond et bas, cou-de-pied qui monte en pente douce."""
    f = g.ellipsoide((0.007, 0.0330, 0.1470), (0.0450, 0.0330, 0.0570))
    f = A.union(f, g.ellipsoide((0.005, 0.0380, 0.0950), (0.0405, 0.0400, 0.0720)), 0.030)
    f = A.union(f, g.ellipsoide((0, 0.0500, -0.0120), (0.0385, 0.0520, 0.0450)), 0.026)
    return A.union(f, g.capsule((0, 0.0620, 0.0800), (0, 0.1250, 0.0140), 0.0290, 0.0430), 0.036)


def champ_semelle(g):
    """Semelle fine et petit talon : le contour du pied, débordé de 2,5 mm."""
    f = pied(g)
    k = (g.Y > 0.0200) & (g.Y < 0.0440)
    d = np.where(k, f, 1.0).min(1, keepdims=True) - 0.0025
    lev = 0.0040 * A.lisse(0.13, 0.205, g.Z)
    bas = np.where(g.Z < 0.0260, 0.0, 0.0110 * A.lisse(0.0255, 0.0280, g.Z) * A.lisse(0.120, 0.070, g.Z)) + lev * 0.8
    haut = 0.0235 - 0.0130 * A.lisse(0.020, 0.100, g.Z) + lev
    rond = 0.0022
    m, e = (haut + bas) / 2, (haut - bas) / 2
    qx, qy = d + rond, np.abs(g.Y - m) - (e - rond)
    return (np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - rond).astype(A.F32)


# tige : hauteur, demi-axes, centre
TY = [0.015, 0.060, 0.100, 0.140, 0.184, 0.229, 0.273, 0.300, 0.350]
T_RX = A.pchip(TY, [0.0370, 0.0425, 0.0475, 0.0495, 0.0478, 0.0545, 0.0600, 0.0620, 0.0640])
T_RZ = A.pchip(TY, [0.0420, 0.0480, 0.0545, 0.0570, 0.0555, 0.0605, 0.0655, 0.0680, 0.0700])
T_X = A.pchip(TY, [0.0000, 0.0000, 0.0010, 0.0030, 0.0010, -0.0020, -0.0025, -0.0050, -0.0100])
T_Z = A.pchip(TY, [-0.0100, -0.0030, 0.0020, 0.0060, 0.0070, 0.0055, 0.0050, 0.0080, 0.0130])


def champ_botte(g):
    x, y, z = g.X, g.Y, g.Z
    f = pied(g)
    tige = G.tube(g, T_X, T_Z, T_RX, T_RZ)
    f = A.union(f, np.maximum(tige, np.maximum(0.010 - y, y - 0.345)).astype(A.F32), 0.022)
    # plis de marche au cou-de-pied et à la cheville
    f = f - 0.0026 * np.sin((y - 0.45 * z) * 150 + 1.2 * np.sin(x * 45)) * A.cloche(y - 0.150, 0.026) * A.lisse(-0.06, 0.03, z + 0.0)
    f = f - 0.0018 * np.sin(y * 170 + 2 * np.sin(x * 30 + 1)) * A.cloche(y - 0.160, 0.020)
    # contrefort du talon, arrondi : une épaisseur de plus ; baguette cousue au milieu du dos de la tige
    cf = (np.hypot((z + 0.060) / 0.088, (y - 0.015) / 0.086) - 1) * 0.08
    f = f - 0.0010 * A.lisse(0.0020, -0.0020, cf)
    f = f - 0.0011 * A.lisse(0.0050, 0.0030, np.abs(x - T_X(y))) * (z < 0) * A.lisse(0.094, 0.104, y)
    return np.maximum(f, 0.0170 - 0.0110 * A.lisse(0.02, 0.10, z) - y).astype(A.F32)


def champ_revers_botte(g):
    """Large revers rabattu, évasé vers le bas, plus haut derrière."""
    x, y, z = g.X, g.Y, g.Z
    pente = -0.22 * (z - 0.010)
    yh, bas = 0.3870 + pente * 0.75, 0.2960 + pente * 1.15 - 0.004 * np.cos(x * 30)
    t = (yh - y) / np.maximum(yh - bas, 0.02)
    ev = 0.0105 * A.lisse(0.0, 1.0, t) + 0.0045
    r = G.tube(g, A.pchip([0.27, 0.40], [-0.0030, -0.0130]), A.pchip([0.27, 0.40], [0.0060, 0.0180]), A.pchip([0.27, 0.40], [0.0640, 0.0640]), A.pchip([0.27, 0.40], [0.0700, 0.0745]))
    q = np.abs(r - ev) - 0.0055
    f = A.inter(q.astype(A.F32), (y - yh).astype(A.F32), 0.0100)
    f = A.inter(f, (bas - y).astype(A.F32), 0.0050)
    # surpiqûre du bord
    return (f + 0.0010 * A.cloche(y - bas - 0.0090, 0.0016) * (r > ev)).astype(A.F32)


def cuir_bottes(p, base):
    """Cuir miel patiné : bout et arêtes éclaircis, chevilles et bas plus sombres, larges nuages."""
    k = 0.42 * A.lisse(0.11, 0.18, p[:, 2]) * A.lisse(0.03, 0.06, p[:, 1]) + 0.40 * C.bruit(p, 11, 41) + 0.18 * C.bruit(p, 26, 43)
    c = np.tile(A.hexa(base), (len(p), 1))
    q = np.clip(k, 0, 1)[:, None]
    c = c * (1 - q) + A.hexa("#bd7c40") * q
    b = np.clip(0.45 * A.cloche(p[:, 1] - 0.145, 0.030) + 0.45 * A.lisse(0.045, 0.018, p[:, 1]) - 0.30 * C.bruit(p, 9, 42), 0, 1)[:, None]
    return c * (1 - b) + A.hexa("#7a4320") * b


def bottes(pas=0.0018):
    def pose(nom, champ, boite, teinte, rel=None):
        g = A.Grille(*boite, pas)
        o = g.maille(champ(g), "Tmp", 2)
        p, n = A.vers_jeu(A.sommets(o.data)).astype(float), A.vers_jeu(A.normales(o.data)).astype(float)
        if rel:
            p = p + n * rel(p)[:, None]
        F = G.brut(o)[1]
        c = teinte(p) if callable(teinte) else teinte
        A.retire("Tmp")
        if nom in ("GReversBottes", "GBottes"):
            import gu_decor as D
            q = G.objet(nom, [(pose_botte(p), F, c), (pose_botte(p, -1), F[:, ::-1], c)])
            D.pose_uv(q, np.tile((uv_revers if nom == "GReversBottes" else uv_botte)(p), (2, 1)))
            return q
        return G.objet(nom, [(pose_botte(p), F, c), (pose_botte(p, -1), F[:, ::-1], c)])
    cuir = lambda p: 0.0013 * C.bruit(p, 13, 12) + 0.0004 * C.bruit(p, 38, 13)
    pose("GBottes", champ_botte, ((-0.085, 0.004, -0.085), (0.080, 0.352, 0.215)), lambda p: cuir_bottes(p, K.BOTTES), cuir)
    pose("GReversBottes", champ_revers_botte, ((-0.100, 0.255, -0.100), (0.095, 0.420, 0.115)), lambda p: cuir_bottes(p + [0, 0.3, 0], K.REVERS), lambda p: 0.0022 * C.bruit(p, 9, 14))
    pose("GSemelles", champ_semelle, ((-0.065, -0.006, -0.075), (0.070, 0.036, 0.220)), K.SEMELLE)


def construit(fin=1.0):
    manteau(0.0026 * fin)
    revers(0.0018 * fin)
    col()
    chemise(0.0020 * fin)
    manches(0.0024 * fin)
    mains(0.0012 * fin)
    pantalon(0.0026 * fin)
    bottes(0.0018 * fin)
