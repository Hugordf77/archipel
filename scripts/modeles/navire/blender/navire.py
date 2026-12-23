"""Navire médiéval complet, à la densité du jeu : coque bordée, ponts, château arrière, mâture, cordages, voiles, flammes, dragon.
    coque(mats, col)            tout ce qui ne bouge pas
    mature(mats, col, brasse)   vergues, voiles, manœuvres et flammes ; brasse : angle des vergues (degrés)
Cotes : forme.py ; pièces et textures : pieces.py, atlas.py, decor.py ; sabords et lanternes : temoin.py.
"""
import math

import bpy
import numpy as np
from mathutils import Matrix, Vector

import atlas as A
import decor as D
import forme as F
import pieces as P
import temoin as T

V = Vector
bord, nor = T.bord, T.nor
HAUT = V((0, 0, 1))
DEHORS = {}  # compte de triangles par famille


def pt(x, s, z):
    return V((x, s - F.MILIEU, z))


def px(p):
    return float(F.S(p[0])), float(F.Z(p[1]))


def ht(s):
    return float(F.haut(s))


class Compte:
    """triangles par famille, pour surveiller le budget"""

    def __init__(self, o):
        self.o, self.n, self.t = o, 0, {}

    def __call__(self, nom):
        n = sum(len(f) - 2 for f in self.o.fa)
        self.t[nom] = self.t.get(nom, 0) + n - self.n
        self.n = n


# --- bordé ---------------------------------------------------------------------------------------------------------
SAB = [px(p) for p in F.SABORDS]
SAB[4], SAB[5] = (SAB[4][0], SAB[4][1] - .02), (SAB[5][0], SAB[5][1] + .02)
FEN = [px(p) for p in [(624, 829), (657, 826), (689, 824)]]
LF, HF = .60, .86
JOURS = [(s - T.LS / 2 - .04, s + T.LS / 2 + .04, z - T.HS / 2 - .04, z + T.HS / 2 + .04) for s, z in SAB] + [(s - LF / 2 - .03, s + LF / 2 + .03, z - HF / 2 - .03, z + HF / 2 + .03) for s, z in FEN]
def souple(prof, r=2.2):
    """profil adouci : une virure n'a pas de cassure"""
    f = F.profil(prof)
    G = np.arange(-1, 33.01, .1)
    a, b = F.S(prof[0][0]), F.S(prof[-1][0])
    y = f(G)
    y = np.where(G < a, f(a) + (G - a) * np.clip((f(a + 1.5) - f(a)) / 1.5, -.25, 0), np.where(G > b, f(b) + (G - b) * np.clip((f(b) - f(b - 1.5)) / 1.5, 0, .3), y))
    w = np.exp(-(np.arange(-40, 41) * .1 / (r / 2)) ** 2)
    y = np.convolve(np.pad(y, 40, mode='edge'), w / w.sum(), 'valid')
    return lambda s: np.interp(s, G, y)


CE = [souple(c[0]) for c in F.CEINTURES]


def section(s, z0, z1, n=40):
    z = np.linspace(z0, z1, n)
    x = F.demi(np.full(n, s), z)
    return np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(z)))], z


def lignes():
    """fonctions s -> z des joints, de la quille vers le haut ; et nombre de rangs plats (sous l'eau)"""
    r = np.random.default_rng(3)
    G = np.linspace(0, 32, 65)
    guides = [lambda s: .12, CE[4], CE[2], CE[1], CE[0]]
    L = []
    for i, n in enumerate((5, 4, 3, 3)):
        w = r.uniform(.84, 1.16, n)
        f = np.r_[0, np.cumsum(w) / w.sum()][:-1]
        T_ = np.zeros((n, len(G)))
        for j, s in enumerate(G):
            a, z = section(s, float(guides[i](s)), float(guides[i + 1](s)))
            T_[:, j] = np.interp(f * a[-1], a, z)
        L += [lambda s, t=t: float(np.interp(s, G, t)) for t in T_]
    d = 0
    for k in range(17):
        L.append(lambda s, d=d: float(CE[0](s)) + d)
        d += r.uniform(.24, .33)
    return L, 5


def borde(o):
    r = np.random.default_rng(12)
    L, plats = lignes()
    fin = np.arange(0, 32.01, .05)
    for c in (1, -1):
        for i in range(len(L) - 1):
            za, zb = L[i], lambda s, f=L[i + 1]: min(f(s), ht(s) + .03)

            def lieu(s, f):
                z = za(s) + (zb(s) - za(s)) * f
                q = s
                for _ in range(3):
                    q = min(max(s, float(F.s_avant(z)) + .03), float(F.s_arriere(z)) - .03)
                    z = za(q) + (max(zb(q), za(q) + .004) - za(q)) * f
                return q, z

            def bon(s):
                a, b = za(s), zb(s)
                return b - a > .012 and (F.s_avant(a) < s < F.s_arriere(a) or F.s_avant(b) < s < F.s_arriere(b))

            ok = [bon(s) for s in fin]
            coupe = any(L[i + 1](s) > ht(s) for s in fin[ok]) if any(ok) else False
            k = 0
            while k < len(fin):
                if not ok[k]:
                    k += 1
                    continue
                j = k
                while j + 1 < len(fin) and ok[j + 1]:
                    j += 1
                s0, s1, k = float(fin[k]), float(fin[j]), j + 1
                if s1 - s0 < .3:
                    continue
                # coupes le long du bord, puis joints d'about décalés
                g = [s0]
                while g[-1] < s1 - .35:
                    s = g[-1]
                    p = 1.05 if s < 9 or s > 24 else 2.4
                    if o.niv:
                        p = 1.9 if s < 9 or s > 24 else 5
                    if coupe and (10.4 < s < 12.8 or 21.2 < s < 23.2):
                        p = .6 if o.niv else .3
                    g.append(min(s + p, s1))
                g[-1] = s1
                ab, s = [], s0 + r.uniform(2.2, 5.5)
                while s < s1 - 1.4:
                    ab.append(s)
                    s += r.uniform(4.2, 6.4)
                b = [s0] + ab + [s1]
                for u, v in zip(b, b[1:]):
                    q = [u] + [x for x in g if u + .25 < x < v - .25] + [v]
                    o.ton = r.uniform(.86, 1.10)
                    if i < plats:
                        ba, u0 = int(r.integers(0, 10)), r.uniform(0, 4)
                        for x, y in zip(q, q[1:]):
                            e = [bord(*lieu(x, 0), .035, c), bord(*lieu(y, 0), .035, c), bord(*lieu(y, 1), .035, c), bord(*lieu(x, 1), .035, c)]
                            face(o, e, c, 'borde', ba, u0 + x)
                        continue
                    planches(o, q, lieu, za, zb, c, int(r.integers(0, 10)), .05 + r.uniform(-.006, .009), .75 * r.integers(0, 3) + r.uniform(.1, .7), (u > s0, v < s1))
    o.ton = 1.0


def face(o, e, c, genre, ba, u):
    if c < 0:
        e = [e[1], e[0], e[3], e[2]]
    o.lame(e, genre, ba, u)


def planches(o, q, lieu, za, zb, c, ba, ep, u0, bouts):
    """une planche, percée aux sabords et aux fenêtres"""
    t = [(q[0], q[-1], 0.0, 1.0)]
    for a0, a1, z0, z1 in JOURS:
        m = (a0 + a1) / 2
        a, b = za(m), zb(m)
        if b <= z0 or a >= z1 or b - a < .02:
            continue
        n = []
        for x0, x1, f0, f1 in t:
            if x1 <= a0 or x0 >= a1:
                n.append((x0, x1, f0, f1))
                continue
            if x0 < a0 - .02:
                n.append((x0, a0, f0, f1))
            if x1 > a1 + .02:
                n.append((a1, x1, f0, f1))
            m0, m1 = max(x0, a0), min(x1, a1)
            g0, g1 = (z0 - a) / (b - a), (z1 - a) / (b - a)
            if g0 - f0 > .12:
                n.append((m0, m1, f0, g0))
            if f1 - g1 > .12:
                n.append((m0, m1, g1, f1))
        t = n
    for x0, x1, f0, f1 in t:
        if x1 - x0 < .04:
            continue
        s = [x0] + [x for x in q if x0 + .2 < x < x1 - .2] + [x1]
        lo, hi = [lieu(x, f0) for x in s], [lieu(x, f1) for x in s]
        no = [nor((a[0] + b[0]) / 2, max((a[1] + b[1]) / 2, .1), c) for a, b in zip(lo, hi)]
        lo, hi = [bord(*a, 0, c) for a in lo], [bord(*a, 0, c) for a in hi]
        if c < 0:
            lo, hi, no = lo[::-1], hi[::-1], no[::-1]
        b = (bouts[0] or x0 > q[0], bouts[1] or x1 < q[-1])
        o.planche(lo, hi, no, 'borde', ba, ep, u0=u0 + x0 - q[0], v=(f0, f1), jeu=0, bouts=b if c > 0 else b[::-1])


def retourne(l, c):
    return l if c > 0 else l[::-1]


def charpente(o):
    # ceintures : interrompues aux sabords, boulonnées
    for k, (prof, h, e) in enumerate(F.CEINTURES):
        f = CE[k]
        s0, s1 = float(F.S(prof[0][0])), float(F.S(prof[-1][0]))
        if k != 3:
            x = np.arange(0, 32, .02)
            v = [s for s in x if F.s_avant(f(s)) + .02 < s < F.s_arriere(f(s)) - .02]
            s0, s1 = v[0], v[-1]
        t = [(s0, s1)]
        for a0, a1, z0, z1 in JOURS[:6]:
            if z0 - .12 - h / 2 < f((a0 + a1) / 2) < z1 + .12 + h / 2:
                t = [q for a, b in t for q in ((a, min(b, a0 - .1)), (max(a, a1 + .1), b)) if q[1] - q[0] > .05]
        for c in (1, -1):
            for a, b in t:
                q = [a]
                while q[-1] < b - .5:
                    q.append(min(b, q[-1] + (.95 if q[-1] < 9 or q[-1] > 24 else 1.9)))
                q[-1] = b
                if len(q) < 2:
                    q = [a, b]
                o.poutre(retourne([bord(s, float(f(s)), .02 + e / 2, c) for s in q], c), retourne([nor(s, float(f(s)), c) for s in q], c), h, e + .07, 'ceinture', chanfrein=.028)
                if k == 4:
                    continue
                for s in np.arange(s0 + .5, s1, 1.6):
                    if a + .08 < s < b - .08:
                        for d in ((-h * .2, h * .2) if h > .3 else (0,)):
                            o.rivet(bord(s, float(f(s)) + d, e + .054, c), nor(s, float(f(s)), c), .036, 4)
    # étrave et étambot : trois virures de chaque côté, face avant abattue
    ext = [px(p) for p in [(243, 979), (228, 950), (215, 925), (200, 899), (185, 880), (168, 862), (146, 842), (120, 818), (98, 799)]]
    inte = [px(p) for p in [(284, 979), (256, 948), (238, 916), (224, 884), (208, 860), (184, 836), (150, 813), (128, 806), (106, 796)]]
    madrier(o, ext, inte, .23, 3)
    madrier(o, [px(p) for p in [(727, 979), (742, 921), (775, 878), (781, 866)]][::1], [px(p) for p in [(668, 979), (700, 946), (735, 913), (768, 872)]], .20, 2, -1)
    madrier(o, [px(p) for p in [(740, 979), (753, 922), (770, 890), (787, 862)]], [px(p) for p in [(725, 979), (740, 922), (757, 890), (777, 862)]], .15, 1, -1)
    for y in (962, 935, 908, 884):
        s, z = px((np.interp(y, [862, 890, 922, 979], [780, 764, 747, 733]), y))
        for c in (1, -1):
            o.poutre([pt(c * .215, s - .75, z - .12), pt(c * .2, s + .3, z + .05)][::c], (c, 0, 0), .13, .05, 'fer', chanfrein=.012)
    o.poutre([pt(0, float(F.S(255)), .02), pt(0, float(F.S(700)), .02)], (0, 0, -1), .44, .3, 'borde', chanfrein=.05)


def madrier(o, ext, inte, x, n, sens=1):
    """pièce massive courbe entre deux lignes (s, z) ; demi-épaisseur x"""
    k = len(ext)
    q = lambda i, f: (ext[i][0] + (inte[i][0] - ext[i][0]) * f, ext[i][1] + (inte[i][1] - ext[i][1]) * f)
    for c in (1, -1):
        for j in range(n):
            f0, f1 = (j / n if j else .06), (j + 1) / n
            ba, u = int(o.r.integers(0, 10)), o.r.uniform(0, 3)
            for i in range(k - 1):
                e = [pt(c * x, *q(i, f0)), pt(c * x, *q(i + 1, f0)), pt(c * x, *q(i + 1, f1)), pt(c * x, *q(i, f1))]
                o.lame(e if c * sens < 0 else [e[1], e[0], e[3], e[2]], 'borde', ba, u + (i * .9 if c * sens < 0 else -i * .9))
        for i in range(k - 1):  # abattu
            e = [pt(c * x, *q(i, .06)), pt(c * x, *q(i + 1, .06)), pt(c * x * .7, *q(i + 1, 0)), pt(c * x * .7, *q(i, 0))]
            o.lame(e if c * sens > 0 else [e[1], e[0], e[3], e[2]], 'clair', 0, i * .9, (0, .3))
    for i in range(k - 1):
        e = [pt(-x * .7, *q(i, 0)), pt(-x * .7, *q(i + 1, 0)), pt(x * .7, *q(i + 1, 0)), pt(x * .7, *q(i, 0))]
        o.lame(e if sens > 0 else [e[1], e[0], e[3], e[2]], 'clair', 1, i * .9)
        e = [pt(-x, *q(i, 1)), pt(-x, *q(i + 1, 1)), pt(x, *q(i + 1, 1)), pt(x, *q(i, 1))]
        o.lame(e if sens < 0 else [e[1], e[0], e[3], e[2]], 'borde', 1, i * .9)


def balustre(o, a, b, r=.055, n=5):
    a, b = V(a), V(b)
    o.mat([a.lerp(b, u) for u in (0, .14, .38, .74, 1)], [r, r * .6, r * 1.25, r * .5, r * .95], n, 'clair', int(o.r.integers(0, 3)))


def lisses(o):
    ss = np.r_[np.linspace(.15, 10.2, 11), np.linspace(10.7, 12.6, 8), np.linspace(13.6, 20.9, 6), np.linspace(21.4, 23.4, 9), np.linspace(24.6, 28.3, 4)]
    for c in (1, -1):
        p = [bord(s, ht(s), -.03, c) + V((0, 0, .04)) for s in ss]
        d = [V((0, -(ht(s + .05) - ht(s - .05)), .1)) for s in ss]
        o.poutre(retourne(p, c), retourne(d, c), .36, .12, 'clair', bande=0, chanfrein=.03, dos=True)
        q = [x - V(e).normalized() * .12 + V((c * .12, 0, 0)) for x, e in zip(p, d)]
        o.poutre(retourne(q, c), [(c, 0, 0)] * len(q), .11, .10, 'clair', bande=1, chanfrein=.025)
        # lisse basse de l'éperon
        f = F.profil([(150, 842), (175, 852), (200, 862), (245, 873), (285, 879)])
        k = np.linspace(float(F.S(150)), float(F.S(285)), 7)
        o.poutre(retourne([bord(s, float(f(s)), .08, c) for s in k], c), retourne([nor(s, float(f(s)), c) for s in k], c), .17, .2, 'clair', chanfrein=.035)
        # lisse haute de poulaine et ses jambettes
        g = F.profil([(135, 818), (160, 829), (190, 841), (230, 853), (270, 860), (300, 862)])
        k = np.linspace(float(F.S(138)), float(F.S(298)), 8)
        o.poutre(retourne([bord(s, float(g(s)), .07, c) for s in k], c), retourne([nor(s, float(g(s)), c) for s in k], c), .13, .16, 'clair', chanfrein=.03)
        for s in np.linspace(float(F.S(196)), float(F.S(276)), 5):
            q = [bord(s, float(f(s)), .19, c), bord(s, (float(f(s)) + float(g(s))) / 2, .2, c), bord(s, float(g(s)), .17, c), bord(s, ht(s) - .06, .06, c)]
            o.poutre(q, nor(s, float(g(s)), c), .13, .12, 'clair', chanfrein=.025, bouts=False)
        # garde-corps du gaillard et du milieu
        for prof, a, b, n in [([(180, 812), (245, 818), (335, 829)], 182, 335, 9), ([(352, 857), (400, 860), (500, 861), (592, 853)], 360, 575, 12)]:
            f = F.profil(prof)
            k = np.linspace(float(F.S(a)), float(F.S(b)), n)
            hp = lambda s, z, c=c: V((bord(s, ht(s), -.03, c).x, s - F.MILIEU, z))  # à l'aplomb du plat-bord
            o.poutre(retourne([hp(s, float(f(s))) for s in k[::2]] + ([hp(k[-1], float(f(k[-1])))] if n % 2 == 0 else []), c), HAUT, .19, .10, 'clair', chanfrein=.025, dos=True)
            for i, s in enumerate(k):
                a_, b_ = hp(s, ht(s) + .06), hp(s, float(f(s)) - .03)
                if b_.z - a_.z < .12:
                    continue
                if i % 4 == 0:
                    o.poutre([a_, b_], (c, 0, 0), .13, .13, 'clair', chanfrein=.025, bouts=False, dos=True)
                else:
                    balustre(o, a_, b_, .05)


# --- ponts ---------------------------------------------------------------------------------------------------------
def pont(o, z, s0, s1, retrait=0.0, larg=None, dessous=False):
    r, l = o.r, .5 if o.niv else .25
    G = np.arange(s0, s1 + .001, .05)
    w = np.array([larg or max(float(F.demi(s, z)) - retrait, 0) for s in G])
    n = int(math.ceil(w.max() / l))
    for j in range(-n, n):
        a, b = j * l, (j + 1) * l
        m = min(abs(a), abs(b))
        k = np.where(w > m + .01)[0]
        if not len(k):
            continue
        u, v = float(G[k[0]]), float(G[k[-1]])
        cl = lambda x, s: math.copysign(min(abs(x), float(np.interp(s, G, w))), x)
        co = sorted({u, v, *[float(x) for x in G[k[0]:k[-1]:12] if u + .3 < x < v - .3 and max(abs(a), abs(b)) > np.interp(x, G, w)]})
        plein = np.where(w > max(abs(a), abs(b)))[0]  # là où la planche atteint toute sa largeur : sans ce point, un jour
        if len(plein):
            co = sorted({*co, float(G[plein[0]]), float(G[plein[-1]])})
        jo = u + r.uniform(1.5, 5)
        while jo < v - 1:
            co = sorted({*co, jo})
            jo += r.uniform(4, 6)
        ba, u0 = int(r.integers(0, 3)), r.uniform(0, 4)
        o.ton = r.uniform(.72, .95)
        for x, y in zip(co, co[1:]):
            e = [pt(cl(b, x), x, z), pt(cl(b, y), y, z), pt(cl(a, y), y, z), pt(cl(a, x), x, z)]
            o.lame(e, 'clair', ba, u0 + x)
            if dessous and j % 2 == 0:
                e = [pt(cl(a, x), x, z - .1), pt(cl(b + l, x), x, z - .1), pt(cl(b + l, y), y, z - .1), pt(cl(a, y), y, z - .1)]
                o.lame([e[0], e[3], e[2], e[1]], 'borde', None, u0)
    o.ton = 1.0


def pavois(o):
    """dedans du bordé, du pont au plat-bord"""
    r = o.r
    G = [1.0, 1.8, 2.6, 4.2, 5.8, 7.4, 9.0, 10.2, 11.2, 11.21, 11.7, 12.2, 13, 15, 17, 19, 21, 21.8, 22.3, 22.6, 22.99, 23, 24.5, 26, 28]
    pz = lambda s: F.GAILLARD if s <= 11.2 else F.PONT if s < 23 else F.DUNETTE
    for c in (1, -1):
        for a, b in zip(G, G[1:]):
            if b - a < .1:
                continue
            za, zb = pz(a + .001), pz(b - .001)
            n = max(1, round((max(ht(a) - za, ht(b) - zb)) / .3))
            for i in range(n):
                p = [bord(s, z0 + max(ht(s) - z0, .01) * f - (.12 if f == 0 else 0), -.11, c) for s, z0, f in ((a, za, i / n), (b, zb, i / n), (b, zb, (i + 1) / n), (a, za, (i + 1) / n))]
                o.ton = .8 + .1 * ((i * 7) % 3)
                face(o, p, -c, 'borde', (i * 3 + 1) % 10, a)
    o.ton = 1.0


def cloison(o, s, z0, z1, porte=0.0, sens=-1):
    """mur de planches debout ; sens -1 : vu de l'avant, 1 : vu de l'arrière"""
    w = lambda z: float(F.demi(s, z)) - .1
    l = .27
    n = int(w(z0) / l) + 1
    for j in range(-n, n):
        a, b = j * l, (j + 1) * l
        cl = lambda x, z: math.copysign(min(abs(x), w(z)), x)
        o.ton = o.r.uniform(.8, 1.02)
        o.lame([pt(cl(a, z0), s, z0), pt(cl(a, z1), s, z1), pt(cl(b, z1), s, z1), pt(cl(b, z0), s, z0)][::sens], 'borde', None, None)
    o.ton = 1.0
    d = (0, sens, 0)
    o.poutre([pt(sens * w(z1), s + sens * .04, z1 - .13), pt(-sens * w(z1), s + sens * .04, z1 - .13)], d, .22, .16, 'clair')
    o.poutre([pt(sens * w(z0), s + sens * .03, z0 + .07), pt(-sens * w(z0), s + sens * .03, z0 + .07)], d, .14, .1, 'ceinture')
    if porte:
        m = repere(pt(porte, s, z0), (-sens, 0, 0), HAUT)
        porte_(o, m, .95, min(2.0, z1 - z0 - .28))


def repere(o, x, y):
    x, y = V(x).normalized(), V(y).normalized()
    m = Matrix((x, y, x.cross(y))).transposed().to_4x4()
    m.translation = o
    return m


def porte_(o, m, l, h):
    p = lambda x, y, q: m @ V((x, y, q))
    z = m.to_3x3() @ V((0, 0, 1))
    for i in range(4):
        x0, x1 = -l / 2 + i * l / 4, -l / 2 + (i + 1) * l / 4
        o.poutre([p((x0 + x1) / 2, .02, .02), p((x0 + x1) / 2, h, .02)], z, l / 4, .08, 'ceinture', chanfrein=.012, bouts=False)
    for c in (-1, 1):
        o.poutre([p(c * (l / 2 + .07), 0, .06), p(c * (l / 2 + .07), h + .14, .06)], z, .15, .16, 'clair')
    o.poutre([p(-l / 2 - .2, h + .08, .08), p(l / 2 + .2, h + .08, .08)], z, .17, .2, 'clair')
    for y in (h * .2, h * .78):
        o.poutre([p(-l / 2 + .02, y, .075), p(l / 2 - .15, y, .075)], z, .07, .025, 'fer', chanfrein=.006)
    o.tour([(.05, 0), (.05, .02), (.03, .05), (.001, .06)], p(l / 2 - .12, h * .48, .06), z, 6, 'fer', True)


def escalier(o, x, s0, z0, s1, z1, l=1.15):
    """marches de (s0, z0) en bas à (s1, z1) en haut"""
    n = round((z1 - z0) / .245)
    d = V((0, s1 - s0, z1 - z0)).normalized()
    for i in range(1, n):
        f = i / n
        c = pt(x, s0 + (s1 - s0) * (i - .5) / n, z0 + (z1 - z0) * f - .03)
        o.poutre([c - V((l / 2, 0, 0)), c + V((l / 2, 0, 0))][::1], HAUT, abs(s1 - s0) / n + .05, .06, 'clair', chanfrein=.012, bouts=False, dos=True)
    for c in (-1, 1):
        a, b = pt(x + c * l / 2, s0, z0 + .08), pt(x + c * l / 2, s1, z1 - .05)
        o.poutre([a, b], (c, 0, 0), .26, .07, 'borde', dos=True)
        a, b = pt(x + c * l / 2, s0 + (s1 - s0) * .06, z0), pt(x + c * l / 2, s1, z1)
        h = V((0, 0, .88))
        o.poutre([a, a + h * 1.12], (c, 0, 0), .11, .11, 'clair', dos=True)
        o.poutre([a + h, b + h], HAUT, .09, .07, 'clair', dos=True, bouts=False)
        for u in (.28, .52, .76):
            balustre(o, a.lerp(b, u) + V((0, 0, .1)), a.lerp(b, u) + h * .97, .04, 4)


def rambarde(o, a, b, n, h=.88, pieds=True, gros=(True, True)):
    """main courante de a à b avec n intervalles"""
    a, b = V(a), V(b)
    k = V((0, 0, h))
    o.poutre([a + k, b + k], HAUT, .17, .09, 'clair', chanfrein=.025, dos=True)
    o.poutre([a + V((0, 0, .06)), b + V((0, 0, .06))], HAUT, .14, .09, 'clair', chanfrein=.02, dos=True, bouts=False)
    for i in range(n + 1):
        p = a.lerp(b, i / n)
        if (i == 0 and gros[0]) or (i == n and gros[1]):
            t = (b - a).cross(HAUT).normalized()
            o.poutre([p, p + k * 1.16], t, .15, .15, 'clair', chanfrein=.03, dos=True)
        elif 0 < i < n:
            balustre(o, p + V((0, 0, .1)), p + k * .96, .055)


def ponts(o, n):
    pont(o, F.PONT, 11.0, 23.0)
    pont(o, F.GAILLARD, 1.0, 11.25)
    pont(o, F.DUNETTE, 22.95, 28.0)
    pavois(o)
    cloison(o, 11.2, F.PONT, F.GAILLARD, porte=.001, sens=1)
    cloison(o, 23.0, F.PONT, F.DUNETTE, porte=.001)
    n('ponts')
    # balcon de la dunette
    s0, s1, z, x = 20.28, 22.97, F.DUNETTE, 5.2
    pont(o, z, s0, s1, larg=x, dessous=True)
    o.poutre([pt(-x - .06, s0, z - .06), pt(x + .06, s0, z - .06)], (0, -1, 0), .24, .16, 'clair', chanfrein=.03, dos=True)
    for c in (1, -1):
        o.poutre([pt(c * x, s0, z - .06), pt(c * x, s1 + .4, z - .06)][::c], (c, 0, 0), .24, .16, 'clair', chanfrein=.03, dos=True)
        rambarde(o, pt(c * x, s0, z), pt(c * x, s1 + .55, z + .02), 6)
        rambarde(o, pt(c * 3.85, s0, z), pt(c * x, s0, z), 3, gros=(True, False))
        for s in (s0 + .12, s1 - .3):
            o.mat([pt(c * 4.55, s, F.PONT), pt(c * 4.55, s, F.PONT + .35), pt(c * 4.6, s, F.PONT + 1.3), pt(c * 4.66, s, z - .35), pt(c * 4.68, s, z - .1)], [.15, .12, .15, .11, .17], 8)
        for s in np.linspace(s0 + .5, s1 - .3, 3):  # jambettes sous le débord
            o.poutre([bord(s, 5.9 if s > 22.3 else ht(s) + .1, .0 if s > 22.3 else -.1, c), pt(c * (x - .1), s, z - .14)][::c], (c, 0, -.4), .13, .13, 'clair', dos=True)
        escalier(o, c * 3.15, 17.35, F.PONT, s0, z)
        escalier(o, c * 3.0, 13.1, F.PONT, 11.2, F.GAILLARD)
        rambarde(o, pt(c * 3.65, 11.2, F.GAILLARD), pt(c * 4.55, 11.2, F.GAILLARD), 2, gros=(True, False))
    rambarde(o, pt(-2.45, s0, z), pt(2.45, s0, z), 11)
    rambarde(o, pt(-2.35, 11.2, F.GAILLARD), pt(2.35, 11.2, F.GAILLARD), 11)
    n('balcon, escaliers')
    # caillebotis et écoutille
    a, b, w, z = 16.7, 19.3, 1.15, F.PONT
    o.quad([pt(-w, a, z + .03), pt(w, a, z + .03), pt(w, b, z + .03), pt(-w, b, z + .03)], 'noir')
    for s in (a, b):
        o.poutre([pt(-w - .1, s, z + .1), pt(w + .1, s, z + .1)], HAUT, .2, .24, 'clair', dos=True)
    for c in (-1, 1):
        o.poutre([pt(c * w, a, z + .1), pt(c * w, b, z + .1)], HAUT, .2, .24, 'clair', bouts=False, dos=True)
    for x in np.linspace(-w, w, 9)[1:-1]:
        o.poutre([pt(x, a, z + .13), pt(x, b, z + .13)], HAUT, .09, .1, 'clair', chanfrein=.01, bouts=False)
    for s in np.linspace(a, b, 10)[1:-1]:
        o.poutre([pt(-w, s, z + .135), pt(w, s, z + .135)], HAUT, .09, .1, 'clair', chanfrein=.01, bouts=False)
    for i in range(5):
        x = -.8 + i * .4
        o.poutre([pt(x, 12.0, z + .16), pt(x, 13.3, z + .16)], HAUT, .39, .07, 'borde', chanfrein=.015)
    for s in (12.05, 13.25):
        o.poutre([pt(-1.05, s, z + .07), pt(1.05, s, z + .07)], HAUT, .14, .2, 'clair')
    for c in (-.55, .55):
        o.poutre([pt(c, 12.05, z + .206), pt(c, 13.25, z + .206)], HAUT, .08, .02, 'fer', chanfrein=.005)
    # cabestan, au gaillard
    p = pt(0, 9.2, F.GAILLARD)
    o.mat([p + V((0, 0, h)) for h in (0, .1, .16, .55, .72, .76, .98, 1.02)], [.52, .52, .30, .22, .27, .38, .38, .3], 10)
    o.tour([(.31, 0), (.001, .03)], p + V((0, 0, 1.02)), HAUT, 10, 'bout')
    for k in range(6):
        e = math.pi / 3 * k + .3
        d = V((math.cos(e), math.sin(e), 0))
        o.mat([p + d * .3 + V((0, 0, .87)), p + d * 1.35 + V((0, 0, .87))], [.045, .032], 5)
        o.poutre([p + d * .33 + V((0, 0, .15)), p + d * .27 + V((0, 0, .72))], d, .09, .12, 'clair', bouts=False)
    # barre à roue, sur la dunette
    p, z = pt(0, 23.9, F.DUNETTE), 1.0
    o.poutre([p + V((0, .22, 0)), p + V((0, .22, 1.05))], (0, -1, 0), .3, .3, 'clair', dos=True)
    c0 = p + V((0, 0, z))
    for R, l in ((.52, .07), (.2, .1)):
        o.tour([(R - .05, -l / 2), (R + .04, -l / 2), (R + .04, l / 2), (R - .05, l / 2), (R - .05, -l / 2)], c0, (0, 1, 0), 14 if R > .3 else 8, 'clair', False)
    o.tour([(.11, -.09), (.11, .2)], c0, (0, 1, 0), 8, 'bronze', bouts=True)
    for k in range(8):
        e = math.pi / 4 * k
        d = V((math.cos(e), 0, math.sin(e)))
        o.mat([c0 + d * f for f in (.05, .3, .5, .56, .66, .74)], [.03, .036, .025, .02, .035, .018], 4)
    # tonneaux et cordages lovés
    for x, s, k in [(-4.05, 13.9, 1), (-4.1, 14.75, .92), (-3.35, 14.2, .85), (4.0, 15.9, 1), (3.35, 16.4, .85), (-1.9, 27.0, .8)]:
        z = F.DUNETTE if s > 23 else F.PONT
        p = pt(x, s, z)
        o.ton = o.r.uniform(.62, .78)
        o.mat([p + V((0, 0, h * k)) for h in (0, .28, .5, .72, 1.0)], [r * k for r in (.27, .35, .37, .35, .27)], 8, 'clair', int(o.r.integers(0, 3)))
        o.tour([(.27 * k, 0), (.001, -.03)], p + V((0, 0, k)), HAUT, 8, 'bout')
        for h, r in ((.1, .305), (.34, .368), (.66, .368), (.9, .305)):
            o.tour([(r * k + .008, -.028), (r * k + .008, .028)], p + V((0, 0, h * k)), HAUT, 8, 'fer')
    o.ton = 1.0
    for x, s, z in [(1.0, 13.9, F.PONT), (-1.0, 15.6, F.PONT), (2.2, 7.2, F.GAILLARD), (-2.3, 25.6, F.DUNETTE), (4.1, 13.6, F.PONT)]:
        q = [pt(x, s, z + .04 + .05 * (t // 1) + .02) + V((math.cos(2 * math.pi * t), math.sin(2 * math.pi * t), 0)) * (.42 - .035 * (t // 1)) for t in np.arange(0, 3.01, .1)]
        o.cordage(q, .045, 4)
    n('apparaux')


# --- château arrière -----------------------------------------------------------------------------------------------
def mur(o, q, dehors, L, H, trous=(), rang=.25, genre='borde'):
    """mur de bordés ; q(x, y) en mètres -> point ; trous : (x0, x1, y0, y1) ; x va vers la droite vu du dehors"""
    r = o.r
    n = max(1, round(H / rang))
    w = r.uniform(.85, 1.15, n)
    y = np.r_[0, np.cumsum(w) / w.sum()] * H
    for i in range(n):
        t = [(0, L, y[i], y[i + 1])]
        for a, b, c, d in trous:
            t2 = []
            for x0, x1, y0, y1 in t:
                if x1 <= a or x0 >= b or y1 <= c or y0 >= d:
                    t2.append((x0, x1, y0, y1))
                    continue
                if a - x0 > .02:
                    t2.append((x0, a, y0, y1))
                if x1 - b > .02:
                    t2.append((b, x1, y0, y1))
                m0, m1 = max(a, x0), min(b, x1)
                if c - y0 > .04:
                    t2.append((m0, m1, y0, c))
                if y1 - d > .04:
                    t2.append((m0, m1, d, y1))
            t = t2
        ba = int(r.integers(0, 10))
        o.ton = r.uniform(.84, 1.06)
        for x0, x1, y0, y1 in t:
            h = y[i + 1] - y[i]
            o.planche([q(x0, y0), q(x1, y0)], [q(x0, y1), q(x1, y1)], [V(dehors)] * 2, genre, ba, .045, u0=x0 + i * .7, v=((y0 - y[i]) / h, (y1 - y[i]) / h), jeu=0, bouts=(x0 > 0, x1 < L))
    o.ton = 1.0


def vitrail(o, m, l, h, larmier=False, n=7, b=.11):
    if o.niv:
        larmier, n = False, 5
    """fenêtre cintrée à petits carreaux ; m : repère au milieu du jour, z dehors"""
    z = m.to_3x3() @ V((0, 0, 1))
    p = lambda x, y, q: m @ V((x, y, q))
    fl = l * .32
    yb, yn = -h / 2, h / 2 - fl
    arc = lambda e, q: [p((l / 2 + e) * math.cos(t), yn + (fl + e) * math.sin(t), q) for t in np.linspace(0, math.pi, n)]
    o.poutre([p(l / 2 + b / 2, yb, .055)] + arc(b / 2, .055) + [p(-l / 2 - b / 2, yb, .055)], z, b, .15, 'clair', chanfrein=.024, bouts=False)
    if larmier:
        o.poutre(arc(b + .04, .085), z, .055, .15, 'clair', chanfrein=.016)
    o.poutre([p(-l / 2 - b - .05, yb - .045, .085), p(l / 2 + b + .05, yb - .045, .085)], z, .1, .2, 'clair', chanfrein=.026)
    con = [p(l / 2, yb, .08)] + arc(0, .08) + [p(-l / 2, yb, .08)]
    fon = [c - z * .15 for c in con]
    for i in range(0, len(con) - 1):
        o.quad([con[i], con[i + 1], fon[i + 1], fon[i]], 'etoupe')
    o.quad([p(-l / 2, yb, -.05), p(l / 2, yb, -.05)] + arc(0, -.05), 'vitre')
    f = .034
    o.poutre([p(0, yb, -.03), p(0, h / 2, -.03)], z, f, .05, 'clair', chanfrein=.008, bouts=False)
    for y in (yb + h * .33, yb + h * .64):
        o.poutre([p(-l / 2, y, -.032), p(l / 2, y, -.032)], z, f, .045, 'clair', chanfrein=.008, bouts=False)


def tableau(o):
    """fermeture de l'arrière : sous la galerie, dessus de la voûte, et mur derrière la dunette"""
    zs = np.linspace(.15, 5.2, 19)
    for a, b in zip(zs, zs[1:]):
        o.ton = o.r.uniform(.8, 1.02)
        p = [pt(c * float(F.demi(float(F.s_arriere(z)) - .03, z) + .03), float(F.s_arriere(z)) - .03, z) for z, c in ((a, 1), (a, -1), (b, -1), (b, 1))]
        o.lame(p, 'borde')
    pont(o, 5.17, 27.6, float(F.s_arriere(5.2)) - .02, retrait=-.04)
    s = 28.17
    zs = np.linspace(5.1, ht(s) + .02, 12)
    w = lambda z: float(F.demi(min(s, float(F.s_arriere(z)) - .03), z)) + .05
    for a, b in zip(zs, zs[1:]):
        o.ton = o.r.uniform(.8, 1.02)
        o.lame([pt(w(a), s, a), pt(-w(a), s, a), pt(-w(b), s, b), pt(w(b), s, b)], 'borde')
    o.ton = 1.0
    for c in (1, -1):  # cornier et lisse
        o.poutre([pt(c * (w(5.5) - .02), s - .02, 5.45), pt(c * (w(6.8) - .02), s - .02, 6.8), pt(c * (w(ht(s)) - .02), s - .02, ht(s))], (c, 1, 0), .26, .16, 'clair', chanfrein=.04)
        o.poutre([pt(c * 2.6, s, ht(s) + .03), pt(c * (w(ht(s)) + .05), s, ht(s) + .03)], HAUT, .3, .12, 'clair', chanfrein=.03, dos=True)


def arriere(o, n):
    tableau(o)
    s0, s1 = float(F.S(714)), float(F.S(800))
    mo = lambda s: (s - s0) * .055
    z = [float(F.Z(y)) for y in (855, 824, 792)]
    d = lambda q: 2.5 + (q - z[0]) / (z[2] - z[0]) * .22  # le mur s'évase vers le haut
    L, H = s1 - s0, z[2] - z[0]
    e1, e2 = float(F.Z(838)) - z[0] - .06, float(F.Z(807)) - z[0] - .06
    l1, h1, h2 = .62, .74, .92
    # côtés : deux étages de deux fenêtres
    for c in (1, -1):
        def q(x, y, c=c):
            s = s0 + x if c > 0 else s1 - x
            return pt(c * d(z[0] + y), s, z[0] + y + mo(s))
        T_ = []
        for e, h in ((e1, h1), (e2, h2)):
            for px_ in (748.5, 778.5):
                s = float(F.S(px_))
                x = s - s0 if c > 0 else s1 - s
                T_.append((x - l1 / 2 - .03, x + l1 / 2 + .03, e - h / 2 - .03, e + h / 2 + .03))
                vitrail(o, repere(q(x, e), (0, c, .05 * c), (c * .075, 0, 1)), l1, h)
        mur(o, q, (c, 0, -.07), L, H, T_)
    # dos : deux étages de trois
    qd = lambda x, y: pt((1 - 2 * x / 5.0) * d(z[0] + y), s1, z[0] + y + mo(s1))
    T_ = []
    for e, h in ((e1 - .02, h1), (e2 - .02, h2)):
        for x in (.88, 2.5, 4.12):
            T_.append((x - .37, x + .37, e - h / 2 - .03, e + h / 2 + .03))
            vitrail(o, repere(qd(x, e), (-1, 0, 0), HAUT), .68, h)
    mur(o, qd, (0, 1, 0), 5.0, H, T_)
    n('murs et fenêtres')
    # moulures, coins, pilastres
    for k, w, e in ((z[0], .22, .20), (z[0] + 1.42, .15, .14), (z[2], .24, .24)):
        x = d(k) + e / 2 - .02
        t = [(x, s0 - .05), (x, s1 + e / 2 - .02), (-x, s1 + e / 2 - .02), (-x, s0 - .05)]
        for (xa, sa), (xb, sb), de in zip(t, t[1:], ((1, 0, 0), (0, 1, 0), (-1, 0, 0))):
            a, b = pt(xa, sa, k + mo(sa)), pt(xb, sb, k + mo(sb))
            t_ = (b - a).normalized() * e / 2 * .98
            o.poutre([a - (t_ if de[1] else V((0, 0, 0))), b + (t_ if de[1] else V((0, 0, 0)))], de, w, e, 'clair', chanfrein=.045, dos=True)
    for c in (1, -1):
        o.poutre([pt(c * (d(z[0]) + .03), s1 + .03, z[0] + mo(s1)), pt(c * (d(z[2]) + .03), s1 + .03, z[2] + mo(s1))], (c, 1, 0), .24, .16, 'clair', chanfrein=.04)
        for x in (.81,):
            o.poutre([pt(c * x, s1 + .06, z[0] + .1 + mo(s1)), pt(c * x * 1.05, s1 + .06, z[2] + mo(s1) - .1)], (0, 1, 0), .15, .12, 'clair', chanfrein=.03, bouts=False)
        s = float(F.S(763.5))
        o.poutre([pt(c * (d(z[0]) + .05), s, z[0] + .1 + mo(s)), pt(c * (d(z[2]) + .05), s, z[2] + mo(s) - .1)], (c, 0, 0), .15, .12, 'clair', chanfrein=.03, bouts=False)
        # consoles sous la galerie
        for s in (s0 + .5, s0 + 1.75, s1 - .75):
            zc = z[0] + mo(s) - .1
            xb = min(float(F.demi(min(s, float(F.s_arriere(zc - 1.0)) - .1), zc - 1.0)), 1.6)
            sp = min(s, float(F.s_arriere(zc - 1.05)) - .12)  # le pied reste sur la coque
            k = [pt(c * (xb - .04), sp, zc - 1.05), pt(c * (xb + .14), (s + sp * 2) / 3, zc - .8), pt(c * (xb + (2.4 - xb) * .45), s, zc - .42), pt(c * 2.3, s, zc - .2), pt(c * 2.52, s, zc - .02)]
            o.poutre(k[::1], [(c, 0, -1)] * 5, .2, .24, 'clair', chanfrein=.04, dos=True)
    for x in (-1.65, 0, 1.65):
        sb = float(F.s_arriere(4.7)) - .15
        k = [pt(x * .55, sb, 4.75), pt(x * .7, sb + .35, 4.95), pt(x * .9, s1 - .3, 5.4), pt(x, s1 + .02, z[0] + mo(s1) - .05)]
        o.poutre(k, [(0, 1, -1)] * 4, .2, .22, 'clair', chanfrein=.04, dos=True)
    # dessous et plancher de la galerie
    for i in range(10):
        a, b = -2.5 + i * .5, -2.0 + i * .5
        o.lame([pt(a, s0, z[0]), pt(a, s1, z[0] + mo(s1)), pt(b, s1, z[0] + mo(s1)), pt(b, s0, z[0])], 'borde')
        k = 2.72 / 2.5
        o.lame([pt(a * k, s0, z[2] + .06), pt(b * k, s0, z[2] + .06), pt(b * k, s1, z[2] + mo(s1) + .06), pt(a * k, s1, z[2] + mo(s1) + .06)][::1], 'clair')
    # mur avant de la galerie, vers le pont
    mur(o, lambda x, y: pt(-2.6 + x, s0 + .02, F.DUNETTE + y), (0, -1, 0), 5.2, z[2] - F.DUNETTE + .05)
    # balustrade
    zb = z[2] + .1
    x = 2.72
    for c in (1, -1):
        rambarde(o, pt(c * x, s0 + .35, zb + mo(s0)), pt(c * x, s1 - .05, zb + mo(s1)), 8, 1.0, gros=(True, False))
    rambarde(o, pt(x, s1 - .05, zb + mo(s1)), pt(-x, s1 - .05, zb + mo(s1)), 11, 1.0)
    n('galerie')
    # deux blocs en retrait
    a, f = float(F.S(704)), float(F.S(783))
    bloc(o, 2.02, a, f, F.DUNETTE, float(F.Z(758)), 2.2, fen=[(c, float(F.S(733)), 9.35, .46, .56) for c in (1, -1)])
    porte_(o, repere(pt(0, a - .05, F.DUNETTE), (1, 0, 0), HAUT), .9, 1.85)
    a, f = float(F.S(724)), float(F.S(775))
    bloc(o, 1.28, a, f, float(F.Z(757)), float(F.Z(731)), 1.45, fen=[(c, float(F.S(757)), 10.72, .44, .62) for c in (1, -1)] + [(0, f, 10.72, .52, .66)])
    n('blocs')
    T.lanterne(o, pt(0, float(F.S(765)), float(F.Z(728)) + .05), 2.45, 1.12)
    for c in (1, -1):
        T.lanterne(o, pt(c * 2.6, float(F.S(794)), float(F.Z(766)) + .02), 2.15, .98)
    n('lanternes')


def bloc(o, x, a, f, z0, z1, toit, fen=()):
    H = z1 - z0
    for c in (1, -1):
        t = [((s - a if c > 0 else f - s) - l / 2 - .03, (s - a if c > 0 else f - s) + l / 2 + .03, z - z0 - h / 2 - .03, z - z0 + h / 2 + .03) for k, s, z, l, h in fen if k == c]
        mur(o, (lambda u, y: pt(x, a + u, z0 + y)) if c > 0 else (lambda u, y: pt(-x, f - u, z0 + y)), (c, 0, 0), f - a, H, t, .28)
    t = [(x - l / 2 - .03, x + l / 2 + .03, z - z0 - h / 2 - .03, z - z0 + h / 2 + .03) for k, s, z, l, h in fen if k == 0]
    mur(o, lambda u, y: pt(x - u, f, z0 + y), (0, 1, 0), 2 * x, H, t, .28)
    mur(o, lambda u, y: pt(-x + u, a, z0 + y), (0, -1, 0), 2 * x, H, (), .28)
    for k, s, z, l, h in fen:
        vitrail(o, repere(pt(k * x if k else 0, s, z), (0, k, 0) if k else (-1, 0, 0), HAUT), l, h, n=6, b=.09)
    for c in (1, -1):
        for s in (a, f):
            o.poutre([pt(c * x, s, z0), pt(c * x, s, z1)], (c, 1 if s == f else -1, 0), .2, .14, 'clair', chanfrein=.03, bouts=False)
    # toit débordant
    e = toit - x
    n = max(4, round(2 * toit / .3))
    for i in range(n):
        u, v = -toit + 2 * toit * i / n, -toit + 2 * toit * (i + 1) / n
        o.ton = o.r.uniform(.8, .98)
        o.lame([pt(u, a - e, z1 + .1), pt(v, a - e, z1 + .1), pt(v, f + e, z1 + .1), pt(u, f + e, z1 + .1)], 'clair')
    o.ton = 1.0
    for h, k, w in ((z1 + .02, toit, .17), (z1 - .11, toit - .1, .1)):
        t = [(k, a - e), (k, f + k - x), (-k, f + k - x), (-k, a - e), (k, a - e)]
        for (xa, sa), (xb, sb), de in zip(t, t[1:], ((1, 0, 0), (0, 1, 0), (-1, 0, 0), (0, -1, 0))):
            p, q = pt(xa, sa, h), pt(xb, sb, h)
            g = (q - p).normalized() * .07
            o.poutre([p - g, q + g], de, w, .16, 'clair', chanfrein=.035, dos=True)


# --- mâts fixes, hunes, haubans ------------------------------------------------------------------------------------
def axe(nom):
    sa, za, sb, zb, _, _ = F.MATS[nom]
    p, q = pt(0, sa, za), pt(0, sb, zb)
    return lambda z: p.lerp(q, (z - za) / (zb - za))


def rayon(nom, z):
    sa, za, sb, zb, ra, rb = F.MATS[nom]
    return ra + (rb - ra) * (z - za) / (zb - za)


HAUBANS = {  # premier s, pas, nombre, hauteur du porte-haubans, tête
    'misaine': (6.75, .72, 4, 6.02, 13.9), 'grand': (15.15, .78, 5, 4.38, 17.05), 'artimon': (25.7, .72, 3, 7.72, 14.8),
}


def mats(o, n):
    for nom, (sa, za, sb, zb, ra, rb) in F.MATS.items():
        g = axe(nom)
        h = [za - .3, za + 2.5, (za + zb) / 2, zb - 2.0, zb - .82, zb - .78, zb - .55, zb - .42, zb - .28, zb - .16, zb]
        r = [ra * 1.02, rayon(nom, za + 2.5), rayon(nom, (za + zb) / 2), rayon(nom, zb - 2), rb, rb * 1.8, rb * 1.8, rb * .9, rb * 1.7, rb * 1.4, .02]
        o.ton = .82
        o.mat([g(z) for z in h], r, 10, 'clair', 1)
        o.ton = 1.0
        for z in np.arange(za + 1.1, zb - 2, 1.9):
            q = rayon(nom, z)
            o.tour([(q - .01, -.10), (q + .035, -.085), (q + .035, .085), (q - .01, .10)], g(z), HAUT, 10, 'fer')
        # emplanture au pont
        z = {'misaine': F.GAILLARD, 'grand': F.PONT, 'artimon': F.DUNETTE}[nom]
        o.tour([(ra + .28, 0), (ra + .26, .12), (ra + .1, .2), (ra - .02, .22)], g(z), HAUT, 10, 'clair')
    # beaupré et ses liures
    a, b = pt(0, float(F.S(205)), float(F.Z(822))), pt(0, float(F.S(24)), float(F.Z(758)))
    o.ton = .85
    o.mat([a.lerp(b, u) for u in (0, .35, .7, .95, .96, 1)], [.27, .25, .2, .15, .19, .17], 10, 'clair', 1)
    o.ton = 1.0
    o.tour([(.17, 0), (.001, .02)], b, b - a, 10, 'bout')
    for u in (.2, .24, .55, .8):
        q = .275 - .12 * u
        o.tour([(q - .02, -.08), (q + .03, -.05), (q + .03, .05), (q - .02, .08)], a.lerp(b, u), b - a, 10, 'corde' if u < .3 else 'fer')
    n('mâts')
    for nom, z, r, h in F.HUNES:
        p = axe(nom)(z)
        o.tour([(rayon(nom, z) + .02, -.42), (r * .55, -.16), (r * .84, .02), (r * .84, .12)], p, HAUT, 12, 'clair')
        o.tour([(r * .84, .1), (.12, .1)], p, HAUT, 12, 'borde')
        o.tour([(r - .07, h - .09), (r + .05, h - .09), (r + .05, h), (r - .07, h), (r - .07, h - .09)], p, HAUT, 12, 'clair')
        for k in range(10):
            e = 2 * math.pi * k / 10
            c = V((math.cos(e), math.sin(e), 0))
            balustre(o, p + c * r * .79 + V((0, 0, .1)), p + c * (r - .01) + V((0, 0, h - .06)), .045, 4)
    n('hunes')
    for nom, (s, pas, k, zp, zt) in HAUBANS.items():
        for c in (1, -1):
            xs = [s + i * pas for i in range(k)]
            a, b = xs[0] - .25, xs[-1] + .25
            o.poutre(retourne([bord(q, zp, .19, c) for q in (a, (a + b) / 2, b)], c), HAUT, .46, .1, 'clair', chanfrein=.03, dos=True)
            l = []
            for i, q in enumerate(xs):
                p0 = bord(q, zp, .3, c) + V((0, 0, .05))
                som = axe(nom)(zt) + V((c * (rayon(nom, zt) + .02), .06 + .03 * i, .05 * i))
                d = (som - p0).normalized()
                p1, p2 = p0 + d * .16, p0 + d * .72
                for m in (p1, p2):  # caps de mouton
                    o.tour([(.09, -.05), (.095, .04), (.02, .055)], m, (c, 0, .2), 6, 'bout')
                for e in (-.045, .045):
                    o.cordage([p1 + V((c * .03, e, 0)), p2 + V((c * .03, e, 0))], .013, 3)
                o.poutre([bord(q, zp - .75, .06, c), p0 + d * .08], (c, 0, 0), .05, .03, 'fer', chanfrein=.006, bouts=False)
                creux = V((0, 0, -1)) * .05
                h = [p2.lerp(som, u) + creux * math.sin(math.pi * u) * 2 for u in (0, .33, .66, 1)]
                o.cordage(h, .028, 3)
                l.append((p2, som))
            # échelons
            lo, hi = max(p.z for p, _ in l) + .25, zt - 1.0
            for z in np.arange(lo, hi, 1.04 if o.niv else .52):
                q = [a.lerp(b, (z - a.z) / (b.z - a.z)) for a, b in l]
                e = []
                for u, v in zip(q, q[1:]):
                    e += [u, (u + v) / 2 - V((0, 0, .035))] if (v - u).length > .5 else [u]
                o.cordage(e + [q[-1]], .013, 3)
    n('haubans')


def croise(a, b):
    """triangles qui se traversent entre deux objets"""
    from mathutils.bvhtree import BVHTree
    t = [BVHTree.FromPolygons([v.co for v in x.data.vertices], [p.vertices for p in x.data.polygons]) for x in (a, b)]
    return t[0].overlap(t[1])


def coque(mats_, col, niv=0):
    if niv == 2:
        return coque_loin(mats_, col)
    o = P.Ouvrage('coque', 4)
    o.niv = niv
    n = Compte(o)
    borde(o)
    n('bordé')
    charpente(o)
    n('charpente')
    lisses(o)
    n('lisses')
    for c in (1, -1):
        for i, (s, z) in enumerate(SAB):
            T.sabord(o, s, z, .2 if i == 4 else .5, c)
        for s, z in FEN:
            m = T.plan(s, z, c)
            vitrail(o, m, LF, HF, True, 9)
    n('sabords, fenêtres')
    ponts(o, n)
    arriere(o, n)
    mats(o, n)
    ob = o.fini(mats_, col, teinte, 20)
    d = dragon(mats_, col, niv)
    n.t['dragon'] = len(d.data.polygons)
    return n.t


def teinte(q, n):
    if q.z > 4.2 or abs(q.x) < .001:
        return (1, 1, 1)
    return T.mouille(q, n)


def dragon(mats_, col, niv=0):
    k = np.load(P_TRAV[0] + '/dragon.npz')
    co, fa, uv = (k[q + (str(niv) if niv else '')] for q in ('co', 'fa', 'uv'))
    co2 = co * [-1, 1, 1]
    me = bpy.data.meshes.new('dragon')
    me.from_pydata(np.r_[co, co2].tolist(), [], np.r_[fa, fa[:, ::-1] + len(co)].tolist())
    l = me.uv_layers.new(name='UVMap')
    l.data.foreach_set('uv', np.r_[uv, uv[:, ::-1]].astype(np.float32).ravel())
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.materials.append(mats_[3])
    o = bpy.data.objects.new('dragon', me)
    col.objects.link(o)
    return o


P_TRAV = ['captures/blender/navire']


# --- voiles roulées et serrées ---
CARGUES = (-1, -.5, 0, .5, 1)


def roulee(m, lh, lb, h, ventre, ry):
    """voile à demi remontée par ses cargues : festons en bas, toile qui pend et se gonfle un peu"""
    def f(a, t):
        l = lh * (1 + .06 * t)
        w = abs(math.sin(a * 2 * math.pi)) ** .8  # 0 aux cargues, 1 entre deux
        b = h * (.40 + .15 * w - .07 * abs(a))
        y = ventre * .55 * math.sin(math.pi * min(1, t * .92)) * (1 - .3 * a * a) + .42 * w * t ** 2 + .10 * t + .6 * (1 - a * a) * t ** 2  # passe devant la hune
        return m @ V((a * l, -y - .03, -ry * .55 - b * t - .05 * abs(math.sin(a * 4 * math.pi)) * (1 - t) ** 10))
    return f


def bourrelet(v, r, m, toile, X0, Y0, niv, ry):
    """toile ramassée en bas des festons, et cargues qui la remontent"""
    k, n = ((25, 6), (13, 4), (5, 3))[niv]
    co, fs, uv = [], [], []
    R = m.to_3x3()
    for i in range(k):
        a = 2 * i / (k - 1) - 1
        w = abs(math.sin(a * 2 * math.pi)) ** .8
        e = (.13 + .13 * w + .03 * math.sin(a * 37)) * (.75 if abs(a) > .97 else 1)
        c = toile(a, 1) + R @ V((0, .05, -.02))
        co += [c + R @ V((0, math.cos(2 * math.pi * q / n + a * 2) * e, math.sin(2 * math.pi * q / n + a * 2) * e * 1.25)) for q in range(n)]
    w_ = lambda i, q: ((X0 + 8 + 1006 * i / (k - 1)) / D.N, 1 - (Y0 + 1024 * (.70 + .26 * q / n)) / D.N)
    for i in range(k - 1):
        for q in range(n):
            fs.append((i * n + q, i * n + (q + 1) % n, (i + 1) * n + (q + 1) % n, (i + 1) * n + q))
            uv.append([w_(i, q), w_(i, q + 1), w_(i + 1, q + 1), w_(i + 1, q)])
    v._faces(co, fs, uv, True)
    for a in CARGUES if niv < 2 else ():
        r.cordage([toile(a * .985, t) + R @ V((0, -.05, 0)) for t in np.linspace(0, .98, 4)] + [toile(a * .985, 1) + R @ V((0, -.24, -.12))], .02, 3)
        c = toile(a * .985, 1)
        if not niv:
            r.cordage([c + R @ V((0, math.cos(t) * .2, math.sin(t) * .24 - .02)) for t in np.linspace(-2.4, 1.2, 4)], .018, 3)


def serree(v, r, m, lh, ry, X0, Y0, niv):
    """voile roulée sous sa vergue, serrée par des rabans : un boudin inégal"""
    k, n = ((41, 7), (17, 5), (5, 4))[niv]
    R = m.to_3x3()
    nr = 8
    forme_ = lambda a: (.17 + .13 * abs(math.sin(a * nr / 2 * math.pi)) ** .6 * (1 + .18 * math.sin(a * 11 + 1))) * (1 - .45 * abs(a) ** 5)
    cen = lambda a: m @ V((a * lh * 1.06, min(-.05, ry - 1.2 * forme_(a)), -ry - forme_(a) * .82 - .03 * math.cos(a * 9)))
    co, fs, uv = [], [], []
    for i in range(k):
        a = 2 * i / (k - 1) - 1
        e = forme_(a)
        for q in range(n):
            t = 2 * math.pi * q / n
            g = 1 + .10 * math.sin(3 * t + a * 14)  # plis de la toile roulée
            co.append(cen(a) + R @ V((0, math.cos(t) * e * 1.05 * g, math.sin(t) * e * .95 * g)))
    w_ = lambda i, q: ((X0 + 8 + 1006 * i / (k - 1)) / D.N, 1 - (Y0 + 1024 * (.50 + .34 * q / n)) / D.N)
    for i in range(k - 1):
        for q in range(n):
            fs.append((i * n + q, i * n + (q + 1) % n, (i + 1) * n + (q + 1) % n, (i + 1) * n + q))
            uv.append([w_(i, q), w_(i, q + 1), w_(i + 1, q + 1), w_(i + 1, q)])
    v._faces(co, fs, uv, True)
    if not niv:
        for j in range(nr + 1):
            a = -1 + 2 * j / nr
            a *= .97
            e, c = forme_(a) + .03, m @ V((a * lh * 1.06, 0, 0))
            b = cen(a)
            l = [c + R @ V((0, 0, ry + .03)), c + R @ V((0, -ry - .03, 0)), b + R @ V((0, -e * 1.1, 0)), b + R @ V((0, 0, -e)), b + R @ V((0, e * 1.1, 0)), c + R @ V((0, ry + .03, 0))]
            r.cordage(l + [l[0]], .02, 3)
    return {'ecg': cen(-1), 'ecd': cen(1)}


# --- version lointaine : quelques grandes faces -------------------------------------------------------------------
def coque_loin(mats_, col):
    o = P.Ouvrage('coque', 4)
    o.niv = 1
    n = Compte(o)
    # rangs de la coque calés sur les deux ceintures, qui sont ainsi dans la forme même
    nu, k1, k3 = 14, F.profil(F.CEINTURES[0][0]), F.profil(F.CEINTURES[2][0])
    rangs = [lambda s: 0, lambda s: float(k3(s)) * .5, lambda s: float(k3(s)) - .2, lambda s: float(k3(s)) + .2,
             lambda s: float(k1(s)) - .14, lambda s: float(k1(s)) + .14, ht]
    ba = ['borde', 'borde', 'ceinture', 'borde', 'ceinture', 'borde']
    g = np.zeros((nu, len(rangs), 3))
    for i, u in enumerate(np.linspace(0, 1, nu)):
        for j, r in enumerate(rangs):
            z = 2.0
            for _ in range(12):
                s = 4 + 26 * u + (float(F.s_avant(z)) - 4) * (1 - u) ** 4 + (float(F.s_arriere(z)) - 30) * u ** 5
                z = min(r(s), ht(s) - .03 * (len(rangs) - 1 - j))
            g[i, j] = (float(F.demi(s, z)) if u else .06, s, z)
    for c in (1, -1):
        for j in range(len(rangs) - 1):
            for i in range(nu - 1):
                p = [pt(c * (g[a, b, 0] + .05), g[a, b, 1], g[a, b, 2]) for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))]
                if (p[2] - p[1]).length + (p[3] - p[0]).length > .05:
                    face(o, p, c, ba[j], j if ba[j] == 'borde' else 0, i * 1.5)
    boite = lambda x, a, b, z0, z1, genre='borde', haut=True: [o.lame(f, genre, 2, 0) for f in (
        [pt(x, a, z0), pt(x, b, z0), pt(x, b, z1), pt(x, a, z1)], [pt(-x, b, z0), pt(-x, a, z0), pt(-x, a, z1), pt(-x, b, z1)],
        [pt(x, b, z0), pt(-x, b, z0), pt(-x, b, z1), pt(x, b, z1)], [pt(-x, a, z0), pt(x, a, z0), pt(x, a, z1), pt(-x, a, z1)],
        *([[pt(-x, a, z1), pt(x, a, z1), pt(x, b, z1), pt(-x, b, z1)]] if haut else []))]
    for z, a, b, l in ((F.PONT, 11.2, 23, 4.7), (F.GAILLARD, 6, 11.2, 4.2), (F.GAILLARD, 3, 6, 2.2), (F.GAILLARD, 1, 3, 1.1), (F.DUNETTE, 20.3, 28.1, 4.0)):
        o.lame([pt(-l, a, z), pt(l, a, z), pt(l, b, z), pt(-l, b, z)], 'clair', 0, 0)
    for s, z0, z1, l in ((11.2, F.PONT, F.GAILLARD, 4.7), (23, F.PONT, F.DUNETTE, 4.4)):
        o.lame([pt(-l, s, z0), pt(l, s, z0), pt(l, s, z1), pt(-l, s, z1)][::-1 if s < 12 else 1], 'ceinture', 0, 0)
    o.lame([pt(-5.2, 20.3, 6.8), pt(5.2, 20.3, 6.8), pt(5.2, 20.3, 7.1), pt(-5.2, 20.3, 7.1)], 'clair', 1, 0)
    tableau(o)
    s0, s1 = float(F.S(714)), float(F.S(800))
    zb = float(F.Z(855))
    boite(2.62, s0, s1, zb, zb + 3.0)
    o.lame([pt(-2.62, s1, zb), pt(2.62, s1, zb), pt(2.62, s0, zb), pt(-2.62, s0, zb)], 'borde', 3, 0)
    boite(2.05, float(F.S(704)), float(F.S(783)), zb + 3, float(F.Z(756)), haut=False)
    boite(1.3, float(F.S(724)), float(F.S(775)), float(F.Z(757)), float(F.Z(729)), haut=False)
    for z, h in ((zb, .2), (zb + 1.45, .14), (zb + 2.95, .22), (zb + 3.98, .13)):
        boite(2.74, s0, s1 + .12, z, z + h, 'clair', False)
    boite(2.2, float(F.S(700)), float(F.S(788)), float(F.Z(756)) - .1, float(F.Z(756)) + .1, 'clair')
    boite(1.45, float(F.S(720)), float(F.S(779)), float(F.Z(729)) - .1, float(F.Z(729)) + .1, 'clair')

    def baie(p, dx, l, h):
        dx = V(dx) * l / 2
        o.quad([p - dx - HAUT * h / 2, p + dx - HAUT * h / 2, p + dx + HAUT * h / 2, p - dx + HAUT * h / 2], 'vitre')
    for z, h in ((zb + .78, .75), (zb + 2.2, .9)):
        for x in (-1.65, 0, 1.65):
            baie(pt(x, s1 + .16, z), (-1, 0, 0), .75, h)
        for c in (1, -1):
            for p in (748.5, 778.5):
                baie(pt(c * 2.8, float(F.S(p)), z), (0, c, 0), .7, h)
    for c in (1, -1):
        for a, b, z in ((1, 3, F.GAILLARD), (3, 7, F.GAILLARD), (7, 11.2, F.GAILLARD), (11.8, 17, F.PONT), (17, 22, F.PONT), (23, 28, F.DUNETTE)):  # dedans du bordé
            p = [bord(s, w, -.1, c) for s, w in ((a, z), (b, z), (b, ht(b)), (a, ht(a)))]
            face(o, p, -c, 'borde', 1, a)
        for (s, z), l, h, q in [(p, .75, .75, 'noir') for p in SAB] + [(p, .65, .9, 'vitre') for p in FEN]:
            m = T.plan(s, z, c)
            o.quad([m @ V((x * l / 2, y * h / 2, .1)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))], q)
        ss = [.2, 3, 6, 10, 11.6, 12.6, 17, 21.3, 22.4, 23.2, 28]
        o.poutre(retourne([bord(s, ht(s) + .03, -.03, c) for s in ss], c), HAUT, .36, .2, 'clair', bande=0, dos=True)
        for a, b, z0, z1 in ((4, 10.7, 7.5, 6.95), (11.8, 21.6, 5.45, 5.5), (20.3, 23.5, 7.95, 7.98)):
            x = (lambda s: 5.2) if a > 20 else (lambda s: float(F.demi(s, ht(s))))
            p = [pt(c * x(s), s, z0 + (z1 - z0) * u) for u, s in ((0, a), (.5, (a + b) / 2), (1, b))]
            o.poutre(retourne(p, c), HAUT, .14, .12, 'clair', bande=1)
            for u in (.02, .98) if a > 20 else (.02, .5, .98):  # poteaux
                s = a + (b - a) * u
                o.cordage([pt(c * x(s), s, F.DUNETTE if a > 20 else ht(s)), pt(c * x(s), s, z0 + (z1 - z0) * u)], .06, 3)
        o.lame([pt(c * 5.2, 20.3, 7.0), pt(c * 5.2, 23.0, 7.0), pt(c * 4, 23.0, 7.0), pt(c * 4, 20.3, 7.0)], 'clair', 0, 0)
        # chant du balcon et volée d'escalier
        o.lame([pt(c * 5.2, q, w) for q, w in ((20.3, 6.8), (23.4, 6.8), (23.4, 7.1), (20.3, 7.1))][::c], 'clair', 1, 0)
        e = [pt(c * 3.15 - .57, 17.35, F.PONT), pt(c * 3.15 + .57, 17.35, F.PONT), pt(c * 3.15 + .57, 20.3, F.DUNETTE), pt(c * 3.15 - .57, 20.3, F.DUNETTE)]
        o.lame(e, 'clair', 0, 0)
    for f in (0, 1):
        e, i = (([(243, 979), (215, 925), (168, 862), (98, 799)], [(284, 979), (238, 916), (184, 836), (120, 797)]), ([(740, 979), (760, 905), (787, 862)], [(668, 979), (725, 921), (768, 872)]))[f]
        madrier(o, [px(p) for p in e], [px(p) for p in i], .22, 1, 1 if not f else -1)
    for nom, (sa, za, sb, zb_, ra, rb) in F.MATS.items():
        o.mat([axe(nom)(za), axe(nom)((za + zb_) / 2), axe(nom)(zb_)], [ra, (ra + rb) / 2, rb * .7], 5, 'clair', 1)
        s, pas, k, zp, zt = HAUBANS[nom]
        for c in (1, -1):
            for i in (0, k - 1):
                o.cordage([bord(s + i * pas, zp, .3, c), axe(nom)(zt)], .035, 3)
    for nom, z, r, h in F.HUNES:
        o.tour([(r * .4, -.35), (r, .05), (r, h * .8)], axe(nom)(z), HAUT, 5, 'clair')
    a, b = pt(0, float(F.S(205)), float(F.Z(822))), pt(0, float(F.S(24)), float(F.Z(758)))
    o.mat([a, b], [.26, .15], 5, 'clair', 1)
    for x, s, z, h in ((0, float(F.S(765)), float(F.Z(728)), 2.45), (2.6, float(F.S(794)), float(F.Z(766)), 2.15), (-2.6, float(F.S(794)), float(F.Z(766)), 2.15)):
        p = pt(x, s, z)
        o.tour([(.28, h * .28), (.42, h * .61)], p, HAUT, 5, 'lanterne', mat=1)
        o.tour([(.5, h * .61), (.12, h * .84), (.04, h)], p, HAUT, 5, 'bronze')
        o.tour([(.21, 0), (.25, h * .28)], p, HAUT, 4, 'bronze')
    n('coque lointaine')
    o.fini(mats_, col, teinte, 12)
    d = dragon(mats_, col, 2)
    n.t['dragon'] = len(d.data.polygons)
    return n.t


# --- vergues, voiles, manœuvres ------------------------------------------------------------------------------------
PORTS = {  # port des voiles : angle des vergues, emblème
    'gonflee': (14, 'lion'), 'roulee': (-9, 'lys'), 'serree': (4, 'nue'),
}


def mature(mats_, col, brasse=14, em='lion', port='gonflee', niv=0):
    o, r = P.Ouvrage('vergues', 9), P.Ouvrage('ralingues', 3)
    v = P.Ouvrage('voiles', 5)
    o.niv = r.niv = v.niv = min(niv, 1)
    n = Compte(o)
    pts = {}

    def corde(a, b, ray=.022, mou=.03, k=5, cote=4):
        if niv == 2 and ray < .03:
            return
        a, b = V(a), V(b)
        f = (b - a).length * mou
        o.cordage([a.lerp(b, u) - V((0, 0, f * 4 * u * (1 - u))) for u in np.linspace(0, 1, k + 1)], ray, cote)

    def poulie(p, d=(0, 0, 1)):
        if niv:
            return
        d = V(d).normalized() * .1
        o.mat([V(p) - d, V(p) - d * .5, V(p) + d * .5, V(p) + d], [.02, .065, .065, .02], 5, 'clair', 0)

    for nom, (z, lv, lh, lb, h, ventre, avance, ry) in F.VOILES.items():
        b = brasse * (.8 if nom == 'artimon' else 1)  # l'artimon tourne moins : ses haubans sont proches
        m = Matrix.Translation(axe(nom)(z)) @ Matrix.Rotation(math.radians(b), 4, 'Z') @ Matrix.Translation((0, -(rayon(nom, z) + ry + .04), 0))
        o.ton = .85
        o.mat([m @ V((x * lv, 0, 0)) for x in (-1.0, -.97, -.5, 0, .5, .97, 1.0)], [ry * .3, ry * .6, ry * .9, ry, ry * .9, ry * .6, ry * .3], 8, 'clair', 1)
        o.ton = 1.0
        ax = m.to_3x3() @ V((1, 0, 0))
        for x in (-.55, 0, .55):
            q = ry * (1 - .2 * abs(x))
            o.tour([(q - .01, -.12), (q + .03, -.08), (q + .03, .08), (q - .01, .12)], m @ V((x * lv, 0, 0)), ax, 8, 'corde' if x == 0 else 'fer')
        # toile
        N = (14, 8, 5)[niv]
        M = N if port == 'gonflee' or niv else 9  # rangs : la toile relevée est plus courte
        X0, Y0 = D.VOILE[em]

        def toile(a, t):
            l = lh + (lb - lh) * t ** 1.2
            y = ventre * math.sin(math.pi * t ** .85) * (1 - .28 * a * a) + avance * t ** 1.3 + .25 * (1 - a * a) * t
            y += .05 * math.sin(a * 21) * (1 - t) ** 3 - .07 * abs(math.sin(a * 4 * math.pi)) * (1 - t) ** 8
            return m @ V((a * l, -y - .03, -ry * .55 - h * t + .75 * (1 - a * a) * t ** 3 - .06 * abs(math.sin(a * 4 * math.pi)) * (1 - t) ** 10))
        tm = 1.0
        if port == 'serree':
            pts[nom] = serree(v, r, m, lh, ry, X0, Y0, niv)
            pts[nom].update(g=m @ V((-lv * .96, 0, 0)), d=m @ V((lv * .96, 0, 0)))
            t = axe(nom)(z + (1.9 if nom != 'grand' else 1.55))
            for c in 'gd':
                corde(pts[nom][c], t, .02, .012, 3)
            continue
        if port == 'roulee':
            tm = .70
            toile = roulee(m, lh, lb, h, ventre, ry)
        co = [toile(2 * i / N - 1, j / M) for j in range(M + 1) for i in range(N + 1)]
        # vu de l'avant, bâbord (x > 0) est à droite de l'image
        uv = lambda i, j: ((X0 + 3 + (D.Q - 6) * i / N) / D.N, 1 - (Y0 + 3 + (D.Q - 6) * tm * j / M) / D.N)
        w = N + 1
        fs = [(j * w + i, (j + 1) * w + i, (j + 1) * w + i + 1, j * w + i + 1) for j in range(M) for i in range(N)]
        v._faces(co, fs, [[uv(i, j), uv(i, j + 1), uv(i + 1, j + 1), uv(i + 1, j)] for j in range(M) for i in range(N)], True)
        # ralingues, rabans, points d'écoute
        if port == 'roulee':
            bourrelet(v, r, m, toile, X0, Y0, niv, ry)
        for l in ([toile(-1, t) for t in np.linspace(0, 1, 15)[::2]], [toile(1, t) for t in np.linspace(0, 1, 15)[::2]]) + (([toile(a, 1) for a in np.linspace(-1, 1, 15)[::2]],) if port == 'gonflee' else ()):
            if niv < 2:
                r.cordage(l, .032, 3)
        for x in (-1, -.75, -.5, -.25, 0, .25, .5, .75, 1) if not niv else ():
            c = m @ V((x * lh * .99, 0, -.02))
            q = ry + .035
            r.cordage([c + (m.to_3x3() @ V((0, math.cos(t), math.sin(t) * 1.15))) * q for t in np.linspace(0, 2 * math.pi, 6)], .018, 3)
        pts[nom] = {'g': m @ V((-lv * .96, 0, 0)), 'd': m @ V((lv * .96, 0, 0)), 'ecg': toile(-1, 1), 'ecd': toile(1, 1)}
        # balancines et drisse
        t = axe(nom)(z + (1.9 if nom != 'grand' else 1.55))
        for c in 'gd':
            corde(pts[nom][c], t, .02, .012, 3)
    n('vergues')
    A_ = lambda nom, z, c=0: axe(nom)(z) + V((c * rayon(nom, z), 0, 0))
    # étais, tous dans l'axe
    bp = lambda u: pt(0, float(F.S(205)), float(F.Z(822))).lerp(pt(0, float(F.S(24)), float(F.Z(758))), u) + V((0, 0, .17))
    corde(A_('misaine', 16.6), bp(.96), .032, .012, 6)
    corde(A_('misaine', 16.4), bp(.78), .026, .015, 6)
    corde(A_('grand', 19.6), A_('misaine', 17.2), .032, .02, 6)
    corde(A_('grand', 19.4), A_('artimon', 16.6), .03, .022, 6)
    if port == 'serree':  # au mouillage : le câble de l'ancre file vers l'eau
        e = bord(5.2, 5.0, .04, 1)
        corde(e, e + V((1.6, -7.5, -5.6)), .055, .035, 7)
    for c, k in ((-1, 'g'), (1, 'd')):
        # bras de vergue : vers l'arrière, avec leur poulie
        for nom, but in (('misaine', bord(12.6, ht(12.6), 0, c) + V((0, 0, .1))), ('grand', pt(c * 5.2, 22.2, 7.98)), ('artimon', pt(c * 2.72, 31.6, 9.75))):
            a = pts[nom][k]
            p = a.lerp(but, .06)
            corde(a, but, .02, .03, 6)
            poulie(p, but - a)
        # écoutes et amures
        for nom, s, x in (('misaine', 11.6, 0), ('grand', 20.0, 0), ('artimon', 27.9, 0)):
            a = pts[nom]['ec' + k]
            b_ = bord(s, ht(s) + .08, -.03, c)
            corde(a, b_, .024, .035, 5)
            poulie(a.lerp(b_, .05), b_ - a)
        for nom, s in (('misaine', 1.2), ('grand', 9.6), ('artimon', 21.4)) if port != 'serree' else ():
            b_ = bord(s, ht(s) + .08, -.03, c) if nom != 'artimon' else pt(c * 5.2, s, 7.98)
            corde(pts[nom]['ec' + k], b_, .022, .03, 5)
        # galhaubans
        corde(A_('grand', 18.9, c), bord(20.4, ht(20.4) + .1, -.02, c), .024, .01, 4)
        corde(A_('misaine', 15.6, c), bord(10.4, ht(10.4) + .1, -.02, c), .022, .01, 4)
        corde(A_('artimon', 15.9, c), pt(c * 2.72, 30.2, 9.75), .02, .012, 4)
        # martingale du beaupré
        corde(bp(.93) - V((0, 0, .3)), bord(3.4, 6.6, .06, c), .024, .05, 6)
    n('manœuvres')
    f = P.Ouvrage('flammes', 1)
    X0, Y0, LF_, HF_ = D.FLAMME
    for nom, lo, la, ph in (('grand', 7.7, 1.15, 0), ('artimon', 3.0, .75, 1.7), ('misaine', 3.9, .95, 3.1)):
        zb = F.MATS[nom][3] - .85
        g = axe(nom)(zb)
        k = (22 if nom == 'grand' else 14, 9, 5)[niv]
        d = (Matrix.Rotation(math.radians(brasse), 4, 'Z') @ V((.35, -1, 0))).normalized()
        co_ = d.cross(HAUT)
        co, fs, uv = [], [], []
        ouv = .62
        for i in range(k):
            u = i / (k - 1)
            c = g + d * (.05 + lo * u) + co_ * .5 * math.sin(u * 9 + ph) * u ** .8 + V((0, 0, -.55 * u * lo / 7.7 + .30 * math.sin(u * 8 + 1 + ph) * u ** .7 * lo / 7.7))
            fe = max(0, (u - ouv) / (1 - ouv))
            l = la * (1 - .42 * u)
            for a in (1, .5 * fe + .001, -.5 * fe - .001, -1):
                y = a * l / 2 * (1 - (.12 if abs(a) == 1 else 0) * fe) + (.22 * fe * la if a > 0 else -.22 * fe * la)
                co.append(c + V((0, 0, y - la / 2)) + co_ * (.12 * fe * math.sin(u * 14 + (2 if a > 0 else 0))))
                # la pointe se referme
            if u == 1:
                for q in (0, 2):
                    s = (co[-4 + q] + co[-3 + q]) / 2
                    co[-4 + q], co[-3 + q] = s + V((0, 0, .01)), s - V((0, 0, .01))
        for i in range(k - 1):
            for q in ((0, 1, 2) if (i + 1) / (k - 1) <= ouv + .001 else (0, 2)):
                fs.append((4 * i + q, 4 * i + q + 1, 4 * i + 5 + q, 4 * i + 4 + q))
                w_ = lambda i, q: ((X0 + min(.995, i / (k - 1) * lo / la / D.FLAMME_M) * LF_) / D.N, 1 - (Y0 + 3 + (HF_ - 6) * (0, .48, .52, 1)[q]) / D.N)
                uv.append([w_(i, q), w_(i, q + 1), w_(i + 1, q + 1), w_(i + 1, q)])
        f._faces(co, fs, uv, True)
    out = {}
    out['vergues et cordes'] = n.n
    for q, ma, ray in ((o, mats_, 8), (r, mats_, 0), (v, [mats_[2]], 0), (f, [mats_[3]], 0)):
        q.fini(ma, col, None, ray)
        if q is not o:
            out[q.nom] = sum(len(x) - 2 for x in q.fa)
    return out
