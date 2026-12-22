"""Chêne : champ de distance du bois (numpy) et maillage par blocs creux (openvdb).

Chaque tige est une suite de cônes arrondis ; les tiges s'unissent avec un congé proportionnel à leur rayon : le collet
se fond dans la porteuse. Les racines s'unissent d'abord entre elles presque sans congé, ce qui garde leurs creux.
"""
import numpy as np

F = np.float32
SOUS_SOL = -.22


def bruit(p, graine):
    """Bruit lisse bon marché (somme d'ondes obliques), environ -1 à 1, période voisine de 1."""
    g = np.random.default_rng(graine)
    s = np.zeros(len(p), F)
    for f, a in ((1., .5), (1.7, .3), (2.9, .2)):
        for _ in range(3):
            v = g.normal(size=3); v *= 2 * np.pi * f / np.linalg.norm(v)
            s += a / 1.7 * np.sin(p @ v.astype(F) + F(g.uniform(0, 6.28)))
    return s


def union(a, b, k):
    """Union avec congé k ; rend aussi la part de b (0 à 1), pour mélanger les rayons sans saut."""
    h = np.clip(.5 + .5 * (a - b) / k, 0, 1)
    return a + (b - a) * h - k * h * (1 - h), h


class Champ:
    def __init__(s, tiges):
        s.tiges = tiges
        a, b, ra, rb, n = [], [], [], [], []
        for i, t in enumerate(tiges):
            a.append(t.p[:-1]); b.append(t.p[1:]); ra.append(t.r[:-1]); rb.append(t.r[1:]); n.append(np.full(len(t.p) - 1, i))
        s.a, s.b = np.concatenate(a).astype(F), np.concatenate(b).astype(F)
        s.ra, s.rb, s.n = np.concatenate(ra).astype(F), np.concatenate(rb).astype(F), np.concatenate(n)
        s.centre, s.demi = (s.a + s.b) / 2, np.linalg.norm(s.b - s.a, axis=1) / 2
        s.rmax = np.maximum(s.ra, s.rb)
        s.racine = np.array([t.famille == 'racine' for t in tiges])

    def proches(s, c, portee):
        d = np.linalg.norm(s.centre - c, axis=1) - s.demi
        j = np.flatnonzero(d < portee + s.rmax * 1.9)
        # sous une racine, la matière descend jusqu'au sol : portée verticale allongée
        e = s.centre - c
        k = np.flatnonzero(s.racine[s.n] & (np.hypot(e[:, 0], e[:, 1]) - s.demi < portee + s.rmax * 1.9) & (e[:, 2] > 0) & (e[:, 2] < 1.6))
        return np.union1d(j, k)

    def tige(s, p, j, racine):
        """Distance à une tige (segments j) et rayon au point le plus proche."""
        a, ab = s.a[j], s.b[j] - s.a[j]
        ap = p[:, None] - a[None]
        t = np.clip((ap * ab).sum(2) / ((ab * ab).sum(1) + 1e-12), 0, 1)
        e = ap - t[..., None] * ab
        if racine:
            e[..., 2] = np.where(e[..., 2] < 0, e[..., 2] * .42, e[..., 2])
        r = s.ra[j] + t * (s.rb[j] - s.ra[j])
        d = np.sqrt((e * e).sum(2)) - r
        m = d.argmin(1)
        i = np.arange(len(p))
        return d[i, m], r[i, m]

    def valeur(s, p, j):
        """Distance signée (approchée) aux points p, avec les seuls segments j."""
        loin = F(9)
        d, rac = np.full(len(p), loin, F), np.full(len(p), loin, F)
        rayon, rr, fibre = np.full(len(p), .05, F), np.full(len(p), .2, F), np.zeros(len(p), F)
        for i in np.unique(s.n[j]):
            t = s.tiges[i]
            # le tronc est un peu moins profond que large, comme sur les profils
            di, ri = s.tige(p * np.array([1, 1.05, 1], F) if t.famille == 'tronc' else p, j[s.n[j] == i], s.racine[i])
            if s.racine[i]:
                rac, h = union(rac, di, F(.035))
                rr += (ri - rr) * h
            elif t.famille == 'tronc':
                d, rayon, fibre = di + s.cannelures(p, ri), ri, np.ones(len(p), F)
            else:
                d, h = union(d, di, np.clip(.75 * ri, .010, .24))
                rayon, fibre = rayon + (ri - rayon) * h, fibre * (1 - h)
        # bosses lentes : aucune tige n'est un tube parfait. Sur le tronc elles s'étirent dans le fil du bois.
        q = p * F(1.25)
        long = p * np.array([2.2, 2.2, .42], F)
        d = d + rayon * ((1 - fibre) * (.085 * bruit(q, 3) + .05 * bruit(q * F(2.5), 4)) + fibre * .035 * bruit(long, 5))
        if (rac < 8).any():
            # racines : côtes dans le fil (fonction de l'angle surtout), puis union serrée avec le tronc
            an, ray = np.arctan2(p[:, 1], p[:, 0]), np.hypot(p[:, 0], p[:, 1])
            cote = np.cos(31 * an + 1.5 * np.sin(2.2 * ray) + 2 * bruit(p * F(.8), 6))
            rac = rac + rr * (.06 * cote + .13 * bruit(p * np.array([1.5, 1.5, .8], F), 7))
            bas = np.clip((p[:, 2] - .5) / 1.6, 0, 1).astype(F)
            d, _ = union(d, rac, .05 + .13 * bas)
        return np.maximum(d, SOUS_SOL - p[:, 2])

    def cannelures(s, p, r):
        """Côtes du vieux tronc, légèrement vrillées, plus marquées en bas."""
        z = p[:, 2]
        an = np.arctan2(p[:, 1], p[:, 0] - np.interp(z, [5.4, 6, 7, 8, 8.75], [0, .1, .3, .03, .28]).astype(F)) + .10 * z
        w = np.sin(z * 1.1) * .35
        c = .55 * np.cos(5 * an + w) + .45 * np.cos(8 * an - 1.4 * w + 1.3) + .35 * np.cos(13 * an + 2 * w + .4)
        return -r * np.interp(z, [0, 2, 5, 9], [.055, .05, .035, .03]).astype(F) * c

    def maille(s, voxel, relief=None, n=16, bande=3.0):
        """Maillage quadrangulaire ; `relief(p, d)` peut ajouter un déplacement (écorce). Rend (sommets, quads, triangles)."""
        import openvdb
        grille = openvdb.FloatGrid(background=bande * voxel)
        cote = n * voxel
        # blocs traversés par une tige élargie
        r = s.rmax * 1.9 + .30
        blocs = set()
        for c, d, ray, rac in zip(s.centre, s.demi, r, s.racine[s.n]):
            h = d + ray
            lo, hi = c - h, c + h
            lo[2] = max(lo[2], SOUS_SOL - .03)
            if rac:
                lo[2] = SOUS_SOL - .03
            A, B = np.floor(lo / cote).astype(int), np.floor(hi / cote).astype(int)
            blocs.update((x, y, z) for x in range(A[0], B[0] + 1) for y in range(A[1], B[1] + 1) for z in range(A[2], B[2] + 1))
        g = (np.stack(np.meshgrid(*[np.arange(n)] * 3, indexing='ij'), -1).reshape(-1, 3) * voxel).astype(F)
        diag = cote * .867
        faits = 0
        for b in sorted(blocs):
            o = np.array(b) * cote
            c = (o + cote / 2 - voxel / 2).astype(F)
            j = s.proches(c, diag + .26)
            if not len(j):
                continue
            m = s.valeur(c[None], j)[0]
            marge = diag * 1.9 + .06
            if m > marge:
                continue
            if m < -marge:
                grille.copyFromArray(np.full((n, n, n), -bande * voxel, F), ijk=tuple(int(v) * n for v in b))
                continue
            p = g + o.astype(F)
            d = s.valeur(p, j)
            if relief is not None:
                d = relief(p, d)
            grille.copyFromArray(np.clip(d, -bande * voxel, bande * voxel).reshape(n, n, n).astype(F), ijk=tuple(int(v) * n for v in b))
            faits += 1
        pts, tris, quads = grille.convertToPolygons(isovalue=0, adaptivity=0)
        print('BLOCS', len(blocs), 'calculés', faits, 'sommets', len(pts))
        return pts.astype(F) * F(voxel), quads, tris
