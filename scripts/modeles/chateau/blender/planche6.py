"""Château, étape 6 : planches de présentation (sans Blender).

Usage : python3 planche6.py. Lit reference/vue_<a..d>.png et reference/trois_quarts.png, et les rendus de etape6/.
Écrit etape6/planche_etape6.png (une ligne par vue : image | rendu, puis le trois-quarts) et
etape6/planche_etape6_details.png (nuit et trois gros plans).
"""
import os

from PIL import Image, ImageDraw

ICI = os.path.dirname(os.path.abspath(__file__))
CH = os.path.abspath(os.path.join(ICI, '../../../../captures/blender/chateau'))
E6 = os.path.join(CH, 'etape6')
REF = os.path.join(CH, 'reference')
FOND = (12, 12, 14)


def hauteur(im, h):
    return im.resize((round(im.width * h / im.height), h), Image.LANCZOS)


def ligne(images, h, marge=12):
    ims = [hauteur(i, h) for i in images]
    out = Image.new('RGB', (sum(i.width for i in ims) + marge * (len(ims) + 1), h + 2 * marge), FOND)
    x = marge
    for i in ims:
        out.paste(i, (x, marge))
        x += i.width + marge
    return out


def empile(lignes, titre):
    w = max(l_.width for l_ in lignes)
    h = sum(l_.height for l_ in lignes) + 40
    out = Image.new('RGB', (w, h), FOND)
    ImageDraw.Draw(out).text((14, 12), titre, fill=(225, 210, 190))
    y = 40
    for l_ in lignes:
        out.paste(l_, ((w - l_.width) // 2, y))
        y += l_.height
    return out


def ouvre(*p):
    return Image.open(os.path.join(*p)).convert('RGB')


def main():
    lignes = [ligne([ouvre(REF, 'vue_%s.png' % v), ouvre(E6, 'rendu_%s.png' % v)], 600) for v in 'abcd']
    lignes.append(ligne([ouvre(REF, 'trois_quarts.png'), ouvre(E6, 'trois_quarts.png')], 900))
    empile(lignes, 'Chateau du Sommet givre - etape 6 : image | rendu (cameras calees, lumiere doree rasante)').save(
        os.path.join(E6, 'planche_etape6.png'))
    det = [ligne([ouvre(E6, 'nuit_a.png'), ouvre(E6, 'gros_plan_portail.png')], 700),
           ligne([ouvre(E6, 'gros_plan_logis.png'), ouvre(E6, 'gros_plan_fleche.png')], 900)]
    empile(det, 'Chateau du Sommet givre - etape 6 : nuit, portail, logis, sommet de la fleche').save(
        os.path.join(E6, 'planche_etape6_details.png'))
    print('PLANCHE6 ok')


if __name__ == '__main__':
    main()
