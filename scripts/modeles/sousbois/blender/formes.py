"""Sous-bois de la forêt de sapins (docs/foret-sapins/PROMPT.md, famille A) : formes, numpy seul. Z haut, mètres.

Chaque fabrique rend un dictionnaire : S sommets, T triangles et/ou Q quadrangles, et des attributs par sommet.
"""
import numpy as np

uni = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)
fond = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))


# ---------------------------------------------------------------------------------------------------- bruits du plan
def _h(i, j, g):
    n = (i.astype(np.int64) * 374761393 + j.astype(np.int64) * 668265263 + g * 2246822519) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFFFF) / 0xFFFFFF


def bruit(x, y, taille, g=0, octaves=3):
    """Bruit lisse, de -1 à 1 environ ; taille : longueur d'onde en mètres."""
    s, a, tot = 0., 1., 0.
    for o in range(octaves):
        u, v = np.asarray(x) / taille * 2 ** o + 17.3 * o, np.asarray(y) / taille * 2 ** o - 9.1 * o
        i, j = np.floor(u), np.floor(v)
        f, k = u - i, v - j
        f, k = f * f * (3 - 2 * f), k * k * (3 - 2 * k)
        h = lambda a_, b_: _h(i + a_, j + b_, g + o * 31)
        s = s + a * ((h(0, 0) * (1 - f) + h(1, 0) * f) * (1 - k) + (h(0, 1) * (1 - f) + h(1, 1) * f) * k)
        tot += a; a *= .5
    return s / tot * 2 - 1


def bruit_carreau(x, y, cote, n, g=0, octaves=3):
    """Bruit sans raccord sur un carreau de `cote` m : n mailles par côté à la première octave."""
    s, a, tot = 0., 1., 0.
    for o in range(octaves):
        m = n * 2 ** o
        u, v = np.asarray(x) / cote * m, np.asarray(y) / cote * m
        i, j = np.floor(u), np.floor(v)
        f, k = u - i, v - j
        f, k = f * f * (3 - 2 * f), k * k * (3 - 2 * k)
        h = lambda a_, b_: _h((i + a_) % m, (j + b_) % m, g + o * 31)
        s = s + a * ((h(0, 0) * (1 - f) + h(1, 0) * f) * (1 - k) + (h(0, 1) * (1 - f) + h(1, 1) * f) * k)
        tot += a; a *= .5
    return s / tot * 2 - 1


def bosses(x, y, taille, g=0):
    """Coussinets : 1 au milieu de chaque bosse, 0 dans les creux qui les séparent."""
    u, v = np.asarray(x) / taille, np.asarray(y) / taille
    i, j = np.floor(u), np.floor(v)
    d = np.full(np.shape(u), 9.)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            px, py = i + a + .15 + .7 * _h(i + a, j + b, g), j + b + .15 + .7 * _h(i + a, j + b, g + 5)
            d = np.minimum(d, np.hypot(u - px, v - py))
    return np.clip(1 - (d / .85) ** 2, 0, 1)


# ---------------------------------------------------------------------------------------------------- le carré témoin
TRONC = (-.80, 1.12)  # pied du sapin
# coussins de mousse : x, y, demi-axes, épaisseur
COUSSINS = [(-.62, .02, .52, .33, .085), (.14, .36, .30, .20, .060), (.98, -.52, .27, .22, .070), (-1.22, -.72, .30, .21, .055), (1.35, .55, .33, .25, .06),
            (-.98, -.22, .30, .17, .045), (-.28, -.24, .20, .12, .035), (.72, -.72, .16, .11, .035), (1.22, -.36, .20, .13, .04), (-1.55, .55, .34, .20, .05), (.42, 1.05, .26, .15, .04), (-.55, -1.25, .15, .10, .03)]


def sol(x, y):
    d = np.hypot(np.asarray(x) - TRONC[0], np.asarray(y) - TRONC[1])
    return bruit(x, y, 1.5, 3, 2) * .055 + bruit(x, y, .33, 8, 3) * .014 + .16 * np.exp(-(d / .55) ** 2)


def mousse(x, y, coussins=COUSSINS, graine=0):
    """Épaisseur de mousse et présence (0 à 1, bord effiloché)."""
    e, p = 0., 0.
    fr = .52 * bruit(x, y, .21, 21 + graine, 3) + .20 * bruit(x, y, .045, 22 + graine, 2)
    for cx, cy, rx, ry, h in coussins:
        d = np.hypot((np.asarray(x) - cx) / rx, (np.asarray(y) - cy) / ry) + fr
        k = np.clip(1 - np.maximum(d, 0) ** 2, 0, 1) ** .85
        b = .52 + .48 * np.sqrt(bosses(x, y, .135, int(cx * 100) % 97))
        e = np.maximum(e, h * k * b)
        p = np.maximum(p, fond(1.32, .88, d) ** 1.6)  # touffes de plus en plus rares vers le bord
    return e, p


def terrain(x, y):
    return sol(x, y) + mousse(x, y)[0]


def normales(x, y, f=terrain, e=.006):
    return uni(np.stack([(f(x - e, y) - f(x + e, y)) / (2 * e), (f(x, y - e) - f(x, y + e)) / (2 * e), np.ones(np.shape(x))], -1))


def grille(demi, n, serre=3.2):
    """Grille carrée, fine au centre et lâche au bord."""
    t = np.linspace(-1, 1, n)
    a = np.sinh(t * serre) / np.sinh(serre) * demi
    x, y = np.meshgrid(a, a)
    k = np.arange(n * n).reshape(n, n)
    return x.ravel(), y.ravel(), np.stack([k[:-1, :-1], k[:-1, 1:], k[1:, 1:], k[1:, :-1]], -1).reshape(-1, 4)


# ---------------------------------------------------------------------------------------------------- litière
def pelote(g, n=90, r=.05, haut=.006, long=.0165):
    """Une poignée d'aiguilles mortes, jetées en tous sens : à quatre faces, un peu arquées, parfois brisées."""
    a = g.uniform(0, 6.283, n)
    d, w0 = r * np.sqrt(g.random(n)), g.uniform(0, 6.283, n)
    c = np.stack([np.cos(w0) * d, np.sin(w0) * d, g.uniform(.0004, haut, n)], 1)
    L = long * g.uniform(.72, 1.18, n) * np.where(g.random(n) < .16, g.uniform(.35, .7, n), 1)
    pi = np.radians(g.normal(0, 11, n))
    t = np.stack([np.cos(a) * np.cos(pi), np.sin(a) * np.cos(pi), np.sin(pi)], 1)
    lar = np.stack([-np.sin(a), np.cos(a), g.normal(0, .5, n)], 1)
    lar = uni(lar - t * (lar * t).sum(1, keepdims=True))
    ep = np.cross(t, lar)
    w = .00062 * g.uniform(.8, 1.2, n)[:, None]
    arc = (g.normal(0, .07, n) * L)[:, None] * lar
    S = []
    # trois sections en losange : pied, milieu, pointe effilée
    for s, k, m in ((-.5, .75, 0), (0, 1, 1), (.36, .8, .5)):
        o = c + t * (L * s)[:, None] + arc * m
        S += [o - lar * w * k, o + ep * w * k * .75, o + lar * w * k, o - ep * w * k * .75]
    S.append(c + t * (L * .5)[:, None])
    S = np.stack(S, 1)
    q = [[s * 4 + c_, s * 4 + (c_ + 1) % 4, s * 4 + 4 + (c_ + 1) % 4, s * 4 + 4 + c_] for s in range(2) for c_ in range(4)]
    b = np.arange(n)[:, None, None] * 13
    T = np.concatenate([np.array([[8 + c_, 8 + (c_ + 1) % 4, 12] for c_ in range(4)]), [[0, 2, 1], [0, 3, 2]]])
    s = np.tile(np.r_[np.zeros(4), np.full(4, .5), np.full(4, .86), 1], n)
    return dict(S=S.reshape(-1, 3), Q=(np.array(q)[None] + b).reshape(-1, 4), T=(T[None] + b).reshape(-1, 3), s=s)


def tube(p, r, pans=7, irr=0., g=None):
    """Tube le long d'une ligne, bouts fermés."""
    t = uni(np.gradient(p, axis=0))
    u = np.cross(t[0], (0, 0, 1) if abs(t[0][2]) < .9 else (1, 0, 0)); S = []
    a = np.arange(pans) / pans * 2 * np.pi
    for k in range(len(p)):
        u = uni(u - t[k] * (u @ t[k])); w = np.cross(t[k], u)
        e = 1 + (irr * g.normal(0, 1, pans) if g is not None else 0)
        S.append(p[k] + r[k] * ((np.cos(a) * e)[:, None] * u + (np.sin(a) * e)[:, None] * w))
    n = len(p)
    S += [p[:1], p[-1:]]
    q = [(k * pans + c, k * pans + (c + 1) % pans, (k + 1) * pans + (c + 1) % pans, (k + 1) * pans + c) for k in range(n - 1) for c in range(pans)]
    f = [(n * pans, (c + 1) % pans, c) for c in range(pans)] + [(n * pans + 1, (n - 1) * pans + c, (n - 1) * pans + (c + 1) % pans) for c in range(pans)]
    return dict(S=np.concatenate(S), Q=np.array(q), T=np.array(f), s=np.r_[np.repeat(np.linspace(0, 1, n), pans), 0, 1])


def joindre(l):
    out, k = {}, 0
    for d in l:
        for c, v in d.items():
            out.setdefault(c, []).append(np.asarray(v) + k if c in 'TQ' else v)
        k += len(d['S'])
    return {c: np.concatenate(v) for c, v in out.items()}


def brindille(g, L=.05, r=.0011, rameaux=0):
    """Bout de bois mort : coudes, départs de rameaux cassés net."""
    n = 9
    d = uni(np.cumsum(g.normal(0, .16, (n, 3)) * [1, 1, .35], 0) + [1, 0, 0])
    p = np.r_[np.zeros((1, 3)), np.cumsum(d * L / (n - 1), 0)[:-1]] - [L / 2, 0, -r]
    l = [tube(p, r * np.linspace(1.1, .65, n) * (1 + .12 * g.normal(0, 1, n)), 6, .08, g)]
    for _ in range(rameaux):
        k = int(g.integers(1, n - 1)); a = g.uniform(.6, 1.2) * g.choice([-1, 1])
        v = uni(np.array([d[k][0] * np.cos(a) - d[k][1] * np.sin(a), d[k][0] * np.sin(a) + d[k][1] * np.cos(a), g.uniform(0, .3)]))
        l.append(tube(p[k] + v * np.linspace(0, L * g.uniform(.08, .35), 4)[:, None], r * np.linspace(.6, .4, 4), 5, .08, g))
    return joindre(l)


def ecaille():
    """Écaille de pomme de pin tombée : éventail bombé, plus sombre au pied."""
    v = np.linspace(0, 1, 6); L, W = .021, .0075
    w = W * np.sin(np.pi * np.clip(v * .72 + .10, 0, 1)) ** .8
    S = np.stack([np.stack([k * w, v * L, .0035 * np.sin(v * 2.6) + .0022 * (1 - k * k) * v], 1) for k in (-1, -.5, 0, .5, 1)], 1).reshape(-1, 3)
    q = [(i * 5 + c, i * 5 + c + 1, i * 5 + 6 + c, i * 5 + 5 + c) for i in range(5) for c in range(4)]
    return dict(S=S - [0, L / 2, 0], Q=np.array(q), s=np.repeat(v, 5))


# ---------------------------------------------------------------------------------------------------- mousse
def pousse_mousse(g, H=.019, n=38):
    """Une tige de mousse : feuilles étroites en spirale, dressées puis recourbées ; h : 0 au pied, 1 en tête."""
    k = np.arange(n); t = (k + .5) / n
    pli = g.normal(0, .22, 2)
    c = np.stack([pli[0] * H * t ** 2, pli[1] * H * t ** 2, H * t], -1)
    a = k * 2.39996 + g.normal(0, .25, n)
    out = np.stack([np.cos(a), np.sin(a), 0 * a], 1)
    e = np.radians(28 + 48 * t ** 1.5 + g.normal(0, 7, n))[:, None]
    dire = np.cos(e) * out + np.sin(e) * np.array([0, 0, 1.])
    L = (.0074 * (1 - .42 * t) * g.uniform(.8, 1.15, n))[:, None]
    lar = np.stack([-np.sin(a), np.cos(a), 0 * a], 1) * .00072
    m = c + dire * L * .5
    f = c + dire * L * .93 + out * L * .26 - np.array([0, 0, 1.]) * L * .06
    S = np.stack([c - lar * .7, c + lar * .7, m - lar, m + lar, f], 1).reshape(-1, 3)
    b = k[:, None] * 5
    h = np.stack([t * .86, t * .86, t * .9 + .05, t * .9 + .05, t * .9 + .1], 1).ravel()
    return dict(S=S, T=np.concatenate([b + [0, 1, 3], b + [0, 3, 2], b + [2, 3, 4]]), h=h)


# ---------------------------------------------------------------------------------------------------- fougère
def _foliole():
    """Une foliole : base large, bord crénelé, nervure en creux ; y le long (0 à 1), x en travers."""
    v = np.array([0, .16, .30, .44, .58, .72, .86, 1.])
    w = np.array([.23, .30, .255, .27, .215, .21, .125, .012])
    S, nv = [], []
    for k in (-1, -.5, 0, .5, 1):
        S.append(np.stack([k * w, v - .03 * abs(k), -.05 * abs(k) - .13 * v ** 2 + .025 * (abs(k) == .5)], 1)); nv.append(np.full(8, abs(k)))
    q = np.array([(i * 5 + c, i * 5 + c + 1, i * 5 + 6 + c, i * 5 + 5 + c) for i in range(7) for c in range(4)])
    return np.stack(S, 1).reshape(-1, 3), q, np.stack(nv, 1).ravel(), np.repeat(v, 5)


FOL = _foliole()


def fronde(g, az, L=.78, dresse=74, tombe=78, age=0.):
    """Une fronde deux fois divisée : axe arqué, pennes par paires, folioles dégressives jusqu'à la pointe."""
    n = 60
    s = np.linspace(0, 1, n)
    el = np.radians(dresse - tombe * s ** 1.35)
    a = az + g.normal(0, .10) * s + .05 * np.sin(s * 5 + g.uniform(0, 6))
    d = np.stack([np.cos(el) * np.cos(a), np.cos(el) * np.sin(a), np.sin(el)], 1)
    p = np.r_[np.zeros((1, 3)), np.cumsum(d, 0)[:-1]] * L / (n - 1) + np.array([np.cos(az), np.sin(az), 0]) * .018
    axe = tube(p, .0032 * (1 - s) ** .7 + .0005, 6)
    axe['nerv'], axe['v'], axe['age'] = np.zeros(len(axe['S'])), axe['s'], np.full(len(axe['S']), age)
    tiges, O, B, E, SV = [axe], [], [], [], []
    vrille = np.radians(g.normal(0, 9))
    m = 27
    for k in range(m):
        x = .17 + .82 * (k / (m - 1)) ** .92
        o = np.array([np.interp(x, s, p[:, j]) for j in range(3)])
        t = uni(np.array([np.interp(x, s, d[:, j]) for j in range(3)]))
        c0 = uni(np.cross(t, (0, 0, 1.))); c0 = uni(c0 * np.cos(vrille) + np.cross(t, c0) * np.sin(vrille))
        lp = L * .200 * fond(-.05, .42, x) ** .55 * np.clip(1 - x, 0, 1) ** .72 * 1.42 + .006
        for cote in (-1, 1):
            if g.random() < .025:
                continue  # penne perdue
            l = lp * g.uniform(.90, 1.08)
            an = np.radians(16 + 26 * x + g.normal(0, 4))
            dire = uni(c0 * cote * np.cos(an) + t * np.sin(an))
            haut = uni(np.cross(c0, t))
            u = np.linspace(0, 1, 9)
            q = o + dire * (l * u)[:, None] - np.array([0, 0, 1.]) * (l * .20 * u ** 2 * g.uniform(.6, 1.5))[:, None] + haut * (l * .06 * np.sin(u * 3))[:, None] + t * (l * .10 * u ** 2)[:, None]
            tg = tube(q, .0009 * (1 - u) + .00025, 4)
            tg['nerv'], tg['v'], tg['age'] = np.zeros(len(tg['S'])), np.full(len(tg['S']), x), np.full(len(tg['S']), age)
            tiges.append(tg)
            nf = max(int(l / (.0068 * (.55 + .5 * l / .17))), 3)
            for j in range(nf):
                y = (j + .6) / (nf + .3)
                oo = np.array([np.interp(y, u, q[:, c]) for c in range(3)])
                tt = uni(q[min(int(y * 8) + 1, 8)] - q[int(y * 8)])
                lf = (.098 * l * (1 - y) ** .55 + .0026) * (1 + .22 * (j == 0)) * g.uniform(.9, 1.1)
                cc = uni(np.cross(haut, tt))
                for c2 in (-1, 1):
                    b = np.radians(24 + 22 * y)
                    dy = uni(cc * c2 * np.cos(b) + tt * np.sin(b) - haut * g.normal(.10, .10))
                    dx = uni(np.cross(dy, haut)); dz = np.cross(dx, dy)
                    O.append(oo); B.append(np.stack([dx, dy, dz], 1)); E.append(lf); SV.append(x)
    O, B, E = np.array(O), np.array(B), np.array(E)
    S0, q0, nv0, v0 = FOL
    S = O[:, None] + np.einsum('nij,kj->nki', B, S0) * E[:, None, None]
    N, K = len(O), len(S0)
    fol = dict(S=S.reshape(-1, 3), Q=(q0[None] + np.arange(N)[:, None, None] * K).reshape(-1, 4), nerv=np.tile(nv0, N), v=np.repeat(SV, K), age=np.full(N * K, age), s=np.tile(v0, N))
    for d_ in tiges:
        d_.pop('T')
    return joindre(tiges), fol


def crosse(g, az, H=.17, r=.0042):
    """Jeune fronde encore enroulée : tige dressée, spirale au bout, folioles serrées en bourrelets."""
    n = 110
    s = np.linspace(0, 1, n)
    w = np.cumsum(np.where(s < .45, .006, .062 + .20 * fond(.45, 1, s) ** 1.4))
    el = np.pi / 2 - .10 - w
    pas = H * np.where(s < .45, 1.75, 1.05 * (1 - fond(.42, 1, s) * .90)) / n
    p = np.cumsum(np.stack([np.cos(el), 0 * s, np.sin(el)], 1) * pas[:, None], 0)
    p = np.stack([p[:, 0] * np.cos(az), p[:, 0] * np.sin(az), p[:, 2]], 1)
    ray = r * (1.15 - .85 * s) * (1 + .34 * fond(.42, .5, s) * np.sin(np.arange(n) * 2.1))
    return tube(p, ray, 9, .05, g), p, ray


def poils(g, p, ray, n, L=.007):
    """Écailles rousses et fines, couchées sur une tige."""
    k = g.integers(1, len(p) - 1, n)
    t = uni(np.gradient(p, axis=0))[k]
    u = uni(np.cross(t, g.normal(0, 1, (n, 3))))
    c = p[k] + u * (ray[k] * .9)[:, None]
    d = uni(t * g.choice([-1, 1], (n, 1)) * .8 + u * .55 + g.normal(0, .25, (n, 3)))
    l = (L * g.uniform(.5, 1.2, n))[:, None]
    w = np.cross(d, u) * .0007
    return dict(S=np.stack([c - w, c + w, c + d * l], 1).reshape(-1, 3), T=np.arange(3 * n).reshape(-1, 3))


# ---------------------------------------------------------------------------------------------------- racines
def racine(pts, r0, r1, n=150, base=sol):
    """Racine affleurante d'après ses points de passage (x, y, hauteur du centre sur le sol) : haute au départ, bosselée,
    aplatie ; rend un tube à section irrégulière, à fondre dans le tronc (remaillage)."""
    pts = np.array(pts, float)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts[:, :2], axis=0), axis=1))]; d /= d[-1]
    s = np.linspace(0, 1, n)
    c = np.stack([np.interp(s, d, pts[:, k]) for k in range(3)], 1)
    for _ in range(60):  # courbe douce par les points
        c[1:-1] = (c[:-2] + 2 * c[1:-1] + c[2:]) / 4
    for k, gr in ((0, 41), (1, 42)):
        c[:, k] += .030 * bruit(s * 3, s * 0 + r0 * 50, .34, gr, 2) * fond(0, .2, s)
    p = np.stack([c[:, 0], c[:, 1], base(c[:, 0], c[:, 1]) + c[:, 2]], 1)
    t = uni(np.gradient(p, axis=0) * [1, 1, .4])
    lat = uni(np.cross(t, (0, 0, 1.)))
    r = (r1 + (r0 - r1) * (1 - s) ** .85) * (1 + .13 * bruit(s, s * 0, .12, int(r0 * 1e4), 3))
    na = 40
    a = np.arange(na) / na * 2 * np.pi
    S = []
    for k in range(n):
        dep = 1 - fond(0, .22, s[k])
        e = 1 + .10 * np.sin(3 * a + s[k] * 5) + .07 * np.sin(5 * a - s[k] * 9 + 1) + .09 * bruit(np.cos(a) * .8 + s[k] * 9, np.sin(a) * .8, .5, 77, 2)
        S.append(p[k] + r[k] * ((np.cos(a) * e)[:, None] * lat[k] * (1.04 + .1 * dep) + (np.sin(a) * e)[:, None] * np.array([0, 0, 1.]) * (.86 + 1.1 * dep)))
    q = [(k * na + c_, k * na + (c_ + 1) % na, (k + 1) * na + (c_ + 1) % na, (k + 1) * na + c_) for k in range(n - 1) for c_ in range(na)]
    S += [p[:1], p[-1:]]
    f = [(n * na, (c_ + 1) % na, c_) for c_ in range(na)] + [(n * na + 1, (n - 1) * na + c_, (n - 1) * na + (c_ + 1) % na) for c_ in range(na)]
    return dict(S=np.concatenate(S), Q=np.array(q), T=np.array(f)), p, r


# ---------------------------------------------------------------------------------------------------- cèpe
def _revolution(prof, na, g, onde, nz=170):
    prof = np.array(prof, float)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(prof[:, :2], axis=0), axis=1))]
    s = np.linspace(0, d[-1], nz)
    c = np.stack([np.interp(s, d, prof[:, k]) for k in range(prof.shape[1])], 1)
    for _ in range(5):
        c[1:-1, :2] = (c[:-2, :2] + 2 * c[1:-1, :2] + c[2:, :2]) / 4
    a = np.arange(na) / na * 2 * np.pi
    f = g.uniform(0, 6.28, 4)
    r = c[:, :1] * (1 + onde * (np.sin(2 * a + f[0]) * .55 + np.sin(3 * a + f[1]) * .45 + np.sin(5 * a + f[2]) * .22))
    S = np.stack([r * np.cos(a), r * np.sin(a), np.repeat(c[:, 1:2], na, 1)], 2)
    q = [(k * na + i, k * na + (i + 1) % na, (k + 1) * na + (i + 1) % na, (k + 1) * na + i) for k in range(nz - 1) for i in range(na)]
    return S, np.array(q), np.repeat(c[:, 2], na), a


def cepe(g, H=.105, R=.066, bulbe=.031, col=.021, age=.5):
    """Cèpe : pied ventru, chapeau charnu, pores dessous. age : 0 bouchon de champagne, 1 chapeau étalé."""
    e = R * (.80 - .30 * age)  # épaisseur du chapeau
    zc = H - e  # bord du chapeau
    p = 1.15 - .25 * age
    prof = [(max(R * np.sin(x) ** .92, 1e-4), zc + e * max(np.cos(x), 0) ** p, 0) for x in np.linspace(0, np.pi / 2, 16)]
    prof += [(R * .985, zc - .10 * e, 0), (R * .93, zc - .17 * e, 1), (R * .72, zc - .22 * e - .002, 1), (R * .48, zc - .12 * e, 1), (col * .9, zc + .04 * e, 1)]
    S, q, z, a = _revolution(prof, 150, g, .035)
    x, y = S[..., 0], S[..., 1]
    S[..., 2] += (bruit(x, y, .05, 3, 3) * .0030 + .0016 * np.sin(2 * a + 1)) * fond(0, .7, np.hypot(x, y) / R + .2)
    haut = (z == 0).reshape(S.shape[:2])
    S[..., 2] += np.where(haut, bruit(x, y, .013, 9, 2) * .00055, 0)
    ch = dict(S=S.reshape(-1, 3), Q=q, dessous=z, ray=(np.hypot(x, y) / R).ravel())
    pied = [(1e-4, -.018, 0), (bulbe * .72, -.016, 0), (bulbe, .004, 0), (bulbe * .98, .018, 0), (bulbe * .80, H * .42, 0), (col, H * .68, 0), (col * 1.04, zc + .10 * e, 0)]
    S, q, z, a = _revolution(pied, 110, g, .045, 130)
    k = 1 + .05 * bruit(np.cos(a)[None] * .5 + S[..., 2] * 9, np.sin(a)[None] * .5, .3, 13, 3)
    S[..., 0] *= k; S[..., 1] *= k
    pd = dict(S=S.reshape(-1, 3), Q=q, haut=(S[..., 2] / H).ravel())
    pen = g.normal(0, .10, 2)
    ax, ay = g.normal(0, .12, 2)
    ch['S'][:, 2] += ch['S'][:, 0] * ax + ch['S'][:, 1] * ay  # le chapeau penche
    for o in (ch, pd):
        for j in (0, 1):
            o['S'][:, j] += pen[j] * o['S'][:, 2] ** 2 / H
    return ch, pd


# ---------------------------------------------------------------------------------------------------- myrtillier
def _limbe(v, w, creux=.10):
    """Feuille simple, bord finement denté, pliée sur sa nervure : comme _foliole."""
    S = [np.stack([k * w, v, .16 * abs(k) * w * 2 - creux * v ** 2 + .02 * (abs(k) == .5)], 1) for k in (-1, -.5, 0, .5, 1)]
    n = len(v)
    q = np.array([(i * 5 + c, i * 5 + c + 1, i * 5 + 6 + c, i * 5 + 5 + c) for i in range(n - 1) for c in range(4)])
    return np.stack(S, 1).reshape(-1, 3), q, np.tile([1, .5, 0, .5, 1], n), np.repeat(v, 5)


V13 = np.linspace(0, 1, 13)
MYRTILLE = _limbe(V13, .30 * np.sin(np.pi * np.clip(V13 * .96 + .02, 0, 1)) ** .75 * (1 + .07 * (-1.) ** np.arange(13)) + .008)


def poser(gabarit, O, B, E, **attributs):
    """Copies d'une feuille gabarit aux points O, repères B (colonnes x, y, z), tailles E."""
    S0, q0, nv0, v0 = gabarit
    O, B, E = np.array(O), np.array(B), np.array(E)
    N, K = len(O), len(S0)
    S = O[:, None] + np.einsum('nij,kj->nki', B, S0) * E[:, None, None]
    return dict(S=S.reshape(-1, 3), Q=(q0[None] + np.arange(N)[:, None, None] * K).reshape(-1, 4), nerv=np.tile(nv0, N), s=np.tile(v0, N), **{k: np.repeat(v, K) for k, v in attributs.items()})


def repere(y, haut):
    y = uni(np.asarray(y, float)); x = uni(np.cross(y, haut)); return np.stack([x, y, np.cross(x, y)], 1)


def rameau_myrtille(g, o, d, L, r, rang, sac, n=9):
    """Rameau anguleux en zigzag : feuilles alternes sur les pousses fines, baies pendues dessous."""
    p, lat = [np.array(o, float)], uni(np.cross(d, g.normal(0, 1, 3)))
    for k in range(n - 1):
        d = uni(d + lat * .16 * (-1) ** k + g.normal(0, .05, 3) + [0, 0, .07])
        p.append(p[-1] + d * L / (n - 1))
    p = np.array(p)
    sac['tiges'].append(dict(tube(p, r * np.linspace(1, .55, n), 6), v=np.full(n * 6 + 2, min(rang / 2.4, 1.))))
    t = uni(np.gradient(p, axis=0))
    if rang:
        for j in range(int(L * (.80 if rang == 1 else .96) / .0088)):
            x = 1 - (j + .3) * .0088 / L
            q = np.array([np.interp(x, np.linspace(0, 1, n), p[:, c]) for c in range(3)]); k = min(int(x * (n - 1)), n - 1)
            a = uni(np.cross(t[k], [0, 0, 1.]) * (-1) ** j + t[k] * .55 + g.normal(0, .16, 3) + [0, 0, .12])
            if g.random() < .06:
                continue
            sac['O'].append(q + a * .0015); sac['B'].append(repere(a, uni(np.array([0, 0, 1.]) + g.normal(0, .28, 3)))); sac['E'].append(g.uniform(.0165, .0270) * (1 - .35 * (j == 0)))
            if rang > 1 and g.random() < .045:
                sac['baies'].append(q + np.array([0, 0, -.0085]) + a * .002)
    if rang < 3:
        for j in range(5 if rang == 0 else int(g.integers(1, 4))):
            x = (.10 + .18 * j if rang == 0 else g.uniform(.35, .95)); k = int(x * (n - 1))
            c = uni(np.cross(t[k], g.normal(0, 1, 3)))
            rameau_myrtille(g, p[k], uni(t[k] * .75 + c * .8 + [0, 0, .15]), L * g.uniform(.45, .68), r * .68, rang + 1, sac)


def myrtillier(g, H=.36, tiges=9, large=.10):
    """Touffe de myrtillier : tiges, feuilles, baies."""
    sac = dict(tiges=[], O=[], B=[], E=[], baies=[])
    for k in range(tiges):
        a = 6.283 * k / tiges + g.normal(0, .3); e = g.uniform(.15, .75)
        o = np.array([np.cos(a), np.sin(a), 0]) * large * g.uniform(.2, 1) - [0, 0, .01]
        rameau_myrtille(g, o, uni(np.array([np.cos(a) * e, np.sin(a) * e, 1.])), H * g.uniform(.38, .56), .0021, 0, sac)
    sac['baies'] = [b for b in sac['baies'] if b[2] > .03]
    f = poser(MYRTILLE, sac['O'], sac['B'], sac['E'])
    return joindre(sac['tiges']), f, baies(g, sac['baies'])


def baies(g, places, r=.0043):
    th = np.linspace(0, np.pi, 11); na = 12; a = np.arange(na) / na * 6.283185
    # collerette au bout : creux bordé d'un petit bourrelet
    rr, zz = np.sin(th), np.cos(th)
    zz = np.where(th > 2.75, -.80, zz); rr = np.where((th > 2.4) & (th < 2.8), rr * 1.12, rr)
    S0 = np.stack([(rr[:, None] * np.cos(a)), (rr[:, None] * np.sin(a)), np.repeat(zz[:, None], na, 1)], 2).reshape(-1, 3)
    q = np.array([(k * na + i, k * na + na + i, k * na + na + (i + 1) % na, k * na + (i + 1) % na) for k in range(10) for i in range(na)])
    l = []
    for p in places:
        e = r * g.uniform(.8, 1.15); R_ = _bascule(g.normal(0, .35, 2))
        l.append(dict(S=S0 @ R_.T * [e, e, e * .92] + p, Q=q, s=np.repeat(th / np.pi, na)))
    return joindre(l) if l else None


def _bascule(a):
    cx, sx, cy, sy = np.cos(a[0]), np.sin(a[0]), np.cos(a[1]), np.sin(a[1])
    return np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])


# ---------------------------------------------------------------------------------------------------- girolle, amanite
def girolle(g, H=.065, R=.030, rc=.0075, fin=1.):
    """Girolle : entonnoir ondulé, plis fourchus qui descendent sur le pied."""
    prof = [(1e-4, -.012, 1), (rc * .8, -.010, 1), (rc, .006, 1), (rc * .95, H * .34, 1), (rc * 1.5, H * .62, 1), (R * .66, H * .84, 1), (R * .96, H * .965, 1), (R, H * .99, .4), (R * .96, H, 0), (R * .75, H * .955, 0), (R * .42, H * .86, 0), (1e-4, H * .79, 0)]
    S, q, z, a = _revolution(prof, int(260 * fin), g, .05, int(150 * fin))
    d = z.reshape(S.shape[:2]); r = np.hypot(S[..., 0], S[..., 1]) / R
    f = g.uniform(0, 6.28, 3)
    onde = (np.sin(3 * a + f[0]) * .5 + np.sin(5 * a + f[1]) * .32 + np.sin(8 * a + f[2]) * .18) * fond(.35, 1, r)
    k = 1 + .13 * onde
    pli = np.abs(np.sin(11 * a + 1.2 * np.sin(2 * a) + 3 * r)) * (1 - fond(.5, .7, r)) + np.abs(np.sin(22 * a + 1.2 * np.sin(2 * a) + 3 * r)) * fond(.5, .7, r)
    k = k - .075 * (1 - pli) ** 2 * d * fond(.22, .42, r) / np.maximum(r, .3)
    S[..., 0] *= k; S[..., 1] *= k
    S[..., 2] += R * .20 * onde
    p = g.normal(0, .16, 2)
    for j in (0, 1):
        S[..., j] += p[j] * S[..., 2] ** 2 / H
    return dict(S=S.reshape(-1, 3), Q=q, dessous=d.ravel(), ray=r.ravel(), haut=(S[..., 2] / H).ravel())


def amanite(g, H=.13, R=.055, age=.6, fin=1.):
    """Amanite tue-mouches : chapeau, lamelles, pied bulbeux, anneau, flocons. age 0 : encore en boule."""
    col, e = .0085 + .004 * age, R * (.95 - .55 * age)
    zc = H - e
    prof = [(max(R * np.sin(x), 1e-4), zc + e * np.cos(x) ** (1.05 - .25 * age), 0) for x in np.linspace(0, np.pi / 2, 18)[:-1]] + [(R, zc, 0), (R * .985, zc - .035 * R, 0), (R * .95, zc - .02 * R, 1), (R * .55, zc + .16 * R, 1), (col * .8, zc + .20 * R, 1)]
    S, q, z, a = _revolution(prof, int(130 * fin), g, .02, int(110 * fin))
    ch = dict(S=S.reshape(-1, 3), Q=q, dessous=z, ray=(np.hypot(S[..., 0], S[..., 1]) / R).ravel())
    l = []
    for k in range(76):
        a, court = 6.283185 * k / 76 + g.normal(0, .01), k % 2
        x = np.linspace(.62 if court else col / R * 1.15, .955, 8)
        z0 = zc + R * (.17 - .19 * fond(.5, 1, x)); h = R * .15 * np.sin(np.pi * np.clip((x - x[0]) / (1 - x[0]) * .82 + .16, 0, 1)) ** .7
        c, s = np.cos(a), np.sin(a)
        S = np.concatenate([np.stack([x * R * c, x * R * s, z0 + .02 * R], 1), np.stack([x * R * c, x * R * s, z0 - h], 1)])
        l.append(dict(S=S, Q=np.array([(i, i + 1, i + 9, i + 8) for i in range(7)]), s=np.r_[np.zeros(8), np.ones(8)]))
    b = col * (1.9 + .5 * (1 - age))
    pied = [(1e-4, -.020, 0), (b * .75, -.018, 0), (b, -.004, 0), (b * .93, .012, 0), (col * 1.25, .030, 0), (col * 1.05, H * .5, 0), (col * .92, zc + .12 * R, 0)]
    S, q, z, a = _revolution(pied, int(80 * fin), g, .03, int(120 * fin))
    bague = np.exp(-(((S[..., 2] - .017) % .0062 - .0031) / .0012) ** 2) * fond(.036, .028, S[..., 2]) * fond(.008, .014, S[..., 2])
    k = 1 + .10 * bague * (1 + .5 * np.sin(9 * a))
    S[..., 0] *= k; S[..., 1] *= k
    pd = dict(S=S.reshape(-1, 3), Q=q, haut=(S[..., 2] / H).ravel())
    an = None
    if age > .3:
        za = zc - .10 * H
        S, q, z, a = _revolution([(col * .98, za + .004, 0), (col * 1.35, za, 0), (col * 2.1, za - .010, 0), (col * 2.35, za - .017, 0), (col * 2.2, za - .016, 0), (col * 1.3, za - .003, 0)], int(80 * fin), g, .06, int(40 * fin))
        S[..., 2] += .0022 * np.sin(7 * a + 1) * fond(col, col * 2.2, np.hypot(S[..., 0], S[..., 1]))
        an = dict(S=S.reshape(-1, 3), Q=q, haut=np.full(S.shape[0] * S.shape[1], .8))
    # flocons : restes du voile, en petites pyramides usées
    P = []
    for _ in range(4000):
        x, a = np.sqrt(g.random()) * 1.45, g.uniform(0, 6.283)
        p = np.array([R * np.sin(x) * np.cos(a), R * np.sin(x) * np.sin(a), zc + e * np.cos(x) ** (1.05 - .25 * age)])
        if all(np.linalg.norm(p - q_[0]) > R * (.17 if age > .3 else .12) for q_ in P):
            P.append((p, uni(np.array([p[0], p[1], (p[2] - zc) * (R / e) ** 2 + 1e-3]))))
    fl = []
    nf, nr = 9, 4
    for p, n in P[:int(95)]:
        u = uni(np.cross(n, [.3, .8, .5])); w = np.cross(n, u); t = R * g.uniform(.035, .085) * (1 if age > .3 else 1.15)
        aa = np.arange(nf) / nf * 6.283185
        S = [p + n * t * g.uniform(.45, .8)]
        for j in range(1, nr):
            rr = t * j / (nr - 1) * (1 + g.normal(0, .16, nf)); hh = t * (.62 * (1 - (j / (nr - 1)) ** 2) - .06 * (j == nr - 1))
            S += list(p + (np.cos(aa) * rr)[:, None] * u + (np.sin(aa) * rr)[:, None] * w + n * hh)
        T = [(0, 1 + i, 1 + (i + 1) % nf) for i in range(nf)]
        T += [f_ for j in range(nr - 2) for i in range(nf) for o in [1 + j * nf] for f_ in ((o + i, o + nf + i, o + nf + (i + 1) % nf), (o + i, o + nf + (i + 1) % nf, o + (i + 1) % nf))]
        fl.append(dict(S=np.array(S), T=np.array(T)))
    pen, inc = g.normal(0, .10, 2), g.normal(0, .14, 2)
    out = [ch, joindre(l), pd, an, joindre(fl)]
    for i, o in enumerate(out):
        if o is None:
            continue
        if i in (0, 1, 4):
            o['S'][:, 2] += o['S'][:, 0] * inc[0] + o['S'][:, 1] * inc[1]
        for j in (0, 1):
            o['S'][:, j] += pen[j] * o['S'][:, 2] ** 2 / H
    return out


# ---------------------------------------------------------------------------------------------------- cônes, branches
def cone(g, L=.12, R=.019, n=120, ouvre=.5, ronge=False, gabarit=None):
    """Cône couché le long de x, pointe vers +x : axe, puis écailles en spirale (angle d'or) ; ouvre 0 serré, 1 bâillant ;
    ronge : grignoté par l'écureuil, il ne reste que des moignons et un toupet."""
    E = gabarit or ecaille()
    x = np.linspace(-L / 2, L / 2, 40); t = np.linspace(0, 1, 40)
    prof = R * (.55 if ouvre < .2 else .40) * np.sin(np.pi * np.clip(.10 + .84 * t, 0, 1)) ** .6
    axe = tube(np.stack([x, 0 * x, .10 * L * (t - .5) ** 2 * 1.2], 1), prof * (1 + (.10 * g.normal(0, 1, 40) if ronge else 0)), 12, .05, g)
    axe['s'] = np.full(len(axe['S']), .05)
    l = [axe] if gabarit is None else []
    for k in range(n):
        t = (k + .5) / n; a = k * 2.39996
        rad = np.array([0, np.cos(a), np.sin(a)])
        moignon = ronge and t < .84
        env = np.sin(np.pi * np.clip(.10 + .84 * t, 0, 1)) ** .6
        an = np.radians(np.interp(ouvre, [0, 1], [9, 62]) * (.8 + .4 * env) + g.normal(0, 4)) if not moignon else np.radians(g.uniform(40, 80))
        y = np.array([np.cos(an), 0, 0]) + rad * np.sin(an); z = rad * np.cos(an) - np.array([np.sin(an), 0, 0]); w = np.cross(y, z)
        e = (.62 + .55 * np.sin(np.pi * np.clip(t * .9 + .08, 0, 1))) * L / .12
        ex, ey = (e, e * 1.08) if not moignon else (e * g.uniform(.25, .5), e * g.uniform(.16, .36))
        o = np.array([-L / 2 + L * .90 * t, 0, .12 * L * (t - .5) ** 2]) + rad * R * env * (.52 if ouvre < .2 else .36)
        S = E['S'] + [0, .0105, 0]
        S = o + (S[:, :1] * ex) * w + (S[:, 1:2] * ey) * y + (S[:, 2:] * e) * z
        l.append({**E, 'S': S})
    return joindre(l)


def ligne(g, o, d, L, n, coude=.10, tombe=0.):
    """Ligne cassée douce : coudes de branche morte."""
    p = [np.array(o, float)]; d = uni(np.asarray(d, float))
    for k in range(n - 1):
        d = uni(d + g.normal(0, coude, 3) * [1, 1, .4] + np.array([0, 0, -tombe]))
        p.append(p[-1] + d * L / (n - 1))
    return np.array(p)


def branche(g, L=1., r=.008, subs=6, tiers=2, pans=12, aiguilles=False):
    """Branche tombée, couchée le long de x : bout cassé en échardes, rameaux qui touchent le sol, chicots. Rend le bois, les lignes
    [(points, rayons, rang)] (version jeu), et les aiguilles sèches restées accrochées."""
    lignes = []
    n = max(int(L / .035), 14)
    p = ligne(g, (-L / 2, 0, r * .8), (1, g.normal(0, .1), .05), L, n, .07)
    p[:, 1] -= p[:, 1].mean(); p[:, 2] = np.maximum(p[:, 2] - np.linspace(0, 1, n) * (p[-1, 2] - r * .5), r * .3) + r * .6 * np.sin(np.linspace(0, 5, n)) ** 2
    ray = r * np.linspace(1.08, .34, n) * (1 + .06 * g.normal(0, 1, n))
    lignes.append((p, ray, 0))
    t = uni(np.gradient(p, axis=0))
    for j in range(subs):
        x = .14 + .80 * (j + g.uniform(.2, .8)) / subs; k = int(x * (n - 1)); c = (-1) ** j
        lat = np.array([-t[k][1], t[k][0], 0]) * c
        l = L * (.16 + .30 * np.sin(np.pi * min(x + .1, 1))) * g.uniform(.7, 1.25)
        if g.random() < .28:
            l = r * g.uniform(3, 7)  # chicot
        q = ligne(g, p[k], t[k] * .8 + lat * .9 + [0, 0, g.uniform(-.05, .30)], l, 9, .09, .05)
        q[:, 2] = np.maximum(q[:, 2], ray[k] * .25)
        rq = ray[k] * g.uniform(.38, .58) * np.linspace(1, .45, 9)
        lignes.append((q, rq, 1)); tq = uni(np.gradient(q, axis=0))
        for i in range(int(g.integers(0, tiers + 1)) if l > .08 else 0):
            m = int(g.integers(2, 8)); lat2 = np.array([-tq[m][1], tq[m][0], 0]) * (-1) ** i
            u = ligne(g, q[m], tq[m] * .8 + lat2 * .8 + [0, 0, .08], l * g.uniform(.25, .5), 6, .08, .04)
            u[:, 2] = np.maximum(u[:, 2], rq[m] * .4)
            lignes.append((u, rq[m] * .6 * np.linspace(1, .4, 6), 2))
    l = []
    for q, rq, rang in lignes:
        m = tube(q, np.maximum(rq, .0006), pans if rang == 0 else 7, .06, g); k = pans if rang == 0 else 7
        if rang < 2:  # échardes
            tt = uni(q[-1] - q[-2]); i = (len(q) - 1) * k
            m['S'][i:i + k] += tt * (rq[-1] * g.uniform(-.5, 2.2, k))[:, None]
            m['S'][:k] -= uni(q[1] - q[0]) * (rq[0] * g.uniform(-.4, 1.4, k))[:, None] * (rang == 0)
        l.append(m)
    po = [poils(g, q, rq, int(np.linalg.norm(q[-1] - q[0]) * 2600), .017) for q, rq, rang in lignes if rang > 0 and len(q) > 5 and g.random() < .85] if aiguilles else []
    return joindre(l), lignes, joindre(po) if po else None


if __name__ == '__main__':
    g = np.random.default_rng(1)
    t, f = fronde(g, 0)
    print('pelote', len(pelote(g)['Q']) * 2, 'mousse', len(pousse_mousse(g)['T']), 'fronde', len(f['Q']) * 2, 'tiges', len(t['Q']) * 2)
    t, f, b = myrtillier(g); print('myrtillier', len(f['S']) // 65, 'feuilles', len(b['S']) // 132, 'baies')
    print('girolle', len(girolle(g)['Q']), 'amanite', [len(o['S']) for o in amanite(g)], 'cone', len(cone(g)['Q']), 'branche', len(branche(g)[0]['Q']))
    print('mousse', mousse(np.array([-.62, 0]), np.array([.02, -1.3])))
