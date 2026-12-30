"""Tête du buffle : crâne, mufle, bouche fendue (elle s'ouvre), yeux, dents, langue, cornes, oreilles, crinière."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from champ import *  # noqa: F403
from champ import F, V
from cotes import *  # noqa: F403

R = rot((1, 0, 0), TETE_PENCHE)
OEIL_C, OEIL_R = (.088, -.133, -.003), .0310
REGARD = 0.      # degrés : œil tourné vers le bas quand la tête se renverse
PAUPIERE = 0.    # paupière du bas abaissée (œil écarquillé du cri)
OUVRE_OEIL = 0.  # dans le cri : la joue s'efface sous l'œil, sinon elle le cache vu d'en bas
TRUFFE = (0, -.250, -.086)


def monde(v, forme=TETE_FORME):
    return np.asarray(v, float) * forme * TETE_ECH @ R.T + TETE_POS


def bouche_z(x, y):
    """Hauteur de la fente : presque droite sous la truffe, coins tombants."""
    a = np.abs(x)
    return -.1370 - .029 * lisse(.010, .090, a) ** 1.2 - .05 * np.maximum(y + .20, 0)


def truffe(p):
    """Trapèze : large et légèrement creusé en haut, resserré en bas."""
    q = p - np.asarray(TRUFFE, F)
    q = q @ rot((1, 0, 0), -10).astype(F)
    k = .74 + .30 * lisse(-.040, .030, q[:, 2])
    q[:, 0] /= k
    q[:, 2] -= F(.007) * lisse(.0, .055, np.abs(q[:, 0])) * lisse(.0, .03, q[:, 2])
    return boite(q, (0, 0, 0), (.064, .029, .040), .021)


def ride(p, a, b, l, prof):
    """Creux qui suit la peau : ajouté au champ le long d'un trait vu de face, il ne peut pas percer."""
    k = np.array([1, .3, 1], F)
    return F(prof) * np.exp(-(np.maximum(cap(p * k, np.array(a, F) * k, np.array(b, F) * k, 0, 0), 0) / F(l)) ** 2)


def masse(P):
    """Volumes de la tête, bouche pleine : la fente et la gueule ouverte se taillent dedans."""
    p = P.copy()
    p[:, 0] = np.abs(p[:, 0])
    x, y, z = p.T
    # crâne bas, front fuyant qui descend d'un trait jusqu'aux arcades
    f = ell(p, (0, .055, .070), (.146, .175, .135))
    f = smin(f, ell(p, (0, -.055, .050), (.132, .125, .098), rot((1, 0, 0), 24)), .05)
    # joues larges, mâchoire
    f = smin(f, ell(p, (.088, -.018, -.058), (.088, .108, .110)), .045)
    f = smin(f, cap(p, (0, .10, .02), (0, .20, -.30), .165, .235), .08)
    f = smin(f, cap(p, (.07, .02, -.10), (.10, .10, -.34), .10, .15), .06)
    # chanfrein large et plat, mufle carré et bas
    f = smin(f, cap(p, (.020, -.120, -.010), (.026, -.195, -.075), .048, .050), .030)
    f = smin(f, boite(p, (0, -.160, -.122), (.112, .092, .062), .038, rot((1, 0, 0), 5)), .022)
    f = smin(f, ell(p, (.062, -.205, -.118), (.048, .052, .042)), .020)
    f = smin(f, boite(p, (0, -.178, -.172), (.098, .074, .026), .017), .012)            # lèvre du bas et menton larges, à plat
    f = smin(f, cap(p, (.082, -.150, -.172), (.122, -.020, -.142), .026, .034), .022)     # mandibule droite
    f = smin(f, boite(p, (.112, .000, -.112), (.040, .055, .058), .026, rot((0, 0, 1), 10)), .024)  # angle de mâchoire
    # pan clair qui descend de l'œil au mufle
    f = smin(f, cap(p, (.074, -.128, -.050), (.088, -.120, -.105), .026, .022), .030)
    # arcades : une masse épaisse, haute dehors, écrasée vers le nez
    a = cap(p, (.142, -.064, .090), (.092, -.150, .043), .034, .040)
    a = smin(a, cap(p, (.092, -.150, .043), (.028, -.196, .001), .040, .038), .010)
    f = smin(f, a, .014)
    f = smax(f, -cap(p, (0, -.235, .060), (0, -.222, -.012), .016, .012), .022)          # sillon entre les arcades
    # colère : rides verticales entre les arcades, plis du nez, joue relevée contre l'œil, coin de lèvre tiré
    f = smin(f, cap(p, (.066, -.158, -.040), (.118, -.118, -.030), .017, .020), .016)
    f = smin(f, cap(p, (.034, -.238, -.128), (.076, -.200, -.140), .013, .011), .014)       # babine épaisse
    f = f + ride(p, (.013, -.22, .020), (.018, -.18, .082), .0055, .0080) + ride(p, (.036, -.20, .040), (.050, -.16, .092), .0050, .0055)
    f = f + ride(p, (0, -.24, -.026), (.042, -.21, -.016), .0050, .0065) + ride(p, (0, -.25, -.043), (.046, -.22, -.031), .0045, .0055)
    f = f + ride(p, (.072, -.23, -.082), (.102, -.17, -.150), .0085, .0090)                  # sillon du naseau à la commissure
    f = f + F(OUVRE_OEIL) * np.exp(-((x - F(.095)) ** 2 + (z + F(.045)) ** 2) / F(.0011)) * (y < 0)
    f = f + ride(p, (.066, -.17, -.036), (.120, -.12, -.026), .0060, .0060)                  # poche sous l'œil
    # orbite, paupières, ouverture en croissant
    f = smax(f, -ell(p, (.088, -.166, -.008), (.034, .030, .022)), .012)
    oc = np.asarray(OEIL_C, F)
    f = smin(f, np.linalg.norm(p - oc, axis=1) - F(OEIL_R + .0060), .008)
    xl, zl = x - oc[0], z - oc[2]
    ouvre = np.maximum(zl - (.0 + .60 * xl), -.0125 - PAUPIERE + 13 * xl * xl - .20 * xl - zl)
    ouvre = np.maximum(np.maximum(ouvre, np.abs(xl) - .026), y - oc[1] + .004)
    f = smax(f, -ouvre, .0025)
    # truffe et narines en virgule, sur les côtés
    f = smin(f, truffe(p), .006)
    nar = np.minimum(ell(p, (.043, -.279, -.088), (.0185, .032, .0235), rot((0, 1, 0), -30)),
                     cap(p, (.050, -.268, -.080), (.060, -.252, -.074), .0065, .004))
    f = smax(f, -nar, .006)
    # manchon de poil à la racine des cornes
    f = smin(f, cap(p, (.085, .02, .106), (.112, .02, .110), .076, .073), .03)
    return f


def pli(P, f):
    """Relief du poil et de la peau, ajouté à la toute fin."""
    p = np.abs(P * np.array([1, 0, 0], F)) + P * np.array([0, 1, 1], F)
    x, y, z = p.T
    # poil brossé, dans le sens de la mèche
    g = lisse(-.10, -.02, y) * .8 + .2
    q = np.stack([x + .25 * y, y * .8, (z + .9 * y) * .14], 1)
    return f + F(.0020) * g * bruit(q, 70, 5) + F(.0012) * g * bruit(q, 160, 6) + F(.0016) * bruit(P, 9, 8)


def sculpture(P):
    """Tête au repos : bouche fermée, fendue d'un trait, avec une poche derrière les lèvres."""
    f, x, y, z = masse(P), np.abs(P[:, 0]), P[:, 1], P[:, 2]
    fente = smax(np.abs(z - bouche_z(x, y)) - .0030, np.maximum(y + .122, x - .088), .004)
    f = smax(f, -fente, .005)
    f = np.maximum(f, -ell(P, (0, -.140, -.156), (.054, .066, .022)))
    return pli(P, f)


GOND = np.array([0, -.010, -.085])
COIN = -.128                                                       # profondeur de la commissure


def tourne(P, deg):
    return ((P - GOND) @ rot((1, 0, 0), deg).T + GOND).astype(F)


def hausse(P, levre, rictus):
    """Lèvre du haut retroussée : de combien monte la peau en ce point."""
    a = np.abs(P[:, 0])
    g = np.exp(-((P[:, 2] + .120) / .050) ** 2) * lisse(-.10, -.18, P[:, 1])
    return levre * g * (1 + rictus * (1.3 * lisse(.015, .075, a) - .5))


def cou(P):
    """Encolure fixe : elle ne suit pas la mâchoire."""
    p = np.abs(P * np.array([1, 0, 0], F)) + P * np.array([0, 1, 1], F)
    return smin(cap(p, (0, .10, .02), (0, .20, -.30), .165, .235), cap(p, (.07, .02, -.10), (.10, .10, -.34), .10, .15), .06)


def gueule(P, angle, levre, rictus):
    """Creux de la bouche ouverte, balayé du palais à la mâchoire."""
    d = np.full(len(P), 9., F)
    for k in np.linspace(0, 1, 7):
        d = smin(d, ell(tourne(P, -angle * k), (0, -.112, -.152), (.069, .116, .022)), .012)
    return d


def ouverte(P, angle, levre, rictus):
    """Tête gueule ouverte : haut fixe, mâchoire tournée, joues tendues entre les deux derrière la commissure."""
    h = P.copy()
    h[:, 2] -= hausse(P, levre, rictus)
    f = smax(masse(h), bouche_z(h[:, 0], h[:, 1]) - h[:, 2], .010)
    q = tourne(P, -angle)
    f = smin(f, smax(smax(masse(q), q[:, 2] - bouche_z(q[:, 0], q[:, 1]), .010), -.215 - q[:, 2], .03), .012)
    m = np.flatnonzero(P[:, 1] > -.20)
    d = np.full(len(P), 9., F)
    for k in np.linspace(0, 1, 6):
        q = tourne(P[m], -angle * k)
        d[m] = smin(d[m], smax(smax(smax(masse(q), COIN - q[:, 1], .012), -.200 - q[:, 2], .03), q[:, 2] + .078, .03), .020)  # les joues seules, jamais l'arcade
    f = smin(smin(f, d, .014), cou(P), .045)
    return pli(P, smax(f, -gueule(P, angle, levre, rictus), .006))


def au_repos(v, angle, levre, rictus):
    """Position au repos d'un point de la tête ouverte, et sa part de mâchoire."""
    q = v - GOND
    phi = np.degrees(np.arctan2(-q[:, 2], -q[:, 1]))
    phi0 = np.degrees(np.arctan2(-(bouche_z(v[:, 0], np.full(len(v), -.20)) - GOND[2]), .19))
    k = np.clip((phi - phi0) / angle, 0, 1) * lisse(.06, -.03, v[:, 1]) * lisse(.004, .022, cou(v.astype(F)))
    c, s_ = np.cos(np.radians(-angle * k)), np.sin(np.radians(-angle * k))
    o = np.stack([v[:, 0], c * q[:, 1] - s_ * q[:, 2] + GOND[1], s_ * q[:, 1] + c * q[:, 2] + GOND[2]], 1)
    o[:, 2] -= hausse(v, levre, rictus) * (k <= 0)
    return o, k


def poids_machoire(v):
    """Part de mâchoire d'un point de la tête (repère local) : franche sous la fente, fondue dans les joues."""
    a, dz = np.abs(v[:, 0]), v[:, 2] - bouche_z(v[:, 0], v[:, 1])
    franc = lisse(.0012, -.0012, dz) * lisse(-.112, -.124, v[:, 1]) * lisse(.084, .074, a)
    doux = lisse(.045, -.055, dz) * lisse(.03, -.10, v[:, 1]) * lisse(-.30, -.20, v[:, 2])
    dedans = (a < .080) & (v[:, 1] < -.118)
    return np.where(dedans, np.maximum(franc, doux * (dz < 0)), doux).astype(F)


def tete(expr=None):
    """expr : None au repos, sinon (ouverture en degrés, lèvre, rictus)."""
    champ_ = sculpture if expr is None else (lambda P: ouverte(P, *expr))
    v, f = maille(champ_, (-.30, -.34, -.36), (.30, .44, .25), .0030, .012)
    e = aretes(f)
    v = moyenne(v, e, 2)
    vrai = v
    v, part = au_repos(v, *expr) if expr else (v, None)            # couleurs et plans se lisent sur la tête au repos
    a = np.abs(v[:, 0])
    tr = lisse(.0045, .0005, truffe(np.stack([a, v[:, 1], v[:, 2]], 1).astype(F))) * lisse(-.205, -.228, v[:, 1])
    pres_oeil = np.linalg.norm(np.stack([a - OEIL_C[0], v[:, 1] + .150, v[:, 2]], 1), axis=1)
    vrai = facettes(vrai, f, .050, .75, 4, .03, ou=(1 - .8 * tr) * lisse(.030, .048, pres_oeil) * lisse(.005, .022, np.abs(v[:, 2] - bouche_z(v[:, 0], v[:, 1]))))
    # mufle clair : tout le bas du museau et une langue qui remonte vers l'œil
    m = np.minimum(ell(np.stack([a, v[:, 1], v[:, 2]], 1).astype(F), (0, -.200, -.130), (.120, .125, .082)),
                   cap(np.stack([a, v[:, 1], v[:, 2]], 1).astype(F), (.060, -.180, -.090), (.064, -.165, -.042), .032, .012))
    mufle = lisse(.012, -.022, m + .008 * bruit(v, 30, 33))
    haut = lisse(-.12, .20, v[:, 2])
    base = POIL + (POIL_CLAIR - POIL) * (.06 + .16 * haut)[:, None]
    base = base * (1 - .30 * lisse(.0, .25, v[:, 1]))[:, None]
    base = base + (MUFLE - base) * mufle[:, None]
    zs = .040 - .012 - .52 * (OEIL_C[0] + .02 - a) - .012  # dessous de l'arcade
    orb = np.exp(-(((a - .080) / .045) ** 2 + ((v[:, 2] - .008) / .022) ** 2)) * lisse(-.08, -.12, v[:, 1])
    base = base * (1 - .62 * orb)[:, None]
    col = peint(v, f, base, .26, .6, .15, 21, 11, (0, .2, 1))
    noir = NEZ * (1 + .35 * np.clip(normales(vrai, f)[:, 2], 0, 1))[:, None]
    col = col + (noir - col) * tr[:, None]
    if expr:
        g_ = gueule(vrai.astype(F), *expr)
        dedans = g_ < .0035
        fond = lisse(-.20, -.05, vrai[:, 1])
        col = np.where(dedans[:, None], hexa("#8a3b3d") * (1 - .90 * fond)[:, None], col)
    else:
        dedans = (ell(v.astype(F), (0, -.140, -.156), (.057, .069, .025)) < 0) & (v[:, 1] > -.206)
        col[dedans] = hexa("#5b2226") * .55
    fente = np.exp(-((v[:, 2] - bouche_z(v[:, 0], v[:, 1])) / .0045) ** 2) * lisse(.084, .074, a) * lisse(-.11, -.13, v[:, 1]) * (0 if expr else 1)
    col = col * (1 - .75 * fente)[:, None]
    rug = .84 - .28 * tr
    p = piece("tete", monde(vrai), f, col, rug, 0, "tete", "poil", machoire=poids_machoire(v) if part is None else part.astype(F))
    if expr:
        p.update(repos=v, dedans=dedans)
    return p


def yeux():
    r = []
    a, b = np.meshgrid(np.linspace(0, np.pi, 33), np.linspace(0, 2 * np.pi, 48, endpoint=False), indexing="ij")
    S = np.stack([np.sin(a) * np.cos(b), -np.cos(a), np.sin(a) * np.sin(b)], -1).transpose(1, 0, 2)
    for s in (-1, 1):
        d = S @ rot((0, 0, 1), s * 13).T
        v, f, _ = nappe(d, True)
        w = v @ rot((0, 0, 1), s * 13)
        o = np.hypot(w[:, 0] + s * .26, (w[:, 2] - .10) * .9)
        r_ = np.hypot(w[:, 0], w[:, 2])
        col = OEIL * (1.10 - .45 * lisse(.35, .95, r_))[:, None]
        col = np.where((o < .29)[:, None], hexa("#0c0708"), np.where((o < .34)[:, None], hexa("#5a2c0a"), col))
        c = V(s * OEIL_C[0], OEIL_C[1], OEIL_C[2])
        v = v @ rot((1, 0, 0), REGARD).T
        v = c + v * OEIL_R
        r.append(piece("oeil_" + "DG"[s > 0], monde(v), f, col, .16, 0, "tete", "oeil"))
    return r


def bouche():
    r = []
    q = lambda P: ell(P, (0, -.138, -.164), (.040, .062, .010)) + .002 * np.cos(P[:, 0] * 90) * 0 + smax(-(np.abs(P[:, 0]) - .0), P[:, 2] * 0 - .003, .006) * .25
    v, f = maille(q, (-.06, -.24, -.20), (.06, -.04, -.13), .002, .01)
    r.append(piece("langue", monde(v), f, peint(v, f, hexa("#8c3f42"), .2, .3), .38, 0, "machoire", "peau"))
    for bas in (0, 1):
        dents = []
        for s in (-1, 1):
            for i in range(6):
                t = (i + .5) / 6
                an = t * 1.25
                x, y = s * .055 * np.sin(an) / np.sin(1.25), -.216 + .055 * (1 - np.cos(an)) / (1 - np.cos(1.25)) * 1.0
                croc = i == (3 if bas else 4)
                h, w = (.024 if croc else .0105), (.0075 if croc else .0055)
                zb = float(bouche_z(np.array([x]), np.array([y]))[0])
                sens = 1 if bas else -1
                k = np.linspace(0, 1, 7)
                pied = zb - sens * .013
                c = np.stack([np.full(7, x), y + .003 * k, pied + sens * (h * k)], 1)
                ra = w * (np.sqrt(np.maximum(1 - k ** (1.4 if croc else 4), 0)) + .02)
                vv, ff = tuyau(c, ra, 8, .8, (0, 1, 0))
                dents.append(piece("d", vv, ff, hexa("#cdb592") * (.7 + .3 * k.repeat(8).tolist().__len__() / 56), .35))
        p = soude("dents_" + ("bas" if bas else "haut"), dents, os="machoire" if bas else "tete", mat="corne")
        p["v"] = monde(p["v"]).astype(F)
        r.append(p)
    return r


def cornes():
    r = []
    # axe et rayon relevés sur la tête de face de l'image : base épaisse, croissant régulier, pointe longue
    base = [(.080, .022, .146, .079), (.154, .018, .145, .077), (.236, .010, .144, .075), (.306, .000, .164, .069), (.348, -.008, .212, .060),
            (.352, -.014, .272, .050), (.326, -.020, .332, .037), (.280, -.025, .380, .024), (.228, -.028, .410, .012), (.180, -.030, .425, .0018)]
    base = [(x, y, z - .037, q) for x, y, z, q in base]          # hauteur des bases par rapport aux yeux, mesurée sur l'image
    for s in (-1, 1):
        k = courbe(base, 60)
        c, ra = k[:, :3].copy(), k[:, 3]
        c[:, 0] *= s
        if s > 0:
            c[:, 2] -= .010 * np.linspace(0, 1, 60)  # les deux cornes ne sont pas jumelles
        ann = np.sort(np.random.default_rng(40 + s).uniform(-.014, .014, 6) + np.linspace(.17, .50, 6))

        def champ(P, c=c, ra=ra, ann=ann, s=s):
            d, u = fil(P, c, ra)
            for i, a in enumerate(ann):  # anneaux : lèvre puis sillon
                w = a + .012 * bruit(P, 16, 70 + i)
                d = d + F(.0018) * np.exp(-((u - w) / .0038) ** 2) - F(.0010) * np.exp(-((u - w - .012) / .010) ** 2)
            d = d + F(.0022) * bruit(np.stack([u * 34, P[:, 1] * 9, P[:, 0] * 0 + s], 1).astype(F), 1, 86) * lisse(.95, .7, u)   # corne vivante : ondes douces en long
            g = P * np.array([.35, 1, 1], F)
            d = smax(d, F(.132) - np.abs(P[:, 0]), .008)  # tranche nette contre le poil
            return d + F(.0006) * bruit(g, 90, 81)

        v, f = maille(champ, c.min(0) - .09, c.max(0) + .09, .0030, .012)
        v = moyenne(v, aretes(f), 8)                       # efface le pli à l'intérieur de la courbe
        _, u = fil(v.astype(F), c, ra)
        v = facettes(v, f, .062, .62, 50 + s, .03, ou=lisse(.86, .66, u))
        b = CORNE + (CORNE_BOUT - CORNE) * lisse(.40, .80, u)[:, None]
        b = b * (.72 + .28 * lisse(.0, .10, u))[:, None]
        col = peint(v, f, b, .30, .60, .14, 60 + s, 12, (1, 0, .3), 5, hexa("#dcc29a"))
        for a in ann:
            col *= (1 - .42 * np.exp(-((u - a - .012 * bruit(v, 16, 70 + list(ann).index(a))) / .0045) ** 2))[:, None]
        r.append(piece("corne_" + "DG"[s > 0], monde(v, CORNE_FORME), f, col, .55, 0, "tete", "corne"))
    return r


def bijoux(s, ax, larg, nor, lar):
    """Boucles d'oreille : deux gros anneaux et une goutte à droite ; un anneau, une perle rouge et une bague serrée à gauche."""
    lots, mir = [], V(s, 1, 1)

    def ajoute(v, f, col, gr, rug=.34):
        v = monde(np.asarray(v) * mir)
        if s < 0:                                               # les triangles portent -1 en dernière place : elle y reste
            f = np.where(f[:, 3:] < 0, f[:, [1, 0, 2, 3]], f[:, ::-1])
        lots.append(piece("b", v, f, peint(v, f, col, .5, .75, .25, gr, 40, None, 3, col * 1.35), rug))

    def anneau(i, R, ep, gr):
        bas = 1 if larg[i, 2] < 0 else -1                      # le bord qui regarde le sol
        p = ax[i] + larg[i] * bas * (lar[i] - .007) + nor[i] * .002
        d1, d2 = V(0, .10, -1), unit(V(.75, -.65, 0))
        g = np.linspace(0, 2 * np.pi, 64)
        c = p + unit(d1) * R
        k = c + (unit(-d1) * np.cos(g)[:, None] + d2 * np.sin(g)[:, None]) * R
        v, f = tuyau(k, ep * (1 + .35 * lisse(1.6, 3.14, np.minimum(g, 2 * np.pi - g))), 12, bouts=False)
        ajoute(v, f, BRONZE, gr)
        for m in (-.42, .42):                                   # deux ligatures en relief sur le bas de l'anneau
            q = c + (unit(-d1) * np.cos(np.pi + m + np.linspace(-.07, .07, 5))[:, None] + d2 * np.sin(np.pi + m + np.linspace(-.07, .07, 5))[:, None]) * R
            v, f = tuyau(q, ep * 1.75, 12)
            ajoute(v, f, BRONZE * .8, gr + 1)
        return c + unit(d1) * R

    def pend(p, h, col, gr, rug=.34):
        k = np.linspace(0, 1, 16)
        v, f = tuyau(p + V(0, .1, -1) * (k * h)[:, None], .0022 + h * .24 * np.sin(np.pi * k ** 1.6), 14)
        ajoute(v, f, col, gr, rug)

    if s < 0:
        pend(anneau(27, .036, .0052, 500), .040, BRONZE, 502)
        anneau(39, .026, .0042, 504)
    else:
        pend(anneau(30, .038, .0054, 510), .036, hexa("#7a1f22"), 512, .25)
        i = 45                                                  # bague serrée près de la pointe
        g = np.linspace(0, 2 * np.pi, 48)
        for m in (0, 3):
            j = i + m
            k = ax[j] + larg[j] * (np.cos(g) * lar[j] * 1.06)[:, None] + nor[j] * (.4 * .55 * lar[j] + np.sin(g) * .55 * lar[j])[:, None]
            v, f = tuyau(k, .0042, 10, bouts=False)
            ajoute(v, f, BRONZE, 514 + m)
    return soude("boucles_" + "DG"[s > 0], lots, os="tete", mat="metal", met=.75)


def oreilles():
    r = []
    for s in (-1, 1):
        nu, nv = 60, 40
        u, w = np.meshgrid(np.linspace(0, 1, nu), np.linspace(-1, 1, nv), indexing="ij")
        ax = courbe([(.116, .030, .004), (.180, .006, -.006), (.262, -.012, -.034), (.350, -.010, -.080)], nu)
        lar = .054 * np.sin(np.pi * np.clip(u * .93 + .07, 0, 1) ** .62) ** .8 * (1 - .15 * u)
        t = unit(np.gradient(ax, axis=0))
        larg = unit(np.cross(t, [0, -1, .15]))
        nor = np.cross(larg, t)
        creux = (1 - w ** 2) * .55 * lar
        S = ax[:, None] + larg[:, None] * (w * lar)[..., None] + nor[:, None] * (creux - .004 * np.sin(u * 9))[..., None]
        S[..., 0] *= s
        v, f, _ = nappe(S)
        uu, ww = u.ravel(), w.ravel()
        if s > 0:
            f = f[:, ::-1]
        v2, f2, o = epaissit(v, f, .013 * (1 - .5 * np.abs(ww)))
        n = normales(v2, f2)
        dedans = lisse(.1, .4, -n[:, 1]) * lisse(.85, .55, np.abs(ww[o])) * lisse(.03, .15, uu[o]) * lisse(1, .8, uu[o])
        b = POIL * 1.0 + (hexa("#4c3130") - POIL) * dedans[:, None]
        r.append(piece("oreille_" + "DG"[s > 0], monde(v2), f2, peint(v2, f2, b, .3, .4, .15, 90), .8, 0, "tete", "poil"))
        r.append(bijoux(s, ax, larg, nor, lar[:, 0]))
    return r


def criniere(tet, angle=0):
    """Mèches : toupet entre les cornes, nuque, sourcils, barbiche, pointes d'oreille."""
    r = np.random.default_rng(11)
    v = ((tet["v"] - TETE_POS) @ R / TETE_ECH / TETE_FORME)
    n = unit(normales(tet["v"], tet["f"]) @ R * TETE_FORME)
    lots = []

    libre = ~tet.get("dedans", np.zeros(len(v), bool))
    ref, part = tet.get("repos", v), tet["machoire"] if angle else np.zeros(len(v))
    if angle:  # ni la commissure tendue ni le bord des lèvres ne portent de poil
        libre &= ~((part > .02) & (part < .98) & (ref[:, 1] < -.055))
        libre &= gueule(v.astype(F), angle, 0, 0) > .012
    x, y, z = ref.T
    a = np.abs(x)

    def lot(masque, nb, dirf, l, w, chute, graine, clair, des=.10, leve=.05, bombe=.16, plat=.35):
        i = np.flatnonzero(masque & libre & ~((a < .070) & (y < -.070) & (z > -.184) & (z < -.128)))  # jamais dans la bouche
        if not len(i):
            return
        i = i[r.integers(0, len(i), nb)]
        p, nn = v[i], n[i]
        d = unit(dirf(ref[i], nn))
        if angle:  # le poil de la mâchoire tourne avec elle
            c, s_ = np.cos(np.radians(angle * part[i])), np.sin(np.radians(angle * part[i]))
            d = np.stack([d[:, 0], c * d[:, 1] - s_ * d[:, 2], s_ * d[:, 1] + c * d[:, 2]], 1)
        d = d + nn * (leve - (d * nn).sum(1))[:, None]  # couchée sur la peau
        q, f, t, k = meches(p - nn * .0015, d, l * r.uniform(.6, 1.25, nb), w * r.uniform(.7, 1.3, nb), chute, graine, 7, plat, des, nn, bombe)
        # aucune mèche devant l'œil : le regard reste dégagé sous la visière
        qa = np.abs(q[:, 0]) - OEIL_C[0]
        devant = (np.abs(qa) < .034) & (q[:, 1] < -.115) & (q[:, 2] < .007 + .50 * qa) & (q[:, 2] > -.040)
        ote = np.bincount(k, devant, nb) > 0
        f = f[~ote[k[f[:, 0]]]]
        ton = (r.uniform(.80, 1.2, nb) * (1 + .25 * bruit(p, 40, graine)))[k]
        c = (POIL * .85 + (POIL_CLAIR - POIL * .85) * (clair * t ** 1.3)[:, None]) * ton[:, None]
        lots.append(piece("m", q, f, c, .95, 0, "tete", "poil"))

    un = lambda p: np.ones(len(p))
    # front : poil fin brossé depuis la raie, vers le haut, l'arrière et le côté
    evente = lambda p, m: np.stack([p[:, 0] * 6 + np.sign(p[:, 0]) * .16, .55 * un(p), un(p)], 1)
    front = (z > .035) & (y < .06) & (a < .145) & (z > .012 + .40 * a)
    lot(front & (y < -.03), 4200, evente, .036, .0040, 0, 1, .34, .04, .008, .10, .14)
    # grandes mèches plates, comme peintes au pinceau
    lot(front & (y < -.02), 420, evente, .070, .0125, 0, 21, .62, .035, .016, .20, .11)
    lot((z > .075) & (y > -.06) & (y < .10) & (a < .15), 340, evente, .085, .0135, .04, 22, .62, .045, .035, .24, .12)
    lot(front & (y < -.03), 260, evente, .046, .0036, 0, 2, .55, .06, .035, .24)
    lot((z > .065) & (y > -.075) & (y < .10) & (a < .160), 6000, evente, .058, .0046, 0, 3, .50, .05, .016, .12, .16)
    # deux houppes en haut, rejetées en dehors, et leurs pointes
    lot((z > .165) & (y > -.06) & (y < .08) & (a > .012) & (a < .115), 150, lambda p, m: np.stack([p[:, 0] * 7 + np.sign(p[:, 0]) * .2, .35 * un(p), un(p)], 1), .050, .0050, .05, 4, 1.2, .14, .30, .25)
    lot((a > .088) & (a < .172) & (z > .065) & (z < .24) & (y < .08), 3600, lambda p, m: np.stack([np.sign(p[:, 0]) * .7, .35 * un(p), .8 * un(p)], 1), .038, .0038, 0, 5, .30, .06, .014, .08, .16)
    # sourcils broussailleux : duvet dense sur l'arcade, longues mèches en visière au-dessus des yeux, touffe au coin
    pa = np.stack([a, y, z], 1).astype(F)
    arcade = np.minimum(cap(pa, (.140, -.066, .076), (.092, -.146, .039), .033, .038), cap(pa, (.092, -.146, .039), (.022, -.188, .010), .038, .034)) < .009
    arcade &= (y < -.05) & (a > .012)
    crete_ = arcade & (n[:, 1] < -.35) & (n[:, 2] > -.62) & (n[:, 2] < .45)     # le devant et le rebord, pas la paupière
    peigne = lambda p, m: np.stack([np.sign(p[:, 0]), .42 * un(p), .62 * un(p)], 1)
    lot(arcade & (n[:, 2] > -.55), 2600, peigne, .021, .0032, 0, 6, .40, .05, .015, .08, .15)
    lot(crete_, 420, peigne, .032, .0050, -.05, 61, .60, .06, .10, .12, .18)
    lot(crete_ & (a > .035), 170, lambda p, m: np.stack([np.sign(p[:, 0]), .10 * un(p), .50 * un(p)], 1), .038, .0060, -.04, 62, .62, .06, .11, .14, .18)
    lot(arcade & (a > .112) & (n[:, 2] > -.4), 130, lambda p, m: np.stack([np.sign(p[:, 0]), .30 * un(p), .55 * un(p)], 1), .050, .0070, .02, 63, .65, .08, .16, .16, .2)
    # nuque et côtés du cou : long, vers l'arrière et le bas
    lot((z > .06) & (y >= .06) & (y < .28), 900, lambda p, m: np.stack([p[:, 0] * 2, un(p), .1 * un(p)], 1), .100, .0080, .10, 8, .60, .12, .16, .3)
    lot((z < .08) & (z > -.17) & (y > .03) & (a > .10), 1900, lambda p, m: np.stack([p[:, 0] * 1.2, .75 * un(p), -un(p)], 1), .090, .0115, .10, 9, .45, .06, .035, .20, .13)
    lot((z < -.15) & (z > -.34) & (y < .10) & (y > -.10), 2300, lambda p, m: np.stack([p[:, 0] * .8, -.15 * un(p), -un(p)], 1), .060, .0100, .05, 12, .42, .06, .030, .20, .13)
    # joues : court et sombre, couché vers l'arrière
    lot((z < .02) & (z > -.17) & (y > -.105) & (y < .05) & (a > .085), 4200, lambda p, m: np.stack([p[:, 0], .8 * un(p), -un(p)], 1), .020, .0027, 0, 10, .28, .08, .03, .16)
    tete_l = soude("criniere", lots)
    tete_l["v"] = monde(tete_l["v"]).astype(F)
    lots.clear()
    # barbiche
    lot((z < -.168) & (z > -.225) & (y < -.07) & (y > -.205) & (a < .060), 620, lambda p, m: np.stack([p[:, 0] * -3, .35 * un(p), -un(p)], 1), .088, .0062, 0, 11, .30, .12, .45, .6)
    b = soude("barbiche", lots, os="machoire")
    b["v"] = monde(b["v"]).astype(F)
    return [tete_l, b]


if __name__ == "__main__":
    t = tete()
    range_("tete", [t] + yeux() + bouche() + cornes() + oreilles() + criniere(t))
