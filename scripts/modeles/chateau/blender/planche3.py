"""Château, étape 3 : planches de la pièce témoin (sans Blender) et IoU de sa silhouette contre les volumes de l'étape 1.

Usage : python3 planche3.py
Lit captures/blender/chateau/etape3/ (rendus de etape3.py) et reference/ (trois_quarts.png, vue_a.png).
Écrit etape3/planche_etape3.png (image | modèle à 300 m et 30 m, puis les deux gros plans à 3 m),
etape3/planche_volumes_a.png (vue de face : image | tour posée dans les volumes) et ajoute iou_volumes_a à mesures.json.
"""
import json
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ICI = os.path.dirname(os.path.abspath(__file__))
CH = os.path.abspath(os.path.join(ICI, '../../../../captures/blender/chateau'))
E3, REF = os.path.join(CH, 'etape3'), os.path.join(CH, 'reference')
FOND = (24, 22, 32)
TOUR_TQ = (300, 700, 530, 1260)      # tour du portail de gauche sur la vue trois-quarts
COURONNE_TQ = (330, 700, 530, 930)   # son couronnement et son cône
TOUR_A = (140, 290, 300, 560)        # même tour sur la vue de face (656 × 600)


def police(t):
    for p in ('/System/Library/Fonts/Supplemental/Arial.ttf', '/System/Library/Fonts/Helvetica.ttc'):
        if os.path.exists(p):
            return ImageFont.truetype(p, t)
    return ImageFont.load_default()


def hauteur(im, h):
    return im.resize((round(im.width * h / im.height), h), Image.LANCZOS)


def rangee(images, titres, h, f):
    ims = [hauteur(i.convert('RGB'), h) for i in images]
    out = Image.new('RGB', (sum(i.width for i in ims) + 10 * (len(ims) - 1), h + 34), FOND)
    d = ImageDraw.Draw(out)
    x = 0
    for im, ti in zip(ims, titres):
        out.paste(im, (x, 34))
        d.text((x + 6, 7), ti, fill=(220, 220, 230), font=f)
        x += im.width + 10
    return out


def pile(rangees):
    w = max(r.width for r in rangees)
    out = Image.new('RGB', (w, sum(r.height for r in rangees) + 12 * (len(rangees) - 1)), FOND)
    y = 0
    for r in rangees:
        out.paste(r, (0, y))
        y += r.height + 12
    return out


def iou():
    a = np.array(Image.open(os.path.join(E3, 'iou_temoin_a.png')))[..., 3] > 128
    b = np.array(Image.open(os.path.join(E3, 'iou_volumes_a.png')))[..., 3] > 128
    return float((a & b).sum() / max((a | b).sum(), 1))


def main():
    f = police(20)
    tq = Image.open(os.path.join(REF, 'trois_quarts.png'))
    r1 = rangee([tq.crop(TOUR_TQ), Image.open(os.path.join(E3, 'vue_300m.png'))],
                ['image (trois-quarts)', 'modèle à 300 m'], 900, f)
    r2 = rangee([tq.crop(COURONNE_TQ), Image.open(os.path.join(E3, 'vue_30m.png'))],
                ['image : couronnement', 'modèle à 30 m'], 700, f)
    r3 = rangee([Image.open(os.path.join(E3, 'vue_3m_baie.png')), Image.open(os.path.join(E3, 'vue_3m_pied.png'))],
                ['3 m : baie, appui enneigé, coulure', '3 m : pied du talus, mousse et lierre'], 520, f)
    pile([r1, r2, r3]).save(os.path.join(E3, 'planche_etape3.png'))
    va = Image.open(os.path.join(REF, 'vue_a.png'))
    dv = Image.open(os.path.join(E3, 'dans_volumes_a.png')).convert('RGBA')
    fond = Image.new('RGBA', dv.size, (32, 30, 42, 255))
    fond.alpha_composite(dv)
    zoom = tuple(2 * c for c in TOUR_A)
    r4 = rangee([va.crop(TOUR_A), fond.crop(zoom), fond], ['image (vue de face)', 'tour témoin', 'dans les volumes'],
                700, f)
    r4.save(os.path.join(E3, 'planche_volumes_a.png'))
    chemin = os.path.join(E3, 'mesures.json')
    mes = json.load(open(chemin))
    mes['iou_volumes_a'] = round(iou(), 3)
    json.dump(mes, open(chemin, 'w'), indent=1, ensure_ascii=False)
    print('PLANCHE3 iou_volumes_a', mes['iou_volumes_a'])


if __name__ == '__main__':
    main()
