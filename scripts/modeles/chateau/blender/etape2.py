"""Château, étape 2 (Blender) : construit le catalogue des modules, pose les biseaux, contrôle et rend chaque module.

Usage : Blender --background --factory-startup --python etape2.py [-- module1,module2]
Écrit captures/blender/chateau/etape2/ : modules.blend, modules.json, <module>_face|profil|gros.png.
Contrôles automatiques par module : pas de trou (arêtes non variétés), pas de face retournée (volume de chaque coque
positif), pas d'angle vif (arêtes à plus de 60° entre faces, après biseau : au plus 0,1 % de la longueur), cotes D1 attendues (± 3 %).
"""
import json
import math
import os
import sys
import time

import bmesh
import bpy
from mathutils import Vector

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
import modules as M  # noqa: E402

RACINE = os.path.abspath(os.path.join(ICI, '../../../..'))
SORTIE = os.path.join(RACINE, 'captures/blender/chateau/etape2')
BISEAU = .03
ANGLE_VIF = 60
PART_VIVE_MAX = .001  # arêtes vives tolérées : 0,1 % de la longueur des arêtes (restes du biseau écrêté)

# nom : (constructeur, point visé du gros plan, direction de la caméra depuis ce point, cotes attendues {axe: m})
CATALOGUE = {
    'merlon': (lambda: M.merlon(True), (.5, -.3, 1.9), (-.5, -1, .4), {'x': 1.7, 'z': 2.1}),
    'console': (M.console, (0, -.6, .8), (-.7, -1, -.2), {'x': .55, 'y': .95, 'z': 1.35}),
    'archere': (M.archere_sur_mur, (0, 0, 1.6), (-.3, -1, .1), {'x': 2.4, 'z': 3.0}),
    'baie': (M.baie, (-.5, -.1, 2.2), (-.4, -1, .2), {'x': 1.68}),
    'remplage': (M.remplage, (0, .1, 5.6), (-.3, -1, .1), {'x': 4.2}),
    'pinacle': (M.pinacle, (0, 0, 3.3), (-.6, -1, .2), {'z': 5.0}),
    'epi': (lambda: M.epi(4.5), (0, 0, 2.2), (-.5, -1, .2), {'z': 4.5}),
    'lucarne': (M.lucarne, (-1.0, -.4, 4.8), (-.5, -1, .3), {'z': 7.0}),
    'echauguette': (M.echauguette, (0, -1.6, 1.5), (-.4, -1, .1), {}),
    'couronnement': (lambda: M.couronnement(9.3, 0), (0, -10.3, .4), (-.4, -1, .3), {}),
    'tour': (M.tour, (0, -9.9, 31.4), (-.4, -1, .3), {'z': 69.5}),
    'courtine': (M.courtine, (-8.5, -3, 27.2), (-.5, -1, .25), {'x': 20.0}),
    'galerie': (M.galerie, (0, -8.2, .9), (-.4, -1, .3), {}),
    'fleche': (M.fleche, (0, -3.6, 4.0), (-.4, -1, .2), {}),
    'tourelle': (M.tourelle, (0, -2.9, 11.8), (-.4, -1, .1), {}),
    'banniere': (M.banniere, (0, -.2, 6.0), (-.3, -1, .1), {}),
    'fanion': (M.fanion, (.8, 0, 2.6), (-.3, -1, .1), {}),
}


def objet(nom, bm):
    me = bpy.data.meshes.new('CHA_mod_' + nom)
    bm.to_mesh(me)
    bm.free()
    for m in M.materiaux():
        me.materials.append(m)
    ob = bpy.data.objects.new('CHA_mod_' + nom, me)
    bpy.data.collections['CHA_modules'].objects.link(ob)
    mod = ob.modifiers.new('biseau', 'BEVEL')
    mod.width, mod.segments, mod.limit_method = BISEAU, 3, 'ANGLE'
    mod.angle_limit = math.radians(30)
    mod.use_clamp_overlap = True
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    neuf = bpy.data.meshes.new_from_object(ev)
    ob.modifiers.clear()
    ancien = ob.data
    ob.data = neuf
    bpy.data.meshes.remove(ancien)
    neuf.name = 'CHA_mod_' + nom
    neuf.shade_smooth()
    neuf.set_sharp_from_angle(angle=math.radians(40))
    # normales pondérées par l'aire : les grands plats restent plats, le biseau porte l'arrondi (pas d'ombrage en diagonale)
    wn = ob.modifiers.new('normales', 'WEIGHTED_NORMAL')
    wn.mode, wn.keep_sharp = 'FACE_AREA', True
    return ob


def controles(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.faces.ensure_lookup_table()
    trous = sum(1 for e in bm.edges if not e.is_manifold)
    vu = [False] * len(bm.faces)
    coques = retournees = 0
    for f0 in bm.faces:
        if vu[f0.index]:
            continue
        coques += 1
        pile, vol = [f0], 0.0
        vu[f0.index] = True
        o = f0.verts[0].co.copy()  # volume calculé autour de la coque (précision des petites coques loin de l'origine)
        while pile:
            f = pile.pop()
            v = [x.co - o for x in f.verts]
            for i in range(1, len(v) - 1):
                vol += v[0].dot(v[i].cross(v[i + 1])) / 6
            for e in f.edges:
                for g in e.link_faces:
                    if not vu[g.index]:
                        vu[g.index] = True
                        pile.append(g)
        retournees += vol < 0
    total = vif = 0.0
    amax = 0.0
    for e in bm.edges:
        if e.is_manifold:
            a = math.degrees(e.calc_face_angle(0))
            lg = e.calc_length()
            total += lg
            if a > ANGLE_VIF:
                vif += lg
            amax = max(amax, a)
    bm.free()
    return {'aretes_non_varietes': trous, 'coques': coques, 'coques_retournees': int(retournees),
            'aretes_vives_m': round(vif, 3), 'part_vive': round(vif / max(total, 1e-9), 5), 'angle_max': round(amax, 1)}


def boite_englobante(ob):
    c = [ob.matrix_world @ Vector(p) for p in ob.bound_box]
    lo = Vector((min(p.x for p in c), min(p.y for p in c), min(p.z for p in c)))
    hi = Vector((max(p.x for p in c), max(p.y for p in c), max(p.z for p in c)))
    return lo, hi


def scene():
    sc = bpy.context.scene
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    sc.collection.children.link(bpy.data.collections.new('CHA_modules'))
    soleil = bpy.data.objects.new('soleil', bpy.data.lights.new('soleil', 'SUN'))
    sc.collection.objects.link(soleil)
    soleil.data.energy, soleil.data.color, soleil.data.angle = 4.0, (1, .78, .52), math.radians(1.5)
    soleil.rotation_euler = Vector((.45, .75, -.5)).to_track_quat('-Z', 'Y').to_euler()
    sc.world = bpy.data.worlds.new('monde')
    sc.world.use_nodes = True
    fond = sc.world.node_tree.nodes['Background']
    fond.inputs['Color'].default_value = (.42, .4, .55, 1)
    fond.inputs['Strength'].default_value = .45
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 64
    sc.cycles.use_denoising = True
    sc.cycles.device = 'GPU'
    try:
        pr = bpy.context.preferences.addons['cycles'].preferences
        pr.compute_device_type = 'METAL'
        pr.get_devices()
        for dev in pr.devices:
            dev.use = True
    except Exception:
        sc.cycles.device = 'CPU'
    sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = 640
    sc.view_settings.view_transform = 'AgX'
    cam = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    return sc, cam


def rendus(sc, cam, ob, nom, vise, direction):
    lo, hi = boite_englobante(ob)
    c = (lo + hi) / 2
    d = hi - lo
    cd = cam.data
    vues = {
        'face': ('ORTHO', Vector((c.x, lo.y - 200, c.z)), Vector((0, 1, 0)), max(d.x, d.z) * 1.12),
        'profil': ('ORTHO', Vector((hi.x + 200, c.y, c.z)), Vector((-1, 0, 0)), max(d.y, d.z) * 1.12),
    }
    dv = Vector(direction).normalized()
    vues['gros'] = ('PERSP', Vector(vise) + dv * 2.0, -dv, None)
    for v, (typ, pos, regard, echelle) in vues.items():
        cd.type = typ
        cd.clip_start, cd.clip_end = .01, 1000
        if typ == 'ORTHO':
            cd.ortho_scale = echelle
        else:
            cd.lens, cd.sensor_width = 28, 36
        cam.location = pos
        cam.rotation_euler = regard.to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(SORTIE, f'{nom}_{v}.png')
        bpy.ops.render.render(write_still=True)


def main():
    os.makedirs(SORTIE, exist_ok=True)
    choix = sys.argv[sys.argv.index('--') + 1].split(',') if '--' in sys.argv else list(CATALOGUE)
    sc, cam = scene()
    chemin = os.path.join(SORTIE, 'modules.json')
    res = json.load(open(chemin)) if os.path.exists(chemin) and choix != list(CATALOGUE) else {}
    obs = {}
    for nom in choix:
        f, vise, direction, cotes = CATALOGUE[nom]
        t0 = time.time()
        ob = objet(nom, f())
        obs[nom] = ob
        lo, hi = boite_englobante(ob)
        d = hi - lo
        mes = {'x': d.x, 'y': d.y, 'z': d.z}
        ctl = controles(ob)
        ecarts = {k: {'attendu': v, 'mesure': round(mes[k], 3), 'ok': abs(mes[k] - v) <= .03 * v} for k, v in cotes.items()}
        tri = sum(len(p.vertices) - 2 for p in ob.data.polygons)
        ok = ctl['aretes_non_varietes'] == 0 and ctl['coques_retournees'] == 0 and ctl['part_vive'] <= PART_VIVE_MAX and all(
            e['ok'] for e in ecarts.values())
        res[nom] = {'dimensions': [round(d.x, 2), round(d.y, 2), round(d.z, 2)], 'triangles': tri, 'controles': ctl,
                    'cotes': ecarts, 'ok': ok, 'secondes': round(time.time() - t0, 1)}
        print('MODULE', nom, json.dumps(res[nom], ensure_ascii=False), flush=True)
    for nom, ob in obs.items():
        for o in obs.values():
            o.hide_render = o is not ob
        rendus(sc, cam, ob, nom, CATALOGUE[nom][1], CATALOGUE[nom][2])
    for ob in obs.values():
        ob.hide_render = False
    json.dump(res, open(chemin, 'w'), indent=1, ensure_ascii=False)
    if choix == list(CATALOGUE):
        x = 0.0
        for ob in obs.values():
            lo, hi = boite_englobante(ob)
            ob.location.x += x - lo.x
            x += (hi.x - lo.x) + 3
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SORTIE, 'modules.blend'))


if __name__ == '__main__':
    main()
