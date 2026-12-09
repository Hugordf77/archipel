"""Tête du vieux villageois : crâne chauve, visage, oreilles décollées, cou ; globes des yeux et paupières mobiles."""
import numpy as np

import vv_cotes as K
import atelier as A

# hauteur, demi-largeur (face), devant, derrière (profil)
PROFILS = np.array([
    [0.9700, 0.000, 0.0600, 0.0600],
    [0.9770, 0.0500, 0.1080, 0.0220],
    [0.9900, 0.0800, 0.1390, -0.0030],
    [1.0080, 0.1010, 0.1610, -0.0300],
    [1.0300, 0.1170, 0.1770, -0.0570],
    [1.0600, 0.1290, 0.1870, -0.0860],
    [1.1000, 0.1360, 0.1910, -0.1080],
    [1.1400, 0.1385, 0.1930, -0.1220],
    [1.1850, 0.1375, 0.1960, -0.1270],
    [1.2300, 0.1340, 0.1985, -0.1230],
    [1.2620, 0.1295, 0.1950, -0.1120],
    [1.2840, 0.1230, 0.1840, -0.0990],
    [1.3060, 0.1110, 0.1640, -0.0790],
    [1.3290, 0.0880, 0.1330, -0.0430],
    [1.3420, 0.0645, 0.1060, -0.0150],
    [1.3490, 0.0410, 0.0820, 0.0060],
    [1.3530, 0.0000, 0.0440, 0.0440],
])
NEZ = np.array([0.0, 1.1170, 0.2270])
JOUE = np.array([0.0930, 1.1180])
BOUCHE = 1.0670  # ligne entre les lèvres


def contour():
    y, w, f, b = PROFILS.T
    return A.pchip(y, w ** 2), A.pchip(y, (f + b) / 2), A.pchip(y, ((f - b) / 2) ** 2)


def carrure(y, z):
    """Exposant du contour : visage plus carré devant, ovale derrière."""
    return 2.0 + 0.75 * A.lisse(0.04, 0.13, z) * A.lisse(1.00, 1.08, y) * A.lisse(1.31, 1.25, y)


def crane(g, marge=0.0):
    W2, C, D2 = contour()
    w = np.sqrt(np.maximum(W2(g.Y), 1e-6)) + marge
    d = np.sqrt(np.maximum(D2(g.Y), 1e-6)) + marge
    n = carrure(g.Y, g.Z)
    u, v = np.abs(g.X) / w, np.abs(g.Z - C(g.Y)) / d
    rho = (np.maximum(u, 1e-5) ** n + np.maximum(v, 1e-5) ** n) ** (1 / n)
    f = (rho - 1) * 0.1
    dehors = np.maximum(PROFILS[0, 0] - g.Y, g.Y - PROFILS[-1, 0] - marge)
    f = np.where(dehors > 0, np.maximum(f, dehors), f)
    f = g.normalise(np.clip(f, -0.08, 0.08).astype(A.F32))
    # sommet : calotte en paraboloïde (les profils s'y referment sur un point)
    gx, gz = 2.64 * g.X, 3.05 * (g.Z - 0.0445)
    c = (g.Y - PROFILS[-1, 0] - marge + gx * g.X + gz * (g.Z - 0.0445)) / np.sqrt(1 + 4 * (gx * gx + gz * gz))
    k = A.lisse(1.338, 1.350, g.Y)
    return (f * (1 - k) + c * k).astype(A.F32)


def segment(x, y, pts):
    """Distance (2D) à une ligne brisée, et place le long d'elle (0 à 1)."""
    pts = np.asarray(pts, float)
    L = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
    d, s = None, None
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        ab = b - a
        t = np.clip(((x - a[0]) * ab[0] + (y - a[1]) * ab[1]) / (ab @ ab), 0, 1)
        q = np.hypot(x - a[0] - t * ab[0], y - a[1] - t * ab[1])
        l = (L[i] + t * (L[i + 1] - L[i])) / L[-1]
        if d is None:
            d, s = q, l
        else:
            s = np.where(q < d, l, s)
            d = np.minimum(d, q)
    return d, s


def ride(x, y, pts, prof, large):
    """Ride : sillon doux qui s'éteint aux deux bouts, bordé de deux bourrelets légers."""
    d, s = segment(x, y, pts)
    k = np.sin(np.pi * np.clip(s, 0.0, 1.0)) ** 0.7
    return k * prof * (-A.cloche(d, large) + 0.55 * A.cloche(d - 2.1 * large, 1.1 * large))


# rides du front (trois, en vague, creusées au milieu), pattes-d'oie et poches (côté x > 0, symétriques)
FRONT = [
    [(-0.062, 1.2915), (-0.040, 1.2970), (-0.018, 1.2935), (0.0, 1.2900), (0.018, 1.2935), (0.040, 1.2970), (0.062, 1.2915)],
    [(-0.056, 1.2815), (-0.034, 1.2870), (-0.016, 1.2830), (0.0, 1.2795), (0.016, 1.2830), (0.034, 1.2870), (0.056, 1.2815)],
    [(-0.040, 1.2735), (-0.024, 1.2755), (-0.010, 1.2715), (0.0, 1.2690), (0.010, 1.2715), (0.024, 1.2755), (0.040, 1.2735)],
]
OIE = [
    [(0.1065, 1.1905), (0.1160, 1.1945), (0.1270, 1.2010)],
    [(0.1070, 1.1835), (0.1180, 1.1835), (0.1300, 1.1860)],
    [(0.1055, 1.1765), (0.1160, 1.1725), (0.1260, 1.1715)],
]
POCHE = [(0.0420, 1.1690), (0.0540, 1.1580), (0.0700, 1.1545), (0.0870, 1.1590), (0.0990, 1.1680)]
PLI_HAUT = [(0.0390, 1.1960), (0.0520, 1.2125), (0.0700, 1.2175), (0.0890, 1.2120), (0.1030, 1.1980)]
SILLON = [(0.0500, 1.1200), (0.0640, 1.1060), (0.0790, 1.0900), (0.0880, 1.0720)]


def traits(g, f):
    x, y, z = g.X, g.Y, g.Z
    ax = np.abs(x)
    O = K.OEIL
    devant = A.lisse(0.05, 0.11, z)
    h = np.zeros(1, A.F32)
    # joues pleines, pommettes ; creux entre la joue et la moustache
    h = h + 0.0150 * A.cloche(ax - JOUE[0], 0.038) * A.cloche(y - JOUE[1], 0.031)
    # orbites, creusées vers la racine du nez et sous l'arcade ; arcade en surplomb
    h = h - 0.0130 * A.cloche(ax - O["x"], 0.036) * A.cloche(y - O["y"] - 0.004, 0.027)
    h = h - 0.0060 * A.cloche(ax - 0.037, 0.014) * A.cloche(y - 1.198, 0.022)
    h = h + 0.0055 * A.cloche(ax - 0.070, 0.044) * A.cloche(y - 1.236, 0.014)
    h = h + 0.0035 * A.cloche(x, 0.024) * A.cloche(y - 1.238, 0.020)
    # tempes
    h = h - 0.0020 * A.cloche(ax - 0.132, 0.020) * A.cloche(y - 1.232, 0.030)
    # bouche : museau, lèvre du bas pleine, pli du menton, coins
    h = h + 0.0050 * A.cloche(x, 0.040) * A.cloche(y - 1.062, 0.022)
    h = h + 0.0185 * A.cloche(x, 0.0230) * A.cloche(y - BOUCHE + 0.0085 + 3.0 * x * x, 0.0072)
    h = h + 0.0050 * A.cloche(x, 0.0240) * A.cloche(y - BOUCHE - 0.0075, 0.0060)
    ym = BOUCHE + 5.0 * x * x
    h = h - 0.0040 * (1 - A.lisse(0.024, 0.037, ax)) * A.cloche(y - ym, 0.0020)
    h = h - 0.0030 * A.cloche(x, 0.026) * A.cloche(y - 1.0370, 0.0050)
    for r in FRONT:
        h = h + ride(x, y, r, 0.0008, 0.0024)
    for r in OIE:
        h = h + ride(ax, y, r, 0.0008, 0.0018)
    h = h + ride(ax, y, SILLON, 0.0022, 0.0060)
    return (f - h * devant).astype(A.F32)


def yeux(g, f):
    """Paupières : une coque autour du globe, ouverte sur l'œil ; pli de la paupière du haut, poche dessous."""
    O = K.OEIL
    ax = np.abs(g.X)
    r = np.sqrt((ax - O["x"]) ** 2 + (g.Y - O["y"]) ** 2 + (g.Z - O["z"]) ** 2)
    haut = A.lisse(-0.004, 0.012, g.Y - O["y"])
    f = A.union(f, (r - O["r"] - 0.0036 - 0.0032 * haut).astype(A.F32), 0.0075)
    dev = A.lisse(0.10, 0.13, g.Z)
    f = f - dev * ride(ax, g.Y, PLI_HAUT, 0.0024, 0.0018) - dev * ride(ax, g.Y, POCHE, 0.0021, 0.0030)
    d = ouverture(ax, g.Y)
    return A.creuse(f, np.maximum(d, O["z"] - g.Z).astype(A.F32), 0.0032)


def ouverture(ax, y):
    """Distance au bord de l'œil ouvert : rond, un peu étiré vers l'extérieur ; la paupière du haut tombe un peu."""
    O = K.OEIL
    dx, dy = (ax - O["x"]) / O["a"], (y - O["y"] - 0.0012 * (ax - O["x"]) / O["a"])
    b = np.where(dy > 0, O["b"] * 0.92, O["b"] * 0.95)
    e = (np.abs(dx) ** 2.1 + np.abs(dy / b) ** 2.1 + 1e-9) ** (1 / 2.1)
    return (e - 1) * O["b"] * 1.1


def nez(g, f):
    # arête courte, grosse boule ronde, ailes, narines
    f = A.union(f, g.capsule((0, 1.215, 0.1740), (0, 1.145, 0.2000), 0.0215, 0.0270), 0.034)
    f = A.union(f, g.ellipsoide(NEZ, (0.0400, 0.0355, 0.0380)), 0.022)
    for s in (-1, 1):
        f = A.union(f, g.ellipsoide((s * 0.0385, 1.1080, 0.2040), (0.0205, 0.0195, 0.0240)), 0.0130)
    for s in (-1, 1):
        f = A.creuse(f, g.ellipsoide((s * 0.0250, 1.0840, 0.2150), (0.0110, 0.0100, 0.0140)), 0.0060)
    return f


def oreille(g, s):
    """Pavillon décollé, ouvert vers l'avant et le dehors : ourlet roulé, gouttière, anthélix, conque, tragus, lobe."""
    ang = np.radians(45)  # normale du pavillon : entre le dehors (0) et l'avant (90)
    v = np.array([0.16, 0.975, -0.10])
    v /= np.linalg.norm(v)
    n = np.array([np.cos(ang), 0.0, np.sin(ang)])
    n -= (n @ v) * v
    n /= np.linalg.norm(n)
    u = np.cross(v, n)
    u *= np.sign(u @ np.array([np.sin(ang), 0.0, -np.cos(ang)]))
    c = np.array([0.1660, 1.1500, -0.0170])
    x, y, z = g.X * s - c[0], g.Y - c[1], g.Z - c[2]
    U, V, N = (a[0] * x + a[1] * y + a[2] * z for a in (u, v, n))
    H = 0.0680
    # contour en œuf : large et rond en haut, étroit au lobe
    demi = 0.0490 + 0.0085 * np.clip(V / H, -1, 1) - 0.0060 * A.lisse(-0.2, -1.0, V / H)
    r = np.sqrt((U / demi) ** 2 + (V / H) ** 2 + 1e-9)
    base = 0.0120 * np.minimum(r, 1.2) ** 2 - 0.0060
    ep = 0.0130 * np.sqrt(np.maximum(1.0 - np.clip(r, 0, 1) ** 5, 0)) + 0.0002
    f = np.maximum(np.abs(N - base) - ep, (r - 1) * 0.045)
    f = g.normalise(np.clip(f, -0.03, 0.03).astype(A.F32))
    face = A.lisse(0.0, 0.005, N - base)
    lobe = A.lisse(-0.030, -0.050, V)
    ri = np.sqrt((U / demi) ** 2 + ((V - 0.005) / (H * 0.95)) ** 2 + 1e-9)
    f = f + 0.0125 * (1 - A.lisse(0.56, 0.86, ri)) * (1 - lobe) * face
    ra = np.sqrt(((U + 0.004) / 0.0280) ** 2 + ((V + 0.002) / 0.0400) ** 2 + 1e-9)
    f = f - 0.0072 * A.cloche(ra - 1.00, 0.22) * A.lisse(-0.016, 0.008, U + 0.25 * V) * face
    f = A.creuse(f, ell(U + 0.0100, V + 0.0070, N - 0.0080, 0.0180, 0.0280, 0.0230), 0.010)
    f = A.union(f, ell(U + 0.0300, V + 0.0130, N - 0.0040, 0.0095, 0.0140, 0.0080), 0.014)
    return A.union(f, ell(U + 0.0070, V + 0.0510, N - 0.0010, 0.0190, 0.0150, 0.0105), 0.012)


def ell(x, y, z, a, b, c):
    k0 = np.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2)
    k1 = np.sqrt((x / a ** 2) ** 2 + (y / b ** 2) ** 2 + (z / c ** 2) ** 2)
    return (k0 * (k0 - 1) / np.maximum(k1, 1e-6)).astype(A.F32)


def champ(g):
    f = traits(g, crane(g))
    q, t = g.sous((-0.085, 1.055, 0.12), (0.085, 1.24, 0.28))
    f[t] = nez(q, f[t])
    q, t = g.sous((-0.125, 1.135, 0.08), (0.125, 1.245, 0.24))
    f[t] = yeux(q, f[t])
    for s in (-1, 1):
        q, t = g.sous((min(s * 0.115, s * 0.235), 1.070, -0.085), (max(s * 0.115, s * 0.235), 1.240, 0.065))
        f[t] = A.union(f[t], oreille(q, s), 0.014)
    return A.union(f, g.capsule((0, 0.900, -0.010), (0, 1.060, -0.020), 0.0600, 0.0600), 0.030)


def couleurs(p):
    """Couleur par point (jeu, n × 3), sans ombre : peau, rose du nez, des joues, des oreilles, des paupières, lèvres."""
    x, y, z = p.T
    ax = np.abs(x)
    c = np.tile(A.hexa(K.PEAU), (len(p), 1))

    def mele(teinte, k):
        nonlocal c
        k = np.clip(k, 0, 1)[:, None]
        c = c * (1 - k) + A.hexa(teinte) * k
    dev = A.lisse(0.06, 0.11, z)
    mele("#dfae8f", 0.45 * A.lisse(1.21, 1.14, y))
    mele(K.ROSE, 1.05 * A.cloche(np.hypot((ax - 0.100) / 1.15, y - 1.122), 0.036) * dev)
    dn = np.sqrt((x / 1.25) ** 2 + (y - 1.115) ** 2 + (z - 0.226) ** 2)
    mele(K.ROSE, 0.92 * A.lisse(0.066, 0.034, dn))
    mele("#d27f6c", 0.30 * A.cloche(np.hypot(x, y - 1.108), 0.020) * A.lisse(0.235, 0.26, z))
    o = A.lisse(0.146, 0.164, ax)
    mele("#dc907a", 0.80 * o)
    mele("#c8695a", 0.75 * o * A.cloche(np.hypot(ax - 0.170, y - 1.150), 0.036) * A.lisse(-0.035, -0.005, z))
    O = K.OEIL
    d = ouverture(ax, y)
    mele("#cf8a74", 0.60 * A.cloche(d - 0.001, 0.0050) * dev)
    mele("#d79a80", 0.35 * A.cloche(np.hypot(ax - 0.040, y - 1.200), 0.018) * dev)
    lev = A.cloche(x, 0.026) * np.maximum(A.cloche(y - BOUCHE + 0.0090 + 3 * x * x, 0.0078), 0.8 * A.cloche(y - BOUCHE - 0.006, 0.006))
    mele("#d27a69", 0.85 * np.clip(lev * 1.25, 0, 1) * dev)
    mele("#a9584a", 0.60 * A.cloche(y - BOUCHE - 5 * x * x, 0.0022) * A.lisse(0.036, 0.026, ax) * dev)
    for s in (-1, 1):
        mele("#8a473c", 0.8 * A.lisse(0.015, 0.009, np.sqrt((x - s * 0.0245) ** 2 + (y - 1.087) ** 2 + (z - 0.216) ** 2)))
    return c


def construit(pas=0.0014):
    g = A.Grille((-0.235, 0.895, -0.150), (0.235, 1.365, 0.280), pas)
    o = g.maille(champ(g), "VTete", lissage=2 if pas < 0.0025 else 1)
    A.peint(o, couleurs(A.vers_jeu(A.sommets(o.data))))
    return o


# ---- globes et paupières mobiles ---------------------------------------------------------------------------------
# anneaux du globe : angle depuis l'axe du regard (rad), couleur dedans → dehors ; l'iris est bordé d'un cerne
R_IRIS, R_PUPILLE = 0.0205, 0.0120


def globe(s, seg=28):
    """Œil (s : côté) : pupille, iris à dégradé, cerne, blanc ; points, faces, couleurs (n × 3). Le bord de chaque teinte
    est une arête du maillage : il reste net de près."""
    O = K.OEIL
    R = O["r"]
    ai, ap = np.arcsin(R_IRIS / R), np.arcsin(R_PUPILLE / R)
    noir, cerne, blanc = "#3d322f", "#4f3a24", "#ece5dc"
    bandes = [([0.0, ap * 0.6, ap], [noir] * 3), ([ap, ap + 0.35 * (ai - ap), ap + 0.78 * (ai - ap)], ["#75522a", "#a9833f", "#94703a"]),
              ([ap + 0.78 * (ai - ap), ai], [cerne, cerne]), ([ai, ai + 0.10, ai + 0.35, 1.25], ["#e2d8cd", blanc, blanc, "#dcc9bb"])]
    P, F, C, k = [], [], [], 0
    th = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    for angs, teintes in bandes:
        for a, t in zip(angs, teintes):
            # cornée : l'iris est un peu bombé devant le blanc
            r = R + 0.0011 * A.lisse(ai * 1.15, ai * 0.6, a)
            P.append(np.stack([r * np.sin(a) * np.cos(th), r * np.sin(a) * np.sin(th), np.full(seg, r * np.cos(a))], 1))
            c = np.tile(A.hexa(t), (seg, 1))
            if teintes[0] not in (noir, cerne) and a <= ai:
                # iris : plus clair en bas (la lumière le traverse), plus sombre sous la paupière
                c = c * (0.85 + 0.45 * np.clip(-np.sin(th), -0.8, 1))[:, None]
            C.append(c)
        u = np.arange(seg)
        for i in range(len(angs) - 1):
            a_, b_ = k + i * seg + u, k + i * seg + (u + 1) % seg
            F.append(np.stack([a_, a_ + seg, b_ + seg, b_], 1))
        k += seg * len(angs)
    # reflets : deux pastilles posées sur la cornée, du même côté pour les deux yeux
    for (dx, dy), rr in (((0.0072, 0.0088), 0.0042), ((-0.0070, -0.0075), 0.0019)):
        m = 10
        t2 = np.linspace(0, 2 * np.pi, m, endpoint=False)
        q = np.concatenate([[[dx, dy]], np.stack([dx + rr * np.cos(t2), dy + rr * np.sin(t2)], 1)])
        z = np.sqrt((R + 0.0016) ** 2 - (q ** 2).sum(1))
        P.append(np.column_stack([q, z]))
        C.append(np.tile(A.hexa("#fbf6ee"), (m + 1, 1)))
        u = np.arange(m)
        F.append(np.stack([np.full(m, k), k + 1 + u, k + 1 + (u + 1) % m, np.full(m, k)], 1))
        k += m + 1
    # regard de la planche : droit devant, à peine vers l'intérieur
    P = np.concatenate(P) @ K.rot("y", -s * 0.03).T + [s * O["x"], O["y"], O["z"]]
    return P, np.concatenate(F), np.concatenate(C)


PAUPIERE_OUVERTE, PAUPIERE_FERMEE = 0.72, -0.62  # élévation du bord de la paupière mobile (rad)


def paupiere(s, nu=14, nv=8):
    """Paupière du haut qui se ferme (os PAUPIERE, rotation autour de l'axe des deux yeux) ; ouverte, elle est cachée
    dans l'épaisseur de la paupière sculptée."""
    O = K.OEIL
    R = O["r"] + 0.0021
    U, V = np.meshgrid(np.linspace(-1.25, 1.25, nu), np.linspace(0, 1, nv))
    bord = PAUPIERE_OUVERTE
    e = bord + V * 1.50
    x, zz = np.sin(U), np.cos(U)
    P = np.stack([R * x, R * zz * np.sin(e), R * zz * np.cos(e)], -1).reshape(-1, 3) + [s * O["x"], O["y"], O["z"]]
    import corps as C
    F = C.grille_faces(nu, nv)
    c = np.tile(A.hexa("#dda58b"), (len(P), 1))
    c[:nu] = A.hexa("#9a5f4e")
    return P, F, c
