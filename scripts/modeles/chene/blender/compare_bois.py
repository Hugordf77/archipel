"""Chêne, étape 2 : image / bois nu / superposition. Usage : python3 compare_bois.py <reference.jpg> <dossier>.

Gris : écorce visible sur l'image et couverte par le modèle ; rouge : écorce manquante ; vert : bois du modèle dans la silhouette
(il sera sous les feuilles) ; bleu : bois hors de la silhouette.
"""
import json, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import cotes as C
from reference import vue, etiquettes, ECORCE

ref, dossier = sys.argv[1:3]
PPM = 60
l, h = round(C.CADRE_L * PPM), round(C.CADRE_H * PPM)
page = Image.new('RGB', (4 * l, 3 * h), 'white')
d, police = ImageDraw.Draw(page), ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', 26)
morpho = lambda m, f, k: np.asarray(Image.fromarray((m * 255).astype('uint8')).filter(f(k))) > 127
bilan = {}
for i, v in enumerate(C.VUES):
    a = vue(ref, v, PPM)
    b = Image.open(f'{dossier}/{v}.png').convert('RGB').resize((l, h), Image.LANCZOS)
    M = np.asarray(Image.open(f'{dossier}/{v}_masque.png').resize((l, h), Image.LANCZOS))[..., 3] > 127
    e = etiquettes(np.asarray(a))
    ecorce = morpho(morpho(e == ECORCE, ImageFilter.MinFilter, 5), ImageFilter.MaxFilter, 5)
    S = morpho(morpho(e > 0, ImageFilter.MaxFilter, 9), ImageFilter.MinFilter, 9)
    x = np.full((h, l, 3), 255, 'uint8')
    x[S], x[M & S], x[ecorce & M], x[ecorce & ~M], x[M & ~S] = (232, 238, 226), (120, 165, 90), (150, 150, 150), (215, 60, 50), (50, 100, 215)
    bilan[v] = {'ecorce_couverte': round(float((ecorce & M).sum() / ecorce.sum()), 3), 'bois_hors_silhouette': round(float((M & ~S).sum() / M.sum()), 3)}
    for k, im in enumerate((a, b, Image.fromarray(x))):
        page.paste(im, (i * l, k * h))
        d.text((i * l + 14, k * h + 10), ('Image', 'Bois', f"Écorce couverte {bilan[v]['ecorce_couverte']:.0%}")[k] + ' : ' + v.replace('_', ' '), fill=(40, 40, 40), font=police)
page.save(f'{dossier}/comparaison.png')
json.dump(bilan, open(f'{dossier}/ecarts.json', 'w'), indent=1)
for v, x in bilan.items():
    print(v, x)
