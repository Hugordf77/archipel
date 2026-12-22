"""Chêne, étape 2 : tronc, racines et branches définitifs, d'un seul tenant, sans feuilles.

Usage : blender --background --factory-startup --python bois.py -- <dossier de sortie> <échantillons> [voxel en m]
"""
import json, math, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
import atelier as A, cotes as C, squelette
from champ import Champ

arg = sys.argv[sys.argv.index('--') + 1:]
dossier, ech, voxel = os.path.abspath(arg[0]), int(arg[1]), float(arg[2]) if len(arg) > 2 else .014
os.makedirs(dossier, exist_ok=True)
bpy.ops.wm.read_homefile(use_empty=True, use_factory_startup=True)
bpy.context.scene.unit_settings.system = 'METRIC'
c_bois = A.collection('Chene_bois', A.collection('Chene'))

t0 = time.time()
tiges = squelette.construit()
P, quads, tris = Champ(tiges).maille(voxel)
me = bpy.data.meshes.new('Chene_bois')
me.from_pydata(P, [], np.concatenate([quads[:, ::-1]]).tolist() + tris[:, ::-1].tolist())

# Ne garder que le morceau principal, orienter vers l'extérieur
bm = bmesh.new(); bm.from_mesh(me)
vus, ilots = set(), []
for v in bm.verts:
    if v in vus:
        continue
    pile, ilot = [v], [v]; vus.add(v)
    while pile:
        for e in pile.pop().link_edges:
            for w in e.verts:
                if w not in vus:
                    vus.add(w); pile.append(w); ilot.append(w)
    ilots.append(ilot)
ilots.sort(key=len)
restes = [len(ilots) - 1, sum(len(i) for i in ilots[:-1])]
if restes[0]:
    bmesh.ops.delete(bm, geom=[v for i in ilots[:-1] for v in i], context='VERTS')
if bm.calc_volume(signed=True) < 0:
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
for _ in range(2):
    bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
ouvertes = sum(not e.is_manifold for e in bm.edges)
retournees = sum(not e.is_contiguous for e in bm.edges)
volume = bm.calc_volume(signed=True)
bm.to_mesh(me); bm.free()
me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
me.materials.append(A.matiere('Chene_bois', '#6B5646', .92))
bois = bpy.data.objects.new('Chene_bois', me)
c_bois.objects.link(bois)

X = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', X); X = X.reshape(-1, 3)
et = lambda m, k: round(float(X[m][:, k].max() - X[m][:, k].min()), 3)
d3, sol = (abs(X[:, 2] - 3) < .02) & (np.hypot(X[:, 0], X[:, 1]) < 1.2), (X[:, 2] > 0) & (X[:, 2] < .5)
mesures = {'sommets': len(X), 'faces': len(me.polygons), 'morceaux_retires': restes, 'aretes_ouvertes': ouvertes, 'aretes_mal_orientees': retournees,
           'volume_signe_m3': round(volume, 2), 'tronc_3m': [et(d3, 0), et(d3, 1)], 'racines': [et(sol, 0), et(sol, 1)], 'sommet_bois': round(float(X[:, 2].max()), 2),
           'tiges': len(tiges), 'secondes': round(time.time() - t0)}
json.dump(mesures, open(f'{dossier}/mesures.json', 'w'), indent=1)
json.dump([dict(nom=t.nom, parent=t.parent, base=t.base, famille=t.famille, niveau=t.niveau, p=np.round(t.p, 4).tolist(), r=np.round(t.r, 4).tolist())
           for t in tiges], open(f'{dossier}/squelette.json', 'w'))
print('MESURES', json.dumps(mesures))

pivot = A.studio()
A.cycles(ech)
bpy.ops.wm.save_as_mainfile(filepath=f'{dossier}/chene_02_bois.blend', compress=True)
A.rendre(pivot, dossier, ech)
A.gros_plans(dossier, ech, ('racines', 'branche_A', 'fourche'))
