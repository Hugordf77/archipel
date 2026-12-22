"""Château, étape 3 (Blender) : pièce témoin, la tour du portail de gauche au niveau final.

Usage : Blender --background --factory-startup --python etape3.py [-- sans_rendu]
Écrit captures/blender/chateau/etape3/ :
  temoin.blend, mesures.json (triangles, contrôles et comptes par couche) ;
  vue_3m_baie.png, vue_3m_pied.png, vue_30m.png, vue_300m.png (gros plans demandés par le plan) ;
  dans_volumes_a.png (la tour posée dans les volumes de l'étape 1, caméra calée de la vue de face) ;
  iou_temoin_a.png, iou_volumes_a.png (silhouettes pour l'IoU, calculée par planche3.py).
Contrôles : pas de trou, pas de coque retournée ; pierre (noyau, appareil, détails) : arêtes vives ≤ 0,1 %.
"""
import json
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
import etape1 as E1  # noqa: E402
import etape2 as E2  # noqa: E402
import temoin as T  # noqa: E402

RACINE = os.path.abspath(os.path.join(ICI, '../../../..'))
SORTIE = os.path.join(RACINE, 'captures/blender/chateau/etape3')
SOLEIL = Vector((-.75, -.5, .42)).normalized()  # vers le soleil : bas, devant à gauche, comme l'image
PIERRE = ('noyau', 'appareil', 'details')


def fusion_lots(*lots):
    out = T.Lot()
    for L in lots:
        for V, C, ta, bo, ma in zip(L.V, L.C, L.tailles, L.boucles, L.mats):
            out.V.append(V)
            out.C.append(C)
            out.tailles.append(ta)
            out.boucles.append(bo + out.n)
            out.mats.append(ma)
        out.n += L.n
    return out


def objet(col, nom, me, mats, biseau=None, segments=2):
    for m in mats:
        me.materials.append(m)
    ob = bpy.data.objects.new('CHA_temoin_' + nom, me)
    col.objects.link(ob)
    if biseau:
        mod = ob.modifiers.new('biseau', 'BEVEL')
        mod.width, mod.segments, mod.limit_method = biseau, segments, 'ANGLE'
        mod.angle_limit = math.radians(30)
        mod.use_clamp_overlap = True
        ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
        neuf = bpy.data.meshes.new_from_object(ev)
        ob.modifiers.clear()
        ancien = ob.data
        ob.data = neuf
        bpy.data.meshes.remove(ancien)
        neuf.name = 'CHA_temoin_' + nom
    ob.data.shade_smooth()
    ob.data.set_sharp_from_angle(angle=math.radians(40))
    if biseau:
        wn = ob.modifiers.new('normales', 'WEIGHTED_NORMAL')
        wn.mode, wn.keep_sharp = 'FACE_AREA', True
    return ob


def arbre(ob):
    return BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get())


def scene():
    sc = bpy.context.scene
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    soleil = bpy.data.objects.new('soleil', bpy.data.lights.new('soleil', 'SUN'))
    sc.collection.objects.link(soleil)
    soleil.data.energy, soleil.data.color, soleil.data.angle = 4.5, (1, .74, .48), math.radians(1.0)
    soleil.rotation_euler = (-SOLEIL).to_track_quat('-Z', 'Y').to_euler()
    sc.world = bpy.data.worlds.new('ciel')
    sc.world.use_nodes = True
    nt = sc.world.node_tree
    fond = nt.nodes['Background']
    fond.inputs['Color'].default_value = (.20, .23, .38, 1)  # lumière du ciel : bleu lavande
    fond.inputs['Strength'].default_value = 1.0
    vu = nt.nodes.new('ShaderNodeBackground')  # ce que voit la caméra : dégradé du couchant
    sz = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(nt.nodes.new('ShaderNodeTexCoord').outputs['Window'], sz.inputs[0])
    rampe = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(sz.outputs['Y'], rampe.inputs['Fac'])
    el = rampe.color_ramp.elements
    el[0].position, el[0].color = 0.0, (.85, .45, .32, 1)
    el[1].position, el[1].color = 1.0, (.12, .2, .5, 1)
    m = el.new(.45)
    m.color = (.45, .38, .6, 1)
    nt.links.new(rampe.outputs['Color'], vu.inputs['Color'])
    mx = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(nt.nodes.new('ShaderNodeLightPath').outputs['Is Camera Ray'], mx.inputs[0])
    nt.links.new(fond.outputs[0], mx.inputs[1])
    nt.links.new(vu.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], nt.nodes['World Output'].inputs['Surface'])
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 128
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
    sc.render.use_persistent_data = True
    sc.view_settings.view_transform = 'AgX'
    for look in ('AgX - Punchy', 'Punchy'):
        try:
            sc.view_settings.look = look
            break
        except TypeError:
            pass
    cam = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    return sc, cam


def sol(col, mats):
    """Sol de neige au pied du talus (z = -10), pour les rendus seulement."""
    lot = T.Lot()
    n = 96
    a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    V = np.concatenate([[[0, 0, -10.02]], np.stack([140 * np.cos(a), 140 * np.sin(a), np.full(n, -10.02)], 1)])
    F = np.array([[0, 1 + i, 1 + (i + 1) % n] for i in range(n)])
    lot.ajoute(V, F, T.N, (0, 0, .5, 1))
    return objet(col, 'sol', lot.maillage('CHA_temoin_sol'), mats)


def vue(sc, cam, fichier, cible, direction, distance, lens, res, transparent=False):
    d = Vector(direction).normalized()
    cam.data.type = 'PERSP'
    cam.data.lens = lens
    cam.data.sensor_fit = 'VERTICAL' if res[1] > res[0] else 'HORIZONTAL'
    cam.data.sensor_width, cam.data.sensor_height = 36, 24
    cam.data.shift_x = cam.data.shift_y = 0
    cam.data.clip_start, cam.data.clip_end = .05, 5000
    cam.location = Vector(cible) + d * distance
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = transparent
    sc.render.filepath = os.path.join(SORTIE, fichier)
    bpy.ops.render.render(write_still=True)


def main():
    os.makedirs(SORTIE, exist_ok=True)
    sans_rendu = '--' in sys.argv and 'sans_rendu' in sys.argv[sys.argv.index('--') + 1:]
    t0 = time.time()
    sc, cam = scene()
    mats = T.matieres()
    col = bpy.data.collections.new('CHA_temoin')
    sc.collection.children.link(col)
    t = T.Tour()
    rng = np.random.default_rng(20261220)
    mes = {'cotes': {'R': t.R, 'parapet': t.H, 'egout': t.ze, 'pointe': t.ze + t.hc, 'pose': T.POSE}, 'comptes': {},
           'couches': {}}
    journal = []

    def note(m):
        journal.append((round(time.time() - t0, 1), m))
        print('ETAPE3', round(time.time() - t0, 1), m, flush=True)

    bm_noyau = T.noyau(t)
    me = bpy.data.meshes.new('CHA_temoin_noyau')
    bm_noyau.to_mesh(me)
    T.usure_noyau(t, me)
    obs = {'noyau': objet(col, 'noyau', me, mats, .03, 3)}
    bm_det = T.details(t)
    me = bpy.data.meshes.new('CHA_temoin_details')
    bm_det.to_mesh(me)
    V = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', V)
    ca = me.color_attributes.new('usure', 'FLOAT_COLOR', 'POINT')
    V = V.reshape(-1, 3)
    ton = .35 + .3 * np.sin(V[:, 0] * 1.7 + np.cos(V[:, 1] * 1.3)) * np.cos(V[:, 2] * .9)
    ca.data.foreach_set('color', T.usure(t, V, ton, .85)
                        .astype(np.float32).ravel())
    obs['details'] = objet(col, 'details', me, mats, .03, 3)
    note('noyau et détails')
    lot, mes['comptes']['blocs'] = T.appareil(t, rng)
    obs['appareil'] = objet(col, 'appareil', lot.maillage('CHA_temoin_appareil'), mats, .02, 2)
    note('appareil : %d blocs' % mes['comptes']['blocs'])
    lot, mes['comptes']['ardoises'] = T.ardoises(t, rng)
    obs['ardoises'] = objet(col, 'ardoises', lot.maillage('CHA_temoin_ardoises'), mats)
    note('ardoises : %d' % mes['comptes']['ardoises'])
    lot, mes['comptes']['glacons'] = T.givre(t, rng)
    obs['givre'] = objet(col, 'givre', lot.maillage('CHA_temoin_givre'), mats)
    note('givre : %d glaçons' % mes['comptes']['glacons'])
    tous = [arbre(obs[k]) for k in ('noyau', 'details', 'appareil', 'ardoises')]
    me, surf = T.neige([bm_noyau, bm_det], tous)
    mes['comptes']['neige_m2'] = round(surf, 1)
    mes['comptes']['neige_coques_ecartees'] = T.neige.ecartees
    me.name = 'CHA_temoin_neige'
    obs['neige'] = objet(col, 'neige', me, mats)
    note('neige : %.1f m²' % surf)
    mur = [tous[0], tous[2]]
    lm, mes['comptes']['coussins_mousse'] = T.mousse(t, mur, rng)
    ll, mes['comptes']['feuilles_lierre'] = T.lierre(t, mur, rng)
    obs['vegetal'] = objet(col, 'vegetal', fusion_lots(lm, ll).maillage('CHA_temoin_vegetal'), mats)
    note('mousse : %d coussins ; lierre : %d feuilles' % (mes['comptes']['coussins_mousse'],
                                                         mes['comptes']['feuilles_lierre']))
    ok = True
    for k, ob in obs.items():
        ctl = E2.controles(ob)
        tri = sum(len(p.vertices) - 2 for p in ob.data.polygons)
        bon = ctl['aretes_non_varietes'] == 0 and ctl['coques_retournees'] == 0
        if k in PIERRE:
            bon = bon and ctl['part_vive'] <= E2.PART_VIVE_MAX
        ok = ok and bon
        mes['couches'][k] = {'triangles': tri, 'controles': ctl, 'ok': bon}
        note('contrôle %s : %d triangles, %s' % (k, tri, json.dumps(ctl)))
    mes['triangles'] = sum(c['triangles'] for c in mes['couches'].values())
    mes['ok'] = ok
    for ob in obs.values():
        ob.location = T.POSE
    terre = sol(col, mats)
    terre.location = T.POSE
    json.dump(mes, open(os.path.join(SORTIE, 'mesures.json'), 'w'), indent=1, ensure_ascii=False)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SORTIE, 'temoin.blend'))
    if sans_rendu:
        return
    X = Vector(T.POSE)
    # gros plans : 3 m (baie de face, pied du talus), 30 m (couronnement), 300 m (toute la tour), de devant à gauche
    vue(sc, cam, 'vue_3m_baie.png', X + Vector((0, -t.R - .2, 10.9)), (-.55, -1, .12), 3, 28, (1280, 960))
    a = math.radians(-112)
    rp = t.R + 2.2 - 1.95 * (1.5 / 15.6) + .03
    vue(sc, cam, 'vue_3m_pied.png', X + Vector((rp * math.cos(a), rp * math.sin(a), -8.5)),
        (math.cos(a) - .35, math.sin(a), .35), 3, 28, (1280, 960))
    vue(sc, cam, 'vue_30m.png', X + Vector((0, 0, 38)), (-.45, -1, .25), 30, 35, (1024, 1280))
    vue(sc, cam, 'vue_300m.png', X + Vector((0, 0, 29)), (-.45, -1, .2), 300, 72, (720, 1280))
    note('gros plans')
    # la tour dans les volumes de l'étape 1, caméra calée de la vue de face
    d = json.load(open(os.path.join(RACINE, 'captures/blender/chateau/etape1/calage.json')))
    E1.volumes(d['params'])
    argile = bpy.data.materials.new('argile')
    argile.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.55, .53, .57, 1)
    toit = bpy.data.materials.new('argile_toit')
    toit.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.22, .24, .3, 1)
    vol = bpy.data.collections['CHA_volumes']
    tpg = [o for o in vol.objects if o.name.startswith('CHA_TPG_')]
    for o in vol.objects:
        o.data.materials.clear()
        o.data.materials.append(toit if any(k in o.name for k in ('cone', 'toit', 'fleche', 'epi')) else argile)
    sc.camera = E1.camera('camera_a', d['cameras']['a'], E1.TAILLE['a'])
    sc.render.resolution_x, sc.render.resolution_y = E1.TAILLE['a']
    sc.render.resolution_percentage = 200
    terre.hide_render = True
    sc.render.film_transparent = True
    sc.cycles.samples = 16
    for o in vol.objects:
        o.hide_render = o not in tpg
    col.hide_render = True
    sc.render.filepath = os.path.join(SORTIE, 'iou_volumes_a.png')
    bpy.ops.render.render(write_still=True)
    col.hide_render = False
    for o in vol.objects:
        o.hide_render = True
    sc.render.filepath = os.path.join(SORTIE, 'iou_temoin_a.png')
    bpy.ops.render.render(write_still=True)
    for o in vol.objects:
        o.hide_render = o in tpg
    sc.cycles.samples = 96
    sc.render.filepath = os.path.join(SORTIE, 'dans_volumes_a.png')
    bpy.ops.render.render(write_still=True)
    note('dans les volumes')
    mes['journal'] = journal
    json.dump(mes, open(os.path.join(SORTIE, 'mesures.json'), 'w'), indent=1, ensure_ascii=False)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SORTIE, 'temoin.blend'))


if __name__ == '__main__':
    main()
