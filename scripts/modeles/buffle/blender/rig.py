"""Buffle, squelette et export : 32 os, poids calculés d'après l'os de sculpture et la place de chaque sommet.

Usage : b.sh rig.py   (lit captures/blender/buffle/jeu/buffle_jeu.blend, écrit public/modeles/buffle.glb)
La hache est tenue par l'os « arme », enfant de la main droite. Deux têtes suivent le même os : le jeu montre l'une ou l'autre.
"""
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from champ import F, SORTIE, carrure  # noqa: E402
from cotes import CHEVILLE, COUDE, EPAULE, GENOU, HANCHE, POIGNET, POING  # noqa: E402

D = os.path.join(SORTIE, "jeu")
GLB = os.path.abspath(os.path.join(SORTIE, "..", "..", "..", "public", "modeles", "buffle.glb"))
bpy.ops.wm.open_mainfile(filepath=os.path.join(D, "buffle_jeu.blend"))
sc = bpy.context.scene
M = np.array([-1, 1, 1.])


def j(p, os_):
    """Articulation des cotes de sculpture → modèle à sa carrure."""
    return carrure({"v": np.array([p], float), "os": os_, "nom": ""})["v"][0].astype(float)


ep, co, po, pg = j(EPAULE, "bras_G"), j(COUDE, "avantbras_G"), j(POIGNET, "avantbras_G"), j(POING, "main_G")
ha, ge, ch = j(HANCHE, "cuisse_G"), j(GENOU, "tibia_G"), j(CHEVILLE, "pied_G")
nuque = (np.array([0, .05, 2.18]) + [0, -.070, -.008 + .155]) * 1.08
OS = [("racine", None, (0, 0, 0), (0, 0, .2)), ("bassin", "racine", (0, .02, 1.34), (0, .02, 1.56)), ("torse", "bassin", (0, .03, 1.58), (0, .04, 1.9)),
      ("poitrine", "torse", (0, .05, 1.94), (0, .06, 2.4)), ("tete", "poitrine", nuque, nuque + [0, -.1, .4])]
for c, m in (("D", M), ("G", np.ones(3))):
    OS += [("epaule_" + c, "poitrine", np.array([.20, .05, ep[2] + .02]) * m, ep * m), ("bras_" + c, "epaule_" + c, ep * m, co * m), ("avantbras_" + c, "bras_" + c, co * m, po * m),
           ("main_" + c, "avantbras_" + c, po * m, pg * m), ("cuisse_" + c, "bassin", ha * m, ge * m), ("tibia_" + c, "cuisse_" + c, ge * m, ch * m),
           ("pied_" + c, "tibia_" + c, ch * m, ch * m + [0, -.25, -.22])]
CAPE_Z = (2.34, 1.86, 1.34, .82, .24)
for c, x in (("D", -.42), ("G", .20)):
    for i in range(4):
        OS.append((f"cape{i}_{c}", f"cape{i - 1}_{c}" if i else "poitrine", (x, .46, CAPE_Z[i]), (x, .48, CAPE_Z[i + 1])))
TAB_Z = (1.52, 1.18, .82, .40)
for i in range(3):
    OS.append((f"tablier{i}", f"tablier{i - 1}" if i else "bassin", (.02, -.40, TAB_Z[i]), (.02, -.42, TAB_Z[i + 1])))
arme = j(POING * M, "arme")
OS.append(("arme", "main_D", arme, arme + np.array([.66, -.69, -.29]) * .5))
NOMS = [o[0] for o in OS]
I = {n: i for i, n in enumerate(NOMS)}
lisse = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

arm = bpy.data.objects.new("buffle_squelette", bpy.data.armatures.new("buffle_squelette"))
sc.collection.objects.link(arm)
bpy.context.view_layer.update()
for o in bpy.context.view_layer.objects:
    o.select_set(o == arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="EDIT")
for n, par, a, b in OS:
    e = arm.data.edit_bones.new(n)
    e.head, e.tail = Vector(a), Vector(b)
    if par:
        e.parent = arm.data.edit_bones[par]
bpy.ops.object.mode_set(mode="OBJECT")


def poids(nom, os_, v):
    """Poids (n × os) d'une pièce."""
    w = np.zeros((len(v), len(OS)))
    x, y, z = v.T
    c = os_[-1] if os_[-2:] in ("_D", "_G") else ("D" if nom.endswith("_D") else "G")
    m = M if c == "D" else np.ones(3)

    def met(n, k):
        w[:, I[n]] += k

    def long(a, b):  # abscisse le long de l'os, 0 à 1
        a, d = a * m, (b - a) * m
        return (v - a) @ d / (d @ d)

    base = os_[:-2] if os_[-2:] in ("_D", "_G") else os_
    if base in ("tete", "machoire"):
        met("tete", 1)
    elif base == "arme":
        met("arme", 1)
    elif base == "tronc":
        a, b = lisse(1.44, 1.70, z), lisse(1.80, 2.08, z)
        met("bassin", 1 - a), met("torse", a * (1 - b)), met("poitrine", a * b)
        if nom in ("perles", "bagues", "bronze_collier", "crocs", "echarpe_haut"):
            w[:] = 0
            met("poitrine", 1)
        if nom in ("torse", "poil_torse"):
            k = .7 * lisse(2.42, 2.70, z) * lisse(.40, .20, np.abs(x))
            w *= (1 - k)[:, None]
            met("tete", k)
        if nom in ("chemise", "gilet", "torse", "poil_torse"):
            for q, s in (("D", -1), ("G", 1)):
                k = .6 * lisse(.38, .62, s * x) * lisse(1.85, 2.05, z)
                w *= (1 - k)[:, None]
                met("epaule_" + q, k)
    elif base == "epaule":
        s = np.abs(x)
        a, b = lisse(.18, .42, s), .45 * lisse(.50, .85, s) * lisse(2.5, 2.2, z)
        met("poitrine", 1 - a), met("epaule_" + c, a * (1 - b)), met("bras_" + c, a * b)
    elif base == "bras":
        t, u = long(ep, co), long(co, po)
        a, b = lisse(-.12, .30, t), lisse(-.20, .22, u)
        met("epaule_" + c, 1 - a), met("bras_" + c, a * (1 - b)), met("avantbras_" + c, a * b)
    elif base in ("avantbras", "main"):
        u = long(co, po)
        a, b = lisse(-.22, .20, u), lisse(.84, 1.10, u)
        if nom.startswith(("sangle", "brassard")):
            b = b * 0
        met("bras_" + c, 1 - a), met("avantbras_" + c, a * (1 - b)), met("main_" + c, a * b)
    elif base in ("tibia", "pied"):
        a = lisse(ch[2] - .03, ch[2] + .08, z) if base == "pied" else np.ones(len(v))
        met("tibia_" + c, a), met("pied_" + c, 1 - a)
    elif nom == "pantalon":
        h, k, g = lisse(ha[2] + .12, ha[2] - .16, z), lisse(ge[2] + .12, ge[2] - .12, z), lisse(-.07, .07, x)
        met("bassin", 1 - h)
        for q, s in (("D", 1 - g), ("G", g)):
            met("cuisse_" + q, h * (1 - k) * s), met("tibia_" + q, h * k * s)
    elif base == "cape":
        haut = lisse(2.42, 2.22, z)
        met("poitrine", 1 - haut)
        g = lisse(-.45, .23, x)
        for q, s in (("D", 1 - g), ("G", g)):
            r = haut * s
            for i in range(4):
                k = lisse(CAPE_Z[i + 1] + .13, CAPE_Z[i + 1] - .13, z) if i < 3 else np.zeros(len(v))
                met(f"cape{i}_{q}", r * (1 - k))
                r = r * k
    elif nom == "tablier" or nom in ("pan0", "pan1"):
        r = lisse(1.56, 1.44, z)
        met("bassin", 1 - r)
        for i in range(3):
            k = lisse(TAB_Z[i + 1] + .10, TAB_Z[i + 1] - .10, z) if i < 2 else np.zeros(len(v))
            met(f"tablier{i}", r * (1 - k))
            r = r * k
    elif base == "jupe" or nom.startswith(("pan", "laniere", "crochet")):
        q = "D" if nom.startswith(("pan", "laniere", "crochet")) else c
        s = -x if q == "D" else x
        k = lisse(1.52, .95, z) * (.40 + .45 * lisse(.25, -.15, y)) * lisse(-.02, .16, s)
        met("bassin", 1 - k), met("cuisse_" + q, k)
    else:
        met("bassin", 1)
        print("RIG bassin :", nom, os_)
    return w


def pose_poids(o, w):
    w = np.where(w < np.sort(w, 1)[:, -4:-3], 0, w)
    w[w < .02] = 0
    w /= w.sum(1, keepdims=True)
    for k, n in enumerate(NOMS):
        g = o.vertex_groups.new(name=n)
        i = np.flatnonzero(w[:, k] > 0)
        r = w[i, k].round(2)
        for x in np.unique(r[r > 0]):
            g.add(i[r == x].tolist(), float(x), "REPLACE")
    o.parent = arm
    o.modifiers.new("Squelette", "ARMATURE").object = arm


def points(me):
    p = np.empty(len(me.vertices) * 3, F)
    me.vertices.foreach_get("co", p)
    return p.reshape(-1, 3).astype(float)


table = [t.split("|") for t in sc["pieces"]]
P, W = [], []
objs = [bpy.data.objects["buffle_" + g] for g in ("corps", "tete", "cri", "loin")]


def silhouette():
    """Vue lointaine et ombre : corps et tête sans les mèches, 9 000 triangles."""
    fins = ("poil_", "frange", "criniere", "barbiche", "bagues", "bronze_", "crocs", "sangle", "boucles", "dents", "langue", "oeil", "lien", "ligature", "corde", "pan0", "pan1", "pan2", "pan3",
            "laniere", "crochet", "ongles", "chemise", "ceinture0", "ceinture2")
    menus = {i for i, t in enumerate(table) if t[0].startswith(fins)}
    cp = []
    for o in objs[:2]:
        c = bpy.data.objects.new("tmp", o.data.copy())
        sc.collection.objects.link(c)
        bm = bmesh.new()
        bm.from_mesh(c.data)
        k = bm.verts.layers.int["piece"]
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v[k] in menus], context="VERTS")
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.028)
        bm.to_mesh(c.data)
        bm.free()
        cp.append(c)
    bpy.context.view_layer.update()
    for o in bpy.context.view_layer.objects:
        o.select_set(o in cp)
    bpy.context.view_layer.objects.active = cp[0]
    bpy.ops.object.join()
    d = cp[0].modifiers.new("d", "DECIMATE")
    d.ratio, d.use_collapse_triangulate = 9000 / len(cp[0].data.polygons), True
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(cp[0].evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(cp[0])
    objs[3].data = me
    me.name = "buffle_loin"


silhouette()
for o in objs[:3]:
    me = o.data
    v = points(me)
    q = np.empty(len(v), np.int32)
    me.attributes["piece"].data.foreach_get("value", q)
    w = np.zeros((len(v), len(OS)))
    for n in np.unique(q):
        w[q == n] = poids(*table[n], v[q == n])
    assert np.allclose(w.sum(1), 1), o.name
    me.attributes.remove(me.attributes["piece"])
    pose_poids(o, w)
    if o.name != "buffle_cri":
        P.append(v), W.append(w)
P, W = np.concatenate(P), np.concatenate(W)
kd = KDTree(len(P))
for i, p in enumerate(P):
    kd.insert(p, i)
kd.balance()
me = objs[3].data
if "piece" in me.attributes:
    me.attributes.remove(me.attributes["piece"])
pose_poids(objs[3], W[[kd.find(p)[1] for p in points(me)]])

for o in bpy.context.view_layer.objects:
    o.select_set(o in objs + [arm])
bpy.ops.export_scene.gltf(filepath=GLB, export_format="GLB", use_selection=True, export_apply=False, export_yup=True, export_image_format="WEBP", export_image_quality=88,
                          export_vertex_color="NONE", export_animations=False, export_skins=True, export_morph=False)
print("RIG", round(os.path.getsize(GLB) / 1e6, 2), "Mo,", len(OS), "os ;", {o.name: len(o.data.polygons) for o in objs})
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(D, "buffle_rig.blend"), compress=True)
