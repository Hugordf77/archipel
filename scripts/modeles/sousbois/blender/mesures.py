"""Sous-bois, famille A : mesures de toutes les pièces, communes à Blender (pieces.py, jeu.py) et au fichier du jeu (jeu_glb.py)."""
import zlib
import numpy as np

# coussins : lobes (x, y, demi-axes, épaisseur) ; cinq contours vraiment différents
MOUSSES = [
    [(0, 0, .12, .10, .055)],
    [(-.07, 0, .17, .13, .070), (.13, .07, .11, .09, .050), (.05, -.12, .08, .07, .035)],
    [(-.22, .02, .13, .09, .045), (-.03, -.03, .16, .10, .060), (.17, .02, .13, .08, .050), (.31, .08, .08, .06, .030)],
    [(-.17, .10, .20, .15, .085), (.12, .16, .17, .13, .070), (.21, -.09, .15, .15, .060), (-.02, -.20, .14, .09, .045)],
    [(-.34, .05, .24, .19, .095), (0, .14, .25, .19, .080), (.33, .04, .22, .20, .100), (.12, -.17, .20, .13, .060), (-.17, -.22, .15, .11, .045), (.50, -.14, .11, .09, .035)],
]
# racines : points (x, y, hauteur du centre), le long de +x depuis le tronc ; rayons
RACINES = [
    [([(-.12, 0, .06), (.12, .02, .045), (.36, -.05, .026), (.62, .02, .004), (.86, .05, -.05)], .062, .018)],
    [([(-.15, 0, .08), (.18, .05, .05), (.46, .22, .036), (.80, .12, .028), (1.10, -.12, .012), (1.38, -.10, -.004), (1.60, .04, -.05)], .076, .018)],
    [([(-.15, 0, .09), (.25, -.03, .055), (.62, .04, .036), (1.00, .30, .020), (1.40, .42, -.002), (1.75, .62, -.05)], .086, .020),
     ([(.55, .02, .030), (.82, -.16, .022), (1.15, -.40, .008), (1.46, -.44, -.05)], .046, .014)],
    [([(-.15, 0, .10), (.28, .05, .055), (.62, -.08, .030), (.92, -.16, -.030), (1.18, -.12, -.034), (1.48, .04, .024), (1.86, .10, .020), (2.36, -.10, -.05)], .092, .020),
     ([(.30, .03, .040), (.52, .24, .020), (.80, .40, -.04)], .044, .014)],
]
FOUGERES = [(.42, 9, 0), (.72, 13, 0), (1.02, 15, 0), (.80, 11, 1)]  # longueur des frondes, nombre, fanée
MYRTILLES = [(.27, 9, .08), (.40, 12, .12), (.52, 15, .17)]  # hauteur, tiges, largeur du pied
# champignons : (x, y, mesures) ; âges mêlés
CEPES = [(0, 0, dict(H=.112, R=.070, bulbe=.030, col=.021, age=.75)), (.105, .070, dict(H=.074, R=.037, bulbe=.031, col=.024, age=.1)), (-.085, -.062, dict(H=.050, R=.024, bulbe=.022, col=.017, age=0.))]
GIROLLES = [(0, 0, dict(H=.074, R=.036, rc=.0085)), (.052, .022, dict(H=.058, R=.026, rc=.0068)), (-.040, .036, dict(H=.046, R=.018, rc=.0060)), (-.022, -.044, dict(H=.066, R=.030, rc=.0075)), (.036, -.034, dict(H=.034, R=.011, rc=.0050))]
AMANITES = [(0, 0, dict(H=.155, R=.064, age=.9)), (.095, -.050, dict(H=.112, R=.044, age=.55)), (-.070, .060, dict(H=.058, R=.026, age=0.))]
CONES = {'ferme': dict(L=.125, R=.0165, n=120, ouvre=.02), 'ouvert': dict(L=.135, R=.021, n=110, ouvre=.85), 'ronge': dict(L=.115, R=.017, n=130, ouvre=.5, ronge=True)}
BRANCHES = [dict(L=.32, r=.0032, subs=4, tiers=1), dict(L=.62, r=.0062, subs=6, tiers=2), dict(L=.95, r=.0105, subs=7, tiers=2), dict(L=1.75, r=.021, subs=9, tiers=2, pans=18), dict(L=.80, r=.0060, subs=10, tiers=3, aiguilles=True)]

# lobes plus larges que leur dessin : ils se fondent en une seule nappe
MOUSSES = [[(x, y, rx * 1.28, ry * 1.28, h) for x, y, rx, ry, h in l] for l in MOUSSES]
gr = lambda nom: np.random.default_rng(zlib.crc32(nom.encode()))
