"""Vache, étape 1 : maillages fin et de jeu, dépliage, puis cartes de travail (position, normale, relief, occlusion, matière).

blender -b --factory-startup --python construit.py -- <dossier> [taille]
Écrit vache_base.blend et cartes.npz ; peinture.py en tire les textures, jeu.py le fichier du jeu.
"""
import hashlib
import os
import sys
import time

import bmesh
import bpy
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [ICI, os.path.join(ICI, "../../animaux/blender")]
import anatomie as an  # noqa: E402
import champ as ch  # noqa: E402
import pieces  # noqa: E402

F = np.float32
a = sys.argv[sys.argv.index("--") + 1:]
SORTIE, TAILLE = os.path.abspath(a[0]), int(a[1]) if len(a) > 1 else 2048
PEAU = 13500  # triangles de la peau
MATIERES = ["peau", "oeil", "corne", "sabot", "cuir", "laiton", "tache", "poil"]
# triangles de jeu et densité de texture de chaque pièce
PIECES = dict(cornes=(900, 1.0), sabots=(2400, .8), collier=(1100, 1.0), boucle=(420, .8), cloche=(1300, .9), houppe=(1000, .7), toupet=(1500, .8))
os.makedirs(SORTIE, exist_ok=True)
T0 = time.time()
sc = bpy.context.scene


def dit(*x):
    print("VACHE %4.0f s" % (time.time() - T0), *x, flush=True)


def objet(nom, p, faces, mat):
    me = bpy.data.meshes.new(nom)
    p = np.asarray(p, float)
    me.from_pydata(np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1).tolist(), [], [tuple(int(i) for i in f) for f in faces])
    me.validate()
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    o = bpy.data.objects.new(nom, me)
    sc.collection.objects.link(o)
    at = me.attributes.new("matiere", "FLOAT", "FACE")
    at.data.foreach_set("value", [MATIERES.index(mat)] * len(me.polygons))
    return o


def choisit(objs, actif=None):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = actif or objs[0]


def allege(o, cible):
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    choisit([o])
    if n > cible:
        m = o.modifiers.new("d", "DECIMATE")
        m.ratio, m.use_collapse_triangulate = cible / n, True
        if o.name.startswith("peau"):
            # pas d'allègement symétrique : il replie des triangles au milieu du corps (queue, fanon)
            g = o.vertex_groups.new(name="fin")  # visage : plus de triangles
            p = np.empty(len(o.data.vertices) * 3, F)
            o.data.vertices.foreach_get("co", p)
            p = p.reshape(-1, 3)[:, [0, 2, 1]] * (1, 1, -1)
            w = 1 - .55 * (tete(p) > 0) - .40 * (np.linalg.norm(np.abs(p) * (1, 1, 1) - an.OEIL, axis=1) < .055)
            for k in np.unique(w):
                g.add(np.flatnonzero(w == k).tolist(), float(k), "REPLACE")
            m.vertex_group, m.vertex_group_factor = "fin", .8
    else:
        o.modifiers.new("t", "TRIANGULATE")
    bpy.ops.object.modifier_apply(modifier=o.modifiers[0].name)
    if "fin" in o.vertex_groups:
        o.vertex_groups.remove(o.vertex_groups["fin"])


def tete(p):
    """Distance au plan du collier (+ : côté tête), près du cou et de la tête seulement."""
    return np.where(p[:, 2] > .2, (p - pieces.COL) @ pieces.AXE, -1)


for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)

# ---- maillages ----
cle = hashlib.md5(b"".join(open(os.path.join(ICI, n), "rb").read() for n in ("../../animaux/blender/champ.py", "anatomie.py"))).hexdigest()
cache = os.path.join(SORTIE, "peau_fine.npz")
if os.path.exists(cache) and str(np.load(cache)["cle"]) == cle:
    d = np.load(cache)
    p, q = d["p"], d["q"]
else:
    p, q = ch.maille(an.FORMES, an.BAS, an.HAUT, .0027, an.deforme)
    q = np.asarray(q)
    # OpenVDB tourne parfois ses faces vers l'intérieur : volume signé
    if (np.cross(p[q[:, 1]] - p[q[:, 0]], p[q[:, 2]] - p[q[:, 0]]) * p[q[:, 0]]).sum() < 0:
        q = q[:, ::-1]
    np.savez(cache, p=p, q=q, cle=cle)
hd = [objet("peau_hd", p, q, "peau")]
dit("peau fine", len(p))
# œil : bille complète, dont seule la face visible sert
u, v = np.meshgrid(np.linspace(0, np.pi * .62, 14), np.arange(28) * 2 * np.pi / 28, indexing="ij")
bille = an.OEIL + an.RAYON * (np.cos(u)[..., None] * an.REGARD + np.sin(u)[..., None] * (np.cos(v)[..., None] * an.DEHORS + np.sin(v)[..., None] * an.HAUT_OEIL))
bille = bille.reshape(-1, 3)
fb = [(i * 28 + j, (i + 1) * 28 + j, (i + 1) * 28 + (j + 1) % 28, i * 28 + (j + 1) % 28) for i in range(13) for j in range(28)]
s = np.cross(bille[fb[90][1]] - bille[fb[90][0]], bille[fb[90][2]] - bille[fb[90][0]]) @ (bille[fb[90][0]] - an.OEIL)
fb = fb if s > 0 else [f[::-1] for f in fb]
yeux = pieces.assemble([(bille, fb), (bille * (-1, 1, 1), [f[::-1] for f in fb])])
hd.append(objet("yeux_hd", *yeux, "oeil"))
for nom, (vv, ff, m) in pieces.toutes().items():
    hd.append(objet(nom + "_hd", vv, ff, m))
bas = []
for o in hd:
    c = o.copy()
    c.data = o.data.copy()
    c.name = o.name[:-3]
    sc.collection.objects.link(c)
    # normales sortantes partout
    choisit([c])
    for w in (c, o) if o.name != "peau_hd" else ():
        bm = bmesh.new()
        bm.from_mesh(w.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        if w.name[:4] != "yeux":
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(w.data)
        bm.free()
    allege(c, PEAU if c.name == "peau" else 1500 if c.name == "yeux" else PIECES[c.name][0])
    bas.append(c)
dit("jeu :", {o.name: len(o.data.polygons) for o in bas}, sum(len(o.data.polygons) for o in bas))

# ---- dépliage : la tête séparée du corps au collier (couture cachée), plus de détail au visage ----
peau = bas[0]
bm = bmesh.new()
bm.from_mesh(peau.data)
nv = bm.verts
cote = {v: tete(np.array([[v.co.x, v.co.z, -v.co.y]]))[0] > 0 for v in nv}
for e in bm.edges:
    f = [sum(cote[v] for v in g.verts) > 1 for g in e.link_faces]
    e.seam = bool(len(f) == 2 and f[0] != f[1])
bm.to_mesh(peau.data)
bm.free()
for o in bas:
    choisit([o])
    o.data.uv_layers.new(name="UVMap")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=np.radians(58), island_margin=.002, area_weight=.3)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    # densité : longueur dans la texture par mètre, ramenée à la même pour tous
    me = o.data
    uv = np.empty(len(me.loops) * 2, F)
    me.uv_layers[0].data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 3, 2)
    co = np.array([v.co for v in me.vertices])[np.array([t.vertices for t in me.polygons])]
    aire = np.linalg.norm(np.cross(co[:, 1] - co[:, 0], co[:, 2] - co[:, 0]), axis=1).sum()
    d1, d2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    k = np.sqrt(aire / np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum())
    if o.name == "peau":
        # îlots par union des faces qui partagent une arête et ses UV
        idx = np.array([t.vertices for t in me.polygons])
        par = np.arange(len(idx))

        def racine(i):
            while par[i] != i:
                par[i] = par[par[i]]
                i = par[i]
            return i
        vus = {}
        for i, t in enumerate(idx):
            for j in range(3):
                cle = tuple(sorted(((int(t[j]), *np.round(uv[i, j], 5)), (int(t[(j + 1) % 3]), *np.round(uv[i, (j + 1) % 3], 5)))))
                if cle in vus:
                    par[racine(i)] = racine(vus[cle])
                vus[cle] = i
        r = np.array([racine(i) for i in range(len(idx))])
        cen = co.mean(1)[:, [0, 2, 1]] * (1, 1, -1)
        t = tete(cen) > 0
        for i in np.unique(r):
            g = r == i
            uv[g] *= k * (1.75 if t[g].mean() > .5 else 1)
    else:
        uv *= k * (1.5 if o.name == "yeux" else PIECES[o.name][1])
    me.uv_layers[0].data.foreach_set("uv", uv.ravel())
choisit(bas)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.select_all(action="SELECT")
bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method="FRACTION", margin=.0022, shape_method="CONCAVE")
bpy.ops.object.mode_set(mode="OBJECT")
dit("dépliage fait")

# ---- cuisson ----
sc.render.engine = "CYCLES"
pr = bpy.context.preferences.addons["cycles"].preferences
pr.compute_device_type = "METAL"
pr.get_devices()
for d in pr.devices:
    d.use = True
sc.cycles.device = "GPU"
sc.render.bake.margin = 0


def matiere_de_cuisson(nom, source):
    """Émission d'une valeur de géométrie (position, normale) ou d'un attribut."""
    m = bpy.data.materials.new("cuit_" + nom)
    m.use_nodes = True
    m.cycles.emission_sampling = "NONE"
    t = m.node_tree
    t.nodes.clear()
    em, so, im = (t.nodes.new(n) for n in ("ShaderNodeEmission", "ShaderNodeOutputMaterial", "ShaderNodeTexImage"))
    t.links.new(em.outputs[0], so.inputs[0])
    im.image = bpy.data.images.new("c_" + nom, TAILLE, TAILLE, alpha=True, float_buffer=True)
    im.image.colorspace_settings.name = "Non-Color"
    im.image.generated_color = (0, 0, 0, 0)
    t.nodes.active = im
    if source == "attribut":
        n = t.nodes.new("ShaderNodeAttribute")
        n.attribute_name = "matiere"
        t.links.new(n.outputs["Fac"], em.inputs[0])
    elif source:
        n = t.nodes.new("ShaderNodeNewGeometry")
        t.links.new(n.outputs[source], em.inputs[0])
    return m, im.image


def pose(objs, m):
    for o in objs:
        o.data.materials.clear()
        o.data.materials.append(m)


cartes = {}
gris = bpy.data.materials.new("gris")
pose(hd, gris)
for o in hd:
    o.hide_render = True


def lit(im):
    r = np.empty(TAILLE * TAILLE * 4, F)
    im.pixels.foreach_get(r)
    return r.reshape(TAILLE, TAILLE, 4)


for nom, src in (("position", "Position"), ("normale", "Normal"), ("matiere", "attribut")):
    m, im = matiere_de_cuisson(nom, src)
    pose(bas, m)
    choisit(bas)
    sc.cycles.samples = 1
    bpy.ops.object.bake(type="EMIT", use_clear=False, margin=0)
    cartes[nom] = lit(im)
    dit(nom)
m, im = matiere_de_cuisson("relief", None)
pose(bas, m)
sc.cycles.samples = 4
for o, h in zip(bas, hd):  # chaque pièce depuis sa version fine
    for k in hd:
        k.hide_render = k is not h
    choisit([h, o], o)
    bpy.ops.object.bake(type="NORMAL", use_selected_to_active=True, use_clear=False, cage_extrusion=.004 if o.name != "peau" else .010,
                        max_ray_distance=.012 if o.name != "peau" else .025, margin=0)
cartes["relief"] = lit(im)
dit("relief")
for k in hd:
    k.hide_render = True
m, im = matiere_de_cuisson("occlusion", None)
pose(bas, m)
w = bpy.data.worlds.new("m")
sc.world = w
w.light_settings.distance = .22
sc.cycles.samples = 48
choisit(bas)
bpy.ops.object.bake(type="AO", use_clear=False, margin=0)
cartes["occlusion"] = lit(im)
dit("occlusion")
P = cartes["position"]
np.savez(os.path.join(SORTIE, "cartes.npz"), position=P[..., [0, 2, 1]] * np.array([1, 1, -1], F), normale=cartes["normale"][..., [0, 2, 1]] * np.array([1, 1, -1], F),
         couvert=P[..., 3] > .5, matiere=np.round(cartes["matiere"][..., 0]).astype(np.int8), relief=cartes["relief"][..., :3].astype(np.float16),
         occlusion=cartes["occlusion"][..., 0].astype(np.float16))
for o in hd:
    bpy.data.objects.remove(o)
for i in list(bpy.data.images):
    bpy.data.images.remove(i)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SORTIE, "vache_base.blend"))
dit("couverture", round(float((P[..., 3] > .5).mean()), 3))
