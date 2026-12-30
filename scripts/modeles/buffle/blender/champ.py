"""Guerrier buffle : outils de sculpture (champs de distance maillés par OpenVDB), facettes, mèches et peinture par sommet.

Repère : mètres, face vers -Y, sa droite vers -X, sol à z = 0.
Une pièce est un dictionnaire : nom, v (n×3), f (m×4, -1 en quatrième pour un triangle), col (n×3, linéaire),
rug (rugosité), met (métal), os (os qui la porte, ou « peau » pour des poids répartis), mat (famille de matière).
"""
import os

import numpy as np
import openvdb

F = np.float32
RACINE = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../.."))
SORTIE = os.path.join(RACINE, "captures/blender/buffle")
CACHE = os.path.join(SORTIE, "cache")


# --- petites aides -------------------------------------------------------------------------------------------------
def V(*a):
    return np.array(a, float)


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def lisse(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def rot(axe, deg):
    a = np.radians(deg)
    x, y, z = unit(axe)
    c, s = np.cos(a), np.sin(a)
    K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) * c + s * K + (1 - c) * np.outer([x, y, z], [x, y, z])


def hexa(h):
    """#rrggbb vers linéaire."""
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def bruit(p, freq, graine):
    """Bruit de valeurs lissé, de -1 à 1."""
    r = np.random.default_rng(graine)
    tab = r.uniform(-1, 1, (32, 32, 32)).astype(F)
    q = np.asarray(p, F) * np.asarray(freq, F) + r.uniform(0, 32, 3).astype(F)
    i = np.floor(q).astype(np.int32)
    t = q - i
    t = t * t * (3 - 2 * t)
    i &= 31
    j = (i + 1) & 31
    res = np.zeros(len(q), F)
    for a in (0, 1):
        x = j[:, 0] if a else i[:, 0]
        wa = t[:, 0] if a else 1 - t[:, 0]
        for b in (0, 1):
            y = j[:, 1] if b else i[:, 1]
            wb = wa * (t[:, 1] if b else 1 - t[:, 1])
            res += wb * ((1 - t[:, 2]) * tab[x, y, i[:, 2]] + t[:, 2] * tab[x, y, j[:, 2]])
    return res


def fbm(p, freq, graine, n=3):
    return sum(bruit(p, freq * 2.1 ** k, graine + k) * .5 ** k for k in range(n)) / sum(.5 ** k for k in range(n))


def courbe(pts, n):
    """Catmull-Rom passant par pts (k×d), n points répartis en longueur."""
    p = np.asarray(pts, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    res = []
    for i in range(1, len(p) - 2):
        t = np.linspace(0, 1, 24, endpoint=False)[:, None]
        a, b, c, d = p[i - 1:i + 3]
        res.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    q = np.vstack(res + [p[-2:-1]])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q[:, :3], axis=0), axis=1))]
    u = np.linspace(0, s[-1], n)
    return np.stack([np.interp(u, s, q[:, k]) for k in range(q.shape[1])], 1)


def plis(P, axe, freq, graine, crete=.65):
    """Plis de tissu couchés le long de `axe` : crêtes fines, creux larges ; environ -1 à 1."""
    a = unit(axe).astype(F)
    q = P - (P @ a)[:, None] * a * F(.80)
    q = q + F(.35 / freq) * np.stack([bruit(P, freq * .5, graine + 50 + k) for k in range(3)], 1)
    n = bruit(q, freq, graine)
    return (1 - crete) * n + crete * (1 - 2.4 * np.abs(n))


# --- volumes ---------------------------------------------------------------------------------------------------------
def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * h * k / 6


def smax(a, b, k):
    return -smin(-a, -b, k)


def ell(P, c, r, m=None):
    q = P - np.asarray(c, F)
    if m is not None:
        q = q @ np.asarray(m, F)
    r = np.asarray(r, F)
    a, b = np.linalg.norm(q / r, axis=1), np.linalg.norm(q / (r * r), axis=1)
    return a * (a - 1) / np.maximum(b, 1e-6)


def cap(P, a, b, ra, rb):
    a, ab = np.asarray(a, F), np.asarray(b, F) - np.asarray(a, F)
    q = P - a
    t = np.clip(q @ ab / (ab @ ab), 0, 1)
    return np.linalg.norm(q - t[:, None] * ab, axis=1) - (ra + (rb - ra) * t).astype(F)


def boite(P, c, h, r, m=None):
    q = P - np.asarray(c, F)
    if m is not None:
        q = q @ np.asarray(m, F)
    q = np.abs(q) - (np.asarray(h, F) - F(r))
    return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - F(r)


def fil(P, c, r):
    """Distance à une ligne brisée c (n×3), rayon par point : (distance, abscisse 0..1)."""
    d, u = np.full(len(P), 9, F), np.zeros(len(P), F)
    n = len(c) - 1
    for i in range(n):
        a, ab = c[i].astype(F), (c[i + 1] - c[i]).astype(F)
        q = P - a
        t = np.clip(q @ ab / max(float(ab @ ab), 1e-12), 0, 1)
        e = np.linalg.norm(q - t[:, None] * ab, axis=1) - (r[i] + (r[i + 1] - r[i]) * t).astype(F)
        k = e < d
        d[k], u[k] = e[k], ((i + t) / n)[k]
    return d, u


# --- maillage --------------------------------------------------------------------------------------------------------
def maille(champ, mini, maxi, pas, marge=.02, miettes=True):
    """Surface zéro du champ(P). Calcul fin dans une bande repérée sur une grille quatre fois plus large."""
    mini, maxi, g = np.asarray(mini, float), np.asarray(maxi, float), 4
    dim = np.ceil((maxi - mini) / pas / g).astype(int) + 1
    cg = np.stack(np.meshgrid(*[mini[i] + (np.arange(dim[i]) * g + g / 2 - .5) * pas for i in range(3)], indexing="ij"), -1).reshape(-1, 3).astype(F)
    f0 = np.concatenate([champ(cg[i:i + 400000]) for i in range(0, len(cg), 400000)]).reshape(dim)
    bande = np.abs(f0) < marge + 5 * pas
    vol = np.where(f0 > 0, 1, -1).astype(F) * F(3 * pas)
    for k in range(3):
        vol, bande = vol.repeat(g, k), bande.repeat(g, k)
    idx = np.argwhere(bande)
    f = np.empty(len(idx), F)
    for i in range(0, len(idx), 400000):
        f[i:i + 400000] = champ((mini + idx[i:i + 400000] * pas).astype(F))
    vol[tuple(idx.T)] = np.clip(f, -3 * pas, 3 * pas)
    grille = openvdb.FloatGrid(3 * pas)
    grille.copyFromArray(vol)
    v, q = grille.convertToQuads(0.0)
    v, q = v * pas + mini, q.astype(np.int64)
    a, b, c, d = (v[q[:, k]] for k in range(4))
    if np.einsum("ij,ij->", np.cross(c - a, d - b), (a + b + c + d)) < 0:
        q = q[:, ::-1]
    if miettes:
        v, q = sans_miettes(v, q)
    return v, q


def sans_miettes(v, q, garde_min=.03):
    lab = np.arange(len(v))
    while True:
        m = lab[q].min(1)
        n = lab.copy()
        np.minimum.at(n, q.ravel(), np.repeat(m, 4))
        n = n[n]
        if (n == lab).all():
            break
        lab = n
    nb = np.bincount(lab, minlength=len(v))
    ok = nb[lab] > garde_min * nb.max()
    q = q[ok[q[:, 0]]]
    ids, inv = np.unique(q, return_inverse=True)
    return v[ids], inv.reshape(-1, 4)


def aretes(f):
    f = np.asarray(f)
    tri = f[:, 3] < 0
    e = [f[:, [0, 1]], f[:, [1, 2]], f[~tri][:, [2, 3]], f[~tri][:, [3, 0]], f[tri][:, [2, 0]]]
    e = np.sort(np.vstack(e), 1)
    k = np.unique(e[:, 0].astype(np.int64) * (f.max() + 1) + e[:, 1])
    return np.stack([k // (f.max() + 1), k % (f.max() + 1)], 1)


def normales(v, f):
    f = np.asarray(f)
    d = np.where(f[:, 3] < 0, f[:, 0], f[:, 3])
    n = np.cross(v[f[:, 2]] - v[f[:, 0]], v[d] - v[f[:, 1]])
    n = np.where((f[:, 3] < 0)[:, None], np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), n)
    r = np.zeros_like(v, dtype=float)
    for c in range(4):
        i = f[:, c] if c < 3 else d
        for k in range(3):
            r[:, k] += np.bincount(i, n[:, k], len(v))
    return unit(r)


def moyenne(x, e, tours=1):
    """Moyenne sur les voisins, plusieurs tours."""
    x = np.asarray(x, float)
    n = len(x)
    deg = np.bincount(e.ravel(), minlength=n) + 1.0
    un = x.ndim == 1
    x = x[:, None] if un else x
    for _ in range(tours):
        y = x.copy()
        for k in range(x.shape[1]):
            y[:, k] += np.bincount(e[:, 0], x[e[:, 1], k], n) + np.bincount(e[:, 1], x[e[:, 0], k], n)
        x = y / deg[:, None]
    return x[:, 0] if un else x


def courbure(v, f, tours=6):
    """Relief signé autour de chaque sommet : + sur une arête, - dans un creux ; environ -1 à 1."""
    e, n = aretes(f), normales(v, f)
    l = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1).mean()
    m = moyenne(v, e, tours)
    return moyenne(np.clip(((v - m) * n).sum(1) / (l * .28 * tours ** .75), -1, 1), e, 1)


def facettes(v, f, taille, force=1.0, graine=1, angle=.05, ou=None):
    """Aplatit la surface en plans taillés au ciseau, de largeur `taille`, reliés par des arêtes douces."""
    r = np.random.default_rng(graine)
    e = aretes(f)
    n = moyenne(normales(v, f), e, 8)
    n = unit(n)
    ordre, g = r.permutation(len(v))[:60000], []
    cases = {}
    for i in ordre:  # tirage à distance minimale
        c = tuple(np.floor(v[i] / taille).astype(int))
        if all(((v[i] - v[j]) ** 2).sum() > (taille * .8) ** 2 for a in (-1, 0, 1) for b in (-1, 0, 1) for d in (-1, 0, 1)
               for j in cases.get((c[0] + a, c[1] + b, c[2] + d), ())):
            cases.setdefault(c, []).append(i)
            g.append(i)
    gp = v[g].astype(F)
    gn = unit(n[g] + r.normal(size=(len(g), 3)) * angle).astype(F)
    h, bombe = np.zeros(len(v), F), np.zeros(len(v), F)
    for i in range(0, len(v), 20000):
        w = v[i:i + 20000].astype(F)
        d = (w * w).sum(1)[:, None] + (gp * gp).sum(1)[None] - 2 * w @ gp.T
        k = np.argpartition(d, min(5, len(g) - 1), 1)[:, :5]
        o = np.einsum("ij,ikj->ik", w, gn[k]) - (gp[k] * gn[k]).sum(2)
        bombe[i:i + 20000] = np.einsum("ij,ikj->i", n[i:i + 20000].astype(F), gp[k] - w[:, None]) / 5
        h[i:i + 20000] = o.max(1)  # surface bombée : plan tangent le plus proche, donc un vrai polyèdre
    # dans un creux ou un repli, on ne taille pas : les plans s'y croiseraient en marches
    h = moyenne(np.clip(h, -taille * .10, taille * .04) * lisse(taille * .01, -taille * .03, moyenne(bombe, e, 6)), e, 2)
    w = force if ou is None else force * ou[:, None]
    return v - n * h[:, None] * w


# --- pièces ----------------------------------------------------------------------------------------------------------
def piece(nom, v, f, col, rug=.75, met=0., os="tronc", mat="cuir", **plus):
    v, f = np.asarray(v, F), np.asarray(f, np.int32)
    if f.shape[1] == 3:
        f = np.hstack([f, -np.ones((len(f), 1), np.int32)])
    col = np.broadcast_to(np.asarray(col, F), (len(v), 3)).copy()
    return dict(nom=nom, v=v, f=f, col=np.clip(col, 0, 1), rug=np.broadcast_to(np.asarray(rug, F), len(v)).copy(),
                met=np.broadcast_to(np.asarray(met, F), len(v)).copy(), os=os, mat=mat, **plus)


def pelage(nom, v, f, masque, dens, sens, l, w, graine, base, bout, os, clair=.5, des=.10, leve=.05, bombe=.2, plat=.4, chute=.0, anneaux=6):
    """Couvre la peau `masque` de mèches couchées ; dens par m², sens(p, n) donne la direction du poil."""
    r = np.random.default_rng(graine)
    n = normales(v, f)
    d = np.where(f[:, 3] < 0, f[:, 0], f[:, 3])
    aire = .5 * np.linalg.norm(np.cross(v[f[:, 2]] - v[f[:, 0]], v[d] - v[f[:, 1]]), axis=1) * masque[f[:, 0]]
    nb = int(aire.sum() * dens)
    i = f[r.choice(len(f), nb, p=aire / aire.sum()), 0]
    p, m = v[i].astype(float), n[i]
    k = unit(sens(p, m))
    k = unit(k - m * (k * m).sum(1)[:, None]) + m * leve
    epi = .5 + .5 * bruit(p, 14, graine + 1)                 # épis : longueur et teinte varient par touffes
    a, g, t, c = meches(p - m * .0015, k, l * r.uniform(.65, 1.2, nb) * (.75 + .5 * epi), w * r.uniform(.7, 1.3, nb), chute, graine, anneaux, plat, des, m, bombe)
    col = (base + (bout - base) * (clair * t ** 1.3)[:, None]) * (r.uniform(.8, 1.2, nb) * (.82 + .36 * epi))[c][:, None]
    return piece(nom, a, g, col, .95, 0, os, "poil")


def soude(nom, ps, **k):
    """Réunit des pièces en une seule."""
    d, fs = 0, []
    for p in ps:
        f = p["f"].copy()
        f[f >= 0] += d
        fs.append(f)
        d += len(p["v"])
    r = {**ps[0], **k, "nom": nom, "f": np.vstack(fs)}
    for c in ("v", "col", "rug", "met"):
        r[c] = np.concatenate([p[c] for p in ps])
    return r


def range_(module, pieces):
    os.makedirs(CACHE, exist_ok=True)
    d = {}
    for p in pieces:
        for k, x in p.items():
            if k != "nom":
                d[p["nom"] + "|" + k] = np.asarray(x)
    np.savez(os.path.join(CACHE, module + ".npz"), **d)
    for p in pieces:
        print("PIECE", module, p["nom"], len(p["v"]), "sommets", p["v"].min(0).round(2), p["v"].max(0).round(2), flush=True)


def lit(module):
    d = np.load(os.path.join(CACHE, module + ".npz"))
    r = {}
    for k in d.files:
        n, c = k.split("|")
        x = d[k]
        r.setdefault(n, {"nom": n})[c] = str(x) if x.ndim == 0 and x.dtype.kind == "U" else x
    return list(r.values())


def miroir(p, nom=None, **k):
    q = {**p, "v": p["v"] * np.array([-1, 1, 1], F), "f": p["f"].copy()}
    t = p["f"][:, 3] < 0
    q["f"][~t] = p["f"][~t][:, ::-1]
    q["f"][t, :3] = p["f"][t][:, [2, 1, 0]]
    q["nom"] = nom or p["nom"]
    q.update(k)
    return q


# --- surfaces réglées ------------------------------------------------------------------------------------------------
def nappe(S, boucle=False, garde=None):
    """Quadrillage S (nu×nv×3) ; garde : cases conservées (déchirures)."""
    nu, nv = S.shape[:2]
    i, j = np.meshgrid(np.arange(nu if boucle else nu - 1), np.arange(nv - 1), indexing="ij")
    k = (i + 1) % nu
    f = np.stack([i * nv + j, k * nv + j, k * nv + j + 1, i * nv + j + 1], -1)
    if garde is not None:
        f = f[garde[:f.shape[0], :f.shape[1]]]
    f = f.reshape(-1, 4)
    ids, inv = np.unique(f, return_inverse=True)
    return S.reshape(-1, 3)[ids], inv.reshape(-1, 4), ids


def bord(f):
    e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 3]], f[:, [3, 0]]])
    k = np.sort(e, 1)
    k = k[:, 0].astype(np.int64) * (f.max() + 1) + k[:, 1]
    _, i, c = np.unique(k, return_index=True, return_counts=True)
    return e[i[c == 1]]


def lisse_bord(v, f, tours=4):
    """Adoucit les marches d'escalier au bord d'une déchirure."""
    b = bord(f)
    n = len(v)
    d = np.bincount(b.ravel(), minlength=n)
    s = d > 0
    v = v.astype(float).copy()
    for _ in range(tours):
        m = np.stack([np.bincount(b[:, 0], v[b[:, 1], k], n) + np.bincount(b[:, 1], v[b[:, 0], k], n) for k in range(3)], 1)
        v[s] = .5 * v[s] + .5 * m[s] / d[s, None]
    return v


def epaissit(v, f, ep, ids=None):
    """Donne une épaisseur au tissu ; ep constant ou par sommet. Rend v, f et l'origine de chaque sommet."""
    n = normales(v, f)
    ep = np.broadcast_to(ep, len(v))[:, None]
    b = bord(f)
    N = len(v)
    w = np.vstack([v + n * ep / 2, v - n * ep / 2])
    g = np.vstack([f, f[:, ::-1] + N, np.stack([b[:, 1], b[:, 0], b[:, 0] + N, b[:, 1] + N], 1)])
    return w, g, np.r_[np.arange(N), np.arange(N)]


def tuyau(c, r, cotes=12, plat=1.0, haut=None, bouts=True, vrille=0.):
    """Tube le long de c, rayon r par point ; plat < 1 : section aplatie dans la direction `haut`."""
    c = np.asarray(c, float)
    r = np.broadcast_to(r, len(c))
    t = unit(np.gradient(c, axis=0))
    h = unit(np.asarray(haut if haut is not None else (0, 0, 1), float))
    h = np.broadcast_to(h, c.shape).copy()
    pr = None
    U = np.zeros_like(c)
    for i in range(len(c)):
        x = h[i] if haut is not None or pr is None else pr
        x = x - (x @ t[i]) * t[i]
        if np.linalg.norm(x) < 1e-4:
            x = np.cross(t[i], [1, .3, .2])
        U[i] = pr = unit(x)
    W = np.cross(t, U)
    a = np.linspace(0, 2 * np.pi, cotes, endpoint=False)[None] + np.linspace(0, vrille, len(c))[:, None]
    S = c[:, None] + (np.cos(a)[..., None] * U[:, None] * plat + np.sin(a)[..., None] * W[:, None]) * np.asarray(r)[:, None, None]
    n, m = len(c), cotes
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m), indexing="ij")
    k = (j + 1) % m
    f = np.stack([i * m + j, i * m + k, (i + 1) * m + k, (i + 1) * m + j], -1).reshape(-1, 4)
    v = S.reshape(-1, 3)
    if bouts:
        v = np.vstack([v, c[:1], c[-1:]])
        j = np.arange(m)
        k, z = (j + 1) % m, -np.ones(m, int)
        f = np.vstack([f, np.stack([k, j, np.full(m, n * m), z], 1), np.stack([(n - 1) * m + j, (n - 1) * m + k, np.full(m, n * m + 1), z], 1)])
    return v, f[:, [0, 1, 2, 3]]


def meches(p, d, l, w, chute=.5, graine=3, n=6, plat=.42, desordre=.25, normale=None, bombe=0.):
    """Mèches sculptées : p racines, d directions, l longueurs, w largeurs. Rend v, f, abscisse 0..1, numéro de mèche."""
    r = np.random.default_rng(graine)
    p, d = np.asarray(p, float), unit(np.asarray(d, float) + r.normal(size=np.shape(p)) * desordre)
    l, w = np.broadcast_to(l, len(p)), np.broadcast_to(w, len(p))
    t = np.linspace(0, 1, n)[None, :, None]
    lat = unit(np.cross(d, normale if normale is not None else np.array([0, 0, 1.]) + r.normal(size=p.shape) * .1))
    dos = np.cross(lat, d)
    co = r.normal(size=(len(p), 1, 1)) * .16
    c = p[:, None] + d[:, None] * l[:, None, None] * t + lat[:, None] * (co * l[:, None, None] * t ** 2)
    c = c + np.array([0, 0, -1.]) * chute * l[:, None, None] * t ** 2
    if bombe:  # la mèche suit la rondeur du crâne au lieu de filer tout droit
        c = c - normale[:, None] * (l[:, None, None] * t) ** 2 / (2 * bombe)
    ray = w[:, None, None] * (1 - t ** 1.7) * (.72 + .5 * np.sin(np.pi * np.minimum(t * 1.3, 1))) + 1e-4
    S = np.stack([c + lat[:, None] * ray, c + dos[:, None] * ray * plat, c - lat[:, None] * ray, c - dos[:, None] * ray * plat], 2)
    N = len(p)
    v = S.reshape(-1, 3)
    i, j, k = np.meshgrid(np.arange(N), np.arange(n - 1), np.arange(4), indexing="ij")
    b = (i * n + j) * 4
    f = np.stack([b + k, b + 4 + k, b + 4 + (k + 1) % 4, b + (k + 1) % 4], -1).reshape(-1, 4)
    a = v[f[:, 0]]
    if np.einsum("ij,ij->", np.cross(v[f[:, 2]] - a, v[f[:, 3]] - v[f[:, 1]]), a - np.repeat(c.reshape(-1, 3), 4, 0)[f[:, 0]]) < 0:
        f = f[:, ::-1]
    return v, f, np.broadcast_to(t, (N, n, 4)).reshape(-1), np.repeat(np.arange(N), n * 4)


# --- peinture --------------------------------------------------------------------------------------------------------
def peint(v, f, base, clair=.35, sombre=.5, tache=.16, graine=7, freq=9., touche=None, tours=6, arete=None):
    """Couleur peinte : nappes de teinte, touches, creux assombris et arêtes usées plus claires."""
    base = np.broadcast_to(np.asarray(base, float), (len(v), 3))
    c = courbure(v, f, tours)
    g = courbure(v, f, tours * 5)
    m = 1 + tache * fbm(v, freq, graine) + tache * .6 * bruit(v, freq * 7, graine + 9)
    if touche is not None:  # coups de pinceau étirés le long d'un axe
        a = unit(touche).astype(F)
        q = v.astype(F) - (v.astype(F) @ a)[:, None] * a * F(.86)
        m = m + tache * .9 * bruit(q, freq * 6, graine + 12)
    m = m * (1 - sombre * np.clip(-c, 0, 1)) * (1 - sombre * .7 * np.clip(-g, 0, 1))
    r = base * m[:, None]
    ch = np.array([1.06, 1.0, .93])
    r = r * (1 + .10 * bruit(v, freq * .6, graine + 20)[:, None] * (ch - 1) * 8)
    k = np.clip(c - .05, 0, 1) * (.55 + .45 * bruit(v, freq * 4, graine + 30))
    cible = np.asarray(arete, float) if arete is not None else np.minimum(base * 2.3 + .03, 1)
    return np.clip(r + (cible - r) * np.clip(clair * 1.8 * k, 0, .85)[:, None], 0, 1)


# --- carrure ----------------------------------------------------------------------------------------------------------
GRAND = 1.08        # échelle générale : environ 2,90 m au sommet du crâne
JAMBES, BUSTE = .070, .085   # mètres ajoutés aux cuisses et au buste


def carrure(p):
    """Le même corps en plus imposant : buste élargi, tête rentrée vers l'avant, prête à charger. Appliqué au chargement."""
    v, o = p["v"].astype(float).copy(), p["os"]
    # torse bombé, taille fine
    if o not in ("tete", "machoire", "arme", "sol", "cape") and not o.startswith(("bras", "avantbras", "main")):
        z = v[:, 2].copy()
        epaule = o.startswith("epaule")
        taille = np.exp(-(np.maximum(np.abs(z - 1.46) - .06, 0) / .17) ** 2) * (not epaule)
        coffre = np.exp(-((z - 1.88) / .20) ** 2)
        v[:, 0] *= 1 - .17 * taille + .05 * coffre * (not epaule)
        v[:, 1] *= 1 - .10 * taille
        v[:, 1] -= .075 * coffre * lisse(.10, -.22, v[:, 1])
    large = lambda z: 1 + .075 * lisse(1.00, 1.70, z)
    prof = lambda z: 1 + .07 * lisse(1.10, 1.75, z)
    if o in ("tete", "machoire"):
        v += [0, -.070, -.008]
    elif o == "arme":                      # la hache suit le poing sans se déformer
        v[:, 0] += -.675 * (large(1.215) - 1)
        v[:, 1] += -.07 * (prof(1.215) - 1)
    elif o != "sol":
        v[:, 0] *= large(v[:, 2])
        v[:, 1] *= prof(v[:, 2])
        if p["nom"] in ("perles", "bagues", "bronze_collier", "crocs", "echarpe_haut"):
            v[:, 1] -= .015
    if o in ("tete", "machoire") or p["nom"] in ("perles", "bagues", "bronze_collier", "crocs"):  # la tête et le collier montent d'un bloc, le corps s'étire
        v[:, 2] += JAMBES + BUSTE
    elif o == "arme":
        v[:, 2] += JAMBES
    elif o != "sol":
        z = v[:, 2]
        if o.startswith("main"):
            z = np.full(len(v), 1.2)
        v[:, 2] += JAMBES * np.clip((z - .42) / .60, 0, 1) + BUSTE * np.clip((z - 1.64) / .20, 0, 1)
    return {**p, "v": (v * GRAND).astype(F)}
