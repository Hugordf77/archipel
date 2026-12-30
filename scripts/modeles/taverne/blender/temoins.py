"""Pièces témoins de la taverne (étape 1, 25/12/2026) : lanterne, potence, chaînon, bougies, soucoupe, tonneau, tabouret rouge, bannière.
Cotes : docs/taverne/INVENTAIRE.md. Repère : celui de atelier.py (Z en haut, l'avant vers −Y)."""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

import atelier as T
import etoffes as E
import matieres as M
from atelier import Meuble, adoucir, bloc, deformer, entre, pose, tour
from objets import tour_creux

_mat = {}


def mat(cle, f):
    if cle not in _mat:
        _mat[cle] = f()
    return _mat[cle]


roux = lambda: mat("roux", lambda: M.bois("roux", cerne=0.0062, vernis=0.45, usure=1.1))
douelle = lambda: mat("douelle", lambda: M.bois("douelle", cerne=0.0058, vernis=0.38, usure=1.0))
fer = lambda: mat("fer", E.fer_bleu)
cage = lambda: mat("cage", lambda: E.fer_bleu("fer_cage", "85705f", "44352d", 0.45, 0.72, "c2a98c"))

COUCHE = Matrix.Rotation(math.radians(-90), 4, "X")
leger = lambda fin, jeu: jeu if T.LEGER[0] else fin


def vers(p, d):
    """Place une pièce tournée : base en p, axe vers d."""
    return Matrix.Translation(p) @ Vector(d).to_track_quat("Z", "Y").to_matrix().to_4x4()


def courber(o, f):
    """Déplace une pièce déjà posée : la matière garde le fil de la planche droite."""
    for v in o.data.vertices:
        v.co = Vector(f(*v.co))
    o.data.update()


def tige(m, P, r, matiere, n=8, k=5, ferme=False):
    """Barre ronde forgée le long des points P (courbe douce) ; r : rayon, ou fonction de la part parcourue."""
    P = [Vector(p) for p in P]
    N, k = len(P), leger(k, max(2, k - 2))
    C = []
    for i in range(N if ferme else N - 1):
        a, b, c, d = (P[(i + j) % N] if ferme else P[min(max(i + j, 0), N - 1)] for j in (-1, 0, 1, 2))
        for q in range(k):
            t = q / k
            C.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    if not ferme:
        C.append(P[-1])
    n = leger(n, max(5, n - 2))
    bm, L = bmesh.new(), []
    u = None
    for i, c in enumerate(C):
        a, b = (C[i - 1] if i or ferme else c), (C[(i + 1) % len(C)] if i + 1 < len(C) or ferme else c)
        d = (b - a).normalized()
        u = (u - d * u.dot(d)).normalized() if u else d.orthogonal().normalized()
        w = d.cross(u)
        rr = r(i / max(1, len(C) - 1)) if callable(r) else r
        L.append([bm.verts.new(c + (u * math.cos(q / n * math.tau) + w * math.sin(q / n * math.tau)) * rr) for q in range(n)])
    for p, q in zip(L, L[1:] + (L[:1] if ferme else [])):
        # anneau fermé : le raccord cherche le décalage le plus court
        s = min(range(n), key=lambda s: (p[0].co - q[s].co).length) if ferme and q is L[0] else 0
        for j in range(n):
            bm.faces.new([p[j], p[(j + 1) % n], q[(j + 1 + s) % n], q[(j + s) % n]])
    if not ferme:
        bm.faces.new(L[0])
        bm.faces.new(L[-1])
    return m.piece(bm, matiere)


def rivet(m, p, d, r, matiere, n=8):
    prof = [(r, -0.001), (r * 0.78, r * 0.50), (0, r * 0.74)] if T.LEGER[0] else [(r, -0.002), (r * 0.92, r * 0.30), (r * 0.5, r * 0.62), (0, r * 0.72)]
    m.piece(tour(prof, leger(n, 9)), matiere, vers(p, d))


# ---------------------------------------------------------------- lanterne
VZ = (-0.385, -0.205)  # bas et haut du verre
VR = (0.092, 0.118)  # rayons (aux angles)


def pan(r0, r1, z0, z1, n=6):
    """Pyramide tronquée ouverte à n pans, un pan vers l'avant."""
    bm = bmesh.new()
    A = [math.radians(-90 + 180 / n + 360 / n * k) for k in range(n)]
    L = [[bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for a in A] for r, z in ((r0, z0), (r1, z1))]
    for k in range(n):
        bm.faces.new([L[0][k], L[0][(k + 1) % n], L[1][(k + 1) % n], L[1][k]])
    return bm


def hexa(profil):
    """Profil tourné à six pans, un pan vers l'avant."""
    bm = bmesh.new()
    A = [math.radians(-60 + 60 * k) for k in range(6)]
    L = [[bm.verts.new((0, 0, z))] if r < 1e-6 else [bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for a in A] for r, z in profil]
    for p, q in zip(L, L[1:]):
        for k in range(6):
            f = list(dict.fromkeys([p[k % len(p)], p[(k + 1) % len(p)], q[(k + 1) % len(q)], q[k % len(q)]]))
            if len(f) > 2:
                bm.faces.new(f)
    for b in (L[0], L[-1]):
        if len(b) > 2:
            bm.faces.new(b)
    return bm


def lanterne(verre=True):
    """Origine en haut de l'anneau ; le corps pend. Le verre est une pièce à part (lueur calculée)."""
    m = Meuble("lanterne")
    c = cage()
    # anneau, col torsadé
    tige(m, [(0.021 * math.cos(a), 0, -0.024 + 0.024 * math.sin(a)) for a in (k / 8 * math.tau for k in range(8))], 0.0052, c, 8, 3, True)
    m.piece(tour(adoucir([(0.007, -0.043, True), (0.016, -0.052), (0.009, -0.062, True), (0.020, -0.070), (0.024, -0.082, True)][::-1], 0.006), 12), c)
    # toit en cloche : creux au milieu, bord roulé
    prof = [(0.018, -0.072), (0.026, -0.086), (0.040, -0.104), (0.062, -0.126), (0.092, -0.150), (0.126, -0.172), (0.137, -0.180), (0.1425, -0.189), (0.1400, -0.199), (0.131, -0.203), (0.114, -0.203)]
    m.piece(hexa(prof[::-1]), c, lisse=True)
    A = [math.radians(-60 + 60 * k) for k in range(6)]
    for a in A:  # arêtiers forgés, posés sur les plis du toit
        tige(m, [(r * math.cos(a), r * math.sin(a), z + 0.001) for r, z in ((0.022, -0.078), (0.041, -0.103), (0.093, -0.149), (0.137, -0.180), (0.1425, -0.189), (0.1405, -0.198))], lambda t: 0.0040 + 0.0022 * t, c, 6, 3)
    # montants, un par angle, et cadres du verre
    for a in A:
        d = Vector((math.cos(a), math.sin(a), 0))
        p, q = d * (VR[0] + 0.001) + Vector((0, 0, VZ[0] - 0.004)), d * (VR[1] + 0.001) + Vector((0, 0, VZ[1] + 0.006))
        g = (q - p)
        x = Vector((-d.y, d.x, 0))
        R = Matrix((x, d, g.normalized())).transposed().to_4x4()
        m.piece(bloc(0.0125, 0.0115, g.length, 0.0026), c, Matrix.Translation((p + q) / 2) @ R)
    for r, z, h in ((VR[0] + 0.004, VZ[0] + 0.004, 0.012), (VR[1] + 0.003, VZ[1] - 0.003, 0.011)):
        bm = hexa([(r - 0.007, z - h / 2), (r + 0.003, z - h / 2), (r + 0.0045, z), (r + 0.003, z + h / 2), (r - 0.007, z + h / 2)])
        m.piece(bm, c)
    # fond en coupelle, bouton pendant
    m.piece(hexa([(0.020, -0.430), (0.050, -0.421), (0.088, -0.406), (0.109, -0.397), (0.112, -0.391), (0.108, -0.385), (0.084, -0.385)]), c)
    m.piece(tour(adoucir([(0.0, -0.472, True), (0.008, -0.468), (0.0125, -0.458), (0.0080, -0.447), (0.0075, -0.441, True), (0.017, -0.434), (0.024, -0.424, True)], 0.006), 12), c)
    # tête de rivet au pied de chaque montant
    for a in A:
        d = Vector((math.cos(a), math.sin(a), 0))
        rivet(m, d * 0.1085 + Vector((0, 0, -0.391)), d, 0.0045, c, 6)
    o = m.fini(38)
    if verre:
        v = lanterne_verre()
        v.parent = o
    return o


def lanterne_verre():
    m = Meuble("lanterne_verre")
    m.piece(pan(VR[0], VR[1], *VZ), mat("verre", E.verre_ambre), lisse=False)
    return m.fini(5)


def chainon():
    """Deux maillons croisés, à répéter tous les 0,104 m vers le haut ; origine en bas."""
    m = Meuble("chainon")
    for k in range(2):
        z = 0.026 + 0.052 * k
        P = [(0.0135, -0.018), (0.0145, 0.0), (0.0135, 0.018), (0.0, 0.0315), (-0.0135, 0.018), (-0.0145, 0.0), (-0.0135, -0.018), (0.0, -0.0315)]
        tige(m, [((x, 0, z + h) if k else (0, x, z + h)) for x, h in P], 0.0046, cage(), 8, 3, True)
    return m.fini(60)


PORTEE = 0.27


def potence():
    """Bras de fer : platine rivetée au mur (y = 0, le mur derrière), bras cintré, volute et crochet. Origine à la platine ; la lanterne
    s'accroche en (0, −PORTEE, 0)."""
    m = Meuble("potence")
    c = cage()
    m.piece(bloc(0.052, 0.012, 0.250, 0.004), c, pose(0, -0.006, -0.060))
    for z in (0.040, -0.160):
        rivet(m, (0, -0.012, z), (0, -1, 0), 0.010, c, 9)
    tige(m, [(0, -0.008, 0.030), (0, -0.070, 0.062), (0, -0.170, 0.068), (0, -0.250, 0.052), (0, -PORTEE - 0.018, 0.022), (0, -PORTEE - 0.012, -0.006), (0, -PORTEE + 0.004, -0.006), (0, -PORTEE + 0.012, 0.010)], lambda t: 0.0095 - 0.0035 * t, c, 8, 4)
    tige(m, [(0, -0.008, -0.135), (0, -0.065, -0.105), (0, -0.125, -0.030), (0, -0.165, 0.030), (0, -0.196, 0.064)], lambda t: 0.0075, c, 8, 4)
    tige(m, [(0, -0.116, -0.040), (0, -0.140, -0.052), (0, -0.160, -0.036), (0, -0.152, -0.016), (0, -0.138, -0.022)], lambda t: 0.0062 - 0.002 * t, c, 6, 4)
    return m.fini(45)


# ---------------------------------------------------------------- bougies
FLAMME = 0.066


def bougie(H, nom, R=0.0375, graine=1, soucoupe=False, feu=False):
    """Cire épaisse : bord fondu d'un côté, cuvette, coulures. Origine au pied de la cire (dessous de la soucoupe s'il y en a une)."""
    rd = random.Random(graine)
    m = Meuble(nom)
    n = leger(48, 24)
    base = 0.010 if soucoupe else 0.0
    prof = [(R * 0.985, 0, True), (R * 1.01, 0.004)] + [(R * (1.0 - 0.012 * t), 0.004 + (H - 0.014) * t) for t in (k / leger(8, 5) for k in range(1, leger(8, 5) + 1))]
    prof += [(R * 0.968, H - 0.0040), (R * 0.915, H - 0.0005), (R * 0.82, H - 0.0010), (R * 0.70, H - 0.0062), (R * 0.40, H - 0.0082), (R * 0.12, H - 0.0080), (0, H - 0.0078)]
    bm = tour([p[:2] for p in prof], round(n / 0.7) if T.LEGER[0] else n)
    # coulures : (angle, largeur, longueur, épaisseur)
    G = [(rd.uniform(0, math.tau), rd.uniform(0.16, 0.26), H * rd.uniform(0.35, 0.80), rd.uniform(0.0022, 0.0040)) for _ in range(4)]
    creux = rd.uniform(0, math.tau)

    def fond(x, y, z):
        r, a = math.hypot(x, y), math.atan2(y, x)
        k = max(0.0, min(1.0, z / H))
        if r > 1e-5:
            q = 1 + 0.018 * noise.noise((x * 30, y * 30, z * 12 + graine))
            e = 0.0
            for ga, gl, gh, ge in G:
                da = math.atan2(math.sin(a - ga), math.cos(a - ga))
                bas = H - gh
                h = max(0.0, min(1.0, (z - bas + 0.006) / 0.010))
                goutte = 1 + 0.8 * math.exp(-((z - bas - 0.004) / 0.006) ** 2)
                e += ge * goutte * h * math.exp(-(da / gl) ** 2) * (r / R) ** 6
            r2 = r * q + e
            x, y = x * r2 / r, y * r2 / r
        # la flamme a mangé un côté du bord
        z -= 0.0060 * k ** 14 * (0.5 + 0.5 * math.cos(a - creux)) * min(1.0, r / R * 1.4)
        return x, y, z + 0.0

    # la matière compte les hauteurs depuis le haut de la cire
    deformer(bm, lambda x, y, z: (*fond(x, y, z)[:2], fond(x, y, z)[2] - H))
    m.piece(bm, mat("cire", E.cire), pose(0, 0, H + base))
    m.piece(tour([(0.0026, 0), (0.0024, 0.009), (0.0030, 0.0135), (0.0, 0.0160)], 8), mat("meche", E.meche), pose(0.0004, 0, H + base - 0.0085, 4, 6))
    if soucoupe:
        prof = [(0.0, 0.0030), (0.036, 0.0030), (0.039, 0.0), (0.0435, 0.0004), (0.0480, 0.0070), (0.0600, 0.0190), (0.0690, 0.0285), (0.0735, 0.0340), (0.0720, 0.0378), (0.0672, 0.0365), (0.0590, 0.0250), (0.0470, 0.0128), (0.0400, 0.0098), (0.0, 0.0098)]
        bm = tour(prof, leger(48, 31))
        m.piece(bm, mat("terre", E.terre))
    o = m.fini(50)
    o["meche"] = H + base + 0.006
    if feu:
        f = Meuble("flamme")
        f.piece(tour(adoucir([(0, 0, True), (0.0060, 0.006), (0.0106, 0.018), (0.0092, 0.033), (0.0044, 0.050), (0, FLAMME, True)], 0.003), 20), mat("flamme", E.flamme), pose(0, 0, o["meche"] - 0.002))
        f.fini(80).parent = o
        l = bpy.data.lights.new("feu", "POINT")
        l.energy, l.color, l.shadow_soft_size = 1.8, (1.0, 0.56, 0.22), 0.012
        q = bpy.data.objects.new("feu", l)
        q.location = (0, 0, o["meche"] + 0.026)
        q.parent = o
        T.sc.collection.objects.link(q)
    return o


# ---------------------------------------------------------------- tonneau
TH, TR, TB = 0.80, 0.330, 0.420  # hauteur, rayon aux bouts, au ventre


def ventre(z):
    """Rayon du tonneau à la hauteur z (0 à TH)."""
    t = 2 * z / TH - 1
    return TB - (TB - TR) * abs(t) ** 2.1


def tonneau():
    rd = random.Random(7)
    m = Meuble("tonneau")
    ep, n = 0.030, 20
    P = [rd.uniform(0.72, 1.28) for _ in range(n)]
    s, a = sum(P), 0.0
    for k in range(n):  # douelles : planches de largeurs inégales, cintrées, un peu désaffleurées
        da = P[k] / s * math.tau
        w = TB * da - 0.0045
        b = bloc(w, ep, TH, 0.0065, 2, leger(11, 4))
        bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=(0, 0, 0), plane_no=(1, 0, 0))
        # la face du dedans ne se voit qu'au-dessus du fond
        bmesh.ops.delete(b, geom=[f for f in b.faces if f.normal.y > 0.9 and f.calc_center_median().z < TH / 2 - 0.10], context="FACES")
        o = m.piece(b, douelle())
        c, dr, dz = a + da / 2, rd.uniform(-0.0030, 0.0030), rd.uniform(-0.0035, 0.0035)

        def cintre(x, y, z, c=c, dr=dr, dz=dz):
            r = ventre(z + TH / 2)
            q = c + x / TB  # l'angle est gardé : la douelle s'amincit vers les bouts
            R = r - ep / 2 - y + dr
            return R * math.cos(q), R * math.sin(q), z + TH / 2 + (dz if z > 0 else 0)
        courber(o, cintre)
        a += da
    # doublure sombre : le jour ne passe pas entre les douelles
    m.piece(tour([(ventre(z * TH) - ep * 0.72, z * TH) for z in (0.02, 0.27, 0.70, 0.94)], leger(28, 24)), douelle())
    # fond du haut, en retrait : cinq planches jointives
    zf, rf = TH - 0.034, ventre(TH - 0.034) - ep + 0.004
    L = [0, 0.17, 0.40, 0.58, 0.83, 1.0]
    for i, (u, v) in enumerate(zip(L, L[1:])):
        x0, x1 = -rf + u * 2 * rf + 0.0015, -rf + v * 2 * rf - 0.0015
        xs = [max(-rf * 0.995, min(rf * 0.995, x0 + (x1 - x0) * j / 6)) for j in range(7)]
        H = [math.sqrt(rf * rf - x * x) for x in xs]
        c = (x0 + x1) / 2
        b = T.contour([(x - c, z) for x, z in zip(xs, H)] + [(x - c, -z) for x, z in zip(xs[::-1], H[::-1])], 0.020, 0.0035, 2)
        m.piece(b, douelle(), pose(c, 0, zf - 0.010 + rd.uniform(-0.0015, 0.0015)) @ COUCHE)
    # cercles : bande de fer qui suit le ventre, un peu gauche, recouvrement rivé
    for z, h, tilt in ((TH - 0.034, 0.058, 0.0), (TH * 0.735, 0.060, 0.5), (TH * 0.235, 0.060, -0.6), (0.034, 0.060, 0.0)):
        rr = lambda y: ventre(max(0.0, min(TH, y))) + 0.0025
        N, e = leger(72, 29), 0.0065
        prof = [(rr(z - h / 2) - 0.006, z - h / 2 + 0.002), (rr(z - h / 2) + e * 0.6, z - h / 2), (rr(z - h / 2 + 0.006) + e, z - h / 2 + 0.006), (rr(z + h / 2 - 0.006) + e, z + h / 2 - 0.006), (rr(z + h / 2) + e * 0.6, z + h / 2), (rr(z + h / 2) - 0.006, z + h / 2 - 0.002)]
        if T.LEGER[0]:  # chanfreins laissés à l'image du relief
            prof = [prof[0], prof[2], prof[3], prof[5]]
        o = m.piece(tour_creux(prof, N), fer())
        t = math.radians(tilt)
        gauche = lambda x, y, q: (x * (1 + 0.0016 * noise.noise((x * 9, y * 9, z * 5))), y * (1 + 0.0016 * noise.noise((x * 9, y * 9, z * 5))), q + x * math.tan(t))
        courber(o, gauche)
        j = rd.uniform(-2.4, -0.8)  # le recouvrement se voit de l'avant
        for i in range(6):
            q = j + i * math.tau / 6
            for dq in ((-0.045, 0.045) if i == 0 else (0,)):
                r = rr(z) + e
                p = Vector((r * math.cos(q + dq), r * math.sin(q + dq), z))
                p.z += p.x * math.tan(t)
                rivet(m, p, (math.cos(q + dq), math.sin(q + dq), 0), 0.0085, fer(), 9)
        l = bloc(0.150, 0.0055, h * 0.94, 0.0020, 1, 0)
        for x in ((0.0,) if T.LEGER[0] else (-0.05, 0.0, 0.05)):
            bmesh.ops.bisect_plane(l, geom=l.verts[:] + l.edges[:] + l.faces[:], plane_co=(x, 0, 0), plane_no=(1, 0, 0))
        o = m.piece(l, fer())
        courber(o, lambda x, y, q, z=z, rr=rr, t=t, j=j: (lambda R, w: (R * math.cos(w), R * math.sin(w), z + q + R * math.cos(w) * math.tan(t)))(rr(z + q) + e + 0.0010 - y, j + x / TB))
    return m.fini(40)


# ---------------------------------------------------------------- tabouret rouge
SH, SR = 0.76, 0.238


def tabouret_rouge():
    """Tabouret de comptoir : quatre pieds carrés écartés, un rang de barreaux chevillés, galette de bois, coussin de cuir cloué."""
    rd = random.Random(3)
    m = Meuble("tabouret_rouge")
    zg = SH - 0.118  # dessous de la galette
    # galette de bois, tournée dans une planche
    b = tour(adoucir([(SR * 0.90, 0, True), (SR * 0.975, 0.004), (SR * 0.995, 0.016), (SR * 0.985, 0.030), (SR * 0.93, 0.036, True)], 0.007), leger(56, 48))
    deformer(b, lambda x, y, z: (x, z, -y))
    m.piece(b, roux(), pose(0, 0, zg) @ Matrix.Rotation(math.radians(90), 4, "X"))
    # coussin : bombé, passepoil en haut et en bas, assis au milieu
    z0 = zg + 0.032
    prof = [(SR * 0.90, z0), (SR * 1.010, z0 + 0.003), (SR * 1.032, z0 + 0.010), (SR * 1.010, z0 + 0.017), (SR * 1.030, z0 + 0.027), (SR * 1.038, z0 + 0.043), (SR * 1.022, z0 + 0.058), (SR * 1.028, z0 + 0.066), (SR * 1.008, z0 + 0.0735),
            (SR * 0.965, z0 + 0.0725), (SR * 0.93, z0 + 0.0780), (SR * 0.80, z0 + 0.0850), (SR * 0.60, z0 + 0.0860), (SR * 0.32, z0 + 0.0830), (0, z0 + 0.0815)]
    b = tour(prof, leger(64, 46))

    def mou(x, y, z):
        r, a = math.hypot(x, y) / SR, math.atan2(y, x)
        k = max(0.0, min(1.0, (z - z0 - 0.018) / 0.03))
        z += k * (0.0055 * noise.noise((x * 9, y * 9, 1.7)) - 0.0035 * math.exp(-((r - 0.2) / 0.35) ** 2))
        # tiré par les clous : fronces sur le côté
        f = 1 + 0.010 * math.cos(a * 18) * math.exp(-((z - z0 - 0.024) / 0.010) ** 2) * (r > 0.8)
        # couture debout, devant à droite
        f -= 0.022 * math.exp(-(math.atan2(math.sin(a + 1.15), math.cos(a + 1.15)) / 0.022) ** 2) * (r > 0.95)
        return x * f, y * f, z
    deformer(b, mou)
    m.piece(b, mat("cuir", E.cuir))
    for k in range(18):
        a = (k + 0.5) / 18 * math.tau
        d = Vector((math.cos(a), math.sin(a), 0))
        rivet(m, d * SR * 1.018 + Vector((0, 0, z0 + 0.0175)), d, 0.0068, mat("laiton", E.laiton), 9)
    # pieds : carrés, plus forts en bas, le fil suit la pente
    A = [math.radians(45 + 90 * k) for k in range(4)]
    bas = [Vector((0.272 * math.cos(a), 0.272 * math.sin(a), 0)) for a in A]
    haut = [Vector((0.140 * math.cos(a), 0.140 * math.sin(a), zg + 0.004)) for a in A]
    for k, (p, q) in enumerate(zip(bas, haut)):
        g = q - p
        d = Vector((math.cos(A[k]), math.sin(A[k]), 0))
        x = Vector((-d.y, d.x, 0))
        y = g.normalized().cross(x)
        R = Matrix((x, y, g.normalized())).transposed().to_4x4() @ Matrix.Rotation(math.radians(45), 4, "Z")
        b = bloc(0.059, 0.059, g.length + 0.03, 0.0075, 2, 5)
        s = rd.uniform(0, 9)
        deformer(b, lambda x, y, z: ((x * (1.04 - 0.16 * (z / g.length))) + 0.0030 * noise.noise((s, 2, z * 4)), (y * (1.04 - 0.16 * (z / g.length))) + 0.0030 * noise.noise((s, 7, z * 4)), z))
        m.piece(b, roux(), Matrix.Translation((p + q) / 2) @ R, sol=True)
    for k in range(4):
        j = (k + 1) % 4
        t = 0.292 + (0.030 if k % 2 else 0)
        p, q = bas[k].lerp(haut[k], t), bas[j].lerp(haut[j], t)
        g = (q - p).normalized()
        R = Matrix((g.cross(Vector((0, 0, 1))), Vector((0, 0, 1)), g)).transposed().to_4x4()
        if R.determinant() < 0:
            R = Matrix((-g.cross(Vector((0, 0, 1))), Vector((0, 0, 1)), g)).transposed().to_4x4()
        b = bloc(0.027, 0.040, (q - p).length + 0.010, 0.005, 2, 3)
        s = rd.uniform(0, 9)
        deformer(b, lambda x, y, z: (x, y + 0.0035 * noise.noise((s, 3, z * 7)), z))
        m.piece(b, roux(), Matrix.Translation((p + q) / 2) @ R)
        # cheville qui bloque chaque barreau, sur la face du pied
        n = Vector((-g.y, g.x, 0))
        n = n if n.dot(p) > 0 else -n
        for e, w in ((p, 1), (q, -1)):
            m.piece(tour([(0.0065, -0.006), (0.0062, 0.0022), (0.0040, 0.0036), (0, 0.0038)], 9), mat("cheville", M.cheville_bois), vers(e + n * 0.0282 + g * 0.002 * w, n))
    return m.fini(42)


# ---------------------------------------------------------------- bannière
ROUGE = E.Coupe(0.95, 1.80, 2.26, (-1.02, 0.56))
HAMPE = 0.024
RECUL = 0.10  # du mur à l'axe de la hampe


def tombe(coupe):
    """Tombé de l'étoffe : enroulée sur la hampe, deux grands plis en V qui partent des coins, ondes qui s'ouvrent vers le bas."""
    W = coupe.l / 2

    def f(x, y, z):
        if z > 0:  # tour de hampe
            a = z / HAMPE
            r = HAMPE + y
            return x, -r * math.cos(a), r * math.sin(a)
        d = min(1.0, -z / 0.35)
        t = min(1.0, -z / coupe.pointe)
        # plis en V : de chaque coin du haut vers le milieu, aux deux tiers
        v = 0.0
        for s in (-1, 1):
            axe = s * W * 0.86 * (1 - t * 1.15)
            v += 0.060 * math.exp(-((x - axe) / (0.060 + 0.055 * t)) ** 2) * math.sin(min(1.0, t * 1.35) * math.pi)
        onde = 0.040 * d * (0.35 + t) * math.sin(x * 10.5 + 0.7 + 1.1 * t) + 0.010 * d * t * math.sin(x * 23 + 2.0 - t * 2)
        creux = -0.030 * math.sin(t * math.pi) * (1 - (x / W) ** 2)
        bord = 0.022 * t * (abs(x) / W) ** 5 * math.sin(t * 7 + (1 if x > 0 else 2.4))
        serre = 1 - 0.035 * math.sin(min(1.0, t * 1.2) * math.pi)
        return x * serre, -HAMPE + y - v + onde - creux + bord, z + 0.010 * t * math.cos(x * 5)
    return f


def nappe(coupe, face, nx, nz, ep=0.0055):
    """Une face de l'étoffe (−1 : devant, 1 : dos), avec son bord cousu à l'autre pour le devant."""
    W = coupe.l / 2
    c = W - coupe.dent
    xs = sorted({*[-W + 2 * W * k / nx for k in range(nx + 1)], c + 1e-4, c - 1e-4, -c - 1e-4, -c + 1e-4, 0.0})
    xs = [x for i, x in enumerate(xs) if not (min(abs(abs(x) - c), 1) < 0.02 and min(abs(abs(x) - c), 1) > 2e-4)]
    dz = [coupe.haut * (1 - k / 5) for k in range(5)]
    bm = bmesh.new()
    G = []
    for x in xs:
        b = coupe.bas(x)
        G.append([bm.verts.new((x, face * ep / 2, z)) for z in dz + [b * k / nz for k in range(nz + 1)]])
    for p, q in zip(G, G[1:]):
        for a, b, c_, d in zip(p, p[1:], q[1:], q):
            bm.faces.new([a, b, c_, d] if face < 0 else [d, c_, b, a])
    if face < 0:  # tranche : un ruban tout autour, arrondi vers le dos
        tour_ = G[0] + [c_[-1] for c_ in G[1:-1]] + G[-1][::-1]
        R = [[bm.verts.new((v.co.x * (1 + k2), y, v.co.z - k2 * 0.4)) for v in tour_] for y, k2 in ((ep * 0.5, 0.0),)]
        for i in range(len(tour_) - 1):
            bm.faces.new([tour_[i], R[0][i], R[0][i + 1], tour_[i + 1]])
    return bm


def banniere(coupe=ROUGE, nom="banniere_rouge", dos=True, hampe=True):
    """Origine au milieu de la hampe, à RECUL du mur ; l'étoffe pend. Dans le jeu le dos est cuit à part, plus grossier."""
    f = tombe(coupe)
    m = Meuble(nom)
    e = mat(nom, lambda: E.etoffe(coupe, nom=nom))
    nx, nz = leger((36, 60), (18, 24))
    o = m.piece(nappe(coupe, -1, nx, nz), e)
    courber(o, f)
    if dos:
        courber(m.piece(nappe(coupe, 1, nx, nz), e), f)
    if hampe:
        L = coupe.l + 0.14
        b = tour(adoucir([(HAMPE * 0.80, 0, True), (HAMPE * 0.84, L * 0.5), (HAMPE * 0.80, L, True)], 0.08), 14)
        m.piece(b, roux(), pose(-L / 2, 0, 0, 0, 90))
        for s in (-1, 1):  # bouts tournés, dorés
            b = tour(adoucir([(0.022, 0, True), (0.026, 0.006), (0.021, 0.014, True), (0.031, 0.030), (0.026, 0.046), (0.010, 0.060), (0.0, 0.068, True)], 0.006), 16)
            m.piece(b, mat("laiton", E.laiton), pose(s * L / 2, 0, 0, 0, 90 * s))
            x = s * (L / 2 - 0.035)  # piton : planté dans le mur, il passe sous la hampe et la retient
            tige(m, [(x, RECUL + 0.02, 0.004), (x, RECUL * 0.5, 0.0), (x, 0.022, -0.012), (x, 0.0, -0.0265), (x, -0.022, -0.014), (x, -0.027, 0.006)], 0.0055, cage(), 7, 3)
            rivet(m, (x, RECUL - 0.002, 0.004), (0, -1, 0), 0.017, cage(), 9)
    return m.fini(60)


def banniere_dos():
    m = Meuble("banniere_rouge_dos")
    o = m.piece(nappe(ROUGE, 1, 18, 24), mat("banniere_rouge", lambda: E.etoffe(ROUGE, nom="banniere_rouge")))
    courber(o, tombe(ROUGE))
    return m.fini(60)


# nom : (fabrique, taille du sujet pour le studio)
OBJETS = {
    "lanterne": (lanterne, 0.50), "potence": (potence, 0.40), "chainon": (chainon, 0.14),
    "bougie": (lambda feu=False: bougie(0.090, "bougie", graine=5, soucoupe=True, feu=feu), 0.20),
    "bougie_haute": (lambda feu=False: bougie(0.130, "bougie_haute", graine=11, feu=feu), 0.20),
    "bougie_basse": (lambda feu=False: bougie(0.058, "bougie_basse", R=0.036, graine=23, feu=feu), 0.20),
    "tonneau": (tonneau, 1.05), "tabouret_rouge": (tabouret_rouge, 0.90), "banniere_rouge": (banniere, 2.3),
}
