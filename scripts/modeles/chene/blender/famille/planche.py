"""Planche des silhouettes : les cinq chênes côte à côte, à la même échelle (mètres du jeu), un enfant au pied de chacun.

Usage : blender --background --factory-startup --python planche.py -- <dossier des .npz> <échantillons> [vues…]
Vues : face, cote (arbres tournés d'un quart de tour), bois (de face, sans feuilles). Écrit <vue>.png, à fond transparent.
"""
import json, math, os, sys
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [ICI, os.path.dirname(ICI)]
RACINE = os.path.abspath(os.path.join(ICI, *['..'] * 5))
import atelier as A

ECHELLE = .78
arg = sys.argv[sys.argv.index('--') + 1:]
dossier, ech, vues = os.path.abspath(arg[0]), int(arg[1]), arg[2:] or ['face', 'cote', 'bois']
FORMES = json.load(open(f'{dossier}/formes.json'))  # réglages du tronc : ondes, vrille, loupes, creux
PLACE = {'reference': -18.4, 'jeune': -10.8, 'etale': 1.0, 'bosquet': 12.8, 'veteran': 23.4}  # axe du tronc (m)
LARGEUR, HAUT, PPM, CENTRES = 57.0, 11.6, 60, [4.4]
if os.path.exists(f'{dossier}/dispo.json'):  # autre mise en page : places, cadre, et une image par centre
    PLACE, LARGEUR, PPM, CENTRES = (json.load(open(f'{dossier}/dispo.json'))[k] for k in ('place', 'largeur', 'ppm', 'centres'))
LIGNES = [int(i) for i in os.environ.get('LIGNES', ' '.join(map(str, range(len(CENTRES))))).split()]  # ne refaire que ces images
if len(CENTRES) > 1:
    PLACE = {n: x for n, x in PLACE.items() if any(abs(x - CENTRES[i]) < LARGEUR / 2 for i in LIGNES)}

bpy.ops.wm.read_homefile(use_empty=True, use_factory_startup=True)
sc = bpy.context.scene
BOIS, MORT, VERT = A.matiere('bois', '#6B5646'), A.matiere('mort', '#A89C8B'), A.matiere('feuilles', '#66853D', .8)
CREUX = A.matiere('creux', '#2A211B')
nt = VERT.node_tree  # verts du chêne en jeu, du cœur au bord des masses, et un peu de lumière au travers
at, rampe = nt.nodes.new('ShaderNodeAttribute'), nt.nodes.new('ShaderNodeValToRGB')
at.attribute_name = 'teinte'
rampe.color_ramp.elements[0].color, rampe.color_ramp.elements[1].color = A.lineaire('#35491F'), A.lineaire('#B3B963')
for x, h in ((.33, '#54722F'), (.68, '#85A04E')):
    rampe.color_ramp.elements.new(x).color = A.lineaire(h)
tr, mix = nt.nodes.new('ShaderNodeBsdfTranslucent'), nt.nodes.new('ShaderNodeMixShader')
mix.inputs[0].default_value = .30
pr = nt.nodes['Principled BSDF']
for a, b in ((at.outputs['Fac'], rampe.inputs[0]), (rampe.outputs[0], pr.inputs['Base Color']), (rampe.outputs[0], tr.inputs[0]), (pr.outputs[0], mix.inputs[1]), (tr.outputs[0], mix.inputs[2]),
             (mix.outputs[0], nt.nodes['Material Output'].inputs[0])):
    nt.links.new(a, b)


def tube(bm, p, r, mat, n=14, ondes=(), vrille=0.):
    """Tige fermée ; ondes : (nombre de côtes, profondeur, phase) qui tournent de `vrille` radians par mètre."""
    t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
    u = np.cross(t[0], (0, 1, 0) if abs(t[0][1]) < .9 else (1, 0, 0)); an = np.arange(n) * 2 * math.pi / n
    anneaux = []
    for i in range(len(p)):
        u = u - t[i] * (u @ t[i]); u /= np.linalg.norm(u); w = np.cross(t[i], u)
        k = 1 + sum(a * np.cos(m * (an - vrille * p[i][2]) + f) for m, a, f in ondes) if ondes else np.ones(n)
        anneaux.append([bm.verts.new(q) for q in p[i] + (np.cos(an)[:, None] * u + np.sin(an)[:, None] * w) * r[i] * np.reshape(k, (n, 1))])
    for a, b in zip(anneaux, anneaux[1:]):
        for k in range(n):
            bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k])).material_index = mat
    bm.faces.new(anneaux[0][::-1]).material_index = mat
    bm.faces.new(anneaux[-1]).material_index = mat


def objet(nom, me, mats):
    o = bpy.data.objects.new(nom, me)
    sc.collection.objects.link(o)
    for m in mats:
        me.materials.append(m)
    return o


def applique(o, genre, **k):
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new(genre, genre)
    for a, v in k.items():
        setattr(m, a, v)
    bpy.ops.object.modifier_apply(modifier=m.name)


def ellipsoide(bm, c, r, tour=0., sub=3):
    M = Matrix.Translation(c) @ Matrix.Rotation(math.radians(tour), 4, 'Y') @ Matrix.Diagonal((*r, 1))
    for x in bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)['verts']:
        x.co = M @ x.co


def bois(nom, D, f):
    """Tronc, racines et grosses branches fondus en une peau ; les rameaux fins restent des tubes."""
    debut = np.r_[0, np.cumsum(D['n'])]
    P, R, genre = D['p'].astype(float), D['r'].astype(float), D['genre']
    gros, fins = bmesh.new(), bmesh.new()
    for i, g in enumerate(genre):
        p, r = P[debut[i]:debut[i + 1]], R[debut[i]:debut[i + 1]]
        if g == 0:
            tube(gros, p, r, 0, 48, f.get('ondes', ()), f.get('vrille', 0))
        elif g == 1:
            tube(gros, p, r, 0, 14)
        else:
            k = np.flatnonzero(r > .042)
            if len(k) > 3:
                tube(gros, p[:k[-1] + 1], r[:k[-1] + 1], 0, 14, ((3, .10, i), (5, .05, 2. * i)) if r[0] > .12 else ())
            a = max(0, (k[-1] - 2 if len(k) > 3 else 0))
            if len(p) - a > 2:
                pas = 2 if len(p) - a > 5 else 1
                tube(fins, p[a::pas], r[a::pas], 1 if g == 3 else 0, 5)
    for x, y, z, r in f.get('loupes', ()):
        g = np.random.default_rng(int(1000 * abs(x) + 100 * z))  # loupe : un renflement large, noyé dans le tronc, couvert de bosses
        ellipsoide(gros, (x * .86, y * .86, z), (r, r, r * 1.25))
        for _ in range(9):
            d = g.normal(size=3); d /= np.linalg.norm(d)
            k = r * g.uniform(.25, .42)
            ellipsoide(gros, tuple(np.array((x * .86, y * .86, z)) + d * r * (.80, .80, 1.0)), (k, k, k), sub=2)
    for bm in (gros, fins):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(nom + '_gros'); gros.to_mesh(me); gros.free()
    o = objet(nom + '_gros', me, (BOIS, MORT, CREUX))
    applique(o, 'REMESH', mode='VOXEL', voxel_size=.038 if nom != 'jeune' else .02, use_smooth_shade=True)
    applique(o, 'SMOOTH', factor=.5, iterations=5 if nom != 'jeune' else 2)
    faces = len(o.data.polygons)
    for c, r, tour in f.get('creux', ()):  # un volume à la fois : des outils qui se croisent font échouer la découpe
        bm = bmesh.new()
        ellipsoide(bm, c, r, tour, 4)
        me2 = bpy.data.meshes.new('outil'); bm.to_mesh(me2); bm.free()
        outil = objet('outil', me2, ())
        applique(o, 'BOOLEAN', operation='DIFFERENCE', object=outil, solver='EXACT')
        bpy.data.objects.remove(outil)
    assert len(o.data.polygons) > .7 * faces, f'{nom} : la découpe du creux a vidé le tronc'
    # bois mort : gris, là où la peau suit une tige morte ; fond du creux : sombre
    me = o.data
    X = np.empty(len(me.polygons) * 3, 'f'); me.polygons.foreach_get('center', X); X = X.reshape(-1, 3)
    idx = np.zeros(len(X), 'i')
    suite = lambda gs: [np.concatenate([V[debut[i]:debut[i + 1]][::2] for i in np.flatnonzero(np.isin(genre, gs))]) for V in (P, R)]
    if (genre == 3).any():
        (Pm, Rm), (Pt, Rt) = suite([3]), suite([0])
        for a in range(0, len(X), 4000):
            q = X[a:a + 4000, None]
            dm = (np.linalg.norm(q - Pm[None], axis=2) - Rm).min(1); dt = (np.linalg.norm(q - Pt[None], axis=2) - Rt).min(1)
            idx[a:a + 4000][(dm < .04) & (dt > .06)] = 1
    for c, r, tour in f.get('creux', ()):
        q = (X - np.array(c)) @ np.array(Matrix.Rotation(math.radians(tour), 3, 'Y'))
        idx[np.linalg.norm(q / np.array(r), axis=1) < 1.02] = 2
    me.polygons.foreach_set('material_index', idx)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me = bpy.data.meshes.new(nom + '_fins'); fins.to_mesh(me); fins.free()
    return [o, objet(nom + '_fins', me, (BOIS, MORT))]


# feuille simple à cinq lobes, longueur 1, vers +Y, un peu pliée
LOBES = np.array([(0, 0, 0), (.12, .25, .03), (.10, .36, .02), (.27, .52, .08), (.20, .62, .05), (.30, .80, .08), (.12, .92, .02), (0, 1.02, -.06),
                  (-.12, .92, .02), (-.30, .80, .08), (-.20, .62, .05), (-.27, .52, .08), (-.10, .36, .02), (-.12, .25, .03)])


def feuillage(nom, pos, Q, taille, lobes=None):
    """Q : matrices (n, 3, 3), colonnes droite, longueur, dessus."""
    n, m = len(pos), len(LOBES)
    V = (np.einsum('nij,mj->nmi', Q, LOBES) * taille[:, None, None] + pos[:, None]).reshape(-1, 3)
    me = bpy.data.meshes.new(nom)
    me.vertices.add(n * m); me.vertices.foreach_set('co', V.astype('f').ravel())
    me.loops.add(n * m); me.loops.foreach_set('vertex_index', np.arange(n * m, dtype='i'))
    me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(0, n * m, m, dtype='i'))
    me.update(calc_edges=True)
    te = np.full(n, .45)
    if lobes is not None:  # plus clair en haut et au bord de chaque masse
        for a in range(0, n, 4000):
            e = (pos[a:a + 4000, None] - lobes[None, :, :3]) / lobes[None, :, 3:6]
            k = np.linalg.norm(e, axis=2).argmin(1)
            te[a:a + 4000] = .40 + .30 * e[np.arange(len(k)), k, 2]
    te = np.clip(te + np.random.default_rng(1).normal(size=n) * .12, 0, 1)
    me.attributes.new('teinte', 'FLOAT', 'FACE').data.foreach_set('value', te.astype('f'))
    return objet(nom, me, (VERT,))


def reperes(axe, roulis):
    y = axe / np.linalg.norm(axe, axis=1, keepdims=True)
    x = np.cross(y, (0, 0, 1)); x /= np.linalg.norm(x, axis=1, keepdims=True) + 1e-9
    z = np.cross(x, y)
    a = (np.sin(roulis) * .6)[:, None]
    return np.stack([x * np.cos(a) + z * np.sin(a), y, z * np.cos(a) - x * np.sin(a)], 2)


def arbre(nom):
    pivot = bpy.data.objects.new('pivot_' + nom, None)
    sc.collection.objects.link(pivot)
    D = np.load(f'{dossier}/{nom}.npz')
    if nom == 'reference':  # celui du jeu, tel quel
        avant = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=f'{RACINE}/public/modeles/chene.glb')
        neufs = {o.name.split('.')[0]: o for o in set(bpy.data.objects) - avant}
        L = [neufs['chene_tronc'], neufs['chene_rameaux'], feuillage('reference_feuilles', D['pos'], D['Q'], D['taille'])]
        for o in L[:2]:
            o.data.materials.clear(); o.data.materials.append(BOIS)
        for k in ('chene_loin', 'chene_feuilles'):
            bpy.data.objects.remove(neufs[k])
    else:
        L = bois(nom, D, FORMES[nom])
        L.append(feuillage(nom + '_feuilles', D['f_pos'].astype(float), reperes(D['f_axe'].astype(float), D['f_roulis']), D['f_taille'], D['lobes']))
    for o in L:
        o.parent = pivot
        o.matrix_parent_inverse = Matrix()
    pivot.location.x, pivot.scale = PLACE[nom], (ECHELLE,) * 3
    bpy.context.view_layer.update()
    P = [o.matrix_world @ Vector(c) for o in L for c in o.bound_box]
    print('ARBRE', nom, 'x', round(min(p.x for p in P), 2), round(max(p.x for p in P), 2), 'haut', round(max(p.z for p in P), 2), 'faces bois', sum(len(o.data.polygons) for o in L[:2]), flush=True)
    return pivot, L


ARBRES = {n: arbre(n) for n in PLACE}

# --- L'enfant, 1,5 m, au pied de chaque arbre
avant = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=f'{RACINE}/public/modeles/perso.glb')
neufs = list(set(bpy.data.objects) - avant)
bpy.context.view_layer.update()
enfant = [o for o in neufs if o.type == 'MESH' and not o.name.startswith('Icosphere')]
sol = min((o.matrix_world @ Vector(c)).z for o in enfant for c in o.bound_box)
DEVANT = {'reference': (-2.6, -2.4), 'jeune': (-1.35, -1.0), 'etale': (-3.2, -3.0), 'bosquet': (-1.7, -1.6), 'veteran': (3.0, -2.6)}
REPERE = A.matiere('enfant', '#C9743A')  # simple mannequin de taille
for o in enfant:
    o.data.materials.clear(); o.data.materials.append(REPERE)
for n in ARBRES:
    for o in enfant:
        c = o.copy()
        c.parent = None
        c.matrix_world = Matrix.Translation((PLACE[n] + DEVANT.get(n, (-2.4, -2.6))[0], DEVANT.get(n, (-2.4, -2.6))[1], -sol)) @ o.matrix_world
        sc.collection.objects.link(c)
for o in neufs:
    o.hide_render = True

# --- Caméra sans perspective, soleil doux, ciel clair
cam = bpy.data.cameras.new('camera'); cam.type, cam.ortho_scale, cam.clip_end = 'ORTHO', LARGEUR, 200
camera = bpy.data.objects.new('camera', cam); sc.collection.objects.link(camera); sc.camera = camera
camera.location, camera.rotation_euler = (CENTRES[0], -60, HAUT / 2 - .7), (math.pi / 2, 0, 0)
lum = bpy.data.lights.new('soleil', 'SUN'); lum.energy, lum.angle = 3.4, .12
soleil = bpy.data.objects.new('soleil', lum); sc.collection.objects.link(soleil)
soleil.rotation_euler = (math.radians(48), math.radians(12), math.radians(38))
w = bpy.data.worlds.new('ciel'); w.use_nodes = True; sc.world = w
fond = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
fond.inputs['Color'].default_value, fond.inputs['Strength'].default_value = (.93, .96, 1, 1), .75
sc.view_settings.view_transform = 'Standard'
A.cycles(ech)
sc.render.film_transparent = True
sc.render.resolution_x, sc.render.resolution_y = round(LARGEUR * PPM), round(HAUT * PPM)
sc.render.image_settings.file_format, sc.render.image_settings.color_mode = 'PNG', 'RGBA'
for v in vues:
    for p, L in ARBRES.values():
        p.rotation_euler.z = math.radians(90) if v == 'cote' else 0
        L[2].hide_render = v == 'bois'
    for i in LIGNES:
        x = CENTRES[i]
        camera.location.x = x
        sc.render.filepath = f'{dossier}/{v}{i or ""}.png'
        bpy.ops.render.render(write_still=True)
    print('VUE', v, flush=True)
