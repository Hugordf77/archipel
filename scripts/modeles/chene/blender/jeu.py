"""Chêne, version jeu (1/2) : bois allégé à textures cuites depuis l'écorce en relief, et place de chaque feuille.

Usage : blender --background --factory-startup --python jeu.py -- <chene_04_matieres.blend> <chene_02_bois.blend> <squelette.json> <dossier>
Les branches plus fines que FIN quittent le maillage : jeu_glb.py les refait en tubes, sans texture.
Écrit bois.npz, feuilles.npz et trois images ; jeu_glb.py en fait public/modeles/chene.glb.
"""
import json, os, sys, time
from types import SimpleNamespace
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh
import bpy
import numpy as np
from champ import Champ
from grain import fil

F = np.float32
hd_blend, lisse_blend, squelette, dossier = (os.path.abspath(a) for a in sys.argv[sys.argv.index('--') + 1:][:4])
os.makedirs(dossier, exist_ok=True)
T0 = time.time()
dit = lambda *a: print('JEU', round(time.time() - T0), 's', *a, flush=True)
PRES, LOIN, TAILLE, FIN = 34000, 2600, 2048, .045
bpy.ops.wm.open_mainfile(filepath=hd_blend)
sc = bpy.context.scene

# --- 1. Feuilles : place, orientation, taille, teinte et variante de chaque instance
ros = bpy.data.objects['Chene_rosettes']
dg = bpy.context.evaluated_depsgraph_get()
evalue = ros.evaluated_get(dg)  # gardés en vie tant qu'on lit le nuage
geo = evalue.evaluated_geometry()
nuage = geo.instances_pointcloud()
at = nuage.attributes
n = len(at['instance_transform'].data)
M = np.empty(n * 16, F); at['instance_transform'].data.foreach_get('value', M)
M = M.reshape(-1, 4, 4).transpose(0, 2, 1)  # colonnes d'abord dans Blender
if abs(M[:, 3, :3]).max() > 1e-4:
    M = M.transpose(0, 2, 1)
teinte = np.empty(n, F); at['teinte'].data.foreach_get('value', teinte)
var = np.empty(n, np.int32); at['.reference_index'].data.foreach_get('value', var)
np.savez(f'{dossier}/feuilles.npz', M=M, teinte=teinte, var=var)
dit('feuilles', n, 'teinte', teinte.min().round(2), teinte.max().round(2), 'variantes', np.bincount(var), 'position max', abs(M[:, :3, 3]).max(0).round(2))

# --- 2. Bois : le bois lisse de l'étape 2 allégé ; l'écorce sculptée lui donnera couleur et relief
hd = bpy.data.objects['Chene_bois']
for o in list(bpy.data.objects):
    if o is not hd:
        bpy.data.objects.remove(o)
with bpy.data.libraries.load(lisse_blend) as (src, dst):
    dst.objects = ['Chene_bois']
bas = dst.objects[0]
sc.collection.objects.link(bas)
bas.name = 'chene_tronc'
bas.parent = None


def actif(objs, a):
    for o in sc.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = a


def allege(o, cible):
    t = sum(len(p.vertices) - 2 for p in o.data.polygons)
    m = o.modifiers.new('d', 'DECIMATE')
    m.ratio, m.use_collapse_triangulate = cible / t, True
    actif([o], o)
    bpy.ops.object.modifier_apply(modifier='d')
    return len(o.data.polygons)


dit('bois allégé', allege(bas, PRES), 'bas du modèle', round(min(v.co.z for v in bas.data.vertices), 3))
champ = Champ([SimpleNamespace(p=np.array(t['p']), r=np.array(t['r']), famille=t['famille']) for t in json.load(open(squelette))])
P0, N0 = (np.empty(len(bas.data.vertices) * 3, F) for _ in range(2))
bas.data.vertices.foreach_get('co', P0); bas.data.vertex_normals.foreach_get('vector', N0)
_, ray = fil(P0.reshape(-1, 3), N0.reshape(-1, 3), champ)
bm = bmesh.new(); bm.from_mesh(bas.data)
# bouts fins, et dessous du pied (enterré)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(ray[v.index] < FIN for v in f.verts) or all(v.co.z < -.16 for v in f.verts)], context='FACES')
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
# miettes laissées par la coupe
vu = set()
for v in list(bm.verts):
    if v in vu:
        continue
    pile, ilot = [v], [v]; vu.add(v)
    while pile:
        for e in pile.pop().link_edges:
            for w in e.verts:
                if w not in vu:
                    vu.add(w); pile.append(w); ilot.append(w)
    if len(ilot) < 400:
        bmesh.ops.delete(bm, geom=ilot, context='VERTS')
bm.to_mesh(bas.data); bm.free()
dit('sans les bouts fins', len(bas.data.polygons))
bas.data.polygons.foreach_set('use_smooth', np.ones(len(bas.data.polygons), bool))
while bas.data.uv_layers:
    bas.data.uv_layers.remove(bas.data.uv_layers[0])
bas.data.uv_layers.new(name='UVMap')
actif([bas], bas)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=np.radians(75), island_margin=.003, area_weight=.5)
bpy.ops.object.mode_set(mode='OBJECT')
dit('déplié')

# --- 3. Cuisson : couleur (émission), relief, occlusion
mj = bpy.data.materials.new('chene_cuisson')
mj.use_nodes = True
bas.data.materials.clear(); bas.data.materials.append(mj)
noeud = {}
for nom, coul in (('couleur', True), ('relief', False), ('occlusion', False)):
    x = mj.node_tree.nodes.new('ShaderNodeTexImage')
    x.image = bpy.data.images.new('chene_' + nom, TAILLE, TAILLE, alpha=True)
    x.image.colorspace_settings.name = 'sRGB' if coul else 'Non-Color'
    x.image.generated_color = (0, 0, 0, 0)
    noeud[nom] = x
mat = hd.data.materials[0]
mat.cycles.emission_sampling = 'NONE'
t = mat.node_tree
p = next(x for x in t.nodes if x.type == 'BSDF_PRINCIPLED')
s = next(x for x in t.nodes if x.type == 'OUTPUT_MATERIAL')
em = t.nodes.new('ShaderNodeEmission')
t.links.new(p.inputs['Base Color'].links[0].from_socket, em.inputs[0])
sc.render.engine = 'CYCLES'
pr = bpy.context.preferences.addons['cycles'].preferences
pr.compute_device_type = 'METAL'; pr.get_devices()
for d in pr.devices:
    d.use = True
sc.cycles.device, sc.cycles.use_denoising = 'GPU', False
sc.world.light_settings.distance = .7
for o in (hd, bas):
    o.hide_render = False
for quoi, ech in (('couleur', 6), ('relief', 6), ('occlusion', 48)):
    t.links.new(em.outputs[0] if quoi == 'couleur' else p.outputs[0], s.inputs[0])
    mj.node_tree.nodes.active = noeud[quoi]
    sc.cycles.samples = ech
    seul = quoi == 'occlusion'
    if seul:
        hd.hide_render = True
    actif([bas] if seul else [hd, bas], bas)
    bpy.ops.object.bake(type={'couleur': 'EMIT', 'relief': 'NORMAL', 'occlusion': 'AO'}[quoi], use_selected_to_active=not seul, use_clear=False,
                        cage_extrusion=0 if seul else .07, max_ray_distance=0 if seul else .16, margin=6, margin_type='EXTEND')
    v = np.empty(TAILLE * TAILLE * 4, F); noeud[quoi].image.pixels.foreach_get(v)
    np.save(f'{dossier}/{quoi}.npy', (np.clip(v, 0, 1) * 255 + .5).astype(np.uint8).reshape(TAILLE, TAILLE, 4)[::-1])
    dit('cuit', quoi)


def releve(o):
    me = o.data
    me.calc_loop_triangles()
    L = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', L)
    V = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', V)
    P = np.empty(len(me.vertices) * 3, F); me.vertices.foreach_get('co', P)
    N = np.empty(len(me.vertices) * 3, F); me.vertex_normals.foreach_get('vector', N)
    U = np.empty(len(me.loops) * 2, F); me.uv_layers[0].data.foreach_get('uv', U)
    i = V[L]
    cle = np.column_stack([P.reshape(-1, 3)[i], N.reshape(-1, 3)[i], U.reshape(-1, 2)[L]]).astype(F)
    _, pr, inv = np.unique(np.round(cle, 5), axis=0, return_index=True, return_inverse=True)
    return cle[pr], inv.reshape(-1).astype(np.uint32)


sortie = dict(zip(('pres', 'pres_i'), releve(bas)))
dit('lointain', allege(bas, LOIN))
sortie.update(zip(('loin', 'loin_i'), releve(bas)))
np.savez(f'{dossier}/bois.npz', **sortie)
dit('fini', {k: v.shape for k, v in sortie.items()})
