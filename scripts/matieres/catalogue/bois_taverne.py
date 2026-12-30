"""Bois de la taverne (25/12/2026, d'après docs/taverne/reference.webp) : le brun roux de l'image, fil brossé profond, coups de hache larges,
fentes de séchage. Une pièce entière, sans joint : le jeu décale l'image d'une poutre à l'autre."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import planches as P  # noqa: E402

TUILE = (0.8, 2.4)
GRAINE = 417.0
PX = 1536


def matiere(n):
    L, H = TUILE
    g = P.fil(n, n.u, n.v, L, H, 0.40)
    ton = n.bruit(2, 2, 3.0)
    c = P.teinte(n, g, "#c98a5a", "#9a5f3a", "#6b3d25", "#2c150c", ton)
    taille = n.facettes(4, 12, lisse=0.26)
    lon = n.plus(n.u, n.centre(n.bruit(8, 5, 4.0), 0.03))
    fente = n.fois(n.pas(n.cellules(2.6, 0.9, "DISTANCE_TO_EDGE", lon), 0.008, 0.0), n.pas(n.bruit(3, 2.4, 3.0), 0.52, 0.62))
    c = n.mele(n.fois(n.pas(taille, 0.05, 0.55), 0.20), c, "#d79a68")
    c = n.mele(n.fois(n.pas(taille, -0.1, -0.5), 0.22), c, "#4a2615")
    c = n.mele(n.fois(fente, 0.95), c, "#160a06")
    h = n.plus(P.relief(n, g, 1.15), n.fois(taille, 6.0), n.fois(fente, -9.0))
    return h, c, n.plus(0.62, n.centre(g["fib"], 0.24), n.fois(fente, 0.2))
