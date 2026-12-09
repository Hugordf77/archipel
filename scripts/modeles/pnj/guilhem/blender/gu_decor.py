"""Décor de Guilhem : broderies (hirondelles et volutes de vent), surpiqûres et gaufrage du cuir, dans une seule image
(public/textures/pnj/guilhem-decor.png) lue par le shader du jeu et par les rendus de contrôle. Rien n'est en géométrie.
Canaux : R distance au bord du fil (0,5 : le bord ; 1 : dedans), les traits restent nets de près ; G relief (0,5 : à plat) ;
B nature du fil (1 : broderie bleu pâle ; moins de 0,6 : surpiqûre, la valeur dit combien elle s'éclaircit).
Chaque pièce a sa case ; gu_decor.place(pièce, points, uv) donne la place d'un sommet dans l'image (0 à 1, y vers le haut)."""
import os

import bpy
import numpy as np

import gu_cotes as K
import gu_outils as G
import atelier as A

FICHIER = os.path.join(K.RACINE, "public/textures/pnj/guilhem-decor.png")
L, H = 2048, 1024
CASES = {  # pièce : x, y, largeur, hauteur (pixels, y vers le haut)
    "GManteau": (4, 4, 1392, 1012), "GCol": (1412, 4, 430, 128), "GCape": (1412, 144, 340, 256), "GEpauliere": (1412, 412, 320, 180), "Lames": (1412, 604, 320, 72),
    "GBrassards": (1412, 688, 392, 180), "GReversBottes": (1412, 880, 392, 72), "GFourreau": (1860, 4, 64, 400), "GPantalon": (1932, 4, 108, 400),
    "GBottes": (1816, 416, 228, 256), "Sangle": (1412, 960, 40, 56),
}
Y0, Y1 = 0.4860, 1.3000  # hauteurs du manteau dans sa case
PAS = 0.0052  # un point de couture (m)
TOUR = 1.20  # la case du manteau déborde d'un dixième de tour de chaque côté de la couture du dos


def axe(y):
    import gu_corps as V
    f, b = (A.pchip(V.MANTEAU[:, 0], V.MANTEAU[:, k])(y) for k in (2, 3))
    return (f + b) / 2


def place(nom, p, uv=None):
    """Place dans l'image ; p : points de la pose de liaison, uv : coordonnées propres à la pièce (attribut « uv »)."""
    x, y, z = np.asarray(p, float).T
    c = nom
    if nom == "GManteau":
        u, v = np.arctan2(x, z - axe(y)) / (2 * np.pi * TOUR) + 0.5, (y - Y0) / (Y1 - Y0)
    elif nom == "GBrassards":  # 0 devant, 1 derrière, le dedans comme le dehors
        import gu_corps as V
        u, v = np.abs(np.arctan2(np.abs(x) - V.SX, z - V.SZ)) / np.pi, (y - 0.7860) / 0.1660
    elif nom == "GPantalon":  # distance à la couture du dehors
        import gu_corps as V
        a = np.arctan2(z - V.JAMBE_Z(y), np.abs(x) - V.JAMBE_X(y)) + 0.22
        u, v = a * 0.076 / 0.1200 + 0.5, (y - 0.3300) / 0.3200
    elif nom in SANGLES:
        c, (u, v) = "Sangle", uv.T
    elif nom == "GEpauliere":
        u, v = uv[:, 0] % 2, uv[:, 1]
        a, b = CASES["GEpauliere"], CASES["Lames"]
        l = uv[:, 0] > 1.5
        q = np.where(l[:, None], [b], [a])
        return np.stack([(q[:, 0] + np.clip(u, 0, 1) * q[:, 2]) / L, (q[:, 1] + np.clip(v, 0, 1) * q[:, 3]) / H], 1)
    else:
        u, v = uv.T
    X, Y, l, h = CASES[c]
    return np.stack([(X + np.clip(u, 0, 1) * l) / L, (Y + np.clip(v, 0, 1) * h) / H], 1)


SANGLES = ("GCeintures", "GSangle", "GLanieres", "GSanglesBottes")


# ---- traits (en mètres) ------------------------------------------------------------------------------------------------
class Toile:
    """Une case : coordonnées métriques X, Y de ses pixels ; fil (distance, < 0 dedans), relief (m), nature."""

    def __init__(self, X, Y):
        self.X, self.Y = np.asarray(X, float), np.asarray(Y, float)
        self.fil = np.full(self.X.shape, 1.0)
        self.relief = np.zeros(self.X.shape)
        self.brode = np.zeros(self.X.shape)

    def ajoute(self, d, brode):
        k = d < self.fil
        self.brode = np.where(k, brode, self.brode)
        self.fil = np.minimum(self.fil, d)

    def trait(self, pts, w0=0.00085, w1=None, brode=1.0, n=26):
        """Trait de broderie : courbe lisse, demi-largeur de w0 à w1, effilé au bout."""
        q = G.spline(np.asarray(pts, float), np.linspace(0, 1, n))
        lo, hi = q.min(0) - 0.006, q.max(0) + 0.006
        m = (self.X > lo[0]) & (self.X < hi[0]) & (self.Y > lo[1]) & (self.Y < hi[1])
        if not m.any():
            return
        d, s = G.segment(self.X[m], self.Y[m], q)
        w = w0 + ((w0 * 0.55 if w1 is None else w1) - w0) * s
        e = np.full(self.X.shape, 1.0)
        e[m] = d - w
        self.ajoute(e, brode)

    def point(self, d, s, demi=0.00055, long=0.0032, clair=0.12):
        """Surpiqûre : d distance à la ligne, s place le long d'elle."""
        q = np.abs((s / PAS) % 1 - 0.5) * PAS - long / 2
        self.ajoute(np.maximum(np.abs(d) - demi, q), clair)
        self.relief -= 0.0010 * np.exp(-(d / 0.0014) ** 2)

    def grave(self, pts, large=0.0011, prof=0.0008, ferme=False, n=40):
        q = G.spline(np.asarray(pts, float), np.linspace(0, 1, n)) if len(pts) > 2 else np.asarray(pts, float)
        d, s = G.segment(self.X, self.Y, q)
        self.relief -= prof * np.exp(-(d / large) ** 2)
        self.relief += 0.45 * prof * np.exp(-((d - 2.2 * large) / large) ** 2)

    def raies(self, phase, force, masque=1.0):
        """Gaufrage en fines raies : phase en tours, creux étroits ; force en mètres."""
        self.relief += force * masque * (np.abs(np.sin(np.pi * phase)) ** 0.6 - 0.7)

    def rend(self, px):
        """Canaux ; px : taille d'un pixel (m)."""
        return np.stack([np.clip(0.5 - self.fil / (8 * px), 0, 1), np.clip(0.5 + self.relief / 0.0030, 0, 1), self.brode], -1)


def hirondelle(t, c, ang, ech=1.0, miroir=1):
    """Hirondelle en vol : corps fuselé, ailes en faux, queue fourchue. c : centre, ang : cap (rad, 0 : vers le haut)."""
    ca, sa = np.cos(ang), np.sin(ang)

    def m(pts):
        q = np.asarray(pts, float) * 0.001 * ech * [miroir, 1]
        return q @ np.array([[ca, sa], [-sa, ca]]) + c
    w = 0.001 * ech
    t.trait(m([(0, -7), (0, -2), (0, 4), (0, 10)]), 1.3 * w, 2.0 * w)
    t.trait(m([(0, 9), (0, 14)]), 1.5 * w, 0.2 * w, n=6)
    for s in (-1, 1):
        t.trait(m([(s * 1, 5), (s * 7, 9), (s * 15, 5), (s * 22, -8)]), 2.6 * w, 0.3 * w)
        t.trait(m([(s * 0.4, -6), (s * 2.2, -12), (s * 6.5, -22)]), 1.4 * w, 0.3 * w)


def volutes_coin(ourlet, ouverture):
    """Volutes de vent d'un coin du bas : deux toiles dont X suit le bord (depuis le coin) et Y s'en éloigne."""
    f = 0.00082
    for t, L in ((ourlet, ([(38, 25), (62, 21), (92, 23), (120, 33), (146, 35), (160, 27), (155, 19), (147, 22)], [(62, 21), (86, 27), (106, 42), (128, 54), (146, 51), (147, 42), (139, 41)], [(94, 46), (106, 58), (122, 67)], [(146, 62), (158, 58), (168, 48)])),
                 (ouverture, ([(42, 25), (66, 20), (96, 23), (124, 36), (150, 40), (164, 31), (159, 21), (150, 24)], [(70, 20), (92, 28), (110, 44), (116, 60), (107, 66), (101, 60)], [(130, 50), (146, 58), (162, 55)]))):
        for i, q in enumerate(L):
            t.trait(np.asarray(q, float) * 0.00070, f * (1.25 if i == 0 else 1.0), f * (0.7 if i == 0 else 0.45), n=60)


def image():
    import gu_corps as V
    out = np.zeros((H, L, 3))
    out[..., 1] = 0.5

    def grille(nom):
        X, Y, l, h = CASES[nom]
        u, v = np.meshgrid((np.arange(l) + 0.5) / l, (np.arange(h) + 0.5) / h)
        return u, v

    def pose(nom, t, px):
        X, Y, l, h = CASES[nom]
        out[Y:Y + h, X:X + l] = t.rend(px)
    # ---- manteau : déplié autour du corps ; couture ouverte au milieu du dos
    u, v = grille("GManteau")
    y = Y0 + v * (Y1 - Y0)
    az = (u - 0.5) * 2 * np.pi * TOUR
    az = (az + np.pi) % (2 * np.pi) - np.pi
    x, z = np.empty_like(u), np.empty_like(u)
    a = np.linspace(-np.pi, np.pi, 1441)
    W, Fv, B = (A.pchip(V.MANTEAU[:, 0], V.MANTEAU[:, k]) for k in (1, 2, 3))
    for i in range(len(u)):
        yi = y[i, 0]
        w, f, b = float(W(yi)), float(Fv(yi)), float(B(yi))
        q = 2 / 2.25
        xs, zs = w * np.sign(np.sin(a)) * np.abs(np.sin(a)) ** q, (f - b) / 2 * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** q
        t_ = np.unwrap(np.arctan2(xs, zs))
        x[i], z[i] = np.interp(az[i], t_, xs), np.interp(az[i], t_, zs) + (f + b) / 2
    t = Toile(x, y)
    bas = V.dist_bords(x, y, z)
    # place le long du bord le plus proche : la hauteur pour les fentes, l'arc pour l'ourlet
    ourlet = np.abs((y - V.ourlet(x, z)) * 0.95 - bas) < 1e-6
    s = np.where(ourlet, az * 0.19, y * 1.06)
    pans = y < 0.858
    d = np.where(pans, bas - 0.0105, 1.0)
    t.point(d, s)
    # milieu du dos : une seule couture, en creux
    dos = (z < 0) & (y > V.FENTE["y"] + 0.012)
    t.relief -= np.where(dos, 0.0012 * np.exp(-(x / 0.0016) ** 2), 0)
    # coutures de côté
    t.relief -= 0.0008 * np.exp(-((np.abs(az) - 1.72) * 0.15 / 0.0010) ** 2)
    # pan croisé : surpiqûre le long du bord
    bord = np.interp(y, [0.82, 0.90, 1.00, 1.064], [-0.0300, -0.0500, -0.0520, -0.0440])
    t.point(np.where((z > 0.05) & (y > 0.90) & (y < 1.072), x - bord - 0.0090, 1.0), y)
    # broderies : coins du bas, dans le plan déplié
    for (cx, cy), sg in ((V.V_GAUCHE, 1), (V.V_DROIT, -1)):
        m = slice(int(len(u[0]) * 0.32), int(len(u[0]) * 0.68))
        zc = np.interp(cx, x[int((cy - Y0) / (Y1 - Y0) * len(u)), m], az[0, m])
        dev = z > -0.02
        a = (az - zc) * 0.188 * sg
        eo = Toile(np.where(dev, a, 1.0), (y - V.ourlet(x, z)) * 0.95)
        xd, xg = V.bord_v(y)
        ev = Toile(np.where(dev & (y < V.V_HAUT[1]), (y - cy) * 1.05, 1.0), np.where(sg > 0, x - xg, xd - x) * 0.94)
        volutes_coin(eo, ev)
        eh = Toile(np.where(dev, a, 1.0), y - cy)
        hirondelle(eh, np.array([0.0370, 0.0440]), np.pi - 0.55, 0.95)
        for e in (eo, ev, eh):
            t.ajoute(e.fil, 1.0)
    # haut de l'épaule gauche
    e = Toile(np.where(z > 0.0, x, -1.0), y)
    hirondelle(e, np.array([0.1230, 1.2300]), -0.75, 0.85)
    f = 0.0009
    e.trait([(0.094, 1.214), (0.103, 1.219), (0.112, 1.213), (0.122, 1.212), (0.134, 1.217), (0.140, 1.208)], f, f * 0.5)
    e.trait([(0.104, 1.208), (0.116, 1.200), (0.127, 1.203), (0.126, 1.192), (0.117, 1.192), (0.119, 1.198)], f, f * 0.5)
    t.ajoute(e.fil, 1.0)
    pose("GManteau", t, 0.00082)
    # ---- col (u : du coin droit au coin gauche ; v : du pied au bord)
    u, v = grille("GCol")
    X, Y = (u - 0.5) * 0.400, v * 0.092
    t = Toile(X, Y)
    b = np.minimum(np.minimum(0.200 - np.abs(X), 0.092 - Y), 1)
    t.point(b - 0.0095, np.where(0.092 - Y < 0.200 - np.abs(X), X, Y))
    hirondelle(t, np.array([0.1500, 0.0420]), 1.05, 0.92)
    f = 0.0010
    t.trait([(0.138, 0.050), (0.124, 0.062), (0.108, 0.060), (0.098, 0.046), (0.084, 0.042), (0.070, 0.054), (0.058, 0.066), (0.046, 0.062), (0.047, 0.052), (0.055, 0.053)], f * 1.2, f * 0.6, n=60)
    t.trait([(0.122, 0.060), (0.112, 0.048), (0.114, 0.037), (0.123, 0.037), (0.122, 0.044)], f, f * 0.5)
    t.trait([(0.096, 0.045), (0.086, 0.032), (0.072, 0.028), (0.060, 0.034)], f, f * 0.4)
    t.trait([(0.084, 0.043), (0.076, 0.062), (0.066, 0.070)], f, f * 0.4)
    pose("GCol", t, 0.0009)
    # ---- cape (u : de la broche de devant à celle du dos, v : du haut au bas) : surpiqûre du bord
    u, v = grille("GCape")
    X, Y = u * 0.52, v * 0.36
    t = Toile(X, Y)
    b = np.minimum(np.minimum(X, 0.52 - X), 0.36 - Y)
    t.point(b - 0.0125, np.where(b == 0.36 - Y, X, Y), 0.0008, 0.0036)
    pose("GCape", t, 0.0015)
    # ---- épaulière : filet en retrait, aile gaufrée aux longues plumes
    u, v = grille("GEpauliere")
    X, Y = (u - 0.5) * 0.270, v * 0.095
    t = Toile(X, Y)
    b = np.minimum(np.minimum(0.135 - np.abs(X), Y), 0.095 - Y)
    t.relief -= 0.0011 * np.exp(-((b - 0.0095) / 0.0012) ** 2)
    # longues plumes couchées : raies en arcs serrés, de part et d'autre d'une nervure ; deux rangs
    dedans = np.clip((b - 0.0125) / 0.004, 0, 1)
    ax = np.abs(X)
    rang = Y > 0.030 + 0.30 * ax + 0.0035 * np.sin(ax * 260)
    haut = np.hypot(ax * 0.42 + 0.004, (0.104 - Y) * 0.9) + 0.0016 * np.sin(ax * 95 + Y * 60)
    bas_ = np.hypot(ax * 0.62, Y + 0.030) + 0.0012 * np.sin(ax * 120)
    t.raies(np.where(rang, haut / 0.0046, bas_ / 0.0040), 0.0007, dedans)
    pose("GEpauliere", t, 0.00085)
    u, v = grille("Lames")
    X, Y = (u - 0.5) * 0.240, v * 0.055
    t = Toile(X, Y)
    b = np.minimum(0.120 - np.abs(X), 0.055 - Y)
    t.relief -= 0.0011 * np.exp(-((b - 0.0085) / 0.0011) ** 2)
    t.raies((np.abs(X) * 0.35 + Y + 0.002 * np.sin(X * 70)) / 0.0050, 0.00035, np.clip((b - 0.0115) / 0.004, 0, 1))
    pose("Lames", t, 0.0008)
    # ---- brassards : filet en retrait, volutes gaufrées entre les deux laçages
    u, v = grille("GBrassards")
    X, Y = u * 0.172, v * 0.166
    t = Toile(X, Y)
    # grande plume gaufrée au milieu du côté : une nervure, des barbes fines en biais
    b = np.minimum(Y, 0.166 - Y)
    t.relief -= 0.0010 * np.exp(-((b - 0.0120) / 0.0012) ** 2)
    nerv = 0.092 + 0.010 * np.sin(Y * 30 - 1.2)
    e = X - nerv
    m = np.clip((b - 0.0150) / 0.004, 0, 1) * np.clip((0.058 - np.abs(e)) / 0.010, 0, 1)
    ph = (Y * 0.70 - np.abs(e) * 1.15 - 6.0 * e * e + 0.0040 * np.sin(Y * 62 + 3 * np.sign(e)) + 0.0024 * np.sin(X * 150 + Y * 120)) / 0.0098
    # barbes inégales : chacune sa force, qui s'éteint par endroits
    force = 0.45 + 0.55 * np.sin(np.floor(ph) * 2.4 + 22 * X) * np.sin(np.floor(ph) * 1.1 + 1)
    t.raies(ph, 0.0007, m * np.clip(np.abs(e) / 0.0020, 0, 1) * np.clip(force, 0.1, 1))
    t.relief -= 0.0008 * np.exp(-(e / 0.0011) ** 2) * m
    pose("GBrassards", t, 0.0009)
    # ---- revers des bottes : surpiqûre du bord du bas (v : du bas au haut)
    u, v = grille("GReversBottes")
    X, Y = u * 0.23, v * 0.092
    t = Toile(X, Y)
    t.point(Y - 0.0100, X, 0.0007, 0.0036, 0.25)
    pose("GReversBottes", t, 0.0007)
    # ---- bottes (u : de derrière à devant, v : hauteur) : couture du dos, couture de côté, contrefort
    u, v = grille("GBottes")
    X, Y = u * 0.180, 0.020 + v * 0.300
    t = Toile(X, Y)
    tige = np.clip((Y - 0.104) / 0.006, 0, 1)
    t.relief -= 0.0013 * np.exp(-((X - 0.0046) / 0.0012) ** 2) * tige
    cote_ = X - 0.0800 - 0.010 * np.sin((Y - 0.10) * 9)
    t.relief -= 0.0011 * np.exp(-(cote_ / 0.0012) ** 2) * tige
    t.point(np.where(Y > 0.112, cote_ - 0.0042, 1.0), Y, 0.0005, 0.0030, 0.22)
    c = Y - np.interp(X, [0, 0.03, 0.055, 0.072, 0.080], [0.1010, 0.0950, 0.0760, 0.0450, 0.0150])
    t.relief -= 0.0012 * np.exp(-(c * 0.8 / 0.0013) ** 2) * (X < 0.082)
    pose("GBottes", t, 0.0009)
    # ---- pantalon : double surpiqûre du côté
    u, v = grille("GPantalon")
    X, Y = (u - 0.5) * 0.1200, v * 0.3200
    t = Toile(X, Y)
    t.point(np.abs(X) - 0.0046, Y, 0.00075, 0.0036, 0.42)
    t.relief -= 0.0010 * np.exp(-(X / 0.0012) ** 2)
    pose("GPantalon", t, 0.0011)
    # ---- sangles et ceintures : un filet le long de chaque bord
    u, v = grille("Sangle")
    t = Toile(u * 0.02, (0.5 - np.abs(v - 0.5)) * 0.036)
    t.relief -= 0.0011 * np.exp(-((t.Y - 0.0050) / 0.0009) ** 2)
    pose("Sangle", t, 0.0006)
    # ---- fourreau (u : autour, v : le long)
    u, v = grille("GFourreau")
    X, Y = np.abs(((u * 2) % 1) - 0.5) * 0.030, v * 0.190
    t = Toile(X, Y)
    for k in range(7):
        y0 = 0.012 + k * 0.025
        t.grave([(0.0015, y0), (0.006, y0 + 0.006), (0.0095, y0 + 0.015), (0.005, y0 + 0.022), (0.0015, y0 + 0.018)], 0.0008, 0.0008)
    pose("GFourreau", t, 0.0005)
    return np.clip(out, 0, 1)


def peint(chemin=FICHIER):
    px = image()
    os.makedirs(os.path.dirname(chemin), exist_ok=True)
    im = bpy.data.images.get("GDecor")
    if im:
        bpy.data.images.remove(im)
    im = bpy.data.images.new("GDecor", L, H, alpha=False, float_buffer=False, is_data=True)
    im.pixels.foreach_set(np.concatenate([px, np.ones((H, L, 1))], -1).astype(np.float32).ravel())
    im.filepath_raw = chemin
    im.file_format = "PNG"
    im.save()
    return chemin


DECOREES = ("GManteau", "GCol", "GCape", "GEpauliere", "GBrassards", "GReversBottes", "GFourreau", "GBottes", "GPantalon") + SANGLES


def uv_de(o):
    a = o.data.attributes.get("uv")
    if not a:
        return None
    q = np.empty(len(o.data.vertices) * 2, np.float32)
    a.data.foreach_get("vector", q)
    return q.reshape(-1, 2).astype(float)


def pose_uv(o, uv):
    a = o.data.attributes.get("uv") or o.data.attributes.new("uv", "FLOAT2", "POINT")
    a.data.foreach_set("vector", np.asarray(uv, np.float32).ravel())


def matiere(nom, base):
    """Copie de la matière de contrôle base, avec le décor : fil et relief lus dans l'image (attribut « atlas »)."""
    m = bpy.data.materials.get(nom)
    if m:
        bpy.data.materials.remove(m)
    m = base.copy()
    m.name = nom
    nt = m.node_tree
    N = lambda t: nt.nodes.new(t)
    bs = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    at, im, sp = N("ShaderNodeAttribute"), N("ShaderNodeTexImage"), N("ShaderNodeSeparateColor")
    at.attribute_name = "atlas"
    im.image = bpy.data.images["GDecor"]
    im.extension = "EXTEND"
    nt.links.new(at.outputs["Vector"], im.inputs["Vector"])
    nt.links.new(im.outputs["Color"], sp.inputs["Color"])
    r = N("ShaderNodeMapRange")
    r.inputs["From Min"].default_value, r.inputs["From Max"].default_value = 0.44, 0.56
    nt.links.new(sp.outputs["Red"], r.inputs["Value"])
    col = bs.inputs["Base Color"].links[0].from_socket
    clair, teinte, mele = N("ShaderNodeMix"), N("ShaderNodeMix"), N("ShaderNodeMix")
    for q in (clair, teinte, mele):
        q.data_type = "RGBA"
    s = lambda n, k: [i for i in n.inputs if i.name == k and i.type == "RGBA"][0]
    o = lambda n: [i for i in n.outputs if i.type == "RGBA"][0]
    k, net = N("ShaderNodeMath"), N("ShaderNodeMath")
    k.operation, net.operation = "MULTIPLY", "GREATER_THAN"
    k.inputs[1].default_value, net.inputs[1].default_value = 0.8, 0.75
    nt.links.new(sp.outputs["Blue"], k.inputs[0])
    nt.links.new(sp.outputs["Blue"], net.inputs[0])
    nt.links.new(k.outputs[0], clair.inputs[0])
    nt.links.new(col, s(clair, "A"))
    s(clair, "B").default_value = (0.8, 0.75, 0.68, 1)
    nt.links.new(net.outputs[0], teinte.inputs[0])
    nt.links.new(o(clair), s(teinte, "A"))
    s(teinte, "B").default_value = (*A.hexa(K.BRODERIE), 1)
    nt.links.new(r.outputs["Result"], mele.inputs[0])
    nt.links.new(col, s(mele, "A"))
    nt.links.new(o(teinte), s(mele, "B"))
    nt.links.new(o(mele), bs.inputs["Base Color"])
    b = N("ShaderNodeBump")
    b.inputs["Distance"].default_value = 0.0030
    nt.links.new(sp.outputs["Green"], b.inputs["Height"])
    if bs.inputs["Normal"].links:
        nt.links.new(bs.inputs["Normal"].links[0].from_socket, b.inputs["Normal"])
    nt.links.new(b.outputs["Normal"], bs.inputs["Normal"])
    return m


def habille():
    """Attribut « atlas » et matières décorées pour les rendus de contrôle (après gu_planche.matieres)."""
    if "GDecor" not in bpy.data.images:
        peint()
    faites = {}
    for n in DECOREES:
        o = bpy.data.objects[n]
        q = o.data.attributes.get("repos")
        if q:
            p = np.empty(len(o.data.vertices) * 3, np.float32)
            q.data.foreach_get("vector", p)
            p = A.vers_jeu(p.reshape(-1, 3))
        else:
            p = A.vers_jeu(A.sommets(o.data))
        uv = place(n, p, uv_de(o))
        a = o.data.attributes.get("atlas") or o.data.attributes.new("atlas", "FLOAT2", "POINT")
        a.data.foreach_set("vector", uv.astype(np.float32).ravel())
        base = o.data.materials[0]
        if not base.name.endswith("Decor"):
            if base.name not in faites:
                faites[base.name] = matiere(base.name + "Decor", base)
            o.data.materials.clear()
            o.data.materials.append(faites[base.name])
