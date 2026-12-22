"""Chêne, étape 4 : écorce en relief, mousse et matières, sur le modèle de l'étape 3.

Usage : blender --background --factory-startup --python ecorce.py -- <chene_03_feuillage.blend> <squelette.json> <dossier> <échantillons>
"""
import json, os, sys, time
from types import SimpleNamespace
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
import atelier as A, cotes as C, matieres
from champ import Champ, bruit
from grain import F, aretes, avec_raccords, fil, lissage, lisse, normales, plaques, raffine

base, squelette, dossier, ech = sys.argv[sys.argv.index('--') + 1:][:4]
dossier, ech = os.path.abspath(dossier), int(ech)
os.makedirs(dossier, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(base))
t0 = time.time()
dit = lambda *a: print('ECORCE', round(time.time() - t0), 's', *a, flush=True)
champ = Champ([SimpleNamespace(p=np.array(t['p']), r=np.array(t['r']), famille=t['famille']) for t in json.load(open(squelette))])

bois = bpy.data.objects['Chene_bois']
me = bois.data
P = np.empty(len(me.vertices) * 3, F); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
Q = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', Q)
assert len(Q) == 4 * len(me.polygons), 'le bois de l\'étape 2 doit être en quadrangles'
Q = Q.reshape(-1, 4)

# 1. Adoucir les ondulations sous le départ des grosses branches, puis doubler la finesse là où l'écorce est creusée
E, _ = aretes(Q, len(P))
zone = np.zeros(len(P), F)
for c, r in (((-.55, 0, 4.55), .85), ((.5, .2, 3.8), .6), ((.45, 0, 6.3), .5)):
    zone = np.maximum(zone, lisse(r, r * .55, np.linalg.norm(P - np.array(c, F), axis=1)))
P = lissage(P, E, 60, zone, taubin=True)
N, _ = normales(P, Q)
_, ray = fil(P, N, champ)
choix = (ray[Q] > .14).all(1) & (P[Q][:, :, 2] > -.10).all(1)
# creux larges (entre deux racines), mesurés avant de raffiner : la mousse y monte
vallee = ((lissage(P, E, 150) - P) * N).sum(1)
S, Q, raccords = raffine(np.column_stack([P, vallee]), Q, choix)
P, vallee = S[:, :3].copy(), S[:, 3]
E = avec_raccords(aretes(Q, len(P))[0], raccords, len(P))
P = lissage(P, E, 4, taubin=True)
assert np.isfinite(P).all()
dit('sommets', len(P), 'raccords', len(raccords))

# 2. Fil du bois, largeur et longueur des plaques
N, aire = normales(P, Q, raccords)
G, ray = fil(P, N, champ)
for _ in range(1):
    G = lissage(G, E, 12); G -= N * (G * N).sum(1, keepdims=True); G /= np.linalg.norm(G, axis=1, keepdims=True) + 1e-9
ray = lissage(ray[:, None], E, 12)[:, 0]
large = (.018 + .074 * np.minimum(ray, .72)).astype(F)
long = large * F(7.2)
relief = ray > .04
fondu = lisse(.04, .085, ray)
# ondulation des crevasses : lente dans le fil
onde = (.30 * bruit(P * F(3.2), 31) + .10 * bruit(P * F(8), 32)).astype(F)
dit('fil')
b1, t1, n1 = plaques(P, N, G, large, long, aire, onde, C.GRAINE + 1, relief)
dit('plaques', n1)
b2, t2, n2 = plaques(P, N, G, large * F(.45), long * F(.34), aire, onde * F(1.6), C.GRAINE + 2, relief & (ray > .085))
dit('écailles', n2)

# 3. Relief : crevasses longues et profondes, fentes en travers plus légères, écailles sur les plaques
v1, v2 = bruit(P * F(2.1), 33), bruit(P * F(14), 34)
creux1 = (1 - np.clip((b1 + .03 * v2) / (.36 + .10 * v1), 0, 1)) ** F(1.35) * (1 - .62 * lisse(.55, .95, t1))
creux2 = (1 - lisse(0, .26, b2 + .05 * v2)) * (1 - .4 * lisse(.5, .95, t2)) * fondu
prof = .46 * large * (1 + .35 * v1) * fondu
dome = lisse(0, .55, b1)
# sous terre et au ras du sol, pas de relief qui décolle la racine
sol = lisse(-.04, .10, P[:, 2])
h = (-prof * creux1 - .26 * prof * creux2 + .42 * prof * (dome - .5) + .0022 * v2 * fondu) * (.35 + .65 * sol)

# 4. Mousse : dessus des racines et creux, en plaques, presque rien au-dessus de 1 m
doux = lissage(P, E, 45)
cavite = np.clip(((doux - P) * N).sum(1) / .012, -1, 1.5)
m = .50 * N[:, 2] + .30 * np.clip(cavite, 0, 1) + .62 * np.clip(vallee / .022, -.3, 1) + .62 * bruit(P * F(1.35), 41) + .28 * bruit(P * F(6), 42) + .10 * v2
haut = 1 - lisse(.45, 1.15, P[:, 2] + .18 * v1)
mousse = lisse(.12, .78, m - .85 * (1 - haut)) * lisse(-.01, .05, P[:, 2]) * (haut > 0)
trace = .55 * lisse(.62, .95, .45 * bruit(P * F(2.2), 43) + .5 * creux1 + .35) * lisse(2.4, 1.0, P[:, 2]) * lisse(.3, .6, P[:, 2])
mousse = np.maximum(mousse, trace * creux1)
h = h * (1 - .45 * mousse) + mousse * (.006 + .005 * bruit(P * F(30), 44))
P = (P + N * h[:, None]).astype(F)
P = lissage(P, E, 1, np.full(len(P), .35, F))

neuf = bpy.data.meshes.new('Chene_bois')
faces = Q.tolist() + raccords
neuf.from_pydata(P, [], faces)
neuf.polygons.foreach_set('use_smooth', np.ones(len(neuf.polygons), bool))
for nom, v in (('creux', np.clip(creux1 + .45 * creux2 * (1 - creux1), 0, 1)), ('crete', dome * (1 - .5 * creux2)), ('mousse', mousse), ('rayon', ray)):
    neuf.attributes.new(nom, 'FLOAT', 'POINT').data.foreach_set('value', v.astype(F))
neuf.attributes.new('fil', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', G.astype(F).ravel())
bois.data = neuf
bpy.data.meshes.remove(me)
neuf.name = 'Chene_bois'

# Contrôles : surface fermée, orientée vers l'extérieur
co = np.sort(np.concatenate([np.stack([np.array(f), np.roll(f, -1)], 1) for f in raccords] + [np.stack([Q[:, k], Q[:, (k + 1) % 4]], 1) for k in range(4)]), 1)
_, nb = np.unique(co[:, 0].astype(np.int64) * len(P) + co[:, 1], return_counts=True)
tri = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]] + [np.array([[f[0], f[k], f[k + 1]] for f in raccords for k in range(1, len(f) - 1)])])
volume = float(np.einsum('ij,ij->i', P[tri[:, 0]].astype(float), np.cross(P[tri[:, 1]].astype(float), P[tri[:, 2]].astype(float))).sum() / 6)
d3 = (abs(P[:, 2] - 3) < .02) & (np.hypot(P[:, 0], P[:, 1]) < 1.2)
hm = mousse[(P[:, 2] > 0)]; zm = P[(P[:, 2] > 0), 2]
sa = aire[P[:, 2] > 0]
print('VALLEE', np.percentile(vallee[(P[:, 2] > 0) & (P[:, 2] < 1)], (5, 50, 90, 99)).round(4))
part = lambda k: round(float((hm[k] * sa[k]).sum() / sa[k].sum()), 3)
mesures = {'sommets': len(P), 'faces': len(faces), 'aretes_ouvertes': int((nb != 2).sum()), 'volume_signe_m3': round(volume, 2),
           'tronc_3m': [round(float(np.ptp(P[d3, 0])), 3), round(float(np.ptp(P[d3, 1])), 3)], 'plaques': n1, 'ecailles': n2,
           'profondeur_crevasses_cm_tronc': round(float(np.percentile(prof[(ray > .6)], 50) * 130), 1),
           'mousse_sous_1m': part(zm < 1), 'mousse_au_dessus_1m': part(zm >= 1), 'secondes': round(time.time() - t0)}
json.dump(mesures, open(f'{dossier}/mesures.json', 'w'), indent=1)
print('MESURES', json.dumps(mesures))

matieres.applique()
A.lumieres()
pivot = bpy.data.objects['Studio_pivot']
for o in [o for o in bpy.data.objects if o.name.startswith('Studio_gros_')]:
    bpy.data.objects.remove(o)
A.cycles(max(ech, 16))
bpy.ops.wm.save_as_mainfile(filepath=f'{dossier}/chene_04_matieres.blend', compress=True)
if ech:
    A.rendre(pivot, dossier, ech)
    A.gros_plans(dossier, ech, ('racines', 'branche_A', 'rosette'))
