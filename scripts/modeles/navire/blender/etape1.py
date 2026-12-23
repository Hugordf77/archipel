"""Étape 1 : rend les volumes sous les quatre angles de la référence. blender --python etape1.py -- <travaux> [vue...]"""
import json
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import calage as C  # noqa: E402
import volumes as V  # noqa: E402

L, H = 1536, 1024
# vergues tournées sur les vues de côté, droites de face et de dos, comme sur l'image
BRASSE = {'bas': 33, 'haut': 0, 'face': 0, 'dos': 0}

ZONES = {'haut': (120, 0, 800, 505), 'bas': (10, 505, 815, 990), 'face': (1000, 0, 1310, 508), 'dos': (1010, 512, 1300, 1012)}


def camera(c):
    az, el, D, foc, u0, v0, ro = c
    f, d, h = C.base(az, el, ro)
    cd = bpy.data.cameras.new('vue')
    cd.sensor_fit, cd.sensor_width = 'HORIZONTAL', 36
    cd.lens = foc * 36 / L
    cd.shift_x, cd.shift_y = -(u0 - L / 2) / L, (v0 - H / 2) / L
    cd.clip_start, cd.clip_end = 1, 3000
    o = bpy.data.objects.new('vue', cd)
    bpy.context.scene.collection.objects.link(o)
    m = Matrix((d, h, -f)).transposed().to_4x4()
    o.matrix_world = Matrix.Translation(Vector(C.CENTRE - D * f)) @ m
    return o, Vector(d), Vector(h), Vector(f)


def main():
    a = sys.argv[sys.argv.index('--') + 1:]
    trav, vues = a[0], a[1:] or list(BRASSE)
    cal = json.load(open(trav + '/calage.json'))
    sc = bpy.context.scene
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    sc.world = bpy.data.worlds.new('ciel')
    sc.world.use_nodes = True
    sc.world.node_tree.nodes['Background'].inputs['Color'].default_value = (.2, .21, .24, 1)
    sc.render.engine = 'CYCLES'
    sc.cycles.samples, sc.cycles.use_denoising = 16, True
    try:
        p = bpy.context.preferences.addons['cycles'].preferences
        p.compute_device_type = 'METAL'
        p.get_devices()
        for q in p.devices:
            q.use = True
        sc.cycles.device = 'GPU'
    except Exception:
        sc.cycles.device = 'CPU'
    sc.render.film_transparent = True
    sc.view_settings.view_transform = 'AgX'
    sc.render.resolution_x, sc.render.resolution_y = L, H
    sc.render.resolution_percentage = int(os.environ.get('ECHELLE', 100))
    # seule la zone utile de chaque vue est calculée
    sc.render.use_border, sc.render.use_crop_to_border = True, False
    for v in vues:
        x0, y0, x1, y1 = ZONES[v]
        sc.render.border_min_x, sc.render.border_max_x = x0 / L, x1 / L
        sc.render.border_min_y, sc.render.border_max_y = 1 - y1 / H, 1 - y0 / H
        col = V.volumes(BRASSE[v])
        cam, d, h, f = camera(cal[v])
        sc.camera = cam
        so = bpy.data.objects.new('soleil', bpy.data.lights.new('soleil', 'SUN'))
        so.data.energy, so.data.angle = 3.0, .15
        so.rotation_euler = (f * .55 - h * .8 + d * .7).to_track_quat('-Z', 'Y').to_euler()
        sc.collection.objects.link(so)
        sc.render.filepath = os.path.join(trav, f'e1-{v}.png')
        bpy.ops.render.render(write_still=True)
        tri = sum(sum(len(q.vertices) - 2 for q in o.data.polygons) for o in col.objects if o.type == 'MESH')
        print('ETAPE1', v, 'triangles avant épaisseur', tri)
        if v == vues[-1]:
            bpy.ops.wm.save_as_mainfile(filepath=os.path.join(trav, 'volumes.blend'), compress=True)
        for o in list(col.objects) + [cam, so]:
            bpy.data.objects.remove(o)
        bpy.data.collections.remove(col)


if __name__ == '__main__':
    main()
