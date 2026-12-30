"""CHÂTEAU-CITÉ, étape 3 : formes légères du jeu, habillées par les deux feuilles de cite_matieres.py (plan : cite_plan.py).
  Blender --background --factory-startup --python cite_leger.py -- <dossier de sortie>
Écrit temoin.glb : temoin_0 (près) et temoin_1 (loin), deux matières (cite_mur, cite_facade). Même repère que cite_temoin.py.
La teinte des sommets porte les ombres de contact (lancer de rayons), les coulures et la mousse du pied."""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
from cite_plan import BANDES, LARGE, PASTILLES, uv_case, v_bande  # noqa: E402
sys.path.insert(0, os.path.join(ICI, '../../navire/blender'))
import jeu as J  # noqa: E402  (écrivain de fichiers compacts des navires)

J.FLOTTAISON = 0.0
SORTIE = sys.argv[sys.argv.index('--') + 1:][0]
MATS = ['cite_mur', 'cite_facade']
HB = dict(BANDES)
FACE, HAUT, VILLE, PIED, X0, X1 = -1.4, 20.0, 17.5, -7.0, 4.2, 57.5
Rz, Tr = lambda a: Matrix.Rotation(a, 4, 'Z'), lambda *t: Matrix.Translation(t)
rng = np.random.default_rng(5)


class Forme:
    def __init__(s, niv):
        s.niv, s.V, s.F, s.UV, s.T, s.M = niv, [], [], [], [], []
        s.pied = 1.0  # sous cette hauteur, la pierre verdit

    def face(s, pts, uvs, mat=0, teinte=(1, 1, 1), M4=None):
        k = len(s.V)
        s.V += [tuple(M4 @ Vector(p)) if M4 is not None else tuple(p) for p in pts]
        s.F.append(list(range(k, k + len(pts))))
        s.UV += uvs
        s.T += [teinte] * len(pts)
        s.M.append(mat)

    # --- nappes de matière répétée
    def poly(s, pts, nom, M4=None, uv0=0.0, z0=0.0, teinte=(1, 1, 1), axes=None):
        """Polygone convexe du plan (a, b) habillé par une bande, coupé à chaque répétition en hauteur. axes : (a, b) -> point ;
        par défaut mur dans le plan XZ, face vers -Y."""
        h = HB[nom]
        axes = axes or (lambda a, b: (a, 0, b))
        bs = [b for _, b in pts]
        i0, i1 = math.floor((min(bs) - z0) / h + 1e-6), math.ceil((max(bs) - z0) / h - 1e-6)
        for i in range(i0, max(i1, i0 + 1)):
            lo, hi = z0 + i * h, z0 + (i + 1) * h
            q = coupe(coupe(pts, lo, 1), hi, -1)
            if len(q) < 3 or aire(q) < 1e-4:
                continue
            s.face([axes(a, b) for a, b in q], [(uv0 + a / LARGE, v_bande(nom, min(1, max(0, (b - lo) / h)))) for a, b in q], 0, teinte, M4)

    def mur(s, x0, x1, z0, z1, nom='pierre', M4=None, trous=(), pas=4.0, uv0=0.0, z00=0.0, teinte=(1, 1, 1)):
        """Mur percé de baies en ogive (cx, demi-largeur, appui, naissance)."""
        xs = {x0, x1}
        n = max(1, round((x1 - x0) / pas))
        xs |= {x0 + (x1 - x0) * i / n for i in range(n + 1)}
        arcs = {}
        for t in trous:
            a = arc(t, 5 if s.niv == 0 else 2)
            arcs[t] = a
            xs = {x for x in xs if not (t[0] - t[1] - .4 < x < t[0] + t[1] + .4) or x in (x0, x1)} | {p[0] for p in a}
        xs = sorted(xs)
        for a, b in zip(xs, xs[1:]):
            if b - a < 1e-5:
                continue
            t = next((t for t in trous if t[0] - t[1] - 1e-6 <= a and b <= t[0] + t[1] + 1e-6), None)
            if t is None:
                s.poly([(a, z0), (b, z0), (b, z1), (a, z1)], nom, M4, uv0, z00, teinte)
            else:
                za, zb = (hauteur(arcs[t], x) for x in (a, b))
                s.poly([(a, z0), (b, z0), (b, t[2]), (a, t[2])], nom, M4, uv0, z00, teinte)
                s.poly([(a, za), (b, zb), (b, z1), (a, z1)], nom, M4, uv0, z00, teinte)

    def bandeau(s, chemin, l0, l1, nom='taille', M4=None, u=1.0, teinte=(1, 1, 1), t0=0.0, t1=1.0, bouts=False):
        """Moulure : profil (suite de points (y, z)) étiré en x de l0 à l1 ; toute la bande sur chaque facette longue."""
        if bouts:  # flancs de la moulure (profil de l'avant en bas vers l'arrière en haut)
            c = list(chemin) + [(chemin[-1][0], chemin[0][1])]
            for x, q in ((l0, c), (l1, c[::-1])):
                s.face([(x, y, z) for y, z in q], [(y / LARGE, v_bande(nom, min(1, max(0, (z - chemin[0][1]) / 1.6)))) for y, z in q], 0, teinte, M4)
        for (y0, z0), (y1, z1) in zip(chemin, chemin[1:]):
            k = min(1.0, math.hypot(y1 - y0, z1 - z0) / HB[nom])
            v0, v1 = v_bande(nom, t0), v_bande(nom, t0 + (t1 - t0) * k)
            s.face([(l0, y0, z0), (l1, y0, z0), (l1, y1, z1), (l0, y1, z1)], [(l0 / LARGE * u, v0), (l1 / LARGE * u, v0), (l1 / LARGE * u, v1), (l0 / LARGE * u, v1)], 0, teinte, M4)

    def boite(s, x0, x1, y0, y1, z0, z1, nom='taille', M4=None, faces='avghd', teinte=(1, 1, 1)):
        """Boîte ; faces : a avant (-Y), r arrière, g gauche, d droite, h haut, b bas."""
        def f(p, l, h, c):
            if nom in PASTILLES:
                u = (PASTILLES.index(nom) + .5) / len(PASTILLES)
                v = v_bande('pastilles', .5)
                return s.face(p, [(u, v)] * 4, 0, teinte, M4)
            if h > HB[nom] * 1.3 and l < h and nom == 'poutre':  # pièce debout : le fil suit la hauteur
                return s.face(p, [(c + (h if i in (2, 3) else 0) / LARGE, v_bande(nom, 0 if i in (0, 3) else 1)) for i in range(4)], 0, teinte, M4)
            if nom == 'pierre':
                a, b, _, d = (Vector(q) for q in p)
                e, g = (b - a) / l, (d - a) / h
                return s.poly([(0, 0), (l, 0), (l, h), (0, h)], nom, M4, c, 0, teinte, lambda u, v: tuple(a + e * u + g * v))
            k = min(1, h / HB[nom])
            return s.face(p, [(c, v_bande(nom, 0)), (c + l / LARGE, v_bande(nom, 0)), (c + l / LARGE, v_bande(nom, k)), (c, v_bande(nom, k))], 0, teinte, M4)
        c = float(rng.integers(0, 16)) / 16
        lx, ly, lz = x1 - x0, y1 - y0, z1 - z0
        for q in faces:
            if q == 'a': f([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], lx, lz, c)
            if q == 'r': f([(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)], lx, lz, c)
            if q in 'gv' and q == 'g': f([(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], ly, lz, c)
            if q == 'd': f([(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], ly, lz, c)
            if q == 'h': f([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], lx, ly, c)
            if q == 'b': f([(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)], lx, ly, c)

    def carte(s, nom, x0, x1, z0, z1, y=0.0, M4=None, cadre=(0, 0, 1, 1), teinte=(1, 1, 1), n=1):
        a0, b0, a1, b1 = cadre
        for i in range(n):
            u0, u1 = i / n, (i + 1) / n
            xa, xb = x0 + (x1 - x0) * u0, x0 + (x1 - x0) * u1
            aa, ab = a0 + (a1 - a0) * u0, a0 + (a1 - a0) * u1
            s.face([(xa, y, z0), (xb, y, z0), (xb, y, z1), (xa, y, z1)], [uv_case(nom, aa, b0), uv_case(nom, ab, b0), uv_case(nom, ab, b1), uv_case(nom, aa, b1)], 1, teinte, M4)

    def tour(s, r0, r1, z0, z1, nom='pierre', n=24, M4=None, teinte=(1, 1, 1), z00=0.0):
        """Fût ou tronc de cône : un nombre entier de motifs par tour, à chaque rang."""
        h = HB[nom]
        zs = [z0]
        while zs[-1] < z1 - 1e-4:
            zs.append(min(z1, z00 + (math.floor((zs[-1] - z00) / h + 1e-5) + 1) * h))
        r = lambda z: r0 + (r1 - r0) * (z - z0) / (z1 - z0)
        pas = LARGE / 28 if nom == 'ardoise' else 2.0
        for za, zb in zip(zs, zs[1:]):
            k = max(1, round(2 * math.pi * (r(za) + r(zb)) / 2 / pas)) * pas / LARGE
            i0 = z00 + math.floor((za - z00) / h + 1e-5) * h
            v0, v1 = v_bande(nom, (za - i0) / h), v_bande(nom, (zb - i0) / h)
            for i in range(n):
                a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
                p = lambda a, z: (r(z) * math.cos(a), r(z) * math.sin(a), z)
                if r(zb) < .02:
                    s.face([p(a0, za), p(a1, za), p(a0, zb)], [(k * i / n, v0), (k * (i + 1) / n, v0), (k * (i + .5) / n, v1)], 0, teinte, M4)
                else:
                    s.face([p(a0, za), p(a1, za), p(a1, zb), p(a0, zb)], [(k * i / n, v0), (k * (i + 1) / n, v0), (k * (i + 1) / n, v1), (k * i / n, v1)], 0, teinte, M4)

    def anneau(s, pro, n, nom='taille', M4=None, teinte=(1, 1, 1)):
        """Moulure tournée : profil (r, z) de bas en haut."""
        for (r0, z0), (r1, z1) in zip(pro, pro[1:]):
            k = min(1, math.hypot(r1 - r0, z1 - z0) / HB[nom])
            u = max(1, round(2 * math.pi * r0 / 1.0)) / LARGE
            for i in range(n):
                a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
                s.face([(r0 * math.cos(a0), r0 * math.sin(a0), z0), (r0 * math.cos(a1), r0 * math.sin(a1), z0), (r1 * math.cos(a1), r1 * math.sin(a1), z1), (r1 * math.cos(a0), r1 * math.sin(a0), z1)],
                       [(u * i / n, v_bande(nom, 0)), (u * (i + 1) / n, v_bande(nom, 0)), (u * (i + 1) / n, v_bande(nom, k)), (u * i / n, v_bande(nom, k))], 0, teinte, M4)

    # --- maillage, avec ombres de contact et patine
    def objet(s, nom, mats):
        V = np.array(s.V)
        me = bpy.data.meshes.new(nom)
        me.from_pydata(s.V, [], s.F)
        for m in mats:
            me.materials.append(m)
        me.polygons.foreach_set('material_index', np.array(s.M, np.int32))
        # sommets soudés pour des arrondis lisses, sans mélanger les uv (portés par les coins)
        uv = me.uv_layers.new(name='uv')
        ordre = np.empty(len(me.loops), np.int32)
        me.loops.foreach_get('vertex_index', ordre)
        uv.data.foreach_set('uv', np.array(s.UV, np.float32)[ordre].ravel())
        te = me.color_attributes.new('teinte', 'FLOAT_COLOR', 'CORNER')
        bvh = BVHTree.FromPolygons(s.V, s.F)
        g = (1 + 5 ** .5) / 2
        dirs = [Vector((math.cos(2 * math.pi * i / g) * math.sqrt(q), math.sin(2 * math.pi * i / g) * math.sqrt(q), math.sqrt(1 - q))) for i, q in ((i, (i + .5) / 40) for i in range(40))]
        T4 = np.ones((len(me.loops), 4), np.float32)
        cache = {}
        for p in me.polygons:
            n = p.normal
            rep = n.to_track_quat('Z', 'Y').to_matrix()
            ds = [rep @ d for d in dirs]
            for li in p.loop_indices:
                v = Vector(s.V[ordre[li]])
                # un peu vers le milieu de la face, pour ne pas partir de l'arête même
                q = v.lerp(p.center, min(.25, .55 / max(.3, (p.center - v).length))) + n * .03
                cle = (round(q.x, 2), round(q.y, 2), round(q.z, 2), round(n.x, 1), round(n.y, 1), round(n.z, 1))
                if cle not in cache:
                    o = 0.0
                    for d in ds:
                        h = bvh.ray_cast(q, d, 5.0)
                        if h[0] is not None:
                            o += (1 - h[3] / 5.0) ** .7
                    cache[cle] = 1 - .72 * o / len(ds)
                k = cache[cle]
                c = np.array(s.T[ordre[li]]) * k
                c = c * (1 + .10 * noise.noise((v.x * .11, v.y * .11, v.z * .05)) + .06 * noise.noise((v.x * .5, v.y * .5, v.z * .12)))
                m = max(0, min(1, (s.pied - v.z) / 8.0)) * (.6 + .5 * noise.noise((v.x * .3, v.y * .3, 3)))
                T4[li, :3] = np.clip(c * (1 - m * np.array((.50, .36, .58))), 0, 1)
        te.data.foreach_set('color', T4.ravel())
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.002)
        bm.to_mesh(me)
        me.shade_smooth()
        me.set_sharp_from_angle(angle=math.radians(33))
        ob = bpy.data.objects.new(nom, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


def coupe(pts, b, sens):
    out = []
    for p, q in zip(pts, pts[1:] + pts[:1]):
        dp, dq = (p[1] - b) * sens, (q[1] - b) * sens
        if dp >= -1e-9:
            out.append(p)
        if (dp > 1e-9 and dq < -1e-9) or (dp < -1e-9 and dq > 1e-9):
            t = dp / (dp - dq)
            out.append((p[0] + (q[0] - p[0]) * t, b))
    return out


def aire(q):
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(q, q[1:] + q[:1]))) / 2


def arc(t, n):
    """points de l'ogive équilatérale, de la naissance gauche à la droite"""
    cx, w, _, zs = t
    g = [(cx + w - 2 * w * math.cos(a), zs + 2 * w * math.sin(a)) for a in (math.pi / 3 * i / n for i in range(n + 1))]
    g[-1] = (cx, zs + w * math.sqrt(3))
    return g + [(2 * cx - x, z) for x, z in reversed(g[:-1])]


def hauteur(a, x):
    return next(p[1] for p in a if abs(p[0] - x) < 1e-6)


def arcade(s, t, y, prof, M4=None, ep=.5, sail=.09):
    """Encadrement de pierre taillée : piédroits et arc saillants, tableau."""
    cx, w, zb, zs = t
    n = 5 if s.niv == 0 else 2
    a = [(cx - w, zb)] + arc(t, n) + [(cx + w, zb)]
    k = (w + ep) / w
    e = [(cx - w - ep, zb)] + [(cx + (x - cx) * k, zs + (z - zs) * k) for x, z in arc(t, n)] + [(cx + w + ep, zb)]
    L = 0
    for (p, q), (P, Q) in zip(zip(a, a[1:]), zip(e, e[1:])):
        l = math.dist(P, Q)
        u0, u1 = L / LARGE, (L + l) / LARGE
        v0, v1 = v_bande('taille', 0), v_bande('taille', 1)
        L += l
        s.face([(P[0], y - sail, P[1]), (p[0], y - sail, p[1]), (q[0], y - sail, q[1]), (Q[0], y - sail, Q[1])], [(u0, v1), (u0, v0), (u1, v0), (u1, v1)], 0, (.97, .96, .94), M4)
        s.face([(p[0], y - sail, p[1]), (p[0], y + prof, p[1]), (q[0], y + prof, q[1]), (q[0], y - sail, q[1])], [(u0, v0), (u0, v1), (u1, v1), (u1, v0)], 0, (1, 1, 1), M4)
        if s.niv == 0:
            s.face([(P[0], y, P[1]), (P[0], y - sail, P[1]), (Q[0], y - sail, Q[1]), (Q[0], y, Q[1])], [(u0, v0), (u0, v_bande('taille', .2)), (u1, v_bande('taille', .2)), (u1, v0)], 0, (1, 1, 1), M4)


def lancette(s, w, h, M4, ep=.12):
    """Fenêtre à vitrail découpée le long de son encadrement (image « lancette » : 1,5 × 4,6 m), avec son épaisseur."""
    k = (.72 / .75)
    n = 4 if s.niv == 0 else 2
    a = arc((0, .72, 0, 3.35), n)
    c = [(-.72, .10)] + a + [(.72, .10)]
    q = [(x / .75 * w, z / 4.6 * h) for x, z in c]
    s.face([(x, 0, z) for x, z in q][::-1], [uv_case('lancette', .5 + x / 1.5, z / 4.6) for x, z in c][::-1], 1, (1, 1, 1), M4)
    for (x0, z0), (x1, z1) in zip(q, q[1:] + q[:1]):
        l = math.dist((x0, z0), (x1, z1)) / LARGE
        s.face([(x0, ep, z0), (x0, 0, z0), (x1, 0, z1), (x1, ep, z1)], [(0, v_bande('taille', .1)), (0, v_bande('taille', .3)), (l, v_bande('taille', .3)), (l, v_bande('taille', .1))], 0, (1, 1, 1), M4)


def merlon(s, M4, croix, l=1.4, h=1.8, e=.5):
    s.boite(-l / 2, l / 2, -e / 2, e / 2, 0, h, 'pierre', M4, 'argd')
    c = [(-e / 2 - .06, h), (-e / 2 - .06, h + .08), (0, h + .3), (e / 2 + .06, h + .08), (e / 2 + .06, h)]
    s.bandeau(c if s.niv == 0 else [c[0], c[2], c[4]], -l / 2 - .05, l / 2 + .05, 'taille', M4, teinte=(.96, .95, .93))
    if s.niv == 0:
        for q in (-1, 1):
            s.face([(q * (l / 2 + .05), q * a, b) for a, b in c][::-1], [(.3 + a / LARGE, v_bande('taille', min(1, (b - h) * 2 + .2))) for a, b in c][::-1], 0, (1, 1, 1), M4)
        if croix:
            for a, b, z0, z1 in ((-.06, .06, .32, 1.42), (-.24, .24, .95, 1.07)):
                for y, m in ((-e / 2 - .008, M4), (-e / 2 - .008, M4 @ Rz(math.pi))):
                    s.boite(a, b, y, y, z0, z1, 'fer', m, 'a', (.35, .33, .32))


def console(s, M4, l=.55):
    pro = [(0, -1.35), (-.35, -1.12), (-.36, -.9), (-.66, -.72), (-.67, -.55), (-.95, -.40), (-.95, 0)] if s.niv == 0 else [(0, -1.35), (-.95, -.2), (-.95, 0)]
    s.bandeau(pro, -l / 2, l / 2, 'taille', M4)
    for q in (-1, 1):
        f = pro + [(0, 0)]
        s.face([(q * l / 2, y, z) for y, z in (f if q > 0 else f[::-1])], [(.1 + y / LARGE, v_bande('taille', min(1, max(0, 1 + z / 1.4)))) for y, z in (f if q > 0 else f[::-1])], 0, (1, 1, 1), M4)


def couronne(s, L0, L1, y, z, M4=None, pas=1.9, bord=0.0):
    """Mâchicoulis droits, parapet et merlons, de L0 à L1."""
    n = max(1, round((L1 - L0) / pas))
    p = (L1 - L0) / n
    if s.niv == 0:
        for i in range(n):
            x = L0 + p * (i + .5)
            console(s, (M4 or Matrix()) @ Tr(x, y, z))
            c = (p - .55) / 2  # arcature entre deux consoles
            a = [(-c * math.cos(math.pi * k / 4), -.40 + .28 * math.sin(math.pi * k / 4)) for k in range(5)]
            xm = x + p / 2
            for (xa, za), (xb, zb) in zip(a, a[1:]):
                if xm + c < L1 + bord:
                    s.face([(xm + xa, y - .82, z + za), (xm + xb, y - .82, z + zb), (xm + xb, y - .82, z), (xm + xa, y - .82, z)], [((xm + q) / LARGE, v_bande('taille', 1 + r)) for q, r in ((xa, max(-1, za)), (xb, max(-1, zb)), (xb, 0), (xa, 0))], 0, (1, 1, 1), M4)
                    s.face([(xm + xa, y - .82, z + za), (xm + xa, y, z + za), (xm + xb, y, z + zb), (xm + xb, y - .82, z + zb)], [((xm + q) / LARGE, v_bande('taille', r)) for q, r in ((xa, 0), (xa, 1), (xb, 1), (xb, 0))], 0, (.8, .8, .8), M4)
    else:
        s.bandeau([(y, z - 1.35), (y - .85, z)], L0, L1, 'taille', M4, teinte=(.72, .70, .68))
    s.bandeau([(y - .82, z), (y - 1.06, z + .06), (y - 1.06, z + .28), (y - .92, z + .36)], L0, L1, 'taille', M4, teinte=(.96, .95, .93))
    s.mur(L0, L1, z + .36, z + 1.15, M4=(M4 or Matrix()) @ Tr(0, y - .92, 0), pas=6)
    s.boite(L0, L1, y - .92, y - .45, z, z + 1.15, 'pierre', M4, 'rh')
    s.boite(L0, L1, y - .92, y + .02, z, z, 'taille', M4, 'b', (.6, .58, .56))  # dessous du chemin de ronde
    n = max(1, int((L1 - L0) / 2.2))
    p = (L1 - L0) / n
    for i in range(n):
        merlon(s, (M4 or Matrix()) @ Tr(L0 + p * (i + .5), y - .68, z + 1.15), i % 2 == 0)


def contrefort(s, cx, l=2.3):
    for za, zb, q in ((PIED, 8.2, 2.3), (8.2, 14.6, 1.45)):
        s.mur(cx - l / 2, cx + l / 2, za, zb, M4=Tr(0, FACE - q, 0))
        for c in (-1, 1):
            s.mur(-q / 2, q / 2, za, zb, M4=Tr(cx + c * l / 2, FACE - q / 2, 0) @ Rz(c * math.pi / 2), uv0=.3)
        g = [(FACE - q, zb), (FACE - q - .16, zb), (FACE - q - .16, zb + .16), (FACE - q + .55, zb + .32), (FACE, zb + 1.5)]
        s.bandeau(g, cx - l / 2 - .12, cx + l / 2 + .12, 'taille', teinte=(.95, .94, .92), bouts=True)


def rempart(s):
    B = [(x, 2.0, 2.6, 9.6) for x in (10.3, 15.3, 22.1, 27.1, 33.9, 38.9, 45.7, 50.7)]
    s.mur(X0, X1, 0, 15.0, M4=Tr(0, FACE, 0), trous=B)
    s.mur(X0, X1, 15.0, HAUT, M4=Tr(0, FACE, 0))
    s.bandeau([(FACE - 1.1, PIED), (FACE - .1, 0)], X0, X1, 'taille', t1=.02)
    s.F.pop(), s.M.pop()  # le fruit du pied est un mur incliné, pas une moulure
    del s.V[-4:], s.UV[-4:], s.T[-4:]
    for a in np.arange(X0, X1, 4.44):
        b = min(X1, a + 4.44)
        s.poly([(a, PIED), (b, PIED), (b, 0), (a, 0)], 'pierre', axes=lambda x, z: (x, FACE - .12 - .95 * (-z / -PIED), z))
    for z, q in ((-.35, .3), (15.0, .26)):
        s.bandeau([(FACE, z), (FACE - q, z + .08), (FACE - q, z + .26), (FACE, z + .42)] if s.niv == 0 else [(FACE, z), (FACE - q, z + .17), (FACE, z + .42)], X0, X1)
    for t in B:
        cx, w, zb, zs = t
        arcade(s, t, FACE, 1.5)
        s.mur(cx - w, cx + w, zb, zs + 3.5, M4=Tr(0, FACE + 1.5, 0), pas=2)
        lancette(s, .75, 4.6, Tr(cx, FACE + 1.44, 4.95))
        s.bandeau([(FACE, zb - .3), (FACE - .28, zb - .3), (FACE - .28, zb - .06), (FACE + 1.5, zb + .1)], cx - w - .45, cx + w + .45)
    for x in (6.6, 18.7, 30.8, 42.3, 54.1):
        contrefort(s, x)
    couronne(s, X0, X1, FACE, HAUT)
    pave = (.86, .85, .88)
    s.poly([(X0, FACE - .45), (X1, FACE - .45), (X1, 3), (X0, 3)], 'pierre', axes=lambda a, b: (a, b, HAUT), teinte=pave)
    s.boite(X0, X1, 3.0, 3.35, VILLE, HAUT + .7, 'pierre', faces='ar')
    s.boite(X0, X1, 2.9, 3.5, HAUT + .7, HAUT + .88, 'taille', faces='arh', teinte=(.96, .95, .93))
    for a in np.arange(X0, X1, 4.44):
        b = min(X1, a + 4.44)  # pavés : la même pierre, deux fois plus petite
        s.poly([(a * 2, 6.7), (b * 2, 6.7), (b * 2, 19.2), (a * 2, 19.2)], 'pierre', axes=lambda x, y: (x / 2, y / 2, VILLE), teinte=(.66, .66, .69))


def tour_ronde(s, R=5.4, H=29.0, hd=4.0, hc=17.5):
    n = 24 if s.niv == 0 else 12
    s.tour(R + 2.2, R + .25, PIED - 1, 5.6, n=n)
    s.tour(R, R, 5.6, H, n=n)
    for z in (5.6, 18.0):
        s.anneau([(R + .2, z), (R + .42, z + .08), (R + .42, z + .36), (R, z + .5)] if s.niv == 0 else [(R + .2, z), (R + .42, z + .2), (R, z + .5)], n)
    # couronne : consoles, parapet, merlons
    k = 19
    if s.niv == 0:
        for i in range(k):
            a = 2 * math.pi * i / k
            console(s, Rz(a + math.pi / 2) @ Tr(0, -R, H))
    s.anneau([(R, H - 1.2 if s.niv else H - .75), (R + .85, H - (0 if s.niv else .45)), (R + .85, H), (R + 1.06, H + .06), (R + 1.06, H + .28), (R + .92, H + .36)], n, teinte=(.95, .94, .92))
    s.tour(R + .92, R + .92, H + .36, H + 1.15, n=n)
    for i in range(n):  # dessus et dos du parapet
        a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        p = lambda r, a, z: (r * math.cos(a), r * math.sin(a), z)
        v0, v1 = v_bande('taille', 0), v_bande('taille', .9)
        s.face([p(R + .92, a0, H + 1.15), p(R + .92, a1, H + 1.15), p(R + .45, a1, H + 1.15), p(R + .45, a0, H + 1.15)], [(i * .2, v0), (i * .2 + .2, v0), (i * .2 + .2, v1), (i * .2, v1)])
        s.face([p(R + .45, a1, H), p(R + .45, a0, H), p(R + .45, a0, H + 1.15), p(R + .45, a1, H + 1.15)], [(i * .2, v0), (i * .2 + .2, v0), (i * .2 + .2, v1), (i * .2, v1)])
        s.face([p(R + .45, a0, H), p(R + .45, a1, H), p(R - .4, a1, H), p(R - .4, a0, H)], [(i * .2, v0), (i * .2 + .2, v0), (i * .2 + .2, v1), (i * .2, v1)])
    k = 17
    for i in range(k):
        merlon(s, Rz(2 * math.pi * (i + .5) / k + math.pi / 2) @ Tr(0, -(R + .68), H + 1.15), i % 2 == 0)
    Rd = R - .4
    s.tour(Rd, Rd, H, H + hd, n=n)
    ze, re = H + hd, Rd + 1.3
    s.anneau([(Rd, ze - .5), (re, ze), (re + .05, ze + .12)], n, 'poutre')
    s.tour(re + .05, re - .75, ze + .12, ze + .75, 'ardoise', n, z00=ze + .12 - .87)
    s.tour(re - .75, .0, ze + .75, ze + hc, 'ardoise', n, z00=ze + .75)
    s.anneau([(.28, ze + hc - 1.2), (.34, ze + hc - .9), (.1, ze + hc + .2), (.3, ze + hc + .7), (.05, ze + hc + 1.1), (.0, ze + hc + 3.2)], 6, 'pastilles', Tr(0, 0, 0))
    for i in range(len(s.UV) - 5 * 6 * 4, len(s.UV)):
        s.UV[i] = ((PASTILLES.index('or') + .5) / len(PASTILLES), v_bande('pastilles', .5))
    for a, z, l, h in ((-90, 9.3, 1.2, 3.4), (-35, 20.8, 1.2, 3.4), (-145, 20.8, 1.2, 3.4), (90, 13.0, 1.2, 3.4)):
        lancette(s, l / 2, h, Rz(math.radians(a + 90)) @ Tr(0, -R - .08, z), .25)
    for a in (-45, 45, 135, -135):
        lancette(s, .5, 2.5, Rz(math.radians(a + 90)) @ Tr(0, -Rd - .05, H + 1.2), .2)
    # lucarne du cône
    zl = ze + 2.4
    rl = (re - .75) * (1 - (zl - ze - .75) / (hc - .75))
    m = Tr(0, -rl - .15, zl)
    s.carte('lancette', -.6, .6, 0, 2.6, 0, m)
    s.boite(-.6, .6, 0, 1.6, 0, 2.2, 'taille', m, 'gd')
    for q in (-1, 1):
        f = [(0, -.2, 3.3), (0, 2.6, 3.3), (q * .85, 2.0, 2.0), (q * .85, -.2, 2.0)]
        f = f if q > 0 else f[::-1]
        s.face(f[::-1], [(.1 + y / LARGE, v_bande('ardoise', (z - 2) / 1.5)) for _, y, z in f[::-1]], 0, (1, 1, 1), m)
    # bannière
    m, l, h = Rz(0) @ Tr(0, -R - .35, H - 14.2), 4.2, 12.0
    u, v = lambda p: (PASTILLES.index(p) + .5) / len(PASTILLES), v_bande('pastilles', .5)
    k = 6 if s.niv == 0 else 2
    xs = [-l / 2 + l * i / k for i in range(k + 1)]
    y = lambda x, z: .10 * math.cos(x * 2.1) - .0 * z
    bas = lambda x: 1.0 * (1 - abs(x) / (l / 2))
    for a, b in zip(xs, xs[1:]):
        q = [(a, y(a, 0), bas(a)), (b, y(b, 0), bas(b)), (b, y(b, 1), h), (a, y(a, 1), h)]
        s.face(q, [(u('tissu'), v)] * 4, 0, (1, 1, 1), m)
        for t0, t1 in ((0, .22), (h - .3, h)):
            f = lambda x, t: (x, y(x, t) - .02, (bas(x) + t) if t0 == 0 else t)
            s.face([f(a, t0), f(b, t0), f(b, t1), f(a, t1)], [(u('or'), v)] * 4, 0, (.9, .85, .8), m)
    for x0 in (-l / 2, l / 2 - .16):
        s.boite(x0, x0 + .16, y(l / 2, 0) - .03, y(l / 2, 0) - .03, .1, h, 'or', m, 'a', (.9, .85, .8))
    et = [((.8 if i % 2 == 0 else .34) * math.sin(math.pi * i / 8), h * .64 + (.8 if i % 2 == 0 else .34) * math.cos(math.pi * i / 8)) for i in range(16)]
    for i in range(16):
        p, q = et[(i + 1) % 16], et[i]
        s.face([(0, -.12, h * .64), (p[0], -.12, p[1]), (q[0], -.12, q[1])], [(u('or'), v)] * 3, 0, (1, .95, .9), m)
    for tri in (((-1.1, 0), (1.1, 0), (1.1, .34)), ((-1.1, 0), (1.1, .34), (-1.1, .34)), ((-1.1, .34), (-.3, .34), (-1.25, 1.1)), ((-.55, .34), (.55, .34), (0, 1.4)), ((.3, .34), (1.1, .34), (1.25, 1.1))):
        s.face([(a, -.12, h * .3 + b) for a, b in tri], [(u('or'), v)] * 3, 0, (1, .95, .9), m)
    s.boite(-l / 2 - .3, l / 2 + .3, -.06, .06, h, h + .14, 'fer', m, 'arhb')


def toit(s, l, demi, hf, deb, dp, M4, teinte, mat='tuile'):
    """Toit à deux pans, faîte le long de Y, un peu affaissé au milieu ; planches de rive et sous-face."""
    n = 5 if s.niv == 0 else 1
    pente = hf / demi
    ys = [-l / 2 - dp + (l + 2 * dp) * i / n for i in range(n + 1)]
    sag = lambda y: -.13 * math.cos(math.pi * y / (l + 2 * dp)) if s.niv == 0 else 0
    H = math.hypot(demi + deb, (demi + deb) * pente)
    for q in (-1, 1):
        for a, b in zip(ys, ys[1:]):
            a_, b_ = (a, b) if q > 0 else (-a, -b)
            ax = lambda u, t, q=q: (q * (demi + deb) * (1 - t / H), q * u, -deb * pente + .14 + (demi + deb) * pente * t / H + sag(u) * t / H)
            s.poly([(a, 0), (b, 0), (b, H), (a, H)], mat, M4, axes=ax, teinte=teinte, uv0=q * .37)
        # rives, égout, sous-face
        for e in (-1, 1):
            y = e * (l / 2 + dp)
            f = [(q * (demi + deb), y, -deb * pente - .06), (0, y, hf - .08), (0, y, hf + .16), (q * (demi + deb), y, -deb * pente + .15)]
            uv = [(0, v_bande('poutre', 0)), (H / LARGE, v_bande('poutre', 0)), (H / LARGE, v_bande('poutre', 1)), (0, v_bande('poutre', 1))]
            if q * e > 0:
                f, uv = f[::-1], uv[::-1]
            s.face(f, uv, 0, (.9, .9, .9), M4)
        if s.niv == 0:
            f = [(q * (demi + deb), -l / 2 - dp, -deb * pente - .06), (q * (demi + deb), l / 2 + dp, -deb * pente - .06), (0, l / 2 + dp, hf - .08), (0, -l / 2 - dp, hf - .08)]
            f = f if q < 0 else f[::-1]
            s.face(f, [(y / LARGE, v_bande('poutre', .1 + .8 * (x == 0))) for x, y, _ in f], 0, (.5, .5, .5), M4)
            x = q * (demi + deb)
            f = [(x, -l / 2 - dp, -deb * pente - .06), (x, l / 2 + dp, -deb * pente - .06), (x, l / 2 + dp, -deb * pente + .15), (x, -l / 2 - dp, -deb * pente + .15)]
            s.face(f if q > 0 else f[::-1], [(y / LARGE, v_bande(mat, (z + deb * pente + .06) * .7)) for _, y, z in (f if q > 0 else f[::-1])], 0, teinte, M4)
    if s.niv == 0:
        for a, b in zip(ys, ys[1:]):
            for x0, z0, x1, z1 in ((.24, -.24 * pente, .1, .12), (.1, .12, -.1, .12), (-.1, .12, -.24, -.24 * pente)):
                f = [(x0, a, hf + .12 + z0 + sag(a)), (x0, b, hf + .12 + z0 + sag(b)), (x1, b, hf + .12 + z1 + sag(b)), (x1, a, hf + .12 + z1 + sag(a))]
                s.face(f, [(p[1] / LARGE, v_bande(mat, .02 + .1 * (p[0] == x1))) for p in f], 0, teinte, M4)


def jardiniere(s, nom, cadre, x0, x1, z0, z1, y, M4):
    """Bac fleuri en volume devant l'image de la façade."""
    a0, b0, a1, b1 = cadre
    s.carte(nom, x0, x1, z0, z1, y - .28, M4, cadre)
    s.face([(x0, y - .28, z1), (x1, y - .28, z1), (x1, y, z1 + .04), (x0, y, z1 + .04)], [uv_case(nom, a0, b1 - .06), uv_case(nom, a1, b1 - .06), uv_case(nom, a1, b1), uv_case(nom, a0, b1)], 1, (1, 1, 1), M4)
    for x, q in ((x0, -1), (x1, 1)):
        f = [(x, y, z0), (x, y - .28, z0), (x, y - .28, z1), (x, y, z1)]
        s.boite(x, x, y - .28, y, z0, z1 - .12, 'poutre', M4, 'g' if q < 0 else 'd')


def maison(s, cx, cy, l, p, etages, pente, pignon_face, porte_x, angle=0.0, tuile=(1, 1, 1), crepi=(1, 1, 1), mat='tuile'):
    M4 = Tr(cx, cy, VILLE) @ Rz(angle)
    F = lambda k: M4 @ Rz(k * math.pi / 2)
    h0 = 3.3
    g = M4 @ Tr(0, -p / 2, 0)
    a, b = ('rdc_porte', 'rdc_fenetre') if porte_x < 0 else ('rdc_fenetre', 'rdc_porte')
    s.carte(a, -l / 2, 0, 0, h0, 0, g, n=2)
    s.carte(b, 0, l / 2, 0, h0, 0, g, n=2)
    for k, c, d in ((1, p, l), (2, l, p), (3, p, l)):
        s.mur(-c / 2, c / 2, 0, h0, M4=F(k) @ Tr(0, -d / 2, 0))
    if s.niv == 0:
        x = porte_x / abs(porte_x) * l / 4
        s.boite(x - .95, x + .95, -.55, 0, -.1, .14, 'taille', g, 'agdh')
        x = -x
        jardiniere(s, 'rdc_fenetre', (.29, .245, .71, .41), x - .42 * l / 4, x + .42 * l / 4, .81, 1.35, 0, g)
    z, q, w = h0, 0.0, l + .1
    for e, he in enumerate(etages):
        q += .42
        s.boite(-w / 2 - .02, w / 2 + .02, -p / 2 - q - .03, p / 2 + .02, z - .02, z + .23, 'poutre', M4, 'argdb', (.85, .85, .85))
        if s.niv == 0:
            for i in range(round(l / .62) + 1):
                x = -l / 2 + .12 + (l - .24) * i / round(l / .62)
                s.boite(x - .09, x + .09, -p / 2 - q - .13, -p / 2 - q, z + .02, z + .21, 'poutre', M4, 'agdb')
        z += .2
        m = M4 @ Tr(0, -p / 2 - q, 0)
        nom = 'etage1' if e == 0 else 'etage2'
        for x0, x1 in ((-w / 2, 0), (0, w / 2)):
            s.carte(nom, x0, x1, z, z + he, 0, m, teinte=crepi)
            if s.niv == 0:
                x, lx = (x0 + x1) / 2 + (-.155 * w / 2 if e == 0 else 0), (.32 if e == 0 else .46) * w / 2
                c = (.345 - .16, .24, .345 + .16, .42) if e == 0 else (.27, .22, .73, .42)
                jardiniere(s, nom, c, x - lx / 2, x + lx / 2, z + c[1] * he, z + c[3] * he, 0, m)
        for k in (1, 3):
            m = F(k) @ Tr(-q / 2 if k == 1 else q / 2, -w / 2, 0)
            c = p + q
            s.carte('etage2', -c / 2, 0, z, z + he, 0, m, teinte=crepi)
            s.carte('etage1', 0, c / 2, z, z + he, 0, m, teinte=crepi)
        m = F(2) @ Tr(0, -p / 2, 0)
        s.carte('etage1', -w / 2, 0, z, z + he, 0, m, teinte=crepi)
        s.carte('etage1', 0, w / 2, z, z + he, 0, m, teinte=crepi)
        z += he
    y0, y1 = -p / 2 - q, p / 2
    base = M4 @ Tr(0, (y0 + y1) / 2, z)
    L2, demi = (y1 - y0, w / 2) if pignon_face else (w, (y1 - y0) / 2)
    if not pignon_face:
        base = base @ Rz(math.pi / 2)
    hf = demi * pente
    for k in (0, 2):
        m = base @ Rz(k * math.pi / 2) @ Tr(0, -L2 / 2, 0)
        s.face([(-demi, 0, 0), (demi, 0, 0), (0, 0, hf)], [uv_case('pignon', 0, 0), uv_case('pignon', 1, 0), uv_case('pignon', .5, 1)], 1, crepi, m)
    toit(s, L2, demi, hf, .55, .5, base, tuile, mat)
    x, y = demi * .45, L2 * .22
    s.boite(x - .48, x + .48, y - .35, y + .35, hf * .3, hf + 1.5, 'pierre', base, 'argd')
    s.boite(x - .6, x + .6, y - .5, y + .5, hf + 1.5, hf + 1.66, 'taille', base, 'argdhb')
    if s.niv == 0:
        for u in (-.22, .22):
            s.boite(x + u - .13, x + u + .13, y - .13, y + .13, hf + 1.66, hf + 2.25, 'pot', base, 'argdh')
    if not pignon_face:
        for u in (-l * .24, l * .24):
            m = M4 @ Tr(u, y0 + 1.0, z + .55)
            s.carte('etage2', -.7, .7, -.2, 1.5, 0, m, (.27, .28, .73, .86), crepi)
            s.face([(-.7, 0, 1.5), (.7, 0, 1.5), (0, 0, 2.35)], [uv_case('pignon', .3, .5), uv_case('pignon', .7, .5), uv_case('pignon', .5, .9)], 1, crepi, m)
            s.boite(-.7, .7, 0, 2.2, -.2, 1.5, 'crepi', m, 'gd')
            for c in (-1, 1):
                f = [(c * .95, -.25, 1.2), (c * .95, 2.2, 1.2), (0, 3.0, 2.45), (0, -.25, 2.45)]
                f = f if c > 0 else f[::-1]
                s.face(f, [(.2 + y / LARGE, v_bande(mat, (zz - 1.2) * 1.0 / 1.3 * .98)) for _, y, zz in f], 0, tuile, m)
                f = [(c * .95, -.25, 1.05), (0, -.25, 2.3), (0, -.25, 2.45), (c * .95, -.25, 1.2)]
                s.face(f if c < 0 else f[::-1], [(xx / LARGE, v_bande('poutre', .5)) for xx, *_ in (f if c < 0 else f[::-1])], 0, (.9, .9, .9), m)


def decor(s):
    if s.niv:
        return
    for x, y in ((18.6, 6.9), (31.6, 7.3)):
        s.boite(x - .08, x + .08, y - .08, y + .08, VILLE, VILLE + 3.1, 'poutre', None, 'argd')
        s.boite(x - .06, x + .06, y - .75, y, VILLE + 2.9, VILLE + 3.02, 'poutre', None, 'agdhb')
        s.carte('etage2', x - .13, x + .13, VILLE + 2.3, VILLE + 2.68, y - .82, None, (.31, .5, .36, .6))
        s.boite(x - .16, x + .16, y - .85, y - .53, VILLE + 2.68, VILLE + 2.8, 'fer', None, 'argdhb')
        s.boite(x - .13, x + .13, y - .82, y - .56, VILLE + 2.3, VILLE + 2.68, 'or', None, 'rgd')
    for x, y, r in ((9.6, 7.35, .36), (10.35, 7.5, .33), (10.0, 6.85, .3), (28.6, 7.6, .36)):
        h = r * 2.5
        s.anneau([(r * .8, 0), (r, h * .5), (r * .8, h), (0.01, h - .04)], 9, 'poutre', Tr(x, y, VILLE))


def main():
    os.makedirs(SORTIE, exist_ok=True)
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    mats = [bpy.data.materials.new(m) for m in MATS]
    g = J.Glb(MATS)
    for niv in (0, 1):
        s = Forme(niv)
        tour_ronde(s)
        rempart(s)
        maison(s, 13.6, 12.6, 7.4, 8.4, (2.7, 2.6), 1.55, True, -1.7, tuile=(.92, .90, .92))
        maison(s, 24.6, 12.4, 9.6, 7.8, (2.75,), 1.35, False, 2.3, .03)
        decor(s)
        print('LEGER niveau', niv, g.objet(f'temoin_{niv}', [s.objet(f'temoin_{niv}', mats)]), 'triangles', flush=True)
    f = os.path.join(SORTIE, 'temoin.glb')
    g.ecrire(f, MATS)
    print('LEGER', os.path.getsize(f) // 1024, 'Ko')


if __name__ == '__main__':
    main()
