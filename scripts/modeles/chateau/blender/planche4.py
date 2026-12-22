"""Château, étape 4 : IoU des silhouettes du château assemblé et planches (sans Blender).

Usage : python3 planche4.py. Lit etape4/silhouette_<vue>.png (caméras calées de l'étape 1), etape4/rendu_<vue>.png et
les rendus des volumes (etape1/rendu_<vue>.png). Ajoute à etape4/mesures.json, par vue, l'IoU contre l'image (seuils de
l'étape 1 : a 0,92, b, c et d 0,85) et contre les volumes calés ; écrit etape4/planche_etape4.png (par vue : image |
château | écarts ; rouge : image seule, bleu : château seul, au-dessus de la ligne des pieds de murs).
"""
import json
import os
import sys

import numpy as np
from PIL import Image

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
import calage as C  # noqa: E402
import compare as K  # noqa: E402

E4 = os.path.join(os.path.dirname(C.SORTIE), 'etape4')


def masque(chemin, v):
    m = np.asarray(Image.open(chemin).convert('RGBA'))[..., 3] > 127
    m[C.VUES[v][1]:] = False
    return m


def main():
    mes = json.load(open(os.path.join(E4, 'mesures.json')))
    mes['iou'] = {}
    lignes = []
    for v in C.VUES:
        t = C.cible(v)
        m = masque(os.path.join(E4, 'silhouette_%s.png' % v), v)
        vol = masque(os.path.join(C.SORTIE, 'rendu_%s.png' % v), v)
        iou = float((m & t).sum() / (m | t).sum())
        iou_v = float((m & vol).sum() / (m | vol).sum())
        mes['iou'][v] = {'image': round(iou, 4), 'seuil': K.SEUILS[v], 'ok': iou >= K.SEUILS[v], 'volumes': round(iou_v, 4)}
        ref = np.asarray(Image.open(os.path.join(C.REF, 'vue_%s.png' % v)).convert('RGB'))[:599].copy()
        mod = np.asarray(Image.open(os.path.join(E4, 'rendu_%s.png' % v)).convert('RGB')
                         .resize(t.shape[::-1], Image.LANCZOS))[:599].copy()
        e = np.zeros(t.shape + (3,), np.uint8)
        e[t & m] = (200, 200, 200)
        e[t & ~m] = (230, 40, 40)
        e[m & ~t] = (40, 90, 240)
        e = e[:599].copy()
        for im in (ref, mod, e):
            im[C.VUES[v][1]] = (255, 220, 0)
        lignes.append(np.hstack([ref, mod, e]))
    json.dump(mes, open(os.path.join(E4, 'mesures.json'), 'w'), indent=1, ensure_ascii=False)
    Image.fromarray(np.vstack(lignes)).save(os.path.join(E4, 'planche_etape4.png'))
    print('PLANCHE4', json.dumps(mes['iou'], ensure_ascii=False))


if __name__ == '__main__':
    main()
