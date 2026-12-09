"""Poids des os, pièce par pièce (pose de liaison) : quatre os au plus par sommet, parts de somme 1.
Rappel : les os _R sont à x > 0, donc à la gauche du personnage."""
import numpy as np

import gu_cotes as K
import atelier as A

L_ = A.lisse
TETE = ("GTete", "GBarbe", "GCheveux", "GFondCheveux", "GSourcils", "GCils")
TORSE = ("GRevers", "GCorail", "GCol", "GChemise", "GLacet", "GFermoirs", "GSangle", "GBroches", "GChaines")


def poids(nom, p):
    """{os: part (n)} pour les points p."""
    x, y, z = p.T
    un = np.ones(len(p))
    droite = x > 0

    def cote(g, dr, k=un):
        return {g: k * ~droite, dr: k * droite}
    if nom == "GTete":
        # le cou se partage entre la tête, le cou et le torse ; la mâchoire suit la tête
        m = L_(1.325, 1.345, y + 0.55 * np.maximum(z - 0.075, 0))
        t = 1 - np.maximum(m * L_(1.30, 1.33, y), L_(1.33, 1.40, y))
        b = L_(1.300, 1.235, y)
        return {K.HEAD: 1 - t, K.NECK: t * (1 - b), K.TORSO: t * b}
    if nom in TETE:
        return {K.HEAD: un}
    if nom == "GYeux":
        return cote(K.OEIL_L, K.OEIL_R)
    if nom == "GPaupieres":
        return {K.PAUPIERE: un}
    if nom in TORSE:
        return {K.TORSO: un}
    if nom == "GCape":
        # le haut et le dos tiennent au torse et à l'os SCARF (balancement), le côté suit le bras gauche
        b = 0.72 * L_(0.150, 0.235, x) * L_(1.250, 1.120, y) * L_(-0.175, -0.105, z)
        s = (1 - b) * L_(1.220, 1.020, y) * L_(0.04, -0.06, z)
        return {K.TORSO: 1 - b - s, K.ARM_R: b, K.SCARF: s}
    if nom in ("GEpauliere", "GBourrelets", "GRivets"):
        a = 0.15 + 0.70 * L_(1.230, 1.110, y) * L_(0.10, 0.19, np.abs(x))
        return {K.TORSO: 1 - a, K.ARM_L: a}
    if nom == "GManches":
        t = L_(1.010, 0.945, y)
        b = 0.35 * L_(1.190, 1.245, y)
        return {K.ARM_L: (1 - t - b) * ~droite, K.ARM_R: (1 - t - b) * droite, K.FORE_L: t * ~droite, K.FORE_R: t * droite, K.TORSO: b}
    if nom in ("GBrassards", "GLacages", "GPoignet", "GBracelet"):
        return cote(K.FORE_L, K.FORE_R)
    if nom == "GMains":
        t = L_(0.778, 0.806, y)
        return {K.HAND_L: (1 - t) * ~droite, K.HAND_R: (1 - t) * droite, K.FORE_L: t * ~droite, K.FORE_R: t * droite}
    if nom in ("GCeintures", "GLanieres", "GBoucle", "GAttache"):
        return {K.TORSO: un}
    if nom in ("GDague", "GFourreau"):
        return {K.TORSO: un}
    if nom in ("GCheval", "GSelle"):
        return {K.TORSO: un}
    if nom == "GManteau":
        # au-dessus de la ceinture : torse ; les pans de devant suivent chacun leur cuisse, ceux du dos l'os SKIRT
        h = L_(0.870, 0.790, y)
        d = L_(-0.030, 0.012, x)
        av = L_(-0.055, 0.060, z)
        c = h * L_(0.800, 0.620, y) * (0.14 + 0.72 * av)
        # quatre os au plus : le bas pend à SKIRT (lui-même au bassin)
        return {K.TORSO: 1 - h, K.SKIRT: h - c, K.THIGH_L: c * (1 - d), K.THIGH_R: c * d}
    if nom == "GPantalon":
        b = L_(0.700, 0.790, y)
        t = L_(0.480, 0.400, y)
        dd = L_(-0.018, 0.018, x)
        j = (1 - b) * (1 - t)
        return {K.HIPS: b, K.THIGH_L: j * (1 - dd), K.THIGH_R: j * dd, K.SHIN_L: (1 - b) * t * ~droite, K.SHIN_R: (1 - b) * t * droite}
    if nom in ("GBottes", "GSanglesBottes"):
        t = L_(0.095, 0.165, y)
        return {K.SHIN_L: t * ~droite, K.SHIN_R: t * droite, K.FOOT_L: (1 - t) * ~droite, K.FOOT_R: (1 - t) * droite}
    if nom == "GReversBottes":
        return cote(K.SHIN_L, K.SHIN_R)
    if nom == "GBouclesBottes":
        t = 1.0 * (y > 0.19)
        return {K.SHIN_L: t * ~droite, K.SHIN_R: t * droite, K.FOOT_L: (1 - t) * ~droite, K.FOOT_R: (1 - t) * droite}
    if nom == "GSemelles":
        return cote(K.FOOT_L, K.FOOT_R)
    raise KeyError(nom)


def deforme(p, w, mats):
    out = np.zeros_like(p, dtype=float)
    for b, k in w.items():
        if np.any(k):
            r, t = mats[b]
            out += np.asarray(k)[:, None] * ((p - np.array(K.REST[b])) @ r.T + t)
    return out
