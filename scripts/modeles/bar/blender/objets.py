"""Objets du bar (24/12/2026, demande de l'utilisateur : « fabriquer sur blender table, chaise en bois realiste, echec, cible
flechette, pinte de bierre realiste, tabouret »). Usage : bar.sh. Les cotes sont celles du bar d'essai (src/essais/bar/mobilier.js)."""
import math
import os
import sys

sys.dont_write_bytecode = True
ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
import atelier as T  # noqa: E402
import matieres as M  # noqa: E402
from atelier import Meuble, adoucir, bloc, contour, deformer, entre, pose, tour  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

_mat = {}


def mat(cle, f):
    if cle not in _mat:
        _mat[cle] = f()
    return _mat[cle]


chene = lambda: mat("chene", lambda: M.bois("chene", cerne=0.0052, vernis=0.42))
fer = lambda: mat("fer", M.fer)
chevilles = lambda: mat("cheville", M.cheville_bois)
buis = lambda: mat("buis", lambda: M.bois("buis", cerne=0.0009, usure=0.45, vernis=0.85, coeur=0.016, relief=0.16, fin=0.28, fentes=0.0, grave=0.0))
ebene = lambda: mat("ebene", lambda: M.bois("ebene", cerne=0.0009, usure=0.6, vernis=0.95, coeur=0.016, relief=0.16, fin=0.28, fentes=0.0, grave=0.0))
noyer = lambda: mat("noyer", lambda: M.bois("noyer", cerne=0.0017, usure=0.8, vernis=0.8, relief=0.35, fin=0.5, fentes=0.0, grave=0.5))
erable = lambda: mat("erable", lambda: M.bois("buis", cerne=0.0017, usure=0.8, vernis=0.8, relief=0.35, fin=0.5, fentes=0.0, grave=0.5))


# ---------------------------------------------------------------- pièces communes
def cheville(m, x, y, z, r=0.0045, bout=(0, 0, 1)):
    """Tête de cheville en bois, à peine sortie, taillée à la main."""
    m.piece(tour([(r, -0.004), (r, 0.0006), (r * 0.8, 0.0010), (0, 0.0011)], 10), chevilles(), Matrix.Translation((x, y, z)) @ Vector(bout).to_track_quat("Z", "Y").to_matrix().to_4x4())


def clou(m, x, y, z, bout, r=0.006):
    m.piece(tour([(r, -0.001), (r * 0.95, 0.0012), (r * 0.55, 0.0030), (0, 0.0036)], 9), fer(), Matrix.Translation((x, y, z)) @ Vector(bout).to_track_quat("Z", "Y").to_matrix().to_4x4())


def pied_tourne(L, r=0.019, n=16):
    """Pied tourné, du sol (0) à l'assise (L) : fuseau, deux bagues, gorge."""
    k = L
    return tour(adoucir([
        (r * 0.62, 0, True), (r * 0.72, 0.006, True), (r * 0.95, 0.16 * k), (r * 1.10, 0.27 * k), (r * 0.86, 0.33 * k, True),
        (r * 1.18, 0.345 * k), (r * 0.86, 0.365 * k, True), (r * 1.02, 0.42 * k), (r * 1.22, 0.56 * k), (r * 1.10, 0.68 * k),
        (r * 0.80, 0.755 * k, True), (r * 1.24, 0.775 * k), (r * 1.24, 0.79 * k), (r * 0.80, 0.81 * k, True), (r * 0.98, 0.88 * k), (r * 0.80, k, True),
    ], 0.0095), n)


def barreau(L, r=0.0095, n=10):
    return tour(adoucir([(r * 0.70, 0, True), (r * 0.80, 0.10 * L), (r * 1.18, 0.5 * L), (r * 0.80, 0.90 * L), (r * 0.70, L, True)], 0.03), n)


def lie(m, a, b, r=0.0095, n=10):
    """Barreau tourné entre deux points."""
    a, b = Vector(a), Vector(b)
    m.piece(barreau((b - a).length, r, n), chene(), entre(a, b))


# ---------------------------------------------------------------- tables
def plateau_rond(m, R, h, ep=0.034, lames=5, cercle=False):
    """Lames jointives coupées en rond, tenues par deux traverses chevillées ; cercle : bandage de fer cloué."""
    l = 2 * R / lames
    for k in range(lames):
        x0, x1 = -R + k * l + 0.0008, -R + (k + 1) * l - 0.0008
        xs = [max(-R * 0.996, min(R * 0.996, x0 + (x1 - x0) * i / 9)) for i in range(10)]
        H = [math.sqrt(R * R - x * x) for x in xs]
        c = (x0 + x1) / 2
        bm = contour([(x - c, z) for x, z in zip(xs, H)] + [(x - c, -z) for x, z in zip(xs[::-1], H[::-1])], ep, 0.0032 if not cercle else 0.0022, 2)
        # chaque lame a un peu joué : fraction de millimètre de haut, à peine creusée en travers
        d = (0.0006, -0.0004, 0.0003, -0.0007, 0.0004, 0.0)[k % 6]
        deformer(bm, lambda x, y, z: (x, y + (x / l) ** 2 * 0.0016, z))
        m.piece(bm, chene(), Matrix.Translation((c, 0, h - ep / 2 + d)) @ Matrix.Rotation(math.radians(-90), 4, "X"))
    for y in (-0.42 * R, 0.42 * R):
        L = 2 * math.sqrt(R * R - y * y) - 0.09
        m.piece(bloc(0.05, 0.022, L, 0.004), chene(), pose(0, y, h - ep - 0.011, 0, 90, 90) if False else Matrix.Translation((0, y, h - ep - 0.0108)) @ Matrix.Rotation(math.radians(90), 4, "Y") @ Matrix.Rotation(math.radians(90), 4, "Z"))
        for k in range(lames):
            x = -R + (k + 0.5) * l
            if abs(x) < L / 2 - 0.01:
                cheville(m, x + 0.012, y, h + (0.0006, -0.0004, 0.0003, -0.0007, 0.0004, 0.0)[k % 6] - 0.0004)
    if cercle:
        n, e = 64, 0.0030
        P = [(R - 0.0006, -0.016), (R + e, -0.0155), (R + e + 0.0006, 0.0), (R + e, 0.0155), (R - 0.0006, 0.016)]
        m.piece(tour_creux(P, n), fer(), Matrix.Translation((0, 0, h - ep / 2 - 0.0005)))
        for k in range(10):
            a = (k + 0.3) / 10 * math.tau
            clou(m, math.cos(a) * (R + e), math.sin(a) * (R + e), h - ep / 2, (math.cos(a), math.sin(a), 0), 0.0055)


def tour_creux(profil, n):
    """Anneau : le profil (fermé par lui-même) tourne autour de Z."""
    import bmesh
    bm = bmesh.new()
    L = [[bm.verts.new((r * math.cos(k / n * math.tau), r * math.sin(k / n * math.tau), z)) for k in range(n)] for r, z in profil]
    for p, q in zip(L, L[1:] + L[:1]):
        for k in range(n):
            bm.faces.new([p[k], p[(k + 1) % n], q[(k + 1) % n], q[k]])
    return bm


def courbe(P, n=7):
    """Points d'une courbe douce passant par P."""
    return [(x, z) for x, z in adoucir([(a + 10, b) for a, b in P], 0.012)]


def pietement(m, h, R, empan):
    """Fût tourné, quatre pieds chantournés et quatre bras sous le plateau."""
    k = h / 0.70
    m.piece(tour(adoucir([
        (0.030, 0.075, True), (0.040, 0.085, True), (0.043, 0.11), (0.043, 0.235, True), (0.034, 0.245, True), (0.047, 0.262), (0.034, 0.28, True),
        (0.030, 0.30), (0.040, 0.30 + 0.09 * k), (0.056, 0.30 + 0.17 * k), (0.047, 0.30 + 0.245 * k), (0.031, h - 0.115), (0.031, h - 0.105, True),
        (0.050, h - 0.092), (0.034, h - 0.076, True), (0.044, h - 0.068, True), (0.044, h, True),
    ], 0.009), 22), chene())
    haut = [(0.030, 0.232), (0.080, 0.215), (0.145, 0.150), (0.215, 0.082), (0.285, 0.056), (0.345, 0.052), (0.368, 0.038), (0.366, 0.012)]
    bas = [(0.352, 0.0), (0.285, 0.0), (0.262, 0.010), (0.205, 0.030), (0.135, 0.074), (0.085, 0.098), (0.030, 0.100)]
    q = empan / 0.368
    pts = lambda P: [(x - 10, z) for x, z in courbe(P)]
    for a in range(4):
        A = Matrix.Rotation(math.radians(45 + 90 * a), 4, "Z")
        # découpé dans une planche : le fil suit la jambe (contour couché, fil selon Z local)
        F = [(x * q if x > 0.03 else x, z) for x, z in pts(haut) + pts(bas)]
        m.piece(contour([(z - 0.1, x) for x, z in F], 0.046, 0.005, 2), chene(), A @ Matrix(((0, 0, 1, 0), (0, 1, 0, 0), (1, 0, 0, 0.1), (0, 0, 0, 1))))
        B = [(0.030, h - 0.062), (0.075, h - 0.058), (0.140, h - 0.034), (R * 0.66, h - 0.022), (R * 0.66, h), (0.030, h)]
        m.piece(contour([(z - h, x) for x, z in B], 0.034, 0.003, 2), chene(), A @ Matrix(((0, 0, 1, 0), (0, 1, 0, 0), (1, 0, 0, h), (0, 0, 0, 1))))
        for z in (0.135, 0.195):
            d = A @ Vector((0.060, 0.023, 0))
            n = A.to_3x3() @ Vector((0, 1, 0))
            cheville(m, d.x, d.y, z, 0.005, n)
            d = A @ Vector((0.060, -0.023, 0))
            cheville(m, d.x, d.y, z, 0.005, -n)


def table():
    m = Meuble("table")
    plateau_rond(m, 0.42, 0.74)
    pietement(m, 0.74 - 0.034 - 0.020, 0.42, 0.36)
    return m.fini()


def table_haute():
    m = Meuble("table_haute")
    plateau_rond(m, 0.30, 1.06, 0.036, 4, True)
    pietement(m, 1.06 - 0.036 - 0.020, 0.30, 0.30)
    return m.fini()


def table_echecs():
    """Table carrée, ceinture et quatre pieds tournés."""
    m = Meuble("table_echecs")
    C, h, ep = 0.36, 0.72, 0.030
    l = (2 * C - 0.13) / 4
    for k in range(4):
        x = -C + 0.065 + (k + 0.5) * l
        bm = bloc(l - 0.0014, ep, 2 * C, 0.0028)
        m.piece(bm, chene(), Matrix.Translation((x, 0, h - ep / 2 + (0.0004, -0.0003, 0.0005, -0.0002)[k])) @ Matrix.Rotation(math.radians(-90), 4, "X"))
    for s in (-1, 1):  # emboîtures : elles tiennent les bouts des lames
        m.piece(bloc(0.064, ep + 0.0012, 2 * C, 0.0032), chene(), Matrix.Translation((s * (C - 0.0322), 0, h - ep / 2)) @ Matrix.Rotation(math.radians(-90), 4, "X"))
        for y in (-0.28, -0.1, 0.1, 0.28):
            cheville(m, s * (C - 0.03), y, h + 0.0002)
    b = C - 0.055
    H = h - ep
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.piece(deformer(bloc(0.050, 0.050, 0.13, 0.003), lambda x, y, z: (x, y, z)), chene(), Matrix.Translation((sx * b, sy * b, H - 0.065)))
            m.piece(pied_tourne(H - 0.128, 0.0225, 16), chene(), Matrix.Translation((sx * b, sy * b, 0)))
            for d in ((sx, 0, 0), (0, sy, 0)):
                for z in (H - 0.035, H - 0.085):
                    cheville(m, sx * b + d[0] * 0.025, sy * b + d[1] * 0.025, z, 0.0045, d)
    for s in (-1, 1):
        for axe in (0, 1):
            R = Matrix.Rotation(math.radians(90 * axe), 4, "Z") @ Matrix.Translation((0, s * (b + 0.004), H - 0.052)) @ Matrix.Rotation(math.radians(90), 4, "Y")
            m.piece(bloc(0.095, 0.022, 2 * b - 0.048, 0.0025), chene(), R)
    return m.fini()


# ---------------------------------------------------------------- sièges
def assise_sculptee(w, d, ep, creux, n=14):
    """Assise d'une seule planche, bords ronds, creusée à la gouge ; repère : fil selon Z (profondeur), dessus vers +Y."""
    import bmesh
    bm = bmesh.new()
    k = 0.62  # coins ronds
    def pt(u, v, s=1.0):
        x, z = u * math.sqrt(1 - v * v * k / 2), v * math.sqrt(1 - u * u * k / 2)
        return x * w / 2 * s * (1 + 0.06 * v) , z * d / 2 * s
    G = lambda i: -1 + 2 * i / n
    def grille(haut):
        L = []
        for i in range(n + 1):
            r = []
            for j in range(n + 1):
                u, v = G(i), G(j)
                x, z = pt(u, v, 0.955)
                y = 0.0
                if haut:
                    # deux creux de cuisses, une arête douce au milieu de l'avant (v = 1 : avant)
                    e = max(0.0, 1 - (u * u * 0.95 + (v + 0.08) ** 2 * 0.98)) ** 0.75
                    y = ep / 2 - creux * e + creux * 0.62 * math.exp(-(u / 0.20) ** 2) * max(0.0, min(1.0, (v + 0.15) * 1.4)) * e
                else:
                    y = -ep / 2
                r.append(bm.verts.new((x, y, z)))
            L.append(r)
        for i in range(n):
            for j in range(n):
                bm.faces.new([L[i][j], L[i + 1][j], L[i + 1][j + 1], L[i][j + 1]])
        return [L[i][0] for i in range(n)] + [L[n][j] for j in range(n)] + [L[i][n] for i in range(n, 0, -1)] + [L[0][j] for j in range(n, 0, -1)]
    a, b = grille(True), grille(False)
    tours = [a]
    bord = [(G(i), -1) for i in range(n)] + [(1, G(j)) for j in range(n)] + [(G(i), 1) for i in range(n, 0, -1)] + [(-1, G(j)) for j in range(n, 0, -1)]
    for s, y in ((0.985, ep / 2 - 0.0022), (1.0, ep / 2 - 0.0085), (0.992, -ep / 2 + 0.012), (0.965, -ep / 2 + 0.002)):
        tours.append([bm.verts.new((pt(u, v, s)[0], y, pt(u, v, s)[1])) for u, v in bord])
    tours.append(b)
    for p, q in zip(tours, tours[1:]):
        for i in range(len(p)):
            j = (i + 1) % len(p)
            bm.faces.new([p[i], p[j], q[j], q[i]])
    return bm


COUCHE = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # fil Z -> −Y (avant), dessus Y -> Z


def chaise():
    """Chaise de taverne : assise creusée, pieds écartés, barreaux en H, dossier à fuseaux sous une traverse cintrée."""
    m = Meuble("chaise")
    h, ep = 0.44, 0.036
    m.piece(assise_sculptee(0.42, 0.40, ep, 0.011), chene(), Matrix.Translation((0, 0, h - ep / 2)) @ COUCHE)
    haut, bas = {}, {}
    for sx in (-1, 1):
        for sy in (-1, 1):  # −1 : avant
            a, b = Vector((sx * 0.183, sy * 0.178 + 0.004, 0)), Vector((sx * 0.135, sy * 0.128, h - ep + 0.006))
            bas[sx, sy], haut[sx, sy] = a, b
            m.piece(pied_tourne((b - a).length, 0.0185), chene(), entre(a, b), sol=True)
    sur = lambda sx, sy, t: bas[sx, sy].lerp(haut[sx, sy], t)
    for sx in (-1, 1):
        lie(m, sur(sx, -1, 0.36), sur(sx, 1, 0.36))
    lie(m, sur(-1, -1, 0.36).lerp(sur(-1, 1, 0.36), 0.5), sur(1, -1, 0.36).lerp(sur(1, 1, 0.36), 0.5), 0.0105)
    lie(m, sur(-1, 1, 0.56), sur(1, 1, 0.56), 0.0085)
    # dossier : montants et fuseaux penchés de 11 degrés, traverse cintrée
    ht = 0.905
    arc = lambda x: 0.248 - 0.032 * (x / 0.19) ** 2
    pied = lambda x: 0.170 - 0.030 * (x / 0.17) ** 2
    for x, r, n in ((-0.165, 0.0135, 12), (-0.099, 0.0072, 8), (-0.033, 0.0072, 8), (0.033, 0.0072, 8), (0.099, 0.0072, 8), (0.165, 0.0135, 12)):
        a, b = Vector((x * 0.97, pied(x), h - 0.012)), Vector((x * 1.10, arc(x * 1.1), ht - 0.055))
        L = (b - a).length
        if r > 0.01:
            p = [(r * 0.85, 0, True), (r, 0.03), (r * 0.80, 0.075, True), (r * 1.22, 0.085), (r * 0.80, 0.098, True), (r * 1.08, 0.18), (r * 1.18, 0.25), (r * 0.80, 0.335, True), (r * 1.15, 0.345), (r * 0.80, 0.357, True), (0.0088, L - 0.02), (0.0086, L, True)]
        else:
            p = [(r * 0.8, 0, True), (r * 1.0, 0.10), (r * 1.45, 0.17), (r * 1.0, 0.26), (r * 0.8, L, True)]
        m.piece(tour(adoucir(p, 0.014), n), chene(), entre(a, b))
    # traverse : planche chantournée (haut en accolade douce), cintrée à la vapeur
    W = 0.225
    dessus = [(x, 0.046 + 0.020 * math.cos(x / W * math.pi) * 0.9) for x in [W * (i / 10 - 1) for i in range(21)]]
    dessous = [(W * (1 - i / 10), -0.040 + 0.010 * math.cos((1 - i / 10) * math.pi)) for i in range(21)]
    P = [(-W - 0.006, 0.012), *dessus, (W + 0.006, 0.012), (W + 0.004, -0.018), *dessous, (-W - 0.004, -0.018)]
    bm = contour([(z, x) for x, z in P], 0.021, 0.0055, 3)
    for k in range(9):
        bm_coupe(bm, -W + 2 * W * (k + 1) / 10)
    deformer(bm, lambda x, y, z: (x, y - 0.045 * (z / W) ** 2, z))
    incl = math.radians(-11)
    m.piece(bm, chene(), Matrix.Translation((0, 0.254, ht - 0.030)) @ Matrix.Rotation(incl, 4, "X") @ Matrix(((0, 0, 1, 0), (0, 1, 0, 0), (1, 0, 0, 0), (0, 0, 0, 1))))
    for sx in (-1, 1):
        cheville(m, sx * 0.181, arc(0.181) - 0.0125, ht - 0.035, 0.0042, (0, -1, 0.19))
    return m.fini()


def bm_coupe(bm, z):
    import bmesh
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, z), plane_no=(0, 0, 1))


def tabouret(h, nom):
    """Tabouret : assise ronde creusée au tour, quatre pieds écartés, barreaux en carré (deux hauteurs)."""
    m = Meuble(nom)
    R, ep = 0.178, 0.040
    P = [(R * 0.90, -ep / 2, True), (R * 0.965, -ep / 2 + 0.004), (R, 0.0), (R * 0.985, ep / 2 - 0.004), (R * 0.93, ep / 2 + 0.0005), (R * 0.84, ep / 2 - 0.0022), (R * 0.55, ep / 2 - 0.0085), (0, ep / 2 - 0.0110, True)]
    bm = tour(adoucir(P, 0.007), 56)
    # tournée dans une planche : le fil est couché
    deformer(bm, lambda x, y, z: (x, z, -y))
    m.piece(bm, chene(), Matrix.Translation((0, 0, h - ep / 2)) @ COUCHE)
    e = 0.115 + 0.095 * h
    bas = [Vector((e * math.cos(a), e * math.sin(a), 0)) for a in (math.radians(45 + 90 * k) for k in range(4))]
    haut = [Vector((0.112 * math.cos(a), 0.112 * math.sin(a), h - ep + 0.006)) for a in (math.radians(45 + 90 * k) for k in range(4))]
    for a, b in zip(bas, haut):
        m.piece(pied_tourne((b - a).length, 0.0195), chene(), entre(a, b), sol=True)
    for k in range(4):
        j = (k + 1) % 4
        for t in ((0.36, 0.44) if h > 0.6 else (0.30, 0.38)):
            u = t if k % 2 else t + 0.075
            if (t > (0.40 if h > 0.6 else 0.34)) == bool(k % 2):
                continue
            lie(m, bas[k].lerp(haut[k], u), bas[j].lerp(haut[j], u), 0.0115 if h > 0.6 else 0.0100, 12)
    for a, b in zip(bas, haut):  # bouts de pieds traversants, coincés par un coin de bois
        cheville(m, b.x * 0.985, b.y * 0.985, h - 0.0105, 0.0125)
    return m.fini()


# ---------------------------------------------------------------- pinte
VERRE_H = 0.150


def pinte():
    """Pinte anglaise : le renflement sous le bord empêche les verres de se coincer. Trois parties : verre, bière, mousse."""
    import bmesh
    import random
    H = VERRE_H
    dehors = [(0.0, 0.0022, True), (0.022, 0.0015), (0.0265, 0.0, True), (0.0292, 0.0012), (0.0300, 0.005), (0.0312, 0.020), (0.0345, 0.070), (0.0368, 0.098),
              (0.0402, 0.108), (0.0412, 0.116), (0.0404, 0.124), (0.0408, 0.135), (0.0418, H - 0.0022), (0.0412, H - 0.0004)]
    dedans = [(0.0404, H - 0.0002), (0.0398, H - 0.0022), (0.0386, 0.135), (0.0382, 0.124), (0.0389, 0.116), (0.0380, 0.108), (0.0347, 0.098), (0.0322, 0.070), (0.0286, 0.020), (0.0262, 0.0125), (0.0180, 0.0095), (0.0, 0.0090, True)]
    n = 52 if T.LEGER[0] else 72
    m = Meuble("pinte")
    m.piece(tour(adoucir(dehors, 0.006 if T.LEGER[0] else 0.0035) + adoucir(dedans, 0.0035), n), mat("verre", M.verre))
    # la bière mouille le verre : son bord entre d'un dixième de millimètre dans la paroi
    int_ = [(r, z) for r, z in adoucir(dedans, 0.0035)][::-1]
    haut = 0.1255
    corps = [(r + (0.00012 if r > 0.001 else 0), z - 0.00012) for r, z in int_ if z < haut]
    rb = corps[-1][0]
    m.piece(tour(corps + [(rb, haut), (rb * 0.6, haut), (0, haut)], n), mat("biere", M.biere))
    # mousse : col régulier contre le verre, dôme inégal un peu au-dessus du bord
    rd = random.Random(4)
    P = [(0, haut - 0.0006), (rb * 0.7, haut - 0.0008), (rb - 0.0001, haut - 0.0009), (0.03845, 0.130), (0.03875, 0.135), (0.0394, H - 0.0062), (0.0388, H - 0.0030), (0.0372, H + 0.0012), (0.0325, H + 0.0052), (0.024, H + 0.0072), (0.012, H + 0.0080), (0, H + 0.0082)]
    bm = tour(adoucir([(r, z, i < 3) for i, (r, z) in enumerate(P)], 0.002), n)
    from mathutils import noise
    def houle(x, y, z):
        if z > H - 0.004:
            k = min(1.0, (z - H + 0.004) / 0.006)
            z += k * (noise.noise((x * 70, y * 70, 3.1)) * 0.0042 + noise.noise((x * 210, y * 210, 7.7)) * 0.0013)
        elif z < haut + 0.004:
            z += noise.noise((x * 160, y * 160, 1.3)) * 0.0011
        return x, y, z
    m.piece(deformer(bm, houle), mat("mousse", M.mousse))
    if BULLES:
        bul = mat("bulle", lambda: bulle())
        for _ in range(150):
            a, z = rd.random() * math.tau, 0.014 + (haut - 0.016) * rd.random() ** 0.8
            R = next(r + (r2 - r) * (z - z1) / max(z2 - z1, 1e-6) for (r, z1), (r2, z2) in zip(corps, corps[1:]) if z1 <= z <= z2)
            q = R * (0.985 - 0.4 * rd.random() ** 3) - 0.0006
            b = bmesh.new()
            bmesh.ops.create_icosphere(b, subdivisions=2, radius=0.00022 + 0.00038 * rd.random() ** 2)
            m.piece(b, bul, Matrix.Translation((q * math.cos(a), q * math.sin(a), z)))
        # buée : gouttes aplaties, plus serrées à mi-hauteur, quelques coulures
        ext = adoucir(dehors, 0.0035)
        o = mat("eau", M.eau)
        for k in range(230):
            coule = k < 9
            a, z = rd.random() * math.tau, 0.02 + 0.10 * (rd.random() + rd.random()) / 2 if not coule else 0.03 + 0.07 * rd.random()
            R = next(r + (r2 - r) * (z - z1) / max(z2 - z1, 1e-6) for (r, z1), (r2, z2) in zip(ext, ext[1:]) if z1 <= z <= z2 and r > 0.028)
            t = 0.00028 + 0.0008 * rd.random() ** 3 if not coule else 0.0009
            b = bmesh.new()
            bmesh.ops.create_icosphere(b, subdivisions=2, radius=1)
            bmesh.ops.scale(b, verts=b.verts[:], vec=(t * 0.45, t, t * (1 + 0.5 * rd.random()) if not coule else t * (4 + 7 * rd.random())))
            m.piece(b, o, Matrix.Rotation(a, 4, "Z") @ Matrix.Translation((R + t * 0.12, 0, z)))
    return m.fini(35)


BULLES = True


def bulle():
    A = M.Atelier("bulle")
    g, s = A.noeud("ShaderNodeBsdfGlass"), A.noeud("ShaderNodeOutputMaterial")
    g.inputs["IOR"].default_value = 0.75
    A.t.links.new(g.outputs[0], s.inputs["Surface"])
    return A.m


# ---------------------------------------------------------------- fléchettes
def cible():
    """Cible en sisal, face vers −Y, centre à l'origine ; diamètre réglementaire 451 mm ; dos à y = 0."""
    import bmesh
    import bpy
    m = Meuble("cible")
    R, e = 0.2255, 0.038
    acier = mat("acier", lambda: M.metal("acier", "b9bcc0", "5d5f63", 0.30))
    noir = mat("tole_noire", lambda: M.email("tole_noire", "191817"))
    blanc = mat("tole_blanche", lambda: M.email("tole_blanche", "ddd8cb"))
    face = Matrix.Rotation(math.radians(90), 4, "X")  # Z de la pièce -> −Y
    bm = tour([(R - 0.004, 0.0), (R - 0.004, e - 0.0006), (R - 0.006, e), (0.12, e), (0.05, e), (0, e)], 96)
    deformer(bm, lambda x, y, z: (x, -z, y))  # local : face vers −Y
    m.piece(bm, mat("sisal", lambda: M.sisal(R)))
    m.piece(tour_creux([(R - 0.0042, -0.0005), (R, -0.0005), (R, e + 0.0012), (R - 0.0012, e + 0.0018), (R - 0.0042, e + 0.0012)], 96), noir, face)
    f = 0.00075  # fil d'acier
    for r in (0.170, 0.162, 0.107, 0.099, 0.0160, 0.0065):
        m.piece(tour_creux([(r - f, e - 0.0004), (r - f * 0.6, e + 0.0009), (r + f * 0.6, e + 0.0009), (r + f, e - 0.0004)], 96 if r > 0.05 else 40), acier, face)
    for k in range(20):
        a = (k + 0.5) / 20 * math.tau
        p, q = Vector((math.sin(a) * 0.0160, math.cos(a) * 0.0160, e)), Vector((math.sin(a) * 0.1755, math.cos(a) * 0.1755, e))
        m.piece(tour([(f, 0), (f, (q - p).length)], 6), acier, face @ entre(p, q))
    # couronne des numéros : deux fils et des chiffres de tôle
    m.piece(tour_creux([(0.2050 - f, e + 0.0008), (0.2050, e + 0.0020), (0.2050 + f, e + 0.0008), (0.2050, e - 0.0002)], 96), acier, face)
    for k, num in enumerate((20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5)):
        a = k / 20 * math.tau
        c = bpy.data.curves.new("n", "FONT")
        c.body, c.size, c.align_x, c.align_y = str(num), 0.032, "CENTER", "CENTER"
        c.extrude, c.bevel_depth, c.bevel_resolution, c.resolution_u = 0.0007, (0 if T.LEGER[0] else 0.0003), 0, (2 if T.LEGER[0] else 3)
        c.space_character = 0.92
        o = bpy.data.objects.new("n", c)
        T.sc.collection.objects.link(o)
        bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(o)
        bm = bmesh.new()
        bm.from_mesh(me)
        xs, ys = [v.co.x for v in bm.verts], [v.co.y for v in bm.verts]
        bmesh.ops.translate(bm, verts=bm.verts[:], vec=(-(min(xs) + max(xs)) / 2, -(min(ys) + max(ys)) / 2, 0))
        # tous à l'endroit pour qui regarde la cible, comme sur une vraie : ceux du bas ne sont pas retournés
        t = -a if math.cos(a) > -0.2 else -a + math.pi
        m.piece(bm, blanc, face @ Matrix.Translation((math.sin(a) * 0.1985, math.cos(a) * 0.1985, e + 0.0022)) @ Matrix.Rotation(t, 4, "Z"), lisse=False)
    return m.fini(35)


def flechette():
    """Fléchette de 150 mm, pointe vers −Y, centre au milieu : acier, laiton moleté, tige de noyer, plumes."""
    import bmesh
    m = Meuble("flechette")
    L = 0.150
    P = Matrix.Translation((0, L / 2, 0)) @ Matrix.Rotation(math.radians(90), 4, "X")  # z : de l'empennage (0) à la pointe (L)
    acier = mat("acier", lambda: M.metal("acier", "b9bcc0", "5d5f63", 0.30))
    laiton = mat("laiton", lambda: M.metal("laiton", "c79a4a", "5b3f1b", 0.26, 0.6))
    m.piece(tour([(0.00115, 0.116), (0.00115, 0.136), (0.0009, 0.143), (0, L)], 10), acier, P)
    b = [(0.0022, 0.064), (0.0031, 0.066), (0.0034, 0.070)]
    for k in range(11):  # gorges de prise
        z = 0.0725 + k * 0.0034
        r = 0.0034 + 0.00035 * math.sin(k / 10 * math.pi)
        b += [(r, z), (r, z + 0.0019), (r - 0.0006, z + 0.0023), (r - 0.0006, z + 0.0030)]
    b += [(0.0034, 0.1105), (0.0030, 0.1145), (0.0018, 0.1185), (0.0012, 0.1190)]
    m.piece(tour(b, 16), laiton, P)
    m.piece(tour(adoucir([(0.0017, 0.002, True), (0.0019, 0.006), (0.0021, 0.030), (0.0026, 0.052), (0.0021, 0.060), (0.0021, 0.066, True)], 0.005), 10), noyer(), P)
    pl = mat("plume", M.plume)
    for k in range(4):
        F = [(0.0014, 0.0365), (0.0070, 0.0330), (0.0135, 0.0250), (0.0165, 0.0170), (0.0168, 0.0050), (0.0150, 0.0010), (0.0014, 0.0040)]
        bm = contour(F, 0.0005, 0)
        m.piece(bm, pl, P @ Matrix.Rotation(math.radians(45 + 90 * k), 4, "Z"), lisse=False)
    return m.fini(35)


# ---------------------------------------------------------------- échecs
CASE, BORD = 0.07, 0.0135


def echiquier():
    """Plateau marqueté : 64 carreaux d'érable et de noyer, cadre mouluré ; posé à z = 0, dessus à 24 mm."""
    m = Meuble("echiquier")
    h, d = 0.024, 4 * CASE
    m.piece(bloc(2 * d + 0.004, 0.012, 2 * d + 0.004, 0.001, 1), noyer(), Matrix.Translation((0, 0, h - 0.0085)) @ COUCHE)
    for c in range(8):
        for r in range(8):
            # a1 (en bas à gauche des Blancs, assis vers −Y) est sombre
            m.piece(bloc(CASE - 0.00025, 0.006, CASE - 0.00025, 0.00035, 1), noyer() if (c + r) % 2 == 0 else erable(),
                    Matrix.Translation(((c - 3.5) * CASE, (r - 3.5) * CASE, h - 0.003)) @ COUCHE)
    L, b = d + BORD, BORD
    prof = [(0.0002, h), (0.0030, h + 0.0014), (0.0075, h + 0.0014), (0.0100, h - 0.0010), (0.0112, h - 0.0060), (b - 0.0012, h - 0.0080), (b, h - 0.0105), (b, 0.0022), (b - 0.0015, 0.0), (0.0002, 0.0)]
    import bmesh
    for k in range(4):  # cadre à onglets
        bm = bmesh.new()
        A = [[bm.verts.new((x, y, s * (d + x))) for x, y in prof] for s in (-1, 1)]
        for i in range(len(prof)):
            j = (i + 1) % len(prof)
            bm.faces.new([A[0][i], A[0][j], A[1][j], A[1][i]])
        for a in A:
            bm.faces.new(a)
        m.piece(bm, noyer(), Matrix.Rotation(math.radians(90 * k), 4, "Z") @ Matrix.Translation((d, 0, 0)) @ Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
    return m.fini()


def pied_piece(r, k=1.0):
    """Pied des pièces : feutre, tore, doucine."""
    return [(r * 0.93, 0, True), (r, 0.0012), (r * 1.0, 0.0045 * k), (r * 0.93, 0.0068 * k, True), (r * 0.86, 0.0074 * k, True), (r * 0.88, 0.0095 * k), (r * 0.80, 0.0118 * k), (r * 0.56, 0.0165 * k)]


def collier(r, z, e=0.0016):
    return [(r * 0.62, z - e * 1.1, True), (r, z - e * 0.55), (r, z + e * 0.2), (r * 0.66, z + e * 0.9, True)]


def pion(b):
    b.piece(tour(adoucir(pied_piece(0.0165) + [(0.0060, 0.030)] + collier(0.0105, 0.0365) + [(0.0058, 0.0395, True), (0.0088, 0.0425), (0.0098, 0.0475), (0.0080, 0.0530), (0.0040, 0.0562), (0, 0.0568)], 0.0022), 28), b.bois)


def tour_echecs(b):
    import bmesh
    b.piece(tour(adoucir(pied_piece(0.0190) + [(0.0100, 0.030), (0.0098, 0.042)] + collier(0.0140, 0.0470) + [(0.0118, 0.0495), (0.0140, 0.0530, True), (0.0142, 0.0580, True), (0.0100, 0.0580, True), (0.0100, 0.0560, True), (0, 0.0560, True)], 0.0024), 32), b.bois)
    for k in range(6):  # créneaux
        bm = bmesh.new()
        n, V = 4, []
        for i in range(n + 1):
            a = (k / 6 + (i / n - 0.5) * 0.115) * math.tau
            V.append([bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for r, z in ((0.0101, 0.0572), (0.0141, 0.0572), (0.0142, 0.0640), (0.0101, 0.0640))])
        for p, q in zip(V, V[1:]):
            for i in range(4):
                bm.faces.new([p[i], p[(i + 1) % 4], q[(i + 1) % 4], q[i]])
        bm.faces.new(V[0])
        bm.faces.new(V[-1])
        b.piece(bm, b.bois)


def fou(b):
    b.piece(tour(adoucir(pied_piece(0.0185) + [(0.0070, 0.034), (0.0062, 0.048)] + collier(0.0118, 0.0535) + collier(0.0092, 0.0570, 0.0012) + [(0.0068, 0.0590, True), (0.0098, 0.0640), (0.0102, 0.0690), (0.0078, 0.0765), (0.0038, 0.0815), (0.0024, 0.0826, True), (0.0036, 0.0848), (0.0026, 0.0872), (0, 0.0880)], 0.0022), 28), b.bois)
    # l'entaille de la mitre
    b.entaille(Matrix.Translation((0.0062, 0, 0.0748)) @ Matrix.Rotation(math.radians(38), 4, "Y"), (0.014, 0.03, 0.0017))


def dame(b):
    P = pied_piece(0.0210, 1.1) + [(0.0080, 0.040), (0.0068, 0.058)] + collier(0.0135, 0.0645) + collier(0.0105, 0.0680, 0.0012) + [(0.0072, 0.0705, True), (0.0086, 0.0780), (0.0126, 0.0880), (0.0132, 0.0895, True), (0.0112, 0.0898, True), (0.0088, 0.0880, True), (0.0060, 0.0915), (0.0032, 0.0930, True), (0.0040, 0.0955), (0.0028, 0.0980), (0, 0.0988)]
    b.piece(tour(adoucir(P, 0.0023), 36), b.bois)
    for k in range(9):  # couronne à pointes
        a = k / 9 * math.tau
        b.entaille(Matrix.Translation((math.cos(a) * 0.0128, math.sin(a) * 0.0128, 0.0915)) @ Matrix.Rotation(a, 4, "Z") @ Matrix.Rotation(math.radians(90), 4, "Y"), 0.0031)


def roi(b):
    P = pied_piece(0.0220, 1.15) + [(0.0086, 0.044), (0.0074, 0.064)] + collier(0.0145, 0.0710) + collier(0.0112, 0.0745, 0.0012) + [(0.0078, 0.0770, True), (0.0092, 0.0850), (0.0126, 0.0955), (0.0130, 0.0970, True), (0.0120, 0.0980, True), (0.0080, 0.1005), (0.0034, 0.1018, True), (0.0030, 0.1032, True), (0, 0.1034)]
    b.piece(tour(adoucir(P, 0.0024), 36), b.bois)
    C = [(-0.0014, 0.0), (-0.0011, 0.0042), (-0.0056, 0.0034), (-0.0056, 0.0086), (-0.0011, 0.0078), (-0.0024, 0.0132), (0.0024, 0.0132), (0.0011, 0.0078), (0.0056, 0.0086), (0.0056, 0.0034), (0.0011, 0.0042), (0.0014, 0.0)]
    b.piece(contour(C, 0.0034, 0.0005, 2), b.bois, Matrix.Translation((0, 0, 0.1024)))


def cavalier(b):
    """Tête de cheval sculptée : une silhouette gonflée, puis la crinière, l'œil, le naseau, la bouche et la ganache au ciseau.
    Regarde vers −Y (l'avant)."""
    import bmesh
    import bpy
    import numpy as np
    b.piece(tour(adoucir(pied_piece(0.0195) + collier(0.0150, 0.0200) + [(0.0118, 0.0225, True), (0, 0.0225, True)], 0.0022), 30), b.bois)
    # contour (avant x > 0, hauteur z), en mm, au-dessus du pied
    K = [(-10.5, 20.5), (-12.2, 27), (-13.2, 35), (-12.6, 44), (-10.2, 53), (-6.2, 60.5), (-2.4, 64.8), (-0.6, 70.8), (1.2, 71.2), (2.0, 66.2), (4.6, 64.0), (7.4, 60.2), (10.8, 55.4), (14.6, 50.4),
         (16.8, 46.8), (17.0, 43.4), (15.2, 41.2), (12.6, 40.6), (10.4, 41.6), (8.0, 43.4), (5.0, 43.8), (3.2, 42.4), (3.6, 39.4), (6.2, 35.0), (8.8, 30.0), (10.4, 25.0), (10.8, 20.5)]
    pts = np.array(adoucir([(x + 40, z) for x, z in K] + [(K[0][0] + 40, K[0][1])], 1.2)) - np.array([40, 0])
    p = 0.42
    gx, gz = np.arange(-15, 19, p), np.arange(20.0, 73, p)
    X, Z = np.meshgrid(gx, gz, indexing="ij")
    a, c = pts[:-1], pts[1:]
    dd = np.full(X.shape, 1e9)
    dans = np.zeros(X.shape, bool)
    for (x0, z0), (x1, z1) in zip(a, c):
        dx, dz = x1 - x0, z1 - z0
        t = np.clip(((X - x0) * dx + (Z - z0) * dz) / max(dx * dx + dz * dz, 1e-9), 0, 1)
        dd = np.minimum(dd, np.hypot(X - x0 - t * dx, Z - z0 - t * dz))
        if dz:
            dans ^= ((z0 > Z) != (z1 > Z)) & (X < dx * (Z - z0) / dz + x0)
    # demi-épaisseur : large au poitrail, fine au chanfrein
    larg = np.interp(Z, [20, 30, 40, 48, 56, 64, 71], [10.0, 8.6, 7.4, 7.2, 6.4, 4.6, 2.4]) * np.interp(X, [-13, -6, 4, 10, 17], [0.62, 0.95, 1.0, 0.80, 0.62])
    ray = np.minimum(larg * 0.85, 6.0)
    q = np.clip(dd / ray, 0, 1)
    H = larg * np.sqrt(np.clip(1 - (1 - q) ** 2, 0, 1))
    trait = lambda P, l: min_dist(X, Z, P, np) / l
    creuse = lambda P, l, pr: pr * np.exp(-trait(P, l) ** 2)
    H -= creuse([(14.8, 44.0), (11.5, 45.0), (9.4, 46.6)], 0.55, 1.0)  # bouche
    H -= creuse([(14.6, 47.6), (13.8, 48.4)], 0.75, 1.3)  # naseau
    H += creuse([(7.0, 55.2), (4.6, 56.6)], 1.0, 1.0)  # arcade
    H -= creuse([(6.7, 53.6), (4.4, 54.4)], 0.6, 1.1)  # œil
    H += creuse([(5.6, 53.9)], 0.75, 0.9)
    H -= creuse([(8.6, 47.6), (5.4, 45.8), (2.0, 46.4), (0.0, 50.0), (0.6, 54.6)], 0.8, 0.95)  # ganache
    H -= creuse([(0.4, 68.8), (0.4, 65.5)], 0.7, 1.0)  # oreille
    H -= creuse([(-1.6, 62.0), (-5.6, 55.0), (-7.6, 46.0), (-7.4, 36.0), (-5.6, 25.0)], 0.7, 1.4)  # bord de la crinière
    cr = [(-1.6, 62.0), (-5.6, 55.0), (-7.6, 46.0), (-7.4, 36.0), (-5.6, 25.0)]
    cote = X < np.interp(Z, [25, 36, 46, 55, 62], [-5.6, -7.4, -7.6, -5.6, -1.6])
    H += np.where(cote, 0.75 * np.sin((Z * 1.0 + X * 0.9) * 1.9) * np.clip(dd / 2, 0, 1), 0)  # mèches
    H = np.maximum(H, 0.25)
    bm = bmesh.new()
    I = {}
    som = dans.copy()
    som[1:, :] |= dans[:-1, :]
    som[:, 1:] |= dans[:, :-1]
    som[1:, 1:] |= dans[:-1, :-1]
    for s in (1, -1):
        for i, j in zip(*np.nonzero(som)):
            I[s, i, j] = bm.verts.new((s * (H[i, j] if dans[i, j] else 0.25) / 1000, -X[i, j] / 1000, Z[i, j] / 1000))
        for i, j in zip(*np.nonzero(dans)):
            if (s, i + 1, j) in I and (s, i, j + 1) in I and (s, i + 1, j + 1) in I:
                f = [I[s, i, j], I[s, i + 1, j], I[s, i + 1, j + 1], I[s, i, j + 1]]
                bm.faces.new(f if s > 0 else f[::-1])
    bmesh.ops.bridge_loops(bm, edges=[e for e in bm.edges if e.is_boundary]) if False else None
    bord = [e for e in bm.edges if e.is_boundary]
    par = {}
    for (s, i, j), v in I.items():
        par[v] = (s, i, j)
    for e in bord:
        (s, i, j), (_, k, l) = par[e.verts[0]], par[e.verts[1]]
        if s > 0:
            bm.faces.new([I[1, i, j], I[1, k, l], I[-1, k, l], I[-1, i, j]])
    for _ in range(3):
        bmesh.ops.smooth_vert(bm, verts=bm.verts[:], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new("tete")
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new("tete", me)
    T.sc.collection.objects.link(o)
    d = o.modifiers.new("d", "DECIMATE")
    d.ratio = min(1.0, (1300 if T.LEGER[0] else 2600) / (len(me.polygons) * 2))
    bpy.context.view_layer.update()
    me2 = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    bm = bmesh.new()
    bm.from_mesh(me2)
    b.piece(bm, b.bois)


def min_dist(X, Z, P, np):
    if len(P) == 1:
        return np.hypot(X - P[0][0], Z - P[0][1])
    d = np.full(X.shape, 1e9)
    for (x0, z0), (x1, z1) in zip(P, P[1:]):
        dx, dz = x1 - x0, z1 - z0
        t = np.clip(((X - x0) * dx + (Z - z0) * dz) / (dx * dx + dz * dz), 0, 1)
        d = np.minimum(d, np.hypot(X - x0 - t * dx, Z - z0 - t * dz))
    return d


class Piece(Meuble):
    """Pièce d'échecs : une seule bille de bois, entailles comprises (booléens)."""

    def __init__(self, nom, bois_):
        super().__init__(nom)
        self.bois, self.coupes = bois_, []

    def entaille(self, place, taille):
        self.coupes.append((place, taille))

    def fini(self, angle=42):
        import bmesh
        import bpy
        T._n[0] += 1
        for o in self.pieces:  # le même numéro : le fil du bois traverse toute la pièce
            o.data.attributes["piece"].data.foreach_set("value", [float(T._n[0])] * len(o.data.vertices))
        for place, t in self.coupes:
            bm = bmesh.new()
            if isinstance(t, float):
                bmesh.ops.create_cone(bm, cap_ends=True, segments=14, radius1=t, radius2=t, depth=0.02)
            else:
                bmesh.ops.create_cube(bm, size=1)
                bmesh.ops.scale(bm, verts=bm.verts[:], vec=t)
            bm.transform(place)
            me = bpy.data.meshes.new("coupe")
            bm.to_mesh(me)
            me.materials.append(self.bois)
            c = bpy.data.objects.new("coupe", me)
            T.sc.collection.objects.link(c)
            k = self.pieces[0].modifiers.new("b", "BOOLEAN")
            k.object, k.operation, k.solver = c, "DIFFERENCE", "EXACT"
            bpy.context.view_layer.objects.active = self.pieces[0]
            bpy.ops.object.modifier_apply(modifier=k.name)
            bpy.data.objects.remove(c)
        o = super().fini(angle)
        # les faces taillées prennent leur place dans la bille
        a = o.data.attributes["local"].data
        for v in o.data.vertices:
            a[v.index].vector = v.co
        n = o.data.attributes["piece"].data
        n.foreach_set("value", [float(T._n[0])] * len(n))
        return o


PIECES = {"P": pion, "T": tour_echecs, "C": cavalier, "F": fou, "D": dame, "R": roi}


def piece(cle, camp):
    b = Piece(f"{cle}{camp}", ebene() if camp else buis())
    PIECES[cle](b)
    return b.fini(40)


# ---------------------------------------------------------------- porte d'entrée
PORTE_L, PORTE_H = 1.55, 2.31  # vantail ; origine au pied de la charnière, la rue du côté −Y (src/essais/bar/porte.js)
vieux = lambda: mat("vieux", lambda: M.bois("vieux", cerne=0.0044, usure=1.5, vernis=0.12, fentes=1.7, grave=1.2))


def anneau(R, r, n=20, k=8):
    """tore couché dans le plan XZ"""
    import bmesh
    bm = bmesh.new()
    v = [[bm.verts.new(((R + r * math.cos(b)) * math.cos(a), r * math.sin(b), (R + r * math.cos(b)) * math.sin(a))) for b in (2 * math.pi * j / k for j in range(k))] for a in (2 * math.pi * i / n for i in range(n))]
    for i in range(n):
        for j in range(k):
            bm.faces.new((v[i][j], v[(i + 1) % n][j], v[(i + 1) % n][(j + 1) % k], v[i][(j + 1) % k]))
    return bm


def porte():
    """Vieille porte à lames, barres et écharpe au dos, pentures forgées, clous, anneau ; le bas est rongé, une lame est rapiécée."""
    import random
    al = random.Random(7)
    m = Meuble("porte")
    parts = [1.05, 0.92, 1.18, 0.85, 1.1, 0.96, 1.02, 0.9]
    x, tot, ep = 0.0, sum(parts), 0.046
    for k, p in enumerate(parts):
        l = PORTE_L * p / tot
        jeu = (0.002, 0.003, 0.006, 0.0025, 0.007, 0.003, 0.0025, 0.002)[k]
        a, b = x + jeu, x + l - jeu
        c = (a + b) / 2
        n = 9
        ronge = (0.012, 0.03, 0.05, 0.02, 0.035, 0.075, 0.03, 0.055)[k]
        bas = [(a + (b - a) * i / n - c, 0.025 + ronge * al.random() ** 1.6 + (0.03 if k == 5 and 3 < i < 7 else 0)) for i in range(n + 1)]
        haut = [(b - c, PORTE_H - al.random() * 0.006), (a - c, PORTE_H - al.random() * 0.006)]
        if k == 7:  # angle haut éclaté, côté serrure
            haut = [(b - c, PORTE_H - 0.10), (b - c - 0.02, PORTE_H - 0.045), (b - c - 0.05, PORTE_H - 0.03), (b - c - 0.07, PORTE_H), (a - c, PORTE_H)]
        bm = contour(bas + haut, ep, 0.005)
        voile = (al.random() - 0.5) * 0.010
        deformer(bm, lambda X, Y, Z: (X, Y + (X / l) ** 2 * 0.010 + voile * (Z / PORTE_H - 0.5), Z))
        m.piece(bm, vieux(), Matrix.Translation((c, (al.random() - 0.5) * 0.006, 0)))
        x += l
    cou = lambda dx, y, z, s=1: clou(m, dx, y, z, (0, -s, 0), 0.011)
    B = Matrix.Rotation(math.radians(90), 4, "Y")
    for z in (0.34, 1.16, 1.98):  # barres du dos
        m.piece(bloc(0.15, 0.036, PORTE_L - 0.09, 0.006), vieux(), Matrix.Translation((PORTE_L / 2, ep / 2 + 0.019, z)) @ B)
    for z0, z1 in ((0.42, 1.08), (1.24, 1.90)):  # écharpes : du bas, côté charnières, vers le haut
        d = Vector((PORTE_L - 0.26, 0, z1 - z0))
        m.piece(bloc(0.12, 0.034, d.length, 0.006), vieux(), Matrix.Translation((PORTE_L / 2, ep / 2 + 0.0185, (z0 + z1) / 2)) @ Matrix.Rotation(math.atan2(d.x, d.z), 4, "Y"))
    # pièce clouée en travers d'une fente, un peu de guingois
    m.piece(bloc(0.115, 0.020, 0.50, 0.004), vieux(), Matrix.Translation((0.98, -ep / 2 - 0.013, 0.735)) @ Matrix.Rotation(math.radians(86), 4, "Y"))
    for dx in (-0.21, -0.17, 0.19, 0.22):
        cou(0.98 + dx, -ep / 2 - 0.022, 0.735 + dx * 0.07 + (0.025 if dx in (-0.17, 0.22) else -0.02))
    # pentures : langue effilée, renflée, en fer de lance
    for z, L in ((0.34, 1.16), (1.98, 1.22)):
        H = [(-0.012, 0.036), (0.10, 0.034), (0.18, 0.026), (0.30, 0.024), (0.40, 0.032), (0.50, 0.022), (L - 0.30, 0.018), (L - 0.20, 0.017), (L - 0.15, 0.040), (L - 0.09, 0.030), (L, 0.002)]
        m.piece(contour([(a, -h) for a, h in H] + [(a, h) for a, h in H[::-1]], 0.008, 0.0022), fer(), Matrix.Translation((0, -ep / 2 - 0.008, z)))
        m.piece(tour([(0, -0.062), (0.017, -0.060), (0.017, 0.060), (0, 0.062)], 12), fer(), Matrix.Translation((-0.012, -ep / 2 - 0.004, z)))
        for a in (0.05, 0.14, 0.40, 0.62, 0.84, L - 0.14):
            cou(a, -ep / 2 - 0.0125, z + (0.010 if a in (0.05, 0.40) else -0.004))
    # clous des barres, deux par lame, quelques-uns perdus
    for z in (0.30, 0.385, 1.115, 1.20, 1.94, 2.02):
        x = 0.0
        for k, p in enumerate(parts):
            l = PORTE_L * p / tot
            if z in (1.115, 1.20) or k % 2 == (0 if z in (0.30, 1.94) else 1):
                if al.random() > 0.12 and not (abs(z - 0.34) < 0.05 and k < 6) and not (abs(z - 1.98) < 0.05 and k < 6):
                    cou(x + l * (0.3 + 0.4 * al.random()), -ep / 2 - 0.003, z + al.random() * 0.012)
            x += l
    # platine, anneau et entrée de serrure, côté qui s'ouvre
    xs = PORTE_L - 0.135
    m.piece(contour([(-0.042, -0.12), (0.042, -0.12), (0.052, -0.06), (0.040, 0.0), (0.052, 0.06), (0.042, 0.12), (0.0, 0.155), (-0.042, 0.12), (-0.052, 0.06), (-0.040, 0.0), (-0.052, -0.06)], 0.007, 0.002), fer(), Matrix.Translation((xs, -ep / 2 - 0.007, 1.06)))
    m.piece(tour([(0, 0), (0.026, 0.002), (0.022, 0.014), (0.012, 0.022), (0.013, 0.036), (0, 0.040)], 14), fer(), Matrix.Translation((xs, -ep / 2 - 0.009, 1.105)) @ Vector((0, -1, 0)).to_track_quat("Z", "Y").to_matrix().to_4x4())
    m.piece(anneau(0.062, 0.0078), fer(), Matrix.Translation((xs, -ep / 2 - 0.034, 1.050)) @ Matrix.Rotation(math.radians(-7), 4, "X"))
    m.piece(bloc(0.012, 0.004, 0.034, 0.001), chevilles(), Matrix.Translation((xs, -ep / 2 - 0.0115, 0.975)))
    for sx in (-1, 1):
        for z in (0.955, 1.165):
            cou(xs + sx * 0.032, -ep / 2 - 0.0105, z)
    # au dos : le verrou, tordu
    m.piece(bloc(0.10, 0.010, 0.15, 0.003), fer(), Matrix.Translation((xs + 0.02, ep / 2 + 0.005, 1.06)) @ B)
    m.piece(tour([(0, 0), (0.011, 0.002), (0.011, 0.20), (0, 0.202)], 10), fer(), entre((xs - 0.08, ep / 2 + 0.018, 1.052), (xs + 0.12, ep / 2 + 0.022, 1.075)))
    return m.fini()


def porte_cadre():
    """Dormant : deux montants et un linteau ; même origine que la porte."""
    m = Meuble("porte_cadre")
    e, p = 0.070, 0.17
    for x in (-0.004 - e / 2, PORTE_L + 0.004 + e / 2):
        m.piece(bloc(e, p, PORTE_H + 0.012, 0.007, coupes=5), vieux(), Matrix.Translation((x, 0.02, (PORTE_H + 0.012) / 2)))
    m.piece(bloc(0.072, p + 0.012, PORTE_L + 2 * e + 0.006, 0.007), vieux(), Matrix.Translation((PORTE_L / 2, 0.02, PORTE_H + 0.050)) @ Matrix.Rotation(math.radians(90), 4, "Y"))
    # gâche arrachée
    m.piece(bloc(0.006, 0.05, 0.13, 0.0015), fer(), Matrix.Translation((PORTE_L + 0.001, 0.05, 1.06)) @ Matrix.Rotation(math.radians(5), 4, "Y"))
    for z in (0.34, 1.98):
        m.piece(bloc(0.05, 0.010, 0.13, 0.002), fer(), Matrix.Translation((-0.036, -0.068, z)))
        for dz in (-0.04, 0.04):
            clou(m, -0.036, -0.073, z + dz, (0, -1, 0), 0.010)
    return m.fini()


OBJETS = {
    "porte": (porte, 1.55), "porte_cadre": (porte_cadre, 1.55),
    "table": (table, 1.0), "table_haute": (table_haute, 1.25), "table_echecs": (table_echecs, 1.0), "chaise": (chaise, 1.0),
    "tabouret": (lambda: tabouret(0.74, "tabouret"), 0.9), "tabouret_bas": (lambda: tabouret(0.44, "tabouret_bas"), 0.7),
    "pinte": (pinte, 0.17), "cible": (cible, 0.5), "flechette": (flechette, 0.14), "echiquier": (echiquier, 0.6),
    **{f"{k}{c}": ((lambda k=k, c=c: piece(k, c)), 0.11) for k in PIECES for c in (0, 1)},
}


def scene_echecs():
    """Échiquier et pièces en place, pour juger l'ensemble."""
    echiquier()
    rang = "TCFDRFCT"
    for c in range(8):
        for camp in (0, 1):
            for r, cle in ((0, rang[c]), (1, "P")):
                nom = f"{cle}{camp}"
                import bpy
                src = bpy.data.objects.get(nom) or piece(cle, camp)
                o = src if not src.get("pose") else bpy.data.objects.new(nom, src.data)
                if src.get("pose"):
                    T.sc.collection.objects.link(o)
                src["pose"] = True
                y = (r - 3.5) if not camp else (3.5 - r)
                o.location = ((c - 3.5) * CASE, y * CASE, 0.024)
                o.rotation_euler = (0, 0, 0 if camp else math.pi)


def scene_jeu(dos, ech, cote):
    """Les fichiers du jeu (images cuites, versions allégées) remontés ensemble : contrôle de la cuisson. La pinte reste celle de Blender."""
    import bpy
    for lot in ("tables", "sieges", "jeux"):
        bpy.ops.import_scene.gltf(filepath=os.path.abspath(f"public/modeles/bar/{lot}.glb"))
    src = {o.name: o for o in bpy.data.objects if o.type == "MESH"}
    print("LOT lu", sorted((k, [round(x, 3) for x in o.dimensions]) for k, o in src.items()))
    for o in src.values():
        o.rotation_mode = "XYZ"
        o.location.x = 60
    P = pinte()
    P.location.x = 60

    def met(o, x, y, z=0, cap=0, incl=0):
        q = o.copy()
        q.location, q.rotation_euler = (x, y, z), (math.radians(incl), 0, math.radians(cap))
        T.sc.collection.objects.link(q)

    met(src["table"], 0, 0, 0, 24)
    for x, y, c in ((-0.72, -0.12, 98), (0.70, -0.20, -104), (0.12, 0.74, 176)):
        met(src["chaise"], x, y, 0, c)
    for x, y, c in ((-0.17, -0.10, 20), (0.20, -0.12, 200), (0.13, 0.22, 90)):
        met(P, x, y, 0.7405, c)
    met(src["tabouret"], -1.30, 1.05, 0, 30)
    met(src["table_haute"], -1.95, 1.45, 0, 10)
    met(P, -1.88, 1.36, 1.061, 0)
    X, Y = 1.75, 0.75
    met(src["table_echecs"], X, Y)
    met(src["echiquier"], X, Y, 0.72)
    met(src["tabouret_bas"], X - 0.10, Y - 0.72, 0, 15)
    for c in range(8):
        for camp in (0, 1):
            for r, cle in ((0, "TCFDRFCT"[c]), (1, "P")):
                y = (r - 3.5) if not camp else (3.5 - r)
                met(src[f"{cle}{camp}"], X + (c - 3.5) * CASE, Y + y * CASE, 0.744, 0 if camp else 180)
    met(src["cible"], -0.35, 2.36, 1.73)
    for x, z, c in ((0.004, 0.102, 4), (-0.03, 0.06, -5), (0.05, 0.02, 7)):
        met(src["flechette"], -0.35 + x, 2.36 - 0.038 - 0.055, 1.73 + z, 180 + c, 5)
    import salle
    salle.salle()
    if "large" in VUES:
        T.rendu(f"{dos}/scene.png", (0.55, -3.55, 1.72), (-0.05, 0.55, 0.80), 30, ech, cote * 3 // 2, cote)
    if "fenetre" in VUES:
        T.rendu(f"{dos}/scene-fenetre.png", (2.0, 0.9, 1.5), (-1.0, -2.2, 1.2), 24, ech, cote * 3 // 2, cote)
    if "pres" in VUES:
        T.rendu(f"{dos}/scene-pres.png", (-0.52, -0.62, 0.98), (-0.09, -0.05, 0.808), 68, ech, cote * 3 // 2, cote, 11)


VUES = ["large", "pres"]


if __name__ == "__main__":
    ARG = sys.argv[sys.argv.index("--") + 1:]
    DOS, ORDRE, NOMS = ARG[0], ARG[1], [a for a in ARG[2:] if "=" not in a]
    opt = dict(a.split("=") for a in ARG[2:] if "=" in a)
    ech, cote = int(opt.get("ech", 40)), int(opt.get("cote", 900))
    if ORDRE == "rendus":
        for nom in NOMS:
            T.ouvrir()
            _mat.clear()
            if nom == "scene":
                VUES = opt.get("vues", "large,pres").split(",")
                T.CADRE[0] = [float(x) for x in opt["cadre"].split(",")] if "cadre" in opt else None
                scene_jeu(DOS, ech, cote)
                continue
            if nom == "echecs":
                scene_echecs()
                T.studio(0.6)
                T.rendu(f"{DOS}/echecs.png", (-0.50, -0.95, 0.62), (0, -0.01, 0.02), 62, ech, cote, cote)
                T.rendu(f"{DOS}/echecs-pres.png", (-0.33, -0.50, 0.17), (-0.05, -0.22, 0.055), 60, ech, cote, cote, 5.6)
                continue
            f, k = OBJETS[nom]
            o = f()
            if nom == "cible":
                T.studio(0.6, True)
                o.location.z = 0.30
                T.rendu(f"{DOS}/cible.png", (-0.34, -1.25, 0.42), (0, 0, 0.30), 72, ech, cote, cote)
                T.rendu(f"{DOS}/cible-pres.png", (-0.10, -0.33, 0.44), (0.012, -0.02, 0.385), 62, ech, cote, cote)
                continue
            T.studio(k)
            h = o.dimensions.z
            if nom == "pinte":  # le mur du fond éclairé : la bière s'allume
                T.lampe((0.0, 0.15, 0.55), (0, 0.75, 0.10), 0.3, 9.0, (1.0, 0.90, 0.74))
            if nom[0] == "C" and len(nom) == 2:
                o.rotation_euler = (0, 0, math.radians(-62))
            if nom == "flechette":
                o.location.z = 0.0125
                o.rotation_euler = (0, math.radians(45), math.radians(58))
                T.rendu(f"{DOS}/flechette.png", (-0.16, -0.30, 0.17), (0, 0, 0.008), 72, ech, cote, cote)
                continue
            T.rendu(f"{DOS}/{nom}.png", (-1.35 * k, -2.0 * k, h * 0.5 + (0.85 if k > 0.5 else 0.45) * k), (0, 0, h * 0.48), 62, ech, cote, cote)
            if "pres" in opt:
                T.rendu(f"{DOS}/{nom}-pres.png", (-0.42 * k, -0.62 * k, h + 0.30 * k), (0.02 * k, 0.0, h - 0.10 * k), 62, ech, cote, cote)

    if ORDRE == "jeu":
        import cuisson
        for lot in NOMS:
            T.ouvrir()
            T.LEGER[0] = True
            _mat.clear()
            BULLES = False
            cuisson.cuire(lot, OBJETS, DOS, int(opt.get("taille", 2048)))
