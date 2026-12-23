"""Sous-bois : ce que partagent le carré témoin (temoin.py), les pièces (pieces.py) et la version jeu (jeu.py) :
objets Blender, semis, matières, soleil troué, prises de vue."""
import math, os, sys, time
ICI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [ICI, os.path.join(ICI, '../../chene/blender'), os.path.join(ICI, '../../sapin/blender')]
import bpy
import numpy as np
from mathutils import Vector
import formes as X
import ramure as R
from atelier import lineaire
from matieres import Arbre

F = np.float32
T0 = time.time()
dit = lambda *a: print('SOUSBOIS', round(time.time() - T0), 's', *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
g = np.random.default_rng(23)
uni, fond = X.uni, X.fond


def objet(nom, d, mat, lien=True):
    """Objet Blender à partir d'un dictionnaire de formes.py."""
    me = bpy.data.meshes.new(nom)
    faces = [np.asarray(d[k]) for k in 'QT' if k in d and len(d[k])]
    tot = np.concatenate([np.full(len(f), f.shape[1]) for f in faces]) if faces else np.zeros(0, int)
    me.vertices.add(len(d['S'])); me.vertices.foreach_set('co', np.asarray(d['S'], F).ravel())
    if faces:
        b = np.concatenate([f.ravel() for f in faces])
        me.loops.add(len(b)); me.loops.foreach_set('vertex_index', b.astype(np.int32))
        me.polygons.add(len(tot)); me.polygons.foreach_set('loop_start', np.r_[0, np.cumsum(tot)[:-1]].astype(np.int32))
        me.polygons.foreach_set('use_smooth', np.ones(len(tot), bool))
    for k, v in d.items():
        if k not in ('S', 'Q', 'T'):
            me.attributes.new(k, 'FLOAT', 'POINT').data.foreach_set('value', np.asarray(v, F))
    if mat:
        me.materials.append(mat)
    me.update(calc_edges=True)
    o = bpy.data.objects.new(nom, me)
    if lien:
        sc.collection.objects.link(o)
    return o


def semer(nom, modeles, P, N, ech_, teinte, penche=0., cap=None, idx=None):
    """Copies de `modeles` aux points P, dressées selon N, cap au hasard ; teinte lue par les matières (attribut d'instance)."""
    n = len(P)
    z = uni(N + g.normal(0, penche, (n, 3)) if penche else np.asarray(N, float))
    a = g.uniform(0, 6.283, n) if cap is None else cap
    x = uni(np.cross(np.cross(z, np.stack([np.cos(a), np.sin(a), 0 * a], 1)), z)); y = np.cross(z, x)
    rot = np.stack([np.arctan2(y[:, 2], z[:, 2]), -np.arcsin(np.clip(x[:, 2], -1, 1)), np.arctan2(x[:, 1], x[:, 0])], 1)
    o = objet(nom, dict(S=P), None)
    me = o.data
    me.attributes.new('rot', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', rot.astype(F).ravel())
    for k, v in (('ech', np.broadcast_to(ech_, n)), ('teinte', np.broadcast_to(teinte, n))):
        me.attributes.new(k, 'FLOAT', 'POINT').data.foreach_set('value', np.array(v, F))
    me.attributes.new('idx', 'INT', 'POINT').data.foreach_set('value', (g.integers(0, len(modeles), n) if idx is None else idx % len(modeles)).astype(np.int32))
    col = bpy.data.collections.new(nom + '_modeles')
    for m in modeles:
        col.objects.link(m)
    t = bpy.data.node_groups.new(nom, 'GeometryNodeTree')
    t.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    t.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    ni, no, ins, ci = (t.nodes.new(k) for k in ('NodeGroupInput', 'NodeGroupOutput', 'GeometryNodeInstanceOnPoints', 'GeometryNodeCollectionInfo'))
    ci.inputs['Collection'].default_value = col
    ci.inputs['Separate Children'].default_value = ci.inputs['Reset Children'].default_value = True
    ins.inputs['Pick Instance'].default_value = True
    t.links.new(ni.outputs[0], ins.inputs['Points']); t.links.new(ci.outputs[0], ins.inputs['Instance'])
    for nom_, genre, entree in (('rot', 'FLOAT_VECTOR', 'Rotation'), ('ech', 'FLOAT', 'Scale'), ('idx', 'INT', 'Instance Index')):
        q = t.nodes.new('GeometryNodeInputNamedAttribute'); q.data_type = genre; q.inputs[0].default_value = nom_
        t.links.new(next(s for s in q.outputs if s.enabled), ins.inputs[entree])
    t.links.new(ins.outputs[0], no.inputs[0])
    o.modifiers.new('semis', 'NODES').node_group = t
    return o


# ------------------------------------------------------------------------------------------------ matières
def matiere(nom):
    m = bpy.data.materials.new(nom); return m, Arbre(m)


def sortie(a, c, rug=.85, trans=0., c2=None, h=None, dist=.004, deplace=None, spec=.3):
    e = {'Base Color': c, 'Roughness': rug, 'Specular IOR Level': spec}
    if h is not None:
        e['Normal'] = a.n('ShaderNodeBump', {'Height': h, 'Strength': .9, 'Distance': dist}).outputs[0]
    p = a.n('ShaderNodeBsdfPrincipled', e).outputs[0]
    if trans:
        p = a.n('ShaderNodeMixShader', {0: trans, 1: p, 2: a.n('ShaderNodeBsdfTranslucent', {0: c2 or c}).outputs[0]}).outputs[0]
    loin = a.m('MULTIPLY', a.pas(a.n('ShaderNodeCameraData').outputs['View Distance'], 8.5, 34., 0., .88), a.n('ShaderNodeLightPath').outputs[0])
    p = a.n('ShaderNodeMixShader', {0: loin, 1: p, 2: a.n('ShaderNodeEmission', {0: lineaire('#7F9079'), 1: .55}).outputs[0]}).outputs[0]
    o = {0: p}
    if deplace:
        o[2] = a.n('ShaderNodeDisplacement', {'Height': deplace[0], 'Midlevel': .5, 'Scale': deplace[1]}).outputs[0]
    a.n('ShaderNodeOutputMaterial', o)


def rampe(a, x, *couleurs):
    r = a.n('ShaderNodeValToRGB', {0: x}); e = r.color_ramp.elements
    e[0].position, e[0].color = couleurs[0][0], lineaire(couleurs[0][1])
    e[1].position, e[1].color = couleurs[-1][0], lineaire(couleurs[-1][1])
    for p, c in couleurs[1:-1]:
        k = e.new(p); k.color = lineaire(c)
    return r.outputs[0]


L_ = lineaire


def m_aiguille():
    """Aiguilles mortes : rousses, brunes, quelques-unes grises (vieilles) ou encore vertes ; pointe plus sombre."""
    m, a = matiere('SB_aiguille')
    i, t = a.n('ShaderNodeNewGeometry').outputs['Random Per Island'], a.attr('teinte', 'INSTANCER')
    x = a.m('ADD', a.m('MULTIPLY', i, .60), a.m('MULTIPLY', t, .40))
    c = rampe(a, x, (0., '#2C1E17'), (.22, '#4A3222'), (.45, '#6B4830'), (.64, '#8A6443'), (.78, '#A58460'), (.88, '#8A8074'), (1., '#A39B8E'))
    c = a.mele(a.pas(a.m('FRACT', a.m('MULTIPLY', i, 37.)), .975, .98), c, L_('#6B7A38'))
    c = a.mele(a.pas(a.attr('s'), .8, 1., 0., .45), c, L_('#2E1D14'))
    sortie(a, c, .58, .08, spec=.35)
    return m


def m_humus():
    m, a = matiere('SB_humus')
    pos = a.n('ShaderNodeNewGeometry').outputs['Position']
    n1, n2, n3 = a.bruit(pos, 9., 4.), a.bruit(pos, 130., 4., .7), a.bruit(pos, 420., 2.)
    c = a.mele(a.pas(n2, .35, .68), L_('#1D1613'), L_('#46352A'))
    c = a.mele(a.pas(n3, .55, .7, 0., .45), c, L_('#7A6049'))
    c = a.mele(a.pas(n1, .5, .7, 0., .5), c, L_('#1C130E'))
    vert = a.m('MULTIPLY', a.attr('mousse'), a.pas(n2, .2, .6, .6, 1.))
    c = a.mele(vert, c, a.mele(n2, L_('#141A0A'), L_('#33431A')))
    sortie(a, c, .95, h=a.m('ADD', n2, a.m('MULTIPLY', n3, .5)), dist=.012, spec=.1)
    return m


def m_mousse():
    """Mousse : pied brun, tête vert vif, une couleur propre à chaque pousse ; la lumière la traverse."""
    m, a = matiere('SB_mousse')
    h, t = a.attr('h'), a.attr('teinte', 'INSTANCER')
    x = a.m('ADD', a.m('MULTIPLY', h, .80), a.m('MULTIPLY', t, .26))
    c = rampe(a, x, (0., '#241D10'), (.30, '#2A3416'), (.55, '#435424'), (.80, '#6A7B34'), (1., '#96A052'))
    i = a.n('ShaderNodeNewGeometry').outputs['Random Per Island']
    c = a.mele(a.pas(i, .93, .96, 0., .6), c, L_('#8A7A3A'))
    sortie(a, c, .62, .28, a.mele(.4, c, L_('#8A9A42')), spec=.22)
    return m


def m_fougere():
    m, a = matiere('SB_fougere')
    n, v, s, age = (a.attr(k) for k in ('nerv', 'v', 's', 'age'))
    geo = a.n('ShaderNodeNewGeometry'); i = geo.outputs['Random Per Island']
    x = a.m('ADD', a.m('MULTIPLY', v, .55), a.m('MULTIPLY', i, .35))
    c = rampe(a, x, (0., '#2F5420'), (.45, '#44732A'), (.8, '#5F8F35'), (1., '#7EA945'))
    lat = a.m('ABSOLUTE', a.m('SUBTRACT', a.m('FRACT', a.m('SUBTRACT', a.m('MULTIPLY', s, 6.), a.m('MULTIPLY', n, .9))), .5))
    c = a.mele(a.pas(lat, .10, .02, 0., .38), c, L_('#A3BE6A'))
    c = a.mele(a.pas(n, .14, .0, 0., .7), c, L_('#A9BF72'))
    c = a.mele(a.m('MULTIPLY', geo.outputs['Backfacing'], .5), c, L_('#93AD70'))
    sec = a.m('MULTIPLY', age, a.pas(a.m('ADD', a.m('MULTIPLY', i, .5), a.m('MULTIPLY', v, .8)), .15, .75))
    c = a.mele(sec, c, a.mele(i, L_('#7A5228'), L_('#B08A4A')))
    # bouts brunis, taches de fin d'été
    pos = geo.outputs['Position']
    c = a.mele(a.m('MULTIPLY', a.pas(a.bruit(pos, 55., 3.), .66, .74), a.pas(s, .4, 1.)), c, L_('#8A6A34'))
    sortie(a, c, .48, .36, a.mele(.45, c, L_('#9CC23E')), h=a.pas(lat, .12, .0), dist=.0006)
    return m


def m_uni(nom, c0, c1, k=90., rug=.75, trans=0.):
    m, a = matiere(nom)
    pos = a.n('ShaderNodeNewGeometry').outputs['Position']
    b = a.bruit(pos, k, 3.)
    sortie(a, a.mele(a.pas(b, .3, .7), L_(c0), L_(c1)), rug, trans, h=b, dist=.0008)
    return m


def m_tige():
    m, a = matiere('SB_tige')
    c = rampe(a, a.attr('v'), (0., '#5A3A1E'), (.16, '#8A7A3C'), (.4, '#8E9A48'), (1., '#7C9A44'))
    sortie(a, a.mele(a.attr('age'), c, L_('#8A6232')), .55, .1)
    return m


def m_bois():
    """Bois mort des brindilles : gris, écorce qui part, cassures claires aux bouts, lichen."""
    m, a = matiere('SB_bois')
    pos, s = a.n('ShaderNodeNewGeometry').outputs['Position'], a.attr('s')
    n1, n2 = a.bruit(pos, 260., 4., .65), a.bruit(pos, 34., 3.)
    c = a.mele(a.pas(n1, .3, .7), L_('#3B2C22'), L_('#7D6A56'))
    c = a.mele(a.pas(n2, .45, .70, 0., .55), c, L_('#8E7C66'))
    c = a.mele(a.pas(a.bruit(pos, 60., 3.), .60, .72, 0., .55), c, L_('#8E9F82'))
    c = a.mele(a.pas(a.m('ABSOLUTE', a.m('SUBTRACT', s, .5)), .492, .499), c, L_('#D0B184'))
    sortie(a, c, .88, h=n1, dist=.0016)
    return m


def m_ecorce():
    """Écorce du grand sapin (sapin.py) ; sur le dos des racines, les écailles usées laissent un bois lisse et clair."""
    m, a = matiere('SB_ecorce')
    geo = a.n('ShaderNodeNewGeometry'); pos = geo.outputs['Position']
    haut = a.n('ShaderNodeSeparateXYZ', {0: pos}).outputs[2]
    nz = a.n('ShaderNodeSeparateXYZ', {0: geo.outputs['Normal']}).outputs[2]
    rac = a.attr('racine')
    deform = a.n('ShaderNodeTexNoise', {'Vector': pos, 'Scale': 9., 'Detail': 3.}).outputs[1]
    v = a.n('ShaderNodeVectorMath', {0: deform, 1: (.085, .085, .085)}, operation='MULTIPLY').outputs[0]
    v = a.n('ShaderNodeVectorMath', {0: pos, 1: v}, operation='ADD').outputs[0]
    v = a.n('ShaderNodeVectorMath', {0: v, 1: (1., 1., .36)}, operation='MULTIPLY').outputs[0]

    def ecailles(k):
        bord = a.n('ShaderNodeTexVoronoi', {'Vector': v, 'Scale': k}, feature='DISTANCE_TO_EDGE').outputs[0]
        al = a.n('ShaderNodeSeparateColor', {0: a.n('ShaderNodeTexVoronoi', {'Vector': v, 'Scale': k}, feature='F1').outputs[1]}).outputs
        return bord, al[0], al[1]

    b1, h1, t1 = ecailles(38.)
    b2, h2, t2 = ecailles(92.)
    grain, large = a.bruit(pos, 150., 4., .6), a.bruit(pos, 6.5, 3.)
    pl, pf = a.pas(b1, .0, .10), a.pas(b2, .0, .22)
    h = a.m('ADD', a.m('MULTIPLY', pl, a.m('ADD', .45, a.m('MULTIPLY', h1, .75))), a.m('MULTIPLY', a.m('MULTIPLY', pf, a.m('ADD', .3, h2)), .34))
    h = a.m('ADD', h, a.m('MULTIPLY', grain, .12))
    h = a.m('ADD', a.m('MULTIPLY', h, a.m('SUBTRACT', 1., a.m('MULTIPLY', rac, .30))), a.m('MULTIPLY', rac, .14))
    use = a.m('MULTIPLY', rac, a.pas(a.m('ADD', nz, a.m('MULTIPLY', a.m('SUBTRACT', large, .5), 1.9)), .74, 1.02))
    c = a.mele(t1, L_('#4F3E31'), L_('#775F4B'))
    c = a.mele(a.m('MULTIPLY', a.pas(t2, .55, .9), .6), c, L_('#94806A'))
    c = a.mele(a.m('MULTIPLY', a.pas(h1, .30, .02), .6), c, L_('#7A4E35'))
    c = a.mele(a.pas(h, .50, .08, 0., .88), c, L_('#2A1F18'))
    # bois mis à nu : fibres fines, brun doré, un peu poli
    fib = a.bruit(a.n('ShaderNodeVectorMath', {0: pos, 1: (1., 1., 5.)}, operation='MULTIPLY').outputs[0], 70., 4., .7)
    c = a.mele(a.m('MULTIPLY', use, a.pas(h, .15, .5, .35, 1.)), c, a.mele(a.pas(fib, .3, .7), L_('#3E2D21'), L_('#6E5540')))
    li = a.m('MULTIPLY', a.pas(a.bruit(pos, 4.2, 3.), .54, .66), a.pas(a.bruit(pos, 40., 3.), .42, .62))
    c = a.mele(a.m('MULTIPLY', li, .55), c, L_('#93A08A'))
    # mousse rase, au pied et du côté de l'ombre
    mo = a.m('ADD', haut, a.m('MULTIPLY', a.m('SUBTRACT', a.bruit(pos, 3.2, 3.), .5), 1.3))
    mo = a.m('MULTIPLY', a.pas(mo, .85, .15), a.pas(a.m('ADD', a.bruit(pos, 24., 4.), a.m('MULTIPLY', a.pas(h, .7, .2), .24)), .47, .66))
    c = a.mele(a.m('MULTIPLY', a.m('MULTIPLY', mo, a.m('SUBTRACT', 1., a.m('MULTIPLY', use, .8))), .9), c, a.mele(grain, L_('#26310F'), L_('#5F6F28')))
    h2_ = a.m('MULTIPLY', h, a.m('SUBTRACT', 1., a.m('MULTIPLY', use, .72)))
    sortie(a, c, a.m('SUBTRACT', .9, a.m('MULTIPLY', use, .28)), h=a.m('ADD', h2_, a.m('MULTIPLY', fib, .2)), dist=.004, deplace=(h2_, .0075), spec=.25)
    m.displacement_method = 'BOTH'
    return m


def m_chapeau():
    """Chapeau de cèpe : brun noisette, centre plus sombre, liseré crème ; dessous, les pores."""
    m, a = matiere('SB_chapeau')
    pos = a.n('ShaderNodeTexCoord').outputs['Object']
    r, d, t = a.attr('ray'), a.attr('dessous'), a.n('ShaderNodeObjectInfo').outputs['Random']
    n1, n2, n3 = a.bruit(pos, 38., 4.), a.bruit(pos, 260., 3.), a.bruit(pos, 95., 4., .65)
    c = rampe(a, a.m('ADD', r, a.m('MULTIPLY', a.m('SUBTRACT', n1, .5), .10)), (0., '#4F2A17'), (.45, '#6E3E20'), (.80, '#8B5830'), (.955, '#A97A4B'), (.995, '#D9C49C'))
    c = a.mele(a.pas(n3, .48, .70, 0., .6), c, L_('#45230F'))
    c = a.mele(a.m('MULTIPLY', a.pas(a.bruit(pos, 70., 4., .7), .60, .66), .8), c, L_('#33241A'))  # terre collée
    c = a.mele(a.pas(n2, .6, .75, 0., .25), c, L_('#D0A06C'))
    c = a.mele(a.m('MULTIPLY', t, .18), c, L_('#A8713C'))
    pore = a.n('ShaderNodeTexVoronoi', {'Vector': pos, 'Scale': 620.}, feature='DISTANCE_TO_EDGE').outputs[0]
    cp = a.mele(a.pas(n1, .35, .65), L_('#E4D9A8'), L_('#C6BC78'))
    cp = a.mele(a.pas(pore, .10, .35, 0., .75), cp, L_('#8E8446'))
    c = a.mele(d, c, cp)
    h = a.mele(d, a.m('ADD', a.m('MULTIPLY', n3, .9), a.m('MULTIPLY', n2, .30)), a.pas(pore, .30, .05))
    p = a.n('ShaderNodeBsdfPrincipled', {'Base Color': c, 'Roughness': a.m('ADD', .34, a.m('ADD', a.m('MULTIPLY', d, .5), a.m('MULTIPLY', n1, .22))), 'Specular IOR Level': .45,
                                       'Normal': a.n('ShaderNodeBump', {'Height': h, 'Strength': .9, 'Distance': .0022}).outputs[0],
                                       'Subsurface Weight': .12, 'Subsurface Radius': (1., .5, .25), 'Subsurface Scale': .006})
    a.n('ShaderNodeOutputMaterial', {0: p.outputs[0]})
    return m


def m_pied():
    """Pied de cèpe : crème, réseau clair en relief vers le haut, base terreuse."""
    m, a = matiere('SB_pied')
    pos, z = a.n('ShaderNodeTexCoord').outputs['Object'], a.attr('haut')
    n1 = a.bruit(pos, 60., 4.)
    v = a.n('ShaderNodeVectorMath', {0: pos, 1: (1., 1., .36)}, operation='MULTIPLY').outputs[0]
    res = a.n('ShaderNodeTexVoronoi', {'Vector': v, 'Scale': 300.}, feature='DISTANCE_TO_EDGE').outputs[0]
    k = a.m('MULTIPLY', a.pas(res, .14, .02), a.pas(z, .22, .62))
    c = a.mele(a.pas(n1, .3, .7), L_('#C49A6A'), L_('#E0C79C'))
    c = a.mele(a.pas(z, .75, .2, 0., .55), c, L_('#E8DABB'))
    c = a.mele(a.m('MULTIPLY', k, .8), c, L_('#F4EAD0'))
    terre = a.pas(a.m('ADD', z, a.m('MULTIPLY', a.m('SUBTRACT', a.bruit(pos, 130., 4., .7), .5), .60)), .34, .08)
    c = a.mele(a.m('MULTIPLY', terre, .9), c, L_('#4A3220'))
    p = a.n('ShaderNodeBsdfPrincipled', {'Base Color': c, 'Roughness': .72, 'Specular IOR Level': .3,
                                       'Normal': a.n('ShaderNodeBump', {'Height': a.m('ADD', k, a.m('MULTIPLY', n1, .5)), 'Strength': .7, 'Distance': .0013}).outputs[0],
                                       'Subsurface Weight': .15, 'Subsurface Radius': (1., .6, .35), 'Subsurface Scale': .006})
    a.n('ShaderNodeOutputMaterial', {0: p.outputs[0]})
    return m


def m_ecaille():
    """Écaille de cône : pied sombre, bord clair et usé, fines stries dans la longueur, chacune sa teinte."""
    m, a = matiere('SB_ecaille')
    geo = a.n('ShaderNodeNewGeometry'); pos, i, s = geo.outputs['Position'], geo.outputs['Random Per Island'], a.attr('s')
    n1 = a.bruit(pos, 420., 4., .65)
    c = rampe(a, a.m('ADD', s, a.m('MULTIPLY', a.m('SUBTRACT', n1, .5), .35)), (0., '#1F130D'), (.45, '#4A2C1A'), (.78, '#7E5230'), (.93, '#A67A4C'), (1., '#C6A06C'))
    c = a.mele(a.pas(i, 0., 1., 0., .35), c, L_('#8A6244'))
    sortie(a, c, .62, h=n1, dist=.0010, spec=.3)
    return m


def m_myrtille():
    """Feuille de myrtillier : vert frais, nervures claires, liseré rougi, quelques feuilles déjà rousses."""
    m, a = matiere('SB_myrtille')
    n, s = a.attr('nerv'), a.attr('s')
    geo = a.n('ShaderNodeNewGeometry'); i = geo.outputs['Random Per Island']
    c = rampe(a, i, (0., '#3F6426'), (.4, '#557F30'), (.75, '#6F9A3C'), (.90, '#8FAE4C'), (.93, '#A8542E'), (1., '#8C3524'))
    lat = a.m('ABSOLUTE', a.m('SUBTRACT', a.m('FRACT', a.m('SUBTRACT', a.m('MULTIPLY', s, 7.), a.m('MULTIPLY', n, 1.1))), .5))
    c = a.mele(a.pas(lat, .09, .02, 0., .35), c, L_('#A9C274'))
    c = a.mele(a.pas(n, .16, 0., 0., .65), c, L_('#B5C57E'))
    c = a.mele(a.m('MULTIPLY', a.pas(n, .8, 1.), a.pas(i, .3, .9, 0., .7)), c, L_('#9A4A30'))
    c = a.mele(a.m('MULTIPLY', geo.outputs['Backfacing'], .45), c, L_('#9DB37C'))
    sortie(a, c, .42, .34, a.mele(.4, c, L_('#A6C848')), h=a.pas(lat, .12, 0.), dist=.0004)
    return m


def m_baie():
    """Baie bleu nuit, voilée de pruine, essuyée par endroits."""
    m, a = matiere('SB_baie')
    pos, s = a.n('ShaderNodeNewGeometry').outputs['Position'], a.attr('s')
    c = a.mele(a.pas(a.bruit(pos, 220., 4., .65), .38, .60), L_('#232946'), L_('#6D7FA6'))
    c = a.mele(a.pas(s, .80, .90), c, L_('#1C1A2A'))
    sortie(a, c, .52, spec=.35)
    return m


def m_girolle():
    m, a = matiere('SB_girolle')
    pos = a.n('ShaderNodeTexCoord').outputs['Object']
    r, d, z, t = a.attr('ray'), a.attr('dessous'), a.attr('haut'), a.n('ShaderNodeObjectInfo').outputs['Random']
    n1, n2 = a.bruit(pos, 70., 4.), a.bruit(pos, 300., 3.)
    dessus = a.mele(a.pas(r, .2, 1.), L_('#C97A1C'), L_('#E9A93A'))
    dessus = a.mele(a.pas(n1, .55, .72, 0., .5), dessus, L_('#B4661A'))
    dessous = a.mele(a.pas(n1, .3, .7), L_('#DE9A34'), L_('#F0C166'))
    c = a.mele(d, dessus, dessous)
    c = a.mele(a.m('MULTIPLY', t, .25), c, L_('#EBC06A'))
    c = a.mele(a.m('MULTIPLY', a.pas(a.m('ADD', z, a.m('MULTIPLY', a.m('SUBTRACT', n1, .5), .5)), .22, .02), .85), c, L_('#5A3B22'))
    p = a.n('ShaderNodeBsdfPrincipled', {'Base Color': c, 'Roughness': .62, 'Specular IOR Level': .35, 'Normal': a.n('ShaderNodeBump', {'Height': n2, 'Strength': .5, 'Distance': .0008}).outputs[0],
                                       'Subsurface Weight': .2, 'Subsurface Radius': (1., .5, .15), 'Subsurface Scale': .005})
    a.n('ShaderNodeOutputMaterial', {0: p.outputs[0]})
    return m


def m_amanite():
    """Chapeau rouge orangé, plus pâle et strié au bord, un peu verni ; dessous crème."""
    m, a = matiere('SB_amanite')
    pos = a.n('ShaderNodeTexCoord').outputs['Object']
    r, d = a.attr('ray'), a.attr('dessous')
    n1, n2 = a.bruit(pos, 45., 4.), a.bruit(pos, 260., 3.)
    c = rampe(a, a.m('ADD', r, a.m('MULTIPLY', a.m('SUBTRACT', n1, .5), .35)), (0., '#8E1A10'), (.55, '#B4281A'), (.85, '#C84420'), (1., '#D9782F'))
    c = a.mele(a.pas(n2, .62, .75, 0., .25), c, L_('#6E120C'))
    c = a.mele(d, c, L_('#E8DFC4'))
    p = a.n('ShaderNodeBsdfPrincipled', {'Base Color': c, 'Roughness': a.m('ADD', .28, a.m('MULTIPLY', n1, .25)), 'Specular IOR Level': .5, 'Normal': a.n('ShaderNodeBump', {'Height': n1, 'Strength': .5, 'Distance': .0016}).outputs[0],
                                       'Subsurface Weight': .1, 'Subsurface Radius': (1., .3, .15), 'Subsurface Scale': .004})
    a.n('ShaderNodeOutputMaterial', {0: p.outputs[0]})
    return m


AIG, HUM, MOU, FOU, TIG, BOI, ECO = m_aiguille(), m_humus(), m_mousse(), m_fougere(), m_tige(), m_bois(), m_ecorce()
ECA = m_ecaille()
POI = m_uni('SB_poil', '#5E3516', '#B5793A', 60., .6, .2)
CRO = m_uni('SB_crosse', '#6F8A34', '#A4B45A', 120., .5, .2)
CHA, PIE = m_chapeau(), m_pied()
MYR, BAI, GIR, AMA = m_myrtille(), m_baie(), m_girolle(), m_amanite()
BLA = m_uni('SB_blanc', '#CFC3A2', '#F0E8D2', 180., .75, .1)
FLO = m_uni('SB_flocon', '#C9BC98', '#F2EBD8', 320., .85)
VER = m_uni('SB_rameau_vert', '#5E7A34', '#8BA24C', 160., .55, .1)


# ------------------------------------------------------------------------------------------------ lumière et prises de vue
def eclairer(percees=(), couvert=True):
    """Soleil de sous-bois troué par les branches ; percees : taches de lumière voulues [(x, y), rayon plein, rayon nul]."""
    global DIR
    so = bpy.data.lights.new('Soleil', 'SUN'); so.energy, so.angle, so.color = 7., math.radians(.9), (1, .90, .74)
    o = bpy.data.objects.new('Soleil', so); sc.collection.objects.link(o)
    DIR = Vector((-.52, -.34, -.78)); o.rotation_euler = DIR.to_track_quat('-Z', 'Y').to_euler()
    m, a = matiere('SB_couvert')
    pos = a.n('ShaderNodeNewGeometry').outputs['Position']
    trou = a.m('ADD', a.m('MULTIPLY', a.bruit(pos, .55, 2.), .62), a.m('MULTIPLY', a.bruit(pos, 3.4, 3., .65), .38))
    for (px, py), r0, r1 in percees:
        d = a.n('ShaderNodeVectorMath', {0: pos, 1: (px + DIR.x / DIR.z * 7, py + DIR.y / DIR.z * 7, 7.)}, operation='DISTANCE').outputs[1]
        trou = a.m('ADD', trou, a.pas(d, r0, r1, 0., .16))
    f = a.n('ShaderNodeMixShader', {0: a.pas(trou, .475, .515), 1: a.n('ShaderNodeBsdfTransparent', {0: (.035, .045, .02, 1)}).outputs[0], 2: a.n('ShaderNodeBsdfTransparent').outputs[0]})
    a.n('ShaderNodeOutputMaterial', {0: f.outputs[0]})
    o = objet('SB_couvert', dict(S=np.array([(i * 40, j * 40, 7.) for j in (-1, 1) for i in (-1, 1)], float), Q=np.array([[0, 1, 3, 2]])), m)
    o.hide_render = not couvert
    o.visible_camera = o.visible_diffuse = o.visible_glossy = o.visible_transmission = False
    w = bpy.data.worlds.new('Bois'); sc.world = w; w.use_nodes = True
    t = w.node_tree; t.nodes.clear(); a = Arbre.__new__(Arbre); a.t, a.k = t, 0
    co = a.n('ShaderNodeTexCoord').outputs['Generated']; z = a.n('ShaderNodeSeparateXYZ', {0: co}).outputs[2]
    ciel = a.mele(a.pas(z, -.1, .9), L_('#5F7358'), L_('#B9CBD0'))
    vue = a.mele(a.pas(z, -.02, .30), L_('#7F9079'), L_('#4C5C45'))
    lp = a.n('ShaderNodeLightPath').outputs[0]
    bg = a.n('ShaderNodeBackground', {0: a.mele(lp, ciel, vue), 1: a.m('SUBTRACT', .95, a.m('MULTIPLY', lp, .45))})
    a.n('ShaderNodeOutputWorld', {0: bg.outputs[0]})
    sc.view_settings.view_transform, sc.view_settings.look, sc.view_settings.exposure = 'AgX', 'AgX - Medium High Contrast', .75


def moteur(ech, pct=100):
    sc.render.engine = 'CYCLES'
    pr = bpy.context.preferences.addons['cycles'].preferences
    pr.compute_device_type = 'METAL'; pr.get_devices()
    for d in pr.devices:
        d.use = True
    sc.cycles.device = 'GPU'
    sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.seed = ech, True, 1
    sc.cycles.max_bounces, sc.cycles.diffuse_bounces, sc.cycles.transmission_bounces, sc.cycles.transparent_max_bounces = 6, 3, 4, 8
    sc.render.image_settings.file_format, sc.render.image_settings.quality = 'JPEG', 93
    sc.render.resolution_percentage = pct
    sc.render.use_persistent_data = True


def rendre(VUES, vues, dossier, prefixe):
    for nom in vues:
        pos, vise, foc, ouv, taille = VUES[nom]
        c = bpy.data.cameras.new(nom); c.lens, c.clip_start, c.clip_end = foc, .01, 200
        o = bpy.data.objects.new(nom, c); sc.collection.objects.link(o); o.location = pos
        o.rotation_euler = (Vector(vise) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
        if ouv:
            c.dof.use_dof, c.dof.aperture_fstop, c.dof.focus_distance = True, ouv, (Vector(vise) - Vector(pos)).length
        sc.camera = o
        sc.render.resolution_x, sc.render.resolution_y = taille
        sc.render.filepath = f'{dossier}/{prefixe}-{nom}.jpg'
        bpy.ops.render.render(write_still=True)
        dit('rendu', nom)
