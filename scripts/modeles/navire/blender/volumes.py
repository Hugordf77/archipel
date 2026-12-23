"""Navire médiéval, étape 1 : volumes en argile (coque, châteaux, mâts, voiles). Formes et cotes : forme.py.
    volumes(brasse)   crée les objets, en mètres ; brasse : angle des vergues en degrés (0 = en travers)
"""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

import forme as F

V = Vector


def pt(x, s, z):
    return V((x, s - F.MILIEU, z))


def px(p):
    return float(F.S(p[0])), float(F.Z(p[1]))


class Tas:
    """accumule des formes simples dans un seul objet"""

    def __init__(self, nom, mat, lisse=False):
        self.nom, self.mat, self.lisse, self.bm = nom, mat, lisse, bmesh.new()

    def faces(self, co, fs):
        v = [self.bm.verts.new(c) for c in co]
        for f in fs:
            self.bm.faces.new([v[i] for i in f])
        return v

    def boite(self, dim, m):
        d = V(dim) / 2
        co = [m @ V((x * d.x, y * d.y, z * d.z)) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
        self.faces(co, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])

    def prisme(self, poly, x0, x1):
        """polygone (s, z) épais de x0 à x1"""
        n = len(poly)
        co = [pt(x, s, z) for x in (x0, x1) for s, z in poly]
        self.faces(co, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)])

    def tour(self, prof, m, n=16):
        """profil (rayon, hauteur) tourné autour de l'axe Z du repère m"""
        co = [m @ V((r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n), z)) for r, z in prof for k in range(n)]
        fs = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(prof) - 1) for k in range(n)]
        fs += [tuple(range(n))[::-1], tuple(range((len(prof) - 1) * n, len(prof) * n))]
        self.faces(co, fs)

    def tube(self, pts, rayons, n=10, plat=(1, 1)):
        """tube le long de points ; plat : largeur et hauteur relatives (section carrée si n = 4)"""
        pts = [V(p) for p in pts]
        co = []
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            a = t.cross(V((0, 0, 1)))
            a = a.normalized() if a.length > 1e-3 else V((1, 0, 0))
            b = a.cross(t)
            r = rayons[i] if hasattr(rayons, '__len__') else rayons
            for k in range(n):
                q = 2 * math.pi * (k + .5) / n
                co.append(p + a * r * plat[0] * math.cos(q) + b * r * plat[1] * math.sin(q))
        m = len(pts)
        fs = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(m - 1) for k in range(n)]
        self.faces(co, fs + [tuple(range(n))[::-1], tuple(range((m - 1) * n, m * n))])

    def fini(self, col, soude=False):
        if soude:
            bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=.004)
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        for f in self.bm.faces:
            f.smooth = self.lisse
        me = bpy.data.meshes.new(self.nom)
        self.bm.to_mesh(me)
        self.bm.free()
        me.materials.append(bpy.data.materials[self.mat])
        o = bpy.data.objects.new(self.nom, me)
        col.objects.link(o)
        return o


def repere(o, y, z=None):
    """repère d'origine o, axe Y le long de y"""
    y = V(y).normalized()
    z = V(z or (0, 0, 1))
    x = y.cross(z).normalized()
    z = x.cross(y)
    return Matrix((x, y, z)).transposed().to_4x4().normalized() if o is None else Matrix.Translation(o) @ Matrix((x, y, z)).transposed().to_4x4()


def bord(s, z, sort=0.0, cote=1):
    n = F.normale(s, z)
    return pt(cote * (float(F.demi(s, z)) + n[0] * sort), s + n[1] * sort, z + n[2] * sort)


# --- coque ---------------------------------------------------------------------------------------------------------
def coque(col):
    nu, nw = 190, 40
    g = F.grille(nu, nw)
    t = Tas('coque', 'argile', True)
    for c in (1, -1):
        co = [pt(c * g[i, j, 0], g[i, j, 1], g[i, j, 2]) for i in range(nu) for j in range(nw)]
        t.faces(co, [(i * nw + j, (i + 1) * nw + j, (i + 1) * nw + j + 1, i * nw + j + 1) for i in range(nu - 1) for j in range(nw - 1)])
    # tableau arrière
    co = [pt(c * g[-1, j, 0], g[-1, j, 1], g[-1, j, 2]) for c in (1, -1) for j in range(nw)]
    t.faces(co, [(j, j + 1, nw + j + 1, nw + j) for j in range(nw - 1)])
    o = t.fini(col, True)
    # normales vers le dehors : l'épaisseur va vers l'intérieur
    f = max(o.data.polygons, key=lambda q: q.center.x)
    if f.normal.x < 0:
        o.data.flip_normals()
    m = o.modifiers.new('epaisseur', 'SOLIDIFY')
    m.thickness, m.offset = .16, -1

    t = Tas('charpente', 'argile sombre')
    ext = [(243, 979), (228, 950), (215, 925), (200, 899), (185, 880), (168, 862), (146, 842), (120, 818), (98, 799)]
    inte = [(106, 797), (150, 813), (184, 836), (208, 860), (224, 884), (238, 916), (256, 948), (270, 965), (284, 979)]
    t.prisme([px(p) for p in ext + inte], -.22, .22)
    t.prisme([px(p) for p in [(243, 979), (727, 979), (727, 973), (243, 973)]], -.2, .2)
    # étambot et gouvernail
    t.prisme([px(p) for p in [(668, 979), (706, 979), (742, 921), (775, 878), (768, 872), (735, 913), (700, 946)]], -.21, .21)
    t.prisme([px(p) for p in [(709, 979), (727, 979), (741, 922), (757, 893), (781, 866), (775, 862), (745, 916)]], -.15, .15)
    # ceintures
    for prof, h, e in F.CEINTURES:
        f = F.profil(prof)
        ss = np.linspace(float(F.S(prof[0][0])), float(F.S(prof[-1][0])), 90)
        for c in (1, -1):
            co = []
            for s in ss:
                z = float(f(s))
                co += [bord(s, z - h / 2, -.03, c), bord(s, z - h / 2, e, c), bord(s, z + h / 2, e, c), bord(s, z + h / 2, -.03, c)]
            t.faces(co, [(i * 4 + k, i * 4 + (k + 1) % 4, i * 4 + 4 + (k + 1) % 4, i * 4 + 4 + k) for i in range(89) for k in range(4)])
    t.fini(col)

    # lisse de plat-bord, sur tout le bord haut
    t = Tas('lisses', 'argile claire')
    ss = np.r_[np.linspace(.25, 10.5, 40), np.linspace(10.6, 12.8, 24), np.linspace(13, 21.8, 20), np.linspace(21.9, 23.4, 24), np.linspace(23.6, 28, 12)]
    for c in (1, -1):
        t.tube([bord(s, float(F.haut(s)), .02, c) + V((0, 0, .04)) for s in ss], .19, 4, (1, .85))
        # lisse basse de l'éperon
        f = F.profil([(150, 842), (175, 852), (200, 862), (245, 873), (285, 879)])
        ss2 = np.linspace(float(F.S(155)), float(F.S(285)), 24)
        t.tube([bord(s, float(f(s)), .1, c) for s in ss2], .17, 4)
        # garde-corps : gaillard d'avant et milieu
        for prof, a, b in [([(180, 815), (245, 820), (335, 832)], 180, 335), ([(352, 860), (400, 862), (500, 863), (575, 856)], 356, 590)]:
            f = F.profil(prof)
            q = np.linspace(float(F.S(a)), float(F.S(b)), 30)
            t.tube([bord(s, float(f(s)), -.02, c) for s in q], .10, 4)
            for s in q[::2]:
                z0, z1 = float(F.haut(s)), float(f(s))
                if z1 - z0 > .15:
                    t.tube([bord(s, z0, -.02, c), (bord(s, (z0 + z1) / 2, -.02, c)), bord(s, z1, -.02, c)], [.05, .08, .05], 6)
    t.fini(col)


def pont(t, z, s0, s1, n=40, epais=.12, retrait=.1):
    ss = np.linspace(s0, s1, n)
    z = z if callable(z) else (lambda s, z=z: z)
    co = [pt(c * max(float(F.demi(s, z(s))) - retrait, .05), s, z(s) + d) for d in (0, -epais) for s in ss for c in (1, -1)]
    k = 2 * n
    fs = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n - 1)] + [(k + 2 * i, k + 2 * i + 2, k + 2 * i + 3, k + 2 * i + 1) for i in range(n - 1)]
    fs += [(2 * i + c, 2 * i + 2 + c, k + 2 * i + 2 + c, k + 2 * i + c) for i in range(n - 1) for c in (0, 1)]
    t.faces(co, fs + [(0, 1, k + 1, k), (k - 2, k - 1, 2 * k - 1, 2 * k - 2)])


def cloison(t, s, z0, z1, e=.14):
    q = [(float(F.demi(s, z)) - .1, z) for z in np.linspace(z0, z1, 5)]
    c = [(x, z) for x, z in q] + [(-x, z) for x, z in q[::-1]]
    n = len(c)
    t.faces([pt(x, s + d, z) for d in (0, e) for x, z in c], [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)])


def ponts(col):
    t = Tas('ponts', 'argile claire')
    pont(t, F.PONT, 10, 24.4)
    pont(t, F.GAILLARD, 2.6, 11.3)
    pont(t, F.DUNETTE, 22.9, 31)
    cloison(t, 11.2, F.PONT, F.GAILLARD)
    cloison(t, 23.0, F.PONT, F.DUNETTE)
    # avancée de la dunette, plus large que la coque, sur poteaux
    s0, s1 = float(F.S(545)), float(F.S(604))
    z = F.DUNETTE
    t.boite((10.7, s1 - s0, .2), Matrix.Translation(pt(0, (s0 + s1) / 2, z)))
    for c in (1, -1):
        l = [pt(c * 5.3, s, z + .85) for s in (s0, s1 + .6)]
        t.tube(l, .11, 4)
        for s in np.linspace(s0, s1, 5):
            t.tube([pt(c * 5.3, s, z), pt(c * 5.3, s, z + .42), pt(c * 5.3, s, z + .85)], [.05, .09, .05], 6)
        for s in (s0 + .15, s1 - .5):
            t.tube([pt(c * 4.75, s, F.PONT), pt(c * 4.95, s, z)], .13, 4)
    t.tube([pt(-5.3, s0, z + .85), pt(-1, s0, z + .85)], .11, 4)
    t.tube([pt(5.3, s0, z + .85), pt(1, s0, z + .85)], .11, 4)
    for x in np.r_[np.linspace(-5.3, -1, 9), np.linspace(1, 5.3, 9)]:
        t.tube([pt(x, s0, z), pt(x, s0, z + .42), pt(x, s0, z + .85)], [.05, .09, .05], 6)
    t.fini(col)
    # sabords
    t, n = Tas('sabords', 'argile claire'), Tas('noirs', 'noir')
    for p in F.SABORDS:
        s, z = px(p)
        for c in (1, -1):
            a, b = bord(s, z, 0, c), V((c, 0, 0))
            m = Matrix.Translation(a) @ Matrix((V((0, 1, 0)), V((0, 0, 1)), b)).transposed().to_4x4()
            n.boite((.72, .86, .1), m @ Matrix.Translation((0, 0, .05)))
            for x in (-.44, .44):
                t.boite((.16, 1.2, .34), m @ Matrix.Translation((x, 0, .05)))
            for y in (-.52, .52):
                t.boite((1.06, .17, .38), m @ Matrix.Translation((0, y, .05)))
            t.boite((1.0, .85, .09), m @ Matrix.Translation((0, .62, .16)) @ Matrix.Rotation(math.radians(68), 4, 'X') @ Matrix.Translation((0, .36, 0)))
    # fenêtres de la dunette
    for p in [(624, 830), (657, 827), (689, 825)]:
        s, z = px(p)
        for c in (1, -1):
            fenetre(t, n, bord(s, z, .02, c), V((c, 0, 0)), .78, 1.12)
    t.fini(col)
    n.fini(col)


def fenetre(t, n, o, dehors, l, h):
    """fenêtre cintrée ; o : centre, dehors : direction de sortie"""
    y = V((0, 0, 1))
    x = y.cross(dehors).normalized()
    m = Matrix.Translation(o) @ Matrix((x, y, dehors)).transposed().to_4x4()

    def arc(l, h, z):
        r = l / 2
        return [m @ V((-r, -h / 2, z)), m @ V((r, -h / 2, z))] + [m @ V((r * math.cos(a), h / 2 - r * .6 + r * .6 * math.sin(a), z)) for a in np.linspace(0, math.pi, 9)]

    i0, i1, e1 = arc(l * .74, h * .8, .02), arc(l * .74, h * .8, .1), arc(l, h, .1)
    e0 = arc(l, h, -.1)
    k = len(i0)
    n.faces(i0, [tuple(range(k))])
    t.faces(i0 + i1 + e1 + e0, [(a * k + q, a * k + (q + 1) % k, (a + 1) * k + (q + 1) % k, (a + 1) * k + q) for a in range(3) for q in range(k)])
    t.boite((.05, h * .78, .05), m @ Matrix.Translation((0, 0, .05)))
    for v in (-.12, .14):
        t.boite((l * .74, .05, .05), m @ Matrix.Translation((0, h * v, .05)))


# --- château arrière -----------------------------------------------------------------------------------------------
def arriere(col):
    t, b, n = Tas('arriere', 'argile'), Tas('moulures', 'argile claire'), Tas('noirs arriere', 'noir')
    s0, s1 = float(F.S(714)), float(F.S(800))
    monte = lambda s: (s - s0) * .055

    def etage(z0, z1, d0, d1, a=s0, f=s1, tas=t, m=monte):
        co = [pt(c * d, s, z + m(s)) for z, d in ((z0, d0), (z1, d1)) for s, c in ((a, 1), (f, 1), (f, -1), (a, -1))]
        tas.faces(co, [(3, 2, 1, 0), (4, 5, 6, 7)] + [(i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4) for i in range(4)])

    z = [float(F.Z(y)) for y in (855, 824, 792)]
    etage(z[0], z[2], 2.5, 2.72)
    for k, d in zip(z, (2.5, 2.62, 2.74)):
        etage(k - .12, k + .14, d + .15, d + .19, s0 - .1, s1 + .17, b)
    for c in (1, -1):
        for s in (s0 + .55, s1 - .08):
            b.tube([pt(c * 2.55, s, z[0] + monte(s)), pt(c * 2.76, s, z[2] + monte(s))], .15, 4)
        for p, h, d in [((748, 807), 1.12, 2.68), ((778, 804), 1.12, 2.68), ((749, 837), .85, 2.56), ((778, 834), .85, 2.56)]:
            s, q = px(p)
            fenetre(b, n, pt(c * (d + .02), s, q), V((c, 0, 0)), .86, h)
        # consoles
        for s in (s0 + .5, s0 + 2.0, s1 - .7):
            zc = z[0] + monte(s)
            b.prisme([(s - .15, zc), (s + .15, zc), (s + .1, zc - .9), (s - .1, zc - .9)], c * 1.5, c * 1.75)
            b.tube([pt(c * 1.6, s, zc - 1.05), pt(c * 1.75, s, zc - .5), pt(c * 2.5, s, zc - .1)], [.1, .14, .16], 4)
    for x in (-1.62, 0, 1.62):
        for q, h in ((807, 1.12), (838, .88)):
            fenetre(b, n, pt(x, s1 + .02, float(F.Z(q)) + monte(s1) - .1), V((0, 1, 0)), 1.0, h)
        b.tube([pt(x, s1 - 1.2, z[0] - .75), pt(x, s1 - .2, z[0] + .1)], .13, 4)
    for x in (-.81, .81):
        b.tube([pt(x * 1, s1 + .03, z[0] + .2), pt(x, s1 + .03, z[2] + .2)], .1, 4)
    # balustrade de la galerie
    zb = z[2]
    haut = lambda s: zb + 1.02 + monte(s) * 1.6
    tour = [(2.75, s0 + .4), (2.75, s1), (-2.75, s1), (-2.75, s0 + .4)]
    for (xa, sa), (xb, sb) in zip(tour, tour[1:]):
        b.tube([pt(xa, sa, haut(sa)), pt(xb, sb, haut(sb))], .13, 4)
        k = 6
        for i in range(k + 1):
            x, s = xa + (xb - xa) * i / k, sa + (sb - sa) * i / k
            b.tube([pt(x, s, zb + monte(s)), pt(x, s, (zb + haut(s) + monte(s)) / 2), pt(x, s, haut(s))], [.07, .13, .07], 6)
    # deux blocs en retrait
    a, f = float(F.S(704)), float(F.S(787))
    etage(F.DUNETTE, float(F.Z(757)) - .1, 2.05, 2.1, a, f - .35)
    etage(float(F.Z(761)), float(F.Z(754)), 2.25, 2.3, float(F.S(684)), f, b)
    for c in (1, -1):
        b.tube([pt(c * 2.05, float(F.S(690)), F.DUNETTE), pt(c * 2.1, float(F.S(690)), float(F.Z(760)))], .12, 4)
    a, f = float(F.S(723)), float(F.S(775))
    etage(float(F.Z(756)), float(F.Z(730)), 1.3, 1.3, a, f)
    etage(float(F.Z(731)), float(F.Z(725)), 1.45, 1.5, a - .2, f + .15, b)
    for c in (1, -1):
        s, q = px((761, 741))
        fenetre(b, n, pt(c * 1.32, s, q), V((c, 0, 0)), .5, .75)
        b.tube([pt(c * 1.32, a + .6, 10.3), pt(c * 1.32, a + .6, 11.4)], .1, 4)
    fenetre(b, n, pt(0, f + .02, 10.9), V((0, 1, 0)), .6, .75)
    # lanternes
    L = [(0, float(F.S(765)), float(F.Z(727)), float(F.Z(672)), 1.0)] + [(c * 2.6, float(F.S(794)), float(F.Z(766)), float(F.Z(717)), .88) for c in (1, -1)]
    for x, s, z0, z1, k in L:
        h = z1 - z0
        m = Matrix.Translation(pt(x, s, z0))
        b.tour([(.1, -.3), (.1, h * .17), (.3 * k, h * .22), (.3 * k, h * .27), (.05, h * .27)], m, 6)
        n.tour([(.27 * k, h * .27), (.42 * k, h * .62)], m, 6)
        for q in range(6):
            e = 2 * math.pi * q / 6
            b.tube([m @ V((.29 * k * math.cos(e), .29 * k * math.sin(e), h * .26)), m @ V((.44 * k * math.cos(e), .44 * k * math.sin(e), h * .63))], .035, 4)
        b.tour([(.54 * k, h * .62), (.54 * k, h * .66), (.4 * k, h * .71), (.18 * k, h * .8), (.1, h * .82), (.15 * k, h * .87), (.1 * k, h * .92), (.02, h)], m, 6)
    for o in (t, b, n):
        o.fini(col)


# --- mâts, vergues, voiles -----------------------------------------------------------------------------------------
def greement(col, brasse):
    t, v = Tas('mats', 'argile sombre', True), Tas('voiles', 'toile', True)
    axe = {}
    for nom, (sa, za, sb, zb, ra, rb) in F.MATS.items():
        p, q = pt(0, sa, za), pt(0, sb, zb)
        axe[nom] = lambda z, p=p, q=q: p.lerp(q, (z - p.z) / (q.z - p.z))
        k = np.linspace(0, 1, 8)
        t.tube([p.lerp(q, u) for u in k[:-1]] + [axe[nom](zb - .8), axe[nom](zb - .78), axe[nom](zb - .55), axe[nom](zb - .4), axe[nom](zb - .3), q],
               [ra + (rb - ra) * u for u in k[:-1]] + [rb, rb * 1.7, rb * 1.7, rb, rb * 1.6, .02], 12)
        for z in np.arange(za + 1.2, zb - 2, 1.9):
            r = ra + (rb - ra) * (z - za) / (zb - za) + .035
            t.tour([(r, -.09), (r, .09)], Matrix.Translation(axe[nom](z)), 12)
    t.tube([pt(0, float(F.S(185)), float(F.Z(816))), pt(0, float(F.S(24)), float(F.Z(758)))], [.27, .15], 10)
    for nom, z, r, h in F.HUNES:
        m = Matrix.Translation(axe[nom](z))
        t.tour([(.2, -.25), (r * .72, 0), (r * .8, .1), (r * .8, .16), (.1, .16)], m, 20)
        t.tour([(r - .07, h - .1), (r + .04, h - .1), (r + .04, h), (r - .07, h), (r - .07, h - .1)], m, 20)
        for q in range(12):
            e = 2 * math.pi * q / 12
            c = V((math.cos(e), math.sin(e), 0))
            t.tube([m @ (c * r * .78 + V((0, 0, .1))), m @ (c * r * .9 + V((0, 0, h * .5))), m @ (c * (r - .01) + V((0, 0, h - .05)))], [.04, .07, .04], 6)
    for nom, (z, lv, lh, lb, h, ventre, avance, r) in F.VOILES.items():
        m = Matrix.Translation(axe[nom](z)) @ Matrix.Rotation(math.radians(brasse), 4, 'Z') @ Matrix.Translation((0, -(.24 + r), 0))
        t.tube([m @ V((x * lv, 0, 0)) for x in (-1, -.5, 0, .5, 1)], [r * .6, r * .9, r, r * .9, r * .6], 10)
        nu, nw = 25, 25
        co = []
        for j in range(nw):
            for i in range(nu):
                a, b = 2 * i / (nu - 1) - 1, j / (nw - 1)
                l = lh + (lb - lh) * b ** 1.2
                y = ventre * math.sin(math.pi * b ** .85) * (1 - .28 * a * a) + avance * b ** 1.3
                y += .25 * (1 - a * a) * b
                co.append(m @ V((a * l, -y - .05, -r - h * b + .75 * (1 - a * a) * b ** 3)))
        v.faces(co, [(j * nu + i, j * nu + i + 1, (j + 1) * nu + i + 1, (j + 1) * nu + i) for j in range(nw - 1) for i in range(nu - 1)])
    t.fini(col)
    o = v.fini(col)
    k = o.modifiers.new('toile', 'SOLIDIFY')
    k.thickness = .05
    # flammes, poussées vers l'avant comme les voiles
    f = Tas('flammes', 'rouge', True)
    for nom, long, larg in (('grand', 7.7, 1.15), ('artimon', 2.4, .75), ('misaine', 3.8, .95)):
        zb = F.MATS[nom][3] - .75
        o, n = axe[nom](zb), 40
        d = Matrix.Rotation(math.radians(brasse), 4, 'Z') @ V((.35 if brasse >= 0 else -.35, -1, 0)).normalized()
        cote = d.cross(V((0, 0, 1)))
        co = []
        for i in range(n):
            u = i / (n - 1)
            c = o + d * long * u + cote * .32 * math.sin(u * 9) * u + V((0, 0, -.55 * u + .16 * math.sin(u * 8 + 1) * u))
            l = larg * (1 - .45 * u)
            fente = max(0, (u - .62) / .38)
            for a in (1, .5 * fente + .02, -.5 * fente - .02, -1):
                g = a * l / 2 * (1 if abs(a) < 1 else 1 - .0 * fente)
                co.append(c + V((0, 0, g + (.2 * fente if a > 0 else -.2 * fente) - larg / 2)))
        f.faces(co, [(4 * i + k, 4 * i + k + 1, 4 * i + 5 + k, 4 * i + 4 + k) for i in range(n - 1) for k in ((0, 1, 2) if i / (n - 1) < .62 else (0, 2))])
    f.fini(col)


# --- figure de proue : masses seules -------------------------------------------------------------------------------
def dragon(col):
    d = bpy.data.metaballs.new('dragon')
    d.resolution = d.render_resolution = .09
    d.threshold = .3
    d.materials.append(bpy.data.materials['or'])

    def boule(x, p, r, y=None):
        e = d.elements.new()
        s, z = px(p)
        e.co, e.radius = pt(x, s, z), r * 1.55

    def chaine(x, l):
        for (p, r), (q, k) in zip(l, l[1:]):
            for i in range(5):
                u = i / 5
                boule(x + .0, (p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u), r + (k - r) * u)

    for p, r in [((112, 831), .4), ((105, 837), .3), ((101, 841), .22), ((121, 829), .42), ((131, 835), .44), ((141, 843), .44), ((150, 853), .42), ((158, 864), .38), ((166, 876), .3), ((106, 849), .15), ((112, 847), .18)]:
        boule(0, p, r)
    for c in (1, -1):
        for x, p, r in [(.3, (114, 826), .27), (.22, (106, 836), .2), (.45, (128, 831), .36), (.55, (141, 842), .36)]:
            boule(c * x, p, r)
        chaine(c * .46, [((143, 848), .2), ((151, 862), .17), ((159, 873), .12), ((165, 883), .1), ((163, 892), .06)])
    o = bpy.data.objects.new('dragon', d)
    col.objects.link(o)
    t = Tas('dragon pointes', 'or')
    P = lambda x, p: pt(x, *px(p))
    for c in (1, -1):
        for x, a, b, e, r in [(.18, (117, 824), (114, 817), (110, 809), .11), (.25, (121, 824), (124, 815), (121, 805), .11), (.35, (124, 826), (136, 820), (143, 821), .13), (.45, (127, 831), (143, 829), (156, 830), .15),
                              (.5, (131, 837), (147, 837), (160, 838), .15), (.5, (137, 843), (152, 846), (166, 849), .15), (.45, (145, 850), (158, 854), (171, 855), .14)]:
            t.tube([P(c * x, a), P(c * x * 1.5, b), P(c * x * 1.7, e)], [r, r * .8, .02], 6)
        # ailes repliées le long de l'étrave
        for k in range(4):
            t.tube([P(c * .45, (150 + 4 * k, 846 + 3 * k)), P(c * (1.0 + .1 * k), (168 + 5 * k, 852 + 6 * k)), P(c * (1.35 + .15 * k), (180 + 4 * k, 868 + 8 * k)), P(c * (1.5 + .16 * k), (184 + 3 * k, 880 + 10 * k))],
                   [.14, .19, .15, .02], 6, (1, 1.5))
    t.fini(col)


def matiere(nom, c, rug=.75):
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*c, 1)
    b.inputs['Roughness'].default_value = rug


def volumes(brasse=0):
    if 'argile' not in bpy.data.materials:
        for n, c in {'argile': (.42, .25, .15), 'argile claire': (.55, .36, .22), 'argile sombre': (.27, .16, .10), 'toile': (.72, .64, .50), 'rouge': (.45, .06, .05), 'or': (.55, .36, .10), 'noir': (.02, .017, .015)}.items():
            matiere(n, c)
    col = bpy.data.collections.new('navire')
    bpy.context.scene.collection.children.link(col)
    coque(col)
    ponts(col)
    arriere(col)
    greement(col, brasse)
    dragon(col)
    return col
