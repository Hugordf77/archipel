"""Château, étape 3 : pièce témoin, la tour du portail de gauche (TPG) au niveau final. Bibliothèque.

Tout est en coordonnées locales de la tour : axe du fût en x = y = 0, z = 0 au niveau de la plate-forme, porte du
château vers -Y. La tour se pose dans le monde en (-41,89 ; -30,48 ; 0) (calage de l'étape 1).
Couches de la source haute définition :
  noyau      fût lisse percé (sert de fond de joint), cordons, chemin de ronde, corniche du tambour ;
  appareil   pierre de taille en vraie géométrie : blocs de 25 à 42 cm de haut, joints creux de 3 cm, épaufrures,
             pierres d'archère monolithes ;
  details    mâchicoulis et parapet, baies, lucarne de cône, épi, bannière à l'étoile, fanion ;
  ardoises   ardoises en rangs réels sur le cône à coyau ;
  givre      glaçons et bourrelet de givre sur l'égout ;
  neige      neige tassée sur tout ce qui regarde le ciel (merlons, cordons, appuis), par lancer de rayons ;
  vegetal    mousse (pied et côté ombre, surtout dans les joints) et lierre qui grimpe, par lancer de rayons.
Attribut de couleur « usure » (lu par les matières) : R coulure, G humidité, B teinte du bloc, A nature
(1 bloc, 0 joint, 0,85 pierre moulurée ; pour la neige 1 neige et 0 glace ; pour le végétal R 0 mousse, 0,5 tige,
1 feuille).
"""
import heapq
import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

import modules as M

P, A, O, T, B, V = range(6)
N, G = 6, 7  # neige et glace, végétal : matières de la source seulement, cuites dans l'atlas à l'étape 7
MATIERES = M.MATERIAUX + ('CHA_neige', 'CHA_vegetal')
POSE = (-41.89, -30.48, 0.0)
OMBRE = math.radians(70)  # côté ombre (nord, vers l'intérieur du château)
JOINT = .012              # largeur des joints
CREUX = .03               # profondeur des joints : saillie des blocs sur le noyau


class Tour:
    """Cotes de la tour du portail de gauche (calage de l'étape 1 : rayon 9,26 m, égout du cône à 39,05 m,
    pointe à 59,3 m)."""

    def __init__(s, R=9.26, H=33.3, hd=5.45, hc=20.3, pied=-10.0):
        s.R, s.H, s.hd, s.hc, s.pied = R, H, hd, hc, pied
        s.Rd = R - .4
        s.ze = H + hd + .3
        s.re = s.Rd + 1.3
        s.coyau = .9
        s.baies = [(-90, 10.0), (-35, 21.5), (-145, 21.5), (90, 14.0)]
        s.archeres = [(-60, 24.5), (-120, 24.5), (0, 8.0), (180, 8.0), (30, 24.5), (150, 24.5)]
        s.tambour = [-45, 45, 135, -135]
        s.zl = s.ze + 2.2

    def rc(s, z):
        """Rayon du cône (pente principale) à la hauteur z."""
        z1, r1 = s.ze + .55 * s.coyau, s.re - s.coyau
        return r1 * (1 - (z - z1) / (s.ze + s.hc - z1))

    def zones(s):
        """Zones appareillées : (z0, z1, rayon en bas, rayon en haut, hauteur d'assise min, max)."""
        R, H = s.R, s.H
        return [(s.pied, 5.6, R + 2.2, R + .25, .34, .42),
                (6.12, 18.0, R, R, .28, .36),
                (18.52, H, R, R, .28, .36),
                (H, H + s.hd - .35, s.Rd, s.Rd, .25, .30)]

    def r_mur(s, z):
        """Rayon du parement fini (blocs compris) à la hauteur z, ou None hors des zones appareillées."""
        for z0, z1, r0, r1, _, _ in s.zones():
            if z0 <= z <= z1:
                return r0 + (r1 - r0) * (z - z0) / (z1 - z0) + CREUX
        return None


# ---------------------------------------------------------------- lots de géométrie (numpy, rapides)
class Lot:
    """Maillage accumulé en tableaux : sommets, polygones de toutes tailles, matière par face, couleur par sommet."""

    def __init__(s):
        s.V, s.C, s.tailles, s.boucles, s.mats, s.n = [], [], [], [], [], 0

    def ajoute(s, V, F, mat, couleur=(0, 0, .5, 1)):
        V = np.asarray(V, dtype=np.float64).reshape(-1, 3)
        k = len(V)
        C = np.asarray(couleur, dtype=np.float64)
        s.V.append(V)
        s.C.append(np.array(np.broadcast_to(C, (k, 4)) if C.ndim == 1 else C, dtype=np.float64))
        if isinstance(F, tuple):
            tailles, boucles = F
        else:
            F = np.asarray(F)
            tailles, boucles = np.full(len(F), F.shape[1]), F.ravel()
        tailles = np.asarray(tailles)
        s.tailles.append(tailles)
        s.boucles.append(np.asarray(boucles) + s.n)
        s.mats.append(np.array(np.broadcast_to(np.asarray(mat), len(tailles))))
        s.n += k

    def ajoute_bm(s, bm, couleur=(0, 0, .5, .85), mat=None):
        bm.verts.index_update()
        V = np.array([tuple(v.co) for v in bm.verts])
        tailles = [len(f.verts) for f in bm.faces]
        boucles = [v.index for f in bm.faces for v in f.verts]
        mats = [f.material_index for f in bm.faces] if mat is None else mat
        s.ajoute(V, (tailles, boucles), mats, couleur)

    def sommets(s):
        return np.concatenate(s.V)

    def maillage(s, nom):
        V, C = np.concatenate(s.V), np.concatenate(s.C)
        tailles, boucles, mats = np.concatenate(s.tailles), np.concatenate(s.boucles), np.concatenate(s.mats)
        me = bpy.data.meshes.new(nom)
        me.vertices.add(len(V))
        me.vertices.foreach_set('co', V.astype(np.float32).ravel())
        me.loops.add(len(boucles))
        me.loops.foreach_set('vertex_index', boucles.astype(np.int32))
        me.polygons.add(len(tailles))
        me.polygons.foreach_set('loop_start', (np.cumsum(tailles) - tailles).astype(np.int32))
        me.update(calc_edges=True)
        me.polygons.foreach_set('material_index', mats.astype(np.int32))
        ca = me.color_attributes.new('usure', 'FLOAT_COLOR', 'POINT')
        ca.data.foreach_set('color', C.astype(np.float32).ravel())
        me.validate()
        me.update()
        return me


def lot_bm(bm, couleur=(0, 0, .5, .85)):
    lot = Lot()
    lot.ajoute_bm(bm, couleur)
    return lot


# ---------------------------------------------------------------- noyau et détails (bmesh, modules de l'étape 2)
def noyau(t):
    """Fût lisse percé : fond des joints. Le talus descend jusqu'au pied (rocher) en z = -10."""
    R, H, hd, Rd = t.R, t.H, t.hd, t.Rd
    pro = [(0, t.pied), (R + 2.2, t.pied), (R + .25, 5.6), (R + .4, 5.7), (R + .4, 6.0), (R, 6.12), (R, 18.0),
           (R + .28, 18.1), (R + .28, 18.42), (R, 18.52), (R, H), (Rd, H), (Rd, H + hd - .35), (Rd + .3, H + hd - .3),
           (Rd + .3, H + hd), (Rd, H + hd + .05), (0, H + hd + .05)]
    bm = M.revolution(pro, 160, P, pas=.4)
    coupes = ([(M.coupe_baie(.55, 1.8), M.sur_cercle(R, a, z)) for a, z in t.baies]
              + [(M.coupe_archere(0, 1.6), M.sur_cercle(R, a, z)) for a, z in t.archeres]
              + [(M.coupe_baie(.45, 1.6, 3.0), M.sur_cercle(Rd, a, H + 1.6)) for a in t.tambour])
    return M.perce(bm, coupes)


def etoile(cx, cz, r1, r2, n=8):
    """Étoile à n branches, contour dans le sens trigonométrique."""
    return [(cx - (r1 if i % 2 == 0 else r2) * math.sin(math.pi * i / n),
             cz + (r1 if i % 2 == 0 else r2) * math.cos(math.pi * i / n)) for i in range(2 * n)]


def banniere(l=4.2, h=12.0):
    """Bannière de la tour : drap rouge, galon d'or, étoile à huit branches au-dessus d'une montagne (pas de lys)."""
    bm = M.banniere(l, h)
    M.fusion(bm, M.plaque([etoile(0, h * .64, .8, .34)], .025, O, -.172))
    mont = [(-.8, 0), (.8, 0), (.48, .42), (.3, .3), (0, .85), (-.22, .55), (-.4, .62)]
    M.fusion(bm, M.plaque([[(x * 1.6, h * .3 + z * 1.6) for x, z in mont]], .025, O, -.172))
    bord = [(-l / 2 + .15, .22), (0, .78), (l / 2 - .15, .22), (l / 2 - .15, h - .42), (-l / 2 + .15, h - .42)]
    for a, b in zip(bord, bord[1:] + bord[:1]):
        M.fusion(bm, M.plaque([M.bande(a, b, .1)], .02, O, -.168))
    return bm


def details(t):
    """Mâchicoulis et parapet, baies et leur vitrail, lucarne de cône, épi, bannière, fanion."""
    R, H, Rd = t.R, t.H, t.Rd
    bm = M.couronnement(R, H)
    for a, z in t.baies:
        M.fusion(bm, M.baie(.55, 1.8), M.sur_cercle(R, a, z))
    for a in t.tambour:
        M.fusion(bm, M.baie(.45, 1.6, .16, .1), M.sur_cercle(Rd, a, H + 1.6))
    rl = t.rc(t.zl) - .05
    M.fusion(bm, M.lucarne(.55, pinacles=False), M.Mz(0, (0, -rl, t.zl)))
    sommet = t.ze + t.hc - .3
    M.fusion(bm, M.epi(4.5), Matrix.Translation((0, 0, sommet)))
    M.fusion(bm, M.fanion(3.2, 2.8, 1.0), Matrix.Translation((0, 0, sommet + 2.6)))
    M.fusion(bm, banniere(), M.sur_cercle(R + CREUX, -90, H - 14.2))
    return bm


def pierres_archere(t):
    """Une pierre monolithe par archère (0,8 × 2,1 m), percée de la croix, un peu plus saillante que les blocs."""
    bm = bmesh.new()
    for a, z in t.archeres:
        p = M.plaque([[(-.4, -.25), (.4, -.25), (.4, 1.85), (-.4, 1.85)], M.contour_archere(0, 1.6)], CREUX + .065, P,
                     -CREUX - .008)
        M.fusion(bm, p, M.sur_cercle(t.R, a, z))
    return bm


# ---------------------------------------------------------------- pierre de taille
def _gabarit(nu, nv):
    """Faces d'un bloc courbe : grille de façade (nu × nv), dos, quatre côtés ; et le tour de la façade."""
    w = nu + 1
    nf = w * (nv + 1)

    def f(i, k):
        return i * w + k

    def b(i, k):
        return nf + i * w + k
    F = []
    for i in range(nv):
        for k in range(nu):
            F.append([f(i, k), f(i, k + 1), f(i + 1, k + 1), f(i + 1, k)])
            F.append([b(i, k), b(i + 1, k), b(i + 1, k + 1), b(i, k + 1)])
    for k in range(nu):
        F.append([f(0, k + 1), f(0, k), b(0, k), b(0, k + 1)])
        F.append([f(nv, k), f(nv, k + 1), b(nv, k + 1), b(nv, k)])
    for i in range(nv):
        F.append([f(i, 0), f(i + 1, 0), b(i + 1, 0), b(i, 0)])
        F.append([f(i + 1, nu), f(i, nu), b(i, nu), b(i + 1, nu)])
    bord = ([f(0, k) for k in range(nu + 1)] + [f(i, nu) for i in range(1, nv + 1)]
            + [f(nv, k) for k in range(nu - 1, -1, -1)] + [f(i, 0) for i in range(nv - 1, 0, -1)])
    return np.array(F), np.array(bord)


def _forme_baie(w, z0, cadre):
    """Demi-largeur (m) occupée par une baie et son encadrement sur une assise [a, b] (z relatifs), ou None."""
    Re = 2 * w + cadre
    zmin, zmax = -cadre - .16, z0 + math.sqrt(Re * Re - w * w)

    def hw(a, b):
        if b <= zmin or a >= zmax:
            return None
        res = 0.0
        if a < -cadre:
            res = w + cadre + .12
        if b > -cadre and a < z0:
            res = max(res, w + cadre)
        if b > z0:
            h = max(a, z0) - z0
            res = max(res, math.sqrt(max(Re * Re - h * h, 0)) - w)
        return res
    return hw, zmin


def _forme_archere():
    def hw(a, b):
        return .4 if b > -.25 and a < 1.85 else None
    return hw, -.25


def ouvertures(t):
    """Ouvertures du parement : (angle rad, z, demi-largeur(a, b), z de l'appui relatif, demi-largeur de coulure)."""
    o = []
    for a, z in t.baies:
        hw, zb = _forme_baie(.55, 1.8, .22)
        o.append((math.radians(a), z, hw, zb, .75))
    for a, z in t.archeres:
        hw, zb = _forme_archere()
        o.append((math.radians(a), z, hw, zb, .3))
    for a in t.tambour:
        hw, zb = _forme_baie(.45, 1.6, .16)
        o.append((math.radians(a), t.H + 1.6, hw, zb, .6))
    return o


def _arcs_libres(interdits, rng):
    """Arcs d'une assise laissés libres par les ouvertures (angles en radians, croissants)."""
    if not interdits:
        phi = rng.uniform(0, 2 * math.pi)
        return [(phi, phi + 2 * math.pi)]
    iv = sorted(((c - h) % (2 * math.pi), (c - h) % (2 * math.pi) + 2 * h) for c, h in interdits)
    fus = [list(iv[0])]
    for a, b in iv[1:]:
        if a <= fus[-1][1]:
            fus[-1][1] = max(fus[-1][1], b)
        else:
            fus.append([a, b])
    if len(fus) > 1 and fus[-1][1] >= fus[0][0] + 2 * math.pi:
        fus[0][0] = fus[-1][0] - 2 * math.pi
        fus.pop()
    return [(fus[i][1], fus[(i + 1) % len(fus)][0] + (2 * math.pi if i == len(fus) - 1 else 0)) for i in range(len(fus))]


def _longueurs(S, h, rng):
    """Longueurs des blocs d'un arc libre de S mètres, sur une assise de hauteur h (boutisses de temps en temps)."""
    lmin, lmax = 1.4 * h, 3.4 * h
    out, reste = [], S
    while reste > 1e-6:
        if reste <= lmax:
            out.append(reste)
            break
        L = rng.uniform(lmin, lmax) if rng.random() > .1 else rng.uniform(.9, 1.2) * h
        if reste - L < lmin:
            L = reste / 2
        out.append(L)
        reste -= L
    return out


def appareil(t, rng):
    """Blocs de pierre de taille posés assise par assise autour des ouvertures. Rend (lot, nombre de blocs)."""
    lot = Lot()
    ouv = ouvertures(t)
    gabarits = {}
    tons, nb = [], 0
    for z0, z1, r0, r1, hmin, hmax in t.zones():
        def r_de(z, z0=z0, z1=z1, r0=r0, r1=r1):
            return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
        L = z1 - z0
        n = max(1, round(L / ((hmin + hmax) / 2)))
        h = rng.uniform(hmin, hmax, n)
        zs = z0 + np.concatenate([[0], np.cumsum(h * L / h.sum())])
        for c in range(n):
            za, zb = zs[c], zs[c + 1]
            rm = r_de((za + zb) / 2)
            interdits = []
            for ao, zo, hw, _, _ in ouv:
                d = hw(za - zo, zb - zo)
                if d is not None:
                    interdits.append((ao % (2 * math.pi), (d + JOINT) / rm))
            for ta, tb in _arcs_libres(interdits, rng):
                S = (tb - ta) * rm
                if S < .12:
                    continue
                th = ta
                for lg in _longueurs(S, zb - za, rng):
                    nb += 1
                    a0, a1 = th + JOINT / 2 / rm, th + lg / rm - JOINT / 2 / rm
                    th += lg / rm
                    nu = max(2, math.ceil(lg / .3))
                    if nu not in gabarits:
                        gabarits[nu] = _gabarit(nu, 2)
                    F, bord = gabarits[nu]
                    U, W = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, 3))
                    Th = a0 + (a1 - a0) * U
                    Z = (za + JOINT / 2) + (zb - za - JOINT) * W
                    sail = CREUX + np.clip(rng.normal(0, .004), -.008, .008)
                    bombe = rng.uniform(0, .008) * np.sin(np.pi * U) * np.sin(np.pi * W)
                    rf = (r_de(Z) + sail + bombe + rng.uniform(-.004, .004) * (2 * U - 1)
                          + rng.uniform(-.003, .003) * (2 * W - 1) + rng.normal(0, .0015, U.shape)).ravel()
                    for _ in range(rng.poisson(1.5)):  # épaufrures
                        i = rng.integers(len(bord))
                        p = rng.uniform(.015, .04)
                        rf[bord[i]] -= p
                        rf[bord[i - 1]] -= p * .35
                        rf[bord[(i + 1) % len(bord)]] -= p * .35
                    rb = (r_de(Z) - .06).ravel()
                    th_, z_ = Th.ravel(), Z.ravel()
                    av = np.stack([rf * np.cos(th_), rf * np.sin(th_), z_], 1)
                    ar = np.stack([rb * np.cos(th_), rb * np.sin(th_), z_], 1)
                    lot.ajoute(np.concatenate([av, ar]), F, P)
                    tons.append(np.full(2 * len(th_), rng.beta(2.2, 2.2)))
    pa = lot_bm(pierres_archere(t))
    lot.ajoute(pa.V[0], (pa.tailles[0], pa.boucles[0]), pa.mats[0])
    tons.append(np.repeat(rng.beta(2.2, 2.2, len(t.archeres)), len(pa.V[0]) // len(t.archeres) + 1)[:len(pa.V[0])])
    lot.C = [usure(t, lot.sommets(), np.concatenate(tons), 1.0)]
    return lot, nb + len(t.archeres)


def usure(t, V, ton, nature):
    """Couleur « usure » par sommet : coulures sous les appuis et sous les ressauts, humidité du pied et du côté
    ombre, teinte."""
    th = np.arctan2(V[:, 1], V[:, 0])
    z = V[:, 2]
    r = np.hypot(V[:, 0], V[:, 1])
    cou = np.zeros(len(V))
    for ao, zo, _, zb, larg in ouvertures(t):
        za = zo + zb
        dx = np.angle(np.exp(1j * (th - ao))) * r
        cou += np.exp(-(dx / larg) ** 2) * (z < za) * np.exp(-np.clip(za - z, 0, None) / 3.5)
    for zc in (5.6, 18.0, t.H - 1.35):
        cou += .3 * (z < zc) * np.exp(-np.clip(zc - z, 0, None) / 1.2)
    hum = np.exp(-(z - t.pied) / 2.5) + .45 * np.clip(np.cos(th - OMBRE), 0, None) * np.exp(-(z - t.pied) / 12)
    C = np.empty((len(V), 4))
    C[:, 0] = np.clip(cou, 0, 1)
    C[:, 1] = np.clip(hum, 0, 1)
    C[:, 2] = ton
    C[:, 3] = nature
    return C


def usure_noyau(t, me):
    """Noyau : couleur par coin de face ; joints (parements appareillés) à 0, cordons et corniches à 0,85."""
    nb = len(me.polygons)
    ctr = np.empty(nb * 3)
    me.polygons.foreach_get('center', ctr)
    ctr = ctr.reshape(-1, 3)
    joint = np.zeros(nb, bool)
    rr = np.hypot(ctr[:, 0], ctr[:, 1])
    for z0, z1, r0, r1, _, _ in t.zones():
        dans = (ctr[:, 2] > z0 + .02) & (ctr[:, 2] < z1 - .02)
        rz = r0 + (r1 - r0) * (ctr[:, 2] - z0) / (z1 - z0)
        joint |= dans & (np.abs(rr - rz) < .05)
    C = usure(t, ctr, np.full(nb, .5), np.where(joint, 0.0, .85))
    tot = np.empty(nb, np.int32)
    me.polygons.foreach_get('loop_total', tot)
    ca = me.color_attributes.new('usure', 'FLOAT_COLOR', 'CORNER')
    ca.data.foreach_set('color', np.repeat(C, tot, axis=0).astype(np.float32).ravel())


# ---------------------------------------------------------------- ardoises
def ardoises(t, rng, pureau=.14, longueur=.36, largeur=.30, ep=.010):
    """Ardoises en rangs réels, à coins coupés, posées à recouvrement du coyau jusqu'à l'épi, sauf sous la lucarne.
    Rend (lot, nombre d'ardoises) ; le lot contient aussi le cône lisse qui les porte."""
    pts = np.array([(t.re + .05, t.ze - .05), (t.re - t.coyau, t.ze + .55 * t.coyau), (0.0, t.ze + t.hc)])
    seg = np.diff(pts, axis=0)
    lg = np.hypot(seg[:, 0], seg[:, 1])
    cum = np.concatenate([[0], np.cumsum(lg)])

    def prof(s):
        s = np.asarray(s, float)
        i = np.clip(np.searchsorted(cum, s, side='right') - 1, 0, 1)
        u = (s - cum[i]) / lg[i]
        rz = pts[i] + seg[i] * u[..., None]
        d = seg[i] / lg[i][..., None]
        return rz[..., 0], rz[..., 1], d[..., 0], d[..., 1]
    c = .035
    ou = np.array([-1, -1, 1, 1, 1, -1.0])
    ov = np.array([c, 0, 0, c, longueur, longueur])
    F = [[0, 1, 2, 3, 4, 5], [11, 10, 9, 8, 7, 6]] + [[(i + 1) % 6, i, 6 + i, 6 + (i + 1) % 6] for i in range(6)]
    plat = np.array(sum(F, []))
    tf = [len(f) for f in F]
    lot = Lot()
    zl0, zl1 = t.zl + .05, t.zl + 3.9
    al, hl = -math.pi / 2, 1.25
    k = total = 0
    while True:
        sb = k * pureau - .04
        rb_, zb_, _, _ = prof(sb)
        rt_, _, _, _ = prof(sb + longueur)
        rb_, zb_ = float(rb_), float(zb_)
        if rt_ < .45:
            break
        k += 1
        n = max(8, round(2 * math.pi * rb_ / largeur))
        thc = (np.arange(n) + .5 * (k % 2) + rng.uniform(-.06, .06, n)) * 2 * math.pi / n
        demi = (math.pi / n - .004 / rb_) * rng.uniform(.93, 1.0, n)
        garde = ~((np.abs(np.angle(np.exp(1j * (thc - al)))) * rb_ < hl) & (zb_ + longueur > zl0) & (zb_ < zl1))
        thc, demi = thc[garde], demi[garde]
        m = len(thc)
        if m == 0:
            continue
        hw = demi * rb_
        uf = np.where(np.abs(ov[None, :]) < 1e-9, ou[None, :] * (1 - c / hw[:, None]), ou[None, :])
        s = sb + ov[None, :] + np.zeros((m, 1))
        r, z, dr, dz = prof(s)
        nr, nz = dz, -dr
        leve = rng.uniform(-.003, .003, (m, 1))
        rot = rng.uniform(-.025, .025, (m, 1))
        th = thc[:, None] + uf * demi[:, None] + rot * (ov[None, :] / longueur - .5)
        off_b = .003 + .024 * (1 - ov[None, :] / longueur) + leve
        couches = []
        for off in (off_b + ep, off_b):
            rr = r + off * nr
            couches.append(np.stack([rr * np.cos(th), rr * np.sin(th), z + off * nz], -1))
        Vs = np.concatenate(couches, 1)
        Cs = np.zeros((m, 12, 4))
        Cs[..., 2] = rng.beta(2, 2, m)[:, None]
        Cs[..., 3] = 1
        lot.ajoute(Vs.reshape(-1, 3), (np.tile(tf, m), (plat[None, :] + 12 * np.arange(m)[:, None]).ravel()), A,
                   Cs.reshape(-1, 4))
        total += m
    lc = lot_bm(M.cone(t.re, t.ze, t.hc), (0, 0, .5, 1))
    lot.ajoute(lc.V[0], (lc.tailles[0], lc.boucles[0]), lc.mats[0], lc.C[0])
    return lot, total


# ---------------------------------------------------------------- givre de l'égout
def givre(t, rng):
    """Glaçons pendus sous l'égout et bourrelet de givre le long de la rive. Rend (lot, nombre de glaçons)."""
    lot = Lot()
    re, ze = t.re, t.ze
    nk, nf = 900, 10
    th = np.linspace(0, 2 * math.pi, nk, endpoint=False)
    phi = np.linspace(0, 2 * math.pi, nf, endpoint=False)
    rho = .035 + .03 * (np.array([noise.noise(Vector((math.cos(a) * 3, math.sin(a) * 3, 0))) for a in th]) * .5 + .5)
    er = np.stack([np.cos(th), np.sin(th), np.zeros(nk)], 1)
    ctr = er * (re + .06) + np.array([0, 0, ze - .04])
    Vb = ctr[:, None, :] + rho[:, None, None] * (np.cos(phi)[None, :, None] * er[:, None, :]
                                                 + np.sin(phi)[None, :, None] * np.array([0, 0, 1.0]))
    idx = np.arange(nk * nf).reshape(nk, nf)
    k2 = np.roll(idx, -1, axis=0)
    F = np.stack([idx, k2, np.roll(k2, -1, axis=1), np.roll(idx, -1, axis=1)], -1).reshape(-1, 4)
    lot.ajoute(Vb.reshape(-1, 3), F, N, (0, 0, .5, 1))
    a, nb = 0.0, 0
    ns, nr = 7, 6
    while a < 2 * math.pi:
        a += rng.exponential(.16) / re
        dens = noise.noise(Vector((math.cos(a) * 2, math.sin(a) * 2, 7))) * .5 + .5
        if rng.random() > .35 + .65 * dens:
            continue
        L = min(.95, rng.lognormal(math.log(.16 + .25 * dens), .55))
        r0 = .012 + .035 * L ** .6
        cx, cy = (re + .01) * math.cos(a), (re + .01) * math.sin(a)
        z0 = ze - .22
        tt = np.linspace(0, 1, nr)
        rad = r0 * (1 - tt) ** 1.25 * (1 + .18 * np.sin(tt * 17 + rng.uniform(0, 6))) + .0015
        ph = np.linspace(0, 2 * math.pi, ns, endpoint=False) + rng.uniform(0, 1)
        dx, dy = rng.normal(0, .01, 2) * L
        Vg = [(cx + dx * u + rr * math.cos(p), cy + dy * u + rr * math.sin(p), z0 - L * u) for u, rr in zip(tt, rad)
              for p in ph]
        Vg += [(cx, cy, z0 + .01), (cx + dx, cy + dy, z0 - L - .02)]
        haut, pointe = nr * ns, nr * ns + 1
        boucles = []
        for k in range(nr - 1):
            for j in range(ns):
                j2 = (j + 1) % ns
                boucles += [k * ns + j, (k + 1) * ns + j, (k + 1) * ns + j2, k * ns + j2]
        nq = (nr - 1) * ns
        for j in range(ns):
            boucles += [haut, j, (j + 1) % ns]
        for j in range(ns):
            boucles += [pointe, (nr - 1) * ns + (j + 1) % ns, (nr - 1) * ns + j]
        lot.ajoute(Vg, (np.array([4] * nq + [3] * (2 * ns)), np.array(boucles)), N, (0, 0, .5, 0))
        nb += 1
    return lot, nb


# ---------------------------------------------------------------- neige tassée, par lancer de rayons
DIRS_CIEL = [Vector((0, 0, 1))] + [Vector((.64 * math.cos(a), .64 * math.sin(a), .77)).normalized()
                                   for a in (0, math.pi / 2, math.pi, 1.5 * math.pi)]


def vu_du_ciel(c, arbres):
    """Part du ciel vue depuis c (cinq directions : verticale et quatre obliques à 40°)."""
    libre = 0
    for d in DIRS_CIEL:
        if not any(a.ray_cast(c, d, 120)[0] is not None for a in arbres):
            libre += 1
    return libre / len(DIRS_CIEL)


def neige(sources, arbres, epaisseur=.10, pente=.45, pas=.06):
    """Neige tassée sur les faces de pierre qui regardent le ciel (épaisseur selon la part de ciel vue), en coussins
    arrondis qui retombent à zéro au bord. Rend (maillage fermé, surface couverte en m²)."""
    bm = bmesh.new()
    for src in sources:
        src.normal_update()
        vm = {}
        for f in src.faces:
            if f.material_index != P or f.normal.z < pente:
                continue
            vs = []
            for v in f.verts:
                if v not in vm:
                    vm[v] = bm.verts.new(v.co)
                vs.append(vm[v])
            try:
                bm.faces.new(vs)
            except ValueError:
                pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
    # des faces de sources qui se chevauchent se retrouvent soudées : une arête à plus de deux faces est séparée
    bmesh.ops.split_edges(bm, edges=[e for e in bm.edges if len(e.link_faces) > 2])
    bmesh.ops.triangulate(bm, faces=bm.faces)
    for _ in range(9):
        longs = [e for e in bm.edges if e.calc_length() > pas]
        if not longs:
            break
        bmesh.ops.subdivide_edges(bm, edges=longs, cuts=1)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.normal_update()
    vis = {f: vu_du_ciel(f.calc_center_median() + f.normal * .012, arbres) for f in bm.faces}
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if vis[f] < .2], context='FACES')
    bmesh.ops.dissolve_degenerate(bm, dist=1e-4, edges=bm.edges)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_area() < 1e-7], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    for v in [v for v in bm.verts if sum(e.is_boundary for e in v.link_edges) > 2]:
        bmesh.utils.vert_separate(v, [e for e in v.link_edges if e.is_boundary])  # deux bords qui se touchent
    bm.verts.index_update()
    nv = len(bm.verts)
    verts = list(bm.verts)
    dist = [math.inf] * nv
    tas = []
    for v in verts:
        if any(e.is_boundary for e in v.link_edges):
            dist[v.index] = 0.0
            tas.append((0.0, v.index))
    heapq.heapify(tas)
    while tas:
        d, i = heapq.heappop(tas)
        if d > dist[i]:
            continue
        for e in verts[i].link_edges:
            w = e.other_vert(verts[i]).index
            nd = d + e.calc_length()
            if nd < dist[w]:
                dist[w] = nd
                heapq.heappush(tas, (nd, w))
    tmax = epaisseur * 1.3 + .016
    poids = []
    for v in verts:
        fs = v.link_faces
        vv = sum(vis[f] for f in fs) / len(fs)
        nz = sum(f.normal.z for f in fs) / len(fs)
        x = min(1.0, dist[v.index] / .08)
        bruit = .75 + .5 * (noise.noise(v.co * 5) * .5 + .5)
        h = epaisseur * vv * x * x * (3 - 2 * x) * bruit * min(1.0, max(0.0, (nz - .4) / .4)) + .004
        v.co.z += h
        poids.append((h + .012) / tmax)
    surface = sum(f.calc_area() for f in bm.faces)
    me = bpy.data.meshes.new('neige_surface')
    bm.to_mesh(me)
    bm.free()
    # fermeture : Solidify en mode non variété (sait traiter bords pincés et sommets dédoublés), épaisseur par sommet
    ob = bpy.data.objects.new('neige_surface', me)
    bpy.context.scene.collection.objects.link(ob)
    vg = ob.vertex_groups.new(name='epaisseur')
    for i, w in enumerate(poids):
        vg.add([i], w, 'REPLACE')
    so = ob.modifiers.new('fermeture', 'SOLIDIFY')
    so.solidify_mode = 'NON_MANIFOLD'
    so.thickness, so.offset, so.use_rim = tmax, -1.0, True
    so.vertex_group, so.thickness_vertex_group = 'epaisseur', 0.0
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    neuf = bpy.data.meshes.new_from_object(ev)
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    # coques encore défectueuses (îlots de quelques triangles) : écartées et comptées
    bm = bmesh.new()
    bm.from_mesh(neuf)
    bm.faces.ensure_lookup_table()
    vu, ecartees = set(), 0
    for f0 in bm.faces:
        if f0 in vu:
            continue
        coque, pile = [], [f0]
        vu.add(f0)
        while pile:
            f = pile.pop()
            coque.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g not in vu:
                        vu.add(g)
                        pile.append(g)
        o = coque[0].verts[0].co.copy()
        vol = sum((f.verts[0].co - o).dot((f.verts[i].co - o).cross(f.verts[i + 1].co - o)) / 6
                  for f in coque for i in range(1, len(f.verts) - 1))
        if vol <= 0 or any(not e.is_manifold for f in coque for e in f.edges):
            bmesh.ops.delete(bm, geom=coque, context='FACES')
            ecartees += 1
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(neuf)
    bm.free()
    neige.ecartees = ecartees
    neuf.polygons.foreach_set('material_index', np.full(len(neuf.polygons), N, np.int32))
    ca = neuf.color_attributes.new('usure', 'FLOAT_COLOR', 'POINT')
    ca.data.foreach_set('color', np.tile(np.array([0, 0, .5, 1], np.float32), len(neuf.vertices)))
    return neuf, surface


# ---------------------------------------------------------------- mousse et lierre, par lancer de rayons
def _plus_proche(arbres, co):
    best = None
    for a in arbres:
        r = a.find_nearest(co, 1.0)
        if r[0] is not None and (best is None or r[3] < best[3]):
            best = r
    return best


def _touche(arbres, o, d):
    best, qui = None, -1
    for i, a in enumerate(arbres):
        r = a.ray_cast(o, d, 30)
        if r[0] is not None and (best is None or r[3] < best[3]):
            best, qui = r, i
    return best, qui


def _coussin(lot, p, n, t1, a, b, h, couleur):
    """Coussin de mousse : dôme aplati (demi-axes a, b dans le plan du mur, hauteur h), fermé par une base."""
    n = Vector(n).normalized()
    t1 = (Vector(t1) - n * Vector(t1).dot(n)).normalized()
    t2 = n.cross(t1)
    ns = 8
    anneaux = [(1.0, 0.0), (.82, .55), (.45, .92)]
    Vt = []
    for rk, hk in anneaux:
        for j in range(ns):
            ph = 2 * math.pi * j / ns
            q = p + (t1 * (a * math.cos(ph)) + t2 * (b * math.sin(ph))) * rk + n * (h * hk - .004)
            q = q + n * (h * .12 * noise.noise(q * 40))
            Vt.append(tuple(q))
    Vt.append(tuple(p + n * h))
    Vt.append(tuple(p - n * .004))
    sommet, base = len(anneaux) * ns, len(anneaux) * ns + 1
    tailles, boucles = [], []
    for k in range(len(anneaux) - 1):
        for j in range(ns):
            j2 = (j + 1) % ns
            tailles.append(4)
            boucles += [k * ns + j, k * ns + j2, (k + 1) * ns + j2, (k + 1) * ns + j]
    K = (len(anneaux) - 1) * ns
    for j in range(ns):
        j2 = (j + 1) % ns
        tailles += [3, 3]
        boucles += [K + j, K + j2, sommet, j2, j, base]
    lot.ajoute(Vt, (np.array(tailles), np.array(boucles)), G, couleur)


def mousse(t, arbres, rng, essais=60000):
    """Coussins de mousse : au pied du talus et du côté ombre, surtout dans les joints. arbres = (noyau, appareil) :
    un rayon qui touche le noyau est passé entre deux blocs, donc dans un joint."""
    lot = Lot()
    nb = 0
    for _ in range(essais):
        u = rng.random()
        if u < .6:
            th, z = rng.uniform(0, 2 * math.pi), t.pied + rng.exponential(2.0)
        elif u < .9:
            th, z = OMBRE + rng.normal(0, .55), rng.uniform(t.pied, t.H)
        else:
            th, z = rng.uniform(0, 2 * math.pi), rng.uniform(t.pied, 18)
        rs = t.r_mur(z)
        if rs is None:
            continue
        d = Vector((-math.cos(th), -math.sin(th), 0))
        o = Vector((math.cos(th), math.sin(th), 0)) * (rs + 4) + Vector((0, 0, z))
        hit, qui = _touche(arbres, o, d)
        if hit is None or abs(hit[3] - 4) > .12:
            continue
        joint = qui == 0
        f = math.exp(-(z - t.pied) / 2.2) + .5 * max(0, math.cos(th - OMBRE)) * math.exp(-(z - t.pied) / 14)
        plaque = noise.noise(hit[0] * .9) * .5 + .5  # la mousse vient par plaques
        if not joint or rng.random() > .95 * min(1, f) * plaque * 1.6:
            continue
        tang = Vector((-math.sin(th), math.cos(th), 0))
        if joint:
            a, b, h = rng.uniform(.08, .25), rng.uniform(.02, .035), rng.uniform(.014, .028)
        else:
            s = 1 + 1.5 * math.exp(-(z - t.pied) / 1.5)
            a, b, h = rng.uniform(.02, .045) * s, rng.uniform(.015, .03) * s, rng.uniform(.005, .012) * s
            ang = rng.uniform(0, math.pi)
            tang = tang * math.cos(ang) + Vector((0, 0, 1)) * math.sin(ang)
        _coussin(lot, hit[0], hit[1], tang, a, b, h, (0, 0, rng.random(), 1))
        nb += 1
    return lot, nb


FEUILLE = np.array([(0, -1.0), (.35, -.45), (.85, -.35), (.6, .05), (.9, .45), (.35, .55), (0, .35), (-.35, .55),
                    (-.9, .45), (-.6, .05), (-.85, -.35), (-.35, -.45)])


def _feuille(lot, p, nrm, pointe, taille, ton):
    """Feuille de lierre à trois lobes, légèrement creusée, épaisse de 2 mm (fermée)."""
    z = Vector(nrm).normalized()
    y = -(Vector(pointe) - z * Vector(pointe).dot(z)).normalized()
    x = y.cross(z)
    k = len(FEUILLE)
    Vt = []
    for e in (.001, -.001):
        for u, v in FEUILLE:
            Vt.append(tuple(p + (x * u + y * v) * taille + z * (-.12 * u * u * taille + e)))
    tailles = [k, k] + [4] * k
    boucles = list(range(k)) + [k + i for i in reversed(range(k))]
    for i in range(k):
        i2 = (i + 1) % k
        boucles += [i2, i, k + i, k + i2]
    lot.ajoute(Vt, (np.array(tailles), np.array(boucles)), G, (1, 0, ton, 1))


def _tige(lot, pts, nrms, r0):
    """Tige de lierre : tube à cinq pans qui s'amincit, fermé aux deux bouts."""
    ns = 5
    K = len(pts)
    Vt = []
    for i, (p, n) in enumerate(zip(pts, nrms)):
        tg = (pts[min(i + 1, K - 1)] - pts[max(i - 1, 0)]).normalized()
        nn = (n - tg * n.dot(tg)).normalized()
        bb = tg.cross(nn)
        r = r0 * (1 - i / K) ** .6 + .003
        for j in range(ns):
            a = 2 * math.pi * j / ns
            Vt.append(tuple(p + (nn * math.cos(a) + bb * math.sin(a)) * r))
    Vt += [tuple(pts[0]), tuple(pts[-1])]
    c0, c1 = K * ns, K * ns + 1
    tailles, boucles = [], []
    for i in range(K - 1):
        for j in range(ns):
            j2 = (j + 1) % ns
            tailles.append(4)
            boucles += [i * ns + j, i * ns + j2, (i + 1) * ns + j2, (i + 1) * ns + j]
    for j in range(ns):
        j2 = (j + 1) % ns
        tailles += [3, 3]
        boucles += [c0, j2, j, c1, (K - 1) * ns + j, (K - 1) * ns + j2]
    lot.ajoute(Vt, (np.array(tailles), np.array(boucles)), G, (.5, 0, .5, 1))


RACINES_LIERRE = [(-108, 13.5), (-126, 8.0), (-72, 5.5), (160, 11.0), (122, 7.0), (40, 4.5), (75, 9.0)]


def lierre(t, arbres, rng, racines=RACINES_LIERRE):
    """Lierre : tiges qui grimpent du pied en suivant le mur (point le plus proche), ramifiées, feuilles tournées vers
    le dehors. Rend (lot, nombre de feuilles)."""
    lot = Lot()
    haut = Vector((0, 0, 1))
    pile = []
    for a, zmax in racines:
        th = math.radians(a) + rng.normal(0, .03)
        z = t.pied + .3
        rs = t.r_mur(z)
        hit, _ = _touche(arbres, Vector((math.cos(th), math.sin(th), 0)) * (rs + 4) + Vector((0, 0, z)),
                         Vector((-math.cos(th), -math.sin(th), 0)))
        if hit is not None:
            pile.append((hit[0] + hit[1] * .018, hit[1], haut.copy(), zmax, 0, .014))
    feuilles = 0
    while pile:
        p, n, d, zmax, prof, r0 = pile.pop()
        pts, nrms = [p], [n]
        for _ in range(900):
            d = d + Vector(rng.normal(0, .35, 3)) + haut * .28
            d = (d - n * d.dot(n)).normalized()
            r = _plus_proche(arbres, p + d * .07)
            if r is None or r[3] > .5:
                break
            p, n = r[0] + r[1] * .018, r[1]
            pts.append(p)
            nrms.append(n)
            if p.z > zmax:
                break
            if prof < 3 and rng.random() < .05:
                cote = n.cross(haut) * (1 if rng.random() < .5 else -1)
                pile.append((p, n, (cote + haut * .3).normalized(), min(zmax, p.z + rng.uniform(1, 4)), prof + 1,
                             r0 * .6))
        if len(pts) < 3:
            continue
        _tige(lot, pts, nrms, r0)
        for i in [j for j in range(1, len(pts)) for _ in range(rng.poisson(1.6))]:
            p, n = pts[i], nrms[i]
            off = n * rng.uniform(.025, .07) + Vector(rng.normal(0, .05, 3))
            nf = (n * 1.4 + haut * .3 + Vector(rng.normal(0, .3, 3))).normalized()
            pointe = -haut + Vector(rng.normal(0, .7, 3)) + n * .3
            taille = rng.uniform(.06, .12) * (1.15 if p.z < t.pied + 3 else 1)
            _feuille(lot, p + off, nf, pointe, taille, rng.random())
            feuilles += 1
    return lot, feuilles


# ---------------------------------------------------------------- matières finales (Cycles, procédurales)
def _n(nt, typ, **k):
    nd = nt.nodes.new(typ)
    for a, v in k.items():
        setattr(nd, a, v)
    return nd


def _lie(nt, v, s):
    if hasattr(v, 'links'):
        nt.links.new(v, s)
    elif isinstance(v, (tuple, list)):
        s.default_value = (*v, 1) if len(v) == 3 else v
    else:
        s.default_value = v


def _mix(nt, fac, a, b):
    m = nt.nodes.new('ShaderNodeMix')
    m.data_type = 'RGBA'
    ins = [s for s in m.inputs if s.type == 'RGBA']
    _lie(nt, fac, m.inputs[0])
    _lie(nt, a, ins[0])
    _lie(nt, b, ins[1])
    return [o for o in m.outputs if o.type == 'RGBA'][0]


def _maths(nt, op, a, b=0.0, borne=False):
    m = _n(nt, 'ShaderNodeMath', operation=op, use_clamp=borne)
    _lie(nt, a, m.inputs[0])
    _lie(nt, b, m.inputs[1])
    return m.outputs[0]


def _plage(nt, v, a, b, c=0.0, d=1.0):
    m = _n(nt, 'ShaderNodeMapRange', clamp=True)
    _lie(nt, v, m.inputs['Value'])
    m.inputs['From Min'].default_value, m.inputs['From Max'].default_value = a, b
    m.inputs['To Min'].default_value, m.inputs['To Max'].default_value = c, d
    return m.outputs['Result']


def _bruit(nt, vec, echelle, detail=4.0, rug=.55):
    b = _n(nt, 'ShaderNodeTexNoise')
    if vec is not None:
        nt.links.new(vec, b.inputs['Vector'])
    b.inputs['Scale'].default_value = echelle
    b.inputs['Detail'].default_value = detail
    b.inputs['Roughness'].default_value = rug
    return b.outputs['Fac']


def _rampe(nt, fac, arrets):
    r = _n(nt, 'ShaderNodeValToRGB')
    _lie(nt, fac, r.inputs['Fac'])
    el = r.color_ramp.elements
    while len(el) < len(arrets):
        el.new(.5)
    for e, (pos, c) in zip(el, arrets):
        e.position = pos
        e.color = (*c, 1)
    return r.outputs['Color']


def _base(nom):
    m = bpy.data.materials.get(nom) or bpy.data.materials.new(nom)
    m.use_nodes = True
    nt = m.node_tree
    for nd in list(nt.nodes):
        nt.nodes.remove(nd)
    out = _n(nt, 'ShaderNodeOutputMaterial')
    bsdf = _n(nt, 'ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs[0], out.inputs['Surface'])
    att = _n(nt, 'ShaderNodeAttribute', attribute_name='usure')
    co = _n(nt, 'ShaderNodeTexCoord').outputs['Object']
    return nt, bsdf, out, att, co


def _relief(nt, bsdf, h, force, dist=.01):
    bp = _n(nt, 'ShaderNodeBump')
    bp.inputs['Strength'].default_value = force
    bp.inputs['Distance'].default_value = dist
    _lie(nt, h, bp.inputs['Height'])
    nt.links.new(bp.outputs['Normal'], bsdf.inputs['Normal'])


def _canaux(nt, att):
    sep = _n(nt, 'ShaderNodeSeparateColor')
    nt.links.new(att.outputs['Color'], sep.inputs[0])
    return sep.outputs[0], sep.outputs[1], sep.outputs[2]


# teintes de l'étape 5, relevées sur l'image (linéaires) ; rien de plus sombre que #3d3049 sur les rendus
PIERRE_CREME = (.65, .46, .36)
PIERRE_ROSE = (.60, .38, .31)
PIERRE_OCRE = (.60, .50, .41)
MORTIER = (.25, .19, .17)
ARDOISE = ((.10, .12, .25), (.13, .15, .30), (.12, .145, .23))


def matieres():
    """Les huit matières de la source : les six du château, la neige (et glace), le végétal."""
    # pierre (étape 5) : trois teintes de blocs relevées sur l'image (crème rosé, rose soutenu, ocre gris), mortier
    # clair, salissure seulement là où une cause l'explique : coulures sous les appuis et les ressauts, humidité au pied
    # et côté ombre, crasse dans les creux (occlusion), poudre de givre sur les faces tournées vers le ciel
    nt, bsdf, out, att, co = _base('CHA_pierre')
    cou, hum, ton = _canaux(nt, att)
    grain = _bruit(nt, co, 70, 3)
    moyen = _bruit(nt, co, 9, 8, .6)
    famille = _n(nt, 'ShaderNodeValToRGB')
    _lie(nt, ton, famille.inputs['Fac'])
    famille.color_ramp.interpolation = 'CONSTANT'
    el = famille.color_ramp.elements
    el.new(.5)
    for e, (pos, c) in zip(el, ((0, PIERRE_ROSE), (.3, PIERRE_CREME), (.72, PIERRE_OCRE))):
        e.position, e.color = pos, (*c, 1)
    # nuance dans le bloc et d'un bloc à l'autre de la même famille (±12 %)
    eclat = _maths(nt, 'ADD', .85, _maths(nt, 'MULTIPLY', _maths(nt, 'ADD', _maths(nt, 'MULTIPLY', moyen, .6),
                                                                    _maths(nt, 'MULTIPLY', ton, .6)), .25))
    m_ = _n(nt, 'ShaderNodeMix')
    m_.data_type, m_.blend_type = 'RGBA', 'MULTIPLY'
    ins = [x for x in m_.inputs if x.type == 'RGBA']
    m_.inputs[0].default_value = 1.0
    nt.links.new(famille.outputs['Color'], ins[0])
    cmb = _n(nt, 'ShaderNodeCombineColor')
    for k in range(3):
        _lie(nt, eclat, cmb.inputs[k])
    nt.links.new(cmb.outputs[0], ins[1])
    teinte = [x for x in m_.outputs if x.type == 'RGBA'][0]
    c = _mix(nt, _plage(nt, att.outputs['Alpha'], .5, .2), teinte, MORTIER)
    # appareil fin dessiné sur la pierre lisse des détails (gâbles, tympans, chaînages ; nature 0,85) : assises de
    # 0,35 m, joints de 1,5 cm ; les blocs en vraie géométrie (nature 1) n'en ont pas besoin
    xyz = _n(nt, 'ShaderNodeSeparateXYZ')
    nt.links.new(co, xyz.inputs[0])
    uv = _n(nt, 'ShaderNodeCombineXYZ')
    _lie(nt, _maths(nt, 'ADD', xyz.outputs['X'], xyz.outputs['Y']), uv.inputs['X'])
    _lie(nt, xyz.outputs['Z'], uv.inputs['Y'])
    br = _n(nt, 'ShaderNodeTexBrick', offset=.5)
    nt.links.new(uv.outputs[0], br.inputs['Vector'])
    br.inputs['Scale'].default_value = 1.0
    br.inputs['Brick Width'].default_value = .7
    br.inputs['Row Height'].default_value = .35
    br.inputs['Mortar Size'].default_value = .015
    br.inputs['Mortar Smooth'].default_value = .3
    lisse = _maths(nt, 'MULTIPLY', _plage(nt, att.outputs['Alpha'], .78, .82), _plage(nt, att.outputs['Alpha'], .92, .88))
    c = _mix(nt, _maths(nt, 'MULTIPLY', lisse, _maths(nt, 'MULTIPLY', br.outputs['Fac'], .75)), c, MORTIER)
    mp = _n(nt, 'ShaderNodeMapping')
    nt.links.new(co, mp.inputs['Vector'])
    mp.inputs['Scale'].default_value = (14, 14, .7)
    trainee = _plage(nt, _bruit(nt, mp.outputs[0], 1.0, 6), .36, .6)
    c = _mix(nt, _maths(nt, 'MULTIPLY', _maths(nt, 'MULTIPLY', cou, trainee), 1.1, True), c, (.20, .15, .14))
    tache_h = _plage(nt, _bruit(nt, co, 1.6, 5), .3, .7, .45, 1.0)
    c = _mix(nt, _maths(nt, 'MULTIPLY', _maths(nt, 'MULTIPLY', hum, tache_h), .8, True), c, (.15, .15, .09))
    ao = _n(nt, 'ShaderNodeAmbientOcclusion')
    ao.inputs['Distance'].default_value = .08
    c = _mix(nt, _plage(nt, ao.outputs['AO'], .4, 1, .45, 0), c, (.16, .12, .12))
    ao2 = _n(nt, 'ShaderNodeAmbientOcclusion')
    ao2.inputs['Distance'].default_value = 1.2
    ao2.samples = 8
    c = _mix(nt, _plage(nt, ao2.outputs['AO'], .35, .95, .4, 0), c, (.22, .17, .17))
    sz = _n(nt, 'ShaderNodeSeparateXYZ')
    nt.links.new(_n(nt, 'ShaderNodeNewGeometry').outputs['Normal'], sz.inputs[0])
    givre = _maths(nt, 'MULTIPLY', _plage(nt, sz.outputs['Z'], .55, .9),
                   _plage(nt, _bruit(nt, co, 5, 6, .65), .45, .62), True)
    c = _mix(nt, _maths(nt, 'MULTIPLY', givre, .8), c, (.78, .8, .86))
    nt.links.new(c, bsdf.inputs['Base Color'])
    nt.links.new(_plage(nt, givre, 0, 1, .86, .5), bsdf.inputs['Roughness'])
    vor = _n(nt, 'ShaderNodeTexVoronoi')
    nt.links.new(co, vor.inputs['Vector'])
    vor.inputs['Scale'].default_value = 28
    piq = _plage(nt, vor.outputs['Distance'], 0, .12, -1, 0)
    _relief(nt, bsdf, _maths(nt, 'ADD', _maths(nt, 'ADD', _maths(nt, 'MULTIPLY', grain, .3), _maths(nt, 'MULTIPLY', moyen, .7)), _maths(nt, 'MULTIPLY', piq, .25)), .55)
    # ardoise bleu-gris (image : médiane 72, 73, 98), trois nuances par ardoise, poudrée de neige sur les dessus
    nt, bsdf, out, att, co = _base('CHA_ardoise')
    _, _, ton = _canaux(nt, att)
    fam = _n(nt, 'ShaderNodeValToRGB')
    _lie(nt, ton, fam.inputs['Fac'])
    fam.color_ramp.interpolation = 'CONSTANT'
    el = fam.color_ramp.elements
    el.new(.5)
    for e, (pos, c_) in zip(el, ((0, ARDOISE[0]), (.35, ARDOISE[1]), (.8, ARDOISE[2]))):
        e.position, e.color = pos, (*c_, 1)
    c = _mix(nt, _plage(nt, _bruit(nt, co, 3, 4), .3, .7, 0, .35), fam.outputs['Color'], ARDOISE[1])
    sz = _n(nt, 'ShaderNodeSeparateXYZ')
    nt.links.new(_n(nt, 'ShaderNodeNewGeometry').outputs['Normal'], sz.inputs[0])
    poudre = _maths(nt, 'MULTIPLY', _maths(nt, 'MULTIPLY', _plage(nt, _bruit(nt, co, 7, 6, .65), .56, .68),
                                          _plage(nt, _bruit(nt, co, .6, 3), .35, .65)), _plage(nt, sz.outputs['Z'], .3, .6), True)
    nt.links.new(_mix(nt, poudre, c, (.8, .84, .92)), bsdf.inputs['Base Color'])
    nt.links.new(_plage(nt, poudre, 0, 1, .38, .7), bsdf.inputs['Roughness'])
    bsdf.inputs['Specular IOR Level'].default_value = .6
    _relief(nt, bsdf, _bruit(nt, co, 40, 3), .15)
    # or
    nt, bsdf, out, att, co = _base('CHA_or')
    nt.links.new(_mix(nt, _plage(nt, _bruit(nt, co, 30, 4), .4, .7), (1, .71, .33), (.8, .52, .22)), bsdf.inputs['Base Color'])
    bsdf.inputs['Metallic'].default_value = 1
    nt.links.new(_plage(nt, _bruit(nt, co, 12, 3), .35, .65, .22, .45), bsdf.inputs['Roughness'])
    # tissu des bannières : drap rouge tissé, plus sombre et passé là où l'humidité le touche
    nt, bsdf, out, att, co = _base('CHA_tissu')
    _, hum, _ = _canaux(nt, att)
    tr = _n(nt, 'ShaderNodeTexWave', wave_type='BANDS', bands_direction='X')
    nt.links.new(co, tr.inputs['Vector'])
    tr.inputs['Scale'].default_value = 90
    ch = _n(nt, 'ShaderNodeTexWave', wave_type='BANDS', bands_direction='Z')
    nt.links.new(co, ch.inputs['Vector'])
    ch.inputs['Scale'].default_value = 90
    tissage = _maths(nt, 'MULTIPLY', tr.outputs['Fac'], ch.outputs['Fac'])
    c = _mix(nt, _plage(nt, _bruit(nt, co, 4, 5), .3, .7), (.40, .02, .025), (.28, .012, .02))
    c = _mix(nt, _maths(nt, 'MULTIPLY', hum, .5, True), c, (.16, .03, .03))
    nt.links.new(c, bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = .85
    bsdf.inputs['Sheen Weight'].default_value = .6
    _relief(nt, bsdf, tissage, .2, .003)
    # bois et fer : planches de chêne veinées (le fer des pentures garde la même matière, plus lisse par le relief)
    nt, bsdf, out, att, co = _base('CHA_bois_fer')
    mpb = _n(nt, 'ShaderNodeMapping')
    nt.links.new(co, mpb.inputs['Vector'])
    mpb.inputs['Scale'].default_value = (1, 1, .08)
    veine = _n(nt, 'ShaderNodeTexWave', wave_type='RINGS')
    nt.links.new(mpb.outputs[0], veine.inputs['Vector'])
    veine.inputs['Scale'].default_value = 6
    veine.inputs['Distortion'].default_value = 6
    veine.inputs['Detail'].default_value = 4
    c = _rampe(nt, veine.outputs['Fac'], [(0, (.10, .055, .03)), (.5, (.22, .13, .07)), (1, (.30, .19, .1))])
    nt.links.new(c, bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = .72
    _relief(nt, bsdf, veine.outputs['Fac'], .25, .004)
    # vitrail : verres de couleur sertis de plomb, éclairés de l'intérieur (ambre surtout, quelques rouges et bleus)
    nt, bsdf, out, att, co = _base('CHA_verre')
    vr = _n(nt, 'ShaderNodeTexVoronoi', feature='F1')
    nt.links.new(co, vr.inputs['Vector'])
    vr.inputs['Scale'].default_value = 2.6
    vb = _n(nt, 'ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE')
    nt.links.new(co, vb.inputs['Vector'])
    vb.inputs['Scale'].default_value = 2.6
    sep = _n(nt, 'ShaderNodeSeparateColor')
    nt.links.new(vr.outputs['Color'], sep.inputs[0])
    teinte_v = _rampe(nt, sep.outputs[0], [(0, (1, .45, .1)), (.6, (1, .66, .24)), (.92, (.9, .22, .08))])
    plomb = _plage(nt, vb.outputs['Distance'], .015, .035, 1, 0)
    bsdf.inputs['Base Color'].default_value = (.05, .03, .02, 1)
    bsdf.inputs['Roughness'].default_value = .2
    nt.links.new(_mix(nt, plomb, teinte_v, (0, 0, 0)), bsdf.inputs['Emission Color'])
    nt.links.new(_plage(nt, sep.outputs[1], 0, 1, 1.4, 2.4), bsdf.inputs['Emission Strength'])
    # neige (A = 1) et glace (A = 0)
    nt, bsdf, out, att, co = _base('CHA_neige')
    bsdf.inputs['Base Color'].default_value = (.92, .94, 1.0, 1)
    bsdf.inputs['Roughness'].default_value = .6
    bsdf.inputs['Subsurface Weight'].default_value = .25
    bsdf.inputs['Subsurface Scale'].default_value = .03
    _relief(nt, bsdf, _bruit(nt, co, 25, 4), .2)
    glace = _n(nt, 'ShaderNodeBsdfPrincipled')
    glace.inputs['Base Color'].default_value = (.86, .94, 1.0, 1)
    glace.inputs['Roughness'].default_value = .06
    glace.inputs['Transmission Weight'].default_value = 1.0
    glace.inputs['IOR'].default_value = 1.31
    mx = _n(nt, 'ShaderNodeMixShader')
    nt.links.new(att.outputs['Alpha'], mx.inputs[0])
    nt.links.new(glace.outputs[0], mx.inputs[1])
    nt.links.new(bsdf.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], out.inputs['Surface'])
    # végétal : mousse (R = 0), tige (0,5), feuille de lierre (1)
    nt, bsdf, out, att, co = _base('CHA_vegetal')
    typ, _, ton = _canaux(nt, att)
    mou = _rampe(nt, ton, [(0, (.025, .04, .01)), (1, (.07, .085, .02))])
    feu = _rampe(nt, ton, [(0, (.006, .022, .005)), (1, (.025, .065, .012))])
    c = _mix(nt, _plage(nt, typ, .75, .9), mou, feu)
    c = _mix(nt, _plage(nt, _maths(nt, 'ABSOLUTE', _maths(nt, 'SUBTRACT', typ, .5)), .1, 0), c, (.045, .028, .015))
    nt.links.new(c, bsdf.inputs['Base Color'])
    nt.links.new(_plage(nt, typ, .75, .9, .9, .42), bsdf.inputs['Roughness'])
    bsdf.inputs['Sheen Weight'].default_value = .4
    _relief(nt, bsdf, _bruit(nt, co, 120, 3), .25, .004)
    return [bpy.data.materials[n] for n in MATIERES]
