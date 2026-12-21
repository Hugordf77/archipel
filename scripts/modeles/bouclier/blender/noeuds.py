"""Écrire une matière Blender comme une formule : chaque opération pose un nœud. Toutes les longueurs sont en mètres."""
import bpy


class V:
    """Valeur (sortie de nœud) avec les opérations usuelles."""

    def __init__(self, a, s):
        self.a, self.s = a, s

    def _op(self, o, *q):
        n = self.a.nodes.new("ShaderNodeMath")
        n.operation = o
        for i, x in enumerate(q):
            if isinstance(x, V):
                self.a.links.new(x.s, n.inputs[i])
            else:
                n.inputs[i].default_value = x
        return V(self.a, n.outputs[0])

    def __add__(self, b): return self._op("ADD", self, b)
    def __radd__(self, b): return self._op("ADD", b, self)
    def __sub__(self, b): return self._op("SUBTRACT", self, b)
    def __rsub__(self, b): return self._op("SUBTRACT", b, self)
    def __mul__(self, b): return self._op("MULTIPLY", self, b)
    def __rmul__(self, b): return self._op("MULTIPLY", b, self)
    def __truediv__(self, b): return self._op("DIVIDE", self, b)
    def __neg__(self): return self._op("MULTIPLY", self, -1.0)
    def __pow__(self, b): return self._op("POWER", self, b)
    def abs(self): return self._op("ABSOLUTE", self)
    def plancher(self): return self._op("FLOOR", self)
    def fract(self): return self._op("FRACT", self)
    def racine(self): return self._op("SQRT", self)
    def exp(self): return self._op("EXPONENT", self)
    def min(self, b): return self._op("MINIMUM", self, b)
    def max(self, b): return self._op("MAXIMUM", self, b)
    def borne(self): return self.max(0.0).min(1.0)
    def sin(self): return self._op("SINE", self)
    def cos(self): return self._op("COSINE", self)
    def atan2(self, x): return self._op("ARCTAN2", self, x)

    def pas(self, a, b):
        """Passage doux de 0 (en a) à 1 (en b) ; a > b : l'inverse."""
        if a > b:
            return 1.0 - self.pas(b, a)
        n = self.a.nodes.new("ShaderNodeMapRange")
        n.interpolation_type = "SMOOTHSTEP"
        self.a.links.new(self.s, n.inputs["Value"])
        n.inputs["From Min"].default_value, n.inputs["From Max"].default_value = a, b
        return V(self.a, n.outputs["Result"])


def hypot(a, b):
    return (a * a + b * b).racine()


class Atelier:
    """Fabrique des nœuds d'une matière : coordonnées, bruits, couleurs."""

    def __init__(self, nom):
        self.m = bpy.data.materials.new(nom)
        self.m.use_nodes = True
        self.t = self.m.node_tree
        self.t.nodes.clear()

    def noeud(self, genre):
        return self.t.nodes.new(genre)

    def relie(self, x, entree):
        if isinstance(x, V):
            self.t.links.new(x.s, entree)
        else:
            entree.default_value = x

    def position(self):
        n, s = self.noeud("ShaderNodeTexCoord"), self.noeud("ShaderNodeSeparateXYZ")
        self.t.links.new(n.outputs["Object"], s.inputs[0])
        return [V(self.t, o) for o in s.outputs]

    def uv(self, nom="local"):
        """Coordonnées de texture (u, v) d'une couche du maillage (fleurs : « local », de 0 à 1 dans la pièce)."""
        n, s = self.noeud("ShaderNodeUVMap"), self.noeud("ShaderNodeSeparateXYZ")
        n.uv_map = nom
        self.t.links.new(n.outputs["UV"], s.inputs[0])
        return V(self.t, s.outputs[0]), V(self.t, s.outputs[1])

    def attribut(self, nom):
        n = self.noeud("ShaderNodeAttribute")
        n.attribute_name = nom
        return V(self.t, n.outputs["Fac"])

    def point(self, x, y, z):
        n = self.noeud("ShaderNodeCombineXYZ")
        for e, q in zip(n.inputs, (x, y, z)):
            self.relie(q, e)
        return n.outputs[0]

    def hasard(self, w):
        n = self.noeud("ShaderNodeTexWhiteNoise")
        n.noise_dimensions = "1D"
        self.relie(w, n.inputs["W"])
        return V(self.t, n.outputs["Value"])

    def bruit(self, x, y, z, detail=2.0, rugosite=0.5):
        """Bruit lisse, de 0 à 1 (moyenne 0,5) ; x, y, z déjà mis à l'échelle."""
        n = self.noeud("ShaderNodeTexNoise")
        self.t.links.new(self.point(x, y, z), n.inputs["Vector"])
        n.inputs["Scale"].default_value = 1.0
        n.inputs["Detail"].default_value, n.inputs["Roughness"].default_value = detail, rugosite
        return V(self.t, n.outputs[0])

    def cellules(self, x, y, z, doux=0.0, bord=False):
        """Distance au plus proche des points semés au hasard (Voronoï) ; bord : distance à la limite entre deux cellules."""
        n = self.noeud("ShaderNodeTexVoronoi")
        self.t.links.new(self.point(x, y, z), n.inputs["Vector"])
        n.inputs["Scale"].default_value = 1.0
        if bord:
            n.feature = "DISTANCE_TO_EDGE"
        elif doux:
            n.feature = "SMOOTH_F1"
            n.inputs["Smoothness"].default_value = doux
        return V(self.t, n.outputs["Distance"])

    def melange(self, a, b, k):
        """Couleur a vers couleur b, à la part k ; a et b : « rrvvbb » ou une couleur déjà mélangée."""
        n = self.noeud("ShaderNodeMix")
        n.data_type = "RGBA"
        self.relie(k, n.inputs[0])
        for e, c in ((n.inputs[6], a), (n.inputs[7], b)):
            if isinstance(c, str):
                e.default_value = (*lineaire(c), 1)
            else:
                self.t.links.new(c, e)
        return n.outputs[2]

    def eclat(self, c, k):
        """Couleur c multipliée par la valeur k."""
        n = self.noeud("ShaderNodeVectorMath")
        n.operation = "SCALE"
        self.t.links.new(c, n.inputs[0])
        self.relie(k, n.inputs["Scale"])
        return n.outputs[0]

    def finir(self, couleur, rugosite, metal, hauteur, profondeur=None, alpha=None):
        """Surface ; hauteur (relief fin) en mètres ; profondeur : grand relief en mètres, sculpté dans le maillage (bouclier.py). Les sorties sont gardées sur la matière pour la cuisson (bouclier.py)."""
        p, s, b = self.noeud("ShaderNodeBsdfPrincipled"), self.noeud("ShaderNodeOutputMaterial"), self.noeud("ShaderNodeBump")
        b.inputs["Distance"].default_value = 1.0
        self.relie(hauteur, b.inputs["Height"])
        self.t.links.new(couleur, p.inputs["Base Color"])
        self.relie(rugosite, p.inputs["Roughness"])
        self.relie(metal, p.inputs["Metallic"])
        self.t.links.new(b.outputs[0], p.inputs["Normal"])
        self.t.links.new(p.outputs[0], s.inputs["Surface"])
        if alpha is not None:  # découpe (fleurs) : gardée aussi pour la cuisson
            self.relie(alpha, p.inputs["Alpha"])
        # couleur et (0, rugosité, métal) sur deux émissions débranchées : la cuisson n'a qu'à les relier
        sorties = [("cuire_couleur", couleur), ("cuire_masques", self.point(0.0, rugosite, metal))]
        if alpha is not None:
            sorties.append(("cuire_alpha", self.point(alpha, alpha, alpha)))
        if profondeur is not None:
            sorties.append(("cuire_profondeur", self.point(profondeur * 40.0 + 0.5, 0.0, 0.0)))
        for nom, src in sorties:
            e = self.noeud("ShaderNodeEmission")
            e.name = nom
            self.t.links.new(src, e.inputs["Color"])
        p.name, s.name = "surface", "sortie"
        return self.m


def lineaire(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)
