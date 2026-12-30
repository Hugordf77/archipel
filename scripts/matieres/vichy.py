"""Toile à carreaux rouges et blancs des tables de devant (25/12/2026, demande de l'utilisateur : « met des tables devant style un peu italien »).
Écrit public/textures/matieres/interieur/vichy-{couleur,relief,masques}.jpg ; 32 cm de côté, sans raccord : quatre carreaux de 8 cm (4 cm rouge,
4 cm blanc), tissés : là où deux fils rouges se croisent le carreau est plein, ailleurs il est rose. Dessiné par calcul, sans photo.
    python3 scripts/matieres/vichy.py"""
import os

import numpy as np
from PIL import Image

PX, PAS = 512, 4  # quatre pixels par fil : 2,5 mm
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../public/textures/matieres/interieur")
r = np.random.default_rng(12)
y, x = np.mgrid[0:PX, 0:PX]
i, j = x // PAS, y // PAS
n = PX // PAS
u, v = (x % PAS + 0.5) / PAS * 2 - 1, (y % PAS + 0.5) / PAS * 2 - 1  # place dans le fil, de -1 à 1
dessus = (i + j) % 2 == 0  # fil de chaîne (vertical) au-dessus
BLANC, ROUGE = np.array([0.93, 0.90, 0.84]), np.array([0.70, 0.09, 0.08])
rouge = lambda k: (k * PAS % (PX // 4)) < PX // 8
ton = r.normal(1, 0.045, (2, n))  # chaque fil a sa nuance et son épaisseur
flou = lambda a: (a + np.roll(a, 1, 0) + np.roll(a, 1, 1) + np.roll(a, -1, 0) + np.roll(a, -1, 1)) / 5
chaine = np.where(rouge(i)[..., None], ROUGE, BLANC) * ton[0][i][..., None]
trame = np.where(rouge(j)[..., None], ROUGE, BLANC) * ton[1][j][..., None]
c = np.where(dessus[..., None], chaine, trame)
creux = np.where(dessus, 1 - 0.30 * u**2 - 0.14 * v**2, 1 - 0.30 * v**2 - 0.14 * u**2)  # le fil est rond et plonge sous son voisin
c = c * creux[..., None] * (1 + 0.05 * flou(flou(r.standard_normal((PX, PX)))))[..., None]
gx, gy = np.where(dessus, u * 0.42, u * 0.20), np.where(dessus, v * 0.20, v * 0.42)
N = np.dstack([gx, -gy, np.ones_like(gx)])  # le vert monte, l'image descend
N /= np.linalg.norm(N, axis=2, keepdims=True)
masques = np.dstack([0.62 + 0.38 * creux, np.full_like(creux, 0.90), np.zeros_like(creux)])
for nom, a, q in (("couleur", c, 90), ("relief", N * 0.5 + 0.5, 88), ("masques", masques, 80)):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    if nom == "masques":
        im = im.resize((PX // 2, PX // 2), Image.LANCZOS)
    im.save(f"{out}/vichy-{nom}.jpg", quality=q, subsampling=0, optimize=True)
    print(nom, os.path.getsize(f"{out}/vichy-{nom}.jpg") // 1024, "Ko")
