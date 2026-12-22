"""Rendu du personnage de l'étape 4 (bottes, mains, ceinture, peau), cadré et posé comme la planche, avec ses cheveux.

  blender --background <vetements.blend de l'étape 3> --python finitions_vues.py -- <dossier> <avant|construit|legere|jeu|loin> [vues] [zoom]
  (jeu, loin : ouvrir captures/blender/cuisson/jeu.blend ou loin.blend, textures cuites)
Le fichier ouvert n'est jamais réécrit : le résultat part dans <dossier>/finitions.blend.
"""
import os
import sys

import bpy
import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atelier as A  # noqa: E402
import rendu as R  # noqa: E402
import vetements as V  # noqa: E402

ARG = sys.argv[sys.argv.index("--") + 1:]
SORTIE, MODE = os.path.abspath(ARG[0]), ARG[1]
VUES = ARG[2].split(",") if len(ARG) > 2 else ["face", "tq", "profil", "dos"]
ZOOM = float(ARG[3]) if len(ARG) > 3 else 1.5
CHEVEUX = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../../captures/blender/cheveux", "legere" if MODE == "legere" else "s6", "cheveux.blend"))
PX = 1.643e-3
# boîte dans la planche (px), px de l'axe du personnage, angle, zoom
CADRES = {"face": ((20, 5, 425, 965), 209, 0, 0), "tq": ((430, 5, 812, 965), 593, 35.5, 0), "profil": ((820, 5, 1160, 965), 972, 90, 0), "dos": ((1165, 5, 1520, 965), 1349, 180, 0),
          "b-face": ((45, 780, 385, 955), 209, 0, 4), "b-tq": ((440, 780, 780, 965), 593, 35.5, 4), "b-profil": ((850, 780, 1080, 965), 972, 90, 5), "b-dos": ((1200, 780, 1490, 960), 1349, 180, 4),
          "m-face": ((300, 500, 395, 620), 209, 0, 8), "m-tq": ((690, 500, 780, 620), 593, 35.5, 8), "m-profil": ((925, 500, 1015, 620), 972, 90, 8), "m-dos": ((1200, 500, 1290, 620), 1349, 180, 8),
          "c-face": ((125, 440, 305, 505), 209, 0, 6), "c-profil": ((885, 440, 975, 505), 972, 90, 8), "c-dos": ((1270, 440, 1430, 505), 1349, 180, 7),
          "t-face": ((95, 120, 325, 310), 209, 0, 5), "t-tq": ((540, 120, 710, 310), 593, 35.5, 5), "t-profil": ((860, 120, 1030, 310), 972, 90, 5),
          "v-face": ((118, 180, 305, 305), 209, 0, 9), "v-tq": ((540, 180, 700, 305), 593, 35.5, 9), "v-oeil": ((215, 185, 290, 255), 209, 0, 18)}
os.makedirs(SORTIE, exist_ok=True)


def repos(o):
    a = o.data.attributes.get("repos") or o.data.attributes.new("repos", "FLOAT_VECTOR", "POINT")
    a.data.foreach_set("vector", A.sommets(o.data).astype(A.F32).ravel())


def ecarte():
    """Pose de la planche : bras autour de l'épaule, jambes autour de la hanche ; les bottes suivent le recul des jambes."""
    for o in [o for o in bpy.data.objects if o.type == "MESH" and not o.hide_render]:
        n = o.name
        q = V.points(o)
        if n in ("Manches", "Poignets", "Mains"):
            q = V.pose(q, "bras")[0]
            q[:, 2] += 0.008
        elif n in ("Pantalon", "Revers", "FilRevers", "Chevilles", "Bottes", "Semelles", "Oeillets", "Lacets", "FilCuir", "FilJean", "FilPlus"):
            y = q[:, 1].copy()
            q = V.pose(q, "jambe")[0]
            q[:, 2] += V.RECUL(0.325) if "Revers" in n else V.RECUL(np.maximum(y, 0.31)) if n in ("Pantalon", "FilJean", "FilPlus") else -0.044
        elif n in ("Tete", "Cou", "Yeux", "Cils", "Sourcils", "Levres") or n.startswith("Cheveux"):
            continue
        else:
            q[:, 2] += V.RECUL(q[:, 1])
        A.pose_sommets(o.data, A.vers_blender(q))


if MODE not in ("avant", "jeu", "loin"):
    import finitions as F
    F.construit()
    if MODE == "legere":
        F.allege()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SORTIE, "finitions.blend"), compress=True, copy=True)
if MODE not in ("jeu", "loin"):
    with bpy.data.libraries.load(CHEVEUX) as (src, dst):
        dst.objects = [n for n in src.objects if n.startswith("Cheveux")]
    for o in dst.objects:
        A.collection("Personnage").objects.link(o)
for o in bpy.data.objects:
    if o.type == "MESH":
        o.hide_render = o.users_collection[0].name != "Personnage"
        o.hide_set(False)
        if not o.hide_render:
            if not o.name.startswith("Cheveux"):
                repos(o)
            print("PIECE", o.name, len(o.data.polygons), flush=True)
ecarte()
s = bpy.context.scene
for v in VUES:
    (a, b, c, d), ax, ang, z = CADRES[v]
    z = z or ZOOM
    R.cadre(ang, (945 - (b + d) / 2) * PX, (d - b) * PX, int((c - a) * z), int((d - b) * z), dx=((a + c) / 2 - ax - (7 if ang == 0 else 0)) * PX)
    s.camera.data.ortho_scale = max(c - a, d - b) * PX
    s.render.image_settings.file_format = "PNG"
    s.render.film_transparent = True
    s.render.filepath = os.path.join(SORTIE, v + ".png")
    bpy.ops.render.render(write_still=True)
print("FINI", flush=True)
