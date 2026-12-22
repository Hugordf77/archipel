"""Golem, étape 6 : mousse (coque et brins en Geometry Nodes), lierre, fougère et fleurs, en vraie géométrie instanciée.

Les emplacements sont lus sur l'image. Tout est posé par lancer de rayon sur la pierre et la mousse : rien ne flotte.
"""
import numpy as np
import bpy
import openvdb
from mathutils import Matrix, Vector

import assemble as asm
import champ
from champ import lisse, px
from matieres import Noeuds, hexa
from sculpture import bruit, unit

F = np.float32


# ---- matériaux ---------------------------------------------------------------------------------------------
def feuillage(nom, bas, milieu, haut, roux=None, rug=.9, trans=.12, nerv=None):
    """Dégradé du pied (haut = 0) à la pointe (1), varié par instance (`teinte`), part rousse si teinte > 1."""
    g = Noeuds(nom)
    h = g.attribut("haut").outputs["Fac"]
    t = g.attribut("teinte", "INSTANCER").outputs["Fac"]
    c = g.mele(g.plage(h, .0, .5), hexa(bas), hexa(milieu))
    c = g.mele(g.math("MULTIPLY", g.plage(h, .45, 1.0), g.math("MULTIPLY_ADD", g.math("MINIMUM", t, 1), .75, .25)), c, hexa(haut))
    if nerv:
        c = g.mele(g.math("MULTIPLY", g.plage(g.attribut("nervure").outputs["Fac"], .80, 1.0), .40), c, hexa(nerv))
    if roux:
        c = g.mele(g.math("MULTIPLY", g.math("GREATER_THAN", t, 1.0), .85), c, hexa(roux))
    g.lie(c, g.b.inputs["Base Color"])
    g.b.inputs["Roughness"].default_value = rug
    g.b.inputs["Specular IOR Level"].default_value = .3
    tr = g.n("ShaderNodeBsdfTranslucent")
    g.lie(c, tr.inputs["Color"])
    mx = g.n("ShaderNodeMixShader")
    mx.inputs[0].default_value = trans
    g.lie(g.b.outputs[0], mx.inputs[1])
    g.lie(tr.outputs[0], mx.inputs[2])
    g.lie(mx.outputs[0], g.t.nodes["Material Output"].inputs[0])
    return g.m


def mat_coque():
    g = Noeuds("MAT_mousse_coque")
    co = g.n("ShaderNodeTexCoord").outputs["Object"]
    crete = g.attribut("crete").outputs["Fac"]
    c = g.mele(g.plage(g.bruit(co, 26, 5, .65), .35, .68), hexa("#2B360C"), hexa("#5C6A18"))
    c = g.mele(g.math("MULTIPLY", g.plage(crete, .25, .95), .8), c, hexa("#8E9226"))
    c = g.mele(g.math("MULTIPLY", g.attribut("roux").outputs["Fac"], .7), c, hexa("#7A4220"))
    g.lie(c, g.b.inputs["Base Color"])
    g.b.inputs["Roughness"].default_value = 1
    bp = g.n("ShaderNodeBump")
    bp.inputs["Strength"].default_value, bp.inputs["Distance"].default_value = 1, .012
    g.lie(g.bruit(co, 70, 6, .7), bp.inputs["Height"])
    g.lie(bp.outputs[0], g.b.inputs["Normal"])
    return g.m


# ---- petits maillages ---------------------------------------------------------------------------------------
class Brouillon:
    def __init__(self):
        self.p, self.f, self.h, self.v, self.m = [], [], [], [], []

    def ajoute(self, pts, faces, haut, nervure=None, mat=0):
        k = len(self.p)
        self.p += [tuple(map(float, q)) for q in pts]
        self.f += [tuple(i + k for i in t) for t in faces]
        self.h += list(map(float, haut))
        self.v += list(map(float, nervure if nervure is not None else [0] * len(pts)))
        self.m += [mat] * len(faces)

    def objet(self, nom, col, mats):
        me = bpy.data.meshes.new(nom)
        me.from_pydata(self.p, [], self.f)
        for n, v in (("haut", self.h), ("nervure", self.v)):
            me.attributes.new(n, "FLOAT", "POINT").data.foreach_set("value", np.array(v, F))
        for m in mats:
            me.materials.append(m)
        me.polygons.foreach_set("material_index", np.array(self.m, np.int32))
        me.polygons.foreach_set("use_smooth", np.full(len(self.f), nom.startswith(("LIERRE", "FLEUR"))))
        o = bpy.data.objects.new(nom, me)
        col.objects.link(o)
        return o

    def tige(self, pts, r, haut=(0, 1), mat=0, cotes=4):
        pts = np.array(pts, float)
        ps, hs, fs = [], [], []
        for i, p in enumerate(pts):
            d = unit(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)])
            a = unit(np.cross(d, [.3, .9, .2]))
            b = np.cross(d, a)
            for k in range(cotes):
                t = 2 * np.pi * k / cotes
                ps.append(p + (a * np.cos(t) + b * np.sin(t)) * r * (1 - .4 * i / len(pts)))
                hs.append(haut[0] + (haut[1] - haut[0]) * i / (len(pts) - 1))
        for i in range(len(pts) - 1):
            for k in range(cotes):
                fs.append((i * cotes + k, i * cotes + (k + 1) % cotes, (i + 1) * cotes + (k + 1) % cotes, (i + 1) * cotes + k))
        self.ajoute(ps, fs, hs, mat=mat)


def biblio(nom, parent):
    """Collection de modèles à instancier, hors champ."""
    c = bpy.data.collections.new(nom)
    parent.children.link(c)
    return c


def touffes(col, mat, r):
    for v in range(5):
        b = Brouillon()
        for _ in range(11):
            a, inc, l = r.uniform(0, 6.28), r.uniform(.15, 1.15), r.uniform(.012, .030)
            d = np.array([np.cos(a) * np.sin(inc), np.sin(a) * np.sin(inc), np.cos(inc)])
            o = np.array([*r.normal(0, .006, 2), -.003])
            lat = unit(np.cross(d, [0, 0, 1])) * r.uniform(.0016, .0028)
            m, p = o + d * l * .55 + [0, 0, .002], o + d * l - [0, 0, l * .18]
            b.ajoute([o - lat, o + lat, m + lat * .9, m - lat * .9, p], [(0, 1, 2, 3), (3, 2, 4)], [0, 0, .55, .55, 1])
        b.objet("MOUSSE_touffe_%d" % v, col, [mat])


def rameaux(col, mat, r):
    """Brins plumeux, façon hypne, qui font la frange du manteau."""
    for v in range(5):
        b = Brouillon()
        n, l = 8, .075
        axe = [np.array([.010 * np.sin(v * 2 + i * .5), l * i / n, .016 * np.sin(np.pi * i / n)]) for i in range(n + 1)]
        b.tige(axe, .0013, (.1, .6), cotes=3)
        for i in range(1, n + 1):
            k = np.sin(np.pi * min(i + 1.2, n) / (n + .6)) * .024 + .006
            for s in (-1, 1):
                d = unit([s * 1, .75 + r.uniform(-.15, .15), r.uniform(-.2, .35)])
                w = np.cross(d, [0, 0, 1]) * .0052
                p = axe[i]
                b.ajoute([p, p + d * k * .5 + w, p + d * k, p + d * k * .5 - w], [(0, 1, 2), (0, 2, 3)], [.35, .6, 1, .6])
        b.objet("MOUSSE_rameau_%d" % v, col, [mat])


def peignes(col, mat, r):
    """Petite touffe de brins couchés vers +Y, posée serrée sur la coque : le velours de la mousse."""
    for v in range(6):
        b = Brouillon()
        for _ in range(13):
            o = np.array([r.normal(0, .010), r.uniform(-.014, .012), -.004])
            d = unit([r.normal(0, .26), 1, r.uniform(.10, .50)])
            l, lat = r.uniform(.020, .044), unit(np.cross(d, [0, 0, 1])) * r.uniform(.0012, .0021)
            c1, c2 = o + d * l * .55, o + d * l + np.array([0, .1 * l, -.30 * l])
            t = r.uniform(.45, .75)
            b.ajoute([o - lat, o + lat, c1 + lat * .9, c1 - lat * .9, c2], [(0, 1, 2, 3), (3, 2, 4)], [.12, .12, t, t, min(1, t + .3)])
        b.objet("MOUSSE_peigne_%d" % v, col, [mat])


def feuilles(col, mat, r):
    """Lierre : 3 ou 5 lobes pointus, pliés sur la nervure ; longueur 1, pointe vers +Y, dessus vers +Z."""
    formes = [
        [(0, 1), (.16, .52), (.50, .62), (.27, .22), (.44, .0), (.10, -.06)],
        [(0, 1), (.20, .58), (.56, .50), (.30, .18), (.36, -.06), (.08, -.05)],
        [(0, 1), (.14, .60), (.40, .44), (.24, .05), (.06, -.05)],
        [(.03, 1), (.17, .46), (.46, .70), (.30, .26), (.52, .10), (.12, -.08)],
        [(0, 1), (.24, .50), (.48, .30), (.26, -.02), (.07, -.06)],
    ]
    for v, f in enumerate(formes):
        b = Brouillon()
        ny = [0, .26, .52]
        pli, arc = .34 + .05 * v, .16
        z = lambda x, y: abs(x) * pli - arc * (y - .3) ** 2  # noqa: E731
        ps, ha, ne = [], [], []
        for y in ny:
            ps.append((0, y, z(0, y)))
            ha.append(.3)
            ne.append(1)
        fs = []
        bout = len(ps)
        ps.append((f[0][0], 1, z(0, 1)))
        ha.append(1)
        ne.append(1)
        for s in (1, -1):
            idx = [bout]
            for i, (x, y) in enumerate(f[1:]):
                q = 1 + r.normal(0, .06)
                ps.append((s * x * q, y, z(x, y) - .05 * (i % 2)))
                ha.append(.75)
                ne.append(.9 if i % 2 else .1)
                idx.append(len(ps) - 1)
            idx.append(0)
            for a, c in zip(idx[:-1], idx[1:]):
                yy = (ps[a][1] + ps[c][1]) / 2
                k = int(np.argmin([abs(yy - y - .02) for y in ny]))
                if k not in (a, c):
                    fs.append((a, c, k) if s < 0 else (c, a, k))
            fs += [(bout, 2, idx[1])] if s < 0 else [(2, bout, idx[1])]
            # raccords le long de la nervure
            for k in range(2):
                m = min(idx[1:-1], key=lambda i: abs(ps[i][1] - (ny[k] + ny[k + 1]) / 2))
                fs.append((k, k + 1, m) if s > 0 else (k + 1, k, m))
        # toutes les faces regardent le dessus : sinon l'ombrage lissé fait des triangles noirs
        q3 = np.array(ps)
        fs = [f3 if np.cross(q3[f3[1]] - q3[f3[0]], q3[f3[2]] - q3[f3[0]])[2] > 0 else f3[::-1] for f3 in fs]
        b.ajoute(ps, fs, ha, ne)
        b.objet("LIERRE_feuille_%d" % v, col, [mat])


def fronde(col, mat, r):
    for v in range(3):
        b = Brouillon()
        n, plie = 14, (.30, -.30, .06)[v]  # la pointe retombe : deux modèles courbés de côté, un presque droit
        ax = []
        for i in range(n + 1):
            t = i / n
            ax.append(np.array([plie * t ** 2.2, t * (1 - .12 * t), .30 * np.sin(t * 2.4) * (1 - .25 * v) - .22 * t * t]))
        b.tige(ax, .011, (.1, .5), cotes=4)
        for i in range(2, n + 1):
            t = i / n
            k = .27 * np.sin(np.pi * (t * .86 + .13)) ** .8 + .012
            for s in (-1, 1):
                d = unit([s * 1, .48, -.16 + r.uniform(-.06, .06)])
                w = unit(np.cross(d, [0, 0, 1])) * .030 * (1 - .4 * t)
                p = ax[i]
                # foliole dentée : trois festons par bord
                ps, ha = [p], [.35]
                for u, g in ((.22, 1), (.36, .62), (.52, .85), (.64, .5), (.78, .55)):
                    ps += [p + d * k * u + w * g + [0, 0, .006], p + d * k * u - w * g + [0, 0, .006]]
                    ha += [.6 + .3 * u] * 2
                ps.append(p + d * k)
                ha.append(1)
                fs = [(0, 1, 2)] + [(j, j + 2, j + 3, j + 1) for j in (1, 3, 5, 7)] + [(9, 11, 10)]
                b.ajoute(ps, fs, ha)
        b.objet("FOUGERE_fronde_%d" % v, col, [mat])


def petale(b, axe, lar, lon, releve, mat, creux=.3, n=4):
    """Pétale arrondi dans le plan (axe, haut)."""
    a, z = np.array([np.cos(axe), np.sin(axe), 0]), np.array([0, 0, 1.0])
    t = np.cross(z, a)
    ps, ha, fs = [], [], []
    for i in range(n + 1):
        u = i / n
        w = lar * np.sin(np.pi * (u * .80 + .10)) ** .7 * (.30 + .9 * u if u < .8 else 1.0)
        c = a * lon * (u * np.cos(releve)) + z * lon * (np.sin(releve) * u + creux * u * u * .4)
        for s in (-1, 0, 1):
            ps.append(c + t * s * w + z * abs(s) * w * creux)
            ha.append(u)
    for i in range(n):
        for k in range(2):
            fs.append((i * 3 + k, i * 3 + k + 1, i * 3 + k + 4, i * 3 + k + 3))
    b.ajoute(ps, fs, ha, mat=mat)


def deplace(b, k0, m):
    for i in range(k0, len(b.p)):
        b.p[i] = tuple(m @ Vector(b.p[i]))


def boule(b, c, r, mat, haut=.5):
    ps, fs = [c + np.array([0, 0, r])], []
    for j, e in enumerate((.5, -.35)):
        for k in range(6):
            t = 2 * np.pi * (k + .5 * j) / 6
            ps.append(c + r * np.array([np.cos(t) * np.sqrt(1 - e * e), np.sin(t) * np.sqrt(1 - e * e), e]))
    for k in range(6):
        fs += [(0, 1 + k, 1 + (k + 1) % 6), (1 + k, 7 + k, 1 + (k + 1) % 6), (1 + (k + 1) % 6, 7 + k, 7 + (k + 1) % 6)]
    b.ajoute(ps, fs, [haut] * len(ps), mat=mat)


def fleurs(cp, cc, ck, cg, mats, r):
    """Coquelicots (cp), petites fleurs crème (cc), brins de campanules (ck), grande grappe (cg). Unité : mètre."""
    for v in range(4):  # coquelicot
        b = Brouillon()
        h = .050 + .018 * v
        ax = [(0, 0, -.02), (.008, .004, h * .4), (.014 * (v - 1.5), .012, h * .8), (.02 * (v - 1.5), .02, h)]
        b.tige(ax, .0022, (.2, .6), 0)
        k = len(b.p)
        for i in range(5):
            petale(b, i * 6.283 / 5 + r.normal(0, .12), .034, .055, r.uniform(.25, .55), 1, .45)
        boule(b, np.array([0, 0, .008]), .009, 2)
        deplace(b, k, Matrix.Translation(ax[-1]) @ Matrix.Rotation(r.uniform(.2, .7), 4, "XYZ"[v % 2]))
        b.objet("FLEUR_coquelicot_%d" % v, cp, [mats["tige"], mats["rouge"], mats["noir"]])
    for v in range(4):  # crème
        b = Brouillon()
        h = .035 + .012 * v
        b.tige([(0, 0, -.015), (.003, .004, h * .5), (.006, 0, h)], .0016, (.2, .6), 0)
        k = len(b.p)
        for i in range(5):
            petale(b, i * 6.283 / 5 + r.normal(0, .08), .0125, .027, .18, 1, .2, 3)
        boule(b, np.array([0, 0, .003]), .0065, 2)
        deplace(b, k, Matrix.Translation((.006, 0, h)) @ Matrix.Rotation(r.uniform(-.5, .5), 4, "X"))
        b.objet("FLEUR_creme_%d" % v, cc, [mats["tige"], mats["creme"], mats["jaune" if v % 2 else "rose"]])

    def grappe(nom, col, haut, nb, t, graine):
        q = np.random.default_rng(graine)
        b = Brouillon()
        ax = [np.array([.018 * np.sin(i * .6 + graine), .012 * i / 6, -.02 + (haut + .02) * i / 6]) for i in range(7)]
        b.tige(ax, .0032, (.1, .6), 0)
        for i in range(nb):
            u = .34 + .66 * i / max(nb - 1, 1)
            p = np.array([np.interp(u, np.linspace(0, 1, 7), [a[j] for a in ax]) for j in range(3)])
            a = i * 2.4 + q.normal(0, .3)
            d = np.array([np.cos(a), np.sin(a), 0])
            g = t * (1.15 - .45 * u)
            e = p + d * g * .9 + [0, 0, g * .25]
            b.tige([p, p + d * g * .5 + [0, 0, g * .35], e], .0014, (.3, .6), 0, 3)
            k = len(b.p)  # cloche pendante à cinq pointes
            ps, ha, fs = [], [], []
            for j, (zz, rr) in enumerate(((0, .12), (-.18, .40), (-.62, .46), (-1.0, .62))):
                for s in range(10):
                    w = 2 * np.pi * s / 10
                    po = (-.22 if s % 2 else .06) if j == 3 else 0
                    ps.append((np.cos(w) * rr * g, np.sin(w) * rr * g, (zz + po) * g))
                    ha.append(j / 3)
            for j in range(3):
                fs += [(j * 10 + s, j * 10 + (s + 1) % 10, j * 10 + 10 + (s + 1) % 10, j * 10 + 10 + s) for s in range(10)]
            b.ajoute(ps, fs, ha, mat=1)
            deplace(b, k, Matrix.Translation(e) @ Matrix.Rotation(q.uniform(.15, .55), 4, Vector((-d[1], d[0], 0))))
        b.objet(nom, col, [mats["tige"], mats["violet"]])

    for v in range(3):
        grappe("FLEUR_campanule_%d" % v, ck, .085 + .015 * v, 5 + v, .026, v)
    for v in range(3):
        grappe("FLEUR_grappe_%d" % v, cg, .24 + .04 * v, 9 + 2 * v, .042, 10 + v)


# ---- instances ----------------------------------------------------------------------------------------------
def instances(nom, col, modeles, pos, rot, ech, teinte=None, idx=None, graine=0):
    """Un maillage de points dont chaque sommet porte rotation, échelle, modèle et teinte ; instanciation en nœuds."""
    r = np.random.default_rng(graine)
    n = len(pos)
    me = bpy.data.meshes.new(nom)
    me.vertices.add(n)
    me.vertices.foreach_set("co", np.array(pos, F).ravel())
    me.attributes.new("rot", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", np.array([m.to_euler() for m in rot], F).ravel())
    me.attributes.new("ech", "FLOAT", "POINT").data.foreach_set("value", np.array(ech, F))
    me.attributes.new("teinte", "FLOAT", "POINT").data.foreach_set("value", np.array(teinte if teinte is not None else r.random(n), F))
    me.attributes.new("modele", "INT", "POINT").data.foreach_set("value", np.array(idx if idx is not None else r.integers(0, 60, n), np.int32))
    o = bpy.data.objects.new(nom, me)
    col.objects.link(o)
    t = bpy.data.node_groups.new("GN_" + nom, "GeometryNodeTree")
    t.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    t.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    N, L = t.nodes.new, t.links.new
    e, s, mp, ip, ci = N("NodeGroupInput"), N("NodeGroupOutput"), N("GeometryNodeMeshToPoints"), N("GeometryNodeInstanceOnPoints"), N("GeometryNodeCollectionInfo")
    ci.inputs["Collection"].default_value = modeles
    ci.inputs["Separate Children"].default_value = ci.inputs["Reset Children"].default_value = True

    def att(nm, typ):
        a = N("GeometryNodeInputNamedAttribute")
        a.data_type = typ
        a.inputs[0].default_value = nm
        return a.outputs[0]
    er = N("FunctionNodeEulerToRotation")
    L(att("rot", "FLOAT_VECTOR"), er.inputs[0])
    L(e.outputs[0], mp.inputs[0])
    L(mp.outputs[0], ip.inputs["Points"])
    L(ci.outputs[0], ip.inputs["Instance"])
    ip.inputs["Pick Instance"].default_value = True
    L(att("modele", "INT"), ip.inputs["Instance Index"])
    L(er.outputs[0], ip.inputs["Rotation"])
    L(att("ech", "FLOAT"), ip.inputs["Scale"])
    L(ip.outputs[0], s.inputs[0])
    o.modifiers.new("Instances", "NODES").node_group = t
    return o


def seme(o, modeles, densite, emin, emax, graine):
    """Touffes semées sur la coque en Geometry Nodes : densité lue dans l'attribut `pousse`, réglable dans le modificateur."""
    t = bpy.data.node_groups.new("GN_mousse_semis", "GeometryNodeTree")
    t.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    d = t.interface.new_socket("Densité (par m²)", in_out="INPUT", socket_type="NodeSocketFloat")
    d.default_value = densite
    t.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    N, L = t.nodes.new, t.links.new
    e, s = N("NodeGroupInput"), N("NodeGroupOutput")
    di, ip, ci, jo = N("GeometryNodeDistributePointsOnFaces"), N("GeometryNodeInstanceOnPoints"), N("GeometryNodeCollectionInfo"), N("GeometryNodeJoinGeometry")
    at = N("GeometryNodeInputNamedAttribute")
    at.data_type = "FLOAT"
    at.inputs[0].default_value = "pousse"
    mu = N("ShaderNodeMath")
    mu.operation = "MULTIPLY"
    L(at.outputs[0], mu.inputs[0])
    L(e.outputs[1], mu.inputs[1])
    L(e.outputs[0], di.inputs["Mesh"])
    L(mu.outputs[0], di.inputs["Density"])
    di.inputs["Seed"].default_value = graine
    ci.inputs["Collection"].default_value = modeles
    ci.inputs["Separate Children"].default_value = ci.inputs["Reset Children"].default_value = True

    def alea(typ, a, b, g):
        x = N("FunctionNodeRandomValue")
        x.data_type = typ
        num = [i for i in x.inputs if i.enabled]
        num[0].default_value, num[1].default_value = a, b
        x.inputs["Seed"].default_value = g
        return next(u for u in x.outputs if u.enabled)
    aa = N("FunctionNodeAxisAngleToRotation")
    aa.inputs[0].default_value = (0, 0, 1)
    L(alea("FLOAT", 0, 6.283, 1), aa.inputs[1])
    ro = N("FunctionNodeRotateRotation")
    ro.rotation_space = "LOCAL"
    L(di.outputs["Rotation"], ro.inputs[0])
    L(aa.outputs[0], ro.inputs[1])
    st = N("GeometryNodeStoreNamedAttribute")
    st.data_type, st.domain = "FLOAT", "INSTANCE"
    st.inputs["Name"].default_value = "teinte"
    L(di.outputs["Points"], ip.inputs["Points"])
    L(ci.outputs[0], ip.inputs["Instance"])
    ip.inputs["Pick Instance"].default_value = True
    L(alea("INT", 0, 60, 2), ip.inputs["Instance Index"])
    L(ro.outputs[0], ip.inputs["Rotation"])
    L(alea("FLOAT", emin, emax, 3), ip.inputs["Scale"])
    L(ip.outputs[0], st.inputs["Geometry"])
    L(alea("FLOAT", 0.0, 1.0, 4), next(i for i in st.inputs if i.name == "Value" and i.enabled))
    L(st.outputs[0], jo.inputs[0])
    L(e.outputs[0], jo.inputs[0])
    L(jo.outputs[0], s.inputs[0])
    o.modifiers.new("Semis de mousse", "NODES").node_group = t


# ---- mousse -------------------------------------------------------------------------------------------------
def descente(p, n, r):
    """Sens de la pente ; sur le plat, de l'échine vers le dehors."""
    rad = np.stack([p[:, 0] * .8, p[:, 1] - .15, np.zeros(len(p))], 1) + 1e-3
    rad /= np.linalg.norm(rad, axis=1)[:, None]
    ond = np.stack([bruit(p.astype(F), 2.6, 60 + k) for k in range(3)], 1) * .45
    d = np.array([0, 0, -1.0]) + .7 * np.clip(n[:, 2:3], 0, 1) * rad + ond
    d -= (d * n).sum(1)[:, None] * n
    return unit_lignes(d)


def coque(cps, traces, pas=.014):
    """Coque continue par-dessus les joints, en bourrelets qui se recouvrent comme du chaume.

    Rend (points, quadrilatères, pousse 0 à 1, crête 0 à 1, sens des brins, mèche rousse 0 ou 1)."""
    mini, maxi = np.array([-2.25, -1.05, -.04]), np.array([2.2, 1.25, 4.2])
    dim = np.ceil((maxi - mini) / pas).astype(int) + 1
    f1, f2 = np.full(dim, .4, F), np.full(dim, .4, F)
    for nom, (c, n, d, s) in cps.items():
        a = np.maximum(((c + s.min(0) - .2 - mini) / pas).astype(int), 0)
        b = np.minimum(((c + s.max(0) + .2 - mini) / pas).astype(int) + 1, dim)
        x, y, z = np.meshgrid(*[(mini[i] + np.arange(a[i], b[i]) * pas - c[i]).astype(F) for i in range(3)], indexing="ij", sparse=True)
        f = np.full([b[i] - a[i] for i in range(3)], -9, F)
        for nn, dd in zip(n.astype(F), d.astype(F)):
            f = np.maximum(f, nn[0] * x + nn[1] * y + nn[2] * z - dd)
        t = tuple(slice(a[i], b[i]) for i in range(3))
        g1, g2 = f1[t], f2[t]
        f2[t] = np.minimum(g2, np.maximum(g1, f))
        f1[t] = np.minimum(g1, f)
    k = .10  # fondu large : la mousse arrondit les creux
    h = np.maximum(k - (f2 - f1), 0)
    u = f1 - h * h / (4 * k)
    bande = np.argwhere((u > -.09) & (u < .17))
    P = mini + bande * pas
    i = tuple(bande.T)
    gr = np.stack([g[i] for g in np.gradient(u, pas)], 1)
    n = gr / np.maximum(np.linalg.norm(gr, axis=1), 1e-6)[:, None]
    m = champ.mousse(P, n, np.maximum(f2[i], 0)) * asm.libre(P, traces, .13)
    p32 = P.astype(F)
    r = np.random.default_rng(77)
    sens = descente(P, n, r)
    crete, qui = np.zeros(len(P), F), np.full(len(P), -1)
    vif = np.flatnonzero(m > .10)
    Pv = P[vif].astype(F)
    semis = r.permutation(np.flatnonzero((np.abs(u[i]) < pas) & (m > .30)))
    centres, roux = np.zeros((0, 3)), []
    for k in semis[:60000]:
        o, haut = P[k], P[k][2] > 2.9
        if len(centres) and (((centres - o) ** 2).sum(1) < (.105 if haut else .075) ** 2).any():
            continue
        centres = np.vstack([centres, o])
        roux.append(bruit(o[None].astype(F), 3.5, 93)[0] > .22 and r.random() < .5)
        l, w = (r.uniform(.20, .32), r.uniform(.065, .100)) if haut else (r.uniform(.12, .20), r.uniform(.045, .065))
        d = unit(sens[k] - (sens[k] @ n[k]) * n[k])
        lat = np.cross(n[k], d)
        pres = np.flatnonzero((np.abs(Pv - o.astype(F)) < l).all(1))
        v = Pv[pres] - o.astype(F)
        t = v @ d.astype(F) / l + .35
        a = v @ lat.astype(F) / w + .25 * np.sin(5 * t + len(roux))
        # monte doucement depuis la racine, tombe net au bout : la lèvre fait une ombre sur la mèche du dessous
        h = np.sqrt(np.clip(1 - a * a, 0, 1)) * np.clip(t, 0, 1) ** .8 * np.sqrt(np.clip(1 - np.clip((t - .72) / .28, 0, 1) ** 2, 0, 1))
        h = np.where((t > 0) & (t < 1), h, 0) * r.uniform(.75, 1) * (1 if haut else .7)
        idx = vif[pres]
        mieux = h > crete[idx]
        crete[idx[mieux]], qui[idx[mieux]] = h[mieux], len(roux) - 1
    print("MECHES", len(roux))
    ep = -.045 + .068 * m + .080 * crete * np.clip(m * 1.3, 0, 1)
    ep += m * (.016 * bruit(p32, 5, 81) + .007 * bruit(p32, 34, 83))
    ch = np.full(dim, .06, F)
    ch[u <= -.09] = -.06
    ch[i] = np.clip(u[i] - ep, -.06, .06)
    ch[:, :, :3] = np.maximum(ch[:, :, :3], .01)
    vdb = openvdb.FloatGrid(.06)
    vdb.copyFromArray(ch)
    q, quads = vdb.convertToQuads(0.0)
    mm = np.zeros(dim, F)
    mm[i] = ep
    iq = tuple(np.clip(np.round(q).astype(int), 0, dim - 1).T)
    e = mm[iq]
    mm[:] = 0
    mm[i] = crete
    cr = mm[iq]
    mm[:] = 0
    mm[i] = np.where(qui >= 0, np.array(roux, F)[qui], 0)
    rx = mm[iq]
    quads = quads[:, ::-1]
    quads = quads[(e[quads] > -.030).any(1)]
    ids, inv = np.unique(quads, return_inverse=True)
    return q[ids] * pas + mini, inv.reshape(-1, 4), np.clip((e[ids] + .004) / .022, 0, 1), cr[ids], rx[ids]


# ---- pose sur la surface --------------------------------------------------------------------------------------
class Surface:
    def __init__(self, traces):
        self.dg = bpy.context.evaluated_depsgraph_get()
        self.sc = bpy.context.scene
        self.traces = traces

    def rayon(self, o, d, dist=12):
        ok, p, n, _, ob, _ = self.sc.ray_cast(self.dg, Vector(o), Vector(d), distance=dist)
        if not ok:
            return None
        n = np.array(n)
        return np.array(p), n if n @ np.asarray(d) < 0 else -n, ob.name

    def point(self, vue, a, b):
        """'f' : vue de face (px) ; 'd' : vue de dos, en px de la face ; 'h' : du dessus, (px x, Y en m) ; 'p' : profil droit (Y, px y)."""
        if vue == "h":
            return self.rayon((px(a, 0)[0], b, 5), (0, 0, -1))
        if vue == "p":
            return self.rayon((-5, a, px(0, b)[1]), (1, 0, 0))
        x, z = px(a, b)
        return self.rayon((x, -5 if vue == "f" else 5, z), (0, 1 if vue == "f" else -1, 0))

    def libre(self, p):
        return float(asm.libre(p[None], self.traces, .12)[0])


def repere(z, y):
    """Rotation dont +Z suit z et +Y au plus près de y."""
    z = unit(z)
    y = np.asarray(y, float)
    y = y - (y @ z) * z
    y = unit(y if np.linalg.norm(y) > 1e-4 else np.cross(z, [1, .2, .1]))
    return Matrix(np.stack([np.cross(y, z), y, z], 1).tolist())


# tiges : (vue, a, b, mode, longueur m) ; mode : chute, ou spirale ±1 autour de l'axe vertical passant par (px x, Y)
LIERRE = (
    # avant-bras droit : cascade dehors et spirales
    [("p", y, z, "chute", l) for y, z, l in ((.62, 205, 1.0), (.50, 200, 1.1), (.36, 204, .8), (.18, 200, .55), (.74, 222, .9), (.06, 222, .5), (.42, 250, .9), (.64, 270, .7), (.28, 290, .45))]
    + [("f", x, z, "chute", l) for x, z, l in ((176, 214, 1.0), (186, 204, .6), (200, 200, .45), (168, 244, .8), (172, 280, .7), (236, 200, .5), (256, 216, .7), (268, 250, .5))]
    + [("f", 190, 292, (1, 226, .25), 2.2), ("f", 262, 232, (-1, 226, .25), 2.4), ("f", 226, 300, (1, 226, .25), 1.4)]
    # coude droit
    + [("f", x, z, "chute", l) for x, z, l in ((262, 176, .35), (278, 170, .35), (246, 182, .4), (240, 172, .4))]
    # entre l'épaule droite et le pectoral
    + [("f", x, z, "chute", l) for x, z, l in ((352, 62, .5), (364, 66, .6), (376, 70, .55), (388, 74, .40), (346, 84, .45), (358, 92, .4), (398, 76, .3), (334, 74, .3))]
    + [("f", x, z, "chute", l) for x, z, l in ((488, 80, .35), (496, 88, .4), (548, 84, .4), (560, 96, .45), (508, 76, .3))]
    # sur le manteau, devant : grandes feuilles qui débordent vers les pectoraux
    + [("f", x, z, "chute", l) for x, z, l in ((290, 66, .4), (304, 72, .35), (318, 60, .45), (330, 68, .5), (340, 76, .5), (350, 50, .3), (372, 56, .5), (386, 66, .45), (470, 60, .3), (482, 70, .4), (520, 62, .4), (534, 70, .45))]
    # dos : cascade centrale
    + [("d", x, z, "chute", l) for x, z, l in ((452, 78, 1.1), (444, 84, 1.45), (436, 88, 1.5), (460, 90, 1.0), (428, 92, 1.1), (440, 80, 1.2), (448, 92, 1.3), (448, 110, .9), (470, 84, .5), (410, 86, .4), (350, 76, .45), (330, 84, .5), (372, 124, .5), (346, 140, .4))]
    + [("d", x, z, "chute", l) for x, z, l in ((384, 58, .35), (404, 66, .3), (430, 56, .4), (470, 64, .4), (500, 70, .35), (356, 64, .35), (520, 84, .35), (310, 78, .4))]
    # hanches et cuisses
    + [("f", x, z, "chute", l) for x, z, l in ((352, 218, .35), (366, 220, .3), (382, 226, .5), (394, 236, .6), (398, 250, .45), (452, 246, .35), (468, 248, .4), (482, 252, .4), (494, 262, .35), (460, 262, .3))]
    + [("d", x, z, "chute", l) for x, z, l in ((470, 262, .5), (484, 284, .5), (462, 286, .4), (476, 330, .5), (348, 262, .4), (340, 336, .4))]
    # tibias et chevilles
    + [("f", 336, 352, (1, 345, .05), 1.9), ("f", 372, 378, (-1, 345, .05), 1.7), ("f", 300, 428, (1, 335, .1), 2.0),
       ("f", 512, 352, (-1, 486, .05), 2.0), ("f", 526, 372, (1, 486, .05), 1.6), ("f", 540, 428, (-1, 500, .1), 2.0)]
    + [("f", x, z, "chute", l) for x, z, l in ((508, 352, .5), (520, 356, .6), (530, 366, .5), (514, 392, .4), (528, 408, .4), (322, 362, .4), (334, 412, .25))]
    # bras gauche
    + [("f", 560, 236, (1, 590, .22), 2.0), ("f", 600, 262, (-1, 600, .22), 1.6), ("f", 574, 286, (1, 610, .22), 1.5)]
    + [("f", x, z, "chute", l) for x, z, l in ((574, 208, .4), (590, 202, .35), (606, 202, .3), (532, 236, .4), (620, 206, .3))]
    + [("d", x, z, "chute", l) for x, z, l in ((566, 206, .6), (552, 216, .5), (580, 280, .3), (598, 284, .3))]
)


def lierre(surf, r):
    tiges, pos, rot, ech, tei = [], [], [], [], []
    for vue, a, b, mode, long in LIERRE:
        t = surf.point(vue, a, b)
        if t is None:
            continue
        p, n, _ = t
        nh = np.array([n[0], n[1], 0.0])  # dehors, à l'horizontale : le lierre qui tombe suit la pierre ou pend devant les creux
        cam = np.array({"f": (0, -1.0, 0), "d": (0, 1.0, 0), "p": (-1.0, 0, 0), "h": (0, -1.0, 0)}[vue])
        nh = unit(nh + cam * .5)
        pas, trace, derive = .028, [p + n * .006], r.normal(0, .5)
        for k in range(int(long / pas)):
            derive = .85 * derive + r.normal(0, .22)
            bas = np.array([0, 0, -1.0])
            if mode == "chute":
                d = bas
            else:
                s, ax, ay = mode
                ra = p - np.array([px(ax, 0)[0], ay, p[2]])
                d = unit(np.cross([0, 0, 1.0], ra)) * s + bas * .22
            if mode == "chute":
                lat = np.cross(nh, [0, 0, 1.0])
                q = p + pas * (unit(bas + lat * derive * .7))
                t = surf.rayon(q + nh * .22, -nh, .50)
                dedans = (q - t[0]) @ nh if t is not None else 9
                if dedans > .05:  # creux : la tige pend, en revenant doucement vers la pierre
                    t = (q - nh * .010, nh, "")
            else:
                t = None
            d = d - (d @ n) * n
            if mode != "chute" and np.linalg.norm(d) < .12:  # surplomb ou replat : la tige s'arrête
                break
            d = unit(d if np.linalg.norm(d) > .05 else bas)
            d = unit(d + np.cross(n, d) * derive)
            if mode != "chute":
                t = surf.rayon(p + d * pas + n * .10, -n, .26)
            if t is None or t[0][2] < .02 or surf.libre(t[0]) < .45:
                break
            p, n2, _ = t
            n = unit(.65 * n + .35 * n2)
            trace.append(p + n * .006)
            if r.random() < .64:
                cote = (1 if k % 2 else -1) * r.uniform(.5, 1.1)
                y = unit(np.cross(n, d) * cote + d * .5 + bas * .45 + r.normal(0, .18, 3))
                z = unit(n * .9 + np.array([-.15, -.30, .55]) * .55 + r.normal(0, .16, 3))
                e = float(np.clip(r.normal(.100, .024), .06, .15)) * (1 - .3 * k * pas / long)
                q = p + n * .012 + y * .012
                if surf.libre(q + y * e * .7) > .5:
                    pos.append(q)
                    rot.append(repere(z, y))
                    ech.append(e)
                    tei.append(r.uniform(1.1, 2) if r.random() < .12 else r.random())
        if len(trace) > 3:
            tiges.append(trace)
    return tiges, pos, rot, ech, tei


def courbes(nom, col, tiges, mat, r):
    cu = bpy.data.curves.new(nom, "CURVE")
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution, cu.resolution_u = "3D", .0075, 1, 2
    for t in tiges:
        s = cu.splines.new("POLY")
        s.points.add(len(t) - 1)
        e = r.uniform(.6, 1.5)
        for i, (q, p) in enumerate(zip(s.points, t)):
            q.co, q.radius = (*p, 1), e * (1 - .65 * i / len(t))
    cu.materials.append(mat)
    o = bpy.data.objects.new(nom, cu)
    col.objects.link(o)
    return o


# fleurs : (vue, a, b, nombre, écart m)
COQUELICOTS = [("h", 296, .10, 4, .07), ("h", 316, .22, 4, .08), ("h", 328, .02, 2, .05), ("h", 486, .24, 3, .06), ("h", 350, .52, 3, .07),
               ("h", 470, .50, 4, .09), ("f", 206, 188, 3, .05), ("f", 336, 44, 2, .06)]
CREMES = [("h", 342, .0, 4, .10), ("f", 362, 78, 5, .09), ("f", 334, 60, 4, .10), ("f", 384, 84, 3, .05), ("f", 478, 82, 3, .05), ("h", 270, .25, 3, .09), ("h", 516, .10, 3, .08), ("f", 535, 60, 2, .06),
          ("f", 388, 240, 2, .04), ("f", 484, 250, 2, .04), ("f", 216, 198, 3, .06), ("d", 400, 60, 3, .12), ("d", 470, 62, 3, .10), ("d", 340, 70, 3, .09),
          ("p", .45, 215, 2, .07), ("f", 610, 206, 2, .05)]
CLOCHES = [("f", 285, 56, 3, .06), ("d", 440, 66, 3, .06), ("d", 462, 98, 2, .05), ("d", 420, 62, 3, .06), ("d", 322, 66, 2, .05), ("h", 330, .40, 2, .07)]
GRAPPES = [(-1.76, .16), (-1.83, .24), (-1.69, .25)]  # (X, Y) au coude droit


def bouquet(surf, liste, r, emin, emax, vertical=.75):
    pos, rot, ech = [], [], []
    for vue, a, b, n, ec in liste:
        k = 0
        for _ in range(n * 6):
            if k == n:
                break
            g = r.normal(0, ec, 2)
            if vue == "h":
                t = surf.point(vue, a + g[0] * 120, b + g[1])
            elif vue == "p":
                t = surf.point(vue, a + g[0], b + g[1] * 120)
            else:
                t = surf.point(vue, a + g[0] * 120, b + g[1] * 120)
            if t is None or surf.libre(t[0]) < .9 or any(np.linalg.norm(t[0] - q) < .035 for q in pos):
                continue
            z = unit(np.array([0, 0, vertical]) + t[1] * (1 - vertical + .15) + r.normal(0, .14, 3) + [0, -.10, 0])
            pos.append(t[0])
            rot.append(repere(z, r.normal(size=3)))
            ech.append(r.uniform(emin, emax))
            k += 1
    return pos, rot, ech


def pousse(hd, cps, traces):
    r = np.random.default_rng(2026)
    col = bpy.data.collections.new("GOLEM_HD_VEGETATION")
    hd.children.link(col)
    bib = bpy.data.collections.new("GOLEM_HD_MODELES")  # modèles instanciés : hors de la scène, gardés dans le fichier
    bib.use_fake_user = True
    c = {n: biblio("MOD_" + n, bib) for n in ("touffes", "rameaux", "peignes", "feuilles", "frondes", "coquelicots", "cremes", "campanules", "grappes")}
    m_mousse = feuillage("MAT_mousse", "#2E3A0E", "#75801C", "#B9B534", "#8A4E28", .95, .26)
    m_lierre = feuillage("MAT_lierre", "#33501A", "#4E6A20", "#78882E", "#7A3B22", .58, .14, "#8FA648")
    m_foug = feuillage("MAT_fougere", "#41621A", "#6F8C26", "#9CA836", None, .6, .22)
    from matieres import simple
    mats = {"tige": simple("MAT_tige_fleur", "#4F6A24", .7), "rouge": simple("MAT_coquelicot", "#C02A12", .6), "noir": simple("MAT_coeur_sombre", "#1C1414", .8),
            "creme": simple("MAT_creme", "#E3D3A4", .65), "jaune": simple("MAT_coeur_jaune", "#D9A52A", .7), "rose": simple("MAT_coeur_rose", "#C9707A", .7),
            "violet": simple("MAT_campanule", "#6A5BC0", .55)}
    touffes(c["touffes"], m_mousse, r)
    rameaux(c["rameaux"], m_mousse, r)
    peignes(c["peignes"], m_mousse, r)
    feuilles(c["feuilles"], m_lierre, r)
    fronde(c["frondes"], m_foug, r)
    fleurs(c["coquelicots"], c["cremes"], c["campanules"], c["grappes"], mats, r)

    p, q, e, crete, rousse = coque(cps, traces)
    me = asm.maillage("MOUSSE_coque", p, q)
    me.attributes.new("pousse", "FLOAT", "POINT").data.foreach_set("value", e.astype(F))
    me.attributes.new("crete", "FLOAT", "POINT").data.foreach_set("value", crete.astype(F))
    me.attributes.new("roux", "FLOAT", "POINT").data.foreach_set("value", rousse.astype(F))
    me.materials.append(mat_coque())
    me.polygons.foreach_set("use_smooth", np.ones(len(q), bool))
    o = bpy.data.objects.new("MOUSSE_coque", me)
    col.objects.link(o)
    n = asm.normales(me)
    bpy.context.view_layer.update()
    surf = Surface(traces)
    # rameaux : couchés dans le sens de la pente, plus nombreux au bord du manteau
    a = p[q]
    aire = np.linalg.norm(np.cross(a[:, 2] - a[:, 0], a[:, 3] - a[:, 1]), axis=1) / 2
    ef, nf = e[q].mean(1), unit_lignes(n[q].mean(1))
    poids = aire * np.where(ef > .25, 1, 0) * (1 + 2.2 * (ef < .95))
    nb = int(aire[ef > .25].sum() * 260)
    ch = r.choice(len(q), nb, p=poids / poids.sum())
    w = r.dirichlet(np.ones(4), nb)
    pr = (a[ch] * w[..., None]).sum(1)
    roux = bruit(pr.astype(F), 5, 91) > .30
    rr = [repere(nf[i] + r.normal(0, .25, 3), np.array([0, 0, -1.0]) - .15 * nf[i] + r.normal(0, .45, 3)) for i in ch]
    instances("MOUSSE_rameaux", col, c["rameaux"], pr + nf[ch] * .004, rr, np.where(ef[ch] < .95, r.uniform(.8, 1.45, nb), r.uniform(.6, 1.2, nb)), np.where(roux & (r.random(nb) < .6), 1.5, r.random(nb)), graine=1)
    # velours : brins couchés dans le sens de la pente, plus longs sur la lèvre des bourrelets
    po = aire * np.clip(ef * 1.5 - .2, 0, 1)
    nb2 = int(po.sum() * 7500)
    ch = r.choice(len(q), nb2, p=po / po.sum())
    w = r.dirichlet(np.ones(4), nb2)
    pr = (a[ch] * w[..., None]).sum(1)
    cf, xf = crete[q].mean(1)[ch], rousse[q].mean(1)[ch]
    dd = descente(pr, nf[ch], r)
    rr = [repere(nf[k] + v[:3], d + v[3:]) for k, d, v in zip(ch, dd, r.normal(0, .17, (nb2, 6)))]
    t = np.where(r.random(nb2) < xf * .75, 1.5, np.clip(-.10 + 1.25 * cf + r.normal(0, .16, nb2), 0, 1))
    instances("MOUSSE_velours", col, c["peignes"], pr, rr, r.uniform(.75, 1.25, nb2) * (1 + .55 * (cf > .55)), t, graine=6)
    # frange : longs brins qui pendent au bord bas du manteau et des coussins
    bord = aire * ((ef > .08) & (ef < .85) & (nf[:, 2] < .55))
    nb3 = int(bord.sum() * 1500)
    ch = r.choice(len(q), nb3, p=bord / bord.sum())
    pr = a[ch].mean(1) + r.normal(0, .006, (nb3, 3))
    rr = [repere(nf[k] + v[:3], np.array([0, 0, -1.0]) + .12 * nf[k] + v[3:]) for k, v in zip(ch, r.normal(0, .16, (nb3, 6)))]
    ok = np.array([surf.libre(x) > .9 for x in pr])
    instances("MOUSSE_frange", col, c["peignes"], pr[ok], [x for x, y in zip(rr, ok) if y], r.uniform(1.4, 3.0, ok.sum()), np.where(r.random(ok.sum()) < .14, 1.5, r.uniform(.2, 1, ok.sum())), graine=7)
    print("VELOURS", nb2, "FRANGE", int(ok.sum()))
    print("COQUE", len(p), "sommets", round(float(aire[ef > .1].sum()), 2), "m2 ; RAMEAUX", nb)

    ti, pl, rl, el, tl = lierre(surf, r)
    courbes("LIERRE_tiges", col, ti, simple("MAT_tige_lierre", "#5A3222", .8), r)
    instances("LIERRE_feuilles", col, c["feuilles"], pl, rl, el, tl, graine=2)
    print("LIERRE", len(ti), "tiges", len(pl), "feuilles")

    # fougère : un seul pied, entre les pectoraux
    b = surf.point("f", 366, 160)
    pf, rf, ef2 = [], [], []
    for ang, l in ((118, .33), (72, .22), (44, .33), (4, .30), (-48, .24), (-88, .34), (-122, .32), (176, .29)):
        a2 = np.radians(ang + r.normal(0, 5))
        d = np.array([np.cos(a2), -.42, np.sin(a2)])
        pf.append(b[0] + b[1] * .01)
        rf.append(repere(np.array([0, -1.0, .25]) - .0 * d, d))
        ef2.append(l)
    instances("FOUGERE_pied", col, c["frondes"], pf, rf, ef2, idx=[1, 2, 0, 0, 2, 2, 2, 1], graine=3)

    tot = 0
    for nom, li, cle, e0, e1, v in (("FLEURS_coquelicots", COQUELICOTS, "coquelicots", .75, 1.05, .7), ("FLEURS_cremes", CREMES, "cremes", .95, 1.35, .40),
                                    ("FLEURS_campanules", CLOCHES, "campanules", .9, 1.3, .6)):
        po, ro, ec = bouquet(surf, li, r, e0, e1, v)
        instances(nom, col, c[cle], po, ro, ec, graine=4)
        tot += len(po)
    po, ro = [], []
    for x, y in GRAPPES:
        t = surf.rayon((x, y, 2.75), (0, 0, -1))
        po.append(t[0])
        ro.append(repere(np.array([-.18, -.10, 1]) + r.normal(0, .08, 3), r.normal(size=3)))
    instances("FLEURS_grappe_coude", col, c["grappes"], po, ro, [1.05, .95, .85], idx=[0, 1, 2], graine=5)
    print("FLEURS", tot + len(po))
    seme(o, c["touffes"], 700, .7, 1.4, 11)


def unit_lignes(v):
    return v / np.maximum(np.linalg.norm(v, axis=1), 1e-9)[:, None]
