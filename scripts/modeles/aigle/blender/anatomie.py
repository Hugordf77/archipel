"""Aigle géant (ANI-028, monture du vol) : volumes, os et poids. Repère du jeu : x à gauche de l'oiseau, y en haut, z devant ; mètres du
jeu. L'origine est au milieu du corps ; le cavalier se tient debout sur le dos (DOS). Ailes ouvertes à plat, pattes tendues : la pose
de vol (ailes, pattes repliées sous la queue) est donnée par les os dans le jeu (src/entities/aigle/)."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../animaux/blender"))
import champ as ch  # noqa: E402
from champ import lisse, rot  # noqa: E402
from outils import balaye, courbe  # noqa: E402

F = np.float32
DOS = .56  # hauteur du dos, plumes comprises, sous les pieds du cavalier

# ---- articulations ----
EPAULE, COUDE, POIGNET, MAIN = (np.array(v) for v in ((.46, .27, .52), (1.32, .33, .24), (2.24, .38, .62), (2.96, .39, .44)))
COU0, COU1, TETE = np.array([0, .16, .88]), np.array([0, .42, 1.26]), np.array([0, .66, 1.62])
HANCHE, CHEVILLE, PIED = np.array([.27, -.30, -.34]), np.array([.29, -.84, -.42]), np.array([.29, -1.24, -.34])
OEIL, R_OEIL = np.array([.212, .840, 2.005]), .110
REGARD = np.array([.70, .02, .71])
REGARD = REGARD / np.linalg.norm(REGARD)

OS = [("racine", None, (0, 0, 0)), ("corps", "racine", (0, 0, 0)), ("cou1", "corps", COU0), ("cou2", "cou1", COU1), ("tete", "cou2", TETE),
      ("bec", "tete", (0, .70, 2.02)), ("queue", "corps", (0, .12, -1.10))]
for _c, _s in (("G", 1), ("D", -1)):
    _m = (_s, 1, 1)
    OS += [("bras_" + _c, "corps", EPAULE * _m), ("avant_" + _c, "bras_" + _c, COUDE * _m), ("main_" + _c, "avant_" + _c, POIGNET * _m),
           ("doigts_" + _c, "main_" + _c, (np.array([3.30, .40, .16])) * _m), ("bouts_" + _c, "doigts_" + _c, (np.array([3.85, .42, -.02])) * _m),
           ("queue_" + _c, "queue", (.05 * _s, .12, -1.16)), ("paupiere_" + _c, "tete", OEIL * _m),
           ("cuisse_" + _c, "corps", HANCHE * _m), ("tarse_" + _c, "cuisse_" + _c, CHEVILLE * _m), ("serre_" + _c, "tarse_" + _c, PIED * _m)]
NOMS = [o[0] for o in OS]


def _os(a, b, larg, ep, k):
    """Volume aplati d'un os de l'aile, de a à b."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    u = (b - a) / np.linalg.norm(b - a)
    v = np.array([0, 1., 0]) - u * u[1]
    v /= np.linalg.norm(v)
    return ("e", (a + b) / 2, (np.linalg.norm(b - a) / 2 + .13, ep, larg), k, np.stack([u, v, np.cross(u, v)], 1))


CORPS = [
    ("s", (0, -.06, .42), (.58, .55, .80), 2.15, .05),     # poitrail
    ("s", (0, -.02, -.32), (.50, .47, .86), 2.2, .30),     # ventre et reins
    ("e", (0, .08, -1.02), (.27, .19, .42), .25),          # croupion
    ("s", (0, .20, .12), (.44, .29, .80), 2.6, .20),       # dos large et plat
    ("e", (0, -.30, .62), (.36, .36, .46), .20),           # bréchet
]
COU = [("t", [(0, .02, .78, .50), (0, .34, 1.20, .400), (0, .62, 1.56, .335)], .26)]
CRANE = [
    ("e", (0, .800, 1.760), (.325, .300, .390), .12),      # crâne
    ("e", (0, .880, 1.920), (.250, .180, .270), .08),      # front
    ("e", (.130, .690, 1.880), (.200, .190, .270), .08),   # joue
    ("e", (0, .755, 2.100), (.165, .165, .180), .10),      # avant du visage, sous la cire
    ("e", (0, .600, 1.830), (.200, .160, .260), .10),      # gorge
    ("t", [(.085, .905, 2.185, .026), (.190, .950, 2.130, .046), (.292, .962, 2.010, .052), (.335, .925, 1.860, .036), (.320, .870, 1.720, .022)], .035),  # arcade
]
ORBITE = [("-e", OEIL + REGARD * .030, (.112, .102, .112), .018)]
AILES = [_os(EPAULE - (.10, 0, 0), COUDE, .270, .175, .24), _os(COUDE, POIGNET, .215, .138, .12), _os(POIGNET, MAIN, .165, .098, .09),
         ("e", POIGNET + (.03, 0, .07), (.20, .095, .13), .09)]
CUISSES = [("t", [(.26, -.24, -.30, .270), (.285, -.56, -.36, .185), (.29, -.80, -.415, .095)], .14)]
FORMES = CORPS + COU + CRANE + ORBITE + AILES + CUISSES
BAS, HAUT, PAS = (0, -1.02, -1.58), (3.24, 1.24, 2.42), .0135


# ---- pièces lisses (points, faces) ----
def creux(formes, bas, haut, pas):
    p, q = ch.maille(formes, bas, haut, pas)
    return np.asarray(p, float), [tuple(int(k) for k in f) for f in q]


BEC_H = [("t", [(0, .796, 2.120, .128, .142), (0, .790, 2.280, .106, .126), (0, .752, 2.430, .076, .100), (0, .670, 2.535, .046, .066), (0, .560, 2.570, .025, .038), (0, .468, 2.556, .010, .014), (0, .430, 2.540, .003, .004)], .02),
         ("e", (0, .835, 2.180), (.125, .120, .130), .04),                                  # cire, un peu bombée
         ("-e", (.108, .838, 2.262), (.020, .021, .034), .010, rot(.35, .15)),              # narine
         ("-t", [(.0, .640, 2.05, .062), (.0, .634, 2.30, .060), (0, .600, 2.44, .040)], .015)]  # place de la mandibule
BEC_B = [("t", [(0, .690, 2.060, .118, .066), (0, .672, 2.240, .094, .058), (0, .648, 2.370, .062, .042), (0, .640, 2.452, .024, .022)], .02)]


def bec_haut():
    return creux(BEC_H, (0, .40, 1.96), (.22, 1.02, 2.66), .0048)


def bec_bas():
    return creux(BEC_B, (0, .56, 1.96), (.20, .80, 2.52), .0052)


def sphere(c, r, axe, n=28, m=18, ouvert=np.pi):
    """Bille d'axe donné (le pôle regarde devant) ; ouvert : angle couvert depuis le pôle."""
    w = np.asarray(axe, float)
    w = w / np.linalg.norm(w)
    u = np.cross([0, 1., 0] if abs(w[1]) < .9 else [1., 0, 0], w)
    u /= np.linalg.norm(u)
    v = np.cross(w, u)
    pts, f = [c + w * r], []
    for i in range(1, m + 1):
        t = ouvert * i / m
        for j in range(n):
            a = 2 * np.pi * j / n
            pts.append(c + r * (np.cos(t) * w + np.sin(t) * (np.cos(a) * u + np.sin(a) * v)))
    for j in range(n):
        f.append((0, 1 + j, 1 + (j + 1) % n))
        for i in range(m - 1):
            a, b = 1 + i * n, 1 + (i + 1) * n
            f.append((a + j, b + j, b + (j + 1) % n, a + (j + 1) % n))
    return np.array(pts), f


def oeil():
    return sphere(OEIL, R_OEIL, REGARD, 28, 16, np.pi * .72)


def paupiere():
    """Coque au-dessus de l'œil ; elle descend en tournant autour de l'axe en travers du regard."""
    haut = np.array([0, 1., 0]) - REGARD * REGARD[1]
    haut /= np.linalg.norm(haut)
    return sphere(OEIL, R_OEIL * 1.045, haut * .62 - REGARD * .78, 24, 8, np.pi * .40)


# doigts : trois devant, un derrière ; chacun une courbe (points) et ses rayons ; la griffe la prolonge
def _doigt(lacet, l, r, arriere=False):
    c, s = np.sin(lacet), np.cos(lacet)
    d = np.array([[0, .010, .02], [0, .020, .34], [0, .006, .70], [0, -.004, 1.0]]) if not arriere else np.array([[0, .012, .02], [0, .018, .45], [0, .0, 1.0]])
    p = np.stack([PIED[0] + d[:, 2] * l * c, PIED[1] + d[:, 1] * 1.6, PIED[2] + d[:, 2] * l * s], 1)
    p = courbe(p, 26)
    t = np.linspace(0, 1, 26)
    ray = r * (1.05 - .30 * t) * (1 + .085 * np.cos(t * 2 * np.pi * 3.0))  # coussinets
    bout, u = p[-1], np.array([c, 0, s])
    g = courbe(np.array([bout - u * .02, bout + u * .050 + (0, .022, 0), bout + u * .110 + (0, -.006, 0), bout + u * .138 + (0, -.062, 0)]), 18)
    rg = np.interp(np.linspace(0, 1, 18), [0, .3, .75, 1], [r * .62, r * .60, r * .34, .003])
    return (p, ray), (g, rg)


DOIGTS = [_doigt(.50, .30, .046), _doigt(.04, .35, .049), _doigt(-.44, .30, .046), _doigt(np.pi - .12, .20, .044, True)]


def assemble(l):
    v, f, o = [], [], 0
    for a, b in l:
        v.append(a)
        f += [tuple(i + o for i in t) for t in b]
        o += len(a)
    return np.concatenate(v), f


def pattes():
    p = courbe(np.array([CHEVILLE + (0, .10, .01), CHEVILLE, CHEVILLE * .5 + PIED * .5 + (0, 0, -.012), PIED + (0, .015, 0)]), 26)
    t = np.linspace(0, 1, 26)
    l = [balaye(p, .066 - .014 * np.sin(t * np.pi) + .010 * t, 16, haut=(0, 0, 1))]
    l.append(sphere(PIED + (0, .010, .012), .068, (0, 1., 0), 16, 10))
    l += [balaye(q, r, 12) for (q, r), _ in DOIGTS]
    return assemble(l)


def griffes():
    return assemble([balaye(q, r, 10) for _, (q, r) in DOIGTS])


# ---- poids ----
def _norme(w):
    m = np.stack([w[n] for n in NOMS], 1)
    s = np.sort(m, 1)[:, -4][:, None]
    m = np.where(m >= np.maximum(s, .004), m, 0)
    return m / np.maximum(m.sum(1), 1e-6)[:, None]


def plis_aile(q):
    """Part de l'avant-bras et de la main, avec un pli large au coude et au poignet."""
    return lisse(COUDE[0] - .24, COUDE[0] + .24, q[:, 0]), lisse(POIGNET[0] - .20, POIGNET[0] + .20, q[:, 0])


def poids_peau(p):
    """Poids des points p de la peau (n×3)."""
    w = {n: np.zeros(len(p), F) for n in NOMS}
    x, y, z = p.T
    ax = np.abs(x)
    q = np.stack([ax, y, z], 1)
    # cou : trois articulations le long de son axe
    a = TETE - COU0
    s = (p - COU0) @ (a / np.linalg.norm(a))
    k1, k2, k3 = lisse(-.20, .22, s), lisse(.22, .62, s), lisse(.68, 1.02, s)
    k1 = k1 * (ax < .62)
    w["cou1"], w["cou2"], w["tete"] = k1 * (1 - k2), k1 * k2 * (1 - k3), k1 * k2 * k3
    reste = 1 - k1
    # queue
    t = lisse(-.92, -1.22, z) * reste
    w["queue"] = t
    reste = reste - t
    # aile : le long des os, de l'épaule à la main
    ai = lisse(.40, .74, ax) * lisse(-.10, .12, y) * lisse(-.35, .0, z)
    ai = np.where(ax > .80, 1, ai) * (z > -.6) * reste
    b1, b2 = plis_aile(q)
    b3 = lisse(3.0, 3.3, ax)
    cotes = (("G", x >= 0), ("D", x < 0))
    for c, g in cotes:
        k = ai * g
        w["bras_" + c], w["avant_" + c], w["main_" + c], w["doigts_" + c] = k * (1 - b1), k * b1 * (1 - b2), k * b1 * b2 * (1 - b3), k * b1 * b2 * b3
    reste = reste - ai
    # cuisse, puis bas de la culotte
    r = np.hypot((ax - .28) / .30, (z + .36) / .36)
    m = lisse(-.30, -.62, y) * lisse(1.25, .70, r) * reste
    bas = lisse(-.76, -.90, y)
    for c, g in cotes:
        w["cuisse_" + c], w["tarse_" + c] = m * (1 - bas) * g, m * bas * g
    w["corps"] = np.maximum(reste - m, 0)
    return _norme(w)


def rigide(n, nom):
    m = np.zeros((n, len(NOMS)), F)
    m[:, NOMS.index(nom)] = 1
    return m


def poids_patte(p, c="G"):
    m = np.zeros((len(p), len(NOMS)), F)
    k = lisse(PIED[1] + .075, PIED[1] + .025, p[:, 1])
    m[:, NOMS.index("tarse_" + c)], m[:, NOMS.index("serre_" + c)] = 1 - k, k
    return m
