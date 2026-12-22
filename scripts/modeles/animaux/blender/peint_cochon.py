"""Cochon, étape 2 : peau rose toute douce, joues et groin plus vifs, soies fines, taches rondes teintées par la robe."""
from toile import *  # noqa: F401,F403
from toile import AO, C, H, M, N, P, R, an, ax, bruit, ch, couche, detail, dit, duvet, finit, hexa, lisse, melange, norme, np, paves, poil, tache, x, y, z, F

peau = (M == 0) | (M == 6)
tete = lisse(-.02, .05, an.en_tete(P))
# sous le collier : la peau se découvre quand la tête descend, donc sans ombre cuite
g = np.flatnonzero((M == 0) & (np.abs(an.en_tete(P)) < .075))
AO[g] = np.maximum(AO[g], .88)
flux = np.tile(np.array([0, -.35, -1], F), (len(P), 1))
flux = melange(flux, np.array([0, -1, -.1], F), lisse(.24, .16, y))
flux = melange(flux, norme(P - np.array([0, .600, .620], F)) + np.array([0, .05, -.3], F), tete)
flux = couche(flux)
fin, moyen = poil(flux, 560, .012, 11, 11), poil(flux, 260, .022, 11, 12)
dit("poil")
g1, g2 = bruit(P, 5, 41), bruit(P, 15, 42)
q = np.stack([ax, y, z], 1)


def halo(c, r):
    return np.exp(-(((q - np.array(c, F)) / np.array(r, F)) ** 2).sum(1))


rose, clair, vif = hexa("#f4b9ab"), hexa("#fbd7ca"), hexa("#ea8d86")
c = melange(np.tile(rose, (len(P), 1)), clair, np.clip(.30 + .22 * g1 + .35 * lisse(.2, -.8, N[:, 1]) + .10 * g2, 0, 1))
joues = halo((.150, .490, .450), (.052, .040, .060))
c = melange(c, vif, np.clip(.62 * joues + .30 * lisse(.12, .05, y) + .28 * (M == 6), 0, .8))
c = melange(c, hexa("#d98078"), np.clip(.8 * (1 - AO), 0, .5))
c = melange(c, hexa("#b08262"), .42 * lisse(.095, .035, y + .020 * g2) * (M == 0))  # un peu de terre au bas des pattes
C[:] = c * np.clip(1 + .010 * fin + .007 * moyen, .85, 1.12)[:, None]
H[:] = .00005 * fin + .00004 * moyen + .00005 * bruit(P, 210, 43)
R[:] = .52 + .04 * bruit(P, 40, 44)
detail[:] = np.clip(.5 + .022 * fin + .016 * moyen + .04 * g1 + .05 * N[:, 1], .25, .8)

# ---- taches rondes ----
Q = P + np.stack([bruit(P, 7, k) for k in (21, 22, 23)], 1) * .014
f = np.full(len(P), 9, F)
for ct, r in (((-.13, .56, -.06), (.17, .11, .115)), ((.16, .50, -.21), (.13, .115, .105)), ((-.20, .36, -.24), (.10, .070, .075)), ((.20, .42, .055), (.10, .070, .065)),
              ((-.21, .38, .03), (.08, .042, .045)), ((.12, .600, -.02), (.055, .05, .042)), ((-.125, .640, .455), (.085, .092, .105)), ((-.165, .770, .355), (.10, .11, .11))):
    f = np.minimum(f, (np.linalg.norm((Q - np.array(ct, F)) / np.array(r, F), axis=1) - 1) * min(r))
tache[:] = lisse(.0045, -.0045, f + .0010 * fin + .0010 * moyen) * (M == 0) * (y > .20)

# ---- groin, oreilles, bouche, yeux ----
g = np.flatnonzero((M == 0) & (z > .46))
grn = lisse(1.05, .97, np.sqrt((x[g] / .0840) ** 2 + ((y[g] - .508) / .0700) ** 2)) * lisse(.545, .552, z[g] + .12 * (y[g] - .508))
w = lisse(.20, 0, paves(P[g], .0068, 5)[1])
c = melange(np.tile(hexa("#ee938b"), (len(g), 1)), hexa("#f6b3a8"), np.clip(.45 + .5 * bruit(P[g], 14, 51), 0, 1))
c = melange(c, hexa("#c3645f"), np.clip(.05 * w + .55 * lisse(.80, .35, AO[g]), 0, .8))
nar = lisse(1.10, .82, np.sqrt(((ax[g] - .0300) / .0130) ** 2 + ((y[g] - .5100) / .0210) ** 2))
c = melange(c, hexa("#7a3436"), .85 * nar)
C[g] = melange(C[g], c, grn)
H[g] = H[g] * (1 - grn) - grn * .00010 * w
R[g] = R[g] * (1 - grn) + .34 * grn
b = lisse(.0062, .0022, ch.tube(q[g], [p[:3] + (.0001,) for p in an.BOUCHE]))
C[g] = melange(C[g], hexa("#9c4a48"), .75 * b)
tache[g] *= (1 - grn) * (1 - b)
con = np.full(len(P), 9, F)
g = np.flatnonzero((M == 0) & (y > .68) & (ax > .06))
con[g] = ch.champ(q[g], [("e", *s[1:]) for s in an.CONQUES])
con = lisse(.006, -.002, con + .001 * moyen)
C[:] = melange(C, hexa("#e88c84") * (1 + .03 * moyen)[:, None], .80 * con)
tache *= 1 - con
d = np.linalg.norm(q - an.OEIL.centre.astype(F), axis=1) / an.OEIL.rayon
C[:] = melange(C, hexa("#e79a90"), .40 * lisse(1.40, 1.12, d) * (M == 0))
lis = lisse(1.15, 1.06, d) * (M == 0)
C[:] = melange(C, hexa("#5a302e"), .80 * lis)
tache *= 1 - lis
duvet[:] = .3 * peau
dit("couleurs")
finit()
