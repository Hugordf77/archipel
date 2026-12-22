"""Chêne : couleur du feuillage et de l'écorce, image contre modèle (percentiles de luminosité). Usage : couleurs.py <ref> <dossier>"""
import sys
import numpy as np
from PIL import Image
from reference import vue, etiquettes, FEUILLE, ECORCE
import cotes as C

ref, dossier = sys.argv[1:3]
for v in ('face', 'profil_droit'):
    a = np.asarray(vue(ref, v, 60)).astype(float)
    b = np.asarray(Image.open(f'{dossier}/{v}.png').convert('RGB').resize((a.shape[1], a.shape[0]), Image.LANCZOS)).astype(float)
    for nom, k in (('feuillage', FEUILLE), ('écorce', ECORCE)):
        for qui, im in (('image ', a), ('modèle', b)):
            p = im[etiquettes(im) == k]
            l = p.mean(1)
            q = np.percentile(l, (10, 35, 65, 90))
            m = [p[l < q[0]], p[(l > q[0]) & (l < q[1])], p[(l > q[1]) & (l < q[2])], p[(l > q[2]) & (l < q[3])], p[l > q[3]]]
            print(v, nom, qui, ' '.join('#%02X%02X%02X' % tuple(int(c) for c in x.mean(0)) for x in m), 'part', round(len(p) / l.size / (im.shape[0] * im.shape[1]) * l.size, 3))
