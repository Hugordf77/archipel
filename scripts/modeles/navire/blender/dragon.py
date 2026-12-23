"""Navire médiéval : figure de proue. Moitié sculptée finement (tubes, voxels, écailles), puis moitié légère dépliée, détails cuits dans la
feuille decor (or patiné, sombre dans les creux), puis miroir. Écrit dragon.npz (points, faces, uv) et complète decor-*.png.
    blender --background --python dragon.py -- <travaux>
"""
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atlas as A  # noqa: E402
import decor as D  # noqa: E402
import forme as F  # noqa: E402

V = Vector
TRI = 2550  # triangles d'une moitié


def P(x, p):
    return V((x, float(F.S(p[0])) - F.MILIEU, float(F.Z(p[1]))))


def coque(p, sort):
    """point de la vue de côté posé sur la coque, à la distance sort"""
    s, z = float(F.S(p[0])), float(F.Z(p[1]))
    n = F.normale(s, z)
    return V((float(F.demi(s, z)) + n[0] * sort, s - F.MILIEU + n[1] * sort, z + n[2] * sort))


def lisse(l, n=6):
    """points (V, rayon) -> chaîne lisse"""
    o = []
    for i in range(len(l) - 1):
        a, b, c, d = l[max(i - 1, 0)], l[i], l[i + 1], l[min(i + 2, len(l) - 1)]
        for k in range(n):
            t = k / n
            q = [(2 * t ** 3 - 3 * t * t + 1), (t ** 3 - 2 * t * t + t) / 2, (3 * t * t - 2 * t ** 3), (t ** 3 - t * t) / 2]
            o.append((b[0] * q[0] + (c[0] - a[0]) * q[1] + c[0] * q[2] + (d[0] - b[0]) * q[3], max(b[1] * q[0] + (c[1] - a[1]) * q[1] + c[1] * q[2] + (d[1] - b[1]) * q[3], .004)))
    return o + [l[-1]]


class Argile:
    def __init__(self):
        self.bm = bmesh.new()

    def tube(self, l, plat=1.0, haut=None, n=12, brut=False):
        """chaîne lisse de section ovale ; plat : largeur sur hauteur ; haut : direction de la hauteur"""
        c = l if brut else lisse(l)
        an = []
        for i, (p, r) in enumerate(c):
            t = (c[min(i + 1, len(c) - 1)][0] - c[max(i - 1, 0)][0]).normalized()
            h = V(haut) if haut else V((0, 0, 1))
            if abs(t.dot(h)) > .97:
                h = V((0, 1, 0))
            a = t.cross(h).normalized()
            b = a.cross(t)
            an.append([self.bm.verts.new(p + a * r * plat * math.cos(2 * math.pi * k / n) + b * r * math.sin(2 * math.pi * k / n)) for k in range(n)])
        for u, v in zip(an, an[1:]):
            for k in range(n):
                self.bm.faces.new((u[k], u[(k + 1) % n], v[(k + 1) % n], v[k]))
        # bouts arrondis
        for q, i, j in ((an[0], 0, 1), (an[-1], -1, -2)):
            d = (c[i][0] - c[j][0]).normalized() * c[i][1] * .7
            m = self.bm.verts.new(c[i][0] + d)
            for k in range(n):
                self.bm.faces.new((q[k], q[(k + 1) % n], m))

    def boule(self, p, r, e=(1, 1, 1), rot=None):
        m = Matrix.Translation(p) @ (rot or Matrix()) @ Matrix.Diagonal((r * e[0], r * e[1], r * e[2], 1))
        bmesh.ops.create_uvsphere(self.bm, u_segments=16, v_segments=10, radius=1, matrix=m)

    def nappe(self, a, b, e=.03):
        """membrane épaisse entre deux chaînes de points"""
        n = min(len(a), len(b))
        co = []
        for i in range(n):
            t = (a[min(i + 1, n - 1)] - a[max(i - 1, 0)])
            nn = t.cross(b[i] - a[i])
            nn = nn.normalized() if nn.length > 1e-6 else V((1, 0, 0))
            m = (a[i] + b[i]) / 2 - V((1, 0, 0)) * .05
            co.append([self.bm.verts.new(q + nn * s * e) for s in (1, -1) for q in (a[i], m, b[i])])
        for u, v in zip(co, co[1:]):
            for q in ((0, 1), (1, 2), (4, 3), (5, 4), (3, 0), (2, 5)):
                self.bm.faces.new((u[q[0]], u[q[1]], v[q[1]], v[q[0]]))
        for q in (co[0], co[-1]):
            self.bm.faces.new((q[0], q[1], q[4], q[3]))
            self.bm.faces.new((q[1], q[2], q[5], q[4]))


def sculpte():
    a = Argile()
    # encolure, le long de l'étrave
    cou = [(P(0, (176, 878)), .30), (P(0, (168, 867)), .40), (P(0, (158, 853)), .54), (P(0, (147, 842)), .55), (P(0, (136, 833)), .49), (P(0, (127, 829)), .39)]
    a.tube(cou, .92, (0, 1, 0), 18)
    # crâne, chanfrein, naseaux
    a.tube([(P(0, (129, 828)), .30), (P(0, (121, 828)), .39), (P(0, (114, 831)), .33), (P(0, (108, 835)), .245), (P(0, (102, 839)), .205), (P(0, (98.6, 841.5)), .15)], .86, None, 16)
    a.tube([(P(0, (121, 821.5)), .13), (P(0, (112, 827.5)), .10), (P(0, (104, 834.5)), .09), (P(0, (99, 838.5)), .08)], .9)
    # mâchoire basse, ouverte, langue, barbe
    a.tube([(P(0, (124, 838)), .25), (P(0, (118, 843)), .19), (P(0, (111, 849.5)), .14), (P(0, (105.5, 853.5)), .11)], 1.15)
    a.tube([(P(0, (117, 839)), .09), (P(0, (110, 844.5)), .075), (P(0, (104, 847)), .055), (P(0, (100, 847)), .02)], 1.5)
    for x, p, q, e in [(0, (108, 852), (109, 859), (113, 865)), (.08, (112, 850), (114, 857), (119, 862)), (.12, (117, 846), (121, 853), (126, 858))]:
        a.tube([(P(x, p), .075), (P(x * 1.4, q), .055), (P(x * 1.6, e), .008)])
    for c in (1,):
        # joue, pommette, arcade, œil, naseau, lèvres
        a.boule(P(.24, (122, 834)), .22, (.75, 1.1, 1.0))
        a.tube([(P(.13, (125, 822.5)), .10), (P(.30, (119.5, 822.8)), .12), (P(.335, (113.6, 825.9)), .085), (P(.19, (108.5, 832)), .05)])
        a.boule(P(.315, (115.6, 829.9)), .092)
        a.tube([(P(.32, (120.5, 832.2)), .05), (P(.335, (116, 833.6)), .045), (P(.27, (111.5, 833.2)), .035)])
        a.boule(P(.115, (100.6, 838.4)), .088, (1, 1.2, .95))
        a.tube([(P(.27, (119, 838)), .055), (P(.235, (112, 838.6)), .05), (P(.18, (105, 841.6)), .05), (P(.11, (99.3, 844)), .045)])
        a.tube([(P(.27, (120, 841)), .05), (P(.19, (112, 847.3)), .042), (P(.12, (105.5, 851.5)), .04)])
        # crocs
        for p, h, r, x in [((101.3, 844), 4.2, .042, .115), ((105.5, 843), 2.4, .032, .165), ((109, 841.6), 2.2, .03, .19), ((112.4, 840.6), 2.0, .03, .215)]:
            a.tube([(P(x, p), r), (P(x, (p[0] + .3, p[1] + h * .6)), r * .75), (P(x * .95, (p[0] + .8, p[1] + h)), .005)], n=8)
        for p, h, x in [((107, 850), 3.6, .10), ((111, 847.6), 2.2, .14), ((114.5, 844.8), 2.0, .18)]:
            a.tube([(P(x, p), .034), (P(x, (p[0], p[1] - h * .6)), .025), (P(x, (p[0] + .5, p[1] - h)), .005)], n=8)
        # corne, oreille
        a.tube([(P(.17, (123, 822.5)), .115), (P(.25, (128, 815)), .10), (P(.36, (136, 809.5)), .07), (P(.40, (145, 808.5)), .035), (P(.38, (150, 810.5)), .006)])
        a.tube([(P(.30, (125, 827)), .085), (P(.46, (131, 823)), .10), (P(.60, (138, 821.5)), .008)], .5)
        # crinière : trois rangs de mèches couchées en arrière
        M = [(.10, (127, 820), (139, 815.5), (152, 818), .125), (.10, (134, 825), (147, 822), (160, 826), .13), (.10, (141, 831), (154, 829), (167, 833), .13), (.10, (149, 838), (162, 837), (174, 842), .125), (.09, (157, 846), (169, 846), (180, 850), .11),
             (.33, (128, 827), (141, 824), (153, 829), .125), (.36, (134, 833), (147, 831), (160, 837), .13), (.39, (141, 840), (154, 839), (166, 845), .125), (.40, (149, 848), (161, 848), (172, 853), .115),
             (.36, (127, 834), (138, 836), (147, 843), .11), (.40, (133, 841), (143, 845), (150, 853), .11), (.40, (141, 849), (149, 854), (154, 862), .10)]
        for x, p, q, e, r in M:
            m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 1.2)
            z = ((q[0] + e[0]) / 2, (q[1] + e[1]) / 2 + 1.0)
            for d, k in ((0, 1.22), (.10, .8)):
                y = 2.6 * d * 10
                a.tube([(P(x + d * .3, (p[0], p[1] + y * .5)), r * .8 * k), (P(x * 1.25 + d, (m[0], m[1] + y)), r * k), (P(x * 1.45 + .03 + d, (q[0], q[1] + y)), r * .85 * k), (P(x * 1.5 + .05 + d, (z[0], z[1] + y)), r * .5 * k), (P(x * 1.45 + .07 + d, (e[0] - d * 40, e[1] + y - 1)), .008)], 1.25)
        # poitrail : gorge pleine, puis plaques en relief
        a.tube([(P(0, (121 + 42 * u, 837.2 + 36 * u)), .27 + .10 * math.sin(math.pi * min(1, u + .15))) for u in np.linspace(0, 1, 7)], .95, (0, 1, 0), 16)
        for i in range(9):
            u = i / 8
            p = (122.5 + 42 * u, 837.8 + 36 * u + 1.2 * math.sin(math.pi * u))
            w = .16 + .13 * math.sin(math.pi * min(1, u * 1.1 + .05))
            a.tube([(P(-.02, (p[0] - 3.4, p[1] + 4.6)), .075), (P(w * .8, (p[0] - 2.4, p[1] + 3.2)), .07), (P(w * 1.45, (p[0] + 1.4, p[1] - 1.4)), .035)], 1.0)
        # patte avant repliée, griffes sur l'étrave
        a.tube([(P(.32, (150, 850)), .24), (P(.50, (155, 861)), .22), (P(.60, (161, 871)), .155), (P(.60, (156, 878)), .12), (P(.52, (148.5, 881)), .11), (P(.46, (144, 883.5)), .125)])
        a.tube([(P(.60, (161, 871)), .10), (P(.66, (167, 868)), .07), (P(.70, (173, 868)), .006)])
        for dx, q, e in [(-.10, (138, 885), (136, 890.5)), (0, (137.5, 887), (137, 892.5)), (.10, (139, 888.5), (139.5, 893.5))]:
            a.tube([(P(.46 + dx * .6, (143.5, 883.5)), .075), (P(.46 + dx * 1.2, q), .062), (P(.45 + dx * 1.3, e), .007)])
        # aile repliée contre la coque : bras, cinq doigts, membrane
        ep = P(.42, (154, 850))
        co_ = coque((178, 851), .42)
        a.tube([(ep, .17), ((ep + co_) / 2 + V((.12, 0, .06)), .145), (co_, .13)])
        a.boule(co_, .15)
        a.tube([(co_, .09), (co_ + V((.12, -.10, .18)), .06), (co_ + V((.14, -.22, .30)), .006)])
        bouts = [((203, 854), .95), ((207, 868), 1.0), ((205, 882), .95), ((198, 895), .80), ((187, 904), .55)]
        doigts = []
        for i, (b, s) in enumerate(bouts):
            m1 = (178 + (b[0] - 178) * .35 + 1.5, 851 + (b[1] - 851) * .35 - 2.0)
            m2 = (178 + (b[0] - 178) * .7 + 1.0, 851 + (b[1] - 851) * .7 - 1.0)
            l = lisse([(co_, .085), (coque(m1, .62 - .03 * i), .085), (coque(m2, .84 - .05 * i), .06), (coque(b, s), .008)], 7)
            a.tube(l, brut=True)
            doigts.append([p for p, _ in l])
        for u, v in zip(doigts, doigts[1:]):
            n = len(u)
            k = int(n * .80)
            a.nappe([p - V((.03, 0, 0)) for p in u[:k]], [p - V((.03, 0, 0)) for p in v[:k]], .028)
    return a.bm


def main(t):
    sc = bpy.context.scene
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    bm = sculpte()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('fin')
    bm.to_mesh(me)
    o = bpy.data.objects.new('fin', me)
    sc.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)

    def pose(nom, genre, **k):
        m = o.modifiers.new(nom, genre)
        for q, v in k.items():
            setattr(m, q, v)
        bpy.ops.object.modifier_apply(modifier=nom)

    pose('voxel', 'REMESH', mode='VOXEL', voxel_size=.020)
    pose('doux', 'SMOOTH', factor=.5, iterations=3)
    me = o.data
    n = len(me.vertices)
    co, no = np.zeros(n * 3, np.float32), np.zeros(n * 3, np.float32)
    me.vertices.foreach_get('co', co)
    me.vertices.foreach_get('normal', no)
    co, no = co.reshape(-1, 3), no.reshape(-1, 3)
    # écailles sur l'encolure, stries sur les mèches et la membrane
    from mathutils import noise
    axe = np.array([list(P(0, p)) for p in [(176, 878), (158, 855), (147, 844), (136, 835), (127, 830)]])
    dist = np.min([np.linalg.norm(co - (axe[i] + (axe[i + 1] - axe[i]) * u), axis=1) for i in range(4) for u in np.linspace(0, 1, 6)], 0)
    d = np.zeros(n, np.float32)
    ou = np.where((dist < .52) & (co[:, 0] > -.02))[0]
    for i in ou:
        q = co[i]
        v = noise.voronoi(V((q[0] * 9, q[1] * 8, q[2] * 8)))[0]
        d[i] = (min(v[1] - v[0], .45) - .22) * .045 * min(1, (.52 - dist[i]) / .1)
    strie = np.array([noise.noise(V((q[0] * 26, (q[1] - q[2]) * 5, (q[1] + q[2]) * 26))) for q in co], np.float32)
    creve = np.array([noise.noise(V(q * 7)) for q in co], np.float32)
    co = co + no * (d + strie * .006 * (dist > .35) + creve * .008)[:, None]
    me.vertices.foreach_set('co', co.ravel())
    me.update()
    # creux : courbure moyenne à deux tailles
    ar = np.zeros(len(me.edges) * 2, np.int32)
    me.edges.foreach_get('vertices', ar)
    ar = ar.reshape(-1, 2)
    me.vertices.foreach_get('normal', no.ravel())
    nb = np.bincount(ar.ravel(), minlength=n).astype(np.float32)

    def moy(x):
        s = np.zeros_like(x)
        np.add.at(s, ar[:, 0], x[ar[:, 1]])
        np.add.at(s, ar[:, 1], x[ar[:, 0]])
        return s / nb[:, None]
    m = co.copy()
    cour = np.zeros(n, np.float32)
    for k in range(14):
        m = moy(m)
        if k in (2, 13):
            q = ((m - co) * no).sum(1)
            cour += np.clip(q / (np.abs(q).std() * 2 + 1e-9), -1, 1) * (.5 if k == 2 else .6)
    at = me.color_attributes.new('creux', 'FLOAT_COLOR', 'POINT')
    at.data.foreach_set('color', np.c_[cour * .5 + .5, creve * .5 + .5, np.clip(1.6 - np.linalg.norm(co - np.array(P(.325, (115.6, 829.9))), axis=1) / .075, 0, 1), np.ones(n)].astype(np.float32).ravel())
    # moitié bâbord
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_inner=True)
    # ce qui est noyé dans la coque ou l'étrave ne se voit pas : gardé, la réduction s'en charge
    bm.to_mesh(me)
    bm.free()
    fin = o
    lo = o.copy()
    lo.data = o.data.copy()
    lo.name = 'leger'
    sc.collection.objects.link(lo)
    fin.select_set(False)
    bpy.context.view_layer.objects.active = lo
    lo.select_set(True)
    o = lo
    tri = sum(len(p.vertices) - 2 for p in lo.data.polygons)
    pose('reduit', 'DECIMATE', ratio=TRI / tri, use_collapse_triangulate=True)
    lo.data.polygons.foreach_set('use_smooth', [True] * len(lo.data.polygons))
    fin.data.polygons.foreach_set('use_smooth', [True] * len(fin.data.polygons))
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.004, area_weight=.2)
    bpy.ops.uv.pack_islands(margin=.004, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    # la feuille du dragon fait 1024 x 768 : cuisson dans cette image, les coordonnées remplissent 0..1
    x0, y0, L, H = D.DRAGON
    W = {}
    ims = {}
    mat = bpy.data.materials.new('cuit')
    mat.use_nodes = True
    N, K = mat.node_tree.nodes, mat.node_tree.links.new
    lo.data.materials.clear()
    lo.data.materials.append(mat)
    mf = bpy.data.materials.new('source')
    mf.use_nodes = True
    vc = mf.node_tree.nodes.new('ShaderNodeVertexColor')
    vc.layer_name = 'creux'
    em = mf.node_tree.nodes.new('ShaderNodeEmission')
    fin.data.materials.clear()
    fin.data.materials.append(mf)
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    fin.select_set(True)
    lo.select_set(True)
    bpy.context.view_layer.objects.active = lo
    for nom, genre, ech in (('normale', 'NORMAL', 1), ('ao', 'AO', 24), ('creux', 'EMIT', 1)):
        im = bpy.data.images.new(nom, L, H, float_buffer=True)
        im.colorspace_settings.name = 'Non-Color'
        tx = N.new('ShaderNodeTexImage')
        tx.image = im
        N.active = tx
        if genre == 'EMIT':
            mf.node_tree.links.new(vc.outputs[0], em.inputs[0])
            mf.node_tree.links.new(em.outputs[0], mf.node_tree.nodes['Material Output'].inputs[0])
        sc.cycles.samples = ech
        bpy.ops.object.bake(type=genre, use_selected_to_active=True, cage_extrusion=.05, max_ray_distance=.12, margin=6)
        a = np.zeros(L * H * 4, np.float32)
        im.pixels.foreach_get(a)
        W[nom] = a.reshape(H, L, 4)[::-1, :, :3]
    # or patiné
    cr, ta = W['creux'][..., 0], W['creux'][..., 1]
    ao = W['ao'][..., 0]
    g = np.random.default_rng(2)
    gr = A.flou(np.pad(g.standard_normal((H, L)), ((0, A.N - H), (0, A.N - L))).astype(np.float32), 2.2)[:H, :L]
    gr /= gr.std()
    pas, mele, lin = A.pas, A.mele, A.lin
    base = np.broadcast_to(lin('#80602f'), (H, L, 3)) * (1 + .10 * gr + .5 * (ta - .5))[..., None]
    fond = np.clip(pas(cr, .54, .80) * .8 + pas(ao, .62, .22) * .7, 0, 1)
    c = mele(fond * .9, base, '#2b1c0d')
    c = mele(pas(cr + .02 * gr, .37, .10) * .7, c, '#b8924e')
    c = mele(pas(ta + .04 * gr, .60, .78) * pas(cr, .4, .6) * .35, c, '#5f6647')
    oeil = pas(W['creux'][..., 2], .3, .6)
    c = mele(oeil, c, '#3a0d06')
    ru = np.clip(.52 + .30 * fond - .10 * pas(cr, .42, .2) + .04 * gr, .2, 1) * (1 - .75 * oeil)
    me_ = np.clip(.66 - .55 * fond, 0, 1) * (1 - oeil)
    fe = {k: bpy.data.images.load(f'{t}/decor-{k}.png') for k in ('couleur', 'normale', 'orm')}
    for k, a in (('couleur', D.srgb(c)), ('normale', W['normale']), ('orm', np.stack([.35 + .65 * ao, ru, me_], -1))):
        im = fe[k]
        q = np.zeros(D.N * D.N * 4, np.float32)
        im.pixels.foreach_get(q)
        q = q.reshape(D.N, D.N, 4)[::-1].copy()
        q[y0:y0 + H, x0:x0 + L, :3] = np.clip(a, 0, 1)
        im.pixels.foreach_set(q[::-1].ravel())
        im.filepath_raw, im.file_format = f'{t}/decor-{k}.png', 'PNG'
        im.save()
    me = lo.data
    co = np.array([v.co[:] for v in me.vertices], np.float32)
    fa = np.array([p.vertices[:] for p in me.polygons], np.int32)
    uv = np.array([d.uv[:] for d in me.uv_layers.active.data], np.float32).reshape(-1, 3, 2)
    uv = np.stack([(x0 + uv[..., 0] * L) / D.N, 1 - (y0 + (1 - uv[..., 1]) * H) / D.N], -1)
    tout = {'co': co, 'fa': fa, 'uv': uv}
    for k, cible in ((1, 420), (2, 36)):  # moyen et lointain : même dépliage
        fin.select_set(False)
        bpy.context.view_layer.objects.active = lo
        pose(f'n{k}', 'DECIMATE', ratio=cible / len(lo.data.polygons), use_collapse_triangulate=True)
        q = np.array([d.uv[:] for d in lo.data.uv_layers.active.data], np.float32).reshape(-1, 3, 2)
        tout[f'co{k}'] = np.array([v.co[:] for v in lo.data.vertices], np.float32)
        tout[f'fa{k}'] = np.array([p.vertices[:] for p in lo.data.polygons], np.int32)
        tout[f'uv{k}'] = np.stack([(x0 + q[..., 0] * L) / D.N, 1 - (y0 + (1 - q[..., 1]) * H) / D.N], -1)
    np.savez_compressed(f'{t}/dragon.npz', **tout)
    print('DRAGON fin', n, 'léger', len(fa) * 2, 'triangles')
    if os.environ.get('VOIR'):
        voir(t, fin, lo)


def voir(t, fin, lo):
    sc = bpy.context.scene
    sc.cycles.samples, sc.cycles.use_denoising = 12, True
    m = bpy.data.materials.new('or')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value, b.inputs['Roughness'].default_value = (.5, .33, .12, 1), .5
    fin.data.materials[0] = m
    mi = fin.modifiers.new('m', 'MIRROR')
    lo.hide_render = True
    sc.world = bpy.data.worlds.new('w')
    sc.world.use_nodes = True
    sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.35, .38, .42, 1)
    so = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN'))
    so.data.energy = 3
    so.rotation_euler = V((-.6, .5, -.8)).to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(so)
    c = V((.3, -14.0, 6.0))
    for i, d in enumerate(((7, -2.2, .4), (1.6, -7, .3))):
        cd = bpy.data.cameras.new('c')
        cd.lens = 58
        cam = bpy.data.objects.new('c', cd)
        cam.location = c + V(d)
        cam.rotation_euler = (-V(d)).to_track_quat('-Z', 'Y').to_euler()
        sc.collection.objects.link(cam)
        sc.camera = cam
        sc.render.resolution_x = sc.render.resolution_y = 800
        sc.render.filepath = f'{t}/essai-dragon{i}.png'
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--') + 1])
