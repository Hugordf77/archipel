"""Grand sapin : scène Blender (tronc à écorce en relief, branches, rameaux posés, matières, lumière du jour) et rendus.

Usage : blender --background --factory-startup --python sapin.py -- <dossier> <échantillons> [vue,vue…]
"""
import math, os, sys, time
ICI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [ICI, os.path.join(ICI, '../../chene/blender')]
import bpy
import numpy as np
from mathutils import Matrix, Vector
import ramure as R
from atelier import lineaire
from matieres import Arbre

F = np.float32
args = sys.argv[sys.argv.index('--') + 1:]
dossier, ech = os.path.abspath(args[0]), int(args[1])
vues = args[2].split(',') if len(args) > 2 else None
os.makedirs(dossier, exist_ok=True)
T0 = time.time()
dit = lambda *a: print('SAPIN', round(time.time() - T0), 's', *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
g = np.random.default_rng(11)


def maillage(nom, S, faces, mats, attributs=(), genre=None):
    me = bpy.data.meshes.new(nom)
    faces = [np.asarray(f) for f in faces]
    tot = np.concatenate([np.full(len(f), f.shape[1]) for f in faces])
    boucles = np.concatenate([f.ravel() for f in faces])
    me.vertices.add(len(S)); me.vertices.foreach_set('co', np.asarray(S, F).ravel())
    me.loops.add(len(boucles)); me.loops.foreach_set('vertex_index', boucles.astype(np.int32))
    me.polygons.add(len(tot)); me.polygons.foreach_set('loop_start', np.r_[0, np.cumsum(tot)[:-1]].astype(np.int32))
    for m in mats:
        me.materials.append(m)
    if genre is not None:
        me.polygons.foreach_set('material_index', genre.astype(np.int32))
    me.polygons.foreach_set('use_smooth', np.ones(len(tot), bool))
    for k, v in attributs:
        me.attributes.new(k, 'FLOAT', 'POINT').data.foreach_set('value', np.asarray(v, F))
    me.update(calc_edges=True)
    return me


def objet(nom, me):
    o = bpy.data.objects.new(nom, me); sc.collection.objects.link(o); return o


# ------------------------------------------------------------------------------------------------ matières
def m_aiguille():
    m = bpy.data.materials.new('Sapin_aiguille'); a = Arbre(m)
    age = a.attr('age')
    info = a.n('ShaderNodeObjectInfo')
    alea, teinte = info.outputs['Random'], a.n('ShaderNodeSeparateColor', {0: info.outputs['Color']}).outputs[0]
    geo = a.n('ShaderNodeNewGeometry')
    isole = geo.outputs['Random Per Island']
    x = a.m('ADD', a.m('MULTIPLY', age, .62), a.m('ADD', a.m('MULTIPLY', isole, .26), a.m('MULTIPLY', a.m('SUBTRACT', teinte, .5), .55)))
    ra = a.n('ShaderNodeValToRGB', {0: x}); r = ra.color_ramp
    r.elements[0].color, r.elements[1].color = lineaire('#26381F'), lineaire('#93AD55')
    for p, h in ((.36, '#36522D'), (.66, '#4F7236'), (.86, '#6C8F42')):
        e = r.elements.new(p); e.color = lineaire(h)
    c = a.n('ShaderNodeHueSaturation', {'Hue': a.pas(alea, 0., 1., .488, .512), 'Saturation': .92, 'Value': a.pas(alea, 1., 0., .86, 1.12), 'Color': ra.outputs[0]}).outputs[0]
    # aiguilles sèches, rares, surtout sur le vieux bois
    sec = a.m('MULTIPLY', a.pas(isole, .955, .97), a.pas(age, .75, .3))
    c = a.mele(a.m('MULTIPLY', sec, .85), c, lineaire('#7A5A34'))
    c = a.mele(a.m('MULTIPLY', geo.outputs['Backfacing'], .25), c, lineaire('#7F9A8C'))
    p = a.n('ShaderNodeBsdfPrincipled', {'Base Color': c, 'Roughness': .46, 'Specular IOR Level': .42})
    t = a.n('ShaderNodeBsdfTranslucent', {0: a.mele(.5, c, lineaire('#8FA83F'))})
    f = a.n('ShaderNodeMixShader', {0: .22, 1: p.outputs[0], 2: t.outputs[0]})
    a.n('ShaderNodeOutputMaterial', {0: f.outputs[0]})
    return m


def m_brindille():
    m = bpy.data.materials.new('Sapin_brindille'); a = Arbre(m)
    pos = a.n('ShaderNodeTexCoord').outputs['Object']
    c = a.mele(a.pas(a.bruit(pos, 60., 2.), .35, .65), lineaire('#4A3626'), lineaire('#6E5640'))
    p = a.n('ShaderNodeBsdfPrincipled', {'Base Color': c, 'Roughness': .8, 'Specular IOR Level': .25})
    a.n('ShaderNodeOutputMaterial', {0: p.outputs[0]})
    return m


def m_branche():
    m = bpy.data.materials.new('Sapin_branche'); a = Arbre(m)
    pos, mort = a.n('ShaderNodeNewGeometry').outputs['Position'], a.attr('mort')
    n1, n2 = a.bruit(pos, 42., 5., .65), a.bruit(pos, 5., 2.)
    c = a.mele(a.pas(n1, .3, .7), lineaire('#3E3028'), lineaire('#6F5F50'))
    s = a.mele(a.pas(n1, .3, .7), lineaire('#6A6259'), lineaire('#A39A8C'))
    c = a.mele(mort, c, s)
    c = a.mele(a.pas(n2, .54, .68, 0., .6), c, lineaire('#8E9A80'))  # lichen
    b = a.n('ShaderNodeBump', {'Height': n1, 'Strength': 1., 'Distance': .012}).outputs[0]
    p = a.n('ShaderNodeBsdfPrincipled', {'Base Color': c, 'Roughness': .88, 'Normal': b, 'Specular IOR Level': .25})
    a.n('ShaderNodeOutputMaterial', {0: p.outputs[0]})
    return m


def m_ecorce():
    """Écailles rondes et minces qui se soulèvent : deux tailles de cellules, un bord d'ombre, relief réel (déplacement)."""
    m = bpy.data.materials.new('Sapin_ecorce'); a = Arbre(m)
    pos = a.n('ShaderNodeTexCoord').outputs['Object']
    haut = a.n('ShaderNodeSeparateXYZ', {0: pos}).outputs[2]
    deform = a.n('ShaderNodeTexNoise', {'Vector': pos, 'Scale': 9., 'Detail': 3.}).outputs[1]
    v = a.n('ShaderNodeVectorMath', {0: deform, 1: (.085, .085, .085)}, operation='MULTIPLY').outputs[0]
    v = a.n('ShaderNodeVectorMath', {0: pos, 1: v}, operation='ADD').outputs[0]
    v = a.n('ShaderNodeVectorMath', {0: v, 1: (1., 1., .5)}, operation='MULTIPLY').outputs[0]

    def ecailles(k):
        bord = a.n('ShaderNodeTexVoronoi', {'Vector': v, 'Scale': k}, feature='DISTANCE_TO_EDGE').outputs[0]
        c = a.n('ShaderNodeTexVoronoi', {'Vector': v, 'Scale': k}, feature='F1')
        al = a.n('ShaderNodeSeparateColor', {0: c.outputs[1]}).outputs
        return bord, al[0], al[1]

    b1, h1, t1 = ecailles(31.)
    b2, h2, t2 = ecailles(74.)
    grain = a.bruit(pos, 120., 4., .6)
    pl = a.pas(b1, .0, .10)
    pf = a.pas(b2, .0, .22)
    # hauteur : chaque écaille a la sienne, bord net
    h = a.m('ADD', a.m('MULTIPLY', pl, a.m('ADD', .45, a.m('MULTIPLY', h1, .75))), a.m('MULTIPLY', a.m('MULTIPLY', pf, a.m('ADD', .3, h2)), .34))
    h = a.m('ADD', h, a.m('MULTIPLY', grain, .12))
    c = a.mele(t1, lineaire('#544840'), lineaire('#726A60'))
    c = a.mele(a.m('MULTIPLY', a.pas(t2, .55, .9), .65), c, lineaire('#8A857C'))   # gris clair, écailles usées
    c = a.mele(a.m('MULTIPLY', a.pas(h1, .24, .02), .42), c, lineaire('#694D3C'))    # dessous roux, là où une écaille est tombée
    c = a.mele(a.pas(h, .50, .08, 0., .85), c, lineaire('#33281F'))
    c = a.mele(a.pas(grain, .55, .3, 0., .3), c, lineaire('#4A392E'))
    li = a.m('MULTIPLY', a.pas(a.bruit(pos, 2.6, 3.), .52, .66), a.pas(a.bruit(pos, 34., 3.), .40, .62))
    c = a.mele(a.m('MULTIPLY', li, .55), c, lineaire('#93A08A'))                     # lichen
    mo = a.m('ADD', haut, a.m('MULTIPLY', a.m('SUBTRACT', a.bruit(pos, 3.2, 3.), .5), 1.5))
    mo = a.m('MULTIPLY', a.pas(mo, .70, .10), a.pas(a.m('ADD', a.bruit(pos, 22., 4.), a.m('MULTIPLY', a.pas(h, .7, .2), .22)), .46, .66))
    c = a.mele(a.m('MULTIPLY', mo, .85), c, a.mele(grain, lineaire('#2C3614'), lineaire('#5D682B')))
    p = a.n('ShaderNodeBsdfPrincipled', {'Base Color': c, 'Roughness': .9, 'Specular IOR Level': .22})
    d = a.n('ShaderNodeDisplacement', {'Height': h, 'Midlevel': .5, 'Scale': .0085})
    a.n('ShaderNodeOutputMaterial', {0: p.outputs[0], 2: d.outputs[0]})
    m.displacement_method = 'BOTH'
    return m


def m_cone():
    m = bpy.data.materials.new('Sapin_cone'); a = Arbre(m)
    c = a.mele(a.pas(a.attr('age'), .2, 1.), lineaire('#3F2A1B'), lineaire('#A0764C'))
    c = a.mele(a.m('MULTIPLY', a.n('ShaderNodeObjectInfo').outputs['Random'], .4), c, lineaire('#6B4A2E'))
    p = a.n('ShaderNodeBsdfPrincipled', {'Base Color': c, 'Roughness': .6, 'Specular IOR Level': .3})
    a.n('ShaderNodeOutputMaterial', {0: p.outputs[0]})
    return m


def m_sol():
    m = bpy.data.materials.new('Sapin_sol'); a = Arbre(m)
    pos = a.n('ShaderNodeNewGeometry').outputs['Position']
    n, f = a.bruit(pos, .7, 4.), a.bruit(pos, 55., 4., .7)
    d = a.n('ShaderNodeVectorMath', {0: pos}, operation='LENGTH').outputs[1]
    herbe = a.mele(a.pas(f, .3, .7), lineaire('#46562A'), lineaire('#74854A'))
    litiere = a.mele(a.pas(f, .3, .7), lineaire('#33271D'), lineaire('#735A43'))
    k = a.pas(a.m('ADD', d, a.m('MULTIPLY', a.m('SUBTRACT', n, .5), 4.)), 2.2, 4.2)
    b = a.n('ShaderNodeBump', {'Height': f, 'Strength': .9, 'Distance': .03}).outputs[0]
    p = a.n('ShaderNodeBsdfPrincipled', {'Base Color': a.mele(k, litiere, herbe), 'Roughness': .95, 'Normal': b, 'Specular IOR Level': .1})
    a.n('ShaderNodeOutputMaterial', {0: p.outputs[0]})
    return m


AIG, BRI, BRA, ECO, SOL = m_aiguille(), m_brindille(), m_branche(), m_ecorce(), m_sol()

# ------------------------------------------------------------------------------------------------ tronc
nz, na = 2300, 260
z = np.linspace(0, 1, nz) ** 1.12 * (R.H + .12) - .12
S = R.tronc(z, na).reshape(-1, 3)
i = np.arange(nz - 1)[:, None] * na; c = np.arange(na)[None]
Q = np.stack([i + c, i + (c + 1) % na, i + na + (c + 1) % na, i + na + c], 2).reshape(-1, 4)
objet('Sapin_tronc', maillage('Sapin_tronc', S, [Q], [ECO]))

# ------------------------------------------------------------------------------------------------ branches et rameaux
branches, poses, cones = R.charpente()
SB, QB, MO, k = [], [], [], 0
for p, r, mort in branches:
    s, q = R.tube(p, r, 7 if r[0] > .012 else 4)
    SB.append(s); QB.append(q + k); MO.append(np.full(len(s), float(mort))); k += len(s)
objet('Sapin_branches', maillage('Sapin_branches', np.concatenate(SB), [np.concatenate(QB)], [BRA], [('mort', np.concatenate(MO))]))
modules = [[] for _ in R.TAILLES]
for j, (L, r) in enumerate(R.rameaux()):
    n = len(r['S'])
    z0 = np.zeros(len(r['SB']))
    me = maillage(f'Sapin_rameau_{j}', np.concatenate([r['S'], r['SB']]), [r['T'], r['QB'] + n], [AIG, BRI],
                  [('age', np.r_[r['age'], z0]), ('bout', np.r_[r['bout'], z0])], np.r_[np.zeros(len(r['T'])), np.ones(len(r['QB']))])
    modules[[x for x, _ in R.TAILLES].index(L)].append(me)
col = bpy.data.collections.new('Sapin_rameaux'); sc.collection.children.link(col)
for c, o, B, e, t in poses:
    ob = bpy.data.objects.new('r', modules[c][g.integers(len(modules[c]))])
    M = np.eye(4); M[:3, :3] = B * e * np.array([g.choice([-1, 1]), 1, 1]); M[:3, 3] = o
    ob.matrix_world = Matrix(M.tolist())
    ob.color = (float(np.clip(.5 + .22 * t, 0, 1)), 0, 0, 1)
    col.objects.link(ob)
S, T, age = R.cone()
me = maillage('Sapin_cone', S, [T], [m_cone()], [('age', age)])
for q, az, e, (rx, ry) in cones:
    ob = bpy.data.objects.new('cone', me); ob.location, ob.rotation_euler, ob.scale = q, (rx, ry, az), (e, e, e)
    col.objects.link(ob)
dit('scène', len(poses), 'rameaux', len(cones), 'cônes')

# ------------------------------------------------------------------------------------------------ sol, jour, caméras
objet('Sapin_sol', maillage('Sapin_sol', [(x, y, 0) for y in (-90, 90) for x in (-90, 90)], [np.array([[0, 1, 3, 2]])], [SOL]))
so = bpy.data.lights.new('Soleil', 'SUN'); so.energy, so.angle, so.color = 4.6, math.radians(1.2), (1, .93, .82)
o = objet('Soleil', so); o.rotation_euler = Vector((-.62, .60, -.66)).to_track_quat('-Z', 'Y').to_euler()
w = bpy.data.worlds.new('Jour'); w.use_nodes = True; sc.world = w
t = w.node_tree; t.nodes.clear()
tc, sx, ra, bg, ou = (t.nodes.new(x) for x in ('ShaderNodeTexCoord', 'ShaderNodeSeparateXYZ', 'ShaderNodeValToRGB', 'ShaderNodeBackground', 'ShaderNodeOutputWorld'))
for x, y in ((tc.outputs['Generated'], sx.inputs[0]), (sx.outputs[2], ra.inputs[0]), (ra.outputs[0], bg.inputs[0]), (bg.outputs[0], ou.inputs[0])):
    t.links.new(x, y)
ra.color_ramp.elements[0].color, ra.color_ramp.elements[1].color = lineaire('#D5E0E6'), lineaire('#6F9CC8')
bg.inputs[1].default_value = .85
sc.view_settings.view_transform, sc.view_settings.look = 'AgX', 'AgX - Medium High Contrast'
sc.view_settings.exposure = .75

VUES = {  # position, point visé, focale, image
    'entier': ((9, -44, 3.2), (0, 0, 8.9), 54, (900, 1300)),
    'branche': ((4.6, -9.5, 5.2), (1.35, -1.5, 5.0), 75, (1200, 1000)),
    'rameau': ((2.6, -6.2, 3.9), (1.5, -2.55, 3.55), 110, (1200, 1000)),
    'tronc': ((1.6, -3.9, 1.5), (0, 0, 1.0), 50, (900, 1100)),
    'cime': ((5, -13, 13.5), (0, 0, 15.9), 80, (900, 1100)),
    'dessous': ((1.7, -2.3, 1.2), (-.4, .6, 7.), 24, (900, 1100)),
}
sc.render.engine = 'CYCLES'
pr = bpy.context.preferences.addons['cycles'].preferences
pr.compute_device_type = 'METAL'; pr.get_devices()
for d in pr.devices:
    d.use = True
sc.cycles.device = 'GPU'
sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.seed = max(ech, 1), True, 1
sc.cycles.max_bounces, sc.cycles.diffuse_bounces, sc.cycles.transmission_bounces = 6, 3, 4
sc.render.image_settings.file_format, sc.render.image_settings.quality = 'JPEG', 92
if not vues:
    bpy.ops.wm.save_as_mainfile(filepath=f'{dossier}/sapin.blend', compress=True)
    dit('enregistré', os.path.getsize(f'{dossier}/sapin.blend') // 1000000, 'Mo')
for nom, (pos, vise, foc, taille) in VUES.items():
    if not ech or (vues and nom not in vues):
        continue
    c = bpy.data.cameras.new(nom); c.lens, c.clip_end, c.sensor_fit, c.sensor_height = foc, 400, 'VERTICAL', 24
    o = objet(nom, c); o.location = pos; o.rotation_euler = (Vector(vise) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = o
    sc.render.resolution_x, sc.render.resolution_y = taille
    sc.render.filepath = f'{dossier}/{nom}.jpg'
    bpy.ops.render.render(write_still=True)
    dit('rendu', nom)
