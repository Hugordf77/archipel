"""Mouton (ANI-001) : volumes d'après sa planche (src/models/animaux/mouton/reference.png) et ses cotes en jeu : toison en grosses boules
molles, tête laineuse, visage rose lisse, petites pattes droites, collier bleu et cloche. En plus : boucles de laine, paupières, naseaux
en virgule, genoux, jarrets et onglons fendus."""
import numpy as np

from champ import bruit, champ, lisse, rot
from outils import Collier, Oeil, assemble, ergot_petit, sabot_petit, semis, sur

F = np.float32
NOM, PEAU, PAS = "mouton", 15000, .0022
COL, NECK = np.array([0, .605, .240]), .66
AXE = np.array([0, np.cos(NECK), np.sin(NECK)])
TAILLE_COLLIER = .74
CORPS = [
    ("s", (0, .455, -.065), (.205, .212, .375), 2.3, .02),    # tonneau
    ("s", (0, .465, .170), (.180, .190, .165), 2.1, .09),     # poitrail
    ("s", (0, .445, -.270), (.195, .195, .165), 2.3, .08),    # croupe
]
COU = [("t", [(0, .500, .150, .150), (0, .610, .240, .118), (0, .705, .295, .112)], .05)]
BONNET = [("s", (0, .764, .306), (.126, .102, .122), 2.1, .05), ("s", (0, .690, .275), (.122, .110, .095), 2.1, .05)]
QUEUE = [("e", (0, .515, -.455), (.034, .050, .036), .02), ("e", (0, .455, -.478), (.036, .055, .034), .03)]


def _face(p):
    """Visage et dessous de la gorge : pas de laine."""
    return ((p[:, 0] / .108) ** 2 + ((p[:, 1] - .688) / .105) ** 2 < 1) & (p[:, 2] > .33)


def _boules(formes, pas, r, garde, graine):
    p, n = semis(formes, pas, garde, graine)
    alea = np.random.default_rng(graine).uniform(.88, 1.14, len(p))
    return [("e", tuple((q - m * r * k * .52).tolist()), (r * k,) * 3, r * .42) for q, m, k in zip(p, n, alea)]


BOULES = _boules(CORPS + COU, .092, .056, lambda p, n: (n[:, 1] > -.86) & ((p - COL) @ AXE < -.042), 1)
BOULES += _boules(BONNET, .066, .041, lambda p, n: ((p - COL) @ AXE > .050) & ~_face(p), 2)
BOULES += _boules(QUEUE, .044, .026, lambda p, n: p[:, 2] < -.445, 3)
# frange : boucles serrées autour du visage, du front aux joues
FRANGE = [("e", (0, .815, .418), (.036,) * 3, .012), ("e", (.050, .806, .412), (.035,) * 3, .012), ("e", (.092, .776, .392), (.034,) * 3, .012),
          ("e", (.113, .728, .352), (.032,) * 3, .012), ("e", (.116, .676, .338), (.032,) * 3, .012), ("e", (.102, .626, .335), (.031,) * 3, .012)]
LAINE = CORPS + COU + BONNET + QUEUE + BOULES + FRANGE

TETE = [
    ("s", (0, .694, .372), (.112, .122, .108), 2.1, .02),     # visage
    ("s", (0, .640, .440), (.064, .058, .066), 2.2, .06),     # museau
    ("e", (.056, .652, .402), (.046, .050, .056), .040),      # joue
    ("e", (0, .602, .425), (.044, .026, .048), .030),         # menton
    ("e", (0, .668, .478), (.030, .022, .026), .022),         # bout du nez
]
CT = np.array([0, .69, .38])
OEIL = Oeil(TETE, CT, (.079, .712, .440), .0235, .92, .84, .50)
BOUCHE = []
for _x, _y, _z in ((0, .622, .53), (.012, .616, .53), (.026, .616, .52), (.040, .622, .50), (.050, .631, .48)):
    _q, _m = sur(TETE, (0, .640, .42), np.array([_x, _y, _z]) - (0, .640, .42))
    BOUCHE.append((*(_q + _m * .0004).tolist(), .0028 - .02 * max(0, _x - .035)))
_nez = [sur(TETE, (0, .655, .43), np.array(q) - (0, .655, .43))[0] for q in ((.0085, .655, .52), (.0165, .664, .515), (.0215, .674, .505))]
NARINES = [(*q.tolist(), r) for q, r in zip(_nez, (.0030, .0040, .0026))]
_sil = [sur(TETE, (0, .645, .43), np.array(q) - (0, .645, .43))[0] for q in ((0, .650, .53), (0, .636, .53), (0, .622, .53))]
CREUX = [("-t", NARINES, .005), ("-t", BOUCHE, .007), ("-t", [(*q.tolist(), .0018) for q in _sil], .006)]
OREILLE_R = rot(-.12, .30, -.22)
PAVILLON = (.212, .703, .326)
OREILLES = [
    ("t", [(.105, .728, .315, .024), (.150, .716, .318, .021)], .02),
    ("e", (.202, .706, .314), (.074, .037, .0165), .016, OREILLE_R),
    ("-e", PAVILLON, (.054, .024, .012), .008, OREILLE_R),
]
AVANT = [
    ("t", [(.100, .420, .150, .058), (.100, .285, .150, .050)], .03),
    ("t", [(.100, .285, .150, .049), (.100, .190, .153, .043)], .02),
    ("e", (.100, .168, .155), (.043, .036, .044), .020),
    ("t", [(.100, .155, .152, .0385), (.100, .085, .150, .0365)], .018),
    ("e", (.100, .066, .151), (.040, .028, .042), .018),
    ("t", [(.100, .060, .152, .036), (.100, .036, .157, .038)], .016),
]
ARRIERE = [
    ("t", [(.100, .420, -.295, .068), (.100, .290, -.305, .054)], .03),
    ("t", [(.100, .290, -.305, .052), (.100, .195, -.334, .042)], .02),
    ("e", (.100, .172, -.342), (.040, .038, .042), .020),
    ("e", (.100, .186, -.372), (.018, .018, .015), .018),
    ("t", [(.100, .160, -.338, .038), (.100, .085, -.322, .0365)], .018),
    ("e", (.100, .066, -.318), (.040, .028, .042), .018),
    ("t", [(.100, .060, -.315, .036), (.100, .036, -.309, .038)], .016),
]
NU = AVANT + ARRIERE + TETE + OREILLES + OEIL.formes + CREUX
# laine et peau à part : raccord net, à peine fondu
FORMES = [("g", LAINE, .001), ("g", NU, .005)]
BAS, HAUT = (-.33, .015, -.58), (.33, .95, .57)
deforme = None


def part_laine(p):
    """1 dans la toison, 0 sur la peau nue ; p en n×3, des deux côtés."""
    q = np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1).astype(F)
    a, b = champ(q, LAINE), champ(q, AVANT + ARRIERE + TETE + OREILLES + OEIL.formes[:2])
    return lisse(-.003, .003, b - a)


def en_tete(p):
    return np.where(p[:, 2] > .08, (p - COL) @ AXE, -1)


def pieces():
    r = Collier(COL, AXE, LAINE, TAILLE_COLLIER, .002, evase=.005).pieces()
    pieds = [(-.100, .158), (.100, .158), (-.100, -.308), (.100, -.308)]
    r["sabots"] = (*assemble([sabot_petit(x, z, .80) for x, z in pieds] + [ergot_petit(s, x, z - .038, .80) for x, z in pieds for s in (-1, 1)]), "sabot")
    return r


PIECES = dict(collier=(1000, 1.0), boucle=(400, .8), cloche=(1200, .9), sabots=(2200, .8))
VUES = dict(profil=((3.9, 0, .62), (0, 0, .44)), face=((0, -3.6, .66), (0, 0, .47)), trois_quarts=((2.1, -2.9, 1.0), (0, -.02, .44)), dos=((1.4, 3.2, 1.1), (0, 0, .43)),
            tete=((.85, -1.75, .85), (0, -.38, .70)), tete_profil=((1.7, -.36, .74), (0, -.36, .70)))


# ---- laine : projection de la matière faite brin par brin (laine.py), la même ici et dans le jeu (materials.js, COQUES) ----
CARRE = .110  # côté du carré de laine (m)


def projection(p, n):
    """Plan de projection de chaque point (axe le plus de face, limite brouillée) : coordonnées dans le carré, en côtés."""
    w = np.abs(n) + .20 * np.stack([np.sin(p[:, 1] * 61 + p[:, 2] * 47), np.sin(p[:, 2] * 53 + p[:, 0] * 71), np.sin(p[:, 0] * 67 + p[:, 1] * 43)], 1)
    k = np.argmax(w, axis=1)
    u = np.choose(k, [p[:, 2], p[:, 0], p[:, 0]])
    v = np.choose(k, [p[:, 1], p[:, 2], p[:, 1]])
    return np.stack([u, v], 1) / CARRE


def longueur(p):
    """Longueur du poil, de 0 à 1 : courte sous le collier et au bord de la peau nue."""
    return part_laine(p) * (1 - .72 * lisse(.040, .022, np.abs(en_tete(p) + 0 * p[:, 0])))


def deplace(p, n):
    """Maillage fin : la toison perd sa symétrie."""
    return p + n * (part_laine(p) * .0035 * bruit(p, 9, 71))[:, None]


OS = [("racine", None, (0, 0, 0)), ("corps", "racine", (0, .45, -.06)), ("cou1", "corps", (0, .470, .140)), ("cou2", "cou1", (0, .585, .215)),
      ("tete", "cou2", (0, .685, .290)), ("machoire", "tete", (0, .642, .395)), ("queue1", "corps", (0, .545, -.445)), ("queue2", "queue1", (0, .480, -.480))]
COTE = dict(oreille=(.135, .720, .316), epaule=(.100, .350, .150), genou=(.100, .168, .154), pied_av=(.100, .066, .151), hanche=(.100, .350, -.295), jarret=(.100, .172, -.342), pied_ar=(.100, .066, -.318))
CRANE = TETE + BONNET + COU + FRANGE
POIDS = dict(cou=((-.440, -.020), (-.110, .010), (.030, .110)), pattes=(.100, .150, -.305, .34, .24, .20), machoire=(.41, .46), queue=(-.450, -.478))
