"""Relit un .glb livré et le rend dans le studio de la version détaillée, aux mêmes cadrages.

Usage : blender --background --factory-startup --python verifie.py -- <épée .glb> <dossier> <échantillons> <échelle : 1 = 4K> [rendus, séparés par des virgules]
"""
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atelier  # noqa: E402
import rendu  # noqa: E402
from cotes import CADRE, VUES, pt  # noqa: E402

glb, sortie, ech, k = (f(a) for f, a in zip((str, str, int, float), sys.argv[sys.argv.index("--") + 1:]))
choix = sys.argv[-1].split(",")
os.makedirs(sortie, exist_ok=True)
_, studio, cams, _ = atelier.scene(ech)
sc = bpy.context.scene
pivot = rendu.studio()
bpy.ops.import_scene.gltf(filepath=os.path.abspath(glb))
objs = [o for o in sc.objects if o.type == "MESH"]
for o in objs:
    v = np.array([o.matrix_world @ q.co for q in o.data.vertices])
    print("RELU", o.name, sum(len(f.vertices) - 2 for f in o.data.polygons), "triangles,", len(o.data.materials), "matière, mini", v.min(0).round(4), "maxi", v.max(0).round(4))
for i in bpy.data.images:
    if i.size[0]:
        print("RELU texture", i.name, tuple(i.size), i.file_format, i.colorspace_settings.name)
sc.render.image_settings.color_mode, sc.render.film_transparent = "RGB", False
for nom, (az, site) in {"face": (0, 0), "trois_quarts": (-45, 4), "profil": (90, 0), "dos": (180, 0)}.items():
    if nom in choix:
        atelier.gros_plan(studio, pivot, "VUE_" + nom, pt(0, 370, 0), az, 1.07, os.path.join(sortie, f"rendu_{nom}.png"), site, (round(2160 * k), round(3840 * k)))
for nom, (c, az, h, site) in rendu.GROS.items():
    if nom in choix:
        atelier.gros_plan(studio, pivot, nom, pt(*c), az, h, os.path.join(sortie, f"gros_{nom}.png"), site, (round(2160 * k), round(2160 * k)))
if "image" in choix:
    sc.render.film_transparent, sc.render.image_settings.color_mode = True, "RGBA"
    for nom, (az, *_) in VUES.items():
        atelier.rend(cams[nom], pivot, az, os.path.join(sortie, nom + ".png"), (2 * CADRE[0] * 3, (CADRE[2] - CADRE[1]) * 3))
