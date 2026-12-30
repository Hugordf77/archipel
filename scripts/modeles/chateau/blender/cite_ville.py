"""CHÂTEAU-CITÉ, étape 3b : les pièces de la cité et leurs places, d'après la silhouette validée (cite.py, plan.json).
  Blender --background --factory-startup --python cite_ville.py -- <dossier du plan> <dossier de sortie>
Écrit cite.glb (chaque pièce en deux versions, <nom>_0 près et <nom>_1 loin, repère du jeu Y en haut) et cite.json (places :
pièce -> [x, y, z, angle, ex, ey, ez, teinte], origine au centre du château, y = altitude). Une pièce sert à beaucoup d'endroits :
travée de rempart, tronçons de tour, maisons ; seuls le donjon, le palais et les sols sont uniques."""
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cite_leger as L  # noqa: E402
from cite_leger import Forme, Rz, Tr, arcade, console, couronne, lancette, merlon, toit  # noqa: E402
from cite_plan import LARGE, PASTILLES, uv_case, v_bande  # noqa: E402

PLAN, SORTIE = sys.argv[sys.argv.index('--') + 1:][:2]
plan = json.load(open(os.path.join(PLAN, 'plan.json')))
Z1, Z2, Z3, OX = 146, 170, 194, -34
MATS = ['cite_mur', 'cite_facade', 'cite_roche']
rng = np.random.default_rng(11)
PIECES, POSES = {}, {}
UN = lambda p: ((PASTILLES.index(p) + .5) / len(PASTILLES), v_bande('pastilles', .5))
CLAIR = (.96, .95, .93)


def piece(nom, pied=-99.0):
    """pied : hauteur sous laquelle la pierre verdit (rien par défaut)."""
    def deco(f):
        PIECES[nom] = (f, pied)
        return f
    return deco


def poser(nom, x, y, z, a=0.0, e=(1, 1, 1), t=None):
    """repère de Blender (y vers le nord, z en haut) ; écrit dans celui du jeu"""
    assert nom in PIECES, nom
    t = float(rng.uniform(.92, 1.04)) if t is None else t
    POSES.setdefault(nom, []).append([round(float(v), 4) for v in (x, z, -y, a, e[0], e[2], e[1], t)])


# ---------------------------------------------------------------- éléments
def sol(s, contour, z, M4=None, teinte=(.8, .8, .84), ech=2.0, pas=26.0):
    """dallage d'un contour : bandes de pavés agrandis, décalées l'une de l'autre"""
    h = .875 * ech
    ys = [p[1] for p in contour]
    k0, k1 = math.floor(min(ys) / h), math.ceil(max(ys) / h)
    tourne = lambda P: [(y, x) for x, y in P]
    for k in range(k0, k1):
        q = L.coupe(L.coupe(list(contour), k * h, 1), (k + 1) * h, -1)
        if len(q) < 3 or L.aire(q) < .05:
            continue
        xs = [p[0] for p in q]
        for i in range(math.floor(min(xs) / pas), math.ceil(max(xs) / pas)):
            r = tourne(L.coupe(L.coupe(tourne(q), i * pas, 1), (i + 1) * pas, -1))
            if len(r) >= 3 and L.aire(r) > .02:
                if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:] + r[:1])) < 0:
                    r = r[::-1]
                s.face([(x, y, z) for x, y in r], [(x / LARGE / ech + (k * .37) % 1, v_bande('pave', min(1, max(0, y / h - k)))) for x, y in r], 0, teinte, M4)


def verriere(s, M4, t, prof=.9, cols=3, rangs=2, ep=.45, sail=.12):
    """grande baie : encadrement, renfoncement, meneaux de pierre et vitraux"""
    cx, w, zb, zs = t
    if s.niv:
        rangs = 1
    arcade(s, t, 0, prof, M4, ep, sail)
    s.mur(cx - w, cx + w, zb, zs + w * 1.74, M4=M4 @ Tr(0, prof, 0), pas=9, teinte=(.86, .85, .83))
    s.bandeau([(0, zb - .35), (-.3, zb - .35), (-.3, zb - .05), (prof, zb + .12)], cx - w - ep, cx + w + ep, 'taille', M4, teinte=CLAIR)
    c = 2 * w / cols
    for i in range(cols):
        x = -w + c * (i + .5)
        haut = zs + math.sqrt(max(0, 4 * w * w - (w + abs(x) + c * .28) ** 2)) - .25
        h = (haut - zb - .3) / rangs
        for r in range(rangs):
            lancette(s, c * .42, h * .95, M4 @ Tr(cx + x, prof - .1, zb + .3 + r * h), .1)


def pinacle(s, M4, r=.7, h=5.0, n=8):
    """clocheton de pierre : fût, moulure, flèche d'ardoise, épi doré"""
    n = min(n, 6) if s.niv == 0 else 4
    s.tour(r, r, 0, h * .45, 'pierre', n, M4)
    s.anneau([(r, h * .45 - .15), (r * 1.35, h * .45), (r * 1.35, h * .45 + .25), (r * 1.1, h * .45 + .4)], n, 'taille', M4, CLAIR)
    s.tour(r * 1.2, .0, h * .45 + .3, h, 'ardoise', n, M4)
    epi(s, M4 @ Tr(0, 0, h - .3), r * .35)


def epi(s, M4, r=.3):
    n, u = 5, UN('or')
    pro = [(r * .5, 0), (r * .4, r * 2), (r, r * 3), (r * .3, r * 4.2), (0, r * 9)]
    k = len(s.UV)
    s.anneau(pro if s.niv == 0 else pro[::2], n, 'pastilles', M4)
    s.UV[k:] = [u] * (len(s.UV) - k)


def ruban(s, M4, P, ep, sail, prof, teinte=CLAIR):
    """pierre de couronnement le long d'une ligne brisée (x, z) du plan de façade : épaisseur ep vers l'extérieur"""
    l = 0
    for (x0, z0), (x1, z1) in zip(P, P[1:]):
        d = math.hypot(x1 - x0, z1 - z0)
        nx, nz = -(z1 - z0) / d * ep, (x1 - x0) / d * ep
        u0, u1 = l / LARGE, (l + d) / LARGE
        v0, v1 = v_bande('taille', 0), v_bande('taille', 1)
        l += d
        a, b, c, e = (x0, z0), (x1, z1), (x1 + nx, z1 + nz), (x0 + nx, z0 + nz)
        s.face([(p[0], -sail, p[1]) for p in (a, b, c, e)], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], 0, teinte, M4)
        s.face([(e[0], -sail, e[1]), (c[0], -sail, c[1]), (c[0], prof, c[1]), (e[0], prof, e[1])], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], 0, teinte, M4)
        s.face([(a[0], 0, a[1]), (b[0], 0, b[1]), (b[0], -sail, b[1]), (a[0], -sail, a[1])], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], 0, (.8, .8, .8), M4)


def triangle(s, M4, w, z, h):
    """mur de pignon, en tranches : l'ombre des rampants reste sur les bords"""
    n = 4 if s.niv == 0 else 2
    k = [i / n for i in range(-n, n + 1)]
    for a, b in zip(k, k[1:]):
        q = [(a * w / 2, z), (b * w / 2, z), (b * w / 2, z + h * (1 - abs(b))), (a * w / 2, z + h * (1 - abs(a)))]
        s.poly([p for i, p in enumerate(q) if i < 2 or p[1] > z + 1e-6], 'pierre', M4)


def gable(s, M4, w, h, z, baie=None, prof=1.0):
    """pignon de pierre : triangle, rampants, vitraux, épi"""
    triangle(s, M4, w, z, h)
    ruban(s, M4, [(w / 2 + .3, z - .2), (0, z + h), (-w / 2 - .3, z - .2)], .45, .3, prof)
    epi(s, M4 @ Tr(0, prof / 2, z + h + .4), .4)
    if baie:
        n, l, hb = baie
        for i in range(n):
            x = (i - (n - 1) / 2) * l * 2.6
            lancette(s, l, hb * (1 - .28 * abs(i - (n - 1) / 2)), M4 @ Tr(x, -.1, z + h * .1), .1)


def cordon(s, M4, l, z, q=.35):
    s.bandeau([(0, z), (-q, z + .1), (-q, z + .4), (0, z + .62)] if s.niv == 0 else [(0, z), (-q, z + .25), (0, z + .62)], -l / 2 - q * .7, l / 2 + q * .7, 'taille', M4, teinte=CLAIR)


def faces(M4, l, l2=None):
    """les quatre façades d'un corps l (x) sur l2 (y) : (repère, largeur)"""
    l2 = l2 or l
    for k in range(4):
        a, b = (l, l2) if k % 2 == 0 else (l2, l)
        yield k, M4 @ Rz(k * math.pi / 2) @ Tr(0, -b / 2, 0), a


def pan_toit(s, M4, q, nom='ardoise', teinte=(1, 1, 1)):
    """quadrilatère de toit (bas gauche, bas droite, haut droite, haut gauche), les rangs parallèles à l'égout"""
    a, b, c, d = (Vector(p) for p in q)
    ux = (b - a).normalized()
    uy = (d - a) - ux * (d - a).dot(ux)
    H = uy.length
    uy /= H
    f = lambda p: ((p - a).dot(ux), (p - a).dot(uy))
    P = [f(p) for p in (a, b, c, d)]
    if (c - d).length < .01:
        P = P[:3]
    s.poly(P, nom, M4, axes=lambda u, v: tuple(a + ux * u + uy * v), teinte=teinte)


# ---------------------------------------------------------------- rempart
OUVRE, ESC_X, ESC_H, ESC_P, ESC_L = 1.9, 36.0, 24.0, 4.0, 6.4  # ouverture du rempart ; escalier : longueur, montée, palier, largeur
BAS, LT = -34.0, 12.2  # pied et longueur d'une travée ; z = 0 au sol de la ville, y = 0 au nu du mur


def contrefort(s, cx, M4, l=2.3):
    f = L.FACE
    for za, zb, q in ((BAS + 17.5, 8.2, 2.3), (8.2, 14.6, 1.45)):
        s.mur(cx - l / 2, cx + l / 2, za, zb, M4=M4 @ Tr(0, f - q, 0))
        for c in (-1, 1):
            s.mur(-q / 2, q / 2, za, zb, M4=M4 @ Tr(cx + c * l / 2, f - q / 2, 0) @ Rz(c * math.pi / 2), uv0=.3)
        g = [(f - q, zb), (f - q - .16, zb), (f - q - .16, zb + .16), (f - q + .55, zb + .32), (f, zb + 1.5)]
        s.bandeau(g, cx - l / 2 - .12, cx + l / 2 + .12, 'taille', M4, teinte=(.95, .94, .92), bouts=True)


def travee(s, genre):
    M4, f = Tr(0, 1.4, -17.5), L.FACE
    x0, x1 = -LT / 2, LT / 2
    B = [(-2.5, 2.0, 2.6, 9.6), (2.5, 2.0, 2.6, 9.6)] if genre == 0 else [(0, 3.3, 2.6, 8.3)]
    F = M4 @ Tr(0, f, 0)
    s.mur(x0, x1, 0, 15.0, M4=F, trous=B)
    s.mur(x0, x1, 15.0, L.HAUT, M4=F)
    s.mur(x0, x1, BAS + 17.5 - .5, 0, M4=F @ Tr(0, -.12, 0), pas=7)
    for z, q in ((-.35, .3), (15.0, .26)):
        s.bandeau([(f, z), (f - q, z + .08), (f - q, z + .26), (f, z + .42)] if s.niv == 0 else [(f, z), (f - q, z + .17), (f, z + .42)], x0, x1, 'taille', M4)
    if genre == 0:
        for t in B:
            cx, w, zb, zs = t
            arcade(s, t, f, 1.5, M4)
            s.mur(cx - w, cx + w, zb, zs + 3.5, M4=F @ Tr(0, 1.5, 0), pas=5)
            lancette(s, .75, 4.6, F @ Tr(cx, 1.44, 4.95))
            s.bandeau([(f, zb - .3), (f - .28, zb - .3), (f - .28, zb - .06), (f + 1.5, zb + .1)], cx - w - .45, cx + w + .45, 'taille', M4)
    else:
        verriere(s, F, B[0], 1.2, 3, 2, .5, .1)
    contrefort(s, x0, M4)
    couronne(s, x0, x1, f, L.HAUT, M4, pas=2.0, bord=1.0)
    c = [(x0, f - .45), (x1, f - .45), (x1, 3.0), (x0, 3.0)]
    sol(s, c, L.HAUT, M4, (.88, .87, .88), 2.2, 40)
    s.boite(x0, x1, 3.0, 3.35, L.VILLE, L.HAUT + .7, 'pierre', M4, 'ar')
    s.boite(x0, x1, 2.9, 3.5, L.HAUT + .7, L.HAUT + .88, 'taille', M4, 'arh', CLAIR)


for i_, n_ in enumerate(('travee', 'travee_b')):
    piece(n_, -21.0)(lambda s, g=i_: travee(s, g))


@piece('travee_passage', -21.0)
def travee_passage(s):
    """travée où débouche un escalier : le rempart s'ouvre au sol de la terrasse, de x = -OUVRE à OUVRE"""
    M4, f = Tr(0, 1.4, -17.5), L.FACE
    x0, x1 = -LT / 2, LT / 2
    F = M4 @ Tr(0, f, 0)
    s.mur(x0, x1, 0, 15.0, M4=F)
    s.mur(x0, x1, 15.0, 17.5, M4=F)
    s.mur(x0, x1, BAS + 17.5 - .5, 0, M4=F @ Tr(0, -.12, 0), pas=7)
    contrefort(s, x0, M4)
    for a, b in ((x0, -OUVRE), (OUVRE, x1)):
        s.mur(a, b, 17.5, L.HAUT, M4=F)
        couronne(s, a, b, f, L.HAUT, M4, pas=2.0)
        sol(s, [(a, f - .45), (b, f - .45), (b, 3.0), (a, 3.0)], L.HAUT, M4, (.88, .87, .88), 2.2, 40)
        s.boite(a, b, 3.0, 3.35, L.VILLE, L.HAUT + .7, 'pierre', M4, 'argd')
        s.boite(a, b, 2.9, 3.5, L.HAUT + .7, L.HAUT + .88, 'taille', M4, 'arhgd', CLAIR)
        q = 'd' if a < -OUVRE else 'g'
        s.boite(a, b, f, 3.0, 17.5, L.HAUT, 'pierre', M4, q)
        c = -OUVRE if q == 'd' else OUVRE
        s.boite(c - .5, c + .5, f - .3, f + .7, 17.5, L.HAUT + 1.6, 'taille', M4, 'argdh', CLAIR)
        s.boite(c - .65, c + .65, f - .45, f + .85, L.HAUT + 1.6, L.HAUT + 1.9, 'taille', M4, 'argdhb', CLAIR)
    sol(s, [(-OUVRE, f), (OUVRE, f), (OUVRE, 4.2), (-OUVRE, 4.2)], 17.52, M4, (.8, .8, .84), 1.7, 28)


# ---------------------------------------------------------------- grand escalier, le long d'un rempart
@piece('escalier', -99.0)
def escalier(s):
    """z = 0 en bas, y = 0 au nu du rempart ; monte de 24 m vers +X jusqu'à un palier. Mêmes cotes dans src/world/cite/plan.js"""
    I, D = Matrix(), -ESC_L
    n = 120 if s.niv == 0 else 24
    v = lambda t: v_bande('taille', t)
    for i in range(n):
        x0, x1 = ESC_X * i / n, ESC_X * (i + 1) / n
        z0, z1 = ESC_H * i / n, ESC_H * (i + 1) / n
        k = (i * .37) % 1
        s.face([(x0, 0, z0), (x0, D, z0), (x0, D, z1), (x0, 0, z1)], [(k, v(.1)), (k + ESC_L / LARGE, v(.1)), (k + ESC_L / LARGE, v(.5)), (k, v(.5))], 0, (.74, .73, .74), I)
        s.face([(x0, D, z1), (x1, D, z1), (x1, 0, z1), (x0, 0, z1)], [(k, v(0)), (k, v(1)), (k + ESC_L / LARGE, v(1)), (k + ESC_L / LARGE, v(0))], 0, (1, .99, .97), I)
    fin = ESC_X + ESC_P
    sol(s, [(ESC_X, D), (fin, D), (fin, 0), (ESC_X, 0)], ESC_H, None, (.82, .82, .85), 1.7, 28)
    # flanc : mur, arcs aveugles, contreforts, garde-corps rampant
    M4 = Tr(0, D, 0)
    m = 9 if s.niv == 0 else 4
    for i in range(m):
        a, b = ESC_X * i / m, ESC_X * (i + 1) / m
        s.poly([p for j, p in enumerate([(a, -3), (b, -3), (b, ESC_H * (i + 1) / m), (a, ESC_H * i / m)])], 'pierre', M4)
    s.mur(ESC_X, fin, -3, ESC_H, M4=M4)
    s.mur(-ESC_L, 0, -3, ESC_H, M4=Tr(fin, 0, 0) @ Rz(math.pi / 2))
    for cx, w, zs in ((17.5, 1.9, 3.6), (24.5, 2.2, 7.4), (32, 2.4, 11.6)):
        arcade(s, (cx, w, 0, zs), 0, .1, M4, .6, .3)
        s.mur(cx - w, cx + w, 0, zs + w * .9, M4=M4 @ Tr(0, -.03, 0), teinte=(.6, .59, .6))
    e = .5
    P = [(0, 0), (ESC_X, ESC_H), (fin, ESC_H)]
    for (xa, za), (xb, zb) in zip(P, P[1:]):
        for y, q in ((D, 1), (D + e, -1)):
            f = [(xa, y, za - .3), (xb, y, zb - .3), (xb, y, zb + 1.0), (xa, y, za + 1.0)]
            s.face(f if q > 0 else f[::-1], [(p[0] / LARGE, v_bande('pierre', .02 + .4 * (1 if p[2] > z_ else 0))) for p, z_ in ((p, (za if p[0] == xa else zb)) for p in (f if q > 0 else f[::-1]))], 0, (1, 1, 1), I)
        l = math.dist((xa, za), (xb, zb)) / LARGE
        s.face([(xa, D - .12, za + 1.0), (xb, D - .12, zb + 1.0), (xb, D + e + .12, zb + 1.0), (xa, D + e + .12, za + 1.0)], [(0, v(0)), (l, v(0)), (l, v(1)), (0, v(1))], 0, CLAIR, I)
        s.face([(xa, D - .12, za + .8), (xb, D - .12, zb + .8), (xb, D - .12, zb + 1.0), (xa, D - .12, za + 1.0)], [(0, v(.2)), (l, v(.2)), (l, v(.5)), (0, v(.5))], 0, CLAIR, I)
    s.boite(fin - e, fin, D, 0, ESC_H, ESC_H + 1.0, 'pierre', I, 'agrd')
    s.boite(fin - e - .12, fin + .12, D, 0, ESC_H + 1.0, ESC_H + 1.18, 'taille', I, 'aghrd', CLAIR)
    for x, z in ((.3, 0), (ESC_X, ESC_H), (fin - .3, ESC_H)):
        s.boite(x - .45, x + .45, D - .2, D + .7, z - (3 if x < 1 else 0), z + 1.7, 'taille', I, 'argdh', CLAIR)
        s.boite(x - .6, x + .6, D - .35, D + .85, z + 1.7, z + 1.95, 'taille', I, 'argdhb', CLAIR)


# ---------------------------------------------------------------- lanterne de rue ; le vitrail des façades s'allume la nuit
@piece('lanterne')
def lanterne(s):
    I = Matrix()
    s.boite(-.28, .28, -.28, .28, -.4, .5, 'taille', I, 'argdh', CLAIR)
    s.boite(-.07, .07, -.07, .07, .5, 3.1, 'fer', I, 'argd')
    s.boite(-.26, .26, -.26, .26, 3.1, 3.18, 'fer', I, 'argdhb')
    for _, m, _l in faces(I, .4):
        s.face([(-.2, 0, 3.18), (.2, 0, 3.18), (.24, -.04, 3.8), (-.24, -.04, 3.8)], [uv_case('lancette', a, b) for a, b in ((.3, .3), (.7, .3), (.7, .6), (.3, .6))], 1, (1, 1, 1), m)
        s.face([(-.34, -.14, 3.8), (.34, -.14, 3.8), (0, .2, 4.15)], [UN('fer')] * 3, 0, (1, 1, 1), m)

# ---------------------------------------------------------------- tours rondes, rayon 5, en tronçons empilés
R = 5.0
cotes = lambda s: 20 if s.niv == 0 else 10


def anneau(s, z, r=R, q=.3):
    s.anneau([(r, z), (r + q, z + .1), (r + q, z + .42), (r, z + .6)] if s.niv == 0 else [(r, z), (r + q, z + .25), (r, z + .6)], cotes(s), 'taille', None, CLAIR)


@piece('tour_pied', 0.0)
def tour_pied(s):
    n = cotes(s)
    s.tour(R * 1.5, R * 1.36, -40, 0, n=n)
    s.tour(R * 1.36, R * 1.03, 0, 9.4, n=n)
    anneau(s, 9.3, R * 1.02)
    s.tour(R, R, 9.6, 12.0, n=n)


@piece('tour_corps')
def tour_corps(s):
    s.tour(R, R, 0, 12, n=cotes(s))
    for a, z in ((-95, 3.2), (20, 5.4), (140, 4.0)):
        lancette(s, .62, 3.6, Rz(math.radians(a + 90)) @ Tr(0, -R - .06, z), .25)
    anneau(s, 11.4)


@piece('tour_plein')
def tour_plein(s):
    s.tour(R, R, 0, 12, n=cotes(s))
    for a, z in ((-60, 6.2), (120, 5.0)):  # meurtrières en croix
        m = Rz(math.radians(a + 90))
        for q in ((-.07, .07, 0, 1.9), (-.34, .34, 1.2, 1.36)):
            s.boite(q[0], q[1], -R - .03, -R - .03, z + q[2], z + q[3], 'fer', m, 'a', (.35, .33, .32))


@piece('tour_tete')
def tour_tete(s):
    """consoles, petites arches, parapet, merlons, étage du toit ; z = 0 au nu du fût"""
    n, H = cotes(s), 1.3
    s.tour(R, R, 0, H, n=n)
    k = 16
    if s.niv == 0:
        c = math.pi / k - .275 / (R + .5)
        for i in range(k):
            a = 2 * math.pi * i / k
            console(s, Rz(a + math.pi / 2) @ Tr(0, -R, H))
            P = [(a + math.pi / k - c * math.cos(math.pi * j / 4), H - .42 + .3 * math.sin(math.pi * j / 4)) for j in range(5)]
            p = lambda r, t, z: (r * math.cos(t), r * math.sin(t), z)
            for (ta, za), (tb, zb) in zip(P, P[1:]):
                f = [p(R + .82, ta, za), p(R + .82, tb, zb), p(R + .82, tb, H), p(R + .82, ta, H)]
                s.face(f, [(ta, v_bande('taille', .1)), (tb, v_bande('taille', .1)), (tb, v_bande('taille', .9)), (ta, v_bande('taille', .9))])
                s.face([p(R + .82, ta, za), p(R, ta, za), p(R, tb, zb), p(R + .82, tb, zb)], [(ta, v_bande('taille', 0)), (ta, v_bande('taille', 1)), (tb, v_bande('taille', 1)), (tb, v_bande('taille', 0))], 0, (.75, .75, .75))
    s.anneau([(R, H - 1.2) if s.niv else (R + .82, H - .1), (R + .85, H), (R + 1.06, H + .06), (R + 1.06, H + .28), (R + .92, H + .36)], n, teinte=(.95, .94, .92))
    s.tour(R + .92, R + .92, H + .36, H + 1.15, n=n)
    v0, v1 = v_bande('taille', 0), v_bande('taille', .9)
    p = lambda r, a, z: (r * math.cos(a), r * math.sin(a), z)
    for i in range(n):
        a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        uv = [(i * .2, v0), (i * .2 + .2, v0), (i * .2 + .2, v1), (i * .2, v1)]
        s.face([p(R + .92, a0, H + 1.15), p(R + .92, a1, H + 1.15), p(R + .45, a1, H + 1.15), p(R + .45, a0, H + 1.15)], uv)
        s.face([p(R + .45, a1, H), p(R + .45, a0, H), p(R + .45, a0, H + 1.15), p(R + .45, a1, H + 1.15)], uv)
        s.face([p(R + .45, a0, H), p(R + .45, a1, H), p(R - .4, a1, H), p(R - .4, a0, H)], uv)
    k = 14
    for i in range(k):
        merlon(s, Rz(2 * math.pi * (i + .5) / k + math.pi / 2) @ Tr(0, -(R + .68), H + 1.15), i % 2 == 0)
    Rd = R - .5
    s.tour(Rd, Rd, H, H + 5.0, n=n)
    for a in (-90, -18, 54, 126, 198):
        lancette(s, .55, 2.8, Rz(math.radians(a + 90)) @ Tr(0, -Rd - .05, H + 1.5), .2)


def fleche(s, h, creux, lucarnes):
    """toit pointu, z = 0 à l'égout, rayon 5,8 ; flanc un peu creusé"""
    n, r = cotes(s), 5.8
    s.anneau([(4.5, -.7), (r, -.1), (r + .05, .1)], n, 'poutre')
    pr = [(r + .05, .1), (r * .82, h * .07), (r * (.55 - creux), h * .36), (r * (.25 - creux * .7), h * .7), (0, h)]
    for (r0, z0), (r1, z1) in zip(pr, pr[1:]):
        s.tour(r0, r1, z0, z1, 'ardoise', n, z00=z0)
    epi(s, Tr(0, 0, h - .5), .38)
    for a, t in lucarnes if s.niv == 0 else ():
        z = h * t
        q = np.interp(z, [p[1] for p in pr], [p[0] for p in pr])
        m = Rz(math.radians(a + 90)) @ Tr(0, -q - .1, z)
        lancette(s, .5, 2.0, m, .1)
        s.boite(-.55, .55, 0, 1.8, 0, 1.7, 'taille', m @ Tr(0, .04, 0), 'agd')
        for c in (-1, 1):
            f = [(c * .85, -.25, 1.6), (c * .85, 2.0, 1.6), (0, 2.6, 2.9), (0, -.25, 2.9)]
            s.face(f if c > 0 else f[::-1], [(.1 + y / LARGE, v_bande('ardoise', (zz - 1.6) / 1.4)) for _, y, zz in (f if c > 0 else f[::-1])], 0, (1, 1, 1), m)


piece('fleche')(lambda s: fleche(s, 15.0, .04, ((-90, .2), (50, .24))))
piece('fleche_haute')(lambda s: fleche(s, 27.0, .08, ((-90, .13), (30, .13), (150, .13), (-30, .34))))


def tour(x, y, z0, z1, r, hc, a=None):
    """tour ronde de cite.py : pied, tronçons, tête, flèche"""
    e = r / R
    a = float(rng.uniform(0, 6.28)) if a is None else a
    t = float(rng.uniform(.94, 1.03))
    poser('tour_pied', x, y, z0, a, (e, e, 1), t)
    n = max(1, round((z1 - z0 - 12) / 12))
    ez = (z1 - z0 - 12) / 12 / n
    for i in range(n):
        poser('tour_corps' if i >= n - 2 else 'tour_plein', x, y, z0 + 12 * (1 + i * ez), a + i * 1.1, (e, e, ez), t)
    poser('tour_tete', x, y, z1, a, (e, e, e), t)
    ez = hc / r / 3.0
    poser('fleche' if ez < 1.25 else 'fleche_haute', x, y, z1 + 6.3 * e, a, (e, e, e * (ez if ez < 1.25 else ez * 15 / 27)), t)


# ---------------------------------------------------------------- corps de bâtiment
def nef(s, M4, w, d, hm, hc, grand=False):
    """corps long (faîte le long de y), contreforts, baies hautes, toit d'ardoise, pignons à verrière"""
    n = max(2, round(d / 5.6))
    p = d / n
    for k, m, l in faces(M4, w, d):
        if k % 2:  # longs pans
            lw = min(1.25, p * .24)
            zs = hm - 2.4 - lw * 1.75
            B = [(-l / 2 + p * (i + .5), lw, min(3.2, hm * .25), zs) for i in range(n)]
            s.mur(-l / 2, l / 2, -3, hm, M4=m, trous=B, pas=9)
            for t in B:
                arcade(s, t, 0, .5, m, .32, .08)
                lancette(s, lw * 1.02, t[3] + lw * 1.72 - t[2], m @ Tr(t[0], .42, t[2]), .05)
            for i in range(n + 1):
                x = -l / 2 + p * i
                x = min(max(x, -l / 2 + .55), l / 2 - .55)
                s.boite(x - .55, x + .55, -1.3, 0, -3, hm * .72, 'pierre', m, 'agd')
                s.bandeau([(-1.3, hm * .72), (-1.45, hm * .72), (-1.45, hm * .72 + .2), (0, hm * .72 + 1.5)], x - .65, x + .65, 'taille', m, teinte=CLAIR, bouts=True)
                if s.niv == 0 or i in (0, n):
                    pinacle(s, m @ Tr(x, -.75, hm * .72 + .6), .42, hm * .28 + 3.2, 6)
        else:
            gw = w * (.3 if grand else .26)
            t = (0, gw, hm * .22, max(hm * .4, hm - gw * 1.1))
            s.mur(-l / 2, l / 2, -3, hm, M4=m, trous=[t], pas=9)
            triangle(s, m, l, hm, hc * .97)
            verriere(s, m, t, .7, 3, 3 if grand else 2, .4, .1)
            ruban(s, m, [(l / 2 + .5, hm - .5), (0, hm + hc + .1), (-l / 2 - .5, hm - .5)], .5, .35, .8)
            epi(s, m @ Tr(0, .3, hm + hc + .5), .45)
        cordon(s, m, l, hm - .75)
    toit(s, d - .7, w / 2, hc, .5, 0, M4 @ Tr(0, 0, hm), (1, 1, 1), 'ardoise')


def octogone(s, M4, r, z0, z1, t=None, cols=2, rangs=2):
    """tambour à huit faces ; t : baie de chaque face"""
    c = 2 * r * math.sin(math.pi / 8)
    ap = r * math.cos(math.pi / 8)
    for k in range(8):
        m = M4 @ Rz(k * math.pi / 4) @ Tr(0, -ap, 0)
        s.mur(-c / 2, c / 2, z0, z1, M4=m, trous=[t] if t else [], pas=12)
        if t:
            verriere(s, m, t, .7, cols, rangs, .35, .1)
        yield k, m, c


@piece('donjon')
def donjon(s):
    """trois étages carrés qui se retirent, pignons, beffroi à huit pans, grande flèche ; z = 0 à la terrasse du donjon"""
    I = Matrix()
    for l, z0, z1, B, gb in ((42, 0, 46, [(-10.6, 2.5, 13.5, 28), (0, 3.4, 13.5, 30), (10.6, 2.5, 13.5, 28)], (21, 14)),
                             (29, 46, 80, [(-6.4, 2.3, 53, 66), (6.4, 2.3, 53, 66)], (13, 10))):
        for k, m, w in faces(I, l):
            bas = [(x, 1.5, z0 + 1.2, z0 + 5.2) for x in np.arange(-l / 2 + 7.2, l / 2 - 7, 4.6)] if z0 == 0 else []
            s.mur(-w / 2, w / 2, z0 - (3 if z0 == 0 else 0), z0 + 11.4 if bas else z0, M4=m, trous=bas, pas=8)
            for t in bas:
                arcade(s, t, 0, .7, m, .35, .1)
                s.mur(t[0] - 1.5, t[0] + 1.5, t[2], t[3] + 2.7, M4=m @ Tr(0, .7, 0), pas=9, teinte=(.85, .84, .82))
                lancette(s, .55, 4.2, m @ Tr(t[0], .62, t[2] + .9), .06)
            s.mur(-w / 2, w / 2, z0 + 11.4 if bas else z0, z1, M4=m, trous=B, pas=8)
            for t in B:
                verriere(s, m, t, 1.1, 3 if t[1] > 3 else 2, 3, .55, .16)
            for i in range(len(B) + 1):  # pilastres entre les baies
                xs = [-w / 2 + 5.4 if z0 == 0 else -w / 2 + 3.4] + [(a[0] + b[0]) / 2 for a, b in zip(B, B[1:])] + [w / 2 - 5.4 if z0 == 0 else w / 2 - 3.4]
                x = xs[i]
                s.boite(x - .8, x + .8, -1.1, 0, z0 + (12 if bas else 1), z1 - 9, 'pierre', m, 'agd')
                s.bandeau([(-1.1, z1 - 9), (-1.25, z1 - 9), (-1.25, z1 - 8.8), (0, z1 - 7)], x - .9, x + .9, 'taille', m, teinte=CLAIR, bouts=True)
                pinacle(s, m @ Tr(x, -.6, z1 - 8.6), .5, 6.5, 6)
            for z in ((z0 + 11.4, z1 - 3.2) if bas else (z0 + 4.6, z1 - 3.2)):
                cordon(s, m, w, z, .45)
            g = gb[0] / 2
            for a, b in ((-w / 2 + 3, -g - .3), (g + .3, w / 2 - 3)):
                if b - a > 1.5:
                    couronne(s, a, b, 0, z1, m)
            # pignon de façade, en avant, et son toit vers le centre
            mg = m @ Tr(0, -.75, 0)
            s.boite(-g, g, 0, .75, z1 - 1.4, z1, 'taille', mg, 'agdb')
            gable(s, mg, gb[0], gb[1], z1, (3, .8, gb[1] * .5))
            fond = l / 2 + .4
            zf = z1 + gb[1]
            pan_toit(s, mg, [(g, .4, z1), (g, fond, z1), (0, fond, zf), (0, .4, zf)])
            pan_toit(s, mg, [(-g, fond, z1), (-g, .4, z1), (0, .4, zf), (0, fond, zf)])
        # croupe d'ardoise derrière le parapet
        h = l / 2 - 1.2
        j = l * .34
        for k in range(4):
            pan_toit(s, Rz(k * math.pi / 2), [(-h, -h, z1), (h, -h, z1), (j, -j, z1 + 6.5), (-j, -j, z1 + 6.5)])
        s.face([(-h, -h, z1 + .02), (h, -h, z1 + .02), (h, h, z1 + .02), (-h, h, z1 + .02)], [(0, v_bande('taille', .5))] * 4, 0, (.6, .6, .6))
    # beffroi
    for k, m, c in octogone(s, Rz(0), 12.6, 79, 101, (0, 2.6, 85.5, 92.5), 2, 2):
        cordon(s, m, c, 83.2)
        couronne(s, -c / 2, c / 2, 0, 101, m, 1.9)
    for k in range(8):
        a = math.pi / 8 + k * math.pi / 4
        pinacle(s, Tr(13.4 * math.cos(a), 13.4 * math.sin(a), 90), .95, 21)
    m8 = Rz(math.pi / 8)
    s.tour(11.4, 11.4, 101, 104, n=8, M4=m8)
    s.anneau([(11.4, 103.4), (12.6, 104), (12.6, 104.4)], 8, 'taille', m8, CLAIR)
    pr = [(12.6, 104.4), (10.2, 108.5), (5.6, 126), (2.3, 147), (0, 166)]
    for (r0, z0), (r1, z1) in zip(pr, pr[1:]):
        s.tour(r0, r1, z0, z1, 'ardoise', 8, m8, z00=z0)
    epi(s, Tr(0, 0, 165), .8)
    for k in range(4):
        m = Rz(k * math.pi / 2) @ Tr(0, -8.6, 111)
        lancette(s, 1.0, 4.4, m, .1)
        s.boite(-1.1, 1.1, 0, 4, -.6, 3.8, 'taille', m @ Tr(0, .04, 0), 'agd')
        for c in (-1, 1):
            f = [(c * 1.6, -.4, 3.4), (c * 1.6, 5.0, 3.4), (0, 6.0, 6.2), (0, -.4, 6.2)]
            s.face(f if c > 0 else f[::-1], [(.1 + y / LARGE, v_bande('ardoise', (z - 3.4) / 2.9)) for _, y, z in (f if c > 0 else f[::-1])], 0, (1, 1, 1), m)


@piece('palais_haut')
def palais_haut(s):
    """nef de l'ouest, logis de l'est, entrée du sud, autour du donjon (origine : axe du donjon, terrasse haute)"""
    nef(s, Tr(-39, -16, 0), 17, 44, 24, 17, True)
    nef(s, Tr(40, -4, 0), 17, 38, 19, 15, True)
    nef(s, Tr(2, -35, 0), 14, 26, 17, 12)
    # portail d'entrée devant la nef du sud
    m = Tr(2, -48.6, 0)
    t = (0, 2.6, 0, 4.6)
    s.mur(-4.4, 4.4, -2, 9.6, M4=m, trous=[t], pas=9)
    s.boite(-4.4, 4.4, 0, 1.6, -2, 9.6, 'pierre', m, 'gdh')
    arcade(s, t, 0, 1.4, m, .7, .2)
    porte(s, m @ Tr(0, 1.35, 0), 2.6, 4.6)
    gable(s, m, 8.8, 5.6, 9.6, (1, .7, 2.6))


def porte(s, M4, w, zs):
    """vantaux de bois ferrés sous une ogive"""
    n = 6
    for i in range(n):
        x0, x1 = -w + 2 * w * i / n, -w + 2 * w * (i + 1) / n
        h = lambda x: zs + math.sqrt(max(0, 4 * w * w - (w + abs(x)) ** 2))
        s.face([(x0, 0, 0), (x1, 0, 0), (x1, 0, h(x1)), (x0, 0, h(x0))], [(0, v_bande('poutre', .05)), (0, v_bande('poutre', .95)), (h(x1) / LARGE, v_bande('poutre', .95)), (h(x0) / LARGE, v_bande('poutre', .05))], 0, (.85, .8, .78), M4)
    for z in (.6, zs * .55, zs):
        s.boite(-w, w, -.06, -.06, z, z + .22, 'fer', M4, 'a')


# posées à plus de 1,6 m du bord de la terrasse T2 (contreforts compris)
NEFS = [(-81, -41, 14, 40, 13, 11, 1.12), (62, -50, 15, 50, 17, 13, -1.12), (60, 36, 16, 66, 20, 14, 1.5), (-102, 15, 13, 34, 12, 10, -.1), (-18, 55, 13, 60, 12, 10, math.pi / 2)]
for i_, q_ in enumerate(NEFS):
    piece(f'aile_{i_}')(lambda s, q=q_: nef(s, Matrix(), q[2], q[3], q[4], q[5]))


@piece('tour_carree')
def tour_carree(s):
    """tour carrée de 12 m de côté : 44 m sous le parapet (z = 0 en haut du mur), échauguettes d'angle, toit en pavillon"""
    l, I = 12.0, Matrix()
    for k, m, w in faces(I, l):
        B = [(-2.5, 1.15, -13.5, -7.5), (2.5, 1.15, -13.5, -7.5)]
        s.mur(-w / 2, w / 2, -58, -16.5, M4=m, pas=12)
        s.mur(-w / 2, w / 2, -16.5, 0, M4=m, trous=B, pas=12)
        for t in B:
            verriere(s, m, t, .6, 1, 2, .35, .1)
        for z in (-32, -16.8, -4.4):
            cordon(s, m, w, z)
        for x in (-w / 2 + .9, w / 2 - .9):
            s.boite(x - .9, x + .9, -.8, 0, -58, -19, 'pierre', m, 'agd')
            s.bandeau([(-.8, -19), (-.95, -19), (-.95, -18.8), (0, -17.4)], x - 1, x + 1, 'taille', m, teinte=CLAIR, bouts=True)
        lancette(s, .7, 4, m @ Tr(0, -.06, -27), .1)
        couronne(s, -w / 2 + 1.4, w / 2 - 1.4, 0, 0, m)
        # échauguette
        q = m @ Tr(-w / 2, 0, 0)
        n = 10 if s.niv == 0 else 6
        s.tour(.3, 1.7, -4.6, -1.4, 'taille', n, q)
        s.tour(1.7, 1.7, -1.4, 5.0, n=n, M4=q)
        for a in (-45, -135, 45):
            lancette(s, .3, 1.9, q @ Rz(math.radians(a + 45)) @ Tr(0, -1.74, 1.9), .08)
        s.anneau([(1.7, 4.8), (2.2, 5.1), (2.2, 5.3)], n, 'taille', q, CLAIR)
        s.tour(2.2, 1.45, 5.3, 6.3, 'ardoise', n, q)
        s.tour(1.45, 0, 6.3, 12.6, 'ardoise', n, q)
        epi(s, q @ Tr(0, 0, 12.3), .22)
    s.face([(-6, -6, .01), (6, -6, .01), (6, 6, .01), (-6, 6, .01)], [(0, v_bande('taille', .5))] * 4, 0, (.6, .6, .6))
    for k in range(4):
        m = Rz(k * math.pi / 2)
        s.mur(-4.7, 4.7, 0, 3.4, M4=m @ Tr(0, -4.7, 0), pas=9)
        for x in (-2.6, 0, 2.6):
            lancette(s, .45, 2.3, m @ Tr(x, -4.76, .7), .1)
        s.bandeau([(-4.7, 3.0), (-5.5, 3.4), (-5.5, 3.6)], -5.5, 5.5, 'poutre', m)
        pan_toit(s, m, [(-5.5, -5.5, 3.6), (5.5, -5.5, 3.6), (3.4, -3.4, 8.2), (-3.4, -3.4, 8.2)])
        pan_toit(s, m, [(-3.4, -3.4, 8.2), (3.4, -3.4, 8.2), (1.5, -1.5, 16), (-1.5, -1.5, 16)])
        pan_toit(s, m, [(-1.5, -1.5, 16), (1.5, -1.5, 16), (0, 0, 25), (0, 0, 25)])
    epi(s, Tr(0, 0, 24.6), .4)


@piece('chatelet', -20.0)
def chatelet(s):
    """porte du palais entre ses deux tours ; z = 0 à la terrasse du palais, y = 0 au nu"""
    t = (0, 3.6, -24, -17.6)
    s.mur(-8, 8, -26, 6, M4=Matrix(), trous=[t], pas=9)
    arcade(s, t, 0, 3.4, Matrix(), .8, .25)
    porte(s, Tr(0, 3.3, -24), 3.6, 6.4)
    for x in (-5.4, 0, 5.4):
        lancette(s, .8 if x else 1.1, 5 if x else 6, Tr(x, -.08, -7), .1)
    cordon(s, Matrix(), 16, -9.4)
    couronne(s, -6, 6, 0, 6)
    s.boite(-8, 8, .6, 7, -2, 7.1, 'pierre', None, 'rhgd')
    banniere(s, Tr(-3.4, -.4, -9), 1.9, 6.5)
    banniere(s, Tr(3.4, -.4, -9), 1.9, 6.5)


@piece('porte_ville')
def porte_ville(s):
    """porte au bout du grand pont, entre deux tours ; z = 0 au sol de la ville, y = 0 au nu extérieur, passage ouvert"""
    t, p, w = (0, 3.5, 0, 4.4), 8.0, 9.0
    for m in (Matrix(), Tr(0, p, 0) @ Rz(math.pi)):
        s.mur(-w, w, 0, 14, M4=m, trous=[t], pas=9)
        arcade(s, t, 0, p / 2, m, .9, .3)
        cordon(s, m, 2 * w, 11.4)
        for x in (-5.6, 5.6):
            lancette(s, .7, 4.0, m @ Tr(x, -.08, 5.4), .1)
        couronne(s, -w, w, 0, 14, m)
        for x in (-5.6, 5.6):
            banniere(s, m @ Tr(x, -1.2, 9.8), 1.5, 4.0)
    s.mur(-w, w, -36, 0, M4=Matrix(), pas=9)
    sol(s, [(-w, -.4), (w, -.4), (w, p + .4), (-w, p + .4)], 14, None, (.88, .87, .88), 2.2, 40)
    sol(s, [(-t[1], -.6), (t[1], -.6), (t[1], p + .6), (-t[1], p + .6)], .25, None, (.8, .8, .82), 2.2, 40)
    s.boite(-t[1], t[1], p + .55, p + .6, 0, .25, 'taille', None, 'r', CLAIR)
    for x0, x1 in ((-w, -t[1] - .6), (t[1] + .6, w)):  # massifs intérieurs : ferment le bout des chemins de ronde
        s.boite(x0, x1, p, p + 3.2, -.5, 3.4, 'pierre', None, 'rgd')
        s.boite(x0 - .1, x1 + .1, p, p + 3.35, 3.4, 3.65, 'taille', None, 'rgdh', CLAIR)
    # herse relevée
    for i in range(9):
        x = -3.2 + .8 * i
        s.boite(x - .07, x + .07, 1.2, 1.34, 6.3, 10.6, 'fer', None, 'argd')
    for z in (7.0, 8.0, 9.0):
        s.boite(-3.3, 3.3, 1.18, 1.36, z, z + .14, 'fer', None, 'arhb')


def banniere(s, M4, l, h):
    """z = 0 en bas"""
    k = 6 if s.niv == 0 else 1
    y = lambda x: .07 * math.cos(x * 4)
    bas = lambda x: l * .28 * (1 - abs(x) / (l / 2))
    xs = [-l / 2 + l * i / k for i in range(k + 1)] if k > 1 else [-l / 2, 0, l / 2]
    for a, b in zip(xs, xs[1:]):
        s.face([(a, y(a), bas(a)), (b, y(b), bas(b)), (b, y(b), h), (a, y(a), h)], [UN('tissu')] * 4, 0, (1, 1, 1), M4)
        for t0, t1 in ((0, .16), (h - .25, h)):
            f = lambda x, t: (x, y(x) - .02, bas(x) + t if t0 == 0 else t)
            s.face([f(a, t0), f(b, t0), f(b, t1), f(a, t1)], [UN('or')] * 4, 0, (.9, .85, .8), M4)
    e = l * .3
    for tri in (((-1.1, 0), (1.1, 0), (1.1, .34)), ((-1.1, 0), (1.1, .34), (-1.1, .34)), ((-1.1, .34), (-.3, .34), (-1.25, 1.1)), ((-.55, .34), (.55, .34), (0, 1.4)), ((.3, .34), (1.1, .34), (1.25, 1.1))):
        s.face([(a * e, -.1, h * .5 + b * e) for a, b in tri], [UN('or')] * 3, 0, (1, .95, .9), M4)
    s.boite(-l / 2 - .2, l / 2 + .2, -.05, .05, h, h + .12, 'fer', M4, 'arhb')


piece('banniere')(lambda s: banniere(s, Matrix(), 3.4, 11.0))

# ---------------------------------------------------------------- pont : une arche et sa pile
VA, LP = 136 / 6, 8.4


@piece('arche', -70.0)
def arche(s):
    """z = 0 au tablier ; la pile est au bord gauche, une demi-pile de chaque côté"""
    ep, w = 4.6, (VA - 4.6) / 2
    zs = -5.2 - w * math.sqrt(3) * 1.0
    fond = -96.0
    t = (0, w, fond, zs)
    a = L.arc(t, 7 if s.niv == 0 else 3)
    for q in (0, 1):
        m = Rz(q * math.pi) @ Tr(0, -LP / 2, 0)
        s.mur(-VA / 2, VA / 2, fond, -.6, M4=m, trous=[t], pas=30)
        # claveaux
        k = (w + 1.0) / w
        l = 0
        for p, r in zip(a, a[1:]):
            P, Q = ((x * k, zs + (z - zs) * k) for x, z in (p, r))
            d = math.dist(P, Q)
            u0, u1, v0, v1 = l / LARGE, (l + d) / LARGE, v_bande('taille', 0), v_bande('taille', 1)
            l += d
            s.face([(P[0], -.14, P[1]), (p[0], -.14, p[1]), (r[0], -.14, r[1]), (Q[0], -.14, Q[1])], [(u0, v1), (u0, v0), (u1, v0), (u1, v1)], 0, CLAIR, m)
        cordon(s, m, VA - .4, -1.5, .4)
        couronne(s, -VA / 2, VA / 2, 0, 0, m, 1.9, 1.0)
        # éperon de la pile, à cheval sur le bord
        for x in (-VA / 2,):
            for z0, z1, d0 in ((fond, -52, 2.6), (-52, -26, 1.6), (-26, -8, .9)):
                s.boite(x - 2.0, x + 2.0, -d0, 0, z0, z1, 'pierre', m if q == 0 else Rz(math.pi) @ Tr(VA, -LP / 2, 0) , 'agd')
                s.bandeau([(-d0, z1), (-d0 - .2, z1), (-d0 - .2, z1 + .3), (0, z1 + 2.2)], x - 2.15, x + 2.15, 'taille', m if q == 0 else Rz(math.pi) @ Tr(VA, -LP / 2, 0), teinte=CLAIR, bouts=True)
    # intrados et flancs des piles
    P = [(-w, fond)] + a + [(w, fond)]
    l = 0
    for (x0, z0), (x1, z1) in zip(P, P[1:]):
        d = math.dist((x0, z0), (x1, z1))
        f = lambda u, v, x0=x0, z0=z0, x1=x1, z1=z1, l=l, d=d: (x0 + (x1 - x0) * (v - l) / d, u - LP / 2, z0 + (z1 - z0) * (v - l) / d)
        s.poly([(0, l), (LP, l), (LP, l + d), (0, l + d)], 'pierre', None, axes=f, teinte=(.88, .87, .85))
        l += d
    sol(s, [(-VA / 2, -LP / 2 - .5), (VA / 2, -LP / 2 - .5), (VA / 2, LP / 2 + .5), (-VA / 2, LP / 2 + .5)], 0, None, (.86, .85, .86), 2.2, 40)


# ---------------------------------------------------------------- maisons
L.VILLE = 0.0
MAISONS = [((7.4, 8.4), (2.7, 2.6), 1.5, True, -1.7, 'tuile', (.95, .92, .92)), ((9.6, 7.8), (2.75,), 1.3, False, 2.3, 'tuile', (1, 1, 1)),
           ((6.8, 9.6), (2.6, 2.5), 1.7, True, 1.6, 'tuile', (.8, .74, .74)), ((8.4, 7.6), (2.6, 2.5), 1.35, False, -2.0, 'ardoise', (1, 1, 1)),
           ((7.0, 10.0), (2.7,), 1.6, True, -1.6, 'tuile', (.88, .95, .9)), ((10.4, 8.2), (2.7, 2.5), 1.25, False, 2.4, 'tuile', (.9, .84, .82))]
for i_, q_ in enumerate(MAISONS):
    piece(f'maison_{i_}', -.6)(lambda s, q=q_: (L.maison(s, 0, 0, *q[0], q[1], q[2], q[3], q[4], tuile=q[6], mat=q[5], crepi=(1, .98, .95)),
                                              s.boite(-q[0][0] / 2, q[0][0] / 2, -q[0][1] / 2, q[0][1] / 2, -3, 0, 'pierre', None, 'argd')))


# ---------------------------------------------------------------- lierre, sols, falaise
def lierre(s, l, h, g):
    """nappe de feuilles contre un mur (y = 0, qui regarde -Y) ; de loin, une tache découpée"""
    r = np.random.default_rng(g)
    n = 620 if s.niv == 0 else 46
    for _ in range(n):
        t = r.beta(1.0, 1.7)
        x = (r.normal(0, .26) + .25 * math.sin(t * 5 + g)) * l * (1 - .65 * t)
        z = t * h
        c = (.30, .42, .16) if r.random() < .75 else (.44, .52, .20)
        c = [v * r.uniform(.45, 1.1) for v in c]
        e = r.uniform(.12, .25) * (1 if s.niv == 0 else 3.4)
        a, k = r.uniform(0, 6.28), r.uniform(.15, .75)
        y = -r.uniform(.05, .3)
        P = [(x + e * math.cos(a + b) * q, y - k * e * (.5 - .5 * math.sin(a + b)) - .02, z + e * math.sin(a + b) * q) for b, q in ((0, 1.2), (1.4, .8), (3.14, .9), (4.9, .8))]
        s.face(P, [UN('neutre')] * 4, 0, c)


piece('lierre_a')(lambda s: lierre(s, 4.2, 11, 1))
piece('lierre_b')(lambda s: lierre(s, 7.0, 6.5, 2))


@piece('sols')
def sols(s):
    f = lambda T, k: [(x * k, y * k) for x, y in T]
    sol(s, f(plan['T1'], .985), 0, None, (.66, .67, .72), 1.25, 28)
    sol(s, f(plan['T2'], .97), Z2 - Z1, None, (.76, .77, .81), 1.7, 28)
    sol(s, f([(x - OX, y) for x, y in plan['T3']], .97), Z3 - Z1, Tr(OX, 0, 0), (.82, .82, .85), 2.0, 28)


HERBE = (.264, .418, .109)


def falaise(s, g):
    """pan de roche de 26 m sur 74, colonnes fendues et corniches ; z = 0 en haut, regarde -Y"""
    r = np.random.default_rng(g)
    nx, nz = (27, 44) if s.niv == 0 else (11, 15)
    c = np.sort(r.uniform(-14, 14, 7))
    pr = r.uniform(-1, 1, 8) * 1.5
    fond = r.uniform(.4, 1.0, 8)
    hc = r.uniform(-34, -4, 8)
    def pt(i, j):
        u, v = i / (nx - 1) * 2 - 1, j / (nz - 1)
        x, z = u * 13.5, -74 * v
        w = x + 1.6 * noise.noise((z * .05, g, 0)) + .8 * noise.noise((z * .17, g, 4))
        k = int(np.searchsorted(c, w))
        d = min([abs(w - q) for q in c])
        y = pr[k] + (1.7 * fond[k] if z < hc[k] else 0)  # ressaut : la colonne avance sous sa corniche
        y -= 2.0 * math.exp(-(d / .95) ** 2)  # fente
        y += 2.2 * noise.fractal(Vector((x * .09, z * .045, g)), 1, 2.1, 5) + .5 * noise.noise((x * .5, z * .3, g))
        y += (v ** 1.3) * 13 + 5 * max(0, v - .8) / .2
        y -= 9.0 * max(0, abs(u) - .62) ** 1.5 / .38 ** 1.5  # rentre sur les bords
        y -= 5.0 * max(0, 1 - v * 14)  # arrondi du sommet
        if j == 0:  # replat herbeux, du bord de la paroi au pied du mur
            return (x, 11.0, 1.0 + .4 * noise.noise((x * .2, g, 1)))
        return (x + .5 * noise.noise((x * .3, z * .3, g + 9)), -y, z)
    P = [[pt(i, j) for i in range(nx)] for j in range(nz)]
    for j in range(nz - 1):
        for i in range(nx - 1):
            a, b, c_, d = P[j + 1][i], P[j + 1][i + 1], P[j][i + 1], P[j][i]
            for q in ((a, b, c_), (a, c_, d)):
                m = (Vector(q[1]) - Vector(q[0])).cross(Vector(q[2]) - Vector(q[0])).normalized()
                s.face(q, [(0, 0)] * 3, 2, HERBE if m.z > .5 else (.82, .77, .74))  # herbe sur les replats


for i_, n_ in enumerate(('falaise_a', 'falaise_b', 'falaise_c')):
    piece(n_)(lambda s, g=i_ + 3: falaise(s, g))


# ---------------------------------------------------------------- places
PORTE = (184, 10.7)  # nu extérieur de la porte de la ville, sur l'axe du grand pont
# grands escaliers : contour, segment (départ), abscisse du pied le long du segment, altitude du pied
ESCALIERS = [('T2', (-96, -56), 13.6, Z1), ('T3', (-62, -44), 7.2, Z2)]


def repere_escalier(nom, a, d0):
    T = [tuple(p) for p in plan[nom]]
    i = T.index(a)
    b = T[(i + 1) % len(T)]
    l = math.dist(a, b)
    ux, uy = (b[0] - a[0]) / l, (b[1] - a[1]) / l
    return (a[0] + ux * d0, a[1] + uy * d0), (ux, uy), l


def ceinture(T, zt, genre_b, sauf=(), passage=None):
    """travées le long d'un contour direct ; sauf : points dont la travée est ôtée ; passage : (départ du segment, abscisse de l'ouverture)"""
    q = 0
    for (ax, ay), (bx, by) in zip(T, T[1:] + T[:1]):
        l = math.hypot(bx - ax, by - ay)
        n = max(1, round(l / LT))
        a = math.atan2(by - ay, bx - ax)
        for i in range(n):
            t = (i + .5) / n
            q += 1
            x, y = ax + (bx - ax) * t, ay + (by - ay) * t
            if any(math.hypot(x - px, y - py) < 5 for px, py in sauf):
                continue
            if passage and (ax, ay) == passage[0]:  # l'escalier longe tout ce côté : une travée centrée sur l'ouverture, les autres serrées de part et d'autre
                if i == 0:
                    c, k = passage[1], (l - passage[1]) * 2 / LT
                    ux, uy = (bx - ax) / l, (by - ay) / l
                    poser('travee_passage', ax + ux * c, ay + uy * c, zt, a, (k, 1, 1))
                    g = c - k * LT / 2
                    m = round(g / LT)
                    for j in range(m):
                        d = g * (j + .5) / m
                        poser('travee', ax + ux * d, ay + uy * d, zt, a, (g / m / LT, 1, 1))
                continue
            poser('travee_b' if q % genre_b == 0 else 'travee', x, y, zt, a, (l / n / LT, 1, 1))
            if q % 2 == 1:
                k = float(rng.uniform(-.35, .35)) * LT
                poser('lierre_a' if q % 4 == 1 else 'lierre_b', x + math.cos(a) * k + math.sin(a) * .15, y + math.sin(a) * k - math.cos(a) * .15, zt - 25 + float(rng.uniform(0, 3)), a, (float(rng.uniform(1.1, 1.7)), 1, float(rng.uniform(.9, 1.7))))


def places():
    ouvre = {}
    for nom, a, d0, zb in ESCALIERS:
        (x, y), (ux, uy), l = repere_escalier(nom, a, d0)
        poser('escalier', x, y, zb, math.atan2(uy, ux), t=1)
        ouvre[nom] = (a, d0 + ESC_X + ESC_P / 2)
    ceinture(plan['T1'], Z1, 4, sauf=[(179, 12)])
    ceinture(plan['T2'], Z2, 3, passage=ouvre['T2'])
    ceinture(plan['T3'], Z3, 5, passage=ouvre['T3'])
    poser('porte_ville', *PORTE, Z1, math.pi / 2, t=1)
    for d in (-9, 9):
        tour(PORTE[0] - 1, PORTE[1] + d, 110, 166, 4.6, 18)
    (ex, ey), (eux, euy), _ = repere_escalier(*ESCALIERS[0][:3])
    maisons = []
    k = 0
    for nom, a, kw, txt in plan['appels']:
        if nom == 'tour':
            x, y, z0, z1, r, hc = a[:6]
            if (x, y) in ((180, 18), (182, 26), (182, 2)):  # remplacées par la porte de la ville
                continue
            if (x, y) == (-14, -40):  # laisse déboucher l'escalier du donjon
                x, y = -9, -41.5
            tour(x, y, z0, z1, r, hc)
        elif nom == 'tour_carree':
            x, y, z0, z1, l, hc = a[:6]
            e = l / 12
            poser('tour_carree', x, y, z1, a[6] if len(a) > 6 else 0, (e, e, 1 if l < 15 else 1.35))
        elif txt[-1] == 'crepi':
            x, y, w, d, z0, zm, h, an = a
            u, v = (x - ex) * eux + (y - ey) * euy, -(x - ex) * euy + (y - ey) * eux
            if -8 < u < ESC_X + ESC_P + 6 and -ESC_L - 7.5 < v < 0 or x > 150 and abs(y - PORTE[1]) < 11:  # escalier et rue de la porte dégagés
                continue
            maisons.append((x, y))
            poser(f'maison_{k % 6}', x, y, Z1, an + (math.pi if k % 3 == 0 else 0), (.96, .96, float(rng.uniform(.94, 1.08))))
            k += 1
    poser('donjon', OX, 8, Z3, 0, t=1)
    poser('palais_haut', OX, 8, Z3, 0, t=1)
    # tourelles aux angles du donjon
    for l, z0, z1, r, hf in ((42, Z3, Z3 + 46 + 8, 4.6, 24), (29, Z3 + 46, Z3 + 80 + 6, 3.2, 18)):
        for sx in (-1, 1):
            for sy in (-1, 1):
                tour(OX + sx * l / 2, 8 + sy * l / 2, z0, z1, r, hf)
    for i, (x, y, w, d, h, t, an) in enumerate(NEFS):
        poser(f'aile_{i}', x, y, Z2, an, t=1)
    poser('chatelet', 1.8, -77.5, Z2, 0, t=1)
    poser('sols', 0, 0, Z1, 0, t=1)
    for x, y in ((OX - 22, -44 - .5), (OX + 26, -44 - .5)):
        poser('banniere', x, y, Z2 + 6, 0, t=1)
    for ax, ay, bx, by, z, n in ((*PORTE, 312, 12, Z1 + .25, 6), (148, -128, 240, -204, 113, 5)):
        l, a = math.hypot(bx - ax, by - ay), math.atan2(by - ay, bx - ax)
        for i in range(n):
            t = (i + .5) / n
            poser('arche', ax + (bx - ax) * t, ay + (by - ay) * t, z, a, (l / n / VA, 1, 1))
    # lanternes : au pied du palais, le long de l'escalier et sur le grand pont
    T = plan['T2']
    for (ax, ay), (bx, by) in zip(T, T[1:] + T[:1]):
        l, a = math.hypot(bx - ax, by - ay), math.atan2(by - ay, bx - ax)
        ec = 10.5 if (ax, ay) == ESCALIERS[0][1] else 6
        for i in range(max(1, round(l / 24))):
            t = (i + .5) / max(1, round(l / 24))
            x, y = ax + (bx - ax) * t + math.sin(a) * ec, ay + (by - ay) * t - math.cos(a) * ec
            if min(math.dist((x, y), q) for q in maisons) > 6.2 and math.hypot(x - 1.8, y + 84) > 6:
                poser('lanterne', x, y, Z1, a, t=1)
    for i in range(6):
        for c in (-1, 1):
            t = (i + .5) / 6
            poser('lanterne', PORTE[0] + (312 - PORTE[0]) * t, PORTE[1] + (12 - PORTE[1]) * t + c * 3.35, Z1 + .25, 0, t=1)
    # falaise au pied des remparts et sur les rochers d'en face
    for T, zt, ec in ((plan['T1'], Z1 - 20, 8.0), (plan['BUTTE'], 143, 5.0), (plan['BUTTE2'], 109, 4.0)):
        q = 0
        for (ax, ay), (bx, by) in zip(T, T[1:] + T[:1]):
            l, a = math.hypot(bx - ax, by - ay), math.atan2(by - ay, bx - ax)
            n = max(1, round(l / 19))
            for i in range(n):
                t = (i + .5) / n
                q += 1
                x, y = ax + (bx - ax) * t + math.sin(a) * ec, ay + (by - ay) * t - math.cos(a) * ec
                k = float(rng.uniform(.9, 1.15))
                poser('falaise_' + 'abc'[int(rng.integers(3))], x, y, zt + float(rng.uniform(-3, 1.5)), a + float(rng.uniform(-.14, .14)), (k * l / n / 19, k, float(rng.uniform(.92, 1.15))))


def main():
    os.makedirs(SORTIE, exist_ok=True)
    seul = [v for v in os.environ.get('PIECES', '').split(',') if v]
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    mats = [bpy.data.materials.new(m) for m in MATS]
    g = L.J.Glb(MATS)
    tri = {}
    for nom, (f, pied) in PIECES.items():
        if seul and nom not in seul:
            continue
        for niv in (0, 1):
            s = Forme(niv)
            s.pied = pied
            L.rng = np.random.default_rng(5)
            f(s)
            tri[nom, niv] = g.objet(f'{nom}_{niv}', [s.objet(f'{nom}_{niv}', mats)])
    g.ecrire(os.path.join(SORTIE, 'cite.glb'), MATS)
    places()
    json.dump(POSES, open(os.path.join(SORTIE, 'cite.json'), 'w'), separators=(',', ':'))
    tot = [0, 0]
    for nom in PIECES:
        if (nom, 0) not in tri:
            continue
        n = len(POSES.get(nom, []))
        a, b = tri[nom, 0], tri[nom, 1]
        tot[0] += n * a
        tot[1] += n * b
        print(f'VILLE {nom:14} {a:6} {b:6} × {n}')
    print('VILLE posés, tout près', tot[0], 'tout loin', tot[1], 'fichier', os.path.getsize(os.path.join(SORTIE, 'cite.glb')) // 1024, 'Ko')
    # relief du banc (en jeu, le terrain viendra de terrain.json)
    r = np.load(os.path.join(PLAN, 'relief.npz'))
    H, Co = r['H'][::2, ::2], r['C'][::2, ::2]
    with open(os.path.join(SORTIE, 'relief.bin'), 'wb') as o:
        o.write(np.array([H.shape[1], H.shape[0], r['xs'][0], r['ys'][0], (r['xs'][1] - r['xs'][0]) * 2], '<f4').tobytes() + H.astype('<f4').tobytes() + (np.clip(Co, 0, 1) ** (1 / 2.2) * 255).astype('u1').tobytes())


main()
