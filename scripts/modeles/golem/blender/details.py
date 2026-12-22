"""Golem : détails imposés, lus sur l'image : runes, grandes fentes, crâne en plaques et visage."""
import numpy as np

import tete
from cotes import AXE, PX, SOL
from sculpture import F, unit, vers_surface

# rune : bloc -> (point visé en pixels de la vue, vue, direction sortante, côtés du contour, rayon m, rotation °, étirement vertical)
RUNES = {
    "epaule_D": ((265, 130), "face", (-.42, -.90, .05), 5, .165, 100, 1.0),
    "pec_G": ((438, 122), "face", (-.10, -.98, .12), 6, .195, 20, 1.0),
    "avant_bras_D2": ((213, 262), "face", (-.30, -.96, .0), 4, .165, 62, .95),
    "epaule_externe_G": ((572, 124), "face", (.80, -.60, .05), 5, .165, 80, 1.15),
    "avant_bras_G2": ((617, 238), "face", (.50, -.86, .08), 4, .150, 50, 1.2),
    "avant_bras_G4": ((631, 290), "face", (.55, -.83, .05), 4, .125, 40, 1.1),
    "genou_G": ((510, 329), "face", (.15, -.98, .05), 5, .145, 90, 1.25),
    "omoplate_G": ((491, 120), "dos", (.02, .97, .22), 5, .155, 85, 1.0),
}


# tracés relevés sur l'image agrandie (pixels de la vue de face) : contour fermé, puis enroulement depuis un de ses coins
TRACES = {
    "epaule_D": [(282.9, 130.7), (265, 144.3), (250.7, 134.3), (256.4, 115), (279.3, 108.1), (282.9, 130.7), (277.1, 118.6), (267.1, 121.4), (262.1, 126.4), (265.7, 131.4), (270, 128.6)],
    # la grande : une fissure en feu longe le contour à gauche
    "pec_G": [(409.5, 112.4), (418, 121), (425, 135), (432.9, 150), (425, 135), (418, 121), (418.6, 117.1), (444.3, 101.4), (457.9, 108.6), (462.1, 123.6), (440, 137.9),
              (430, 129.3), (431.4, 120.7), (442.1, 115), (447.1, 120.7), (441.4, 125)],
    "avant_bras_D2": [(230.7, 276.5), (242.1, 274.3), (232.9, 251.4), (207.1, 263.6), (213.6, 282.1), (230.7, 276.5), (229, 264.3), (220.5, 266.2), (219.6, 270), (222.6, 271.2)],
    "avant_bras_G2": [(629, 248), (626, 257), (619, 254), (611, 245), (613.5, 227), (626, 239), (629, 248), (624, 251), (618.5, 247), (618, 239.5), (622.5, 243)],
    "avant_bras_G4": [(640, 288), (643, 301), (636, 298), (627.5, 289), (627, 277), (634.5, 280), (640, 288), (638.5, 294), (632.5, 291), (632, 284), (636, 287)],
    "genou_G": [(518.5, 326.5), (505, 318.5), (501, 336), (507, 345.5), (519.5, 347), (521.5, 338), (518.5, 326.5), (518, 337), (513.5, 340.5), (508, 336.5), (509.5, 329), (514, 331.5)],
}


def monde(x, y, prof=0.0):
    return np.array([(x - AXE) / PX, prof, (SOL - y) / PX])


def rune(nom, c, n, d):
    """Spirale anguleuse posée sur le bloc : (points locaux, axe sortant, largeur, profondeur)."""
    (px, py), vue, axe, cotes, ray, rot, etire = RUNES[nom]
    r = np.random.default_rng(sum(map(ord, nom)))
    sens = 1.0 if vue == "face" else -1.0
    p0 = vers_surface(n, d, monde(px, py, -5 * sens) - c, np.array([0, sens, 0.0]))
    if p0 is None:
        raise ValueError("rune hors du bloc : " + nom)
    # normale moyenne du bloc autour du point visé, mêlée à la direction demandée
    axe = unit(axe)
    lat = unit(np.cross([0, 0, 1.0], axe))
    haut = np.cross(axe, lat)
    pts = []
    if nom in TRACES:
        for x, y in TRACES[nom]:
            s = vers_surface(n, d, monde(x, y, -5) - c, np.array([0, 1.0, 0]))
            if s is not None:
                pts.append(s)
    else:  # contour fermé, puis enroulement vers l'intérieur
        for k in range(cotes + 6):
            t = k / cotes
            rr = 1.0 if k <= cotes else (.60, .50, .40, .30, .24)[min(k - cotes - 1, 4)]
            a = np.radians(rot) - 2 * np.pi * t
            q = p0 + (lat * np.cos(a) + haut * np.sin(a) * etire) * ray * rr
            s = vers_surface(n, d, q + axe * 2, -axe)
            if s is not None:
                pts.append(s)
    return np.array(pts), axe, .026 if ray > .13 else .022, .019


# grandes fentes : bloc -> tracés (pixels de la vue de face), largeur et profondeur en mètres
FENTES = {
    "epaule_D": [([(259, 150), (262, 166), (259, 184)], .020, .034), ([(312, 138), (303, 156), (290, 170), (284, 186)], .026, .045),
                 ([(330, 96), (316, 108), (322, 120)], .014, .022)],
    "pec_G": [([(432.9, 150), (435, 158), (436, 168)], .016, .030), ([(470, 84), (478, 96), (492, 100)], .014, .020)],
    "pec_D": [([(372, 118), (384, 126), (382, 142)], .014, .022)],
    "abdo_G": [([(440, 172), (446, 186), (440, 196)], .014, .022)],
    "epaule_G": [([(540, 84), (546, 102), (538, 122)], .016, .026)],
    "main_D": [([(196, 310), (204, 326), (200, 340)], .014, .022)],
    "main_G": [([(612, 300), (618, 316), (612, 330)], .014, .022)],
}


def fentes(nom, c, n, d):
    res = []
    for trace, w, prof in {**FENTES, **tete.FENTES}.get(nom, []):
        pts = [vers_surface(n, d, monde(x, y, -5) - c, np.array([0, 1.0, 0])) for x, y in trace]
        for a, b in zip(pts[:-1], pts[1:]):
            if a is not None and b is not None:
                k = int((n @ ((a + b) / 2) - d).argmax())
                res.append((a, b, n[k], w, prof))
    return res


def rayons(nom, n, d, trace):
    """Petites fissures qui partent des coins du contour de la rune."""
    r = np.random.default_rng(sum(map(ord, nom)) + 3)
    mil, res = trace.mean(0), []
    for p in trace[:-4]:
        u = unit(p - mil)
        if np.linalg.norm(p - mil) < .085 or r.random() < .3:
            continue
        a = p + u * .012
        for _ in range(2):
            b = a + unit(u + r.normal(size=3) * .45) * r.uniform(.03, .055)
            k = int((n @ b - d).argmax())
            b = b - n[k] * (n[k] @ b - d[k])
            res.append((a, b, n[k], .0075, .013))
            a = b
    return res


def options(nom, c, n, d):
    o = {"fentes": fentes(nom, c, n, d)}
    if nom in RUNES:
        o["rune"] = rune(nom, c, n, d)
        o["fentes"] = o["fentes"] + rayons(nom, n, d, o["rune"][0])
    if nom == "crane":
        o.update(plaques=tete.centres_plaques(), nb_fissures=0, forme=tete.forme_crane, calme=.08)
    if nom == "visage":
        o.update(nb_fissures=0, forme=tete.forme_visage, calme=.08)
    if nom == "nez":
        o.update(nb_fissures=0, calme=.08)
    return o
