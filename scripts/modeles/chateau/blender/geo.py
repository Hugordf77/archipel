"""Briques de géométrie du château : un maillage en construction (sommets, faces, matière, usure), anneaux,
boîtes, prismes, ogives (arcs brisés) et cadres de baie. Aucun appel à bpy sauf pour livrer le maillage final.

Orientation : anneaux dans le sens trigonométrique vu de dessus, faces tournées vers l'extérieur.
Repère « façade » des modules de baie : plan y = 0, l'extérieur vers −Y, X vers la droite, Z vers le haut.
"""
import math

import bpy

MATIERES = ["CHA_pierre", "CHA_ardoise", "CHA_or", "CHA_tissu", "CHA_bois_fer", "CHA_verre"]
P, A, O, T, B, V = range(6)
COULURE, NEIGE_NON = 1, 2   # usure marquée par face : traînée sous un appui ; surface sans neige (marches, sols)


class M:
    """Maillage en construction."""

    def __init__(s):
        s.v, s.f, s.m, s.u, s.l, s.uv = [], [], [], [], [], []

    def pt(s, p):
        s.v.append((float(p[0]), float(p[1]), float(p[2])))
        return len(s.v) - 1

    def face(s, idx, mat=P, usure=0, lisse=False, uv=None):
        s.f.append(tuple(idx))
        s.m.append(mat)
        s.u.append(usure)
        s.l.append(lisse)
        s.uv.append(uv)  # UV imposées (bannières, portes, vitraux) ou None : projection monde à l'export

    def quad(s, a, b, c, d, mat=P, usure=0, lisse=False, uv=None):
        s.face([s.pt(a), s.pt(b), s.pt(c), s.pt(d)], mat, usure, lisse, uv)

    def ajoute(s, o, dx=0.0, dy=0.0, dz=0.0, rot=0.0):
        """Copie un autre maillage, tourné autour de Z (degrés) puis déplacé."""
        c, sn, b = math.cos(math.radians(rot)), math.sin(math.radians(rot)), len(s.v)
        s.v += [(x * c - y * sn + dx, x * sn + y * c + dy, z + dz) for x, y, z in o.v]
        s.f += [tuple(i + b for i in f) for f in o.f]
        s.m += o.m
        s.u += o.u
        s.l += o.l
        s.uv += o.uv
        return s

    def maillage(s, nom):
        me = bpy.data.meshes.new(nom)
        me.from_pydata(s.v, [], s.f)
        n = len(me.polygons)
        assert n == len(s.f), (nom, n, len(s.f))
        me.polygons.foreach_set("material_index", s.m)
        me.polygons.foreach_set("use_smooth", s.l)
        a = me.attributes.new("usure", "INT", "FACE")
        a.data.foreach_set("value", s.u)
        # UV imposées (dans la texture de la matière) : carte UV « uv_impose » (un FLOAT2 de coin), reprise à l'export
        uvi = me.attributes.new("uv_impose", "FLOAT2", "CORNER")
        fix = me.attributes.new("uv_fixe", "INT", "FACE")
        vals, fx = [], []
        for p, uv in zip(me.polygons, s.uv):
            fx.append(int(uv is not None))
            for k in range(p.loop_total):
                vals += list(uv[k]) if uv is not None else [0.0, 0.0]
        uvi.data.foreach_set("vector", vals)
        fix.data.foreach_set("value", fx)
        for nom_m in MATIERES:
            me.materials.append(bpy.data.materials.get(nom_m))
        return me


def anneau(m, cx, cy, r, z, n, a0=0.0):
    return [m.pt((cx + r * math.cos(a0 + 2 * math.pi * i / n), cy + r * math.sin(a0 + 2 * math.pi * i / n), z)) for i in range(n)]


def relie(m, r1, r2, mat=P, lisse=True, usure=0):
    """Bande de quadrangles entre deux anneaux fermés (r1 en bas)."""
    n = len(r1)
    for i in range(n):
        j = (i + 1) % n
        m.face([r1[i], r1[j], r2[j], r2[i]], mat, usure, lisse)


def profil(m, cx, cy, pr, n, a0=0.0, mat=P, lisse=True, haut=False, bas=False, mats=None):
    """Solide de révolution : pr = [(rayon, z), ...] de bas en haut ; rayon 0 = pointe. Rayon négatif interdit.
    Un anneau plus large que le suivant donne une face tournée vers le bas (larmier), automatiquement."""
    rings = [m.pt((cx, cy, z)) if r == 0 else anneau(m, cx, cy, r, z, n, a0) for r, z in pr]
    for k in range(len(rings) - 1):
        a, b = rings[k], rings[k + 1]
        mt = mats[k] if mats else mat
        if isinstance(b, int):
            for i in range(n):
                m.face([a[i], a[(i + 1) % n], b], mt, 0, lisse)
        elif isinstance(a, int):
            for i in range(n):
                m.face([a, b[(i + 1) % n], b[i]], mt, 0, lisse)
        else:
            plat = abs(pr[k][1] - pr[k + 1][1]) < 1e-6
            relie(m, a, b, mt, lisse and not plat)
    if haut and not isinstance(rings[-1], int):
        m.face(rings[-1], mats[-1] if mats else mat)
    if bas and not isinstance(rings[0], int):
        m.face(rings[0][::-1], mats[0] if mats else mat)
    return rings


def boite(m, x0, x1, y0, y1, z0, z1, mat=P, sans=(), usure=0):
    p = [m.pt(c) for c in [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]]
    fs = {"bas": [3, 2, 1, 0], "haut": [4, 5, 6, 7], "ym": [0, 1, 5, 4], "xp": [1, 2, 6, 5], "yp": [2, 3, 7, 6], "xm": [3, 0, 4, 7]}
    for k, f in fs.items():
        if k not in sans:
            m.face([p[i] for i in f], mat, usure)


def prisme(m, pts, z0, z1, mat=P, haut=True, bas=True, lisse=False, usure=0):
    """Polygone (x, y) dans le sens trigonométrique, extrudé de z0 à z1."""
    b = [m.pt((x, y, z0)) for x, y in pts]
    h = [m.pt((x, y, z1)) for x, y in pts]
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        m.face([b[i], b[j], h[j], h[i]], mat, usure, lisse)
    if haut:
        m.face(h, mat, usure)
    if bas:
        m.face(b[::-1], mat, usure)


def ogive(w, hs, n=4, e=0.0, z0=0.0):
    """Contour d'un arc brisé équilatéral de largeur w (naissance à hs au-dessus de z0), élargi de e tout autour.
    Liste (x, z) dans le sens trigonométrique vu depuis −Y : bas gauche, bas droit, montant droit, arc, pointe,
    arc, montant gauche. Même nombre de points quel que soit e : deux contours se relient point à point."""
    R = w + e
    out = [(-w / 2 - e, z0), (w / 2 + e, z0), (w / 2 + e, z0 + hs)]
    for k in range(1, n):
        t = math.radians(60) * k / n
        out.append((-w / 2 + R * math.cos(t), z0 + hs + R * math.sin(t)))
    out.append((0.0, z0 + hs + math.sqrt(R * R - (w / 2) ** 2)))
    for k in range(n - 1, 0, -1):
        t = math.radians(60) * k / n
        out.append((w / 2 - R * math.cos(t), z0 + hs + R * math.sin(t)))
    out.append((-w / 2 - e, z0 + hs))
    return out


def plaque_xz(m, pts, y, mat, uv=None, usure=0):
    """Polygone (x, z) posé dans le plan y, tourné vers −Y."""
    idx = [m.pt((x, y, z)) for x, z in pts]
    m.face(idx, mat, usure, False, uv)


def cadre(m, ext, intr, y_av, y_ar, mat=P, fond=None):
    """Encadrement en saillie : face avant entre contour extérieur et intérieur (plan y_av), joues extérieures
    jusqu'au mur (plan y_ar) et ébrasement intérieur jusqu'à « fond ». Contours de même longueur."""
    n = len(ext)
    fond = y_ar if fond is None else fond
    fe = [m.pt((x, y_av, z)) for x, z in ext]
    fi = [m.pt((x, y_av, z)) for x, z in intr]
    be = [m.pt((x, y_ar, z)) for x, z in ext]
    bi = [m.pt((x, fond, z)) for x, z in intr]
    for i in range(n):
        j = (i + 1) % n
        if i:
            m.face([fe[i], fe[j], fi[j], fi[i]], mat)    # face avant (vers −Y) ; rien sous le seuil
        m.face([be[i], be[j], fe[j], fe[i]], mat)        # joue extérieure
        m.face([fi[i], fi[j], bi[j], bi[i]], mat)        # ébrasement


def uv_boite(pts):
    """UV (0..1) d'un contour plan (x, z) d'après sa boîte englobante."""
    xs, zs = [p[0] for p in pts], [p[1] for p in pts]
    x0, x1, z0, z1 = min(xs), max(xs), min(zs), max(zs)
    return [((x - x0) / (x1 - x0), (z - z0) / (z1 - z0)) for x, z in pts]
