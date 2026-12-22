"""Chêne, étape 3 : rameaux et feuillage instancié, ajoutés au bois de l'étape 2.

Usage : blender --background --factory-startup --python feuillage.py -- <chene_02_bois.blend> <rameaux.npz> <dossier> <échantillons>
Réglages dans le modificateur « Feuillage » de l'objet Chene_rosettes : Densité, Taille, Graine, feuilles par rosette, ouverture.
"""
import json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
import atelier as A, cotes as C
from feuille import feuille, VARIANTES

base, npz, dossier, ech = sys.argv[sys.argv.index('--') + 1:][:4]
dossier, ech = os.path.abspath(dossier), int(ech)
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(base))
D = np.load(npz)
chene = bpy.data.collections['Chene']

# --- Rameaux : tubes à 6 pans, qui naissent dans l'axe de leur porteuse
S, Q, n, faits = [], [], 6, 0
pts, ray, debut = D['pts'], D['ray'], D['debut']
an = np.arange(n) * 2 * math.pi / n
for a, b in zip(debut, debut[1:]):
    p, r = pts[a:b].astype(float), ray[a:b]
    t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
    u = np.cross(t[0], (0, 0, 1) if abs(t[0][2]) < .9 else (1, 0, 0))
    for i in range(len(p)):
        u = u - t[i] * (u @ t[i]); u /= np.linalg.norm(u)
        v = np.cross(t[i], u)
        S.append(p[i] + (np.cos(an)[:, None] * u + np.sin(an)[:, None] * v) * r[i])
    S.append(np.concatenate([[p[0] - t[0] * r[0]], [p[-1] + t[-1] * r[-1]]]))
    m = len(p)
    for i in range(m - 1):
        Q += [(faits + i * n + k, faits + i * n + (k + 1) % n, faits + (i + 1) * n + (k + 1) % n, faits + (i + 1) * n + k) for k in range(n)]
    c0, c1 = faits + m * n, faits + m * n + 1
    Q += [(faits + (k + 1) % n, faits + k, c0) for k in range(n)] + [(faits + (m - 1) * n + k, faits + (m - 1) * n + (k + 1) % n, c1) for k in range(n)]
    faits += m * n + 2
c_bois = bpy.data.collections['Chene_bois']
rameaux = A.maillage('Chene_rameaux', np.concatenate(S).tolist(), Q, c_bois, A.matiere('Chene_rameaux', '#5E4B3C', .9))

# --- Feuilles : six variantes, hors de la scène visible
c_feuilles = A.collection('Chene_feuilles', chene)
mat = bpy.data.materials.new('Chene_feuille')
mat.use_nodes = True
nt = mat.node_tree
p = nt.nodes['Principled BSDF']
p.inputs['Roughness'].default_value = .5
attr = nt.nodes.new('ShaderNodeAttribute'); attr.attribute_type, attr.attribute_name = 'INSTANCER', 'teinte'
rampe = nt.nodes.new('ShaderNodeValToRGB')
rampe.color_ramp.elements[0].color, rampe.color_ramp.elements[1].color = A.lineaire('#2F4420'), A.lineaire('#A9AF69')
for pos, h in ((.30, '#4E6B2F'), (.72, '#7E9A52')):
    e = rampe.color_ramp.elements.new(pos); e.color = A.lineaire(h)
tr = nt.nodes.new('ShaderNodeBsdfTranslucent')
mix = nt.nodes.new('ShaderNodeMixShader'); mix.inputs[0].default_value = .40
nt.links.new(attr.outputs['Fac'], rampe.inputs[0])
nt.links.new(rampe.outputs[0], p.inputs['Base Color']); nt.links.new(rampe.outputs[0], tr.inputs[0])
nt.links.new(p.outputs[0], mix.inputs[1]); nt.links.new(tr.outputs[0], mix.inputs[2])
nt.links.new(mix.outputs[0], nt.nodes['Material Output'].inputs[0])
for i in range(len(VARIANTES)):
    P, F, UV, NER = feuille(i)
    o = A.maillage(f'Feuille_{i + 1}', P.tolist(), F, c_feuilles, mat)
    uv = o.data.uv_layers.new(name='UVMap')
    uv.data.foreach_set('uv', UV[[l.vertex_index for l in o.data.loops]].astype('f').ravel())
    o.data.attributes.new('nervure', 'FLOAT', 'POINT').data.foreach_set('value', NER.astype('f'))
bpy.context.view_layer.layer_collection.children['Chene'].children['Chene_feuilles'].exclude = True

# --- Rosettes : un sommet par rosette, avec son fil (rameau), son axe (lumière) et sa force
me = bpy.data.meshes.new('Chene_rosettes')
me.from_pydata(D['pos'].tolist(), [], [])
for nom in ('fil', 'axe'):
    me.attributes.new(nom, 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', D[nom].ravel())
for nom in ('force', 'bord'):
    me.attributes.new(nom, 'FLOAT', 'POINT').data.foreach_set('value', D[nom])
ros = bpy.data.objects.new('Chene_rosettes', me)
A.collection('Chene_feuillage', chene).objects.link(ros)

ng = bpy.data.node_groups.new('Feuillage', 'GeometryNodeTree')
ng.is_modifier = True
itf = ng.interface
itf.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
itf.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
for nom, genre, val, lo, hi, aide in (
        ('Densité', 'NodeSocketFloat', 1., 0, 1, 'Part des rosettes gardées'), ('Taille', 'NodeSocketFloat', .25, .05, 1, "Longueur d'une feuille (m)"),
        ('Graine', 'NodeSocketInt', C.GRAINE, 0, 99999, 'Tirage : nombre, forme, angle et taille des feuilles'),
        ('Feuilles min', 'NodeSocketInt', 5, 1, 12, 'Par rosette'), ('Feuilles max', 'NodeSocketInt', 8, 1, 12, 'Par rosette'),
        ('Ouverture', 'NodeSocketFloat', 1., 0, 2, '0 : feuilles en bouquet fermé ; 1 : rosette ; 2 : à plat')):
    s = itf.new_socket(nom, in_out='INPUT', socket_type=genre)
    s.default_value, s.min_value, s.max_value, s.description = val, lo, hi, aide
N, L = ng.nodes, ng.links
ent, sor = N.new('NodeGroupInput'), N.new('NodeGroupOutput')


def noeud(genre, entrees=(), **props):
    x = N.new(genre)
    for k, v in props.items():
        setattr(x, k, v)
    for k, v in dict(entrees).items():
        s = x.inputs[k]
        if isinstance(v, bpy.types.NodeSocket):
            L.new(v, s)
        else:
            s.default_value = v
    return x


def calc(op, a, b=0., c=None):
    e = {0: a, 1: b}
    if c is not None:
        e[2] = c
    return noeud('ShaderNodeMath', e, operation=op).outputs[0]


def graine(k):
    return noeud('FunctionNodeIntegerMath', {0: ent.outputs['Graine'], 1: k}, operation='ADD').outputs[0]


def prise(x, nom, sorties=False, genre=None):
    """Prise active d'un nœud à types multiples."""
    L_ = [s for s in (x.outputs if sorties else x.inputs) if s.name == nom and s.enabled and (genre is None or s.type == genre)]
    return L_[0]


def hasard(genre, lo, hi, k, ident=None):
    x = noeud('FunctionNodeRandomValue', data_type=genre)
    for nom, v in (('Min', lo), ('Max', hi), ('Seed', graine(k)), ('ID', ident)):
        if v is None:
            continue
        s = prise(x, nom)
        if isinstance(v, bpy.types.NodeSocket):
            L.new(v, s)
        else:
            s.default_value = v
    return prise(x, 'Value', True)


def attribut(nom, genre):
    x = noeud('GeometryNodeInputNamedAttribute', data_type=genre)
    x.inputs['Name'].default_value = nom
    return x.outputs['Attribute']


points = noeud('GeometryNodeMeshToPoints', {'Mesh': ent.outputs['Geometry']}).outputs[0]
rejet = noeud('FunctionNodeCompare', data_type='FLOAT', operation='GREATER_THAN')
L.new(hasard('FLOAT', 0., 1., 1), rejet.inputs[0]); L.new(ent.outputs['Densité'], rejet.inputs[1])
garde = noeud('GeometryNodeDeleteGeometry', {'Geometry': points, 'Selection': rejet.outputs[0]}, domain='POINT').outputs[0]
force = attribut('force', 'FLOAT')
nombre = calc('ROUND', calc('MULTIPLY', hasard('INT', ent.outputs['Feuilles min'], ent.outputs['Feuilles max'], 2), force))
# phase propre à la rosette, mémorisée avant de dupliquer
phase = noeud('GeometryNodeStoreNamedAttribute', {'Geometry': garde, 'Name': 'phase'}, data_type='FLOAT', domain='POINT')
L.new(hasard('FLOAT', 0., 6.2832, 3), prise(phase, 'Value'))
dup = noeud('GeometryNodeDuplicateElements', {'Geometry': phase.outputs[0], 'Amount': nombre}, domain='POINT')
rang = noeud('GeometryNodeStoreNamedAttribute', {'Geometry': dup.outputs['Geometry'], 'Name': 'rang'}, data_type='FLOAT', domain='POINT')
L.new(dup.outputs['Duplicate Index'], prise(rang, 'Value'))
idx, r = attribut('rang', 'FLOAT'), noeud('GeometryNodeInputIndex').outputs[0]
# la première feuille est au bout du rameau, les suivantes s'étagent vers l'arrière, sur le rameau
recul = noeud('ShaderNodeVectorMath', {0: attribut('fil', 'FLOAT_VECTOR')}, operation='SCALE')
L.new(calc('MULTIPLY', idx, -.003), recul.inputs['Scale'])
etage = noeud('GeometryNodeSetPosition', {'Geometry': rang.outputs[0], 'Offset': recul.outputs[0]}).outputs[0]
# orientation : axe de la rosette, puis angle d'or, élévation (feuilles du cœur plus dressées) et roulis
base_rot = noeud('FunctionNodeAlignRotationToVector', {'Vector': attribut('axe', 'FLOAT_VECTOR')}, axis='Z').outputs[0]
leve = calc('SUBTRACT', 1.12, calc('MULTIPLY', calc('MULTIPLY', idx, .17), ent.outputs['Ouverture']))
leve = calc('ADD', calc('SUBTRACT', leve, calc('MULTIPLY', calc('SUBTRACT', ent.outputs['Ouverture'], 1.), .5)), hasard('FLOAT', -.26, .26, 4, r))
tour = calc('ADD', calc('ADD', calc('MULTIPLY', idx, 2.39996), attribut('phase', 'FLOAT')), hasard('FLOAT', -.35, .35, 5, r))
euler = noeud('ShaderNodeCombineXYZ', {0: leve, 1: hasard('FLOAT', -.45, .45, 6, r), 2: tour}).outputs[0]
local = noeud('FunctionNodeEulerToRotation', {0: euler}).outputs[0]
rot = noeud('FunctionNodeRotateRotation', {'Rotation': base_rot, 'Rotate By': local}, rotation_space='LOCAL').outputs[0]
ech_f = calc('MULTIPLY', calc('MULTIPLY', ent.outputs['Taille'], hasard('FLOAT', .74, 1.16, 7, r)), calc('ADD', .80, calc('MULTIPLY', calc('MINIMUM', idx, 4.), .06)))
formes = noeud('GeometryNodeCollectionInfo', {'Collection': c_feuilles, 'Separate Children': True, 'Reset Children': True})
inst = noeud('GeometryNodeInstanceOnPoints', {'Points': etage, 'Instance': formes.outputs[0], 'Pick Instance': True, 'Rotation': rot,
                                              'Instance Index': hasard('INT', 0, len(VARIANTES) - 1, 8, r), 'Scale': ech_f})
# teinte : 0 au cœur du houppier, 1 au bord et au bout du rameau, avec une variation par feuille
teinte = calc('ADD', calc('ADD', calc('MULTIPLY', attribut('bord', 'FLOAT'), .56), hasard('FLOAT', -.08, .34, 9, r)), calc('MULTIPLY', calc('SUBTRACT', 2., idx), .03))
tei = noeud('GeometryNodeStoreNamedAttribute', {'Geometry': inst.outputs[0], 'Name': 'teinte'}, data_type='FLOAT', domain='INSTANCE')
L.new(teinte, prise(tei, 'Value'))
L.new(tei.outputs[0], sor.inputs[0])
for k, x in enumerate(N):
    x.location = (220 * (k % 12), -220 * (k // 12))
mod = ros.modifiers.new('Feuillage', 'NODES')
mod.node_group = ng

# --- Contrôle : chaque feuille part-elle d'un rameau ?
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
from mathutils.kdtree import KDTree
lignes = [pts[a:b] for a, b in zip(debut, debut[1:])] + [np.array(t['p'], 'f') for t in json.load(open(os.path.join(os.path.dirname(base), 'squelette.json')))]
fin = [p[-1:] for p in lignes]
for p in lignes:  # points intermédiaires, pour mesurer la distance à l'axe et non aux nœuds
    for f in (0, .25, .5, .75):
        fin.append(p[:-1] * (1 - f) + p[1:] * f)
X = np.concatenate(fin)
kd = KDTree(len(X))
for i, q in enumerate(X):
    kd.insert(q, i)
kd.balance()
M = [(i.matrix_world.translation.copy(), i.object.name, i.matrix_world.to_scale().x) for i in dg.object_instances if i.is_instance and i.object.name.startswith('Feuille_')]
dist = np.array([kd.find(q)[2] for q, _, _ in M])
from mathutils import Vector
E = np.array([i.matrix_world @ Vector(c) for i in dg.object_instances if i.is_instance and i.object.name.startswith('Feuille_') for c in ((0, 1, 0), (-.28, .7, .05), (.28, .7, .05))])
mesures = {'hauteur': round(float(E[:, 2].max()), 2), 'largeur_X': round(float(np.ptp(E[:, 0])), 2), 'profondeur_Y': round(float(np.ptp(E[:, 1])), 2),
           'bas_feuillage': round(float(E[:, 2].min()), 2), 'feuilles': len(M), 'rosettes': len(D['pos']), 'rameaux': len(debut) - 1, 'distance_max_au_rameau_m': round(float(dist.max()), 4),
           'feuilles_a_plus_de_2cm': int((dist > .02).sum()), 'variantes': {k: sum(n == k for _, n, _ in M) for k in sorted({n for _, n, _ in M})},
           'taille_m': [round(float(v), 3) for v in np.percentile([s for _, _, s in M], (0, 50, 100))]}
json.dump(mesures, open(f'{dossier}/mesures.json', 'w'), indent=1)
print('MESURES', json.dumps(mesures))

pivot = bpy.data.objects['Studio_pivot']
for o in [o for o in bpy.data.objects if o.name.startswith('Studio_gros_')]:
    bpy.data.objects.remove(o)
A.cycles(max(ech, 16))
bpy.ops.wm.save_as_mainfile(filepath=f'{dossier}/chene_03_feuillage.blend', compress=True)
if ech:  # 0 : enregistrer sans rendre
    A.rendre(pivot, dossier, ech)
    A.gros_plans(dossier, ech, ('rosette', 'houppier'))
