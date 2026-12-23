"""Chêne vieilli dehors : fil le long de v, gris-brun argenté. Le bois tendre s'est creusé entre les cernes, le bois dur
reste en côtes ; gerces longues, nœuds que le fil contourne, brun resté dans les creux à l'abri de la pluie."""
import math

TUILE = (0.6, 2.4)
GRAINE = 40.0


def matiere(n):
    # nœuds rares ; le fil s'écarte autour
    kn = n.cellules(1.5, 1.9, "F1")
    noeud = n.pas(kn, 0.17, 0.09)
    halo = n.pas(kn, 0.5, 0.1)
    u = n.plus(n.u, n.centre(n.bruit(2, 1.3, 3.0, 0.45), 0.12), n.centre(n.bruit(9, 3, 2.0), 0.007), n.fois(halo, 0.055))
    # cernes : 2 à 6 mm, serrés par endroits
    ph = n.plus(n.fois(n.bruit(2.6, 0.7, 2.0, 0.35, u), 165.0), n.fois(n.bruit(12, 0.6, 2.0, 0.4, u), 6.0))
    s = n.m("FRACT", ph)
    dur = n.fois(n.pas(s, 0.0, 0.5), n.pas(s, 1.0, 0.86))  # monte doucement, retombe net : la limite du cerne
    fib = n.bruit(170, 17, 5.0, 0.7, u)
    brin = n.bruit(320, 70, 3.0, 0.65, u)
    large = n.bruit(13, 2.0, 5.0, 0.6, u)
    pores = n.fois(n.pas(n.bruit(260, 50, 2.0, 0.5, u), 0.56, 0.66), n.m("SUBTRACT", 1.0, dur))
    # gerces : longues lèvres dans le fil, effilées, de toutes tailles
    gu = n.plus(u, n.centre(n.bruit(22, 14, 5.0, 0.7), 0.012))
    ger = n.fois(n.pas(n.cellules(4.5, 1.0, "DISTANCE_TO_EDGE", gu), 0.034, 0.0), n.pas(n.bruit(5, 2.6, 3.0), 0.53, 0.63))
    ger2 = n.fois(n.pas(n.cellules(19, 2.6, "DISTANCE_TO_EDGE", gu), 0.06, 0.0), n.pas(n.bruit(10, 4.0, 3.0), 0.5, 0.6))
    ger3 = n.fois(n.pas(n.cellules(60, 7.0, "DISTANCE_TO_EDGE", gu), 0.1, 0.0), n.pas(n.bruit(16, 7.0, 3.0), 0.5, 0.6))
    use = n.pas(n.bruit(5, 5, 4.0), 0.4, 0.62)  # l'érosion n'est pas la même partout
    h = n.plus(
        n.fois(n.facettes(2.4, 9, lisse=0.6), 5.0), n.fois(dur, n.m("MULTIPLY_ADD", use, 0.7, 0.3)), n.centre(large, 3.0), n.centre(fib, 2.4),
        n.centre(brin, 0.9), n.fois(pores, -0.5), n.fois(ger, -6.0), n.fois(ger2, -2.6), n.fois(ger3, -1.0), n.fois(noeud, 1.2),
    )
    # le brun dessous, le gris d'argent là où la pluie et le soleil touchent
    c = n.mele(n.pas(large, 0.36, 0.64), "#5d4a39", "#7b6550")
    gris = n.pas(n.plus(n.bruit(3, 2.4, 6.0, 0.62), n.centre(fib, 0.35), n.fois(dur, 0.09)), 0.4, 0.62)
    c = n.mele(n.fois(gris, 0.82), c, "#918a80")
    c = n.mele(n.fois(dur, 0.16), c, "#a59a89")
    c = n.mele(n.fois(n.m("SUBTRACT", 1.0, dur), 0.13), c, "#5a4c40")
    c = n.mele(n.fois(n.pas(fib, 0.52, 0.68), 0.5), c, "#b3a896")
    c = n.mele(n.fois(n.pas(fib, 0.48, 0.34), 0.55), c, "#46382d")
    c = n.mele(n.fois(n.pas(brin, 0.52, 0.72), 0.25), c, "#c0b6a4")
    c = n.mele(n.fois(pores, 0.5), c, "#3c3027")
    c = n.mele(n.fois(halo, 0.3), c, "#5c4433")
    c = n.mele(n.fois(noeud, 0.8), c, "#392b21")
    # coulures noires du tanin
    c = n.mele(n.fois(n.pas(n.bruit(9, 1.3, 5.0, 0.6), 0.56, 0.7), 0.4), c, "#4a443e")
    c = n.mele(n.m("MINIMUM", n.fois(n.plus(ger, n.fois(ger2, 0.8), n.fois(ger3, 0.5)), 0.9), 0.93), c, "#1f1813")
    return h, c, n.plus(0.86, n.centre(fib, 0.25), n.fois(gris, 0.06), n.fois(noeud, -0.12))
