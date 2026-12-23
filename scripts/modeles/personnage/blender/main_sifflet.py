"""Main du sifflet (PER-001) : la main du joueur côté x > 0, index et majeur tendus, les deux autres doigts repliés sous
le pouce, pour siffler entre ses doigts en appelant l'aigle. Même atelier, même poignet et mêmes doigts que le poing
(finitions.py, champ_main). Les deux doigts ont chacun trois os : le poing s'ouvre pendant que la main monte à la bouche.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P scripts/modeles/personnage/blender/main_sifflet.py

Écrit src/models/personnage/corps/mainSifflet.gen.js (lecture : entities/character/mainSifflet.js).
"""
import base64
import json
import os
import sys

import bpy
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
import atelier as A  # noqa: E402

SORTIE = os.path.join(ICI, "../../../../src/models/personnage/corps/mainSifflet.gen.js")
TRIANGLES = 5200
# doigts tendus (index, majeur) : jointure, deux articulations, bout ; rayons. Ils se rejoignent vers le bout, un peu
# pliés vers la paume (−x), pour entrer ensemble entre les lèvres.
TENDUS = (
    dict(p=((0.1785, 0.5900, 0.0370), (0.1752, 0.5640, 0.0332), (0.1690, 0.5400, 0.0286), (0.1610, 0.5170, 0.0242)), r=(0.0134, 0.0122, 0.0104, 0.0078)),
    dict(p=((0.1800, 0.5880, 0.0125), (0.1768, 0.5600, 0.0118), (0.1706, 0.5340, 0.0112), (0.1622, 0.5120, 0.0100)), r=(0.0137, 0.0125, 0.0106, 0.0080)),
)
# annulaire et auriculaire repliés, comme dans le poing : z, rayon, remontée, retrait du dos
REPLIES = ((-0.0118, 0.0130, 0.0010, 0.0012), (-0.0322, 0.0108, 0.0062, 0.0046))
# pouce couché en travers de la paume, le bout sur l'annulaire
POUCE = ((0.1500, 0.6400, 0.0200), (0.1290, 0.6150, 0.0375), (0.1180, 0.5915, 0.0110))


def enroule(z, r, b, ret):
    return [(0.1815 - ret, 0.5870 + b * 0.4, z * 0.97), (0.1735 - ret * 0.6, 0.5735 + b, z), (0.1580, 0.5665 + b, z), (0.1415, 0.5665 + b, z * 0.99), (0.1310, 0.5755 + b, z * 0.97), (0.1335, 0.5880 + b, z * 0.95)]


def champs(g):
    """Champ de la main, et champ de chaque doigt tendu (pour les poids)."""
    # (poignet aminci : la main plie, il ne doit pas sortir de la manche)
    f = g.capsule((0.1590, 0.6900, -0.0010), (0.1640, 0.6420, 0.0000), 0.0170, 0.0272, (1, 1, 0.96))
    f = A.union(f, g.ellipsoide((0.1650, 0.6130, 0.0030), (0.0290, 0.0430, 0.0430)), 0.026)
    f = A.union(f, g.ellipsoide((0.1675, 0.5990, 0.0040), (0.0285, 0.0270, 0.0470)), 0.016)
    rep = None
    for z, r, b, ret in REPLIES:
        L = enroule(z, r, b, ret)
        d = None
        for i in range(5):
            c = g.capsule(L[i], L[i + 1], r * (1.04 - 0.02 * i), r * (1.02 - 0.02 * i))
            d = c if d is None else A.union(d, c, 0.005)
        rep = d if rep is None else A.union(rep, d, 0.0024)
    f = A.union(f, rep, 0.0110)
    doigts = []
    for t in TENDUS:
        p, r = t["p"], t["r"]
        d = None
        for i in range(3):
            c = g.capsule(p[i], p[i + 1], r[i], r[i + 1])
            d = c if d is None else A.union(d, c, 0.006)
        # articulations un peu plus larges que les phalanges
        for i in (1, 2):
            d = A.union(d, g.ellipsoide(p[i], (r[i] * 1.0, r[i] * 0.75, r[i] * 1.07)), 0.006)
        doigts.append(d)
    f = A.union(f, A.union(doigts[0], doigts[1], 0.0008), 0.0080)
    a, b, c = POUCE
    po = A.union(g.capsule(a, b, 0.0200, 0.0152), g.capsule(b, c, 0.0148, 0.0122), 0.009)
    haut = A.lisse(0.600, 0.625, g.Y)
    f = A.union(f, po, 0.0030) * (1 - haut) + A.union(f, po, 0.0150) * haut
    return f.astype(A.F32), doigts


def au_point(g, f, p):
    """Valeur du champ f (grille g) aux points p, trilinéaire."""
    q = np.clip((p - g.mini) / g.pas, 0, np.array(f.shape) - 1.001)
    i = q.astype(int)
    t = q - i
    s = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = np.abs(1 - dx - t[:, 0]) * np.abs(1 - dy - t[:, 1]) * np.abs(1 - dz - t[:, 2])
                s = s + w * f[i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz]
    return s


def ongle(p, h, c, dehors, demi):
    """Plaque lisse au bout d'un doigt, bordée d'un sillon ; dehors : direction de sa face."""
    dehors = np.asarray(dehors, float) / np.linalg.norm(dehors)
    axe = np.cross(dehors, [0.0, 0.0, 1.0])
    axe /= np.linalg.norm(axe)
    lat = np.cross(axe, dehors)
    d = p - np.asarray(c)
    rr = np.sqrt(((d @ lat) / demi) ** 2 + ((d @ axe) / (demi * 1.15)) ** 2) + 9 * ((d @ dehors) < 0.002)
    k = A.lisse(1.06, 0.94, rr)
    h += 0.0005 * k - 0.0006 * A.cloche(rr - 1.14, 0.12)
    return k


def main():
    g = A.Grille((0.090, 0.492, -0.056), (0.212, 0.700, 0.070), 0.0009)
    f, doigts = champs(g)
    o = g.maille(f, "MainSifflet", 3)
    me = o.data
    p, n = A.vers_jeu(A.sommets(me)), A.vers_jeu(A.normales(me))
    h = np.zeros(len(p))
    # plis des articulations : sur le dos et sous la pulpe
    for t in TENDUS:
        for i in (1, 2):
            c, r = np.array(t["p"][i]), t["r"][i]
            axe = np.array(t["p"][i + 1]) - np.array(t["p"][i - 1])
            axe /= np.linalg.norm(axe)
            d = (p - c) @ axe
            pres = A.lisse(r * 1.5, r * 1.15, np.linalg.norm((p - c) - d[:, None] * axe, axis=1))
            for e, k in ((-0.0022, 0.6), (0.0016, 0.8)):
                h -= 0.00036 * k * A.cloche(d - e, 0.0009) * pres
    ong = np.zeros(len(p))
    for t in TENDUS:
        q, b = np.array(t["p"][2]), np.array(t["p"][3])
        axe = (b - q) / np.linalg.norm(b - q)
        dehors = np.array([1.0, 0, 0]) - axe[0] * axe
        dehors /= np.linalg.norm(dehors)
        ong = np.maximum(ong, ongle(p, h, b - axe * 0.0010 + dehors * t["r"][3] * 0.9, dehors, 0.0060))
    p2 = p + n * h[:, None]
    A.pose_sommets(me, A.vers_blender(p2))
    # allégé pour le jeu
    m = o.modifiers.new("alleger", "DECIMATE")
    m.ratio = TRIANGLES / (len(me.polygons) * 2)
    deg = bpy.context.evaluated_depsgraph_get()
    fin = o.evaluated_get(deg).to_mesh()
    V, N, F = A.vers_jeu(A.sommets(fin)), A.vers_jeu(A.normales(fin)), A.triangles(fin)
    # bord du poignet, caché dans la manche : ouvert (on retire le bouchon plat du haut)
    F = F[~(V[F][:, :, 1] > 0.6900).all(1)]
    # occlusion douce lue dans le champ : à quelle distance de la peau le dehors redevient libre
    ao = np.ones(len(V))
    entre = np.maximum(0, 1 - np.abs(au_point(g, doigts[0], V) - au_point(g, doigts[1], V)) / 0.0030) * A.lisse(0.592, 0.578, V[:, 1])
    ao -= 0.35 * entre
    for d, k in ((0.003, 0.30), (0.007, 0.30), (0.013, 0.25)):
        ao -= k * np.clip(1 - au_point(g, f, V + N * d) / d, 0, 1)
    ao = np.maximum(ao, 0.45)
    # rougeurs des articulations, des bouts et de l'ongle clair
    rose = np.zeros(len(V))
    for t in TENDUS:
        for i, k in ((0, 0.5), (1, 0.7), (2, 0.6), (3, 1.0)):
            rose = np.maximum(rose, k * A.cloche(np.linalg.norm(V - np.array(t["p"][i]), axis=1), 0.0155))
    for z, r, b, ret in REPLIES:
        rose = np.maximum(rose, 0.7 * A.cloche(np.hypot(V[:, 1] - 0.5735 - b, V[:, 2] - z), 0.013) * A.lisse(0.160, 0.178, V[:, 0]))
    rose = np.maximum(rose, A.cloche(np.linalg.norm(V - np.array(POUCE[2]), axis=1), 0.017))
    # poids : la main, puis trois phalanges par doigt
    champ = [au_point(g, d, V) for d in doigts]
    W = np.zeros((len(V), 7))
    for j, t in enumerate(TENDUS):
        autre = champ[1 - j]
        part = A.lisse(0.0035, -0.0035, champ[j] - autre)
        pr = [np.array(q) for q in t["p"]]
        axe = (pr[3] - pr[0]) / np.linalg.norm(pr[3] - pr[0])
        s = (V - pr[0]) @ axe
        s1, s2 = (pr[1] - pr[0]) @ axe, (pr[2] - pr[0]) @ axe
        a = A.lisse(-0.004, 0.010, s) * A.lisse(0.0075, 0.0025, champ[j])  # sorti de la paume
        b, c = A.lisse(s1 - 0.006, s1 + 0.006, s), A.lisse(s2 - 0.005, s2 + 0.005, s)
        for i, w in enumerate((a * (1 - b), a * b * (1 - c), a * b * c)):
            W[:, 1 + j * 3 + i] = w * part
    W[:, 0] = np.clip(1 - W[:, 1:].sum(1), 0, 1)
    # quatre os au plus
    ordre = np.argsort(-W, 1)[:, :4]
    P = np.take_along_axis(W, ordre, 1)
    P /= P.sum(1, keepdims=True)
    util = np.unique(F)
    neuf = np.full(len(V), -1)
    neuf[util] = np.arange(len(util))
    V, N, ao, rose, ordre, P, F = V[util], N[util], ao[util], rose[util], ordre[util], P[util], neuf[F]
    lo, hi = V.min(0), V.max(0)
    brut = (np.round((V - lo) / (hi - lo) * 65535).astype("<u2").tobytes() + F.astype("<u2").tobytes()
            + np.round(np.clip(N, -1, 1) * 127).astype(np.int8).tobytes()
            + np.round(np.clip(np.stack([ao, rose], 1), 0, 1) * 255).astype(np.uint8).tobytes()
            + ordre.astype(np.uint8).tobytes() + np.round(P * 255).astype(np.uint8).tobytes())
    s = dict(n=len(V), t=len(F), lo=[round(float(v), 6) for v in lo], hi=[round(float(v), 6) for v in hi],
             doigts=[[list(q) for q in t["p"]] for t in TENDUS], d=base64.b64encode(brut).decode())
    with open(SORTIE, "w") as fic:
        fic.write("// Généré par scripts/modeles/personnage/blender/main_sifflet.py : ne pas modifier à la main.\n")
        fic.write("// Main du sifflet, index et majeur tendus ; format et lecture : entities/character/mainSifflet.js\n")
        fic.write(f"export default {json.dumps(s, separators=(',', ':'))};\n")
    print("MAIN", len(V), len(F), "ao", round(float(ao.min()), 2), round(float(ao.mean()), 2), "os/poids max", W.sum(1).max())


main()
