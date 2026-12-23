"""Étape 4 : planche des trois navires et des trois niveaux. python3 planche4.py <travaux>"""
import sys

from PIL import Image, ImageDraw, ImageFont

t = sys.argv[1] + '/e4-'
F = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', 24)
I = lambda n: Image.open(t + n + '.png').convert('RGB')


def planche(lignes, L, sortie):
    r = []
    for l in lignes:
        w = (L - 10 * (len(l) - 1)) // len(l)
        r.append([(x.resize((w, x.height * w // x.width), Image.LANCZOS), s) for x, s in l])
    o = Image.new('RGB', (L, sum(l[0][0].height + 40 for l in r)), (14, 14, 14))
    d, y = ImageDraw.Draw(o), 0
    for l in r:
        x = 0
        for im, s in l:
            d.text((x + 8, y + 20), s + ' (Blender)', font=F, fill='white', anchor='lm')
            o.paste(im, (x, y + 40))
            x += im.width + 10
        y += l[0][0].height + 40
    o.save(sortie, quality=89)


def taille_reelle(n):
    im = I(n)
    l, h = im.width // 6, im.height // 6
    return im.crop((im.width // 2 - l // 2, im.height // 2 - h // 2 - 20, im.width // 2 + l // 2, im.height // 2 + h // 2 - 20)).resize((l * 3, h * 3), Image.NEAREST)


planche([[(I('flotte'), 'Lion, voiles gonflées, bois neuf ; fleur de lys, voiles à demi roulées, bois sombre ; toile nue, voiles serrées, bois usé')],
         [(I('gros-roulee'), 'Voiles à demi roulées'), (I('gros-serree'), 'Voiles serrées au mouillage')]], 2000, 'captures/navires-e4-trois-navires.jpg')
planche([[(I('niv-pres-0'), 'À 60 m : version de près'), (I('niv-pres-1'), 'À 60 m : version moyenne')],
         [(I('niv-loin-1'), 'À 250 m, au zoom : version moyenne'), (I('niv-loin-2'), 'À 250 m, au zoom : version lointaine')],
         [(taille_reelle('vrai-loin-1'), 'À 250 m, pixels de l’écran grossis 3 fois : moyenne'), (taille_reelle('vrai-loin-2'), 'Même chose : lointaine')]], 1600, 'captures/navires-e4-niveaux.jpg')
