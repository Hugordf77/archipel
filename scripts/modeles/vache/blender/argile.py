"""Aperçu rapide des volumes : blender -b --factory-startup --python argile.py -- <dossier> [pas en mm]"""
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Vector

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [ICI, os.path.join(ICI, "../../animaux/blender")]
import anatomie as an  # noqa: E402
import champ as ch  # noqa: E402
import pieces  # noqa: E402

a = sys.argv[sys.argv.index("--") + 1:]
sortie, pas = a[0], float(a[1]) / 1000 if len(a) > 1 else .006
t0 = time.time()
p, q = ch.maille(an.FORMES, an.BAS, an.HAUT, pas, an.deforme)
print("VACHE", len(p), "points", round(time.time() - t0, 1), "s", p.min(0).round(3), p.max(0).round(3))
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
sc = bpy.context.scene


def objet(nom, p, faces, coul):
    me = bpy.data.meshes.new(nom)
    me.from_pydata(np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1).tolist(), [], [tuple(f) for f in faces])
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    o = bpy.data.objects.new(nom, me)
    m = bpy.data.materials.new(nom)
    m.diffuse_color = (*coul, 1)
    me.materials.append(m)
    sc.collection.objects.link(o)
    return o


objet("corps", p, q, (.72, .66, .58))
COUL = dict(corne=(.75, .62, .38), sabot=(.12, .10, .10), cuir=(.12, .25, .55), laiton=(.75, .52, .12), tache=(.25, .12, .06), poil=(.72, .66, .58))
for nom, (v, f, m) in pieces.toutes().items():
    objet(nom, np.asarray(v), f, COUL[m])
for s in (-1, 1):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=an.RAYON, segments=48, ring_count=24, location=(s * an.OEIL[0], -an.OEIL[2], an.OEIL[1]))
    m = bpy.data.materials.new("oeil")
    m.diffuse_color = (.03, .02, .02, 1)
    bpy.context.object.data.materials.append(m)
r = sc.render
r.engine = "BLENDER_WORKBENCH"
r.resolution_x, r.resolution_y = 900, 760
s = sc.display.shading
s.light, s.show_cavity, s.cavity_type, s.color_type = "STUDIO", True, "BOTH", "MATERIAL"
s.show_shadows = False
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
sc.collection.objects.link(cam)
sc.camera = cam
cam.data.lens = 85
os.makedirs(sortie, exist_ok=True)
for nom, pos, vise in (("profil", (4.6, 0, .75), (0, 0, .53)), ("face", (0, -4.2, .8), (0, 0, .56)), ("trois_quarts", (2.4, -3.4, 1.2), (0, -.05, .53)),
                       ("dos", (1.6, 3.8, 1.3), (0, 0, .5)), ("tete", (.95, -2.0, 1.05), (0, -.52, .90)), ("tete_profil", (2.0, -.52, .92), (0, -.52, .90))):
    cam.location = pos
    cam.rotation_euler = (Vector(vise) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    r.filepath = os.path.join(sortie, nom + ".png")
    bpy.ops.render.render(write_still=True)
