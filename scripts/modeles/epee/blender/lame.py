"""Lame : section en losange, gouttière en V, jonc d'acier autour du panneau, entailles et leurs fissures, coups de marteau, rayures."""
import numpy as np

from atelier import objet, tour
from champ import bruit, lisse, pchip
from cotes import ENTAILLES, GOUTTIERE, LAME, PANNEAU, PX, TRANCHANT, z

L = np.array(LAME, float)


def demi_largeur(y):
    return pchip(L[:, 0], L[:, 1], y)


def demi_epaisseur(y):
    return pchip(L[:, 0], L[:, 2], y)


def dans_panneau(x, y):
    """Distance au contour du panneau, positive à l'intérieur (pixels) : ogive en haut, pointe courte en bas."""
    P, x = PANNEAU, np.abs(x)
    w = P["demi_largeur"]
    d = w - x
    for yb, ye, sens in ((P["haut"], P["epaules"], 1), (P["bas"], P["bas_droit"], -1)):
        h = abs(ye - yb)
        r = (w * w + h * h) / (2 * w)
        arc = r - np.hypot(x - (w - r), y - ye)
        d = np.where((ye - y) * sens > 0, arc, d)
    return d


def hauteur(x, y):
    """Demi-épaisseur de l'acier en (x, ligne), en pixels, avant les entailles."""
    P, ax = PANNEAU, np.abs(x)
    w, t = demi_largeur(y), demi_epaisseur(y)
    bord = np.minimum(1.1, .45 * t)
    # gouttière : creuse, arrondie en haut, elle meurt contre l'ogive ; l'acier reste à pleine épaisseur sur ses deux lèvres
    g0, g1, gl, gp = GOUTTIERE
    entree = np.clip((y - g0) / 24, 0, 1) ** .72
    ouv = entree * lisse(g1 + 1.5, g1 - 2, y)
    lg = np.maximum(gl * entree, 1e-3)  # les lèvres gardent leur écart sous l'ogive : pas de marche en travers de la lame
    h = t - (t - bord) * np.clip((ax - lg) / (w - lg), 0, 1)
    d = dans_panneau(x, y)
    pente = (t - bord) / np.maximum(w - P["demi_largeur"] - P["bordure"], 4)
    portee = t - pente * np.clip(-d - P["bordure"], 0, None)
    k = 1.6 * np.clip(1 - np.abs(h - portee) / 1.6, 0, 1) ** 2 / 4
    h = np.where(d > -P["bordure"], portee, np.minimum(np.maximum(h, portee) + k, t))
    h = np.where((ouv > 0) & (ax < lg), np.minimum(h, t - gp * ouv * (1 - (ax / lg) ** 1.25)), h)
    h = h + .45 * np.sqrt(np.clip(1 - ((d + 1.15) / 1.1) ** 2, 0, 1))  # jonc en relief
    h = h - P["creux"] * lisse(0, .7, d)
    return np.maximum(np.minimum(h, TRANCHANT + .9 * np.clip(w - ax, 0, None)), np.minimum(TRANCHANT, t))


ALEA = np.random.default_rng(12)
ECLATS = {c: np.stack([ALEA.uniform(60, 500, 46), ALEA.uniform(.10, .42, 46), ALEA.uniform(.35, 1.1, 46)], 1) for c in (-1, 1)}  # petits manques du fil


def retrait(y, cote):
    """Profondeur des entailles le long d'un tranchant : lèvre haute longue et arrondie, lèvre basse courte et raide."""
    r = np.zeros_like(y)
    for c, y0, p, ouv, pente in ENTAILLES:
        if c == cote:
            haut, bas = ouv + max(-pente, 0), ouv * .8 + max(pente, 0)
            t = np.where(y < y0, (y0 - y) / (haut * 1.25), (y - y0) / bas)
            r = np.maximum(r, p * np.clip(1 - t, 0, 1) ** np.where(y < y0, 1.75, .95))
    for y0, p, ouv in ECLATS[cote]:
        r = np.maximum(r, p * np.clip(1 - np.abs(y - y0) / ouv, 0, 1) ** .8)
    return r


def segment(x, y, a, b):
    """Distance au segment ab et avancement le long de lui."""
    d = np.subtract(b, a)
    t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1]) / (d @ d), 0, 1)
    return np.hypot(x - a[0] - t * d[0], y - a[1] - t * d[1]), t


def taille(x, y, h):
    """Facettes autour des entailles et fissure qui prolonge chacune d'elles en biais dans l'acier."""
    for i, (c, y0, p, ouv, pente) in enumerate(ENTAILLES):
        k = slice(*np.searchsorted(y, (y0 - 12, y0 + 12)))
        X, Y, H = x[k] * c, y[k][:, None], h[k]
        ys = np.arange(y0 - 9, y0 + 7, .25)
        bord = np.stack([demi_largeur(ys) - retrait(ys, c), ys], 1)
        d = np.full(H.shape, 99.0)
        for a, b in zip(bord, bord[1:]):
            if b[0] < demi_largeur(b[1]) - .12 or a[0] < demi_largeur(a[1]) - .12:
                d = np.minimum(d, segment(X, Y, a, b)[0])
        pres = d.copy()
        H = np.minimum(H, .45 + (1.7 + .5 * np.sin(i * 2.3)) * d)
        a = np.array([demi_largeur(np.array([y0]))[0] - p, y0])
        for j, (dx, dy, f) in enumerate(((-1.25, .62, 1.0), (-1.9, 1.25, .55))):  # fissure, puis son brin plus fin
            b = a + np.array([dx, dy * (1 + .3 * np.sin(i))]) * p
            e, t = segment(X, Y + .25 * np.sin(X * 1.7 + i), a, b)
            g = .62 * (1 - t) * f + .26
            pres = np.minimum(pres, e)
            H = H - 1.5 * f * (1 - t) ** .8 * lisse(1, 0, e / g) * lisse(a[0] + .5, a[0] - .1, X)
        net = H.copy()
        for axe in (0, 1, 0, 1):  # efface le crénelage de la grille au fond de la coupe
            H = np.moveaxis(H, axe, 0)
            H[1:-1] = (H[:-2] + 2 * H[1:-1] + H[2:]) / 4
            H = np.moveaxis(H, 0, axe)
        h[k] = np.maximum(net + (H - net) * lisse(1.6, .5, pres), .12)
    return h


def usure(x, y, graine):
    """Ce que la vie a retiré à l'acier, en pixels : coups de marteau larges et doux, rayures fines en biais."""
    a = np.random.default_rng(graine)
    p = np.stack([x.ravel(), np.repeat(y, x.shape[1]), np.zeros(x.size)], 1)
    r = (.13 * (bruit(p / 7, graine) - .9) + .07 * (bruit(p / 2.6, graine + 1) - .9)).reshape(x.shape)
    for _ in range(150):
        cx, cy, q, f = a.uniform(-27, 27), a.uniform(45, 500), a.uniform(1.6, 4.2), a.uniform(.05, .15)
        k = slice(*np.searchsorted(y, (cy - q, cy + q)))
        r[k] += f * np.clip(1 - ((x[k] - cx) ** 2 + (y[k][:, None] - cy) ** 2) / q ** 2, 0, 1) ** 1.5
    for _ in range(230):
        cx, cy, l, f = a.uniform(-27, 27), a.uniform(42, 500), a.gamma(2, 3.2), a.uniform(.06, .17)
        an = np.radians(a.choice([a.normal(-52, 14), a.normal(38, 16), a.normal(88, 8)], p=[.62, .23, .15]))
        u = np.array([np.cos(an), np.sin(an)]) * l / 2
        k = slice(*np.searchsorted(y, (cy - abs(u[1]) - 1, cy + abs(u[1]) + 1)))
        if k.stop - k.start < 2:
            continue
        e, t = segment(x[k], y[k][:, None], np.array([cx, cy]) - u, np.array([cx, cy]) + u)
        r[k] += f * np.sin(np.pi * np.clip(t, .02, .98)) ** .5 * np.clip(1 - e / a.uniform(.22, .36), 0, 1)
    return r


def construire(col, mat, pas=.25):
    y = np.arange(L[0, 0], 503, pas)
    fins = [np.arange(e[1] - 9, e[1] + 9, pas * .5) for e in ENTAILLES]  # lignes plus serrées autour des entailles
    y = np.unique(np.round(np.concatenate([y, *fins]), 3))
    y = y[np.r_[True, np.diff(y) > pas * .3]]
    w = demi_largeur(y)
    # une colonne suit exactement les lèvres de la gouttière, puis le contour du panneau : aucun bord en escalier
    P = PANNEAU
    bord = np.full_like(y, P["demi_largeur"])
    for yb, ye, sens in ((P["haut"], P["epaules"], 1), (P["bas"], P["bas_droit"], -1)):
        r = (P["demi_largeur"] ** 2 + (ye - yb) ** 2) / (2 * P["demi_largeur"])
        arc = P["demi_largeur"] - r + np.sqrt(np.clip(r * r - (y - ye) ** 2, 0, None))
        bord = np.where((ye - y) * sens > 0, np.where((y - yb) * sens > 0, arc, 0), bord)
    xi = np.minimum(np.maximum(bord, GOUTTIERE[2]), .6 * w)
    u = np.linspace(-1, 1, int(28 / pas))
    v = np.linspace(0, 1, int(21 / pas))[1:]
    dehors = {}
    for c in (-1, 1):  # seules les colonnes voisines du fil s'écartent devant une entaille
        r, plein = retrait(y, c)[:, None], xi[:, None] + (w - xi)[:, None] * v[None]
        dehors[c] = plein - r * np.clip(1 - (w[:, None] - plein) / (2.2 * r + .6), 0, 1)
    x = np.hstack([-dehors[-1][:, ::-1], xi[:, None] * u[None], dehors[1]])
    h = hauteur(x, y[:, None])
    Z = np.broadcast_to(z(y)[:, None], x.shape)
    cotes = []
    for s, graine in ((-1, 51), (1, 77)):
        e = h - usure(x, y, graine) * lisse(.35, 2.2, h) * lisse(.1, -.5, dans_panneau(x, y[:, None]))
        cotes.append(np.stack([x / PX, s * taille(x, y, e) / PX, Z], -1))
    p, q, t = tour(np.concatenate([cotes[0], cotes[1][:, ::-1]], 1)[::-1])  # du bas vers le haut, sens trigonométrique vu de dessus
    return objet(col, "epee_lame", p, q, mat, t)
