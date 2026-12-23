"""Grand sapin, version jeu (1/2) : photographie les rameaux, les branches et l'arbre entier, cuit l'écorce.

Usage : blender --background --factory-startup --python jeu.py -- <sapin.blend> <dossier>
Lumière égale partout : l'image porte la couleur et l'ombre des creux, jamais le soleil. Écrit photo_*.png et ecorce_*.png ;
jeu_glb.py en fait public/modeles/sapin.glb.
"""
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from mathutils import Matrix
import ramure as R
import cartes as K

F = np.float32
blend, dossier = (os.path.abspath(a) for a in sys.argv[sys.argv.index('--') + 1:][:2])
os.makedirs(dossier, exist_ok=True)
T0 = time.time()
dit = lambda *a: print('JEU', round(time.time() - T0), 's', *a, flush=True)
bpy.ops.wm.open_mainfile(filepath=blend)
sc = bpy.context.scene
pr = bpy.context.preferences.addons['cycles'].preferences
pr.compute_device_type = 'METAL'; pr.get_devices()
for d in pr.devices:
    d.use = True
sc.render.engine, sc.cycles.device, sc.cycles.use_denoising = 'CYCLES', 'GPU', False
for o in list(bpy.data.objects):
    if o.type == 'LIGHT' or o.name == 'Sapin_sol':
        bpy.data.objects.remove(o)
w = bpy.data.worlds.new('Egal'); w.use_nodes = True; sc.world = w
w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
sc.view_settings.view_transform, sc.view_settings.look, sc.view_settings.exposure = 'Standard', 'None', 0
sc.render.film_transparent = True
sc.render.image_settings.file_format, sc.render.image_settings.color_mode = 'PNG', 'RGBA'
arbre = list(sc.collection.all_objects)
essai = bpy.data.collections.new('Essai'); sc.collection.children.link(essai)


def pose_objet(me, M, teinte=.5):
    o = bpy.data.objects.new('p', me); o.matrix_world = Matrix(np.asarray(M).tolist()); o.color = (teinte, 0, 0, 1)
    essai.objects.link(o)


def photo(nom, centre, droite, haut, large, long, px, ech):
    """Vue parallèle : droite et haut (vecteurs) tiennent l'image, large × long mètres autour de centre."""
    vers = np.cross(droite, haut)
    M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = droite, haut, vers, np.asarray(centre) + vers * 40
    c = bpy.data.cameras.new(nom); c.type, c.clip_end = 'ORTHO', 100
    sc.render.resolution_x, sc.render.resolution_y = px
    # la case peut étirer l'image : pixels rectangulaires
    c.sensor_fit, c.ortho_scale = 'HORIZONTAL', large
    a = (long / px[1]) / (large / px[0])
    sc.render.pixel_aspect_x, sc.render.pixel_aspect_y = (1, a) if a >= 1 else (1 / a, 1)
    o = bpy.data.objects.new(nom, c); o.matrix_world = Matrix(M.tolist()); essai.objects.link(o)
    sc.camera, sc.cycles.samples, sc.render.filepath = o, ech, f'{dossier}/photo_{nom}.png'
    bpy.ops.render.render(write_still=True)
    dit('photo', nom)


def vider():
    for o in list(essai.objects):
        bpy.data.objects.remove(o)


X, Y, Z = np.eye(3)
for v, az in enumerate(K.VUES_ARBRE):
    photo(f'arbre{v}', (0, 0, K.ARBRE[1] / 2 + K.ARBRE[2]), np.array([np.cos(az), np.sin(az), 0]), Z, K.ARBRE[0], K.ARBRE[1], (682, 1024), 48)
for o in arbre:
    o.hide_render = True
for i, (j, _) in enumerate(K.RAMEAUX):
    me = bpy.data.meshes[f'Sapin_rameau_{j}']; L = K.long_module(j)
    C = np.empty(len(me.vertices) * 3, F); me.vertices.foreach_get('co', C); C = C.reshape(-1, 3) / L
    dit('rameau', j, 'étendue', C.min(0).round(2), C.max(0).round(2))
    pose_objet(me, np.eye(4))
    photo(f'rameau{i}', (0, L * (K.CARTE[1] / 2 - K.TALON), 0), X, Y, L * K.CARTE[0], L * K.CARTE[1], (1024, 1024), 48)
    vider()

# branches entières : prises sur l'arbre, redressées le long de leur corde
liens = []
branches, poses, _ = R.charpente(liens=liens)
g = np.random.default_rng(5)
infos = []
for i, b in enumerate(K.choix(branches, liens)):
    rang, a, z, _t = liens[b]
    p, r, _m = branches[rang]
    y = R.uni((p[-1] - p[0]) * [1, 1, 0]); x = np.cross(y, Z)
    T = np.eye(4); T[:3, :3] = np.stack([x, y, Z]); T[:3, 3] = -T[:3, :3] @ p[0]
    s, q = R.tube(p, r, 7)
    me = bpy.data.meshes.new('branche'); me.from_pydata(s.tolist(), [], q.tolist()); me.materials.append(bpy.data.materials['Sapin_branche'])
    pose_objet(me, T)
    for c, o, B, e, te in poses[a:z]:
        M = np.eye(4); M[:3, :3], M[:3, 3] = B * e, o
        n = sum(k for _, k in R.TAILLES[:c]) + g.integers(R.TAILLES[c][1])
        pose_objet(bpy.data.meshes[f'Sapin_rameau_{n}'], T @ M, float(np.clip(.5 + .22 * te, 0, 1)))
    L = float(np.linalg.norm((p[-1] - p[0])[:2]))
    demi = K.demi_largeur(L)
    infos.append([L, demi])
    photo(f'branche{i}', (0, L * (K.BRANCHE / 2 - .02), 0), X, Y, 2 * demi, L * K.BRANCHE, (1024, 1024), 48)
    vider()
json.dump(infos, open(f'{dossier}/branches.json', 'w'))

# ---- écorce : le tronc du jeu, déplié en hauteur ; le relief passe en bosse
S, N, UV, I = K.tronc_jeu(*K.TRONC)
me = bpy.data.meshes.new('bas'); me.from_pydata(S.tolist(), [], I.tolist())
me.polygons.foreach_set('use_smooth', np.ones(len(I), bool))
me.uv_layers.new(name='UVMap').data.foreach_set('uv', UV[I.ravel()].astype(F).ravel())
eco = bpy.data.materials['Sapin_ecorce']; eco.displacement_method = 'BUMP'
me.materials.append(eco)
bas = bpy.data.objects.new('bas', me); sc.collection.objects.link(bas)
for o in sc.objects:
    o.select_set(o is bas)
bpy.context.view_layer.objects.active = bas
t = eco.node_tree
p = next(x for x in t.nodes if x.type == 'BSDF_PRINCIPLED'); s = next(x for x in t.nodes if x.type == 'OUTPUT_MATERIAL')
dep = next(x for x in t.nodes if x.type == 'DISPLACEMENT')
em = t.nodes.new('ShaderNodeEmission')
for quoi, ech in (('couleur', 8), ('creux', 8), ('relief', 8)):
    n = t.nodes.new('ShaderNodeTexImage')
    n.image = bpy.data.images.new('ecorce_' + quoi, *K.ECORCE)
    n.image.colorspace_settings.name = 'sRGB' if quoi == 'couleur' else 'Non-Color'
    t.nodes.active = n
    if quoi == 'relief':
        t.links.new(p.outputs[0], s.inputs[0])
    else:
        t.links.new((p.inputs['Base Color'] if quoi == 'couleur' else dep.inputs['Height']).links[0].from_socket, em.inputs[0]); t.links.new(em.outputs[0], s.inputs[0])
    sc.cycles.samples = ech
    bpy.ops.object.bake(type='NORMAL' if quoi == 'relief' else 'EMIT', margin=4)
    v = np.empty(K.ECORCE[0] * K.ECORCE[1] * 4, F); n.image.pixels.foreach_get(v)
    np.save(f'{dossier}/ecorce_{quoi}.npy', (np.clip(v, 0, 1) * 255 + .5).astype(np.uint8).reshape(K.ECORCE[1], K.ECORCE[0], 4)[::-1, :, :3])
    dit('cuit', quoi)
