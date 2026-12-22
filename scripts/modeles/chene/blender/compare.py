"""Chêne : planche image / modèle / écarts sur les 4 vues, et recouvrement des silhouettes.

Usage : python3 compare.py <reference.jpg> <dossier d'étape>. Écarts : gris = commun, rouge = manque, bleu = en trop.
"""
import json, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import cotes as C
from reference import vue, etiquettes

ref, dossier = sys.argv[1:3]
PPM = 60
l, h = round(C.CADRE_L * PPM), round(C.CADRE_H * PPM)
T = {'face': 'FACE (0°)', 'profil_gauche': 'PROFIL GAUCHE (90°)', 'arriere': 'ARRIÈRE (180°)', 'profil_droit': 'PROFIL DROIT (270°)'}
police = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', 26)
page = Image.new('RGB', (4 * l, 3 * h), 'white')
d = ImageDraw.Draw(page)
bilan = {}
# Les trous d'une feuille à l'autre ne comptent pas à cette étape : silhouettes fermées sur 15 cm
ferme = lambda m: np.asarray(Image.fromarray((m * 255).astype('uint8')).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(9))) > 127
for i, v in enumerate(C.VUES):
    a = vue(ref, v, PPM)
    b = Image.open(f'{dossier}/{v}.png').convert('RGB').resize((l, h), Image.LANCZOS)
    A = ferme(etiquettes(np.asarray(a)) > 0)
    B = ferme(np.asarray(Image.open(f'{dossier}/{v}_masque.png').resize((l, h), Image.LANCZOS))[..., 3] > 127)
    e = np.full((h, l, 3), 255, 'uint8')
    e[A & B], e[A & ~B], e[B & ~A] = (185, 185, 185), (215, 60, 50), (50, 100, 215)
    u = np.arange(l) / PPM - C.CADRE_L / 2
    etend = lambda M: [round(float(u[k]), 2) for k in np.where(M.any(0))[0][[0, -1]]]
    bilan[v] = {'recouvrement': round(float((A & B).sum() / (A | B).sum()), 3), 'manque': round(float((A & ~B).sum() / A.sum()), 3),
                'en_trop': round(float((B & ~A).sum() / A.sum()), 3), 'etendue_image': etend(A), 'etendue_modele': etend(B)}
    for k, im in enumerate((a, b, Image.fromarray(e))):
        page.paste(im, (i * l, k * h))
        d.text((i * l + 14, k * h + 10), ('Image', 'Modèle', f"Écarts, recouvrement {bilan[v]['recouvrement']:.0%}")[k] + ' : ' + T[v], fill=(40, 40, 40), font=police)
page.save(f'{dossier}/comparaison.png')
json.dump(bilan, open(f'{dossier}/ecarts.json', 'w'), indent=1)
for v, x in bilan.items():
    print(v, x)
