"""Étape 2 : planche de la pièce témoin aux trois distances. python3 planche2.py <travaux>"""
import sys

from PIL import Image, ImageDraw, ImageFont

t = sys.argv[1]
F = lambda k: ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', k)
I = lambda n: Image.open(f'{t}/e2-{n}.png').convert('RGB')
o = Image.new('RGB', (2720, 1900), (14, 14, 14))
d = ImageDraw.Draw(o)


def pose(im, x, y, txt):
    o.paste(im, (x, y + 44))
    d.text((x + 6, y + 22), txt, font=F(26), fill='white', anchor='lm')


pose(I('pres'), 0, 0, 'De près, à 4 m : fenêtre et ceinture (Blender)')
pose(I('pres-sabord'), 910, 0, 'De près, à 4 m : les deux sabords (Blender)')
pose(I('pres-lanterne'), 1820, 0, 'De près : lanterne (Blender)')
pose(I('moyen'), 0, 950, 'Moyen, à 13 m, avec un enfant de 1,3 m (Blender)')
l = I('loin')
pose(l, 910, 950, 'Loin, à 40 m (Blender)')
pose(l.crop((330, 280, 570, 640)).resize((600, 900), Image.LANCZOS), 1820, 950, 'Loin, agrandi 2,5 fois')
d.text((2430, 60), 'Textures et finesse', font=F(24), fill=(200, 200, 200))
d.text((2430, 92), 'prévues pour le jeu,', font=F(24), fill=(200, 200, 200))
d.text((2430, 124), 'pas encore vues dedans.', font=F(24), fill=(200, 200, 200))
o.save('captures/navires-e2-planche.jpg', quality=90)
