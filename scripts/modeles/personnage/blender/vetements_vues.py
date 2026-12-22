"""Rendu du personnage habillé, cadré comme la planche, bras et jambes écartés comme elle (la pose de liaison du fichier
ne change pas).

  blender --background captures/blender/personnage.blend --python vetements_vues.py -- <dossier> <actuel|construit|legere> [vues] [zoom]
Vues : face,tq,profil,dos (corps entier), et gros plans (GROS). personnage.blend est lu, jamais réécrit : le résultat
part dans <dossier>/vetements.blend.
"""
import os
import sys

import bpy
import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atelier as A  # noqa: E402
import corps as C  # noqa: E402
import rendu as R  # noqa: E402

ARG = sys.argv[sys.argv.index("--") + 1:]
SORTIE, MODE = os.path.abspath(ARG[0]), ARG[1]
VUES = ARG[2].split(",") if len(ARG) > 2 else ["face", "tq", "profil", "dos"]
ZOOM = float(ARG[3]) if len(ARG) > 3 else 1.5
PX = 1.643e-3
# boîte dans la planche (px), px de l'axe du personnage, angle
CADRES = {"face": ((20, 285, 425, 965), 209, 0), "tq": ((430, 285, 812, 965), 593, 35.5),
          "profil": ((820, 285, 1160, 965), 972, 90), "dos": ((1165, 285, 1520, 965), 1349, 180)}
GROS = {"g-buste": ((95, 340, 330, 500), 209, 0, 5), "g-jean": ((80, 470, 350, 790), 209, 0, 4), "g-jeandos": ((1225, 470, 1485, 790), 1349, 180, 4),
        "g-profil": ((885, 470, 1065, 790), 972, 90, 4), "g-ech": ((110, 285, 420, 450), 209, 0, 4), "g-echdos": ((1165, 285, 1430, 460), 1349, 180, 4),
        "z-bretelle": ((150, 340, 215, 395), 209, 0, 14), "z-bague": ((1270, 290, 1335, 360), 1349, 180, 12), "z-franges": ((1165, 370, 1320, 455), 1349, 180, 7),
        "g-manche": ((270, 335, 390, 560), 209, 0, 5)}
os.makedirs(SORTIE, exist_ok=True)


def points(o):
    return A.vers_jeu(A.sommets(o.data))


def repos(o):
    """Garde la position de repos (repère de Blender, celui de la projection en boîte) : le grain des étoffes la suit."""
    a = o.data.attributes.get("repos") or o.data.attributes.new("repos", "FLOAT_VECTOR", "POINT")
    a.data.foreach_set("vector", A.sommets(o.data).ravel())


def ecarte():
    """Pose de la planche : bras autour de l'épaule, jambes autour de la hanche."""
    import vetements as V
    for o in [o for o in bpy.data.objects if o.type == "MESH" and not o.hide_render]:
        n = o.name
        if n in ("Manches", "Poignets", "Mains"):
            m = "bras"
        elif n in ("Pantalon", "Revers", "FilRevers", "Chevilles", "Bottes", "Semelles", "Oeillets", "Lacets", "FilCuir", "FilJean", "FilPlus"):
            m = "jambe"
        elif n in ("Tete", "Cou"):
            continue
        else:
            m = None
        q = V.pose(points(o), m)[0]
        # sur l'image, le bassin avance et les jambes partent en arrière ; les bras suivent l'épaule
        q[:, 2] += 0.008 if m == "bras" else V.RECUL(0.325) if "Revers" in n else V.RECUL(np.maximum(q[:, 1], 0.31) if n == "Pantalon" else q[:, 1])
        A.pose_sommets(o.data, A.vers_blender(q))


if MODE in ("construit", "legere"):
    import vetements as V
    V.construit()
    if MODE == "legere":
        V.allege()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SORTIE, "vetements.blend"), compress=True, copy=True)
else:
    C.matieres()
for o in bpy.data.objects:
    if o.type == "MESH":
        o.hide_render = o.users_collection[0].name != "Personnage"
        o.hide_set(False)
        if not o.hide_render:
            repos(o)
            print("PIECE", o.name, len(o.data.polygons), flush=True)
ecarte()
s = bpy.context.scene
for v in VUES:
    if v in CADRES:
        (a, b, c, d), ax, ang = CADRES[v]
        z = ZOOM
    else:
        (a, b, c, d), ax, ang, z = GROS[v]
    R.cadre(ang, (945 - (b + d) / 2) * PX, (d - b) * PX, int((c - a) * z), int((d - b) * z), dx=((a + c) / 2 - ax - (7 if ang == 0 else 0)) * PX)
    s.camera.data.ortho_scale = max(c - a, d - b) * PX
    s.render.image_settings.file_format = "PNG"
    s.render.film_transparent = True
    s.render.filepath = os.path.join(SORTIE, v + ".png")
    bpy.ops.render.render(write_still=True)
print("FINI", flush=True)
