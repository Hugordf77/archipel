"""Château, étape 1 : compare les rendus Blender des volumes à la référence (sans Blender).

Usage : python3 compare.py. Lit etape1/rendu_<vue>.png, écrit etape1/mesures.json et etape1/planche_etape1.png
(par vue : image | modèle | écarts ; rouge : image seule, bleu : modèle seul, au-dessus de la ligne des pieds de murs).
"""
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import calage as C  # noqa: E402

SEUILS = {'a': .92, 'b': .85, 'c': .85, 'd': .85}


def main():
    d = json.load(open(os.path.join(C.SORTIE, 'calage.json')))
    mes, lignes = {}, []
    for v in C.VUES:
        t = C.cible(v)
        rgba = np.asarray(Image.open(os.path.join(C.SORTIE, f'rendu_{v}.png')).convert('RGBA'))
        m = rgba[..., 3] > 127
        m[C.VUES[v][1]:] = False
        iou = float((m & t).sum() / (m | t).sum())
        mes[v] = {'iou': round(iou, 4), 'seuil': SEUILS[v], 'ok': iou >= SEUILS[v]}
        ref = np.asarray(Image.open(os.path.join(C.REF, f'vue_{v}.png')).convert('RGB'))[:599].copy()
        mod = rgba[..., :3].astype(float) * (rgba[..., 3:] / 255.)
        mod = mod.astype(np.uint8)[:599].copy()
        e = np.zeros(t.shape + (3,), np.uint8)
        e[t & m] = (200, 200, 200)
        e[t & ~m] = (230, 40, 40)
        e[m & ~t] = (40, 90, 240)
        for im in (ref, mod, e[:599]):
            im[C.VUES[v][1]] = (255, 220, 0)
        lignes.append(np.hstack([ref, mod, e[:599]]))
    mes['reperes_vue_a'] = d['reperes_a'] | {'ok': d['reperes_a']['moyenne_px'] <= 4 and d['reperes_a']['max_px'] <= 10}
    json.dump(mes, open(os.path.join(C.SORTIE, 'mesures.json'), 'w'), indent=1, ensure_ascii=False)
    Image.fromarray(np.vstack(lignes)).save(os.path.join(C.SORTIE, 'planche_etape1.png'))
    print(json.dumps(mes, ensure_ascii=False))


if __name__ == '__main__':
    main()
