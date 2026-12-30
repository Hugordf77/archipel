# python3 murs.py <dossier> : carte des murs de la capitale (murs.bin), et preuve qu'on marche du pré au palais
import numpy as np, sys, json, gzip, os
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components, dijkstra
D = sys.argv[1]; B = np.load(D + '/brut.npz'); top, solg, u0, n0, x0, z0 = [B[k] for k in ('top', 'solg', 'u0', 'n0', 'x0', 'z0')]; h, w = top.shape
gx, gz = np.meshgrid(np.arange(w) * .5 + u0, np.arange(h) * .5 + n0); a, b = gx - x0, gz - z0; vide = np.isnan(solg); plein = solg.copy(); idx = nd.distance_transform_edt(vide, return_distances=False, return_indices=True); plein = solg[tuple(idx)]
s = nd.map_coordinates(plein, [b.ravel(), a.ravel()], order=1, mode='nearest').reshape(h, w); dehors = nd.map_coordinates(vide.astype(float), [b.ravel(), a.ravel()], order=0, mode='constant', cval=1).reshape(h, w) > .5
# un mur dépasse le sol de plus de 50 cm ; le sol sert de repère par le plus haut des points voisins (bord d'une terrasse)
haut_sol = nd.maximum_filter(np.where(dehors, -1e9, s), 3); mur = ~np.isnan(top) & (np.nan_to_num(top, nan=-1e9) - haut_sol > .5) & ~dehors
mur = nd.binary_closing(mur, iterations=1) | mur; d = nd.distance_transform_edt(~mur) * .5 - nd.distance_transform_edt(mur) * .5; d = d - np.sign(d) * .25
haut = nd.maximum_filter(np.where(mur, top, -1e9), 5); base = -500.
with gzip.open(D + '/murs.bin', 'wb', 9) as f: f.write(json.dumps(dict(x0=int(u0), z0=int(n0), w=w, h=h, pas=.5, base=base, unite=.02)).encode().ljust(256)); f.write(np.clip(np.round(d * 10), -120, 120).astype('i1').tobytes()); f.write(b'\0' * (-(w * h) % 2)); f.write(np.where(haut < -1e8, 0, np.round((haut - base) / .02)).astype('<u2').tobytes())
# marche : cases libres reliées si la pente passe (1,45, navigation.js canStand)
libre = (d > .32) & ~dehors; num = np.arange(h * w).reshape(h, w); E = []
for dj, di in ((0, 1), (1, 0), (1, 1), (1, -1)):
    A = np.s_[0:h - dj, max(0, -di):w - max(0, di)]; Q = np.s_[dj:h, max(0, di):w - max(0, -di)]; ok = libre[A] & libre[Q] & (abs(s[A] - s[Q]) < 1.4 * .5 * np.hypot(dj, di)); E.append(np.c_[num[A][ok], num[Q][ok]])
E = np.concatenate(E); G = coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (h * w, h * w)); n, l = connected_components(G, False); l = l.reshape(h, w); sz = np.bincount(l[libre], minlength=n); g = sz.argmax(); print('cases libres', libre.sum(), 'plus grand morceau', sz[g], 'hauteurs atteintes', s[l == g].min().round(1), s[l == g].max().round(1))
Z0 = float(sys.argv[2]); H = np.cumsum([14, 22, 25, 28, 31, 36]) + Z0
for k, y in enumerate(H): m = libre & (abs(s - y) < .3); print('terrasse', k + 1, round(y, 1), 'libre m²', m.sum() // 4, 'atteinte', round((m & (l == g)).sum() / max(m.sum(), 1), 3))
from PIL import Image
im = np.zeros((h, w, 3), 'u1') + 40; im[~dehors] = 90; im[libre & (l != g)] = (200, 60, 50); im[l == g] = np.stack([60 + 0 * s, 90 + s * .8, 200 - s * .7], -1).clip(0, 255)[l == g].astype('u1'); im[mur] = 235; Image.fromarray(im).save(D + '/plan.png')
print({f: os.path.getsize(D + '/' + f) // 1024 for f in os.listdir(D)})
