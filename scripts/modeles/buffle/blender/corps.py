"""Corps du buffle : torse, chemise et gilet, bras, manches, sangles, poings, pantalon bouffant, chevilles, pieds fourchus."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from champ import *  # noqa: E402, F403
from champ import F, V  # noqa: E402
from cotes import *  # noqa: E402, F403

ARME_DIR = unit(V(.668, -.69, -.285))  # du poing droit vers la lame


def cote(p, s):
    return p * np.array([s, 1, 1.])


# --- champs du corps nu (servent aussi à poser les tissus) --------------------------------------------------------------
def torse(P):
    p = P.copy()
    p[:, 0] = np.abs(p[:, 0])
    f = ell(p, (0, .03, 1.82), (.37, .265, .31))
    f = smin(f, ell(p, (0, -.01, 1.52), (.315, .265, .24)), .10)
    f = smin(f, ell(p, (.165, -.135, 1.86), (.215, .155, .145)), .045)
    f = smin(f, ell(p, (.0, .185, 2.03), (.385, .235, .250)), .10)      # bosse du buffle
    f = smin(f, ell(p, (.20, .15, 1.78), (.205, .180, .30)), .09)      # grands dorsaux
    f = smin(f, cap(p, (.10, .08, 2.18), (.38, .04, 1.95), .130, .140), .08)
    f = smin(f, cap(p, (0, .04, 2.24), (0, .02, 2.0), .21, .27), .08)
    return smin(f, ell(p, (0, .0, 1.22), (.31, .26, .20)), .08)


def bras(P, plus=0.):
    p = P.copy()
    p[:, 0] = np.abs(p[:, 0])
    f = ell(p, EPAULE, (.200, .200, .190))
    f = smin(f, cap(p, EPAULE, COUDE, .165, .140), .06)
    f = smin(f, cap(p, COUDE, POIGNET, .146, .112), .05)
    return smin(f, ell(p, COUDE * .62 + POIGNET * .38 + V(.012, .015, 0), (.152, .142, .17)), .05) - F(plus)


def jupe_r(z):
    """Demi-axes de la jupe à la hauteur z."""
    t = np.clip((1.40 - z) / .70, 0, 1.2)
    return .325 + .235 * t ** .85, .280 + .175 * t ** .85


def epaules(P):
    """Buste et bras sans le cou : ce que les pièces d'épaule épousent."""
    p = P.copy()
    p[:, 0] = np.abs(p[:, 0])
    f = smin(ell(p, (0, .03, 1.82), (.37, .265, .31)), ell(p, (0, .175, 1.99), (.385, .225, .235)), .10)
    f = smin(f, ell(p, (.165, -.135, 1.86), (.195, .135, .135)), .05)
    f = smin(f, cap(p, (.14, .07, 2.06), (.38, .04, 1.94), .12, .140), .08)
    return smin(f, bras(P, .02), .08)


def corps_tissu(P):
    return smin(torse(P), bras(P, .02), .08)


def pousse(v, champ, e, tours=8):
    """Ramène à la distance e les points tombés à l'intérieur."""
    v = np.asarray(v, float).copy()
    h = .004
    for _ in range(tours):
        d = champ(v.astype(F))
        k = d < e
        if not k.any():
            break
        p = v[k]
        g = np.stack([champ((p + np.eye(3)[i] * h).astype(F)) - champ((p - np.eye(3)[i] * h).astype(F)) for i in range(3)], 1)
        v[k] = p + unit(g) * (np.broadcast_to(e, len(v))[k] - d[k])[:, None] * .8
    return v


# --- torse ------------------------------------------------------------------------------------------------------------
def pieces_torse():
    r = []
    pel = lambda P: F(.004) * bruit(P * np.array([1, 1, .2], F), 45, 3) + F(.002) * bruit(P * np.array([1, 1, .2], F), 110, 4)
    v, f = maille(lambda P: torse(P) + pel(P), (-.54, -.32, 1.72), (.54, .54, 2.36), .0060, .02)
    v = facettes(v, f, .10, .5, 2, .03)
    r.append(piece("torse", v, f, peint(v, f, POIL * .85, .3, .5, .16, 31, 8, (0, 0, 1)), .85, 0, "tronc", "poil"))
    # chemise de toile crème, du ventre au bas des pectoraux ; plis tirés vers la ceinture
    pli = lambda P: F(-.0095) * plis(P, (.55, 0, 1), 9, 12) - F(.0035) * plis(P, (.2, 0, 1), 22, 13)

    def chemise(P):
        haut = P[:, 2] - (1.86 - .16 * P[:, 0] + .022 * bruit(P, 14, 14))
        return np.maximum(np.maximum(torse(P) - .021 + pli(P), haut), 1.36 - P[:, 2])

    v, f = maille(chemise, (-.54, -.34, 1.34), (.54, .52, 2.0), .0060, .03)
    v = facettes(v, f, .10, .8, 5, .06)
    r.append(piece("chemise", v, f, peint(v, f, CREME * .92, .28, .55, .20, 32, 8, (.4, 0, 1)), .9, 0, "tronc", "tissu"))

    # gilet sombre croisé : couvre sa gauche et le dos, bord en biais usé
    def gilet(P):
        x, y, z = P.T
        n = .012 * bruit(P, 18, 16) + .005 * bruit(P, 60, 17)
        avant = .045 + .34 * (z - 1.72) - x + n  # bord en biais du croisé, devant
        garde = np.where(y > .06 + n, -.05, avant)
        return np.maximum(np.maximum(torse(P) - .040 + 1.1 * pli(P * np.array([-1, 1, 1], F)), garde), np.maximum(1.36 - z, z - 2.10))

    v, f = maille(gilet, (-.56, -.36, 1.34), (.56, .54, 2.14), .0060, .04)
    v = facettes(v, f, .10, .8, 6, .06)
    r.append(piece("gilet", v, f, peint(v, f, TOILE, .36, .5, .18, 33, 8, (.5, 0, 1)), .85, 0, "tronc", "tissu"))
    return r


# --- bras -------------------------------------------------------------------------------------------------------------
def pieces_bras():
    r = []
    axe = courbe([EPAULE + (EPAULE - COUDE) * .25, EPAULE, (EPAULE + COUDE) / 2 + V(.02, .0, 0), COUDE, (COUDE + POIGNET) / 2, POIGNET, POIGNET + (POIGNET - COUDE) * .25], 60)

    def absc(P):
        d, u = fil(P, axe, np.zeros(60))
        return u

    k = lambda q: float(absc(np.asarray([q], F))[0])
    u1, u2, u3, u4 = k(EPAULE * .38 + COUDE * .62), k(EPAULE * .12 + COUDE * .88), k(COUDE * .80 + POIGNET * .20), k(POIGNET)
    T = unit(np.gradient(axe, axis=0))
    for s in (1, -1):
        g = 100 + (s < 0) * 20
        M = np.array([s, 1, 1], F)  # calcul du côté +x, puis miroir
        fil_pl = lambda P: F(-.0095) * plis(P, (.9, .35, .55), 11, g + 1) - F(.003) * plis(P, (.7, -.3, .6), 26, g + 4)

        def bord_(u, a, P, amp, gr):  # bord déchiré en dents
            n = bruit(P, 11, gr) + .8 * np.abs(bruit(P, 26, gr + 1))
            return (u - a + amp * n) * F(1.05)

        def chair(P):
            u = absc(P)
            q = P * np.array([1, 1, .22], F)
            return np.maximum(bras(P) + F(.004) * bruit(q, 48, g + 2) + F(.0018) * bruit(q, 120, g + 3), (u3 - .06 - u))

        def creme(P):
            u = absc(P)
            uu = u + F(.42) * (P[:, 1] - F(.05)) - F(.10) * (P[:, 0] - F(.50))                 # biais : haut devant, bas derrière
            return np.maximum(bras(P, 0) - F(.052) + fil_pl(P) + F(.004) * bruit(P * np.array([1, 1, .3], F), 45, g + 5), np.maximum(-bord_(uu, u1 - .125, P, -.014, g + 6), bord_(uu, u1 + .060, P, .014, g + 7)))

        def manche(P):
            u = absc(P)
            ev = .034 + .008 * lisse(u1 - .22, u1, u)
            return np.maximum(bras(P, 0) - ev + fil_pl(P) * 1.3, bord_(u, u2 + .03, P, .010, g + 8))

        def brassard(P):
            u = absc(P)
            ev = .056 - .014 * lisse(u2, u3, u) + .010 * np.exp(-((u - u2 + .005) / .012) ** 2)
            return np.maximum(bras(P, 0) - ev + .35 * fil_pl(P), np.maximum(u2 - .050 + .030 * bruit(P, 7, g + 9) - u, u - u3 - .012 * bruit(P, 9, g + 10)))

        lot = [("avantbras", chair, POIL, .85, "poil", (.34, -.26, 1.18), (.90, .28, 1.70), .0045, .05, .35, "avantbras"),
               ("manche_creme", creme, CREME, .9, "tissu", (.26, -.24, 1.42), (.86, .30, 2.10), .0045, .085, .8, "bras"),
               ("manche", manche, TOILE * 1.1, .86, "tissu", (.18, -.24, 1.42), (.86, .30, 2.24), .0050, .085, .9, "bras"),
               ("brassard", brassard, CUIR * 1.25, .7, "cuir", (.30, -.26, 1.36), (.90, .32, 1.80), .0040, .08, .45, "avantbras")]
        for nom, ch, co, ru, ma, a, b, pas, fa, fo, os_ in lot:
            v, f = maille(ch, a, b, pas, .05)
            v = facettes(v, f, fa, fo, g + 11, .05)
            c = peint(v, f, co, .38, .55, .17, g + 12, 9, (.3, 0, 1))
            p = piece(f"{nom}_G", v, f, c, ru, 0, os_ + "_G", ma)
            r.append(p if s > 0 else miroir(p, f"{nom}_D", os=os_ + "_D"))
        # sangles : trois liens fauves serrés, un peu de travers, avec leurs brins
        for i, (a, inc) in enumerate(((.20, 9), (.47, -8), (.75, 7), (.88, -12))[: 4 if s > 0 else 4]):
            c0 = COUDE + (POIGNET - COUDE) * a
            t = unit(POIGNET - COUDE)
            e1 = unit(np.cross(t, [0, 1, 0]))
            e2 = np.cross(t, e1)
            t2 = unit(t + e1 * np.sin(np.radians(inc)) + e2 * .10 * (-1) ** i)
            e1 = unit(np.cross(t2, [0, 1, 0]))
            e2 = np.cross(t2, e1)
            an = np.linspace(0, 2 * np.pi, 90, endpoint=False)
            di = np.cos(an)[:, None] * e1 + np.sin(an)[:, None] * e2
            ray = np.full(90, .06)
            for _ in range(14):
                ray -= bras((c0 + di * ray[:, None]).astype(F)) * .9
            h = (.025 if i < 3 else .014) * (1 + .18 * np.sin(an * 2 + i))
            coupe = np.linspace(0, 2 * np.pi, 14, endpoint=False)
            S = (c0 + di * (ray + .026 - .012 * a)[:, None])[:, None] + di[:, None] * (np.cos(coupe) * .008)[None, :, None] + t2[None, None] * (np.sign(np.sin(coupe)) * np.abs(np.sin(coupe)) ** .6)[None, :, None] * h[:, None, None]
            S = np.concatenate([S, S[:, :1]], 1)
            v, f, _ = nappe(S, True)
            v = v + normales(v, f) * (.0022 * bruit(v, 45, 9 + i))[:, None]
            if np.einsum("ij,ij->", normales(v, f), v - c0) < 0:
                f = f[:, ::-1]
            co = SANGLE if i < 3 else hexa("#64231f")
            p = piece(f"sangle{i}_G", v, f, peint(v, f, co, .4, .5, .2, 40 + i, 14, None, 3), .7, 0, "avantbras_G", "cuir")
            r.append(p if s > 0 else miroir(p, f"sangle{i}_D", os="avantbras_D"))
    return r


# --- poings -----------------------------------------------------------------------------------------------------------
def poing(s):
    g = ARME_DIR if s < 0 else unit(V(.10, -.98, -.16))
    H = cote(POING, s)
    w = unit(H - cote(POIGNET, s))
    w = unit(w - (w @ g) * g)
    n = np.cross(g, w)
    if n @ V(s, 0, 0) < 0:
        n = -n
    pt = lambda a, b, c: H + g * a + n * b + w * c
    doigts = []
    for i, o in enumerate((-.080, -.027, .027, .078)):
        an = np.radians(np.linspace(-18, 236, 9))
        ra = .069 - .006 * (i in (0, 3))
        ch = np.stack([pt(o * (1 + .06 * np.sin(a)), np.cos(a) * ra * 1.08, np.sin(a) * ra + .004) for a in an])
        doigts.append((courbe(ch, 26), np.interp(np.linspace(0, 1, 26), [0, .12, .35, .6, .85, 1], np.array([.034, .037, .033, .034, .029, .024]) * (.90 if i in (0, 3) else 1))))
    av = 1 if s < 0 else 1
    pouce = courbe(np.stack([pt(.055, .015, -.115), pt(.098, -.045, -.080), pt(.100, -.092, -.015), pt(.070, -.108, .040)]), 24)
    rp = np.interp(np.linspace(0, 1, 24), [0, .4, .75, 1], [.040, .040, .034, .025])
    m = np.stack([g, n, w], 1)
    creux = .031 if s < 0 else .012

    def champ(P):
        f = boite(P, pt(0, .042, -.052), (.105, .046, .068), .040, m)
        f = smin(f, boite(P, pt(0, -.012, -.078), (.092, .055, .040), .036, m), .03)
        f = smin(f, cap(P, pt(0, .015, -.085), cote(POIGNET, s), .080, .088), .05)
        dd = None
        for c, ra in doigts:
            d, u = fil(P, c, ra)
            d = d - F(.0035) * np.exp(-((u - .36) / .06) ** 2) - F(.003) * np.exp(-((u - .70) / .05) ** 2)
            dd = d if dd is None else smin(dd, d, .007)
        f = smin(f, dd, .016)
        d, _ = fil(P, pouce, rp)
        f = smin(f, d, .012)
        q = P - H.astype(F)
        rr = np.linalg.norm(q - (q @ g.astype(F))[:, None] * g.astype(F), axis=1)
        f = smax(f, F(creux) - rr, .004)
        z = P * np.array([1, 1, .3], F)
        return f + F(.0028) * bruit(z, 55, 7) + F(.0012) * bruit(z, 140, 8)

    v, f = maille(champ, H - .24, H + V(.24, .24, .30) * 1, .0040, .02)
    gros = lambda q: H + (np.asarray(q, float) - H) * 1.20  # poing massif de l'image
    v = facettes(v, f, .034, .45, 9, .05)
    col = peint(v, f, POIL * .95, .34, .55, .15, 55, 10, tuple(w), 5)
    ps = [piece("poing_" + "DG"[s > 0], gros(v), f, col, .78, 0, "main_" + "DG"[s > 0], "poil")]
    # ongles épais et sombres
    for (c, ra) in doigts + [(pouce, rp)]:
        t = unit(c[-1] - c[-4])
        q = c[-1] - H
        de = unit(q - (q @ g) * g)
        k = np.stack([c[-3] + de * ra[-1] * .55, c[-1] + de * ra[-1] * .60 + t * .010, c[-1] + t * .030 + de * ra[-1] * .25])
        a, b = tuyau(courbe(k, 9), np.array([.012, .0175, .0185, .018, .017, .015, .012, .008, .001]), 12, .5, de)
        ps.append(piece("o", gros(a), b, peint(a, b, hexa("#6b5546"), .3, .3), .42, 0))
    q = soude("ongles_" + "DG"[s > 0], ps[1:], os="main_" + "DG"[s > 0], mat="corne")
    return [ps[0], q]


# --- jambes -----------------------------------------------------------------------------------------------------------
def pantalon(P):
    p = P.copy()
    p[:, 0] = np.abs(p[:, 0])
    x, y, z = p.T
    f = cap(p, HANCHE, (.27, -.01, .78), .185, .235)
    f = smin(f, ell(p, (.305, -.035, .635), (.245, .250, .215)), .06)
    f = smin(f, ell(p, (.335, -.030, .515), (.190, .200, .115)), .04)     # retombée au-dessus de la cheville
    f = smin(f, cap(p, (.36, .01, .47), (.372, .02, .385), .125, .112), .03)
    f = smin(f, ell(p, (0, .01, 1.05), (.29, .24, .20)), .08)
    # plis : rayons serrés vers le lien de cheville, grands creux obliques au genou
    an = np.arctan2(y + .0, x - .355)
    q = np.stack([np.cos(an) * .5, np.sin(an) * .5, z * .55 + .3 * P[:, 0]], 1)
    f = f + F(.016) * lisse(.62, .42, z) * bruit(q, 9, 3) - F(.007) * lisse(.60, .40, z) * plis(P, (0, 0, 1), 16, 4)
    h = lisse(.36, .52, z)
    return f - F(.022) * h * plis(p, (.55, -.25, -1), 5.5, 5) - F(.009) * h * plis(p, (-.45, .3, -1), 13, 6)


def pieces_jambes():
    r = []
    v, f = maille(pantalon, (-.62, -.34, .36), (.62, .32, 1.24), .0065, .04)
    v = facettes(v, f, .125, 1.0, 7, .07)
    r.append(piece("pantalon", v, f, peint(v, f, TOILE * .82, .34, .5, .17, 61, 6, (.2, 0, 1)), .9, 0, "peau", "tissu"))
    for s in (1, -1):
        def pied(P):
            x, y, z = P[:, 0] - PIED[0], P[:, 1] - PIED[1], P[:, 2]
            q = np.stack([x, y, z], 1).astype(F)
            q = q @ rot((0, 0, 1), 12).astype(F)
            f = ell(q, (0, .055, .110), (.135, .165, .125))
            f = smin(f, cap(q, (-.01, .08, .33), (0, .045, .13), .092, .120), .05)
            # patte large d'un seul tenant, fendue par le dessus en trois doigts courts
            pt_ = ell(q, (0, -.075, .050), (.150, .190, .080))
            for a, b, l in ((-.100, -.190, .060), (.0, -.225, .066), (.100, -.190, .060)):
                pt_ = smin(pt_, cap(q, (a * .72, b + .13, .085), (a * 1.05, b - .035, .042), .068, l * .74), .014)
            f = smin(f, pt_, .05)
            for a in (-.058, .058):
                f = smax(f, -cap(q, (a * 1.05, -.36, .020), (a * .62, -.085, .185), .011, .004), .020)
            q2 = np.stack([x, y * .4 + z * .5, z * .25], 1)
            f = f + F(.005) * lisse(-.20, -.08, q[:, 1]) * bruit(q2, 42, 11) + F(.002) * bruit(q2, 100, 12)
            return smax(f, F(.002) - z, .012)

        v, f = maille(pied, (.17, -.42, -.02), (.67, .22, .36), .0045, .03)
        v = facettes(v, f, .070, .8, 8 + s, .05)
        q = (v - PIED) @ rot((0, 0, 1), 12)
        ong = .7 * lisse(-.255, -.285, q[:, 1] + .25 * (q[:, 2] - .06)) * lisse(.16, .12, q[:, 2])
        b = POIL * 1.05 + (hexa("#362b29") - POIL * 1.05) * ong[:, None]
        c = peint(v, f, b, .36, .55, .16, 71, 9, (0, .4, 1), 5)
        c *= (1 - .30 * lisse(.05, .0, v[:, 2]))[:, None]
        p = piece("pied_G", v, f, c, .85 - .2 * ong, 0, "pied_G", "poil")
        # cheville bandée : bandes croisées
        ps = []
        for j, (z0, inc, larg, co) in enumerate(((.320, 0, .075, TOILE * 1.0), (.318, 27, .017, CREME * .85), (.322, -27, .017, CREME * .92), (.262, 3, .018, CREME * .75), (.378, 2, .018, CREME * .8), (.350, 12, .014, CREME * .7))):
            an = np.linspace(0, 2 * np.pi, 80, endpoint=False)
            zz = z0 + np.sin(an + j) * np.tan(np.radians(inc)) * .11
            plus_ = .006 * (j > 0) + .004 * (j > 1) * (np.cos(an * 2) > 0)
            ray = .108 + plus_ + .002 * (j % 3) + .012 * lisse(.33, .26, zz) + .012 * lisse(.36, .40, zz)
            cp = np.linspace(0, 2 * np.pi, 15)
            S = np.stack([(.383 - (zz - .30) * .1)[:, None] + np.cos(an)[:, None] * (ray[:, None] + .0055 * np.cos(cp)),
                          .022 + np.sin(an)[:, None] * (ray[:, None] + .0055 * np.cos(cp)) * 1.02,
                          zz[:, None] + larg * np.sign(np.sin(cp)) * np.abs(np.sin(cp)) ** .6], -1)
            a, b, _ = nappe(S, True)
            if np.einsum("ij,ij->", normales(a, b)[:, :2], a[:, :2] - V(.383, .022)) < 0:
                b = b[:, ::-1]
            a = a + normales(a, b) * (.003 * bruit(a, 40, j))[:, None]
            ps.append(piece("b", a, b, peint(a, b, co, .3, .5, .2, 80 + j, 14, None, 3), .88))
        w = soude("bandes_G", ps, os="tibia_G", mat="tissu")
        for x in (p, w):
            r.append(x if s > 0 else miroir(x, x["nom"][:-1] + "D", os=x["os"][:-1] + "D"))
    return r


if __name__ == "__main__":
    q = sys.argv[sys.argv.index("--") + 1]
    if q == "torse":
        range_("torse", pieces_torse())
    elif q == "bras":
        range_("bras", pieces_bras())
    elif q == "poings":
        range_("poings", poing(-1) + poing(1))
    else:
        ps = pieces_jambes()
        for p in ps:  # jambes plus écartées, comme sur l'image
            p["v"][:, 0] *= 1 + ECART * lisse(1.05, .45, p["v"][:, 2])
        range_("jambes", ps)
