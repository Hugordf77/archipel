"""Racines : deux hélices enlacées qui suivent la section de la lame, plaquées sur les faces et pliées aux tranchants."""
import numpy as np

from champ import adoucit, courbe, pchip
from cotes import PANNEAU, PX, RACINES, pt, z
from lame import L

NOYE_FACE, NOYE_FIL = PANNEAU["creux"] + .5, 1.2  # ce que la racine mord : jusqu'au fond du panneau, et sur le tranchant


def contour():
    """Section de la lame à hauteur des racines : base, normale et repère (0 tranchant gauche, 1 droit, 2 gauche)."""
    w, t = 28.4, 8.5
    portee = PANNEAU["demi_largeur"] + PANNEAU["bordure"]
    s = np.array([(-w, 0), (-portee, -t), (portee, -t), (w, 0), (portee, t), (-portee, t)], float)
    base, norm = [], []
    for i in range(6):
        a, b = s[i], s[(i + 1) % 6]
        d = (b - a) / np.linalg.norm(b - a)
        n = np.array([d[1], -d[0]])
        k = np.linspace(0, 1, max(2, int(np.linalg.norm(b - a) * 2)))[:, None]
        base.append(a + (b - a) * k)
        norm.append(np.repeat(n[None], len(k), 0))
        c, e = (s[(i + 2) % 6] - b), None
        c = c / np.linalg.norm(c)
        n2 = np.array([c[1], -c[0]])
        ang = np.arctan2(n[0] * n2[1] - n[1] * n2[0], n @ n2)
        g = np.linspace(0, ang, max(3, int(abs(ang) * 16)))[1:-1]
        base.append(np.repeat(b[None], len(g), 0))
        norm.append(np.stack([n[0] * np.cos(g) - n[1] * np.sin(g), n[0] * np.sin(g) + n[1] * np.cos(g)], 1))
    base, norm = np.vstack(base), np.vstack(norm)
    pas = np.linalg.norm(np.diff(base, axis=0, append=base[:1]), axis=1) + 8 * np.linalg.norm(np.diff(norm, axis=0, append=norm[:1]), axis=1)
    c = np.r_[0, np.cumsum(pas)]
    n = 720
    q = np.linspace(0, c[-1], n, endpoint=False)
    base = np.stack([np.interp(q, c, np.r_[base[:, k], base[:1, k]]) for k in (0, 1)], 1)
    norm = np.stack([np.interp(q, c, np.r_[norm[:, k], norm[:1, k]]) for k in (0, 1)], 1)
    # adoucit le pli : une racine n'épouse pas une arête à angle vif
    g = np.exp(-.5 * (np.arange(-60, 61) * c[-1] / n / 3.5) ** 2)
    g /= g.sum()
    per = lambda a: np.stack([np.convolve(np.r_[a[-60:, k], a[:, k], a[:60, k]], g, "valid") for k in (0, 1)], 1)  # noqa: E731
    base, norm = per(base), per(norm)
    norm /= np.linalg.norm(norm, axis=1)[:, None]
    # repères : le tranchant gauche est là où la normale vaut -X
    q0 = int(np.argmin(norm[:, 0]))
    base, norm = np.roll(base, -q0, 0), np.roll(norm, -q0, 0)
    demi = int(np.argmax(norm[:, 0]))
    face = base[:demi + 1, 0]
    i = lambda x: int(np.argmin(np.abs(face - x)))  # noqa: E731
    reperes = np.array([0, i(-14), i(0), i(14), demi, n - i(14), n - i(0), n - i(-14), n], float)
    return base, norm, np.array([0, .25, .5, .75, 1, 1.25, 1.5, 1.75, 2]), reperes


SECTION = contour()


def trajet(r, lissage=.0050):
    """Trajet complet d'une racine : (x, y, z, b, a) en mètres, et normales à la lame."""
    base, norm, rep, idx = SECTION
    n = len(base)
    h = np.array(r["helice"], float)
    R = np.linspace(h[0, 0], h[-1, 0], int((h[-1, 0] - h[0, 0]) * 110) + 2)
    Y, B, A = (pchip(h[:, 0], h[:, k], R) for k in (1, 2, 3))
    k = np.interp(R % 2, rep, idx)
    i0 = np.floor(k).astype(int) % n
    t = (k - np.floor(k))[:, None]
    P, N = (v[i0] * (1 - t) + v[(i0 + 1) % n] * t for v in (base, norm))
    fil = np.abs(N[:, 0]) ** 2
    C = P + N * (A - (NOYE_FACE * (1 - fil) + NOYE_FIL * fil))[:, None]
    pts = np.stack([C[:, 0] / PX, C[:, 1] / PX, z(Y), B / PX, A / PX], 1)
    nor = np.c_[N, np.zeros(len(N))]
    libre = lambda l: np.array([[*pt(x, y, p), b / PX, a / PX] for x, y, p, b, a in l]).reshape(-1, 5)  # noqa: E731
    d, f = libre(r["debut"]), libre(r["fin"])
    tout = np.vstack([np.c_[d, np.repeat([[0, -1, 0]], len(d), 0) * np.where(d[:, 1:2] < 0, 1, -1)], np.c_[pts, nor][::6],
                      np.c_[f, np.repeat([[0, -1, 0]], len(f), 0) * np.where(f[:, 1:2] < 0, 1, -1)]])
    pas = .0006  # plus long, les tronçons du gros bout se voient en stries
    c = adoucit(courbe(tout, pas), lissage, pas)
    c[:, 3:5] *= 1 + .03 * np.sin(np.arange(len(c))[:, None] * pas / .017 * np.array([1, 1.37]) + 4.1 * len(r["debut"]))  # la racine n'est jamais régulière
    return c[:, :5], c[:, 5:] / np.linalg.norm(c[:, 5:], axis=1)[:, None]


# racine : congé, nombre de cordons, tours de torsade, profondeur du relief, lissage du trajet (m)
TORSADE = {"C": (.007, 2, .3, .07, .0095), "A": (.006, 6, 1.5, .15, .0058), "B": (.005, 5, 1.25, .15, .0058)}


def pousse(g):
    for nom, (k, n, tours, relief, lissage) in TORSADE.items():
        c, nor = trajet(RACINES[nom], lissage)
        g.torsade(c, nor, k, n, tours, (relief, 13, .22, 7 * ord(nom)))
        semelle(g, RACINES[nom])


def semelle(g, r):
    """Dessous de la racine, sans relief, qui mord l'acier et va jusqu'au fond du panneau : aucun vide possible."""
    base, norm, rep, idx = SECTION
    h = np.array(r["helice"], float)
    R = np.linspace(h[0, 0], h[-1, 0], int((h[-1, 0] - h[0, 0]) * 60) + 2)
    k = np.round(np.interp(R % 2, rep, idx)).astype(int) % len(base)
    Y, B, A = (pchip(h[:, 0], h[:, j], R) for j in (1, 2, 3))
    q = base[k] + norm[k] * (.15 * A)[:, None]
    c = np.stack([q[:, 0] / PX, q[:, 1] / PX, z(Y), B * .66 / PX, (A * .15 + NOYE_FACE + .8) / PX], 1)
    g.tube(adoucit(c, .002, .0015), np.c_[norm[k], np.zeros(len(k))], k=.002)


def contact(g):
    """Vide entre chaque racine et l'acier, mesuré sous la racine : le champ du bois doit y être négatif."""
    base, norm, rep, idx = SECTION
    for nom in ("A", "B", "C"):
        h = np.array(RACINES[nom]["helice"], float)
        R = np.linspace(h[0, 0], h[-1, 0], 400)
        k = np.round(np.interp(R % 2, rep, idx)).astype(int) % len(base)
        P, N = base[k], norm[k]
        fond = np.where(np.abs(P[:, 0]) < PANNEAU["demi_largeur"], PANNEAU["creux"] - .25, 0)[:, None]
        q = (P - N * fond) / PX
        v = g.valeur(np.c_[q, z(pchip(h[:, 0], h[:, 1], R))])
        print(f"CONTACT racine {nom} : {np.mean(v < 0) * 100:.0f} % du trajet, vide maximal {max(v.max(), 0) * 1000:.2f} mm")
