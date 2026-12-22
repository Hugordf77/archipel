"""Château, étape 2 : planches du catalogue (sans Blender). Une ligne par module : face | profil | gros plan à 2 m,
avec ses dimensions, ses triangles et le résultat des contrôles. Écrit etape2/catalogue_<n>.png (six modules par page).

Usage : python3 planche2.py
"""
import json
import os

from PIL import Image, ImageDraw, ImageFont

ICI = os.path.dirname(os.path.abspath(__file__))
DOSSIER = os.path.abspath(os.path.join(ICI, '../../../../captures/blender/chateau/etape2'))
C, BANDE, FOND = 400, 34, (24, 22, 32)


def police(t):
    for p in ('/System/Library/Fonts/Supplemental/Arial.ttf', '/System/Library/Fonts/Helvetica.ttc'):
        if os.path.exists(p):
            return ImageFont.truetype(p, t)
    return ImageFont.load_default()


def main():
    res = json.load(open(os.path.join(DOSSIER, 'modules.json')))
    noms = list(res)
    f1, f2 = police(20), police(15)
    for page in range(0, len(noms), 6):
        lot = noms[page:page + 6]
        im = Image.new('RGB', (3 * C, len(lot) * (C + BANDE)), FOND)
        d = ImageDraw.Draw(im)
        for i, nom in enumerate(lot):
            y = i * (C + BANDE)
            r = res[nom]
            c = r['controles']
            texte = (f"{nom}  —  {r['dimensions'][0]} × {r['dimensions'][1]} × {r['dimensions'][2]} m  —  "
                     f"{r['triangles']:,} triangles  —  trous {c['aretes_non_varietes']}, retournées {c['coques_retournees']}, "
                     f"arêtes vives {100 * c['part_vive']:.2f} %  —  {'OK' if r['ok'] else 'ÉCHEC'}").replace(',', ' ')
            d.text((10, y + 7), texte, fill=(120, 230, 140) if r['ok'] else (240, 90, 90), font=f2)
            for j, v in enumerate(('face', 'profil', 'gros')):
                chemin = os.path.join(DOSSIER, f'{nom}_{v}.png')
                if os.path.exists(chemin):
                    t = Image.open(chemin).convert('RGBA').resize((C, C), Image.LANCZOS)
                    im.paste(t, (j * C, y + BANDE), t)
                d.text((j * C + 8, y + BANDE + 6), ('face', 'profil', 'gros plan à 2 m')[j], fill=(200, 200, 210), font=f1)
        im.save(os.path.join(DOSSIER, f'catalogue_{page // 6 + 1}.png'))
        print('catalogue', page // 6 + 1, lot)


if __name__ == '__main__':
    main()
