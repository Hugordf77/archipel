"""Vache : volumes du corps. Les grandes formes sont celles de la vache d'origine, au chiffre près (src/models/animaux/vache, relevées sur
reference.png) : corps rond, grosse tête, gros mufle, pattes courtes. Les petites la rendent crédible sans la maigrir : pointes de
hanche et d'épaule à peine marquées, joues, paupières, babines, genoux, jarrets, tendons, boulets, plis doux du cou."""
import numpy as np

from champ import champ, lisse, rot

ROND = [
    ("s", (0, .572, -.03), (.238, .283, .44), 2.15, .02),     # tonneau
    ("s", (0, .600, -.29), (.238, .232, .215), 2.5, .08),     # croupe
    ("s", (0, .625, .21), (.222, .235, .21), 2.3, .08),       # épaules et garrot
    ("s", (0, .480, .29), (.165, .180, .16), 2.1, .07),       # poitrail
    ("s", (0, .455, -.04), (.215, .165, .30), 2.1, .09),      # ventre
    ("s", (.130, .490, -.30), (.110, .200, .19), 2.6, .10),   # cuisse
    ("s", (.130, .480, .25), (.100, .190, .155), 2.6, .10),   # avant-bras
]
MODELE = [
    ("e", (.140, .795, -.300), (.045, .026, .055), .070, rot(.1, .2)),  # pointe de la hanche
    ("e", (.075, .715, -.470), (.040, .050, .018), .060),               # pointe de la fesse
    ("e", (.150, .640, .225), (.075, .165, .100), .070, rot(-.22)),     # épaule
    ("e", (0, .845, .215), (.070, .034, .110), .070),                   # garrot
    ("e", (.158, .470, -.215), (.058, .085, .060), .070),               # grasset
    ("e", (0, .425, .365), (.070, .090, .080), .070),                   # bréchet
]
COU = [
    ("t", [(0, .640, .190, .165, .180), (0, .760, .335, .155, .172), (0, .880, .455, .142, .150)], .070),
    ("t", [(0, .660, .490, .030, .030), (0, .560, .480, .026, .046), (0, .440, .425, .034, .050)], .075),  # fanon, petit et rond
]
AVANT = [
    ("t", [(.130, .500, .270, .080), (.130, .380, .274, .071), (.130, .285, .280, .057)], .050),
    ("e", (.130, .204, .286), (.056, .052, .058), .030),                                         # genou
    ("t", [(.130, .190, .282, .047), (.130, .125, .280, .0445)], .026),                          # canon
    ("t", [(.130, .180, .254, .016), (.130, .105, .252, .019)], .026),                           # tendon
    ("e", (.130, .086, .284), (.051, .040, .053), .028),                                         # boulet
    ("t", [(.130, .072, .290, .043), (.130, .044, .300, .045)], .024),                           # paturon
]
ARRIERE = [
    ("t", [(.130, .500, -.330, .085), (.130, .370, -.345, .073), (.130, .280, -.368, .056)], .050),
    ("t", [(.130, .400, -.420, .030), (.130, .290, -.428, .019)], .045),                         # corde du jarret
    ("e", (.130, .212, -.394), (.049, .056, .056), .030),                                        # jarret
    ("e", (.130, .238, -.434), (.024, .026, .022), .030),                                        # sa pointe
    ("t", [(.130, .195, -.386, .046), (.130, .125, -.368, .0445)], .026),
    ("t", [(.130, .180, -.412, .016), (.130, .105, -.392, .019)], .026),
    ("e", (.130, .086, -.356), (.051, .040, .053), .028),
    ("t", [(.130, .072, -.348, .043), (.130, .044, -.338, .045)], .024),
]
PIS = [
    ("e", (0, .315, -.180), (.120, .092, .128), .045),
    ("e", (.052, .248, -.128), (.066, .064, .066), .032),
    ("e", (.052, .248, -.232), (.066, .064, .066), .032),
    ("t", [(.056, .200, -.126, .0185), (.061, .148, -.121, .0140)], .016),
    ("t", [(.056, .200, -.234, .0185), (.061, .148, -.239, .0140)], .016),
]
TETE = [
    ("s", (0, .912, .480), (.150, .152, .152), 2.1, .050),    # crâne rond
    ("s", (0, .880, .555), (.125, .110, .100), 2.2, .060),    # front et chanfrein
    ("s", (0, .812, .625), (.116, .090, .102), 2.4, .060),    # mufle
    ("e", (0, .775, .530), (.085, .055, .120), .050),         # mâchoire
    ("e", (.080, .830, .520), (.075, .075, .100), .050),      # joue
    ("e", (0, 1.045, .455), (.060, .030, .050), .045),        # chignon
    ("e", (.050, .838, .682), (.040, .040, .042), .030),      # aile du naseau
    ("e", (.066, .772, .660), (.044, .034, .058), .028),      # babine
    ("e", (0, .742, .640), (.062, .030, .066), .024),         # menton
    ("e", (.098, .972, .575), (.045, .022, .040), .034, rot(.4, .5, -.25)),  # arcade
    ("e", (.108, .908, .580), (.040, .026, .040), .030, rot(.3, .5)),        # pommette sous l'œil
]


def sur(formes, c, d):
    """Point de la peau et normale, vus de c dans la direction d."""
    c, d = np.asarray(c, float), np.asarray(d, float)
    d = d / np.linalg.norm(d)
    r = np.linspace(.03, .35, 1600)
    f = champ((c + d * r[:, None]).astype(np.float32), formes)
    p = c + d * r[np.flatnonzero(f < 0)[-1]]
    e = .003
    n = np.array([np.diff(champ(np.array([p - e * u, p + e * u], np.float32), formes))[0] for u in np.eye(3)])
    return p, n / np.linalg.norm(n)


CT = np.array([0, .88, .52])  # centre de la tête
# œil : bille à fleur de peau, là où l'original pose sa perle ; paupières posées dessus après l'avoir creusé
RAYON = .0315
_p, _n = sur(TETE, CT, np.array([.100, .940, .572]) - CT)
OEIL = _p - _n * RAYON * .60
REGARD = _n + np.array([0, -.10, .10])
REGARD /= np.linalg.norm(REGARD)
HAUT_OEIL = np.array([0, 1, 0]) - REGARD[1] * REGARD
HAUT_OEIL /= np.linalg.norm(HAUT_OEIL)
DEHORS = np.cross(HAUT_OEIL, REGARD)  # vers la tempe


CADRE = np.stack([DEHORS, HAUT_OEIL, REGARD], 1)
OUV, LARGE = .66, 1.02  # demi-ouverture des paupières et demi-largeur (rad)


def paupiere(ouv, epais, n=13, r=1.07):
    """Bord d'une paupière sur la bille ; ouv : hauteur de l'arc (rad, + : haute)."""
    pts = []
    for i in range(n):
        a = -1 + 2 * i / (n - 1)
        th, ph = a * LARGE, ouv * (1 - abs(a) ** 2.1) + .05 * a
        d = REGARD * np.cos(th) * np.cos(ph) + DEHORS * np.sin(th) * np.cos(ph) + HAUT_OEIL * np.sin(ph)
        pts.append((*(OEIL + d * RAYON * r).tolist(), epais * (1 - .35 * abs(a) ** 3)))
    return pts


REGARD_FORMES = [
    ("e", tuple(OEIL), (RAYON * 1.16,) * 3, .022),                                          # paupières pleines, sur la bille
    ("e", tuple(OEIL + HAUT_OEIL * .020 + REGARD * .012), (.034, .012, .020), .020, CADRE),   # pli de la paupière haute
    ("-e", tuple(OEIL + REGARD * RAYON * 1.02), (RAYON * .90, RAYON * .63, RAYON * .62), .006, CADRE),  # fente de l'œil
    ("-e", tuple(OEIL), (RAYON * .985,) * 3, .001),
    ("t", paupiere(.70, .0040), .005),
    ("t", paupiere(-.66, .0034), .005),
]
# bouche : ligne à fleur de peau sous le mufle, un peu relevée aux coins (l'air content de la planche)
BOUCHE = []
for _x, _y, _z in ((0, .770, .73), (.025, .766, .73), (.050, .764, .72), (.075, .768, .70), (.095, .779, .67), (.107, .795, .64), (.112, .812, .62)):
    _q, _m = sur(TETE, (0, .80, .60), np.array([_x, _y, _z]) - (0, .80, .60))
    BOUCHE.append((*(_q + _m * .0005).tolist(), .0042 - .012 * max(0, _x - .09)))
CREUX = [
    ("-e", (.0510, .8330, .7255), (.0150, .0235, .024), .012, rot(.15, .30, -.50)),  # naseau
    ("-e", (.0670, .8470, .7180), (.0070, .0080, .022), .010, rot(.1, .60, 0)),      # sa virgule vers le dehors
    ("-t", BOUCHE, .012),
    ("-t", [(0, .8420, .7330, .0026), (0, .7680, .7300, .0032)], .012),              # sillon du mufle
]
OREILLE_R = rot(-.30, .42, -.20)


def oreille(c, r, k, signe="e"):
    return (signe, c, r, k, OREILLE_R)


OREILLES = [
    ("t", [(.120, .962, .445, .034), (.165, .957, .438, .030)], .030),
    oreille((.222, .950, .425), (.088, .052, .021), .022),
    oreille((.228, .950, .443), (.066, .035, .017), .012, "-e"),
]
QUEUE = [("t", [(0, .760, -.440, .042), (0, .770, -.500, .034), (0, .715, -.548, .027), (0, .610, -.590, .0225), (0, .510, -.616, .0200), (0, .430, -.628, .0180)], .030)]

FORMES = ROND + MODELE + COU + AVANT + ARRIERE + PIS + TETE + OREILLES + REGARD_FORMES + CREUX + QUEUE


def bosse(p, c, r):
    return np.exp(-(((p - np.array(c, np.float32)) / np.array(r, np.float32)) ** 2).sum(1))


def deforme(p):
    """Modelé doux, ajouté à la distance (+ : creux) : flanc, derrière l'épaule, plis du cou et de l'aine, rides du mufle."""
    q = np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1)
    x, y, z = q.T
    f = .013 * bosse(q, (.225, .690, -.170), (.09, .070, .050))    # creux du flanc
    f += .010 * bosse(q, (.225, .560, .095), (.10, .170, .050))    # derrière l'épaule
    f += .007 * bosse(q, (.170, .770, -.395), (.06, .040, .050))   # entre hanche et fesse
    f += .009 * bosse(q, (.215, .400, -.130), (.08, .070, .035))   # pli de l'aine
    m = lisse(.36, .42, z) * lisse(.50, .46, z) * lisse(.52, .62, y) * lisse(.88, .76, y)
    f += m * .0020 * np.sin((z * .85 + y * .5 + .010 * np.sin(y * 26)) * 2 * np.pi / .046)
    # rides fines entre les naseaux et au-dessus du mufle
    m = lisse(.085, .04, x) * lisse(.868, .880, y) * lisse(.915, .895, y) * lisse(.60, .63, z)
    f += m * .0011 * np.sin((y + .25 * x) * 2 * np.pi / .013)
    return f


BAS, HAUT = (-.33, .02, -.68), (.33, 1.12, .78)
