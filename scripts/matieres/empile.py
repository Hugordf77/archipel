"""Empile les matières cuites (matieres.sh) en trois images lues par src/render/textures.js :
public/textures/matieres/catalogue-{couleur,relief,creux}.jpg, une couche de 1024 px par matière, de haut en bas (ORDRE) ;
la première ligne d'une couche est le bas de la matière (v = 0). Écrit aussi src/render/catalogueMatieres.gen.js
(ordre, taille des tuiles, couleur moyenne).
  couleur  couleur / couleur moyenne × 0,5 : la couleur du modèle (sommets) garde la main ; le verre garde sa vraie teinte
  relief   R, G : normale (pentes vraies ; verre : pentes × 5) ; B : rugosité
  creux    R : hauteur (0 creux, 1 bosse ; verre : masque du plomb) ; G : occlusion des creux
    python3 scripts/matieres/empile.py <dossier des .npz>
"""
import json
import os
import re
import sys

import numpy as np
from PIL import Image

# les six premières gardent l'ordre des codes 11 à 16 de render/builder.js
ORDRE = ["roche", "taille", "enduit", "chene", "ardoise", "fer", "mortier", "verre"]
ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.join(ICI, "../..")


def main(dos):
    C, R, K, fiche = [], [], [], []
    for nom in ORDRE:
        d = np.load(f"{dos}/{nom}.npz")
        src = open(f"{ICI}/catalogue/{nom}.py").read()
        tuile = [float(x) for x in re.search(r"^TUILE = \(([\d.]+), ([\d.]+)\)", src, re.M).groups()]
        c, g, h, verre = d["c"], d["g"], d["h"], nom == "verre"
        moy = c.mean((0, 1))
        C.append(c if verre else c / moy * 0.5)
        n = np.dstack([-g[:, :, 0], -g[:, :, 1], np.ones(g.shape[:2])])
        n /= np.linalg.norm(n, axis=2, keepdims=True)
        R.append(np.dstack([n[:, :, 0] * 0.5 + 0.5, n[:, :, 1] * 0.5 + 0.5, d["r"]]))
        a, b = np.percentile(h, [1, 99])
        K.append(np.dstack([d["m"] if verre else (h - a) / (b - a), d["ao"], np.zeros_like(h)]))
        fiche.append({"nom": nom, "tuile": tuile, "moyenne": "#" + "".join(f"{int(round(float(v) * 255)):02x}" for v in moy)})
    for nom, L, q in (("couleur", C, 88), ("relief", R, 90), ("creux", K, 80)):
        im = (np.clip(np.concatenate(L, 0), 0, 1) * 255 + 0.5).astype(np.uint8)
        f = os.path.join(RACINE, "public/textures/matieres", f"catalogue-{nom}.jpg")
        Image.fromarray(im).save(f, quality=q, subsampling=0, optimize=True)  # les pentes gardent leur finesse
        print(os.path.basename(f), im.shape, os.path.getsize(f) // 1024, "Ko")
    with open(os.path.join(RACINE, "src/render/catalogueMatieres.gen.js"), "w") as s:
        s.write("// Écrit par scripts/matieres/empile.py : ne pas modifier à la main.\n// tuile : mètres par répétition, en travers et le long du fil ; moyenne : couleur à donner aux sommets\n")
        s.write("export const CATALOGUE = " + json.dumps(fiche, ensure_ascii=False, indent=2) + ";\n")


main(sys.argv[1])
