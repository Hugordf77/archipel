"""Version lointaine du château (4 000 triangles au plus) : mêmes cotes, même silhouette (huit cônes, enceinte,
logis et tourelles, grande tour et flèche, échauguettes, fanions), sans créneaux ni petits détails.
Les rayons sont agrandis de k(n) pour qu'un polygone à n côtés ait la même largeur apparente moyenne que le
cylindre de la version proche."""
import math

from construit import FACADE_AV, FRONT, PALIER, TB, p_soubassement
from cotes import (ANGLES_TOURS, APOTHEME, CONE, COTE, COUR, EP_MUR, ESC_L, ETAGES, FLECHE_BAS, FLECHE_HAUT, FLECHE_R,
                   FOND, GIRON, GT_X, GT_Y, LOGIS_H, LOGIS_TOIT, LOGIS_X, LOGIS_Y0, LOGIS_Y1, MARCHE, POINTE, RAYON_ANGLE,
                   SOCLE, SOCLE_X, SOCLE_Y0, SOCLE_Y1, TOURELLE_H, TOURELLE_R, TOURS)
from geo import M, P, boite, profil


def k(n):
    return (math.pi / n) / math.sin(math.pi / n)


def pointe(m, x, y, z0, z1, r=.15, n=3):
    profil(m, x, y, [(r, z0), (0, z1)], n, 0, P, lisse=False)


def fanion(m, x, y, z, L=3.0, H=1.1):
    m.face([m.pt((x, y, z - H / 2)), m.pt((x + L, y, z)), m.pt((x, y, z + H / 2))], P)


def echauguette(m, x, y, z0, haut_fut):
    za = z0 + 4.6 + CONE * 2 * 1.95
    q = k(6)
    profil(m, x, y, [(.3, z0 - 2.6), (1.7 * q, z0), (1.8 * q, z0 + haut_fut), (0, za)], 6, 0, P, bas=True)
    fanion(m, x, y, za + 1.6, 2.1, .77)


def rampe(m, x0, x1, y_haut, z_haut, nb, y_fin, fond=-1.0):
    """Escalier vu de loin : un plan incliné et son palier."""
    y_bas, z_bas = y_haut - nb * GIRON, z_haut - nb * MARCHE
    prof = [(y_bas, fond), (y_bas, z_bas), (y_haut, z_haut), (y_fin, z_haut), (y_fin, fond)]
    g = [m.pt((x0, y, z)) for y, z in prof]
    d = [m.pt((x1, y, z)) for y, z in prof]
    m.face(g, P)
    m.face(d[::-1], P)
    for i in range(len(prof) - 1):
        m.face([g[i], d[i], d[i + 1], g[i + 1]], P)


def lucarne(m, x, y, z, rot):
    a = math.radians(rot)
    c, s = math.cos(a), math.sin(a)
    tr = lambda p: m.pt((x + p[0] * c - p[1] * s, y + p[0] * s + p[1] * c, z + p[2]))  # noqa: E731
    face = [(-1.3, 2.8 * 0), (1.3, 0), (1.3, 2.8), (0, 4.6), (-1.3, 2.8)]
    av = [tr((px, 0, pz)) for px, pz in face]
    ar = [tr((px, 3.5, pz)) for px, pz in face]
    m.face(av, P)
    for i in range(1, 5):
        j = (i + 1) % 5
        m.face([av[i], ar[i], ar[j], av[j]], P)


def loin():
    m = M()
    m.ajoute(p_soubassement())
    for ang, (r, h) in zip(ANGLES_TOURS, TOURS):              # tours d'angle
        n, q = 10, k(10)
        cx, cy = RAYON_ANGLE * math.cos(math.radians(ang)), RAYON_ANGLE * math.sin(math.radians(ang))
        R, zb = r + 1.6, h + 3.3
        za = zb + CONE * 2 * R
        profil(m, cx, cy, [((r + .9 + TB) * q, FOND), ((r + .9) * q, 0), (r * q, 5), (r * q, h - .3), ((r + 1.15) * q, h + 1.2),
                           ((r + 1.3) * q, zb), (R * q, zb), ((R - .55) * q, zb + 1.0), (0, za)], n, math.radians(ang), P)
        pointe(m, cx, cy, za - .2, za + 4.1, .2)
        fanion(m, cx, cy, za + 2.9)
    e, L, hm = EP_MUR / 2, COTE / 2, 17.9                     # courtines : merlons fondus dans un parapet à 17,9 m
    for j in range(8):
        psi = math.radians(-90 + 45 * j)
        c, s = math.cos(psi), math.sin(psi)

        def p(lx, ly, z):  # lx le long du mur (sens trigonométrique), ly vers l'extérieur
            return (APOTHEME * c - lx * s + ly * c, APOTHEME * s + lx * c + ly * s, z)
        m.quad(p(-L, e, 0), p(L, e, 0), p(L, e, 15), p(-L, e, 15))
        m.quad(p(-L, e + .8, 15), p(L, e + .8, 15), p(L, e + .8, hm), p(-L, e + .8, hm))
        m.quad(p(L, -e, COUR), p(-L, -e, COUR), p(-L, -e, hm), p(L, -e, hm))
        m.quad(p(L, e + .8, 15), p(-L, e + .8, 15), p(-L, e, 15), p(L, e, 15))
        m.quad(p(-L, e + .8, hm), p(L, e + .8, hm), p(L, -e, hm), p(-L, -e, hm))
        if j:
            echauguette(m, (APOTHEME + e + 1.8) * c, (APOTHEME + e + 1.8) * s, 15, 4.6)
    boite(m, -7.8, 7.8, FRONT - .3, FACADE_AV + .2, 0, 20.9, P, sans=("yp",))   # portail
    for s in (-1, 1):
        pointe(m, s * 7.4, FRONT - .1, 20.2, 20.2 + 3.6 * 1.6, .45, 4)
    rampe(m, -ESC_L / 2 - .8, ESC_L / 2 + .8, PALIER, COUR, 16, FRONT - .3)
    boite(m, -SOCLE_X, SOCLE_X, SOCLE_Y0, SOCLE_Y1, COUR - .5, SOCLE + 1.1, P, sans=("bas",))  # socle
    rampe(m, -ESC_L / 2 - .8, ESC_L / 2 + .8, SOCLE_Y0, SOCLE, 50, SOCLE_Y0, fond=COUR - .5)
    boite(m, -LOGIS_X - .25, LOGIS_X + .25, LOGIS_Y0 - .25, LOGIS_Y1 + .25, SOCLE, LOGIS_H + .4, P, sans=("bas", "haut"))
    o, z0, z1 = .8, LOGIS_H + .4, LOGIS_TOIT                  # toit en pavillon
    bx0, bx1, by0, by1 = -LOGIS_X - o, LOGIS_X + o, LOGIS_Y0 - o, LOGIS_Y1 + o
    yc, demi = (by0 + by1) / 2, (by1 - by0) / 2
    base = [(bx0, by0), (bx1, by0), (bx1, by1), (bx0, by1)]
    som = [(bx0 + demi, yc), (bx1 - demi, yc), (bx1 - demi, yc), (bx0 + demi, yc)]
    for i in range(4):
        j = (i + 1) % 4
        if i % 2 == 0:
            m.quad((*base[i], z0), (*base[j], z0), (*som[j], z1), (*som[i], z1))
        else:
            m.face([m.pt((*base[i], z0)), m.pt((*base[j], z0)), m.pt((*som[j], z1))], P)
    m.face([m.pt((*b, z0)) for b in base][::-1], P)
    for x, y, rot in ((-8, LOGIS_Y0 - .3, 0), (8, LOGIS_Y0 - .3, 0), (-8, LOGIS_Y1 + .3, 180), (8, LOGIS_Y1 + .3, 180),
                      (LOGIS_X + .3, 3.0, 90), (-LOGIS_X - .3, 3.0, -90)):
        lucarne(m, x, y, LOGIS_H + .4, rot)
    R = TOURELLE_R + .8                                       # tourelles du logis, échauguettes du socle
    zt = TOURELLE_H + 2.3 + CONE * 2 * R
    q = k(8)
    for sx in (-1, 1):
        for y in (LOGIS_Y0, LOGIS_Y1):
            x = sx * LOGIS_X
            profil(m, x, y, [(TOURELLE_R * q, SOCLE), (TOURELLE_R * q, TOURELLE_H), ((TOURELLE_R + .55) * q, TOURELLE_H + .8),
                             ((TOURELLE_R + .6) * q, TOURELLE_H + 2.3), (R * q, TOURELLE_H + 2.3), (0, zt)], 8, 0, P)
            pointe(m, x, y, zt - .2, zt + 3.3)
            fanion(m, x, y, zt + 2.4, 2.4, .88)
        for y in (SOCLE_Y0, SOCLE_Y1):
            echauguette(m, sx * (SOCLE_X + .3), y + (-.3 if y < 0 else .3), SOCLE + .4, 4.6)
    n, q = 12, k(12)                                          # grande tour et flèche : un seul profil
    pr = []
    for i, (r, z0_, z1_) in enumerate(ETAGES):
        pr += [(r * q, LOGIS_TOIT - 6 if i == 0 else z0_ + 1.12), (r * q, z1_ - 1.6), ((r + 1.4) * q, z1_ - .3), ((r + 1.4) * q, z1_ + 1.12)]
    pr += [(4.2 * q, ETAGES[-1][2] + 1.12), (4.2 * q, FLECHE_BAS), ((FLECHE_R + .3) * q, FLECHE_BAS), (4.5 * q, FLECHE_BAS + 1.2), (0, FLECHE_HAUT)]
    profil(m, GT_X, GT_Y, pr, n, math.radians(-90 + 180 / n), P)
    pointe(m, GT_X, GT_Y, FLECHE_HAUT - .3, POINTE, .3)
    fanion(m, GT_X, GT_Y, POINTE - 1.4, 7.0, 2.6)
    for i, (r, z0_, z1_) in enumerate(ETAGES[:2]):            # pinacles des galeries, clochetons
        g = 1.5 if i == 0 else 1.1
        for t in range(8):
            a = math.radians(-90 + 22.5 + 45 * t)
            pointe(m, GT_X + (r + 1.2) * math.cos(a), GT_Y + (r + 1.2) * math.sin(a), z1_, z1_ + 3.6 * g, .45 * g, 4)
    for t in range(4):
        a = math.radians(45 + 90 * t)
        x, y, z = GT_X + 5.4 * math.cos(a), GT_Y + 5.4 * math.sin(a), ETAGES[-1][2]
        profil(m, x, y, [(.75, z), (.75, z + 4.1), (0, z + 8.5)], 4, 0, P)
    return m
