"""Aigle : rendus rapides d'un battement et de l'assise. blender -b jeu.blend --python vol.py -- <dossier> <instants.json>
Écrit vol_<n>.png ; poses et mannequin du cavalier calculés par vol.mjs. Lancé par vol.sh."""
import json
import os
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

a = sys.argv[sys.argv.index("--") + 1:]
S, INSTANTS = os.path.abspath(a[0]), a[1]
sys.argv = sys.argv[:sys.argv.index("--") + 1] + [S, "6", "aucune"]
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "apercu.py")).read().split("for nom in vues:")[0])  # matières, lumière, caméra
r.resolution_x, r.resolution_y = 640, 440
VUES_VOL = dict(cote=((8.5, -6.2, 1.6), (0, -.2, .25), 42), assise=((2.6, -2.7, 1.9), (0, -.95, .95), 50), assise_face=((.9, -4.3, 2.0), (0, -.95, .9), 50), arriere=((.4, 11, 4.6), (0, 0, .2), 46), dessus=((1.5, 5.5, 9), (0, 0, 0), 46))
G = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # jeu vers Blender
sq = bpy.data.objects["squelette"]
base = sq.matrix_world.copy()
m = bpy.data.materials.new("mannequin")
m.use_nodes = True
m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.05, .16, .55, 1)
for n, i in enumerate(json.load(open(INSTANTS))):
    pose = G @ Matrix.Translation((0, i["souleve"], 0)) @ Quaternion(i["corps"]).to_matrix().to_4x4() @ G.inverted()
    sq.matrix_world = pose @ base
    for os_, q in i["os"].items():
        if os_ in sq.pose.bones:
            b = sq.pose.bones[os_]
            b.rotation_mode, b.rotation_quaternion = "QUATERNION", q
    corps = []
    for p, q, ray in i["membres"]:
        p, q = (pose @ G @ Vector(v) for v in (p, q))
        for k in range(7):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=8, radius=ray, location=p.lerp(q, k / 6))
            corps.append(bpy.context.object)
            corps[-1].data.materials.append(m)
            if p == q:
                break
    pos, vise, f = VUES_VOL[i["vue"]]
    cam.location, cam.data.lens = pos, f
    cam.rotation_euler = (Vector(vise) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    r.filepath = os.path.join(S, "vol_%02d.png" % n)
    bpy.ops.render.render(write_still=True)
    for o in corps:
        bpy.data.objects.remove(o)
