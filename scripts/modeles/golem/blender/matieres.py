"""Matériaux du golem, en nœuds. Les masques viennent des attributs de sommets écrits par forge.py et assemble.py :
  masques = (courbure fine, courbure large, fond de rune, proximité de rune) ; courbure > 0 : arête, < 0 : creux
  lieu    = (proximité d'un joint, mousse, film vert, terre)
"""
import bpy


def hexa(h, a=1):
    v = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return (*[x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v], a)


class Noeuds:
    """Petite écriture pour enchaîner des nœuds."""

    def __init__(self, nom):
        self.m = bpy.data.materials.new(nom)
        self.m.use_nodes = True
        self.t = self.m.node_tree
        self.b = self.t.nodes["Principled BSDF"]

    def n(self, typ, **kw):
        x = self.t.nodes.new(typ)
        for k, v in kw.items():
            setattr(x, k, v)
        return x

    def lie(self, v, e):
        if isinstance(v, (int, float)):
            e.default_value = v
        elif isinstance(v, tuple):
            e.default_value = v
        else:
            self.t.links.new(v, e)

    def math(self, op, a, b=0.0, c=0.0, borne=False):
        x = self.n("ShaderNodeMath", operation=op, use_clamp=borne)
        for v, e in zip((a, b, c), x.inputs):
            self.lie(v, e)
        return x.outputs[0]

    def plage(self, v, a, b, c=0.0, d=1.0):
        x = self.n("ShaderNodeMapRange", interpolation_type="SMOOTHSTEP")
        for val, e in zip((v, a, b, c, d), x.inputs):
            self.lie(val, e)
        return x.outputs[0]

    def mele(self, f, a, b, mode="MIX"):
        x = self.n("ShaderNodeMix", data_type="RGBA", blend_type=mode)
        self.lie(f, x.inputs["Factor"])
        self.lie(a, x.inputs["A"] if False else x.inputs[6])
        self.lie(b, x.inputs[7])
        return x.outputs[2]

    def bruit(self, co, ech, detail=3.0, rug=.55):
        x = self.n("ShaderNodeTexNoise")
        self.lie(co, x.inputs["Vector"])
        x.inputs["Scale"].default_value, x.inputs["Detail"].default_value, x.inputs["Roughness"].default_value = ech, detail, rug
        return x.outputs[0]

    def attribut(self, nom, typ="GEOMETRY"):
        return self.n("ShaderNodeAttribute", attribute_name=nom, attribute_type=typ)


def roche():
    g = Noeuds("MAT_roche")
    info = g.n("ShaderNodeObjectInfo")
    co = g.n("ShaderNodeTexCoord").outputs["Object"]
    dec = g.n("ShaderNodeVectorMath", operation="MULTIPLY_ADD")  # décalage propre au bloc : aucune répétition
    g.lie(info.outputs["Random"], dec.inputs[0])
    dec.inputs[1].default_value = (71, 37, 53)
    g.lie(co, dec.inputs[2])
    co = dec.outputs[0]
    mas = g.n("ShaderNodeSeparateColor")
    am = g.attribut("masques")
    g.lie(am.outputs["Color"], mas.inputs[0])
    fine, large, rune, halo = *mas.outputs[:3], am.outputs["Alpha"]
    lieu = g.n("ShaderNodeSeparateColor")
    al = g.attribut("lieu")
    g.lie(al.outputs["Color"], lieu.inputs[0])
    joint, mousse, vert, terre = *lieu.outputs[:3], al.outputs["Alpha"]

    fin, moyen = g.bruit(co, 42, 5, .62), g.bruit(co, 11, 4)
    # 1 et 2 : base brun taupe et grandes nappes, variées par bloc
    nappe = g.plage(g.bruit(co, 2.1, 4, .6), .34, .66)
    c = g.mele(nappe, hexa("#57493E"), hexa("#8A7462"))
    c = g.mele(.42, c, hexa("#6B5A4C"))
    c = g.mele(g.math("MULTIPLY", g.plage(fin, .35, .7), .34), c, hexa("#4A3D34"))
    hsv = g.n("ShaderNodeHueSaturation")
    al1 = g.math("FRACT", g.math("MULTIPLY", info.outputs["Random"], 17.3))
    g.lie(g.math("MULTIPLY_ADD", al1, .03, .485), hsv.inputs["Hue"])
    g.lie(g.math("MULTIPLY_ADD", info.outputs["Random"], .24, .80), hsv.inputs["Value"])
    hsv.inputs["Saturation"].default_value = 1.0  # AgX délave : compensé ici
    g.lie(c, hsv.inputs["Color"])
    c = hsv.outputs[0]
    # 3 : mouchetures d'oxyde
    rouille = g.math("MULTIPLY", g.plage(g.bruit(co, 5.5, 3), .52, .66), g.plage(g.bruit(co, 34, 4, .7), .50, .60))
    c = g.mele(g.math("MULTIPLY", rouille, .45), c, hexa("#8A5230"))
    # 4 : arêtes usées, cassées par un bruit
    use = g.math("MULTIPLY", g.plage(fine, .035, .16), g.plage(moyen, .30, .58))
    c = g.mele(g.math("MULTIPLY", use, .65), c, hexa("#A58D74"))
    # 5 : creux, fissures, joints
    creux = g.math("MAXIMUM", g.plage(fine, -.03, -.17), g.math("MULTIPLY", g.plage(large, -.04, -.20), .7))
    ombre = g.math("MAXIMUM", creux, g.math("MULTIPLY", g.plage(joint, .35, 1.0), .85))
    c = g.mele(g.math("MULTIPLY", ombre, .88), c, hexa("#2A211B"))
    # 6 : poussière chaude sur le dessus
    haut = g.n("ShaderNodeSeparateXYZ")
    g.lie(g.n("ShaderNodeNewGeometry").outputs["Normal"], haut.inputs[0])
    pous = g.math("MULTIPLY", g.plage(haut.outputs[2], .35, .95), g.plage(moyen, .35, .65))
    c = g.mele(g.math("MULTIPLY", pous, .30), c, hexa("#B09A7C"))
    # 7 : film vert autour des mousses ; 8 : terre humide au pied
    c = g.mele(g.math("MULTIPLY", g.math("MULTIPLY", g.math("POWER", vert, 1.6), g.plage(moyen, .32, .66)), .55), c, hexa("#5C6130"))
    c = g.mele(g.math("MULTIPLY", terre, g.plage(moyen, .2, .55)), c, hexa("#33271D"))
    # halo orangé sur la pierre, puis le feu au fond du sillon
    h2 = g.math("POWER", halo, 2.6)
    c = g.mele(g.math("MULTIPLY", h2, .30), c, hexa("#A8602A"))
    g.lie(c, g.b.inputs["Base Color"])
    vie = g.plage(g.bruit(co, 16, 3), .25, .7, .62, 1.0)
    feu = g.mele(g.plage(rune, .25, .95), (1, .15, 0, 1), (1, .46, 0, 1))
    g.lie(feu, g.b.inputs["Emission Color"])
    g.lie(g.math("ADD", g.math("MULTIPLY", g.math("MULTIPLY", g.plage(rune, .02, .6), vie), 2.8),
                 g.math("MULTIPLY", g.math("MULTIPLY", h2, g.math("SUBTRACT", 1, rune)), .26)), g.b.inputs["Emission Strength"])
    # réponse à la lumière
    rug = g.math("MULTIPLY_ADD", fin, .22, .70)
    rug = g.math("SUBTRACT", rug, g.math("MULTIPLY", use, .18))
    rug = g.math("ADD", rug, g.math("MULTIPLY", ombre, .12))
    rug = g.math("SUBTRACT", rug, g.math("MULTIPLY", terre, .15), borne=True)
    g.lie(rug, g.b.inputs["Roughness"])
    g.b.inputs["IOR"].default_value = 1.5
    # relief fin : grain, piqûres rares, stries d'une direction propre au bloc
    tour = g.n("ShaderNodeVectorRotate", rotation_type="EULER_XYZ")
    g.lie(co, tour.inputs["Vector"])
    cx = g.n("ShaderNodeCombineXYZ")
    for k, f in enumerate((6.3, 41.0, 97.0)):
        g.lie(g.math("MULTIPLY", info.outputs["Random"], f), cx.inputs[k])
    g.lie(cx.outputs[0], tour.inputs["Rotation"])
    etire = g.n("ShaderNodeVectorMath", operation="MULTIPLY")
    g.lie(tour.outputs[0], etire.inputs[0])
    etire.inputs[1].default_value = (1, 1, .12)
    h = g.math("MULTIPLY_ADD", g.plage(g.bruit(co, 60, 3), .30, .40), .7, g.math("MULTIPLY", g.bruit(co, 150, 8, .78), 1.0))
    h = g.math("MULTIPLY_ADD", g.bruit(etire.outputs[0], 55, 3), .55, h)
    bp = g.n("ShaderNodeBump")
    bp.inputs["Strength"].default_value, bp.inputs["Distance"].default_value = .7, .003
    g.lie(h, bp.inputs["Height"])
    g.lie(bp.outputs[0], g.b.inputs["Normal"])
    return g.m


def simple(nom, coul, rug=.9):
    g = Noeuds(nom)
    g.b.inputs["Base Color"].default_value = hexa(coul)
    g.b.inputs["Roughness"].default_value = rug
    return g.m


def oeil():
    """Amande de feu : cœur jaune clair, bords orange."""
    g = Noeuds("MAT_oeil")
    d = g.attribut("coeur").outputs["Fac"]
    g.lie(g.mele(g.plage(d, .1, .95), (1, .18, 0, 1), (1, .56, 0, 1)), g.b.inputs["Emission Color"])
    g.lie(g.plage(d, 0, .9, .9, 2.4), g.b.inputs["Emission Strength"])
    g.b.inputs["Base Color"].default_value = (0, 0, 0, 1)
    return g.m
