"""Étape 3 : navire complet, quatre vues de la référence et quatre gros plans. blender --python etape3.py -- <travaux> [vue...]
    vues : bas haut face dos, puis proue poupe pont mature ; RAYONS et ECHELLE pour des essais rapides
"""
import json
import math
import os
import sys
import time

import bpy
from mathutils import Vector as V

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import etape1 as E  # noqa: E402
import forme as F  # noqa: E402
import navire as N  # noqa: E402
import pieces as P  # noqa: E402

PLANS = {  # caméra (x, s, z), visée, champ vertical, largeur, hauteur, angle des vergues
    'proue': ((6.2, -4.6, 6.6), (.4, 3.2, 6.0), 40, 1000, 800, 14),
    'poupe': ((8.6, 40.5, 10.6), (.2, 29.6, 8.2), 40, 1000, 800, 14),
    'pont': ((3.2, 8.6, 10.6), (-.6, 17.6, 4.6), 58, 1000, 800, 14),
    'voute': ((-7.5, 37.5, 3.4), (-.4, 29.5, 4.6), 40, 1000, 800, 14),  # contrôles, hors planche
    'bord': ((1.5, 13.2, 6.6), (4.6, 17.5, 4.5), 55, 1000, 800, 14),
    'tete': ((3.4, -2.6, 7.2), (.2, 1.4, 6.6), 32, 1000, 800, 14),
    'mature': ((9.5, 25.5, 12.0), (1.6, 15.6, 11.2), 52, 1000, 800, 14),
}


def main():
    a = sys.argv[sys.argv.index('--') + 1:]
    trav, vues = a[0], a[1:] or list(E.BRASSE) + ['proue', 'poupe', 'pont', 'mature']
    N.P_TRAV[0] = trav
    cal = json.load(open(trav + '/calage.json'))
    sc = bpy.context.scene
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    sc.render.engine = 'CYCLES'
    sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.max_bounces = int(os.environ.get('RAYONS', 24)), True, 4
    try:
        p = bpy.context.preferences.addons['cycles'].preferences
        p.compute_device_type = 'METAL'
        p.get_devices()
        for q in p.devices:
            q.use = True
        sc.cycles.device = 'GPU'
    except Exception:
        sc.cycles.device = 'CPU'
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.render.use_persistent_data = True
    t0 = time.time()
    mats = P.matieres(trav, .12) + P.matieres_decor(trav)
    fixe = bpy.data.collections.new('fixe')
    sc.collection.children.link(fixe)
    c1 = N.coque(mats, fixe)
    print('ETAPE3 coque', sum(c1.values()), c1)
    w = sc.world = bpy.data.worlds.new('ciel')
    w.use_nodes = True
    fond = w.node_tree.nodes['Background']
    so = bpy.data.objects.new('soleil', bpy.data.lights.new('soleil', 'SUN'))
    sc.collection.objects.link(so)
    mob, angle = None, None
    for v in vues:
        b = E.BRASSE[v] if v in E.BRASSE else PLANS[v][5]
        if b != angle:
            if mob:
                for o in list(mob.objects):
                    bpy.data.objects.remove(o)
                bpy.data.collections.remove(mob)
            mob = bpy.data.collections.new('mobile')
            sc.collection.children.link(mob)
            c2 = N.mature(mats, mob, b)
            angle = b
            vo, co = bpy.data.objects[[o.name for o in mob.objects if o.name.startswith('voiles')][0]], [o for o in fixe.objects if o.name.startswith('coque')][0]
            x = N.croise(vo, co)
            print('ETAPE3 toile traversée par la coque ou les haubans :', len(x), [tuple(round(q, 1) for q in vo.data.polygons[i].center) for i, _ in x[:4]])
            print('ETAPE3 mâture', sum(c2.values()), c2, 'TOTAL', sum(c1.values()) + sum(c2.values()), 'en', round(time.time() - t0), 's')
        ech = int(os.environ.get('ECHELLE', 0))
        if v in E.BRASSE:
            x0, y0, x1, y1 = E.ZONES[v]
            sc.render.resolution_x, sc.render.resolution_y = E.L, E.H
            sc.render.resolution_percentage = ech or 125
            sc.render.use_border, sc.render.use_crop_to_border = True, False
            sc.render.border_min_x, sc.render.border_max_x = x0 / E.L, x1 / E.L
            sc.render.border_min_y, sc.render.border_max_y = 1 - y1 / E.H, 1 - y0 / E.H
            cam, d, h, f = E.camera(cal[v])
            sc.render.film_transparent = True
            fond.inputs['Color'].default_value, fond.inputs['Strength'].default_value = (.44, .43, .46, 1), 1.25
            so.data.energy, so.data.angle, so.data.color = 6.0, .12, (1, .92, .83)
            so.rotation_euler = (f * .62 - h * .72 + d * .55).to_track_quat('-Z', 'Y').to_euler()
        else:
            c, t, fov, L, H, _ = PLANS[v]
            c, t = V(c) - V((0, F.MILIEU, 0)), V(t) - V((0, F.MILIEU, 0))
            cd = bpy.data.cameras.new(v)
            cd.sensor_fit, cd.angle = 'VERTICAL', math.radians(fov)
            cam = bpy.data.objects.new(v, cd)
            cam.location = c
            cam.rotation_euler = (t - c).to_track_quat('-Z', 'Y').to_euler()
            sc.collection.objects.link(cam)
            sc.render.use_border = False
            sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = L, H, ech or 100
            sc.render.film_transparent = False
            fond.inputs['Color'].default_value, fond.inputs['Strength'].default_value = (.46, .60, .78, 1), .85
            so.data.energy, so.data.angle, so.data.color = 4.4, .02, (1, .92, .80)
            so.rotation_euler = V((-.62, .45 if v != 'poupe' else -.55, -.62)).to_track_quat('-Z', 'Y').to_euler()
        sc.camera = cam
        sc.render.filepath = os.path.join(trav, f'e3-{v}.png')
        bpy.ops.render.render(write_still=True)
        print('ETAPE3 vue', v, round(time.time() - t0), 's')


if __name__ == '__main__':
    main()
