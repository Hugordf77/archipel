"""Navire médiéval : cotes et forme de la coque (sans Blender, numpy seul). Les profils sont notés en pixels de la vue de côté
du bas de docs/navires-medievaux/reference.webp, puis convertis en mètres (docs/navires-medievaux/MESURES.md).
Repère : s le long du navire (0 = pointe de l'avant, 32 = galerie arrière), z depuis le dessous de la quille, x en travers (bâbord > 0).
Dans Blender : (x, s - 16, z), proue vers -Y, donc vers +Z une fois dans le jeu.
"""
import numpy as np

PM = 702 / 32.0
LIGNE_EAU = 2.0
MILIEU = 16.0


def S(px):
    return (np.asarray(px, float) - 100) / PM


def Z(py):
    return (979 - np.asarray(py, float)) / PM


def profil(points):
    """points (px, py) de la vue de côté -> fonction s -> z"""
    p = np.array(points, float)
    s, z = S(p[:, 0]), Z(p[:, 1])
    return lambda q: np.interp(q, s, z)


def bouts(points):
    """points (px, py) -> fonction z -> s (extrémités de la coque)"""
    p = np.array(points, float)
    s, z = S(p[:, 0]), Z(p[:, 1])
    o = np.argsort(z)
    return lambda q: np.interp(q, z[o], s[o])


# extrémités de la coque selon la hauteur : à l'étrave et à l'étambot
s_avant = bouts([(272, 979), (258, 965), (245, 947), (228, 915), (215, 882), (200, 860), (178, 836), (148, 816), (100, 799)])
s_arriere = bouts([(672, 979), (690, 961), (706, 945), (735, 921), (752, 900), (768, 880), (780, 864), (782, 859), (718, 852), (716, 780)])
# bord haut du bois plein : avant relevé, creux au milieu, dunette
haut = profil([(100, 799), (140, 808), (180, 820), (245, 838), (290, 845), (335, 850), (341, 856), (348, 865), (358, 873), (374, 879), (470, 881), (560, 879),
               (580, 876), (590, 864), (597, 846), (601, 826), (606, 815), (650, 808), (715, 801), (802, 793)])
# plus grande demi-largeur selon la hauteur
_BZ = [0, .12, .3, .6, 1, 1.5, 2, 3, 4, 4.8, 6, 7, 8, 9]
_BX = [.22, .75, 1.35, 2.1, 2.85, 3.5, 4.0, 4.62, 4.95, 5.0, 4.85, 4.7, 4.6, 4.55]
_TZ = [0, 1.5, 2.6, 3.6, 4.4, 5.2, 5.4, 5.8, 7, 9]
_TX = [.05, .05, .08, .20, .32, .40, .42, .74, .74, .72]


def demi(s, z):
    """demi-largeur de la coque"""
    s, z = np.asarray(s, float), np.asarray(z, float)
    a, b = s_avant(z), s_arriere(z)
    u = np.clip((s - a) / (b - a), 0, 1)
    uf, ua = .40, .56
    p = np.interp(z, [0, 2, 5, 8], [1.0, .8, .66, .62])
    # sous la galerie, la coque finit plus loin que les hauts : largeur ramenée à la même place le long du navire
    f = np.where(u < uf, np.sin(np.pi / 2 * np.clip(u / uf, 0, 1)) ** p, 1.0)
    t = np.interp(z, _TZ, _TX)
    g = 1 - (1 - t) * np.clip((u - ua) / (1 - ua), 0, 1) ** 2.1
    return np.maximum(np.interp(z, _BZ, _BX) * f * g, .06)


def normale(s, z, e=.05):
    """normale sortante, côté bâbord : (x, s, z)"""
    ds = (demi(s + e, z) - demi(s - e, z)) / (2 * e)
    dz = (demi(s, z + e) - demi(s, max(z - e, 0))) / (2 * e)
    n = np.array([1.0, -float(ds), -float(dz)])
    n[1:] = np.clip(n[1:], -2.5, 2.5)
    return n / np.linalg.norm(n)


def grille(nu, nw):
    """points (nu, nw, 3) du bordé bâbord, de la quille au bord haut"""
    out = np.zeros((nu, nw, 3))
    us = np.linspace(0, 1, nu)
    # plus serré au bouchain, où la coque tourne
    ws = np.linspace(0, 1, nw) ** 1.35
    # le milieu ne bouge presque pas avec la hauteur : seules les extrémités suivent l'étrave et l'étambot
    A, B = 4.0, 30.0
    en = lambda u, z: A + (B - A) * u + (s_avant(z) - A) * (1 - u) ** 4 + (s_arriere(z) - B) * u ** 5
    for i, u in enumerate(us):
        for j, w in enumerate(ws):
            z0, z1 = 0.0, 10.0
            for _ in range(30):
                z = (z0 + z1) / 2
                z0, z1 = (z, z1) if z < w * haut(en(u, z)) else (z0, z)
            s = en(u, z)
            out[i, j] = (demi(s, z) if 0 < u else .06, s, z)
    return out


# --- ponts, mâts, voiles, hauts ------------------------------------------------------------------------------------
PONT, GAILLARD, DUNETTE = 4.25, 6.0, 7.1
MATS = {  # s et z du pied, s et z de la pointe, rayons
    'misaine': (6.25, 5.5, 6.25, 18.5, .26, .11),
    'grand': (14.68, 3.9, 14.49, 21.3, .40, .13),
    'artimon': (25.2, 6.8, 25.7, 17.6, .25, .10),
}
#            z vergue, demi-longueur, demi-largeur haut, bas, hauteur, ventre, avancée du bas, rayon vergue
VOILES = {
    'misaine': (14.4, 3.0, 2.4, 3.9, 6.5, 1.6, 1.5, .13),
    'grand': (17.65, 4.6, 3.95, 5.0, 8.3, 2.5, 1.1, .17),
    'artimon': (15.3, 3.7, 3.1, 3.7, 6.0, 1.6, 1.0, .12),
}
HUNES = [('grand', 18.05, .78, .95), ('grand', 12.75, 1.12, .95)]
SABORDS = [(391, 907), (457, 908), (524, 908), (590, 906), (655, 902), (655, 873)]
CEINTURES = [  # profil, hauteur, saillie
    ([(200, 862), (285, 880), (355, 890), (500, 893), (600, 891), (700, 881), (768, 870)], .20, .10),
    ([(212, 886), (260, 898), (340, 911), (500, 915), (600, 914), (700, 902), (755, 885)], .20, .10),
    ([(224, 905), (270, 915), (340, 925), (450, 931), (560, 931), (640, 925), (700, 914), (738, 903)], .34, .13),
    ([(592, 848), (650, 843), (714, 838)], .26, .10),
    ([(262, 949), (340, 953), (560, 955), (640, 950), (690, 940)], .16, .07),
]


# --- repères de calage : point du modèle -> pixel de chaque vue ----------------------------------------------------
def reperes():
    P = {'grand': (0, 14.49, 21.3), 'artimon': (0, 25.7, 17.6), 'misaine': (0, 6.25, 18.5), 'beaupre': (0, -3.46, 10.1), 'lanterne': (0, 30.3, 14.0),
         'lat_b': (2.6, 31.7, 11.9), 'lat_t': (-2.6, 31.7, 11.9), 'quille_av': (0, 6.6, 0), 'quille_ar': (0, 28.55, 0), 'pointe': (0, 0, 8.2),
         'gal_hb': (2.8, 32, 8.8), 'gal_ht': (-2.8, 32, 8.8), 'gal_bb': (2.5, 31.8, 5.8), 'gal_bt': (-2.5, 31.8, 5.8),
         'large_b': (5.0, 15, 4.6), 'large_t': (-5.0, 15, 4.6), 'balcon_b': (5.4, 21.6, 7.6), 'balcon_t': (-5.4, 21.6, 7.6)}
    for i, (px, py) in enumerate(SABORDS):
        s, z = float(S(px)), float(Z(py))
        P[f'sab{i}_b'] = (float(demi(s, z)), s, z)
        P[f'sab{i}_t'] = (-float(demi(s, z)), s, z)
    V = {
        'bas': {'grand': (418, 512), 'artimon': (664, 592), 'beaupre': (24, 758), 'lanterne': (765, 672), 'lat_b': (796, 717), 'quille_av': (244, 979), 'quille_ar': (727, 979),
                'pointe': (100, 799), 'gal_hb': (802, 785), 'gal_bb': (798, 852), **{f'sab{i}_b': p for i, p in enumerate(SABORDS)}},
        'haut': {'grand': (425, 4), 'artimon': (252, 74), 'misaine': (603, 85), 'beaupre': (788, 266), 'lanterne': (173, 177), 'quille_av': (582, 492), 'quille_ar': (212, 455),
                 'sab0_t': (465, 414), 'sab1_t': (407, 411), 'sab2_t': (349, 406), 'sab3_t': (299, 399), 'sab4_t': (254, 390), 'sab5_t': (260, 366)},
        'face': {'grand': (1154, 5), 'quille_av': (1156, 502), 'large_b': (1279, 392), 'large_t': (1038, 392), 'balcon_b': (1291, 331), 'balcon_t': (1023, 331)},
        'dos': {'grand': (1156, 521), 'quille_ar': (1159, 1007), 'gal_ht': (1224, 804), 'gal_hb': (1097, 804), 'gal_bt': (1217, 890), 'gal_bb': (1103, 890), 'lanterne': (1161, 698),
                'lat_t': (1218, 725), 'lat_b': (1102, 725), 'large_t': (1267, 897), 'large_b': (1047, 897), 'balcon_t': (1278, 829), 'balcon_b': (1033, 829)},
    }
    return P, V
