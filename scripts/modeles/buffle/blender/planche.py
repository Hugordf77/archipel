"""Assemble des images côte à côte : blender -b --python planche.py -- sortie.png hauteur image1 image2 …"""
import sys

import bpy
import numpy as np

a = sys.argv[sys.argv.index("--") + 1:]
h, l = int(a[1]), []
for f in a[2:]:
    im = bpy.data.images.load(f.lstrip())
    im.scale(max(1, round(im.size[0] * h / im.size[1])), h)
    p = np.empty(len(im.pixels), np.float32)
    im.pixels.foreach_get(p)
    l.append(p.reshape(h, -1, 4))
p = np.concatenate(l, 1)
im = bpy.data.images.new("p", p.shape[1], h)
im.pixels.foreach_set(p.ravel())
im.filepath_raw, im.file_format = a[0], "PNG"
im.save()
