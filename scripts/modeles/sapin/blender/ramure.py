"""Grand sapin (épicéa) : rameaux à aiguilles et charpente de l'arbre (numpy seul). Repère : Z haut, mètres, pied à l'origine.

Un RAMEAU est un petit peigne de pousses garnies d'aiguilles, base à l'origine, axe vers +Y, dessus vers +Z ; trois tailles
(1 m, 0,6 m, 0,32 m) et quelques variantes : l'arbre n'est fait que de leurs copies. Les mêmes rameaux, photographiés, donneront
les cartes de la version jeu.
"""
import numpy as np

F = np.float32
uni = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)
fond = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# ---------------------------------------------------------------------------------------------------- rameaux
TAILLES = [(1.0, 4), (.6, 4), (.32, 3)]  # longueur, nombre de variantes
AIGUILLE = (.0185, .00125)  # longueur, demi-largeur


def tube(p, r, pans=5):
    """Tube le long d'une ligne : sommets, quadrangles."""
    t = uni(np.gradient(p, axis=0))
    u = np.cross(t[0], (0, 0, 1) if abs(t[0][2]) < .9 else (1, 0, 0))
    S = []
    a = np.arange(pans) / pans * 2 * np.pi
    for k in range(len(p)):
        u = u - t[k] * (u @ t[k]); u /= np.linalg.norm(u); w = np.cross(t[k], u)
        S.append(p[k] + r[k] * (np.cos(a)[:, None] * u + np.sin(a)[:, None] * w))
    q = [(k * pans + c, k * pans + (c + 1) % pans, (k + 1) * pans + (c + 1) % pans, (k + 1) * pans + c) for k in range(len(p) - 1) for c in range(pans)]
    return np.concatenate(S), np.array(q)


def aiguilles(p, g, pas, age0, age1, nu=0.):
    """Aiguilles autour d'une pousse p (ligne) : couchées vers le bout, peignées vers les côtés et le dessus."""
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    n = max(int(d[-1] / pas), 4)
    s = np.sort(g.random(n)) * d[-1]
    if nu:
        s = s[g.random(n) > nu]; n = len(s)
    c = np.stack([np.interp(s, d, p[:, k]) for k in range(3)], 1)
    t = uni(np.stack([np.interp(s, d, np.gradient(p[:, k], d)) for k in range(3)], 1))
    cote = uni(np.cross(t, (0, 0, 1.)))
    haut = np.cross(cote, t)
    # angle autour de la pousse : peu dessous (180°), beaucoup sur les côtés et dessus
    a = g.normal(0, 1.05, n) + np.where(g.random(n) < .5, -1, 1) * .75
    ray = np.sin(a)[:, None] * cote + np.cos(a)[:, None] * haut
    bout = fond(.80, 1., s / d[-1])
    ouvert = np.radians(g.normal(56, 8, n) - 26 * bout)
    dire = uni(np.cos(ouvert)[:, None] * t + np.sin(ouvert)[:, None] * ray + [0, 0, .10])
    L = AIGUILLE[0] * g.uniform(.72, 1.14, n) * (1 - .30 * bout)
    lar = uni(np.cross(dire, ray)) * AIGUILLE[1]
    ep = np.cross(dire, lar) * .55
    b = c + ray * .0016
    m = b + dire * (L * .55)[:, None] - ray * (L * .02)[:, None]
    f = b + dire * L[:, None] + (t - dire) * (L * .16)[:, None]  # la pointe se recourbe vers le bout
    S = np.stack([b - lar * .55, b + lar * .55, m + lar, m - lar, m + ep, f], 1).reshape(-1, 3)
    k = np.arange(n)[:, None] * 6
    T = np.concatenate([k + [0, 1, 4], k + [1, 2, 4], k + [2, 5, 4], k + [5, 3, 4], k + [3, 0, 4]])
    age = np.repeat(age0 + (age1 - age0) * s / d[-1], 6)
    return S, T, age, np.tile([0, 0, .5, .5, .5, 1.], n)


def pousse(o, dire, L, chute, g, n=7):
    """Ligne courbe : part dans la direction dire, tombe de chute (m par m²), ondule un peu."""
    s = np.linspace(0, L, n)
    cote = uni(np.cross(dire, (0, 0, 1.)))
    onde = .012 * L * np.sin(s / L * g.uniform(3, 6) + g.uniform(0, 6))
    return o + dire * s[:, None] + np.stack([0 * s, 0 * s, -chute * s * s / max(L, .1)], 1) + cote * onde[:, None]


def rameau(taille, g):
    """Un rameau : axe, pousses alternes, pousses de pousses pour les grands. Rend (sommets, triangles, âge, bout, bois?)."""
    lignes = []
    axe = pousse(np.zeros(3), np.array([0, 1., 0]), taille, g.uniform(.10, .26), g, 14)
    lignes.append((axe, .0042 * taille ** .5, .0012, .25, 1., .30))
    da = np.linspace(0, 1, 14)
    pas = .046 if taille > .5 else .036
    n = int(taille * .90 / pas)
    for k in range(n):
        s = .07 + .90 * (k + g.uniform(-.25, .25)) / n
        o = np.array([np.interp(s, da, axe[:, j]) for j in range(3)])
        cote = 1 if k % 2 else -1
        a = np.radians(g.normal(60 - 18 * s, 6)) * cote
        L = taille * (.40 * (1 - s) ** .72 * fond(-.12, .22, s) + .085) * g.uniform(.78, 1.12)
        dire = uni(np.array([np.sin(a), np.cos(a), g.normal(-.10, .10)]))
        p = pousse(o, dire, L, g.uniform(.15, .55), g)
        lignes.append((p, .0022, .0009, .45, 1., .06))
        if L > .17:  # pousses de second rang
            m = int(L / .055)
            for j in range(1, m):
                q = p[0] + (p[-1] - p[0]) * j / m
                q = np.array([np.interp(j / m, np.linspace(0, 1, 7), p[:, c]) for c in range(3)])
                b = a + np.radians(g.normal(48, 6)) * (1 if j % 2 else -1)
                l2 = L * (.42 * (1 - j / m) + .12) * g.uniform(.8, 1.1)
                lignes.append((pousse(q, uni(np.array([np.sin(b), np.cos(b), g.normal(-.12, .1)])), l2, g.uniform(.2, .6), g, 5), .0016, .0008, .6, 1., 0))
    S, T, age, bout, nb = [], [], [], [], 0
    SB, QB, k = [], [], 0
    for p, r0, r1, a0, a1, nu in lignes:
        s, t, a, b = aiguilles(p, g, .00115, a0, a1, nu)
        S.append(s); T.append(t + nb); age.append(a); bout.append(b); nb += len(s)
        s, q = tube(p, np.linspace(r0, r1, len(p)), 4)
        SB.append(s); QB.append(q + k); k += len(s)
    return dict(S=np.concatenate(S), T=np.concatenate(T), age=np.concatenate(age), bout=np.concatenate(bout), SB=np.concatenate(SB), QB=np.concatenate(QB))


def rameaux(graine=7):
    g = np.random.default_rng(graine)
    return [(L, rameau(L, g)) for L, n in TAILLES for _ in range(n)]


def cone(L=.125, R=.019, n=110):
    """Cône pendant (pointe vers -Z, attache à l'origine) : écailles en spirale, bord arrondi, un peu ouvertes."""
    S, T, age = [], [], []
    for k in range(n):
        t = (k + .5) / n
        a = k * 2.39996
        r = R * np.sin(np.pi * np.clip(.10 + .86 * t, 0, 1)) ** .6
        u, w = np.array([np.cos(a), np.sin(a), 0]), np.array([-np.sin(a), np.cos(a), 0])
        o = np.array([0, 0, -L * (.02 + .94 * t)])
        l, d = .021 * (.65 + .5 * np.sin(np.pi * t)), .0095
        bas = np.array([0, 0, -1.])
        p = [o + u * r * .35 - w * d * .6, o + u * r * .35 + w * d * .6, o + u * r * .95 + w * d + bas * l * .55, o + u * (r * 1.06) + w * d * .5 + bas * l, o + u * (r * 1.06) - w * d * .5 + bas * l, o + u * r * .95 - w * d + bas * l * .55]
        b = len(S) * 6
        S.append(p); T += [(b, b + 1, b + 2), (b, b + 2, b + 5), (b + 5, b + 2, b + 3), (b + 5, b + 3, b + 4)]; age.append([0, 0, .6, 1, 1, .6])
    return np.array(S).reshape(-1, 3), np.array(T), np.array(age).ravel()


# ---------------------------------------------------------------------------------------------------- charpente
H, R0, BAS, LMAX = 18., .25, 3.1, 3.3


def axe(z):
    """Axe du tronc : presque droit, une légère courbe au pied."""
    return np.stack([.10 * np.sin(z * .23 + .4) - .039, .07 * np.sin(z * .31 + 2.) - .064, z], -1)


rayon = lambda z: R0 * np.clip(1 - z / H, 0, 1) ** .88 + .006


def tronc(z, na):
    """Peau du tronc aux hauteurs z, na points par anneau : (nz, na, 3), racines comprises."""
    a = np.arange(na) / na * 2 * np.pi
    ray = rayon(np.maximum(z, 0))[:, None] * np.ones(na)
    ray = ray * (1 + np.exp(-np.maximum(z, -.1) / .30)[:, None] * .20)
    for ar, la, am in ((.3, .34, 1.5), (1.5, .28, 1.1), (2.5, .36, 1.7), (3.7, .27, 1.2), (4.6, .33, 1.5), (5.6, .25, 1.0)):  # racines
        e = np.abs((a - ar + .35 * np.sin(z[:, None] * 3) + np.pi) % (2 * np.pi) - np.pi)
        ray += R0 * am * np.exp(-(e / la) ** 2) * np.exp(-np.maximum(z, 0) / .17)[:, None]
    ray = ray * (1 + .018 * np.sin(4 * a + z[:, None] * .8) + .012 * np.sin(z[:, None] * 5.1 + 2 * a))
    ax = axe(z)
    return np.stack([ax[:, 0:1] + ray * np.cos(a), ax[:, 1:2] + ray * np.sin(a), np.repeat(z[:, None], na, 1)], 2)


def base(dire, haut):
    y = uni(dire); x = uni(np.cross(y, haut)); return np.stack([x, y, np.cross(x, y)], 1)


def charpente(graine=3, liens=None):
    """Branches [(ligne, rayons, morte)], poses de rameaux [(classe, place, repère 3×3, échelle, teinte)], places des cônes.
    liens : liste à remplir, une ligne par branche vivante (rang dans branches, première et dernière pose, hauteur 0 à 1)."""
    g = np.random.default_rng(graine)
    branches, poses, cones = [], [], []

    def pose(o, dire, long, teinte, roulis=0., haut=(0, 0, 1.)):
        c = int(np.argmin([abs(np.log(long / L)) for L, _ in TAILLES]))
        h = np.array(haut, float)
        if abs(uni(dire) @ h) > .93:
            h = np.array([np.cos(roulis * 9), np.sin(roulis * 9), .2])
        B = base(dire, h)
        ca, sa = np.cos(roulis), np.sin(roulis)
        B = B @ np.array([[ca, 0, sa], [0, 1, 0], [-sa, 0, ca]])
        poses.append((c, o, B, long / TAILLES[c][0], teinte))

    def branche(z, az, L, e0, t, vivante=True):
        n = max(int(L / .10), 6)
        s = np.linspace(0, 1, n)
        chute, reprise = np.radians(27 * (1 - t) ** .8 + 5), np.radians(g.uniform(22, 44))
        el = e0 - chute * fond(0, .6, s) + reprise * fond(.5, 1., s)
        a = az + np.cumsum(g.normal(0, .035, n))
        pas = np.stack([np.cos(el) * np.cos(a), np.cos(el) * np.sin(a), np.sin(el)], 1) * L / (n - 1)
        o = axe(np.array(z)) + np.array([np.cos(az), np.sin(az), 0]) * rayon(z) * .55
        p = o + np.r_[np.zeros((1, 3)), np.cumsum(pas, 0)[:-1]]
        r = (.0078 * L ** 1.05 + .005) * (1 - s) ** .75 + .003
        branches.append((p, r, not vivante))
        tan = uni(np.gradient(p, axis=0))
        lire = lambda x: (np.array([np.interp(x, s, p[:, k]) for k in range(3)]), uni(np.array([np.interp(x, s, tan[:, k]) for k in range(3)])))
        if not vivante:
            for x in np.arange(.25, .95, .16):  # brindilles sèches
                q, d = lire(x)
                c = uni(np.cross(d, (0, 0, 1.))) * g.choice([-1, 1])
                v = uni(d + c * 1.2 + [0, 0, g.normal(-.25, .3)])
                l = L * g.uniform(.10, .26)
                branches.append((pousse(q, v, l, .3, g, 5), np.linspace(.0042, .0016, 5), True))
            return
        teinte = g.normal(0, .5)
        rang, debut = len(branches) - 1, len(poses)
        nu = .30 * (1 - t) + .06  # près du tronc, à l'ombre, la branche est dégarnie
        x, cote = nu, g.choice([-1, 1])
        while x < .97:
            q, d = lire(x)
            c = uni(np.cross(d, (0, 0, 1.))) * cote
            ang = np.radians(g.normal(64 - 24 * x, 7))
            l = np.clip((.37 * L * (1 - x) ** .8 + .27) * fond(nu - .22, nu + .16, x) * g.uniform(.75, 1.2), .20, 1.12)
            tombe = np.radians(g.normal(14 + 30 * (1 - t) * (1 - .55 * x), 9))
            v = np.cos(ang) * d + np.sin(ang) * c
            v = uni(v * np.cos(tombe) - np.array([0, 0, 1.]) * np.sin(tombe))
            pose(q, v, l, teinte + g.normal(0, .35), g.normal(0, .22))
            if g.random() < .34:  # rameau pendant sous la branche, ou petit dessus
                bas = g.random() < .72
                v = uni(d * .7 + c * g.normal(0, .5) + np.array([0, 0, -1.1 if bas else .6]))
                pose(q, v, np.clip(l * (.62 if bas else .4), .2, .65), teinte + g.normal(-.2, .3), g.normal(0, .5))
            if x > nu + .08 and g.random() < .85:  # petits rameaux couchés sur le dessus : ils habillent la branche
                v = uni(d + c * g.normal(0, .55) + [0, 0, g.uniform(.12, .5)])
                pose(q, v, g.uniform(.22, .40), teinte + g.normal(.15, .3), g.normal(0, .3))
            cote = -cote
            x += g.uniform(.055, .085) / L
        if t > .5 and g.random() < .55:  # cônes au bout des branches hautes
            for _ in range(int(g.integers(1, 4))):
                q, _d = lire(g.uniform(.62, .96))
                cones.append((q + [0, 0, -.012], g.uniform(0, 6.28), g.uniform(.8, 1.15), g.normal(0, .16, 2)))
        q, d = lire(.95)
        pose(q, d, np.clip(.22 * L, .26, .62), teinte + .3, g.normal(0, .2))
        if liens is not None:
            liens.append((rang, debut, len(poses), t))

    # branches mortes sous la couronne
    for z in np.arange(1.1, BAS + .6, .16):
        branche(z + g.normal(0, .06), g.uniform(0, 6.28), g.uniform(.35, 1.35), np.radians(g.uniform(-22, 4)), 0, False)
    z, tour = BAS, 0.
    while z < H - .45:
        t = (z - BAS) / (H - BAS)
        L = LMAX * (1 - t) ** .86 * (.70 + .30 * fond(0, .13, t)) + .16
        e0 = np.radians(-6 + 54 * t ** 1.35)
        n = int(g.integers(5, 8)) if t < .9 else 5
        for k in range(n):
            if g.random() < .05:
                continue
            branche(z + g.normal(0, .045), tour + 6.2832 * k / n + g.normal(0, .16), L * g.uniform(.76, 1.12), e0 + g.normal(0, .08), t)
        pas = (.43 - .15 * t) * g.uniform(.85, 1.15)
        for k in range(int(g.integers(2, 5)) if t < .93 else 0):  # entre deux étages
            branche(z + pas * g.uniform(.25, .75), g.uniform(0, 6.28), L * g.uniform(.34, .66), e0 + g.normal(.05, .1), t)
        z += pas
        tour += 1.1 + g.normal(0, .2)
    # flèche : pousses dressées
    for zf in (H - .92, H - .62, H - .36):
        pose(axe(np.array(zf)), np.array([g.normal(0, .03), g.normal(0, .03), 1.]), .58 if zf > H - .5 else .5, .4, g.uniform(0, 3))
        for k in range(4):
            a = 1.57 * k + zf * 5
            pose(axe(np.array(zf)), np.array([np.cos(a), np.sin(a), 1.25]), .30 if zf > H - .7 else .38, .4, .1)
    return branches, poses, cones


if __name__ == '__main__':
    R = rameaux()
    B, P, C = charpente()
    tri = [len(r['T']) + 2 * len(r['QB']) for _, r in R]
    print('rameaux', len(R), 'triangles', tri)
    print('branches', len(B), 'cônes', len(C), 'poses', len(P), 'par taille', np.bincount([p[0] for p in P]))
    o = np.array([p[1] for p in P]); print('étendue', np.ptp(o, axis=0).round(2), 'bas', o[:, 2].min().round(2))
