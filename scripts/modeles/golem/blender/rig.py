"""Golem, squelette et export : chaque pierre suit un seul os (elle ne se déforme pas), la mousse, les plantes et le
noyau sombre sont partagés entre les os voisins.

Usage : blender --background etape8/golem_08_jeu.blend --python rig.py -- <dossier de travail> <sortie.glb>
"""
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atelier as at  # noqa: E402
import champ  # noqa: E402
from cotes import BLOCS  # noqa: E402

F = np.float32
SORTIE, GLB = (os.path.abspath(x) for x in sys.argv[sys.argv.index("--") + 1:][:2])
sc = bpy.context.scene


def pt(x, y, prof):
    """Pixels de la vue de face et profondeur (m) → point du modèle."""
    a, b = champ.px(x, y)
    return Vector((a, prof, b))


# os : (nom, parent, articulation, bout, préfixes des blocs portés) ; D : droite du golem, en −X
OS = [
    ("racine", None, pt(412, 488, .1), pt(412, 452, .1), ()),
    ("bassin", "racine", pt(412, 262, .10), pt(412, 226, .10), ("bassin", "hanche")),
    ("torse", "bassin", pt(412, 224, .10), pt(412, 178, .12), ("abdo", "lombaire", "flanc", "colonne_2", "dorsal_D")),
    ("poitrine", "torse", pt(412, 178, .12), pt(414, 98, .10), ("noyau_torse", "pec", "dos_haut", "omoplate", "colonne_1", "dorsal_ext", "trapeze", "bosse")),
    ("tete", "poitrine", pt(417, 84, -.12), pt(417, 14, -.20), ("crane", "visage", "nez")),
    ("epaule_D", "poitrine", pt(332, 112, .20), pt(284, 150, .24), ("epaule_D", "epaule_arriere_D")),
    ("bras_D", "epaule_D", pt(284, 164, .24), pt(264, 212, .26), ("bras_D",)),
    ("avant_bras_D", "bras_D", pt(264, 214, .26), pt(218, 300, .26), ("avant_bras_D",)),
    ("main_D", "avant_bras_D", pt(216, 304, .26), pt(208, 356, .26), ("main_D", "poignet_D")),
    ("epaule_G", "poitrine", pt(508, 112, .18), pt(540, 156, .18), ("epaule_G", "epaule_externe_G")),
    ("bras_G", "epaule_G", pt(534, 170, .20), pt(556, 220, .24), ("bras_G",)),
    ("avant_bras_G", "bras_G", pt(556, 222, .24), pt(612, 298, .24), ("avant_bras_G",)),
    ("main_G", "avant_bras_G", pt(614, 302, .22), pt(614, 344, .22), ("main_G",)),
    ("cuisse_D", "bassin", pt(374, 262, .08), pt(354, 336, .02), ("cuisse_D",)),
    ("tibia_D", "cuisse_D", pt(354, 338, .02), pt(334, 428, .08), ("genou_D", "genou_bas_D", "tibia_D")),
    ("pied_D", "tibia_D", pt(334, 432, .10), pt(328, 474, -.50), ("pied_D", "talon_D", "talon_ext_D", "orteil_D")),
    ("cuisse_G", "bassin", pt(458, 268, .06), pt(482, 340, .02), ("cuisse_G",)),
    ("tibia_G", "cuisse_G", pt(482, 342, .02), pt(494, 428, .08), ("genou_G", "tibia_G")),
    ("pied_G", "tibia_G", pt(494, 432, .10), pt(502, 474, -.50), ("pied_G", "talon_G", "talon_ext_G", "orteil_G")),
]
DOIGTS = {"D": (("pouce", ("pouce_D1",), ("pouce_D2",)), ("index", ("doigt_D11",), ("doigt_D12",)), ("majeur", ("doigt_D21", "doigt_D41"), ("doigt_D22", "doigt_D31")),
                ("annulaire", ("doigt_D33",), ("doigt_D32",)), ("petit", ("doigt_D43",), ("doigt_D42",))),
          "G": (("pouce", ("pouce_G0", "pouce_G1"), ("pouce_G2",)), ("index", ("doigt_G11",), ("doigt_G12",)), ("majeur", ("doigt_G21",), ("doigt_G22",)),
                ("annulaire", ("doigt_G31",), ("doigt_G32",)), ("petit", ("doigt_G41",), ("doigt_G42",)))}
cps = champ.corps(at.CALAGE)
noms = [b[0] for b in BLOCS]


def haut_bas(blocs):
    c = np.mean([cps[b][0] for b in blocs], 0)
    z = max(cps[b][0][2] + cps[b][3][:, 2].max() for b in blocs)
    return Vector((c[0], c[1], z - .03)), Vector(c)


for cote, li in DOIGTS.items():
    for nom, base, bout in li:
        (a, _), (b, c) = haut_bas(base), haut_bas(bout)
        OS.append((f"{nom}1_{cote}", "main_" + cote, a, b, base))
        OS.append((f"{nom}2_{cote}", f"{nom}1_{cote}", b, b + (c - b) * 2, bout))
OSNOMS = [o[0] for o in OS]


def os_de(bloc):
    c = [(len(p), o[0]) for o in OS for p in o[4] if bloc == p or (bloc.startswith(p) and (p[-1] not in "0123456789"))]
    return max(c)[1]


osbloc = np.array([OSNOMS.index(os_de(n)) for n in noms])
for k, o in enumerate(OS):
    print("RIG", o[0], "<-", ", ".join(n for n, q in zip(noms, osbloc) if q == k))
TETE = OSNOMS.index("tete")

# ---- armature ----------------------------------------------------------------------------------------------------------
jeu = bpy.data.collections["GOLEM_JEU"]
arm = bpy.data.objects.new("golem_squelette", bpy.data.armatures.new("golem_squelette"))
jeu.objects.link(arm)
for o in bpy.context.view_layer.objects:
    o.select_set(False)
arm.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="EDIT")
for nom, parent, a, b, _ in OS:
    e = arm.data.edit_bones.new(nom)
    e.head, e.tail, e.use_deform = a, b, True
    if parent:
        e.parent = arm.data.edit_bones[parent]
bpy.ops.object.mode_set(mode="OBJECT")


# ---- poids -------------------------------------------------------------------------------------------------------------
def distances(p):
    """Distance signée de chaque point à chaque bloc."""
    d = np.empty((len(p), len(noms)), F)
    for k, n in enumerate(noms):
        c, nn, dd, _ = cps[n]
        d[:, k] = ((p - c) @ nn.T - dd).max(1)
    return d


def morceaux(me):
    """Numéro du morceau d'un seul tenant de chaque sommet."""
    e = np.empty(len(me.edges) * 2, np.int32)
    me.edges.foreach_get("vertices", e)
    e = e.reshape(-1, 2)
    m = np.arange(len(me.vertices))
    while True:
        n = m.copy()
        np.minimum.at(n, e[:, 0], m[e[:, 1]])
        np.minimum.at(n, e[:, 1], m[e[:, 0]])
        n = n[n]
        if (n == m).all():
            return np.unique(m, return_inverse=True)[1]
        m = n


def partage(d):
    """Poids doux (4 os au plus) d'après la distance aux blocs ; la tête, qui tourne seule, n'entraîne pas la mousse."""
    q = np.full((len(d), len(OS)), 9.0)
    for k in range(len(noms)):
        q[:, osbloc[k]] = np.minimum(q[:, osbloc[k]], d[:, k])
    q[:, TETE] = 9
    w = np.exp(-(np.maximum(q, -.04) - np.maximum(q, -.04).min(1, keepdims=True)) / .035)
    w[w < np.sort(w, 1)[:, -4:-3]] = 0
    w[w < .04] = 0
    return w / w.sum(1, keepdims=True)


def attache(o, pierre):
    me = o.data
    p = np.empty(len(me.vertices) * 3, F)
    me.vertices.foreach_get("co", p)
    p = p.reshape(-1, 3)
    m, d = morceaux(me), distances(p)
    nb = m.max() + 1
    cpt = np.bincount(m)
    moy = np.stack([np.bincount(m, np.abs(d[:, k])) / cpt for k in range(len(noms))], 1)
    etendue = np.zeros(nb)
    for a in range(3):
        lo, hi = np.full(nb, 9.0), np.full(nb, -9.0)
        np.minimum.at(lo, m, p[:, a]), np.maximum.at(hi, m, p[:, a])
        etendue = np.maximum(etendue, hi - lo)
    w = partage(d)
    if pierre:
        # une pierre colle à son bloc ; la mousse et le noyau, étalés sur plusieurs, en sont loin en moyenne
        raide = moy.min(1) < .05
        yeux = np.array([np.abs(p[m == k] - np.array([.05, -.5, 3.55])).max() < .25 if etendue[k] < .12 else False for k in range(nb)])
        choix = np.where(yeux, TETE, osbloc[moy.argmin(1)])
        raide |= yeux
        w[raide[m]] = np.eye(len(OS))[choix[m[raide[m]]]]
        print("RIG", o.name, nb, "morceaux, dont", int(raide.sum()), "pierres ; sommets de la tête", int((w[:, TETE] > .5).sum()))
    else:  # une feuille, un pétale ou un brin suit d'une pièce les os sous son centre
        c = np.stack([np.bincount(m, p[:, a]) / cpt for a in range(3)], 1).astype(F)
        petit = etendue < .25
        w = np.where(petit[m][:, None], partage(distances(c))[m], w)
        print("RIG", o.name, nb, "morceaux, dont", int(petit.sum()), "d'une pièce")
    if "cou" in me.attributes:  # la pierre du cou reste au torse
        est = np.empty(len(p), F)
        me.attributes["cou"].data.foreach_get("value", est)
        w[est > .5] = np.eye(len(OS))[OSNOMS.index("poitrine")]
        me.attributes.remove(me.attributes["cou"])
        print("RIG cou :", int((est > .5).sum()), "sommets ; tête", int((w[:, TETE] > .5).sum()))
    if "doublure" in me.attributes:  # celle du crâne et du visage : à la tête
        est = np.empty(len(p), F)
        me.attributes["doublure"].data.foreach_get("value", est)
        w[est > .5] = np.eye(len(OS))[TETE]
        me.attributes.remove(me.attributes["doublure"])
    assert np.allclose(w.sum(1), 1) and ((w > 0).sum(1) <= 4).all()
    o.vertex_groups.clear()
    for k, n in enumerate(OSNOMS):
        g = o.vertex_groups.new(name=n)
        i = np.flatnonzero(w[:, k] > 0)
        for v in np.unique(w[i, k].round(3)):
            g.add(i[w[i, k].round(3) == v].tolist(), float(v), "REPLACE")
    o.parent = arm
    o.modifiers.new("Squelette", "ARMATURE").object = arm


def cou(o, modele="lombaire_D"):
    """Pierre du cou, copie réduite d'un bloc lisse : elle ferme le creux que découvre la tête en tournant."""
    me = o.data
    p = np.empty(len(me.vertices) * 3, F)
    me.vertices.foreach_get("co", p)
    p = p.reshape(-1, 3)
    m, d = morceaux(me), np.abs(distances(p)[:, noms.index(modele)])
    cpt = np.bincount(m)
    k = np.argmin(np.where(cpt > 60, np.bincount(m, d) / cpt, 9))
    q = p[m == k]
    centre, demi = (q.min(0) + q.max(0)) / 2, (q.max(0) - q.min(0)) / 2
    c = o.copy()
    c.data = me.copy()
    jeu.objects.link(c)
    bm = bmesh.new()
    bm.from_mesh(c.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if m[v.index] != k], context="VERTS")
    but = np.array(pt(417, 68, -.13))
    for v in bm.verts:
        v.co = Vector(but + (np.array(v.co) - centre) / demi * (.21, .21, .2))
    bm.to_mesh(c.data)
    bm.free()
    for x, v in ((o, 0.0), (c, 1.0)):
        x.data.attributes.new("cou", "FLOAT", "POINT").data.foreach_set("value", np.full(len(x.data.vertices), v, F))
    for x in bpy.context.view_layer.objects:
        x.select_set(x in (o, c))
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.join()


objs = [bpy.data.objects[n] for n in ("golem_corps", "golem_plantes", "golem_loin")]
cou(objs[0])


def doublure(o):
    """jeu.py retire les faces enfouies, que la tête découvre en tournant (joue, nuque) : les polyèdres du crâne et du
    visage, rentrés sous la surface et derrière les yeux, montrent la matière de la joue restée visible (+X)."""
    me = o.data
    uv = me.uv_layers.active.data
    p = np.empty(len(me.vertices) * 3, F)
    me.vertices.foreach_get("co", p)
    p = p.reshape(-1, 3)
    m, d = morceaux(me), np.abs(distances(p)[:, noms.index("visage")])
    cpt = np.bincount(m)
    k = np.argmin(np.where(cpt > 600, np.bincount(m, d) / cpt, 9))
    faces = [f for f in me.polygons if m[f.vertices[0]] == k and f.normal.x > .6]
    yz = np.array([[(*p[me.loops[i].vertex_index][1:], 1) for i in f.loop_indices] for f in faces], float)
    t = np.array([[uv[i].uv for i in f.loop_indices] for f in faces], float)
    # la joue est dépliée à plat : une seule transformation affine, trouvée à partir des plus grandes faces
    mieux = np.zeros(len(faces), bool)
    for g in np.argsort([-f.area for f in faces])[:25]:
        if abs(np.linalg.det(yz[g])) > 1e-6:
            bon = np.abs(yz @ np.linalg.solve(yz[g], t[g]) - t).max((1, 2)) < .004
            mieux = bon if bon.sum() > mieux.sum() else mieux
    x, t = yz[mieux].reshape(-1, 3), t[mieux].reshape(-1, 2)
    aff = np.linalg.lstsq(x, t, rcond=None)[0]
    lo, hi = np.percentile(x[:, :2], 15, 0), np.percentile(x[:, :2], 85, 0)
    print("RIG doublure : joue de", int(mieux.sum()), "faces sur", len(faces), "; de", lo.round(2), "à", hi.round(2))
    bm = bmesh.new()
    cu = bm.loops.layers.uv.new(me.uv_layers.active.name)
    for nom, devant in (("visage", -.40), ("crane", -.50)):
        c, _, _, coins = cps[nom]
        q = c + coins * .95
        q[:, 1] = np.maximum(q[:, 1], devant)
        vs = [bm.verts.new(v) for v in q]
        h = bmesh.ops.convex_hull(bm, input=vs)
        bmesh.ops.delete(bm, geom=list({v for v in h["geom_interior"] + h["geom_unused"] if isinstance(v, bmesh.types.BMVert)}), context="VERTS")
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.004)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    mil, demi = (lo + hi) / 2, (hi - lo) / 2
    for f in bm.faces:
        f.smooth = False
        cote = abs(f.normal.x) > abs(f.normal.y)
        for l in f.loops:
            a = np.array(((l.vert.co.y + .2) if cote else l.vert.co.x - .06, l.vert.co.z - 3.6)) / .34
            l[cu].uv = np.array((*(mil + np.clip(a, -1, 1) * demi), 1)) @ aff
    b = bpy.data.meshes.new("doublure")
    bm.to_mesh(b)
    bm.free()
    b.materials.append(me.materials[0])
    c = bpy.data.objects.new("doublure", b)
    jeu.objects.link(c)
    print("RIG doublure :", len(b.polygons), "triangles")
    b.attributes.new("doublure", "FLOAT", "POINT").data.foreach_set("value", np.ones(len(b.vertices), F))
    for x in bpy.context.view_layer.objects:
        x.select_set(x in (o, c))
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.join()


doublure(objs[0])
for o in objs:
    attache(o, o.name != "golem_plantes")

# ---- export -------------------------------------------------------------------------------------------------------------
im = next(i for i in bpy.data.images if i.name.startswith("golem_couleur") and i.filepath.endswith("golem_couleur.png"))
if im.size[0] > 3072:
    im.scale(3072, 3072)
for o in bpy.context.view_layer.objects:
    o.select_set(False)
for o in objs + [arm]:
    o.hide_render = False
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=GLB, export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_image_format="WEBP", export_image_quality=86,
                          export_vertex_color="ACTIVE", export_animations=False, use_active_scene=True, export_skins=True, export_morph=False)
print("RIG exporté", round(os.path.getsize(GLB) / 1e6, 2), "Mo,", len(OS), "os")

# ---- fichier allégé (sans les pierres HD) et planche de poses ------------------------------------------------------------
for c in [c for c in bpy.data.collections if c.name.startswith("GOLEM_HD")]:
    c.use_fake_user = False
    for o in list(c.objects):
        bpy.data.objects.remove(o)
    bpy.data.collections.remove(c)
# pierres allégées d'avant la fusion : immobiles, elles doubleraient le golem articulé
for o in [o for o in bpy.data.objects if o.type == "MESH" and o not in objs and o.name.startswith(("BAS_", "REEL_", "golem_"))]:
    bpy.data.objects.remove(o)
bpy.data.orphans_purge(do_recursive=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SORTIE, "golem_09_rig.blend"), compress=True)

POSES = {
    "regard_g": {"tete": (15, 46, 0)},  # les limites du jeu (Golem.js, REGARD)
    "regard_d": {"tete": (15, -46, 0)},
    "bras": {"bras_D": (-70, 0, 0), "avant_bras_D": (-55, 0, 0), "epaule_G": (0, 0, 14), "bras_G": (0, 0, 35), "avant_bras_G": (-40, 0, 0), "torse": (8, 0, 0), "tete": (0, 25, 0)},
    "pas": {"cuisse_D": (-32, 0, 0), "tibia_D": (30, 0, 0), "cuisse_G": (22, 0, 0), "tibia_G": (14, 0, 0), "bras_D": (25, 0, 0), "bras_G": (-25, 0, 0), "torse": (6, 8, 0)},
}
m = bpy.data.materials["MAT_golem"].node_tree
b = next(n for n in m.nodes if n.type == "BSDF_PRINCIPLED")
b.inputs["Emission Strength"].default_value = 0
mp = bpy.data.materials["MAT_golem_plantes"].node_tree
a = mp.nodes.new("ShaderNodeAttribute")
a.attribute_name = "Color"
mp.links.new(a.outputs[0], next(n for n in mp.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"])
objs[2].hide_render = True
for o in jeu.objects:
    o.hide_viewport = False
at.reglages(24)
sc.render.resolution_x = sc.render.resolution_y = 620
cam = bpy.data.objects.new("cam_poses", bpy.data.cameras.new("cam_poses"))
sc.collection.objects.link(cam)
sc.camera = cam
cam.data.lens = 70


def vise(cible, az, haut, dist):
    h, e = np.radians(az), np.radians(haut)
    v = Vector(cible)
    cam.location = v + Vector((np.sin(h) * np.cos(e), -np.cos(h) * np.cos(e), np.sin(e))) * dist
    cam.rotation_euler = (v - cam.location).to_track_quat("-Z", "Y").to_euler()


def rend(nom):
    sc.render.filepath = os.path.join(SORTIE, "pose_%s.png" % nom)
    bpy.ops.render.render(write_still=True)


def tourne(pose):
    """Angles (degrés) autour des axes du modèle : X vers sa gauche, Z vers le haut, −Y devant ; (X, Z, Y)."""
    for pb in arm.pose.bones:
        pb.matrix_basis.identity()
    for n, (x, z, y) in pose.items():
        pb = arm.pose.bones[n]
        r = Euler(np.radians((x, y, z)), "XYZ").to_matrix()
        repos = pb.bone.matrix_local.to_3x3()
        pb.matrix_basis = (repos.inverted() @ r @ repos).to_4x4()


for nom, pose in POSES.items():
    tourne(pose)
    if nom.startswith("regard"):
        arm.pose.bones["tete"].location = arm.pose.bones["tete"].bone.matrix_local.to_3x3().inverted() @ Vector((0, -.039, .078))
        vise((.06, -.2, 3.3), 0, 4, 5.2)
        rend(nom)
    else:
        vise((0, 0, 2.0), -25, 4, 12.5)
        rend(nom)
