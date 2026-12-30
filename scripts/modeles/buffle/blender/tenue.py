"""Tenue du buffle : écharpe, drapés d'épaule, mante de cuir, épaulière, cape, ceinture, boucle, corde, jupe, tablier brodé, collier."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from arme import lignes  # noqa: E402
from champ import *  # noqa: E402, F403
from champ import F, V  # noqa: E402
from corps import corps_tissu, epaules, jupe_r, pousse, torse  # noqa: E402
from cotes import *  # noqa: E402, F403


def dents(s, nb, amp, graine, creux=.5):
    """Bord déchiré : ligne brisée irrégulière, de 0 (intact) à amp."""
    r = np.random.default_rng(graine)
    x = np.sort(np.r_[s.min(), s.max(), r.uniform(s.min(), s.max(), nb * 2)])
    y = np.where(np.arange(len(x)) % 2, r.uniform(.45, 1, len(x)), r.uniform(0, creux, len(x))) * amp
    return np.interp(s, x, y)


def rayon(C, D, champ, e, r0=.95):
    """Point le plus loin du corps le long de chaque direction D depuis C, à la distance e."""
    r = np.full(len(D), r0)
    for _ in range(45):
        r = r - (champ((C + D * r[:, None]).astype(F)) - e) * .85
    return r


def etoffe(nom, S, ep, coul, graine, trous=None, os="tronc", mat="tissu", rug=.9, tours=6, touche=(0, .2, 1), clair=.32, ou=None, tache=.2, arete=None, fac=0.):
    """Nappe S (nu×nv×3) → pièce épaisse et peinte ; trous : masque booléen des sommets retirés."""
    garde = None
    if trous is not None:
        t = trous
        garde = ~(t[:-1, :-1] | t[1:, :-1] | t[:-1, 1:] | t[1:, 1:])
    v, f, ids = nappe(S, garde=garde)
    v = lisse_bord(v, f, tours)
    c = coul.reshape(-1, 3)[ids] if np.ndim(coul) > 1 else np.asarray(coul)
    if fac:
        v = facettes(v, f, fac, .9, graine, .07)
    v2, f2, o = epaissit(v, f, ep)
    c = c[o] if np.ndim(c) > 1 else c
    p = piece(nom, v2, f2, peint(v2, f2, c, clair, .55, tache, graine, 7, touche, 5, arete), rug, 0, os, mat)
    p["ids"] = ids[o]
    return p


def sur_epaule(s, phi, th0, th1, e, nu, nv, pli, C=None, tombe=78):
    """Nappe posée sur l'épaule : phi 0 devant, 90 dehors, 180 derrière ; th depuis la verticale ; au-delà de `tombe`, elle pend."""
    C = V(.29, .03, 1.84) if C is None else C
    ph, t = np.meshgrid(np.radians(np.linspace(phi[0], phi[1], nu)), np.linspace(0, 1, nv), indexing="ij")
    h0, h1 = np.broadcast_to(th0, nu)[:, None], np.broadcast_to(th1, nu)[:, None]
    th = h0 + (h1 - h0) * t
    a = np.radians(np.minimum(th, tombe))
    D = np.stack([np.sin(a) * np.sin(ph), -np.sin(a) * np.cos(ph), np.cos(a)], -1).reshape(-1, 3)
    r = rayon(C, D, lambda P: epaules(P * np.array([s, 1, 1], F)), e).reshape(nu, nv)
    r = moyenne_grille(r, 3)
    S = C + D.reshape(nu, nv, 3) * (r + pli(ph, th))[..., None]
    S[..., 2] -= np.radians(np.maximum(th - tombe, 0)) * .36
    S[..., 0] *= s
    return S, ph, th, t


def moyenne_grille(a, n):
    for _ in range(n):
        for k in (0, 1):
            b = np.moveaxis(a, k, 0).copy()
            c = b.copy()
            c[1:-1] = .25 * b[:-2] + .5 * b[1:-1] + .25 * b[2:]
            a = np.moveaxis(c, 0, k)
    return a


def crete(x):
    """Onde aux crêtes marquées, de -1 à 1, période 1."""
    return 1 - 2 * np.abs(np.sin(np.pi * x)) ** .75


# --- écharpe et drapés ------------------------------------------------------------------------------------------------
def pieces_etoffes():
    r = []
    # rouleaux autour du cou, hauts dans la nuque
    def rouleau(nom, pts, graine, coul):
        d = [p for p in pts] + [(-x, y, z, q) for x, y, z, q in pts[::-1][1:-1]]
        k = courbe(d + d[:1], 121)
        c, ra = k[:, :3], k[:, 3]
        t = unit(np.gradient(c, axis=0)).astype(F)

        def champ(P):
            f, u = fil(P, c, ra)
            ci = np.stack([np.interp(u, np.linspace(0, 1, 121), c[:, i]) for i in range(3)], 1)
            q = P - ci
            deh = unit(ci * V(1, 1, 0))
            a = np.arctan2(q[:, 2], (q * deh).sum(1)).astype(F)
            w = a + 1.1 * np.sin(u * 2 * np.pi * 2 + graine) + .35 * bruit(P, 7, graine)
            return f - F(.010) * (.7 * np.sin(6 * w) + .3 * np.sin(6 * w + .9 * np.sin(6 * w)))

        v, f = maille(champ, c.min(0) - .13, c.max(0) + .13, .0058, .035)
        v = moyenne(v, aretes(f), 3)
        v = facettes(v, f, .09, .6, graine, .05)
        r.append(piece(nom, v, f, peint(v, f, coul, .30, .62, .20, graine, 8, (1, .2, 0)), .92, 0, "tronc", "tissu"))

    rouleau("echarpe_haut", [(0, -.375, 1.885, .044), (.20, -.340, 1.975, .054), (.350, -.15, 2.105, .074), (.365, .10, 2.205, .086), (.230, .33, 2.300, .084), (0, .405, 2.325, .084)], 11, ROUGE)
    rouleau("echarpe_bas", [(0, -.385, 1.815, .040), (.24, -.355, 1.915, .054), (.400, -.16, 2.060, .078), (.415, .12, 2.145, .090), (.270, .37, 2.200, .088), (0, .440, 2.215, .088)], 12, ROUGE * .86)

    # pointe de devant : triangle drapé, déchiré
    nu, nv = 260, 170
    x, t = np.meshgrid(np.linspace(-.41, .43, nu), np.linspace(0, 1, nv), indexing="ij")
    xx = x[:, 0]
    haut = 1.850 + 1.25 * np.abs(xx) ** 1.9
    bas = 1.500 + .66 * np.abs(xx - .10) ** 1.12 + dents(xx, 9, .075, 5, .4)
    z = haut[:, None] + (np.minimum(bas, haut - .03) - haut)[:, None] * t
    P = np.stack([x, 0 * x, z], -1).reshape(-1, 3)
    y = np.full(len(P), -.75)
    lar = lambda Q: smin(torse(Q), ell(Q, (0, -.20, 1.80), (.27, .15, .22)), .10)
    for _ in range(45):
        P[:, 1] = y
        y = y + (lar(P.astype(F)) - .040) * .8
    y = np.minimum(y, .06).reshape(nu, nv)
    y = moyenne_grille(y, 14)
    w = z - 1.05 * (x - .05) ** 2 * (1 + .5 * t) + .012 * np.sin(x * 9)
    y -= (.026 * crete(w * 4.0 + .25 * np.sin(x * 6)) + .004 * crete(w * 11.5 + x * 3)) * lisse(0, .12, t) * (1 - .45 * t)
    y -= .035 * lisse(.55, 1, t)  # le bas s'écarte du ventre
    S = np.stack([x, y, z], -1)
    r.append(etoffe("pointe", S, .013, ROUGE, 21))

    # épaule droite : drap rouge, puis mante de cuir brun par-dessus
    n = 300
    s_ = np.linspace(0, 1, n)
    pli = lambda ph, th: .013 * crete(ph * 2.3 + th * .012) * lisse(20, 60, th) + .006 * crete(ph * 5.1 - th * .02)
    S, *_ = sur_epaule(-1, (-14, 205), 14, 84 + 40 * lisse(.05, .36, s_) - dents(s_, 9, 15, 31) + 8 * np.sin(s_ * np.pi), .046, n, 130, pli)
    r.append(etoffe("drap_D", S, .013, ROUGE * .92, 22, os="epaule_D"))
    pli = lambda ph, th: .020 * crete(ph * 1.15 + .15 + th * .006) * lisse(35, 75, th) + .009 * crete(ph * 2.9 - th * .012) * lisse(45, 80, th) + .045 * lisse(50, 95, th)
    S, ph, th, t = sur_epaule(-1, (-8, 160), 33 + dents(s_, 5, 8, 37), 88 + 12 * lisse(0, .4, s_) - dents(s_, 7, 14, 32) + 6 * np.sin(s_ * 9), .098, n, 120, pli)
    v = S.reshape(-1, 3)
    b = CUIR * (1 + .25 * fbm(v, 5, 40))[:, None]
    r.append(etoffe("mante_D", S, .013, b.reshape(n, 120, 3), 23, os="epaule_D", mat="cuir", rug=.86, clair=.45, fac=.06, touche=(1, .3, -.6), tache=.28, arete=hexa("#8a6a50")))

    # épaule gauche : drap rouge court, trois plaques de cuir en écaille, bride et pointe
    pli = lambda ph, th: .012 * crete(ph * 2.1 - th * .014) * lisse(15, 50, th)
    S, *_ = sur_epaule(1, (4, 200), 22, 72 - dents(s_, 8, 14, 33), .050, n, 100, pli)
    r.append(etoffe("drap_G", S, .013, ROUGE * .88, 24, os="epaule_G"))
    for i, (p0, p1, a, b_, e, am) in enumerate(((-4, 172, 52, 92, .078, 15), (2, 168, 36, 68, .100, 13))):
        co = V(.29, .03, 1.84)
        pli = lambda ph, th, a=a, b_=b_: .005 * np.sin(ph * 5 + i) + .020 * lisse(a + (b_ - a) * .55, b_, th) - .010 * np.abs(np.sin(ph * 1.5))
        m = b_ - dents(s_, 5, am, 34 + i) + 12 * np.exp(-((s_ - .52) / .07) ** 2)
        S, ph, th, t = sur_epaule(1, (p0, p1), a, m, e, n, 90, pli, co)
        v = S.reshape(-1, 3)
        b = CUIR * (.92 + .16 * i) * (1 + .22 * fbm(v, 6, 41 + i))[:, None]
        r.append(etoffe(f"epauliere{i}_G", S, .021, b.reshape(n, 90, 3), 25 + i, os="epaule_G", mat="cuir", rug=.80, clair=.55, fac=.12, touche=(1, .3, -.6), tache=.28, arete=hexa("#93755a")))
    # grande pointe de fer dressée derrière l'épaule gauche (vue de dos)
    k = courbe([(.40, .20, 1.99), (.475, .19, 2.07), (.515, .17, 2.17), (.520, .15, 2.32)], 26)
    v, f = tuyau(k, .075 * (1 - np.linspace(0, 1, 26) ** 1.4) + .0008, 10, .34, (.8, -.5, .1))
    from arme import subdivise
    v, f = subdivise(v, f)
    v = facettes(v, f, .05, .8, 27, .05)
    r.append(piece("pointe_G", v, f, peint(v, f, FER * 1.2, .6, .5, .2, 28, 12, (0, 0, 1), 4, ACIER), .45, .5, "epaule_G", "metal"))
    return r


# --- cape --------------------------------------------------------------------------------------------------------------
def losange(c, a, b):
    x, y = c
    return [(x, y + b), (x + a, y), (x, y - b), (x - a, y), (x, y + b)]


def pieces_cape():
    nu, nv = 430, 560
    s, t = np.meshgrid(np.linspace(-1, 1, nu), np.linspace(0, 1, nv), indexing="ij")
    ss = s[:, 0]
    # bord : grandes lanières ; s > 0 = sa gauche (à gauche de l'image vue de dos)
    long_ = np.interp(ss, [-1, -.80, -.55, -.35, -.12, .10, .28, .45, .62, .82, 1], [.80, .86, 1.0, .95, .84, .80, .74, .77, .70, .82, .86])
    long_ = 1.10 * long_ - dents(ss, 17, .110, 51, .35)
    for c_, l_, h_ in ((-.62, .075, .30), (.05, .085, .24), (.60, .070, .30)):  # fentes entre les lanières
        long_ = long_ - h_ * np.maximum(1 - np.abs(ss - c_) / l_, 0) ** .8
    z = 2.165 - (1.84 * long_)[:, None] * t
    tz = (2.165 - z) / 1.78
    lar = .425 + .125 * tz ** .8
    x = s * lar - .10 * tz ** 2 - .34 * tz ** 1.6 * lisse(.25, -1, s)
    amp = .008 + .062 * tz ** 1.1
    ond = .55 * crete(s * 2.1 + .30 + .35 * tz + .10 * np.sin(tz * 5)) + .26 * np.sin(2 * np.pi * (s * 3.3 + .8 - .6 * tz)) + .20 * bruit(np.c_[s.ravel() * 5, tz.ravel() * 4, 0 * s.ravel()], 1, 66).reshape(nu, nv)
    y = .470 + .030 * lisse(0, .20, tz) - .045 * lisse(.2, .8, tz) - (.24 - .12 * tz) * np.abs(s) ** 2.4 + amp * ond
    S = np.stack([x, y, z], -1).reshape(-1, 3)
    ev_ = lambda z: .085 * np.clip((1.385 - z) / .65, 0, 1.3) ** 1.6                                   # évasement de la jupe
    jupe = lambda P: np.maximum(np.hypot(P[:, 0] / (jupe_r(P[:, 2])[0] + ev_(P[:, 2])), P[:, 1] / (jupe_r(P[:, 2])[1] + ev_(P[:, 2]) * .6)) - 1, -.9) * F(.42)
    S = pousse(S, lambda P: np.minimum(corps_tissu(P), np.where(P[:, 2] < 1.40, jupe(P), 9)).astype(F), .046).reshape(nu, nv, 3)
    S = np.stack([moyenne_grille(S[..., k], 3) for k in range(3)], -1)
    # accrocs en losange
    trous = np.zeros((nu, nv), bool)
    for a, b, l, h, i in ((-.80, .62, .035, .030, .4), (-.62, .74, .045, .022, -.5), (-.74, .84 * .9, .03, .028, .3), (.30, .60, .02, .03, .2), (.74, .55, .025, .035, -.3), (-.30, .78, .025, .03, .5), (-.9, .45, .02, .03, 0)):
        trous |= np.abs((s - a) + i * (tz - b)) / l + np.abs(tz - b) / h + .25 * bruit(np.c_[s.ravel() * 20, tz.ravel() * 30, 0 * s.ravel()], 1, 5).reshape(nu, nv) < 1
    c = np.broadcast_to(ROUGE * .92, (nu, nv, 3)).copy()
    c *= (1 - .38 * lisse(.25, 1, tz))[..., None]
    c += (ROUGE_SOMBRE * .8 - c) * (.55 * lisse(-.25, .5, bruit(S.reshape(-1, 3), 4, 61)).reshape(nu, nv) * lisse(.2, .8, tz))[..., None]
    # losange d'or, usé
    q = np.stack([-x.ravel(), z.ravel()], 1)  # vu de dos
    g = V(.0, 1.765)
    L = [[(g[0] + .035, g[1] + .165), (g[0] - .150, g[1] - .002), (g[0] - .03, g[1] - .150), (g[0] + .012, g[1] - .195), (g[0] + .155, g[1] - .010), (g[0] + .048, g[1] + .118), (g[0] - .045, g[1] + .030)],
         [(g[0] - .078, g[1] - .052), (g[0] + .008, g[1] - .118)], losange((g[0] + .008, g[1] - .012), .062, .072)]
    d = np.minimum(lignes(q, L) - .0135, np.abs(q - g - [.008, -.012]).sum(1) - .020)
    use = fbm(S.reshape(-1, 3), 22, 62)
    m = (lisse(.0025, -.0025, d + .006 * bruit(S.reshape(-1, 3), 55, 63)) * lisse(-.75, -.35, use)).reshape(nu, nv)
    c += (OR * .80 - c) * m[..., None]
    p = etoffe("cape", S, .012, c, 64, trous, os="cape", rug=.93, tache=.26)
    p["st"] = np.stack([s, tz], -1).reshape(-1, 2)[p.pop("ids")].astype(F)
    return [p]


# --- ceinture, jupe, tablier ---------------------------------------------------------------------------------------------
def anneau(z0, h, ex, ep, coul, graine, mat="cuir", rug=.6, n=300, ond=0., inc=0.):
    """Bande fermée autour de la taille, bords ourlés."""
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    cp = np.linspace(0, 2 * np.pi, 31)
    lz = np.sign(np.sin(cp)) * np.abs(np.sin(cp)) ** .35
    le = np.sign(np.cos(cp)) * np.abs(np.cos(cp)) ** .5
    ourlet = .006 * np.exp(-((np.abs(lz) - .86) / .10) ** 2)
    zc = z0 + inc * np.sin(a) + ond * np.sin(a * 3 + graine)
    R = ex + ep / 2 * (1 + le) + ourlet * (le > 0)
    S = np.stack([np.sin(a)[:, None] * (.318 + R), -.005 - np.cos(a)[:, None] * (.268 + R), zc[:, None] + lz * h / 2], -1)
    v, f, _ = nappe(S, True)
    if np.einsum("ij,ij->", normales(v, f)[:, :2], v[:, :2]) < 0:
        f = f[:, ::-1]
    v = v + normales(v, f) * (.0030 * plis(v, (1, 0, .1), 15, graine) + .0012 * bruit(v, 60, graine + 2))[:, None]
    return piece("a", v, f, peint(v, f, coul, .5, .55, .22, graine, 9, (1, 0, 0), 3), rug, 0, "bassin", mat)


def ruban(nom, q, l, coul, graine, haut=(0, -1, 0), plat=.16, os="bassin", dech=.0, mat="tissu"):
    from arme import subdivise
    c = courbe(q, 60)
    u = np.linspace(0, 1, 60)
    ra = np.interp(u, np.linspace(0, 1, len(l)), l) * (1 + .10 * np.sin(u * 17 + graine))
    v, f = tuyau(c, ra, 16, plat, haut)
    v, f = subdivise(v, f, 1)
    a = unit(c[-1] - c[0])
    v = v + normales(v, f) * (-.0040 * plis(v, tuple(a), 38, graine))[:, None]
    if dech:  # bout effiloché
        w = (v - c[-1]) @ a
        k = lisse(-dech, 0, w)
        v = v - a * (k * dech * .8 * np.abs(bruit(v, 75, graine + 3)))[:, None]
    return piece(nom, v, f, peint(v, f, coul, .35, .6, .22, graine, 12, tuple(a), 3), .88, 0, os, mat)


def pieces_ceinture():
    r = []
    b = [anneau(1.500, .190, .012, .020, CUIR_NOIR * .85, 71, "tissu", .85),
         anneau(1.585, .058, .030, .018, CUIR_NOIR * 1.35, 72, inc=.004), anneau(1.440, .062, .032, .018, CUIR_NOIR * 1.3, 73, inc=-.004)]
    r += [{**x, "nom": f"ceinture{i}"} for i, x in enumerate(b)]

    # boucle : plaque aux coins coupés, cercle et labyrinthe gravés
    C = V(.012, -.345, 1.512)
    pol = lambda a, ra: (np.cos(np.radians(a)) * ra, np.sin(np.radians(a)) * ra)
    arc = lambda a0, a1, ra: [pol(a, ra) for a in np.linspace(a0, a1, 18)]
    G = [arc(105, 285, .052), arc(-60, 70, .052), [(0, -.018), (0, -.074)], arc(0, 360, .017), [pol(105, .052), pol(110, .028), (.026, .034)], arc(200, 330, .033),
         [pol(-60, .052), pol(-55, .034)], [pol(70, .052), (.036, .020), pol(-10, .036)]]

    def boucle(P):
        q = P - C.astype(F)
        x, z, y = q[:, 0], q[:, 2], q[:, 1] + .30 * q[:, 0] ** 2 * -1
        y = q[:, 1] - 1.1 * q[:, 0] ** 2
        ab = np.maximum(np.maximum(np.abs(x) - .122, np.abs(z) - .112), (np.abs(x) + np.abs(z) - .196) * .7071)
        f = smax(ab, np.abs(y) - .020, .008)
        p2 = np.stack([x, z], 1).astype(float)
        rr = np.hypot(x, z)
        f = smax(f, -np.maximum(rr - .083, y + .006), .003)               # médaillon creusé
        f = np.minimum(f, smax(np.maximum(lignes(p2, G) - .0068, rr - .086), np.abs(y + .002) - .0165, .003).astype(F))
        f = np.minimum(f, smax(np.abs(rr - .083) - .0065, np.abs(y + .006) - .0195, .005))
        for sx in (-1, 1):  # entailles du cadre
            f = smax(f, -np.maximum(boite(q, (sx * .104, 0, 0), (.0045, .05, .055), .002), y + .012), .003)
        return f + F(.0012) * bruit(P, 45, 74)

    v, f = maille(boucle, C - V(.15, .045, .14), C + V(.15, .06, .14), .0026, .015)
    v = moyenne(v, aretes(f), 1)
    creux = lisse(.086, .083, np.hypot(v[:, 0] - C[0], v[:, 2] - C[2])) * lisse(-.012, -.006, v[:, 1] - C[1] - 1.1 * (v[:, 0] - C[0]) ** 2)
    r.append(piece("boucle", v, f, peint(v, f, hexa("#80633f") * (1 - .72 * creux)[:, None], .6, .75, .22, 76, 14, None, 4, hexa("#d9b277")), .46, .45, "bassin", "metal"))

    # corde torsadée
    a = np.linspace(0, 2 * np.pi, 401)
    zc = 1.372 + .012 * np.sin(a - .4) - .014 * np.exp(-((a - .45) / .25) ** 2)
    bx = np.stack([np.sin(a) * .372, -.005 - np.cos(a) * .325, zc], 1)
    de = unit(np.stack([np.sin(a), -np.cos(a), 0 * a], 1))
    ps = []
    for i in range(3):
        w = a * 21 + i * 2 * np.pi / 3
        c = bx + de * (np.cos(w) * .0125)[:, None] + V(0, 0, 1) * (np.sin(w) * .0125)[:, None]
        v, f = tuyau(c, .0142, 10)
        ps.append(piece("c", v, f, peint(v, f, CORDE, .45, .7, .25, 77 + i, 30, None, 3), .85))
    # nœud, à sa gauche
    N = V(.180, -.318, 1.352)
    for i, q in enumerate(([(-.05, .012, .022), (-.01, -.030, .030), (.035, -.020, -.005), (.010, -.012, -.040), (-.030, -.028, -.018), (-.012, -.040, .024), (.045, -.010, .018)],
                           [(-.045, .005, -.018), (.0, -.036, -.022), (.030, -.036, .020), (.0, -.024, .040), (-.026, -.010, .012), (.020, -.030, -.030), (.050, .01, -.040)])):
        v, f = tuyau(courbe(np.array(q) * 1.05 + N, 60), .0165, 12)
        v = v + normales(v, f) * (.003 * np.sin(v @ V(260, 120, 260)))[:, None]
        ps.append(piece("c", v, f, peint(v, f, CORDE, .45, .6, .25, 81 + i, 30, None, 3), .85))
    r.append(soude("corde", ps, os="bassin", mat="tissu"))
    # pans crème du nœud, à sa gauche ; petit nœud à sa droite
    r.append(ruban("pan0", [N + V(.0, -.03, -.02), N + V(.035, -.075, -.10), N + V(.075, -.105, -.20), N + V(.120, -.120, -.315)], [.018, .030, .040, .046], CREME, 83, (.3, -1, .2), .22, dech=.05))
    r.append(ruban("pan1", [N + V(.02, -.025, -.02), N + V(.085, -.050, -.08), N + V(.160, -.060, -.17), N + V(.215, -.055, -.27)], [.016, .026, .032, .034], CREME * .9, 84, (.5, -1, .3), .25, dech=.04))
    M = V(-.345, -.135, 1.352)
    r.append(ruban("pan2", [M + V(.02, 0, .02), M + V(-.035, -.02, -.02), M + V(-.055, -.025, -.09), M + V(-.085, -.02, -.165), M + V(-.092, -.02, -.235)], [.018, .026, .028, .024, .008], CREME * .95, 85, (-1, -.4, 0), .45))
    r.append(ruban("pan3", [M + V(.0, -.01, .01), M + V(-.030, -.055, -.05), M + V(-.055, -.105, -.080), M + V(-.055, -.170, -.115)], [.016, .022, .018, .006], CREME * .9, 86, (-1, -.4, 0), .5))

    # jupe : deux pans qui s'ouvrent devant, galon clair
    for s in (-1, 1):
        nu, nv = 330, 190
        a, t = np.meshgrid(np.linspace(np.radians(13), np.radians(176), nu), np.linspace(0, 1, nv), indexing="ij")
        bas = .735 + .060 * np.sin(a[:, 0]) - .070 * lisse(1.9, 3.0, a[:, 0]) + .006 * np.sin(a[:, 0] * 7)
        a = a + np.radians(13) * t ** 1.3 * (1 - (a - np.radians(13)) / np.radians(163)) ** 3   # les pans s'écartent vers le bas
        z = 1.385 + (bas - 1.385)[:, None] * t
        rx, ry = jupe_r(z)
        rx = rx + .075 * t ** 1.6
        ry = ry + .030 * t ** 1.6
        pl = (.017 * np.sin(2 * np.pi * (a * .85 + .25 + s * .2)) + .005 * np.sin(2 * np.pi * (a * 2.1 + t * .5 + s)) + .010 * fbm(np.stack([a.ravel() * 2, t.ravel() * 1.3, 0 * a.ravel()], 1), 1.6, 95 + s).reshape(nu, nv)) * t ** .8
        ouv = .030 * t * np.exp(-((a - np.radians(13)) / .35) ** 2)  # le coin de devant bâille
        S = np.stack([s * np.sin(a) * (rx + pl), -.005 - np.cos(a) * (ry + pl) - ouv, z], -1)
        long_ = (1 - t) * (1.385 - bas)[:, None]
        cote_ = (a - a[:1]) * .5
        gal = np.maximum(lisse(.045, .041, long_), lisse(.043, .039, cote_) * lisse(.21, .20, long_ + cote_ * .8))
        S = S + unit(np.stack([s * np.sin(a), -np.cos(a), 0 * a], -1)) * (gal * .005)[..., None]
        base = TOILE * .95 * (1 + .25 * fbm(S.reshape(-1, 3), 6, 87)).reshape(nu, nv, 1)
        c = base + (hexa("#86705a") - base) * gal[..., None]
        c = c * (1 - .5 * np.exp(-((long_ - .046) / .004) ** 2))[..., None]
        r.append(etoffe("jupe_" + "DG"[s > 0], S, .014, c, 88 + s, os="jupe_" + "DG"[s > 0], rug=.86, clair=.4, touche=(.3, 0, 1), fac=.17))

    # à sa droite : crochet de bronze et lanières de cuir pendus à la corde
    def hanche(deg, z, e):
        a_ = np.radians(deg)
        rx, ry = jupe_r(z)
        return V(-np.sin(a_) * (rx + e + .075 * ((1.385 - z) / .65) ** 1.6), -.005 - np.cos(a_) * (ry + e), z)
    for i, (d0, d1, zb) in enumerate(((66, 68, .95), (104, 108, .88))):
        r.append(ruban(f"laniere{i}", [hanche(d0 + (d1 - d0) * w, 1.37 + (zb - 1.37) * w, .030 + .012 * np.sin(w * 5)) for w in (0, .3, .65, 1)], [.017, .019, .018, .012], SANGLE * .85, 89 + i, (-1, 0, .1), .22, mat="cuir"))
    g = np.radians(np.linspace(60, 345, 40))
    k = np.stack([hanche(82 + 13.5 * np.cos(q) , 1.075 + .098 * np.sin(q), .044) for q in g])
    v, f = tuyau(k, np.interp(np.linspace(0, 1, 40), [0, .15, .55, .9, 1], [.012, .021, .025, .014, .002]), 16, .7, (-1, 0, 0))
    v = facettes(v, f, .03, .6, 97, .08)
    r.append(piece("crochet", v, f, peint(v, f, SANGLE * 1.1, .5, .6, .2, 98, 20, None, 3, hexa("#a67c42")), .45, .35, "jupe_D", "metal"))
    r.append(ruban("laniere2", [hanche(82, 1.37, .030), hanche(82, 1.27, .036), hanche(85, 1.165, .044)], [.014, .015, .013], SANGLE * .8, 93, (-1, 0, .1), .25, mat="cuir"))

    # tablier brodé d'or
    nu, nv = 190, 460
    x, t = np.meshgrid(np.linspace(-1, 1, nu), np.linspace(0, 1, nv), indexing="ij")
    X = x * (.150 + .022 * t) + .022
    bas = .470 - .115 * (x + 1) / 2 + .004 * np.sin(x * 9)
    z = 1.375 + (bas - 1.375) * t
    ry = jupe_r(np.maximum(z, .74))[1]
    y = -.040 - ry * np.sqrt(np.maximum(1 - (X / .75) ** 2, 0)) - .012 * np.sin(t * 5) + .05 * lisse(.72, .45, z) + .010 * np.sin(x * 3 + t * 6) * t + .006 * crete(x * 1.2 + t * .7) * t
    S = np.stack([X, y, z], -1)
    lx, ly = x * .165, (1 - t) * .93
    dbx, dby = .165 - np.abs(lx), ly + .055 * (x + 1) / 2 * 0
    q = np.stack([lx.ravel(), (z - 1.375).ravel()], 1)
    bordure = np.maximum(lisse(.041, .038, dbx), lisse(.135, .132, dby + .10 * lisse(.07, .075, lx) * -1 * lisse(.25, .249, dby)))

    def glyphe(cy, haut=True):
        w = [[(-.050, cy + .100), (0, cy + .152), (.052, cy + .098), (.012, cy + .050), (-.028, cy + .086)]] if haut else []
        return w + [[(-.006, cy + .040), (-.070, cy + .058), (-.062, cy - .040), (0, cy - .105), (.058, cy - .044), (.026, cy - .024)],
                    [(-.034, cy + .008), (.010, cy + .036), (.070, cy - .006), (.040, cy + .046), (.066, cy + .066)]]
    L = glyphe(-.235) + glyphe(-.560)
    d = lignes(q, L) - .0062
    for cy in (-.235, -.560):
        d = np.minimum(d, np.abs(q - [.0, cy + .098]).sum(1) - .015)
    use = fbm(S.reshape(-1, 3), 26, 91)
    g = lisse(.002, -.002, d + .003 * bruit(S.reshape(-1, 3), 70, 92)) * lisse(-.85, -.5, use)
    or_ = np.maximum(bordure, g.reshape(nu, nv) * (bordure < .5))
    S[..., 1] -= .0022 * or_
    base = hexa("#43332f") * (1 + .25 * fbm(S.reshape(-1, 3), 7, 93)).reshape(nu, nv, 1)
    c = base + (OR * .82 - base) * or_[..., None]
    c = c * (1 - .45 * np.exp(-((dbx - .042) / .003) ** 2) * (dby > .10))[..., None]
    r.append(etoffe("tablier", S, .013, c, 94, os="tablier", rug=.84, clair=.4, tache=.24))
    for p in r:
        p.pop("ids", None)
    return r


# --- collier -----------------------------------------------------------------------------------------------------------
def pieces_collier():
    from arme import subdivise
    pts = [(0, -.500, 1.880), (.145, -.480, 1.945), (.275, -.400, 2.050), (.375, -.20, 2.150), (.372, .05, 2.215), (.20, .29, 2.30), (0, .37, 2.32)]
    d = pts + [(-x, y, z) for x, y, z in pts[::-1][1:-1]]
    k = courbe(d + d[:1], 1200)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(k, axis=0), axis=1))]
    tot = s[-1]
    ra = lambda u: .038 + .034 * np.exp(-(min(u, tot - u) / .27) ** 2)
    r, perles, bagues, bronze, crocs = np.random.default_rng(8), [], [], [], []
    lieu = lambda u: np.stack([np.interp(u % tot, s, k[:, i]) for i in range(3)])
    lot = []
    for sens in (1, -1):
        u = .074
        while u < tot / 2:
            lot.append((sens * u, ra(u)))
            u += ra(u) + .016 + ra(u + ra(u) * 2)

    def repere(u):
        """Axe du fil, direction du spectateur et côté, en un point du collier."""
        t = unit(lieu(u + .004) - lieu(u - .004))
        av = V(*(lieu(u) - V(0, .10, 0))) * V(1, 1, 0) + V(0, 0, .25)
        av = unit(av - (av @ t) * t)
        return lieu(u), t, av, np.cross(t, av)

    def anneau(c, t, av, R, e, haut, cote=40, crans=0):
        """Bague de bronze autour du fil, crantée si demandé."""
        g = np.linspace(0, 2 * np.pi, 72, endpoint=False)
        b = np.cross(t, av)
        prof = [(-haut, R * .80), (-haut, R), (-haut * .55, R + e), (haut * .55, R + e), (haut, R), (haut, R * .80)]
        S = np.stack([c + t * h + (av * np.cos(g)[:, None] + b * np.sin(g)[:, None]) * (q * (1 + crans * np.maximum(np.sin(g * 9), -.2)))[:, None] for h, q in prof], 1)
        v, f, _ = nappe(S, True)
        if np.einsum("ij,ij->", normales(v, f), v - c) < 0:
            f = f[:, ::-1]
        return v, f

    laiton = lambda v, f, gr, k=1.: peint(v, f, BRONZE * k, .5, .8, .30, gr, 40, None, 3, hexa("#a67c42"))
    grav = [[(-.50, .0), (0, .52), (.50, 0), (0, -.52), (-.27, -.24), (0, .06), (.20, -.08)], [(-.24, .02), (0, .27), (.24, .04)]]
    for i, (u, q) in enumerate(lot):
        c, t, av, b_ = repere(u)
        gros = q > .043
        na, nb = (150, 220) if gros else (64, 96)
        a, b = np.meshgrid(np.linspace(0, np.pi, na), np.linspace(0, 2 * np.pi, nb, endpoint=False), indexing="ij")
        D = np.stack([np.sin(a) * np.cos(b), np.sin(a) * np.sin(b), np.cos(a)], -1).transpose(1, 0, 2)
        # pans taillés au couteau : la perle est l'intersection de plans, arêtes à peine usées
        h = np.arange(34) + .5
        P_ = np.stack([np.sqrt(1 - (1 - h / 17) ** 2) * np.cos(h * 2.39996), np.sqrt(1 - (1 - h / 17) ** 2) * np.sin(h * 2.39996), 1 - h / 17], 1)
        P_ = unit(P_ + r.normal(0, .10, P_.shape))
        co_ = (D.reshape(-1, 3) @ P_.T) / r.uniform(.925, .975, 34)
        ray = 1 / (np.log(np.exp(co_ * 70).sum(1)) / 70)
        d = D.reshape(-1, 3)
        # gravure : emblème sur les perles de devant, deux filets et des points sur les autres
        p2 = np.stack([d[:, 1], d[:, 2]], 1) * (1 if u > 0 else -1)
        if gros and i % 2 == 0:
            g = lisse(.062, .030, lignes(p2, grav)) * (d[:, 0] > .3)
        else:
            g = np.maximum(lisse(.045, .018, np.abs(np.abs(d[:, 2]) - .36)), gros * lisse(.10, .06, np.hypot((((b.T.ravel() * 14 / (2 * np.pi)) % 1) - .5) * .45, d[:, 2])))
        us = lisse(-.75, -.35, bruit(d, 2.2, 340 + i))                          # gravure usée par endroits
        ray = ray - .038 * g * us - .014 * lisse(.80, 1, np.abs(bruit(d * V(1, 1, .3), 3.2, 350 + i)))
        M = np.stack([av, b_, t], 1)
        S = (d * ray[:, None] * V(1, 1, .93) * q) @ M.T + c
        v, f, _ = nappe(S.reshape(D.shape), True)
        if np.einsum("ij,ij->", normales(v, f), v - c) < 0:
            f = f[:, ::-1]
        # bois : cernes autour d'un cœur décalé, patine claire sur les arêtes
        cer = np.sin(28 * np.linalg.norm(d * V(1, 1, .35) - r.normal(0, .35, 3), axis=1) + 2.5 * bruit(d, 2.5, 360 + i))
        co = PERLE * r.uniform(.80, 1.15) * np.array([1, r.uniform(.94, 1.03), r.uniform(.88, 1.02)])
        co = co * (1 + .16 * cer)[:, None] * (1 - .62 * g * us)[:, None] * (1 - .35 * lisse(.80, .97, np.abs(d[:, 2])))[:, None]
        perles.append(piece("p", v, f, peint(v, f, co, .65, .6, .22, 310 + i, 18, tuple(t), 4, hexa("#a07d5c")), .62))
        # coupelles de bronze aux deux trous, rondelles de cuir et bague crantée entre deux perles
        for m in (-1, 1):
            v, f = anneau(c + t * m * q * .83, t, av, q * .40, q * .045, q * .075)
            bronze.append(piece("b", v, f, laiton(v, f, 370 + i, .8), .42))
        um = u + np.sign(u) * (q + .008)
        c2, t2, a2, _ = repere(um)
        w = .013 + q * .19
        v, f = anneau(c2, t2, a2, w, .003, .0052, crans=.10)
        bronze.append(piece("b", v, f, laiton(v, f, 390 + i), .38))
        for m in (-1, 1):
            v, f = anneau(c2 + t2 * m * .0085, t2, a2, w * .80, .002, .003)
            bagues.append(piece("b", v, f, hexa("#4a2a24"), .75))
    c = np.stack([lieu(u) for u in np.linspace(0, tot, 200)])
    v, f = tuyau(c, .008, 8)
    bagues.append(piece("b", v, f, hexa("#3a2a22"), .8))

    # médaillon central : disque de bronze martelé, listel, emblème de la cape en relief
    from arme import subdivise
    C = V(0, -.556, 1.748)
    X, Z = V(1, 0, 0), unit(V(0, .16, 1))
    Y = np.cross(Z, X)                                                           # vers l'avant ou l'arrière
    Y = Y if Y[1] < 0 else -Y
    rr, th = np.meshgrid(np.linspace(0, 1, 90), np.linspace(0, 2 * np.pi, 220, endpoint=False), indexing="ij")
    Rm = .056 * (1 + .010 * np.sin(th * 3 + 1))
    q2 = np.stack([(rr * np.cos(th)).ravel(), (rr * np.sin(th)).ravel()], 1)
    rel = .10 * lisse(.80, .84, rr) * lisse(1.0, .95, rr) + .085 * lisse(.070, .040, lignes(q2, [[(x * 1.15, y * 1.15) for x, y in l] for l in grav])).reshape(rr.shape)
    rel = rel + .05 * lisse(.055, .035, np.hypot((((th * 24 / (2 * np.pi)) % 1) - .5) * .20, rr - .735)) + .018 * bruit(np.c_[q2, q2[:, 0] * 0], 7, 401).reshape(rr.shape)
    for face in (1, -1):
        ep = (.10 + (rel if face > 0 else 0)) * lisse(1.0, .97, rr) ** .5
        S = C + (X * (rr * np.cos(th) * Rm)[..., None] + Z * (rr * np.sin(th) * Rm)[..., None] + Y * (face * ep * .056)[..., None])
        v, f, _ = nappe(S.transpose(1, 0, 2), True)
        if np.einsum("ij,j->", normales(v, f), Y * face) < 0:
            f = f[:, ::-1]
        creux = lisse(.045, .0, rel).ravel() if face > 0 else np.ones(rel.size)
        col = laiton(v, f, 402) * (1 - .62 * creux.reshape(rr.shape).T.ravel())[:, None]
        bronze.append(piece("b", v, f, col, .36))
    H = lieu(0.)
    boucle = lambda A, B_, R, ep, n=40: tuyau(np.stack([A + unit(B_) * R * np.cos(x) + Y * R * np.sin(x) for x in np.linspace(0, 2 * np.pi, n)]), ep, 10, bouts=False)
    v, f = boucle(C + Z * .066, Z, .014, .0042)
    bronze.append(piece("b", v, f, laiton(v, f, 403), .4))
    v, f = tuyau(np.stack([H + V(0, 0, .010), H + V(0, -.016, -.008), C + Z * .084 + Y * .006, C + Z * .072]), .0062, 8)
    bagues.append(piece("b", v, f, hexa("#4a2a24"), .8))
    # trois petites gouttes de bronze sous le disque
    for m in (-1, 0, 1):
        A = C + X * m * .026 - Z * (.060 - .006 * abs(m))
        kk = np.linspace(0, 1, 12)
        v, f = tuyau(A - Z * (kk * .036)[:, None], .0022 + .0062 * np.sin(np.pi * kk ** 1.7), 12)
        bronze.append(piece("b", v, f, laiton(v, f, 405 + m), .4))

    # deux crocs pendus, sertis de bronze et ligaturés de cuir rouge
    for sg in (-1, 1):
        q = [w for w in lot if np.sign(w[0]) == sg]
        um = q[1][0] + sg * (q[1][1] + .008)
        A, t2, a2, _ = repere(um)
        A = A + a2 * .030 - V(0, 0, .016)
        k_ = courbe([A, A + V(sg * .006, -.012, -.040), A + V(sg * .004, -.014, -.082), A + V(-sg * .012, -.006, -.120)], 30)
        l_ = np.linspace(0, 1, 30)
        v, f = tuyau(k_, .0165 * (1 - l_ ** 1.6) ** .8 + .0006, 16, .85)
        v, f = subdivise(v, f)
        v = facettes(v, f, .020, .7, 420 + sg, .08)
        bas_ = lisse(A[2] - .03, A[2] - .11, v[:, 2])
        crocs.append(piece("c", v, f, peint(v, f, hexa("#a98d6c") * (1.05 - .30 * (1 - bas_))[:, None], .5, .6, .2, 422 + sg, 26, None, 3), .42))
        dc = unit(k_[4] - k_[0])
        v, f = anneau(k_[2], dc, a2 - (a2 @ dc) * dc, .0165, .0035, .011, crans=.05)
        bronze.append(piece("b", v, f, laiton(v, f, 424 + sg), .4))
        for m in range(3):
            v, f = anneau(k_[0] - dc * (.001 + .0065 * m), dc, a2 - (a2 @ dc) * dc, .0095, .003, .0036)
            bagues.append(piece("b", v, f, hexa("#5e2226"), .85))
        v, f = tuyau(np.stack([lieu(um), lieu(um) + a2 * .022, A]), .0055, 8)
        bagues.append(piece("b", v, f, hexa("#4a2a24"), .8))
    return [soude("perles", perles, os="tronc", mat="perle"), soude("bagues", bagues, os="tronc", mat="cuir"),
            soude("bronze_collier", bronze, os="tronc", mat="metal", met=.75), soude("crocs", crocs, os="tronc", mat="corne")]


if __name__ == "__main__":
    q = sys.argv[sys.argv.index("--") + 1]
    ps = {"etoffes": pieces_etoffes, "cape": pieces_cape, "ceinture": pieces_ceinture, "collier": pieces_collier}[q]()
    for p in ps:
        p.pop("ids", None)
    range_(q, ps)
