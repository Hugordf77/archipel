"""Visage du personnage, détaillé d'après la planche (étape 5) : peau fine, yeux, cils, sourcils et lèvres en volume.

Dans le jeu, la peau est percée de deux fentes et les yeux, les cils, les sourcils et les lèvres sont des pièces à part
(entities/character/yeuxVolume.js, visageMobile.js). Ici pareil, aux mêmes cotes (tete.py : OEIL, BOUCHE, NEZ, JOUE) : rien
n'est plus peint sur la peau, dont la version légère étalerait le dessin. Mètres affichés, repère du jeu.
"""
import bmesh
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

import atelier as A
import corps as C
import tete as T

PIECES = ("Yeux", "Cils", "Sourcils", "Levres")
CIL, POIL, ROSE = "#1c0e0b", "#42231d", "#e27c5c"
# ouverture de l'œil relevée sur la planche (face, deux yeux : 41 × 39,5 px) ; tete.py l'avait plus grande (0,0365 × 0,0360).
# Même centre. À reporter dans yeuxVolume.js et les shaders à l'intégration.
T.OEIL.update(a=0.0335, b=0.0326)
# cils : épaisseur de la bande le long du bord (degrés : 0 la tempe, 90 le haut, 180 le nez)
EPAIS = A.pchip([-42, -24, -6, 14, 45, 90, 128, 155, 176, 188], [0.00005, 0.0016, 0.0038, 0.0050, 0.0058, 0.0062, 0.0046, 0.0027, 0.0010, 0.00005])


# ---- peau ------------------------------------------------------------------------------------------------------------------
def relief(p):
    """Petits reliefs ajoutés à la tête de tete.py ; aucun ne change une cote ni le contour."""
    x, y, z = p.T
    ax = np.abs(x)
    devant = A.lisse(0.05, 0.09, z)
    e = T.oeil_e(x, y)
    dy = (y - T.OEIL["y"]) / T.OEIL["b"]
    # paupière du haut à peine bombée, sans pli ni bourrelet (la planche n'en a pas)
    h = 0.00060 * A.lisse(-0.1, 0.45, dy) * A.cloche(e - 1.30, 0.16)
    # nez : narines, pli des ailes, méplat sous la pointe
    h -= 0.0014 * A.cloche(np.hypot((ax - 0.0056) / 1.35, y - 1.1399), 0.0015) * (z > 0.148)
    h -= 0.00060 * A.cloche(np.hypot(ax - 0.0142, (y - 1.1445) / 1.7), 0.0017) * devant
    # sillon entre le nez et la lèvre, deux petites crêtes
    h += 0.00042 * A.cloche(ax - 0.0040, 0.0013) * A.cloche(y - 1.1225, 0.0055) * devant
    # lèvres : arc de la lèvre du haut, lèvre du bas charnue et finement striée, fossettes aux coins
    d = y - T.trace_bouche(x)
    arc = 0.0040 - 0.0011 * A.cloche(x, 0.0028) + 0.0007 * A.cloche(ax - 0.0065, 0.004) - 0.0022 * A.lisse(0.010, 0.026, ax)
    h += 0.00040 * A.cloche(d - arc, 0.0008) * A.lisse(0.027, 0.012, ax) * devant
    h += 0.00085 * A.cloche(x, 0.0130) * A.cloche(d + 0.0052, 0.0030) * devant
    h += 0.00010 * np.sin(x / 0.00135 * 2 * np.pi + 2.0 * C.bruit(p, 70, 73)) * A.cloche(d + 0.0048, 0.0022) * A.cloche(x, 0.012) * devant
    h -= 0.00075 * A.cloche(np.hypot(ax - 0.0318, y - 1.1135), 0.0017) * devant
    return h


def traits_doux(f_traits):
    """Les traits de tete.py sans l'anneau autour des yeux : ni bourrelet de paupière, ni pli au-dessus."""
    def traits(g, f):
        f = f_traits(g, f)
        e = T.oeil_e(g.X, g.Y)
        haut = A.lisse(-0.2, 0.5, (g.Y - T.OEIL["y"]) / T.OEIL["b"])
        h = (0.0007 + 0.0012 * haut) * A.cloche(e - 1.10, 0.055) - 0.0011 * haut * A.cloche(e - 1.24, 0.030)
        return (f + h * A.lisse(0.03, 0.09, g.Z)).astype(A.F32)
    return traits


def couleurs(p):
    x, y, z = p.T
    ax = np.abs(x)
    c = np.tile(A.hexa(T.PEAU), (len(p), 1))

    def mele(t, k):
        nonlocal c
        k = np.clip(k, 0, 1)[:, None]
        c = c * (1 - k) + A.hexa(t) * k
    devant = A.lisse(0.04, 0.08, z)
    # carnation : taches larges, chaudes ou claires, puis marbrure fine
    n1, n2 = C.bruit(p, 14, 61), C.bruit(p, 46, 62)
    mele("#f8c79c", 0.16 * np.clip(n1, 0, 1) + 0.22 * A.lisse(1.205, 1.245, y) * devant)
    mele("#e39468", 0.13 * np.clip(-n1, 0, 1) + 0.07 * np.clip(n2, 0, 1))
    # joues (marbrées), nez, menton, oreilles
    mele(ROSE, (0.72 + 0.10 * n2) * A.cloche(np.hypot((ax - 0.0900) / 1.35, y - 1.1335), 0.0215) * devant)
    mele(ROSE, 0.55 * A.cloche(np.hypot(x, y - 1.1445), 0.0115) * (z > 0.150))
    mele(ROSE, 0.10 * A.cloche(np.hypot(x / 1.5, y - 1.0800), 0.0120) * devant)
    mele(ROSE, 0.50 * A.cloche(np.hypot(ax - 0.160, y - 1.1680), 0.0280) * A.lisse(0.138, 0.146, ax))
    mele("#b9502f", 0.50 * A.cloche(np.hypot(ax - 0.1520, y - 1.1640), 0.0110) * A.lisse(0.138, 0.146, ax))
    # paupières : ombre chaude et douce entre les cils et le sourcil, presque rien dessous
    e = T.oeil_e(x, y)
    dy = (y - T.OEIL["y"]) / T.OEIL["b"]
    haut, bas = A.lisse(-0.25, 0.55, dy), A.lisse(0.1, -0.5, dy)
    mele("#bd6238", 0.60 * haut * A.lisse(1.66, 1.16, e) * devant)
    mele("#e08f6c", 0.14 * bas * A.lisse(1.35, 1.02, e) * devant)
    # narines, ombre sous la pointe du nez
    mele("#8c4630", 0.42 * A.cloche(np.hypot((ax - 0.0056) / 1.35, y - 1.1399), 0.0016) * (z > 0.148))
    mele("#c9744f", 0.30 * A.cloche(np.hypot(x / 1.8, y - 1.1370), 0.0048) * devant)
    # lèvres : à peine roses, celle du bas plus claire au milieu
    d = y - T.trace_bouche(x)
    large = A.lisse(0.0285, 0.0120, ax)
    mele("#cf6d52", 0.40 * large * A.lisse(-0.0004, 0.0006, d) * A.lisse(0.0050, 0.0030, d) * devant)
    mele("#d9775c", 0.50 * large * A.cloche(d + 0.0046, 0.0031) * devant)
    mele("#f6b797", 0.22 * A.cloche(np.hypot(x / 3, d + 0.0058), 0.0013) * devant)
    mele("#b5603f", 0.30 * A.cloche(np.hypot(ax - 0.0315, y - 1.1133), 0.0022) * devant)
    # petits points clairs sur les joues, comme sur la planche
    rg = np.random.default_rng(64)
    for s in (-1, 1):
        for _ in range(6):
            a, r = rg.uniform(0, 2 * np.pi), 0.021 * rg.uniform(0.1, 1) ** 0.6
            mele("#ffe6cf", rg.uniform(0.25, 0.50) * A.lisse(1.5, 0.6, np.hypot(x - s * (0.092 + 1.2 * r * np.cos(a)), y - 1.139 - 0.7 * r * np.sin(a)) / rg.uniform(0.00030, 0.00052)) * devant)
    return c


def peau():
    """Tête du fichier refaite sans traits peints, maille resserrée devant, petits reliefs et carnation."""
    o = bpy.data.objects["Tete"]
    b = bmesh.new()
    b.from_mesh(o.data)
    # (coordonnées de Blender : x, −z du jeu, y du jeu)
    ar = [e for e in b.edges if all((-v.co.y > 0.055 and v.co.z < 1.265) or (abs(v.co.x) > 0.112 and v.co.y > -0.045 and v.co.y < 0.055 and 1.11 < v.co.z < 1.262) for v in e.verts)]
    bmesh.ops.subdivide_edges(b, edges=ar, cuts=1, use_grid_fill=True)
    b.to_mesh(o.data)
    b.free()
    A.lisser(o.data, 1)
    q = A.sommets(o.data)
    p = A.vers_jeu(q)
    A.pose_sommets(o.data, q + A.normales(o.data) * relief(p)[:, None])
    o.data.shade_smooth()
    A.peint(o, couleurs(p))


# ---- yeux, cils, sourcils, lèvres --------------------------------------------------------------------------------------------
class Surface:
    """Relief de la peau vu de face : z(x, y)."""

    def __init__(self):
        o = bpy.data.objects["Tete"]
        self.a = BVHTree.FromPolygons(A.vers_jeu(A.sommets(o.data)).tolist(), A.triangles(o.data).tolist())

    def __call__(self, x, y):
        x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float))
        z = [self.a.ray_cast((abs(i), j, 0.4), (0, 0, -1))[0] for i, j in zip(x.ravel(), y.ravel())]
        return np.array([0.1 if q is None else q[2] for q in z]).reshape(x.shape)


def globe(S):
    """Surface du globe, comme surfaceGlobe (yeuxVolume.js) : plan moyen de la peau, en retrait, bombé."""
    o = T.OEIL
    u, v = (a.ravel() for a in np.meshgrid(np.arange(-6, 7) / 6, np.arange(-6, 7) / 6))
    k = u * u + v * v <= 1
    x, y = u[k] * o["a"], v[k] * o["b"]
    z = S(o["x"] + x, o["y"] + y)
    px, py = (x * z).sum() / (x * x).sum(), (y * z).sum() / (y * y).sum()
    z0 = max(z.mean(), float(S(o["x"], o["y"]))) - 0.0022

    def g(dx, dy):
        q = np.minimum(0.9, (dx / 0.078) ** 2 + (dy / 0.09) ** 2)
        return np.minimum(z0 + px * dx + py * dy - 0.055 * (1 - np.sqrt(1 - q)), S(o["x"] + dx, o["y"] + dy) - 0.0016)
    return g


def peint_oeil(dx, dy, s):
    """Couleur du globe, d'après la planche. dx vers la tempe, dy vers le haut ; s : côté (les reflets vont du même côté)."""
    o = T.OEIL
    gx = s * dx
    n = len(dx)
    c = np.tile(np.array([0.90, 0.86, 0.85]), (n, 1))

    def mele(t, k):
        nonlocal c
        k = np.clip(k, 0, 1)
        t = A.hexa(t) if isinstance(t, str) else t
        c = c * (1 - k[:, None]) + t * k[:, None]

    def plein(d, net=0.00028):
        return 1 - A.lisse(-net, net, d)
    u = dx / o["a"]
    mele("#e0b3a6", 0.55 * A.lisse(0.70, 1.02, np.abs(u)))
    ix, iy = dx + 0.0031, dy - 0.0006
    r = np.hypot(ix / 0.0256, iy / 0.0328)
    c *= (1 - 0.20 * A.lisse(1.30, 1.0, r))[:, None]
    # iris : bord sombre épais, dégradé du brun (haut) à l'ambre doré (bas), fibres, collerette autour de la pupille
    ang = np.arctan2(iy, ix)
    fib = 0.5 + 0.28 * np.sin(ang * 38 + 3 * np.sin(ang * 7)) + 0.22 * np.sin(ang * 71 + 5 * r)
    h = np.clip(0.5 - 0.5 * iy / 0.0328, 0, 1)
    t = A.lisse(0.22, 0.74, h)[:, None]
    ambre = A.hexa("#3b1a12") * (1 - t) + A.hexa("#9a4a1a") * t
    t = A.lisse(0.66, 0.97, h)[:, None]
    ambre = ambre * (1 - t) + A.hexa("#ee9a33") * t
    ambre = ambre * (0.88 + 0.22 * fib * A.lisse(0.98, 0.7, r))[:, None]
    ambre += (A.hexa("#c86d22") - ambre) * (0.30 * A.cloche(r - 0.66, 0.07) * A.lisse(0.25, 0.7, h))[:, None]
    ambre += (A.hexa("#1f0f0c") - ambre) * A.lisse(0.84, 0.965, r)[:, None]
    mele(ambre, plein((r - 1) * 0.027))
    mele("#0d090c", plein((np.hypot(ix / 0.0126, (iy + 0.0010) / 0.0170) - 1) * 0.0135, 0.0005))
    # reflet large et diffus du ciel en haut de l'iris
    mele("#7b5a5c", 0.20 * A.cloche(np.hypot(ix / 1.5, iy - 0.0205), 0.0062) * (r < 0.93))
    # ombre de la paupière et des cils
    b = np.sqrt(np.maximum(0, 1 - np.clip(u, -1, 1) ** 2)) * o["b"]
    c *= (0.42 + 0.58 * A.lisse(-0.001, 0.0115, b - dy))[:, None]
    c *= (0.74 + 0.26 * A.lisse(0.0, 0.0055, dy + b))[:, None]
    # éclats : un grand rond blanc, un voile rosé de l'autre côté, deux étincelles en bas
    ex = gx + s * 0.0031
    mele("#ffffff", plein(np.hypot((ex - 0.0092) / 0.0055, (iy - 0.0142) / 0.0059) * 0.0057 - 0.0057, 0.0004))
    mele("#e7b7a6", 0.62 * plein(np.hypot((ex + 0.0150) / 0.0034, (iy - 0.0085) / 0.0036) * 0.0038 - 0.0038, 0.0012))
    a, d = (ex + 0.0150) * 0.80 + (iy + 0.0165) * 0.60, -(ex + 0.0150) * 0.60 + (iy + 0.0165) * 0.80
    mele("#fff0d8", plein(np.hypot(a / 0.0024, d / 0.0013) * 0.0018 - 0.0018, 0.0005))
    a, d = (ex - 0.0140) * 0.75 - (iy + 0.0170) * 0.66, (ex - 0.0140) * 0.66 + (iy + 0.0170) * 0.75
    mele("#ffc27a", 0.60 * plein(np.hypot(a / 0.0022, d / 0.0011) * 0.0016 - 0.0016, 0.0007))
    return c


def grille(n, m):
    return C.grille_faces(n, m)


def pose(nom, morceaux):
    """Objet de plusieurs bandes (points n × 3, faces, couleurs n × 3), lissées ; faces vers l'avant."""
    P, F, Q, k = [], [], [], 0
    for p, f, c in morceaux:
        t = p[f[:, :3]]
        if np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])[:, 2].mean() < 0:
            f = f[:, ::-1]
        P.append(p)
        F.append(f + k)
        Q.append(np.broadcast_to(A.hexa(c) if isinstance(c, str) else c, p.shape))
        k += len(p)
    A.retire(nom)
    me = bpy.data.meshes.new(nom)
    me.from_pydata(A.vers_blender(np.concatenate(P)).tolist(), [], np.concatenate(F).tolist())
    me.shade_smooth()
    o = bpy.data.objects.new(nom, me)
    A.collection("Personnage").objects.link(o)
    A.peint(o, np.concatenate(Q))
    return o


def yeux(S, n=300):
    g, o = globe(S), T.OEIL
    a, b = np.meshgrid(np.linspace(-1, 1, n), np.linspace(-1, 1, n))
    dx, dy = ((a * np.sqrt(1 - b * b / 2)) * o["a"] * 1.14).ravel(), ((b * np.sqrt(1 - a * a / 2)) * o["b"] * 1.14).ravel()
    z = g(dx, dy).reshape(n, n)
    for _ in range(n // 12):   # (la peau, pores compris, marquait le bord du globe)
        q = np.pad(z, 1, mode="edge")
        z = (q[1:-1, 1:-1] * 4 + q[:-2, 1:-1] + q[2:, 1:-1] + q[1:-1, :-2] + q[1:-1, 2:]) / 8
    z = z.ravel()
    return pose("Yeux", [(np.stack([s * (o["x"] + dx), o["y"] + dy, z], 1), grille(n, n), peint_oeil(dx, dy, s)) for s in (-1, 1)])


def cils(S, n=97):
    """Cils du haut en une bande pleine qui suit le bord de l'œil : fine au nez, épaisse en haut et à la tempe, effilée sous
    le coin ; un fin liseré clair la borde. En bas, la peau touche le globe sans trait. L'épaisseur se prend en travers du
    bord, pas à la verticale."""
    g, o = globe(S), T.OEIL
    peau = A.hexa(T.PEAU)
    noir = A.hexa(CIL)
    M = []

    def bord(deg, d):
        """Point à la distance d (vers le dehors) du bord de l'œil : écarts au centre."""
        t = np.radians(deg)
        c, s_ = np.cos(t), np.sin(t)
        nx, ny = c * o["b"], s_ * o["a"]
        l = np.hypot(nx, ny)
        return c * o["a"] + d * nx / l, s_ * o["b"] + d * ny / l

    def bande(s, deg, rangs):
        P, Q = [], []
        for d, z, c in rangs:
            X, Y = bord(deg, d)
            Z = (g(X, Y) - 0.0008) if z is None else S(o["x"] + X, o["y"] + Y) + z
            P.append(np.stack([s * (o["x"] + X), o["y"] + Y, Z], 1))
            Q.append(np.broadcast_to(c, (len(deg), 3)))
        return np.concatenate(P), grille(len(deg), len(rangs)), np.concatenate(Q)
    h = np.linspace(-42, 188, n)
    E = EPAIS(h)
    k = np.minimum(1, E / 0.003)
    fin = np.minimum(1, E / 0.0012)
    b = np.linspace(-188, 10, n)   # (passe sous les deux bouts de la bande du haut)
    for s in (-1, 1):
        M.append(bande(s, h, [(-0.0012 * fin, None, noir * 0.7), (-0.0007 * fin, 0.0003 * fin, noir), (0.10 * E, 0.0004 * fin + 0.0011 * k, noir), (0.45 * E, 0.0004 * fin + 0.0015 * k, noir * 1.25), (0.80 * E, 0.0003 * fin + 0.0010 * k, noir * 1.6), (E, 0.0001, noir * 2.2)]))
        M.append(bande(s, h, [(0.92 * E, 0.0002, peau * 0.75), (E + 0.0005 * k, 0.0006 * k + 0.0001, peau * 1.03), (E + 0.0011 * k + 0.0002, -0.0002, peau * 0.92)]))
        M.append(bande(s, b, [(-0.0010, None, peau * 0.50), (-0.0002, 0.0001, peau * 0.74), (0.0006, 0.0003, peau * 0.98), (0.0018, -0.0002, peau)]))
        # pointes courtes au coin de la tempe : elles sortent du bord de la bande
        for deg, sens, l, ep in ((28, 32, 0.0034, 0.0016), (8, 12, 0.0044, 0.0019), (-10, -12, 0.0020, 0.0012)):
            x0, y0 = (float(q) for q in bord(np.float64(deg), float(EPAIS(np.float64(deg))) - 0.0016))
            t = np.linspace(0, 1, 9)
            a = np.radians(sens + 16 * t)
            X, Y = x0 + (l + 0.0016) * t * np.cos(a), y0 + (l + 0.0016) * t * np.sin(a)
            q = ep * (1 - t) ** 0.85 + 0.00008
            Z = S(o["x"] + X, o["y"] + Y) + 0.0013 - 0.0005 * t
            M.append((np.concatenate([np.stack([s * (o["x"] + X - i * q * np.sin(a)), o["y"] + Y + i * q * np.cos(a), Z + j * q], 1) for i, j in ((-1, -0.5), (0, 0.5), (1, -0.5))]), grille(9, 3), noir * 1.2))
    return pose("Cils", M)


def sourcils(S, n=150, m=25):
    """Fuseaux bombés de visageMobile.js, gravés de poils couchés vers la tempe ; bout intérieur franc, comme la planche."""
    u = np.linspace(0, 1, n)
    x = 0.0365 + 0.072 * u
    y = 1.229 + 0.0125 * np.sin(np.pi * u ** 0.82) - 0.002 * u
    tx, ty = np.gradient(x), np.gradient(y)
    l = np.hypot(tx, ty)
    nx, ny = -ty / l, tx / l
    ep = 0.0062 * (1 - u) ** 0.56 * np.minimum(1, 0.86 + u * 4) + 0.0002
    v = np.linspace(-1, 1, m)
    U, Vv = np.meshgrid(u, v)
    poil = np.sin(2 * np.pi * (Vv * 2.6 - U * 5.0) + 1.6 * np.sin(U * 17 + 3 * Vv)) * 0.6 + 0.4 * np.sin(2 * np.pi * (Vv * 5.2 - U * 9.0) + 2.0 * np.sin(U * 29))
    h = Vv * ep[None] * (1 + 0.02 * poil * np.abs(Vv))
    X = x[None] + nx[None] * h + Vv * 0.0056 * (1 - U) ** 3
    Y = y[None] + ny[None] * h
    Z = S(X, Y) + 0.0002 + 0.0023 * (1 - Vv ** 2) * np.minimum(1, ep[None] / 0.004) + 0.00016 * poil * (1 - Vv ** 2)
    c = A.hexa(POIL)[None] * (1.12 + 0.20 * poil.ravel() + 0.10 * Vv.ravel())[:, None]
    return pose("Sourcils", [(np.stack([s * X.ravel(), Y.ravel(), Z.ravel()], 1), grille(n, m), c) for s in (-1, 1)])


def levres(S, n=61):
    """Trait entre les lèvres, bouche fermée (tracerBouche au repos) ; la chair des lèvres est dans la peau."""
    u = np.sin(np.linspace(-1, 1, n) * np.pi / 2)
    x = u * T.BOUCHE["demi"]
    y = T.trace_bouche(x)
    e = 0.00095 * (0.30 + 0.70 * np.sqrt(np.maximum(0, 1 - u * u)))
    z = S(x, y)
    trait = A.hexa("#6b2a20")
    P = np.concatenate([np.stack([x, y + a * e, z + d], 1) for a, d in ((-1.3, -0.0002), (-0.6, 0.0008), (0.3, 0.0009), (1.2, -0.0002))])
    return pose("Levres", [(P, grille(n, 4), np.repeat([trait * 1.5, trait * 0.9, trait * 0.8, trait * 1.4], n, 0))])


def perce(m):
    """Fentes des yeux dans la matière de la peau (dans le jeu : define FENTES) ; lit la pose de repos."""
    nt = m.node_tree
    if nt.nodes.get("Fentes"):
        return m
    s = next(k for k in nt.nodes if k.type == "OUTPUT_MATERIAL")
    b = next(k for k in nt.nodes if k.type == "BSDF_PRINCIPLED")

    def math(op, a, c=None):
        k = nt.nodes.new("ShaderNodeMath")
        k.operation = op
        for i, q in enumerate((a, c)):
            if q is None:
                continue
            if isinstance(q, (int, float)):
                k.inputs[i].default_value = q
            else:
                nt.links.new(q, k.inputs[i])
        return k.outputs[0]
    at = nt.nodes.new("ShaderNodeAttribute")
    at.attribute_name = "repos"
    se = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(at.outputs["Vector"], se.inputs[0])
    o = T.OEIL
    dx = math("DIVIDE", math("SUBTRACT", math("ABSOLUTE", se.outputs[0]), o["x"]), o["a"])
    dy = math("DIVIDE", math("SUBTRACT", se.outputs[2], o["y"]), o["b"])
    d = math("ADD", math("MULTIPLY", dx, dx), math("MULTIPLY", dy, dy))
    k = math("MULTIPLY", math("LESS_THAN", d, 1.0), math("LESS_THAN", se.outputs[1], -0.06))
    mix = nt.nodes.new("ShaderNodeMixShader")
    mix.name = "Fentes"
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    nt.links.new(k, mix.inputs[0])
    nt.links.new(b.outputs[0], mix.inputs[1])
    nt.links.new(tr.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], s.inputs["Surface"])
    return m


def matieres():
    import rendu as R

    def regle(m, **k):
        b = next(q for q in m.node_tree.nodes if q.type == "BSDF_PRINCIPLED")
        for a, v in k.items():
            b.inputs[a.replace("_", " ")].default_value = v
        return m
    # l'œil ne renvoie presque rien : ses reflets sont peints (une lampe y posait un voile gris)
    for n, m in (("Yeux", regle(R.matiere("Oeil", 0.30), Specular_IOR_Level=0.06)), ("Cils", regle(R.matiere("Cils", 0.55), Specular_IOR_Level=0.25)),
                 ("Sourcils", regle(R.matiere("Poil", 0.60), Specular_IOR_Level=0.25)), ("Levres", regle(R.matiere("Levres", 0.5), Specular_IOR_Level=0.2))):
        if bpy.data.objects.get(n):
            R.donne(bpy.data.objects[n], m)
    m = (bpy.data.materials.get("PeauTete") or bpy.data.materials["PeauFine"].copy())
    m.name = "PeauTete"
    R.donne(bpy.data.objects["Tete"], perce(m))


def traits():
    S = Surface()
    yeux(S), cils(S), sourcils(S), levres(S)


def construit():
    peau()
    traits()
    matieres()
