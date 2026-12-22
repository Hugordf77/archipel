"""Aigle, étape 2 : squelette et fichiers du jeu. blender -b base.blend --python jeu.py -- <dossier> <dossier du jeu>
Écrit aigle.glb (aigle_corps, aigle_plumes, versions _loin, un squelette) et corps_*.webp, plumes_*.webp."""
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from anatomie import F, OEIL, OS, REGARD  # noqa: E402

S, J = (os.path.abspath(x) for x in sys.argv[sys.argv.index("--") + 1:][:2])
os.makedirs(J, exist_ok=True)
sc = bpy.context.scene
arm = bpy.data.objects.new("squelette", bpy.data.armatures.new("squelette"))
sc.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="EDIT")
for nom, par, (x, y, z) in OS:
    b = arm.data.edit_bones.new(nom)
    b.head, b.tail, b.roll = (x, -z, y), (x, -z, y + .06), 0  # dressés : aucune rotation au repos dans le jeu
    if par:
        b.parent = arm.data.edit_bones[par]
bpy.ops.object.mode_set(mode="OBJECT")
bpy.ops.object.select_all(action="DESELECT")
arm.select_set(True)
for o in bpy.data.objects:
    if o.type != "MESH":
        continue
    o.data.materials.clear()
    o.parent = arm
    o.modifiers.new("os", "ARMATURE").object = arm
    o.select_set(True)
    print("AIGLE", o.name, len(o.data.polygons), "triangles")
glb = os.path.join(J, "aigle.glb")
bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", use_selection=True, export_yup=True, export_animations=False, export_skins=True, export_morph=False,
                          export_materials="NONE", export_vertex_color="ACTIVE", export_all_vertex_colors=False)
print("AIGLE glb", round(os.path.getsize(glb) / 1e6, 2), "Mo,", len(OS), "os")
for nom, q in (("couleur", 90), ("relief", 88), ("masques", 84)):
    for piece in ("corps", "plumes"):
        src = bpy.data.images.load(os.path.join(S, piece + "_" + nom + ".png"))
        src.colorspace_settings.name = "Non-Color"
        v = np.empty(src.size[0] * src.size[1] * 4, F)
        src.pixels.foreach_get(v)
        if nom == "relief":
            v[1::4] = 1 - v[1::4]
        l, h = src.size
        if nom == "masques":  # ombre et rugosité : deux fois moins fines
            v = v.reshape(h // 2, 2, l // 2, 2, 4).mean((1, 3)).ravel()
            l, h = l // 2, h // 2
        im = bpy.data.images.new("j_" + piece + nom, l, h, alpha=False)
        im.colorspace_settings.name = "Non-Color"
        im.pixels.foreach_set(v)
        im.file_format = "WEBP"
        f = os.path.join(J, piece + "_" + nom + ".webp")
        im.save(filepath=f, quality=q)
        print("AIGLE", piece, nom, round(os.path.getsize(f) / 1e3), "Ko")
print("AIGLE axe de la paupière gauche", np.cross([0, 1, 0], REGARD).round(3).tolist(), "œil", OEIL.tolist())
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(S, "jeu.blend"))
