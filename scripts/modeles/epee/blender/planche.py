"""Assemble les gros plans d'une étape sur fond gris. Usage : python3 planche.py <dossier> <sortie.png> <colonnes> <nom> [nom ...]"""
import sys

from PIL import Image

dos, sortie, n, noms = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4:]
im = [Image.open(f"{dos}/{v}.png").convert("RGBA") for v in noms]
w, h = im[0].size
p = Image.new("RGB", (w * n, h * -(-len(im) // n)), (66, 68, 71))
for i, v in enumerate(im):
    p.paste(v, (w * (i % n), h * (i // n)), v.split()[3])
p.save(sortie)
