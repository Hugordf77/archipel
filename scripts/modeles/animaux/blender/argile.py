"""Aperçu rapide des volumes : blender -b --factory-startup --python argile.py -- <animal> <dossier> [pas en mm]"""
import importlib
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import champ as ch  # noqa: E402

a = sys.argv[sys.argv.index("--") + 1:]
an, sortie, pas = importlib.import_module(a[0]), a[1], float(a[2]) / 1000 if len(a) > 2 else .005
t0 = time.time()
p, q = ch.maille(an.FORMES, an.BAS, an.HAUT, pas, an.deforme)
print("BETE", len(an.FORMES), "formes", len(p), "points", round(time.time() - t0, 1), "s", p.min(0).round(3), p.max(0).round(3))
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
sc = bpy.context.scene


def objet(nom, p, faces, coul):
    me = bpy.data.meshes.new(nom)
    me.from_pydata(np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1).tolist(), [], [tuple(int(k) for k in f) for f in faces])
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    o = bpy.data.objects.new(nom, me)
    m = bpy.data.materials.new(nom)
    m.diffuse_color = (*coul, 1)
    me.materials.append(m)
    sc.collection.objects.link(o)


objet("corps", p, q, (.72, .62, .56))
COUL = dict(sabot=(.12, .10, .10), cuir=(.12, .25, .55), laiton=(.75, .52, .12), tache=(.72, .5, .45))
for nom, (v, f, m) in an.pieces().items():
    objet(nom, np.asarray(v), f, COUL[m])
objet("yeux", *an.OEIL.billes(), (.02, .02, .02))
r = sc.render
r.engine = "BLENDER_WORKBENCH"
r.resolution_x, r.resolution_y = 900, 760
s = sc.display.shading
s.light, s.show_cavity, s.cavity_type, s.color_type = "STUDIO", True, "BOTH", "MATERIAL"
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
sc.collection.objects.link(cam)
sc.camera = cam
cam.data.lens = 85
os.makedirs(sortie, exist_ok=True)
for nom, (pos, vise) in an.VUES.items():
    cam.location = pos
    cam.rotation_euler = (Vector(vise) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    r.filepath = os.path.join(sortie, nom + ".png")
    bpy.ops.render.render(write_still=True)
