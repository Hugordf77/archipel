"""Déformation « conte » des tours du château (20/12/2026, demande de l'utilisateur : « rendre les tours un peu plus
épaisses et déformées comme une vraie DA belle et somptueuse »).

Appliquée pièce par pièce, à toutes ses couches à la fois (noyau, détails, appareil, ardoises, givre, neige,
végétal) : baies, bannières, ardoises et neige suivent la forme. Pour chaque tour, autour de son axe :
- épaisseur : le fût et son cône s'élargissent (facteur E) ;
- ventre : le fût gonfle à mi-hauteur (E · (1 + b · sin(π t)), t de 0 au pied à 1 sous le cône) ;
- penché : la tour s'incline vers l'extérieur du château, en courbe (décalage ∝ hauteur²), un peu différemment
  pour chacune ;
- vrille : la pointe du cône se courbe comme un chapeau de sorcière (décalage ∝ hauteur dans le cône², de côté).
Le pied ne bouge que par l'épaisseur (le talus couvre les abouts des courtines) ; rien ne bouge en z.

Utilisé par jeu_provisoire.py (version jeu) ; l'étape 7 le reprendra avant la cuisson.
"""
import hashlib
import math

import numpy as np

import pieces as PC

# famille : (épaisseur, ventre, penché en part de la hauteur, vrille en part du cône)
STYLE = {
    'angle': (1.2, .07, .024, .09),
    'second': (1.28, .08, .03, .1),
    'logis': (1.32, .06, .03, .11),
    'grande': (1.1, .04, .006, .05),
}
CENTRE = (0.0, 5.0)


def _alea(nom, k):
    h = hashlib.md5(f'{nom}:{k}'.encode()).digest()
    return int.from_bytes(h[:4], 'little') / 2 ** 32


def axe(nom):
    """(centre (x, y), z de la base du cône, famille) d'une pièce de tour, ou None."""
    t = nom[:2]
    PR = PC.PR
    if t in ('TP', 'TC', 'TR', 'TB') and len(nom) == 3:
        c = PC.centre_tour(nom)
        return (float(c[0]), float(c[1])), PC.cotes_tour(nom)['ze'], 'angle'
    if t in ('T2', 'T3') and len(nom) == 3:
        s = -1 if nom[2] == 'G' else 1
        return (s * PR[t + '_x'], PR[t + '_y']), PR[t + '_zs'] + 1.6, 'second'
    if nom.startswith('TL'):
        sx = -1 if nom[2] == 'G' else 1
        return (sx * PR['L_l'], PR['L_y0'] if nom.endswith('av') else PR['L_y1']), PR['TL_zs'] + 1.6, 'logis'
    if nom == 'GT':
        z2 = PR['G_z1'] + .3 + PR['G_h2']
        z4 = z2 + .3 + 8.0 + .3 + 7.0
        return (0.0, PR['G_y']), z4, 'grande'
    return None


def deformer(nom, objets):
    """Déforme en place les objets (couches) de la pièce `nom` si c'est une tour ; renvoie la famille ou None."""
    a = axe(nom)
    if a is None:
        return None
    (cx, cy), ze, fam = a
    E, b, pl, vr = STYLE[fam]
    objs = [o for o in objets if o.type == 'MESH' and len(o.data.vertices)]
    if not objs:
        return None
    zs = np.concatenate([_coords(o)[:, 2] for o in objs])
    z0, zt = float(zs.min()), float(zs.max())
    ze = min(max(ze, z0 + 1.0), zt - 1.0)
    # penché vers l'extérieur (la grande tour : direction tirée), vrille de côté
    ox, oy = cx - CENTRE[0], cy - CENTRE[1]
    base = math.atan2(oy, ox) if math.hypot(ox, oy) > 1 else _alea(nom, 'dir') * 2 * math.pi
    ang = base + (_alea(nom, 'ecart') - .5) * math.radians(50)
    lx, ly = math.cos(ang), math.sin(ang)
    sens = 1 if _alea(nom, 'sens') < .5 else -1
    av = ang + sens * math.radians(75)
    vx, vy = math.cos(av), math.sin(av)
    L = pl * (zt - z0) * (.8 + .4 * _alea(nom, 'L'))
    C = vr * (zt - ze) * (.8 + .4 * _alea(nom, 'C'))
    for o in objs:
        p = _coords(o)
        z = p[:, 2]
        t = np.clip((z - z0) / (ze - z0), 0, 1)
        s = E * (1 + b * np.sin(np.pi * t))
        p[:, 0] = cx + (p[:, 0] - cx) * s
        p[:, 1] = cy + (p[:, 1] - cy) * s
        h = ((z - z0) / (zt - z0)) ** 2
        u = np.clip((z - ze) / (zt - ze), 0, 1) ** 2
        p[:, 0] += lx * L * h + vx * C * u
        p[:, 1] += ly * L * h + vy * C * u
        _poser(o, p)
    return fam


def _coords(o):
    me = o.data
    p = np.empty(len(me.vertices) * 3, dtype=np.float64)
    me.vertices.foreach_get('co', p)
    p = p.reshape(-1, 3)
    M = np.array(o.matrix_world)
    return p @ M[:3, :3].T + M[:3, 3]


def _poser(o, p):
    M = np.linalg.inv(np.array(o.matrix_world))
    q = p @ M[:3, :3].T + M[:3, 3]
    o.data.vertices.foreach_set('co', q.astype(np.float32).ravel())
    o.data.update()
