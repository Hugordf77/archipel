"""Famille de chênes : pousse d'un arbre entier à partir de sa description (ports.py). Numpy seul, sans bpy.

Unités : celles du chêne de référence (1 en jeu vaut ECHELLE m). Z vers le haut, face vers -Y.
Le bois commande : troncs et maîtresses sont décrits un par un, les autres branches se divisent en s'amincissant, les masses de
feuillage naissent au bout des branches vivantes, puis les rameaux (relie) les remplissent. Rien ne flotte.
"""
import math, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import cotes as C
from scipy.spatial import cKDTree
from squelette import Tige, unit, sinue, cibles, rayons
from champ import bruit

ECHELLE = .78  # taille moyenne en jeu d'un arbre d'échelle 1
PAS = .05


def trace(g, depart, azimut, longueur, elevations, coude=20, pas=.8, doux=.045):
    """Axe d'une branche : elle suit ses élévations (degrés, du départ au bout) et change de cap à chaque coude (doux : m, douceur du virage)."""
    n = max(4, math.ceil(longueur / PAS))
    s = np.linspace(0, longueur, n)
    el = np.interp(s / longueur, np.linspace(0, 1, len(elevations)), elevations)
    az = np.full(n, float(azimut))
    x, cote = pas * g.uniform(.5, 1), g.choice([-1, 1])
    while x < longueur:
        f = 1 / (1 + np.exp(-np.clip((s - x) / doux, -50, 50)))
        k = min(1, .45 + x / longueur)
        az += f * cote * coude * k * g.uniform(.7, 1.5)
        el = el + f * g.choice([-1, 1]) * coude * .55 * k * g.uniform(.3, 1.2) * (1 - .5 * x / longueur)
        cote, x = -cote, x + pas * g.uniform(.65, 1.4)
    a, e = np.radians(az), np.radians(np.clip(el, -60, 88))
    d = np.stack([np.cos(a) * np.cos(e), np.sin(a) * np.cos(e), np.sin(e)], 1) * (longueur / (n - 1))
    return np.asarray(depart, float) + np.r_[np.zeros((1, 3)), np.cumsum(d[:-1], axis=0)]


def effile(p, r0, bout=.14, force=.8):
    t = np.linspace(0, 1, len(p))
    return np.c_[p, r0 * (bout + (1 - bout) * (1 - t) ** force)]


def relie(tiges, vises, g, niveau, ampl, prefixe, leve=0, lot=80):
    """Même règle que squelette.pousse (rejoindre le bois par un chemin court, dans le fil, loin des autres fourches), avec un
    index spatial refait à chaque lot : un grand houppier se calcule en quelques secondes."""
    reste = list(vises)
    n0 = len(tiges)
    porte = [i for i, t in enumerate(tiges) if t.famille == 'branche']
    while reste:
        P = np.concatenate([tiges[i].p for i in porte])
        I = np.concatenate([np.full(len(tiges[i].p), i) for i in porte])
        K = np.concatenate([np.arange(len(tiges[i].p)) for i in porte])
        T = np.concatenate([np.gradient(tiges[i].p, axis=0) for i in porte])
        T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
        bout = np.array([len(tiges[i].p) for i in porte])
        N = np.repeat(bout, bout)
        A = cKDTree(P)
        d, v = A.query(np.array([v[0] for v in reste]), k=min(48, len(P)))
        ordre = np.argsort(d[:, 0])
        fourches = cKDTree(np.array([t.p[0] for t in tiges if t.famille == 'branche']))
        for o in ordre[:lot]:
            but, dehors = reste[o]
            j = v[o]
            e = but - P[j]
            L = np.linalg.norm(e, axis=1)
            cosinus = (e * T[j]).sum(1) / (L + 1e-9)
            cout = L * (1 + .9 * np.clip(.55 - cosinus, 0, None) ** 1.3) + np.where(K[j] < np.minimum(7, N[j] * .3), .5, 0)
            cout += .4 * np.clip(1 - fourches.query(P[j])[0] / .16, 0, None)
            q = int(cout.argmin())
            j, l = j[q], L[q]
            if l < .08:
                continue
            a = P[j]
            dep = unit(.75 * T[j] + .8 * unit(but - a) + .12 * g.normal(size=3))
            arr = unit(.7 * dehors + .45 * unit(but - a) + np.array((0, 0, .35 if but[2] > leve else -.12)) + .2 * g.normal(size=3))
            s = np.linspace(0, 1, max(5, math.ceil(l * 1.15 / PAS)))[:, None]
            p = (2 * s ** 3 - 3 * s ** 2 + 1) * a + (s ** 3 - 2 * s ** 2 + s) * dep * l * 1.05 + (3 * s ** 2 - 2 * s ** 3) * but + (s ** 3 - s ** 2) * arr * l * .9
            porte.append(len(tiges))
            tiges.append(Tige(f'{prefixe}{len(tiges) - n0}', sinue(p, g, ampl * min(1, l), .42), tiges[I[j]].nom, int(K[j]), 'branche', niveau))
        pris = set(ordre[:lot].tolist())
        reste = [r for i, r in enumerate(reste) if i not in pris]


class Arbre:
    def __init__(s, d):
        s.d, s.g = d, np.random.default_rng(d['graine'])
        s.vif, s.mort, s.nom = [], [], {}
        s.ajoute(Tige('tronc', C.spline(d['tronc'], .06), famille='tronc', niveau=0))
        for b in d['branches']:
            s.maitresse(**b)
        s.racines(**d['racines'])
        s.lobes = s.masses(**d['masses'])
        s.lobes += [('ajout', *l) for l in d.get('lobes', [])]
        s.lobes = [l for l in s.lobes if not any(np.linalg.norm((np.array(l[1:4]) - v[:3])) < v[3] for v in d.get('vides', []))]
        k = d.get('densite', 1)
        for vise, niv, ampl, nom in ((cibles(s.lobes, s.g, 1.8 * k, (.15, .45)), 3, .07, 'M'), (cibles(s.lobes, s.g, 4.4 * k, (.45, .72)), 4, .045, 'S'),
                                     (cibles(s.lobes, s.g, 11 * k, (.66, 1.0)), 5, .025, 'P')):
            relie(s.vif, vise, s.g, niv, ampl, nom, d.get('leve', 0))
        rayons(s.vif, bout=.011)
        s.rosettes()

    def ajoute(s, t, mort=False):
        (s.mort if mort else s.vif).append(t)
        s.nom[t.nom] = t
        return t

    def maitresse(s, nom, sur='tronc', z=None, t=None, az=0, long=3, r=.2, el=(40, 20), coude=20, pas=.8, fils=0, ratio=.55, angle=48, de=.32, a=.95, petits=0,
                  mort=False, bout=.14, force=.8, niveau=1, doux=.045):
        """z : hauteur du départ sur le tronc ; t : place le long d'une autre branche (0 à 1)."""
        p = s.nom[sur]
        k = int(abs(p.p[:, 2] - z).argmin()) if z is not None else int(np.searchsorted(p.s, t * p.s[-1]).clip(0, len(p.p) - 1))
        q = trace(s.g, p.p[k], az, long, el, coude, pas, doux)
        b = s.ajoute(Tige(nom, effile(q, min(r, p.r[k] * .92), bout, force), sur, k, 'branche', niveau), mort)
        s.divise(b, fils, ratio, angle, de, a, petits, mort)
        b.r0 = b.r.copy()
        return b

    def divise(s, b, n, ratio, angle, de, a, petits, mort):
        """Fourches alternées autour de la branche ; chacune plus courte et plus fine que ce qui reste de sa porteuse."""
        if not n:
            return
        L, g = b.s[-1], s.g
        cote = g.choice([-1, 1])
        for i, t in enumerate(np.linspace(de, a, n)):
            t = float(np.clip(t + g.uniform(-.04, .04), .08, .97))
            k = int(t * (len(b.p) - 1))
            v = unit(b.p[min(k + 4, len(b.p) - 1)] - b.p[max(k - 4, 0)])
            az, el = math.degrees(math.atan2(v[1], v[0])), math.degrees(math.asin(np.clip(v[2], -1, 1)))
            roule = g.uniform(-28, 38)
            e0 = el * .7 + roule
            az2 = az + cote * angle * g.uniform(.75, 1.25)
            if el > 62:  # porteuse dressée : les fourches tournent autour d'elle
                az2, e0 = i * 137.5 + g.uniform(-20, 20) + 40 * cote, g.uniform(20, 45)
            long = L * ratio * (1.12 - .62 * t) * g.uniform(.82, 1.2)
            q = trace(g, b.p[k], az2, long, (e0, e0 * .55 + 4, e0 * .4 + g.uniform(8, 34)), s.d.get('coude_fils', 24), max(.35, long * .3), s.d.get('doux', .045))
            c = s.ajoute(Tige(f'{b.nom}.{i}', effile(q, b.r[k] * .68, .2), b.nom, k, 'branche', b.niveau + 1), mort)
            # la porteuse perd la section qu'elle donne à sa fille
            perte = 1 - (1 - (1 - (.68 * .62) ** 2.3)) * g.uniform(.6, 1.3)
            b.r *= 1 - (1 - perte) * np.clip((np.arange(len(b.p)) - k) / 6, 0, 1)
            if petits:
                s.divise(c, petits, .52, angle, .40, .92, 0, mort)
            cote = -cote

    def racines(s, contreforts, rayon, haut):
        """contreforts : (azimut, longueur depuis l'axe, grosseur, fourche). haut : où la crête quitte le tronc."""
        g = s.g
        tr = s.nom['tronc']
        x0, y0 = tr.p[0][:2]
        for i, (az, l, r, f) in enumerate(contreforts):
            h = haut * g.uniform(.85, 1.15)
            prof = [(.55 * rayon, h, .35), (.72 * rayon, .70 * h, .62), (.95 * rayon, .44 * h, .90), (rayon * 1.18, .28 * h, 1), (rayon + (l - rayon) * .45, .15 * h, .82),
                    (rayon + (l - rayon) * .75, .06 * h, .60), (l, -.02, .40), (l + .12, -.16, .28)]
            tour, coude = g.uniform(-10, 10), g.uniform(8, 20) * g.choice([-1, 1])

            def ligne(pr, ecart):
                q = []
                for d, z, k in pr:
                    t = np.clip((d - .5 * rayon) / (l - .5 * rayon), 0, 1.1)
                    a = math.radians(az + tour * (1 - t) + coude * math.sin(2.6 * t + .5) * t + ecart * max(0, t - .35) ** .8)
                    # le haut de la racine suit le tronc quand il se courbe : elle ne perce pas à côté
                    suit = (1 - t) * np.array([np.interp(z, tr.p[:, 2], tr.p[:, c]) - tr.p[0][c] for c in (0, 1)])
                    q.append((x0 + math.cos(a) * d + suit[0], y0 + math.sin(a) * d + suit[1], z, r * k))
                return C.spline(q, .06)
            s.ajoute(Tige(f'R{i}', ligne(prof, -f * .6), 'tronc', 0, 'racine', 0))
            if f:
                s.ajoute(Tige(f'R{i}b', ligne([(d, z * .9, k * .8) for d, z, k in prof[3:]], f), f'R{i}', 0, 'racine', 0))

    def masses(s, rayon, plat=.62, ecart=.95, niveaux=(2, 3), de=.55, monte=.22, z_min=0):
        """Une masse de feuillage par bout de branche vivante, sans trop se recouvrir : les creux restent des creux."""
        P = []
        for t in s.vif:
            if t.famille != 'branche':
                continue
            u = [1.] + ([(1 + de) / 2, de] if t.niveau in niveaux and t.s[-1] > 1.1 else [])
            for k in u:
                P.append((t.p[int(k * (len(t.p) - 1))], unit(t.p[-1] - t.p[max(0, len(t.p) - 9)]), t.s[-1] * k + .3 * (k == 1)))
        s.g.shuffle(P)
        out = []
        for p, v, _ in sorted(P, key=lambda e: -e[2]):
            r = rayon * s.g.uniform(.72, 1.22)
            c = p + v * r * .15 + (0, 0, r * monte)
            if c[2] - r * plat < z_min or any(np.linalg.norm((c - o[1:4]) * (1, 1, 1.35)) < ecart * (r + o[4]) * .55 for o in out):
                continue
            out.append(('masse', *c, r * s.g.uniform(.88, 1.15), r * s.g.uniform(.88, 1.15), r * plat * s.g.uniform(.85, 1.15)))
        for t in s.vif:  # une maîtresse vivante porte toujours son nuage, même basse
            c = t.p[-1] + (0, 0, rayon * .2)
            if s.d.get('nuage_partout') and t.famille == 'branche' and t.niveau == 1 and not any(np.linalg.norm(c - o[1:4]) < rayon * 1.6 for o in out):
                out.append(('masse', *c, rayon * 1.05, rayon * .95, rayon * plat))
        return out

    def rosettes(s):
        """Feuilles au bout et le long des rameaux seulement ; trouées par bouquets."""
        g, P, D = s.g, [], []
        for t in s.vif:
            if t.niveau < 4 and t.famille == 'branche' and t.nom[0] not in 'MSP':
                k = [len(t.p) - 1]
            elif t.nom[0] in 'SP' and t.famille == 'branche':
                k = np.unique(np.r_[np.arange(len(t.p) - 1, int(len(t.p) * (.25 if t.nom[0] == 'P' else .6)), -4), len(t.p) - 1]).astype(int)
            else:
                continue
            for j in k:
                v = unit(t.p[min(j + 1, len(t.p) - 1)] - t.p[max(j - 2, 0)])
                P.append(t.p[j] + g.normal(size=3) * .05); D.append(v)
        # pousses courtes dans l'écorce de chaque masse, à portée d'un rameau (40 cm au plus)
        bois = cKDTree(np.concatenate([t.p for t in s.vif if t.famille == 'branche']))
        for _, x, y, z, a, b, c in s.lobes:
            n = int(s.d.get('touffu', 260) * (a * b * c) ** (2 / 3))
            v = g.normal(size=(n, 3)); v /= np.linalg.norm(v, axis=1, keepdims=True)
            q = np.array((x, y, z)) + v * (a, b, c) * g.uniform(.62, 1.06, (n, 1))
            ok = (bois.query(q)[0] < .40) & ((v[:, 2] > -.45) | (g.random(n) < .4))  # le dessous reste ouvert : on y voit les branches
            P += list(q[ok]); D += list(v[ok])
        P, D = np.array(P), np.array(D)
        garde = g.random(len(P)) < np.clip(s.d.get('plein', .8) + 1.3 * bruit((P * 1.1).astype('f'), s.d['graine']), .05, 1)
        P, D = P[garde], D[garde]
        pris, cases = [], {}
        e = s.d.get('pas_rosette', .215)
        for i in g.permutation(len(P)):
            c = tuple(np.floor(P[i] / e).astype(int))
            if any(np.linalg.norm(P[i] - P[j]) < e for a in (-1, 0, 1) for b in (-1, 0, 1) for d in (-1, 0, 1) for j in cases.get((c[0] + a, c[1] + b, c[2] + d), ())):
                continue
            cases.setdefault(c, []).append(i); pris.append(i)
        P, D = P[pris], D[pris]
        # chaque rosette : six à neuf feuilles ouvertes autour du rameau, un peu relevées vers la lumière
        n = g.integers(6, 10, len(P))
        o = np.repeat(np.arange(len(P)), n)
        axe = D[o] * .6 + (0, 0, .4) + g.normal(size=(len(o), 3)) * .62
        axe /= np.linalg.norm(axe, axis=1, keepdims=True)
        s.feuilles = dict(pos=P[o], axe=axe, taille=.25 * g.uniform(.74, 1.16, len(o)), roulis=g.uniform(0, 6.28, len(o)))

    def mesures(s):
        f, tr = s.feuilles['pos'], s.nom['tronc']
        d = lambda z: 2 * float(np.interp(z, tr.p[:, 2], tr.r))
        haut = max(f[:, 2].max(), *[t.p[:, 2].max() for t in s.mort]) if s.mort else f[:, 2].max()
        m = lambda v: round(float(v) * ECHELLE, 2)
        return {'hauteur_m': m(haut), 'largeur_m': m(np.ptp(f[:, 0])), 'profondeur_m': m(np.ptp(f[:, 1])), 'bas_feuillage_m': m(np.percentile(f[:, 2], 1)),
                'diametre_1m30': m(d(1.3 / ECHELLE)), 'feuilles': len(f), 'masses': len(s.lobes), 'tiges': len(s.vif) + len(s.mort)}
