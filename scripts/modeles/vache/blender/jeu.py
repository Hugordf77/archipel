"""Vache, étape 3 : squelette, poids calculés d'après l'anatomie, version lointaine et export.

blender -b vache_base.blend --python jeu.py -- <dossier des textures> <dossier du jeu>
Écrit vache.glb (vache_pres, vache_loin, un squelette) et couleur, relief, masques, robe en .webp. Le vert du relief est retourné : dans
le jeu, v descend. Les os n'ont pas de rotation au repos : une rotation locale tourne autour des axes de la vache."""
import os
import sys

import bpy
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [ICI, os.path.join(ICI, "../../animaux/blender")]
import anatomie as an  # noqa: E402
import champ as ch  # noqa: E402
import pieces  # noqa: E402
from champ import lisse  # noqa: E402

F = np.float32
S, J = (os.path.abspath(x) for x in sys.argv[sys.argv.index("--") + 1:][:2])
os.makedirs(J, exist_ok=True)
LOIN = 5200
sc = bpy.context.scene
OE = an.OEIL
# os : nom, parent, articulation (x à gauche, y en haut, z devant)
OS = [("racine", None, (0, 0, 0)), ("corps", "racine", (0, .60, -.02)), ("pis", "corps", (0, .36, -.18)),
      ("cou1", "corps", (0, .640, .205)), ("cou2", "cou1", (0, .755, .335)), ("tete", "cou2", (0, .865, .455)), ("machoire", "tete", (0, .815, .520)),
      ("queue1", "corps", (0, .768, -.480)), ("queue2", "queue1", (0, .690, -.560)), ("queue3", "queue2", (0, .580, -.600)), ("queue4", "queue3", (0, .455, -.624))]
for c, s in (("G", 1), ("D", -1)):
    OS += [("oreille_" + c, "tete", (s * .150, .958, .440)), ("paupiere_" + c, "tete", (s * OE[0], OE[1], OE[2])),
           ("epaule_" + c, "corps", (s * .130, .500, .262)), ("genou_" + c, "epaule_" + c, (s * .130, .206, .284)), ("pied_av_" + c, "genou_" + c, (s * .130, .086, .286)),
           ("hanche_" + c, "corps", (s * .130, .500, -.325)), ("jarret_" + c, "hanche_" + c, (s * .130, .214, -.398)), ("pied_ar_" + c, "jarret_" + c, (s * .130, .086, -.358))]
NOMS = [o[0] for o in OS]


def poids(p, mat):
    """Poids de chaque os aux points p (n×3) ; mat : numéro de matière de chaque point (construit.py)."""
    w = {n: np.zeros(len(p), F) for n in NOMS}
    x, y, z = p.T
    ax = np.abs(x)
    peau = mat == 0
    s = np.where(z > .10, (p - pieces.COL) @ pieces.AXE, -1)
    # cou : trois articulations ; au collier (s = 0), un seul os, pour que la peau ne le traverse pas
    k1, k2, k3 = lisse(-.26, -.10, s), lisse(-.12, -.028, s), lisse(.030, .150, s)
    k1, k2, k3 = (np.where(np.isin(mat, (1, 2, 7)), 1, k) for k in (k1, k2, k3))
    k1, k2 = (np.where(np.isin(mat, (4, 5)), 1, k) for k in (k1, k2))
    k3 = np.where(np.isin(mat, (4, 5)), 0, k3)
    sab, hou = mat == 3, mat == 6
    k1, k2, k3 = (np.where(sab | hou, 0, k) for k in (k1, k2, k3))
    corps = 1 - k1
    w["cou1"], w["cou2"], w["tete"] = k1 * (1 - k2), k1 * k2 * (1 - k3), k1 * k2 * k3
    # mâchoire : sous la ligne de la bouche
    ym = np.interp(z, [.60, .62, .64, .67, .70, .72, .73], [.822, .812, .795, .779, .768, .764, .768])
    m = lisse(.004, -.012, y - ym) * lisse(.50, .62, z) * lisse(.70, .72, y) * peau * w["tete"]
    w["machoire"], w["tete"] = m, w["tete"] - m
    for c, sg in (("G", 1), ("D", -1)):
        m = lisse(.142, .182, sg * x) * lisse(.52, .50, z) * lisse(.88, .90, y) * peau * w["tete"]
        w["oreille_" + c], w["tete"] = m, w["tete"] - m
        # paupière haute : tout ce qui coiffe la bille au-dessus de la fente, de moins en moins vers l'arcade
        d = p * (sg, 1, 1) - OE
        r = np.linalg.norm(d, axis=1)
        u, v, q = d @ an.DEHORS, d @ an.HAUT_OEIL, d @ an.REGARD
        el = np.arctan2(v, q)
        m = lisse(.12, .34, el) * lisse(1.45, .72, el) * lisse(1.62, 1.18, r / an.RAYON) * lisse(1.12, .86, np.abs(u) / an.RAYON) * peau * w["tete"]
        w["paupiere_" + c], w["tete"] = m, w["tete"] - m
    # pis
    pp = np.stack([ax, y, z], 1).astype(F)
    m = lisse(.030, -.010, ch.champ(pp, an.PIS)) * lisse(.38, .30, y) * lisse(.150, .115, ax) * peau * corps
    w["pis"] = m
    corps = corps - m
    # pattes
    for avant, noms, z0, piv in ((True, ("epaule_", "genou_", "pied_av_"), .275, (.206, .086)), (False, ("hanche_", "jarret_", "pied_ar_"), -.352, (.214, .086))):
        r = np.hypot((ax - .13) / .105, (z - z0) / .135)
        pres = (z > 0) == avant
        # au-dessus du coude, la patte se perd dans le corps ; en dessous, elle est à elle seule
        m = lisse(.56, .34, y) * np.where(y < .27, 1, lisse(1.45, .80, r)) * (peau | sab) * pres * (z > -.50) * corps
        m = np.where(sab & pres, 1, m)
        corps = np.where(sab, 0, corps - m)
        b1, b2 = lisse(piv[0] + .045, piv[0] - .045, y), lisse(piv[1] + .024, piv[1] - .020, y)
        b2 = np.where(sab, 1, b2)
        for c, sg in (("G", 1), ("D", -1)):
            g = m * (sg * x > 0)
            w[noms[0] + c], w[noms[1] + c], w[noms[2] + c] = g * (1 - b1), g * b1 * (1 - b2), g * b1 * b2
    # queue
    q0 = np.where(hou, 1, lisse(-.470, -.520, z) * lisse(.062, .045, ax) * (y > .40) * peau)
    q0 = np.minimum(q0, np.where(hou, 1, corps))
    a2, a3, a4 = lisse(.735, .640, y), lisse(.630, .530, y), lisse(.505, .405, y)
    a2, a3, a4 = (np.where(hou, 1, k) for k in (a2, a3, a4))
    w["queue1"], w["queue2"], w["queue3"], w["queue4"] = q0 * (1 - a2), q0 * a2 * (1 - a3), q0 * a2 * a3 * (1 - a4), q0 * a2 * a3 * a4
    w["corps"] = np.where(hou, 0, np.maximum(corps - q0 * ~hou, 0))
    W = np.stack([w[n] for n in NOMS], 1)
    # quatre os au plus par point
    seuil = np.sort(W, 1)[:, -4][:, None]
    W = np.where(W >= np.maximum(seuil, .004), W, 0)
    return W / np.maximum(W.sum(1), 1e-6)[:, None]


# ---- un seul maillage, puis sa version lointaine ----
bas = [o for o in bpy.data.objects if o.type == "MESH"]
for o in bas:
    a = o.data.attributes.new("mp", "FLOAT", "POINT")
    a.data.foreach_set("value", [o.data.attributes["matiere"].data[0].value] * len(o.data.vertices))
bpy.ops.object.select_all(action="DESELECT")
for o in bas:
    o.select_set(True)
pres = bpy.data.objects["peau"]
bpy.context.view_layer.objects.active = pres
bpy.ops.object.join()
pres.name = pres.data.name = "vache_pres"
loin = pres.copy()
loin.data = pres.data.copy()
loin.name = loin.data.name = "vache_loin"
sc.collection.objects.link(loin)
bpy.context.view_layer.objects.active = loin
m = loin.modifiers.new("d", "DECIMATE")
m.ratio = LOIN / len(loin.data.polygons)
bpy.ops.object.modifier_apply(modifier="d")

arm = bpy.data.objects.new("squelette", bpy.data.armatures.new("squelette"))
sc.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="EDIT")
for nom, par, (x, y, z) in OS:
    b = arm.data.edit_bones.new(nom)
    b.head = (x, -z, y)
    b.tail = (x, -z, y + .06)  # tous vers le haut : aucune rotation au repos une fois en Y vers le haut
    b.roll = 0
    if par:
        b.parent = arm.data.edit_bones[par]
bpy.ops.object.mode_set(mode="OBJECT")
for o in (pres, loin):
    me = o.data
    p = np.empty(len(me.vertices) * 3, F)
    me.vertices.foreach_get("co", p)
    p = p.reshape(-1, 3)[:, [0, 2, 1]] * np.array([1, 1, -1], F)
    mp = np.empty(len(me.vertices), F)
    me.attributes["mp"].data.foreach_get("value", mp)
    W = poids(p, np.round(mp).astype(int))
    print("VACHE", o.name, len(me.polygons), "triangles, poids min", W.sum(1).min().round(3), "os par point", (W > 0).sum(1).max())
    for i, n in enumerate(NOMS):
        g = o.vertex_groups.new(name=n)
        for k in np.flatnonzero(W[:, i] > 0):
            g.add([int(k)], float(W[k, i]), "REPLACE")
    for a in ("mp", "matiere"):
        me.attributes.remove(me.attributes[a])
    me.materials.clear()
    o.parent = arm
    o.modifiers.new("os", "ARMATURE").object = arm
bpy.ops.object.select_all(action="DESELECT")
for o in (pres, loin, arm):
    o.select_set(True)
glb = os.path.join(J, "vache.glb")
bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", use_selection=True, export_yup=True, export_animations=False, export_skins=True, export_morph=False,
                          export_materials="NONE")
print("VACHE glb", round(os.path.getsize(glb) / 1e6, 2), "Mo", len(OS), "os")
sc.render.image_settings.file_format = "WEBP"
sc.view_settings.view_transform = "Raw"
for nom, q in (("couleur", 90), ("relief", 90), ("masques", 86), ("robe", 88)):
    src = bpy.data.images.load(os.path.join(S, nom + ".png"))
    src.colorspace_settings.name = "Non-Color"
    v = np.empty(src.size[0] * src.size[1] * 4, F)
    src.pixels.foreach_get(v)
    if nom == "relief":
        v[1::4] = 1 - v[1::4]
    im = bpy.data.images.new("j_" + nom, *src.size, alpha=False)
    im.colorspace_settings.name = "Non-Color"
    im.pixels.foreach_set(v)
    f = os.path.join(J, nom + ".webp")
    im.file_format = "WEBP"
    im.save(filepath=f, quality=q)
    print("VACHE", nom, round(os.path.getsize(f) / 1e3), "Ko")
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(S, "vache_jeu.blend"))
