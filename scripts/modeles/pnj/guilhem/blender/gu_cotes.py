"""Guilhem, protecteur du village (PNJ-052) : cotes de la planche docs/personnage-2/references/planche-guilhem.jpg.

Repère du jeu, mètres affichés : pieds en 0, avant = +z, x > 0 à droite de l'image de face, donc à la GAUCHE du
personnage (attention : les os nommés _L sont à x < 0, à sa droite). 1 px de la planche = 2,22 mm, sol à 803 px.
Vues : azimut de la caméra (degrés, + vers x > 0) et colonne de l'axe du corps (x = z = 0). Le profil de la planche n'est
pas pur : les deux jambes s'y décalent comme vues à 78° ; le trois-quarts est à 30°.
"""
import os
import sys

import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.abspath(os.path.join(ICI, "../../../../.."))
_P = os.path.join(RACINE, "scripts/modeles/personnage/blender")
if _P not in sys.path:
    sys.path.append(_P)  # atelier.py, corps.py (outils), rendu.py, exporte.py du héros : lus, jamais modifiés

PX = 0.00222
SOL = 803
VUES = {"face": (0, 176.5), "tq": (30, 503), "profil": (78, 812), "dos": (180, 1107)}

# os (indices de models/personnage/commun.js, B) : positions de repos du PNJ, bras à la verticale
HIPS, TORSO, HEAD, ARM_L, FORE_L, ARM_R, FORE_R, THIGH_L, SHIN_L, THIGH_R, SHIN_R = range(11)
NECK, HAND_L, HAND_R, FOOT_L, FOOT_R, SKIRT, SCARF = 13, 14, 15, 16, 17, 18, 19
PAUPIERE, OEIL_L, OEIL_R = 11, 12, 20  # HAIR_A, HAIR_B, HAIR_C : cheveux sculptés d'un bloc, ils portent les yeux
OEIL = dict(x=0.0480, y=1.4985, z=0.1130, r=0.0265, a=0.0245, b=0.0112)
REST = {
    HIPS: (0, 0.800, 0.015), TORSO: (0, 0.860, 0.015), NECK: (0, 1.275, -0.005), HEAD: (0, 1.345, 0.005),
    ARM_L: (-0.168, 1.185, -0.020), FORE_L: (-0.168, 0.979, -0.020), HAND_L: (-0.168, 0.775, -0.020),
    ARM_R: (0.168, 1.185, -0.020), FORE_R: (0.168, 0.979, -0.020), HAND_R: (0.168, 0.775, -0.020),
    THIGH_L: (-0.092, 0.760, 0.020), SHIN_L: (-0.107, 0.440, -0.005), FOOT_L: (-0.126, 0.105, -0.032),
    THIGH_R: (0.092, 0.760, 0.020), SHIN_R: (0.107, 0.440, -0.005), FOOT_R: (0.126, 0.105, -0.032),
    SKIRT: (0, 0.860, 0.015), SCARF: (0.090, 1.265, -0.020), PAUPIERE: (0, OEIL["y"], OEIL["z"]),
    OEIL_L: (-OEIL["x"], OEIL["y"], OEIL["z"]), OEIL_R: (OEIL["x"], OEIL["y"], OEIL["z"]),
}
PARENT = {HIPS: -1, TORSO: HIPS, NECK: TORSO, HEAD: NECK, ARM_L: TORSO, FORE_L: ARM_L, HAND_L: FORE_L, ARM_R: TORSO,
          FORE_R: ARM_R, HAND_R: FORE_R, THIGH_L: HIPS, SHIN_L: THIGH_L, FOOT_L: SHIN_L, THIGH_R: HIPS, SHIN_R: THIGH_R,
          FOOT_R: SHIN_R, SKIRT: HIPS, SCARF: TORSO, PAUPIERE: HEAD, OEIL_L: HEAD, OEIL_R: HEAD}

# pose de la planche : bras écartés de 16°, coudes pliés vers l'avant
BRAS_Z, BRAS_X, AVANT_X = 0.28, 0.04, -0.31

# teintes de base (demande de l'utilisateur), sans ombre peinte
PEAU, ROSE, CHEVEUX, TEMPES, BARBE, SOURCILS, IRIS = "#e9b48f", "#e39a78", "#6b4a39", "#8f8880", "#7d5b47", "#523a30", "#84603c"
MANTEAU, BRODERIE, CORAIL, CHEMISE, CAPE = "#4c5d70", "#8fa9bf", "#cf6552", "#dccba6", "#c0853c"
CUIR, PANTALON, BOTTES, REVERS, SEMELLE = "#7c4630", "#6a412c", "#9a5a2c", "#a5622f", "#5a4032"
CHEVAL, BRACELET, LAITON = "#c07d47", "#d9694f", "#b09050"


def rot(ax, a):
    c, s = np.cos(a), np.sin(a)
    return np.array({"x": [[1, 0, 0], [0, c, -s], [0, s, c]], "y": [[c, 0, s], [0, 1, 0], [-s, 0, c]], "z": [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[ax])


def matrices(pose):
    """Matrices (R, t) de chaque os pour une pose {os: (rx, ry, rz)} (ordre XYZ de three.js) : un sommet de liaison v va en
    R (v − REST) + t."""
    out = {}

    def m(b):
        if b in out:
            return out[b]
        p = PARENT[b]
        rp, tp = m(p) if p >= 0 else (np.eye(3), np.zeros(3))
        o = np.array(REST[b]) - (np.array(REST[p]) if p >= 0 else 0)
        a = pose.get(b, (0, 0, 0))
        out[b] = (rp @ rot("x", a[0]) @ rot("y", a[1]) @ rot("z", a[2]), rp @ o + tp)
        return out[b]
    for b in REST:
        m(b)
    return out


def pose_planche():
    return {ARM_L: (BRAS_X, 0, -BRAS_Z), ARM_R: (BRAS_X, 0, BRAS_Z), FORE_L: (AVANT_X, 0, 0), FORE_R: (AVANT_X, 0, 0)}


def vers_liaison(p, os_, pose=None):
    """Points dessinés dans la pose de la planche, portés par un seul os → pose de liaison."""
    r, t = matrices(pose or pose_planche())[os_]
    return (np.asarray(p, float) - t) @ r + np.array(REST[os_])


def liaison_poids(p, nom, pose=None, tours=12):
    """Même chose pour une pièce partagée entre plusieurs os (gu_poids) : la peau inversée, par point fixe."""
    import gu_poids as W
    mats = matrices(pose or pose_planche())
    p = np.asarray(p, float)
    q = p.copy()
    for _ in range(tours):
        w = W.poids(nom, q)
        M, T = np.zeros((len(p), 3, 3)), np.zeros((len(p), 3))
        for b, k in w.items():
            k = np.broadcast_to(np.asarray(k, float), len(p))
            r, t = mats[b]
            M += k[:, None, None] * r
            T += k[:, None] * (t - r @ np.array(REST[b]))
        q = np.linalg.solve(M, (p - T)[..., None])[..., 0]
    return q
