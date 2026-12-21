"""Mesures portées par les sommets, pour guider les matières : courbure (creux et crêtes) et fil du bois."""
import numpy as np

import garde
import pommeau
import racines
from champ import repere
from cotes import BRANCHES, BRINS, RACINES


def pose(o, nom, v):
    a = o.data.attributes.new(nom, "FLOAT", "POINT")
    a.data.foreach_set("value", np.asarray(v, np.float32))


def points(o):
    p = np.empty(len(o.data.vertices) * 3, np.float32)
    o.data.vertices.foreach_get("co", p)
    return p.reshape(-1, 3)


def courbures(o, echelles=(("fin", 4), ("large", 60))):
    """Écart d'un sommet à sa moyenne de voisinage, le long de la normale : + crête, - creux ; 1 = écart du 95e centile."""
    p = points(o)
    n = np.empty_like(p)
    o.data.vertices.foreach_get("normal", n.reshape(-1))
    e = np.empty(len(o.data.edges) * 2, np.int32)
    o.data.edges.foreach_get("vertices", e)
    a, b = e[::2], e[1::2]
    k = np.maximum(np.bincount(a, minlength=len(p)) + np.bincount(b, minlength=len(p)), 1)
    q, fait = p.astype(np.float64), 0
    for nom, passes in echelles:
        for _ in range(passes - fait):
            q = np.stack([(np.bincount(a, q[b, i], len(p)) + np.bincount(b, q[a, i], len(p))) / k for i in range(3)], 1) * .7 + q * .3
        fait = passes
        c = ((p - q) * n).sum(1)
        pose(o, nom, np.clip(c / (np.percentile(np.abs(c), 95) + 1e-12), -2, 2))


def lignes():
    """Axes du bois : points, rayon, tours de torsade."""
    for nom, r in RACINES.items():
        c, nor = racines.trajet(r, racines.TORSADE[nom][4])
        yield c[::2, :5], nor[::2], racines.TORSADE[nom][2]
    for nom, l in BRANCHES.items():
        yield garde.ligne(l, lissage=.004), None, {"G": 1.1, "D": -1.0}.get(nom, .2)
    for l in BRINS.values():
        yield garde.ligne(l, lissage=.004), None, .15


def fil_du_bois(o, axes):
    """Coordonnées (autour, autour, le long) de l'axe le plus proche, en mètres : le grain suit chaque racine et sa torsion."""
    P, T, N, R, S, A, Q = [], [], [], [], [], [], []
    for i, (c, nor, tours) in enumerate(axes):
        t, n = repere(c[:, :3], nor)
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c[:, :3], axis=0), axis=1))]
        P.append(c[:, :3]), T.append(t), N.append(n), R.append(c[:, 3:5].mean(1)), S.append(s + i * 1.37), A.append(2 * np.pi * tours * s / s[-1]), Q.append(np.full(len(s), i))
    P, T, N = (np.vstack(v).astype(np.float32) for v in (P, T, N))
    R, S, A = (np.concatenate(v).astype(np.float32) for v in (R, S, A))
    p = points(o)
    Q = np.concatenate(Q)
    f = np.empty((len(p), 4), np.float32)
    P2 = (P ** 2).sum(1)
    for k in range(0, len(p), 16384):
        q = p[k:k + 16384]
        m = np.sqrt(np.maximum((q ** 2).sum(1)[:, None] + P2 - 2 * q @ P.T, 0)) - R
        j = np.argmin(m, 1)
        pres = m[np.arange(len(q)), j]
        m[Q[None] == Q[j][:, None]] = 1
        couture = np.clip((m.min(1) - pres) / .0016, 0, 1)  # 0 là où deux axes se disputent le grain : il s'y efface
        d = q - P[j]
        a = np.arctan2((d * np.cross(T[j], N[j])).sum(1), (d * N[j]).sum(1)) - A[j]
        f[k:k + 16384] = np.stack([np.cos(a) * R[j], np.sin(a) * R[j], S[j] + (d * T[j]).sum(1), couture], 1)
    for i, nom in enumerate(("fil_u", "fil_v", "fil_s", "couture")):
        pose(o, nom, f[:, i])


def mesure(objets):
    for o in objets:
        if o.name != "epee_ambre":
            courbures(o, (("fin", 3), ("large", 40)) if "feuille" in o.name else (("fin", 4), ("large", 60)))
        if o.name == "epee_bois":
            fil_du_bois(o, lignes())
        elif o.name == "epee_griffes":
            fil_du_bois(o, [(k[:, :5], k[:, 5:], .3) for k in pommeau.axes()])
