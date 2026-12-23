"""Étape 3 : planches des quatre vues et des quatre gros plans. python3 planche3.py <travaux>"""
import sys

from PIL import Image, ImageDraw, ImageFont

t = sys.argv[1]
F = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', 26)
V = [('proue', 'Proue et dragon'), ('poupe', 'Château arrière et lanternes'), ('pont', 'Pont, escaliers, barre'), ('mature', 'Grand mât, haubans, dos de la voile')]
o = Image.new('RGB', (2010, 1700), (14, 14, 14))
d = ImageDraw.Draw(o)
for i, (n, s) in enumerate(V):
    x, y = i % 2 * 1010, i // 2 * 850
    o.paste(Image.open(f'{t}/e3-{n}.png').convert('RGB'), (x, y + 44))
    d.text((x + 8, y + 22), s + ' (Blender)', font=F, fill='white', anchor='lm')
o.save('captures/navires-e3-details.jpg', quality=90)
p = Image.open(f'{t}/e3-planche.png').convert('RGB')
p.save('captures/navires-e3-vues.jpg', quality=88)
