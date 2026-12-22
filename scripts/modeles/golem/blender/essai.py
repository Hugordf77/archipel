"""Essai rapide de matériau et de lumière sur un fichier déjà assemblé. Usage : blender -b fichier.blend --python essai.py -- <sortie> <éch.> [vue ...]"""
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atelier as at  # noqa: E402
import matieres  # noqa: E402

a = sys.argv[sys.argv.index("--") + 1:]
sc = bpy.context.scene
neuf = {"MAT_roche": matieres.roche, "MAT_oeil": matieres.oeil}
for nom, f in neuf.items():
    v = bpy.data.materials.get(nom)
    if v:
        v.name = "vieux"
        n = f()
        n.name = nom
        v.user_remap(n)
pv = bpy.data.objects["STUDIO_pivot"]
pv.rotation_euler.z = 0
for o in [o for o in bpy.data.objects if o.type == "LIGHT"]:
    bpy.data.objects.remove(o)
at.studio(bpy.data.collections["GOLEM_STUDIO"], pv)
at.reglages(int(a[1]))
for nom in a[2:]:
    sc.camera = bpy.data.objects[nom]
    az = at.CALAGE["vues"].get(nom.replace("REF_", ""), (-10,))[0]
    pv.rotation_euler.z = math.radians(az)
    sc.render.resolution_x, sc.render.resolution_y = (768, 512) if nom.startswith("REF") else (700, 700)
    sc.render.filepath = os.path.join(os.path.abspath(a[0]), "essai_" + nom + ".png")
    bpy.ops.render.render(write_still=True)
