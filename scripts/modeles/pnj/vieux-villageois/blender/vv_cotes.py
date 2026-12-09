"""Vieux villageois (PNJ-051) : cotes de la planche docs/personnage-2/references/planche-vieux-villageois.jpg.

Repère du jeu, mètres affichés : pieds en 0, avant = +z, x > 0 à droite de l'image de face, donc à la GAUCHE du
personnage. 1 px de la planche = 2,162 mm, sol à 742 px. Axe du corps : 184,4 px de face, 1076 px de dos ; z = 0 à
800 px de profil (vu de sa gauche, l'avant à gauche de l'image) ; trois-quarts : caméra tournée de −30°, axe à 500 px.
"""
import os
import sys

import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.abspath(os.path.join(ICI, "../../../../.."))
_P = os.path.join(RACINE, "scripts/modeles/personnage/blender")
if _P not in sys.path:
    sys.path.append(_P)  # atelier.py, corps.py (outils), rendu.py du personnage principal : lus, jamais modifiés

PX = 0.002162
SOL = 742
VUES = {"face": (0, 184.4), "tq": (-30, 500), "profil": (90, 800), "dos": (180, 1076)}

# os (indices de models/personnage/commun.js, B) : positions de repos du PNJ, bras à la verticale
HIPS, TORSO, HEAD, ARM_L, FORE_L, ARM_R, FORE_R, THIGH_L, SHIN_L, THIGH_R, SHIN_R = range(11)
NECK, HAND_L, HAND_R, FOOT_L, FOOT_R, SKIRT = 13, 14, 15, 16, 17, 18
PAUPIERE, OEIL_L, OEIL_R = 11, 12, 20  # HAIR_A, HAIR_B, HAIR_C : sans cheveux animés, ils portent les yeux
OEIL = dict(x=0.0685, y=1.1850, z=0.1365, r=0.0365, a=0.0335, b=0.0212)
REST = {
    HIPS: (0, 0.500, 0), TORSO: (0, 0.550, 0), NECK: (0, 0.955, -0.005), HEAD: (0, 1.000, 0.010),
    ARM_L: (-0.140, 0.865, -0.020), FORE_L: (-0.140, 0.715, -0.020), HAND_L: (-0.140, 0.560, -0.020),
    ARM_R: (0.140, 0.865, -0.020), FORE_R: (0.140, 0.715, -0.020), HAND_R: (0.140, 0.560, -0.020),
    THIGH_L: (-0.102, 0.490, 0.010), SHIN_L: (-0.105, 0.290, 0.004), FOOT_L: (-0.106, 0.085, -0.012),
    THIGH_R: (0.102, 0.490, 0.010), SHIN_R: (0.105, 0.290, 0.004), FOOT_R: (0.106, 0.085, -0.012),
    SKIRT: (0, 0.550, 0), PAUPIERE: (0, OEIL["y"], OEIL["z"]),
    OEIL_L: (-OEIL["x"], OEIL["y"], OEIL["z"]), OEIL_R: (OEIL["x"], OEIL["y"], OEIL["z"]),
}
PARENT = {HIPS: -1, TORSO: HIPS, NECK: TORSO, HEAD: NECK, ARM_L: TORSO, FORE_L: ARM_L, HAND_L: FORE_L, ARM_R: TORSO,
          FORE_R: ARM_R, HAND_R: FORE_R, THIGH_L: HIPS, SHIN_L: THIGH_L, FOOT_L: SHIN_L, THIGH_R: HIPS, SHIN_R: THIGH_R,
          FOOT_R: SHIN_R, SKIRT: HIPS, PAUPIERE: HEAD, OEIL_L: HEAD, OEIL_R: HEAD}

# pose de la planche : bras écartés du ventre, avant-bras à peine plié (le jeu : 0,23 rad + ECART_BRAS)
BRAS_Z, AVANT_X = 0.45, -0.15

# teintes de base (demande de l'utilisateur, ajustées sur la planche)
PEAU, ROSE, POIL, IRIS = "#e4b799", "#db8571", "#bdb3a9", "#8a6a35"
CAPE, TUNIQUE, COTES, PANTALON = "#6f7444", "#b37d2e", "#5a4821", "#5c2229"
BANDES, CUIR, SEMELLE, LAITON = "#b3a283", "#7b472e", "#54463a", "#a08a4c"


def rot(ax, a):
    c, s = np.cos(a), np.sin(a)
    return np.array({"x": [[1, 0, 0], [0, c, -s], [0, s, c]], "y": [[c, 0, s], [0, 1, 0], [-s, 0, c]], "z": [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[ax])


def matrices(pose):
    """Matrices (R, t) de chaque os pour une pose {os: (rx, ry, rz)} (ordre XYZ de three.js), dans le repère du PNJ."""
    out = {}

    def m(b):
        if b in out:
            return out[b]
        p = PARENT[b]
        rp, tp = m(p) if p >= 0 else (np.eye(3), np.zeros(3))
        o = np.array(REST[b]) - (np.array(REST[p]) if p >= 0 else 0)
        # position de l'os dans le monde ; un sommet de liaison v va en R (v − REST) + o_monde
        a = pose.get(b, (0, 0, 0))
        r = rot("x", a[0]) @ rot("y", a[1]) @ rot("z", a[2])
        out[b] = (rp @ r, rp @ o + tp)
        return out[b]
    for b in REST:
        m(b)
    return out


def pose_planche():
    return {ARM_L: (0, 0, -BRAS_Z), ARM_R: (0, 0, BRAS_Z), FORE_L: (AVANT_X, 0, 0), FORE_R: (AVANT_X, 0, 0)}


def vers_liaison(p, os_, pose=None):
    """Points dessinés dans la pose de la planche, portés par l'os → pose de liaison."""
    r, t = matrices(pose or pose_planche())[os_]
    return (np.asarray(p, float) - t) @ r + np.array(REST[os_])
