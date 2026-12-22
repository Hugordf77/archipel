"""Animaux, étape 3 : squelette, poids calculés d'après l'anatomie, version lointaine et export.

blender -b base.blend --python jeu.py -- <animal> <dossier des textures> <dossier du jeu>
Écrit <animal>.glb (bete_pres, bete_loin, un squelette) et couleur, relief, masques, robe en .webp. Mêmes noms d'os et même méthode
que la vache (scripts/modeles/vache/blender/jeu.py) ; articulations et plages de poids dans <animal>.py (OS, COTE, POIDS)."""
import importlib
import os
import sys

import bmesh
import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import champ as ch  # noqa: E402
from champ import lisse  # noqa: E402

F = np.float32
_a = sys.argv[sys.argv.index("--") + 1:]
an = importlib.import_module(_a[0])
S, J = (os.path.abspath(x) for x in _a[1:3])
os.makedirs(J, exist_ok=True)
LOIN = 4800
sc = bpy.context.scene
OE, K = an.OEIL, an.COTE
OS = list(an.OS)
for c, s in (("G", 1), ("D", -1)):
    m = {n: (s * x, y, z) for n, (x, y, z) in K.items()}
    OS += [("oreille_" + c, "tete", m["oreille"]), ("paupiere_" + c, "tete", (s * OE.centre[0], OE.centre[1], OE.centre[2])),
           ("epaule_" + c, "corps", m["epaule"]), ("genou_" + c, "epaule_" + c, m["genou"]), ("pied_av_" + c, "genou_" + c, m["pied_av"]),
           ("hanche_" + c, "corps", m["hanche"]), ("jarret_" + c, "hanche_" + c, m["jarret"]), ("pied_ar_" + c, "jarret_" + c, m["pied_ar"])]
NOMS = [o[0] for o in OS]


def poids(p, mat):
    """Poids de chaque os aux points p (n×3) ; mat : numéro de matière de chaque point (construit.py)."""
    w = {n: np.zeros(len(p), F) for n in NOMS}
    x, y, z = p.T
    ax = np.abs(x)
    q = np.stack([ax, y, z], 1).astype(F)
    peau, sab, col, tire = mat == 0, mat == 3, np.isin(mat, (4, 5)), mat == 6
    s = an.en_tete(p)
    # cou : trois articulations ; au collier (s = 0), un seul os, pour que la peau ne le traverse pas
    k1, k2, k3 = (lisse(a, b, s) for a, b in an.POIDS["cou"])
    k1, k2, k3 = (np.where(mat == 1, 1, k) for k in (k1, k2, k3))
    k1, k2, k3 = np.where(col, 1, k1), np.where(col, 1, k2), np.where(col, 0, k3)
    k1, k2, k3 = (np.where(sab | tire, 0, k) for k in (k1, k2, k3))
    corps = 1 - k1
    w["cou1"], w["cou2"], w["tete"] = k1 * (1 - k2), k1 * k2 * (1 - k3), k1 * k2 * k3
    # mâchoire : sous la ligne de la bouche
    b = np.array([c[:3] for c in an.BOUCHE])
    b = b[np.argsort(b[:, 2])]
    ym = np.interp(z, b[:, 2], b[:, 1])
    za, zb = an.POIDS["machoire"]
    m = lisse(.004, -.010, y - ym) * lisse(za, zb, z) * peau * w["tete"]
    w["machoire"], w["tete"] = m, w["tete"] - m
    # oreilles : ce qui dépasse du crâne, près de leurs volumes
    g = np.flatnonzero(peau & (k3 > .5) & (ax > .05))
    m = np.zeros(len(p), F)
    m[g] = lisse(.002, .030, ch.champ(q[g], an.CRANE)) * (ch.champ(q[g], [f for f in an.OREILLES if f[0][0] != "-"]) < .014)
    for c, sg in (("G", 1), ("D", -1)):
        k = m * (sg * x > 0) * w["tete"]
        w["oreille_" + c], w["tete"] = k, w["tete"] - k
        # paupière haute : tout ce qui coiffe la bille au-dessus de la fente, de moins en moins vers l'arcade
        d = p * (sg, 1, 1) - OE.centre
        r = np.linalg.norm(d, axis=1)
        u, v, n = d @ OE.dehors, d @ OE.haut, d @ OE.regard
        el = np.arctan2(v, n)
        k = lisse(.12, .34, el) * lisse(1.45, .72, el) * lisse(1.62, 1.18, r / OE.rayon) * lisse(1.12, .86, np.abs(u) / OE.rayon) * peau * w["tete"]
        w["paupiere_" + c], w["tete"] = k, w["tete"] - k
    # pattes : au-dessus de y1, la patte se perd dans le corps ; sous « libre », elle est à elle seule ; la laine suit peu
    x0, zf, zb, y0, y1, libre = an.POIDS["pattes"]
    laine = an.part_laine(p) * peau if hasattr(an, "part_laine") else np.zeros(len(p), F)
    for avant, noms, z0, piv in ((True, ("epaule_", "genou_", "pied_av_"), zf, (K["genou"][1], K["pied_av"][1])), (False, ("hanche_", "jarret_", "pied_ar_"), zb, (K["jarret"][1], K["pied_ar"][1]))):
        r = np.hypot((ax - x0) / .085, (z - z0) / .110)
        pres = (z > (zf + zb) / 2) == avant
        m = lisse(y0, y1, y) * np.where(y < libre, 1, lisse(1.45, .80, r)) * (peau | sab) * pres * (1 - .75 * laine) * corps
        m = np.where(sab & pres, 1, m)
        corps = np.where(sab, 0, corps - m)
        b1, b2 = lisse(piv[0] + .038, piv[0] - .038, y), lisse(piv[1] + .020, piv[1] - .016, y)
        b2 = np.where(sab, 1, b2)
        for c, sg in (("G", 1), ("D", -1)):
            k = m * (sg * x > 0)
            w[noms[0] + c], w[noms[1] + c], w[noms[2] + c] = k * (1 - b1), k * b1 * (1 - b2), k * b1 * b2
    # queue : touffe du mouton (peau) ou tire-bouchon rapporté du cochon
    za, zb = an.POIDS["queue"]
    qy, qz = next(o[2][1:] for o in OS if o[0] == "queue2")
    t = lisse(za, zb, z)
    if tire.any():
        q0, t2 = np.where(tire, 1, 0).astype(F), t * tire
    else:
        q0 = t * (ax < .055) * lisse(.36, .40, y) * lisse(.60, .56, y) * peau * corps
        t2 = q0 * 0 + lisse(qy + .030, qy - .030, y)
    w["queue1"], w["queue2"] = q0 * (1 - t2), q0 * t2
    w["corps"] = np.where(tire, 0, np.maximum(corps - q0, 0))
    W = np.stack([w[n] for n in NOMS], 1)
    seuil = np.sort(W, 1)[:, -4][:, None]  # quatre os au plus par point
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
pres.name = pres.data.name = "bete_pres"
loin = pres.copy()
loin.data = pres.data.copy()
loin.name = loin.data.name = "bete_loin"
sc.collection.objects.link(loin)
bpy.context.view_layer.objects.active = loin
m = loin.modifiers.new("d", "DECIMATE")
m.ratio = LOIN / len(loin.data.polygons)
bpy.ops.object.modifier_apply(modifier="d")

maillages = [pres, loin]
if hasattr(an, "longueur"):  # toison : peau de laine à part, que le jeu répète en coques
    poil = pres.copy()
    poil.data = pres.data.copy()
    poil.name = poil.data.name = "bete_poil"
    sc.collection.objects.link(poil)
    bm = bmesh.new()
    bm.from_mesh(poil.data)
    co = np.array([v.co for v in bm.verts], F)[:, [0, 2, 1]] * np.array([1, 1, -1], F)
    lg = an.longueur(co) * (np.array([v[bm.verts.layers.float["mp"]] for v in bm.verts]) < .5)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if max(lg[v.index] for v in f.verts) < .03], context="FACES")
    bm.to_mesh(poil.data)
    bm.free()
    bpy.context.view_layer.objects.active = poil
    m = poil.modifiers.new("d", "DECIMATE")
    m.ratio = min(1, 4400 / len(poil.data.polygons))
    bpy.ops.object.modifier_apply(modifier="d")
    maillages.append(poil)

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
for o in maillages:
    me = o.data
    p = np.empty(len(me.vertices) * 3, F)
    me.vertices.foreach_get("co", p)
    p = p.reshape(-1, 3)[:, [0, 2, 1]] * np.array([1, 1, -1], F)
    mp = np.empty(len(me.vertices), F)
    me.attributes["mp"].data.foreach_get("value", mp)
    W = poids(p, np.round(mp).astype(int))
    print("BETE", o.name, len(me.polygons), "triangles, poids min", W.sum(1).min().round(3), "os par point", (W > 0).sum(1).max())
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
for o in (*maillages, arm):
    o.select_set(True)
glb = os.path.join(J, an.NOM + ".glb")
bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", use_selection=True, export_yup=True, export_animations=False, export_skins=True, export_morph=False,
                          export_materials="NONE")
print("BETE glb", round(os.path.getsize(glb) / 1e6, 2), "Mo", len(OS), "os")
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
    print("BETE", nom, round(os.path.getsize(f) / 1e3), "Ko")
carres = os.path.join(S, "../laine")
if hasattr(an, "longueur"):
    # matière de laine : normale (R, V), clarté du brin (B), hauteur (A)
    v = []
    for nom in ("relief", "teinte", "hauteur"):
        im = bpy.data.images.load(os.path.join(carres, "laine_" + nom + ".png"))
        im.colorspace_settings.name = "Non-Color"
        t = np.empty(im.size[0] * im.size[1] * 4, F)
        im.pixels.foreach_get(t)
        v.append(t.reshape(-1, 4))
    t = v[0].copy()
    t[:, 2] = np.clip(.5 * (v[1][:, 0] / v[1][:, 0].mean()) ** .55, 0, 1)
    t[:, 3] = np.clip(v[2][:, 0], .02, 1)
    b = bpy.data.images.new("laine", *im.size, alpha=True)
    b.alpha_mode, b.colorspace_settings.name = "CHANNEL_PACKED", "Non-Color"
    b.pixels.foreach_set(t.ravel())
    b.file_format = "WEBP"
    f = os.path.join(J, "laine.webp")
    sc.render.image_settings.color_mode = "RGBA"
    b.save(filepath=f, quality=90)
    print("BETE laine", round(os.path.getsize(f) / 1e3), "Ko, hauteur moyenne", t[:, 3].mean().round(3))
print("BETE axe de l'œil", OE.dehors.round(3).tolist())
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(S, "jeu.blend"))
