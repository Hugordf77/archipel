"""Découpe et agrandit : blender -b --python decoupe.py -- image sortie x y largeur hauteur hauteur_finale (origine en haut à gauche)."""
import sys

import bpy
import numpy as np

a = sys.argv[sys.argv.index("--") + 1:]
im = bpy.data.images.load(a[0])
W, H = im.size
p = np.empty(W * H * 4, np.float32)
im.pixels.foreach_get(p)
p = p.reshape(H, W, 4)[::-1]
for k in range(1, len(a), 6):
    s, (x, y, w, h, hf) = a[k], map(int, a[k + 1:k + 6])
    q = p[y:y + h, x:x + w][::-1]
    o = bpy.data.images.new("o", q.shape[1], q.shape[0])
    o.pixels.foreach_set(q.ravel())
    o.scale(round(q.shape[1] * hf / q.shape[0]), hf)
    o.filepath_raw, o.file_format = s, "PNG"
    o.save()
