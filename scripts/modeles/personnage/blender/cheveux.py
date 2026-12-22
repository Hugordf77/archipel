"""Cheveux du personnage (PER-026), mèches pleines d'après la planche du 06/12/2026 : des feuilles pointues qui se
recouvrent comme des écailles, gravées de stries de la racine à la pointe.

Relevé sur la planche (agrandie, grille en pixels) : x = (px − 209) de face, (1349 − px) de dos ; z = (972 − px) de
profil ; y = (945 − py) ; 1 px = 1,643 mm. Mètres affichés, repère du jeu (x à droite de l'image, y en haut, avant +z).
Une mèche = (nom, groupe, pied, pointe, demi-largeur, options). La même fonction trace la sculpture et la version
légère : les places (u en travers, t le long) sont communes, la cuisson en sera directe.
"""
import numpy as np

import atelier as A
import tete as T

# centre des directions : les mèches tournent autour de lui, du pied à la pointe
CENTRE = np.array([0.0, 1.255, -0.005])

# options : ep épaisseur en part de la largeur ; b bombé de l'axe vers le dehors (m) ; s courbe de côté (m) ; v place
# du ventre (part de la longueur)
MECHES = [
    # grandes pointes du dessus
    ("T1", "epi", (0.004, 1.378, -0.004), (-0.061, 1.531, 0.064), 0.047, dict(ep=1.05, s=0.016, b=0.004, v=0.40)),
    ("T2", "epi", (0.036, 1.375, -0.030), (0.154, 1.514, -0.038), 0.042, dict(ep=0.95, s=0.010, b=-0.004, v=0.42)),
    ("T3", "epi", (0.018, 1.385, -0.025), (0.036, 1.484, -0.022), 0.032, dict(b=0.004)),
    ("T4", "epi", (-0.020, 1.378, 0.000), (-0.088, 1.467, 0.045), 0.028, dict()),
    ("T5", "epi", (-0.034, 1.372, 0.020), (-0.172, 1.465, 0.110), 0.041, dict(s=-0.004, b=-0.004, v=0.42)),
    ("T6", "epi", (0.030, 1.378, -0.045), (0.135, 1.437, -0.135), 0.034, dict(b=-0.002, v=0.42)),
    # couronne : elles partent du sommet, couchées vers le dehors
    ("U1", "dessus", (0.014, 1.380, 0.020), (0.026, 1.421, 0.148), 0.046, dict(ep=0.76, b=0.004)),
    ("U2", "dessus", (-0.020, 1.380, 0.040), (-0.123, 1.365, 0.212), 0.038, dict(b=0.010)),
    ("U3", "dessus", (0.030, 1.385, 0.025), (0.166, 1.327, 0.050), 0.042, dict(b=0.010)),
    ("R1", "dessus", (0.040, 1.375, -0.030), (0.237, 1.416, -0.072), 0.041, dict(b=-0.004, v=0.48)),
    ("L1b", "dessus", (-0.040, 1.375, -0.030), (-0.213, 1.404, -0.045), 0.034, dict(b=-0.004, v=0.44)),
    ("L1", "dessus", (-0.060, 1.350, 0.005), (-0.264, 1.326, 0.035), 0.043, dict(b=0.004, v=0.42)),
    ("L1c", "dessus", (-0.060, 1.358, 0.050), (-0.177, 1.346, 0.196), 0.036, dict(b=0.008)),
    ("R2", "dessus", (0.075, 1.350, -0.030), (0.262, 1.304, -0.075), 0.044, dict(b=0.008, v=0.42)),
    ("B1", "dessus", (0.030, 1.378, -0.050), (0.172, 1.390, -0.142), 0.040, dict(b=0.006, v=0.42)),
    ("B2", "dessus", (-0.030, 1.378, -0.050), (-0.174, 1.334, -0.125), 0.044, dict(b=0.012)),
    ("B0", "dessus", (0.010, 1.382, -0.050), (0.022, 1.380, -0.196), 0.043, dict(ep=0.92, b=0.004)),
    # côtés
    ("L2", "cotes", (-0.080, 1.345, -0.035), (-0.246, 1.295, -0.060), 0.038, dict(b=0.010)),
    ("L3", "cotes", (-0.090, 1.335, 0.035), (-0.249, 1.245, 0.062), 0.040, dict(b=0.008)),
    ("L4", "cotes", (-0.110, 1.315, -0.010), (-0.233, 1.222, 0.005), 0.036, dict(b=0.008)),
    ("L5", "cotes", (-0.125, 1.295, 0.015), (-0.223, 1.192, 0.005), 0.032, dict(b=0.008)),
    ("L6", "cotes", (-0.130, 1.275, -0.050), (-0.200, 1.170, -0.070), 0.034, dict(b=0.010)),
    ("L10", "cotes", (-0.100, 1.335, 0.030), (-0.174, 1.230, 0.022), 0.032, dict(b=0.004)),
    ("L8", "cotes", (-0.132, 1.285, 0.040), (-0.149, 1.172, 0.038), 0.024, dict(ep=0.45, b=0.003, v=0.5)),
    ("R4", "cotes", (0.090, 1.342, 0.000), (0.202, 1.243, -0.050), 0.039, dict(b=0.012)),
    ("R6", "cotes", (0.095, 1.338, 0.040), (0.178, 1.241, 0.000), 0.035, dict(b=0.010)),
    ("R3", "cotes", (0.090, 1.335, -0.070), (0.241, 1.225, -0.142), 0.044, dict(b=0.012)),
    ("R7", "cotes", (0.130, 1.285, -0.055), (0.205, 1.175, -0.118), 0.038, dict(b=0.010)),
    ("R9", "cotes", (0.110, 1.322, -0.030), (0.186, 1.207, -0.072), 0.035, dict(ep=0.6, b=0.006)),
    ("R10", "cotes", (0.100, 1.335, 0.020), (0.172, 1.232, -0.018), 0.031, dict(ep=0.6, b=0.004)),
    ("R8", "cotes", (0.134, 1.282, 0.010), (0.149, 1.190, 0.016), 0.021, dict(ep=0.4, b=0.002, v=0.5)),
    ("B8", "cotes", (-0.090, 1.335, -0.070), (-0.200, 1.202, -0.138), 0.041, dict(b=0.012)),
    ("L9", "cotes", (-0.130, 1.278, -0.080), (-0.184, 1.163, -0.122), 0.034, dict(b=0.010)),
    # tour de l'oreille : au-dessus, derrière, puis une pointe qui revient sous le lobe
    *[(f"{n}{c}", "cotes", (k * p[0], *p[1:]), (k * q[0], *q[1:]), w, dict(ep=0.5, b=b))
      for c, k in (("d", 1), ("g", -1))
      for n, p, q, w, b in (
          ("O0", (0.136, 1.300, -0.006), (0.156, 1.217, -0.034), 0.029, 0.003),
          ("O1", (0.130, 1.305, -0.035), (0.174, 1.219, -0.066), 0.032, 0.006),
          ("O2", (0.138, 1.275, -0.062), (0.142, 1.148, -0.076), 0.031, 0.006),
          ("O3", (0.138, 1.215, -0.072), (0.123, 1.106, -0.040), 0.025, 0.006))],
    # dos, sous la rosace
    ("B6", "nuque", (0.045, 1.362, -0.080), (0.190, 1.275, -0.175), 0.043, dict(b=0.016)),
    ("B3", "nuque", (-0.003, 1.365, -0.085), (-0.008, 1.237, -0.230), 0.043, dict(ep=0.6, b=0.022)),
    ("B4", "nuque", (0.040, 1.360, -0.085), (0.086, 1.205, -0.210), 0.041, dict(ep=0.6, b=0.022)),
    ("B5", "nuque", (-0.043, 1.360, -0.085), (-0.112, 1.209, -0.200), 0.042, dict(ep=0.6, b=0.022)),
    # frange
    ("F1", "frange", (-0.052, 1.362, 0.085), (-0.059, 1.245, 0.172), 0.027, dict(ep=0.5, b=0.020)),
    ("F3", "frange", (0.044, 1.362, 0.085), (0.023, 1.249, 0.174), 0.031, dict(ep=0.5, b=0.020)),
    ("F2", "frange", (-0.010, 1.365, 0.085), (-0.018, 1.222, 0.172), 0.040, dict(ep=0.48, b=0.030)),
    ("F2b", "frange", (-0.006, 1.376, 0.080), (-0.020, 1.306, 0.206), 0.036, dict(ep=0.55, b=0.012)),
    ("L7", "frange", (-0.070, 1.358, 0.080), (-0.160, 1.214, 0.140), 0.041, dict(ep=0.55, b=0.030)),
    ("R5", "frange", (0.068, 1.358, 0.080), (0.147, 1.230, 0.080), 0.040, dict(ep=0.55, b=0.022)),
]
# épaisseur par défaut (part de la demi-largeur) et part de corde de l'axe, par groupe : les pointes sont pleines et
# presque droites, les mèches couchées plus plates et courbes
EP = dict(epi=0.86, dessus=0.84, cotes=0.78, nuque=0.72, frange=0.5)
CORDE = dict(epi=0.75, dessus=0.65, cotes=0.6, nuque=0.35, frange=0.35)

# nuque : rangs d'écailles couchées, de haut en bas (le rang du haut recouvre le suivant) : hauteur de la pointe,
# recul au milieu (profil de la planche), écart sur le côté, longueur, puis [azimut depuis l'arrière (°), demi-largeur]
RANGS = [
    (1.186, -0.222, 0.180, 0.125, [(17, 0.040), (-15, 0.042), (70, 0.037), (-72, 0.036)]),
    (1.160, -0.204, 0.165, 0.130, [(0, 0.047), (29, 0.038), (-27, 0.040), (52, 0.037), (-54, 0.035), (74, 0.030), (-74, 0.030)]),
    (1.134, -0.180, 0.149, 0.125, [(14, 0.037), (-12, 0.039), (41, 0.036), (-38, 0.035), (63, 0.033), (-65, 0.034), (80, 0.025), (-80, 0.025)]),
    (1.111, -0.152, 0.134, 0.115, [(-1, 0.038), (27, 0.034), (-28, 0.036), (52, 0.032), (-52, 0.031), (74, 0.028), (-74, 0.028)]),
    (1.092, -0.121, 0.116, 0.100, [(15, 0.032), (-13, 0.031), (41, 0.030), (-42, 0.031), (67, 0.026), (-66, 0.026)]),
    (1.078, -0.087, 0.092, 0.085, [(0, 0.030), (29, 0.026), (-27, 0.027), (56, 0.022), (-57, 0.022)]),
]


def _crane():
    y, w, f, b = T.PROFILS.T
    return A.pchip(y, w), A.pchip(y, (f + b) / 2), A.pchip(y, (f - b) / 2)


_W, _C, _D = _crane()


def peau(p, marge):
    """Pousse les points (n × 3) hors du crâne, à `marge` (n) au moins, à l'horizontale."""
    p = np.array(p, float)
    y = p[:, 1]
    yk = np.clip(y, 1.062, 1.372)
    w, c, d = (f(yk).astype(float) for f in (_W, _C, _D))
    w, d = w + marge, d + marge
    r = np.hypot(p[:, 0] / w, (p[:, 2] - c) / d)
    k = np.where((r < 1) & (y > 1.062) & (y < 1.355), 1 / np.maximum(r, 1e-3), 1)
    k = np.minimum(k, 3)
    p[:, 0] *= k
    p[:, 2] = c + (p[:, 2] - c) * k
    return p


# oreilles : les mèches passent devant ou derrière, jamais au travers (patte mise à part)
OREILLE = (np.array([0.163, 1.1690, -0.010]), np.array([0.037, 0.051, 0.043]))


def hors_oreilles(p, marge):
    p = np.array(p, float)
    c, r = OREILLE
    s = np.where(p[:, 0] < 0, -1.0, 1.0)
    q = np.stack([p[:, 0] * s, p[:, 1], p[:, 2]], 1) - c
    r = r + np.asarray(marge)[:, None]
    d = np.linalg.norm(q / r, axis=1)
    # poussée douce vers l'arrière et le haut : le côté où les cheveux passent
    q = q + np.array([0, 0.25, -1.0]) * (np.maximum(1 - d, 0) * r[:, 2])[:, None]
    d = np.maximum(np.linalg.norm(q / r, axis=1), 1e-3)
    q = q * np.maximum(1, 1 / d)[:, None] + c
    q[:, 0] *= s
    return q


def rang_nuque():
    out = []
    for i, (y, z0, demi, long, l) in enumerate(RANGS):
        for j, (az, w) in enumerate(l):
            a = np.radians(az)
            # léger désordre, toujours le même
            r = np.random.default_rng(40 + i * 11 + j)
            pointe = (np.sin(a) * demi, y + r.uniform(-0.007, 0.007), -0.062 + (z0 + 0.062) * np.cos(a))
            yb = y + long
            wb, cb, db = (float(f(np.float32(yb))) for f in (_W, _C, _D))
            # les pieds du bord restent derrière l'oreille
            a = a * (1.04 - 0.22 * A.lisse(50, 74, abs(az))) + r.uniform(-0.09, 0.09) * (abs(az) < 60)
            pied = (np.sin(a) * wb, yb, cb - np.cos(a) * db)
            out.append((f"N{i}{j}", "nuque", pied, pointe, w * r.uniform(0.94, 1.12), dict(ep=0.48, b=0.010 + r.uniform(0, 0.006))))
    return out


def toutes():
    return MECHES + rang_nuque()


def profil(t, v=0.36):
    """Demi-largeur le long de la mèche (0 au pied, 1 à la pointe), au plus 1 au ventre : feuille pointue."""
    t = np.asarray(t, float)
    a = np.sin(0.5 * np.pi * np.clip(t / v, 0, 1)) ** 0.8 * 0.58 + 0.42
    q = np.clip((t - v) / (1 - v), 0, 1)
    # plein après le ventre, puis deux bords presque droits jusqu'à la pointe
    b = (1 - q ** 1.75) ** 1.12
    return np.where(t < v, a, b)


def adoucit(d, n):
    """Moyenne glissante en cloche (n pas de chaque côté), bouts répétés."""
    g = np.exp(-(np.arange(-2 * n, 2 * n + 1) / n) ** 2)
    e = np.pad(d, ((2 * n, 2 * n), (0, 0)), mode="edge")
    return np.stack([np.convolve(e[:, i], g / g.sum(), "valid") for i in range(d.shape[1])], 1)


def axe(m, t):
    """Axe de la mèche m en t (n) : points, tangentes, côté, dehors, demi-épaisseur."""
    _, g, p0, p1, w, o = m
    kc = CORDE[g]
    p0, p1 = np.array(p0, float), np.array(p1, float)
    t = np.asarray(t, float)
    v, e = o.get("v", 0.36), o.get("ep", EP[g])
    a, b = p0 - CENTRE, p1 - CENTRE
    ra, rb = np.linalg.norm(a), np.linalg.norm(b)
    ua, ub = a / ra, b / rb
    om = np.arccos(np.clip(ua @ ub, -1, 1))
    cote = np.cross(ub, p1 - p0)
    n = np.linalg.norm(cote)
    cote = cote / n if n > 1e-9 else np.array([1.0, 0, 0])

    # tracé fin : la place voulue, puis l'écart qui la sort du crâne et des oreilles, adouci le long de la mèche
    f = np.linspace(0, 1, 161)
    if om < 1e-3:
        u = np.tile(ua, (len(f), 1))
    else:
        u = (np.sin((1 - f) * om)[:, None] * ua + np.sin(f * om)[:, None] * ub) / np.sin(om)
    # sur la sphère des directions, un peu ramené vers la corde : les pointes dressées restent droites
    p = (CENTRE + u * (ra + (rb - ra) * f)[:, None]) * (1 - kc) + (p0 + (p1 - p0) * f[:, None]) * kc
    bosse = np.sin(np.pi * f ** 0.8)[:, None]
    p = p + u * o.get("b", 0.006) * bosse + cote * o.get("s", 0.0) * bosse
    L = w * profil(f, v)
    # le pied s'enfonce dans la masse, le reste en sort de son épaisseur
    k = A.lisse(0.0, 0.34, f)
    for _ in range(3):
        q = peau(p, (0.35 * e * L + 0.0035) * k - 0.012 * (1 - k))
        if m[0] not in ("L8", "R8", "O0d", "O0g"):
            q = hors_oreilles(q, 0.55 * L)
        p = p + adoucit(q - p, 11)
    d = np.gradient(p, f, axis=0)
    P = np.stack([np.interp(t, f, p[:, i]) for i in range(3)], 1)
    Tn = np.stack([np.interp(t, f, d[:, i]) for i in range(3)], 1)
    Tn /= np.linalg.norm(Tn, axis=1)[:, None]
    n = P - CENTRE
    n /= np.linalg.norm(n, axis=1)[:, None]
    # dehors : celui du crâne, un peu moyenné le long de la mèche
    n = n * 0.6 + n[len(n) // 3] * 0.4
    if np.abs((Tn * n).sum(1)).mean() > 0.8:
        # mèche presque radiale : son plat regarde la vue de la planche la plus proche
        ref = np.array([0.0, 0.25, 1.0 if p1[2] > -0.03 else -1.0])
        n = np.tile(ref / np.linalg.norm(ref), (len(t), 1))
    n = n - (n * Tn).sum(1)[:, None] * Tn
    n /= np.linalg.norm(n, axis=1)[:, None]
    return P, Tn, np.cross(Tn, n), n, e * w * profil(t, v)


def brin(u, graine, f, t=None):
    """Bruit en travers de la mèche, qui change un peu le long d'elle ; −1 à 1."""
    r = np.random.default_rng(graine)
    s = 0
    for _ in range(4):
        k = f * r.uniform(0.65, 1.5)
        ph = r.uniform(0, 2 * np.pi)
        d = r.uniform(-1.2, 1.2)
        s = s + np.sin(2 * np.pi * k * u + ph + (0 if t is None else d * t * 2.2))
    return s / 2.6


def meche(i, m, nu, nt, grave=True):
    """Maillage d'une mèche : points, faces (quadrilatères), u, t, creux (0 à 1 : fond de strie)."""
    _, _, _, _, w, o = m
    t = np.linspace(0, 1, nt)
    P, Tn, X, N, ep = axe(m, t)
    L = w * profil(t, o.get("v", 0.36))
    th = np.arange(nu) / nu * 2 * np.pi
    c, s = np.cos(th), np.sin(th)
    # section : dos bombé en toit doux, dessous plus plat (surtout pour les mèches couchées), tranchants marqués
    dessous = 0.9 if o.get("ep", EP[m[1]]) > 0.7 else 0.55
    haut = np.where(s > 0, np.abs(s) ** 1.12, -dessous * np.abs(s) ** 0.95)
    tt = t[:, None]
    x = c[None, :] * L[:, None]
    z = haut[None, :] * ep[:, None]
    creux = np.zeros((nt, nu))
    if grave:
        bord = A.lisse(0.0, 0.10, tt) * A.lisse(1.0, 0.90, tt)
        g = 100 + i * 7
        # place en travers, sur la largeur : les stries se serrent d'elles-mêmes vers la pointe ; un peu tordue, pour
        # que les paquets de cheveux soient inégaux
        q = (0.25 + 0.25 * c)[None, :]
        q = q + 0.030 * brin(q, g + 9, 3, tt) + 0.004 * brin(q, g + 8, 9, tt * 2.5)
        gros = brin(q, g, 7, tt) + 0.5 * brin(q, g + 1, 13, tt)
        moyen = brin(q, g + 2, 25, tt * 1.6)
        fin = brin(q, g + 3, 46, tt * 2.2)
        # une strie naît et meurt le long de la mèche
        vie = np.clip(0.75 + 0.6 * np.sin(tt * 7 + 14 * q + g), 0, 1)
        # sillons étroits et nets, dos des brins ronds
        sg = np.clip(-gros * 1.15 - 0.30, 0, 1) ** 1.2 * (0.45 + 0.55 * vie)
        sm = np.clip(-moyen * 1.1 - 0.08, 0, 1) * vie
        sf = np.clip(-fin, 0, 1)
        creux = np.clip(0.80 * sg + 0.55 * sm + 0.30 * sf, 0, 1) * bord
        prof = w * (0.075 * sg + 0.034 * sm + 0.016 * sf - 0.022 * gros)
        amorti = bord * (0.35 + 0.65 * np.abs(s)[None, :])
        k = 1 - prof * amorti / np.maximum(np.hypot(x, z), 0.35 * w)
        x, z = x * k, z * k
    pts = P[:, None, :] + X[:, None, :] * x[..., None] + N[:, None, :] * z[..., None]
    a = np.arange(nt - 1)[:, None] * nu + np.arange(nu)[None, :]
    b = np.arange(nt - 1)[:, None] * nu + (np.arange(nu)[None, :] + 1) % nu
    F = np.stack([a, b, b + nu, a + nu], -1).reshape(-1, 4)
    return pts.reshape(-1, 3), F, np.tile(th / (2 * np.pi), nt), np.repeat(t, nu), creux.ravel()


# couleurs (sRVB) : creux, corps, dos des brins, pointe ; la teinte choisie au miroir les multipliera
TEINTES = dict(creux="#210c07", corps="#5c2a1a", clair="#8c4527", pointe="#a65631")


def couleur(i, u, t, creux):
    r = np.random.default_rng(900 + i)
    a, b, c, d = (A.hexa(TEINTES[k]) for k in ("creux", "corps", "clair", "pointe"))
    q = 0.25 + 0.25 * np.cos(u * 2 * np.pi)
    v = np.clip(0.5 + 0.5 * brin(q, 100 + i * 7 + 4, 22, t), 0, 1)[:, None]
    col = b * (1 - 0.55 * v) + c * 0.55 * v
    p = (A.lisse(0.45, 1.0, t) * 0.5)[:, None]
    col = col * (1 - p) + d * p
    racine = (0.35 + 0.65 * A.lisse(0.0, 0.42, t))[:, None]
    col = col * racine * r.uniform(0.9, 1.1)
    k = (np.clip(creux, 0, 1) * 0.8)[:, None]
    return col * (1 - k) + a * k


def calotte(pas=0.0024):
    """Sous-couche : le crâne épaissi, coupé à la racine des cheveux ; elle ne se voit qu'entre deux mèches."""
    g = A.Grille((-0.175, 1.075, -0.195), (0.175, 1.410, 0.185), pas)
    f = T.crane(g) - 0.0105
    ax = np.abs(g.X)
    # lisière : front haut, tempe, devant l'oreille, sous l'oreille, cou
    y = 1.322 - 0.036 * A.lisse(0.05, 0.135, ax) * A.lisse(0.16, 0.02, g.Z)
    y = y - 0.070 * A.lisse(0.060, 0.010, g.Z) * A.lisse(0.10, 0.13, ax)
    y = y - 0.159 * A.lisse(0.005, -0.055, g.Z) - 0.034 * A.lisse(-0.055, -0.085, g.Z)
    f = A.inter(f, (y - g.Y).astype(A.F32), 0.006)
    o = g.maille(f, "CheveuxCalotte", lissage=2)
    A.peint(o, "#3a1a13")
    return o


def construit(nu=96, nt=110, grave=True, nom="Cheveux"):
    P, F, C, M = [], [], [], []
    n = 0
    for i, m in enumerate(toutes()):
        p, f, u, t, c = meche(i, m, nu, nt, grave)
        P.append(p)
        F.append(f + n)
        C.append(couleur(i, u, t, c))
        M.append(np.stack([u, t, np.full(len(u), i)], 1))
        n += len(p)
    P, F, C, M = (np.concatenate(a) for a in (P, F, C, M))
    o = A.maillage(nom, P, F)
    A.peint(o, C)
    a = o.data.attributes.new("place", "FLOAT_VECTOR", "POINT")
    a.data.foreach_set("vector", M.astype(A.F32).ravel())
    return o
