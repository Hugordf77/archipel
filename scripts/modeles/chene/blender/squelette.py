"""Chêne : squelette complet (numpy seul). Tronc et branches maîtresses relevés, racines, puis branches qui poussent vers les masses.

pousse() part des tiges existantes et relie des points visés dans les lobes ; chaque nouvelle tige peut porter les suivantes.
Les rayons viennent du modèle des tuyaux : la section d'une tige suit celle de tout ce qu'elle porte.
"""
import json, math, os
import numpy as np
import cotes as C

ICI = os.path.dirname(os.path.abspath(__file__))
PARENTS = {'A': 'tronc', 'A2': 'A', 'A3': 'A', 'J_avant': 'A', 'B': 'tronc', 'B2': 'B', 'C': 'tronc', 'C2': 'C', 'G2_avant': 'C',
           'D': 'tronc', 'E': 'tronc', 'F': 'tronc', 'F2': 'F', 'G_avant': 'tronc', 'H_arriere': 'tronc', 'I_arriere': 'tronc', 'K_arriere': 'tronc'}


def unit(v):
    return v / (np.linalg.norm(v) + 1e-9)


def sinue(p, g, ampl, pas):
    """Écarte l'axe de sa ligne par quelques ondes lentes, sans bouger les bouts."""
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    L = s[-1]
    f = np.sin(np.pi * np.clip(s / L, 0, 1)) ** .6
    e = np.zeros_like(p)
    for k, a in ((pas, 1), (pas * 2.3, .45)):
        n = max(1, L / k)
        e += a * np.sin(2 * np.pi * (s / L)[:, None] * n * g.uniform(.8, 1.2, 3) + g.uniform(0, 6.28, 3))
    return p + (e * f[:, None] * ampl).astype(p.dtype)


class Tige:
    def __init__(s, nom, pts, parent=None, base=0, famille='branche', niveau=1):
        s.nom, s.p, s.parent, s.base, s.famille, s.niveau = nom, np.asarray(pts, float)[:, :3], parent, base, famille, niveau
        s.r = np.asarray(pts, float)[:, 3] if np.shape(pts)[1] > 3 else None
        s.r0 = None if s.r is None else s.r.copy()
        s.s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(s.p, axis=0), axis=1))]


def racines(g):
    tiges = []
    for i, (a, l, r, f) in enumerate(C.CONTREFORTS):
        # distance au centre, hauteur de l'axe, rayon : la crête part haut dans le tronc, descend en S et plonge
        h = g.uniform(.88, 1.14)
        profil = [(.50, 2.60 * h, .10), (.60, 1.90 * h, .145), (.73, 1.42 * h, .19), (.90, 1.04 * h, .22), (1.12, .74 * h, .22),
                  (1.38, .51 * h, .195), (l - .32, .345, .165), (l - .12, .16, .13), (l - .03, -.08, .09)]
        tour = g.uniform(-9, 9)
        coude = g.uniform(8, 15) * g.choice([-1, 1])

        def ligne(pr, depart, k, ecart=0.):
            q = []
            for j, (d, z, ray) in enumerate(pr):
                t = j / (len(pr) - 1)
                an = math.radians(a + tour * (1 - min(1, (j + depart) / 4)) + coude * math.sin(2.6 * t + .5) * min(1, d / 1.2) + ecart * t ** .7)
                q.append((math.cos(an) * d, math.sin(an) * d, z, ray * k))
            return C.spline(q, .05)
        e = r / .36
        tiges.append(Tige(f'R{i}', ligne(profil, 0, e, -f * .45 if f else 0), 'tronc', 0, 'racine', 0))
        if f:
            p2 = [(.92, .90 * h, .16), (1.12, .66 * h, .175), (1.34, .46, .155), (l - .36, .29, .13), (l - .18, .10, .105), (l - .10, -.10, .08)]
            tiges.append(Tige(f'R{i}b', ligne(p2, 3, e, f * .75), f'R{i}', 0, 'racine', 0))
        else:  # petit orteil court
            p2 = [(1.14, .60 * h, .13), (1.36, .37, .13), (1.55, .17, .105), (1.66, -.08, .07)]
            tiges.append(Tige(f'R{i}b', ligne(p2, 4, e, 20 * g.choice([-1, 1])), f'R{i}', 0, 'racine', 0))
    return tiges


def maitresses(g):
    tiges = [Tige('tronc', C.spline(C.TRONC, .06), famille='tronc', niveau=0)]
    for nom, pts in C.BRANCHES.items():
        q = np.array(C.spline(pts, .05))
        # bout effilé : la branche maîtresse finit en rameau
        a = np.linspace(0, 1, len(q))
        q[:, 3] *= 1 - .62 * np.clip((a - .62) / .38, 0, 1) ** 1.3
        q[:, :3] = sinue(q[:, :3], g, .022 + .10 * q[:, 3].min(), .75)
        porteur = next(t for t in tiges if t.nom == PARENTS[nom])
        b = int(np.linalg.norm(porteur.p - q[0, :3], axis=1).argmin())
        tiges.append(Tige(nom, q, PARENTS[nom], b))
    return tiges


def cibles(lobes, g, densite, coquille):
    """Points visés, bien répartis près du bord de chaque lobe (meilleur candidat parmi 24)."""
    sortie = []
    for m, x, y, z, a, b, c in lobes:
        c0, r = np.array((x, y, z)), np.array((a, b, c))
        n = max(2, round(densite * (a * b * c) ** (2 / 3)))
        pris = []
        for _ in range(n):
            d = g.normal(size=(24, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True)
            d[:, 2] = d[:, 2] * .85 + .12
            q = c0 + d * r * g.uniform(*coquille, (24, 1))
            if pris:
                q = q[np.argmax(np.linalg.norm((q[:, None] - np.array(pris)[None]) / r, axis=2).min(1))]
            else:
                q = q[0]
            pris.append(q)
            sortie.append((q, unit((q - c0) / r)))
    return sortie


def pousse(tiges, vises, g, niveau, ampl, prefixe, fut=7.2, leve=5.2):
    """Relie chaque point visé à la tige la mieux placée : courte, dans le fil, pas trop près d'une autre fourche.

    fut : hauteur sous laquelle le tronc ne porte presque rien ; leve : hauteur au-dessus de laquelle les bouts se redressent.
    """
    P, T, B, I, K = [], [], [], [], []

    def ajoute(i, t, racine=0.):
        n = len(t.p)
        tan = np.gradient(t.p, axis=0); tan /= np.linalg.norm(tan, axis=1, keepdims=True) + 1e-9
        P.append(t.p); T.append(tan); B.append(racine + t.s); I.append(np.full(n, i)); K.append(np.arange(n))
    chemin = {}
    for i, t in enumerate(tiges):
        if t.famille == 'racine':
            continue
        porteur = next((j for j, u in enumerate(tiges) if u.nom == t.parent), None)
        chemin[t.nom] = 0 if porteur is None else chemin[t.parent] + tiges[porteur].s[t.base]
        ajoute(i, t, chemin[t.nom])
    fourches = [t.p[0] for t in tiges if t.parent and t.famille == 'branche']
    noeuds = lambda: (np.concatenate(P), np.concatenate(T), np.concatenate(B), np.concatenate(I), np.concatenate(K))
    reste = list(vises)
    n0 = len(tiges)
    while reste:
        p, t, b, ind, k = noeuds()
        # le point visé le plus proche de l'arbre d'abord : la ramure avance de l'intérieur vers l'extérieur
        q = np.array([v[0] for v in reste])
        d = np.concatenate([np.sqrt(((q[s:s + 64, None] - p[None]) ** 2).sum(2)).min(1) for s in range(0, len(q), 64)])
        v, dehors = reste.pop(int(d.argmin()))
        e = v - p
        L = np.linalg.norm(e, axis=1)
        cosinus = (e * t).sum(1) / (L + 1e-9)
        cout = L * (1 + .9 * np.clip(.55 - cosinus, 0, None) ** 1.3) + .10 * b
        tronc = np.array([x.famille == 'tronc' for x in tiges])[ind]
        cout += np.where(tronc, np.where(p[:, 2] < fut, 9, .7), 0)
        bout = np.array([len(x.p) for x in tiges])[ind]
        cout += np.where(k < np.minimum(7, bout * .3), .8, 0)
        if fourches:
            f = np.array(fourches)
            cout += .5 * np.clip(1 - np.sqrt(((p[:, None] - f[None]) ** 2).sum(2)).min(1) / .16, 0, None)
        j = int(cout.argmin())
        if L[j] < .10:
            continue
        a, l = p[j], L[j]
        dep = unit(.75 * t[j] + .8 * unit(v - a) + .12 * g.normal(size=3))
        arr = unit(.7 * dehors + .45 * unit(v - a) + np.array((0, 0, .35 if v[2] > leve else -.12)) + .2 * g.normal(size=3))
        s = np.linspace(0, 1, max(5, math.ceil(l * 1.15 / .05)))[:, None]
        q = ((2 * s ** 3 - 3 * s ** 2 + 1) * a + (s ** 3 - 2 * s ** 2 + s) * dep * l * 1.05 + (3 * s ** 2 - 2 * s ** 3) * v + (s ** 3 - s ** 2) * arr * l * .9)
        q = sinue(q, g, ampl * min(1, l), .42)
        n = Tige(f'{prefixe}{len(tiges) - n0}', q, tiges[ind[j]].nom, int(k[j]), 'branche', niveau)
        tiges.append(n)
        fourches.append(a)
        ajoute(len(tiges) - 1, n, b[j])
    return tiges


def rayons(tiges, bout=.0125, e=2.25):
    """Modèle des tuyaux, des dernières tiges vers le tronc ; les rayons relevés sur l'image servent de plancher."""
    par_nom = {t.nom: t for t in tiges}
    charge = {t.nom: [] for t in tiges}
    for t in reversed(tiges):
        if t.famille == 'racine':
            continue
        fin = t.s[-1] - t.s
        flux = (bout + .016 * fin) ** e
        for base, r in charge[t.nom]:
            flux = flux + r ** e * np.clip((base + 6 - np.arange(len(t.p))) / 12, 0, 1)
        r = flux ** (1 / e)
        t.r = r if t.r0 is None else t.r0 if t.famille == 'tronc' else np.maximum(t.r0, np.minimum(r, t.r0 * 1.25))
        if t.parent:
            charge[t.parent].append((t.base, t.r[min(3, len(t.r) - 1)]))
    for t in tiges:  # une tige reste plus fine que sa porteuse ; collet élargi à la base
        if t.parent and t.famille == 'branche':
            rp = par_nom[t.parent].r[t.base]
            if t.r0 is None:
                t.r = np.maximum(np.minimum(t.r, rp * .86), .0125)  # plancher : un rameau ne se casse pas au maillage
                t.r = t.r * (1 + .42 * np.exp(-t.s / (1.3 * rp + .02)))
    return tiges


def construit(niveaux=1):
    g = np.random.default_rng(C.GRAINE)
    tiges = maitresses(g) + racines(g)
    lobes = json.load(open(os.path.join(ICI, 'lobes.json')))
    pousse(tiges, cibles(lobes, g, 0, (.05, .30))[::2], g, 2, .085, 'M')
    pousse(tiges, cibles(lobes, g, 4.2, (.40, .62)), g, 3, .05, 'S')
    pousse(tiges, cibles(lobes, g, 8, (.60, .82)), g, 4, .025, 'P')
    if niveaux > 1:
        pousse(tiges, cibles(lobes, g, 13, (.62, .86)), g, 5, .015, 'T')
    return rayons(tiges)


if __name__ == '__main__':
    T = construit()
    b = [t for t in T if t.niveau >= 2]
    par = {t.nom: t for t in T}
    prof = lambda t: 0 if not t.parent else 1 + prof(par[t.parent])
    print(len(T), 'tiges ;', len(b), 'secondaires ; longueur', round(sum(t.s[-1] for t in b), 1), 'm ; profondeur', np.bincount([prof(t) for t in b]))
    print('rayon base', np.percentile([t.r[0] for t in b], [5, 50, 95]).round(3), 'plus longue', max(t.s[-1] for t in b).round(2))
    print('tiges sur le tronc', [t.nom for t in b if t.parent == 'tronc'])
