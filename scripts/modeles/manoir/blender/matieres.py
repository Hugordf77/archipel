"""Matières procédurales du manoir BAT-024 (06/12/2026) : six matières en nœuds Blender, sans photo (roche, pierre
de taille, enduit à la chaux, chêne, ardoise, fer forgé). Chaque matière donne une hauteur (mm), une couleur et une
rugosité, sans raccord : u et v sont enroulés sur un tore à quatre dimensions, où le bruit n'a pas de bord.
    cuit()   rend chaque matière à plat, en tire normale et occlusion, écrit S/cuit/<nom>-*.npy
    puis, hors de Blender : ../empile.py écrit public/textures/matieres/manoir-{couleur,relief,creux}.jpg
"""
import math
import os

import bpy
import numpy as np

PX = 1024
# mètres par répétition
TUILE = {"roche": 1.2, "taille": 1.0, "enduit": 2.4, "chene": 1.4, "ardoise": 0.8, "fer": 0.5}
ORDRE = list(TUILE)


def lin(h):
    """#rrggbb -> valeurs telles quelles (le jeu calcule sans gestion des couleurs)"""
    return tuple(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)) + (1.0,)


class Noeuds:
    """petit langage : chaque méthode pose un nœud et rend sa sortie"""

    def __init__(s, nt):
        s.nt = nt
        co = nt.nodes.new("ShaderNodeTexCoord")
        x = nt.nodes.new("ShaderNodeSeparateXYZ")
        nt.links.new(co.outputs["Object"], x.inputs[0])
        s.u, s.v = x.outputs[0], x.outputs[1]
        s.graine = 0.0

    def _lie(s, prise, val):
        if hasattr(val, "links") or hasattr(val, "is_linked"):
            s.nt.links.new(val, prise)
        else:
            prise.default_value = val

    def m(s, op, a, b=0.0, c=0.0, borne=False):
        n = s.nt.nodes.new("ShaderNodeMath")
        n.operation = op
        n.use_clamp = borne
        s._lie(n.inputs[0], a)
        s._lie(n.inputs[1], b)
        if op in ("MULTIPLY_ADD", "SMOOTH_MIN", "SMOOTH_MAX", "WRAP"):
            s._lie(n.inputs[2], c)
        return n.outputs[0]

    def plus(s, *a):
        r = a[0]
        for b in a[1:]:
            r = s.m("ADD", r, b)
        return r

    def fois(s, *a):
        r = a[0]
        for b in a[1:]:
            r = s.m("MULTIPLY", r, b)
        return r

    def pas(s, x, a, b):
        """0 sous a, 1 au-dessus de b, adouci (a > b : sens inverse)"""
        inv = a > b
        n = s.nt.nodes.new("ShaderNodeMapRange")
        n.interpolation_type = "SMOOTHSTEP"
        s._lie(n.inputs[0], x)
        n.inputs[1].default_value, n.inputs[2].default_value = (b, a) if inv else (a, b)
        n.inputs[3].default_value, n.inputs[4].default_value = (1, 0) if inv else (0, 1)
        return n.outputs[0]

    def tore(s, su, sv, u=None, v=None):
        """(vecteur, w) : su et sv cellules de bruit par tuile"""
        s.graine += 7.31
        g = s.graine
        out = []
        for c, k in ((u if u is not None else s.u, su), (v if v is not None else s.v, sv)):
            a = s.m("MULTIPLY", c, 2 * math.pi)
            for f in ("COSINE", "SINE"):
                out.append(s.m("MULTIPLY_ADD", s.m(f, a), k / (2 * math.pi), g + len(out) * 3.7))
        x = s.nt.nodes.new("ShaderNodeCombineXYZ")
        for i in range(3):
            s.nt.links.new(out[i], x.inputs[i])
        return x.outputs[0], out[3]

    def bruit(s, su, sv=None, detail=4.0, rude=0.55, u=None, v=None, tors=0.0):
        """bruit fractal de 0 à 1 (moyenne 0,5)"""
        p, w = s.tore(su, sv or su, u, v)
        n = s.nt.nodes.new("ShaderNodeTexNoise")
        n.noise_dimensions = "4D"
        s.nt.links.new(p, n.inputs["Vector"])
        s.nt.links.new(w, n.inputs["W"])
        n.inputs["Scale"].default_value = 1
        n.inputs["Detail"].default_value = detail
        n.inputs["Roughness"].default_value = rude
        n.inputs["Distortion"].default_value = tors
        return n.outputs[0]

    def cellules(s, su, sv=None, mode="F1", u=None, v=None, sortie="Distance", lisse=0.3):
        p, w = s.tore(su, sv or su, u, v)
        n = s.nt.nodes.new("ShaderNodeTexVoronoi")
        n.voronoi_dimensions = "4D"
        n.feature = mode
        s.nt.links.new(p, n.inputs["Vector"])
        s.nt.links.new(w, n.inputs["W"])
        n.inputs["Scale"].default_value = 1
        if mode == "SMOOTH_F1":
            n.inputs["Smoothness"].default_value = lisse
        return n.outputs[sortie]

    def facettes(s, su, sv=None, u=None, v=None, lisse=0.16):
        """cassures planes : chaque cellule est un plan penché au hasard (environ −0,5 à 0,5), arêtes adoucies"""
        p, w = s.tore(su, sv or su, u, v)
        n = s.nt.nodes.new("ShaderNodeTexVoronoi")
        n.voronoi_dimensions = "4D"
        n.feature = "SMOOTH_F1"
        n.inputs["Smoothness"].default_value = lisse
        s.nt.links.new(p, n.inputs["Vector"])
        s.nt.links.new(w, n.inputs["W"])
        n.inputs["Scale"].default_value = 1
        vm = []
        for op in ("SUBTRACT", "SUBTRACT", "DOT_PRODUCT"):
            k = s.nt.nodes.new("ShaderNodeVectorMath")
            k.operation = op
            vm.append(k)
        s.nt.links.new(p, vm[0].inputs[0])
        s.nt.links.new(n.outputs["Position"], vm[0].inputs[1])
        s.nt.links.new(n.outputs["Color"], vm[1].inputs[0])
        vm[1].inputs[1].default_value = (0.5, 0.5, 0.5)
        s.nt.links.new(vm[0].outputs[0], vm[2].inputs[0])
        s.nt.links.new(vm[1].outputs[0], vm[2].inputs[1])
        x = s.nt.nodes.new("ShaderNodeSeparateXYZ")
        s.nt.links.new(n.outputs["Color"], x.inputs[0])
        # la pente, et un palier propre à la cellule
        return s.plus(s.fois(vm[2].outputs["Value"], 1.3), s.fois(s.m("SUBTRACT", x.outputs[0], 0.5), 0.35))

    def gauchi(s, k, su, detail=3.0):
        """(u, v) déplacés d'au plus k tuile par un bruit : les motifs ne sont plus droits"""
        du = s.m("MULTIPLY_ADD", s.m("SUBTRACT", s.bruit(su, detail=detail), 0.5), 2 * k, s.u)
        dv = s.m("MULTIPLY_ADD", s.m("SUBTRACT", s.bruit(su, detail=detail), 0.5), 2 * k, s.v)
        return du, dv

    def mele(s, f, a, b, mode="MIX"):
        n = s.nt.nodes.new("ShaderNodeMix")
        n.data_type = "RGBA"
        n.blend_type = mode
        s._lie(n.inputs[0], f)
        s._lie(n.inputs[6], lin(a) if isinstance(a, str) else a)
        s._lie(n.inputs[7], lin(b) if isinstance(b, str) else b)
        return n.outputs[2]

    def fissures(s, su, large, k=0.05, sv=None):
        """traits fins le long des bords de cellules déformées, interrompus : 1 au fond de la fissure"""
        u, v = s.gauchi(k, su * 1.7, 5.0)
        d = s.cellules(su, sv, "DISTANCE_TO_EDGE", u, v)
        return s.fois(s.pas(d, large, 0.0), s.pas(s.bruit(su * 0.9, detail=2.0), 0.48, 0.6))


# --- les matières : rendent (hauteur en mm, couleur, rugosité) -------------------------------------------------
def roche(n):
    """calcaire gréseux cassé : éclats plans emboîtés, lits de sédiment, alvéoles, rares fissures, grain, lichens"""
    u, v = n.gauchi(0.02, 9, 5.0)
    f1 = n.facettes(6, 8, u, v, 0.3)
    f2 = n.facettes(15, 20, u, v)
    f3 = n.facettes(38, 48, u, v)
    use = n.pas(n.bruit(4, detail=3.0), 0.4, 0.6)  # plages polies par la pluie : les éclats fins s'y effacent
    lit = n.bruit(2.2, 30, 6.0, 0.66, u, v)
    gros = n.bruit(5, detail=8.0, rude=0.62)
    grain = n.bruit(110, detail=5.0, rude=0.78)
    trous = n.fois(n.pas(n.cellules(46, None, "F1", u, v), 0.44, 0.16), n.pas(n.bruit(6, detail=4.0), 0.48, 0.6))
    alveoles = n.fois(n.pas(n.cellules(17, 21, "F1", u, v), 0.5, 0.14), n.pas(n.bruit(3.5, detail=4.0), 0.52, 0.63))
    fis = n.fois(n.fissures(3, 0.012, 0.03), 0.8)
    dur = n.m("MULTIPLY_ADD", use, -0.55, 1.0)
    h = n.plus(
        n.fois(n.m("SUBTRACT", gros, 0.5), 34.0), n.fois(f1, 15.0), n.fois(f2, 11.0, dur), n.fois(f3, 4.5, dur),
        n.fois(n.m("SUBTRACT", lit, 0.5), 12.0), n.fois(n.m("SUBTRACT", grain, 0.5), 4.2), n.fois(trous, -2.8),
        n.fois(alveoles, -4.5), n.fois(fis, -4.0),
    )
    c = n.mele(n.pas(n.bruit(3, detail=5.0), 0.4, 0.6), "#918879", "#b3a58b")
    c = n.mele(n.fois(n.pas(n.bruit(5, detail=7.0, rude=0.65), 0.53, 0.68), 0.55), c, "#ab8a62")  # oxydes ocre
    c = n.mele(n.fois(n.pas(lit, 0.52, 0.64), 0.45), c, "#7f7c76")  # lits gris froid
    c = n.mele(n.fois(n.pas(f2, -0.3, 0.45), 0.3), c, "#c2b8a3")  # chaque éclat a sa valeur
    c = n.mele(n.fois(n.pas(grain, 0.53, 0.68), 0.55), c, "#ddd4c0")
    c = n.mele(n.fois(n.pas(grain, 0.47, 0.34), 0.6), c, "#655d51")
    c = n.mele(n.m("MINIMUM", n.fois(n.plus(trous, n.fois(alveoles, 0.6), fis), 0.6), 0.75), c, "#544b40")
    # lichens : rosettes pâles et points orangés, bord rongé
    lb = n.bruit(30, detail=7.0, rude=0.75)
    li = n.fois(n.pas(n.plus(n.cellules(8, None, "F1"), n.fois(n.m("SUBTRACT", lb, 0.5), 1.1)), 0.42, 0.34), n.pas(n.bruit(3.2, detail=2.0), 0.5, 0.57), n.pas(grain, 0.36, 0.5))
    c = n.mele(n.fois(li, 0.6), c, "#bcbfa4")
    lo = n.fois(n.pas(n.plus(n.cellules(26, None, "F1"), n.fois(n.m("SUBTRACT", lb, 0.5), 0.9)), 0.3, 0.22), n.pas(n.bruit(4.1, detail=2.0), 0.55, 0.62))
    c = n.mele(n.fois(lo, 0.55), c, "#bb8d48")
    r = n.plus(0.84, n.fois(n.m("SUBTRACT", grain, 0.5), 0.4), n.fois(use, -0.1))
    return n.plus(h, n.fois(li, 0.5), n.fois(lo, 0.4)), c, r


def taille(n):
    """pierre de taille : coups de ciseau en biais, par plages, grain fin, épaufrures, croûte grise"""
    u, v = n.gauchi(0.012, 6)
    champ = n.bruit(4, detail=2.0)
    # sillons d'environ 9 mm, en biais (nombres entiers : la tuile garde sa période)
    sil = []
    for a, b in ((96, 58), (88, -62)):
        ph = n.m("MULTIPLY", n.plus(n.fois(u, float(a)), n.fois(v, float(b)), n.fois(n.bruit(16, detail=3.0), 2.6)), 2 * math.pi)
        sil.append(n.m("POWER", n.m("MULTIPLY_ADD", n.m("SINE", ph), 0.5, 0.5), 1.8))
    coup = n.mele(n.pas(champ, 0.47, 0.53), *[s for s in (sil[0], sil[1])])
    coup = n.fois(coup, n.pas(n.bruit(7, detail=5.0), 0.46, 0.6))
    grain = n.bruit(130, detail=4.0, rude=0.68)
    gros = n.bruit(4, detail=5.0)
    trous = n.fois(n.pas(n.cellules(60, None, "F1"), 0.3, 0.1), n.pas(n.bruit(7, detail=3.0), 0.5, 0.62))
    eclat = n.fois(n.pas(n.cellules(9, None, "SMOOTH_F1", u, v), 0.36, 0.2), n.pas(n.bruit(5), 0.56, 0.64))
    fin = n.fois(n.fissures(3, 0.01), 0.8)
    h = n.plus(n.fois(n.m("SUBTRACT", gros, 0.5), 16.0), n.fois(n.facettes(9, 11, u, v, 0.35), 4.0), n.fois(coup, -1.1), n.fois(n.m("SUBTRACT", grain, 0.5), 3.0), n.fois(trous, -1.6), n.fois(eclat, -2.8), n.fois(fin, -1.4))
    c = n.mele(n.pas(gros, 0.36, 0.64), "#c3b79e", "#d4c9b1")
    c = n.mele(n.fois(coup, 0.28), c, "#9f937c")
    c = n.mele(n.fois(n.pas(n.bruit(5, detail=6.0, rude=0.65), 0.52, 0.7), 0.5), c, "#9a968c")
    c = n.mele(n.fois(n.pas(n.bruit(6, detail=4.0), 0.56, 0.72), 0.4), c, "#c9a574")
    c = n.mele(n.fois(n.pas(grain, 0.47, 0.32), 0.4), c, "#82786a")
    c = n.mele(n.fois(n.plus(trous, fin), 0.6), c, "#675d50")
    return h, c, n.plus(0.78, n.fois(n.m("SUBTRACT", grain, 0.5), 0.3), n.fois(eclat, 0.08))


def enduit(n):
    """enduit à la chaux taloché : ondes de la taloche, grains de sable, faïençage, manques, coulures"""
    u, v = n.gauchi(0.03, 4)
    onde = n.bruit(7, 12, 3.0, 0.5, u, v)
    tal = n.bruit(34, 11, 4.0, 0.6, u, v)
    sable = n.bruit(260, detail=3.0, rude=0.7)
    cail = n.pas(n.cellules(150, None, "F1"), 0.28, 0.1)
    fai = n.fois(n.fissures(6, 0.009), 0.8)
    fai2 = n.fois(n.fissures(19, 0.014), 0.7)
    # manques : la couche de finition est tombée, le gobetis plus rude apparaît
    bord = n.plus(n.bruit(5, detail=7.0, rude=0.6), 0.0)
    manque = n.pas(bord, 0.625, 0.638)
    h = n.plus(
        n.fois(n.m("SUBTRACT", onde, 0.5), 26.0), n.fois(n.m("SUBTRACT", tal, 0.5), 7.0), n.fois(n.m("SUBTRACT", sable, 0.5), 2.4),
        n.fois(cail, 0.35), n.fois(fai, -1.8), n.fois(fai2, -0.8), n.fois(manque, n.plus(-3.2, n.fois(n.bruit(70, detail=4.0), 2.4))),
    )
    c = n.mele(n.pas(n.bruit(3, detail=5.0), 0.34, 0.66), "#e4d5b4", "#f2e7cc")
    c = n.mele(n.fois(n.pas(tal, 0.5, 0.72), 0.3), c, "#faf1dc")
    c = n.mele(n.fois(n.pas(n.bruit(16, 3.0, 5.0, 0.6), 0.54, 0.74), 0.34), c, "#c9b68f")  # coulures
    c = n.mele(n.fois(n.pas(sable, 0.46, 0.3), 0.22), c, "#b29d78")
    c = n.mele(n.fois(manque, 0.75), c, "#cdb48a")
    c = n.mele(n.fois(n.plus(fai, n.fois(fai2, 0.6)), 0.55), c, "#93805f")
    return h, c, n.plus(0.9, n.fois(n.m("SUBTRACT", sable, 0.5), 0.18))


def chene(n):
    """chêne équarri à la main, fil le long de v : cernes, fibres, gerces, nœuds, coups d'herminette, bois grisé"""
    # nœuds : le fil les contourne
    kn = n.cellules(3.2, 1.6, "F1")
    noeud = n.pas(kn, 0.3, 0.06)
    u = n.plus(n.u, n.fois(n.m("SUBTRACT", n.bruit(3, 1.2, 2.0), 0.5), 0.1), n.fois(noeud, 0.03))
    cerne = n.m("MULTIPLY_ADD", n.m("SINE", n.m("MULTIPLY", n.fois(n.bruit(5, 0.8, 2.0, 0.4, u), 24.0), 2 * math.pi)), 0.5, 0.5)
    fib = n.bruit(190, 3.5, 6.0, 0.72, u)
    fib2 = n.bruit(46, 1.8, 6.0, 0.7, u)
    brin = n.bruit(420, 14, 3.0, 0.6, u)
    pores = n.pas(n.bruit(300, 22, 2.0, 0.5, u), 0.57, 0.66)
    gu = n.plus(u, n.fois(n.m("SUBTRACT", n.bruit(40, 9, 5.0, 0.7), 0.5), 0.008))
    ger = n.fois(n.pas(n.cellules(10, 0.7, "DISTANCE_TO_EDGE", gu), 0.028, 0.0), n.pas(n.bruit(7, 1.8, 2.0), 0.52, 0.6))
    ger2 = n.fois(n.pas(n.cellules(44, 1.6, "DISTANCE_TO_EDGE", gu), 0.06, 0.0), n.pas(n.bruit(12, 2.6, 2.0), 0.48, 0.58))
    h = n.plus(
        n.fois(n.facettes(5, 9, lisse=0.6), 9.0), n.fois(cerne, 0.5), n.fois(n.m("SUBTRACT", fib, 0.5), 5.0),
        n.fois(n.m("SUBTRACT", fib2, 0.5), 7.0), n.fois(n.m("SUBTRACT", brin, 0.5), 1.4), n.fois(pores, -0.5),
        n.fois(ger, -5.5), n.fois(ger2, -1.8), n.fois(noeud, 1.6),
    )
    c = n.mele(n.pas(fib2, 0.4, 0.6), "#745036", "#987151")
    c = n.mele(n.fois(cerne, 0.26), c, "#5e412d")
    c = n.mele(n.fois(n.pas(fib, 0.5, 0.64), 0.6), c, "#bb9a75")
    c = n.mele(n.fois(n.pas(fib, 0.48, 0.36), 0.6), c, "#543a28")
    gris = n.pas(n.plus(n.bruit(4, 1.3, 5.0), n.fois(n.m("SUBTRACT", fib, 0.5), 0.5)), 0.44, 0.6)
    c = n.mele(n.fois(gris, 0.62), c, "#978c7e")
    c = n.mele(n.fois(pores, 0.45), c, "#4c3322")
    c = n.mele(n.fois(noeud, 0.75), c, "#4a3022")
    c = n.mele(n.m("MINIMUM", n.fois(n.plus(ger, n.fois(ger2, 0.7)), 0.85), 0.9), c, "#33261e")
    return h, c, n.plus(0.76, n.fois(n.m("SUBTRACT", fib, 0.5), 0.4), n.fois(gris, 0.08))


def ardoise(n):
    """ardoise clivée, pente le long de v : feuillets en marches, stries fines, veinules, lichen gris"""
    u, v = n.gauchi(0.035, 6, 5.0)
    nv = n.bruit(2.6, 3.8, 3.0, 0.42, u, v)
    # feuillets : la hauteur saute de palier en palier, bord franc
    k = n.fois(nv, 15.0)
    pal = n.m("FLOOR", k)
    fr = n.m("FRACT", k)
    marche = n.plus(pal, n.pas(fr, 0.0, 0.16))
    arete = n.pas(fr, 0.14, 0.0)
    strie = n.bruit(90, 8, 4.0, 0.6, u, v)
    grain = n.bruit(190, detail=3.0, rude=0.65)
    h = n.plus(n.fois(marche, 1.1), n.fois(n.m("SUBTRACT", n.bruit(7, 10, 5.0, 0.6), 0.5), 8.0), n.fois(n.m("SUBTRACT", strie, 0.5), 2.6), n.fois(n.m("SUBTRACT", grain, 0.5), 1.5), n.fois(n.fissures(3, 0.009), -1.0))
    c = n.mele(n.pas(n.bruit(3, detail=4.0), 0.34, 0.66), "#4a6f9d", "#6288b5")
    c = n.mele(n.fois(n.pas(n.bruit(5, detail=3.0), 0.54, 0.7), 0.45), c, "#67708f")
    c = n.mele(n.fois(n.pas(strie, 0.52, 0.72), 0.35), c, "#86a3c4")
    c = n.mele(n.fois(arete, 0.35), c, "#93adca")
    c = n.mele(n.fois(n.pas(n.bruit(8, 3.0, 4.0), 0.57, 0.72), 0.35), c, "#8a7a66")  # rouille des pyrites
    li = n.fois(n.pas(n.plus(n.cellules(13, None, "F1"), n.fois(n.m("SUBTRACT", n.bruit(40, detail=5.0), 0.5), 0.45)), 0.3, 0.2), n.pas(n.bruit(3.6, detail=2.0), 0.54, 0.62))
    c = n.mele(n.fois(li, 0.6), c, "#a9b09a")
    return n.plus(h, n.fois(li, 0.4)), c, n.plus(0.5, n.fois(n.m("SUBTRACT", strie, 0.5), 0.4), n.fois(li, 0.35), n.fois(n.pas(n.bruit(6), 0.4, 0.6), 0.1))


def fer(n):
    """fer forgé : facettes du marteau, calamine, piqûres, rouille dans les creux"""
    mart = n.cellules(17, None, "SMOOTH_F1", lisse=0.25)
    grain = n.bruit(90, detail=4.0, rude=0.65)
    piq = n.fois(n.pas(n.cellules(70, None, "F1"), 0.28, 0.1), n.pas(n.bruit(8, detail=3.0), 0.48, 0.6))
    ro = n.pas(n.plus(n.bruit(7, detail=6.0, rude=0.65), n.fois(mart, 0.12)), 0.64, 0.75)
    h = n.plus(n.fois(mart, 6.5), n.fois(n.m("SUBTRACT", grain, 0.5), 1.3), n.fois(piq, -0.7), n.fois(ro, n.fois(grain, 0.8)))
    c = n.mele(n.pas(n.bruit(9, detail=4.0), 0.36, 0.64), "#544d49", "#736b65")
    c = n.mele(n.fois(ro, 0.6), c, "#7d5440")
    c = n.mele(n.fois(piq, 0.5), c, "#3f332d")
    return h, c, n.plus(0.42, n.fois(ro, 0.42), n.fois(n.m("SUBTRACT", grain, 0.5), 0.25))


FAIRE = {f.__name__: f for f in (roche, taille, enduit, chene, ardoise, fer)}


def materiau(nom):
    """matériau « Cuit <nom> » : la sortie Cuit choisit ce qui est émis (hauteur, couleur, rugosité)"""
    cle = "Cuit " + nom
    old = bpy.data.materials.get(cle)
    if old:
        bpy.data.materials.remove(old)
    m = bpy.data.materials.new(cle)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    n = Noeuds(nt)
    n.graine = 10.0 * ORDRE.index(nom)
    h, c, r = FAIRE[nom](n)
    em = nt.nodes.new("ShaderNodeEmission")
    so = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(em.outputs[0], so.inputs[0])
    comb = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(n.plus(h, 100.0), comb.inputs[0])  # une émission négative serait coupée
    nt.links.new(r, comb.inputs[1])
    return m, em, {"c": c, "hr": comb.outputs[0]}


def scene_cuisson():
    s = bpy.data.scenes.get("Cuisson") or bpy.data.scenes.new("Cuisson")
    s.render.engine = "BLENDER_EEVEE"
    s.eevee.taa_render_samples = 16
    s.render.resolution_x = s.render.resolution_y = PX
    s.render.resolution_percentage = 100
    s.view_settings.view_transform = "Raw"
    s.render.image_settings.file_format = "OPEN_EXR"
    s.render.image_settings.color_mode = "RGB"
    s.render.image_settings.color_depth = "32"
    s.render.filter_size = 1.0
    p = bpy.data.objects.get("PlanCuisson")
    if not p:
        me = bpy.data.meshes.new("PlanCuisson")
        a, b = -0.1, 1.1
        me.from_pydata([(a, a, 0), (b, a, 0), (b, b, 0), (a, b, 0)], [], [(0, 1, 2, 3)])
        p = bpy.data.objects.new("PlanCuisson", me)
        s.collection.objects.link(p)
        c = bpy.data.objects.new("CamCuisson", bpy.data.cameras.new("CamCuisson"))
        c.data.type = "ORTHO"
        c.data.ortho_scale = 1.0
        c.location = (0.5, 0.5, 2)
        s.collection.objects.link(c)
        s.camera = c
    return s, p


def flou(a, r):
    """flou gaussien périodique (r en pixels)"""
    f = np.fft.fftfreq(a.shape[0])
    g = np.exp(-2 * (math.pi * r) ** 2 * (f[:, None] ** 2 + f[None, :] ** 2))
    return np.real(np.fft.ifft2(np.fft.fft2(a) * g))


def cuit(dos, noms=ORDRE):
    """rend les matières ; rend leurs statistiques"""
    os.makedirs(dos, exist_ok=True)
    s, p = scene_cuisson()
    st = {}
    for nom in noms:
        m, em, sorties = materiau(nom)
        p.data.materials.clear()
        p.data.materials.append(m)
        im = {}
        for k, prise in sorties.items():
            m.node_tree.links.new(prise, em.inputs[0])
            s.render.filepath = f"{dos}/{nom}-{k}.exr"
            bpy.ops.render.render(write_still=True, scene=s.name)
            i = bpy.data.images.load(s.render.filepath, check_existing=False)
            i.colorspace_settings.name = "Non-Color"
            a = np.empty(PX * PX * 4, np.float32)
            i.pixels.foreach_get(a)
            im[k] = a.reshape(PX, PX, 4)[:, :, :3].copy()  # ligne 0 en bas : v vers le haut
            bpy.data.images.remove(i)
            os.remove(s.render.filepath)
        h = im["hr"][:, :, 0].astype(np.float64)
        h -= h.mean()
        mm = TUILE[nom] * 1000 / PX  # mm par pixel
        gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * mm)
        gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * mm)
        # occlusion : un point sous la moyenne de son voisinage, à quatre échelles
        oc = sum(np.clip((flou(h, r) - h) / (mm * r), 0, None) * k for r, k in ((2, 0.5), (5, 0.8), (14, 1.2), (36, 1.6)))
        ao = np.exp(-1.5 * oc)
        np.savez_compressed(f"{dos}/{nom}.npz", h=h.astype(np.float32), g=np.stack([gx, gy], 2).astype(np.float32), ao=ao.astype(np.float32), c=im["c"], r=im["hr"][:, :, 1])
        st[nom] = {"h": [round(float(np.percentile(h, q)), 1) for q in (1, 50, 99)], "pente": round(float(np.hypot(gx, gy).mean()), 2), "ao": round(float(ao.mean()), 2), "c": [round(float(v), 2) for v in im["c"].mean((0, 1))], "r": round(float(im["hr"][:, :, 1].mean()), 2)}
    return st


def apercu(dos, fichier, noms=ORDRE, cote=520):
    """chaque matière éclairée de biais (soleil haut à gauche, ciel), deux tuiles de côté pour juger les raccords ;
    en dessous, un détail à l'échelle 1"""
    L = np.array([-0.55, 0.55, 0.63])
    L /= np.linalg.norm(L)
    cases = []
    for nom in noms:
        d = np.load(f"{dos}/{nom}.npz")
        g = d["g"]
        n = np.dstack([-g[:, :, 0], -g[:, :, 1], np.ones(g.shape[:2])])
        n /= np.linalg.norm(n, axis=2, keepdims=True)
        dif = np.clip(n @ L, 0, None)[:, :, None]
        im = np.clip(d["c"] * (dif * 1.15 + 0.42 * d["ao"][:, :, None]), 0, 1)[::-1]
        deux = np.tile(im, (2, 2, 1))[:cote * 4, :cote * 4]
        k = 2 * PX // cote
        petit = deux[:cote * k, :cote * k].reshape(cote, k, cote, k, 3).mean((1, 3))
        cases.append(np.vstack([petit, im[200:200 + cote, 200:200 + cote]]))
    a = np.hstack(cases)[::-1]
    h, w = a.shape[:2]
    i = bpy.data.images.new("apercu", w, h)
    i.pixels.foreach_set(np.dstack([a, np.ones((h, w))]).astype(np.float32).ravel())
    i.filepath_raw = fichier
    i.file_format = "PNG"
    i.save()
    bpy.data.images.remove(i)
