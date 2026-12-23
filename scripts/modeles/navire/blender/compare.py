"""Référence et modèle côte à côte, silhouettes superposées. python3 compare.py <travaux> [e1|e3]"""
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as N

VUES = {'haut': ((120, 0, 800, 505), 'Trois quarts'), 'bas': ((10, 505, 815, 990), 'De côté'), 'face': ((1000, 0, 1310, 508), 'De face'), 'dos': ((1010, 512, 1300, 1012), 'De dos')}
F = lambda t: ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', t)


def main(t, e='e1'):
    pre, mot = e, {'e1': 'argile (Blender)', 'e3': 'navire (Blender)'}[e]
    ref = Image.open('docs/navires-medievaux/reference.webp').convert('RGB')
    a = np.asarray(ref).astype(int)
    lum = a.max(2)
    lignes = []
    for v, ((x0, y0, x1, y1), nom) in VUES.items():
        im = Image.open(f'{t}/{pre}-{v}.png').convert('RGBA')
        k = im.width / ref.width
        rgba = np.asarray(im.resize(ref.size, Image.LANCZOS))
        mod = Image.new('RGB', im.size)
        mod.paste(im, (0, 0), im)
        # silhouettes sans cordages (ouverture de 5 px) ni flammes
        op = lambda m: N.binary_opening(N.binary_closing(m, iterations=2), np.ones((5, 5)))
        c = np.s_[y0:y1, x0:x1]
        R, M = N.binary_fill_holes(op(lum > 26)[c]), N.binary_fill_holes(op(rgba[..., 3] > 127)[c])
        yh = {'haut': 300, 'bas': 797, 'face': 305, 'dos': 805}[v] - y0
        iou = lambda A, B: (A & B).sum() / (A | B).sum()
        e = np.full((*R.shape, 3), 12, np.uint8)
        e[R & M], e[R & ~M], e[M & ~R] = (205, 205, 205), (235, 60, 50), (60, 120, 245)
        print(f'{nom} : tout {iou(R, M):.2f}, coque et bas {iou(R[yh:], M[yh:]):.2f}')
        h = 760
        im = [ref.crop((x0, y0, x1, y1)).point(lambda q: min(255, int(q * 1.25 + 8))), mod.crop(tuple(int(q * k) for q in (x0, y0, x1, y1))), Image.fromarray(e)]
        im = [i.resize((round((x1 - x0) * h / (y1 - y0)), h), Image.LANCZOS) for i in im]
        o = Image.new('RGB', (sum(i.width for i in im) + 20, h + 44), (12, 12, 12))
        d, x = ImageDraw.Draw(o), 0
        for i, s in zip(im, (f'{nom} : référence', mot, 'silhouettes')):
            o.paste(i, (x, 44))
            d.text((x + 8, 22), s, font=F(22), fill='white', anchor='lm')
            x += i.width + 10
        lignes.append(o)
    b = Image.new('RGB', (lignes[2].width + lignes[3].width + 10, 804), (12, 12, 12))
    b.paste(lignes[2], (0, 0))
    b.paste(lignes[3], (lignes[2].width + 10, 0))
    l = [lignes[0], lignes[1], b]
    o = Image.new('RGB', (max(i.width for i in l), sum(i.height for i in l)), (12, 12, 12))
    y = 0
    for i in l:
        o.paste(i, (0, y))
        y += i.height
    o.save(f'{t}/{pre}-planche.png')
    print(o.size)


main(*sys.argv[1:])
