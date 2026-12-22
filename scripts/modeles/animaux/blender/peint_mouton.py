"""Mouton, étape 2 : toison (matière de laine.py, teintée par la robe), visage et pattes à poil ras rosé, nez rose, oreilles."""
from toile import *  # noqa: F401,F403
from toile import AO, C, H, M, N, P, R, SORTIE, an, ax, bruit, ch, couche, detail, dit, duvet, finit, hexa, lisse, melange, norme, np, paves, poil, tache, x, y, z, F

laine = an.part_laine(P) * (M == 0)
tete = lisse(-.02, .05, an.en_tete(P))
flux = np.tile(np.array([0, -1, -.15], F), (len(P), 1))
flux = melange(flux, norme(P - np.array([0, .735, .500], F)) + np.array([0, -.10, -.25], F), tete)
s = np.sign(x)
flux = melange(flux, np.stack([s, -.15 * np.ones_like(s), -.2 * np.ones_like(s)], 1), lisse(.125, .15, ax) * tete)
flux = couche(flux)
fin, moyen = poil(flux, 700, .008, 9, 11), poil(flux, 330, .015, 9, 12)
dit("poil")

# ---- peau à poil ras ----
g1, g2 = bruit(P, 6, 41), bruit(P, 17, 42)
q = np.stack([ax, y, z], 1)
rose, clair, vif = hexa("#f2cdbd"), hexa("#fae3d6"), hexa("#e8a497")
c = melange(np.tile(rose, (len(P), 1)), clair, np.clip(.40 + .30 * g1 + .25 * N[:, 1], 0, 1))
joue = np.exp(-(((q - np.array([.075, .662, .430], F)) / np.array([.034, .028, .040], F)) ** 2).sum(1))
c = melange(c, vif, .38 * joue)
c = melange(c, hexa("#c99a86"), np.clip(.40 * lisse(.12, .035, y + .015 * g2) + .5 * (1 - AO) * tete, 0, .6))
c *= np.clip(1 + .034 * fin + .022 * moyen, .8, 1.15)[:, None]
C[:] = c
H[:] = .00012 * fin + .00012 * moyen
R[:] = .66
# nez et bouche
g = np.flatnonzero((M == 0) & (tete > .5) & (z > .44))
k = np.sqrt((x[g] / (.026 * lisse(.628, .672, y[g]) + .0035)) ** 2 + ((y[g] - .660) / .0215) ** 2)
nez = lisse(1.12, .90, k + .03 * bruit(P[g], 60, 32)) * (z[g] > .47)
w = lisse(.22, 0, paves(P[g], .0042, 5)[1])
c = melange(np.tile(hexa("#e79c93"), (len(g), 1)), hexa("#c9756f"), np.clip(.14 * w + .5 * lisse(.85, .4, AO[g]), 0, .8))
C[g] = melange(C[g], c, nez)
H[g] = H[g] * (1 - nez) - nez * .00020 * w
R[g] = R[g] * (1 - nez) + nez * .40
for pts, l in ((an.NARINES, .0042), (an.BOUCHE, .0030), ([(*p[:3], .001) for p in an.CREUX[2][1]], .0022)):
    t = lisse(l, l * .35, ch.tube(q[g], [p[:3] + (.0001,) for p in pts]))
    C[g] = melange(C[g], hexa("#8a4a48"), .80 * t)
# oreilles : intérieur rose
pav = ch.ellipsoide(q, an.PAVILLON, (.060, .029, .020), an.OREILLE_R)
pav = lisse(.004, -.004, pav + .0016 * moyen) * (N[:, 2] > -.1) * (M == 0)
C[:] = melange(C, hexa("#e8a096") * (1 + .05 * moyen)[:, None], .85 * pav)
# tour de l'œil
d = np.linalg.norm(q - an.OEIL.centre.astype(F), axis=1) / an.OEIL.rayon
C[:] = melange(C, hexa("#dfa595"), .45 * lisse(1.5, 1.15, d + .05 * moyen) * (M == 0))
lis = lisse(1.17, 1.07, d) * (M == 0)
C[:] = melange(C, hexa("#4a2c2a"), .85 * lis)
R[:] = R * (1 - lis) + .4 * lis

# ---- laine : la matière brin par brin, vue de loin (de près, le jeu ajoute les coques) ----
import os  # noqa: E402

import bpy  # noqa: E402


def carre(nom):
    im = bpy.data.images.load(os.path.join(SORTIE, "../laine/laine_" + nom + ".png"))
    im.colorspace_settings.name = "Non-Color"
    v = np.empty(im.size[0] * im.size[1] * 4, F)
    im.pixels.foreach_get(v)
    return v.reshape(im.size[1], im.size[0], 4)[..., 0]


teinte, haut = carre("teinte"), carre("hauteur")
nt = teinte.shape[0]
g = np.flatnonzero(laine > .001)
uv = (an.projection(P[g], N[g]) % 1) * nt
# moyenne de points voisins : la texture de la bête est moins fine que le carré
tt = np.mean([teinte[(uv[:, 1] + b).astype(int) % nt, (uv[:, 0] + a).astype(int) % nt] for a in (-5, 0, 5) for b in (-5, 0, 5)], axis=0)
hh = np.mean([haut[(uv[:, 1] + b).astype(int) % nt, (uv[:, 0] + a).astype(int) % nt] for a in (-2, 2) for b in (-2, 2)], axis=0)
l = laine[g]
det = .5 * (tt / teinte.mean()) ** .30 - .12 * np.clip(1 - AO[g], 0, 1) + .025 * g1[g] - .04 * lisse(.34, .22, y[g])
detail[g] = np.clip(det, .34, .80)
H[g] = H[g] * (1 - l) + l * .0045 * hh
R[g] = R[g] * (1 - l) + .88 * l
C[g] = melange(C[g], hexa("#efe2c8") * (detail[g] * 2)[:, None], l)
tache[:] = laine
duvet[:] = an.longueur(P) * (M == 0)
dit("couleurs")
finit()
