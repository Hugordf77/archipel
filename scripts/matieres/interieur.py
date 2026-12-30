"""Matières d'intérieur (bar d'essai) : écrit public/textures/matieres/interieur/<nom>-{couleur,relief,masques}.jpg depuis les .npz cuits.
Une image par matière, qui se répète ; à part de la pile du catalogue : le reste du jeu ne change pas.
masques : occlusion, rugosité, quatrième sortie de la matière (0 d'ordinaire ; peinture : le bois nu), au format des objets à images cuites (toonMaterial, cartes)
    python3 scripts/matieres/interieur.py <dossier des .npz> <noms…>"""
import os
import sys

import numpy as np
from PIL import Image

dos, *noms = sys.argv[1:]
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../public/textures/matieres/interieur")
BOIS = ("plancher", "lambris", "poutre", "bois_taverne", "bois_dehors")


def flou(a, r):
    f = np.fft.fftfreq(a.shape[0])
    return np.real(np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * r) ** 2 * (f[:, None] ** 2 + f[None, :] ** 2))))


os.makedirs(out, exist_ok=True)
for nom in noms:
    d = np.load(f"{dos}/{nom}.npz")
    g = d["g"]
    n = np.dstack([-g[:, :, 0], -g[:, :, 1], np.ones(g.shape[:2])])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    couleur = d["c"]
    if nom in BOIS:
        # le jour n'entre pas au fond des gravures : chaque creux, comparé à son voisinage, prend son ombre ; les crêtes, un peu de clair
        h = d["h"].astype(np.float64)
        k = h.shape[0] / 1024
        fin = sum(np.clip((h - flou(h, r)) / e, -1, 1) for r, e in ((1.6 * k, 1.0), (5 * k, 2.2))) / 2
        couleur = couleur * (1 + np.where(fin < 0, 0.62, 0.22) * fin)[:, :, None]
    for quoi, im, q in (("couleur", couleur, 88), ("relief", n * 0.5 + 0.5, 90), ("masques", np.dstack([d["ao"], d["r"], d["m"]]), 80)):
        a = (np.clip(im, 0, 1) * 255 + 0.5).astype(np.uint8)[::-1]
        i = Image.fromarray(a)
        if quoi == "masques":
            i = i.resize((i.width // 2, i.height // 2), Image.LANCZOS)
        i.save(f"{out}/{nom}-{quoi}.jpg", quality=q, subsampling=0, optimize=True)
    print(nom, sum(os.path.getsize(f"{out}/{nom}-{k}.jpg") for k in ("couleur", "relief", "masques")) // 1024, "Ko")
