"""Mesure le pied de chaque sculpture sur son .glb et écrit src/world/chenes/pieds.js.

Usage : python3 pieds.py <racine du projet>. Pour chaque arbre (échelle 1, repère du jeu) : tronc [x, z, rayon] du cercle qui arrête le joueur,
pied : étendue des racines (pose sur une pente), cotes : là où l'enfant s'adosse (adossoir.js), [azimut, rayon de l'écorce aux HAUTEURS].
"""
import json, struct, sys
import numpy as np

H = np.array([.1, .2, .3, .45, .6, .8, 1, 1.3])
NOMS = ['tors', 'fourche', 'penche', 'coude', 'etage']


def bois(f):
    b = open(f, 'rb').read(); k = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + k]); bl = b[28 + k:]
    n = next(n for n in j['nodes'] if n['name'] == 'chene_tronc'); pr = j['meshes'][n['mesh']]['primitives'][0]

    def lit(i, c):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = np.dtype({5126: '<f4', 5122: '<i2', 5123: '<u2', 5125: '<u4'}[a['componentType']])
        pas = v.get('byteStride', c * t.itemsize); o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.ndarray((a['count'], c), t, bl, o, (pas, t.itemsize)).astype(float)
    P = lit(pr['attributes']['POSITION'], 3) * n.get('scale', [1, 1, 1])
    T = P[lit(pr['indices'], 1).astype(int).reshape(-1, 3)]
    T = T[T[:, :, 1].min(1) < 2.4]
    # points semés sur l'écorce, un tous les 2 cm environ
    air = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) / 2
    g = np.random.default_rng(1); n = np.maximum(1, (air * 9000).astype(int)); q = np.repeat(np.arange(len(T)), n)
    u = g.random((len(q), 2)); r = np.sqrt(u[:, :1]); w = np.hstack([1 - r, r * (1 - u[:, 1:]), r * u[:, 1:]])
    return (T[q] * w[:, :, None]).sum(1)


def profils(S, large=.09):
    """Rayon de l'écorce (la plus en avant sur la largeur du dos) par azimut (tous les 2 degrés) et par hauteur."""
    az = np.radians(np.arange(0, 360, 2)); R = np.zeros((len(az), len(H)))
    for i, a in enumerate(az):
        d = S[:, 0] * np.sin(a) + S[:, 2] * np.cos(a); c = np.abs(S[:, 0] * np.cos(a) - S[:, 2] * np.sin(a))
        for k, h in enumerate(H):
            m = (c < large) & (np.abs(S[:, 1] - h) < .04) & (d > 0)
            R[i, k] = np.percentile(d[m], 90) if m.sum() > 4 else np.nan
    return az, R


def cercle(S, y0, y1):
    q = S[(S[:, 1] > y0) & (S[:, 1] < y1)][:, [0, 2]]
    c = (np.percentile(q, 3, 0) + np.percentile(q, 97, 0)) / 2
    return c, float(np.percentile(np.linalg.norm(q - c, axis=1), 88))


def mesure(S):
    az, R = profils(S); c, r = cercle(S, .7, 1.9)
    bas = S[S[:, 1] < .3][:, [0, 2]]; pied = float(np.percentile(np.linalg.norm(bas, axis=1), 90)) * .8
    pente = np.arctan2(R[:, 1] - R[:, 4], .4)
    notes = []
    for i, a in enumerate(az):
        p = R[i]
        if np.isnan(p).any() or (np.diff(p) > .03).any() or not .12 < pente[i] < 1.35:
            continue
        # l'enfant assis (0,59 m devant l'écorce, à l'échelle moyenne) reste hors du cercle qui l'arrête
        d = p[0] + .27 / .78; e = np.hypot(np.sin(a) * d - c[0], np.cos(a) * d - c[1]) - r
        if e < .1 or p[0] - p[2] > .25:  # ni dans le tronc, ni sur un bout de racine
            continue
        # dos bien calé : l'écorce est là aussi un peu à gauche et à droite
        v = np.nanmax(np.abs(R[[i - 4, i - 3, (i + 3) % len(az), (i + 4) % len(az)]][:, 1:5] - p[1:5]))
        notes.append((-v - .3 * abs(pente[i] - .6), i))
    pris = []
    for _, i in sorted(notes, reverse=True):
        if len(pris) < 6 and all(np.cos(az[i] - az[k]) < .76 for k in pris):
            pris.append(i)
    return [round(float(v), 2) for v in (*c, r)], round(pied, 2), [[round(float(az[i]), 2), np.minimum.accumulate(R[i]).round(2).tolist()] for i in sorted(pris)]


if __name__ == '__main__':
    racine = sys.argv[1]
    S = bois(f'{racine}/public/modeles/chene.glb'); c, r = cercle(S, .7, 1.9); az, R = profils(S)
    print('chêne actuel, pour comparer : cercle', c.round(2), round(r, 2))
    for a in (5.31, 1.76, 2.95, 4.12, .46, 6.21):
        print('  ', a, R[int(round(np.degrees(a) / 2)) % 180].round(2))
    L = []
    for n in NOMS:
        t, p, cotes = mesure(bois(f'{racine}/public/modeles/chenes/{n}.glb'))
        print(n, 'tronc', t, 'pied', p, 'côtés', len(cotes))
        for x in cotes: print('  ', x)
        L.append(f"  {n}: {{\n    tronc: {json.dumps(t)}, pied: {p},\n    cotes: [\n" + ''.join(f'      {json.dumps(x)},\n' for x in cotes) + '    ],\n  },\n')
    open(f'{racine}/src/world/chenes/pieds.js', 'w').write(
        '// Généré par scripts/modeles/chene/blender/famille/pieds.py : ne pas modifier à la main. Pied de chaque sculpture, à\n'
        "// l'échelle 1. tronc : [x, z, rayon] du cercle qui arrête le joueur ; pied : étendue des racines, pour la pose sur une\n"
        "// pente ; cotes : où s'adosser, [azimut, rayon de l'écorce aux HAUTEURS d'adossoir.js]\n"
        'export const PIEDS = {\n' + ''.join(L) + '};\n')
