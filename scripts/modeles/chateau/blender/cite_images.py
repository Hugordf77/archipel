"""Images du jeu, en WebP, à partir de f0.npz et f1.npz. python3 cite_images.py <travaux> <public/modeles/cite>"""
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

t, but = sys.argv[1:3]
os.makedirs(but, exist_ok=True)
srvb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, None) ** (1 / 2.4) - .055)
img = lambda a: Image.fromarray(np.round(np.clip(a, 0, 1) * 255).astype(np.uint8))
tout = 0
for i in (0, 1):
    f = {k: v.astype('f4') for k, v in np.load(f'{t}/f{i}.npz').items()}
    n = f['nor'] / np.maximum(np.linalg.norm(f['nor'], axis=-1, keepdims=True), 1e-4)
    occ = np.asarray(img(f['occ']).filter(ImageFilter.GaussianBlur(1.0)), 'f4') / 255
    e = f['emi'] / 2.4
    e *= 1 / np.maximum(1, e.max(-1, keepdims=True))
    for nom, a, q, k in (('couleur', srvb(f['coul']), 88, 1), ('relief', np.stack([n[..., 0], -n[..., 1], n[..., 2]], -1) * .5 + .5, 88, 1),
                         ('masques', np.stack([occ, f['rug'], f['met']], -1), 86, 2), ('lueur', srvb(e), 84, 2)):
        if nom == 'lueur' and i == 0:
            continue
        im = img(a)
        if k > 1:
            im = im.resize((im.width // k, im.height // k), Image.BOX)
        p = f'{but}/{nom}{i}.webp'
        im.save(p, quality=q, method=6)
        tout += os.path.getsize(p)
        print('IMAGE', nom, i, im.size, os.path.getsize(p) // 1024, 'Ko')
print('IMAGE total', round(tout / 1e6, 2), 'Mo')
