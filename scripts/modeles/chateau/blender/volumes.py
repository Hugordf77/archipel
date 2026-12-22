"""Château, étape 1 : volumes simples paramétrés (sans Blender), partagés par calage.py et etape1.py.

Repère Blender, en mètres : Z en haut, le portail regarde vers -Y, X à droite vu de face, origine au centre de la
plate-forme, z = 0 au seuil de la porte (pied des murs). Le château est symétrique par rapport au plan x = 0.
Chaque volume est convexe : il est donné par un nuage de points dont l'enveloppe convexe est le volume.
"""
import numpy as np

# nom : (valeur initiale, minimum, maximum). Valeurs initiales relevées sur la vue de face (2,88 px par mètre).
PARAMS = {
    # tours de l'enceinte : x, y, rayon du fût, saillie du couronnement, haut du fût, hauteur du couronnement,
    # saillie de l'égout du cône, hauteur du cône ; dz : la tour de gauche est plus haute de dz que celle de droite
    # (l'image n'est pas symétrique). TP : tours du portail ; TC : angles de la façade ; TR, TB : tours arrière.
    'TP_x': (42.8, 30, 60), 'TP_y': (-30.7, -60, -10), 'TP_rs': (9.0, 5, 11), 'TP_dg': (1.2, 0, 3), 'TP_zg': (33.4, 22, 45),
    'TP_he': (4, 2, 10), 'TP_de': (.6, -1, 3), 'TP_hc': (18, 10, 30), 'TP_dz': (5, -2, 10),
    'TC_x': (58.8, 45, 75), 'TC_y': (-31.5, -55, 0), 'TC_rs': (6.5, 4, 9), 'TC_dg': (1, 0, 3), 'TC_zg': (24.7, 16, 38),
    'TC_he': (3.5, 2, 10), 'TC_de': (.8, -1, 3), 'TC_hc': (14, 8, 26), 'TC_dz': (5, -2, 10),
    'TR_x': (55, 35, 75), 'TR_y': (23.6, 5, 55), 'TR_rs': (7, 4, 10), 'TR_dg': (1, 0, 3), 'TR_zg': (32, 18, 45),
    'TR_he': (4, 2, 10), 'TR_de': (.8, -1, 3), 'TR_hc': (16, 8, 28), 'TR_dz': (0, 0, 0),
    'TB_x': (33.7, 12, 50), 'TB_y': (44.6, 25, 65), 'TB_rs': (7, 4, 10), 'TB_dg': (1, 0, 3), 'TB_zg': (31.5, 18, 45),
    'TB_he': (4, 2, 10), 'TB_de': (.8, -1, 3), 'TB_hc': (16, 8, 28), 'TB_dz': (0, 0, 0),
    # courtines (haut des merlons) et frontispice du portail
    'C_z': (30.9, 18, 36), 'C_ep': (4, 3, 6),
    'F_l': (18.5, 9, 22), 'F_z': (31, 26, 46), 'F_p': (11.5, 4, 14),
    # socle surélevé (cour haute)
    'S_l': (20.3, 15, 50), 'S_y0': (-15.7, -32, 0), 'S_y1': (35.7, 15, 55), 'S_z': (24, 10, 36),
    # tours du second rang, sur le socle : paire avant (T2) et paire arrière (T3) ; hc : hauteur du cône
    'T2_x': (25.6, 12, 40), 'T2_y': (-15.6, -28, 10), 'T2_rs': (4, 2, 6), 'T2_zs': (59.6, 45, 85),
    'T2_re': (4, 2.5, 7), 'T2_hc': (14, 6, 26),
    'T3_x': (18.2, 12, 42), 'T3_y': (29.8, 8, 45), 'T3_rs': (4, 2, 7), 'T3_zs': (64, 40, 85),
    'T3_re': (4, 2.5, 8), 'T3_hc': (12, 6, 26),
    # logis : boîte, égout, hauteur du toit et demi-longueur du faîtage
    'L_l': (18.6, 12, 28), 'L_y0': (-3.4, -24, 0), 'L_y1': (20.7, 6, 34), 'L_ze': (75, 55, 82),
    'L_hf': (15, 6, 24), 'L_f': (7.3, 0, 12),
    # tourelles du logis, aux quatre angles
    'TL_r': (2.8, 1.6, 4.2), 'TL_zs': (80, 70, 100), 'TL_re': (3.1, 2, 5), 'TL_hc': (13, 6, 22),
    # grande tour : trois fûts (hauteurs relatives), saillie des galeries, flèche
    'G_y': (5.1, -10, 22), 'G_r1': (7.6, 5, 10), 'G_z1': (116.5, 95, 125), 'G_r2': (5.4, 4, 8.5),
    'G_h2': (15.6, 6, 25), 'G_r3': (4, 2.4, 6), 'G_h3': (7, 2, 15), 'G_rg': (.8, .3, 2.5),
    'G_rf': (4, 2, 5.5), 'G_hf': (18.7, 10, 30),
}
NOMS = list(PARAMS)
INIT = np.array([v[0] for v in PARAMS.values()])
BAS = np.array([v[1] for v in PARAMS.values()])
HAUT = np.array([v[2] for v in PARAMS.values()])
PIED = -10.0  # les murs descendent sous z = 0 pour couvrir la ligne de coupe des vues
N = 16


def cercle(x, y, z, r, n=N):
    a = np.arange(n) * 2 * np.pi / n
    return np.stack([x + r * np.cos(a), y + r * np.sin(a), np.full(n, float(z))], 1)


def cylindre(x, y, r, z0, z1):
    return np.vstack([cercle(x, y, z0, r), cercle(x, y, z1, r)])


def cone(x, y, r, z0, z1):
    return np.vstack([cercle(x, y, z0, r), [[x, y, z1]]])


def boite(x0, x1, y0, y1, z0, z1):
    return np.array([[x, y, z] for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)], float)


def mur(a, b, ep, z0, z1):
    """Courtine droite entre deux points du plan, d'épaisseur ep."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b - a
    n = np.array([-d[1], d[0]]) / np.hypot(*d) * ep / 2
    return np.array([[*(p + s * n), z] for p in (a, b) for s in (-1, 1) for z in (z0, z1)])


def tour(nom, x, y, p, pied=PIED):
    """Une tour : fût, couronnement (mâchicoulis et parapet), cône. Rend [(nom, points)] et la pointe."""
    t = nom[:2]
    dz = p[t + '_dz'] / 2 * (1 if nom[2] == 'G' else -1)
    rs, zg = p[t + '_rs'], p[t + '_zg'] + dz
    rg, re = rs + p[t + '_dg'], rs + p[t + '_dg'] + p[t + '_de']
    ze = zg + p[t + '_he']
    za = ze + p[t + '_hc']
    return [(nom + '_fut', cylindre(x, y, rs, pied, zg)), (nom + '_couronne', cylindre(x, y, rg, zg - 2.5, ze)),
            (nom + '_cone', cone(x, y, re, ze, za))], (x, y, za)


def primitives(v):
    """Volumes et pointes pour le vecteur de paramètres v (même ordre que NOMS)."""
    p = dict(zip(NOMS, v))
    vol, pointes = [], {}
    pos = {}
    for t in ('TP', 'TC', 'TR', 'TB'):
        for s, c in ((-1, 'G'), (1, 'D')):
            x, y = s * p[t + '_x'], p[t + '_y']
            pos[t + c] = (x, y)
            v_, pt = tour(t + c, x, y, p)
            vol += v_
            pointes[t + c] = pt
    # courtines : TCG-TPG, TPD-TCD, TCD-TRD, TRD-TBD, TBD-TBG, TBG-TRG, TRG-TCG, et celle du portail
    for a, b in (('TCG', 'TPG'), ('TPD', 'TCD'), ('TCD', 'TRD'), ('TRD', 'TBD'), ('TBD', 'TBG'), ('TBG', 'TRG'),
                 ('TRG', 'TCG'), ('TPG', 'TPD')):
        vol.append(('courtine_' + a + '_' + b, mur(pos[a], pos[b], p['C_ep'], PIED, p['C_z'])))
    yf = p['TP_y'] - 2
    vol.append(('frontispice', boite(-p['F_l'], p['F_l'], yf - p['F_p'] / 2, yf + p['F_p'] / 2, PIED, p['F_z'])))
    vol.append(('socle', boite(-p['S_l'], p['S_l'], p['S_y0'], p['S_y1'], PIED, p['S_z'])))
    for t in ('T2', 'T3'):
        for s, c in ((-1, 'G'), (1, 'D')):
            x, y = s * p[t + '_x'], p[t + '_y']
            vol.append((t + c + '_fut', cylindre(x, y, p[t + '_rs'], 0, p[t + '_zs'])))
            za = p[t + '_zs'] + p[t + '_hc']
            vol.append((t + c + '_cone', cone(x, y, p[t + '_re'], p[t + '_zs'], za)))
            pointes[t + c] = (x, y, za)
    # logis et toit en pavillon
    l, y0, y1, ze, f = p['L_l'], p['L_y0'], p['L_y1'], p['L_ze'], p['L_f']
    zf = ze + p['L_hf']
    vol.append(('logis', boite(-l, l, y0, y1, 0, ze)))
    ym = (y0 + y1) / 2
    vol.append(('logis_toit', np.array([[-l - .8, y0 - .8, ze], [l + .8, y0 - .8, ze], [-l - .8, y1 + .8, ze],
                                        [l + .8, y1 + .8, ze], [0, ym - f, zf], [0, ym + f, zf]])))
    pointes['logis'] = (0, ym, zf)
    for sx, cx in ((-1, 'G'), (1, 'D')):
        for yy, cy in ((y0, 'av'), (y1, 'ar')):
            x = sx * l
            n = 'TL' + cx + cy
            vol.append((n + '_fut', cylindre(x, yy, p['TL_r'], 0, p['TL_zs'])))
            za = p['TL_zs'] + p['TL_hc']
            vol.append((n + '_cone', cone(x, yy, p['TL_re'], p['TL_zs'], za)))
            pointes[n] = (x, yy, za)
    # grande tour
    y = p['G_y']
    z1 = p['G_z1']
    z2 = z1 + p['G_h2']
    z3 = z2 + p['G_h3']
    za = z3 + p['G_hf']
    vol.append(('GT_fut1', cylindre(0, y, p['G_r1'], 0, z1)))
    vol.append(('GT_galerie1', cylindre(0, y, p['G_r1'] + p['G_rg'], z1 - 3, z1 + 1)))
    vol.append(('GT_fut2', cylindre(0, y, p['G_r2'], z1, z2)))
    vol.append(('GT_galerie2', cylindre(0, y, p['G_r2'] + p['G_rg'], z2 - 3, z2 + 1)))
    vol.append(('GT_fut3', cylindre(0, y, p['G_r3'], z2, z3)))
    vol.append(('GT_fleche', cone(0, y, p['G_rf'], z3, za)))
    vol.append(('GT_epi', cone(0, y, .7, za - 1, 168)))
    pointes['GT'] = (0, y, za)
    return vol, pointes
