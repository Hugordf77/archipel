"""Chêne : matières (écorce et mousse, rameaux, feuilles). Les couleurs du brief servent de bornes aux rampes."""
import bpy
from atelier import lineaire

ECORCE = dict(creux='#3A2E26', corps='#6B5646', crete='#8F7A66', mousse='#6E7434')
FEUILLE = dict(coeur='#2F4420', corps='#4E6B2F', jeune='#7E9A52', bord='#AEB46C', dessous='#8C9A68')


class Arbre:
    """Petite aide pour écrire un arbre de nœuds."""

    def __init__(s, mat):
        mat.use_nodes = True
        s.t = mat.node_tree
        s.t.nodes.clear()
        s.k = 0

    def n(s, genre, entrees=None, **props):
        x = s.t.nodes.new(genre)
        x.location = (230 * (s.k % 9) - 1800, 300 - 260 * (s.k // 9)); s.k += 1
        for k, v in props.items():
            setattr(x, k, v)
        for k, v in (entrees or {}).items():
            e = x.inputs[k]
            if isinstance(v, bpy.types.NodeSocket):
                s.t.links.new(v, e)
            else:
                e.default_value = v
        return x

    def attr(s, nom, genre='GEOMETRY', sortie='Fac'):
        return s.n('ShaderNodeAttribute', attribute_name=nom, attribute_type=genre).outputs[sortie]

    def m(s, op, a, b=0., c=None, borne=False):
        e = {0: a, 1: b}
        if c is not None:
            e[2] = c
        return s.n('ShaderNodeMath', e, operation=op, use_clamp=borne).outputs[0]

    def pas(s, x, a, b, va=0., vb=1.):
        return s.n('ShaderNodeMapRange', {0: x, 1: a, 2: b, 3: va, 4: vb}, interpolation_type='SMOOTHSTEP').outputs[0]

    def mele(s, f, a, b, mode='MIX'):
        x = s.n('ShaderNodeMix', data_type='RGBA', blend_type=mode)
        for nom, v in (('Factor', f), ('A', a), ('B', b)):
            e = next(i for i in x.inputs if i.name == nom and i.enabled)
            if isinstance(v, bpy.types.NodeSocket):
                s.t.links.new(v, e)
            else:
                e.default_value = v
        return next(o for o in x.outputs if o.enabled)

    def bruit(s, vecteur, echelle, detail=3., rug=.55):
        return s.n('ShaderNodeTexNoise', {'Vector': vecteur, 'Scale': echelle, 'Detail': detail, 'Roughness': rug}).outputs[0]


def fibres(a, echelle, etire, detail=3.):
    """Bruit étiré dans le fil du bois : trois bruits étirés selon X, Y et Z, mélangés par la direction du fil."""
    pos = a.n('ShaderNodeNewGeometry').outputs['Position']
    fil = a.n('ShaderNodeSeparateXYZ', {0: a.attr('fil', sortie='Vector')})
    total = poids = None
    for k in range(3):
        e = [1., 1., 1.]; e[k] = etire
        v = a.n('ShaderNodeVectorMath', {0: pos, 1: e}, operation='MULTIPLY').outputs[0]
        w = a.m('ADD', a.m('POWER', a.m('ABSOLUTE', fil.outputs[k]), 5.), .004)
        x = a.m('MULTIPLY', a.bruit(v, echelle, detail), w)
        total, poids = (x, w) if total is None else (a.m('ADD', total, x), a.m('ADD', poids, w))
    return a.m('DIVIDE', total, poids)


def ecorce(mat):
    a = Arbre(mat)
    pos = a.n('ShaderNodeNewGeometry').outputs['Position']
    creux, crete, mousse, rayon = (a.attr(n) for n in ('creux', 'crete', 'mousse', 'rayon'))
    fin, gros = fibres(a, 60., .16, 4.), fibres(a, 17., .14, 3.)
    tache = a.bruit(pos, 1.7, 2.)
    # corps -> crête selon la hauteur de la plaque et les fibres ; puis crevasse
    haut = a.pas(a.m('ADD', a.m('ADD', a.m('MULTIPLY', crete, .50), a.m('MULTIPLY', gros, .85)), a.m('MULTIPLY', fin, .45)), .60, 1.18)
    c = a.mele(haut, lineaire(ECORCE['corps']), lineaire(ECORCE['crete']))
    c = a.mele(a.pas(tache, .34, .64, 0., .72), c, lineaire('#80775F'))           # grisé, lichen et lumière
    c = a.mele(a.pas(tache, .50, .30, 0., .35), c, lineaire('#584637'))           # plages plus rousses
    c = a.mele(a.pas(fin, .54, .34, 0., .80), c, lineaire('#43362B'))             # fentes fines entre les fibres
    c = a.mele(a.pas(creux, .12, .72, 0., .95), c, lineaire(ECORCE['creux']))
    c = a.mele(a.pas(creux, .62, 1., 0., .75), c, lineaire('#1E1713'))            # fond des crevasses
    # petites branches : pas de relief, un peu plus sombres
    c = a.mele(a.pas(rayon, .10, .03, 0., .35), c, lineaire('#4C3D32'))
    grain = a.bruit(pos, 95., 4., .65)
    vert = a.mele(a.pas(grain, .35, .68), lineaire('#43421D'), lineaire('#78762F'))
    vert = a.mele(a.pas(a.bruit(pos, 9., 2.), .40, .65, 0., .55), vert, lineaire('#5E5B30'))
    bord = a.pas(a.m('ADD', mousse, a.m('MULTIPLY', a.m('SUBTRACT', grain, .5), 1.1)), .18, .95, 0., .88)
    c = a.mele(bord, c, vert)
    relief = a.m('ADD', a.m('ADD', a.m('MULTIPLY', gros, .9), a.m('MULTIPLY', fin, .55)), a.m('MULTIPLY', a.bruit(pos, 140., 3.), .16))
    relief = a.m('ADD', a.m('MULTIPLY', relief, a.m('SUBTRACT', 1., a.m('MULTIPLY', bord, .8))), a.m('MULTIPLY', a.m('MULTIPLY', grain, bord), 1.3))
    bosse = a.n('ShaderNodeBump', {'Height': relief, 'Strength': 1., 'Distance': .014}).outputs[0]
    p = a.n('ShaderNodeBsdfPrincipled', {'Base Color': c, 'Roughness': a.pas(fin, .3, .7, .95, .85), 'Normal': bosse, 'Specular IOR Level': .28})
    a.n('ShaderNodeOutputMaterial', {0: p.outputs[0]})


def rameau(mat):
    a = Arbre(mat)
    pos = a.n('ShaderNodeNewGeometry').outputs['Position']
    g = a.bruit(pos, 45., 3.)
    c = a.mele(a.pas(g, .35, .65), lineaire('#4C3D32'), lineaire('#75624F'))
    b = a.n('ShaderNodeBump', {'Height': g, 'Strength': .4, 'Distance': .004}).outputs[0]
    p = a.n('ShaderNodeBsdfPrincipled', {'Base Color': c, 'Roughness': .88, 'Normal': b, 'Specular IOR Level': .3})
    a.n('ShaderNodeOutputMaterial', {0: p.outputs[0]})


def feuille(mat):
    a = Arbre(mat)
    teinte, ner = a.attr('teinte', 'INSTANCER'), a.attr('nervure')
    uv = a.n('ShaderNodeSeparateXYZ', {0: a.n('ShaderNodeTexCoord').outputs['UV']})
    u, t = a.m('ABSOLUTE', a.m('SUBTRACT', uv.outputs[0], .5)), uv.outputs[1]
    alea = a.n('ShaderNodeObjectInfo').outputs['Random']
    # nervure centrale qui s'affine, nervures latérales vers chaque lobe
    centre = a.m('SUBTRACT', 1., a.pas(a.m('DIVIDE', u, a.m('SUBTRACT', 1.15, t)), .010, .030))
    fr = a.m('ABSOLUTE', a.m('SUBTRACT', a.m('FRACT', ner), .5))
    cotes = a.m('MULTIPLY', a.m('SUBTRACT', 1., a.pas(fr, .012, .052)), a.pas(u, .50, .30))
    nerv = a.m('MAXIMUM', centre, a.m('MULTIPLY', cotes, .75))
    marbre = a.bruit(a.n('ShaderNodeTexCoord').outputs['Object'], 7., 3.)
    x = a.m('ADD', teinte, a.m('MULTIPLY', a.m('SUBTRACT', marbre, .5), .22))
    rampe = a.n('ShaderNodeValToRGB', {0: x})
    r = rampe.color_ramp
    r.elements[0].color, r.elements[1].color = lineaire(FEUILLE['coeur']), lineaire(FEUILLE['bord'])
    for pos, nom in ((.26, 'corps'), (.66, 'jeune')):
        e = r.elements.new(pos); e.color = lineaire(FEUILLE[nom])
    c = a.n('ShaderNodeHueSaturation', {'Hue': a.pas(alea, 0., 1., .470, .500), 'Saturation': a.pas(alea, 1., 0., .88, 1.05), 'Value': 1.14, 'Color': rampe.outputs[0]}).outputs[0]
    c = a.mele(a.m('MULTIPLY', nerv, .62), c, lineaire('#B9C183'))
    dos = a.n('ShaderNodeNewGeometry').outputs['Backfacing']
    c2 = a.mele(a.m('MULTIPLY', dos, .58), c, lineaire(FEUILLE['dessous']))
    haut = a.m('ADD', a.m('MULTIPLY', nerv, -.8), a.m('MULTIPLY', marbre, .5))
    b = a.n('ShaderNodeBump', {'Height': haut, 'Strength': .45, 'Distance': .004}).outputs[0]
    p = a.n('ShaderNodeBsdfPrincipled', {'Base Color': c2, 'Roughness': a.m('ADD', .48, a.m('MULTIPLY', dos, .22)), 'Normal': b, 'Specular IOR Level': .42})
    passe = a.mele(.55, c, lineaire('#A9B84C'))  # la lumière qui traverse est plus jaune
    tr = a.n('ShaderNodeBsdfTranslucent', {0: passe, 'Normal': b})
    f = a.n('ShaderNodeMixShader', {0: .38, 1: p.outputs[0], 2: tr.outputs[0]})
    a.n('ShaderNodeOutputMaterial', {0: f.outputs[0]})


def applique():
    """Remplace les matières provisoires des étapes précédentes, sur les seuls objets du chêne."""
    for nom, genre in (('Chene_bois', ecorce), ('Chene_rameaux', rameau)):
        me = bpy.data.objects[nom].data
        mat = bpy.data.materials.get(nom) or bpy.data.materials.new(nom)
        genre(mat)
        me.materials.clear(); me.materials.append(mat)
    feuille(bpy.data.materials['Chene_feuille'])
