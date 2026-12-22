"""Vêtements et écharpe du personnage, sculptés d'après la planche du 06/12/2026 (étape 3 du renfort de PER-001).

Les plis sont relevés sur l'image : chaque pli est une ligne en pixels de la planche, projetée sur la pièce tenue dans
la pose de la planche (bras et jambes écartés, jambes en arrière de profil), puis creusée ou gonflée le long de la
normale. Le déplacement est ramené dans la pose de liaison : le squelette du jeu ne change pas. Aucune simulation.
Le grain (toile, maille, laine) est un relief de matière sur la position de repos : il se cuira à l'étape 5.
"""
import os

import bpy
import numpy as np

import atelier as A
import corps as C

PX = 1.643e-3
SOL = 945
AXE = {"f": 209, "d": 1349, "p": 972}
BRAS, JAMBES = 0.20, 0.055
HANCHE = (0.0845, 0.62)
# profil : sur l'image, les jambes partent en arrière (z ajouté selon la hauteur)
RECUL = A.pchip([0.27, 0.32, 0.345, 0.419, 0.493, 0.59, 0.69, 0.78, 0.95, 1.05], [-0.018, -0.028, -0.014, 0.000, 0.015, 0.027, 0.026, 0.012, 0.006, 0.000])
LEGER = False
RELIEFS = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../../captures/blender/vetements"))  # tuiles de relief


# ---- pose de la planche -------------------------------------------------------------------------------------------
def angle_jambe(y):
    return JAMBES * A.lisse(0.64, 0.56, y)


def angle_bras(y):
    return BRAS * A.lisse(0.035, -0.045, y - C.EPAULE[1])


def pose(p, membre):
    """Pose de liaison → pose de la planche ; rend aussi le cosinus et le sinus signés de chaque point."""
    q = np.array(p, float)
    if membre is None:
        return q, np.ones(len(q)), np.zeros(len(q))
    c, a = (C.EPAULE, angle_bras(q[:, 1])) if membre == "bras" else (HANCHE, angle_jambe(q[:, 1]))
    s = np.where(q[:, 0] < 0, -1.0, 1.0)
    x, y = np.abs(q[:, 0]) - c[0], q[:, 1] - c[1]
    ca, sa = np.cos(a), np.sin(a)
    q[:, 0], q[:, 1] = s * (c[0] + ca * x - sa * y), c[1] + sa * x + ca * y
    return q, ca, sa * s


def ramene(d, ca, sa):
    """Déplacement vu dans la pose de la planche, ramené dans la pose de liaison."""
    r = d.copy()
    r[:, 0], r[:, 1] = ca * d[:, 0] + sa * d[:, 1], -sa * d[:, 0] + ca * d[:, 1]
    return r


def points(o):
    return A.vers_jeu(A.sommets(o.data)).astype(float)


def norm(o):
    return A.vers_jeu(A.normales(o.data)).astype(float)


# ---- plis relevés sur l'image ----------------------------------------------------------------------------------------
def projette(sup, vue, ligne, n=48, recul=False):
    """Ligne en pixels de la planche → courbe sur la surface (pose de la planche)."""
    L = C.courbe([(*q, 0.0) for q in ligne], n)[:, :2]
    y = (SOL - L[:, 1]) * PX
    if vue in "pg":   # profil (côté +x), ou son reflet sur l'autre jambe
        z = (AXE["p"] - L[:, 0]) * PX - (RECUL(y) if recul else 0)
        s = 1 if vue == "p" else -1
        Q, _ = sup.rayon(np.column_stack([np.full(n, s * 0.5), y, z]), (-s, 0, 0))
    else:
        s = 1 if vue == "f" else -1
        x = s * (L[:, 0] - AXE[vue]) * PX - (0.0115 if vue == "f" else 0)  # (de face, l'axe de l'image est 7 px plus à droite)
        Q, _ = sup.rayon(np.column_stack([x, y, np.full(n, 0.5 * s)]), (0, 0, -s))
    return Q


def rond(o, h, n, net=0.3):
    """Arrondit un champ de plis le long de la surface (n passes), en gardant une part du creux net."""
    e = np.empty(len(o.data.edges) * 2, np.int32)
    o.data.edges.foreach_get("vertices", e)
    e = e.reshape(-1, 2)
    deg = np.maximum(np.bincount(e.ravel(), minlength=len(h)), 1)
    g = h.copy()
    for _ in range(n):
        g = 0.4 * g + 0.6 * (np.bincount(e[:, 0], g[e[:, 1]], len(h)) + np.bincount(e[:, 1], g[e[:, 0]], len(h))) / deg
    return (1 - net) * g + net * h


def piqure(sup, L, h=0.0, pas=0.0078, trait=0.0050, r=0.0014, dos=False, proj="rayon", cotes=6, sens=None):
    """Couture en relief : points de gros fil, ronds aux deux bouts, à demi enfoncés dans la toile."""
    L = np.asarray(L, float)
    if L.shape[1] == 2:
        L = np.column_stack([L, np.full(len(L), -0.4 if dos else 0.4)])
    Q, N = sup.rayon(L, sens or (0, 0, 1 if dos else -1)) if proj == "rayon" else sup.proche(L)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))])
    out, f = [], np.array([0, 0.14, 0.5, 0.86, 1])
    for k in range(int((s[-1] - trait) / pas) + 1):
        t = k * pas + (s[-1] % pas) * 0.25 + trait * f
        p = np.stack([np.interp(t, s, Q[:, i]) for i in range(3)], 1)
        n = np.stack([np.interp(t, s, N[:, i]) for i in range(3)], 1)
        p = p + n * (h + r * np.array([-0.35, 0.05, 0.25, 0.05, -0.35]))[:, None]
        out.append(C.tube(None, p, np.array([0.45, 0.95, 1, 0.95, 0.45]) * r, cotes))
    return out


def plis(q, nr, sup, liste, recul=False, asym=0.45):
    """Hauteur (m) de tous les plis en chaque point q (pose de la planche). Un pli : (vue, ligne, hauteur mm, largeur mm),
    négatif : creux net entre deux lèvres (celle du dessus plus ronde) ; positif : bourrelet."""
    h = np.zeros(len(q))
    for vue, ligne, haut, larg in liste:
        L = projette(sup, vue, ligne, recul=recul)
        w, H = larg * 1e-3, abs(haut) * 1e-3
        R = 5 * w
        m = np.nonzero(((q > L.min(0) - R) & (q < L.max(0) + R)).all(1))[0]
        if not len(m):
            continue
        d2 = ((q[m][:, None] - L[None]) ** 2).sum(2)
        i = d2.argmin(1)
        d = np.sqrt(d2[np.arange(len(m)), i])
        t = i / (len(L) - 1)
        bout = A.lisse(0, 0.22, t) * A.lisse(1, 0.78, t)
        bout *= A.lisse(4.5, 2.0, d / w)
        if haut > 0:
            h[m] += H * A.cloche(d, w) * bout
        else:
            dessus = np.tanh((q[m, 1] - L[i, 1]) / w)
            h[m] += H * bout * (-np.exp(-(d / w) ** 1.25) + 0.42 * (1 + asym * dessus) * A.cloche(d - 2.0 * w, 1.15 * w))
    return h


JEANS = [
    # entrejambe, de face
    ("f", [(212, 579), (196, 574), (178, 563), (160, 553), (140, 546)], -5.5, 4.5),
    ("f", [(217, 579), (234, 572), (252, 562), (270, 552)], -5.5, 4.5),
    ("f", [(209, 582), (195, 584), (178, 591), (163, 599)], -4, 4.5),
    ("f", [(219, 580), (238, 577), (260, 580)], -3, 4),
    ("f", [(220, 584), (233, 594), (247, 607)], -3.5, 4.5),
    ("f", [(114, 576), (128, 566), (146, 560)], -2.5, 4.5),
    ("f", [(310, 572), (297, 566), (284, 563)], -2.5, 4.5),
    # jambe gauche de l'image
    ("f", [(200, 680), (185, 689), (166, 695)], -4, 5),
    ("f", [(96, 664), (110, 668), (124, 676)], -3, 5),
    ("f", [(96, 690), (104, 687), (118, 690)], 5, 9),
    ("f", [(98, 706), (114, 702), (130, 706), (144, 717), (158, 727)], -7.5, 5),
    ("f", [(112, 692), (134, 697), (152, 709), (172, 721), (192, 715)], 4.5, 9),
    ("f", [(94, 724), (112, 726), (134, 726), (152, 727)], 5, 6.5),
    ("f", [(108, 737), (130, 734), (152, 733), (174, 731), (196, 722)], -7.5, 4.5),
    ("f", [(110, 745), (140, 743), (176, 741)], 3, 5),
    # jambe droite de l'image
    ("f", [(231, 690), (241, 703), (248, 708)], -5, 4.5),
    ("f", [(236, 662), (244, 680), (254, 692)], -3, 5),
    ("f", [(330, 690), (314, 700), (299, 706), (282, 716), (262, 722)], -7, 5),
    ("f", [(258, 700), (284, 705), (305, 694), (326, 680)], 4.5, 9),
    ("f", [(292, 718), (314, 728), (334, 726)], 5, 8),
    ("f", [(230, 729), (250, 730), (272, 733), (294, 739)], -7, 4.5),
    ("f", [(234, 717), (250, 718), (266, 724)], 4, 7),
    ("f", [(298, 737), (314, 740), (332, 738)], -4, 4.5),
    # de dos, jambe gauche de l'image
    ("d", [(1345, 582), (1325, 583), (1303, 589)], -5, 4.5),
    ("d", [(1339, 598), (1326, 611), (1311, 622)], -3.5, 5),
    ("d", [(1337, 626), (1322, 642), (1305, 655), (1289, 664), (1272, 676), (1258, 687)], -8, 5.5),
    ("d", [(1333, 610), (1312, 635), (1290, 651), (1268, 666), (1248, 680)], 4, 9),
    ("d", [(1290, 663), (1301, 672), (1312, 679)], -4.5, 5),
    ("d", [(1240, 702), (1262, 699), (1281, 705)], -3.5, 5),
    ("d", [(1336, 702), (1318, 696), (1301, 694)], -5.5, 5),
    ("d", [(1284, 706), (1276, 716), (1266, 722)], -2.5, 4),
    ("d", [(1246, 722), (1262, 731), (1282, 737), (1302, 738), (1324, 733)], -8, 4.5),
    ("d", [(1250, 711), (1285, 722), (1324, 710)], 3.5, 9),
    # de dos, jambe droite de l'image
    ("d", [(1352, 582), (1370, 582), (1392, 583), (1413, 579)], -5.5, 4.5),
    ("d", [(1384, 574), (1404, 568), (1424, 560)], -3, 4.5),
    ("d", [(1356, 590), (1372, 600), (1386, 612)], -3, 5),
    ("d", [(1404, 671), (1418, 665), (1432, 667), (1446, 676)], -5.5, 5),
    ("d", [(1404, 683), (1425, 690), (1445, 696), (1460, 692)], 5, 9),
    ("d", [(1372, 698), (1390, 707), (1411, 709), (1434, 705)], -7, 5),
    ("d", [(1460, 711), (1442, 717), (1426, 728), (1408, 739)], -6.5, 5),
    ("d", [(1374, 721), (1389, 733), (1403, 739)], -4.5, 4.5),
    ("d", [(1430, 728), (1448, 732), (1462, 730)], 4.5, 8),
]
# côté de la jambe : vu pour la gauche, reflété pour l'autre
COTE = [
    ([(1015, 654), (1001, 663), (986, 665)], -4.5, 5),
    ([(1033, 691), (1014, 683), (994, 681)], -5, 5),
    ([(1010, 666), (1024, 674), (1030, 682)], 4, 8),
    ([(1040, 720), (1022, 717), (1002, 718)], -6.5, 5),
    ([(1000, 700), (1020, 702), (1036, 706)], 4.5, 8),
    ([(928, 699), (938, 716), (950, 729), (966, 723), (986, 716)], -6.5, 5),
    ([(936, 735), (950, 739), (975, 735)], 4, 6.5),
    ([(1004, 730), (1020, 733), (1040, 732)], 4, 7),
]
JEANS += [("p", *c) for c in COTE] + [("g", *c) for c in COTE]

# bassin et jambes relevés sur l'image (demi-largeurs et profondeurs, pose de liaison)
BASSIN = np.array([
    [0.588, 0.0300, 0.0500], [0.602, 0.0850, 0.0740], [0.620, 0.1400, 0.0890], [0.640, 0.1430, 0.0960], [0.665, 0.1420, 0.1010], [0.690, 0.1370, 0.1010],
    [0.715, 0.1310, 0.0980], [0.740, 0.1250, 0.0960], [0.775, 0.1230, 0.0945], [0.815, 0.1230, 0.0930]])


def champ_jean(g, gonfle=0.0):
    f = C.tour(g, BASSIN + np.array([0, gonfle, gonfle]), 2.25)
    for s in (-1, 1):   # fesses séparées par la couture du milieu
        f = A.union(f, g.ellipsoide((s * 0.058, 0.662, -0.052), (0.066, 0.056, 0.056)), 0.018)
    ax = np.abs(g.X)
    xc = A.pchip([0.32, 0.37, 0.42, 0.50, 0.56, 0.59, 0.61, 0.64, 0.68], [0.0985, 0.0985, 0.0955, 0.0885, 0.0845, 0.0795, 0.0760, 0.0800, 0.0800])
    rx = A.pchip([0.32, 0.36, 0.40, 0.45, 0.50, 0.56, 0.59, 0.61, 0.64, 0.68], [0.0715, 0.0785, 0.0785, 0.0755, 0.0745, 0.0755, 0.0770, 0.0745, 0.0580, 0.0380])
    rz = A.pchip([0.32, 0.36, 0.40, 0.45, 0.50, 0.56, 0.60, 0.64, 0.68], [0.0770, 0.0865, 0.0875, 0.0855, 0.0840, 0.0860, 0.0860, 0.0760, 0.0600])
    zc = -0.002 - 0.011 * A.lisse(0.62, 0.36, g.Y)
    X, Z = (ax - xc(g.Y)) / rx(g.Y), (g.Z - zc) / rz(g.Y)
    rho = np.sqrt(X * X + Z * Z) + 1e-6
    j = (rho - 1) * np.sqrt((ax - xc(g.Y)) ** 2 + (g.Z - zc) ** 2 + 1e-9) / rho - gonfle
    j = np.maximum(j, np.maximum(0.300 - g.Y, g.Y - 0.690)).astype(A.F32)
    # fondu large au dehors (hanche), serré au milieu (l'entrejambe reste haut)
    k = 0.010 + 0.028 * A.lisse(0.035, 0.100, ax)
    h = np.maximum(k - np.abs(f - j), 0) / k
    return (np.minimum(f, j) - h * h * h * k / 6).astype(A.F32)


def coutures_jean():
    """Lignes des coutures du pantalon, en points vus de face ou de dos (pose de liaison)."""
    T = []
    for k in (-1, 1):
        T.append((k, "f", [(k * 0.0790, 0.668), (k * 0.0830, 0.560), (k * 0.0920, 0.440), (k * 0.0985, 0.335)]))
        T.append((k, "d", [(k * 0.0800, 0.618), (k * 0.0880, 0.470), (k * 0.0960, 0.335)]))
    return T


def pantalon(pas=0.0016):
    g = A.Grille((-0.20, 0.295, -0.145), (0.20, 0.825, 0.135), pas)
    f = champ_jean(g)
    f = np.maximum(f, np.maximum(0.3135 - g.Y, g.Y - 0.806))
    o = g.maille(f, "Pantalon", 3)
    p = points(o)
    q, ca, sa = pose(p, "jambe")
    nr = norm(o)
    nq = nr.copy()
    nq[:, 0], nq[:, 1] = ca * nr[:, 0] - sa * nr[:, 1], sa * nr[:, 0] + ca * nr[:, 1]
    sup = C.Support(o)
    A.pose_sommets(o.data, A.vers_blender(q))
    sup = C.Support(o)
    h = 1.75 * rond(o, plis(q, nq, sup, [(v, l, a * (1.3 if a > 0 else 1.1), b * 1.3) for v, l, a, b in JEANS], recul=True), 16, 0.18)
    y = p[:, 1]
    # la toile se tasse vers le bas, ondule ailleurs ; au bassin, elle est tendue
    bas = A.lisse(0.46, 0.36, y)
    e = np.sign(p[:, 0])
    th = np.arctan2(p[:, 2] + 0.01, np.abs(p[:, 0]) - 0.092)
    h += 0.0030 * bas * np.sin((y + 0.012 * np.sin(th + 1 + e) + 0.006 * np.sin(2 * th + 2 * e)) * 2 * np.pi / 0.047 + e)
    h += 0.0018 * C.bruit(q * [1, 0.8, 1], 17, 31) * (0.35 + 0.65 * A.lisse(0.66, 0.56, y))
    h += 0.0004 * C.bruit(q, 50, 32) * A.lisse(0.74, 0.66, y)
    # haut des poches de devant : la poche s'ouvre, son bord est cousu ; couture rabattue des côtés
    for k in (-1, 1):
        L = C.ligne((k * 0.0830, 0.757), (k * 0.0930, 0.730), (k * 0.1120, 0.711), (k * 0.1330, 0.704))
        Q, _ = sup.rayon(np.column_stack([L, np.full(len(L), 0.4)]), (0, 0, -1))
        d = np.sqrt(((p[:, None] - Q[None, ::3]) ** 2).sum(2)).min(1)
        dedans = np.zeros(len(p))
        yl = np.interp(np.abs(p[:, 0]), np.abs(L[:, 0]), L[:, 1])
        dedans = ((p[:, 1] > yl) & (np.abs(p[:, 0]) > 0.083) & (p[:, 0] * k > 0) & (p[:, 2] > -0.02)).astype(float)
        h += -0.0030 * dedans * A.lisse(0.0, 0.0016, d) + 0.0011 * (1 - dedans) * A.cloche(d - 0.003, 0.004)
    # couture des côtés : un bourrelet plat entre ses deux rangs de fil ; milieu devant et derrière
    ycote = np.abs(p[:, 2] + 0.004 + 0.011 * A.lisse(0.62, 0.36, y))
    dehors = A.lisse(0.094, 0.104, np.abs(p[:, 0]))
    h += dehors * (0.0016 * A.cloche(ycote, 0.0028) - 0.0012 * A.cloche(ycote - 0.0062, 0.0020))
    interieur = ((np.abs(p[:, 0]) < 0.06) & (y < 0.60)).astype(float)
    h += interieur * (0.0015 * A.cloche(ycote, 0.0028) - 0.0010 * A.cloche(ycote - 0.0062, 0.0020))
    milieu = A.lisse(0.600, 0.612, y)
    h += milieu * (-0.0034 * A.cloche(p[:, 0], 0.0022) * (p[:, 2] < 0) - 0.0016 * A.cloche(p[:, 0], 0.0016) * (p[:, 2] > 0))
    # (l'intérieur des cuisses ne passe pas de l'autre côté)
    # le bas rentre dans le revers
    h = np.where(h > 0, h * A.lisse(0.335, 0.352, y), h) - 0.0025 * A.lisse(0.346, 0.334, y)
    h = np.where(h > 0, 0.0100 * np.tanh(h / 0.0100), 0.0090 * np.tanh(h / 0.0090))   # (aucune lèvre ne se retourne)
    d = nq * h[:, None]
    r = p + ramene(d, ca, sa)
    cuisse = y < 0.600
    r[:, 0] = np.where(cuisse & (p[:, 0] > 0), np.maximum(r[:, 0], 0.0015), np.where(cuisse, np.minimum(r[:, 0], -0.0015), r[:, 0]))
    # bas de la toile : dans le revers
    A.pose_sommets(o.data, A.vers_blender(r))
    A.lisser(o.data, 1)
    # délavé : cuisses, genoux et fesses plus clairs, bas et entrejambe plus foncés
    use = 0.55 * A.cloche(np.abs(p[:, 0]) - 0.092, 0.045) * (A.cloche(y - 0.50, 0.10) * (p[:, 2] > 0) + A.cloche(y - 0.47, 0.11) * (p[:, 2] < 0)) + 0.35 * A.cloche(y - 0.665, 0.035)
    use = use * (0.8 + 0.4 * C.bruit(q, 22, 33)) - 0.30 * A.lisse(0.39, 0.33, y) - 0.25 * A.cloche(np.abs(p[:, 0]), 0.030) * A.cloche(y - 0.585, 0.05)
    c = A.hexa(C.JEAN) * 0.86
    c = np.tile(c, (len(p), 1)) * (1 + 0.28 * use)[:, None] + np.clip(use, 0, 1)[:, None] * np.array([0.020, 0.028, 0.030])
    teinte(o, C.JEAN, h, 0.0065, 0.52, 0.30, c)
    return o


def teinte(o, couleur, h, ref, creux, bosse, base=None):
    """Couleur par sommet : creux plus sombres, arêtes un peu délavées."""
    c = np.tile(A.hexa(couleur), (len(h), 1)) if base is None else base
    k = np.clip(-h / ref, 0, 1)[:, None]
    b = np.clip(h / ref, 0, 1)[:, None]
    A.peint(o, c * (1 - creux * k) * (1 + bosse * b))


# ---- pull -----------------------------------------------------------------------------------------------------------------
BANDES_BRAS = ((0.861, 0.909), (0.751, 0.806))
BANDES_TORSE = ((0.846, 0.894), (0.9410, 0.9590))
MANCHES = [
    ("f", [(290, 470), (306, 469), (326, 460), (346, 452)], -5, 4.5),
    ("f", [(288, 440), (300, 445), (316, 441)], -3.5, 4.5),
    ("f", [(296, 455), (318, 450), (344, 440)], 3.5, 7),
    ("f", [(300, 486), (322, 483), (350, 474)], -2.6, 5),
    ("f", [(284, 398), (294, 410), (306, 416)], -2.6, 5),
    ("f", [(308, 500), (328, 497), (352, 489)], 2.8, 6),
    ("f", [(72, 452), (92, 457), (112, 456), (134, 447)], -5, 4.5),
    ("f", [(74, 442), (96, 446), (124, 440)], 3.5, 7),
    ("f", [(138, 415), (126, 422), (112, 425)], -3, 5),
    ("f", [(70, 478), (92, 484), (122, 483)], -2.8, 5),
    ("f", [(66, 492), (90, 499), (116, 500)], 2.8, 6),
    ("d", [(1216, 462), (1236, 466), (1262, 473)], -4, 5),
    ("d", [(1222, 446), (1244, 452), (1266, 456)], 3, 7),
    ("d", [(1424, 470), (1446, 466), (1474, 455)], -4.5, 5),
    ("d", [(1420, 448), (1440, 450), (1466, 442)], 3, 7),
    ("d", [(1412, 412), (1424, 422), (1438, 426)], -3, 5),
    ("d", [(1430, 490), (1452, 488), (1480, 479)], -2.6, 5),
    ("d", [(1216, 488), (1238, 494), (1262, 496)], -2.6, 5),
]


def champ_torse(g, marge=0.0):
    """Torse aux épaules tombantes de la planche (remplace celui de corps.py, trop carré)."""
    f = C.tour(g, C.TORSE - np.array([0, marge, marge]), 2.2)
    for s in (-1, 1):
        f = A.union(f, g.capsule((s * 0.02, 0.9440, 0), (s * 0.1080, 0.9300, 0), 0.0530 - marge, 0.0440 - marge, (1, 1, 0.92)), 0.034)
    return f


def champ_manche(g, e=0.0):
    ax = np.abs(g.X)
    R = A.pchip([0.64, 0.68, 0.72, 0.77, 0.82, 0.87, 0.92, 0.96], [0.0375, 0.0390, 0.0420, 0.0445, 0.0445, 0.0425, 0.0425, 0.0425])
    xc = C.EPAULE[0] - 0.0250 * A.lisse(0.835, 0.935, g.Y)
    dy = np.maximum(g.Y - 0.9220, 0)
    r = np.sqrt((ax - xc) ** 2 + (g.Z * 0.88) ** 2 + dy ** 2) - (R(g.Y) + e)
    return np.maximum(r, 0.655 - g.Y).astype(A.F32)


def manches(pas=0.0014):
    g = A.Grille((0.075, 0.650, -0.065), (0.215, 0.990, 0.065), pas)
    o = g.maille(champ_manche(g), "Manches", 3)
    P0, F0 = points(o), np.array([list(f.vertices) for f in o.data.polygons])
    o = C.assemble("Manches", [(P0, F0), (P0 * [-1, 1, 1], F0[:, ::-1])], C.ROUGE)
    p = points(o)
    q, ca, sa = pose(p, "bras")
    A.pose_sommets(o.data, A.vers_blender(q))
    nq = norm(o)
    h = 1.5 * rond(o, plis(q, nq, C.Support(o), MANCHES), 14, 0.15)
    y = p[:, 1]
    e = np.sign(p[:, 0])
    th = np.arctan2(p[:, 2], np.abs(p[:, 0]) - C.EPAULE[0])
    bas = A.lisse(0.86, 0.80, y)
    h += 0.0021 * bas * np.sin((y + 0.010 * np.sin(th + 2 * e) + 0.005 * np.sin(2 * th + e)) * 2 * np.pi / 0.036 + 2 * e)
    h += 0.0013 * C.bruit(q, 26, 41) * bas + 0.0004 * C.bruit(q, 80, 42)
    h += 0.0026 * A.lisse(0.870, 0.890, y) * A.lisse(0.140, 0.115, np.abs(p[:, 0]))
    # couture du dessus de la manche, et de l'emmanchure
    h += -0.0013 * A.cloche(p[:, 2] - 0.004, 0.0016) * (np.abs(p[:, 0]) > C.EPAULE[0])
    em = np.abs(np.abs(p[:, 0]) - (0.1160 + 0.10 * np.maximum(0.930 - y, 0)))
    h += (y > 0.875) * (0.0014 * A.cloche(em, 0.0060))
    r = p + ramene(nq * h[:, None], ca, sa)
    A.pose_sommets(o.data, A.vers_blender(r))
    A.lisser(o.data, 1)
    teinte(o, C.ROUGE, h, 0.0050, 0.30, 0.10, C.rayures(p + np.column_stack([0 * h, 0.0012 * C.bruit(p, 45, 43), 0 * h]), BANDES_BRAS, 0.0011))
    return o


TORSE_PLIS = [
    ("f", [(288, 424), (280, 440), (268, 452)], -4, 5),
    ("f", [(140, 428), (150, 442), (162, 452)], -4, 5),
    ("f", [(290, 400), (281, 410), (272, 415)], -2.5, 5),
    ("d", [(1402, 432), (1394, 444), (1384, 452)], -4, 5),
    ("d", [(1300, 440), (1308, 450)], -3, 5),
]


def torse():
    g = A.Grille((-0.20, 0.73, -0.12), (0.20, 1.04, 0.12), 0.0020)
    o = g.maille(champ_torse(g), "Torse", 4)
    p, n = points(o), norm(o)
    y = p[:, 1]
    th = np.arctan2(p[:, 0], p[:, 2])
    h = 1.4 * rond(o, plis(p, n, C.Support(o), TORSE_PLIS), 8, 0.2)
    # la maille bouffe au-dessus de la ceinture, en plis inégaux
    h += (0.0052 + 0.0022 * np.sin(5 * th + 1) + 0.0014 * np.sin(9 * th)) * A.cloche(y - 0.8190, 0.015)
    h += 0.0016 * C.bruit(p * [1, 0.7, 1], 20, 44) * A.lisse(0.90, 0.85, y) + 0.0004 * C.bruit(p, 80, 45)
    # l'épaule du torse rentre sous la manche : l'emmanchure fait une ligne nette
    h += -0.0060 * A.lisse(0.098, 0.112, np.abs(p[:, 0])) * A.lisse(0.850, 0.875, y)
    # (sous la bavette et le dos, rien ne dépasse)
    plat = np.where(p[:, 2] > 0, A.lisse(0.098, 0.088, np.abs(p[:, 0])), A.lisse(0.096, 0.084, np.abs(p[:, 0])))
    h = np.where(h > 0, h * (1 - plat), h)
    A.pose_sommets(o.data, A.vers_blender(p + n * h[:, None]))
    teinte(o, C.ROUGE, h, 0.0055, 0.30, 0.08, C.rayures(p + np.column_stack([0 * h, 0.0012 * C.bruit(p, 45, 46), 0 * h]), BANDES_TORSE, 0.0011))
    return o


POIGNET = 0.6730


def poignets():
    g = A.Grille((0.095, 0.640, -0.072), (0.222, 0.706, 0.072), 0.0011)
    f = C.bande(g, C.EPAULE[0], 0, 0.0405, 0.0470, POIGNET, 0.0190, 0.0078, 0.0074)
    o = g.maille(f, "Poignets", 2)
    p, n = points(o), norm(o)
    a = np.arctan2(p[:, 2], p[:, 0] - C.EPAULE[0])
    cote = np.abs(np.cos(a * 17 + 0.25 * np.sin(3 * a)))
    h = 0.0010 * cote ** 0.7 - 0.0007 + 0.0017 * C.bruit(p, 17, 8) + 0.0006 * C.bruit(p, 50, 9)
    # bord replié : un sillon là où le poignet se retourne
    h += -0.0016 * A.cloche(p[:, 1] - (POIGNET + 0.0105 + 0.0012 * np.sin(3 * a)), 0.0016)
    r = p + n * h[:, None]
    r[:, 1] += 0.0016 * np.sin(2 * a + 1)
    c = np.tile(A.hexa(C.CREME), (len(p), 1)) * (0.90 + 0.10 * cote)[:, None]
    return C.symetrie(o, r, c)


# ---- revers ------------------------------------------------------------------------------------------------------------------
def revers():
    xc = 0.1015
    g = A.Grille((-0.004, 0.246, -0.122), (0.216, 0.366, 0.098), 0.0014)
    f = C.bande(g, xc, -0.014, 0.0830, 0.0890, 0.3035, 0.0395, 0.0092, 0.0088)
    o = g.maille(f, "Revers", 2)
    p, n = points(o), norm(o)
    a = np.arctan2(p[:, 2] + 0.014, p[:, 0] - xc)
    s = np.column_stack([a * 0.09, p[:, 1], 0 * a])
    # froissures de la toile retournée : arêtes fines et couchées, en plus des grosses ondulations
    fr = lambda k, e, gr: 1 - np.abs(np.clip(C.bruit(s * e, k, gr), -1, 1)) ** 0.7
    h = 0.0036 * C.bruit(p * [1, 0.6, 1], 12, 51) + 0.0036 * (fr(15, [1, 1.5, 1], 52) - 0.5) + 0.0014 * (fr(34, [1, 1.3, 1], 53) - 0.5)
    # creux sous l'ourlet et couture des côtés (deux cordons rouille posés plus bas)
    h += -0.0016 * A.cloche(p[:, 1] - 0.2745 - 0.0015 * np.sin(2 * a), 0.0022) * (np.hypot(p[:, 0] - xc, p[:, 2] + 0.014) > 0.084)
    h += -0.0018 * A.cloche(np.abs(p[:, 2] + 0.014), 0.0020) * (p[:, 0] > xc + 0.07)
    h *= 0.35 + 0.65 * A.lisse(0.0400, 0.0300, np.abs(p[:, 1] - 0.3035))
    r = p + n * h[:, None]
    r[:, 1] += 0.0032 * np.sin(2 * a + 0.6) + 0.0016 * np.sin(5 * a)
    r[:, 0] = np.maximum(r[:, 0], 0.0022)
    k = np.clip(-h / 0.0030, 0, 1)[:, None]
    c = A.hexa("#9ca6c0") * (1 - 0.32 * k) * (1 + 0.25 * np.clip(h / 0.003, 0, 1))[:, None]
    o = C.symetrie(o, r, c)
    sup = C.Support(o)
    cord = []
    for k_ in (-1, 1):
        for dz in (-0.0042, 0.0042):
            yy = np.linspace(0.2665, 0.3400, 26)
            Q, N = sup.rayon(np.column_stack([np.full(26, k_ * 0.4), yy, np.full(26, -0.014 + dz)]), (-k_, 0, 0))
            cord.append((*C.tube(None, Q + N * 0.0006, 0.0015, 7), "#a9632f"))
    C.assemble("FilRevers", cord, "#a9632f")
    return o


# ---- écharpe -------------------------------------------------------------------------------------------------------------------
VERT = "#4b917d"
BAGUE = np.array([0.0960, 1.0240, -0.0580])
# la bague serre l'étoffe à la sortie du tour : centre, et sens des pans
NOEUD, SORTIE = np.array([0.0930, 1.0200, -0.0680]), np.array([0.62, -0.10, -0.78]) / np.linalg.norm([0.62, -0.10, -0.78])
ECHARPE = [
    ("f", [(285, 317), (270, 323), (252, 332), (236, 338)], -5, 4),
    ("f", [(231, 308), (239, 321), (243, 331)], -2.6, 3.2),
    ("f", [(254, 299), (262, 311), (273, 318)], -3.4, 3.6),
    ("f", [(288, 331), (271, 338), (253, 342)], -3.4, 3.6),
    ("f", [(152, 310), (166, 318), (184, 322)], -2.6, 3.6),
    ("f", [(176, 344), (200, 349), (226, 349)], -2.0, 3.6),
    ("f", [(158, 336), (176, 344), (196, 346)], 1.8, 4),
    ("d", [(1308, 313), (1335, 311), (1360, 307), (1385, 309), (1410, 313)], -6, 3.8),
    ("d", [(1308, 338), (1330, 344), (1354, 348)], -3.4, 3.6),
    ("d", [(1390, 301), (1404, 306), (1414, 317)], -3, 3.6),
    ("d", [(1330, 331), (1360, 336), (1392, 333)], -2.4, 4),
    ("p", [(912, 322), (940, 316), (975, 308), (1010, 305)], -4, 4),
    ("p", [(905, 338), (935, 341), (965, 336)], -3, 4),
]


def echarpe(nu=420, nv=130):
    if LEGER:
        nu, nv = 60, 16
    # (le raccord du tissage se cache sous la bague et contre le cou)
    ub = np.arctan2(BAGUE[0], BAGUE[2])
    U, V = np.meshgrid(ub + np.linspace(0, 2 * np.pi, nu, endpoint=False), np.pi + np.linspace(0, 2 * np.pi, nv, endpoint=False))
    U, V = U.ravel(), V.ravel()
    du = np.abs((U - ub + np.pi) % (2 * np.pi) - np.pi)
    out, trame = [], []
    serre = 1 - 0.34 * A.cloche(du, 0.36)
    # tour du haut puis tour du bas : rayons, hauteurs devant et derrière, section
    for rx, rz, ya, yr, er, ev, ph, cx in ((0.0710, 0.0715, 1.0240, 1.0480, 0.0285, 0.0255, 0.3, 0.004), (0.0850, 0.0800, 0.9895, 0.9970, 0.0305, 0.0265, 1.9, 0.005)):
        yy = (ya + yr) / 2 + (ya - yr) / 2 * np.cos(U) + 0.0035 * np.sin(2 * U + ph)
        yy = yy + (BAGUE[1] - yy) * 0.50 * A.cloche(du, 0.36)
        c = np.stack([cx + rx * np.sin(U), yy, rz * np.cos(U) - 0.004], 1)
        d = np.stack([np.sin(U) / rx, 0 * U, np.cos(U) / rz], 1)
        d /= np.linalg.norm(d, axis=1)[:, None]
        # étoffe roulée : plis en long qui s'enroulent doucement, resserrés en éventail près de la bague
        w = V + 0.7 * np.sin(U + ph) + 0.3 * np.sin(2 * U + ph * 2)
        creux = lambda a, e: -np.exp(-np.abs((((a / (2 * np.pi)) % 1) - 0.5) * 2 * np.pi / e) ** 1.3)
        pli = 0.0026 * creux(w + ph, 0.20) * (0.5 + 0.5 * np.sin(U * 2 + ph)) + 0.0020 * creux(w + 2.6 + 0.6 * np.sin(U), 0.17)
        pli += -0.0034 * np.abs(np.sin(2.5 * V + ph)) ** 5 * A.lisse(0.62, 0.22, du)
        q = np.stack([np.sin(U), 0.35 * np.sin(V), np.cos(U) + 0.3 * np.cos(V)], 1) * 0.09
        pli = pli + 0.0011 * C.bruit(q, 14, 60 + int(ph * 10)) + 0.0004 * C.bruit(q, 42, 61)
        out.append((*C.boudin(c, d, er * serre, ev * serre, pli, nu, nv, V), VERT))
        trame.append(np.stack([U * rx, V * er], 1))
    o = C.assemble("Echarpe", out, VERT)
    p, n = points(o), norm(o)
    h = 1.7 * rond(o, plis(p, n, C.Support(o), ECHARPE, asym=0.2), 10, 0.25)
    A.pose_sommets(o.data, A.vers_blender(p + n * h[:, None]))
    A.lisser(o.data, 1)
    rep = np.concatenate([m[0] for m in out])
    teinte(o, VERT, h + np.tile(0 * U, 2), 0.0045, 0.30, 0.10)
    donne_trame(o, np.concatenate(trame))
    # bague : deux lanières serrées autour des deux tours, nouées, un bout qui dépasse
    ax, cen = SORTIE, NOEUD
    haut_ = np.array([0, 1.0, 0]) - ax[1] * ax
    haut_ /= np.linalg.norm(haut_)
    deh = np.cross(haut_, ax)
    an = np.linspace(0, 2 * np.pi, 72, endpoint=False)
    cuir = []
    for dec, inc, e in ((-0.0088, 0.9, 0.0), (0.0078, -1.0, 0.0014)):
        prof = [(-0.0090, -0.004), (-0.0096, 0.0015), (-0.0086, 0.0038), (-0.0060, 0.0048), (0.0, 0.0052), (0.0060, 0.0048), (0.0086, 0.0038), (0.0096, 0.0015), (0.0090, -0.004)]
        G = []
        for l, h_ in prof:
            R_ = np.stack([np.cos(an) * (0.0195 + e + h_), np.sin(an) * (0.0325 + e + h_)], 1)
            G.append(cen + deh * R_[:, :1] + haut_ * R_[:, 1:] + ax * (dec + l * (1 - 0.12 * np.sin(3 * an)) + inc * np.sin(an) * 0.0045)[:, None])
        cuir.append((np.concatenate(G), C.grille_faces(len(an), len(prof), True), "#9a5a28"))
    h0 = cen + haut_ * 0.0375
    cuir.append((*C.tube(None, C.courbe([h0 - ax * 0.013, h0 + haut_ * 0.004, h0 + ax * 0.013], 12), [0.002] + [0.0046] * 10 + [0.002], 12), "#9a5a28"))
    # l'étoffe serrée qui traverse la bague
    T_, A_ = np.linspace(-0.055, 0.026, 60), np.linspace(0, 2 * np.pi, 96, endpoint=False)
    pl_ = 1 - 0.13 * np.abs(np.sin(3.5 * A_ + 0.6)) ** 6
    ser = 1 + 0.22 * np.abs(T_ / 0.05) ** 1.6
    G = [cen + ax * t_ + (deh * (np.cos(A_) * 0.0185)[:, None] + haut_ * (np.sin(A_) * 0.0315)[:, None]) * (pl_ * k_)[:, None] for t_, k_ in zip(T_, ser)]
    nd = C.assemble("Serre", [(np.concatenate(G), C.grille_faces(96, 60, True), VERT)], VERT)
    donne_trame(nd, np.column_stack([np.repeat(T_, 96), np.tile(A_ * 0.026, 60)]))
    C.assemble("Bague", cuir, "#9a5a28")
    return o


def donne_trame(o, uv):
    a = o.data.attributes.get("trame") or o.data.attributes.new("trame", "FLOAT_VECTOR", "POINT")
    a.data.foreach_set("vector", np.column_stack([uv, 0 * uv[:, 0]]).astype(A.F32).ravel())


# pans : (départ, milieu, coin du haut, coin du bas du bout) relevés de face, de profil et de dos
PANS = (
    (tuple(NOEUD + SORTIE * 0.004 + [0, 0.004, 0]), (0.182, 0.952, -0.148), (0.304, 0.930, -0.258), (0.198, 0.826, -0.190), 1),
    (tuple(NOEUD + SORTIE * 0.006 - [0, 0.008, 0]), (0.128, 0.940, -0.124), (0.178, 0.822, -0.196), (0.066, 0.836, -0.152), 2),
)


def pans():
    out, trame = [], []
    nu, nv = (13, 17) if LEGER else (150, 190)
    for dep, mil, ha, ba, g in PANS:
        dep, mil, ha, ba = (np.array(v, float) for v in (dep, mil, ha, ba))
        fin, cote1 = (ha + ba) / 2, (ha - ba) / 2
        L = C.courbe([dep, dep * 0.5 + mil * 0.5 + [0, 0.005, 0], mil, fin], nv)
        t = np.gradient(L, axis=0)
        t /= np.linalg.norm(t, axis=1)[:, None]
        T = np.linspace(0, 1, nv)
        cote = cote1[None] - (t @ cote1)[:, None] * t
        cote /= np.linalg.norm(cote, axis=1)[:, None]
        n = np.cross(t, cote)
        larg = np.linalg.norm(cote1) * (0.36 + 0.64 * A.lisse(0.02, 0.62, T))
        S = np.linspace(-1, 1, nu)
        Tg, Sg = np.repeat(T, nu), np.tile(S, nv)
        # godets : profonds et serrés à la bague, larges au bout, plus une retombée et des ondes légères
        god = (0.0135 * np.sin(np.pi * Sg * (1.55 + 0.2 * g) + 0.7 * np.sin(2.6 * Tg + g) + 1.1 * g) + 0.0055 * np.sin(np.pi * Sg * 3.3 + 2 * g + Tg)) * (1.05 - 0.45 * Tg)
        god += 0.0090 * np.sin(Tg * 5.2 + 1.4 * Sg + g) * Tg
        P = np.repeat(L, nu, 0) + np.repeat(cote, nu, 0) * (Sg * np.repeat(larg, nu))[:, None] + np.repeat(n, nu, 0) * god[:, None]
        P += np.array([[0, 1, 0]]) * (0.006 * np.sin(Sg * 5 + g) * Tg ** 3)[:, None]
        P += 0.0014 * C.bruit(P, 30, 70 + g)[:, None] * np.repeat(n, nu, 0)
        F = C.grille_faces(nu, nv)
        # normales et bords ronds : l'étoffe a 3,6 mm d'épaisseur
        G = P.reshape(nv, nu, 3)
        N = np.cross(np.gradient(G, axis=1), np.gradient(G, axis=0)).reshape(-1, 3)
        N /= np.linalg.norm(N, axis=1)[:, None]
        bord = np.minimum((1 - np.abs(Sg)) * np.repeat(larg, nu), (1 - Tg) * 0.2)
        e = 0.0005 + 0.0016 * C.arrondi(bord, 0.0030)
        # ourlet : la lisière est un peu plus épaisse
        e += 0.0007 * A.cloche(bord - 0.0045, 0.0022)
        k = nu * nv
        b_ = [np.arange(nu), (nv - 1) * nu + np.arange(nu), np.arange(nv) * nu, np.arange(nv) * nu + nu - 1]
        B_ = np.concatenate([np.stack([b[:-1], b[1:], b[1:] + k, b[:-1] + k], -1) for b in b_])
        out.append((np.concatenate([P + N * e[:, None], P - N * e[:, None]]), np.concatenate([F, F[:, ::-1] + k, B_]), VERT))
        uv = np.column_stack([Tg * 0.21, Sg * 0.065])
        trame += [uv, uv]
        # franges : mèches de fils nouées deux par deux (le jour reste entre elles), pointes ébouriffées
        fin_, av = G[-1], G[-6 if not LEGER else -2]
        rg = np.random.default_rng(80 + g)
        nf = 13
        for j in range(nf):
            s = (j + 0.5) / nf * (nu - 1)
            i0 = [int(np.clip(round(s + dd * (nu - 1) / nf), 0, nu - 1)) for dd in (-0.36, 0.36)]
            tt = fin_[int(s)] - av[int(s)]
            tt /= np.linalg.norm(tt)
            tt = tt + np.array([0, -0.25, 0]) + rg.normal(size=3) * 0.14
            tt /= np.linalg.norm(tt)
            noeud = fin_[int(s)] + tt * (0.0075 + 0.002 * rg.random())
            lat = fin_[i0[1]] - fin_[i0[0]]
            lat /= np.linalg.norm(lat) + 1e-9
            for i, sg in zip(i0, (-1, 1)):
                z = fin_[i]
                lon = 0.0150 + 0.0060 * rg.random()
                b0 = noeud + lat * sg * (0.0022 + 0.0008 * rg.random()) + tt * lon * 0.5 + rg.normal(size=3) * 0.0012
                b1 = noeud + lat * sg * (0.0020 + 0.0026 * rg.random()) + tt * lon + rg.normal(size=3) * 0.0022
                ray = np.array([0.0027, 0.0024, 0.0024, 0.0028, 0.0030, 0.0030, 0.0027, 0.0016]) * rg.uniform(0.8, 1.15)
                q_ = C.courbe([z - tt * 0.003, z * 0.4 + noeud * 0.6, noeud + lat * sg * 0.0012, b0, b1], 8)
                if LEGER:
                    q_, ray = q_[[0, 2, 4, 6, 7]], ray[[0, 2, 4, 6, 7]] * 1.1
                out.append((*C.tube(None, q_, ray, 3 if LEGER else 7), "#57a78c"))
                trame.append(np.zeros((len(out[-1][0]), 2)))
            an = np.linspace(0, 1, 5)[:, None]
            out.append((*C.tube(None, noeud - tt * 0.0024 + tt * 0.0048 * an, [0.0022, 0.0038, 0.0043, 0.0038, 0.0022], 4 if LEGER else 9), "#57a78c"))
            trame.append(np.zeros((len(out[-1][0]), 2)))
    o = C.assemble("Pans", out, VERT)
    donne_trame(o, np.concatenate(trame))
    return o


# ---- bretelles et bavette : le métal de la planche -----------------------------------------------------------------------------------------
def attaches():
    """Bretelle retournée sur une boucle de fil de laiton, patte étroite jusqu'au bouton (à la place de la boucle plate)."""
    sal, bou, fil = (bpy.data.objects[n] for n in ("Salopette", "Boutons", "FilJean"))
    coupe_bretelles()
    sup = C.Support(sal, bpy.data.objects["Torse"])
    ss = C.Support(sal)
    toile, metal, cout = [], [], []
    for k in (-1, 1):
        # repli de la bretelle : un rouleau plat en travers, au-dessus du bouton
        hb = np.array([k * 0.0775, 0.9600])
        u = np.array([k * 0.33, 0.944])   # sens de la bretelle
        v = np.array([u[1], -u[0]])
        def pt(a, b):
            return hb + v * a + u * b
        L = np.array([pt(a, 0.0) for a in np.linspace(-0.0205, 0.0205, 17)])
        Q, _ = sup.rayon(np.column_stack([L, np.full(17, 0.4)]), (0, 0, -1))
        # (il suit la pente de la bretelle, pas ses bords)
        aa = np.linspace(-1, 1, 17)
        milieu = np.abs(aa) < 0.75
        zz = np.polyval(np.polyfit(aa[milieu], Q[milieu, 2], 1), aa) + 0.0035
        rr = 0.0090 * np.clip((1 - np.abs(np.linspace(-1, 1, 17)) ** 9), 0.35, 1)
        P_, F_ = C.tube(None, np.column_stack([L, zz]), rr, 18)
        toile.append((P_, F_, C.JEAN))
        # patte étroite, du repli au bouton
        pat = C.plaque(sup, lambda uu, vv: pt((2 * uu - 1) * 0.0115, -0.0230 + vv * 0.0230), 12, 16, 0.0034, 0.0026)
        patte = (*pat, C.JEAN)
        pl = [P_]
        sr = C.Support(C.assemble("TmpR", [toile[-1]], C.JEAN))
        toile.append(patte)
        cout += C.points(sr, np.array([pt(a, 0.0030) for a in np.linspace(-0.0165, 0.0165, 12)]), 0.0, 0.0068, 0.0044, 0.0011)
        # fil de laiton : sort du repli de chaque côté et descend derrière le bouton
        z = pl[0][:, 2].max()
        L = [pt(-0.0205, 0.0), pt(-0.0225, -0.0030), pt(-0.0215, -0.0120), pt(-0.0150, -0.0175), pt(0.0150, -0.0175), pt(0.0215, -0.0120), pt(0.0225, -0.0030), pt(0.0205, 0.0)]
        Q, _ = sup.rayon(np.column_stack([np.array(L), np.full(len(L), 0.4)]), (0, 0, -1))
        Q[:, 2] = np.maximum(Q[:, 2] + 0.0045, z - 0.009)
        metal.append((*C.tube(None, C.courbe(Q, 44), 0.0021, 8), C.LAITON))
    jean, plus = C.Support(bpy.data.objects["Pantalon"]), []
    for x in (-0.0048, 0.0048):
        plus += C.points(jean, C.ligne((x, 0.640), (x, 0.625), (x * 0.8, 0.606), n=20), 0.0002)
    for k in (-1, 1):
        for dz in (-0.0055, 0.0055):
            y = np.linspace(0.585, 0.345, 100)
            plus += C.points(jean, np.column_stack([np.full(100, k * 0.0002), y, dz - 0.004 - 0.011 * A.lisse(0.62, 0.36, y)]), 0.0002, sens=(k, 0, 0))
    for a, b in ((0.9020, 0.8925), (0.8745, 0.8290)):   # couture du milieu, par-dessus la poche
        plus += C.points(ss, C.ligne((0, a), (0, b), n=20), 0.0)
    C.assemble("FilPlus", [(*f, C.FIL) for f in plus], C.FIL)
    C.assemble("Repli", toile, C.JEAN)
    C.assemble("FilRepli", [(*f, C.FIL) for f in cout], C.FIL)
    C.assemble("BoucleBretelle", metal, C.LAITON)
    A.retire("TmpR")


def iles(b):
    """Morceaux séparés d'un bmesh : listes de sommets."""
    vu, out = set(), []
    for v in b.verts:
        if v in vu:
            continue
        ile, pile = [], [v]
        vu.add(v)
        while pile:
            w = pile.pop()
            ile.append(w)
            for e in w.link_edges:
                x = e.other_vert(w)
                if x not in vu:
                    vu.add(x)
                    pile.append(x)
        out.append(ile)
    return out


def coupe_bretelles():
    """La bretelle s'arrête à son repli : retire ce qui en descendait jusqu'au bouton, et sa couture."""
    import bmesh
    for nom in ("Salopette", "FilJean"):
        o = bpy.data.objects[nom]
        b = bmesh.new()
        b.from_mesh(o.data)
        ote = []
        for i in iles(b):
            c = np.array([tuple(w.co) for w in i])
            x, y, z = np.abs(c[:, 0]), c[:, 2], -c[:, 1]
            if nom == "Salopette" and y.max() > 0.975:
                ote += [w for w, yy, zz in zip(i, y, z) if yy < 0.957 and zz > 0]
            if nom == "FilJean" and 0.9430 < y.mean() < 0.9600 and z.mean() > 0 and x.mean() > 0.045:
                ote += i
        bmesh.ops.delete(b, geom=ote, context="VERTS")
        b.to_mesh(o.data)
        b.free()
        o.data.update()


def sans_boucles(o):
    """Retire de l'objet Boutons les deux boucles plates d'avant (tubes au-dessus des boutons de devant)."""
    import bmesh
    b = bmesh.new()
    b.from_mesh(o.data)
    dehors = []
    for ile in iles(b):
        c = np.array([tuple(w.co) for w in ile])
        if -c[:, 1].mean() > 0.02 and c[:, 2].mean() > 0.945:
            dehors += ile
    bmesh.ops.delete(b, geom=dehors, context="VERTS")
    b.to_mesh(o.data)
    b.free()
    o.data.update()


# ---- matières : reliefs en tuiles ------------------------------------------------------------------------------------------------------------
TUILES = {}


def tuile(nom, n=1024):
    """Image de relief qui se répète : (image Blender, côté en m, profondeur en m)."""
    if nom in TUILES:
        return TUILES[nom]
    fx, fy = np.meshgrid(np.fft.fftfreq(n, 1 / n), np.fft.fftfreq(n, 1 / n))
    fr, fa = np.hypot(fx, fy), np.arctan2(fy, fx)

    def vers(pas_tuile, larg, angle=None, ouv=0.6, graine=1):
        """Vermicelles : bruit d'une seule taille, couchés vers un angle."""
        b = np.fft.fft2(np.random.default_rng(graine).normal(size=(n, n)))
        m = np.exp(-((fr - pas_tuile) / larg) ** 2)
        if angle is not None:
            m = m * (0.12 + np.exp(-((np.abs((fa - angle + np.pi / 2) % np.pi - np.pi / 2)) / ouv) ** 2))
        h = np.fft.ifft2(b * m).real
        return h / h.std()
    i = np.arange(n) / n
    X, Y = np.meshgrid(i, i)
    if nom == "jean":
        cote, prof = 0.12, 0.0016
        v = vers(27, 8, np.pi / 4, 0.95, 2)
        serge = np.sin(2 * np.pi * (72 * X + 72 * Y) + 0.8 * vers(12, 6, graine=3))
        h = 0.5 + 0.27 * np.tanh(v * 1.5) + 0.07 * vers(9, 5, graine=4) + 0.07 * serge + 0.015 * vers(160, 60, graine=5)
    elif nom == "maille":
        cote, prof = 0.0608, 0.0017
        nx, ny = 14, 18
        d = 0.10 * vers(5, 3, graine=6)
        x = ((X * nx + d * 0.6) % 1) - 0.5
        yy = Y * ny + d
        s = np.abs(np.abs(x) - 0.25) / 0.25
        brin = np.sqrt(np.clip(1 - s ** 2, 0, 1)) * (0.45 + 0.55 * np.abs(np.cos(np.pi * (yy - np.abs(x) * 1.5))) ** 0.8)
        h = 0.12 + 0.66 * brin + 0.07 * vers(60, 25, graine=7) + 0.05 * vers(7, 4, graine=8) + 0.03 * vers(150, 50, graine=9)
    elif nom == "laine":
        cote, prof = 0.10, 0.0019
        d = 0.42 * vers(6, 4, graine=10)
        arm = np.abs(np.sin(np.pi * (32 * X + 32 * Y + d))) ** 0.8
        fils = np.abs(np.sin(np.pi * (52 * X - 13 * Y + d * 1.3)))
        h = 0.12 + 0.40 * arm + 0.20 * fils * arm + 0.11 * np.tanh(vers(22, 6, 0.9, 0.7, 11)) + 0.05 * vers(130, 50, graine=12) + 0.12
    else:
        raise ValueError(nom)
    h = np.clip(h, 0, 1)
    im = bpy.data.images.get("relief-" + nom)
    if im:
        bpy.data.images.remove(im)
    im = bpy.data.images.new("relief-" + nom, n, n, float_buffer=True, is_data=True)
    im.pixels.foreach_set(np.concatenate([np.repeat(h[..., None], 3, 2), np.ones((n, n, 1))], 2).astype(A.F32).ravel())
    im.file_format = "OPEN_EXR"
    im.filepath_raw = os.path.join(RELIEFS, nom + ".exr")
    im.save()
    im.source = "FILE"
    im.reload()
    im.colorspace_settings.name = "Non-Color"
    TUILES[nom] = im, cote, prof
    return TUILES[nom]


def etoffe(nom, relief, rugosite, duvet=0.0, attribut="repos", sombre=0.35, force=1.0, creux=1.7):
    """Matière de contrôle : couleur des sommets, relief de la tuile, creux du grain plus sombres, duvet de bord."""
    import rendu as R
    m = R.matiere(nom, rugosite)
    nt = m.node_tree
    for k in [k for k in nt.nodes if k.type not in ("BSDF_PRINCIPLED", "OUTPUT_MATERIAL") and k.name != "ColS"]:
        nt.nodes.remove(k)
    im, cote, prof = tuile(relief)
    b = next(k for k in nt.nodes if k.type == "BSDF_PRINCIPLED")
    at = nt.nodes.new("ShaderNodeAttribute")
    at.attribute_name = attribut
    ech = nt.nodes.new("ShaderNodeVectorMath")
    ech.operation = "SCALE"
    ech.inputs["Scale"].default_value = 1 / cote
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = im
    if attribut == "repos":
        t.projection, t.projection_blend = "BOX", 0.35
    bu = nt.nodes.new("ShaderNodeBump")
    bu.inputs["Strength"].default_value = force
    bu.inputs["Distance"].default_value = prof
    nt.links.new(at.outputs["Vector"], ech.inputs[0])
    nt.links.new(ech.outputs[0], t.inputs["Vector"])
    nt.links.new(t.outputs["Color"], bu.inputs["Height"])
    nt.links.new(bu.outputs["Normal"], b.inputs["Normal"])
    # teinte : creux du grain et occlusion des plis
    oc = nt.nodes.new("ShaderNodeAmbientOcclusion")
    oc.inputs["Distance"].default_value = 0.055
    plage = nt.nodes.new("ShaderNodeMapRange")
    plage.inputs["To Min"].default_value = 1 - sombre
    plage.inputs["To Max"].default_value = 1 + sombre * 0.75
    nt.links.new(t.outputs["Color"], plage.inputs["Value"])
    f = nt.nodes.new("ShaderNodeMath")
    f.operation = "MULTIPLY"
    po = nt.nodes.new("ShaderNodeMath")
    po.operation = "POWER"
    po.inputs[1].default_value = creux
    nt.links.new(oc.outputs["AO"], po.inputs[0])
    nt.links.new(plage.outputs["Result"], f.inputs[0])
    nt.links.new(po.outputs[0], f.inputs[1])
    mu = nt.nodes.new("ShaderNodeVectorMath")
    mu.operation = "SCALE"
    nt.links.new(nt.nodes["ColS"].outputs["Color"], mu.inputs[0])
    nt.links.new(f.outputs[0], mu.inputs["Scale"])
    nt.links.new(mu.outputs[0], b.inputs["Base Color"])
    b.inputs["Sheen Weight"].default_value = duvet
    b.inputs["Sheen Roughness"].default_value = 0.45
    b.inputs["Specular IOR Level"].default_value = 0.25
    return m


def matieres():
    import rendu as R
    C.matieres()
    jean, revers_ = etoffe("Denim", "jean", 0.82, 0.05, sombre=0.56, force=1.5), etoffe("DenimEnvers", "jean", 0.9, 0.06, sombre=0.50, force=1.6)
    tricot, laine = etoffe("Maille", "maille", 0.95, 0.06, sombre=0.46, force=1.2), etoffe("Laine2", "laine", 0.95, 0.06, "trame", 0.60, 1.5)
    fil = R.matiere("Fil", 0.75)
    for noms, m in (("Pantalon Salopette PassantsJean Repli", jean), ("Revers", revers_), ("Torse Manches Poignets", tricot), ("Echarpe Pans Serre", laine),
                    ("FilRevers FilRepli FilJean FilPlus", fil), ("BoucleBretelle", bpy.data.materials["Laiton"]), ("Bague", bpy.data.materials["Cuir"])):
        for n in noms.split():
            o = bpy.data.objects.get(n)
            if o:
                R.donne(o, m)


def construit():
    """Remplace les vêtements du fichier ouvert ; le reste (tête, mains, bottes, ceinture) ne bouge pas."""
    import time
    t0 = time.time()

    def dit(x):
        print("VET %s %.0f s" % (x, time.time() - t0), flush=True)
    C.CREME = "#ecd0a6"
    C.champ_torse = champ_torse
    C.points = piqure
    pantalon()
    dit("pantalon")
    revers()
    torse()
    manches()
    poignets()
    dit("pull")
    # la bavette, les poches et les coutures se reposent sur les nouvelles pièces
    C.jambe_axe = lambda y: 0.0850 + (0.0985 - 0.0850) * A.lisse(0.57, 0.36, y)
    C.salopette()
    sans_boucles(bpy.data.objects["Boutons"])
    attaches()
    C.ceinture()
    dit("salopette")
    echarpe()
    pans()
    dit("écharpe")
    matieres()


BUDGET = {"Pantalon": 7000, "Manches": 3200, "Torse": 1100, "Poignets": 1000, "Revers": 2000, "Serre": 260, "Bague": 420, "BoucleBretelle": 320, "Boutons": 560, "Repli": 360, "Salopette": 1500}


def allege():
    """Version légère de contrôle : mêmes formes, peu de triangles ; le grain et les coutures se cuiront à l'étape 5."""
    import exporte as E
    global LEGER
    LEGER = True
    echarpe()
    pans()
    for n, k in BUDGET.items():
        o = bpy.data.objects[n]
        E.decime(o, k, n in ("Poignets", "Revers"))
    # rayures nettes : les triangles sont coupés à leurs bords, comme à l'export
    for n, bandes in (("Manches", BANDES_BRAS), ("Torse", BANDES_TORSE)):
        o = bpy.data.objects[n]
        v = points(o)
        P, F, ton = E.coupe_bandes(v, A.triangles(o.data), v[:, 1], bandes)
        C.assemble(n, [(P, F[ton == k], c) for k, c in ((0, C.ROUGE), (1, C.CREME))], C.ROUGE)
    matieres()
    tot = 0
    for n in (*BUDGET, "Echarpe", "Pans"):
        t = len(A.triangles(bpy.data.objects[n].data))
        tot += t
        print("VET leger", n, t, flush=True)
    print("VET leger total", tot, flush=True)
