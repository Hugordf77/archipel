"""Grand sapin, version jeu : mesures communes à la prise de vue (jeu.py) et au fichier (jeu_glb.py)."""
import numpy as np
import ramure as R

# atlas 2048 × 1024 : 4 rameaux en haut, puis 2 branches et 3 vues de l'arbre
ATLAS = (2048, 1024)
CARTE, TALON = (1.12, 1.12), .04  # étendue d'une case de rameau, en longueurs de rameau ; place laissée sous la base
RAMEAUX = [(0, 0), (1, 0), (4, 1), (8, 2)]  # module photographié, classe de taille
BRANCHE = 1.16  # longueur d'une case de branche, en longueurs de branche
ARBRE = (7.4, 18.6, -.1)  # largeur, hauteur, bas (m)
VUES_ARBRE = [0, np.pi / 3, 2 * np.pi / 3]
CASES = {**{f'rameau{i}': (i * 512, 0, 512, 512) for i in range(4)}, 'branche0': (0, 512, 512, 512), 'branche1': (512, 512, 512, 512),
         **{f'arbre{i}': (1024 + i * 341, 512, 341, 512) for i in range(3)}}
ECORCE = (1024, 2048)
TRONC, TRONC_LOIN = (44, 20), (12, 8)  # anneaux, pans

long_module = lambda j: [L for L, n in R.TAILLES for _ in range(n)][j]
demi_largeur = lambda L: .27 * L + .17


def choix(branches, liens):
    """Deux branches à photographier : une basse et longue, une de mi-hauteur."""
    L = np.array([np.linalg.norm(branches[l[0]][0][-1] - branches[l[0]][0][0]) for l in liens]); t = np.array([l[3] for l in liens])
    return [int(np.where(t < .2, L, 0).argmax()), int(np.where((t > .42) & (t < .58), L, 0).argmax())]


def tronc_jeu(nz, na):
    """Tronc allégé : sommets, normales, UV (u autour, v en hauteur, plus de place au pied), triangles."""
    z = np.linspace(0, 1, nz) ** 2.1 * (R.H + .4) - .4
    G = R.tronc(z, na); G = np.concatenate([G, G[:, :1]], 1)
    u = np.repeat(np.arange(na + 1)[None] / na, nz, 0)
    v = np.repeat((np.clip((z + .4) / (R.H + .4), 0, 1) ** .55)[:, None], na + 1, 1)
    dz = np.gradient(G, axis=0); da = np.roll(G[:, :-1], -1, 1) - np.roll(G[:, :-1], 1, 1); da = np.concatenate([da, da[:, :1]], 1)
    i = np.arange(nz - 1)[:, None] * (na + 1); c = np.arange(na)[None]
    a, b, d, e = (x.ravel() for x in (i + c, i + c + 1, i + na + 2 + c, i + na + 1 + c))
    return G.reshape(-1, 3), R.uni(np.cross(da, dz)).reshape(-1, 3), np.stack([u, v], 2).reshape(-1, 2), np.concatenate([np.stack([a, b, d], 1), np.stack([a, d, e], 1)])
