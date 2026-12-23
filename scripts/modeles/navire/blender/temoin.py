"""Étape 2 : pièce témoin finie, deux mètres de coque (sabords, fenêtre, ceintures, lisse) et une lanterne.
    blender --background --python temoin.py -- <travaux> [vue...]   → e2-<vue>.png
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import forme as F  # noqa: E402
import pieces as P  # noqa: E402

V = Vector
S0, S1 = 24.25, 26.25
Q = 1  # bâbord
SAB = [(25.25, float(F.Z(902)) - .02), (25.25, float(F.Z(873)) + .02)]
FEN = (25.25, float(F.Z(827)) + .06)
PAS = 1.0  # m entre deux coupes le long de la coque
LS, HS = .74, .74  # jour du sabord
LF, HF = .62, .92  # jour de la fenêtre


def bord(s, z, sort=0.0, c=1):
    n = F.normale(s, z)
    return V((c * (float(F.demi(s, z)) + n[0] * sort), s + n[1] * sort - F.MILIEU, z + n[2] * sort))


def nor(s, z, c=1):
    n = F.normale(s, z)
    return V((c * n[0], n[1], n[2]))


def section(s, n=240):
    """abscisse le long de la section -> z"""
    z = np.linspace(.2, float(F.haut(s)), n)
    x = F.demi(np.full(n, s), z)
    a = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(z)))]
    return a, z


def lignes(ss):
    """bords de planches : tableau [ligne][s] de hauteurs, régulières entre les ceintures ; et rang des ceintures"""
    prof = [F.profil(c[0]) for c in F.CEINTURES]
    ordre = [4, 2, 1, 0, 3]  # de bas en haut
    sm = (S0 + S1) / 2
    r = np.random.default_rng(3)
    cles = [lambda s: .2] + [prof[i] for i in ordre] + [F.haut]
    a, z = section(sm)
    A = [float(np.interp(c(sm), z, a)) for c in cles]
    parts = []
    for i in range(len(cles) - 1):
        k = max(1, round((A[i + 1] - A[i]) / .285))
        w = r.uniform(.82, 1.18, k)
        parts.append(np.r_[0, np.cumsum(w) / w.sum()])
    L, ceint = [], []
    for i, p in enumerate(parts):
        for j, f in enumerate(p[:-1] if i < len(parts) - 1 else p):
            if j == 0 and i > 0:
                ceint.append(len(L))
            l = []
            for s in ss:
                a, z = section(s)
                a0, a1 = np.interp(float(cles[i](s)), z, a), np.interp(float(cles[i + 1](s)), z, a)
                l.append(float(np.interp(a0 + (a1 - a0) * f, a, z)))
            L.append(l)
    return np.array(L)


def construit(o):
    r = np.random.default_rng(11)
    ss = np.linspace(S0, S1, 9)
    L = lignes(ss)
    jours = [(s - LS / 2 - .04, s + LS / 2 + .04, z - HS / 2 - .04, z + HS / 2 + .04) for s, z in SAB] + [(FEN[0] - LF / 2 - .03, FEN[0] + LF / 2 + .03, FEN[1] - HF / 2 - .03, FEN[1] + HF / 2 + .03)]

    def morceau(s0, s1, za, zb, v, ba, ep, bouts):
        q = np.linspace(s0, s1, max(2, int(round((s1 - s0) / PAS)) + 1))
        o.planche([bord(s, za(s)) for s in q], [bord(s, zb(s)) for s in q], [nor(s, (za(s) + zb(s)) / 2) for s in q], 'borde', ba, ep, u0=u0 + s0 - S0, v=v, bouts=bouts)

    for i in range(len(L) - 1):
        a, b = (lambda s, i=i: float(np.interp(s, ss, L[i]))), (lambda s, i=i: float(np.interp(s, ss, L[i + 1])))
        # joints d'about décalés d'un rang à l'autre
        coupe = [S0] + ([S0 + [.45, 1.5, .95][i % 3] + r.uniform(-.12, .12)] if i % 3 != 1 or i % 2 else []) + [S1]
        for c0, c1 in zip(coupe, coupe[1:]):
            u0, ba, ep = .75 * r.integers(0, 3) + (r.uniform(.12, .7) if c0 == S0 else 0), int(r.integers(0, 10)), .05 + r.uniform(-.007, .009)
            t = [(c0, c1, 0.0, 1.0)]
            for js0, js1, jz0, jz1 in jours:
                sm = (js0 + js1) / 2
                za, zb = a(sm), b(sm)
                if zb <= jz0 or za >= jz1:
                    continue
                n = []
                for x0, x1, f0, f1 in t:
                    if x1 <= js0 or x0 >= js1:
                        n.append((x0, x1, f0, f1))
                        continue
                    if x0 < js0 - .02:
                        n.append((x0, js0, f0, f1))
                    if x1 > js1 + .02:
                        n.append((js1, x1, f0, f1))
                    m0, m1 = max(x0, js0), min(x1, js1)
                    g0, g1 = (jz0 - za) / (zb - za), (jz1 - za) / (zb - za)
                    if g0 - f0 > .12:
                        n.append((m0, m1, f0, g0))
                    if f1 - g1 > .12:
                        n.append((m0, m1, g1, f1))
                t = n
            for x0, x1, f0, f1 in t:
                if x1 - x0 < .03:
                    continue
                morceau(x0, x1, lambda s, f=f0: a(s) + (b(s) - a(s)) * f, lambda s, f=f1: a(s) + (b(s) - a(s)) * f, (f0, f1), ba, ep, (x0 > S0, x1 < S1))
    # fond d'étoupe derrière les joints, percé aux jours
    zs = np.array(sorted({*np.linspace(.2, float(F.haut(S1)) + .05, 14).round(3), *[round(j[2] - .05, 3) for j in jours], *[round(j[3] + .05, 3) for j in jours[:2]], round(FEN[1] + HF / 2 - .13, 3)}))
    qs = sorted({S0, S1, *[x for j in jours for x in j[:2]]})
    for s0, s1 in zip(qs, qs[1:]):
        for z0, z1 in zip(zs, zs[1:]):
            m = ((s0 + s1) / 2, (z0 + z1) / 2)
            if m[1] > FEN[1] + HF / 2 - .13:  # coins du cintre : fermés derrière le bois
                pass
            elif any(j[0] <= m[0] <= j[1] and j[2] - .05 <= m[1] <= j[3] + .05 for j in jours):
                continue
            h0, h1 = float(F.haut(s0)) + .02, float(F.haut(s1)) + .02  # jamais plus haut que la lisse
            if z0 >= max(h0, h1) - .001:
                continue
            c = [(s0, min(z0, h0)), (s1, min(z0, h1)), (s1, min(z1, h1)), (s0, min(z1, h0))]
            c = [q for i, q in enumerate(c) if q not in c[:i]]
            if len(c) > 2:
                o.quad([bord(s, z, -.004) for s, z in c], 'etoupe')
    # membrures : ce qu'on voit sur la tranche
    for s in (S0 + .1, (S0 + S1) / 2 - .62, (S0 + S1) / 2 + .62, S1 - .1):
        z = np.linspace(.3, float(F.haut(s)) - .05, 16)
        m0 = len(o.fa)
        o.poutre([bord(s, q, -.11) for q in z], [nor(s, q) for q in z], .17, .18, 'ceinture')
        o.tranche = getattr(o, 'tranche', 0) + sum(len(f) - 2 for f in o.fa[m0:])

    # ceintures, coupées par les sabords, boulonnées
    for prof, h, e in F.CEINTURES:
        f = F.profil(prof)
        t = [(S0, S1)]
        for js0, js1, jz0, jz1 in jours[:2]:
            if jz0 - .12 - h / 2 < f((js0 + js1) / 2) < jz1 + .12 + h / 2:
                t = [x for a, b in t for x in ((a, min(b, js0 - .1)), (max(a, js1 + .1), b)) if x[1] - x[0] > .05]
        for a, b in t:
            q = np.linspace(a, b, max(2, int((b - a) / PAS) + 1))
            o.poutre([bord(s, float(f(s)), .03 + e / 2) for s in q], [nor(s, float(f(s))) for s in q], h, e + .06, 'ceinture', chanfrein=.028)
            for s in np.arange(S0 + .22, S1, .52):
                if a + .06 < s < b - .06:
                    for d in ((-h * .22, h * .22) if h > .3 else (0,)):
                        o.rivet(bord(s, float(f(s)) + d, e + .06), nor(s, float(f(s))), .03)

    # lisse de plat-bord : deux moulures
    q = np.linspace(S0, S1, 3)
    o.poutre([bord(s, float(F.haut(s)) + .05, -.05) for s in q], [V((0, 0, 1))] * 3, .36, .11, 'clair', chanfrein=.03)
    o.poutre([bord(s, float(F.haut(s)) - .06, .085) for s in q], [nor(s, 7.5)] * 3, .11, .09, 'clair', chanfrein=.025)
    for (s, z), k in zip(SAB, (.2, .55)):
        sabord(o, s, z, k)
    fenetre(o, *FEN)


def plan(s, z, c=1):
    """repère d'une ouverture : origine sur la coque, x vers l'arrière, y vers le haut, z dehors"""
    n = nor(s, z, c)
    x = V((0, c, 0))
    x = (x - n * x.dot(n)).normalized()
    m = Matrix((x, n.cross(x), n)).transposed().to_4x4()
    m.translation = bord(s, z, 0, c)
    return m


def cadre(o, m, l, h, prof, bois, dehors=.09):
    """caisson sombre derrière le jour"""
    c = [(-l / 2, -h / 2), (l / 2, -h / 2), (l / 2, h / 2), (-l / 2, h / 2)]
    for (xa, ya), (xb, yb) in zip(c, c[1:] + c[:1]):
        o.quad([m @ V((xa, ya, .03)), m @ V((xb, yb, .03)), m @ V((xb, yb, -prof)), m @ V((xa, ya, -prof))], bois)
    o.quad([m @ V((x, y, -prof)) for x, y in c], 'noir')


def sabord(o, s, z, hampe=.55, cote=1):
    m = plan(s, z, cote)
    ax = [m.to_3x3() @ V(e) for e in ((1, 0, 0), (0, 1, 0), (0, 0, 1))]
    l, h, b, e = LS, HS, .15, .17
    cadre(o, m, l, h, .6, 'etoupe')
    p = lambda x, y, q: m @ V((x, y, q))
    for c in (-1, 1):
        o.poutre([p(c * (l + b) / 2, -h / 2 - .01, .06), p(c * (l + b) / 2, h / 2 + .01, .06)], ax[2], b, e, 'clair', chanfrein=.024, bouts=False)
    o.poutre([p(-l / 2 - b - .05, -h / 2 - b / 2, .075), p(l / 2 + b + .05, -h / 2 - b / 2, .075)], ax[2], b, e + .05, 'clair', chanfrein=.026)
    o.poutre([p(-l / 2 - b - .02, h / 2 + b / 2, .065), p(l / 2 + b + .02, h / 2 + b / 2, .065)], ax[2], b, e + .02, 'clair', chanfrein=.026)
    for c in (-1, 1):
        for y in (-h / 2 - b / 2, h / 2 + b / 2):
            o.rivet(p(c * (l / 2 + b / 2), y, .075 + (e + .05) / 2 - (.012 if y > 0 else 0)), ax[2], .026, 4)
    # bouche du canon, en retrait dans l'ombre
    d = (ax[2] + V((0, 0, -.12))).normalized()
    o.tour([(.15, -.3), (.2, -.08), (.2, -.03), (.165, 0), (.1, .002), (.085, -.3)], p(0, -.05, -.05), d, 8, 'fer', True)
    # volet relevé : trois planches, deux pentures, un anneau et sa corde
    ang = math.radians(20)
    v = (ax[2] * math.cos(ang) - ax[1] * math.sin(ang)).normalized()  # du gond vers le bord libre
    nh = ax[0].cross(v) * -1
    if nh.dot(ax[1]) < 0:
        nh = -nh
    g = p(0, h / 2 + b + .035, .12)
    lv, hv, ep = l + .2, h * .74, .055
    k = 3
    for i in range(k):
        a, c = i / k * hv, (i + 1) / k * hv
        o.poutre([g + v * ((a + c) / 2) + ax[0] * (x * lv / 2) for x in (-1, 1)], nh, (c - a) - .008, ep, 'clair', bande=[0, 2, 1][i], chanfrein=.012, dos=True)
    for x in (-.27, .27):
        q = g + ax[0] * x
        o.poutre([q - v * .03 + nh * (ep / 2 + .008), q + v * hv * .86 + nh * (ep / 2 + .008)], nh, .065, .018, 'fer', chanfrein=.005)
        o.tour([(.034, -.055), (.034, .055)], q - v * .035 + nh * .02, ax[0], 6, 'fer', True, bouts=True)
        for f in (.14, .45, .76):
            o.rivet(q + v * hv * f + nh * (ep / 2 + .018), nh, .019, 4)
    bo = g + v * (hv - .09) + nh * (ep / 2)
    an = [bo + nh * (.045 + .045 * math.cos(t)) + ax[0] * .045 * math.sin(t) for t in np.linspace(0, 2 * math.pi, 10)]
    o.cordage(an, .009, 4)
    hau = p(0, h / 2 + b + hampe, .06)
    pts = [bo.lerp(hau, t) + nh * .08 * (1 - t) - V((0, 0, .07 * math.sin(math.pi * t))) for t in np.linspace(0, 1, 6)]
    o.cordage(pts, .014, 5)
    o.tour([(.045, -.01), (.042, .02), (.018, .035), (.03, .07), (.001, .085)], hau - ax[2] * .02, ax[2], 6, 'fer', True)


def fenetre(o, s, z):
    m = plan(s, z)
    ax = [m.to_3x3() @ V(e) for e in ((1, 0, 0), (0, 1, 0), (0, 0, 1))]
    p = lambda x, y, q: m @ V((x, y, q))
    l, h = LF, HF
    fl = l * .34  # flèche du cintre
    yb, yn = -h / 2, h / 2 - fl
    arc = lambda e, q, n=13: [p((l / 2 + e) * math.cos(t), yn + (fl + e) * math.sin(t), q) for t in np.linspace(0, math.pi, n)]
    b = .13
    # joues et cintre d'une pièce, puis appui et larmier
    pts = [p(l / 2 + b / 2, yb, .07)] + [p(l / 2 + b / 2, yn - .02, .07)] + arc(b / 2, .07, 13)[1:-1] + [p(-l / 2 - b / 2, yn - .02, .07), p(-l / 2 - b / 2, yb, .07)]
    o.poutre(pts, ax[2], b, .15, 'clair', bande=1, chanfrein=.026, u0=.4)
    pts = [p(l / 2 + b + .03, yn - .12, .1)] + arc(b + .035, .1, 13)[1:-1] + [p(-l / 2 - b - .03, yn - .12, .1)]
    o.poutre(pts, ax[2], .055, .15, 'clair', bande=2, chanfrein=.018, u0=1.2)
    for c in (-1, 1):
        o.poutre([p(c * (l / 2 + b + .03), yn - .2, .1), p(c * (l / 2 + b + .03), yn - .1, .1)], ax[2], .09, .19, 'clair', chanfrein=.02)
    o.poutre([p(-l / 2 - b - .07, yb - .05, .1), p(l / 2 + b + .07, yb - .05, .1)], ax[2], .11, .23, 'clair', bande=0, chanfrein=.03)
    o.poutre([p(-l / 2 - b, yb - .135, .075), p(l / 2 + b, yb - .135, .075)], ax[2], .07, .13, 'clair', bande=2, chanfrein=.02)
    # tableau (joues intérieures) puis vitre
    con = [p(l / 2, yb, .1)] + arc(0, .1, 13) + [p(-l / 2, yb, .1)]
    fon = [c - ax[2] * .2 for c in con]
    for a, c, d, e in zip(con, con[1:], fon[1:], fon):
        o.quad([c, a, e, d], 'etoupe')
    # carreaux : deux de large, chacun à peine incliné, comme du verre posé à la main
    r = np.random.default_rng(8)
    ys = [yb, yb + .235, yb + .47, h / 2 + .01]
    for i in range(2):
        for j in range(3):
            x0, x1, y0, y1 = -l / 2 + i * l / 2, -l / 2 + (i + 1) * l / 2, ys[j], ys[j + 1]
            t = r.normal(0, .006, 4)
            if j < 2:
                o.quad([p(x0, y0, -.045 + t[0]), p(x1, y0, -.045 + t[1]), p(x1, y1, -.045 + t[2]), p(x0, y1, -.045 + t[3])], 'vitre')
            else:
                an = np.linspace(0, math.pi / 2, 6) if i else np.linspace(math.pi / 2, math.pi, 6)
                o.quad([p(x0, y0, -.045), p(x1, y0, -.045)] + [p(l / 2 * math.cos(a), yn + fl * math.sin(a), -.045 + t[0]) for a in an], 'vitre')
    o.poutre([p(0, yb, -.02), p(0, h / 2, -.02)], ax[2], .036, .05, 'clair', chanfrein=.009)
    for y in ys[1:3]:
        o.poutre([p(-l / 2, y, -.018), p(l / 2, y, -.018)], ax[2], .03, .045, 'clair', chanfrein=.008)
    for c in (-1, 1):
        o.poutre([p(c * (l / 2 - .015), yb, -.02), p(c * (l / 2 - .015), yn + .05, -.02)], ax[2], .035, .05, 'clair', chanfrein=.008)
    o.poutre([p(-l / 2, yb + .015, -.02), p(l / 2, yb + .015, -.02)], ax[2], .035, .055, 'clair', chanfrein=.008)


def lanterne(o, pied, h=1.95, k=1.0):
    """lanterne à six pans, bronze et verre ; pied : point d'attache, h : hauteur totale"""
    f = V(pied)
    T = lambda pr, **q: o.tour([(r * k, y * h) for r, y in pr], f, **q)
    if o.niv:  # moyen : pied, verre, toit et épi
        o.tour([(.13 * k, 0), (.08 * k, .08 * h), (.31 * k, .25 * h), (.27 * k, .29 * h)], f, n=6)
        o.tour([(.25 * k, .29 * h), (.385 * k, .60 * h)], f, n=6, case='lanterne', mat=1)
        o.tour([(.49 * k, .60 * h), (.49 * k, .632 * h), (.215 * k, .755 * h), (.12 * k, .83 * h), (.10 * k, .92 * h), (.01, h)], f, n=6)
        return
    T([(.12, -.06), (.12, .0), (.085, .015), (.06, .04), (.055, .10), (.085, .115), (.085, .13), (.055, .145), (.06, .19), (.12, .215)], n=6, lisse=True)
    T([(.12, .21), (.24, .235), (.31, .25), (.31, .268), (.27, .275), (.27, .29), (.05, .292)], n=6)
    R0, R1, y0, y1 = .25, .385, .29, .60
    for i in range(6):
        a, b = math.pi / 3 * i, math.pi / 3 * (i + 1)
        P0 = lambda a, r, y: f + V((math.cos(a) * r * k, math.sin(a) * r * k, y * h))
        o.quad([P0(a, R0 - .02, y0), P0(b, R0 - .02, y0), P0(b, R1 - .02, y1), P0(a, R1 - .02, y1)], 'lanterne', 1)
        d = V((math.cos(a), math.sin(a), 0))
        tour_barre(o, [P0(a, R0, y0 - .004), P0(a, R1, y1 + .004)], d, .042 * k, .042 * k)
        # petit bois au milieu de chaque pan, et traverse
        m = (a + b) / 2
        co = math.cos(math.pi / 6)
        tour_barre(o, [P0(m, (R0 - .012) * co, y0), P0(m, (R1 - .012) * co, y1)], V((math.cos(m), math.sin(m), 0)), .018 * k, .02 * k)
        t = .55
        r = R0 + (R1 - R0) * t - .01
        tour_barre(o, [P0(a, r, y0 + (y1 - y0) * t), P0(b, r, y0 + (y1 - y0) * t)], V((math.cos(m), math.sin(m), 0)), .018 * k, .02 * k)
    T([(.36, .592), (.47, .60), (.495, .612), (.495, .628), (.45, .64), (.40, .665), (.31, .705), (.215, .755), (.15, .80), (.125, .822)], n=6)
    for i in range(6):  # arêtiers
        a = math.pi / 3 * i
        q = [f + V((math.cos(a) * r * k, math.sin(a) * r * k, y * h)) for r, y in [(.49, .632), (.31, .71), (.145, .81)]]
        tour_barre(o, q, V((math.cos(a), math.sin(a), 1)), .034 * k, .03 * k)
    T([(.11, .815), (.15, .826), (.15, .84), (.09, .85), (.075, .865), (.11, .885), (.125, .905), (.105, .93), (.05, .95), (.028, .965), (.034, .975), (.001, 1.0)], n=6, lisse=True)


def tour_barre(o, pts, dehors, l, e):
    """barre de bronze à section carrée"""
    import atlas as A
    P_ = [V(p) for p in pts]
    D = V(dehors).normalized()
    an, us, s = [], [], 0
    u0, v0, u1, v1 = A.case('bronze')
    for i, p in enumerate(P_):
        t = (P_[min(i + 1, len(P_) - 1)] - P_[max(i - 1, 0)]).normalized()
        d = (D - t * D.dot(t)).normalized()
        h = d.cross(t)
        fin = ((-1, -1), (-.8, 1), (.8, 1), (1, -1)) if l < .03 else ((-1, .5), (-.6, 1), (.6, 1), (1, .5), (1, -1), (-1, -1))
        an.append([p + h * a * l / 2 + d * b * e / 2 for a, b in fin])
        s += (p - P_[i - 1]).length if i else 0
        us.append(u0 + (u1 - u0) * min(.99, s / (A.CH / A.PX)))
    o._anneaux(an, [(v0 + (v1 - v0) * (.1 + .12 * k), v0 + (v1 - v0) * (.2 + .12 * k)) for k in range(len(an[0]))], us, True)


def mouille(q, n):
    """bas de coque humide et verdi, coulures au-dessus de l'eau"""
    r = np.sin(q.y * 9.1) * .10 + np.sin(q.y * 23 + 1) * .05 + np.sin(q.y * 4.1 + 2) * .10
    w = float(np.clip((F.LIGNE_EAU + .42 + r - q.z) / .55, 0, 1))
    v = float(np.clip((F.LIGNE_EAU + .9 + r * 2 - q.z) / 1.1, 0, 1)) * (1 - .35 * w)
    c = np.array([1, 1, 1]) * (1 - v * .8) + np.array([.60, .88, .40]) * v * .8
    return tuple(c * (1 - .42 * w))


def scene(trav, vues):
    sc = bpy.context.scene
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    col = bpy.data.collections.new('temoin')
    sc.collection.children.link(col)
    mats = P.matieres(trav, .06)
    o = P.Ouvrage('coque', 4)
    construit(o)
    n0 = sum(len(f) - 2 for f in o.fa)
    lanterne(o, bord(S1 - .42, float(F.haut(S1 - .42)) + .11, -.05))
    ob = o.fini(mats, col, mouille)
    tri = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    seul = {}
    for nom, f in (('sabord', lambda q: sabord(q, *SAB[0])), ('fenêtre', lambda q: fenetre(q, *FEN))):
        q = P.Ouvrage('essai')
        f(q)
        seul[nom] = sum(len(x) - 2 for x in q.fa)
    print('ETAPE2 triangles', tri, 'dont lanterne', tri - n0, seul, 'membrures', o.tranche, 'bordé et ceintures', n0 - o.tranche - 2 * seul['sabord'] - seul['fenêtre'])
    # sol, enfant de 1,3 m
    gris = bpy.data.materials.new('sol')
    gris.use_nodes = True
    gris.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.32, .33, .34, 1)
    gris.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .9
    me = bpy.data.meshes.new('sol')
    me.from_pydata([(-200, -200, 0), (200, -200, 0), (200, 200, 0), (-200, 200, 0)], [], [(0, 1, 2, 3)])
    e = P.Ouvrage('enfant')
    e.tour([(.001, 0), (.13, .01), (.15, .3), (.17, .62), (.16, .85), (.09, .93), (.15, .98), (.19, 1.12), (.14, 1.26), (.001, 1.3)], (5.6, S0 - F.MILIEU - .75, 0), n=20, lisse=True)
    me2 = bpy.data.meshes.new('enfant')
    me2.from_pydata(e.co, [], e.fa)
    for q in me2.polygons:
        q.use_smooth = True
    for m_ in (me, me2):
        m_.materials.append(gris)
        col.objects.link(bpy.data.objects.new(m_.name, m_))
    # lumière de fin de matinée, ciel clair
    so = bpy.data.objects.new('soleil', bpy.data.lights.new('soleil', 'SUN'))
    so.data.energy, so.data.angle, so.data.color = 4.2, .02, (1, .93, .82)
    so.rotation_euler = V((-.62, .55, -.62)).to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(so)
    w = sc.world = bpy.data.worlds.new('ciel')
    w.use_nodes = True
    nt = w.node_tree
    g, ra, te = nt.nodes.new('ShaderNodeSeparateXYZ'), nt.nodes.new('ShaderNodeValToRGB'), nt.nodes.new('ShaderNodeTexCoord')
    nt.links.new(te.outputs['Generated'], g.inputs[0])
    nt.links.new(g.outputs[2], ra.inputs[0])
    ra.color_ramp.elements[0].color, ra.color_ramp.elements[1].color = (.62, .70, .78, 1), (.16, .32, .62, 1)
    nt.links.new(ra.outputs[0], nt.nodes['Background'].inputs['Color'])
    nt.nodes['Background'].inputs['Strength'].default_value = 1.0
    sc.render.engine = 'CYCLES'
    sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.max_bounces = int(os.environ.get('RAYONS', 40)), True, 4
    try:
        p = bpy.context.preferences.addons['cycles'].preferences
        p.compute_device_type = 'METAL'
        p.get_devices()
        for q in p.devices:
            q.use = True
        sc.cycles.device = 'GPU'
    except Exception:
        sc.cycles.device = 'CPU'
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.render.film_transparent = False
    ys = 25.25 - F.MILIEU
    VUES = {  # caméra, visée, champ (degrés, vertical), largeur, hauteur
        'pres': ((8.6, ys + 1.5, 6.6), (4.6, ys + .05, 6.05), 46, 900, 900),
        'pres-sabord': ((8.1, ys - 1.7, 4.3), (4.7, ys, 4.05), 46, 900, 900),
        'pres-lanterne': ((6.9, ys + 2.6, 9.2), (3.95, ys + .62, 8.9), 40, 600, 900),
        'moyen': ((15.5, ys + 5.5, 3.2), (4.0, ys + .1, 4.9), 46, 900, 900),
        'loin': ((40, ys + 18, 5.0), (4, ys, 5.0), 46, 900, 900),
    }
    for v in vues or VUES:
        c, t, fov, W, H = VUES[v]
        cd = bpy.data.cameras.new(v)
        cd.sensor_fit, cd.angle = 'VERTICAL', math.radians(fov)
        cam = bpy.data.objects.new(v, cd)
        cam.location = c
        cam.rotation_euler = (V(t) - V(c)).to_track_quat('-Z', 'Y').to_euler()
        sc.collection.objects.link(cam)
        sc.camera = cam
        sc.render.resolution_x, sc.render.resolution_y = W, H
        sc.render.filepath = f'{trav}/e2-{v}.png'
        bpy.ops.render.render(write_still=True)
        print('ETAPE2 vue', v)


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]
    scene(a[0], a[1:])
