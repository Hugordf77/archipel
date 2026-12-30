"""Sculpture, étape 2/3 (Blender) : peau du bois, écorce en relief et mousse, matières du chêne, rendus, puis cuisson pour le jeu.

Usage : blender --background --factory-startup --python sculpte.py -- <dossier> <h…> <échantillons> <voxel> [vues,…] [jeu]
Lit <nom>.npz (calcule.py), <nom>_habit.npz (habille.py) et formes.json ; écrit <nom>_<vue>.png et, avec « jeu », <nom>_bois.npz et trois
images <nom>_<couleur|relief|occlusion>.npy. Rien n'est gardé en .blend : tout se refait en deux minutes.
"""
import json, math, os, sys, time
from types import SimpleNamespace
ICI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [ICI, os.path.dirname(ICI)]
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector
import atelier as A, cotes, matieres
from champ import Champ, bruit, union, SOUS_SOL
from feuille import feuille, VARIANTES
from grain import F, aretes, avec_raccords, fil, lissage, lisse, normales, plaques, raffine

arg = sys.argv[sys.argv.index('--') + 1:]
dossier, nom, ech, voxel = os.path.abspath(arg[0]), arg[1], int(arg[2]), float(arg[3])
VUES = [v for v in (arg[4].split(',') if len(arg) > 4 else []) if v != '-']
JEU = 'jeu' in arg[5:]
RACINE = os.path.abspath(os.path.join(ICI, *['..'] * 5))
FIN, ECHELLE, PRES, LOIN, TAILLE = .042, .78, 18000, 2400, 1536
t0 = time.time()
dit = lambda *a: print('SCULPTE', nom, round(time.time() - t0), 's', *a, flush=True)
D, H = np.load(f'{dossier}/{nom}.npz'), np.load(f'{dossier}/{nom}_habit.npz')
FORME = json.load(open(f'{dossier}/formes.json'))[nom]
graine = int(nom[1:])


class Peau(Champ):
    """Champ de distance du chêne, pour un tronc qui se courbe : les côtes suivent son axe et sa vrille."""

    def __init__(s, tiges):
        super().__init__(tiges)
        t = next(t for t in tiges if t.famille == 'tronc')
        k = np.linspace(0, len(t.p) - 1, 90)
        s.axe = np.stack([np.interp(k, range(len(t.p)), t.p[:, c]) for c in range(3)], 1).astype(F)
        T = np.gradient(s.axe, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
        u, U = np.array((1., 0, 0)), []
        for v in T:  # repère transporté le long de l'axe, sans torsion
            u = u - v * (u @ v); u /= np.linalg.norm(u); U.append(u)
        s.u = np.array(U, F); s.w = np.cross(T, U).astype(F)
        s.long = np.r_[0, np.cumsum(np.linalg.norm(np.diff(s.axe, axis=0), axis=1))].astype(F)

    def cotes(s, p, r):
        i = np.concatenate([((q[:, None] - s.axe[None]) ** 2).sum(2).argmin(1) for q in np.array_split(p, max(1, len(p) // 4096))])
        e = p - s.axe[i]
        z = s.long[i] + (e * np.cross(s.u[i], s.w[i])).sum(1)
        an = np.arctan2((e * s.w[i]).sum(1), (e * s.u[i]).sum(1)) - F(FORME['vrille']) * z
        o = sum(F(a) * np.cos(m * an + F(f) + .35 * np.sin(z * 1.1 + m)) for m, a, f in FORME['ondes'])
        return -r * (o * 1.15 + F(.030) * np.cos(15 * an + 1.2 * np.sin(z * .9)))

    def valeur(s, p, j):
        d, rac = np.full(len(p), F(9), F), np.full(len(p), F(9), F)
        rayon, rr, fibre = np.full(len(p), .05, F), np.full(len(p), .2, F), np.zeros(len(p), F)
        for i in np.unique(s.n[j]):
            t = s.tiges[i]
            di, ri = s.tige(p, j[s.n[j] == i], s.racine[i])
            if s.racine[i]:
                rac, h = union(rac, di, F(.05)); rr += (ri - rr) * h
            elif t.famille == 'tronc':
                d, rayon, fibre = di + s.cotes(p, ri), ri, np.ones(len(p), F)
            else:
                d, h = union(d, di, np.clip(.85 * ri, .010, .30))  # collet généreux : la branche sort du bois
                rayon, fibre = rayon + (ri - rayon) * h, fibre * (1 - h)
        q = p * F(1.25)
        d = d + rayon * ((1 - fibre) * (.085 * bruit(q, 3) + .05 * bruit(q * F(2.5), 4)) + fibre * .035 * bruit(q * F(.8), 5))
        if (rac < 8).any():
            an, ray = np.arctan2(p[:, 1], p[:, 0]), np.hypot(p[:, 0], p[:, 1])
            rac = rac + rr * (.06 * np.cos(31 * an + 1.5 * np.sin(2.2 * ray) + 2 * bruit(p * F(.8), 6)) + .13 * bruit(p * np.array([1.5, 1.5, .8], F), 7))
            d, _ = union(d, rac, F(PIED) * (.13 + .25 * lisse(.1, .8, p[:, 2])))
        return np.maximum(d, SOUS_SOL - p[:, 2])


# --- 1. Peau : tronc, racines et grosses branches d'un seul tenant
deb, tiges = np.r_[0, np.cumsum(D['n'])], []
for a, b, g in zip(deb, deb[1:], D['genre']):
    p, r = D['p'][a:b].astype(float), D['r'][a:b].astype(float)
    if g == 2:
        k = np.flatnonzero(r > FIN)
        if len(k) < 4:
            continue
        p, r = p[:k[-1] + 1], r[:k[-1] + 1]
    if g == 0:
        PIED = float(np.interp(1., p[:, 2][:len(p) // 3], r[:len(p) // 3])) / .6  # grosseur du pied, 1 pour un tronc de 1,2 unité
        TR, RT = p, r
    if g == 1 and p[0, 2] > .3:  # contrefort : une crête descend le long du tronc, suit sa courbe, puis devient la racine
        j = int(np.argmax(p[:, 2] < .30 * PIED)); m = min(j + 8, len(p) - 2)
        cap = p[m, :2] - TR[1, :2]; cap = np.r_[cap / np.linalg.norm(cap), 0]
        l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(TR, axis=0), axis=1))]
        g2 = np.random.default_rng(graine * 100 + len(tiges)); haut = PIED * g2.uniform(1.3, 2.7); tour = FORME['vrille'] * .8
        C4 = []
        for t, sort, gros in ((1, .70, .16), (.74, .80, .25), (.50, .86, .32), (.30, .90, .36)):
            q = int(np.searchsorted(l, .25 + haut * t)); q = min(q, len(TR) - 3)
            tan = TR[q + 2] - TR[max(q - 2, 0)]; tan /= np.linalg.norm(tan)
            a_ = tour * haut * t; e = np.array((cap[0] * math.cos(a_) - cap[1] * math.sin(a_), cap[0] * math.sin(a_) + cap[1] * math.cos(a_), 0))
            e -= tan * (e @ tan); e /= np.linalg.norm(e)
            C4.append((*(TR[q] + e * RT[q] * sort), RT[q] * gros))
        C4 = [c for c in C4 if c[2] > p[j, 2] + .12] + [(*p[j], r[j]), (*p[m], r[m])]
        x = np.array(cotes.spline(C4, .06))
        tiges.append(SimpleNamespace(p=x[:, :3], r=x[:, 3], famille='branche'))
        p, r = p[j:], r[j:]
    tiges.append(SimpleNamespace(p=p, r=r, famille=('tronc', 'racine', 'branche')[g]))
champ = Peau(tiges)
P, Q, tris = champ.maille(voxel)
Q, tris = Q[:, ::-1].astype(np.int32), tris[:, ::-1]
assert not len(tris), 'la peau doit être en quadrangles'
# seul le morceau principal compte
E, _ = aretes(Q, len(P))
lab = np.arange(len(P))
while True:
    m = np.minimum(lab[E[:, 0]], lab[E[:, 1]]); n = lab.copy()
    np.minimum.at(n, E[:, 0], m); np.minimum.at(n, E[:, 1], m); n = n[n]
    if (n == lab).all():
        break
    lab = n
v, c = np.unique(lab, return_counts=True)
garde = lab == v[c.argmax()]
if not garde.all():
    dit('miettes retirées', int((~garde).sum()))
    neuf = np.cumsum(garde) - 1; Q = neuf[Q[garde[Q].all(1)]].astype(np.int32); P = P[garde]
E, _ = aretes(Q, len(P))
P = lissage(P, E, 10, taubin=True)
if np.einsum('ij,ij->i', P[Q[:, 0]].astype(float), np.cross(P[Q[:, 1]].astype(float), P[Q[:, 2]].astype(float))).sum() < 0:
    Q = Q[:, ::-1].copy()
P0, Q0 = P.copy(), Q.copy()  # bois lisse : maillage du jeu
dit('peau', len(P))

# --- 2. Écorce : mêmes règles que ecorce.py (plaques dans le fil, écailles, mousse), réglées pour un bois plus mince et courbe
N, _ = normales(P, Q)
_, ray = fil(P, N, champ)
vallee = ((lissage(P, E, 110) - P) * N).sum(1)
S, Q, raccords = raffine(np.column_stack([P, vallee]), Q, (ray[Q] > .10).all(1) & (P[Q][:, :, 2] > -.10).all(1))
P, vallee = S[:, :3].copy(), S[:, 3]
E = avec_raccords(aretes(Q, len(P))[0], raccords, len(P))
P = lissage(P, E, 4, taubin=True)
N, aire = normales(P, Q, raccords)
G, ray = fil(P, N, champ)
G = lissage(G, E, 12); G -= N * (G * N).sum(1, keepdims=True); G /= np.linalg.norm(G, axis=1, keepdims=True) + 1e-9
ray = lissage(ray[:, None], E, 12)[:, 0]
large = (.020 + .082 * np.minimum(ray, .72)).astype(F); long = large * F(8)
fondu = lisse(.04, .085, ray)
onde = (.34 * bruit(P * F(3.2), 31) + .10 * bruit(P * F(8), 32)).astype(F)
dit('fil', len(P))
b1, t1, n1 = plaques(P, N, G, large, long, aire, onde, graine + 1, ray > .04)
b2, t2, n2 = plaques(P, N, G, large * F(.45), long * F(.34), aire, onde * F(1.6), graine + 2, ray > .085)
dit('plaques', n1, n2)
v1, v2 = bruit(P * F(2.1), 33), bruit(P * F(14), 34)
creux1 = (1 - np.clip((b1 + .03 * v2) / (.36 + .10 * v1), 0, 1)) ** F(1.35) * (1 - .62 * lisse(.55, .95, t1))
creux2 = (1 - lisse(0, .26, b2 + .05 * v2)) * (1 - .4 * lisse(.5, .95, t2)) * fondu
prof = .50 * large * (1 + .35 * v1) * fondu
dome = lisse(0, .55, b1)
h = (-prof * creux1 - .26 * prof * creux2 + .42 * prof * (dome - .5) + .0022 * v2 * fondu) * (.35 + .65 * lisse(-.04, .10, P[:, 2]))
# mousse : racines, creux, puis le dessus des troncs couchés et des grosses branches basses
cavite = np.clip(((lissage(P, E, 45) - P) * N).sum(1) / .012, -1, 1.5)
m = .50 * N[:, 2] + .30 * np.clip(cavite, 0, 1) + .55 * np.clip(vallee / .022, -.3, 1) + .62 * bruit(P * F(1.35), 41) + .28 * bruit(P * F(6), 42) + .10 * v2
pied = 1 - lisse(.45, 1.3, P[:, 2] + .18 * v1)
dessus = lisse(.30, .75, N[:, 2]) * lisse(6.2, 3.2, P[:, 2]) * lisse(.09, .20, ray)
mousse = np.maximum(lisse(.12, .78, m - .85 * (1 - pied)) * (pied > 0), lisse(.35, .95, m + .22 * dessus) * dessus) * lisse(-.01, .05, P[:, 2])
trace = .55 * lisse(.62, .95, .45 * bruit(P * F(2.2), 43) + .5 * creux1 + .35) * lisse(2.4, 1.0, P[:, 2]) * lisse(.3, .6, P[:, 2])
mousse = np.maximum(mousse, trace * creux1)
h = h * (1 - .45 * mousse) + mousse * (.006 + .005 * bruit(P * F(30), 44))
P = (P + N * h[:, None]).astype(F)
P = lissage(P, E, 1, np.full(len(P), .35, F))
assert np.isfinite(P).all()

bpy.ops.wm.read_homefile(use_empty=True, use_factory_startup=True)
sc = bpy.context.scene
col = A.collection('Chene')


def maille(nom, S, faces, lisse_=True):
    me = bpy.data.meshes.new(nom); me.from_pydata(S, [], faces)
    me.polygons.foreach_set('use_smooth', np.full(len(me.polygons), lisse_))
    o = bpy.data.objects.new(nom, me); col.objects.link(o)
    return o


hd = maille('Chene_bois', P, Q.tolist() + raccords)
for n, v in (('creux', np.clip(creux1 + .45 * creux2 * (1 - creux1), 0, 1)), ('crete', dome * (1 - .5 * creux2)), ('mousse', mousse), ('rayon', ray)):
    hd.data.attributes.new(n, 'FLOAT', 'POINT').data.foreach_set('value', v.astype(F))
hd.data.attributes.new('fil', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', G.astype(F).ravel())
dit('écorce', 'mousse', round(float((mousse * aire).sum() / aire.sum()), 3), 'crevasses (cm)', round(float(np.percentile(prof[ray > .3], 50)) * 78, 1))

# --- 3. Rameaux et feuilles
S, T, n6, base = [], [], 6, 0
an = np.arange(n6) * 2 * math.pi / n6
for a, b in zip(H['debut'], H['debut'][1:]):
    p, r = H['pts'][a:b].astype(float), H['ray'][a:b]
    t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
    u = np.cross(t[0], (0, 0, 1) if abs(t[0][2]) < .9 else (1, 0, 0))
    for i in range(len(p)):
        u = u - t[i] * (u @ t[i]); u /= np.linalg.norm(u); w = np.cross(t[i], u)
        S.append(p[i] + (np.cos(an)[:, None] * u + np.sin(an)[:, None] * w) * r[i])
    T += [(base + i * n6 + k, base + i * n6 + (k + 1) % n6, base + (i + 1) * n6 + (k + 1) % n6, base + (i + 1) * n6 + k) for i in range(len(p) - 1) for k in range(n6)]
    base += len(p) * n6
fins = maille('Chene_rameaux', np.concatenate(S), T)
c_f = A.collection('Feuilles', col)
mat = bpy.data.materials.new('Chene_feuille')
for i in range(len(VARIANTES)):
    Pf, Ff, UV, NER = feuille(i)
    o = A.maillage(f'Feuille_{i + 1}', Pf.tolist(), Ff, c_f, mat)
    o.data.uv_layers.new(name='UVMap').data.foreach_set('uv', UV[[l.vertex_index for l in o.data.loops]].astype('f').ravel())
    o.data.attributes.new('nervure', 'FLOAT', 'POINT').data.foreach_set('value', NER.astype('f'))
bpy.context.view_layer.layer_collection.children['Chene'].children['Feuilles'].exclude = True
me = bpy.data.meshes.new('Feuillage'); me.from_pydata(H['pos'].tolist(), [], [])
me.attributes.new('rot', 'QUATERNION', 'POINT').data.foreach_set('value', H['quat'][:, [3, 0, 1, 2]].astype('f').ravel())
for n, k in (('taille', 'FLOAT'), ('teinte', 'FLOAT'), ('var', 'INT')):
    me.attributes.new(n, k, 'POINT').data.foreach_set('value', H[n])
feuil = bpy.data.objects.new('Feuillage', me); col.objects.link(feuil)
ng = bpy.data.node_groups.new('Feuillage', 'GeometryNodeTree'); ng.is_modifier = True
ng.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry'); ng.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
nd, li = ng.nodes, ng.links


def lit(n, genre):
    x = nd.new('GeometryNodeInputNamedAttribute'); x.data_type = genre; x.inputs['Name'].default_value = n
    return next(s for s in x.outputs if s.enabled and s.name == 'Attribute')


pt, inst, info = nd.new('GeometryNodeMeshToPoints'), nd.new('GeometryNodeInstanceOnPoints'), nd.new('GeometryNodeCollectionInfo')
info.inputs['Collection'].default_value = c_f; info.inputs['Separate Children'].default_value = info.inputs['Reset Children'].default_value = True
inst.inputs['Pick Instance'].default_value = True
for a, b in ((nd.new('NodeGroupInput').outputs[0], pt.inputs['Mesh']), (pt.outputs[0], inst.inputs['Points']), (info.outputs[0], inst.inputs['Instance']), (lit('var', 'INT'), inst.inputs['Instance Index']),
             (lit('rot', 'QUATERNION'), inst.inputs['Rotation']), (lit('taille', 'FLOAT'), inst.inputs['Scale']), (inst.outputs[0], nd.new('NodeGroupOutput').inputs[0])):
    li.new(a, b)
feuil.modifiers.new('Feuillage', 'NODES').node_group = ng
matieres.applique()
dit('feuilles', len(H['pos']))

# --- 4. Rendus : studio du chêne, l'enfant de 1,5 m au pied (l'arbre est en unités du modèle, 1 = 0,78 m)
if VUES:
    A.studio(); A.lumieres()
    avant = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f'{RACINE}/public/modeles/perso.glb')
    neufs = list(set(bpy.data.objects) - avant); bpy.context.view_layer.update()
    corps = [o for o in neufs if o.type == 'MESH' and not o.name.startswith('Icosphere')]
    sol = min((o.matrix_world @ Vector(c)).z for o in corps for c in o.bound_box)
    rep = A.matiere('enfant', '#C9743A')
    for o in corps:
        c = o.copy(); c.data = o.data.copy(); c.parent = None; c.data.materials.clear(); c.data.materials.append(rep)
        c.matrix_world = Matrix.Translation((-3.1, -2.6, 0)) @ Matrix.Scale(1 / ECHELLE, 4) @ Matrix.Translation((0, 0, -sol)) @ o.matrix_world
        sc.collection.objects.link(c)
    for o in neufs:
        o.hide_render = True
    haut = float(H['pos'][:, 2].max()); xs = H['pos'][:, 0]; mx = float(xs.min() + xs.max()) / 2
    tr = champ.axe; k = lambda z: tr[abs(tr[:, 2] - z).argmin()]
    nuage = D['lobes'][np.argmin(D['lobes'][:, 1] + .4 * abs(D['lobes'][:, 2] - 6))]
    fx, fz = k(3.4)[0], 3.4
    VUE = {'face': ((mx, -44, 4.6), (mx, 0, haut * .47), 105, (1100, 1100)), 'trois_quarts': ((31, -31, 4.6), (0, 0, haut * .47), 105, (1100, 1100)), 'dos': ((mx, 44, 4.6), (mx, 0, haut * .47), 105, (1100, 1100)),
           'pied': ((3.5, -14, 2.2), (0, 0, 1.3), 88, (1000, 1000)), 'bois': ((fx - 5, -15, 3.0), (fx, 0, fz), 88, (1000, 1000)),
           'feuilles': ((float(nuage[0]) - 2, float(nuage[1]) - 11, float(nuage[2]) - .4), tuple(map(float, nuage[:3])), 130, (1000, 1000))}
    sc.render.image_settings.file_format = 'PNG'
    for v in VUES:
        ou, vise, foc, (l, hh) = VUE[v]
        cam = sc.camera
        cam.parent = None; cam.data.lens, cam.data.sensor_fit, cam.data.sensor_width, cam.data.sensor_height = foc, 'HORIZONTAL', 36, 36
        cam.location = ou; cam.rotation_euler = (Vector(vise) - Vector(ou)).to_track_quat('-Z', 'Y').to_euler()
        bpy.data.objects['Studio_pivot'].rotation_euler.z = math.pi if v == 'dos' else math.radians(45) if v == 'trois_quarts' else 0
        A.cycles(ech)
        sc.render.resolution_x, sc.render.resolution_y = l, hh
        sc.render.filepath = f'{dossier}/{nom}_{v}.png'
        bpy.ops.render.render(write_still=True)
        dit('vue', v)
if not JEU:
    sys.exit(0)

# --- 5. Version jeu : bois lisse allégé, déplié, textures cuites depuis l'écorce sculptée (réglages de jeu.py)
for o in list(bpy.data.objects):
    if o is not hd:
        bpy.data.objects.remove(o)
bas = maille('bas', P0, Q0.tolist())


def actif(objs, a):
    for o in sc.objects:
        o.select_set(o in objs)
    bpy.context.view_layer.objects.active = a


def allege(o, cible):
    m = o.modifiers.new('d', 'DECIMATE')
    m.ratio, m.use_collapse_triangulate = cible / sum(len(p.vertices) - 2 for p in o.data.polygons), True
    actif([o], o); bpy.ops.object.modifier_apply(modifier='d')
    return len(o.data.polygons)


allege(bas, PRES)
bm = bmesh.new(); bm.from_mesh(bas.data)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(v.co.z < -.16 for v in f.verts)], context='FACES')  # dessous du pied, enterré
bm.to_mesh(bas.data); bm.free()
bas.data.polygons.foreach_set('use_smooth', np.ones(len(bas.data.polygons), bool))
bas.data.uv_layers.new(name='UVMap')
actif([bas], bas)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=np.radians(75), island_margin=.003, area_weight=.5)
bpy.ops.object.mode_set(mode='OBJECT')
mj = bpy.data.materials.new('cuisson'); mj.use_nodes = True
bas.data.materials.append(mj)
noeud = {}
for n in ('couleur', 'relief', 'occlusion'):
    x = noeud[n] = mj.node_tree.nodes.new('ShaderNodeTexImage')
    cote = 512 if n == 'occlusion' else TAILLE
    x.image = bpy.data.images.new(n, cote, cote, alpha=True)
    x.image.colorspace_settings.name = 'sRGB' if n == 'couleur' else 'Non-Color'
    x.image.generated_color = (0, 0, 0, 0)
mat = hd.data.materials[0]; mat.cycles.emission_sampling = 'NONE'
t = mat.node_tree
p = next(x for x in t.nodes if x.type == 'BSDF_PRINCIPLED'); s = next(x for x in t.nodes if x.type == 'OUTPUT_MATERIAL')
em = t.nodes.new('ShaderNodeEmission'); t.links.new(p.inputs['Base Color'].links[0].from_socket, em.inputs[0])
A.cycles(6); sc.cycles.use_denoising = False
if not sc.world:
    sc.world = bpy.data.worlds.new('monde')
sc.world.light_settings.distance = .7
for quoi, n in (('couleur', 6), ('relief', 6), ('occlusion', 48)):
    t.links.new(em.outputs[0] if quoi == 'couleur' else p.outputs[0], s.inputs[0])
    mj.node_tree.nodes.active = noeud[quoi]
    sc.cycles.samples = n
    seul = quoi == 'occlusion'; hd.hide_render = seul
    actif([bas] if seul else [hd, bas], bas)
    bpy.ops.object.bake(type={'couleur': 'EMIT', 'relief': 'NORMAL', 'occlusion': 'AO'}[quoi], use_selected_to_active=not seul, use_clear=False,
                        cage_extrusion=0 if seul else .07, max_ray_distance=0 if seul else .16, margin=2 if seul else 6, margin_type='EXTEND')
    im = noeud[quoi].image; v = np.empty(im.size[0] * im.size[1] * 4, F); im.pixels.foreach_get(v)
    np.save(f'{dossier}/{nom}_{quoi}.npy', (np.clip(v, 0, 1) * 255 + .5).astype(np.uint8).reshape(im.size[1], im.size[0], 4)[::-1])
    dit('cuit', quoi)


def releve(o):
    me = o.data; me.calc_loop_triangles()
    L = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', L)
    V = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', V)
    X, Y = (np.empty(len(me.vertices) * 3, F) for _ in range(2)); me.vertices.foreach_get('co', X); me.vertex_normals.foreach_get('vector', Y)
    U = np.empty(len(me.loops) * 2, F); me.uv_layers[0].data.foreach_get('uv', U)
    i = V[L]
    cle = np.column_stack([X.reshape(-1, 3)[i], Y.reshape(-1, 3)[i], U.reshape(-1, 2)[L]]).astype(F)
    _, pr, inv = np.unique(np.round(cle, 5), axis=0, return_index=True, return_inverse=True)
    return cle[pr], inv.reshape(-1).astype(np.uint32)


sortie = dict(zip(('pres', 'pres_i'), releve(bas)))
allege(bas, LOIN)
sortie.update(zip(('loin', 'loin_i'), releve(bas)))
np.savez(f'{dossier}/{nom}_bois.npz', **sortie)
dit('fini', {k: v.shape for k, v in sortie.items()})
