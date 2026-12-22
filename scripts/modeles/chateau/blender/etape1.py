"""Château, étape 1 (Blender) : construit les volumes calés (calage.json) et les rend avec les caméras de chaque vue.

Usage : Blender --background --factory-startup --python etape1.py
Écrit captures/blender/chateau/etape1/volumes.blend et rendu_<vue>.png (fond transparent, lumière dorée rasante).
"""
import json
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
import volumes as V  # noqa: E402

RACINE = os.path.abspath(os.path.join(ICI, '../../../..'))
SORTIE = os.path.join(RACINE, 'captures/blender/chateau/etape1')
TAILLE = {'a': (656, 600), 'b': (656, 600), 'c': (656, 599), 'd': (656, 599)}
ZC = 60.0


def materiau(nom, couleur, rugosite):
    m = bpy.data.materials.new(nom)
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*couleur, 1)
    b.inputs['Roughness'].default_value = rugosite
    return m


def volumes(params):
    vol, _ = V.primitives(np.array([params[n] for n in V.NOMS]))
    col = bpy.data.collections.new('CHA_volumes')
    bpy.context.scene.collection.children.link(col)
    pierre = materiau('CHA_pierre', (.78, .62, .55), .8)
    ardoise = materiau('CHA_ardoise', (.16, .19, .28), .55)
    for nom, P in vol:
        bm = bmesh.new()
        for p in P:
            bm.verts.new(p)
        bmesh.ops.convex_hull(bm, input=bm.verts)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        me = bpy.data.meshes.new('CHA_' + nom)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(ardoise if any(k in nom for k in ('cone', 'toit', 'fleche', 'epi')) else pierre)
        ob = bpy.data.objects.new('CHA_' + nom, me)
        col.objects.link(ob)


def camera(nom, cam, taille):
    th, ph, s, u0, v0, D = cam
    th, ph = np.radians(th), np.radians(ph)
    f = -np.array([np.sin(th) * np.cos(ph), -np.cos(th) * np.cos(ph), np.sin(ph)])
    C = np.array([0, 0, ZC]) - D * f
    cd = bpy.data.cameras.new(nom)
    W, H = taille
    cd.sensor_fit = 'HORIZONTAL'
    cd.sensor_width = 36
    cd.lens = s * D * 36 / W
    cd.shift_x = -(u0 - W / 2) / max(W, H)
    cd.shift_y = (v0 - H / 2) / max(W, H)
    cd.clip_end = 5000
    ob = bpy.data.objects.new(nom, cd)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = C
    ob.rotation_euler = Vector(f).to_track_quat('-Z', 'Y').to_euler()
    return ob


def main():
    d = json.load(open(os.path.join(SORTIE, 'calage.json')))
    sc = bpy.context.scene
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    volumes(d['params'])
    soleil = bpy.data.objects.new('soleil', bpy.data.lights.new('soleil', 'SUN'))
    sc.collection.objects.link(soleil)
    soleil.data.energy = 4.5
    soleil.data.color = (1, .74, .46)
    soleil.rotation_euler = (np.radians(76), 0, np.radians(-40))
    sc.world = bpy.data.worlds.new('monde')
    sc.world.use_nodes = True
    sc.world.node_tree.nodes['Background'].inputs['Color'].default_value = (.08, .07, .12, 1)
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 24
    sc.cycles.device = 'GPU'
    try:
        bpy.context.preferences.addons['cycles'].preferences.compute_device_type = 'METAL'
        bpy.context.preferences.addons['cycles'].preferences.get_devices()
        for dev in bpy.context.preferences.addons['cycles'].preferences.devices:
            dev.use = True
    except Exception:
        sc.cycles.device = 'CPU'
    sc.render.film_transparent = True
    sc.view_settings.view_transform = 'AgX'
    for v, cam in d['cameras'].items():
        sc.camera = camera('camera_' + v, cam, TAILLE[v])
        sc.render.resolution_x, sc.render.resolution_y = TAILLE[v]
        sc.render.filepath = os.path.join(SORTIE, f'rendu_{v}.png')
        bpy.ops.render.render(write_still=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SORTIE, 'volumes.blend'))
    print('volumes', len(bpy.data.collections['CHA_volumes'].objects))


if __name__ == '__main__':
    main()
