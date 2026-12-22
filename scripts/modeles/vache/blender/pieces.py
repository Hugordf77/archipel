"""Vache : pièces rapportées (cornes, sabots, collier, cloche, houppe, toupet), en maillages numpy (points, faces, matière)."""
import numpy as np

import anatomie as an
import champ as ch
from outils import assemble, balaye, courbe, meche, sabot, unit

F = np.float32
NECK = .89
AXE = np.array([0, np.cos(NECK), np.sin(NECK)])
COL = np.array([0, .800, .384])


def corne(s, n=64, cotes=28):
    c = courbe([(s * .050, 1.000, .468, .034), (s * .100, 1.027, .468, .0305), (s * .140, 1.049, .465, .0255), (s * .170, 1.076, .461, .0200),
                (s * .187, 1.108, .455, .0130), (s * .184, 1.138, .449, .0045)], n)
    u = np.linspace(0, 1, n)
    r = c[:, 3] * (1 + .045 * np.sin(u * 2 * np.pi * 11) * ch.lisse(.62, .20, u))  # anneaux de croissance, vers la base
    return balaye(c[:, :3], r, cotes)


def ergot(s, x, z):
    return balaye([(x + s * .024, .082, z), (x + s * .027, .070, z - .012), (x + s * .029, .056, z - .016)], [.012, .0115, .006], 12)


def anneau_cou(n=160, dy=0., marge=.004):
    """Contour lissé du cou dans le plan du collier, décalé de dy le long de l'axe."""
    e1, e2 = np.array([1., 0, 0]), np.cross(AXE, [1., 0, 0])  # e2 : vers la gorge ou la nuque
    c = COL + AXE * dy
    a = np.arange(n) * 2 * np.pi / n
    d = np.cos(a)[:, None] * e1 + np.sin(a)[:, None] * e2
    r = np.linspace(.08, .30, 200)
    res = np.zeros(n)
    corps = [s for s in an.FORMES if s not in an.OREILLES]
    for i in range(n):
        p = (c + d[i] * r[:, None]).astype(F)
        p[:, 0] = np.abs(p[:, 0])
        f = ch.champ(p, corps)
        dehors = np.flatnonzero(f > 0)
        res[i] = r[dehors[0]] if len(dehors) else r[-1]
    def passe_bas(x, m):
        k = np.fft.rfft(x)
        k[m:] = 0
        return np.fft.irfft(k, n)

    q = passe_bas(res, 6)  # le cuir ne suit pas les petits plis, mais ne rentre jamais dans la peau
    for _ in range(6):
        q = passe_bas(np.maximum(q, res), 8)
    return c + d * (np.maximum(q, res - .001) + marge)[:, None], d


def collier(n=160):
    """Bande de cuir de 38 mm, bords roulés."""
    profil = [(-.019, 0), (-.0205, .0035), (-.018, .0068), (-.010, .0074), (0, .0076), (.010, .0074), (.018, .0068), (.0205, .0035), (.019, 0)]
    v = []
    for h, e in profil:
        p, d = anneau_cou(n, h, .0015)
        v.append(p + d * e)
    m = len(profil)
    f = [(i * n + j, i * n + (j + 1) % n, ((i + 1) % m) * n + (j + 1) % n, ((i + 1) % m) * n + j) for i in range(m) for j in range(n)]
    return np.concatenate(v), f


def boucle():
    """Boucle de laiton sur le flanc gauche du cou : cadre arrondi et ardillon."""
    p, d = anneau_cou(160, 0, .0105)
    i = 6
    c, n = p[i], d[i]
    t = unit(p[i + 1] - p[i - 1])
    b = np.cross(n, t)
    a = np.linspace(0, 2 * np.pi, 49)[:-1]
    s = lambda w, k: np.sign(w) * np.abs(w) ** k  # noqa: E731
    cadre = c + s(np.cos(a), .5)[:, None] * t * .021 + s(np.sin(a), .5)[:, None] * b * .0275
    v, f = balaye(np.concatenate([cadre, cadre[:2]]), [.0036] * 50, 10, haut=n, bouts=False)
    w, g = balaye([c - t * .021 + n * .003, c + n * .0055, c + t * .023 + n * .003], [.0028] * 3, 8, haut=n)
    return np.concatenate([v, w]), f + [tuple(k + len(v) for k in q) for q in g]


def cloche():
    """Cloche suisse : tronc de pyramide arrondi, bord ourlé, creux, anse et battant ; pend sous la gorge."""
    p, d = anneau_cou(160, 0, .010)
    g = p[np.argmin(p[:, 1])]
    haut = g + np.array([0, -.014, .010])
    prof = [(.0, .001), (.0, .012), (.001, .0215), (.005, .0265), (.014, .0290), (.030, .0320), (.050, .0362), (.066, .0402), (.073, .0432), (.0765, .0448), (.079, .0430),
            (.0785, .0395), (.070, .0365), (.050, .0325), (.020, .0275), (.012, .015), (.011, .001)]
    m, v, f = 48, [], []
    a = np.arange(m) * 2 * np.pi / m
    ex = 2 / 4.2
    cx, cz = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** ex, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** ex
    for i, (y, r) in enumerate(prof):
        v.append(np.stack([haut[0] + cx * r, np.full(m, haut[1] - y), haut[2] + cz * r * .80], 1))
        if i:
            f += [((i - 1) * m + j, (i - 1) * m + (j + 1) % m, i * m + (j + 1) % m, i * m + j) for j in range(m)]
    v = np.concatenate(v)
    lots = [(v, f)]
    b = np.linspace(-.35, np.pi + .35, 26)
    anse = haut + np.stack([.0145 * np.cos(b), .0145 * np.sin(b) - .001, np.zeros(26)], 1)
    lots.append(balaye(anse, [.0042] * 26, 10, haut=(0, 0, 1)))
    lots.append(balaye([haut + (0, -.012, 0), haut + (0, -.060, .002), haut + (0, -.070, .002), haut + (0, -.082, .002), haut + (0, -.092, .002)],
                       [.003, .003, .0105, .0125, .006], 12, haut=(0, 0, 1)))
    return assemble(lots)


def houppe(n=26, graine=3):
    """Houppe de la queue : grosses mèches lisses qui se resserrent en goutte, comme un pinceau."""
    r = np.random.default_rng(graine)
    o = np.array([0, .440, -.6265])
    lots = []
    for i in range(n):
        a = i * 2.39996
        k = np.sqrt((i + .5) / n)
        d = np.array([np.cos(a), 0, np.sin(a)])
        l = .165 + .035 * (1 - k) + r.uniform(-.012, .012)
        c = np.array([.018 * np.sin(l * 40), 0, -.020])
        lots.append(meche([o + d * .010 * k, o + d * .030 * k + (0, -.35 * l, 0), o + d * .034 * k + (0, -.70 * l, 0) + c * .4, o + d * .008 * k + (0, -l, 0) + c], .0095 - .002 * k))
    return assemble(lots)


def toupet(graine=8):
    """Toupet entre les cornes : trois rangs de longues mèches souples, peignées vers le front et un peu vers les côtés."""
    r = np.random.default_rng(graine)
    lots = []
    for rang, (n, u0, long) in enumerate(((13, .02, .105), (11, .20, .100), (9, .38, .082))):
        for i in range(n):
            x = (-1 + 2 * (i + .5) / n) * (.062 - .008 * rang) + r.uniform(-.003, .003)
            l = long * r.uniform(.85, 1.1) * (1 - .25 * (x / .062) ** 2)
            pts = []
            for k in (0, .2, .45, .72, 1):
                c = u0 + k * l / .16 - .30
                q, m = an.sur(an.TETE, an.CT, (x * (1 + .55 * k) + .004 * np.sin(6 * k + i), .16, .16 * c))
                pts.append(q + m * (-.005 if k == 0 else .0045 * np.sin(np.pi * min(1, k * 1.1)) + .001))
            lots.append(meche(pts, .0082, 6, 9))
    return assemble(lots)


def toutes():
    """Nom → (points, faces, matière)."""
    r = {}
    r["cornes"] = (*assemble([corne(-1), corne(1)]), "corne")
    pieds = [(-.130, .300), (.130, .300), (-.130, -.338), (.130, -.338)]
    r["sabots"] = (*assemble([sabot(x, z) for x, z in pieds] + [ergot(s, x, z - .050) for x, z in pieds for s in (-1, 1)]), "sabot")
    r["collier"] = (*collier(), "cuir")
    r["boucle"] = (*boucle(), "laiton")
    r["cloche"] = (*cloche(), "laiton")
    r["houppe"] = (*houppe(), "tache")
    r["toupet"] = (*toupet(), "poil")
    return r
