"""Contrôle : mêmes vues et même échelle que la planche ; pose de la planche par les poids des os."""
import bpy
import numpy as np

import gu_cotes as K
import atelier as A
import corps as C
import rendu as R

PIECES = {  # pièce : matière de contrôle
    "GTete": "Peau", "GYeux": "Oeil", "GPaupieres": "Peau", "GMains": "Peau", "GBarbe": "Poil", "GCheveux": "Poil", "GFondCheveux": "Poil", "GSourcils": "Poil", "GCils": "Poil",
    "GManteau": "Laine", "GRevers": "Laine", "GCorail": "Laine", "GCol": "Laine", "GManches": "Laine", "GCape": "Laine", "GChemise": "Toile", "GPoignet": "Toile", "GPantalon": "Toile", "GLacet": "Cuir",
    "GEpauliere": "Cuir", "GBourrelets": "Cuir", "GSangle": "Cuir", "GBrassards": "Cuir", "GLacages": "Cuir", "GCeintures": "Cuir", "GLanieres": "Cuir", "GFourreau": "Cuir", "GAttache": "Cuir", "GSelle": "Cuir",
    "GBottes": "Cuir", "GReversBottes": "Cuir", "GSanglesBottes": "Cuir", "GSemelles": "Gomme", "GCheval": "Bois", "GBracelet": "Toile",
    "GBroches": "Laiton", "GChaines": "Laiton", "GBoucle": "Laiton", "GFermoirs": "Laiton", "GDague": "Laiton", "GRivets": "Laiton", "GBouclesBottes": "Laiton",
}
OUBLIEES_DE_FACE = ("GCape", "GBroches", "GChaines", "GCheval", "GSelle")  # la vue de face de la planche ne les montre pas


def matieres():
    T = {"Peau": R.matiere("GPeauM", 0.50, 0.30), "Oeil": R.matiere("GOeilM", 0.10), "Poil": R.matiere("GPoilM", 0.62), "Laiton": R.matiere("GLaitonM", 0.44, 0, 0.72),
         "Laine": C.micro("GLaineM", 0.95, 150, 0.35, 2.0), "Toile": C.micro("GToileM", 0.9, 220, 0.25, 1.0), "Cuir": C.micro("GCuirM", 0.46, 80, 0.12, 2.0), "Gomme": C.micro("GGommeM", 0.8, 60, 0.1), "Bois": R.matiere("GBoisM", 0.55)}
    for n, m in PIECES.items():
        o = bpy.data.objects.get(n)
        if o:
            R.donne(o, T[m])
    import gu_decor as D
    D.habille()


def pose(p=None, noms=None):
    """Déforme les pièces (attribut « repos » : la pose de liaison). {} : la pose de liaison."""
    import gu_poids as W
    mats = K.matrices(p if p is not None else K.pose_planche())
    for n in noms or PIECES:
        o = bpy.data.objects.get(n)
        if not o:
            continue
        a = o.data.attributes.get("repos")
        if not a:
            a = o.data.attributes.new("repos", "FLOAT_VECTOR", "POINT")
            a.data.foreach_set("vector", A.sommets(o.data).ravel())
        q = np.empty(len(o.data.vertices) * 3, A.F32)
        a.data.foreach_get("vector", q)
        q = A.vers_jeu(q.reshape(-1, 3)).astype(float)
        A.pose_sommets(o.data, A.vers_blender(W.deforme(q, W.poids(n, q), mats)))


def fond(transparent=False):
    R.scene()
    s = bpy.context.scene
    bg = next(n for n in s.world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (0.0105, 0.0170, 0.0310, 1)
    s.render.film_transparent = transparent
    # plus de contraste que l'éclairage commun : la planche garde des côtés sombres et un fin liseré
    for n, e in (("Principale", 58), ("Appoint", 17), ("Bord", 60), ("BordG", 34)):
        bpy.data.objects[n].data.energy = e
    # le personnage principal ou un autre modèle ouvert dans la même scène ne se montre pas
    for o in bpy.data.objects:
        if o.type == "MESH":
            o.hide_render = o.name not in PIECES


_rscene = R.scene


def cadre(chemin, vue, x0, y0, x1, y1, h, transparent=False):
    """Rendu au cadre (x0, y0)…(x1, y1) de la planche, en pixels de la planche."""
    a, cx = K.VUES[vue]
    fond(transparent)
    R.cadre(a, (K.SOL - (y0 + y1) / 2) * K.PX, (y1 - y0) * K.PX, int(round(h * (x1 - x0) / (y1 - y0))), h, ((x0 + x1) / 2 - cx) * K.PX)
    fond(transparent)
    s = bpy.context.scene
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA"
    s.render.filepath = chemin
    bpy.ops.render.render(write_still=True)


CADRES = {"face": (10, 20, 342, 820), "tq": (350, 20, 690, 820), "profil": (700, 20, 935, 820), "dos": (946, 20, 1262, 820)}


def vues(dossier, noms=("face", "tq", "profil", "dos"), h=1200, transparent=True):
    matieres()
    for n in noms:
        for p in OUBLIEES_DE_FACE:
            if p in bpy.data.objects:
                bpy.data.objects[p].hide_render = n == "face"
        a = PIECES.copy()
        if n == "face":
            for p in OUBLIEES_DE_FACE:
                PIECES.pop(p)
        try:
            cadre(f"{dossier}/{n}.png", n, *CADRES[n], h, transparent)
        finally:
            PIECES.clear()
            PIECES.update(a)


GROS_PLANS = {
    "tete": [("zf", "face", 95, 25, 255, 215), ("zt", "tq", 415, 25, 595, 215), ("zp", "profil", 715, 25, 895, 215), ("zd", "dos", 1015, 25, 1195, 215)],
    "buste": [("bf", "face", 20, 180, 330, 560), ("bt", "tq", 360, 180, 660, 560), ("bp", "profil", 720, 180, 920, 560), ("bd", "dos", 955, 180, 1255, 570)],
    "jambes": [("jf", "face", 60, 420, 300, 810), ("jt", "tq", 370, 420, 610, 810), ("jp", "profil", 710, 420, 890, 810), ("jd", "dos", 990, 420, 1225, 810)],
}


def gros(dossier, quoi, h=900, lesquels=None):
    matieres()
    for n, *z in GROS_PLANS[quoi]:
        if lesquels and n not in lesquels:
            continue
        cadre(f"{dossier}/{n}.png", *z, h)
