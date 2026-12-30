"""Lambris de soubassement : planches debout de 14 cm, rainure et baguette, brun foncé, ciré ; plus noir au ras des baguettes et là
où les dos frottent, le vernis s'est usé."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import planches as P  # noqa: E402

TUILE = (1.12, 2.4)
GRAINE = 260.0
N = 8


def matiere(n):
    L, H = TUILE
    bord, _, tir, u, v = P.rangs(n, N, 0)
    g = P.fil(n, u, v, L, H, 0.45)
    c = P.teinte(n, g, "#80573a", "#5b3a24", "#3a2415", "#160d07", tir(3))
    c = n.mele(n.fois(tir(4), 0.35), c, "#3d2718")
    mm = lambda x: x / (L / N * 500)
    rainure = n.pas(bord, mm(3.2), mm(0.8))
    gorge = n.fois(n.pas(bord, mm(16.5), mm(14.5)), n.pas(bord, mm(11.5), mm(13.5)))  # filet entre la planche et sa baguette
    x = n.m("DIVIDE", n.m("SUBTRACT", bord, mm(7.4)), mm(4.8))
    baguette = n.m("SQRT", n.m("MAXIMUM", n.m("SUBTRACT", 1.0, n.fois(x, x)), 0.0))
    use = n.pas(n.bruit(5, 6, 5.0, 0.58), 0.50, 0.66)
    c = n.mele(n.fois(use, n.fois(n.pas(g["fib"], 0.42, 0.62), 0.36)), c, "#7d5638")
    c = n.mele(n.fois(n.pas(baguette, 0.80, 1.0), 0.30), c, "#8a6342")  # l'arête de la baguette, frottée
    c = n.mele(n.fois(n.m("MAXIMUM", gorge, rainure), 0.86), c, "#0f0905")
    c = n.mele(n.fois(n.pas(n.bruit(6, 3, 6.0, 0.62), 0.55, 0.72), 0.35), c, "#20140c")
    h = n.plus(P.relief(n, g, 0.75), n.fois(baguette, 3.4), n.fois(gorge, -4.5), n.fois(rainure, -8.0), n.fois(n.centre(tir(6)), 0.6))
    r = n.plus(0.44, n.centre(g["fib"], 0.16), n.fois(use, 0.12), n.fois(gorge, 0.25), n.fois(rainure, 0.35), n.fois(g["pores"], 0.12))
    return h, c, r
