"""Construit l'épée et rend les contrôles.

Usage : blender --background --python assemble.py -- <dossier> <échantillons> <voxel du bois en mm> <fichier .blend ou -> [rendus, séparés par des virgules]
"""
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atelier  # noqa: E402
import feuilles  # noqa: E402
import garde  # noqa: E402
import lame  # noqa: E402
import panneau  # noqa: E402
import poignee  # noqa: E402
import pommeau  # noqa: E402
import racines  # noqa: E402
import usure  # noqa: E402
from champ import Grille  # noqa: E402
from cotes import VUES, pt, z  # noqa: E402

arg = sys.argv[sys.argv.index("--") + 1:]
sortie, ech, voxel, fichier = arg[:4]
choix = arg[4].split(",") if len(arg) > 4 else None  # sans liste : tout
t0 = time.time()
hd, studio, cams, pivot = atelier.scene(int(ech))
# des gris, pas des matières : juste assez d'écart pour séparer les pièces
clair, moyen, sombre = (atelier.matiere("MAT_gris_" + n, (v, v, v)) for n, v in (("clair", .50), ("moyen", .30), ("sombre", .17)))
obj = [lame.construire(hd, clair), *panneau.construire(hd, sombre)]
g = Grille((-.210, -.056, float(z(546))), (.210, .056, float(z(286))), float(voxel) / 1000)
garde.tronc(g)
racines.pousse(g)
garde.pousse(g)
garde.noeuds(g)
feuilles.tiges(g)
g.polit()
garde.gaine(g)
racines.contact(g)
p, q = g.maille()
obj.append(atelier.objet(hd, "epee_bois", p, q, moyen))
obj += feuilles.construire(hd, clair)
obj.append(poignee.construire(hd, sombre))
obj += pommeau.construire(hd, clair, moyen)
print(f"CONSTRUIT en {time.time() - t0:.0f} s")
atelier.controle(obj, "epee_bois")
usure.mesure(obj)
print(f"CONSTRUIT et mesuré en {time.time() - t0:.0f} s")
for nom, (az, *_) in VUES.items():
    if choix and nom not in choix:
        continue
    atelier.rend(cams[nom], pivot, az, os.path.join(sortie, nom + ".png"))
if int(ech):
    GP = {"oiseau": (0, 286, 0, .115, -12), "panneau_dos": (0, 285, 0, .115, 168), "entaille": (-24, 230, 0, .05, -15), "cuir": (0, 592, 0, .21, -25), "oeil": (0, 508, 10, .075, -8),
          "feuilles": (-85, 490, 0, .10, -15), "pommeau_dos": (0, 672, 0, .13, 165), "pointe": (0, 80, 0, .16, -25), "spirale_face": (0, 400, 0, .30, 0), "spirale_droite": (0, 400, 0, .30, 60), "spirale_dos": (0, 400, 0, .30, 180),
          "spirale_gauche": (0, 400, 0, .30, -60), "garde_face": (0, 498, 0, .20, 0), "garde_dos": (0, 498, 0, .20, 180), "noeud_face": (0, 495, 0, .17, -20), "noeud_dos": (0, 495, 0, .17, 160), "boucle_avant": (0, 328, 10, .075, 25), "boucle_dos": (0, 308, -10, .075, 200), "branche": (95, 498, 0, .12, 15), "pommeau": (0, 672, 0, .13, -25)}
    for nom, (x, y, prof, h, az) in GP.items():
        if choix and nom not in choix:
            continue
        atelier.gros_plan(studio, pivot, nom, pt(x, y, prof), az, h, os.path.join(sortie, "gp_" + nom + ".png"), site=8, taille=(900, 900))
if fichier != "-":
    atelier.enregistre(os.path.join(sortie, fichier), cams["face"])
print(f"FINI en {time.time() - t0:.0f} s")
