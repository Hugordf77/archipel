"""Chêne, étape 1 : volumes simples (tronc, racines et branches fondus ; masses de feuillage en ellipsoïdes).

Usage : blender --background --factory-startup --python volumes.py -- <dossier de sortie> <échantillons>
"""
import json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector
import atelier as A, cotes as C

dossier, ech = sys.argv[sys.argv.index('--') + 1:][:2]
os.makedirs(dossier, exist_ok=True)
bpy.ops.wm.read_homefile(use_empty=True, use_factory_startup=True)
sc = bpy.context.scene
sc.unit_settings.system, sc.unit_settings.length_unit = 'METRIC', 'METERS'
racine = A.collection('Chene')
c_bois, c_masses = A.collection('Chene_bois', racine), A.collection('Chene_masses', racine)


def tube(bm, pts, n=20):
    """Tige fermée : anneaux transportés le long de la spline (aucune torsion parasite), bouts arrondis."""
    q = [Vector(p[:3]) for p in pts]
    t = [(q[min(i + 1, len(q) - 1)] - q[max(i - 1, 0)]).normalized() for i in range(len(q))]
    u = t[0].orthogonal().normalized()
    anneaux = []
    for i, p in enumerate(q):
        u = (u - t[i] * u.dot(t[i])).normalized()
        v = t[i].cross(u)
        anneaux.append([bm.verts.new(p + (u * math.cos(a) + v * math.sin(a)) * pts[i][3]) for a in (2 * math.pi * k / n for k in range(n))])
    for a, b in zip(anneaux, anneaux[1:]):
        for k in range(n):
            bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    for an, p, s in ((anneaux[0], q[0] - t[0] * pts[0][3] * .6, -1), (anneaux[-1], q[-1] + t[-1] * pts[-1][3] * .6, 1)):
        c = bm.verts.new(p)
        for k in range(n):
            f = (an[k], an[(k + 1) % n], c)
            bm.faces.new(f if s > 0 else f[::-1])


bm = bmesh.new()
for t in C.tiges().values():
    n = len(bm.verts)
    tube(bm, C.spline(t))
    if t is C.TRONC:  # un peu moins profond que large, comme sur les profils
        bm.verts.ensure_lookup_table()
        for v in bm.verts[n:]:
            v.co.y *= .95
me = bpy.data.meshes.new('Chene_bois')
bm.to_mesh(me); bm.free()
me.materials.append(A.matiere('Chene_bois', '#6B5646'))
bois = bpy.data.objects.new('Chene_bois', me)
c_bois.objects.link(bois)

# Fusion des tiges en une seule surface, puis lissage : les collets se fondent dans le tronc
bpy.context.view_layer.objects.active = bois
bois.select_set(True)
for nom, genre, regl in (('fusion', 'REMESH', dict(mode='VOXEL', voxel_size=.03, use_smooth_shade=True)),
                         ('fondu', 'SMOOTH', dict(factor=.5, iterations=8))):
    m = bois.modifiers.new(nom, genre)
    for k, v in regl.items():
        setattr(m, k, v)
    bpy.ops.object.modifier_apply(modifier=m.name)

# Masses de feuillage : un vert par masse, pour les distinguer dans la revue
VERTS = {'basse_gauche': '#4E6B2F', 'basse_droite': '#6E8A45', 'milieu_droite': '#5C7A38', 'haute_gauche': '#6A8B40',
         'haute_droite': '#4F7034', 'cime': '#7E9A52', 'avant': '#8DA45C', 'arriere': '#3B5427'}
mats = {m: A.matiere('Masse_' + m, h, .8) for m, h in VERTS.items()}
lobes = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lobes.json')))
for i, (m, x, y, z, rx, ry, rz) in enumerate(lobes):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * rx, v.co.y * ry, v.co.z * rz))
    me = bpy.data.meshes.new(f'Masse_{m}_{i:02d}')
    bm.to_mesh(me); bm.free()
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.materials.append(mats[m])
    o = bpy.data.objects.new(me.name, me)
    o.location = (x, y, z)
    c_masses.objects.link(o)
bpy.context.view_layer.update()

# Mesures sur la géométrie finale
bm = bmesh.new(); bm.from_mesh(bois.data)
P = [v.co for v in bm.verts]
feu = [o.matrix_world @ v.co for o in c_masses.objects for v in o.data.vertices]
d3 = [p for p in P if abs(p.z - 3) < .03 and math.hypot(p.x, p.y) < 1.2]
sol = [p for p in P if -.02 < p.z < .5]
etendue = lambda L, k: max(p[k] for p in L) - min(p[k] for p in L)
# morceaux du bois
vus, morceaux = set(), 0
for v in bm.verts:
    if v.index not in vus:
        morceaux += 1; pile = [v]; vus.add(v.index)
        while pile:
            for e in pile.pop().link_edges:
                for w in e.verts:
                    if w.index not in vus:
                        vus.add(w.index); pile.append(w)
mesures = {
    'hauteur': max(p.z for p in feu), 'largeur_X': etendue(feu, 0), 'profondeur_Y': etendue(feu, 1), 'bas_feuillage': min(p.z for p in feu),
    'tronc_diametre_3m_X': etendue(d3, 0), 'tronc_diametre_3m_Y': etendue(d3, 1), 'racines_X': etendue(sol, 0), 'racines_Y': etendue(sol, 1),
    'bois_sommets': len(P), 'bois_morceaux': morceaux, 'bois_aretes_ouvertes': sum(not e.is_manifold for e in bm.edges),
    'bois_volume_signe_m3': bm.calc_volume(signed=True),
    'masses': {m: [round(v, 2) for v in ((a + b) / 2, (c + d) / 2, b - a, d - c)] for m in C.MASSES for a, b, c, d in [(
        min(l[1] - l[4] for l in lobes if l[0] == m), max(l[1] + l[4] for l in lobes if l[0] == m),
        min(l[3] - l[6] for l in lobes if l[0] == m), max(l[3] + l[6] for l in lobes if l[0] == m))]}}
bm.free()
json.dump(mesures, open(f'{dossier}/mesures.json', 'w'), indent=1, ensure_ascii=False)
print('MESURES', json.dumps(mesures, ensure_ascii=False))

pivot = A.studio()
A.cycles(int(ech))
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(f'{dossier}/chene_01_volumes.blend'))
A.rendre(pivot, os.path.abspath(dossier), int(ech))
