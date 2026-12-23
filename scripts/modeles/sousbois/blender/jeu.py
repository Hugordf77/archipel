"""Sous-bois, version jeu (1/2) : photographie et cuit les pièces de pieces.py, et le carreau de litière.

Usage (sousbois.sh jeu) : blender --background --factory-startup --python jeu.py -- <dossier> [litiere,photos,cuisson]   (cuisson:racine,amanite : ces familles seulement)
Lumière égale : les images portent la couleur, l'orientation et l'ombre des creux, jamais le soleil. Écrit <dossier>/<case>_<couleur|normale|creux>.npy
et mailles.npz (maillages légers des pièces cuites) ; jeu_glb.py en fait public/modeles/sousbois.glb et les deux images de litière.
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pieces
from pieces import *
import cases as K
from mathutils import Matrix

dossier, quoi = (sys.argv[sys.argv.index('--') + 1:] + ['litiere,photos,cuisson'])[:2]
dossier = os.path.abspath(dossier); os.makedirs(dossier, exist_ok=True)
X_, Y_, Z_ = np.eye(3)
moteur(16)
sc.cycles.use_denoising = False
sc.cycles.max_bounces = 0
sc.render.film_transparent = True
sc.render.use_persistent_data = False
sc.cycles.pixel_filter_type, sc.cycles.filter_width = 'BLACKMAN_HARRIS', 1.2
w = bpy.data.worlds.new('Noir'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1); sc.world = w
sc.view_settings.view_transform, sc.view_settings.look, sc.view_settings.exposure = 'Raw', 'None', 0
sc.render.image_settings.file_format, sc.render.image_settings.color_mode, sc.render.image_settings.color_depth = 'OPEN_EXR', 'RGBA', '32'

# chaque matière sait montrer sa couleur, son orientation, ses creux ou sa hauteur, par émission
MODES = {}


def preparer(m):
    t = m.node_tree; a = Arbre.__new__(Arbre); a.t, a.k = t, 0
    s = next(x for x in t.nodes if x.type == 'OUTPUT_MATERIAL'); p = next(x for x in t.nodes if x.type == 'BSDF_PRINCIPLED')
    em = lambda c: a.n('ShaderNodeEmission', {0: c}).outputs[0]
    lien = lambda e: e.links[0].from_socket if e.links else e.default_value
    geo = a.n('ShaderNodeNewGeometry')
    nor = lien(p.inputs['Normal']) if p.inputs['Normal'].links else geo.outputs['Normal']
    v = a.n('ShaderNodeVectorMath', {0: nor, 1: (.5, .5, .5), 2: (.5, .5, .5)}, operation='MULTIPLY_ADD').outputs[0]
    z = a.n('ShaderNodeSeparateXYZ', {0: geo.outputs['Position']}).outputs[2]
    MODES[m.name] = (t, s.inputs[0], dict(couleur=em(lien(p.inputs['Base Color'])), normale=em(v), creux=em(a.n('ShaderNodeAmbientOcclusion', {'Distance': .035}, samples=8).outputs[1]),
                                          hauteur=em(a.pas_droit(z, K.HAUT0, K.HAUT1)), fini=s.inputs[0].links[0].from_socket))


Arbre.pas_droit = lambda s, x, a, b: s.n('ShaderNodeMapRange', {0: x, 1: a, 2: b, 3: 0., 4: 1.}).outputs[0]


def mode(q):
    for m in bpy.data.materials:
        if m.name.startswith('SB_') and m.use_nodes and m.name != 'SB_couvert':
            if m.name not in MODES:
                preparer(m)
            t, e, s = MODES[m.name]; t.links.new(s[q], e)


def lire(chemin, px):
    im = bpy.data.images.load(chemin); im.colorspace_settings.name = 'Non-Color'
    v = np.empty(px[0] * px[1] * 4, F); im.pixels.foreach_get(v); bpy.data.images.remove(im); os.remove(chemin)
    return v.reshape(px[1], px[0], 4)[::-1]


def photo(nom, centre, droite, haut, large, long, px, modes=('couleur', 'normale', 'creux'), ech=16):
    """Vue parallèle : large × long mètres autour de centre ; les normales sont rendues dans le repère de l'image."""
    vers = np.cross(droite, haut)
    M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = droite, haut, vers, np.asarray(centre, float) + vers * 5
    c = bpy.data.cameras.new(nom); c.type, c.clip_end = 'ORTHO', 20
    sc.render.resolution_x, sc.render.resolution_y = px
    c.sensor_fit, c.ortho_scale = 'HORIZONTAL', large
    a = (long / px[1]) / (large / px[0])
    sc.render.pixel_aspect_x, sc.render.pixel_aspect_y = (1, a) if a >= 1 else (1 / a, 1)
    o = bpy.data.objects.new(nom, c); o.matrix_world = Matrix(M.tolist()); sc.collection.objects.link(o)
    sc.camera, sc.cycles.samples = o, ech
    for q in modes:
        mode(q); sc.render.filepath = f'{dossier}/tmp.exr'
        bpy.ops.render.render(write_still=True)
        v = lire(f'{dossier}/tmp.exr', px)
        if q == 'normale':
            v = v.copy(); al = np.maximum(v[..., 3:], 1e-4); n = (v[..., :3] / al - .5) * 2 @ np.stack([droite, haut, vers], 1); v[..., :3] = (n * .5 + .5) * al
        np.save(f'{dossier}/{nom}_{q}.npy', v.astype(np.float16))
    bpy.data.objects.remove(o)
    dit('photo', nom)


def vider():
    for o in list(sc.collection.objects):
        bpy.data.objects.remove(o)


case = lambda n: K.CASES[n][2:]
infos = {}

# ---------------------------------------------------------------------------------------------------- litière : deux carreaux
if 'litiere' in quoi:
    pel = [objet(f'L_pelote_{k:02d}', X.pelote(np.random.default_rng(300 + k), 90, .05, .007), AIG, False) for k in range(16)]
    deb = [objet(f'L_debris_{k:02d}', X.brindille(np.random.default_rng(400 + k), .025 + .006 * k, .0007 + .0001 * (k % 5), k % 3), BOI, False) for k in range(12)]
    for k in range(4):
        f = X.ecaille(); f['S'] = f['S'] * (.62, .5, .75, .45)[k]; deb.append(objet(f'L_ecaille_{k}', f, ECA, False))
    C, D = K.COTE, K.BANDE
    t = np.linspace(-C / 2 - .4, C / 2 + .4, 500); x, y = (v.ravel() for v in np.meshgrid(t, t)); i = np.arange(250000).reshape(500, 500)
    fond_ = lambda x, y: -.006 + .004 * X.bruit_carreau(x, y, C, 8, 4) + .0016 * X.bruit_carreau(x, y, C, 60, 5, 2)
    for nom, dens, nd, gra in (('epaisse', 6800, 420, 1), ('claire', 1500, 900, 2)):
        objet('L_sol', dict(S=np.stack([x, y, fond_(x, y)], 1), Q=np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4), mousse=np.zeros(250000)), HUM)
        r = np.random.default_rng(gra)

        def carreau(n, seuil):
            a, b = r.uniform(-C / 2, C / 2, (2, n)); q = X.bruit_carreau(a, b, C, 5, 80 + gra, 3)
            k = r.random(n) < seuil[0] + (1 - seuil[0]) * fond(seuil[1], seuil[1] + .45, q); a, b, q = a[k], b[k], q[k]
            v = [np.stack([a, b, fond_(a, b) + .004 + r.uniform(-.002, .005, len(a)) + .006 * np.maximum(X.bruit_carreau(a, b, C, 14, 90 + gra, 2), 0)], 1), r.uniform(0, 6.283, len(a)), r.uniform(.85, 1.15, len(a)), np.clip(.5 + .5 * X.bruit_carreau(a, b, C, 4, 95 + gra, 2) + r.normal(0, .2, len(a)), 0, 1), r.integers(0, 999, len(a))]
            # mêmes pièces recopiées de l'autre côté : le débord se superpose exactement
            l = []
            for dx in (-C, 0, C):
                for dy in (-C, 0, C):
                    p = v[0] + [dx, dy, 0]; m = np.abs(p[:, :2]).max(1) < C / 2 + .35
                    l.append([p[m]] + [q_[m] for q_ in v[1:]])
            return [np.concatenate(q_) for q_ in zip(*l)]

        for sorte, mods, n, seuil in (('aiguilles', pel, dens, (.55, -.5) if gra == 1 else (.04, -.05)), ('debris', deb, nd, (.4, -.3))):
            P, a, e, te, idx = carreau(n, seuil)
            semer(f'L_{nom}_{sorte}', mods, P + ([0, 0, .006] if sorte == 'debris' else 0), np.tile([0, 0, 1.], (len(P), 1)), e, te, .05, cap=a, idx=idx)
        px = round(K.ATLAS * (C + D) / C)
        photo(nom, (0, 0, 0), X_, Y_, C + D, C + D, (px, px), ('couleur', 'normale', 'creux', 'hauteur'), 24)
        vider()

# ---------------------------------------------------------------------------------------------------- photos
if 'photos' in quoi:
    for i in range(5):
        mousse(i)
        b = [max(abs(c[k]) + c[k + 2] for c in MOUSSES[i]) * 1.30 for k in (0, 1)]; infos[f'mousse{i}'] = b
        photo(f'mousse{i}', (0, 0, 0), X_, Y_, 2 * b[0], 2 * b[1], case(f'mousse{i}')); vider()
    # frange : un rang de mousse vu de profil, pour la silhouette des coussins
    r = np.random.default_rng(8); n = 260; x = r.uniform(-.075, .075, n)
    semer('frange', pieces.MODS, np.stack([x, r.uniform(-.012, .012, n), r.uniform(-.006, .001, n)], 1), np.tile([0, 0, 1.], (n, 1)), r.uniform(.8, 1.35, n), r.uniform(.25, .9, n), .30)
    photo('frange', (0, 0, .0135), X_, Z_, .125, .031, case('frange')); vider()
    b, _, a = X.branche(np.random.default_rng(3), .30, .0022, 5, 1, aiguilles=True)
    objet('sec', b, BOI); objet('sec_aiguilles', a, AIG)
    photo('sec', (0, 0, 0), X_, Y_, .32, .10, case('sec')); vider()
    for k in range(2):
        sac = dict(tiges=[], O=[], B=[], E=[], baies=[]); r = np.random.default_rng(31 + 6 * k)
        X.rameau_myrtille(r, np.zeros(3), X.uni(np.array([.04, 0, 1.])), .135, .0019, 0, sac)
        te = X.joindre(sac['tiges']); te.pop('v'); fe = X.poser(X.MYRTILLE, sac['O'], sac['B'], sac['E']); ba = X.baies(r, sac['baies'] or [np.array([.03, -.02, .10])])
        for o in (te, fe, ba):
            o['S'] = o['S'] * [1, .45, 1]  # aplati : la carte n'a pas d'épaisseur
        objet('r_t', te, VER); objet('r_f', fe, MYR); objet('r_b', ba, BAI)
        S = np.concatenate([fe['S'], te['S']]); d = max(abs(S[:, 0]).max(), S[:, 2].max() / 2) * 1.03; infos[f'rameau{k}'] = float(d)
        photo(f'rameau{k}', (0, 0, d - .004), X_, Z_, 2 * d, 2 * d, case(f'rameau{k}')); vider()
    for k, (gra, age) in enumerate(((51, 0.), (52, .18), (53, .95))):
        r = np.random.default_rng(gra); ti, fo = X.fronde(r, np.pi / 2, .8, 0, 0, age)
        objet('f_t', ti, TIG); objet('f_f', fo, FOU)
        photo(f'fronde{k}', (0, .41, 0), X_, Y_, .42, .84, case(f'fronde{k}')); vider()
    r = np.random.default_rng(6); c, p, ray = X.crosse(r, 0, .15)
    objet('c', c, CRO); objet('c_p', X.poils(r, p, ray, 420, .006), POI); S = c['S']; infos['crosse'] = [float(S[:, 0].min() - .008), float(S[:, 0].max() + .008), float(S[:, 2].max() + .008)]
    q = infos['crosse']; photo('crosse', ((q[0] + q[1]) / 2, 0, q[2] / 2), X_, Z_, q[1] - q[0], q[2], case('crosse')); vider()
    e = X.ecaille(); objet('e', e, ECA)
    photo('ecaille', (0, 0, 0), X_, Y_, .0165, .0225, case('ecaille')); vider()
    n = 60; t = np.linspace(-.5, .5, n); x, y = (v.ravel() for v in np.meshgrid(t * .08, t * 1.0)); i = np.arange(n * n).reshape(n, n)
    objet('bois', dict(S=np.stack([x, y, 0 * x], 1), Q=np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4), s=np.full(n * n, .5)), BOI)
    photo('bois', (0, 0, 0), X_, Y_, .07, .95, case('bois')); vider()
    for n in ['fougere0', 'fougere1', 'fougere2', 'fougere3', 'myrtille0', 'myrtille1', 'myrtille2']:
        S = np.concatenate([np.array([v.co for v in o.data.vertices]) for o in PIECES[n]()])
        d, h = float(np.percentile(np.abs(S[:, :2]), 99.9)) * 1.02, float(S[:, 2].max()) * 1.02; infos['loin_' + n] = [d, h]
        photo('loin_' + n, (0, 0, h / 2), X_, Z_, 2 * d, h, case('loin_' + n)); vider()
    json.dump(infos, open(f'{dossier}/infos.json', 'w'))


# ---------------------------------------------------------------------------------------------------- cuisson : champignons et racines
def profil(P, k):
    """Les k anneaux qui tiennent le mieux la silhouette (toujours le plus écarté de la ligne brisée)."""
    pris = [0, len(P) - 1]
    while len(pris) < k:
        pris.sort(); pire = (-1, 0)
        for a, b in zip(pris[:-1], pris[1:]):
            if b - a > 1:
                u = P[b] - P[a]; q = P[a + 1:b] - P[a]; e = np.abs(q[:, 0] * u[1] - q[:, 1] * u[0]) / (np.linalg.norm(u) + 1e-9) + .02 * np.linalg.norm(q, axis=1).clip(0, 1); j = int(e.argmax())
                pire = max(pire, (float(e[j]), a + 1 + j))
        pris.append(pire[1])
    return sorted(pris)


def alleger(S, na, anneaux, pans):
    """Maillage léger pris dans la grille anneaux × na d'une pièce tournée : colonne de couture doublée, UV de 0 à 1."""
    G = np.asarray(S)[:len(S) // na * na].reshape(-1, na, 3); c = G.mean(1)
    r = np.linalg.norm(G - c[:, None], axis=2).mean(1)
    d = np.r_[0, np.cumsum(np.hypot(np.diff(r), np.linalg.norm(np.diff(c, axis=0), axis=1)))]
    l = profil(np.stack([r, np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))] if anneaux < 0 else c[:, 2]], 1), abs(anneaux)); m = (np.arange(pans + 1) * na // pans) % na
    P = G[l][:, m]
    u, v = np.meshgrid(np.arange(pans + 1) / pans, d[l] / d[-1])
    k = np.arange(len(l) * (pans + 1)).reshape(len(l), -1)
    a, b, e, f = (q.ravel() for q in (k[:-1, :-1], k[:-1, 1:], k[1:, 1:], k[1:, :-1]))
    T = np.concatenate([np.stack([a, b, e], 1), np.stack([a, e, f], 1)])
    q = P.reshape(-1, 3); nf = np.cross(q[T[:, 1]] - q[T[:, 0]], q[T[:, 2]] - q[T[:, 0]]); aire = np.linalg.norm(nf, axis=1)
    if (nf * (q[T].mean(1) - np.repeat(P.mean(1), pans + 1, 0)[T].mean(1))).sum() < 0:  # faces vers dehors : la cuisson part de là
        T = T[:, ::-1]
    return q, np.stack([u.ravel(), v.ravel()], 1), T[aire > 1e-10]


mailles = {}


def cuire(nom, S, UV, T, hauts, ecart):
    px = case(nom)
    me = bpy.data.meshes.new(nom); me.from_pydata(S.tolist(), [], T.tolist()); me.polygons.foreach_set('use_smooth', np.ones(len(T), bool))
    me.uv_layers.new(name='UV').data.foreach_set('uv', UV[T.ravel()].astype(F).ravel())
    # sommets de la couture : normale commune
    n = np.empty(len(S) * 3, F); me.vertices.foreach_get('normal', n); n = n.reshape(-1, 3)
    cle = {}
    for i, p in enumerate(np.round(S, 6)):
        cle.setdefault(tuple(p), []).append(i)
    for l in cle.values():
        n[l] = X.uni(n[l].sum(0))
    me.normals_split_custom_set_from_vertices(n.tolist())
    m = bpy.data.materials.new('cible'); m.use_nodes = True; me.materials.append(m)
    o = bpy.data.objects.new(nom, me); sc.collection.objects.link(o)
    for h in sc.collection.objects:
        h.select_set(h in hauts or h is o); h.hide_render = not (h in hauts or h is o)
    bpy.context.view_layer.objects.active = o
    sc.cycles.samples = 16
    for q in ('couleur', 'creux', 'normale'):
        im = bpy.data.images.new('cuit', *px, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; m.node_tree.nodes.active = t
        mode('fini' if q == 'normale' else q)
        bpy.ops.object.bake(type='NORMAL' if q == 'normale' else 'EMIT', use_selected_to_active=True, cage_extrusion=ecart, max_ray_distance=ecart * 2.2, margin=6, use_clear=True)
        v = np.empty(px[0] * px[1] * 4, F); im.pixels.foreach_get(v); v = v.reshape(px[1], px[0], 4)[::-1].copy(); v[..., 3] = 1
        np.save(f'{dossier}/{nom}_{q}.npy', v.astype(np.float16)); bpy.data.images.remove(im)
    mailles[nom] = (S, n, UV, T)
    bpy.data.objects.remove(o)
    dit('cuit', nom, len(T), 'triangles')


seules = quoi.split(':')[1].split(',') if ':' in quoi else ['cepe', 'amanite', 'girolle', 'racine']
if 'cuisson' in quoi:
    if ':' in quoi:
        d = np.load(f'{dossier}/mailles.npz'); mailles.update({n: tuple(d[f'{n}|{c}'] for c in 'SNUT') for n in {k.split('|')[0] for k in d.files}})
    # (anneaux, pans) du chapeau et du pied, du plus grand au plus petit
    def recolte(o):
        v = np.empty(len(o.data.vertices) * 3, F); o.data.vertices.foreach_get('co', v); return v.reshape(-1, 3)

    for nom, na, detail in (('cepe', (150, 110), (((12, 14), (5, 9)), ((9, 10), (4, 7)), ((7, 9), (4, 6)))), ('amanite', (130, 80), (((10, 13), (8, 8)), ((8, 11), (6, 7)), ((8, 9), (5, 7))))):
        if nom not in seules:
            continue
        objs = PIECES[nom](); bpy.context.view_layer.update()
        for k in range(3):
            lot = [o for o in objs if o.name.startswith(f'{nom}_{k}_')]
            for p, q, (an, pa) in zip(('_chapeau', '_pied'), na, detail[k]):
                o = next(o for o in lot if o.name.endswith(p)); M = np.array(o.matrix_world)
                S, UV, T = alleger(recolte(o), q, an, pa)
                cuire(f'{nom}_{k}{p}', S @ M[:3, :3].T + M[:3, 3], UV, T, [h for h in lot if (p == '_chapeau') == h.name.endswith(('_chapeau', '_lamelles', '_flocons'))], .006)
            for o in lot:
                if o.name.endswith('_anneau'):  # jupe : sa couleur est prise en haut du pied
                    S, UV, T = alleger(recolte(o), 80, 3, 8); M = np.array(o.matrix_world); S = S @ M[:3, :3].T + M[:3, 3]
                    mailles[o.name] = (S, X.uni((S - S.mean(0)) * [1, 1, .3] + [0, 0, .004]), np.stack([UV[:, 0], .62 + .3 * UV[:, 1]], 1), T)
        vider()
    objs = PIECES['girolle']() if 'girolle' in seules else []; bpy.context.view_layer.update()
    for k, (an, pa) in enumerate(((11, 14), (9, 11), (8, 9), (9, 11), (7, 7))[:len(objs)]):
        o = objs[k]; M = np.array(o.matrix_world); S, UV, T = alleger(recolte(o), 260, an, pa)
        cuire(f'girolle_{k}', S @ M[:3, :3].T + M[:3, 3], UV, T, [o], .005)
    vider()
    for i in range(4 if 'racine' in seules else 0):
        hauts = racine(i); l = [X.racine(*a, base=plat)[0]['S'][:-2] for a in RACINES[i]]
        ls, lu, lt, b = [], [], [], 0
        for j, S in enumerate(l):
            s, u, t = alleger(S, 40, -(11 if i == 0 else 18) if j == 0 else -9, 9 if j == 0 else 6)
            u[:, 0] = u[:, 0] * (1 if len(l) == 1 else .62 if j == 0 else .36) + (.64 if j else 0)
            ls.append(s); lu.append(u); lt.append(t + b); b += len(s)
        cuire(f'racine{i}', np.concatenate(ls), np.concatenate(lu), np.concatenate(lt), hauts, .03); vider()
    np.savez(f'{dossier}/mailles.npz', **{f'{n}|{c}': v for n, m in mailles.items() for c, v in zip('SNUT', m)})
dit('fini')
