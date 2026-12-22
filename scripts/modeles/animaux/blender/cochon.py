"""Cochon (ANI-029) : nouvelle bête, dans la famille de la vache et du mouton, franchement cartoon (demande de l'utilisateur) : corps en
boule, très grosse tête ronde, gros yeux, joues rebondies, groin en bouton, oreilles épaisses à pointe pliée, pattes courtes et simples,
queue en tire-bouchon, collier bleu et cloche. Aucun pli de peau : tout est rond et lisse."""
import numpy as np

from champ import lisse, rot
from outils import Collier, Oeil, assemble, balaye, courbe, sabot_petit, sur

F = np.float32
NOM, PEAU, PAS = "cochon", 13500, .0024
COL, NECK = np.array([0, .455, .205]), 1.12
AXE = np.array([0, np.cos(NECK), np.sin(NECK)])
TAILLE_COLLIER = .90
CORPS = [
    ("s", (0, .400, -.060), (.248, .240, .325), 2.1, .02),    # boule du corps
    ("s", (0, .395, -.215), (.225, .218, .180), 2.1, .10),    # croupe
    ("s", (0, .420, .110), (.205, .205, .160), 2.1, .10),     # épaules
    ("s", (.115, .290, -.205), (.100, .125, .120), 2.1, .09), # jambon
    ("s", (.112, .290, .115), (.088, .115, .100), 2.1, .09),  # épaule
]
COU = [("t", [(0, .440, .130, .175, .175), (0, .490, .260, .160, .160)], .08)]
TETE = [
    ("s", (0, .560, .335), (.200, .185, .172), 2.05, .05),    # grosse tête ronde
    ("s", (0, .505, .420), (.150, .115, .105), 2.1, .08),     # bas du visage
    ("e", (.118, .478, .395), (.082, .076, .085), .055),      # joue rebondie
    ("t", [(0, .512, .470, .082), (0, .508, .525, .069)], .045),                     # boutoir, tout court
    ("s", (0, .508, .545), (.0840, .0690, .0260), 2.35, .010, rot(-.12)),            # groin en bouton
    ("e", (0, .418, .440), (.062, .036, .060), .045),         # menton
]
CT = np.array([0, .54, .36])
OEIL = Oeil(TETE, CT, (.112, .598, .490), .0370, .98, .90, .46, 1.08)
BOUCHE = []
for _x, _y, _z in ((0, .440, .53), (.026, .436, .53), (.052, .438, .52), (.078, .448, .50), (.100, .464, .485), (.114, .482, .475)):
    _q, _m = sur(TETE, (0, .47, .38), np.array([_x, _y, _z]) - (0, .47, .38))
    BOUCHE.append((*(_q + _m * .0004).tolist(), .0052 - .016 * max(0, _x - .08)))
CREUX = [("-e", (.0300, .5100, .5760), (.0125, .0205, .024), .008, rot(-.12, 0, -.16)), ("-t", BOUCHE, .012)]


def _oreille():
    """Oreille épaisse en triangle : dressée vers le dehors, la pointe pliée en avant."""
    pts = [(.108, .690, .335), (.142, .752, .328), (.170, .800, .340), (.190, .822, .372), (.198, .810, .408), (.199, .780, .428)]
    larg = [.066, .072, .062, .046, .030, .014]
    s = np.linspace(0, 5, 40)
    pts = np.concatenate([courbe(np.array(pts), 40), np.interp(s, range(6), larg)[:, None]], 1)
    t = np.gradient(pts[:, :3], axis=0)
    f, h = [], []
    for i, ((x, y, z, l), v) in enumerate(zip(pts, t)):
        v = v / np.linalg.norm(v)
        a = np.array([.90, -.10, -.35])  # en travers de l'oreille
        a = a - v * (a @ v)
        a /= np.linalg.norm(a)
        n = np.cross(a, v)
        n = n if i == 0 and n[2] > 0 or i and n @ m > 0 else -n   # face creuse, vers l'avant puis vers le bas
        m = n
        R = np.stack([a, v, n], 1)
        e = .0205 * min(1, .55 + l / .09)
        f.append(("e", (x, y, z), (l, .018, e), .010, R))
        h.append(("-e", tuple(np.array([x, y, z]) + n * e), (l * .66, .018, e * .62), .006, R))
    return f, h[6:-5]


OREILLES, CONQUES = _oreille()
AVANT = [
    ("t", [(.112, .300, .120, .078), (.112, .150, .124, .060)], .05),
    ("t", [(.112, .150, .124, .060), (.112, .045, .128, .054)], .02),
]
ARRIERE = [
    ("t", [(.115, .300, -.215, .088), (.115, .160, -.232, .064)], .05),
    ("t", [(.115, .160, -.232, .064), (.115, .045, -.226, .054)], .02),
]
FORMES = CORPS + COU + AVANT + ARRIERE + TETE + OREILLES + CONQUES + OEIL.formes + CREUX
BAS, HAUT = (-.32, .015, -.45), (.32, .90, .64)
deforme = None


def en_tete(p):
    return np.where(p[:, 2] > .06, (p - COL) @ AXE, -1)


def queue():
    """Tire-bouchon : un tour et demi, qui s'affine."""
    t = np.linspace(0, 1, 64)
    a = t * 2 * np.pi * 1.6
    r = .044 * lisse(0, .30, t) * (1 - .30 * t)
    p = np.stack([r * np.sin(a), .490 + r * (1 - np.cos(a)) * .9 - .012 * t, -.370 - .125 * t - .010 * np.sin(a)], 1)
    return balaye(p, .0205 - .0120 * t ** 1.4, 14)


def pieces():
    r = Collier(COL, AXE, CORPS + COU + TETE, TAILLE_COLLIER, .0015).pieces()
    pieds = [(-.112, .130), (.112, .130), (-.115, -.224), (.115, -.224)]
    r["sabots"] = (*assemble([sabot_petit(x, z, 1.0) for x, z in pieds]), "sabot")
    r["queue"] = (*queue(), "tache")
    return r


PIECES = dict(collier=(1000, 1.0), boucle=(400, .8), cloche=(1200, .9), sabots=(2200, .8), queue=(700, .9))
VUES = dict(profil=((3.7, 0, .60), (0, .02, .42)), face=((0, -3.5, .66), (0, 0, .43)), trois_quarts=((2.0, -2.8, 1.0), (0, -.02, .41)), dos=((1.4, 3.0, 1.05), (0, 0, .40)),
            tete=((.95, -2.1, .85), (0, -.36, .59)), tete_profil=((2.1, -.36, .68), (0, -.36, .59)))


# os (articulations), plages de poids du cou (le long de AXE, 0 au collier), mâchoire, pattes et queue ; lus par jeu.py
OS = [("racine", None, (0, 0, 0)), ("corps", "racine", (0, .40, -.05)), ("cou1", "corps", (0, .430, .060)), ("cou2", "cou1", (0, .460, .180)),
      ("tete", "cou2", (0, .500, .260)), ("machoire", "tete", (0, .470, .360)), ("queue1", "corps", (0, .490, -.370)), ("queue2", "queue1", (0, .500, -.430))]
COTE = dict(oreille=(.115, .700, .335), epaule=(.112, .300, .120), genou=(.112, .150, .124), pied_av=(.112, .060, .127), hanche=(.115, .300, -.215), jarret=(.115, .160, -.232), pied_ar=(.115, .060, -.227))
CRANE = TETE + COU
POIDS = dict(cou=((-.160, -.060), (-.070, -.015), (.025, .090)), pattes=(.112, .122, -.226, .34, .20, .16), machoire=(.40, .46), queue=(-.400, -.450))
