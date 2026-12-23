"""Étape 4 : les trois navires côte à côte, et les trois niveaux de distance. blender --python etape4.py -- <travaux> [flotte|niveaux|ports...]"""
import math
import os
import sys
import time

import bpy
from mathutils import Matrix, Vector as V

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import navire as N  # noqa: E402
import pieces as P  # noqa: E402

# teinte du bois (facteur), usure (part de gris), port des voiles
NAVIRES = {'gonflee': ((1.0, .97, .94), .0), 'roulee': ((.60, .50, .46), .10), 'serree': ((.98, .95, .90), .42)}


def teinte(mats, bois, usure):
    """copie des matières du bois, teintée"""
    out = []
    for m in mats:
        if m.name.startswith('navire') and 'toile' not in m.name and 'decor' not in m.name and 'lanterne' not in m.name:
            m = m.copy()
            nt = m.node_tree
            b = nt.nodes['Principled BSDF']
            src = b.inputs['Base Color'].links[0].from_socket
            hs = nt.nodes.new('ShaderNodeHueSaturation')
            hs.inputs['Saturation'].default_value = 1 - usure
            mu = nt.nodes.new('ShaderNodeMix')
            mu.data_type, mu.blend_type = 'RGBA', 'MULTIPLY'
            mu.inputs[0].default_value = 1
            mu.inputs[7].default_value = (*bois, 1)
            nt.links.new(src, hs.inputs['Color'])
            nt.links.new(hs.outputs[0], mu.inputs[6])
            nt.links.new(mu.outputs[2], b.inputs['Base Color'])
        out.append(m)
    return out


def navire(sc, mats, port, niv, place):
    c = bpy.data.collections.new(f'{port}{niv}')
    sc.collection.children.link(c)
    ma = teinte(mats, *NAVIRES[port])
    a = N.coque(ma, c, niv)
    br, em = N.PORTS[port]
    b = N.mature(ma, c, br, em, port, niv)
    for o in c.objects:
        o.matrix_world = place @ o.matrix_world
    return sum(a.values()) + sum(b.values()), c


def main():
    a = sys.argv[sys.argv.index('--') + 1:]
    trav, vues = a[0], a[1:] or ['flotte', 'niveaux']
    N.P_TRAV[0] = trav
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
    mats = P.matieres(trav, .12) + P.matieres_decor(trav)
    w = sc.world = bpy.data.worlds.new('ciel')
    w.use_nodes = True
    f = w.node_tree.nodes['Background']
    f.inputs['Color'].default_value, f.inputs['Strength'].default_value = (.46, .60, .78, 1), .9
    so = bpy.data.objects.new('soleil', bpy.data.lights.new('soleil', 'SUN'))
    so.data.energy, so.data.angle, so.data.color = 4.6, .02, (1, .93, .82)
    so.rotation_euler = V((-.72, .42, -.56)).to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(so)
    # eau : simple plan sombre à la flottaison
    m = bpy.data.materials.new('eau')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value, b.inputs['Roughness'].default_value = (.03, .09, .11, 1), .16
    me = bpy.data.meshes.new('eau')
    me.from_pydata([(-3000, -3000, 2), (3000, -3000, 2), (3000, 3000, 2), (-3000, 3000, 2)], [], [(0, 1, 2, 3)])
    me.materials.append(m)
    sc.collection.objects.link(bpy.data.objects.new('eau', me))

    def rend(nom, c, t, fov, L, H):
        cd = bpy.data.cameras.new(nom)
        cd.sensor_fit, cd.angle, cd.clip_end = 'VERTICAL', math.radians(fov), 5000
        cam = bpy.data.objects.new(nom, cd)
        cam.location = c
        cam.rotation_euler = (V(t) - V(c)).to_track_quat('-Z', 'Y').to_euler()
        sc.collection.objects.link(cam)
        sc.camera = cam
        sc.render.resolution_x, sc.render.resolution_y = L, H
        sc.render.resolution_percentage = int(os.environ.get('ECHELLE', 100))
        sc.render.filepath = f'{trav}/e4-{nom}.png'
        bpy.ops.render.render(write_still=True)

    t0 = time.time()
    if 'flotte' in vues:
        cols = []
        for i, p in enumerate(NAVIRES):
            n, c = navire(sc, mats, p, 0, Matrix.Translation(((i - 1) * 35, 0, 0)) @ Matrix.Rotation(math.radians((-41, -50, -59)[i]), 4, 'Z'))
            cols.append(c)
            print('ETAPE4', p, 'triangles', n, round(time.time() - t0), 's')
        so.rotation_euler = V((.42, .70, -.52)).to_track_quat('-Z', 'Y').to_euler()
        rend('flotte', (0, -175, 17), (-1, 0, 9.6), 13.4, 2000, 780)
        for p, c, t, f in (('roulee', (8, -34, 13), (0, 0, 13.4), 24), ('serree', (43, -30, 14), (35, 0, 13.6), 26)):
            rend('gros-' + p, c, t, f, 1000, 760)
        print('ETAPE4 vues', round(time.time() - t0), 's')
        for c in cols:
            for o in list(c.objects):
                bpy.data.objects.remove(o)
    if 'niveaux' in vues:
        so.rotation_euler = V((-.72, .42, -.56)).to_track_quat('-Z', 'Y').to_euler()
        # chaque passage, avant et après, à la distance où il se fait
        for niv in (0, 1, 2):
            for p in NAVIRES if niv else ('gonflee',):
                n, c = navire(sc, mats, p, niv, Matrix())
                print('ETAPE4 niveau', niv, p, 'triangles', n)
                if p == 'gonflee':
                    for d, k in ((60, 'pres'), (250, 'loin')):
                        if (d, niv) in ((60, 0), (60, 1), (250, 1), (250, 2)):
                            q = V((.80, -.60, 0)) * d
                            rend(f'niv-{k}-{niv}', (q.x, q.y, 6), (0, 0, 9.5), 26 if d == 60 else 6.4, 800, 700)
                            rend(f'vrai-{k}-{niv}', (q.x, q.y, 6), (0, 0, 9.5), 55, 1920, 1080) if d == 250 else None
                for o in list(c.objects):
                    bpy.data.objects.remove(o)
        print('ETAPE4 niveaux', round(time.time() - t0), 's')


if __name__ == '__main__':
    main()
