"""Étape 5 : teintes mesurées sur un rendu de la caméra a, comparées à l'image de référence.

Le château est détouré par sa silhouette (canal alpha de etape4/silhouette_a.png) ; la référence, sur fond noir, par
sa luminosité. Pierre et ardoise sont séparées par la teinte. Critères (PLAN.md, étape 5) : médianes dans des plages
fixées d'après l'image, et rien de plus sombre que les ombres de l'image (2e centile de la luminance du château ; voir #3d3049
plus bas).

python3 teintes5.py [rendu.png] -> TEINTES5 {json}
"""
import colorsys
import json
import os
import sys

import numpy as np
from PIL import Image

RACINE = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../..'))
CH = os.path.join(RACINE, 'captures/blender/chateau')
# plages (sRGB 0-255) autour des médianes de l'image : pierre 164, 123, 108 ; ardoise 72, 73, 98
PLAGES = {'pierre': ((150, 112, 94), (180, 138, 124)), 'ardoise': ((60, 60, 82), (92, 92, 122))}
PLANCHER = (61, 48, 73)  # #3d3049


def lum(c):
    c = np.asarray(c, float)
    return c[..., 0] * .2126 + c[..., 1] * .7152 + c[..., 2] * .0722


def classes(rgb):
    hsv = np.array([colorsys.rgb_to_hsv(*p) for p in rgb / 255.0])
    hu, s, v = hsv[:, 0], hsv[:, 1], hsv[:, 2]
    return {'pierre': ((hu < .12) | (hu > .95)) & (s > .12) & (s < .65) & (v > .3),
            'ardoise': (hu > .55) & (hu < .8) & (s > .06) & (v > .1) & (v < .65)}


def mesure(rgb):
    out = {}
    for nom, m in classes(rgb).items():
        q = rgb[m]
        out[nom] = {'part': round(float(m.mean()), 3), 'mediane': np.median(q, 0).round().tolist(),
                    'p10': np.percentile(q, 10, 0).round().tolist(), 'p90': np.percentile(q, 90, 0).round().tolist()}
    out['luminance_p2'] = round(float(np.percentile(lum(rgb), 2)), 1)
    return out


def main():
    rendu = sys.argv[1] if len(sys.argv) > 1 else os.path.join(CH, 'etape4/rendu_a.png')
    ref = np.asarray(Image.open(os.path.join(CH, 'reference/vue_a.png')).convert('RGB')).astype(float)
    r_ref = ref[lum(ref) > 18][::2]
    im = Image.open(rendu).convert('RGB')
    sil = Image.open(os.path.join(CH, 'etape4/silhouette_a.png')).convert('RGBA').resize(im.size, Image.NEAREST)
    masque = np.asarray(sil)[..., 3] > 128
    r = np.asarray(im).astype(float)[masque][::4]
    res = {'image': mesure(r_ref), 'rendu': mesure(r)}
    for nom, (lo, hi) in PLAGES.items():
        med = np.array(res['rendu'][nom]['mediane'])
        res['rendu'][nom]['plage'] = [lo, hi]
        res['rendu'][nom]['ok'] = bool(np.all(med >= lo) and np.all(med <= hi))
    # #3d3049 (luminance 52,6) est plus clair que les ombres de l'image elle-même (2e centile vers 30) : le plancher
    # retenu est donc « pas plus sombre que les ombres de l'image » ; #3d3049 reste donné pour mémoire
    res['plancher'] = {'image_p2': res['image']['luminance_p2'], 'rendu_p2': res['rendu']['luminance_p2'],
                       '3d3049': round(float(lum(PLANCHER)), 1),
                       'ok': bool(res['rendu']['luminance_p2'] >= res['image']['luminance_p2'])}
    print('TEINTES5', json.dumps(res, ensure_ascii=False))


if __name__ == '__main__':
    main()
