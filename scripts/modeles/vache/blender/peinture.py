"""Vache, étape 2 : textures, calculées point par point dans l'espace du modèle (aucune couture visible).

Le poil est un bruit étiré le long du sens du pelage : chaque point de la texture moyenne le bruit pris sur une courte ligne qui suit la
peau. blender -b --factory-startup --python peinture.py -- <dossier>  → couleur, relief, masques (occlusion, rugosité, métal), robe
(part de la tache, teinte du poil dans la tache, longueur du duvet)."""
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import bpy
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [ICI, os.path.join(ICI, "../../animaux/blender")]
import anatomie as an  # noqa: E402
import champ as ch  # noqa: E402
import pieces  # noqa: E402
from champ import bruit, lisse  # noqa: E402

F = np.float32
SORTIE = os.path.abspath(sys.argv[sys.argv.index("--") + 1])
T0 = time.time()
d = np.load(os.path.join(SORTIE, "cartes.npz"))
couvert, MAT = d["couvert"], d["matiere"]
n = couvert.shape[0]
ij = np.flatnonzero(couvert)
P, N = d["position"].reshape(-1, 3)[ij].astype(F), d["normale"].reshape(-1, 3)[ij].astype(F)
M, AO, REL = MAT.ravel()[ij], d["occlusion"].ravel()[ij].astype(F), d["relief"].reshape(-1, 3)[ij].astype(F) * 2 - 1
N /= np.maximum(np.linalg.norm(N, axis=1), 1e-6)[:, None]
x, y, z = P.T
ax = np.abs(x)


def dit(*a):
    print("VACHE %4.0f s" % (time.time() - T0), *a, flush=True)


def hexa(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], F)


def norme(v):
    return v / np.maximum(np.linalg.norm(v, axis=1), 1e-6)[:, None]


def melange(a, b, t):
    t = np.asarray(t, F)[:, None]
    return a * (1 - t) + b * t


# ---- sens du poil ----
tete = lisse(-.02, .06, (P - pieces.COL.astype(F)) @ pieces.AXE.astype(F)) * lisse(.18, .26, z)
patte = lisse(.40, .28, y) * (1 - tete)
queue = lisse(-.505, -.535, z) * lisse(.07, .04, ax) * (y > .3)
ore = lisse(.135, .165, ax) * tete
flux = np.tile(np.array([0, -.42, -1], F), (len(P), 1))
flux = melange(flux, np.array([0, -1, -.12], F), patte)
epi = np.array([0, .965, .640], F)  # épi du front : le poil en part en étoile
face = norme(P - epi) + np.array([0, -.10, -.25], F)
flux = melange(flux, face, tete)
s = np.sign(x)
flux = melange(flux, np.stack([s, -.12 * np.ones_like(s), -.25 * np.ones_like(s)], 1), ore)
flux = melange(flux, np.array([0, -1, -.25], F), queue)
flux = norme(flux) + .26 * np.stack([bruit(P, 9, k) for k in (1, 2, 3)], 1) + .12 * np.stack([bruit(P, 31, k) for k in (4, 5, 6)], 1)
flux = norme(flux - N * (flux * N).sum(1)[:, None])
PEAU = np.flatnonzero(M == 0)


def poil(freq, longueur, pas, graine):
    """Bruit étiré le long du poil, sur `longueur` (m) ; ramené à moyenne 0, écart 1."""
    r = np.zeros(len(P), F)

    def lot(g):
        t = np.zeros(len(g), F)
        for k in np.linspace(-.5, .5, pas):
            t += bruit(P[g] + flux[g] * F(k * longueur), freq, graine) * (1 - abs(k))
        r[g] = t
    with ThreadPoolExecutor(3) as e:
        list(e.map(lot, np.array_split(PEAU, 24)))
    v = r[PEAU]
    r[PEAU] = (v - v.mean()) / v.std()
    return r


fin = poil(640, .011, 11, 11)
moyen = poil(300, .020, 11, 12)
meches = poil(95, .045, 11, 13)
dit("poil", len(PEAU))

# ---- robe ----
gros = np.stack([bruit(P, 7, k) for k in (21, 22, 23)], 1) * .016 + np.stack([bruit(P, 19, k) for k in (24, 25, 26)], 1) * .004
Q = P + gros
# taches de la vache d'origine : centre, rayons, inclinaison autour de x ; à droite (−x), à gauche (+x), sur le dos
TACHES = [
    ((-.10, .800, -.055), (.24, .125, .150), 0), ((-.22, .665, -.010), (.12, .085, .080), 0), ((-.20, .700, -.100), (.12, .090, .060), 0),
    ((-.16, .755, .270), (.13, .140, .082), -.25), ((-.21, .610, .320), (.12, .115, .092), 0),
    ((-.24, .505, .045), (.10, .058, .062), .5), ((-.24, .478, -.030), (.10, .052, .066), -.2),
    ((-.17, .760, -.360), (.12, .110, .105), 0), ((-.25, .575, -.265), (.08, .034, .034), 0), ((-.20, .390, -.365), (.10, .080, .070), 0),
    ((.19, .735, .260), (.12, .130, .085), -.2), ((.21, .600, .305), (.12, .110, .095), 0),
    ((.24, .555, -.060), (.10, .072, .090), 0), ((.23, .500, -.125), (.10, .060, .060), 0),
    ((.18, .770, -.345), (.13, .115, .100), 0), ((.20, .420, -.380), (.10, .062, .062), 0), ((.23, .430, .110), (.10, .042, .050), 0),
]
f = np.full(len(P), 9, F)
for c, r, a in TACHES:
    q = Q - np.array(c, F)
    if a:
        q = q @ ch.rot(a).astype(F)
    k = np.linalg.norm(q / np.array(r, F), axis=1)
    e = (k - 1) * min(r[1], r[2])
    h = np.clip(.05 - np.abs(f - e), 0, None) / .05
    f = np.minimum(f, e) - h * h * .0125
f = np.where((M != 0) | (tete > .02) | (queue > .5) | (y < .34), 9, f)
# œil gauche : du front à l'oreille
for c, r in (((.108, .950, .560), (.075, .068, .072)), ((.130, .985, .500), (.070, .055, .070)), ((.165, .955, .445), (.050, .060, .060))):
    f = np.minimum(f, np.where(M == 0, 0, 9) + (np.linalg.norm((P + gros * .6 - np.array(c, F)) / np.array(r, F), axis=1) - 1) * min(r))
bord = .0020 * meches + .0024 * moyen + .0014 * fin  # franges de poils au bord
tache = lisse(.0045, -.0045, f + bord)
tache[M == 6] = 1
pis = lisse(.010, -.002, ch.champ(np.stack([ax, y, z], 1), an.PIS) + .0035 * bruit(P, 26, 31)) * lisse(.365, .335, y) * (M == 0)
mufle = lisse(1.05, .96, np.sqrt((x / .140) ** 2 + ((y - .800) / .078) ** 2 + ((z - .705) / .082) ** 2) + .05 * bruit(P, 24, 32) + .007 * meches)
mufle *= (M == 0)
pavillon = ch.ellipsoide(np.stack([ax, y, z], 1), (.228, .950, .443), (.070, .038, .024), an.OREILLE_R)
pavillon = lisse(.004, -.004, pavillon + .002 * moyen) * (ax > .13) * (M == 0) * (N[:, 2] > -.1)
oe = np.stack([ax, y, z], 1) - an.OEIL.astype(F)
tour = lisse(.047, .036, np.linalg.norm(oe, axis=1) + .0016 * moyen) * (M == 0)  # peau nue autour de l'œil
nu = np.clip(pis + mufle + .9 * tour, 0, 1)

creme, clair, chaud = hexa("#f3e6d2"), hexa("#fdf6ea"), hexa("#d9bd97")
g1, g2 = bruit(P, 5, 41), bruit(P, 14, 42)
C = melange(np.tile(creme, (len(P), 1)), clair, np.clip(.35 + .3 * g1 + .25 * N[:, 1], 0, 1))
C = melange(C, chaud, np.clip(.42 * lisse(.34, .10, y) + .22 * lisse(.45, .32, y) * lisse(.1, -.5, N[:, 1]) + .10 * g2, 0, .6))
C = melange(C, hexa("#a98a63"), .45 * lisse(.13, .03, y + .02 * g2) * (M == 0))  # bas des pattes, un peu terreux
ton = 1 + .042 * fin + .026 * moyen + .016 * meches
C *= np.clip(ton, .70, 1.22)[:, None]
detail = np.clip(.5 * (1 + .085 * fin + .055 * moyen + .035 * meches + .10 * N[:, 1] + .08 * g1), .22, .85)
H = (.00022 * fin + .00022 * moyen + .00024 * meches)  # relief du poil, en mètres
R = np.full(len(P), .78, F) - .05 * np.clip(moyen, -1, 1)
MET = np.zeros(len(P), F)
duvet = np.ones(len(P), F)


# ---- mufle : peau à petits pavés, humide ----
def paves(p, taille, graine):
    """Distances aux deux germes les plus proches (Worley) : (f1, f2 − f1) en cellules."""
    q = p / F(taille)
    b = np.floor(q).astype(np.int64)
    a1, a2 = np.full(len(p), 9, F), np.full(len(p), 9, F)
    for i in range(-1, 2):
        for j in range(-1, 2):
            for k in range(-1, 2):
                c = b + (i, j, k)
                h = (c[:, 0] * 73856093 ^ c[:, 1] * 19349663 ^ c[:, 2] * 83492791 ^ graine * 7919) & 0x7fffffff
                g = np.stack([(h * m % 1000003) / 1000003 for m in (16807, 48271, 69621)], 1).astype(F)
                e = np.linalg.norm(c + g - q, axis=1).astype(F)
                a2 = np.where(e < a1, a1, np.minimum(a2, e))
                a1 = np.minimum(a1, e)
    return a1, a2 - a1


g = np.flatnonzero(mufle > .01)
w1, w2 = paves(P[g], .0062, 5)
sillon = lisse(.20, .0, w2)
rose, vif, brun = hexa("#eaa79c"), hexa("#f3bfb2"), hexa("#b56f69")
c = melange(np.tile(rose, (len(g), 1)), vif, np.clip(.5 + .5 * bruit(P[g], 16, 51), 0, 1))
c = melange(c, brun, np.clip(.12 * sillon + .55 * lisse(.80, .35, AO[g]), 0, .9))
q = np.stack([ax[g], y[g], z[g]], 1)
nas = lisse(1.15, .75, np.linalg.norm((q - np.array([.051, .833, .716], F)) / np.array([.018, .026, .020], F), axis=1))
c = melange(c, hexa("#6d3a3c"), .85 * nas)
bch = lisse(.0075, .0030, ch.tube(q, [b[:3] + (.0001,) for b in an.BOUCHE]))
c = melange(c, hexa("#8c4a49"), .75 * bch)
m = mufle[g]
C[g] = melange(C[g], c, m)
H[g] = H[g] * (1 - m) + m * (-.00030 * sillon + .00012 * bruit(P[g], 300, 52))
R[g] = R[g] * (1 - m) + m * (.40 + .07 * bruit(P[g], 30, 53) + .06 * sillon)
duvet[g] *= 1 - m

# ---- pis, oreilles, tour de l'œil ----
c = melange(np.tile(hexa("#eeb2a4"), (len(P), 1)), hexa("#dd9288"), np.clip(.35 + .4 * g2 + .6 * lisse(.21, .15, y), 0, 1))
c *= (1 + .025 * fin + .03 * moyen)[:, None]
C = melange(C, c, pis)
H *= 1 - .65 * pis
R = R * (1 - pis) + .58 * pis
duvet *= 1 - .8 * pis
veine = np.exp(-(bruit(P, 22, 61) / .06) ** 2) * pis
C = melange(C, hexa("#c98a92"), .22 * veine)
c = melange(np.tile(hexa("#e9a99c"), (len(P), 1)), hexa("#b96f68"), np.clip(1.2 * (1 - AO), 0, 1)) * (1 + .05 * moyen + .04 * fin)[:, None]
C = melange(C, c, pavillon * .92)
C = melange(C, hexa("#d99a8e"), .55 * tour * (1 - .5 * lisse(.034, .045, np.linalg.norm(oe, axis=1))))
lis = lisse(.0365, .0335, np.linalg.norm(oe, axis=1)) * (M == 0)  # bord des paupières, sombre
C = melange(C, hexa("#4a2c2a"), .85 * lis)
R = R * (1 - lis) + .4 * lis
H *= 1 - .8 * tour
duvet *= (1 - .9 * tour) * (1 - .5 * pavillon)
tache *= (1 - mufle) * (1 - pis) * (1 - .85 * lis) * (1 - pavillon)

# ---- œil : perle noire, comme sur la vache d'origine ; à peine plus claire en bas, le reflet vient de la lumière ----
g = np.flatnonzero(M == 1)
v = (oe[g] / an.RAYON) @ an.HAUT_OEIL.astype(F)
C[g] = melange(np.tile(hexa("#070506"), (len(g), 1)), hexa("#1c1210"), .7 * lisse(.0, -.8, v))
R[g], H[g] = .05, 0
AO[g] = 1

# ---- corne, sabots, cuir, laiton, mèches ----
g = np.flatnonzero(M == 2)
u = lisse(1.02, 1.135, y[g])
w = bruit(P[g] * np.array([1, .22, 1], F), 330, 81)
c = melange(np.tile(hexa("#cdb88c"), (len(g), 1)), hexa("#eadfbf"), np.clip(1.6 * u, 0, 1))
c = melange(c, hexa("#4b3a2c"), lisse(.62, 1.0, u + .05 * w))
c = melange(c, hexa("#8f7449"), .55 * lisse(1.035, 1.005, y[g])) * (1 + .09 * w + .05 * bruit(P[g], 60, 82))[:, None]
C[g], H[g], R[g] = c, .00035 * w, .46 - .12 * u
g = np.flatnonzero(M == 3)
w = bruit(P[g] * np.array([1, .12, 1], F), 420, 83)
c = melange(np.tile(hexa("#3f3532"), (len(g), 1)), hexa("#6b5a4d"), np.clip(.30 + .35 * bruit(P[g], 35, 84) + .4 * lisse(.03, .06, y[g]), 0, 1)) * (1 + .13 * w)[:, None]
c = melange(c, hexa("#8b7150"), .55 * lisse(.020, .002, y[g] + .008 * bruit(P[g], 50, 85)))
C[g], H[g], R[g] = c, .00035 * w, .52
g = np.flatnonzero(M == 4)
h = (P[g] - pieces.COL.astype(F)) @ pieces.AXE.astype(F)
w = bruit(P[g], 260, 86)
an_ = np.arctan2(P[g, 0], -((P[g] - pieces.COL.astype(F)) @ np.cross(pieces.AXE, [1., 0, 0]).astype(F)))
c = np.tile(hexa("#3f6cae"), (len(g), 1)) * (1 + .10 * w + .12 * bruit(P[g], 24, 87))[:, None]
use = lisse(.0165, .0205, np.abs(h)) * (.55 + .45 * bruit(P[g], 60, 88))
c = melange(c, hexa("#9fb4cf"), .55 * np.clip(use, 0, 1))
fil = lisse(.0016, .0008, np.abs(np.abs(h) - .0140))  # surpiqûre
pt = fil * (np.sin(an_ * 112) > -.35)
c = melange(c, hexa("#e9dcc0"), .9 * pt)
C[g], R[g] = c, .60 - .12 * np.clip(use, 0, 1)
H[g] = .00022 * w - .0006 * fil + .0011 * pt
g = np.flatnonzero(M == 5)
w = bruit(P[g], 55, 89)
creux = lisse(.85, .35, AO[g])
c = melange(np.tile(hexa("#d9a441"), (len(g), 1)), hexa("#f1cd78"), np.clip(.5 + .5 * w, 0, 1))
c = melange(c, hexa("#6a4a22"), np.clip(.75 * creux + .10 * (bruit(P[g], 170, 90) > .45), 0, .9))
C[g], R[g], MET[g], H[g] = c, .34 + .16 * creux + .07 * w, 1 - .5 * creux, .00025 * bruit(P[g] * np.array([1, .3, 1], F), 240, 91)
for k in (6, 7):
    g = np.flatnonzero(M == k)
    w = bruit(P[g] * np.array([1, .10, .5 if k == 7 else 1], F), 520, 92)
    C[g] = (hexa("#efe0ca") if k == 7 else creme) * (1 + .07 * w)[:, None]
    detail[g], H[g], R[g] = np.clip(.5 + .11 * w, .2, .8), .0005 * w, .72
duvet[M != 0] = 0
dit("couleurs")

# ---- relief : hauteur du poil ajoutée au relief sculpté ----
carte = np.zeros(n * n, F)
carte[ij] = H
carte = carte.reshape(n, n)
pos = np.zeros((n * n, 3), F)
pos[ij] = P
pos = pos.reshape(n, n, 3)


def pente(axe):
    a, b = np.roll(carte, -1, axe), np.roll(carte, 1, axe)
    l = np.linalg.norm(np.roll(pos, -1, axe) - np.roll(pos, 1, axe), axis=2)
    ok = np.roll(couvert, -1, axe) & np.roll(couvert, 1, axe) & (l < .02)
    return np.where(ok, (a - b) / np.maximum(l, 2e-4), 0).ravel()[ij]


REL[:, 2] = np.maximum(REL[:, 2], .2)
REL[:, 0] -= np.clip(pente(1), -.8, .8)
REL[:, 1] -= np.clip(pente(0), -.8, .8)
REL = norme(REL)
AO = np.clip(AO, 0, 1) ** .85 * np.clip(1 + .05 * meches + .04 * moyen, .8, 1.05)


def ecrit(nom, v):
    """Remplit le vide entre les îlots de proche en proche, puis enregistre."""
    im = np.zeros((n * n, 3), F)
    im[ij] = np.clip(v, 0, 1)
    pyr = [(im.reshape(n, n, 3), couvert[..., None].astype(F))]
    while pyr[-1][0].shape[0] > 4:
        c, w = pyr[-1]
        k = c.shape[0] // 2
        pyr.append((c.reshape(k, 2, k, 2, 3).sum((1, 3)), w.reshape(k, 2, k, 2, 1).sum((1, 3))))
    r = pyr[-1][0] / np.maximum(pyr[-1][1], 1e-6)
    for c, w in pyr[-2::-1]:
        r = np.where(w > 0, c / np.maximum(w, 1e-6), r.repeat(2, 0).repeat(2, 1))
    b = bpy.data.images.new(nom, n, n, alpha=False)
    b.colorspace_settings.name = "Non-Color"
    b.pixels.foreach_set(np.concatenate([r, np.ones((n, n, 1), F)], 2).ravel())
    b.filepath_raw, b.file_format = os.path.join(SORTIE, nom + ".png"), "PNG"
    b.save()


ecrit("couleur", C)
ecrit("relief", REL * .5 + .5)
ecrit("masques", np.stack([AO, R, MET], 1))
ecrit("robe", np.stack([tache, detail, duvet], 1))
dit("textures écrites")
