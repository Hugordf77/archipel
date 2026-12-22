"""Tête du golem, relevée sur l'image agrandie onze fois (pixels de la vue de face).

crane  : un seul dôme de grandes plaques hexagonales ; son bord inférieur fait l'arcade et surplombe le visage.
visage : bloc carré ; orbites rondes, deux fissures qui descendent des yeux, bouche fine, menton bombé.
nez    : coin court et plat, plus large en bas.
"""
import numpy as np

from cotes import AXE, PX, SOL

F = np.float32
YC = -.24          # milieu de la tête en profondeur
AVANT_CRANE = -.605
AVANT_VISAGE = -.548
XV = 417.0         # milieu du visage

# centres des plaques visibles de face ; les autres sont tirées au hasard derrière
PLAQUES = [(385.5, 43), (394.5, 40.5), (407.5, 37.5), (425.5, 38), (440, 40), (450, 41),
           (390, 30), (401, 24), (417, 23.5), (432.5, 26), (444.5, 29), (409, 14.5), (428, 15)]
YEUX_PX = [(408.5, 51.5), (434.5, 52.3)]


def m(x, y, prof=0.0):
    return np.array([(x - AXE) / PX, prof, (SOL - y) / PX])


def u(*v):
    v = np.array(v, float)
    return v / np.linalg.norm(v)


CENTRE = {"crane": m(417, 48, YC), "visage": m(XV, 64, YC), "nez": m(421.5, 56, -.52)}
DEMI = np.array([.302, .392, .305])  # demi-axes du dôme


def sur_dome(d):
    return d / np.sqrt(((d / DEMI) ** 2).sum(-1, keepdims=True))


def centres_plaques():
    """Centres des plaques sur le dôme, repère du crâne."""
    c = CENTRE["crane"]
    res = []
    for x, y in PLAQUES:
        q = m(x, y) - c
        e = 1 - (q[0] / DEMI[0]) ** 2 - (q[2] / DEMI[2]) ** 2
        res.append([q[0], -DEMI[1] * np.sqrt(max(e, .02)), q[2]])
    r = np.random.default_rng(4)
    while len(res) < 34:
        d = r.normal(size=3)
        d[2] = abs(d[2]) * .9 + .05
        q = sur_dome(u(*d))
        if q[1] > -.12 and min(np.linalg.norm(q - p) for p in res) > .135:
            res.append(list(q))
        elif r.random() < .004:
            break
    return np.array(res)


def plans(nom):
    """Même contrat que roches.plans : (centre, normales, distances, sommets)."""
    from roches import sommets
    r = np.random.default_rng(9)
    c = CENTRE[nom]
    if nom == "crane":
        p = centres_plaques()
        n = p / DEMI ** 2
        n /= np.linalg.norm(n, axis=1)[:, None]
        n = n + r.normal(size=n.shape) * .065
        n /= np.linalg.norm(n, axis=1)[:, None]
        d = (n * p).sum(1) + .004
        n, d = np.vstack([n, [0, 0, -1], [0, 1, 0]]), np.append(d, [.030, .34])
    elif nom == "visage":
        a = -AVANT_VISAGE + YC  # du centre à l'avant
        lx = .268
        P = [((0, -1, .04), a), ((-.50, -.86, 0), a * .86 + lx * .43), ((.50, -.86, 0), a * .86 + lx * .43),
             ((-.90, -.42, -.02), lx * .985 + .05), ((.90, -.42, -.02), lx * .985 + .05), ((-1, 0, -.03), lx), ((1, 0, -.03), lx),
             ((-.62, -.36, -.70), .338), ((.64, -.34, -.69), .342), ((0, -.62, -.78), .315), ((0, 0, -1), .165), ((0, 0, 1), .16), ((0, 1, 0), .26)]
        n = np.array([u(*(np.array(v) + r.normal(size=3) * .012)) for v, _ in P])
        d = np.array([x for _, x in P])
    else:
        P = [((0, -.93, .37), .058), ((-.80, -.50, .32), .050), ((.80, -.50, .32), .050), ((-.97, 0, .25), .057), ((.97, 0, .25), .057),
             ((0, -.25, -.97), .056), ((0, 0, 1), .052), ((0, 1, 0), .08), ((-.5, -.5, -.7), .078), ((.5, -.5, -.7), .078)]
        n = np.array([u(*(np.array(v) + r.normal(size=3) * .02)) for v, _ in P])
        d = np.array([x for _, x in P])
    return c, n, d, sommets(n, d)


# fissures du visage (v3) : tracés en pixels, largeur et profondeur (m)
FENTES = {"visage": [
    ([(406, 69.6), (413, 68.6), (421, 68.2), (428, 68.7), (432.5, 71), (435.5, 75), (436.8, 80)], .0105, .030),  # bouche, puis bord du menton
    ([(408, 59), (405.5, 63), (402.5, 68), (402, 72), (405, 80), (407, 85)], .0125, .032),   # de l'œil droit au coin de la bouche
    ([(437.6, 60), (438, 66), (437.4, 73), (437, 85)], .0130, .034),                       # de l'œil gauche au bas
    ([(441.5, 63), (446, 67.5)], .006, .012)]}


def forme_crane(P, f):
    """Bord du casque : arqué, plus bas sur les tempes."""
    z0 = m(0, 44.6)[2] - CENTRE["crane"][2] - .75 * np.minimum((P[:, 0] + .005) ** 2, .1)
    z0 = np.where(P[:, 1] < .10, z0, z0 - .02)
    return np.maximum(f, (z0 - P[:, 2]).astype(F))


def forme_visage(P, f):
    Q = P + CENTRE["visage"].astype(F)
    av = Q[:, 1] - F(AVANT_VISAGE)
    for x, y in YEUX_PX:
        e = m(x, y)
        a, b = Q[:, 0] - F(e[0]), Q[:, 2] - F(e[2])
        ray = np.sqrt((a / .066) ** 2 + (b / .056) ** 2)
        f = np.maximum(f, np.minimum((1 - ray) * .055, .100 - av))      # orbite ronde à fond plat
        f = np.maximum(f, .068 - av - 1.5 * np.maximum(F(m(0, 54.5)[2]) - Q[:, 2], 0))  # tout le haut recule sous l'arcade : ombre portée
    # lèvre supérieure en retrait : la pierre recule du menton vers le dessous du nez
    haut, bas = m(0, 59)[2], m(0, 68.6)[2]
    t = np.clip((Q[:, 2] - bas) / (haut - bas), 0, 1)
    cote = np.maximum(np.abs(Q[:, 0] - F(m(420, 0)[0])) - .125, 0)  # s'éteint avant les fissures des joues
    f = np.where(Q[:, 2] > bas, np.maximum(f, (.012 + .012 * t) - .9 * cote - av), f)
    # menton bombé
    k = np.sqrt(((Q[:, 0] - F(m(420, 0)[0])) / .19) ** 2 + ((Q[:, 2] - F(m(0, 77)[2])) / .12) ** 2)
    f = np.where(Q[:, 2] <= bas, np.maximum(f, .034 * np.clip(k - .25, 0, 1.2) ** 2 - .9 * cote - av), f)
    return f


def halo_yeux(p):
    """Lueur des yeux sur la pierre autour (0 à 1), points dans le repère du monde."""
    h = np.zeros(len(p))
    for x, y in YEUX_PX:
        e = m(x, y)
        d = np.sqrt((p[:, 0] - e[0]) ** 2 + (p[:, 2] - e[2]) ** 2)
        h = np.maximum(h, np.clip(1 - (d - .038) / .075, 0, 1))
    return np.where(p[:, 1] < -.40, h, 0)
