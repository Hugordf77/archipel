"""Matières de l'épée : nœuds Cycles guidés par la forme (courbure, relief, fil du bois). Aucune lumière ni contour peint."""
import bpy
import numpy as np

from cotes import AMBRE, PX, pt


class Noeuds:
    """Petite écriture en chaîne des nœuds : chaque fonction rend une sortie réutilisable."""

    def __init__(self, nom):
        mt = bpy.data.materials.get(nom) or bpy.data.materials.new(nom)
        mt.use_nodes = True
        self.mt, self.t = mt, mt.node_tree
        self.t.nodes.clear()
        self.sortie = self.n("ShaderNodeOutputMaterial")

    def n(self, genre, entrees=None, **props):
        x = self.t.nodes.new(genre)
        for k, v in props.items():
            setattr(x, k, v)
        for k, v in (entrees or {}).items():
            self.met(x.inputs[k], v)
        return x

    def met(self, prise, v):
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, prise)
        elif isinstance(v, tuple) and len(v) == 3 and prise.type == "RGBA":
            prise.default_value = (*v, 1)
        else:
            prise.default_value = v

    def attr(self, nom):
        return self.n("ShaderNodeAttribute", attribute_name=nom).outputs["Fac"]

    def m(self, op, a, b=0.0, c=0.0, borne=False):
        return self.n("ShaderNodeMath", {0: a, 1: b, 2: c}, operation=op, use_clamp=borne).outputs[0]

    def plage(self, v, a, b, c=0.0, d=1.0):
        return self.n("ShaderNodeMapRange", {"Value": v, "From Min": a, "From Max": b, "To Min": c, "To Max": d}, interpolation_type="SMOOTHSTEP").outputs[0]

    def vec(self, x, y, z):
        return self.n("ShaderNodeCombineXYZ", {0: x, 1: y, 2: z}).outputs[0]

    def objet(self):
        return self.n("ShaderNodeTexCoord").outputs["Object"]

    def echelle(self, v, e):
        return self.n("ShaderNodeVectorMath", {0: v, 1: e}, operation="MULTIPLY").outputs[0]

    def bruit(self, v, echelle=1.0, detail=4.0, rug=.55, dist=0.0):
        return self.n("ShaderNodeTexNoise", {"Vector": v, "Scale": echelle, "Detail": detail, "Roughness": rug, "Distortion": dist}).outputs["Fac"]

    def cellules(self, v, echelle, quoi="Distance"):
        return self.n("ShaderNodeTexVoronoi", {"Vector": v, "Scale": echelle}).outputs[quoi]

    def degrade(self, f, *arrets):
        x = self.n("ShaderNodeValToRGB", {"Fac": f})
        e = x.color_ramp.elements
        while len(e) < len(arrets):
            e.new(.5)
        for k, (p, c) in zip(e, arrets):
            k.position, k.color = p, (*c, 1)
        return x.outputs["Color"]

    def melange(self, f, a, b, mode="MIX"):
        x = self.n("ShaderNodeMix", data_type="RGBA", blend_type=mode)
        for k, v in (("Factor_Float", f), ("A_Color", a), ("B_Color", b)):
            self.met(next(i for i in x.inputs if i.identifier == k), v)
        return next(o for o in x.outputs if o.identifier == "Result_Color")

    def bosse(self, h, metres, suite=None):
        x = self.n("ShaderNodeBump", {"Height": h, "Distance": metres, "Strength": 1.0})
        if suite is not None:
            self.met(x.inputs["Normal"], suite)
        return x.outputs["Normal"]

    def fin(self, **k):
        b = self.n("ShaderNodeBsdfPrincipled", {a.replace("_", " "): v for a, v in k.items()})
        self.t.links.new(b.outputs[0], self.sortie.inputs["Surface"])
        return self.mt


def acier():
    N = Noeuds("MAT_acier")
    p = N.objet()
    x, y, z = (N.n("ShaderNodeSeparateXYZ", {0: p}).outputs[i] for i in range(3))
    fin, large = N.attr("fin"), N.attr("large")
    brosse = N.bruit(N.echelle(p, (2600, 400, 46)), detail=5, rug=.62)       # fibres du polissage, dans la longueur
    nappe = N.bruit(p, 26, 5, .6, .6)
    pique = N.bruit(p, 420, 4, .62)
    fil = N.plage(N.m("ABSOLUTE", y), 2.7 / PX, 1.0 / PX)                    # tranchants : là où l'acier est le plus mince
    creux = N.m("MAXIMUM", N.plage(fin, -.45, -1.7), N.m("MULTIPLY", N.plage(large, -.5, -1.8), .7))
    crete = N.plage(fin, .5, 1.7)
    terne = N.m("MULTIPLY", N.plage(nappe, .46, .72), N.plage(pique, .34, .62))
    c = N.degrade(N.m("ADD", N.m("MULTIPLY", nappe, .7), N.m("MULTIPLY", brosse, .3)), (.25, (.33, .345, .35)), (.55, (.48, .49, .487)), (.8, (.62, .63, .62)))
    c = N.melange(N.m("MULTIPLY", terne, .55), c, (.27, .275, .26))
    c = N.melange(N.m("MULTIPLY", creux, .82), c, (.055, .050, .043))
    c = N.melange(N.m("MAXIMUM", fil, N.m("MULTIPLY", crete, .7)), c, (.84, .85, .85))
    r = N.m("ADD", N.plage(nappe, .3, .7, .30, .43), N.m("MULTIPLY", N.m("SUBTRACT", brosse, .5), .22))
    r = N.m("ADD", r, N.m("ADD", N.m("MULTIPLY", terne, .16), N.m("MULTIPLY", creux, .3)))
    r = N.m("SUBTRACT", r, N.m("MULTIPLY", fil, .14), borne=True)
    nor = N.bosse(N.m("ADD", N.m("MULTIPLY", brosse, .6), N.m("MULTIPLY", pique, .5)), .000035)
    return N.fin(Base_Color=c, Metallic=N.m("SUBTRACT", 1.0, N.m("MULTIPLY", creux, .5)), Roughness=r, Normal=nor)


def metal_vert():
    N = Noeuds("MAT_vert")
    p = N.objet()
    h, fin, large = N.attr("relief"), N.attr("fin"), N.attr("large")
    nappe, grain = N.bruit(p, 60, 5, .6, .4), N.bruit(p, 700, 4, .6)
    haut = N.plage(N.m("ADD", h, N.m("MULTIPLY", N.m("SUBTRACT", nappe, .5), .5)), .10, 1.15)
    use = N.m("MULTIPLY", N.plage(N.m("ADD", fin, N.m("MULTIPLY", N.m("SUBTRACT", grain, .5), 1.2)), .15, 1.25), N.plage(h, .12, .45))
    creux = N.m("MAXIMUM", N.plage(fin, -.05, -1.0), N.plage(large, -.2, -1.2))
    c = N.degrade(nappe, (.28, (.014, .038, .018)), (.52, (.026, .070, .032)), (.75, (.050, .115, .058)))
    c = N.melange(N.m("MULTIPLY", haut, .80), c, N.degrade(N.m("ADD", N.m("MULTIPLY", nappe, .7), N.m("MULTIPLY", grain, .3)), (.30, (.048, .112, .054)), (.52, (.088, .180, .092)), (.75, (.165, .280, .155))))
    c = N.melange(N.m("MULTIPLY", creux, .85), c, (.007, .018, .009))
    c = N.melange(N.m("MULTIPLY", use, .80), c, (.44, .58, .42))
    r = N.m("ADD", N.plage(nappe, .3, .7, .36, .52), N.m("MULTIPLY", creux, .25))
    r = N.m("SUBTRACT", r, N.m("MULTIPLY", use, .12), borne=True)
    return N.fin(Base_Color=c, Metallic=N.m("ADD", .45, N.m("MULTIPLY", use, .4)), Roughness=r, Normal=N.bosse(N.m("ADD", grain, N.m("MULTIPLY", nappe, .6)), .00006))


def bois(nom="MAT_ecorce", clair=0.0, mousse=1.0):
    N = Noeuds(nom)
    p = N.objet()
    f = N.vec(N.attr("fil_u"), N.attr("fil_v"), N.attr("fil_s"))
    fin, large = N.attr("fin"), N.attr("large")
    fibre = N.bruit(N.echelle(f, (620, 620, 34)), detail=5, rug=.62, dist=.25)     # fibres larges, suivant chaque racine
    fil = N.bruit(N.echelle(f, (2100, 2100, 110)), detail=4, rug=.6)               # fibres fines
    tenue = N.plage(N.attr("couture"), .06, 1.0)
    fibre, fil = (N.m("ADD", .5, N.m("MULTIPLY", N.m("SUBTRACT", q, .5), tenue)) for q in (fibre, fil))
    nappe = N.bruit(p, 34, 4, .55)
    v = N.m("ADD", .44 + clair, N.m("MULTIPLY", fin, .17))
    v = N.m("ADD", v, N.m("MULTIPLY", large, .17))
    v = N.m("ADD", v, N.m("MULTIPLY", N.m("SUBTRACT", fibre, .5), .62))
    v = N.m("ADD", v, N.m("MULTIPLY", N.m("SUBTRACT", fil, .5), .34))
    v = N.m("ADD", v, N.m("MULTIPLY", N.m("SUBTRACT", nappe, .5), .30), borne=True)
    c = N.degrade(v, (.08, (.012, .0062, .0034)), (.30, (.070, .034, .0155)), (.50, (.170, .083, .037)), (.70, (.315, .170, .080)), (.92, (.55, .350, .190)))
    r = N.plage(v, .2, .9, .92, .62)
    if mousse:
        nz = N.n("ShaderNodeSeparateXYZ", {0: N.n("ShaderNodeNewGeometry").outputs["Normal"]}).outputs[2]
        ou = N.m("MULTIPLY", N.plage(N.bruit(p, 48, 4, .62), .50, .64), N.plage(N.m("ADD", N.m("MULTIPLY", large, -.8), nz), .20, 1.0))
        ou = N.m("MULTIPLY", ou, mousse * .85)
        touffe = N.bruit(p, 1500, 3, .7)
        c = N.melange(ou, c, N.degrade(touffe, (.3, (.022, .038, .008)), (.7, (.125, .175, .036))))
        r = N.m("ADD", r, N.m("MULTIPLY", ou, .3), borne=True)
    nor = N.bosse(fil, .00022, N.bosse(fibre, .00075))
    return N.fin(Base_Color=c, Roughness=r, Specular_IOR_Level=.32, Normal=nor)


def feuille():
    N = Noeuds("MAT_feuille")
    p = N.objet()
    veine, bord, fin = N.attr("veine"), N.attr("bord"), N.attr("fin")
    alea = N.n("ShaderNodeObjectInfo").outputs["Random"]
    nappe, grain = N.bruit(p, 130, 4, .6), N.bruit(p, 1300, 3, .6)
    v = N.m("ADD", N.m("MULTIPLY", nappe, .6), N.m("MULTIPLY", alea, .45))
    c = N.degrade(v, (.25, (.075, .175, .020)), (.55, (.145, .290, .038)), (.85, (.265, .400, .062)))
    c = N.melange(N.m("MULTIPLY", N.plage(bord, .80, 1.0), .45), c, (.42, .50, .12))
    c = N.melange(N.m("MULTIPLY", veine, .62), c, (.40, .52, .16))
    c = N.melange(N.m("MULTIPLY", N.plage(fin, -.5, -1.6), .45), c, (.035, .085, .012))
    nor = N.bosse(grain, .00005)
    b = N.n("ShaderNodeBsdfPrincipled", {"Base Color": c, "Roughness": .58, "Specular IOR Level": .35, "Normal": nor})
    tr = N.n("ShaderNodeBsdfTranslucent", {"Color": N.melange(.5, c, (.45, .62, .06)), "Normal": nor})
    N.t.links.new(N.n("ShaderNodeMixShader", {0: .24, 1: b.outputs[0], 2: tr.outputs[0]}).outputs[0], N.sortie.inputs["Surface"])
    return N.mt


def cuir():
    N = Noeuds("MAT_cuir")
    p = N.objet()
    fin, large = N.attr("fin"), N.attr("large")
    nappe, tache = N.bruit(p, 40, 5, .6, .5), N.bruit(p, 190, 4, .65)
    pore = N.cellules(p, 1150)
    crete = N.m("ADD", N.m("MULTIPLY", fin, .6), N.m("MULTIPLY", large, .6))
    use = N.plage(N.m("ADD", crete, N.m("MULTIPLY", N.m("SUBTRACT", tache, .5), 2.2)), .45, 1.7)
    creux = N.plage(crete, -.35, -1.5)
    c = N.degrade(N.m("ADD", N.m("MULTIPLY", nappe, .65), N.m("MULTIPLY", tache, .35)), (.30, (.066, .0165, .0095)), (.52, (.125, .032, .0175)), (.75, (.205, .063, .034)))
    c = N.melange(N.m("MULTIPLY", use, .72), c, (.46, .235, .150))
    c = N.melange(N.m("MULTIPLY", creux, .85), c, (.016, .0052, .0035))
    r = N.m("ADD", N.plage(nappe, .3, .7, .42, .58), N.m("MULTIPLY", creux, .25), borne=True)
    nor = N.bosse(tache, .00010, N.bosse(pore, .00009))
    return N.fin(Base_Color=c, Roughness=r, Specular_IOR_Level=.42, Normal=nor)


def ambre():
    """Résine : surface polie, miel profond par absorption, voiles et cœur lumineux dans la masse."""
    N = Noeuds("MAT_ambre")
    b = N.n("ShaderNodeBsdfPrincipled", {"Base Color": (1.0, .86, .58), "Roughness": .035, "IOR": 1.54, "Transmission Weight": 1.0, "Coat Weight": .3, "Coat Roughness": .02})
    N.t.links.new(b.outputs[0], N.sortie.inputs["Surface"])
    c = pt(AMBRE[0], AMBRE[1])
    q = N.n("ShaderNodeVectorMath", {0: N.objet(), 1: tuple(c)}, operation="SUBTRACT").outputs[0]
    d = N.m("MULTIPLY", N.n("ShaderNodeVectorMath", {0: q}, operation="LENGTH").outputs["Value"], PX / AMBRE[2])
    voile = N.plage(N.bruit(q, 62, 4, .62, 1.6), .50, .74)
    fil = N.plage(N.bruit(q, 130, 5, .6, 2.2), .56, .74)
    coeur = N.m("MULTIPLY", N.m("MULTIPLY", N.plage(d, 1.0, .15), N.plage(N.n("ShaderNodeSeparateXYZ", {0: q}).outputs[2], .022, -.016, .35, 1.25)), N.m("ADD", .30, N.m("ADD", N.m("MULTIPLY", voile, 1.7), N.m("MULTIPLY", fil, 1.1))))
    em = N.n("ShaderNodeEmission", {"Color": N.degrade(coeur, (.12, (1.0, .30, .010)), (.75, (1.0, .62, .09))), "Strength": N.m("MULTIPLY", coeur, 17.0)})
    ab = N.n("ShaderNodeVolumeAbsorption", {"Color": (.985, .66, .05), "Density": N.m("ADD", 40.0, N.m("MULTIPLY", voile, 30.0))})
    N.t.links.new(N.n("ShaderNodeAddShader", {0: em.outputs[0], 1: ab.outputs[0]}).outputs[0], N.sortie.inputs["Volume"])
    return N.mt


def inclusions(col):
    """Dans l'ambre : bulles d'air étirées, paillettes et débris de feuilles. Un seul objet, deux matières."""
    nom = "epee_inclusions"
    if nom in bpy.data.objects:
        bpy.data.objects.remove(bpy.data.objects[nom])
    al = np.random.default_rng(8)
    c, R = pt(AMBRE[0], AMBRE[1]), AMBRE[2] / PX
    pts, faces, mats = [], [], []

    def lieu(k):
        v = al.normal(size=3)
        return c + v / np.linalg.norm(v) * R * k * al.random() ** .4

    for _ in range(26):  # bulles
        o, r, l, n = lieu(.82), al.gamma(2.2, .00022) + .00018, np.linspace(0, np.pi, 9), 14
        a = np.linspace(0, 2 * np.pi, n, endpoint=False)
        for s in l:
            pts += [(o[0] + r * np.sin(s) * np.cos(t), o[1] + r * np.sin(s) * np.sin(t), o[2] + r * 1.18 * np.cos(s)) for t in a]
        b = len(pts) - 9 * n
        for i in range(8):
            faces += [(b + i * n + j, b + (i + 1) * n + j, b + (i + 1) * n + (j + 1) % n, b + i * n + (j + 1) % n) for j in range(n)]
            mats += [0] * n
    for k in range(34):  # paillettes dorées et débris sombres
        o, g = lieu(.80), al.gamma(2.2, .00030) + .00025
        u = al.normal(size=3)
        u /= np.linalg.norm(u)
        w = np.cross(u, al.normal(size=3))
        w /= np.linalg.norm(w)
        m, b = al.integers(6, 10), len(pts)
        v = np.cross(u, w)
        for t in np.linspace(0, 2 * np.pi, m, endpoint=False):
            s = g * al.uniform(.45, 1.1)
            pts.append(tuple(o + u * np.cos(t) * s * 1.5 + w * np.sin(t) * s * .8 + v * al.uniform(-.14, .14) * g))
        pts.append(tuple(o + v * g * .12))
        faces += [(b + i, b + (i + 1) % m, b + m) for i in range(m)]
        mats += [1 if k % 3 else 2] * m
    me = bpy.data.meshes.new(nom)
    me.from_pydata([tuple(map(float, q)) for q in pts], [], faces)
    o = bpy.data.objects.new(nom, me)
    N = Noeuds("MAT_bulle")
    N.fin(Base_Color=(1.0, 1.0, 1.0), Roughness=.0, IOR=1 / 1.54, Transmission_Weight=1.0)
    G = Noeuds("MAT_paillette")
    G.fin(Base_Color=(.80, .42, .08), Metallic=.4, Roughness=.5)
    D = Noeuds("MAT_debris")
    D.fin(Base_Color=(.10, .035, .010), Roughness=.7)
    for x in (N, G, D):
        me.materials.append(x.mt)
    me.polygons.foreach_set("material_index", mats)
    me.polygons.foreach_set("use_smooth", [m == 0 for m in mats])
    col.objects.link(o)
    return o


def pose_tout():
    """Remplace les gris par les vraies matières."""
    M = {"epee_lame": acier(), "epee_panneau": metal_vert(), "epee_bois": bois(), "epee_griffes": bois("MAT_griffes", clair=.10, mousse=0), "epee_feuille": feuille(),
         "epee_poignee": cuir(), "epee_ambre": ambre()}
    for o in bpy.data.objects:
        for k, mt in M.items():
            if o.type == "MESH" and o.name.startswith(k):
                o.data.materials.clear()
                o.data.materials.append(mt)
    inclusions(bpy.data.collections["EPEE_HD"])
