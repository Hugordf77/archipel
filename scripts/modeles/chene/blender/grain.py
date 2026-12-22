"""Chêne : fil du bois, plaques d'écorce et outils de maillage (numpy seul).

Les plaques sont les cellules d'un Voronoï étiré dans le fil : longues, irrégulières, elles tournent avec le bois au départ
des branches. La distance à la frontière de la cellule donne les crevasses.
"""
import numpy as np

F = np.float32


def lisse(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def aretes(Q, n):
    """Arêtes uniques d'un maillage de quadrangles et leur indice par côté de face."""
    a, b = Q, np.roll(Q, -1, 1)
    cle = np.minimum(a, b).astype(np.int64) * n + np.maximum(a, b)
    u, inv = np.unique(cle.ravel(), return_inverse=True)
    return np.stack([u // n, u % n], 1), inv.reshape(-1, 4)


def avec_raccords(E, raccords, n):
    """Ajoute les arêtes des polygones de raccord."""
    R = np.concatenate([np.stack([np.array(f), np.roll(f, -1)], 1) for f in raccords])
    cle = np.unique(np.concatenate([E.min(1) * n + E.max(1), R.min(1).astype(np.int64) * n + R.max(1)]))
    return np.stack([cle // n, cle % n], 1)


def lissage(P, E, tours, poids=None, taubin=False):
    """Moyenne des voisins ; `taubin` alterne deux pas opposés pour ne pas maigrir."""
    n = len(P)
    deg = np.bincount(E.ravel(), minlength=n).astype(F)[:, None]
    P = P.astype(F).copy()
    w = .5 if poids is None else .5 * poids[:, None]
    for t in range(tours):
        m = np.stack([np.bincount(E[:, 0], P[E[:, 1], k], n) + np.bincount(E[:, 1], P[E[:, 0], k], n) for k in range(P.shape[1])], 1) / deg
        P = (P + (m - P) * w * (-1.04 if taubin and t % 2 else 1)).astype(F)
    return P


def normales(P, Q, raccords=()):
    """Normales et aire portée par chaque sommet."""
    n = np.cross(P[Q[:, 2]] - P[Q[:, 0]], P[Q[:, 3]] - P[Q[:, 1]])
    s = np.stack([sum(np.bincount(Q[:, c], n[:, k], len(P)) for c in range(4)) for k in range(3)], 1)
    for f in raccords:
        p = P[f]
        s[f] += np.cross(p, np.roll(p, -1, 0)).sum(0)
    l = np.linalg.norm(s, axis=1)
    return (s / (l[:, None] + 1e-12)).astype(F), (l / 8).astype(F)


def raffine(P, Q, choix):
    """Coupe en quatre les quadrangles choisis. Rend sommets, quadrangles, et polygones de raccord (5 à 8 côtés)."""
    n = len(P)
    E, cote = aretes(Q, n)
    coupe = np.zeros(len(E), bool); coupe[cote[choix].ravel()] = True
    num = np.full(len(E), -1); num[coupe] = n + np.arange(coupe.sum())
    milieu = (P[E[coupe, 0]] + P[E[coupe, 1]]) / 2
    q = Q[choix]; m = num[cote[choix]]
    c = n + len(milieu) + np.arange(len(q))
    S = np.concatenate([P, milieu, P[q].mean(1)]).astype(F)
    fins = np.concatenate([np.stack([q[:, k], m[:, k], c, m[:, k - 1]], 1) for k in range(4)])
    reste = ~choix
    touche = reste & (num[cote] >= 0).any(1)
    raccord = [[v for k in range(4) for v in ((Q[f, k],) if num[cote[f, k]] < 0 else (Q[f, k], num[cote[f, k]]))] for f in np.flatnonzero(touche)]
    return S, np.concatenate([Q[reste & ~touche], fins]), [[int(v) for v in r] for r in raccord]


def paquets(P, cote, masque=None):
    """Indices de sommets groupés par cube de côté `cote`, avec le centre du groupe."""
    i = np.arange(len(P)) if masque is None else np.flatnonzero(masque)
    k = np.floor(P[i] / cote).astype(np.int64) + 2048
    cle = k[:, 0] * 4096 * 4096 + k[:, 1] * 4096 + k[:, 2]
    o = np.argsort(cle, kind='stable')
    for g in np.split(i[o], np.flatnonzero(np.diff(cle[o])) + 1):
        for s in range(0, len(g), 6000):
            yield g[s:s + 6000]


def fil(P, N, champ):
    """Direction du fil (tangente à la surface) et rayon local, fondus entre les tiges proches."""
    T = (champ.b - champ.a); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
    T = np.where(champ.racine[champ.n][:, None], -T, T)  # les racines montent vers le tronc, comme lui
    g, ray = np.zeros_like(P), np.zeros(len(P), F)
    for i in paquets(P, .30):
        p = P[i]
        c = (p.min(0) + p.max(0)) / 2
        portee = np.linalg.norm(p.max(0) - c) + .12
        j = champ.proches(c, portee)
        while len(j) < 2:
            portee *= 1.6
            j = champ.proches(c, portee)
        a, ab = champ.a[j], champ.b[j] - champ.a[j]
        ap = p[:, None] - a[None]
        t = np.clip((ap * ab).sum(2) / ((ab * ab).sum(1) + 1e-12), 0, 1)
        r = champ.ra[j] + t * (champ.rb[j] - champ.ra[j])
        e = np.linalg.norm(ap - t[..., None] * ab, axis=2) / (r + .004)
        w = np.exp(-7 * (e - e.min(1, keepdims=True))) * np.sqrt(r)
        w /= w.sum(1, keepdims=True)
        g[i] = w @ T[j]
        ray[i] = (w * r).sum(1)
    g -= N * (g * N).sum(1, keepdims=True)
    return (g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-9)).astype(F), ray


def plaques(P, N, G, large, long, aire, onde, graine, masque):
    """Voronoï étiré. Rend la distance à la crevasse (en largeurs de plaque, 0 au fond) et la part « en travers du fil »."""
    g = np.random.default_rng(graine)
    cand = np.flatnonzero(masque & (g.random(len(P)) < np.clip(2.6 * aire / (large * long), 0, 1)))
    cand = cand[g.permutation(len(cand))]
    # éclaircie : pas deux germes trop proches dans la métrique étirée
    garde = np.ones(len(cand), bool)
    Pc, pas = P[cand], float(np.median(long[cand]))
    for i in paquets(Pc, pas):
        c = Pc[i]
        m = .72 * long[cand[i]].max()
        v = np.flatnonzero(((Pc > c.min(0) - m) & (Pc < c.max(0) + m)).all(1))
        e = Pc[v][None] - c[:, None]
        gi, ni = G[cand[i]], N[cand[i]]
        a = np.einsum('ijk,ik->ij', e, gi) / long[cand[i]][:, None]
        k = np.einsum('ijk,ik->ij', e, np.cross(ni, gi)) / large[cand[i]][:, None]
        garde[i] = ~(((a * a + k * k) < .50) & (v[None] < i[:, None])).any(1)
    S = Pc[garde]
    dist, travers = np.full(len(P), .5, F), np.zeros(len(P), F)
    for i in paquets(P, pas, masque):
        p = P[i]
        m = 1.35 * long[i].max()
        v = np.flatnonzero(((S > p.min(0) - m) & (S < p.max(0) + m)).all(1))
        if len(v) < 3:
            continue
        for s in range(0, len(i), 1500):
            q = i[s:s + 1500]
            e = S[v][None] - P[q][:, None]
            a = np.einsum('ijk,ik->ij', e, G[q]) / long[q][:, None]
            c = np.einsum('ijk,ik->ij', e, np.cross(N[q], G[q])) / large[q][:, None] + onde[q][:, None]
            h = np.einsum('ijk,ik->ij', e, N[q]) / (2.2 * large[q][:, None])
            d2 = a * a + c * c + h * h
            k = np.arange(len(q)); m = d2.argmin(1)
            da, dc, dh = a - a[k, m][:, None], c - c[k, m][:, None], h - h[k, m][:, None]
            D = np.sqrt(da * da + dc * dc + dh * dh); D[k, m] = 1e9
            b = (d2 - d2[k, m][:, None]) / (2 * D); b[k, m] = 1e9
            j = b.argmin(1)
            dist[q] = b[k, j]
            travers[q] = np.abs(da[k, j]) / D[k, j]
    return dist, travers, len(S)
