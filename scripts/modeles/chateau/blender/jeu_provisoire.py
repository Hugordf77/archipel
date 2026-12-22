"""Château, version jeu provisoire (avant l'étape 7) : public/modeles/chateau.glb.

Usage : Blender --background --factory-startup --python jeu_provisoire.py -- [triangles_bati] [triangles_neige]

Réunit les 30 pièces « ensemble » de l'étape 4, ne garde que la maçonnerie (noyau), les détails, les supports lisses
des toits (cônes et pans sans leurs ardoises) et la neige ; retire les petites coques (crochets, clous, ardoises),
simplifie par fusion d'arêtes (bâti 150 000 triangles, neige 40 000 par défaut) et exporte un seul maillage aux
matières plates (CHA_pierre, CHA_ardoise, CHA_or, CHA_tissu, CHA_bois_fer, CHA_verre, CHA_neige), que le jeu remplace
par ses matières peintes.

Passe « saveur » (20/12/2026, demande de l'utilisateur : « le château semble manquer de saveur ») : une couleur par
sommet (attribut « teinte », COLOR_0), multiplicateur de la teinte de la matière : famille de pierre ou d'ardoise
propre à chaque pièce (crème, rosée, ocre), taches lentes, coulures et humidité de l'attribut « usure » des pièces,
pied des murs encrassé, occlusion ambiante cuite par Cycles (angles, dessous des corniches, pied des tours).

Repère glTF : y en haut, portail vers +Z, origine au centre de la plate-forme ; y = 0 au pied du talus (z = −10 de
Blender), là où le jeu aplanit le sommet. Rapport : captures/blender/chateau/jeu_provisoire.json.
"""
import json
import os
import random
import sys
import time

import bmesh
import bpy
import numpy as np
from mathutils import Matrix

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
import etape4 as E4  # noqa: E402
import stylise as S  # noqa: E402

RACINE = E4.RACINE
GLB = os.path.join(RACINE, 'public/modeles/chateau.glb')
RAPPORT = os.path.join(RACINE, 'captures/blender/chateau/jeu_provisoire.json')
BATI = ('noyau', 'details', 'ardoises')
PIED = 10.0  # le pied du talus (z = −10) devient y = 0
# multiplicateurs sRVB des familles, autour de la teinte de la matière du jeu (crème rosé, ardoise bleu-gris)
FAM_PIERRE = [(1.0, 1.0, 1.0), (1.0, .975, .965), (.99, .99, .97), (.975, .975, .975)]  # murs blancs (demande du 20/12)
FAM_ARDOISE = [(1.0, 1.0, 1.0), (.9, .92, 1.08), (1.08, 1.02, .9)]
# occlusion : teinte au fond des creux, par matière (index des matières de temoin.matieres)
OMBRE = {0: .66, 1: .6, 6: .82}


def coques_petites(bm, diag_min, sommets_min=0):
    """Supprime les coques dont la boîte englobante a une diagonale < diag_min m (ou moins de sommets_min sommets)."""
    vus = set()
    a_suppr = []
    for v in bm.verts:
        if v.index in vus:
            continue
        pile, coque = [v], []
        vus.add(v.index)
        while pile:
            w = pile.pop()
            coque.append(w)
            for e in w.link_edges:
                o = e.other_vert(w)
                if o.index not in vus:
                    vus.add(o.index)
                    pile.append(o)
        xs = [q.co.x for q in coque]
        ys = [q.co.y for q in coque]
        zs = [q.co.z for q in coque]
        d = ((max(xs) - min(xs)) ** 2 + (max(ys) - min(ys)) ** 2 + (max(zs) - min(zs)) ** 2) ** .5
        if d < diag_min or len(coque) < sommets_min:
            a_suppr += coque
    bmesh.ops.delete(bm, geom=a_suppr, context='VERTS')
    return len(a_suppr)


def tri(me):
    me.calc_loop_triangles()
    return len(me.loop_triangles)


def _sommets(me, nom, dom_defaut):
    """Attribut couleur `nom` ramené aux sommets (moyenne des coins s'il est par coin), sinon dom_defaut."""
    n = len(me.vertices)
    ca = me.color_attributes.get(nom)
    if ca is None:
        return np.tile(np.array(dom_defaut, dtype=np.float32), (n, 1))
    a = np.empty(len(ca.data) * 4, dtype=np.float32)
    ca.data.foreach_get('color', a)
    a = a.reshape(-1, 4)
    if ca.domain == 'POINT':
        return a
    vi = np.empty(len(me.loops), dtype=np.int64)
    me.loops.foreach_get('vertex_index', vi)
    s = np.zeros((n, 4), dtype=np.float32)
    k = np.zeros(n, dtype=np.float32)
    np.add.at(s, vi, a)
    np.add.at(k, vi, 1)
    return s / np.maximum(k, 1)[:, None]


def _matiere_sommets(me):
    n = len(me.vertices)
    mi = np.empty(len(me.polygons), dtype=np.int64)
    me.polygons.foreach_get('material_index', mi)
    ls = np.empty(len(me.polygons), dtype=np.int64)
    me.polygons.foreach_get('loop_start', ls)
    lt = np.empty(len(me.polygons), dtype=np.int64)
    me.polygons.foreach_get('loop_total', lt)
    vi = np.empty(len(me.loops), dtype=np.int64)
    me.loops.foreach_get('vertex_index', vi)
    m = np.full(n, -1, dtype=np.int64)
    m[vi] = np.repeat(mi, lt)
    return m


def teinte(o, fam_p, fam_a):
    """Pose l'attribut « teinte » (multiplicateur sRVB par sommet) et retire les autres attributs couleur."""
    me = o.data
    n = len(me.vertices)
    co = np.empty(n * 3, dtype=np.float32)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3) @ np.array(o.matrix_world.to_3x3()).T.astype(np.float32) + np.array(o.matrix_world.translation, dtype=np.float32)
    us = _sommets(me, 'usure', (0, 0, .5, 1))
    mat = _matiere_sommets(me)
    x, y, z = co[:, 0], co[:, 1], co[:, 2]
    # taches lentes (8 à 20 m), sans motif répété
    tache = .5 + .25 * np.sin(x * .31 + np.sin(z * .17) * 2.1) + .25 * np.sin(y * .23 - z * .11 + 1.7)
    m = np.ones((n, 3), dtype=np.float32)
    p = mat == 0
    m[p] *= np.array(fam_p, dtype=np.float32)
    m[p] *= (.92 + .14 * tache[p])[:, None]
    m[p] *= (1 - .25 * np.clip(us[p, 0], 0, 1))[:, None]  # coulures
    m[p] *= (1 - .15 * np.clip(us[p, 1], 0, 1))[:, None]  # humidité
    pied = np.clip((z + 10) / 22, 0, 1)
    m[p] *= (.82 + .18 * pied[p] ** .7)[:, None]  # pied des murs encrassé
    a = mat == 1
    m[a] *= np.array(fam_a, dtype=np.float32)
    m[a] *= (.9 + .14 * tache[a])[:, None]
    for c in list(me.color_attributes):
        me.color_attributes.remove(c)
    ca = me.color_attributes.new('teinte', 'FLOAT_COLOR', 'POINT')
    ca.data.foreach_set('color', np.hstack([m, np.ones((n, 1), dtype=np.float32)]).ravel())


def prepare(o, diag, sommets=0):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.verts.ensure_lookup_table()
    coques_petites(bm, diag, sommets)
    bm.to_mesh(o.data)
    bm.free()


def reunit(objs, nom):
    for o in bpy.data.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = ob.data.name = nom
    return ob


def simplifie(ob, cible):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.005)
    bm.to_mesh(ob.data)
    bm.free()
    n0 = tri(ob.data)
    md = ob.modifiers.new('simplifie', 'DECIMATE')
    md.decimate_type = 'COLLAPSE'
    md.ratio = min(1.0, cible / max(n0, 1))
    md.use_collapse_triangulate = True
    for o in bpy.data.objects:
        o.select_set(o == ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=md.name)
    return n0, tri(ob.data)


def occlusion(ob):
    """Cuit l'occlusion ambiante (Cycles, 8 m) par sommet et l'applique à « teinte »."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 32
    sc.cycles.device = 'GPU'
    try:
        pr = bpy.context.preferences.addons['cycles'].preferences
        pr.compute_device_type = 'METAL'
        pr.get_devices()
        for dev in pr.devices:
            dev.use = True
    except Exception:
        sc.cycles.device = 'CPU'
    if sc.world is None:
        sc.world = bpy.data.worlds.new('CHA_monde')
    # 2,5 m : au-delà, les coques des pièces qui se chevauchent à l'intérieur assombrissent tout (moyenne 0,33 à 8 m)
    sc.world.light_settings.distance = 2.5
    me = ob.data
    ao = me.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = ao
    for o in bpy.data.objects:
        o.select_set(o == ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    n = len(me.vertices)
    a = np.empty(n * 4, dtype=np.float32)
    me.color_attributes['ao'].data.foreach_get('color', a)
    a = a.reshape(-1, 4)[:, 0]
    t = np.empty(n * 4, dtype=np.float32)
    me.color_attributes['teinte'].data.foreach_get('color', t)
    t = t.reshape(-1, 4)
    mat = _matiere_sommets(me)
    lo = np.array([OMBRE.get(int(k), .6) for k in mat], dtype=np.float32)
    f = lo + (1 - lo) * np.clip(a * 1.5, 0, 1)
    t[:, :3] *= f[:, None]
    me.color_attributes['teinte'].data.foreach_set('color', t.ravel())
    me.color_attributes.remove(me.color_attributes['ao'])
    me.color_attributes.active_color = me.color_attributes['teinte']
    return float(a.mean())


def main():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    cible = int(a[0]) if a else 150000
    cible_neige = int(a[1]) if len(a) > 1 else 40000
    t0 = time.time()
    E4.vider()
    col, pp = E4.charge()
    rng = random.Random(1515)
    bati, neige = [], []
    styles = {}
    for nom, couches in sorted(pp.items()):
        fam_p, fam_a = rng.choice(FAM_PIERRE), rng.choice(FAM_ARDOISE)
        # tours plus épaisses, ventrues, penchées, pointes vrillées (stylise.py)
        f = S.deformer(nom, list(couches.values()))
        if f:
            styles[nom] = f
        for k, o in list(couches.items()):
            if k in BATI:
                # ardoises : seules restent les surfaces porteuses (cônes, pans) ; détails : sans les pièces < 60 cm
                prepare(o, 1.5 if k == 'ardoises' else .6, 24 if k == 'ardoises' else 0)
                bati.append(o)
            elif k == 'neige':
                prepare(o, 2.5)
                neige.append(o)
            else:
                bpy.data.objects.remove(o)
                continue
            teinte(o, fam_p, fam_a)
    avant = sum(tri(o.data) for o in bati + neige)
    print('JEU stylisées', len(styles), sorted(styles), flush=True)
    print('JEU gardé', len(bati), '+', len(neige), 'objets', avant, 'triangles', round(time.time() - t0, 1), flush=True)
    ob = reunit(bati, 'CHA_chateau')
    nb = simplifie(ob, cible)
    nn = (0, 0)
    if neige:
        on = reunit(neige, 'CHA_neige')
        nn = simplifie(on, cible_neige)
        ob = reunit([ob, on], 'CHA_chateau')
    print('JEU simplifié', nb, nn, round(time.time() - t0, 1), flush=True)
    ob.data.transform(Matrix.Translation((0, 0, PIED)))
    ob.data.shade_smooth()
    ob.data.set_sharp_from_angle(angle=0.6)
    ao_moy = occlusion(ob)
    n1 = tri(ob.data)
    print('JEU occlusion', round(ao_moy, 3), round(time.time() - t0, 1), flush=True)
    # matières plates du même nom : celles de Cycles lisent d'autres attributs couleur et l'exporteur n'attache alors
    # pas « teinte » à leurs primitives (seule la pierre l'avait) ; le jeu ne lit que le nom
    for i, m in enumerate(ob.data.materials):
        if m is None:
            continue
        nom = m.name
        m.name = nom + '_cycles'
        ob.data.materials[i] = bpy.data.materials.new(nom)
    for o in bpy.data.objects:
        o.select_set(o == ob)
    os.makedirs(os.path.dirname(GLB), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_materials='EXPORT', export_vertex_color='NAME', export_vertex_color_name='teinte', export_normals=True,
                              export_texcoords=False, export_cameras=False, export_lights=False, export_animations=False)
    noms = [m.name for m in ob.data.materials if m]
    bb = [v.co for v in ob.data.vertices]
    t = np.empty(len(ob.data.vertices) * 4, dtype=np.float32)
    ob.data.color_attributes['teinte'].data.foreach_get('color', t)
    t = t.reshape(-1, 4)
    rap = {'triangles_source': avant, 'triangles': n1, 'bati': nb[1], 'neige': nn[1], 'octets': os.path.getsize(GLB),
           'matieres': noms, 'occlusion_moyenne': round(ao_moy, 3),
           'teinte': {'moyenne': [round(float(v), 3) for v in t[:, :3].mean(0)], 'min': round(float(t[:, :3].min()), 3)},
           'boite_gltf': {'x': [round(min(p.x for p in bb), 1), round(max(p.x for p in bb), 1)],
                          'y': [round(min(p.z for p in bb), 1), round(max(p.z for p in bb), 1)],
                          'z': [round(-max(p.y for p in bb), 1), round(-min(p.y for p in bb), 1)]}}
    json.dump(rap, open(RAPPORT, 'w'), indent=1, ensure_ascii=False)
    print('JEU', json.dumps(rap, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()
