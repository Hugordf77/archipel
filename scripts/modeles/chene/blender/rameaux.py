"""Chêne, étape 3 : place des rosettes et rameaux qui les portent (numpy et Pillow, sans bpy).

Usage : python3 rameaux.py <reference.jpg> <squelette.json de l'étape 2> <rameaux.npz>.
Une rosette n'est gardée que si elle tombe dans la silhouette de l'image sur les 4 vues et ne cache pas l'écorce qu'on y voit ;
les manques de la silhouette sont ensuite comblés. Puis un rameau relie chaque rosette au bois existant.
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageFilter
import cotes as C
from reference import vue, etiquettes, ECORCE, FEUILLE
from squelette import unit, sinue
from champ import bruit

PPM = 25
AXES = {'face': ((1, 0), (0, 1)), 'profil_gauche': ((0, -1), (1, 0)), 'arriere': ((-1, 0), (0, -1)), 'profil_droit': ((0, 1), (-1, 0))}
ECART = .225         # distance mini entre deux rosettes (m)
COUVRE = .17         # rayon de silhouette couvert par une rosette
g = np.random.default_rng(C.GRAINE + 100)


def morpho(m, r, dilate):
    n = 2 * max(1, round(r * PPM)) + 1
    return np.asarray(Image.fromarray((m * 255).astype('uint8')).filter((ImageFilter.MaxFilter if dilate else ImageFilter.MinFilter)(n))) > 127


def projette(v, p):
    """Pixels (colonne, ligne) et profondeur des points p dans une vue."""
    u, f = (np.array(a) for a in AXES[v])
    prof = p[:, :2] @ f
    k = C.DISTANCE / (C.DISTANCE + prof)
    x = (p[:, :2] @ u * k + C.CADRE_L / 2) * PPM
    y = (C.CADRE_H / 2 - (p[:, 2] - C.MI_HAUTEUR) * k) * PPM
    return np.clip(x.astype(int), 0, round(C.CADRE_L * PPM) - 1), np.clip(y.astype(int), 0, round(C.CADRE_H * PPM) - 1), prof


def main(ref, squelette, sortie):
    tiges = [t for t in json.load(open(squelette)) if t['famille'] != 'racine']
    P0 = np.concatenate([np.array(t['p']) for t in tiges if t['famille'] != 'tronc'])
    T0 = np.concatenate([np.gradient(np.array(t['p']), axis=0) for t in tiges if t['famille'] != 'tronc'])
    T0 /= np.linalg.norm(T0, axis=1, keepdims=True) + 1e-9
    R0 = np.concatenate([np.array(t['r']) for t in tiges if t['famille'] != 'tronc'])
    gros = [t for t in tiges if t['niveau'] <= 1]

    # Gabarits de l'image : silhouette, écorce visible et profondeur du bois qui la porte
    dedans, large, cible, cache = {}, {}, {}, {}
    for v in AXES:
        e = etiquettes(np.asarray(vue(ref, v, PPM)))
        s = morpho(morpho(e > 0, .06, True), .06, False)
        dedans[v], large[v] = morpho(s, .085, False), morpho(s, .06, True)
        cible[v] = morpho(e == FEUILLE, .04, False)
        ecorce = morpho(morpho(e == ECORCE, .05, False), .05, True)
        prof = np.full(e.shape, 99.)
        for t in gros:
            p, r = np.array(t['p']), np.array(t['r'])
            x, y, d = projette(v, p)
            for a, b, c, q in zip(x, y, d, r):
                n = int((q + .10) * PPM) + 1
                z = prof[max(0, b - n):b + n + 1, max(0, a - n):a + n + 1]
                np.minimum(z, c, out=z)
        cache[v] = np.where(morpho(ecorce, .10, True), prof, 99.)

    def permis(p):
        # les vues de l'image ne se recoupent pas au centimètre : 3 silhouettes franches sur 4, aucune nettement dépassée
        ok, franches = np.ones(len(p), bool), np.zeros(len(p), int)
        for v in AXES:
            x, y, d = projette(v, p)
            ok &= large[v][y, x]
            franches += dedans[v][y, x]
            c = cache[v][y, x]
            ok &= ~((c < 90) & (d < c))
        return ok & (franches >= 3) & (p[:, 2] > C.BAS_FEUILLAGE + .08)

    # une feuille de 25 cm ne doit pas traverser le tronc ni une grosse branche
    G = np.concatenate([np.c_[t['p'], t['r']] for t in gros])
    G = G[G[:, 3] > .075]

    def loin(p, m=.17):
        return np.concatenate([(np.linalg.norm(q[:, None] - G[None, :, :3], axis=2) - G[None, :, 3]).min(1) > m for q in np.array_split(p, max(1, len(p) // 400))])

    # 1. Candidats dans l'écorce de chaque lobe, peu au cœur
    lobes = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lobes.json')))
    cand, dehors = [], []
    for m, x, y, z, a, b, c in lobes:
        c0, r = np.array((x, y, z)), np.array((a, b, c))
        n = int(420 * (a * b * c) ** (2 / 3))
        d = g.normal(size=(n, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True)
        k = np.where(g.random(n) < .91, g.uniform(.66, 1.10, n), g.uniform(.30, .66, n))
        cand.append(c0 + d * r * k[:, None]); dehors.append(d)
    cand, dehors = np.concatenate(cand), np.concatenate(dehors)
    o = g.permutation(len(cand)); cand, dehors = cand[o], dehors[o]
    # trouées : le feuillage se groupe en bouquets de 60 à 90 cm
    b = bruit((cand * 1.25).astype('f'), 21)
    ok = permis(cand) & loin(cand) & (g.random(len(cand)) < np.clip(.62 + 1.5 * b, .04, 1))
    cand, dehors = cand[ok], dehors[ok]
    pris, sens = [], []

    def espace(p, e):
        return not pris or ((np.array(pris) - p) ** 2).sum(1).min() > e * e
    for p, d in zip(cand, dehors):
        if espace(p, ECART * g.uniform(.9, 1.45)):
            pris.append(p); sens.append(d)
    n1 = len(pris)

    # 2. Comblement : feuillage de l'image qu'aucune rosette ne couvre, à la profondeur du bois le plus proche
    Y, X = np.mgrid[0:round(C.CADRE_H * PPM), 0:round(C.CADRE_L * PPM)]
    for tour in range(4):
        for v in AXES:
            couvert = np.zeros(X.shape, bool)
            x, y, _ = projette(v, np.array(pris))
            n = int(COUVRE * PPM)
            for a, b in zip(x, y):
                couvert[max(0, b - n):b + n + 1, max(0, a - n):a + n + 1] = True
            m = np.argwhere(cible[v] & dedans[v] & ~couvert)
            g.shuffle(m)
            u, f = np.array(AXES[v][0]), np.array(AXES[v][1])
            for b, a in m[:500]:
                prof = np.linspace(-3.3, 3.3, 45)
                k = C.DISTANCE / (C.DISTANCE + prof)
                q = np.empty((45, 3))
                q[:, :2] = (((a + .5) / PPM - C.CADRE_L / 2) / k)[:, None] * u + prof[:, None] * f
                q[:, 2] = C.MI_HAUTEUR + (C.CADRE_H / 2 - (b + .5) / PPM) / k
                q = q[permis(q) & loin(q)]
                if not len(q):
                    continue
                d = np.sqrt(((q[:, None] - P0[None, ::3]) ** 2).sum(2)).min(1)
                j = int(d.argmin())
                if d[j] < 1.1 and espace(q[j], ECART):
                    pris.append(q[j]); sens.append(unit(q[j] - np.array((0, 0, q[j][2] - .3))))
    V, D = np.array(pris), np.array(sens)
    # une touffe seule, loin de toute masse, aurait l'air de flotter
    seul = np.array([(((V - p) ** 2).sum(1) < .55 ** 2).sum() for p in V]) < 3
    V, D = V[~seul], D[~seul]
    print('touffes isolées retirées :', int(seul.sum()))
    print('rosettes de bout :', n1, 'des lobes,', len(V) - n1, 'de comblement')

    # 3. Rameaux : du plus proche du bois au plus lointain, chaque rameau peut porter les suivants
    cap = len(P0) + len(V) * 40
    P, T, R, N = np.empty((cap, 3)), np.empty((cap, 3)), np.empty(cap), len(P0)
    P[:N], T[:N], R[:N] = P0, T0, R0
    ordre = np.argsort([((P0 - p) ** 2).sum(1).min() for p in V])
    pts, ray, debut, ros = [], [], [], []
    for i in ordre:
        e = V[i] - P[:N]
        L = np.linalg.norm(e, axis=1)
        cosinus = (e * T[:N]).sum(1) / (L + 1e-9)
        cout = L * (1 + .8 * np.clip(.45 - cosinus, 0, None)) + np.where(R[:N] > .06, .18, 0) + np.where(L < .07, 1, 0)
        j = int(cout.argmin())
        a, l, v = P[j], L[j], V[i]
        dep = unit(.6 * T[j] + .8 * unit(v - a) + .15 * g.normal(size=3))
        tombe = g.random() < (.30 if v[2] < 5.5 else .08)
        arr = unit(.75 * D[i] + .5 * unit(v - a) + np.array((0, 0, -.8 if tombe else .40)) + .22 * g.normal(size=3))
        s = np.linspace(0, 1, max(5, math.ceil(l * 1.2 / .035)))[:, None]
        q = (2 * s ** 3 - 3 * s ** 2 + 1) * a + (s ** 3 - 2 * s ** 2 + s) * dep * l + (3 * s ** 2 - 2 * s ** 3) * v + (s ** 3 - s ** 2) * arr * l * .85
        q = sinue(q, g, .022 * min(1, l / .5), .22)
        long = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
        r = np.minimum(.0048 + .0085 * (long[-1] - long), max(.0052, .8 * R[j]))
        tan = np.gradient(q, axis=0); tan /= np.linalg.norm(tan, axis=1, keepdims=True) + 1e-9
        n = len(q)
        P[N:N + n], T[N:N + n], R[N:N + n] = q, tan, r
        N += n
        debut.append(len(pts)); pts.extend(q); ray.extend(r)
        ros.append((q[-1], tan[-1], unit(.55 * tan[-1] + .45 * D[i] + np.array((0, 0, -.1 if tombe else .42))), 1.))
        # rosettes latérales, posées sur le rameau lui-même
        for f in ((.55,) if long[-1] > .30 else ()) + ((.78, .30) if long[-1] > .60 else ()):
            k = int(f * (n - 1))
            cote = unit(np.cross(tan[k], g.normal(size=3)))
            ros.append((q[k], tan[k], unit(.45 * tan[k] + .7 * cote + .3 * D[i] + np.array((0, 0, .35))), .62))
    # bouts nus de l'étape 2 : ils reçoivent aussi leur rosette
    nus = 0
    for t in tiges:
        if t['niveau'] >= 2 or t['famille'] == 'branche':
            p = np.array(t['p']); tan = unit(p[-1] - p[-3])
            if permis(p[-1:])[0]:
                ros.append((p[-1], tan, unit(tan + np.array((0, 0, .4))), 1.)); nus += 1
    pos = np.array([r[0] for r in ros])
    garde = permis(pos) & loin(pos, .21) & (np.array([(((pos - p) ** 2).sum(1) < .55 ** 2).sum() for p in pos]) >= 3)
    ros = [r for r, k in zip(ros, garde) if k]
    pos = pos[garde]
    # position dans le houppier (0 au cœur, 1 au bord) : sert aux teintes
    bord = np.min([np.linalg.norm((pos - np.array(l[1:4])) / np.array(l[4:7]), axis=1) for l in lobes], 0)
    bord = np.minimum(bord, 1.05)  # hors des lobes : même vert que le bord, pas plus jaune
    np.savez(sortie, pts=np.array(pts, 'f'), ray=np.array(ray, 'f'), debut=np.array(debut + [len(pts)]), pos=pos.astype('f'), bord=bord.astype('f'),
             fil=np.array([r[1] for r in ros], 'f'), axe=np.array([r[2] for r in ros], 'f'), force=np.array([r[3] for r in ros], 'f'))
    lg = [np.linalg.norm(np.diff(np.array(pts[a:b]), axis=0), axis=1).sum() for a, b in zip(debut, debut[1:] + [len(pts)])]
    print('rameaux', len(debut), 'longueur médiane', round(float(np.median(lg)), 2), 'max', round(max(lg), 2), '; rosettes', len(ros), 'dont bouts de branche', nus)


main(*sys.argv[1:4])
