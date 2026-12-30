"""Assemble les sculptures : volumes (trois par ligne), puis ombres de face et de côté. Usage : python3 galerie.py <dossier>"""
import json, sys
from PIL import Image, ImageDraw, ImageFont

R = sys.argv[1]
d0 = json.load(open(f'{R}/dispo.json'))
noms, ppm, l = list(d0['place']), d0['ppm'], round(d0['largeur'] * d0['ppm'])
sol, bas = round(10.9 * ppm), 76
P = lambda t, g=False: ImageFont.truetype(f"/System/Library/Fonts/Supplemental/Arial{' Bold' if g else ''}.ttf", t)
image = lambda vue, j: Image.open(f"{R}/{vue}{j or ''}.png").convert('RGBA').crop((0, 0, l, sol + 2))
HAUT = [min(image(v, j).getbbox()[1] for v in ('face', 'cote')) - 60 for j in range(len(d0['centres']))]  # ciel vide retiré, ligne par ligne


def planche(vue, ombre, sortie, echelle=1.):
    n = len(d0['centres'])
    page = Image.new('RGB', (l, sum(sol - h + bas for h in HAUT)), '#F4F1EA'); d = ImageDraw.Draw(page)
    y = 0
    for j in range(n):
        haut = HAUT[j]
        im = image(vue, j).crop((0, haut, l, sol + 2))
        if ombre:
            a = im.getchannel('A'); im = Image.merge('RGBA', [Image.new('L', im.size, v) for v in (22, 22, 24)] + [a])
        d.line((40, y + sol - haut, l - 40, y + sol - haut), fill='#B9B2A4', width=3)
        page.paste(im, (0, y), im)
        for k, nom in enumerate(noms[3 * j:3 * j + 3]):
            m = json.load(open(f'{R}/{nom}.json'))
            t = f"{chr(65 + 3 * j + k)}   {m['hauteur_m']:.1f} m de haut, {m['largeur_m']:.1f} m de large".replace('.', ',')
            d.text(((k + .5) * l / 3 - d.textlength(t, font=P(36, True)) / 2, y + sol - haut + 16), t, fill='#2E2A24', font=P(36, True))
        y += sol - haut + bas
    page = page.resize((round(page.width * echelle), round(page.height * echelle)), Image.LANCZOS)
    page.save(sortie); print(sortie, page.size)
    return page


planche('face', False, f'{R}/../sculptures-1-volumes.png')
a, b = (planche(v, True, f'{R}/ombres_{v}.png', .6) for v in ('face', 'cote'))
page = Image.new('RGB', (a.width * 2 + 40, a.height + 70), '#F4F1EA'); d = ImageDraw.Draw(page)
for x, im, t in ((0, a, 'Ombre, de face'), (a.width + 40, b, 'Ombre, de côté')):
    page.paste(im, (x, 70)); d.text((x + 30, 18), t, fill='#4A453C', font=P(40, True))
page.save(f'{R}/../sculptures-2-ombres.png')
