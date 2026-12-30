"""Grande hache du buffle : hampe, pommeau, colliers, douille ligaturée, lame large gravée de grecques."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from champ import *  # noqa: E402, F403
from champ import F, V  # noqa: E402
from corps import ARME_DIR, POING, cote  # noqa: E402
from cotes import *  # noqa: E402, F403

# repère de l'arme : u le long de la hampe (0 au poing), h vers le dos de la lame, e l'épaisseur
O = cote(POING, -1)
U = ARME_DIR
B = unit(np.cross(np.cross(U, [0, 0, 1.]), U))
E_ = np.cross(U, B)
BASE = np.stack([U, B, E_], 1)
LAME = 1.50  # abscisse de la douille

# contour relevé sur l'image (pixels), tourné dans l'axe de la hampe
PX = np.array([(600, 684), (655, 700), (700, 722), (741, 741), (752, 737), (741, 707), (765, 714), (795, 734), (822, 768), (842, 812), (850, 860),
               (849, 910), (843, 955), (834, 989), (812, 974), (786, 948), (776, 915), (758, 880), (734, 845), (700, 806), (664, 779), (630, 768), (598, 757)], float)
AN = np.arctan2(170, 595)
ECH = .00212  # mètres par pixel de l'image
Q = (PX - [598, 716]) @ np.array([[np.cos(AN), np.sin(AN)], [np.sin(AN), -np.cos(AN)]]) * ECH
FIL = range(5, 14)  # points du tranchant


def poly(p, c):
    """Distance signée à un polygone (négative dedans)."""
    d, w = np.full(len(p), 9.), np.zeros(len(p), bool)
    for a, b in zip(c, np.roll(c, -1, 0)):
        e, q = b - a, p - a
        t = np.clip(q @ e / (e @ e), 0, 1)
        d = np.minimum(d, np.linalg.norm(q - t[:, None] * e, axis=1))
        k = ((a[1] <= p[:, 1]) != (b[1] <= p[:, 1])) & (p[:, 0] < e[0] * (p[:, 1] - a[1]) / (e[1] if e[1] else 1e-9) + a[0])
        w ^= k
    return np.where(w, -d, d)


def lignes(p, ls):
    d = np.full(len(p), 9.)
    for l in ls:
        l = np.asarray(l, float)
        for a, b in zip(l[:-1], l[1:]):
            e, q = b - a, p - a
            t = np.clip(q @ e / (e @ e), 0, 1)
            m = np.abs(q - t[:, None] * e)
            d = np.minimum(d, np.maximum(m[:, 0], m[:, 1]) * .5 + np.linalg.norm(m, axis=1) * .5)
    return d


def au_tranchant(p, tr):
    """Distance au fil de la lame, segment par segment."""
    d = np.full(len(p), 9.)
    for a, b in zip(tr[:-1], tr[1:]):
        e, q = b - a, p - a
        t = np.clip(q @ e / (e @ e), 0, 1)
        d = np.minimum(d, np.linalg.norm(q - t[:, None] * e, axis=1))
    return d


def monde(q):
    return O + np.asarray(q, float) @ BASE.T


GREC = [[(690, 800 - 52), (690, 770), (722, 770), (722, 800), (700, 800)], [(738, 762), (738, 838), (770, 838), (770, 806), (754, 806)],
        [(738, 762), (766, 762), (780, 786)]]
GREC_PX = [[(664, 745), (664, 768), (705, 768)], [(680, 757), (716, 757), (716, 805), (690, 790), (690, 778)],
           [(735, 830), (735, 783), (771, 783)], [(752, 846), (752, 802), (776, 802), (776, 838), (764, 846)], [(784, 880), (797, 886), (790, 897)]]


def grecques():
    M = np.array([[np.cos(AN), np.sin(AN)], [np.sin(AN), -np.cos(AN)]])
    return [(np.array(l, float) - [598, 716]) @ M * ECH for l in GREC_PX]


def lame():
    # contour lissé côté tranchant, anguleux ailleurs
    c = np.vstack([Q[:5], courbe(Q[5:14], 40), courbe(Q[13:], 40)[1:]])
    tr = courbe(Q[5:14], 40)
    gr = grecques()

    def champ(P):
        p2 = P[:, :2].astype(float)
        d = poly(p2, c)
        dt = au_tranchant(p2, tr)
        ebr = .0035 * np.clip(bruit(np.c_[p2, 0 * dt], 26, 3) - .35, 0, 1) * lisse(.05, .0, dt) * 3  # brèches
        d = d + ebr + .0006 * bruit(np.c_[p2, 0 * dt], 40, 4)
        ep = .0045 + .0185 * lisse(.0, .050, dt) ** .9 + .003 * lisse(.060, .066, dt)  # biseau puis plat
        f = smax(d, np.abs(P[:, 2]) - ep, .006)
        g = lignes(p2, gr) - .0082
        gravure = np.maximum(g, .0205 - np.abs(P[:, 2]))
        return smax(f, -gravure, .003).astype(F)

    v, f = maille(champ, np.r_[c.min(0) - .03, -.05], np.r_[c.max(0) + .03, .05], .0030, .02)
    v = facettes(v, f, .15, .45, 5, .02, ou=lisse(.0, .02, lignes(v[:, :2], gr) - .009))
    dt = au_tranchant(v[:, :2], tr)
    k = lisse(.052, .044, dt + .005 * bruit(v, 20, 8))
    b = FER + (ACIER - FER) * (k * (.65 + .35 * lisse(.06, .0, dt)))[:, None]
    col = peint(v, f, b, .5, .5, .22, 91, 10, (.3, 1, 0), 4, ACIER * 1.15)
    dg = lignes(v[:, :2], gr) - .0082
    fond = lisse(.002, -.002, dg) * (np.abs(v[:, 2]) < .0235)
    col = col + (hexa("#94734a") * .75 - col) * (fond * (.8 + .2 * bruit(v, 60, 9)))[:, None]
    p = piece("lame", v, f, col, .38 + .22 * (1 - k) + .15 * fond, .55 * (1 - .8 * fond) * (.6 + .4 * k), "arme", "metal")
    p["v"] = (monde(v + V(LAME, 0, 0))).astype(F)
    return p


def hampe():
    r = []
    t = np.linspace(-.34, LAME + .10, 220)
    ra = .0330 + .0022 * np.sin(t * 9) * np.sin(t * 23) + .002 * lisse(.0, .5, t)
    v, f = tuyau(np.stack([t, 0 * t, 0 * t], 1), ra, 28)
    v = v + normales(v, f) * (.0016 * bruit(v * V(.10, 1, 1), 160, 2) + .0012 * bruit(v * V(.3, 1, 1), 60, 3))[:, None]
    c = peint(v, f, BOIS, .35, .5, .25, 92, 12, (1, 0, 0), 3, BOIS * 2.6)
    r.append(("hampe", v, f, c, .55, 0, "bois"))

    def bague(nom, u0, l, ray, co, cot=26, met=0., gr=0, fac=.0, mat="cuir"):
        x = np.linspace(-1, 1, 15)
        prof = ray * (1 - .10 * np.abs(x) ** 6) - .0015
        c_ = np.stack([u0 + x * l, 0 * x, 0 * x], 1)
        v, f = tuyau(c_, prof, cot)
        v, f = subdivise(v, f)
        v = v + normales(v, f) * (.0022 * bruit(v, 60, gr) + .0012 * bruit(v, 140, gr + 1))[:, None]
        if fac:
            v = facettes(v, f, fac, .9, gr, .12)
        r.append((nom, v, f, peint(v, f, co, .5, .5, .2, gr, 12, None, 3), .5, met, mat))

    bague("liens_poing", .150, .022, .045, CUIR, gr=11)
    bague("lien_hampe", .345, .014, .042, CUIR * 1.2, gr=12)
    bague("lien_poignee", -.130, .024, .043, CUIR, gr=13)
    # pommeau : fer facetté et griffe d'os
    bague("pommeau_col", -.235, .030, .044, FER, 10, .5, 14, .035, "metal")
    bague("pommeau", -.315, .048, .060, hexa("#8b7d72"), 8, .5, 15, .045, "metal")
    k = courbe([(-.305, -.030, .01), (-.332, -.075, .012), (-.370, -.098, .010), (-.395, -.088, .008)], 16)
    v, f = tuyau(k, np.linspace(.030, .006, 16), 12, .8)
    v, f = subdivise(v, f)
    v = facettes(v, f, .025, .9, 16, .1)
    r.append(("pommeau_griffe", v, f, peint(v, f, SANGLE, .5, .5, .2, 17, 12, None, 3), .5, 0, "corne"))

    # douille : deux mâchoires de fer qui pincent la lame, serrées par des liens
    def douille(P):
        f = boite(P, (LAME + .035, -.030, 0), (.125, .064, .042), .018)
        f = smax(f, -boite(P, (LAME + .20, -.030, 0), (.075, .2, .0285), .004), .006)
        f = np.minimum(f, boite(P, (LAME - .085, .0, 0), (.035, .046, .044), .014))
        return f + F(.002) * bruit(P, 50, 21)
    v, f = maille(douille, (LAME - .15, -.13, -.07), (LAME + .20, .07, .07), .0032, .02)
    v = facettes(v, f, .040, .9, 22, .08)
    r.append(("douille", v, f, peint(v, f, FER * .8, .5, .5, .2, 23, 12, None, 5), .5, .35, "metal"))
    for i, (u0, inc) in enumerate(((LAME - .015, 6), (LAME + .055, -7), (LAME + .105, 4))):
        an = np.linspace(0, 2 * np.pi, 80, endpoint=False)
        co, si = np.sign(np.cos(an)) * np.abs(np.cos(an)) ** .45, np.sign(np.sin(an)) * np.abs(np.sin(an)) ** .45
        cp = np.linspace(0, 2 * np.pi, 15)
        S = np.stack([u0 + np.tan(np.radians(inc)) * (si * .08)[:, None] + .017 * np.sign(np.sin(cp)) * np.abs(np.sin(cp)) ** .6 * np.ones((80, 1)),
                      -.030 + si[:, None] * (.071 + .008 * np.cos(cp)), co[:, None] * (.047 + .008 * np.cos(cp))], -1)
        v, f, _ = nappe(S, True)
        if np.einsum("ij,ij->", normales(v, f)[:, 1:], v[:, 1:] - V(-.03, 0)) < 0:
            f = f[:, ::-1]
        v = v + normales(v, f) * (.002 * bruit(v, 60, i))[:, None]
        r.append((f"ligature{i}", v, f, peint(v, f, CUIR * 1.15, .5, .5, .2, 24 + i, 12, None, 3), .65, 0, "cuir"))
    s = []
    for nom, v, f, c, ru, me, ma in r:
        s.append(piece(nom, monde(v), f, c, ru, me, "arme", ma))
    return s


def subdivise(v, f, tours=2):
    """Coupe chaque case en quatre (sans lissage), pour porter facettes et peinture."""
    for _ in range(tours):
        v, f = np.asarray(v, float), np.asarray(f)
        t = f[:, 3] < 0
        e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], np.where(t[:, None], f[:, [2, 0]], f[:, [2, 3]]), f[~t][:, [3, 0]]])
        k, inv = np.unique(np.sort(e, 1), axis=0, return_inverse=True)
        inv = inv.ravel() + len(v)
        n = len(f)
        m = [inv[:n], inv[n:2 * n], inv[2 * n:3 * n], np.full(n, -1)]
        m[3][~t] = inv[3 * n:]
        mil = v[k].mean(1)
        q = np.flatnonzero(~t)
        c = v[f[q]].mean(1)
        ic = len(v) + len(k) + np.arange(len(q))
        g = [np.stack([f[q, i], m[i][q], ic, m[(i + 3) % 4][q]], 1) for i in range(4)]
        w = np.flatnonzero(t)
        z = np.full(len(w), -1)
        g += [np.stack([f[w, 0], m[0][w], m[2][w], z], 1), np.stack([m[0][w], f[w, 1], m[1][w], z], 1),
              np.stack([m[2][w], m[1][w], f[w, 2], z], 1), np.stack([m[0][w], m[1][w], m[2][w], z], 1)]
        v, f = np.vstack([v, mil, c]), np.vstack(g)
    return v, f


if __name__ == "__main__":
    range_("arme", [lame()] + hampe())
