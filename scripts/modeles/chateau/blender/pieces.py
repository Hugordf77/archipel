"""Château, étape 4 : toutes les pièces au niveau de la pièce témoin, sur les cotes calées de l'étape 1. Bibliothèque.

Repère du monde (étape 1) : Z en haut, le portail regarde vers -Y, z = 0 au seuil de la porte et dans la cour basse,
z = -10 au pied des murs extérieurs (rocher), z = 33,74 sur la terrasse du socle.
Une pièce (`Piece`) rassemble :
  noyau      volumes lisses percés par booléens (fond des joints, cordons, corniches, toitures porteuses) ;
  parements  surfaces appareillées, rondes (`Cyl`) ou planes (`Plan`), avec leurs ouvertures et leurs jonctions ;
  details    modules de l'étape 2 posés (baies, consoles, merlons, pinacles, lucarnes, bannières, fanions...) ;
  pierres    pierres monolithes (archères), jointes à l'appareil ;
  toits      cônes et pans plans à couvrir d'ardoises, égouts à givrer ;
  lierre     pieds de lierre (parement, position, hauteur atteinte).
Les couches (appareil, ardoises, givre, neige, mousse, lierre) sont tirées de ces données par les règles de la tour
témoin (temoin.py). Deux niveaux : « hd » (source haute définition, celle de la pièce témoin) et « ensemble » (même
construction, géométrie allégée, pour assembler et rendre le château entier sur une machine de 8 Go).
"""
import heapq
import json
import math
import os
import zlib
from collections import Counter

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

import modules as M
import temoin as T
import volumes as VOL

P, A, O, Tx, B, V = range(6)
N, G = T.N, T.G
JOINT, CREUX = T.JOINT, T.CREUX
PIED = -10.0
OMBRE = np.array([math.cos(T.OMBRE), math.sin(T.OMBRE), 0.0])
ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.abspath(os.path.join(ICI, '../../../..'))
PR = json.load(open(os.path.join(RACINE, 'captures/blender/chateau/etape1/calage.json')))['params']
# Élan « féerique » (20/12/2026, demandes de l'utilisateur : « ça manque de tours hautes », puis « je veux les tours
# plus hautes, je veux vraiment que ça aille haut ») : les tours montent en gradins vers la grande tour (angles vers
# 100 m, second rang et tourelles du logis vers 130 m, grande tour vers 235 m) ; écart voulu aux volumes calés de
# l'étape 1, comme les cônes galbés (score de silhouette en baisse, accepté)
REHAUSSE = {'TP': 20.0, 'TC': 24.0, 'TR': 22.0, 'TB': 18.0}   # fûts des tours d'angle (m)
PR['T2_zs'] += 32.0
PR['T3_zs'] += 30.0
PR['TL_zs'] += 24.0
PR['G_z1'] += 24.0
Z_SOCLE = PR['S_z']
CENTRE = np.array([0.0, 5.0])


def graine(*cle):
    return zlib.crc32(repr(cle).encode()) & 0xffffffff


def centre_tour(nom):
    t = nom[:2]
    s = -1 if nom[2] == 'G' else 1
    return np.array([s * PR[t + '_x'], PR[t + '_y']])


def _enceinte():
    return np.array([centre_tour(n) for n in ('TCG', 'TPG', 'TPD', 'TCD', 'TRD', 'TBD', 'TBG', 'TRG')])


def dans_polygone(xy, poly):
    x, y = xy[:, 0], xy[:, 1]
    dedans = np.zeros(len(xy), bool)
    n = len(poly)
    for i in range(n):
        x0, y0 = poly[i]
        x1, y1 = poly[(i + 1) % n]
        dedans ^= ((y0 > y) != (y1 > y)) & (x < (x1 - x0) * (y - y0) / (y1 - y0 + 1e-12) + x0)
    return dedans


def sol(V):
    """Hauteur du sol sous chaque point : rocher (-10) hors de l'enceinte, cour (0) dedans, terrasse du socle."""
    V = np.asarray(V)
    s = np.where(dans_polygone(V[:, :2], _enceinte()), 0.0, PIED)
    sx, y0, y1 = PR['S_l'], PR['S_y0'], PR['S_y1']
    sur = (np.abs(V[:, 0]) < sx + 1) & (V[:, 1] > y0 - 1) & (V[:, 1] < y1 + 1) & (V[:, 2] > Z_SOCLE - .5)
    return np.where(sur, Z_SOCLE, s)


# ---------------------------------------------------------------- assises partagées
_ASSISES = {}


def assises(cle, z0, z1, hmin, hmax):
    """Hauteurs des assises d'une zone ; les faces qui donnent la même clé ont les mêmes assises (coins harpés)."""
    k = (cle, round(z0, 3), round(z1, 3))
    if k not in _ASSISES:
        rng = np.random.default_rng(graine(*k))
        L = z1 - z0
        n = max(1, round(L / ((hmin + hmax) / 2)))
        h = rng.uniform(hmin, hmax, n)
        _ASSISES[k] = z0 + np.concatenate([[0], np.cumsum(h * L / h.sum())])
    return _ASSISES[k]


def _soustrait(a, b, trous):
    """Intervalle [a, b] moins une liste d'intervalles (centre, demi-largeur)."""
    out = [(a, b)] if b > a else []
    for c, h in sorted(trous):
        lo, hi = c - h, c + h
        nv = []
        for x0, x1 in out:
            if hi <= x0 or lo >= x1:
                nv.append((x0, x1))
                continue
            if lo > x0:
                nv.append((x0, lo))
            if hi < x1:
                nv.append((hi, x1))
        out = nv
    return out


# ---------------------------------------------------------------- parements
class Parement:
    """Surface appareillée. zones : [(z0, z1, o0, o1, hmin, hmax)] ; o : décalage du noyau (rayon d'un fût, retrait d'un
    mur plan) en bas et en haut de la zone (talus). ouv : [(t, z, demi-largeur(a, b), z d'appui relatif, demi-largeur de
    coulure)]. fixes : interdits [(t centre, demi(z, om) en paramètre ou None, z du haut)]."""

    def __init__(s, zones, cle):
        s.zones, s.cle, s.ouv, s.fixes = zones, cle, [], []

    def off(s, z):
        for z0, z1, o0, o1, _, _ in s.zones:
            if z0 - 1e-6 <= z <= z1 + 1e-6:
                return o0 + (o1 - o0) * (z - z0) / max(z1 - z0, 1e-9)
        return None

    @staticmethod
    def off_v(Z, z0, z1, o0, o1):
        return o0 + (o1 - o0) * (Z - z0) / max(z1 - z0, 1e-9)

    def matrice(s, t, z, o=None):
        o = s.off(z) if o is None else o
        if o is None:
            o = s.zones[-1][3]
        p = s.pos(np.array([t]), np.array([z]), np.array([o]))[0]
        n = s.normale(np.array([t]))[0]
        return M.Mz(math.atan2(n[1], n[0]) + math.pi / 2, tuple(p))

    def interdits(s, za, zb, om):
        out = []
        for to, zo, hw, _, _ in s.ouv:
            d = hw(za - zo, zb - zo)
            if d is not None:
                out.append((to, (d + JOINT) / s.echelle(om)))
        for tc, demi, zmax in s.fixes:
            if za < zmax:
                h = demi(.5 * (za + zb), om)
                if h is not None:
                    out.append((tc, h))
        return out


class Cyl(Parement):
    def __init__(s, cx, cy, zones, cle):
        super().__init__(zones, cle)
        s.cx, s.cy = cx, cy

    def pos(s, T_, Z, O_):
        return np.stack([s.cx + O_ * np.cos(T_), s.cy + O_ * np.sin(T_), Z], -1)

    def normale(s, T_):
        return np.stack([np.cos(T_), np.sin(T_), np.zeros_like(T_)], -1)

    def echelle(s, om):
        return om

    def libres(s, za, zb, om, c, rng):
        inter = [(a % (2 * math.pi), min(h, math.pi)) for a, h in s.interdits(za, zb, om)]
        if any(h >= math.pi - 1e-6 for _, h in inter):
            return []
        return [(x0, x1, False, False) for x0, x1 in T._arcs_libres(inter, rng)]

    def sur_noyau(s, ctr):
        r = np.hypot(ctr[:, 0] - s.cx, ctr[:, 1] - s.cy)
        m = np.zeros(len(ctr), bool)
        for z0, z1, o0, o1, _, _ in s.zones:
            dans = (ctr[:, 2] > z0 + .02) & (ctr[:, 2] < z1 - .02)
            m |= dans & (np.abs(r - s.off_v(ctr[:, 2], z0, z1, o0, o1)) < .05)
        return m

    def surface(s):
        return sum(2 * math.pi * .5 * (o0 + o1) * (z1 - z0) for z0, z1, o0, o1, _, _ in s.zones)


class Plan(Parement):
    """Mur plan : normale extérieure n (horizontale), paramètre t le long de u = (-n.y, n.x) depuis l'origine a.
    coins : angles saillants harpés au début et à la fin (assises paires : le début déborde ; impaires : la fin).
    cyls : fûts qui coupent la face [(cx, cy, rayon(z), z du haut)]. haut : rampe (ta, za, tb, zb) du haut du mur."""

    def __init__(s, a, n, t0, t1, zones, cle, coins=(False, False), haut=None):
        super().__init__(zones, cle)
        s.a = np.array([a[0], a[1], 0.0])
        n = np.array([n[0], n[1], 0.0]) / math.hypot(n[0], n[1])
        s.n, s.u = n, np.array([-n[1], n[0], 0.0])
        s.t0, s.t1, s.coins, s.haut = t0, t1, coins, haut
        s.cyls = []

    def pos(s, T_, Z, O_):
        return s.a + T_[..., None] * s.u + O_[..., None] * s.n + Z[..., None] * np.array([0, 0, 1.0])

    def normale(s, T_):
        return np.broadcast_to(s.n, np.shape(T_) + (3,)).copy()

    def echelle(s, om):
        return 1.0

    def t_de(s, xy):
        return float((np.array([xy[0], xy[1], 0.0]) - s.a) @ s.u)

    def libres(s, za, zb, om, c, rng):
        a, b = s.t0, s.t1
        k0 = k1 = False
        if s.coins[0]:
            if c % 2 == 0:
                a, k0 = a - CREUX, True
            else:
                a += .06 + JOINT
        if s.coins[1]:
            if c % 2 == 1:
                b, k1 = b + CREUX, True
            else:
                b -= .06 + JOINT
        if s.haut is not None:
            ta, zha, tb, zhb = s.haut
            if abs(zhb - zha) < 1e-9:
                if zb > zha:
                    return []
            else:
                k = (zhb - zha) / (tb - ta)
                tl = ta + (zb - zha) / k
                if k > 0:
                    a = max(a, tl)
                else:
                    b = min(b, tl)
        inter = s.interdits(za, zb, om)
        zm = .5 * (za + zb)
        for cx, cy, rfn, zmax in s.cyls:
            if za >= zmax:
                continue
            r = rfn(zm)
            q = np.array([cx, cy, 0.0]) - s.a
            d = om - q @ s.n
            if abs(d) < r:
                inter.append((q @ s.u, math.sqrt(r * r - d * d)))
        return [(x0, x1, k0 and abs(x0 - a) < 1e-9, k1 and abs(x1 - b) < 1e-9) for x0, x1 in _soustrait(a, b, inter)]

    def sur_noyau(s, ctr):
        d = (ctr - s.a) @ s.n
        t = (ctr - s.a) @ s.u
        m = np.zeros(len(ctr), bool)
        for z0, z1, o0, o1, _, _ in s.zones:
            dans = (ctr[:, 2] > z0 + .02) & (ctr[:, 2] < z1 - .02) & (t > s.t0 - .1) & (t < s.t1 + .1)
            m |= dans & (np.abs(d - s.off_v(ctr[:, 2], z0, z1, o0, o1)) < .05)
        return m

    def surface(s):
        return sum(max(s.t1 - s.t0, 0) * (z1 - z0) for z0, z1, _, _, _, _ in s.zones)


# ---------------------------------------------------------------- pièce
def _bbox(bm):
    if not bm.verts:
        return np.zeros(3), np.zeros(3)
    co = np.array([tuple(v.co) for v in bm.verts])
    return co.min(0), co.max(0)


def _coques_bm(bm):
    """Coques (composantes connexes par les arêtes) d'un bmesh, chacune dans un bmesh neuf."""
    vu, out = set(), []
    for f0 in bm.faces:
        if f0 in vu:
            continue
        pile, fs = [f0], []
        vu.add(f0)
        while pile:
            f = pile.pop()
            fs.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g not in vu:
                        vu.add(g)
                        pile.append(g)
        if len(fs) == len(bm.faces):
            return [bm]
        nb = bmesh.new()
        vm = {}
        for f in fs:
            vs = []
            for v in f.verts:
                if v not in vm:
                    vm[v] = nb.verts.new(v.co)
                vs.append(vm[v])
            nb.faces.new(vs).material_index = f.material_index
        out.append(nb)
    return out


class Piece:
    def __init__(s, nom, pied=PIED):
        s.nom, s.pied = nom, pied
        s.prims, s.coupes = [], []
        s.details = bmesh.new()
        s.pierres = bmesh.new()
        s.parements = []
        s.cones, s.pans, s.egouts = [], [], []
        s.lierre = []
        s.coulures, s.ressauts = [], []
        s.inv = Counter()
        s.neige = True
        s.volumes = []  # noms des volumes de l'étape 1 qui sont cette pièce (pas d'occultation de soi-même)

    def noyau_prim(s, bm, M_=None):
        if M_ is not None:
            bmesh.ops.transform(bm, matrix=M_, verts=bm.verts)
        s.prims.append(bm)
        return bm

    def coupe(s, bm, M_):
        c = M.nouveau((bm, M_))
        s.coupes.append((c, _bbox(c)))

    def noyau(s):
        """Réunion des volumes du noyau ; chaque coque fermée est percée à part par les coupes qui la touchent (le
        booléen ne reçoit jamais des coques qui se chevauchent)."""
        out = bmesh.new()
        for bm in s.prims:
            for cq in _coques_bm(bm):
                lo, hi = _bbox(cq)
                cs = [(c, Matrix.Identity(4)) for c, (a, b) in s.coupes if (a < hi + .01).all() and (b > lo - .01).all()]
                M.fusion(out, M.perce(cq, cs) if cs else cq)
        return out

    def det(s, bm, M_=None):
        M.fusion(s.details, bm, M_)

    def recouverte(s, Mt, l, h):
        """Une ouverture (demi-largeur l, hauteur h, repère Mt face -Y) serait cachée par un autre ouvrage."""
        return any(enterre(s, Mt @ Vector((x, -.35, zz)), .02) for x in (-l, 0.0, l) for zz in (.2, h - .2))

    def baie(s, par, t, z, w=.55, z0=1.8, cadre=.22, saillie=.12, larg=.75, compte='baies'):
        hw, zb = T._forme_baie(w, z0, cadre)
        Mt = par.matrice(t, z)
        if s.recouverte(Mt, w + cadre, z0 + w + cadre):
            return
        par.ouv.append((t, z, hw, zb, larg))
        s.coupe(M.coupe_baie(w, z0, 4.0), Mt)
        s.det(_cache('baie', w, z0, cadre, saillie), Mt)
        s._coulure(par, t, z + zb, larg)
        s.inv[compte] += 1

    def archere(s, par, t, z):
        hw, zb = T._forme_archere()
        Mt = par.matrice(t, z)
        if s.recouverte(Mt, .3, 1.6):
            return
        par.ouv.append((t, z, hw, zb, .3))
        s.coupe(M.coupe_archere(0, 1.6), Mt)
        M.fusion(s.pierres, _cache('pierre_archere'), Mt)
        s._coulure(par, t, z + zb, .3)
        s.inv['archeres'] += 1

    def remplage(s, par, t, z, w=1.5, z0=4.6):
        hw, zb = T._forme_baie(w, z0, .4)
        par.ouv.append((t, z, hw, zb - .3, 1.4))
        Mt = par.matrice(t, z)
        s.coupe(M.coupe_remplage(w, z0, 4.0), Mt)
        s.det(_cache('remplage', w, z0), Mt)
        s._coulure(par, t, z - .5, 1.4)
        s.inv['grandes_baies'] += 1

    def _coulure(s, par, t, z, larg):
        o = par.off(z)
        if o is None:
            o = par.off(z + .5) or par.zones[-1][3]
        p = par.pos(np.array([t]), np.array([z]), np.array([o]))[0]
        n = par.normale(np.array([t]))[0]
        s.coulures.append((p, np.array([-n[1], n[0], 0.0]), n, larg))

    def banniere(s, par, t, z, l=4.2, h=12.0):
        o = par.off(z + h / 2)
        o = par.off(z) if o is None else o
        Mt = par.matrice(t, z, o + CREUX)
        s.det(T.banniere(l, h), Mt)
        for x in (-l / 2 - .1, l / 2 + .1):  # pattes de fer qui tiennent la hampe au mur (qui fuit sur un fût rond)
            rec = o - math.sqrt(max(o * o - x * x, 0)) if isinstance(par, Cyl) else 0.0
            s.det(M.poutre((x, -.12, h + .1), (x, CREUX + .06 + rec, h + .1), .07, B), Mt)
            s.det(M.poutre((x, -.04, h + .1), (x, CREUX + .06 + rec, h - .35), .05, B), Mt)
        s.inv['bannieres'] += 1


_CACHE = {}


def _pierre_archere():
    return M.plaque([[(-.4, -.25), (.4, -.25), (.4, 1.85), (-.4, 1.85)], M.contour_archere(0, 1.6)], CREUX + .065, P,
                    -CREUX - .008)


def _cache(nom, *a):
    """Modules de l'étape 2 construits une fois et posés plusieurs fois (ne jamais modifier le bmesh rendu)."""
    k = (nom,) + a
    if k not in _CACHE:
        _CACHE[k] = {
            'baie': lambda: M.baie(*a), 'remplage': lambda: M.remplage(*a), 'pinacle': lambda: M.pinacle(*a),
            'merlon': lambda: M.merlon(*a), 'console': lambda: M.console(*a), 'epi': lambda: M.epi(*a),
            'fanion': lambda: M.fanion(*a), 'lucarne': lambda: M.lucarne(*a), 'echauguette': lambda: M.echauguette(*a),
            'fleuron': lambda: M.fleuron(*a), 'crochet': lambda: M.crochet(*a), 'statue': lambda: statue(*a),
            'pierre_archere': _pierre_archere, 'arcature': lambda: _arcature(),
        }[nom]()
    return _CACHE[k]


# ---------------------------------------------------------------- couche : appareil
def appareil(pc, rng, niveau='hd'):
    """Blocs de pierre de taille sur tous les parements de la pièce (règles de la tour témoin). Rend (lot, blocs)."""
    lot = T.Lot()
    hd = niveau == 'hd'
    gab = {}
    nb = 0
    cols = []
    for par in pc.parements:
        for iz, (z0, z1, o0, o1, hmin, hmax) in enumerate(par.zones):
            if z1 - z0 < .15:
                continue
            zs = assises((par.cle, iz), z0, z1, hmin, hmax)
            for c in range(len(zs) - 1):
                za, zb = zs[c], zs[c + 1]
                om = par.off_v(.5 * (za + zb), z0, z1, o0, o1)
                sc = par.echelle(om)
                for ta, tb, k0, k1 in par.libres(za, zb, om, c, rng):
                    S = (tb - ta) * sc
                    if S < .12:
                        continue
                    lgs = T._longueurs(S, zb - za, rng)
                    th = ta
                    for i, lg in enumerate(lgs):
                        nb += 1
                        coin = (k0 and i == 0) or (k1 and i == len(lgs) - 1)
                        a0, a1 = th + JOINT / 2 / sc, th + lg / sc - JOINT / 2 / sc
                        th += lg / sc
                        # au niveau ensemble, un bloc plat sur un fût rond s'enfonce en son milieu (flèche L²/8R) et
                        # laisse voir le fond des joints : découpé pour que la flèche reste sous 6 mm
                        nu_c = max(1, math.ceil(lg / math.sqrt(8 * sc * .006))) if isinstance(par, Cyl) else 1
                        nu, nv = (max(2, math.ceil(lg / .3)), 2) if hd else (nu_c, 1)
                        if (nu, nv) not in gab:
                            gab[(nu, nv)] = T._gabarit(nu, nv)
                        F, bord = gab[(nu, nv)]
                        U, W = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1))
                        Tt = a0 + (a1 - a0) * U
                        Z = (za + JOINT / 2) + (zb - za - JOINT) * W
                        base = par.off_v(Z, z0, z1, o0, o1)
                        sail = CREUX + np.clip(rng.normal(0, .004), -.008, .008) + (.025 if coin else 0)
                        if hd:
                            bombe = rng.uniform(0, .008 + (.012 if coin else 0)) * np.sin(np.pi * U) * np.sin(np.pi * W)
                            rf = (base + sail + bombe + rng.uniform(-.004, .004) * (2 * U - 1)
                                  + rng.uniform(-.003, .003) * (2 * W - 1) + rng.normal(0, .0015, U.shape)).ravel()
                            for _ in range(rng.poisson(2.2 if coin else 1.5)):
                                j = rng.integers(len(bord))
                                p = rng.uniform(.015, .04)
                                rf[bord[j]] -= p
                                rf[bord[j - 1]] -= p * .35
                                rf[bord[(j + 1) % len(bord)]] -= p * .35
                        else:
                            rf = (base + sail).ravel()
                        rb = (base - .06).ravel()
                        tt, zz = Tt.ravel(), Z.ravel()
                        Vb = np.concatenate([par.pos(tt, zz, rf), par.pos(tt, zz, rb)])
                        lot.ajoute(Vb, F, P)
                        cols.append((Vb, par.normale(np.concatenate([tt, tt])),
                                     rng.beta(2.2, 2.2) * (.8 if coin else 1) + (.12 if coin else 0)))
    if len(pc.pierres.verts):
        pa = T.lot_bm(pc.pierres)
        lot.ajoute(pa.V[0], (pa.tailles[0], pa.boucles[0]), pa.mats[0])
        pc.pierres.normal_update()
        cols.append((pa.V[0], np.array([tuple(v.normal) for v in pc.pierres.verts]), rng.beta(2.2, 2.2)))
    if not cols:
        return lot, 0
    Vt = np.concatenate([c[0] for c in cols])
    Nt = np.concatenate([c[1] for c in cols])
    ton = np.concatenate([np.full(len(c[0]), c[2]) for c in cols])
    lot.C = [usure(pc, Vt, Nt, ton, 1.0)]
    return lot, nb


def usure(pc, V, Nrm, ton, nature):
    """Couleur « usure » (R coulure, G humidité, B teinte, A nature) : coulures sous les appuis et les ressauts,
    humidité près du sol (rocher, cour ou terrasse) et du côté ombre."""
    V = np.asarray(V, float)
    z = V[:, 2]
    cou = np.zeros(len(V))
    for p, u, n, larg in pc.coulures:
        d = V - p
        dx, dn, dz = d @ u, d @ n, d[:, 2]
        cou += np.exp(-(dx / larg) ** 2) * (dz < 0) * np.exp(-np.clip(-dz, 0, None) / 3.5) * (np.abs(dn) < .8)
    for zc in pc.ressauts:
        cou += .3 * (z < zc) * np.exp(-np.clip(zc - z, 0, None) / 1.2)
    h = np.clip(z - sol(V), 0, None)
    hum = np.exp(-h / 2.5) + .45 * np.clip(np.asarray(Nrm) @ OMBRE, 0, None) * np.exp(-h / 12)
    C = np.empty((len(V), 4))
    C[:, 0] = np.clip(cou, 0, 1)
    C[:, 1] = np.clip(hum, 0, 1)
    C[:, 2] = ton
    C[:, 3] = nature
    return C


def usure_noyau(pc, me):
    nb = len(me.polygons)
    if nb == 0:
        return
    ctr = np.empty(nb * 3)
    me.polygons.foreach_get('center', ctr)
    ctr = ctr.reshape(-1, 3)
    nrm = np.empty(nb * 3)
    me.polygons.foreach_get('normal', nrm)
    joint = np.zeros(nb, bool)
    for par in pc.parements:
        joint |= par.sur_noyau(ctr)
    mats = np.empty(nb, np.int32)
    me.polygons.foreach_get('material_index', mats)
    nat = np.where(joint, 0.0, np.where(mats == A, 1.0, .85))
    # maçonnerie lisse : teinte crème (famille du milieu, 0,3 à 0,72), nuancée lentement
    ton = np.where(mats == A, .5, .5 + .12 * np.sin(ctr[:, 0] * .7 + np.cos(ctr[:, 1] * .5)) * np.cos(ctr[:, 2] * .4))
    C = usure(pc, ctr, nrm.reshape(-1, 3), ton, nat)
    tot = np.empty(nb, np.int32)
    me.polygons.foreach_get('loop_total', tot)
    ca = me.color_attributes.new('usure', 'FLOAT_COLOR', 'CORNER')
    ca.data.foreach_set('color', np.repeat(C, tot, axis=0).astype(np.float32).ravel())


def usure_details(pc, me):
    n = len(me.vertices)
    if n == 0:
        return
    V_ = np.empty(n * 3)
    me.vertices.foreach_get('co', V_)
    V_ = V_.reshape(-1, 3)
    Nn = np.empty(n * 3)
    me.vertices.foreach_get('normal', Nn)
    ton = .5 + .12 * np.sin(V_[:, 0] * 1.7 + np.cos(V_[:, 1] * 1.3)) * np.cos(V_[:, 2] * .9)
    ca = me.color_attributes.new('usure', 'FLOAT_COLOR', 'POINT')
    ca.data.foreach_set('color', usure(pc, V_, Nn.reshape(-1, 3), ton, .85).astype(np.float32).ravel())


# ---------------------------------------------------------------- couche : ardoises
_PLAQUE = [[0, 1, 2, 3, 4, 5], [11, 10, 9, 8, 7, 6]] + [[(i + 1) % 6, i, 6 + i, 6 + (i + 1) % 6] for i in range(6)]


def _forme_ardoise(hd, longueur, c=.035):
    if hd:
        return np.array([-1, -1, 1, 1, 1, -1.0]), np.array([c, 0, 0, c, longueur, longueur]), _PLAQUE
    return np.array([-1, 1, 1, -1.0]), np.array([0, 0, longueur, longueur]), [[0, 1, 2, 3]]


def ardoises_cone(cn, rng, niveau='hd', pureau=.14, longueur=.36, largeur=.30, ep=.010):
    """Ardoises en rangs réels sur un cône à coyau (règles de la tour témoin). cn : dict cx, cy, re, ze, hc, coyau,
    exclus [(angle, demi-largeur m, z0, z1)]. Rend (lot, nombre) ; le lot contient le cône lisse qui les porte."""
    cx, cy, re, ze, hc, coy = cn['cx'], cn['cy'], cn['re'], cn['ze'], cn['hc'], cn.get('coyau', .9)
    creux = cn.get('creux', CREUX_CONE)
    pts = np.array(M.profil_cone(re, ze, hc, coy, creux))
    seg = np.diff(pts, axis=0)
    lg = np.hypot(seg[:, 0], seg[:, 1])
    cum = np.concatenate([[0], np.cumsum(lg)])

    def prof(s_):
        s_ = np.asarray(s_, float)
        i = np.clip(np.searchsorted(cum, s_, side='right') - 1, 0, len(seg) - 1)
        u = (s_ - cum[i]) / lg[i]
        rz = pts[i] + seg[i] * u[..., None]
        d = seg[i] / lg[i][..., None]
        return rz[..., 0], rz[..., 1], d[..., 0], d[..., 1]
    hd = niveau == 'hd'
    c = .035
    ou, ov, F = _forme_ardoise(hd, longueur, c)
    plat = np.array(sum(F, []))
    tf = [len(f) for f in F]
    lot = T.Lot()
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
        garde = np.ones(n, bool)
        for al, hl, z0, z1 in cn.get('exclus', ()):
            garde &= ~((np.abs(np.angle(np.exp(1j * (thc - al)))) * rb_ < hl) & (zb_ + longueur > z0) & (zb_ < z1))
        thc, demi = thc[garde], demi[garde]
        m = len(thc)
        if m == 0:
            continue
        hw = demi * rb_
        uf = np.where(np.abs(ov[None, :]) < 1e-9, ou[None, :] * (1 - c / hw[:, None]), ou[None, :]) if hd else ou[None, :]
        r, z, dr, dz = prof(sb + ov[None, :] + np.zeros((m, 1)))
        nr, nz = dz, -dr
        leve = rng.uniform(-.003, .003, (m, 1))
        rot = rng.uniform(-.025, .025, (m, 1))
        th = thc[:, None] + uf * demi[:, None] + rot * (ov[None, :] / longueur - .5)
        off_b = .003 + .024 * (1 - ov[None, :] / longueur) + leve
        couches = []
        for off in ((off_b + ep, off_b) if hd else (off_b + ep,)):
            rr = r + off * nr
            couches.append(np.stack([cx + rr * np.cos(th), cy + rr * np.sin(th), z + off * nz], -1))
        Vs = np.concatenate(couches, 1)
        nvs = Vs.shape[1]
        Cs = np.zeros((m, nvs, 4))
        Cs[..., 2] = rng.beta(2, 2, m)[:, None]
        Cs[..., 3] = 1
        lot.ajoute(Vs.reshape(-1, 3), (np.tile(tf, m), (plat[None, :] + nvs * np.arange(m)[:, None]).ravel()), A,
                   Cs.reshape(-1, 4))
        total += m
    lc = T.lot_bm(M.cone(re, ze, hc, coy, 48 if re > 2.5 else 32, creux), (0, 0, .5, 1))
    lot.ajoute(lc.V[0] + np.array([cx, cy, 0]), (lc.tailles[0], lc.boucles[0]), lc.mats[0], lc.C[0])
    return lot, total


def ardoises_pan(pan, rng, niveau='hd', pureau=.14, longueur=.36, largeur=.30, ep=.010):
    """Ardoises en rangs sur un pan plan : égout E0 -> E1 (horizontal), haut T0 -> T1 (faîtage, ou pointe si T0 = T1).
    pan : dict E0, E1, T0, T1, exclus_cyl [(cx, cy, r)], exclus_uv [(u0, u1, v0, v1)]. Rend (lot, nombre)."""
    E0, E1, T0, T1 = (np.array(pan[k], float) for k in ('E0', 'E1', 'T0', 'T1'))
    u = (E1 - E0) / np.linalg.norm(E1 - E0)
    mid = .5 * (T0 + T1) - .5 * (E0 + E1)
    dv = mid - u * (mid @ u)
    Lv = np.linalg.norm(dv)
    dv /= Lv
    nf = np.cross(u, dv)
    if nf[2] < 0:
        nf = -nf
    hd = niveau == 'hd'
    c = .035
    ou, ov, F = _forme_ardoise(hd, longueur, c)
    plat = np.array(sum(F, []))
    tf = [len(f) for f in F]
    lot = T.Lot()
    total, k = 0, 0
    while True:
        v = k * pureau - .04
        if v + longueur * .5 > Lv:
            break
        k += 1
        f = np.clip((v + longueur * .5) / Lv, 0, 1)
        uL = ((E0 + (T0 - E0) * f) - E0) @ u
        uR = ((E1 + (T1 - E1) * f) - E0) @ u
        W = uR - uL
        if W < largeur * .6:
            continue
        n = max(1, round(W / largeur))
        w = W / n
        dec = .5 * (k % 2)
        cu = uL + (np.arange(n) + .5) * w + (dec * w if n > 1 else 0) * (np.arange(n) < n - 1) + rng.uniform(-.015, .015, n)
        demi = (w / 2 - .004) * rng.uniform(.93, 1.0, n)
        garde = (cu - demi > uL - .02) & (cu + demi < uR + .02)
        P0 = E0[None, :] + cu[:, None] * u[None, :] + v * dv[None, :]
        for ex in pan.get('exclus_cyl', ()):
            garde &= np.hypot(P0[:, 0] - ex[0], P0[:, 1] - ex[1]) > ex[2] + .1
        for u0, u1, v0, v1 in pan.get('exclus_uv', ()):
            garde &= ~((cu + demi > u0) & (cu - demi < u1) & (v + longueur > v0) & (v < v1))
        cu, demi = cu[garde], demi[garde]
        m = len(cu)
        if m == 0:
            continue
        uf = np.where(np.abs(ov[None, :]) < 1e-9, ou[None, :] * (1 - c / demi[:, None]), ou[None, :]) if hd else ou[None, :]
        leve = rng.uniform(-.003, .003, (m, 1))
        rot = rng.uniform(-.012, .012, (m, 1))
        U = cu[:, None] + uf * demi[:, None] + rot * (ov[None, :] - longueur / 2)
        Vv = v + ov[None, :] + np.zeros((m, 1))
        off_b = .003 + .024 * (1 - ov[None, :] / longueur) + leve + (.03 if k <= 2 else 0)
        couches = []
        for off in ((off_b + ep, off_b) if hd else (off_b + ep,)):
            couches.append(E0 + U[..., None] * u + Vv[..., None] * dv + off[..., None] * nf)
        Vs = np.concatenate(couches, 1)
        nvs = Vs.shape[1]
        Cs = np.zeros((m, nvs, 4))
        Cs[..., 2] = rng.beta(2, 2, m)[:, None]
        Cs[..., 3] = 1
        lot.ajoute(Vs.reshape(-1, 3), (np.tile(tf, m), (plat[None, :] + nvs * np.arange(m)[:, None]).ravel()), A,
                   Cs.reshape(-1, 4))
        total += m
    return lot, total


# ---------------------------------------------------------------- couche : givre
def egout_cercle(cx, cy, re, ze):
    a = np.linspace(0, 2 * math.pi, max(24, int(2 * math.pi * re / .05)), endpoint=False)
    er = np.stack([np.cos(a), np.sin(a), np.zeros_like(a)], 1)
    return (np.array([cx, cy, ze - .04]) + er * (re + .06), er, True)


def egout_ligne(a, b, n_out, exclus_cyl=()):
    """Égout droit de a à b (le dessous de la rive est à z - 0,3) : morceaux hors des fûts qui le coupent."""
    a, b = np.array(a, float), np.array(b, float)
    k = max(2, int(np.linalg.norm(b - a) / .05))
    t = np.linspace(0, 1, k)
    p = a + (b - a) * t[:, None]
    p[:, 2] -= .04
    n = np.array([n_out[0], n_out[1], 0.0])
    n /= np.linalg.norm(n)
    garde = np.ones(k, bool)
    for cx, cy, r in exclus_cyl:
        garde &= np.hypot(p[:, 0] - cx, p[:, 1] - cy) > r + .15
    out = []
    i = 0
    while i < k:
        if not garde[i]:
            i += 1
            continue
        j = i
        while j < k and garde[j]:
            j += 1
        if j - i >= 3:
            out.append((p[i:j] + n * .06, np.tile(n, (j - i, 1)), False))
        i = j
    return out


def givre(pc, rng, niveau='hd'):
    """Bourrelet de givre et glaçons le long des égouts de la pièce (règles de la tour témoin). Rend (lot, glaçons)."""
    lot = T.Lot()
    hd = niveau == 'hd'
    nf = 10 if hd else 4
    ns, nr = (7, 6) if hd else (3, 2)
    nb = 0
    for pts, er, ferme in pc.egouts:
        k = len(pts)
        if k < 3:
            continue
        phi = np.linspace(0, 2 * math.pi, nf, endpoint=False)
        rho = .035 + .03 * (np.array([noise.noise(Vector(p * .5)) for p in pts]) * .5 + .5)
        Vb = pts[:, None, :] + rho[:, None, None] * (np.cos(phi)[None, :, None] * er[:, None, :]
                                                      + np.sin(phi)[None, :, None] * np.array([0, 0, 1.0]))
        idx = np.arange(k * nf).reshape(k, nf)
        k2 = np.roll(idx, -1, axis=0)
        Fb = np.stack([idx, k2, np.roll(k2, -1, axis=1), np.roll(idx, -1, axis=1)], -1)
        if not ferme:
            Fb = Fb[:-1]
        Fb = Fb.reshape(-1, 4)
        tailles, boucles = [4] * len(Fb), list(Fb.ravel())
        Vb = Vb.reshape(-1, 3)
        if not ferme:
            n0 = k * nf
            Vb = np.concatenate([Vb, [pts[0], pts[-1]]])
            for j in range(nf):
                j2 = (j + 1) % nf
                tailles += [3, 3]
                boucles += [n0, idx[0, j2], idx[0, j], n0 + 1, idx[-1, j], idx[-1, j2]]
        lot.ajoute(Vb, (np.array(tailles), np.array(boucles)), N, (0, 0, .5, 1))
        seg = np.linalg.norm(np.diff(pts, axis=0), axis=1)
        cum = np.concatenate([[0], np.cumsum(seg)])
        s_ = 0.0
        while True:
            s_ += rng.exponential(.16)
            if s_ >= cum[-1]:
                break
            i = min(int(np.searchsorted(cum, s_)), k - 1)
            p = pts[i]
            dens = noise.noise(Vector(p * .4 + np.array([0, 0, 7]))) * .5 + .5
            if rng.random() > .35 + .65 * dens:
                continue
            L = min(.95, rng.lognormal(math.log(.16 + .25 * dens), .55))
            r0 = .012 + .035 * L ** .6
            c0 = p - er[i] * .05
            z0 = p[2] - .18
            tt = np.linspace(0, 1, nr)
            rad = r0 * (1 - tt) ** 1.25 * (1 + .18 * np.sin(tt * 17 + rng.uniform(0, 6))) + .0015
            ph = np.linspace(0, 2 * math.pi, ns, endpoint=False) + rng.uniform(0, 1)
            dx, dy = rng.normal(0, .01, 2) * L
            Vg = [(c0[0] + dx * uu + rr * math.cos(q), c0[1] + dy * uu + rr * math.sin(q), z0 - L * uu)
                  for uu, rr in zip(tt, rad) for q in ph]
            Vg += [(c0[0], c0[1], z0 + .01), (c0[0] + dx, c0[1] + dy, z0 - L - .02)]
            haut, pointe = nr * ns, nr * ns + 1
            bo = []
            for kk in range(nr - 1):
                for j in range(ns):
                    j2 = (j + 1) % ns
                    bo += [kk * ns + j, (kk + 1) * ns + j, (kk + 1) * ns + j2, kk * ns + j2]
            for j in range(ns):
                bo += [haut, j, (j + 1) % ns]
            for j in range(ns):
                bo += [pointe, (nr - 1) * ns + (j + 1) % ns, (nr - 1) * ns + j]
            lot.ajoute(Vg, (np.array([4] * ((nr - 1) * ns) + [3] * (2 * ns)), np.array(bo)), N, (0, 0, .5, 0))
            nb += 1
    return lot, nb


# ---------------------------------------------------------------- couche : neige
def neige(sources, arbres, epaisseur=.10, pente=.45, pas=.06, maille_vis=.25):
    """Neige tassée (règles de la tour témoin). La part de ciel vue est calculée sur une grille de maille_vis mètres
    (même rendu, vingt fois moins de rayons). Rend (maillage fermé ou None, surface en m², coques écartées)."""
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
    if not bm.faces:
        bm.free()
        return None, 0.0, 0
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
    bmesh.ops.split_edges(bm, edges=[e for e in bm.edges if len(e.link_faces) > 2])
    bmesh.ops.triangulate(bm, faces=bm.faces)
    for _ in range(14):
        longs = [e for e in bm.edges if e.calc_length() > pas]
        if not longs:
            break
        bmesh.ops.subdivide_edges(bm, edges=longs, cuts=1)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.normal_update()
    cache, vis = {}, {}
    for f in bm.faces:
        c = f.calc_center_median() + f.normal * .012
        k = (round(c.x / maille_vis), round(c.y / maille_vis), round(c.z / maille_vis * 2), f.normal.z > .9)
        if k not in cache:
            cache[k] = T.vu_du_ciel(c, arbres)
        vis[f] = cache[k]
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if vis[f] < .2], context='FACES')
    bmesh.ops.dissolve_degenerate(bm, dist=1e-4, edges=bm.edges)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_area() < 1e-7], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    if not bm.faces:
        bm.free()
        return None, 0.0, 0
    for v in [v for v in bm.verts if sum(e.is_boundary for e in v.link_edges) > 2]:
        bmesh.utils.vert_separate(v, [e for e in v.link_edges if e.is_boundary])
    bm.verts.index_update()
    verts = list(bm.verts)
    dist = [math.inf] * len(verts)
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
        vv = sum(vis.get(f, 1.0) for f in fs) / len(fs)
        nz = sum(f.normal.z for f in fs) / len(fs)
        x = min(1.0, dist[v.index] / max(.08, 1.4 * pas))
        bruit = .75 + .5 * (noise.noise(v.co * 5) * .5 + .5)
        h = epaisseur * vv * x * x * (3 - 2 * x) * bruit * min(1.0, max(0.0, (nz - .4) / .4)) + .004
        v.co.z += h
        poids.append((h + .012) / tmax)
    surface = sum(f.calc_area() for f in bm.faces)
    me = bpy.data.meshes.new('neige_surface')
    bm.to_mesh(me)
    bm.free()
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
    neuf.polygons.foreach_set('material_index', np.full(len(neuf.polygons), N, np.int32))
    ca = neuf.color_attributes.new('usure', 'FLOAT_COLOR', 'POINT')
    ca.data.foreach_set('color', np.tile(np.array([0, 0, .5, 1], np.float32), len(neuf.vertices)))
    return neuf, surface, ecartees


# ---------------------------------------------------------------- couches : mousse et lierre
def _tire_point(pc, rng):
    """Point au hasard sur un parement, surtout bas et du côté ombre : (parement, t, z)."""
    w = np.array([p.surface() for p in pc.parements])
    if w.sum() <= 0:
        return None
    par = pc.parements[rng.choice(len(w), p=w / w.sum())]
    zmin = min(z[0] for z in par.zones)
    zmax = max(z[1] for z in par.zones)
    z = zmin + rng.exponential(2.0) if rng.random() < .6 else rng.uniform(zmin, min(zmax, zmin + 25))
    if isinstance(par, Cyl):
        t = (T.OMBRE + rng.normal(0, .55)) if rng.random() < .4 else rng.uniform(0, 2 * math.pi)
    else:
        t = rng.uniform(par.t0, par.t1)
    return par, t, z


def mousse(pc, arbres, rng, essais=None):
    """Coussins de mousse dans les joints, au pied des murs et du côté ombre (règles de la tour témoin)."""
    lot = T.Lot()
    nb = 0
    if not pc.parements:
        return lot, 0
    essais = essais or int(min(150000, 20 * sum(p.surface() for p in pc.parements)))
    for _ in range(essais):
        q = _tire_point(pc, rng)
        if q is None:
            break
        par, t, z = q
        o = par.off(z)
        if o is None:
            continue
        nrm = Vector(par.normale(np.array([t]))[0])
        p0 = Vector(par.pos(np.array([t]), np.array([z]), np.array([o + 4]))[0])
        hit, qui = T._touche(arbres, p0, -nrm)
        if hit is None or abs(hit[3] - 4) > .12 or qui != 0:
            continue
        h_sol = z - float(sol(np.array([tuple(hit[0])]))[0])
        f = math.exp(-h_sol / 2.2) + .5 * max(0.0, float(np.array(nrm) @ OMBRE)) * math.exp(-h_sol / 14)
        plaque = noise.noise(hit[0] * .9) * .5 + .5
        if rng.random() > .95 * min(1, f) * plaque * 1.6:
            continue
        a, b, h = rng.uniform(.08, .25), rng.uniform(.02, .035), rng.uniform(.014, .028)
        T._coussin(lot, hit[0], hit[1], Vector((-nrm.y, nrm.x, 0)), a, b, h, (0, 0, rng.random(), 1))
        nb += 1
    return lot, nb


def _coins_feuille(p, nrm, pointe, taille):
    z = Vector(nrm).normalized()
    y = -(Vector(pointe) - z * Vector(pointe).dot(z)).normalized()
    x = y.cross(z)
    return [p + (x * u + y * v) * taille for u, v in ((0, -1), (.8, 0), (0, .5), (-.8, 0))]


def _feuille_simple(lot, p, nrm, pointe, taille, ton, coins=None):
    coins = coins or _coins_feuille(p, nrm, pointe, taille)
    lot.ajoute([tuple(c) for c in coins], [[0, 1, 2, 3]], G, (1, 0, ton, 1))


def lierre(pc, arbres, rng, niveau='hd'):
    """Lierre depuis les pieds déclarés de la pièce : (parement, t, z atteint). Rend (lot, feuilles)."""
    lot = T.Lot()
    haut = Vector((0, 0, 1))
    pile = []
    for par, t, zmax in pc.lierre:
        z = min(zz[0] for zz in par.zones) + .3
        o = par.off(z)
        if o is None:
            continue
        nrm = Vector(par.normale(np.array([t]))[0])
        p0 = Vector(par.pos(np.array([t]), np.array([z]), np.array([o + 4]))[0])
        hit, _ = T._touche(arbres, p0, -nrm)
        if hit is not None:
            pile.append((hit[0] + hit[1] * .018, hit[1], haut.copy(), zmax, 0, .014))
    feuilles = 0
    pile = [q + (k,) for k, q in enumerate(pile)]
    budget = Counter()  # points de tige par pied : une touffe de lierre couvre quelques mètres, pas tout le mur
    while pile:
        p, n, d, zmax, prof, r0, pied = pile.pop()
        pts, nrms = [p], [n]
        for _ in range(900):
            budget[pied] += 1
            if budget[pied] > 7000:
                break
            d = d + Vector(rng.normal(0, .35, 3)) + haut * .28
            d = (d - n * d.dot(n)).normalized()
            r = T._plus_proche(arbres, p + d * .07)
            if r is None or r[3] > .5:
                break
            p, n = r[0] + r[1] * .018, r[1]
            pts.append(p)
            nrms.append(n)
            if p.z > zmax:
                break
            if prof < 3 and rng.random() < .05:
                cote = n.cross(haut) * (1 if rng.random() < .5 else -1)
                pile.append((p, n, (cote + haut * .3).normalized(), min(zmax, p.z + rng.uniform(1, 4)), prof + 1, r0 * .6,
                             pied))
        if len(pts) < 3:
            continue
        if niveau == 'hd':
            T._tige(lot, pts, nrms, r0)
        for i in [j for j in range(1, len(pts)) for _ in range(rng.poisson(1.6 if niveau == 'hd' else .28))]:
            p, n = pts[i], nrms[i]
            off = n * rng.uniform(.025, .07) + Vector(rng.normal(0, .05 if niveau == 'hd' else .02, 3))
            nf = (n * 1.4 + haut * .3 + Vector(rng.normal(0, .3, 3))).normalized()
            pointe = -haut + Vector(rng.normal(0, .7, 3)) + n * .3
            taille = rng.uniform(.06, .12)
            if niveau == 'hd':
                T._feuille(lot, p + off, nf, pointe, taille, rng.random())
            else:
                q = p + off * .6
                r = T._plus_proche(arbres, q)
                if r is None or r[3] > .09:  # sans tige au niveau ensemble : la feuille doit toucher le mur
                    continue
                coins = _coins_feuille(q, nf, pointe, taille * 2.4)  # moins, plus grandes
                # la pointe (premier sommet, celui que lit le contrôle d'appui) doit aussi toucher le mur
                r0_ = T._plus_proche(arbres, coins[0])
                if r0_ is None or r0_[3] > .1:
                    continue
                _feuille_simple(lot, q, nf, pointe, taille * 2.4, rng.random(), coins)
            feuilles += 1
    return lot, feuilles


# ---------------------------------------------------------------- outils de pose
def Mxy(p, n, z=0.0):
    """Pose un module (face -Y) au point p (x, y), face tournée vers la normale horizontale n, base en z."""
    return M.Mz(math.atan2(n[1], n[0]) + math.pi / 2, (p[0], p[1], z))


def T_(x, y, z):
    return Matrix.Translation((x, y, z))


def talus_off(z, bas=2.2, haut=.25, zt=5.6, pied=PIED):
    if z < zt:
        return bas + (haut - bas) * (z - pied) / (zt - pied)
    if z < 6.12:
        return .4
    return 0.0


def boite_bm(x0, x1, y0, y1, z0, z1, mat=P):
    return M.boite(x0, x1, y0, y1, z0, z1, mat)


def hull_bm(pts, mat):
    bm = bmesh.new()
    for p in pts:
        bm.verts.new(p)
    bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bmesh.ops.delete(bm, geom=[e for e in bm.edges if not e.link_faces], context='EDGES')
    M.matiere(bm, mat)
    return M.oriente(bm)


def talus_boite(x0, x1, y0, y1, cotes=(1, 1, 1, 1), zt=5.6):
    """Talus d'une boîte (avant, droite, arrière, gauche : 1 si le côté a un talus) et cordon."""
    d = [2.2 * c for c in cotes]
    h = [.25 * c for c in cotes]
    pts = [(x0 - d[3], y0 - d[0], PIED), (x1 + d[1], y0 - d[0], PIED), (x1 + d[1], y1 + d[2], PIED), (x0 - d[3], y1 + d[2], PIED),
           (x0 - h[3], y0 - h[0], zt), (x1 + h[1], y0 - h[0], zt), (x1 + h[1], y1 + h[2], zt), (x0 - h[3], y1 + h[2], zt)]
    bm = hull_bm(pts, P)
    k = [.4 * c for c in cotes]
    M.fusion(bm, boite_bm(x0 - k[3], x1 + k[1], y0 - k[0], y1 + k[2], zt, 6.12))
    return bm


def statue(h=2.6):
    """Gardien de pierre : socle mouluré, corps drapé, tête casquée, écu à l'étoile, lance à pointe dorée."""
    k = h / 2.6
    pro = [(0, 0), (.42, 0), (.42, .12), (.36, .2), (.38, .9), (.3, 1.4), (.34, 1.62), (.36, 1.78), (.2, 1.92), (.12, 1.98),
           (0, 2.0)]
    bm = M.revolution([(r * k, z * k) for r, z in pro], 16, P)
    M.fusion(bm, M.sphere((0, 0, 2.17 * k), .17 * k, P))
    M.fusion(bm, M.revolution([(0, 2.24 * k), (.19 * k, 2.22 * k), (.2 * k, 2.32 * k), (0, 2.5 * k)], 12, P))
    ecu = [(-.3, 1.55), (.3, 1.55), (.3, 1.05), (0, .7), (-.3, 1.05)]
    M.fusion(bm, M.plaque([[(x * k, z * k) for x, z in ecu]], .06, P, -.45 * k))
    M.fusion(bm, M.plaque([[(x * k, z * k) for x, z in T.etoile(0, 1.22, .16, .07)]], .02, O, -.47 * k))
    M.fusion(bm, M.poutre((.45 * k, -.15 * k, .02), (.45 * k, -.15 * k, 2.9 * k), .07 * k, B))
    M.fusion(bm, M.revolution([(0, 0), (.09 * k, 0), (0, .35 * k)], 8, O), T_(.45 * k, -.15 * k, 2.9 * k))
    M.fusion(bm, boite_bm(-.65 * k, .65 * k, -.65 * k, .65 * k, -1.2 * k, 0))
    M.fusion(bm, boite_bm(-.75 * k, .75 * k, -.75 * k, .75 * k, -1.2 * k, -.95 * k))
    M.fusion(bm, boite_bm(-.72 * k, .72 * k, -.72 * k, .72 * k, -.12 * k, 0))
    return bm


def gable(pc, x, y, zb, demi, zs, ep=.6):
    """Gâble à crochets et fleuron, posé devant le mur (face vers -Y), base en zb, pointe en zs."""
    bm = M.plaque([[(-demi, zb), (demi, zb), (0, zs)]], ep, P, -ep)
    for a, b in (((-demi - .15, zb - .1), (0, zs + .05)), ((0, zs + .05), (demi + .15, zb - .1))):
        M.fusion(bm, M.plaque([M.bande(a, b, .3)], ep + .2, P, -ep - .1))
        L = math.dist(a, b)
        d = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
        nrm = (-d[1], d[0])
        monte = d if a[0] < 0 else (-d[0], -d[1])
        for t in M.lin(.8, L - .7, max(3, int(L // 1.1))):
            p = (a[0] + d[0] * t + nrm[0] * .28, -ep / 2, a[1] + d[1] * t + nrm[1] * .28)
            M.fusion(bm, _cache('crochet', 1.6), M.repere((nrm[0], 0, nrm[1]), (-monte[0], 0, -monte[1]), p))
    M.fusion(bm, _cache('fleuron', 1.2), T_(0, -ep / 2, zs + .2))
    pc.det(bm, T_(x, y, 0))


def parapet_crenele(pc, Mw, s0, s1, f, z, archeres=True):
    """Mâchicoulis sur consoles, parapet et merlons le long d'un mur (repère local : x de s0 à s1, face en y = f, vers
    -Y, plancher du chemin de ronde en z)."""
    n_c = int((s1 - s0) // M.PAS_CONSOLE)
    if n_c < 1:
        return
    x0 = s0 + ((s1 - s0) - n_c * M.PAS_CONSOLE) / 2
    for i in range(n_c):
        x = x0 + M.PAS_CONSOLE * (i + .5)
        if enterre(pc, Mw @ Vector((x, f - .9, z - .7))):
            continue
        pc.det(_cache('console', 1.0), Mw @ T_(x, f, z - 1.35))
        pc.inv['consoles'] += 1
        if i < n_c - 1:
            pc.det(_cache('arcature'), Mw @ T_(x + M.PAS_CONSOLE / 2, f - .82, z))
    pc.det(M.prisme_x([(f - .45, z), (f - 1.0, z), (f - 1.06, z + .08), (f - 1.06, z + .24), (f - .95, z + .3),
                       (f - .95, z + 1.1), (f - .45, z + 1.1)], s1 - s0, P), Mw @ T_(.5 * (s0 + s1), 0, 0))
    nm = int((s1 - s0) // M.PAS_MERLON)
    for i in range(nm):
        x = s0 + M.PAS_MERLON * (i + .5) + ((s1 - s0) - nm * M.PAS_MERLON) / 2
        if enterre(pc, Mw @ Vector((x, f - .7, z + 1.8))):
            continue
        pc.det(_cache('merlon', archeres and i % 2 == 0, 1.4, 1.8, .5), Mw @ T_(x, f - .7, z + 1.1))
        pc.inv['merlons'] += 1


def _arcature():
    return M.plaque([M.arcature((M.PAS_CONSOLE - .55) / 2)], .25, P)


# ---------------------------------------------------------------- topologie de l'enceinte
COURTINES = [('TCG', 'TPG'), ('TPD', 'TCD'), ('TCD', 'TRD'), ('TRD', 'TBD'), ('TBD', 'TBG'), ('TBG', 'TRG'), ('TRG', 'TCG')]
HC = PR['C_z'] - 3.2        # plancher du chemin de ronde des courtines
EP = PR['C_ep']
YF = PR['TP_y'] - 2         # axe du frontispice
F_L, F_P = PR['F_l'], PR['F_p']
F_Y0, F_Y1 = YF - F_P / 2, YF + F_P / 2
HF = PR['F_z'] - 3.2        # plancher du chemin de ronde du frontispice (merlons jusqu'à F_z, comme les courtines)


def cotes_tour(nom):
    t = nom[:2]
    g = nom[2] == 'G'
    cx, cy = centre_tour(nom)
    dz = PR[t + '_dz'] / 2 * (1 if g else -1)
    R = PR[t + '_rs']
    zg = PR[t + '_zg'] + dz + REHAUSSE.get(t, 0.0)
    ze = zg + PR[t + '_he']
    H = zg - 2.12
    return dict(cx=cx, cy=cy, R=R, H=H, hd=ze - .3 - H, hc=PR[t + '_hc'], re=max(R + PR[t + '_dg'] + PR[t + '_de'], R + .6),
                Rd=R - .4, ze=ze, zc=18.0 if t == 'TP' else round(.54 * H, 2))


def r_tour(nom):
    """Rayon du noyau d'une tour d'angle en fonction de z (talus compris)."""
    R = cotes_tour(nom)['R']
    return lambda z: R + talus_off(z)


def murs_de(nom):
    """Murs qui touchent une tour d'angle : (direction en radians, demi-épaisseur(z), z du haut)."""
    out = []
    c = centre_tour(nom)
    for a, b in COURTINES:
        if nom in (a, b):
            o = centre_tour(b if nom == a else a)
            out.append((math.atan2(o[1] - c[1], o[0] - c[0]), lambda z: EP / 2 + talus_off(z), PR['C_z'] + .3))
    if nom in ('TPG', 'TPD'):
        out.append((0.0 if nom == 'TPG' else math.pi, lambda z: EP / 2 + talus_off(z), PR['C_z'] + .3))
    return out


# ---------------------------------------------------------------- tours d'angle
TEMOIN_OUV = dict(baies=[(-90, 10.0), (-35, 21.5), (-145, 21.5), (90, 14.0)],
                  archeres=[(-60, 24.5), (-120, 24.5), (0, 8.0), (180, 8.0), (30, 24.5), (150, 24.5)])


def tour_angle(nom):
    """Tour d'enceinte (règles de la pièce témoin) : talus, cordons, baies et archères hors des jonctions avec les
    courtines, mâchicoulis et parapet, tambour à baies, cône à coyau (lucarne sur les tours du portail), épi, fanion,
    bannière sur les tours de façade et de côté."""
    k = cotes_tour(nom)
    cx, cy, R, H, hd, hc, re, Rd, ze, zc = (k[x] for x in ('cx', 'cy', 'R', 'H', 'hd', 'hc', 're', 'Rd', 'ze', 'zc'))
    hc *= ELAN_TOUR
    coy = COYAU_TOUR
    t = nom[:2]
    pc = Piece(nom)
    pc.volumes = [nom + '_fut', nom + '_couronne', nom + '_cone']
    pro = [(0, PIED), (R + 2.2, PIED), (R + .25, 5.6), (R + .4, 5.7), (R + .4, 6.0), (R, 6.12), (R, zc), (R + .28, zc + .1),
           (R + .28, zc + .42), (R, zc + .52), (R, H), (Rd, H), (Rd, H + hd - .35), (Rd + .3, H + hd - .3),
           (Rd + .3, H + hd), (Rd, H + hd + .05), (0, H + hd + .05)]
    pc.noyau_prim(M.revolution(pro, 160, P, pas=.4), T_(cx, cy, 0))
    fut = Cyl(cx, cy, [(PIED, 5.6, R + 2.2, R + .25, .34, .42), (6.12, zc, R, R, .28, .36), (zc + .52, H, R, R, .28, .36)],
              (nom, 'fut'))
    tamb = Cyl(cx, cy, [(H, H + hd - .35, Rd, Rd, .25, .30)], (nom, 'tambour'))
    pc.parements += [fut, tamb]
    pc.ressauts += [5.6, zc, H - 1.35]
    murs = murs_de(nom)
    for phi, demi, zmax in murs:
        fut.fixes.append((phi, lambda z, om, demi=demi: math.asin(min(1.0, (demi(z) + CREUX + JOINT) / om)), zmax))
    out = math.degrees(math.atan2(cy - CENTRE[1], cx - CENTRE[0]))
    if nom == 'TPG':
        baies, archeres = TEMOIN_OUV['baies'], TEMOIN_OUV['archeres']
    elif nom == 'TPD':
        baies = [(180 - a, z) for a, z in TEMOIN_OUV['baies']]
        archeres = [(180 - a, z) for a, z in TEMOIN_OUV['archeres']]
    else:
        baies = [(out - 5, .62 * H), (out + 50, .31 * H), (out - 55, .62 * H), (out + 175, .42 * H)]
        archeres = [(out + 24, .76 * H), (out - 26, .78 * H), (out + 82, .74 * H), (out - 84, .74 * H),
                    (out + 128, .22 * H + 2), (out - 130, .22 * H + 2)]
    ban = None
    if t == 'TP':
        ban = (-90.0, H - 14.2, 4.2, 12.0)
    elif t == 'TC':
        ban = (-90.0, H - 12.0, 3.6, 10.0)
    elif t == 'TR':
        ban = (out, H - 11.0, 3.4, 9.0)

    def libre(a_deg, z, demi_m):
        a = math.radians(a_deg)
        for phi, demi, zmax in murs:
            if z - 1.0 < zmax:
                lim = math.asin(min(1.0, (demi(z) + 1.0) / R)) + demi_m / R
                if abs(math.atan2(math.sin(a - phi), math.cos(a - phi))) < lim:
                    return False
        if ban and nom not in ('TPG', 'TPD'):
            ab, zb, lb, hb = ban
            ecart = abs(((a_deg - ab + 180) % 360) - 180)
            if zb - 2 < z + 3 and z - 1 < zb + hb and math.radians(ecart) * R < lb / 2 + demi_m + .4:
                return False
        return True
    for a, z in baies:
        if libre(a, z, 1.0):
            pc.baie(fut, math.radians(a), z, .55, 1.8)
    for a, z in archeres:
        if libre(a, z, .5):
            pc.archere(fut, math.radians(a), z)
    for da in (45, 135, -45, -135):
        pc.baie(tamb, math.radians(out + da), H + 1.6, .45, 1.6, .16, .1, .6, compte='jours')
    couronne_libre(pc, cx, cy, R, H)
    pc.inv['merlons'] += M.DERNIER['merlons']
    pc.inv['consoles'] += M.DERNIER['consoles']
    exclus = []
    if t == 'TP':
        zl = ze + 2.2
        rl = M.rayon_cone(M.profil_cone(re, ze, hc, coy, CREUX_CONE), zl + .8) - .1
        pc.det(_cache('lucarne', .55, False), M.Mz(0, (cx, cy - rl, zl)))
        exclus.append((-math.pi / 2, 1.25, zl + .05, zl + 3.9))
        pc.inv['lucarnes'] += 1
    pc.cones.append(dict(cx=cx, cy=cy, re=re, ze=ze, hc=hc, coyau=coy, exclus=exclus))
    neige_coyau(pc, pc.cones[-1], np.random.default_rng(graine(nom, 'neige_coyau')))
    pc.egouts.append(egout_cercle(cx, cy, re, ze))
    pc.det(_cache('epi', 4.5), T_(cx, cy, ze + hc - .3))
    pc.det(_cache('fanion', 3.2, 2.8, 1.0), T_(cx, cy, ze + hc + 2.3))
    pc.inv['fanions'] += 1
    if ban:
        ab, zb, lb, hb = ban
        pc.banniere(fut, math.radians(ab), zb, lb, hb)
    rng = np.random.default_rng(graine(nom, 'lierre'))
    for phi, _, _ in murs:
        for s_ in (-1, 1):
            a = phi + s_ * (math.asin(min(1.0, (EP / 2 + 3.5) / (R + 2))) + .12)
            if rng.random() < .7:
                pc.lierre.append((fut, a, rng.uniform(8, 16)))
    pc.lierre.append((fut, T.OMBRE + rng.normal(0, .3), rng.uniform(6, 12)))
    pc.inv['tours_angle'] += 1
    return pc


# ---------------------------------------------------------------- tours à terrasse (second rang, tourelles du logis)
def tour_terrasse(nom, cx, cy, R, z0, zs, re, hc, secteur=None, z_secteur=0.0, nb_baies=3, couronne=True):
    """Fût à cordons ; mâchicoulis et parapet crénelé (couronne) ou corniche ; tambour en retrait et cône à coyau (les
    cônes du second rang et des tourelles sont plus étroits que les fûts dans l'image). secteur : (direction, demi-angle)
    caché dans une autre pièce sous z_secteur."""
    pc = Piece(nom, z0)
    pc.volumes = [nom + '_fut', nom + '_cone']
    Rd = max(re - .5, 1.2)
    if couronne:
        H = zs - 1.3
        ze = H + 3.6
    else:
        H = zs
        ze = zs + 1.6
    hcn = (zs + hc - ze) * ELAN_TOUR
    zc = z0 + .5 * (H - z0)
    pro = [(0, z0 - .5), (R + .35, z0 - .5), (R + .35, z0 + .6), (R, z0 + .8), (R, zc), (R + .25, zc + .1), (R + .25, zc + .4),
           (R, zc + .5), (R, H)]
    if not couronne:
        pro += [(R + .35, H + .1), (R + .35, H + .45), (R, H + .5)]
        hb = H + .5
    else:
        hb = H
    pro += [(Rd, hb), (Rd, ze - .35), (Rd + .25, ze - .3), (Rd + .25, ze), (Rd, ze + .05), (0, ze + .05)]
    pc.noyau_prim(M.revolution(pro, 128, P, pas=.4), T_(cx, cy, 0))
    fut = Cyl(cx, cy, [(z0 + .8, zc, R, R, .28, .36), (zc + .5, H, R, R, .28, .36)], (nom, 'fut'))
    if secteur is not None:
        c, demi = secteur
        fut.fixes.append((c, lambda z, om, d=demi: d + (CREUX + JOINT + .05) / om, z_secteur))
    tamb = Cyl(cx, cy, [(hb, ze - .35, Rd, Rd, .25, .30)], (nom, 'tambour'))
    pc.parements += [fut, tamb]
    pc.ressauts += [zc, H - 1.35]
    out = math.atan2(cy - CENTRE[1], cx - CENTRE[0])
    hauts = [z0 + .25 * (H - z0), z0 + .55 * (H - z0), z0 + .8 * (H - z0)]
    angs = [out, out + .9, out - .9, out + math.pi]
    for i in range(nb_baies):
        a, z = angs[i % 4], hauts[i % 3]
        if secteur is not None and z < z_secteur + 2:
            c, demi = secteur
            if abs(math.atan2(math.sin(a - c), math.cos(a - c))) < demi + 1.5 / R:
                a = c + math.pi
        pc.baie(fut, a, z, .45, 1.6, .18, .1, .6)
    if Rd > 1.8:
        for da in (0, math.pi / 2, math.pi, -math.pi / 2):
            pc.baie(tamb, out + da + math.pi / 4, hb + .5, .3, .9, .12, .08, .4, compte='jours')
    if couronne:
        couronne_libre(pc, cx, cy, R, H)
        pc.inv['merlons'] += M.DERNIER['merlons']
    coy = min(COYAU_TOUR, re * .26)
    pc.cones.append(dict(cx=cx, cy=cy, re=re, ze=ze, hc=hcn, coyau=coy))
    neige_coyau(pc, pc.cones[-1], np.random.default_rng(graine(nom, 'neige_coyau')))
    pc.egouts.append(egout_cercle(cx, cy, re, ze))
    pc.det(_cache('epi', 3.5), T_(cx, cy, ze + hcn - .25))
    pc.det(_cache('fanion', 2.6, 2.4, .85), T_(cx, cy, ze + hcn + 2.0))
    pc.inv['fanions'] += 1
    return pc


def tour_second_rang(nom):
    t = nom[:2]
    s = -1 if nom[2] == 'G' else 1
    cx, cy = s * PR[t + '_x'], PR[t + '_y']
    sect, zsec = None, 0.0
    if t == 'T3':
        e = abs(cx) - PR['S_l']
        sect = (math.pi if s > 0 else 0.0, math.acos(max(-1, min(1, e / PR['T3_rs']))))
        zsec = Z_SOCLE + 1.2
    pc = tour_terrasse(nom, cx, cy, PR[t + '_rs'], 0.0, PR[t + '_zs'], PR[t + '_re'], PR[t + '_hc'], sect, zsec)
    pc.inv['tours_second_rang'] += 1
    rng = np.random.default_rng(graine(nom, 'lierre'))
    if t == 'T2':
        pc.lierre.append((pc.parements[0], T.OMBRE + rng.normal(0, .4), rng.uniform(5, 10)))
        # bannière tournée vers la façade, entre la baie haute et le chemin de ronde des courtines
        pc.banniere(pc.parements[0], -math.pi / 2, 34.0, 3.0, 8.0)
    return pc


def tourelle_logis(nom):
    sx = -1 if nom[2] == 'G' else 1
    av = nom.endswith('av')
    cx = sx * PR['L_l']
    cy = PR['L_y0'] if av else PR['L_y1']
    c = math.atan2(1 if av else -1, -sx)
    pc = tour_terrasse(nom, cx, cy, PR['TL_r'], 0.0, PR['TL_zs'], PR['TL_re'], PR['TL_hc'], (c, math.pi / 4),
                       PR['L_ze'] + .6, nb_baies=3, couronne=False)
    pc.inv['tourelles_logis'] += 1
    return pc


# ---------------------------------------------------------------- courtines
def courtine(nom, a, b, o=None):
    """Courtine entre deux tours d'angle (b peut être un point : bout plan contre le frontispice) : talus et cordon,
    archères, mâchicoulis sur consoles, parapet crénelé, garde-corps côté cour ; échauguettes et bannières.
    Repère local : x le long du mur (origine au milieu), face extérieure en y = -EP/2, vers -Y."""
    o = o or {}
    ca = centre_tour(a)
    cb = centre_tour(b) if isinstance(b, str) else np.asarray(b, float)
    L = float(np.hypot(*(cb - ca)))
    u0 = (cb - ca) / L
    n = np.array([-u0[1], u0[0]])
    m = .5 * (ca + cb)
    if (m - CENTRE) @ n < 0:
        n = -n
    u = np.array([-n[1], n[0]])
    Mw = Matrix(((u[0], -n[0], 0, m[0]), (u[1], -n[1], 0, m[1]), (0, 0, 1, 0), (0, 0, 0, 1)))
    pc = Piece(nom)
    pc.volumes = ['courtine_' + a + '_' + b] if isinstance(b, str) else ['courtine_TPG_TPD']
    f = -EP / 2
    bouts = sorted([(float((ca - m) @ u), r_tour(a)), (float((cb - m) @ u), r_tour(b) if isinstance(b, str) else None)],
                   key=lambda q: q[0])
    (x0, r0), (x1, r1) = bouts

    def P2(x, y):
        v = Mw @ Vector((x, y, 0))
        return np.array([v.x, v.y])
    # une seule section (talus, mur, garde-corps côté cour) tirée le long du mur : une coque fermée
    core = M.prisme_x([(f - 2.2, PIED), (-f, PIED), (-f, HC + 1.0), (-f - .45, HC + 1.0), (-f - .45, HC), (f, HC),
                       (f, 6.12), (f - .4, 6.0), (f - .4, 5.7), (f - .25, 5.6)], L, P)
    pc.noyau_prim(core, Mw @ T_(.5 * (x0 + x1), 0, 0))
    ext = Plan(P2(0, f), n, 0, 0, [(PIED, 5.6, 2.2, .25, .34, .42), (6.12, HC, 0, 0, .28, .36)], (nom, 'ext'))
    inte = Plan(P2(0, -f), -n, 0, 0, [(0.0, HC, 0, 0, .28, .36)], (nom, 'int'))
    for par in (ext, inte):
        ta, tb = par.t_de(ca), par.t_de(cb)
        par.t0, par.t1 = min(ta, tb) - 1, max(ta, tb) + 1
        if not isinstance(b, str):  # bout plan : la face s'arrête au frontispice
            if tb > ta:
                par.t1 = tb
            else:
                par.t0 = tb
        par.cyls.append((ca[0], ca[1], r_tour(a), PR['C_z'] + 1))
        if isinstance(b, str):
            par.cyls.append((cb[0], cb[1], r_tour(b), PR['C_z'] + 1))
    pc.parements += [ext, inte]
    pc.ressauts += [5.6]
    e = EP / 2 + 1.06
    lo = x0 + (math.sqrt(r0(HC) ** 2 - e * e) if r0 and r0(HC) > e else 0)
    hi = x1 - (math.sqrt(r1(HC) ** 2 - e * e) if r1 and r1(HC) > e else 0)
    reserve = []
    for fr in o.get('echauguettes', ()):
        x = lo + fr * (hi - lo)
        reserve.append((x, 2.4))
        poser_tourelle(pc, 1.6, 4.4, 2.1, 1.8, 0, Mxy(P2(x, f - 1.35), n, HC - .2))
        pc.inv['echauguettes'] += 1
    for fr, z in o.get('archeres', ()):
        pc.archere(ext, ext.t_de(P2(lo + fr * (hi - lo), f)), z)
    for fr in o.get('bannieres', ()):
        pc.banniere(ext, ext.t_de(P2(lo + fr * (hi - lo), f)), HC - 12.2, 3.4, 10.0)
    for s0, s1 in ([] if o.get('nu') else _soustrait(lo, hi, reserve)):
        if s1 - s0 > 1.0:
            parapet_crenele(pc, Mw, s0, s1, f, HC)
    rng = np.random.default_rng(graine(nom, 'lierre'))
    for _ in range(o.get('lierre', 1)):
        pc.lierre.append((ext, rng.uniform(ext.t0 + 3, ext.t1 - 3), rng.uniform(7, 15)))
    pc.inv['courtines'] += 1
    return pc


COURTINES_OPT = {
    # les tours de côté et du portail se touchent presque (moins d'un mètre de mur libre) : mur seul
    ('TCG', 'TPG'): dict(nu=True, lierre=0),
    ('TPD', 'TCD'): dict(nu=True, lierre=0),
    ('TCD', 'TRD'): dict(echauguettes=[.14, .38, .62, .86], archeres=[(.26, 13.0), (.5, 16.0), (.74, 13.0)], bannieres=[.5],
                         lierre=2),
    ('TRG', 'TCG'): dict(echauguettes=[.14, .38, .62, .86], archeres=[(.26, 13.0), (.5, 16.0), (.74, 13.0)], bannieres=[.5],
                         lierre=2),
    ('TRD', 'TBD'): dict(echauguettes=[.5], archeres=[(.25, 14.0), (.75, 14.0)], lierre=1),
    ('TBG', 'TRG'): dict(echauguettes=[.5], archeres=[(.25, 14.0), (.75, 14.0)], lierre=1),
    ('TBD', 'TBG'): dict(echauguettes=[.14, .38, .62, .86], archeres=[(.26, 14.0), (.5, 14.0), (.74, 14.0)], lierre=1),
}


def courtine_n(a, b):
    return courtine('C_' + a + '_' + b, a, b, COURTINES_OPT[(a, b)])


# ---------------------------------------------------------------- portail
def _faces_boite(pc, x0, x1, y0, y1, zones, cle, faces=(1, 1, 1, 1)):
    """Faces appareillées d'une boîte, ordre trigonométrique (avant, droite, arrière, gauche) ; coins harpés entre
    faces présentes. zones : liste commune ou dict par face."""
    defs = [((x0, y0), (0, -1), x1 - x0), ((x1, y0), (1, 0), y1 - y0), ((x1, y1), (0, 1), x1 - x0), ((x0, y1), (-1, 0), y1 - y0)]
    out = []
    for i, (a, nn, L) in enumerate(defs):
        if not faces[i]:
            out.append(None)
            continue
        z_ = zones[i] if isinstance(zones, dict) else zones
        p = Plan(a, nn, 0, L, z_, cle, coins=(bool(faces[(i - 1) % 4]), bool(faces[(i + 1) % 4])))
        pc.parements.append(p)
        out.append(p)
    return out


def porte(pc, x, y, z, w=4.0, z0=7.5):
    """Grande porte (8 × 14 m) : arc brisé à quatre voussures sur colonnettes, tympan à l'étoile, vantaux de bois
    cloutés à pentures de fer, herse levée. Face vers -Y, seuil en z, nu du mur en y."""
    bm = bmesh.new()
    for i, e in enumerate((.35, .7, 1.05, 1.4)):
        M.fusion(bm, M.plaque([M.ouverture(w, z0, 0, e=e), M.ouverture(w, z0, 0, e=e - .35)], .55, P, -.35 + .3 * i))
        for s in (-1, 1):
            M.fusion(bm, M.revolution([(0, 0), (.17, 0), (.17, .3), (.13, .4), (.13, z0 - .5), (.2, z0 - .35), (.2, z0),
                                       (0, z0)], 12, P), T_(s * (w + e - .17), -.1 + .3 * i, 0))
    M.fusion(bm, M.plaque([[(-w, z0)] + M.ogive(w, z0) + [(w, z0)]], .3, P, 1.3))
    M.fusion(bm, M.plaque([T.etoile(0, z0 + 2.4, 1.1, .45)], .06, O, 1.24))
    M.fusion(bm, boite_bm(-w, w, 1.2, 1.6, z0 - .45, z0))
    for s in (-1, 1):
        x0, x1 = (0.02, w) if s > 0 else (-w, -.02)
        M.fusion(bm, boite_bm(x0, x1, 1.4, 1.65, 0, z0 - .45, B))
        for kk in range(1, 6):
            xx = x0 + (x1 - x0) * kk / 6
            M.fusion(bm, boite_bm(xx - .02, xx + .02, 1.37, 1.4, .05, z0 - .5, B))
        for zz in (1.4, 3.6, 5.8):
            M.fusion(bm, boite_bm(x0 + .15, x1 - .15, 1.33, 1.4, zz, zz + .16, B))
            for kk in range(7):
                xx = x0 + .4 + (x1 - x0 - .8) * kk / 6
                M.fusion(bm, boite_bm(xx - .045, xx + .045, 1.3, 1.33, zz + .035, zz + .125, B))
    for kk in range(11):
        xx = -w + .4 + (2 * w - .8) * kk / 10
        M.fusion(bm, M.poutre((xx, 1.05, z0 - .3), (xx, 1.05, z0 + 2.3), .12, B))
    for zz in (z0 + .1, z0 + 1.1, z0 + 2.1):
        M.fusion(bm, M.poutre((-w + .2, 1.0, zz), (w - .2, 1.0, zz), .1, B))
    pc.det(bm, T_(x, y, z))
    pc.inv['portail'] += 1


def portail():
    """Frontispice du portail (37,9 × 12,7 m), deux tourelles carrées à toit pointu aux angles avant, grande porte,
    gâble à crochets et niche à statue, bannières, et les courtines courtes vers les tours du portail."""
    pc = Piece('portail')
    pc.volumes = ['frontispice', 'courtine_TPG_TPD']
    x0, x1, y0, y1 = -F_L, F_L, F_Y0, F_Y1
    pc.noyau_prim(boite_bm(x0, x1, y0, y1, PIED, HF))
    pc.noyau_prim(talus_boite(x0, x1, y0, y1, (1, 1, 0, 1)))
    pc.noyau_prim(boite_bm(x0 - .45, x1 + .45, y1 - .45, y1, HF, HF + 1.0))
    tw = 7.0
    zt = HF + 6.5
    w, z0 = 4.0, 7.5
    zon_t = [(PIED, 5.6, 2.2, .25, .34, .42), (6.12, zt, 0, 0, .28, .36)]
    for s in (-1, 1):
        tx0, tx1 = (x0, x0 + tw) if s < 0 else (x1 - tw, x1)
        ty0, ty1 = y0 - 1.0, y0 + tw - 1.0
        pc.noyau_prim(boite_bm(tx0, tx1, ty0, ty1, PIED, zt))
        pc.noyau_prim(talus_boite(tx0, tx1, ty0, ty1, (1, 1, 0, 1)))
        pc.noyau_prim(boite_bm(tx0 - .35, tx1 + .35, ty0 - .35, ty1 + .35, zt, zt + .45))
        cote_dehors = 3 if s < 0 else 1
        cote_dedans = 1 if s < 0 else 3
        zones = {0: zon_t, cote_dehors: zon_t, 2: [(HF + 1.0, zt, 0, 0, .28, .36)], cote_dedans: [(HF + 1.0, zt, 0, 0, .28, .36)]}
        faces = _faces_boite(pc, tx0, tx1, ty0, ty1, zones, ('portail', 'tourelle', s))
        # bande en saillie (1 m) de la face intérieure, sous le chemin de ronde
        xx = tx1 if s < 0 else tx0
        bande = Plan((xx, ty0) if s < 0 else (xx, ty0 + 1.0), (-s, 0), 0, 1.0, zon_t, ('portail', 'tourelle', s),
                     coins=(s < 0, s > 0))
        pc.parements.append(bande)
        pc.ressauts += [5.6]
        zr, hr, e = zt + .45, 9.0, .6
        cxp, cyp = .5 * (tx0 + tx1), .5 * (ty0 + ty1)
        coins = [(tx0 - e, ty0 - e), (tx1 + e, ty0 - e), (tx1 + e, ty1 + e), (tx0 - e, ty1 + e)]
        apex = (cxp, cyp, zr + hr)
        pc.noyau_prim(hull_bm([(x, y, zr) for x, y in coins] + [(x, y, zr - .3) for x, y in coins] + [apex], A))
        for i in range(4):
            E0, E1 = coins[i], coins[(i + 1) % 4]
            pc.pans.append(dict(E0=(*E0, zr), E1=(*E1, zr), T0=apex, T1=apex))
            pc.egouts += egout_ligne((*E0, zr), (*E1, zr), (E1[1] - E0[1], -(E1[0] - E0[0])))
            pc.det(M.poutre((*E0, zr), apex, .2, A))
        pc.det(_cache('epi', 3.0), T_(cxp, cyp, zr + hr - .2))
        pc.baie(faces[0], 3.5, 13.0, .45, 1.6, .18, .1, .6)
        pc.baie(faces[0], 3.5, HF + 1.8, .45, 1.6, .18, .1, .6)
        pc.baie(faces[cote_dehors], 3.0, HF + 1.8, .45, 1.6, .18, .1, .6)
        pc.inv['tourelles_carrees'] += 1
    zon = [(PIED, 5.6, 2.2, .25, .34, .42), (6.12, HF, 0, 0, .28, .36)]
    av = Plan((x0 + tw, y0), (0, -1), 0, (x1 - x0) - 2 * tw, zon, ('portail', 'front'))
    ar = Plan((x1, y1), (0, 1), 0, x1 - x0, [(0.0, HF, 0, 0, .28, .36)], ('portail', 'front'), coins=(True, True))
    gd = [Plan((x0, y1), (-1, 0), 0, y1 - (y0 + tw - 1), zon, ('portail', 'front'), coins=(True, False)),
          Plan((x1, y0 + tw - 1), (1, 0), 0, y1 - (y0 + tw - 1), zon, ('portail', 'front'), coins=(False, True))]
    pc.parements += [av, ar] + gd
    pc.ressauts += [5.6]
    # porte, voussures, gâble et niche
    tp = av.t_de((0, y0))
    zg = z0 + 2 * w * math.sin(math.radians(60)) + 1.6
    av.ouv.append((tp, 0.0, lambda a, b: (w + 2.1) if a < zg - 1.0 else None, 0.0, 0.0))
    # passage de la porte à travers tout le frontispice (une seule coupe : deux coupes aux faces confondues font des
    # arêtes ouvertes avec le solveur)
    pc.coupe(M.plaque([M.ouverture(w, z0, -.2)], F_P + 4, P, -2), T_(0, y0, 0))
    porte(pc, 0, y0, 0.0, w, z0)
    gable(pc, 0, y0 - .4, zg - 1.0, w + 2.0, HF + 4.5)
    zn = zg + .3
    pc.det(M.plaque([M.ouverture(.75, zn + 2.2, zn - .1, e=.25), M.ouverture(.75, zn + 2.2, zn)], .35, P, -1.35),
           T_(0, y0, 0))
    pc.det(M.plaque([M.ouverture(.75, zn + 2.2, zn)], .2, P, -1.05), T_(0, y0, 0))
    pc.det(boite_bm(-1.0, 1.0, -1.5, -.4, zn - .3, zn), T_(0, y0, 0))
    pc.det(_cache('statue', 2.2), T_(0, y0 - 1.0, zn + 1.2 * 2.2 / 2.6 - .02))
    # emblème doré au tympan du gâble : étoile à huit branches au-dessus d'une montagne (pas de lys)
    ze_ = min(zn + 2.2 + .75 + 1.9, HF + 4.5 - 2.6)
    pc.det(M.plaque([T.etoile(0, ze_, .8, .34)], .08, O, -1.08), T_(0, y0, 0))
    mont = [(-1.15, 0), (-.45, .62), (-.2, .4), (.3, .95), (1.15, 0)]
    pc.det(M.plaque([[(x_, ze_ - 1.75 + z_) for x_, z_ in mont]], .08, O, -1.08), T_(0, y0, 0))
    for s in (-1, 1):
        pc.banniere(av, av.t_de((s * (w + 4.4), y0)), HF - 13.0, 3.2, 10.5)
        pc.baie(av, av.t_de((s * 9.6, y0)), 16.0, .5, 1.7)
    # chemin de ronde sur l'avant entre les tourelles (coupé au droit du gâble)
    for s0, s1 in ((x0 + tw + .2, -(w + 2.5)), (w + 2.5, x1 - tw - .2)):
        parapet_crenele(pc, T_(0, y0 + EP / 2, 0), s0, s1, -EP / 2, HF)
    # échauguettes aux angles arrière du frontispice (en encorbellement à 45°, côté cour)
    for s in (-1, 1):
        d = np.array([s, 1.0]) / math.sqrt(2)
        poser_tourelle(pc, 1.4, 4.0, 2.1, 1.6, 0, Mxy(np.array([s * F_L, y1]) + d * .9, d, HF - .3))
        pc.inv['echauguettes'] += 1
    # pinacles du gâble et des angles arrière
    for s in (-1, 1):
        pc.det(boite_bm(-.45, .45, -.45, .45, 0, 3.0), T_(s * (w + 2.25), y0 - .6, zg - 1.2))
        pc.det(_cache('pinacle', 4.4, .7), T_(s * (w + 2.25), y0 - .6, zg + 1.8))
        pc.det(boite_bm(-.5, .5, -.5, .5, 0, 1.4), T_(s * (F_L - .6), y1 - .6, HF + 1.0))
        pc.det(_cache('pinacle', 4.0, .7), T_(s * (F_L - .6), y1 - .6, HF + 2.4))
        pc.inv['pinacles'] += 2
    # courtines courtes vers les tours du portail, réunies dans cette pièce
    for nom_t, s in (('TPG', -1), ('TPD', 1)):
        sub = courtine('portail_' + nom_t, nom_t, np.array([s * F_L, centre_tour(nom_t)[1]]),
                       dict(bannieres=[.45], archeres=[(.5, 13.0)], lierre=1))
        pc.prims += sub.prims
        pc.coupes += sub.coupes
        M.fusion(pc.details, sub.details)
        M.fusion(pc.pierres, sub.pierres)
        pc.parements += sub.parements
        pc.coulures += sub.coulures
        pc.lierre += sub.lierre
        sub.inv['courtines'] -= 1
        pc.inv.update(sub.inv)
    for p in gd:
        tc = p.t_de((0, PR['TP_y']))
        p.fixes.append((tc, lambda z, om: EP / 2 + talus_off(z) + CREUX + JOINT, PR['C_z'] + .3))
    av.ouv.append((av.t_de((0, y0)), 0.0, lambda a, b: 6.2 if a < .5 else None, 0.0, 0.0))
    rng = np.random.default_rng(graine('portail', 'lierre'))
    for p in gd:
        pc.lierre.append((p, rng.uniform(p.t0 + 1, p.t1 - 1), rng.uniform(8, 14)))
    pc.lierre += [(av, rng.uniform(1, 3), rng.uniform(8, 14)), (av, av.t1 - rng.uniform(1, 3), rng.uniform(8, 14))]
    pc.inv['frontispice'] += 1
    return pc


# ---------------------------------------------------------------- socle (cour haute)
def socle():
    pc = Piece('socle', 0.0)
    pc.volumes = ['socle']
    sx, y0, y1, zs = PR['S_l'], PR['S_y0'], PR['S_y1'], Z_SOCLE
    ly1 = PR['L_y1']
    pc.noyau_prim(boite_bm(-sx, sx, y0, y1, -.5, zs))
    pc.noyau_prim(boite_bm(-sx - .3, sx + .3, ly1, y1 + .3, zs - .45, zs))
    zon = [(0.0, zs - .45, 0, 0, .3, .38)]
    ga = Plan((-sx, y1), (-1, 0), 0, y1 - ly1, zon, ('socle',), coins=(True, False))
    dr = Plan((sx, ly1), (1, 0), 0, y1 - ly1, zon, ('socle',), coins=(False, True))
    ar = Plan((sx, y1), (0, 1), 0, 2 * sx, zon, ('socle',), coins=(True, True))
    faces = [dr, ar, ga]
    t3 = [(-PR['T3_x'], PR['T3_y']), (PR['T3_x'], PR['T3_y'])]
    tl = [(-PR['L_l'], ly1), (PR['L_l'], ly1)]
    for p in faces:
        for c in t3:
            p.cyls.append((c[0], c[1], lambda z: PR['T3_rs'], zs + 1))
        for c in tl:
            p.cyls.append((c[0], c[1], lambda z: PR['TL_r'], zs + 1))
    pc.parements += faces
    for p in faces:
        trous = []
        for cx, cy, rfn, _ in p.cyls:
            q = np.array([cx, cy, 0.0]) - p.a
            d = -(q @ p.n)
            r = rfn(zs) + 1.3
            if abs(d) < r:
                trous.append((q @ p.u, math.sqrt(r * r - d * d)))
        for s0, s1 in _soustrait(p.t0, p.t1, trous):
            if s1 - s0 < 2.6:
                continue
            Mt = p.matrice(.5 * (s0 + s1), 0, 0)
            pc.det(M.prisme_x([(-.15, zs), (.45, zs), (.45, zs + 1.0), (-.15, zs + 1.0)], s1 - s0, P), Mt)
            nm = int((s1 - s0) // M.PAS_MERLON)
            for i in range(nm):
                t = s0 + M.PAS_MERLON * (i + .5) + ((s1 - s0) - nm * M.PAS_MERLON) / 2
                pc.det(_cache('merlon', False, 1.4, 1.5, .5), p.matrice(t, zs + 1.0, -.15))
                pc.inv['merlons'] += 1
    for s in (-1, 1):
        if not enterre(pc, (s * (sx - .45), y1 - .45, zs + 2.0), marge=-.7):
            pc.det(boite_bm(-.55, .55, -.55, .55, -1.0, 1.6), T_(s * (sx - .45), y1 - .45, zs + 1.0))
            pc.det(_cache('pinacle', 3.6, .6), T_(s * (sx - .45), y1 - .45, zs + 2.6))
            pc.inv['pinacles'] += 1
        pc.baie(ar, ar.t_de((s * 8.0, y1)), 18.0, .5, 1.7)
    pc.baie(ar, ar.t_de((0, y1)), 24.0, .5, 1.7)
    rng = np.random.default_rng(graine('socle', 'lierre'))
    pc.lierre += [(ar, rng.uniform(3, 9), 14), (ar, ar.t1 - rng.uniform(3, 9), 12)]
    return pc


# ---------------------------------------------------------------- logis
def logis():
    """Logis : façades appareillées en deux registres (bandeau à la hauteur de la terrasse), contreforts à glacis et
    pinacles, grandes baies à remplage sur deux rangs, petites baies et porte sur cour, corniche, toit en croupe
    d'ardoise à arêtiers, épis et lucarnes."""
    pc = Piece('logis', 0.0)
    pc.volumes = ['logis', 'logis_toit']
    l, y0, y1, ze, hf, f = PR['L_l'], PR['L_y0'], PR['L_y1'], PR['L_ze'], PR['L_hf'], PR['L_f']
    rt = PR['TL_r']
    zs = Z_SOCLE
    pc.noyau_prim(boite_bm(-l, l, y0, y1, -.5, ze))
    pc.noyau_prim(boite_bm(-l - .3, l + .3, y0 - .3, y1 + .3, zs, zs + .5))
    pc.noyau_prim(hull_bm([(-l - .55, y0 - .55, ze - .6), (l + .55, y0 - .55, ze - .6), (l + .55, y1 + .55, ze - .6),
                           (-l - .55, y1 + .55, ze - .6), (-l - .55, y0 - .55, ze), (l + .55, y0 - .55, ze),
                           (l + .55, y1 + .55, ze), (-l - .55, y1 + .55, ze), (-l, y0, ze - 1.0), (l, y0, ze - 1.0),
                           (l, y1, ze - 1.0), (-l, y1, ze - 1.0)], P))
    zon_bas = [(0.0, zs, 0, 0, .3, .38), (zs + .5, ze - 1.0, 0, 0, .3, .38)]
    av, dr, ar, ga = _faces_boite(pc, -l, l, y0, y1, {0: zon_bas, 1: zon_bas, 2: [(zs + .5, ze - 1.0, 0, 0, .3, .38)],
                                                       3: zon_bas}, ('logis',), faces=(1, 1, 1, 1))
    for p in (av, dr, ar, ga):
        p.coins = (False, False)
        for sx in (-1, 1):
            for yy in (y0, y1):
                p.cyls.append((sx * l, yy, lambda z: rt, ze + 1))
    pc.ressauts += [zs + .5, ze - 1.0]
    zm, zh = 58.0, ze - 6.0
    for p, xys in ((av, [(-8.0, y0), (8.0, y0)]), (ar, [(8.0, y1), (-8.0, y1)]), (dr, [(l, 3.0), (l, 12.0)]),
                   (ga, [(-l, 12.0), (-l, 3.0)])):
        for xy in xys:
            t = p.t_de(xy)
            zb = 0.0 if p in (av, dr, ga) else zs + .5
            p.fixes.append((t, lambda z, om, zm=zm: (.7 if z < zm + .6 else .6) + JOINT, zh + .5))
            Mt = p.matrice(t, 0, 0)
            loc = boite_bm(-.7, .7, -1.2, 0, zb, zm)
            M.fusion(loc, hull_bm([(-.7, -1.2, zm), (.7, -1.2, zm), (-.6, -.7, zm + .6), (.6, -.7, zm + .6), (-.7, 0, zm),
                                   (.7, 0, zm), (-.6, 0, zm + .6), (.6, 0, zm + .6)], P))
            M.fusion(loc, boite_bm(-.6, .6, -.7, 0, zm + .6, zh))
            M.fusion(loc, boite_bm(-.68, .68, -.78, 0, zh, zh + .3))
            pc.noyau_prim(loc, Mt)
            p3 = p.pos(np.array([t]), np.array([0.0]), np.array([0.0]))[0]
            u, n = p.u, p.n
            for hw, dep, z_ in ((.7, 1.2, [(zb, zm, 0, 0, .3, .38)]), (.6, .7, [(zm + .6, zh, 0, 0, .3, .38)])):
                cle = ('logis', 'cf', round(t, 2), dep)
                pc.parements += [Plan(p3[:2] - u[:2] * hw, -u[:2], 0, dep, z_, cle, coins=(False, True)),
                                 Plan(p3[:2] - u[:2] * hw + n[:2] * dep, n[:2], 0, 2 * hw, z_, cle, coins=(True, True)),
                                 Plan(p3[:2] + u[:2] * hw + n[:2] * dep, u[:2], 0, dep, z_, cle, coins=(True, False))]
            # tourelle en encorbellement sur le contrefort : corps engagé dans la façade, cône d'ardoise élancé qui
            # file au-dessus de l'égout (les « flèches » bleues à épi doré qui entourent le logis dans l'image)
            poser_tourelle(pc, 1.25, 7.0, 2.6, 1.8, 2, Mxy(p3[:2] + n[:2] * 1.15, n, ze - 4.0))
            pc.inv['tourelles_encorbellement'] += 1
    for p in (av, dr, ar, ga):
        xs = [(-10.2, y0), (0.0, y0), (10.2, y0)] if p is av else [(10.2, y1), (0.0, y1), (-10.2, y1)] if p is ar else \
            [(l, 2.5), (l, 12.5)] if p is dr else [(-l, 12.5), (-l, 2.5)]
        for xy in xs:
            t = p.t_de(xy)
            for z in (zs + 9.5, zs + 27.0):
                pc.remplage(p, t, z)
            if p is not ar and not (p is av and abs(xy[0]) < 1):
                pc.baie(p, t, 21.0, .55, 1.8)
    for xx in (-12.6, -4.0, 4.0, 12.6):
        for dx in (-.75, .75):
            pc.baie(av, av.t_de((xx + dx, y0)), 70.5, .42, 2.4, .2, .1, .6, compte='lancettes_logis')
    t0 = av.t_de((0, y0))
    zp = 12.58
    av.ouv.append((t0, zp, lambda a, b: 3.2 if a < 12.8 and b > -.4 else None, 0.0, 0.0))
    pc.coupe(M.plaque([M.ouverture(2.2, zp + 3.6, zp - .1)], 3.0, P, -1.5), T_(0, y0, 0))
    pc.det(M.plaque([M.ouverture(2.2, zp + 3.6, zp, e=.6), M.ouverture(2.2, zp + 3.6, zp)], .45, P, -.3), T_(0, y0, 0))
    pc.det(M.plaque([M.ouverture(2.2, zp + 3.6, zp)], .25, B, 1.0), T_(0, y0, 0))
    gable(pc, 0, y0 - .1, zp + 7.6, 3.4, zp + 12.5, .45)
    pc.inv['portes'] += 1
    # toit en croupe
    e = .8
    ym = .5 * (y0 + y1)
    zf = ze + hf
    E = [(-l - e, y0 - e), (l + e, y0 - e), (l + e, y1 + e), (-l - e, y1 + e)]
    F0, F1 = (0.0, ym - f, zf), (0.0, ym + f, zf)
    pc.noyau_prim(hull_bm([(x, y, ze) for x, y in E] + [(x, y, ze - .3) for x, y in E] + [F0, F1], A))
    gt = (0.0, PR['G_y'], PR['G_r1'])
    tls = [(sx * l, yy, rt + .4) for sx in (-1, 1) for yy in (y0, y1)]
    sommets = [F0, F0, F1, F1]
    hauts = [(F0, F0), (F0, F1), (F1, F1), (F1, F0)]
    luc = {0: [l + e], 1: [y_ - (y0 - e) for y_ in (-1.0, 7.5, 16.0)], 2: [l + e], 3: [(y1 + e) - y_ for y_ in (16.0, 7.5, -1.0)]}
    for i in range(4):
        a, b = E[i], E[(i + 1) % 4]
        T0, T1 = hauts[i]
        pan = dict(E0=(*a, ze), E1=(*b, ze), T0=T0, T1=T1, exclus_cyl=[gt] + tls, exclus_uv=[])
        E0, E1 = np.array(pan['E0']), np.array(pan['E1'])
        u = (E1 - E0) / np.linalg.norm(E1 - E0)
        nn = np.array([u[1], -u[0], 0.0])
        mid = .5 * (np.array(T0) + np.array(T1)) - .5 * (E0 + E1)
        dv = mid - u * (mid @ u)
        pente = math.atan2(dv[2], math.hypot(dv[0], dv[1]))
        for uu in luc[i]:
            sl = 1.6 if i == 0 else 1.0          # grand gâble au milieu de la façade avant (axe du portail)
            zl = ze + 2.0
            dh = (zl - ze) / math.tan(pente)
            base = E0 + u * uu - nn * (dh - e - .3)
            pc.det(_cache('lucarne', sl, True, 8.0), Mxy(base[:2], nn[:2], zl))
            v0 = (zl - ze) / math.sin(pente)
            pan['exclus_uv'].append((uu - 1.6 * sl, uu + 1.6 * sl, v0 - .8, v0 + 6.6 * sl / math.sin(pente)))
            pc.inv['lucarnes'] += 1
        if i in (1, 3):
            for y_ in (3.5, 12.0):
                uu = (y_ - (y0 - e)) if i == 1 else ((y1 + e) - y_)
                zl = ze + 6.5
                dh = (zl - ze) / math.tan(pente)
                base = E0 + u * uu - nn * (dh - e - .3)
                pc.det(_cache('lucarne', .8, True, 7.5), Mxy(base[:2], nn[:2], zl))
                v0 = (zl - ze) / math.sin(pente)
                pan['exclus_uv'].append((uu - 1.6 * .8, uu + 1.6 * .8, v0 - .7, v0 + 5.3 / math.sin(pente)))
                pc.inv['lucarnes'] += 1
        pc.pans.append(pan)
        pc.egouts += egout_ligne(pan['E0'], pan['E1'], nn[:2], exclus_cyl=[(x, y, r) for x, y, r in tls])
    # arêtiers et faîtage arrêtés sur le fût de la grande tour (15 cm d'encastrement) ; épi seulement hors de la tour
    gy, gr = PR['G_y'], PR['G_r1']

    def coupe_gt(a, b):
        a, b = np.array(a, float), np.array(b, float)
        def dedans_gt(p):
            return math.hypot(p[0], p[1] - gy) < gr - .15
        if not dedans_gt(b):
            return a, b
        lo, hi = 0.0, 1.0
        for _ in range(30):
            mi = .5 * (lo + hi)
            lo, hi = (mi, hi) if not dedans_gt(a + (b - a) * mi) else (lo, mi)
        return a, a + (b - a) * lo
    for a, b in (((*E[0], ze), F0), ((*E[1], ze), F0), ((*E[2], ze), F1), ((*E[3], ze), F1), (F0, F1), (F1, F0)):
        if math.hypot(a[0], a[1] - gy) < gr:
            continue
        a2, b2 = coupe_gt(a, b)
        pc.det(M.poutre(tuple(a2), tuple(b2), .3, A))
    for Fp in (F0, F1):
        if math.hypot(Fp[0], Fp[1] - gy) > gr + .5:
            pc.det(_cache('epi', 3.2), T_(Fp[0], Fp[1], Fp[2] - .1))
    rng = np.random.default_rng(graine('logis', 'lierre'))
    pc.lierre += [(ga, rng.uniform(ga.t0 + 4, ga.t0 + 9), 11), (dr, dr.t1 - rng.uniform(4, 9), 9)]
    pc.inv['logis'] += 1
    return pc


# ---------------------------------------------------------------- grande tour
def grande_tour():
    """Grande tour qui file vers le ciel : quatre étages de plus en plus fins, chacun couronné d'une galerie à
    clochetons (pyramide de flèches), lanterne ajourée, flèche élancée à crochets dorés et bagues, épi, grand fanion.
    Les deux premiers étages gardent les cotes de l'étape 1 ; le haut est rehaussé (demande du 20/12 : « qui prend de
    la hauteur comme si le château cherchait le ciel »)."""
    pc = Piece('GT', 85.0)
    pc.volumes = ['GT_fut1', 'GT_galerie1', 'GT_fut2', 'GT_galerie2', 'GT_fut3', 'GT_fleche', 'GT_epi']
    y = PR['G_y']
    r1, z1, r2, h2 = PR['G_r1'], PR['G_z1'], PR['G_r2'], PR['G_h2']
    r3, h3 = 4.2, 8.0          # troisième étage, plus fin et plus haut que le volume calé (4,45 × 6,2)
    r4, h4 = 2.9, 7.0          # lanterne
    rf, hfl = 2.2, 44.0        # flèche : 6 fois plus haute que large (2,2 au volume calé), posée en retrait sur la lanterne
    z2 = z1 + .3 + h2
    z3 = z2 + .3 + h3
    z4 = z3 + .3 + h4
    pro = [(0, 86.0), (r1, 86.0), (r1, 102.0), (r1 + .25, 102.1), (r1 + .25, 102.4), (r1, 102.5), (r1, z1 + .3),
           (r2, z1 + .3), (r2, z2 + .3), (r3, z2 + .3), (r3, z3 + .3), (r4, z3 + .3), (r4, z4 - .45), (r4 + .35, z4 - .4),
           (r4 + .35, z4), (0, z4)]
    pc.noyau_prim(M.revolution(pro, 128, P, pas=.4), T_(0, y, 0))
    f1 = Cyl(0, y, [(91.0, 102.0, r1, r1, .28, .36), (102.5, z1, r1, r1, .28, .36)], ('GT', 1))
    f2 = Cyl(0, y, [(z1 + .3, z2, r2, r2, .26, .32)], ('GT', 2))
    f3 = Cyl(0, y, [(z2 + .3, z3, r3, r3, .25, .30)], ('GT', 3))
    f4 = Cyl(0, y, [(z3 + .3, z4 - .45, r4, r4, .22, .28)], ('GT', 4))
    pc.parements += [f1, f2, f3, f4]
    pc.ressauts += [102.0, z1, z2, z3, z4 - .45]
    for k in range(4):
        a = -math.pi / 2 + k * math.pi / 2
        pc.baie(f1, a, 104.5, .6, 2.2)
        pc.baie(f1, a, 112.0, .45, 1.6, .18, .1, .6, compte='jours')
        pc.baie(f1, a, 97.0, .55, 2.2)
        pc.baie(f2, a + math.pi / 4, z1 + 4.5, .55, 2.0)
        pc.baie(f2, a, z1 + 10.0, .45, 1.8)
        pc.baie(f3, a, z2 + 1.6, .4, 2.2, .18, .1, .55)
        pc.baie(f3, a + math.pi / 4, z2 + 5.0, .32, 1.4, .14, .08, .45, compte='jours')
        # tourelle en encorbellement sur la diagonale, au-dessus du toit du logis
        ad = a + math.pi / 4
        rt = r1 + 1.1
        c2 = np.array([rt * math.cos(ad), y + rt * math.sin(ad)])
        zt = 92.0
        while zt < 98.0 and any(enterre(pc, (c2[0] + dx, c2[1] + dy, zt - dz), .02)
                                for dx, dy, dz in ((0, 0, 3.4), (1.5, 0, .6), (-1.5, 0, .6), (0, 1.5, .6), (0, -1.5, .6))):
            zt += .5
        poser_tourelle(pc, 1.4, 7.0, 2.5, 2.0, 1, Mxy(c2, (math.cos(ad), math.sin(ad)), zt))
        pc.inv['tourelles_encorbellement'] += 1
    # lanterne : huit hautes baies ajourées
    for k in range(8):
        pc.baie(f4, -math.pi / 2 + k * math.pi / 4, z3 + 1.2, .3, 3.0, .14, .08, .4, compte='jours')
    # galeries à clochetons : les clochetons montent d'un étage à l'autre (pyramide de flèches)
    pc.det(M.galerie(r1, 24, 5.0, .62), T_(0, y, z1))
    pc.det(M.galerie(r2, 21, 4.4, .55), T_(0, y, z2))
    pc.det(M.galerie(r3, 18, 3.8, .48), T_(0, y, z3))
    pc.inv['pinacles'] += 8 + 7 + 6
    pc.inv['galeries'] += 3
    pc.det(M.fleche(rf, hfl, 8, True, 6.5), T_(0, y, z4))
    ph = math.pi / 8
    apex = (0, y, z4 + hfl)
    for i in range(8):
        a0, a1 = ph + 2 * math.pi * i / 8, ph + 2 * math.pi * (i + 1) / 8
        E0 = (rf * math.cos(a0), y + rf * math.sin(a0), z4 + .6)
        E1 = (rf * math.cos(a1), y + rf * math.sin(a1), z4 + .6)
        L = math.dist(E0, E1)
        ac = .5 * (a0 + a1)
        ex = []
        if abs(math.atan2(math.sin(ac + math.pi / 2), math.cos(ac + math.pi / 2))) % (math.pi / 2) < .1:
            ex = [(L / 2 - .6, L / 2 + .6, .1 * hfl - .4, .1 * hfl + 2.2)]
        pc.pans.append(dict(E0=E0, E1=E1, T0=apex, T1=apex, exclus_uv=ex))
    pc.inv['lucarnes_fleche'] += 4
    pc.inv['fleche'] += 1
    # couronne de huit pinacles élancés au pied de la flèche
    for k in range(8):
        a = k * math.pi / 4                       # au milieu des pans, là où la flèche est la plus étroite
        pc.det(_cache('pinacle', 5.0, .5), T_((r4 + .05) * math.cos(a), y + (r4 + .05) * math.sin(a), z4))
        pc.inv['pinacles'] += 1
    pc.det(_cache('fanion', 4.5, 4.2, 1.4), T_(0, y, z4 + hfl - .5 + 6.5 - .3))
    pc.inv['fanions'] += 1
    pc.egouts.append(egout_cercle(0, y, rf + .45, z4 - .1))
    pc.inv['grande_tour'] += 1
    return pc


# ---------------------------------------------------------------- escaliers
def escalier(nom, x0, x1, y_haut, z_haut, n, g, palier, z_bas, piles, gardiens, recul=0.0):
    """Escalier droit qui descend vers -Y depuis (y_haut, z_haut) : palier en haut, n marches de 17 cm (giron g),
    murets rampants à chaperon sur des murs appareillés, piles à pinacles, gardiens de pierre sur socles."""
    pc = Piece(nom, z_bas)
    hm = .17
    core = bmesh.new()
    M.fusion(core, boite_bm(x0, x1, y_haut - palier, y_haut, z_bas, z_haut))
    y = y_haut - palier
    z = z_haut
    for i in range(n):
        z -= hm
        M.fusion(core, boite_bm(x0, x1, y - g, y + .01, z_bas, z))
        M.fusion(core, boite_bm(x0, x1, y - g - .035, y - g + .02, z - .05, z))
        y -= g
    y_bas, z_fin = y, z
    pc.noyau_prim(core)
    pc.inv['marches'] += n
    lm, hmu = .7, 1.1
    y_haut = y_haut - recul      # les murets s'arrêtent devant le talus de l'ouvrage où arrive l'escalier
    palier = palier - recul
    L = y_haut - y_bas
    for s in (-1, 1):
        xm = (x0 - lm / 2) if s < 0 else (x1 + lm / 2)
        za, zb = z_fin + hmu, z_haut + hmu
        yb_p = y_haut - palier
        pts = [(xm - lm / 2, y_bas, z_bas), (xm + lm / 2, y_bas, z_bas), (xm - lm / 2, y_haut, z_bas), (xm + lm / 2, y_haut, z_bas),
               (xm - lm / 2, y_bas, za), (xm + lm / 2, y_bas, za), (xm - lm / 2, yb_p, zb), (xm + lm / 2, yb_p, zb),
               (xm - lm / 2, y_haut, zb), (xm + lm / 2, y_haut, zb)]
        pc.noyau_prim(hull_bm(pts, P))
        e = .08
        pc.det(hull_bm([(xm - lm / 2 - e, y_bas, za - .12), (xm + lm / 2 + e, y_bas, za - .12), (xm, y_bas, za + .2),
                        (xm - lm / 2 - e, yb_p, zb - .12), (xm + lm / 2 + e, yb_p, zb - .12), (xm, yb_p, zb + .2)], P))
        pc.det(hull_bm([(xm - lm / 2 - e, yb_p, zb - .12), (xm + lm / 2 + e, yb_p, zb - .12), (xm, yb_p, zb + .2),
                        (xm - lm / 2 - e, y_haut, zb - .12), (xm + lm / 2 + e, y_haut, zb - .12), (xm, y_haut, zb + .2)], P))
        xe = xm + s * lm / 2
        if s < 0:
            p = Plan((xe, y_haut), (-1, 0), 0, L, [(z_bas, zb - .15, 0, 0, .3, .38)], (nom, 'mur', s))
            p.haut = (palier, zb - .15, L, za - .15)
        else:
            p = Plan((xe, y_bas), (1, 0), 0, L, [(z_bas, zb - .15, 0, 0, .3, .38)], (nom, 'mur', s))
            p.haut = (L - palier, zb - .15, 0, za - .15)
        pc.parements.append(p)
        for fr in piles:
            yy = yb_p + (y_bas - yb_p) * fr
            zz = zb + (za - zb) * fr
            pc.det(boite_bm(-.5, .5, -.5, .5, -.8, 1.3), T_(xm, yy, zz))
            pc.det(boite_bm(-.6, .6, -.6, .6, 1.3, 1.5), T_(xm, yy, zz))
            pc.det(_cache('pinacle', 3.2, .6), T_(xm, yy, zz + 1.5))
            pc.inv['pinacles'] += 1
        for yy, zz in gardiens:
            k = 2.6
            pc.det(_cache('statue', k), Mxy((xm + s * (lm / 2 + 1.0), yy), (0, -1), zz + 1.2))
            pc.inv['gardiens'] += 1
    pc.inv['escaliers'] += 1
    return pc


def escalier_approche():
    y_haut = F_Y0
    n, g, palier = 58, .34, 2.4
    y_bas = y_haut - palier - n * g
    rec = talus_off(1.2) + .1
    return escalier('escalier_approche', -5.0, 5.0, y_haut, 0.0, n, g, palier, -12.0, [0.0, .34, .67, 1.0],
                    [(y_bas - 1.2, -9.86), (y_haut - rec - 1.4, 0.0)], recul=rec)


def grand_escalier():
    y_haut = PR['L_y0']
    n, g, palier = 74, .23, 1.6
    y_bas = y_haut - palier - n * g
    return escalier('grand_escalier', -6.0, 6.0, y_haut, 12.58, n, g, palier, -.5, [0.0, .5, 1.0], [(y_bas + 1.6, 0.0)])


def sol_cour():
    pc = Piece('cour', 0.0)
    pc.noyau_prim(hull_bm([(x, y, z) for x, y in _enceinte() for z in (-1.0, 0.0)], P))
    pc.neige = False
    return pc


# ---------------------------------------------------------------- catalogue
PIECES = {}
for _n in ('TPG', 'TPD', 'TCG', 'TCD', 'TRG', 'TRD', 'TBG', 'TBD'):
    PIECES[_n] = (lambda n=_n: tour_angle(n))
for _a, _b in COURTINES:
    PIECES['C_' + _a + '_' + _b] = (lambda a=_a, b=_b: courtine_n(a, b))
PIECES['portail'] = portail
PIECES['socle'] = socle
PIECES['logis'] = logis
for _n in ('TLGav', 'TLDav', 'TLGar', 'TLDar'):
    PIECES[_n] = (lambda n=_n: tourelle_logis(n))
for _n in ('T2G', 'T2D', 'T3G', 'T3D'):
    PIECES[_n] = (lambda n=_n: tour_second_rang(n))
PIECES['GT'] = grande_tour
PIECES['escalier_approche'] = escalier_approche
PIECES['grand_escalier'] = grand_escalier
PIECES['cour'] = sol_cour

# plages de l'inventaire (docs/chateau/PLAN.md, §2, avec le recompte du 19/12)
INVENTAIRE = {
    'tours_angle': (8, 8), 'tours_second_rang': (4, 8), 'tourelles_logis': (4, 4), 'echauguettes': (16, 20),
    # demandées le 20/12 (« il manque les mini tour partout ») : tourelles en encorbellement du logis et de la grande tour
    'tourelles_encorbellement': (12, 16),
    'pinacles': (40, 60), 'lucarnes': (10, 14), 'grandes_baies': (12, 20), 'baies': (60, 80), 'archeres': (40, 60),
    'merlons': (300, 400), 'bannieres': (14, 16), 'fanions': (14, 18), 'galeries': (2, 3), 'fleche': (1, 1),
    'portail': (1, 1), 'escaliers': (2, 2),
}


_PLANS = {}
# cônes : flanc creusé (poivrière élancée de l'image), égout plus retroussé ; mini-tours 15 % plus hautes
CREUX_CONE = .55
ELAN_CONE = 2.2       # mini-tours : poivrières effilées (élan féerique du 20/12)
ELAN_TOUR = 2.3       # grandes tours : cônes plus de deux fois plus hauts que calés (élan féerique du 20/12)
COYAU_TOUR = 1.25


def poser_tourelle(pc, R, hb, k, h_epi, baies, Mw, rng=None):
    """Tourelle en encorbellement (échauguette) dont la poivrière est un vrai cône d'ardoises creusé, avec neige au
    coyau et épi doré. Mw : repère du départ du corps."""
    pc.det(_cache('echauguette', R, hb, k, h_epi, baies, False), Mw)
    c = Mw.translation
    re = R + .45
    hc = k * 2 * re * ELAN_CONE
    ze = c.z + hb + .6
    cn = dict(cx=c.x, cy=c.y, re=re, ze=ze, hc=hc, coyau=.5)
    pc.cones.append(cn)
    neige_coyau(pc, cn, rng or np.random.default_rng(graine(pc.nom, 'tourelle', round(c.x, 1), round(c.y, 1))))
    pc.det(_cache('epi', h_epi), T_(c.x, c.y, ze + hc - .15))


def couronne_libre(pc, cx, cy, R, H):
    """Couronnement d'un fût sans ce qu'un autre ouvrage enterrerait : consoles et merlons testés sur leur largeur
    (murs et tours voisines pris à leurs cotes réelles : courtine jusqu'au haut de ses merlons), parapet en arcs
    interrompus aux mêmes endroits."""
    def pris(x, y, z):
        a = math.atan2(y, x)
        r = math.hypot(x, y)
        t = np.array([-math.sin(a), math.cos(a)])
        for d in (-.45, 0.0, .45):
            q = (cx + x + t[0] * d, cy + y + t[1] * d, z)
            if enterre(pc, q) or dans_mur(pc, q):
                return True
        return False
    bm = M.couronnement(R, H, garder=lambda x, y, z: not pris(x, y, z), anneau=False)
    n = 192
    libre = [not pris((R + .75) * math.cos(2 * math.pi * i / n), (R + .75) * math.sin(2 * math.pi * i / n), H + .55)
             for i in range(n)]
    pro = [(R + .45, H), (R + 1.0, H), (R + 1.06, H + .08), (R + 1.06, H + .24), (R + .95, H + .3), (R + .95, H + 1.1),
           (R + .45, H + 1.1)]
    if all(libre):
        M.fusion(bm, M.revolution(pro, 96, P, boucle=True))
    else:
        k0 = libre.index(False)
        arcs, cur = [], None
        for j in range(1, n + 1):
            i = (k0 + j) % n
            if libre[i] and cur is None:
                cur = i
            if (not libre[i] or j == n) and cur is not None:
                fin = i if not libre[i] else i + 1
                arcs.append((cur, fin if fin > cur else fin + n))
                cur = None
        for i0, i1 in arcs:
            if i1 - i0 >= 2:
                M.fusion(bm, arc_revolution(pro, 2 * math.pi * i0 / n, 2 * math.pi * i1 / n, max(2, (i1 - i0) // 2)))
    pc.det(bm, T_(cx, cy, 0))


def arc_revolution(pro, a0, a1, k):
    """Profil fermé balayé de a0 à a1 (k segments), fermé par ses deux faces de bout."""
    bm = bmesh.new()
    tr = []
    for j in range(k + 1):
        a = a0 + (a1 - a0) * j / k
        tr.append([bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for r, z in pro])
    m = len(pro)
    for j in range(k):
        for i in range(m):
            bm.faces.new((tr[j][i], tr[j][(i + 1) % m], tr[j + 1][(i + 1) % m], tr[j + 1][i]))
    bm.faces.new(tr[0][::-1])
    bm.faces.new(tr[-1])
    M.matiere(bm, P)
    return M.oriente(bm)


def neige_coyau(pc, cn, rng, neige=6):
    """Bourrelets de neige tassée sur le coyau d'un cône (pente douce de l'égout retroussé), par plaques séparées
    de vides ; aucun devant les lucarnes du cône."""
    cx, cy, re, ze, coy = cn['cx'], cn['cy'], cn['re'], cn['ze'], cn.get('coyau', .9)
    s0 = np.array([re + .05, ze - .05])
    s1 = np.array([re - coy, ze + .55 * coy])
    d = (s1 - s0) / np.linalg.norm(s1 - s0)
    nr = np.array([d[1], -d[0]])
    if nr[1] < 0:
        nr = -nr
    ss = np.linspace(.12, .95, 7)
    bas = [s0 + (s1 - s0) * t + nr * .045 for t in ss]
    haut = [s0 + (s1 - s0) * t + nr * (.07 + .17 * math.sin(math.pi * (t - .05) / .95)) for t in ss[::-1]]
    pro = [tuple(q) for q in bas + haut]
    exclus = [(a0, m / re + .1) for a0, m, _, _ in cn.get('exclus', [])]
    a = rng.uniform(0, 2 * math.pi)
    fin = a + 2 * math.pi
    while a < fin - .2:
        la = rng.uniform(1.4, 4.5) / re
        a1 = min(a + la, fin - .15)
        if not any(abs(math.atan2(math.sin(am - .5 * (a + a1)), math.cos(am - .5 * (a + a1)))) < dm + la / 2
                   for am, dm in exclus):
            bm = coussin_arc(bas, haut[::-1], a, a1, max(4, int((a1 - a) * re / .25)), rng.uniform(.55, 1.25), rng)
            M.matiere(bm, neige)
            pc.det(bm, T_(cx, cy, 0))
        a = a1 + rng.uniform(.3, 1.4) / re


def coussin_arc(bas, haut, a0, a1, k, h, rng):
    """Plaque de neige balayée de a0 à a1 : dessous collé au toit (bas), dessus (haut) à une épaisseur qui s'effile
    aux deux bouts et ondule ; bas et haut appariés point à point, dans le même sens."""
    bm = bmesh.new()
    m = len(bas)
    tr = []
    ph = rng.uniform(0, 100)
    for j in range(k + 1):
        t = j / k
        a = a0 + (a1 - a0) * t
        f = .12 + .88 * math.sin(math.pi * t) ** .6
        f *= h * (1 + .35 * noise.noise(Vector((a * 3.1, ph, 0))))
        ca, sa = math.cos(a), math.sin(a)
        anneau = []
        for i in range(m):
            q = bas[i]
            anneau.append(bm.verts.new((q[0] * ca, q[0] * sa, q[1])))
        for i in reversed(range(m)):
            q = bas[i] + (haut[i] - bas[i]) * max(f, .05)
            anneau.append(bm.verts.new((q[0] * ca, q[0] * sa, q[1])))
        tr.append(anneau)
    n = 2 * m
    for j in range(k):
        for i in range(n):
            bm.faces.new((tr[j][i], tr[j][(i + 1) % n], tr[j + 1][(i + 1) % n], tr[j + 1][i]))
    bm.faces.new(tr[0][::-1])
    bm.faces.new(tr[-1])
    return M.oriente(bm)


def dans_mur(pc, q):
    """q est dans une courtine (bande de la demi-épaisseur réelle, jusqu'au haut de ses merlons) d'une autre pièce."""
    for a, b in COURTINES:
        nom = 'courtine_' + a + '_' + b
        if nom in pc.volumes:
            continue
        ca, cb = np.array(centre_tour(a)), np.array(centre_tour(b) if isinstance(b, str) else centre_tour(a))
        if isinstance(b, str):
            d = cb - ca
            L = np.linalg.norm(d)
            u = d / L
            w = np.array(q[:2]) - ca
            s_ = w @ u
            if 0 < s_ < L and abs(w @ np.array([-u[1], u[0]])) < EP / 2 + talus_off(q[2]) + .1 and q[2] < PR['C_z'] + .3:
                return True
    return False


def enterre(pc, p, marge=.05):
    """Le point p est dans un volume calé de l'étape 1 qui n'est pas la pièce (marge négative : à moins de -marge
    d'un tel volume)."""
    cle = tuple(sorted(pc.volumes))
    if cle not in _PLANS:
        out = []
        for nom, pts in occultants(pc.volumes):
            pts = np.asarray(pts, float)
            bm = hull_bm([tuple(q) for q in pts], P)
            pl = np.array([[*f.normal, f.normal.dot(f.calc_center_median())] for f in bm.faces])
            bm.free()
            out.append((pl, pts.min(0), pts.max(0)))
        _PLANS[cle] = out
    p = np.array(tuple(p), float)
    for pl, lo, hi in _PLANS[cle]:
        if (p < lo - 2).any() or (p > hi + 2).any():
            continue
        if (pl[:, :3] @ p - pl[:, 3] < -marge).all():
            return True
    return False


def occultants(sauf=()):
    """Volumes calés de l'étape 1 (enveloppes convexes), sauf ceux de la pièce : la neige d'une pièce voit les autres."""
    vol, _ = VOL.primitives(np.array([PR[n] for n in VOL.NOMS]))
    return [(nom, pts) for nom, pts in vol if nom not in sauf]
