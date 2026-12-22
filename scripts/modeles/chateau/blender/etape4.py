"""Château, étape 4 (Blender) : toutes les pièces au niveau de la pièce témoin, assemblées sur les cotes de l'étape 1.

Usage :
  Blender --background --factory-startup --python etape4.py -- piece NOM [hd|ensemble]
      construit une pièce (pieces.PIECES) ; contrôle chaque couche (trous, coques retournées, arêtes vives, appuis) ;
      au niveau « ensemble », enregistre etape4/ensemble/NOM.blend (compressé) ; écrit etape4/pieces/NOM_niveau.json.
      Le niveau « hd » n'est pas enregistré (la machine n'a ni la mémoire ni le disque pour garder la source haute
      définition de tout le château) : le code est la source, l'étape 7 la refabrique pièce par pièce pour la cuisson.
  Blender --background --factory-startup --python etape4.py -- assemble [sans_rendu]
      réunit les pièces « ensemble », contrôle les appuis entre pièces, les interpénétrations et l'inventaire, rend
      les silhouettes des quatre caméras calées (IoU par planche4.py) et les vues de revue ; écrit etape4/mesures.json.
"""
import glob
import json
import math
import os
import sys
import time
from collections import Counter

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
import etape1 as E1  # noqa: E402
import etape2 as E2  # noqa: E402
import etape3 as E3  # noqa: E402
import modules as M  # noqa: E402
import pieces as PC  # noqa: E402
import temoin as T  # noqa: E402

RACINE = PC.RACINE
SORTIE = os.path.join(RACINE, 'captures/blender/chateau/etape4')
ENS = os.path.join(SORTIE, 'ensemble')
PIERRE = ('noyau', 'appareil', 'details')
MINCES = ('ardoises', 'vegetal')  # au niveau ensemble, ardoises et feuilles sont des plaques à une face
ORDRE = ('noyau', 'details', 'appareil', 'ardoises', 'givre', 'neige', 'vegetal')


def vider():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    for me in list(bpy.data.meshes):
        bpy.data.meshes.remove(me)
    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)


def objet(col, nom, me, biseau=None, segments=2):
    """Objet sans matières (elles sont posées à l'assemblage) ; biseau et normales pondérées au niveau hd."""
    ob = bpy.data.objects.new(nom, me)
    col.objects.link(ob)
    if biseau:
        mod = ob.modifiers.new('biseau', 'BEVEL')
        mod.width, mod.segments, mod.limit_method = biseau, segments, 'ANGLE'
        mod.angle_limit = math.radians(30)
        mod.use_clamp_overlap = True
        ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
        neuf = bpy.data.meshes.new_from_object(ev)
        ob.modifiers.clear()
        ancien = ob.data
        ob.data = neuf
        bpy.data.meshes.remove(ancien)
        neuf.name = nom
    ob.data.shade_smooth()
    ob.data.set_sharp_from_angle(angle=math.radians(40))
    if biseau:
        wn = ob.modifiers.new('normales', 'WEIGHTED_NORMAL')
        wn.mode, wn.keep_sharp = 'FACE_AREA', True
    return ob


def arbre(ob):
    return BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get())


def occultant(pc):
    """Arbre des volumes calés des autres pièces (enveloppes convexes) : la neige d'une pièce voit ses voisines."""
    bm = bmesh.new()
    for _, pts in PC.occultants(pc.volumes):
        M.fusion(bm, PC.hull_bm([tuple(p) for p in pts], 0))
    a = BVHTree.FromBMesh(bm)
    bm.free()
    return a


def triangles(me):
    tot = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('loop_total', tot)
    return int((tot - 2).sum())


# ---------------------------------------------------------------- appuis dans une pièce
def coques(me):
    """Composantes connexes d'un maillage : (étiquette par sommet, nombre)."""
    n = len(me.vertices)
    if n == 0:
        return np.zeros(0, int), 0
    ed = np.empty(len(me.edges) * 2, np.int64)
    me.edges.foreach_get('vertices', ed)
    ed = ed.reshape(-1, 2)
    par = np.arange(n)
    # union-find vectorisé : on propage le minimum le long des arêtes jusqu'à stabilité
    while True:
        m = np.minimum(par[ed[:, 0]], par[ed[:, 1]])
        avant = par.copy()
        np.minimum.at(par, ed[:, 0], m)
        np.minimum.at(par, ed[:, 1], m)
        par = par[par]
        if (par == avant).all():
            break
    _, lab = np.unique(par, return_inverse=True)
    return lab, int(lab.max()) + 1


def appuis(obs, portee=.08, portee_neige=.15):
    """Coques qui ne touchent rien : chaque coque de toutes les couches doit toucher (à la portée près) une coque
    reliée, de proche en proche, au noyau de la pièce. Rend {couche: {coques, en_l_air, exemples}}."""
    noms = [k for k in ORDRE if k in obs]
    V, lab, couche = [], [], []
    base = 0
    for k in noms:
        me = obs[k].data
        co = np.empty(len(me.vertices) * 3)
        me.vertices.foreach_get('co', co)
        l, nb = coques(me)
        V.append(co.reshape(-1, 3))
        lab.append(l + base)
        couche += [k] * nb
        base += nb
    V = np.concatenate(V)
    lab = np.concatenate(lab)
    # maillage réuni en tableaux (bmesh.from_mesh de couches aux attributs différents fait planter Blender)
    polys, depart = [], 0
    for k in noms:
        me = obs[k].data
        tot = np.empty(len(me.polygons), np.int32)
        me.polygons.foreach_get('loop_total', tot)
        bo = np.empty(len(me.loops), np.int64)
        me.loops.foreach_get('vertex_index', bo)
        bo += depart
        polys += [list(q) for q in np.split(bo, np.cumsum(tot)[:-1])]
        depart += len(me.vertices)
    fcoq = lab[np.array([q[0] for q in polys])]
    arbre_tout = BVHTree.FromPolygons([tuple(p) for p in V], polys)
    ordre = np.argsort(lab, kind='stable')
    debut = np.searchsorted(lab[ordre], np.arange(base + 1))
    relie = np.array([c == 'noyau' for c in couche])
    voisins = {}
    for c in range(base):
        vs = ordre[debut[c]:debut[c + 1]]
        pr = portee_neige if couche[c] in ('neige', 'givre', 'vegetal') else portee
        s = set()
        for i in (vs[:1] if couche[c] == 'vegetal' else vs[::max(1, len(vs) // 400)]):
            for _, _, fi, _ in arbre_tout.find_nearest_range(Vector(V[i]), pr):
                o = int(fcoq[fi])
                if o != c:
                    s.add(o)
            if len(s) > 6:
                break
        voisins[c] = s

    def propage():
        for c in list(voisins):
            for o in list(voisins[c]):
                voisins[o].add(c)
        pile = [c for c in range(base) if relie[c]]
        while pile:
            c = pile.pop()
            for o in voisins[c]:
                if not relie[o]:
                    relie[o] = True
                    pile.append(o)
    propage()
    # coques restées seules : traversées (une hampe dans un épi, un épi planté dans la pointe d'un cône)
    seules = [c for c in range(base) if not relie[c]]
    if seules:
        fpar = {}
        for fi, c in enumerate(fcoq):
            if not relie[c]:
                fpar.setdefault(int(c), []).append(fi)
        for c in seules:
            fs = fpar.get(c, [])
            if not fs:
                continue
            pl = [polys[fi] for fi in fs]
            ids = sorted({i for q in pl for i in q})
            loc = {g: k for k, g in enumerate(ids)}
            a = BVHTree.FromPolygons([tuple(V[g]) for g in ids], [[loc[g] for g in q] for q in pl])
            for i, _ in arbre_tout.overlap(a):
                o = int(fcoq[i])
                if o != c:
                    voisins[c].add(o)
        propage()
    out = {}
    for k in noms:
        idx = [c for c in range(base) if couche[c] == k]
        libres = [c for c in idx if not relie[c]]
        ex = [[round(float(x), 2) for x in V[ordre[debut[c]:debut[c + 1]]].mean(0)] for c in libres[:6]]
        out[k] = {'coques': len(idx), 'en_l_air': len(libres), 'exemples': ex}
    return out


# ---------------------------------------------------------------- construction d'une pièce
def piece(nom, niveau):
    t0 = time.time()
    hd = niveau == 'hd'
    vider()
    col = bpy.data.collections.new('CHA_' + nom)
    bpy.context.scene.collection.children.link(col)
    pc = PC.PIECES[nom]()
    rng = np.random.default_rng(PC.graine(nom, 'couches'))
    mes = {'piece': nom, 'niveau': niveau, 'couches': {}, 'comptes': {}, 'inventaire': {}}
    journal = []
    obs = {}

    def note(m):
        journal.append((round(time.time() - t0, 1), m))
        print('ETAPE4', nom, niveau, round(time.time() - t0, 1), m, flush=True)

    def pose(k, me, biseau=None, segments=2):
        if me is None or len(me.polygons) == 0:
            return None
        me.name = 'CHA_' + nom + '_' + k
        obs[k] = objet(col, 'CHA_' + nom + '_' + k, me, biseau if hd else None, segments)
        return obs[k]
    bm_noyau = pc.noyau()
    me = bpy.data.meshes.new('n')
    bm_noyau.to_mesh(me)
    PC.usure_noyau(pc, me)
    pose('noyau', me, .03, 3)
    me = bpy.data.meshes.new('d')
    pc.details.to_mesh(me)
    PC.usure_details(pc, me)
    pose('details', me, .03, 3)
    note('noyau et détails')
    lot, mes['comptes']['blocs'] = PC.appareil(pc, rng, niveau)
    if mes['comptes']['blocs']:
        pose('appareil', lot.maillage('a'), .02, 2)
    note('appareil : %d blocs' % mes['comptes']['blocs'])
    lots, nb = [], 0
    for cn in pc.cones:
        l, k = PC.ardoises_cone(cn, rng, niveau)
        lots.append(l)
        nb += k
    for pan in pc.pans:
        l, k = PC.ardoises_pan(pan, rng, niveau)
        lots.append(l)
        nb += k
    mes['comptes']['ardoises'] = nb
    if lots and any(l.V for l in lots):
        pose('ardoises', E3.fusion_lots(*lots).maillage('r'))
    lot, mes['comptes']['glacons'] = PC.givre(pc, rng, niveau)
    if lot.V:
        pose('givre', lot.maillage('g'))
    note('ardoises : %d ; glaçons : %d' % (nb, mes['comptes']['glacons']))
    if pc.neige:
        tous = [arbre(obs[k]) for k in ('noyau', 'details', 'appareil', 'ardoises') if k in obs] + [occultant(pc)]
        me, surf, ec = PC.neige([bm_noyau, pc.details], tous, pas=.06 if hd else .35, maille_vis=.25 if hd else .5)
        mes['comptes']['neige_m2'] = round(surf, 1)
        mes['comptes']['neige_coques_ecartees'] = ec
        pose('neige', me)
        note('neige : %.1f m² (%d coques écartées)' % (surf, ec))
    if pc.parements and 'appareil' in obs:
        mur = [arbre(obs['noyau']), arbre(obs['appareil'])]
        lm, mes['comptes']['coussins_mousse'] = PC.mousse(pc, mur, rng) if hd else (T.Lot(), 0)
        ll, mes['comptes']['feuilles_lierre'] = PC.lierre(pc, mur, rng, niveau)
        veg = E3.fusion_lots(lm, ll)
        if veg.V:
            pose('vegetal', veg.maillage('v'))
        note('mousse : %d ; lierre : %d feuilles' % (mes['comptes']['coussins_mousse'], mes['comptes']['feuilles_lierre']))
    ok = True
    for k in ORDRE:
        if k not in obs:
            continue
        ctl = E2.controles(obs[k])
        bon = (ctl['aretes_non_varietes'] == 0 or (not hd and k in MINCES)) and ctl['coques_retournees'] == 0
        if k in PIERRE and hd:
            bon = bon and ctl['part_vive'] <= E2.PART_VIVE_MAX
        ok = ok and bon
        mes['couches'][k] = {'triangles': triangles(obs[k].data), 'controles': ctl, 'ok': bon}
        note('contrôle %s : %d triangles, %s' % (k, mes['couches'][k]['triangles'], json.dumps(ctl)))
    if not hd:
        ap = appuis(obs)
        mes['appuis'] = ap
        en_l_air = sum(v['en_l_air'] for v in ap.values())
        mes['appuis_ok'] = en_l_air == 0
        note("appuis : %d coques en l'air (%s)" % (en_l_air, json.dumps({k: v['en_l_air'] for k, v in ap.items()})))
    mes['triangles'] = sum(c['triangles'] for c in mes['couches'].values())
    mes['ok'] = ok
    mes['inventaire'] = dict(pc.inv)
    mes['volumes'] = pc.volumes
    mes['secondes'] = round(time.time() - t0, 1)
    mes['journal'] = journal
    os.makedirs(os.path.join(SORTIE, 'pieces'), exist_ok=True)
    json.dump(mes, open(os.path.join(SORTIE, 'pieces', '%s_%s.json' % (nom, niveau)), 'w'), indent=1, ensure_ascii=False)
    if not hd:
        os.makedirs(ENS, exist_ok=True)
        # emplacements de matière (noms seulement) : sans eux, Blender ramène les indices de matière à 0 au chargement
        noms_mats = list(M.MATERIAUX) + ['CHA_neige', 'CHA_vegetal']
        mats = [bpy.data.materials.get(n) or bpy.data.materials.new(n) for n in noms_mats]
        for o in obs.values():
            o.modifiers.clear()
            # sans vider les emplacements : les vider ramène tous les indices de matière à 0
            for m in mats[len(o.data.materials):]:
                o.data.materials.append(m)
        bpy.ops.outliner.orphans_purge(do_recursive=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ENS, nom + '.blend'), compress=True)
    note('fin : %d triangles, ok=%s' % (mes['triangles'], ok))


# ---------------------------------------------------------------- assemblage
def charge():
    col = bpy.data.collections.new('CHA_chateau')
    bpy.context.scene.collection.children.link(col)
    par_piece = {}
    for f in sorted(glob.glob(os.path.join(ENS, '*.blend'))):
        nom = os.path.splitext(os.path.basename(f))[0]
        with bpy.data.libraries.load(f) as (src, dst):
            dst.objects = [n for n in src.objects if n.startswith('CHA_')]
        par_piece[nom] = {}
        for o in dst.objects:
            col.objects.link(o)
            par_piece[nom][o.name[len('CHA_' + nom) + 1:]] = o
    mats = T.matieres()
    for me in bpy.data.meshes:
        # ombrage lissé, arêtes vives au-delà de 30° : les fûts et les cônes ne montrent plus leurs facettes
        me.shade_smooth()
        me.set_sharp_from_angle(angle=math.radians(30))
        for i in range(len(me.materials)):
            me.materials[i] = mats[i]
        for m in mats[len(me.materials):]:
            me.materials.append(m)
    for m in list(bpy.data.materials):
        if m.users == 0:
            bpy.data.materials.remove(m)
    return col, par_piece


def dedans(arbres, co):
    """Point à l'intérieur d'une des coques fermées et bien orientées (signe de la normale du point le plus proche,
    coque par coque : les coques du noyau se chevauchent)."""
    for a in arbres:
        r = a.find_nearest(co)
        # le signe de la normale trompe près des arêtes : on le confirme par la parité de deux rayons
        if r[0] is not None and (co - r[0]).dot(r[1]) < -1e-4 and _impair(a, co, Z_) and _impair(a, co, X_):
            return True
    return False


Z_, X_ = Vector((.0123, .0071, 1.0)).normalized(), Vector((1.0, .0137, .0059)).normalized()


def _impair(a, co, d):
    """Nombre impair de traversées d'un rayon partant de co : co est dans la coque fermée."""
    n, o = 0, co.copy()
    for _ in range(200):
        h = a.ray_cast(o, d)
        if h[0] is None:
            break
        n += 1
        o = h[0] + d * 1e-4
    return n % 2 == 1


def arbres_coques(me):
    """Un arbre par coque d'un maillage."""
    lab, nb = coques(me)
    co = sommets(me)
    tot = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('loop_total', tot)
    bo = np.empty(len(me.loops), np.int64)
    me.loops.foreach_get('vertex_index', bo)
    polys = np.split(bo, np.cumsum(tot)[:-1])
    par = {}
    for q in polys:
        par.setdefault(int(lab[q[0]]), []).append(q)
    out = []
    for c, pl in par.items():
        ids = np.unique(np.concatenate(pl))
        loc = {int(g): k for k, g in enumerate(ids)}
        out.append(BVHTree.FromPolygons([tuple(co[g]) for g in ids], [[loc[int(g)] for g in q] for q in pl]))
    return out


def sommets(me):
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', co)
    return co.reshape(-1, 3)


PROFONDEUR_APPUI = .2   # une coque entrée de moins de 20 cm dans un autre ouvrage s'y appuie (poutre, scellement)


def controles_assemblage(pp):
    """Appuis entre pièces (le bas de chaque pièce est sur le sol, la terrasse ou dans le noyau d'une autre pièce),
    interpénétrations visibles (coques de détails à moitié dans le noyau d'une autre pièce)."""
    noy = {n: arbres_coques(d['noyau'].data) for n, d in pp.items() if 'noyau' in d}
    boites = {}
    for n, d in pp.items():
        c = np.concatenate([sommets(o.data) for o in d.values()])
        boites[n] = (c.min(0), c.max(0))
    out = {'appuis': {}, 'interpenetrations': {}}
    for n, d in pp.items():
        if 'noyau' not in d:
            continue
        co = sommets(d['noyau'].data)
        zmin = co[:, 2].min()
        bas = co[co[:, 2] < zmin + .05]
        bas = bas[np.linspace(0, len(bas) - 1, min(len(bas), 60)).astype(int)]
        mauvais = 0
        for p, zs in zip(bas, PC.sol(bas)):
            if p[2] <= zs + .05:
                continue
            q = Vector(p) + Vector((0, 0, .02))
            if not any(dedans(noy[m], q) for m in noy if m != n):
                mauvais += 1
        out['appuis'][n] = {'z_bas': round(float(zmin), 2), 'points': len(bas), 'en_l_air': mauvais}
    for n, d in pp.items():
        if 'details' not in d:
            continue
        co = sommets(d['details'].data)
        lab, nb = coques(d['details'].data)
        taille = np.bincount(lab, minlength=nb)
        lo, hi = boites[n]
        for m, a in noy.items():
            if m == n:
                continue
            blo, bhi = boites[m]
            if (blo > hi).any() or (bhi < lo).any():
                continue
            proche = np.nonzero((co >= blo - .1).all(1) & (co <= bhi + .1).all(1))[0]
            if not len(proche):
                continue
            ins = np.array([dedans(a, Vector(co[i])) for i in proche], bool)
            # profondeur de chaque point entré : distance à la surface de l'autre ouvrage
            prof = np.zeros(len(co))
            for i in proche[ins]:
                prof[i] = min(r[3] for r in (t.find_nearest(Vector(co[i])) for t in a) if r[0] is not None)
            part = np.bincount(lab[proche[ins]], minlength=nb)
            fond = np.zeros(nb)
            np.maximum.at(fond, lab, prof)
            moities = np.nonzero((part > 0) & (part < taille) & (fond > PROFONDEUR_APPUI))[0]
            appuis_ = np.nonzero((part > 0) & (part < taille) & (fond <= PROFONDEUR_APPUI))[0]
            caches = np.nonzero((part > 0) & (part == taille))[0]
            if len(moities) or len(caches) or len(appuis_):
                ex = [[round(float(x), 2) for x in co[lab == c].mean(0)] for c in moities[:4]]
                out['interpenetrations']['%s/%s' % (n, m)] = {'a_moitie': int(len(moities)), 'caches': int(len(caches)),
                                                              'appuis': int(len(appuis_)), 'exemples': ex}
    return out


def inventaire():
    tot = Counter()
    for f in glob.glob(os.path.join(SORTIE, 'pieces', '*_ensemble.json')):
        tot.update(json.load(open(f))['inventaire'])
    res = {}
    for k, (a, b) in PC.INVENTAIRE.items():
        res[k] = {'compte': tot.get(k, 0), 'plage': [a, b], 'ok': a <= tot.get(k, 0) <= b}
    for k in tot:
        if k not in res:
            res[k] = {'compte': tot[k], 'plage': None, 'ok': None}
    return res


def silhouettes(sc):
    d = json.load(open(os.path.join(RACINE, 'captures/blender/chateau/etape1/calage.json')))
    sc.render.film_transparent = True
    sc.cycles.samples = 8
    sc.cycles.use_denoising = False
    for v, cam in d['cameras'].items():
        sc.camera = E1.camera('camera_' + v, cam, E1.TAILLE[v])
        sc.render.resolution_x, sc.render.resolution_y = E1.TAILLE[v]
        sc.render.resolution_percentage = 100
        sc.render.filepath = os.path.join(SORTIE, 'silhouette_%s.png' % v)
        bpy.ops.render.render(write_still=True)


def revue(sc):
    """Vues de revue : les quatre caméras calées en couleur (2×), un trois-quarts et deux plans moyens."""
    d = json.load(open(os.path.join(RACINE, 'captures/blender/chateau/etape1/calage.json')))
    sc.render.film_transparent = False
    sc.cycles.samples = 96
    sc.cycles.use_denoising = True
    for v, cam in d['cameras'].items():
        sc.camera = E1.camera('camera_c_' + v, cam, E1.TAILLE[v])
        sc.render.resolution_x, sc.render.resolution_y = E1.TAILLE[v]
        sc.render.resolution_percentage = 200
        sc.render.filepath = os.path.join(SORTIE, 'rendu_%s.png' % v)
        bpy.ops.render.render(write_still=True)
    cam = bpy.data.objects.new('camera_revue', bpy.data.cameras.new('camera_revue'))
    sc.collection.objects.link(cam)
    E3.SORTIE = SORTIE
    for fichier, cible, dirc, dist, lens, res in (
            ('vue_trois_quarts.png', (0, 5, 62), (-.62, -1, .32), 390, 40, (1280, 1600)),
            ('vue_portail.png', (0, -40, 14), (-.35, -1, .18), 75, 35, (1600, 1200)),
            ('vue_logis.png', (0, 5, 80), (.5, -1, .2), 95, 40, (1200, 1600))):
        E3.vue(sc, cam, fichier, cible, dirc, dist, lens, res)


def assemble(sans_rendu):
    t0 = time.time()
    vider()
    sc, cam = E3.scene()
    col, pp = charge()
    print('ETAPE4 assemble', len(pp), 'pièces', round(time.time() - t0, 1), flush=True)
    mes = {'pieces': {}, 'triangles': 0}
    for n, d in pp.items():
        mes['pieces'][n] = {k: triangles(o.data) for k, o in d.items()}
        mes['triangles'] += sum(mes['pieces'][n].values())
    par_couche = Counter()
    for tri in mes['pieces'].values():
        par_couche.update(tri)
    mes['triangles_par_couche'] = dict(par_couche)
    mes['controles'] = controles_assemblage(pp)
    print('ETAPE4 contrôles', round(time.time() - t0, 1), flush=True)
    mes['inventaire'] = inventaire()
    json.dump(mes, open(os.path.join(SORTIE, 'mesures.json'), 'w'), indent=1, ensure_ascii=False)
    if sans_rendu:
        return
    silhouettes(sc)
    print('ETAPE4 silhouettes', round(time.time() - t0, 1), flush=True)
    terre = E3.sol(col, T.matieres())
    terre.scale = (3, 3, 1)
    revue(sc)
    print('ETAPE4 revue', round(time.time() - t0, 1), flush=True)


def main():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if not a:
        raise SystemExit('etape4.py -- piece NOM [hd|ensemble] | assemble [sans_rendu] | liste')
    if a[0] == 'piece':
        piece(a[1], a[2] if len(a) > 2 else 'ensemble')
    elif a[0] == 'assemble':
        assemble('sans_rendu' in a)
    elif a[0] == 'liste':
        print('ETAPE4 PIECES', ' '.join(PC.PIECES))


if __name__ == '__main__':
    main()
