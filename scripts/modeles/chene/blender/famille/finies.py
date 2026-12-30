"""Planche des sculptures finies : de face et de trois quarts. Usage : python3 finies.py <dossier> <sortie.png> <Lettre=h…>…"""
import json, sys
from PIL import Image, ImageDraw, ImageFont

src, sortie, C = sys.argv[1], sys.argv[2], 700
P = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf', 34)
L = [a.split('=') for a in sys.argv[3:]]
page = Image.new('RGB', (C * len(L), 2 * C + 70), '#F4F1EA'); d = ImageDraw.Draw(page)
for i, (lettre, nom) in enumerate(L):
    for j, v in enumerate(('face', 'trois_quarts')):
        page.paste(Image.open(f'{src}/{nom}_{v}.png').convert('RGB').resize((C, C), Image.LANCZOS), (C * i, C * j))
    m = json.load(open(f'{src}/{nom}.json'))
    t = f"{lettre}   {m['hauteur_m']:.1f} m de haut, {m['largeur_m']:.1f} m de large".replace('.', ',')
    d.text((C * (i + .5) - d.textlength(t, font=P) / 2, 2 * C + 14), t, fill='#2E2A24', font=P)
page.save(sortie); print(sortie, page.size)
