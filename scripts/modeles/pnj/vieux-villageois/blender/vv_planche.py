"""Contrôle : mêmes vues et même échelle que la planche ; pose de la planche par les poids des os."""
import bpy
import numpy as np

import vv_cotes as K
import atelier as A
import corps as C
import rendu as R

PIECES = {  # pièce : (matière de contrôle, os porteur ou fonction de poids)
    "VTete": "Peau", "VYeux": "Oeil", "VPaupieres": "Peau", "VMains": "Peau", "VCheveux": "Poil", "VBarbe": "Poil", "VFondCheveux": "Poil", "VFondBarbe": "Poil",
    "VTunique": "Tricot", "VManches": "Tricot", "VOurlet": "Cotes", "VPoignets": "Cotes", "VCape": "Feutre", "VCapuche": "Feutre", "VPantalon": "Laine", "VBandes": "Toile",
    "VBottines": "Cuir", "VRevers": "Cuir", "VSemelles": "Gomme", "VCeinture": "Cuir", "VLanieres": "Cuir", "VTrous": "Cuir", "VSacoche": "Cuir", "VPiece": "Cuir", "VFil": "Fil",
    "VBoucle": "Laiton", "VBroche": "Laiton", "VBouton": "Laiton",
}


def matieres():
    T = {"Peau": R.matiere("VPeau", 0.48, 0.18), "Oeil": R.matiere("VOeil", 0.12), "Poil": R.matiere("VPoil", 0.55), "Laiton": R.matiere("VLaiton", 0.34, 0, 1.0), "Fil": R.matiere("VFilM", 0.8),
         "Tricot": C.micro("VTricot", 0.95, 190, 0.5, 1.0), "Cotes": C.micro("VCotes", 0.95, 190, 0.5, 1.0), "Feutre": C.micro("VFeutre", 0.95, 150, 0.35, 2.0), "Laine": C.micro("VLaine", 0.95, 170, 0.4, 2.0),
         "Toile": C.micro("VToile", 0.9, 220, 0.25, 1.0), "Cuir": C.micro("VCuir", 0.48, 80, 0.12, 2.0), "Gomme": C.micro("VGomme", 0.8, 60, 0.1)}
    for n, m in PIECES.items():
        o = bpy.data.objects.get(n)
        if o:
            R.donne(o, T[m])


def pose(p=None):
    """Déforme les pièces des bras (attribut « repos » : la pose de liaison)."""
    mats = K.matrices(p if p is not None else K.pose_planche())
    import vv_poids as W
    for n in PIECES:
        o = bpy.data.objects.get(n)
        if not o:
            continue
        a = o.data.attributes.get("repos")
        if not a:
            a = o.data.attributes.new("repos", "FLOAT_VECTOR", "POINT")
            a.data.foreach_set("vector", A.sommets(o.data).ravel())
        q = np.empty(len(o.data.vertices) * 3, A.F32)
        a.data.foreach_get("vector", q)
        q = A.vers_jeu(q.reshape(-1, 3))
        A.pose_sommets(o.data, A.vers_blender(W.deforme(q, W.poids(n, q), mats)))


L, H = 680, 1320


def vues(dossier, noms=("face", "tq", "profil", "dos"), suffixe=""):
    matieres()
    for n in noms:
        a, cx = K.VUES[n]
        # cadre : 340 × 660 px de la planche, de 100 à 760 px en hauteur, centré sur l'axe du corps
        R.rend(f"{dossier}/{n}{suffixe}.png", a, (K.SOL - 430) * K.PX, 660 * K.PX, L, H)
    sc = bpy.context.scene
    sc.render.film_transparent = False


def gros(chemin, angle, y, hauteur, dx=0.0, l=900, h=1000, pente=0.0):
    matieres()
    R.rend(chemin, angle, y, hauteur, l, h, dx, pente)


def zone(chemin, vue, x0, y0, x1, y1, h=900):
    """Gros plan au cadre (x0, y0)…(x1, y1) de la planche, en pixels de la planche."""
    matieres()
    a, cx = K.VUES[vue]
    R.rend(chemin, a, (K.SOL - (y0 + y1) / 2) * K.PX, (y1 - y0) * K.PX, int(round(h * (x1 - x0) / (y1 - y0))), h, ((x0 + x1) / 2 - cx) * K.PX)


GROS_PLANS = {  # nom : vue, cadre en pixels de la planche
    "tete": [("zf", "face", 75, 105, 295, 350), ("zp", "profil", 665, 105, 885, 350), ("zt", "tq", 395, 105, 600, 350), ("zd", "dos", 965, 105, 1185, 400)],
    "corps": [("zmf", "face", 20, 420, 130, 570), ("zmp", "profil", 740, 420, 850, 570), ("zmd", "dos", 910, 420, 1020, 570), ("zjf", "face", 70, 530, 310, 750), ("zjp", "profil", 680, 530, 880, 750),
              ("zjt", "tq", 400, 530, 620, 750), ("zjd", "dos", 960, 530, 1190, 750), ("zcf", "face", 70, 330, 300, 540), ("zct", "tq", 410, 330, 620, 540)],
}


def gros_plans(dossier, quoi):
    for n, *z in GROS_PLANS[quoi]:
        zone(f"{dossier}/{n}.png", *z)


# fond de la planche
_scene = R.scene


def _fond():
    c = _scene()
    bg = next(n for n in bpy.context.scene.world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (0.026, 0.043, 0.070, 1)
    return c


if R.scene.__name__ != "_fond":
    R.scene = _fond
