"""Empile les six matières procédurales cuites dans Blender (blender/matieres.py, cuit) en trois images lues par
src/render/textures.js : public/textures/matieres/manoir-{couleur,relief,creux}.jpg, six couches de 1024 px de haut en
bas (ORDRE de matieres.py). La première ligne d'une couche est le bas de la matière (v = 0).
  couleur  couleur / couleur moyenne × 0,5 : la couleur du modèle (sommets) garde la main
  relief   R, G : normale (pentes vraies, en mm par mm) ; B : rugosité
  creux    R : hauteur (0 creux, 1 bosse) ; G : occlusion des creux
    python3 scripts/modeles/manoir/empile.py <dossier des .npz>
"""
import os
import sys

import numpy as np
from PIL import Image

ORDRE = ["roche", "taille", "enduit", "chene", "ardoise", "fer"]
ICI = os.path.dirname(os.path.abspath(__file__))
DEST = os.path.join(ICI, "../../../public/textures/matieres")


def main(dos):
    C, R, K = [], [], []
    for nom in ORDRE:
        d = np.load(f"{dos}/{nom}.npz")
        c = d["c"]  # cuite telle quelle, sans gestion des couleurs, comme le jeu
        C.append(c / c.mean((0, 1)) * 0.5)
        g = d["g"]
        n = np.dstack([-g[:, :, 0], -g[:, :, 1], np.ones(g.shape[:2])])
        n /= np.linalg.norm(n, axis=2, keepdims=True)
        R.append(np.dstack([n[:, :, 0] * 0.5 + 0.5, n[:, :, 1] * 0.5 + 0.5, d["r"]]))
        h = d["h"]
        a, b = np.percentile(h, [1, 99])
        K.append(np.dstack([(h - a) / (b - a), d["ao"], np.zeros_like(h)]))
        print(nom, "couleur", c.mean((0, 1)).round(2), "écart", C[-1].std().round(3), "rugosité", d["r"].mean().round(2), "occlusion", d["ao"].mean().round(2))
    for nom, L, q in (("couleur", C, 90), ("relief", R, 92), ("creux", K, 84)):
        im = (np.clip(np.concatenate(L, 0), 0, 1) * 255 + 0.5).astype(np.uint8)
        f = os.path.join(DEST, f"manoir-{nom}.jpg")
        Image.fromarray(im).save(f, quality=q, subsampling=0, optimize=True)
        print(f"manoir-{nom}.jpg", im.shape, os.path.getsize(f) // 1024, "Ko")


main(sys.argv[1])
