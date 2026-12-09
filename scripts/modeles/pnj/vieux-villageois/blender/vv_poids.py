"""Poids des os, pièce par pièce (pose de liaison) : quatre os au plus par sommet, parts de somme 1."""
import numpy as np

import vv_cotes as K
import atelier as A

L_ = A.lisse
TETE = ("VTete", "VCheveux", "VFondCheveux")
TORSE = ("VCapuche", "VBroche", "VCeinture", "VLanieres", "VTrous", "VBoucle")


def poids(nom, p):
    """{os: part (n)} pour les points p."""
    x, y, z = p.T
    n = len(p)
    un = np.ones(n)
    d = L_(-0.03, 0.03, x)
    droite = x > 0

    def cote(g, dr):
        return {g: un * ~droite, dr: un * droite}
    if nom == "VTete":
        # le cou se partage entre la tête, le cou et le torse
        t = L_(1.030, 0.965, y) * L_(0.075, 0.055, np.hypot(x, z + 0.015))
        b = L_(0.965, 0.920, y)
        return {K.HEAD: 1 - t, K.NECK: t * (1 - b), K.TORSO: t * b}
    if nom in ("VBarbe", "VFondBarbe"):
        # la barbe repose sur la poitrine : le bas suit moins la tête
        t = 0.62 * L_(1.035, 0.880, y)
        return {K.HEAD: 1 - t, K.NECK: t * 0.45, K.TORSO: t * 0.55}
    if nom in TETE:
        return {K.HEAD: un}
    if nom == "VYeux":
        return cote(K.OEIL_L, K.OEIL_R)
    if nom == "VPaupieres":
        return {K.PAUPIERE: un}
    if nom in TORSE:
        return {K.TORSO: un}
    if nom == "VCape":
        # les épaules soulèvent la cape
        e = 0.45 * L_(0.130, 0.225, np.abs(x)) * L_(0.955, 0.860, y)
        return {K.TORSO: 1 - e, K.ARM_L: e * ~droite, K.ARM_R: e * droite}
    if nom == "VManches":
        t = L_(0.752, 0.680, y)
        b = 0.30 * L_(0.865, 0.920, y)
        return {K.ARM_L: (1 - t - b) * ~droite, K.ARM_R: (1 - t - b) * droite, K.FORE_L: t * ~droite, K.FORE_R: t * droite, K.TORSO: b}
    if nom == "VPoignets":
        return cote(K.FORE_L, K.FORE_R)
    if nom == "VMains":
        return cote(K.HAND_L, K.HAND_R)
    if nom in ("VTunique", "VOurlet", "VSacoche", "VBouton"):
        # au-dessus de la ceinture : torse ; le pan du bas suit le bassin et un peu les cuisses
        if nom in ("VSacoche", "VBouton"):
            return {K.TORSO: un}
        h = L_(0.600, 0.520, y)
        c = h * 0.50 * L_(0.540, 0.440, y)
        return {K.TORSO: 1 - h, K.HIPS: h - c, K.THIGH_L: c * (1 - d), K.THIGH_R: c * d}
    if nom in ("VPantalon", "VPiece", "VFil"):
        b = L_(0.470, 0.530, y)
        t = L_(0.318, 0.270, y)
        dd = L_(-0.015, 0.015, x)
        j = (1 - b) * (1 - t)
        return {K.HIPS: b, K.THIGH_L: j * (1 - dd), K.THIGH_R: j * dd, K.SHIN_L: (1 - b) * t * ~droite, K.SHIN_R: (1 - b) * t * droite}
    if nom == "VBandes":
        t = L_(0.165, 0.115, y)
        return {K.SHIN_L: (1 - t) * ~droite, K.SHIN_R: (1 - t) * droite, K.FOOT_L: t * ~droite, K.FOOT_R: t * droite}
    if nom in ("VBottines", "VRevers", "VSemelles"):
        t = 0.75 * L_(0.085, 0.165, y)
        return {K.SHIN_L: t * ~droite, K.SHIN_R: t * droite, K.FOOT_L: (1 - t) * ~droite, K.FOOT_R: (1 - t) * droite}
    raise KeyError(nom)


def deforme(p, w, mats):
    out = np.zeros_like(p, dtype=float)
    for b, k in w.items():
        if np.any(k):
            r, t = mats[b]
            out += k[:, None] * ((p - np.array(K.REST[b])) @ r.T + t)
    return out
