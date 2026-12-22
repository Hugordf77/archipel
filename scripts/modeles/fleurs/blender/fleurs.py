"""Fleurs des prés (21/12/2026, demande : « les plus belles fleurs existantes sur Terre, sur mesure, sur Blender, partout,
très vivant, très Vinland paradise »). Cinq espèces des prés du Nord, construites pièce par pièce : coquelicot, bleuet,
marguerite, lupin, bouton d'or. Les matières (matieres.py) sont procédurales, dans le repère de chaque pièce.

Le même code fait les deux versions :
  - fine (rendus) : pétales en grilles serrées, froissés, translucides ;
  - jeu : quelques triangles par pétale, le contour venant de la texture (découpe). Toutes les textures sont cuites dans
    une seule image de 2048 px (cases de 256 px) ; chaque plante y a aussi son portrait de profil (case de 256 × 512),
    posé en jeu sur deux plans croisés (version « loin »).

Repère : plante debout sur l'origine, Z en haut (glTF : Y en haut), en mètres.
Usage (voir fleurs.sh) : Blender --background --factory-startup --python fleurs.py -- <dossier> [rendus] [vue=especes|gros|pre] [jeu <sortie .glb>]
"""
import math
import os
import random
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import matieres  # noqa: E402

ARG = sys.argv[sys.argv.index("--") + 1:]
TRAVAIL = os.path.abspath(ARG[0])
os.makedirs(TRAVAIL, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
ESPECES = ["coquelicot", "bleuet", "marguerite", "lupin", "bouton_or"]
Z = Vector((0, 0, 1))


# --------------------------------------------------------------------------- construction
class Plante:
    """Sommets, et faces (indices, coordonnées locales, case de l'image commune)."""

    def __init__(self, fin):
        self.fin = fin
        self.V = []
        self.F = []

    def grille(self, case, fn, nu, nv):
        b = len(self.V)
        for j in range(nv + 1):
            for i in range(nu + 1):
                self.V.append(fn(i / nu, j / nv))
        for j in range(nv):
            for i in range(nu):
                a = b + j * (nu + 1) + i
                self.F.append(([a, a + 1, a + nu + 2, a + nu + 1], [(i / nu, j / nv), ((i + 1) / nu, j / nv), ((i + 1) / nu, (j + 1) / nv), (i / nu, (j + 1) / nv)], case))

    def n(self, fin, jeu):
        return fin if self.fin else jeu


def oriente(pos, axe, tour=0.0):
    """Matrice : origine en pos, Z le long de axe, tournée de tour autour de lui."""
    q = Z.rotation_difference(Vector(axe).normalized())
    return Matrix.Translation(pos) @ q.to_matrix().to_4x4() @ Matrix.Rotation(tour, 4, "Z")


def courbe(pts, t):
    """Point d'une ligne brisée lissée (Catmull-Rom), t de 0 à 1."""
    n = len(pts) - 1
    f = min(max(t, 0.0) * n, n - 1e-6)
    i = int(f)
    u = f - i
    p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, n)]
    return 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u ** 3)


def tube(P, case, pts, r0, r1, cotes, nl, effile=1.0):
    """Tige le long de pts (Vectors), rayon de r0 à r1 ; repère transporté pour ne pas vriller."""
    pts = [Vector(p) for p in pts]
    C = [courbe(pts, j / nl) for j in range(nl + 1)]
    T = [(C[min(j + 1, nl)] - C[max(j - 1, 0)]).normalized() for j in range(nl + 1)]
    n = T[0].orthogonal().normalized()
    R = []
    for j in range(nl + 1):
        if j:
            n = (n - T[j] * n.dot(T[j])).normalized()
        R.append((n.copy(), T[j].cross(n)))

    def fn(u, v):
        j = round(v * nl)
        a = u * 2 * math.pi
        r = r0 + (r1 - r0) * v ** effile
        nn, bb = R[j]
        return C[j] + (nn * math.cos(a) + bb * math.sin(a)) * r

    P.grille(case, fn, cotes, nl)
    return C, T


def petale(P, case, M, phi, L, W, th0, arc, creux, froisse=0.0, nu=2, nv=2, graine=0.0, r0=0.0, z0=0.0):
    """Pétale dans le repère de la fleur M (axe Z) : part à r0 du centre dans la direction phi, s'élève de th0 (rad)
    au-dessus de l'horizontale et se courbe de arc sur sa longueur ; creux : bords relevés ; froisse : plis (fin)."""
    rd = Vector((math.cos(phi), math.sin(phi), 0))
    td = Vector((-math.sin(phi), math.cos(phi), 0))
    N = 24
    pas = [Vector((r0, z0))]
    for k in range(N):
        th = th0 + arc * (k + 0.5) / N
        pas.append(pas[-1] + Vector((math.cos(th), math.sin(th))) * (L / N))

    def fn(u, v):
        x = u * 2 - 1
        f = v * N
        i = min(int(f), N - 1)
        q = pas[i].lerp(pas[i + 1], f - i)
        th = th0 + arc * v
        n2 = Vector((-math.sin(th), math.cos(th)))
        p = rd * q.x + Z * q.y + td * (x * W * 0.5)
        h = creux * x * x * W * 0.5 * (0.3 + 0.7 * v)
        if froisse:
            h += noise.noise(Vector((x * 2.6, v * 4.0, graine))) * froisse * W * (0.25 + v)
            h += noise.noise(Vector((x * 9.0, v * 3.0, graine + 7))) * froisse * W * 0.25 * v
        p += (rd * n2.x + Z * n2.y) * h
        return M @ p

    P.grille(case, fn, nu, nv)


def feuille(P, case, M, phi, L, W, th0, arc, pli=0.25, nu=2, nv=4):
    """Feuille posée en M, partant vers phi : nervure pliée en V (pli), arquée."""
    petale(P, case, M, phi, L, W, th0, arc, -pli, nu=nu, nv=nv)


def boule(P, case, M, rx, ry, rz, nu, nv, ouverte=False):
    """Ellipsoïde (ou coupe ouverte en haut) ; local : x autour, y du bas vers le haut."""
    top = 0.62 if ouverte else 1.0

    def fn(u, v):
        a = u * 2 * math.pi
        b = -math.pi / 2 + v * math.pi * top
        return M @ Vector((math.cos(b) * math.cos(a) * rx, math.cos(b) * math.sin(a) * ry, (math.sin(b) + 1) * rz))

    P.grille(case, fn, nu, nv)


def disque(P, case, M, r, bombe, na, nr):
    """Disque bombé vu d'en haut ; local : carré qui l'entoure (centre en 0,5 ; 0,5)."""
    b = len(P.V)
    P.V.append(M @ Vector((0, 0, bombe)))
    for j in range(1, nr + 1):
        for i in range(na):
            a = i / na * 2 * math.pi
            rr = r * j / nr
            P.V.append(M @ Vector((math.cos(a) * rr, math.sin(a) * rr, bombe * (1 - (j / nr) ** 2))))

    def uv(j, i):
        a = i / na * 2 * math.pi
        return (0.5 + 0.5 * math.cos(a) * j / nr, 0.5 + 0.5 * math.sin(a) * j / nr)

    def idx(j, i):
        return b if j == 0 else b + 1 + (j - 1) * na + i % na

    for i in range(na):
        P.F.append(([idx(0, 0), idx(1, i), idx(1, i + 1)], [(0.5, 0.5), uv(1, i), uv(1, i + 1)], case))
    for j in range(1, nr):
        for i in range(na):
            P.F.append(([idx(j, i), idx(j + 1, i), idx(j + 1, i + 1), idx(j, i + 1)], [uv(j, i), uv(j + 1, i), uv(j + 1, i + 1), uv(j, i + 1)], case))


def couronne(P, case, M, r0, r1, h, n, z0=0.0):
    """Anneau ouvert (étamines) : x autour, y vers le haut."""
    P.grille(case, lambda u, v: M @ Vector((math.cos(u * 2 * math.pi) * (r0 + (r1 - r0) * v), math.sin(u * 2 * math.pi) * (r0 + (r1 - r0) * v), z0 + h * v)), n, 1)


def tete(C, T, incl, g):
    """Bout de tige : position et axe de la fleur, penché de incl."""
    axe = (T[-1] + Vector((g.uniform(-1, 1), g.uniform(-1, 1), 0)) * incl).normalized()
    return C[-1], axe


def tige_courbe(g, h, ecart=0.04, base=(0, 0)):
    x0, y0 = base
    a = g.uniform(0, 2 * math.pi)
    d = Vector((math.cos(a), math.sin(a), 0)) * ecart
    return [Vector((x0, y0, 0)), Vector((x0, y0, h * 0.3)) + d * 0.3, Vector((x0, y0, h * 0.65)) + d * 0.8, Vector((x0, y0, h)) + d]


# --------------------------------------------------------------------------- espèces
# Taille des têtes (pétales, cœur, étamines) par rapport à la plante réelle : agrandies pour se lire dans le pré
# du jeu (demande du 21/12 : « les pétales plus gros et visibles »), les tiges et les feuilles gardent leur taille.
GROS = {"coquelicot": 1.4, "bleuet": 1.75, "marguerite": 1.6, "lupin": 1.3, "bouton_or": 1.85}


def coquelicot(fin, graine=1):
    """Quatre pétales de soie froissée en coupe, capsule à étoile, couronne d'étamines noires ; un bouton penché."""
    g = random.Random(graine)
    P = Plante(fin)
    h = g.uniform(0.46, 0.58)
    C, T = tube(P, "tige", tige_courbe(g, h, 0.05), 0.0023, 0.0016, P.n(10, 5), P.n(40, 6))
    pos, axe = tete(C, T, 0.25, g)
    M = oriente(pos, axe, g.uniform(0, 6.3)) @ Matrix.Scale(GROS["coquelicot"], 4)
    boule(P, "coquelicot_bouton", M @ Matrix.Translation((0, 0, -0.004)), 0.0042, 0.0042, 0.003, P.n(12, 5), P.n(6, 2))
    tube(P, "coquelicot_bouton", [M @ Vector((0, 0, 0)), M @ Vector((0, 0, 0.006)), M @ Vector((0, 0, 0.012))], 0.0044, 0.0048, P.n(16, 6), P.n(4, 1))
    disque(P, "coquelicot_capsule", M @ Matrix.Translation((0, 0, 0.012)), 0.0056, 0.0014, P.n(24, 6), P.n(4, 1))
    for k in range(P.n(3, 2)):
        couronne(P, "coquelicot_etamines", M @ Matrix.Rotation(k * 0.7, 4, "Z"), 0.0046 + k * 0.0006, 0.010 + k * 0.0012, 0.0095, P.n(24, 6), 0.002)
    # deux grands pétales dehors, deux plus petits dedans : une coupe ouverte, bords retombants
    for k, (L, W, th, a) in enumerate([(0.038, 0.058, 0.95, -0.75), (0.033, 0.052, 1.2, -0.7), (0.038, 0.058, 0.95, -0.75), (0.033, 0.052, 1.2, -0.7)]):
        petale(P, "coquelicot_petale", M, k * math.pi / 2 + g.uniform(-0.15, 0.15), L * g.uniform(0.9, 1.08), W, th + g.uniform(-0.15, 0.1), a, 0.45,
               froisse=0.09, nu=P.n(18, 3), nv=P.n(22, 3), graine=graine * 10 + k, r0=0.003, z0=0.002 + 0.002 * (k % 2))
    # bouton penché au bout d'une tige recourbée
    b = Vector((g.uniform(-1, 1), g.uniform(-1, 1), 0)).normalized()
    o = Vector((0, 0, h * 0.35))
    C2, T2 = tube(P, "tige", [o, o + b * 0.02 + Z * 0.12, o + b * 0.06 + Z * 0.2, o + b * 0.085 + Z * 0.18], 0.0014, 0.0011, P.n(8, 4), P.n(24, 4))
    boule(P, "coquelicot_bouton", oriente(C2[-1] - T2[-1] * 0.002, T2[-1]), 0.0058, 0.0058, 0.0085, P.n(14, 5), P.n(10, 3))
    for k in range(3):
        feuille(P, "feuille_coquelicot", Matrix.Translation((0, 0, 0.01 + k * 0.03)), k * 2.2 + g.uniform(0, 1), g.uniform(0.11, 0.15), 0.05, 0.75, -1.2, nu=P.n(6, 2), nv=P.n(16, 3))
    return P


def bleuet(fin, graine=1):
    """Deux capitules (fleurons bleus en entonnoir autour d'un cœur violet, coupe d'écailles frangées), un bouton, feuilles étroites."""
    g = random.Random(graine)
    P = Plante(fin)
    h = g.uniform(0.42, 0.52)
    C, T = tube(P, "tige_glauque", tige_courbe(g, h, 0.03), 0.0018, 0.0013, P.n(8, 4), P.n(36, 6))
    m0 = C[len(C) // 2]
    C2, T2 = tube(P, "tige_glauque", [m0, m0 + Vector((0.03, 0.01, 0.07)), m0 + Vector((0.05, 0.02, 0.15))], 0.0012, 0.001, P.n(6, 3), P.n(18, 3))
    for (cc, tt, taille) in ((C, T, 1.0), (C2, T2, 0.85)):
        pos, axe = tete(cc, tt, 0.2, g)
        M = oriente(pos, axe, g.uniform(0, 6.3)) @ Matrix.Scale(taille * GROS["bleuet"], 4)
        boule(P, "involucre", M, 0.0046, 0.0046, 0.0062, P.n(16, 6), P.n(10, 3), ouverte=True)
        disque(P, "bleuet_coeur", M @ Matrix.Translation((0, 0, 0.0108)), 0.0042, 0.0022, P.n(16, 6), P.n(3, 1))
        n = P.n(9, 7)
        for k in range(n):
            petale(P, "bleuet_fleuron", M, k * 2 * math.pi / n + g.uniform(-0.12, 0.12), 0.015, 0.012, 0.22 + g.uniform(-0.1, 0.2), 0.25, 0.7,
                   froisse=0.04, nu=P.n(6, 1), nv=P.n(8, 2), graine=graine * 3 + k, r0=0.0035, z0=0.0105)
        for k in range(P.n(7, 0)):
            petale(P, "bleuet_fleuron", M, k * 0.9, 0.006, 0.005, 1.25, 0.0, 0.5, r0=0.0015, z0=0.011)
    pos = C[int(len(C) * 0.7)]
    boule(P, "involucre", oriente(pos + Vector((0.012, -0.01, 0.03)), Vector((0.3, -0.2, 1))), 0.0032, 0.0032, 0.0048, P.n(12, 5), P.n(8, 3))
    tube(P, "tige_glauque", [pos, pos + Vector((0.006, -0.005, 0.016)), pos + Vector((0.012, -0.01, 0.03))], 0.0009, 0.0008, P.n(5, 3), P.n(8, 2))
    for k in range(5):
        z = 0.02 + k * h * 0.15
        feuille(P, "feuille_lance", Matrix.Translation(courbe([Vector(p) for p in C], z / h)), k * 2.4, g.uniform(0.06, 0.09), 0.011, 0.7, -0.6, pli=0.4, nu=P.n(4, 1), nv=P.n(10, 2))
    return P


def marguerite(fin, graine=1):
    """Disque jaune bombé, vingt-deux rayons blancs à bout cranté, feuilles dentées en spatule."""
    g = random.Random(graine)
    P = Plante(fin)
    h = g.uniform(0.45, 0.56)
    C, T = tube(P, "tige", tige_courbe(g, h, 0.035), 0.0019, 0.0015, P.n(8, 4), P.n(36, 6))
    pos, axe = tete(C, T, 0.35, g)
    M = oriente(pos, axe, g.uniform(0, 6.3)) @ Matrix.Scale(GROS["marguerite"], 4)
    boule(P, "involucre", M @ Matrix.Translation((0, 0, -0.003)), 0.0078, 0.0078, 0.0022, P.n(18, 8), P.n(6, 2))
    disque(P, "marguerite_disque", M @ Matrix.Translation((0, 0, 0.0014)), 0.0086, 0.0042, P.n(32, 10), P.n(6, 2))
    n = P.n(22, 18)
    for k in range(n):
        petale(P, "marguerite_rayon", M, k * 2 * math.pi / n + g.uniform(-0.06, 0.06), 0.023 * g.uniform(0.88, 1.08), 0.0062, g.uniform(-0.05, 0.12),
               g.uniform(-0.45, -0.15), 0.35, froisse=0.03, nu=P.n(5, 1), nv=P.n(12, 2), graine=graine * 5 + k, r0=0.0072, z0=0.0012)
    for k in range(4):
        z = 0.015 + k * h * 0.14
        feuille(P, "feuille_marguerite", Matrix.Translation(courbe([Vector(p) for p in C], z / h)), k * 2.3, 0.06 - k * 0.008, 0.02, 0.55, -0.7, nu=P.n(4, 1), nv=P.n(10, 2))
    return P


def lupin(fin, graine=1):
    """Épi dressé de fleurs en papillon (étendard taché, ailes en coupe) par verticilles, boutons serrés au bout, feuilles palmées."""
    g = random.Random(graine)
    P = Plante(fin)
    h = g.uniform(0.72, 0.86)
    C, T = tube(P, "tige", tige_courbe(g, h, 0.03), 0.0045, 0.0026, P.n(10, 6), P.n(40, 8))
    pts = [Vector(p) for p in C]
    # épi : verticilles serrés, les fleurs du bas ouvertes et larges, celles du haut plus petites puis en boutons
    base, haut = 0.48, 0.985
    nw = P.n(30, 16)
    for k in range(nw):
        f0 = k / nw
        t = base + (haut - base) * f0
        s = 1.0 - 0.45 * f0
        q = courbe(pts, t)
        tg = (courbe(pts, min(t + 0.01, 1)) - q).normalized()
        n = 7 if f0 < 0.5 else 6 if f0 < 0.8 else 5
        for f in range(n):
            phi = f * 2 * math.pi / n + k * 0.45 + g.uniform(-0.15, 0.15)
            M = oriente(q, tg, phi) @ Matrix.Scale(s * g.uniform(0.95, 1.25) * GROS["lupin"], 4)
            if f0 > 0.82:  # boutons : petites gouttes serrées
                boule(P, "lupin_bouton", oriente(M @ Vector((0.006, 0, 0)), (M.to_3x3() @ Vector((0.6, 0, 0.8))).normalized()), 0.0028, 0.0028, 0.004, P.n(8, 4), P.n(5, 2))
                continue
            pedi = 0.011
            if P.fin:
                tube(P, "tige", [M @ Vector((0, 0, 0)), M @ Vector((pedi * 0.6, 0, -0.001)), M @ Vector((pedi, 0, 0.0))], 0.0006, 0.0005, 5, 3)
            # fleur relevée vers le haut de l'épi : l'étendard se dresse, la carène pointe vers le dehors
            leve = g.uniform(0.15, 0.4)
            petale(P, "lupin_etendard", M, 0.0, 0.015, 0.015, 1.35 + leve * 0.3, 0.35, -0.45, froisse=0.04, nu=P.n(6, 1), nv=P.n(6, 1), graine=k * 9 + f, r0=pedi + 0.003, z0=0.002)
            petale(P, "lupin_aile", M, 0.0, 0.016, 0.012, leve, 0.35, 0.95, nu=P.n(6, 1), nv=P.n(6, 1), r0=pedi - 0.002, z0=0.0)
    for k in range(3):
        a = k * 2.1 + g.uniform(0, 0.5)
        p0 = courbe(pts, 0.06 + k * 0.12)
        bout = p0 + Vector((math.cos(a), math.sin(a), 0)) * 0.07 + Z * 0.05
        Cp, Tp = tube(P, "tige", [p0, p0 + (bout - p0) * 0.5 + Z * 0.02, bout], 0.0013, 0.001, P.n(6, 3), P.n(10, 2))
        Mf = oriente(bout, Z + Tp[-1] * 0.3, g.uniform(0, 6.3))
        for f in range(9):
            feuille(P, "foliole_lupin", Mf, f * 2 * math.pi / 9, 0.055 * g.uniform(0.85, 1.05), 0.012, 0.18, -0.5, pli=0.3, nu=P.n(4, 1), nv=P.n(8, 1))
    return P


def bouton_or(fin, graine=1):
    """Trois coupes jaunes laquées sur une tige ramifiée, étamines dorées, feuilles lobées au pied."""
    g = random.Random(graine)
    P = Plante(fin)
    h = g.uniform(0.36, 0.44)
    C, T = tube(P, "tige", tige_courbe(g, h, 0.03), 0.0014, 0.0011, P.n(8, 4), P.n(30, 5))
    tiges = [(C, T, 1.0)]
    for k, frac in enumerate((0.55, 0.7)):
        p0 = courbe([Vector(p) for p in C], frac)
        a = g.uniform(0, 6.3)
        d = Vector((math.cos(a), math.sin(a), 0))
        tiges.append((*tube(P, "tige", [p0, p0 + d * 0.025 + Z * 0.05, p0 + d * 0.045 + Z * (0.12 - k * 0.04)], 0.001, 0.0009, P.n(6, 3), P.n(14, 3)), 0.85))
    for cc, tt, taille in tiges:
        pos, axe = tete(cc, tt, 0.3, g)
        M = oriente(pos, axe, g.uniform(0, 6.3)) @ Matrix.Scale(taille * GROS["bouton_or"], 4)
        boule(P, "tige", M @ Matrix.Translation((0, 0, -0.002)), 0.0026, 0.0026, 0.002, P.n(10, 5), P.n(4, 2))
        disque(P, "bouton_or_coeur", M @ Matrix.Translation((0, 0, 0.0016)), 0.0032, 0.0022, P.n(16, 6), P.n(3, 1))
        couronne(P, "bouton_or_etamines", M, 0.0026, 0.0048, 0.0034, P.n(18, 6), 0.0012)
        for k in range(5):
            petale(P, "bouton_or_petale", M, k * 2 * math.pi / 5 + g.uniform(-0.1, 0.1), 0.0115, 0.012, 0.5, 0.35, 0.55,
                   froisse=0.02, nu=P.n(10, 2), nv=P.n(10, 2), graine=k, r0=0.0018, z0=0.0005)
    for k in range(3):
        feuille(P, "feuille_bouton_or", Matrix.Translation((0, 0, 0.008 + k * 0.012)), k * 2.1, 0.06, 0.05, 0.55, -0.9, pli=0.15, nu=P.n(6, 2), nv=P.n(10, 3))
    return P


FABRIQUES = {"coquelicot": coquelicot, "bleuet": bleuet, "marguerite": marguerite, "lupin": lupin, "bouton_or": bouton_or}

# --------------------------------------------------------------------------- image commune
CASE = 256
TAILLE = 2048
CASES = list(matieres.TOUTES)
PLACE = {nom: (i % 8, i // 8) for i, nom in enumerate(CASES)}  # (colonne, rangée depuis le haut)
PORTRAITS = {e: (k, 4) for k, e in enumerate(ESPECES)}  # 1 × 2 cases chacun, rangées 4 et 5
MATS = {}


def matiere(case):
    if case not in MATS:
        m = matieres.TOUTES[case]()
        if hasattr(m, "blend_method"):
            m.blend_method = "HASHED"
        MATS[case] = m
    return MATS[case]


def maillage(nom, P, atlas=False):
    me = bpy.data.meshes.new(nom)
    me.from_pydata([tuple(v) for v in P.V], [], [f[0] for f in P.F])
    cases = sorted({f[2] for f in P.F})
    for c in cases:
        me.materials.append(matiere(c))
    loc = me.uv_layers.new(name="local")
    at = me.uv_layers.new(name="atlas") if atlas else None
    m = 1.5 / CASE  # marge : le filtre ne lit pas la case voisine
    for poly, (_, uvs, c) in zip(me.polygons, P.F):
        poly.material_index = cases.index(c)
        poly.use_smooth = True
        cx, cy = PLACE[c]
        for l, (u, v) in zip(poly.loop_indices, uvs):
            loc.data[l].uv = (u, v)
            if at:
                at.data[l].uv = ((cx + m + u * (1 - 2 * m)) * CASE / TAILLE, 1 - (cy + 1 - m - v * (1 - 2 * m)) * CASE / TAILLE)
    me.uv_layers.active = at or loc
    me.validate()
    o = bpy.data.objects.new(nom, me)
    sc.collection.objects.link(o)
    return o


def triangles(P):
    return sum(len(f[0]) - 2 for f in P.F)


# --------------------------------------------------------------------------- Cycles, lumière
sc.render.engine = "CYCLES"
pr = bpy.context.preferences.addons["cycles"].preferences
try:
    pr.compute_device_type = "METAL"
    pr.get_devices()
    for d in pr.devices:
        d.use = True
    sc.cycles.device = "GPU"
except Exception as e:
    print("sans carte graphique", e)
sc.view_settings.view_transform = "AgX"
try:
    sc.view_settings.look = "AgX - Medium High Contrast"
except TypeError:
    pass
monde = bpy.data.worlds.new("ciel")
sc.world = monde
monde.use_nodes = True
fond = monde.node_tree.nodes["Background"]
fond.inputs[0].default_value = (0.42, 0.52, 0.66, 1)  # même ciel que le bouclier
fond.inputs[1].default_value = 0.45


def soleil(force=3.2, elev=24, az=200):
    l = bpy.data.lights.new("soleil", "SUN")
    l.energy, l.angle, l.color = force, math.radians(1.2), (1.0, 0.93, 0.82)
    o = bpy.data.objects.new("soleil", l)
    o.rotation_euler = (math.radians(90 - elev), 0, math.radians(az))
    sc.collection.objects.link(o)
    return o


def camera(nom, p, vers, focale, mise=None, ouverture=0.0, l=1600, h=900):
    c = bpy.data.cameras.new(nom)
    c.lens, c.clip_start = focale, 0.005
    if ouverture:
        c.dof.use_dof, c.dof.aperture_fstop = True, ouverture
        c.dof.focus_distance = mise or (Vector(vers) - Vector(p)).length
    o = bpy.data.objects.new(nom, c)
    o.location = p
    o.rotation_euler = (Vector(vers) - Vector(p)).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(o)
    sc.camera = o
    sc.render.resolution_x, sc.render.resolution_y = l, h
    return o


def rendre(nom, sam=96):
    sc.cycles.samples, sc.cycles.use_denoising = sam, True
    sc.render.filepath = os.path.join(TRAVAIL, nom + ".png")
    bpy.ops.render.render(write_still=True)
    print("RENDU", nom)


def herbe(rayon, n, graine=3, centre=(0, 0), haut=(0.12, 0.36)):
    """Pré des rendus : brins effilés et courbés, deux verts, sur une terre sombre."""
    g = np.random.default_rng(graine)
    if "herbe" not in bpy.data.materials:
        m = bpy.data.materials.new("herbe")
        m.use_nodes = True
        p = m.node_tree.nodes["Principled BSDF"]
        att = m.node_tree.nodes.new("ShaderNodeAttribute")
        att.attribute_name = "teinte"
        rampe = m.node_tree.nodes.new("ShaderNodeValToRGB")
        rampe.color_ramp.elements[0].color = (0.05, 0.14, 0.02, 1)
        rampe.color_ramp.elements[1].color = (0.30, 0.46, 0.07, 1)
        m.node_tree.links.new(att.outputs["Fac"], rampe.inputs[0])
        m.node_tree.links.new(rampe.outputs[0], p.inputs["Base Color"])
        p.inputs["Roughness"].default_value = 0.55
        p.inputs["Subsurface Weight"].default_value = 0.2
        sol = bpy.data.meshes.new("sol")
        sol.from_pydata([(-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0)], [], [(0, 1, 2, 3)])
        ms = bpy.data.materials.new("terre")
        ms.use_nodes = True
        ms.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.04, 0.06, 0.015, 1)
        ms.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 1.0
        sol.materials.append(ms)
        sc.collection.objects.link(bpy.data.objects.new("sol", sol))
    V, F, teinte = [], [], []
    for _ in range(n):
        r, a = rayon * math.sqrt(g.random()), g.random() * 6.283
        x, y = centre[0] + r * math.cos(a), centre[1] + r * math.sin(a)
        hgt, w, b = g.uniform(*haut), g.uniform(0.003, 0.006), g.random() * 6.283
        lean = g.uniform(0.1, 0.6)
        d = np.array([math.cos(b), math.sin(b)])
        k = len(V)
        t0 = g.random()
        for t in (0, 0.35, 0.7, 1):
            off = d * lean * hgt * t * t
            ww = w * (1 - t ** 1.5) + 0.0003
            zz = hgt * t * (1 - lean * 0.3 * t)
            V += [(x + off[0] - d[1] * ww, y + off[1] + d[0] * ww, zz), (x + off[0] + d[1] * ww, y + off[1] - d[0] * ww, zz)]
            teinte += [t0 * 0.5 + t * 0.5] * 2
        for j in range(3):
            F.append((k + 2 * j, k + 2 * j + 1, k + 2 * j + 3, k + 2 * j + 2))
    me = bpy.data.meshes.new("pre")
    me.from_pydata(V, [], F)
    at = me.attributes.new("teinte", "FLOAT", "POINT")
    at.data.foreach_set("value", teinte)
    me.materials.append(bpy.data.materials["herbe"])
    sc.collection.objects.link(bpy.data.objects.new("pre", me))


def poser(espece, graine, x, y, echelle=1.0, tour=0.0):
    o = maillage(f"{espece}_{graine}", FABRIQUES[espece](True, graine))
    o.location = (x, y, 0)
    o.rotation_euler = (0, 0, tour)
    o.scale = (echelle,) * 3
    return o


# --------------------------------------------------------------------------- rendus
VUES = [a[4:] for a in ARG if a.startswith("vue=")] or ["especes"]
if "rendus" in ARG:
    soleil()
    if "especes" in VUES:
        # les cinq côte à côte, de profil : contrôle des formes et des tailles
        for k, e in enumerate(ESPECES):
            P = FABRIQUES[e](True, 7)
            print("FINE", e, triangles(P), "triangles")
            poser(e, 7, (k - 2) * 0.17, 0)
        herbe(0.7, 2500, haut=(0.04, 0.13))
        camera("c", (0, -1.4, 0.5), (0, 0, 0.47), 50, l=1100, h=1500)
        rendre("especes", 64)
    if "gros" in VUES:
        # gros plans : le cœur de chaque fleur, sur son pré
        for k, e in enumerate(ESPECES):
            o = poser(e, 7, k * 3.0, 0)
            herbe(0.35, 700, graine=k, centre=(k * 3.0, 0))
            bpy.context.view_layer.update()
            pz = [o.matrix_world @ v.co for v in o.data.vertices]
            haut = max(v.z for v in pz)
            bas, top = (0.62, 0.86) if e == "lupin" else (0.93, 1.0)
            tete_ = [v for v in pz if bas * haut <= v.z <= top * haut]
            cible = sum(tete_, Vector()) / len(tete_)
            camera("g" + e, cible + Vector((0.04, -0.34 if e == "lupin" else -0.15, 0.05)), cible, 60, ouverture=4.0, l=1000, h=1000)
            rendre("gros_" + e, 64)
    if "pre" in VUES:
        # pré de Vinland : nappes de lupins et de coquelicots, marguerites, bleuets et boutons d'or semés partout
        g = random.Random(4)
        herbe(2.8, 26000)
        k = 0
        for _ in range(170):
            x, y = g.uniform(-2.4, 2.4), g.uniform(-1.0, 2.6)
            r = g.random()
            lup = math.exp(-((x + 1.2) ** 2 + (y - 1.4) ** 2) / 0.9)
            coq = math.exp(-((x - 0.5) ** 2 + (y - 0.4) ** 2) / 0.8)
            e = "lupin" if r < lup * 0.8 else "coquelicot" if r < lup * 0.8 + coq * 0.7 else g.choice(["bleuet", "marguerite", "bouton_or", "coquelicot", "marguerite"])
            k += 1
            poser(e, 100 + k, x, y, g.uniform(0.85, 1.15), g.uniform(0, 6.3))
        camera("c", (0.25, -2.2, 0.42), (0.0, 0.6, 0.3), 42, mise=2.0, ouverture=4.0)
        rendre("pre", 96)

# --------------------------------------------------------------------------- jeu
if "jeu" in ARG:
    sortie = os.path.abspath(ARG[ARG.index("jeu") + 1])
    w = TAILLE
    im = {k: bpy.data.images.new(k, w, w, alpha=False, float_buffer=False) for k in ("couleur", "alpha")}
    im["alpha"].colorspace_settings.name = "Non-Color"
    # 1. cases de matière : une plaque par case, cuites ensemble
    plaques = []
    for nom in CASES:
        P = Plante(False)
        P.grille(nom, lambda u, v: Vector((u, v, 0)), 1, 1)
        plaques.append(maillage("plaque_" + nom, P, atlas=True))
    for passe in ("couleur", "alpha"):
        for m in MATS.values():
            t = m.node_tree
            n = t.nodes.new("ShaderNodeTexImage")
            n.image = im[passe]
            t.nodes.active = n
            src = t.nodes.get("cuire_" + passe)
            if src is None:  # pièce pleine : alpha 1
                src = t.nodes.new("ShaderNodeEmission")
                src.inputs["Color"].default_value = (1, 1, 1, 1)
            t.links.new(src.outputs[0], t.nodes["sortie"].inputs["Surface"])
        bpy.ops.object.select_all(action="DESELECT")
        for o in plaques:
            o.select_set(True)
        bpy.context.view_layer.objects.active = plaques[0]
        sc.cycles.samples, sc.cycles.use_denoising = 4, False
        bpy.ops.object.bake(type="EMIT", margin=3, use_clear=True)
        print("CUIT", passe)
    rgba = np.empty(w * w * 4, np.float32)
    a = np.empty(w * w * 4, np.float32)
    im["couleur"].pixels.foreach_get(rgba)
    im["alpha"].pixels.foreach_get(a)
    rgba[3::4] = a[0::4]
    for o in plaques:
        bpy.data.objects.remove(o)

    # 2. portraits de profil (version loin) : couleur propre sans lumière, fond transparent
    sc.render.film_transparent = True
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.look = "None"
    for m in MATS.values():
        t = m.node_tree
        mix = t.nodes.new("ShaderNodeMixShader")
        tr = t.nodes.new("ShaderNodeBsdfTransparent")
        al = t.nodes.get("cuire_alpha")
        if al:
            sepa = t.nodes.new("ShaderNodeSeparateColor")
            t.links.new(al.inputs["Color"].links[0].from_socket, sepa.inputs[0])
            t.links.new(sepa.outputs[0], mix.inputs[0])
        else:
            mix.inputs[0].default_value = 1.0
        t.links.new(tr.outputs[0], mix.inputs[1])
        t.links.new(t.nodes["cuire_couleur"].outputs[0], mix.inputs[2])
        t.links.new(mix.outputs[0], t.nodes["sortie"].inputs["Surface"])
    R = rgba.reshape(w, w, 4)
    portraits = {}
    for e in ESPECES:
        o = maillage(e + "_portrait", FABRIQUES[e](True, 7))
        bb = [Vector(c) for c in o.bound_box]
        hmax = max(v.z for v in bb)
        larg = max(max(abs(v.x), abs(v.y)) for v in bb)
        cadre = max(hmax * 1.04, larg * 4.16)
        c = camera("p" + e, (0, -3, cadre / 2), (0, 0, cadre / 2), 50, l=CASE, h=CASE * 2)
        c.data.type, c.data.ortho_scale = "ORTHO", cadre
        sc.cycles.samples, sc.cycles.use_denoising = 32, False
        path = os.path.join(TRAVAIL, "portrait_" + e + ".png")
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        pi = bpy.data.images.load(path)
        px = np.array(pi.pixels[:], np.float32).reshape(CASE * 2, CASE, 4)
        # le transparent prend la couleur des pixels voisins : pas de liseré noir au filtrage
        col = px[..., :3].copy()
        plein = px[..., 3] >= 0.02
        for _ in range(16):
            if plein.all():
                break
            moy = np.zeros_like(col)
            nb = np.zeros(plein.shape, np.float32)
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                moy += np.roll(col * plein[..., None], (dy, dx), (0, 1))
                nb += np.roll(plein.astype(np.float32), (dy, dx), (0, 1))
            remp = ~plein & (nb > 0)
            col[remp] = moy[remp] / nb[remp][:, None]
            plein = plein | remp
        px[..., :3] = col
        px[..., 3] = np.where(px[..., 3] < 0.02, 0.0, px[..., 3])
        cx, cy = PORTRAITS[e]
        y0 = w - (cy + 2) * CASE  # les pixels de Blender partent du bas
        R[y0:y0 + 2 * CASE, cx * CASE:(cx + 1) * CASE] = px
        portraits[e] = (cadre, hmax)
        bpy.data.objects.remove(o)
        print("PORTRAIT", e, round(cadre, 3))
    atlas = bpy.data.images.new("fleurs", w, w, alpha=True, float_buffer=False)
    atlas.pixels.foreach_set(rgba)
    atlas.filepath_raw, atlas.file_format = os.path.join(TRAVAIL, "fleurs.png"), "PNG"
    atlas.save()

    # 3. maillages du jeu : la plante, et ses deux plans croisés
    M = bpy.data.materials.new("fleurs")
    M.use_nodes = True
    t = M.node_tree
    p = t.nodes["Principled BSDF"]
    tex = t.nodes.new("ShaderNodeTexImage")
    tex.image = atlas
    t.links.new(tex.outputs["Color"], p.inputs["Base Color"])
    t.links.new(tex.outputs["Alpha"], p.inputs["Alpha"])
    if hasattr(M, "blend_method"):
        M.blend_method = "CLIP"
    objets = []
    for e in ESPECES:
        P = FABRIQUES[e](False, 7)
        o = maillage(e, P, atlas=True)
        o.data.materials.clear()
        o.data.materials.append(M)
        o.data.uv_layers.remove(o.data.uv_layers["local"])
        objets.append(o)
        cadre, hmax = portraits[e]
        cx, cy = PORTRAITS[e]
        V, F = [], []
        for k in range(2):
            a = k * math.pi / 2
            d = Vector((math.cos(a), math.sin(a), 0))
            V += [d * -cadre / 4, d * cadre / 4, d * cadre / 4 + Z * cadre, d * -cadre / 4 + Z * cadre]
            F.append((4 * k, 4 * k + 1, 4 * k + 2, 4 * k + 3))
        me = bpy.data.meshes.new(e + "_loin")
        me.from_pydata([tuple(v) for v in V], [], F)
        at = me.uv_layers.new(name="atlas")
        for poly in me.polygons:
            for l, (u, v) in zip(poly.loop_indices, [(0, 0), (1, 0), (1, 1), (0, 1)]):
                at.data[l].uv = ((cx + u) * CASE / w, 1 - (cy + 2 - v * 2) * CASE / w)
        me.materials.append(M)
        ol = bpy.data.objects.new(e + "_loin", me)
        sc.collection.objects.link(ol)
        objets.append(ol)
        print("PLANTE", e, triangles(P), "triangles ; hauteur", round(hmax, 3))
    bpy.ops.object.select_all(action="DESELECT")
    for o in objets:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=sortie, export_format="GLB", use_selection=True, export_image_format="WEBP", export_image_quality=92, export_yup=True)
    print("ECRIT", sortie, os.path.getsize(sortie))
