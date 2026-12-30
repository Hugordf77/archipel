"""Assemble les rendus de planche.py en planches légendées. Usage : python3 composer.py <dossier> <sortie.png> <ligne…>
Lignes : ombre:face, ombre:cote, volume:face, volume:cote, volume:bois."""
import json, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

dossier, sortie, lignes = sys.argv[1], sys.argv[2], sys.argv[3:]
PPM, X0, SOL = 60, 4.4 - 28.5, 10.9  # pixels par mètre, bord gauche (m), hauteur de l'image au-dessus du sol (m)
police = lambda t, gras=False: ImageFont.truetype(f"/System/Library/Fonts/Supplemental/Arial{' Bold' if gras else ''}.ttf", t)
NOMS = {'reference': ('1. Chêne de référence', -18.4), 'jeune': ('2. Jeune chêne', -10.8), 'etale': ('3. Vieux chêne étalé', 1.0), 'bosquet': ('4. Chêne de bosquet', 12.8), 'veteran': ('5. Vétéran tourmenté', 23.4)}
TITRES = {'ombre:face': 'Ombre, de face', 'ombre:cote': "Ombre, de côté (quart de tour)", 'volume:face': 'Volumes, de face', 'volume:cote': 'Volumes, de côté (quart de tour)', 'volume:bois': 'Bois seul, de face'}
l = round(57 * PPM); h = round(11.0 * PPM); bas = 110; tete = 60
page = Image.new('RGB', (l, len(lignes) * (h + tete) + bas), '#F4F1EA')
d = ImageDraw.Draw(page)
for i, li in enumerate(lignes):
    genre, vue = li.split(':')
    im = Image.open(f'{dossier}/{vue}.png').convert('RGBA')
    im = im.crop((0, 0, l, round(SOL * PPM) + 2))  # rien sous le sol
    y = i * (h + tete) + tete
    if genre == 'ombre':
        a = im.getchannel('A')
        im = Image.merge('RGBA', [Image.new('L', im.size, v) for v in (22, 22, 24)] + [a])
    ysol = y + round(SOL * PPM)
    d.line((40, ysol, l - 40, ysol), fill='#B9B2A4', width=3)
    page.paste(im, (0, y), im)
    d.text((40, y - 40), TITRES[li], fill='#4A453C', font=police(44, True))
    # repère de hauteur, tous les 2 m
    for m in range(0, 11, 2):
        d.line((l - 70, ysol - m * PPM, l - 40, ysol - m * PPM), fill='#8C8577', width=3)
        d.text((l - 130, ysol - m * PPM - 16), f'{m} m', fill='#8C8577', font=police(28))
y = len(lignes) * (h + tete) + 14
for n, (t, x) in NOMS.items():
    c = (x - X0) * PPM
    m = {'hauteur_m': 9.3, 'largeur_m': 7.5} if n == 'reference' else json.load(open(f'{dossier}/{n}.json'))
    for k, (s, f, col) in enumerate(((t, police(40, True), '#2E2A24'), (f"{m['hauteur_m']:.1f} m de haut, {m['largeur_m']:.1f} m de large".replace('.', ','), police(30), '#6B6558'))):
        d.text((c - d.textlength(s, font=f) / 2, y + k * 48), s, fill=col, font=f)
page.save(sortie)
print(sortie, page.size)
