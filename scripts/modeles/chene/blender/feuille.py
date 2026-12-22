"""Chêne : six feuilles lobées (7 à 9 lobes arrondis), longueur 1, base à l'origine, limbe vers +Y, dessus vers +Z."""
import math
import numpy as np

# lobes par côté, largeur, creux, pli en V, courbure, torsion, décalage des lobes
VARIANTES = [(3, .64, .70, .30, .22, .10, .00), (4, .60, .66, .24, .34, -.14, .12), (3, .70, .64, .36, .12, .16, -.10),
             (4, .66, .72, .20, .42, .06, .08), (3, .58, .68, .40, .28, -.20, .15), (4, .64, .62, .28, -.10, .12, -.14)]
RANGS, DEMI = 57, 3  # rangs le long de la nervure, colonnes par demi-limbe
PETIOLE = .07


def demi_largeur(t, lobes, largeur, creux, phase):
    """Contour : enveloppe plus large vers le bout, découpée en lobes ronds séparés par des sinus étroits."""
    s = np.clip((t - PETIOLE) / (1 - PETIOLE), 0, 1)
    env = s ** .95 * (1 - s) ** .42
    env /= .69 ** .95 * .31 ** .42
    onde = np.abs(np.sin(math.pi * ((lobes + .5) * s ** .92 + phase * s * (1 - s)))) ** .50
    decoupe = 1 - creux * (1 - onde) * np.clip(s * 5, 0, 1) * np.clip((1 - s) * 9, 0, 1)
    return np.maximum(largeur / 2 * env * decoupe, .011 * (1 - s))


def feuille(i):
    lobes, largeur, creux, pli, courbe, torsion, phase = VARIANTES[i]
    t = np.linspace(0, 1, RANGS)
    g, d = demi_largeur(t, lobes, largeur, creux, phase), demi_largeur(t, lobes, largeur * .95, creux, -phase * .8)
    P, UV, NER = [], [], []
    for k, y in enumerate(t):
        for c in range(-DEMI, DEMI + 1):
            a = c / DEMI
            x = (g[k] if a < 0 else d[k]) * a
            lim = np.clip((y - PETIOLE) / .12, 0, 1)
            yy = y + .20 * abs(x) * lim  # lobes tournés vers le bout
            z = pli * abs(x) * lim - courbe * y * y * .5 + .035 * math.sin(9 * y + 2.2 * a + i) * abs(a) * lim
            an = torsion * y * 1.5
            P.append((x * math.cos(an) - z * math.sin(an) * .5, yy, z + x * math.sin(an)))
            UV.append((.5 + x / largeur, y))
            # phase des nervures : demi-entière au milieu d'un lobe, les nervures montent vers le bout
            s = np.clip((y - .42 * abs(x) - PETIOLE) / (1 - PETIOLE), 0, 1)
            NER.append((lobes + .5) * s ** .92 + (phase if a < 0 else -phase * .8) * s * (1 - s))
    n = 2 * DEMI + 1
    F = [(k * n + c, k * n + c + 1, (k + 1) * n + c + 1, (k + 1) * n + c) for k in range(RANGS - 1) for c in range(n - 1)]
    return np.array(P), F, np.array(UV), np.array(NER)
