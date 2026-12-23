"""Images du jeu, en WebP. python3 images_jeu.py <travaux> <public/modeles/navire>"""
import os
import sys

from PIL import Image

t, but = sys.argv[1:3]
for f in ('', 'decor-'):
    for nom, sortie, q, k in (('couleur', 'couleur', 88, 1), ('normale', 'relief', 88, 1), ('orm', 'masques', 86, 2)):  # masques : deux fois moins fins
        im = Image.open(f'{t}/{f}{nom}.png').convert('RGB')
        if nom == 'normale':  # le jeu attend le vert vers le bas de l'image
            r, v, b = im.split()
            im = Image.merge('RGB', (r, v.point(lambda x: 255 - x), b))
        if k > 1:
            im = im.resize((im.width // k, im.height // k), Image.BOX)
        im.save(f'{but}/{f}{sortie}.webp', quality=q, method=6)
tout = 0
for n in sorted(os.listdir(but)):
    p = os.path.getsize(f'{but}/{n}')
    tout += p
    print('JEU', n, round(p / 1024), 'Ko', Image.open(f'{but}/{n}').size if n.endswith('.webp') else '')
print('JEU total', round(tout / 1e6, 2), 'Mo sur 10', '' if tout <= 10e6 else 'TROP')
