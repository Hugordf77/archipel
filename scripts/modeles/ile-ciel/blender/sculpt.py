# Sculpture en volume d'une île céleste : python3 sculpt.py <type> → <type>.npz (champ, terrain, eau)
import sys, time, numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
t0 = time.time(); dit = lambda *a: print(f'{time.time()-t0:5.1f}s', *a, flush=True)
# lobes du contour (x, y, rx, ry) ; cimes (x, y, soulèvement, rayon) ; racines pareil ; trous (arches) : (x, y, z, rx, ry, rz)
TYPES = dict(
 maitresse=dict(g=11, pas=2.1, boite=(-400, 390, -290, 300, -430, 400), lobes=[(-40, 30, 230, 170), (170, 60, 150, 130), (-245, -40, 128, 92), (60, -120, 170, 80), (285, -20, 75, 60), (-120, 150, 150, 90)],
   cimes=[(85, 130, 1.0, 88), (130, 50, .34, 66), (-45, 150, .55, 74), (200, 120, .52, 62), (-160, 110, .24, 80), (0, 60, .16, 100)], hc=318, racines=[(60, 20, 1, 105), (-130, 30, .50, 60), (-305, -30, 1.25, 50), (190, 10, .42, 60), (30, -70, .4, 50)], hr=265, falaise=(55, 125), bruit=46,
   trous=[(-222, -45, -122, 30, 170, 74), (-206, -45, -196, 40, 170, 70), (-236, -45, -72, 18, 170, 30)], plats=[(-62, -84, 46, 12), (112, -112, 30, 6)], pente=(.035, .10)),
 aiguille=dict(g=23, pas=1.5, boite=(-120, 120, -110, 110, -230, 190), lobes=[(0, 0, 62, 50), (40, 20, 42, 34), (-46, -12, 34, 26)], cimes=[(6, 14, 1, 42), (42, 24, .5, 24)], hc=140, racines=[(0, 4, 1, 40), (36, 10, .5, 22)], hr=150, falaise=(26, 58), bruit=20, trous=[], plats=[], pente=(-.08, 0)),
 dalle=dict(g=37, pas=1.8, boite=(-190, 190, -130, 130, -170, 100), lobes=[(-40, 0, 100, 62), (70, 14, 78, 50), (130, -10, 36, 30), (-120, 20, 40, 40)], cimes=[(80, 40, .8, 44), (-60, 30, .3, 50)], hc=62, racines=[(-50, 0, 1, 44), (60, 0, .7, 50), (120, 0, .4, 24)], hr=92, falaise=(20, 46), bruit=26, trous=[(98, 0, -34, 20, 100, 19)], plats=[], pente=(.13, -.04)),
 arche=dict(g=41, pas=1.8, boite=(-200, 200, -110, 110, -210, 170), lobes=[(-108, 0, 62, 52), (112, 6, 66, 56), (0, 0, 130, 40)], cimes=[(-112, 10, .9, 44), (110, 16, 1, 48), (0, 4, .55, 80)], hc=105, racines=[(-108, 0, 1, 40), (112, 4, 1, 44)], hr=128, falaise=(24, 48), bruit=16, trous=[(2, 0, -122, 60, 160, 104)], plats=[], pente=(0, -.03)),
 grappe=dict(g=59, pas=1.6, boite=(-140, 140, -120, 120, -230, 110), lobes=[(0, 0, 78, 60), (-54, 26, 46, 40), (50, -22, 44, 38)], cimes=[(-30, 24, .7, 40), (34, 26, .5, 30)], hc=66, racines=[(-30, 0, 1, 26), (24, -10, .85, 24), (54, 10, .5, 18), (-62, 24, .6, 18), (0, 30, .7, 20)], hr=175, falaise=(18, 40), bruit=22, trous=[], plats=[], pente=(.04, .05)),
)
TYPES['cite'] = dict(g=71, pas=2.1, boite=(-370, 380, -290, 300, -430, 260), lobes=[(0, 25, 262, 205), (190, 60, 130, 110), (-215, -10, 100, 90), (70, -120, 130, 80)], cimes=[(0, 25, .3, 200)], hc=20,
   racines=[(-50, 40, 1, 115), (130, 20, .8, 80), (-220, 0, .75, 52), (255, 40, .55, 44), (40, -90, .5, 50)], hr=250, falaise=(50, 110), bruit=44, trous=[(-172, 0, -178, 24, 200, 72)], plats=[], pente=(0, 0), cite='cite')
TYPES['cite2'] = dict(g=83, pas=1.7, boite=(-180, 180, -150, 160, -330, 190), lobes=[(0, 8, 118, 96), (70, 20, 60, 50), (-76, -10, 50, 44)], cimes=[(0, 8, .3, 90)], hc=10, racines=[(0, 10, 1, 46), (56, 14, .6, 26), (-66, 0, .5, 24)], hr=240, falaise=(26, 56), bruit=24, trous=[], plats=[], pente=(0, 0), cite='cite2')
for base in ('aiguille', 'dalle', 'arche', 'grappe'):  # variantes : lobes déplacés et étirés, hauteurs changées, parfois en miroir
    for v in (2, 3):
        q = np.random.default_rng(hash_ := sum(map(ord, base)) * v); B0 = TYPES[base]; m = -1 if v == 2 else 1; e1, e2, e3 = q.uniform(.8, 1.3), q.uniform(.8, 1.2), q.uniform(.75, 1.4); D2 = dict(B0, g=B0['g'] + 100 * v)
        D2['boite'] = (-abs(B0['boite'][0]) * 1.4, abs(B0['boite'][1]) * 1.4, B0['boite'][2] * 1.3, B0['boite'][3] * 1.3, B0['boite'][4] * 1.35, B0['boite'][5] * 1.45)
        D2['lobes'] = [(m * x * e1 + q.uniform(-12, 12), y + q.uniform(-9, 9), a * e1 * q.uniform(.85, 1.15), b_ * q.uniform(.85, 1.15)) for x, y, a, b_ in B0['lobes']]
        for n_ in ('cimes', 'racines'): D2[n_] = [(m * x * e1 + q.uniform(-10, 10), y, u * q.uniform(.6, 1.2), r * q.uniform(.8, 1.2)) for x, y, u, r in B0[n_]]
        D2.update(hc=B0['hc'] * e2, hr=B0['hr'] * e3, trous=[(m * a * e1, b_, c_, rx * min(e1, 1), ry, rz) for a, b_, c_, rx, ry, rz in B0['trous']], pente=(m * B0['pente'][0], B0['pente'][1])); TYPES[base + str(v)] = D2
nom = sys.argv[1]; K = TYPES[nom]; p = K['pas']; rng = np.random.default_rng(K['g'])
x0, x1, y0, y1, z0, z1 = K['boite']; X, Y, Z = np.arange(x0, x1, p, 'f4'), np.arange(y0, y1, p, 'f4'), np.arange(z0, z1, p, 'f4'); sh = (len(X), len(Y), len(Z)); s2 = sh[:2]
def b(shape, maille, ordre=3):
    # bruit lisse en [-1, 1] environ, maille en m par axe
    m = np.broadcast_to(maille, len(shape)); n = [max(2, int(np.ceil(s * p / k)) + 3) for s, k in zip(shape, m)]; g = rng.uniform(-1, 1, n).astype('f4')
    c = [np.arange(s, dtype='f4') * p / k + 1 for s, k in zip(shape, m)]
    for ax, cc in enumerate(c):  # interpolation axe par axe (Catmull-Rom)
        i = np.floor(cc).astype(int); f = cc - i; w = [(-.5 * f + f * f - .5 * f ** 3), (1 - 2.5 * f * f + 1.5 * f ** 3), (.5 * f + 2 * f * f - 1.5 * f ** 3), (-.5 * f * f + .5 * f ** 3)]; g = np.moveaxis(g, ax, -1); N = g.shape[-1]
        g = sum(g[..., np.clip(i + k - 1, 0, N - 1)] * w[k].astype('f4') for k in range(4)); g = np.moveaxis(g, -1, ax)
    return g
def fb(shape, maille, n=4, crete=False):
    s, a, t = 0, 1., 0; maille = np.array(np.broadcast_to(maille, len(shape)), float)
    for k in range(n):
        if maille.min() / 2 ** k < p * 1.3 and k: break
        v = b(shape, maille / 2 ** k); s = s + a * ((1 - 2.4 * np.abs(v)) if crete else v); t += a; a *= .52
    return s / t
sm = lambda a, c, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (c - a), 0, 1))
XX, YY = np.meshgrid(X, Y, indexing='ij'); e = K['bruit']
wx, wy = XX + e * .8 * fb(s2, e * 3), YY + e * .8 * fb(s2, e * 3)
c = np.min([(np.hypot((wx - a) / rx, (wy - bb) / ry) - 1) * min(rx, ry) for a, bb, rx, ry in K['lobes']], 0) + e * .75 * fb(s2, e * 1.5, 5)
masque = c < 0; l, n = nd.label(masque); masque = l == 1 + np.argmax(nd.sum(masque, l, range(1, n + 1))); masque = nd.binary_fill_holes(masque)
d = (nd.distance_transform_edt(masque) - nd.distance_transform_edt(~masque)) * p
VOIS = [(i, j) for i in (-1, 0, 1) for j in (-1, 0, 1) if i or j]
def erosion(h, soul, n, k, pentemax, base):
    # soulèvement et creusement par les rivières (stream power implicite, écoulement au plus bas voisin)
    nx, ny = s2; idx = np.arange(nx * ny).reshape(s2); libre = masque & (d > p * 1.1); A = None
    for it in range(n):
        h = h + soul * libre; best = np.zeros(s2, 'f8'); rec = idx.copy(); dist = np.full(s2, p)
        hp = np.pad(h, 1, constant_values=1e9); ip = np.pad(idx, 1)
        for i, j in VOIS:
            L = p * np.hypot(i, j); q = np.s_[1 + i:nx + 1 + i, 1 + j:ny + 1 + j]; pen = (h - hp[q]) / L * (1 + .25 * R8[(i, j)]); m = pen > best; best[m] = pen[m]; rec[m] = ip[q][m]; dist[m] = L
        ordre = np.argsort(h, axis=None); ordre = ordre[libre.ravel()[ordre]].tolist(); r = rec.ravel().tolist(); a = [p * p] * (nx * ny)
        for i in reversed(ordre):
            if r[i] != i: a[r[i]] += a[i]
        A = np.array(a).reshape(s2); F = (k * np.sqrt(A) / dist).ravel().tolist(); H = h.ravel().tolist(); lim = (pentemax * dist).ravel().tolist()
        for i in ordre:
            if r[i] != i: hr = H[r[i]]; v = (H[i] + F[i] * hr) / (1 + F[i]); H[i] = min(v, hr + lim[i])
        h = np.array(H).reshape(s2)
    return h, A
R8 = {v: rng.uniform(-1, 1, s2) for v in VOIS}
bosse = lambda L: sum(u * np.exp(-((XX - a + 30 * f1) ** 2 + (YY - bb + 30 * f2) ** 2) / (r * r)) for a, bb, u, r in L)
f1, f2 = fb(s2, 110), fb(s2, 110)
pente = K['pente'][0] * XX + K['pente'][1] * YY; assise = pente + e * .16 * fb(s2, e * 3)
IT = 34 if s2[0] * s2[1] > 40000 else 44
h, A = erosion(2 * fb(s2, 24) + 3, (.03 + bosse(K['cimes']) * (1 + .5 * fb(s2, 40))) * 60 / IT, IT, .115, 1.2 + .9 * fb(s2, 70) + .9 * (h_ini := bosse(K['cimes'])) / h_ini.max(), 0); h *= K['hc'] / h.max()
dit('dessus', h.max(), 'eau', A.max())
r_, Ar = erosion(3 * fb(s2, 20) + 3, (.10 + bosse(K['racines']) * (1 + .7 * fb(s2, 34))) * 60 / IT, IT, .06, 3.4 + 1.2 * fb(s2, 50), 0); r_ *= K['hr'] / r_.max()
r_ = r_ * (1 + .12 * fb(s2, 26, 3, True)); dit('dessous', r_.max())
T = assise + h + 1.2 * fb(s2, 9, 2) * sm(0, 30, h)
for a, bb, ray, haut in K['plats']:
    D = np.hypot(XX - a, YY - bb); T = T + (np.median(T[D < ray * .6]) + haut - T) * (1 - sm(ray, ray * 1.45, D + 6 * f1))
if K.get('cite'):  # cité : terrasses à murs francs
    import cites; PC = cites.PLANS[K['cite']]; xc, yc = XX - PC['c'][0], (YY - PC['c'][1]) / PC['y']; m0 = np.clip((cites.rayon(PC, 0, np.arctan2(yc, xc)) + 16 - np.hypot(xc, yc)) / 13, 0, 1); Z0 = float(np.median(T[m0 > .9])); T = T * (1 - m0) + Z0 * m0 + cites.hauteur(PC, XX, YY)
# lit des rivières : creusé là où l'eau se rassemble
eau = sm(np.log(A.max()) - 3.0, np.log(A.max()) - 1.2, np.log(A)) * masque; eau = eau * ((1 - m0) if K.get('cite') else 1); T = T - 3.0 * nd.gaussian_filter(eau, .8) * sm(0, 12, d)
AM0 = .35 + .65 * e / 46; fal = K['falaise'][0] + (K['falaise'][1] - K['falaise'][0]) * np.clip(.5 + .8 * fb(s2, e * 2.4), 0, 1); B = pente - fal * (.55 + .45 * sm(0, 60, d)) - r_ * sm(0, 26, d) - 1.5 * AM0 * np.maximum(d, 0) ** .82
# champ : positif dans la roche (m)
z = Z[None, None]; T3, B3, d3 = T[..., None].astype('f4'), B[..., None].astype('f4'), d[..., None].astype('f4')
gT = np.hypot(*np.gradient(nd.gaussian_filter(T, 1.2), p)); raide = (sm(.95, 1.7, gT) * masque * sm(0, 25, h) * (0 if K.get('cite') else 14))[..., None].astype('f4'); sous = np.maximum(T3 - z, 0) + raide; penche = (z - pente[..., None].astype('f4') + 9 * fb(s2, 120)[..., None].astype('f4'))
# strates : bancs durs en saillie, bancs tendres creusés, épaisseurs inégales
hz = np.arange(z0 - 160, z1 + 160, 1.); ch = np.r_[hz[0], hz[0] + np.cumsum(rng.gamma(2.2, 1, 400) * max(3.2, e * .19))]; du = rng.uniform(-1, 1, 401); ban = du[np.searchsorted(ch, hz).clip(0, 400)]; ban = nd.gaussian_filter1d(ban, .9)
strate = np.interp(penche.ravel(), hz, ban).reshape(sh).astype('f4'); dit('strates')
AM = e / 46; amp = .55 + .45 * AM
s = np.minimum(np.minimum(T3 - z, (z - B3) * .8), d3 - sous * .20); roche = sm(3, 16 * amp + 4, sous).astype('f4')
s += roche * (5 * amp * strate * (1 + .6 * b(sh, 70 * amp)) + 8 * amp * fb(sh, (110 * amp, 110 * amp, 150 * amp), 2)); dit('relief')
for a, bb, c_, rx, ry, rz in K['trous']:
    q = np.sqrt(((XX[..., None] - a + 14 * f1[..., None]) / rx) ** 2 + ((YY[..., None] - bb) / ry) ** 2 + ((z - c_ + .0 * XX[..., None]) / rz) ** 2); s = np.minimum(s, ((q - 1) * min(rx, rz)).astype('f4') + 5 * amp * strate + 7 * amp * fb(sh, 30 * amp, 3))
# blocs : cassures franches, chaque bloc avancé ou reculé, joints creusés entre eux
for taille, raid, joint, k in ((80 * amp, .42, 5 * amp, 8), (32 * amp, .30, 2.4 * amp, 7), (13 * amp, .24, 0, 6)):
    if taille < p * 3: continue
    # roche taillée : le plus bas de plans inclinés voisins (faces planes, arêtes vives) ; fissures fines sur certains joints
    pr = np.nonzero((np.abs(s) < taille * .55) & (roche > .05)); P = np.c_[X[pr[0]], Y[pr[1]], Z[pr[2]] / 2.3].astype('f4')
    lo, hi = P.min(0), P.max(0); G = np.stack(np.meshgrid(*[np.arange(a, c_ + taille, taille) for a, c_ in zip(lo, hi)], indexing='ij'), -1).reshape(-1, 3); G = G + rng.uniform(-.5, .5, G.shape) * taille
    D, I = cKDTree(G).query(P, k=k, workers=-1); PL = rng.normal(size=G.shape).astype('f4') * [1, 1, .6]; PL *= (raid * rng.uniform(.5, 1.3, (len(G), 1))) / np.linalg.norm(PL, axis=1, keepdims=True); of = (rng.uniform(-.05, .12, len(G)) * taille).astype('f4')
    v = np.full(len(P), 1e9, 'f4')
    for q in range(k): i0 = I[:, q]; v = np.minimum(v, of[i0] + ((P - G[i0]) * PL[i0]).sum(1) + np.maximum(D[:, q] - D[:, 0], 0) * .10)
    fis = (rng.random(len(G)) < .35)[I[:, 0]]; s[pr] += (roche[pr] * (v + taille * .10 - fis * joint * np.exp(-(D[:, 1] - D[:, 0]) / (taille * .03)))).astype('f4'); del D, I, P; dit('facettes', len(v))
s = np.where(masque[..., None] | (d3 > -14 * amp), s, np.minimum(s, d3 + 12 * amp)).astype('f4'); s = np.minimum(s, T3 - z + 5 * amp); s = nd.gaussian_filter(s, .38)
s[[0, -1]] = -5; s[:, [0, -1]] = -5; s[..., [0, -1]] = -5
l, n = nd.label(s > 0); t = nd.sum(np.ones(1), l, range(1, n + 1)) if False else np.bincount(l.ravel())[1:]; s[(l != 1 + t.argmax()) & (l > 0)] = -1.5; dit('morceaux', n, t.max() * p ** 3)
occ = nd.gaussian_filter((s > 0).astype('f4'), 3.2)[::2, ::2, ::2]; occ2 = nd.gaussian_filter((s[::2, ::2, ::2] > 0).astype('f4'), 6)
np.savez_compressed(nom + '.npz', s=np.clip(s, -8, 8).astype('f2'), occ=occ.astype('f2'), occ2=occ2.astype('f2'), T=T.astype('f4'), A=A.astype('f4'), d=d.astype('f4'), eau=eau.astype('f4'), h=h.astype('f4'), o=np.array([x0, y0, z0]), z0=(Z0 if K.get('cite') else 0), p=p, pente=pente.astype('f4')); dit('fini', sh)
