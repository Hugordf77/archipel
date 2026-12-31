#!/usr/bin/env python3
"""Allège les images du jeu construit pour Android (python3 scripts/android/alleger.py <dossier dist>).

Une image se décode en largeur × hauteur × 4 octets, quel que soit le poids du fichier : 2 Go au total en pleine
taille, et Android arrête le jeu. Côté borné à 1024 px (quatre fois moins de mémoire) dans les modèles .glb et les
images seules ; les piles de couches de textures/matieres (1024 × n·1024) sont divisées par deux d'un bloc, toutes
ensemble. Ne touche jamais public/ : seulement la copie donnée. Demande Pillow.
"""
import io
import json
import os
import struct
import sys
from concurrent.futures import ProcessPoolExecutor

from PIL import Image

COTE = 1024
# grilles d'images de taille exacte, découpées au pixel par le jeu (world/env/rides.js)
INTACT = ('textures/eau/rides.webp', 'textures/eau/taches.webp')
GENRES = {'.webp': 'WEBP', '.jpg': 'JPEG', '.jpeg': 'JPEG', '.png': 'PNG'}


def voulue(w, h, pile):
    if pile:
        return w // 2, h // 2
    k = min(1, COTE / max(w, h))
    return max(1, round(w * k)), max(1, round(h * k))


def reduire(octets, genre, pile=False):
    """Image réduite (octets), ou None si elle est déjà assez petite."""
    im = Image.open(io.BytesIO(octets))
    taille = voulue(*im.size, pile)
    if taille == im.size:
        return None
    if im.mode == 'P':
        im = im.convert('RGBA' if 'transparency' in im.info else 'RGB')
    if pile:  # couche par couche : la réduction ne mêle pas deux matières voisines
        w, n = im.size[0], im.size[1] // im.size[0]
        sortie = Image.new(im.mode, taille)
        for i in range(n):
            sortie.paste(im.crop((0, i * w, w, (i + 1) * w)).resize((w // 2, w // 2), Image.LANCZOS), (0, i * w // 2))
    elif im.mode == 'RGBA':  # canaux séparés : la couleur sous l'alpha nul (rugosité, creux) ne noircit pas
        sortie = Image.merge('RGBA', [c.resize(taille, Image.LANCZOS) for c in im.split()])
    else:
        sortie = im.resize(taille, Image.LANCZOS)
    f = io.BytesIO()
    if genre == 'WEBP':
        sortie.save(f, genre, quality=90, method=4, exact=True)
    elif genre == 'JPEG':
        sortie.save(f, genre, quality=92, subsampling=0)
    else:
        sortie.save(f, genre, optimize=True)
    return f.getvalue()


def glb(octets):
    n, = struct.unpack('<I', octets[12:16])
    j = json.loads(octets[20:20 + n])
    debut = 20 + n + 8
    nb, = struct.unpack('<I', octets[20 + n:24 + n])
    bin_ = octets[debut:debut + nb]
    images = {i['bufferView']: i for i in j.get('images', []) if 'bufferView' in i}
    sortie, change = bytearray(), False
    for k, v in enumerate(j.get('bufferViews', [])):
        o = v.get('byteOffset', 0)
        d = bin_[o:o + v['byteLength']]
        if k in images:
            r = reduire(d, {'image/webp': 'WEBP', 'image/jpeg': 'JPEG', 'image/png': 'PNG'}[images[k]['mimeType']])
            if r:
                d, change = r, True
        sortie += b'\0' * (-len(sortie) % 4)
        v['byteOffset'], v['byteLength'] = len(sortie), len(d)
        sortie += d
    if not change:
        return None
    sortie += b'\0' * (-len(sortie) % 4)
    j['buffers'][0]['byteLength'] = len(sortie)
    t = json.dumps(j, separators=(',', ':'), ensure_ascii=False).encode()
    t += b' ' * (-len(t) % 4)
    return (struct.pack('<III', 0x46546C67, 2, 28 + len(t) + len(sortie)) + struct.pack('<II', len(t), 0x4E4F534A) + t
            + struct.pack('<II', len(sortie), 0x004E4942) + bytes(sortie))


def traiter(arg):
    racine, nom = arg
    chemin = os.path.join(racine, nom)
    ext = os.path.splitext(nom)[1].lower()
    with open(chemin, 'rb') as f:
        avant = f.read()
    if ext == '.glb':
        apres = glb(avant)
    else:
        w, h = Image.open(io.BytesIO(avant)).size
        pile = nom.startswith('textures/matieres/') and h > w and h % w == 0 and w >= 1024
        apres = reduire(avant, GENRES[ext], pile)
    if apres is None:
        return 0, 0, 0
    with open(chemin, 'wb') as f:
        f.write(apres)
    return 1, len(avant), len(apres)


def main():
    racine = os.path.abspath(sys.argv[1])
    if not os.path.exists(os.path.join(racine, 'index.html')) or os.path.basename(racine) == 'public':
        sys.exit('dossier du jeu construit attendu (dist)')
    noms = []
    for d, _, fs in os.walk(racine):
        for f in fs:
            nom = os.path.relpath(os.path.join(d, f), racine).replace(os.sep, '/')
            if os.path.splitext(f)[1].lower() in (*GENRES, '.glb') and nom not in INTACT:
                noms.append((racine, nom))
    with ProcessPoolExecutor(max_workers=min(4, os.cpu_count() or 1)) as p:
        r = list(p.map(traiter, sorted(noms)))
    print(f'{sum(x[0] for x in r)} fichiers allégés sur {len(noms)} : '
          f'{sum(x[1] for x in r) / 1e6:.0f} Mo -> {sum(x[2] for x in r) / 1e6:.0f} Mo')


if __name__ == '__main__':
    main()
