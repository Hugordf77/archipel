"""Aigle : les plumes. L'atlas (chaque sorte de plume peinte barbe par barbe : couleur, hauteur, rugosité, ombre), la forme d'une plume,
l'implantation des ailes et de la queue, et les couleurs du plumage selon l'endroit du corps.

Une plume : T de 0 (racine) à 1 (pointe), U de -1 (barbes intérieures) à 1 (barbes extérieures, côté bord d'attaque)."""
import numpy as np

from anatomie import COUDE, F, MAIN, NOMS, POIGNET, lisse, plis_aile
from champ import bruit

LA, HA = 2048, 1024  # atlas


def hexa(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], F)


CREME, CREME_F, OR, ROUX, ROUX_F, BRUN, BRUN_F = (hexa(h) for h in ("#f3deb6", "#e3c390", "#dda45c", "#b4683a", "#894a2a", "#5f3a26", "#3a251d"))

# sorte : (x, y, largeur, hauteur) dans l'atlas ; y depuis le bas
CASES = {}
for _i, _n in enumerate(("P0", "P1", "P2", "P3", "PD0", "PD1", "S0", "S1", "S2", "SD0", "SD1", "Q0", "Q1", "QD")):
    CASES[_n] = (_i * 128, 0, 128, 1024)
for _i, _n in enumerate(("GC", "MC", "GCD", "MCD", "CR0", "CR1", "RX0", "RX1")):
    CASES[_n] = (1792 + 128 * (_i % 2), 256 * (_i // 2), 128, 256)
LONGUEUR = dict(P=1.7, S=1.1, Q=1.25, G=.5, M=.34, C=.24, R=.24)  # m : échelle des barbes
LARGEUR = dict(P=.15, S=.14, Q=.15, G=.09, M=.08, C=.06, R=.06)  # demi-largeur (m)


def fondu(c, coul, k):
    return c + (coul - c) * np.clip(k, 0, 1)[..., None]


def peint_case(nom):
    """Couleur, hauteur (m), rugosité et ombre d'une case, en (haut, large)."""
    _, _, l, h = CASES[nom]
    g = sum(map(ord, nom)) * 7
    r = np.random.default_rng(g)
    T, U = np.meshgrid((np.arange(h) + .5) / h, (np.arange(l) + .5) / l * 2 - 1, indexing="ij")
    T, U = T.astype(F), U.astype(F)
    a = np.abs(U)
    L, W = LONGUEUR[nom[0]], LARGEUR[nom[0]]
    dessous = nom.endswith("D") or "D" in nom[1:]

    def b2(fu, ft, k):
        return bruit(np.stack([U.ravel() * fu, T.ravel() * ft, np.zeros(U.size, F)], 1), 1, g + k).reshape(U.shape)
    # barbes : lignes obliques qui montent vers la pointe ; s est la place de la barbe le long de la tige (m)
    s = T * L - a * W * (.95 - .25 * T) + .004 * b2(3, 14, 1)
    cote = np.where(U > 0, 0, 57.3)
    pas = .0062 if nom[0] in "PSQ" else .0046
    barbe = np.sin(2 * np.pi * s / pas + 1.4 * b2(4, 30, 2))
    lot = bruit(np.stack([s.ravel() * 60 + cote.ravel(), a.ravel() * 1.2, np.zeros(U.size, F)], 1), 1, g + 3).reshape(U.shape)
    # fentes : quelques endroits où les barbes se séparent, plus larges vers le bord
    fente = np.zeros_like(T)
    for _ in range(7 if nom[0] in "PSQ" else 3):
        s0, c0, prof = r.uniform(.25, .95) * L, r.random() < .5, r.uniform(.35, .75)
        e = .0016 + .010 * np.clip((a - prof) / (1 - prof), 0, 1) ** 1.3
        fente = np.maximum(fente, lisse(e * 1.5, e * .6, np.abs(s - s0)) * (a > prof) * ((U > 0) == c0))
    tige = lisse(.055 - .030 * T, .020 - .012 * T, a)
    bord = lisse(.70, .97, np.maximum(a, 0))
    pointe = lisse(.90, .985, T + .02 * a * a)
    n1 = b2(2.2, 6, 5)
    ch = np.empty((*T.shape, 3), F)
    if nom[0] == "P":
        ch[:] = ROUX_F
        if not dessous:
            ch = fondu(ch, BRUN, lisse(.18, .46, T + .10 * n1))
            ch = fondu(ch, BRUN_F, lisse(.45, .78, T + .08 * n1))
            ch = fondu(ch, OR, .34 * lisse(.62, .95, U) * lisse(.95, .4, T))          # liseré doré du bord d'attaque
            ch = fondu(ch, CREME_F, .30 * lisse(-.2, -.8, U) * lisse(.52, .25, T))     # intérieur plus clair à la base
        else:
            ch = fondu(ch * 0 + CREME_F, OR, .30 + .2 * n1)
            for k in range(6):
                t0 = .20 + k * .085
                ch = fondu(ch, BRUN, .62 * lisse(.020, .010, np.abs(T - t0 + .012 * n1 + .02 * a)) * lisse(-.95, -.1, -U))
            ch = fondu(ch, BRUN_F, lisse(.60, .80, T + .06 * n1))
    elif nom[0] == "S":
        base = BRUN * .55 + ROUX_F * .45 if not dessous else CREME_F
        ch[:] = base
        if not dessous:
            ch = fondu(ch, ROUX, .45 * lisse(.1, .9, U))
            for k in range(6):
                t0 = .22 + k * .125
                ch = fondu(ch, BRUN_F, .72 * lisse(.034, .018, np.abs(T - t0 + .014 * n1 + .018 * a)))
            ch = fondu(ch, BRUN_F, .85 * lisse(.80, .87, T + .012 * n1))
            ch = fondu(ch, CREME_F, lisse(.955, .975, T + .010 * n1 - .012 * a))
        else:
            for k in range(6):
                t0 = .22 + k * .125
                ch = fondu(ch, BRUN, .50 * lisse(.030, .014, np.abs(T - t0 + .014 * n1 + .018 * a)))
            ch = fondu(ch, BRUN, .85 * lisse(.80, .88, T + .012 * n1))
            ch = fondu(ch, CREME, lisse(.955, .975, T + .010 * n1 - .012 * a))
    elif nom[0] == "Q":
        ch[:] = ROUX if not dessous else CREME_F
        ch = fondu(ch, OR, .40 * lisse(-.4, .9, n1) * (1 if not dessous else .5))
        for k in range(4):
            t0 = .34 + k * .115
            ch = fondu(ch, BRUN, (.60 if not dessous else .40) * lisse(.018, .008, np.abs(T - t0 + .012 * n1 + .020 * a)))
        ch = fondu(ch, BRUN_F, (.96 if not dessous else .75) * lisse(.785, .82, T + .012 * n1 - .01 * a) * lisse(.960, .935, T + .010 * n1))
        ch = fondu(ch, CREME, lisse(.940, .962, T + .010 * n1 - .010 * a))
    elif nom in ("GC", "MC"):
        ch[:] = ROUX_F if nom == "GC" else ROUX
        ch = fondu(ch, BRUN, (.70 if nom == "GC" else .45) * lisse(.75, .15, a) * lisse(.98, .55, T))
        ch = fondu(ch, OR if nom == "MC" else CREME_F, .95 * lisse(.70, .93, np.maximum(a * lisse(.1, .5, T), lisse(.55, 1.0, T) * 1.02)))
    elif nom in ("GCD", "MCD"):
        ch[:] = CREME_F if nom == "GCD" else CREME
        ch = fondu(ch, OR, .45 * lisse(.55, .1, a))
        ch = fondu(ch, ROUX, .35 * lisse(.20, .05, a) * lisse(.95, .6, T))
        ch = fondu(ch, CREME, .8 * lisse(.68, .95, np.maximum(a, T)))
    else:
        creme = nom[0] == "C"
        ch[:] = CREME if creme else ROUX
        ch = fondu(ch, CREME_F if creme else ROUX_F, .55 * lisse(.60, .05, a) * lisse(1, .6, T))
        ch = fondu(ch, hexa("#f9ead0") if creme else OR, .85 * lisse(.62, .96, np.maximum(a, lisse(.5, 1, T))))
    # tige : pâle dessous, brune dessus ; barbes et lots un peu plus clairs ou foncés
    ch = fondu(ch, CREME if dessous or nom[0] == "C" else ch * .55 + OR * .25, .8 * tige * lisse(1, .8, T))
    ch = ch * (1 + .055 * barbe * (1 - tige) + .13 * lot * (1 - tige))[..., None]
    ch = ch * (1 - .60 * fente * (1 - tige))[..., None]
    haut = .0016 * tige + .00042 * barbe * (1 - tige) + .0011 * lot * (1 - tige) - .0030 * fente - .0022 * bord ** 2 + .0010 * np.cos(U * np.pi / 2)
    ombre = np.clip(.45 + .55 * lisse(.02, .34, T), 0, 1) * (1 - .45 * fente)
    rug = np.clip(.62 - .10 * tige - .06 * barbe + (.0 if nom[0] == "P" else .08), .3, .95)
    return np.clip(ch, 0, 1), haut, rug, ombre


def atlas():
    C, N, M = np.zeros((HA, LA, 3), F), np.zeros((HA, LA, 3), F), np.zeros((HA, LA, 3), F)
    for nom, (x, y, l, h) in CASES.items():
        c, z, ru, om = peint_case(nom)
        dx, dy = 2 * LARGEUR[nom[0]] / l, LONGUEUR[nom[0]] / h
        gu, gt = np.gradient(z, axis=1) / dx, np.gradient(z, axis=0) / dy
        n = np.stack([-np.clip(gu, -.7, .7), -np.clip(gt, -.7, .7), np.ones_like(z)], -1)
        s = np.s_[y:y + h, x:x + l]
        C[s], N[s] = c, n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5
        M[s] = np.stack([om, ru, np.zeros_like(om)], -1)
    return C, N, M


# ---- forme ----
def largeur(sorte, t):
    """Demi-largeur (0 à 1) le long de la plume."""
    t = np.asarray(t, float)

    def bout(t0):
        return np.sqrt(np.clip(1 - (np.clip(t - t0, 0, 1) / (1 - t0)) ** 2, 0, 1))
    if sorte == "P":  # rémige à doigt : large, puis pincée
        return (.30 + .70 * lisse(0, .22, t)) * (1 - .46 * lisse(.44, .66, t)) * bout(.90)
    if sorte == "p":  # rémige intérieure, sans pince
        return (.35 + .65 * lisse(0, .22, t)) * (1 - .12 * lisse(.5, .9, t)) * bout(.84)
    if sorte == "S":
        return (.45 + .55 * lisse(0, .18, t)) * bout(.86)
    if sorte == "Q":
        return (.40 + .42 * lisse(0, .30, t) + .18 * lisse(.3, .8, t)) * bout(.87)
    if sorte == "H":  # plume de la nuque, en lance
        return (.55 + .45 * lisse(0, .30, t)) * np.clip(1 - np.clip((t - .30) / .70, 0, 1) ** 2.3, 0, 1) ** .8
    return (.55 + .45 * lisse(0, .30, t)) * bout(.50)


PAS_T = {"P": (0, .13, .28, .44, .55, .66, .78, .89, .955, 1), "S": (0, .18, .40, .62, .80, .92, 1), "G": (0, .30, .62, .86, 1), "H": (0, .38, .74, 1),
         "loinP": (0, .45, .70, .93, 1), "loinS": (0, .5, .9, 1), "loinG": (0, .55, 1)}


class Plumage:
    """Réserve de plumes de jeu : sommets, faces, UV, teintes et poids."""

    def __init__(self, loin=False):
        self.v, self.f, self.uv, self.c, self.w, self.n, self.loin = [], [], [], [], [], 0, loin

    def feuille(self, pts, case, t, u, teinte, poids, envers=False):
        """pts : grille (nt, nu, 3) ; case de l'atlas ; envers : face tournée de l'autre côté."""
        nt, nu = pts.shape[:2]
        x, y, l, h = CASES[case]
        tt, uu = np.meshgrid(t, u, indexing="ij")
        m = 2.5
        uv = np.stack([(x + m + (uu * .5 + .5) * (l - 2 * m)) / LA, (y + m + tt * (h - 2 * m)) / HA], -1).reshape(-1, 2)
        i = np.arange(nt * nu).reshape(nt, nu) + self.n
        q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
        # pointe refermée : triangles
        f = []
        for k, c in enumerate(q):
            if k >= (nt - 2) * (nu - 1):
                f.append((c[0], c[1], i[-1, nu // 2]))
            else:
                f.append(tuple(c))
        self.f += [tuple(int(k) for k in (reversed(c) if envers else c)) for c in f]
        self.v.append(pts.reshape(-1, 3))
        self.uv.append(uv)
        self.c.append(np.broadcast_to(np.asarray(teinte, F), (nt * nu, 3)))
        self.w.append(poids.reshape(nt * nu, -1).astype(F))
        self.n += nt * nu

    def fini(self):
        return np.concatenate(self.v), self.f, np.concatenate(self.uv), np.concatenate(self.c), np.concatenate(self.w)


# ---- aile gauche ----
AXE_S = np.array([-1., 0, 1, 2])
AXE_P = np.array([[.56, .285, .34], COUDE - (0, 0, .02), POIGNET - (0, 0, .03), MAIN + (.02, 0, 0)])
THETA_S = np.radians([106, 93, 67, 63, 58.5, 53.5, 48, 42, 35, 26.5, 17, 6.5, -5])
THETA_X = np.array([-1, 0, .98, *np.linspace(1.06, 2, 10)])
LONG_X = THETA_X
LONG_Y = np.array([1.24, 1.68, 1.80, 1.84, 1.87, 1.93, 2.02, 2.14, 2.26, 2.34, 2.30, 2.06, 1.68])


def axe(s):
    return np.array([np.interp(s, AXE_S, AXE_P[:, i]) for i in range(3)])


def theta(s):
    return np.interp(s, THETA_X, THETA_S)


def poids_aile(s, q, cote):
    """Une plume suit l'os qui la porte (selon s) ; les rémiges de la main plient aussi vers la pointe (selon q, m)."""
    w = np.zeros((*q.shape, len(NOMS)), F)
    b1, b2 = plis_aile(axe(s)[None])
    # un pli plus serré que la peau : chaque plume reste droite
    b1, b2 = float(lisse(.25, .75, b1[0])), float(lisse(.2, .8, b2[0]))
    corps = float(lisse(-.45, -1.0, s)) * .55
    w[..., NOMS.index("corps")] = corps
    w[..., NOMS.index("bras_" + cote)] = (1 - b1) * (1 - corps)
    w[..., NOMS.index("avant_" + cote)] = b1 * (1 - b2)
    m = b1 * b2
    d = lisse(.10, .55, q) * lisse(1.0, 1.35, s)
    b = lisse(.55, 1.05, q) * lisse(1.0, 1.35, s)
    w[..., NOMS.index("main_" + cote)] = m * (1 - d)
    w[..., NOMS.index("doigts_" + cote)] = m * d * (1 - b)
    w[..., NOMS.index("bouts_" + cote)] = m * d * b
    return w


def plume_aile(P, s, sorte, q0, L, W, h0, h1, haut, bas, t, u, teinte, dth=0., rel=0.):
    """Une plume de l'aile gauche, puis son image à droite. h0, h1 : hauteur au-dessus des rémiges à la racine et à la pointe."""
    th = theta(s) + dth
    d, e = np.array([np.cos(th), 0, -np.sin(th)]), np.array([np.sin(th), 0, np.cos(th)])  # le long, vers le bord d'attaque
    t, u = np.asarray(t, float), np.asarray(u, float)
    tt, uu = np.meshgrid(t, u, indexing="ij")
    lg = largeur(sorte, tt)
    asym = np.where(uu > 0, .74, 1.10) if sorte in "Pp" else np.where(uu > 0, .88, 1.05)
    x = uu * W * lg * asym
    q = q0 + tt * L
    main = float(lisse(.95, 1.5, s))
    a, b = -.05 * (1 - main) + .00 * main, -.075 * (1 - main) + (.024 + rel) * main
    y = a * q + b * q * q + h0 + (h1 - h0) * tt + .11 * x - .22 * x * x / W
    p = axe(s) + d * q[..., None] + e * x[..., None] + np.array([0, 1., 0]) * y[..., None]
    for cote, m in (("G", 1), ("D", -1)):
        g = p * (m, 1, 1)
        w = poids_aile(s, q, cote)
        if haut:
            P.feuille(g, haut, t, u, teinte, w, envers=m < 0)
        if bas:
            P.feuille(g - (0, .004, 0), bas, t, u, teinte, w, envers=m > 0)


def ailes(P):
    r = np.random.default_rng(5)
    n = "loin" if P.loin else ""
    u5, u3 = ((-1, 0, 1),) * 2 if P.loin else ((-1, -.5, 0, .5, 1), (-1, 0, 1))

    def nuance(a=.10):
        return np.clip(1 + r.uniform(-a, a) + r.uniform(-.03, .03, 3), .7, 1.15)
    remiges = [(s, "S") for s in np.linspace(-.95, -.12, 5)] + [(s, "S") for s in np.linspace(.03, .97, 13)] + [(s, "P") for s in np.linspace(1.06, 2, 10)]
    for i, (s, k) in enumerate(remiges):
        L = float(np.interp(s, LONG_X, LONG_Y)) * r.uniform(.985, 1.015)
        doigt = k == "P" and s > 1.40
        W = (.185 if k == "P" else .165 if s > 0 else .190)
        plume_aile(P, s, "P" if doigt else "p" if k == "P" else "S", -.02, L, W, -.004, 0, "%s%d" % (k, i % (4 if k == "P" else 3)), "%sD%d" % (k, i % 2),
                   PAS_T[n + k], u5, nuance(.07), r.uniform(-.012, .012), .03 * lisse(1.4, 2, s))
    for s in np.linspace(-.92, 1.96, 27):  # grandes couvertures, dessus et dessous
        L = float(np.interp(s, (-1, 0, 1, 2), (.72, .90, .94, .68))) * r.uniform(.95, 1.05)
        plume_aile(P, s, "C", .02, L, .140, .092, .022, "GC", None, PAS_T[n + "G"], u3, nuance(), r.uniform(-.03, .03))
        plume_aile(P, s, "C", .02, L * .92, .140, -.074, -.020, None, "GCD", PAS_T[n + "G"], u3, nuance(), r.uniform(-.03, .03))
    if P.loin:
        return
    for s in np.linspace(-.90, 1.92, 28):  # moyennes
        L = float(np.interp(s, (-1, 0, 1, 2), (.52, .60, .60, .44))) * r.uniform(.93, 1.07)
        plume_aile(P, s, "C", -.02, L, .112, .140, .052, "MC", None, PAS_T["G"], u3, nuance(), r.uniform(-.05, .05))
        plume_aile(P, s, "C", -.02, L * .95, .112, -.118, -.046, None, "MCD", PAS_T["G"], u3, nuance(), r.uniform(-.05, .05))
    for s in np.linspace(-.80, 1.90, 31):  # petites, sur le bras
        plume_aile(P, s, "C", -.08, .29 * r.uniform(.9, 1.1), .092, .152, .104, "RX%d" % r.integers(2), None, PAS_T["H"], u3, nuance(.14), r.uniform(-.09, .09))


def queue(P):
    """Douze rectrices en éventail (les deux du milieu dessus), puis leurs couvertures."""
    r = np.random.default_rng(9)
    n = "loin" if P.loin else ""
    for i in range(12):
        k = (i - 5.5) / 5.5
        a = k * .46
        L = 1.30 - .10 * abs(k) ** 2
        for couche in (0, 1, 2):
            if couche == 1 and (P.loin or i % 2) or couche == 2 and (P.loin or i % 2 == 0):
                continue
            if couche:  # sous et sur-caudales
                l, w, h0, h1, haut, bas = .50, .10, .055, .020, "GC" if couche == 1 else None, "GCD" if couche == 2 else None
                h0, h1 = (h0, h1) if couche == 1 else (-h0, -h1)
                t, u, sorte = PAS_T["G"], (-1, 0, 1), "C"
            else:
                l, w, h0, h1, haut, bas, sorte = L, .135, .012 * (1 - abs(k)), .030 * (1 - abs(k)), "Q%d" % (i % 2), "QD", "Q"
                t, u = PAS_T[n + "S"], (-1, 0, 1) if P.loin else (-1, -.5, 0, .5, 1)
            t, u = np.asarray(t, float), np.asarray(u, float)
            tt, uu = np.meshgrid(t, u, indexing="ij")
            s = 1 if k > 0 else -1
            d, e = np.array([np.sin(a), 0, -np.cos(a)]), np.array([np.cos(a), 0, np.sin(a)]) * s
            x = uu * w * largeur(sorte, tt)
            q = tt * l
            y = h0 + (h1 - h0) * tt - .05 * q * q - .10 * x - .2 * x * x / w
            p = np.array([.16 * k, .105, -1.12]) + d * q[..., None] + e * x[..., None] + np.array([0, 1., 0]) * y[..., None]
            pw = np.zeros((*q.shape, len(NOMS)), F)
            v = float(lisse(0, .9, abs(k))) * lisse(0, .15, q)
            pw[..., NOMS.index("queue_G" if k > 0 else "queue_D")] = v
            pw[..., NOMS.index("queue")] = 1 - v
            teinte = np.clip(1 + r.uniform(-.07, .07) + r.uniform(-.03, .03, 3), .7, 1.15)
            if haut:
                P.feuille(p, haut, t, u, teinte, pw, envers=s < 0)
            if bas:
                P.feuille(p - (0, .005, 0), bas, t, u, teinte, pw, envers=s > 0)


# ---- plumage du corps : sens, taille et couleurs selon l'endroit ----
def tete_(p):
    return lisse(1.42, 1.66, p[:, 2])


def dans_aile(p):
    return lisse(.52, .80, np.abs(p[:, 0]))


def flux(p):
    """Sens des plumes : de la tête vers la queue, plongeant sur la poitrine et la culotte, le long de l'aile sur le bras."""
    x, y, z = p.T
    d = np.tile(np.array([0, -.03, -1], F), (len(p), 1))
    d[:, 1] -= .45 * lisse(.45, 1.1, z) * lisse(.35, -.35, y) + .30 * lisse(1.0, 1.4, z)
    t = tete_(p)[:, None]
    d = d * (1 - t) + t * (np.stack([x, y - .74, z - 2.30], 1) / np.linalg.norm(np.stack([x, y - .74, z - 2.30], 1), axis=1)[:, None])
    k = (lisse(-.45, -.62, y) * lisse(.36, .22, np.abs(z + .36)))[:, None]
    d = d * (1 - k) + k * np.array([0, -1, -.30], F)
    s = np.interp(np.abs(x), [.56, 1.32, 2.24, 2.96], [-1, 0, 1, 2])
    th = theta(s)
    a = dans_aile(p)[:, None]
    d = d * (1 - a) + a * np.stack([np.sign(x) * np.cos(th), 0 * x, -np.sin(th)], 1)
    return (d / np.linalg.norm(d, axis=1)[:, None]).astype(F)


def taille(p):
    """Longueur des plumes (m)."""
    x, y, z = p.T
    l = np.full(len(p), .185, F)
    t = tete_(p)
    face = lisse(1.70, 2.02, z)
    l = l * (1 - t) + t * (.105 - .062 * face)
    l = l + (.115 - l) * lisse(-.55, -.80, y)
    return l + (.120 - l) * dans_aile(p)


def teintes(p, nrm, r):
    """Fond, bord et trait central de chaque plume du corps (n×3), et part du trait."""
    x, y, z = p.T
    ax = np.abs(x)
    n = len(p)
    al = r.uniform(-1, 1, n).astype(F)
    t = tete_(p)
    # dessus du corps : au-dessus d'une ligne qui descend de la nuque aux flancs
    ligne = .13 - .06 * lisse(-.2, -1, z) + .36 * lisse(.55, 1.25, z)
    dos = lisse(-.05, .10, y - ligne + .035 * al)
    # tête : calotte et nuque rousses, visage crème
    cal = lisse(.0, .07, y - (.918 - .26 * lisse(1.80, 1.50, z)) + .015 * al)
    dos = dos * (1 - t) + cal * t
    a = dans_aile(p)
    dos = dos * (1 - a) + a * lisse(-.25, .15, nrm[:, 1])
    fond = CREME + (ROUX - CREME) * dos[:, None]
    bord = hexa("#f9ead0") + (OR - hexa("#f9ead0")) * dos[:, None]
    trait = CREME_F + (ROUX_F - CREME_F) * dos[:, None]
    # nuque dorée, reins plus foncés
    k = (lisse(1.0, 1.3, z) * dos)[:, None]
    fond = fond + (OR * .75 + ROUX * .25 - fond) * .55 * k
    k = (lisse(.0, -.9, z) * dos)[:, None]
    fond = fond + (ROUX_F - fond) * .55 * k
    # mouchetures rousses au bord du crème (flancs, haut de la poitrine)
    zone = lisse(-.34, -.05, y - ligne) * (1 - dos) * (1 - t) * (1 - a)
    m = ((al * .5 + .5) < .75 * zone).astype(F)
    trait = trait + (ROUX - trait) * (.85 * m)[:, None]
    part = .45 + .55 * m
    # culotte : crème doré
    k = (lisse(-.40, -.66, y) * lisse(.42, .25, np.abs(z + .38)))[:, None]
    fond = fond + (CREME_F - fond) * .5 * k
    # trait brun derrière l'œil, qui donne le regard, et tour de l'œil
    q = np.stack([ax, y, z], 1)
    a0, b0 = np.array([.235, .850, 1.93], F), np.array([.300, .770, 1.56], F)
    s = np.clip(((q - a0) @ (b0 - a0)) / ((b0 - a0) @ (b0 - a0)), 0, 1)
    d = np.linalg.norm(q - a0 - s[:, None] * (b0 - a0), axis=1)
    k = (lisse(.085, .045, d - .010 * al) * lisse(1.05, .55, s))
    o = np.linalg.norm(q - np.array([.214, .842, 2.005], F), axis=1)
    k = np.maximum(k, lisse(.152, .122, o))[:, None]
    fond, bord, trait = fond + (BRUN - fond) * .92 * k, bord + (ROUX_F - bord) * .85 * k, trait + (BRUN_F - trait) * k
    v = (1 + .09 * al)[:, None]
    return np.clip(fond * v, 0, 1), np.clip(bord * (1 + .04 * al)[:, None], 0, 1), np.clip(trait * v, 0, 1), part, dos


def semis(p, faces, nrm, espace, r, essais=60000):
    """Points répartis sur la surface (triangles), écartés de `espace`(p) ; rend leurs places et l'indice de la face."""
    a, b, c = (p[faces[:, i]] for i in range(3))
    aire = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    e = np.array([espace(((a + b + c) / 3).astype(F))])[0]
    k = r.choice(len(faces), essais, p=(aire / e ** 2) / (aire / e ** 2).sum())
    u, v = r.random(essais), r.random(essais)
    g = u + v > 1
    u[g], v[g] = 1 - u[g], 1 - v[g]
    q = a[k] + (b[k] - a[k]) * u[:, None] + (c[k] - a[k]) * v[:, None]
    ec = espace(q.astype(F))
    pas = float(ec.max())
    grille, garde = {}, []
    for i, (pt, d) in enumerate(zip(q.tolist(), ec.tolist())):
        c0 = tuple(int(np.floor(w / pas)) for w in pt)
        ok = True
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for dz in (-1, 0, 1):
                    for o in grille.get((c0[0] + dx, c0[1] + dy, c0[2] + dz), ()):
                        if (pt[0] - o[0]) ** 2 + (pt[1] - o[1]) ** 2 + (pt[2] - o[2]) ** 2 < d * d:
                            ok = False
                            break
                    if not ok:
                        break
                if not ok:
                    break
            if not ok:
                break
        if ok:
            grille.setdefault(c0, []).append(pt)
            garde.append(i)
    return q[garde], nrm[k[garde]]
