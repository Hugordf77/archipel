"""Bois de charpente : équarri à la hache (facettes en écailles), fendu en long par le séchage, noirci par la fumée du foyer."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import planches as P  # noqa: E402

TUILE = (0.8, 3.2)
GRAINE = 310.0


def matiere(n):
    L, H = TUILE
    g = P.fil(n, n.u, n.v, L, H, 0.34)
    c = P.teinte(n, g, "#765138", "#523620", "#342114", "#120b06", 0.5)
    taille = n.facettes(5, 18, lisse=0.22)
    lon = n.plus(n.u, n.centre(n.bruit(8, 5, 4.0), 0.03))
    fente = n.fois(n.pas(n.cellules(3.0, 0.9, "DISTANCE_TO_EDGE", lon), 0.010, 0.0), n.pas(n.bruit(3, 2.4, 3.0), 0.48, 0.58))
    fumee = n.pas(n.bruit(3, 3, 6.0, 0.6), 0.36, 0.66)
    c = n.mele(n.fois(fumee, 0.45), c, "#23170f")
    c = n.mele(n.fois(n.pas(taille, 0.05, 0.60), 0.14), c, "#7a573b")
    c = n.mele(n.fois(fente, 0.95), c, "#0a0604")
    h = n.plus(P.relief(n, g, 1.25), n.fois(taille, 7.0), n.fois(fente, -9.0))
    return h, c, n.plus(0.70, n.centre(g["fib"], 0.22), n.fois(fumee, -0.06), n.fois(fente, 0.2))
