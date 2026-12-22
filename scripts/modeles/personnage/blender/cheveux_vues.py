"""Construit les cheveux et rend les vues de la planche (même échelle, même cadrage).

  blender --background --factory-startup --python cheveux_vues.py -- <dossier> <ebauche|sculpture> [face,tq,profil,dos,dessus] [zoom]
Écrit <dossier>/<vue>.png (fond transparent) et <dossier>/cheveux.blend.
"""
import os
import sys

import bpy

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cheveux as H  # noqa: E402
import rendu as R  # noqa: E402
import tete as T  # noqa: E402

ARG = sys.argv[sys.argv.index("--") + 1:]
SORTIE, MODE = os.path.abspath(ARG[0]), ARG[1]
VUES = ARG[2].split(",") if len(ARG) > 2 else ["face", "tq", "profil", "dos"]
ZOOM = float(ARG[3]) if len(ARG) > 3 else 3
PX = 1.643e-3
# boîte dans la planche (px), px de l'axe du personnage, angle de la vue
CADRES = {"face": ((35, 5, 375, 305), 209, 0), "tq": ((435, 5, 770, 305), 593, 35.5),
          "profil": ((825, 5, 1125, 305), 972, 90), "dos": ((1190, 5, 1510, 305), 1349, 180)}
os.makedirs(SORTIE, exist_ok=True)

fin = MODE == "sculpture"
tete = T.construit(pas=0.0016 if fin else 0.0026)
R.donne(tete, R.matiere("Peau", 0.55, 0.12))
R.donne(H.calotte(), R.matiere("Calotte", 0.7))
FINESSE = {"sculpture": (220, 84), "ebauche": (32, 34), "legere": (8, 10), "lointaine": (5, 5)}
ch = H.construit(*FINESSE[MODE], grave=fin)
mat = R.matiere("Cheveux", 0.40)
R.donne(ch, mat)
# creux entre les mèches assombris, pour juger les volumes (en jeu : occlusion cuite)
nt = mat.node_tree
pbr = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
pbr.inputs["Specular IOR Level"].default_value = 0.32
ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
ao.inputs["Distance"].default_value = 0.035
mul = nt.nodes.new("ShaderNodeVectorMath")
mul.operation = "MULTIPLY"
nt.links.new(nt.nodes["ColS"].outputs["Color"], mul.inputs[0])
pui = nt.nodes.new("ShaderNodeMath")
pui.operation = "POWER"
pui.inputs[1].default_value = 1.5
nt.links.new(ao.outputs["AO"], pui.inputs[0])
nt.links.new(pui.outputs[0], mul.inputs[1])
nt.links.new(mul.outputs[0], pbr.inputs["Base Color"])
print("MECHES", len(H.toutes()), "triangles", 2 * len(ch.data.polygons), flush=True)

s = bpy.context.scene
for v in VUES:
    if v == "dessus":
        R.cadre(0, 1.30, 0.62, 700, 700, pente=1.2)
    else:
        (a, b, c, d), ax, ang = CADRES[v]
        R.cadre(ang, (945 - (b + d) / 2) * PX, (d - b) * PX, int((c - a) * ZOOM), int((d - b) * ZOOM), dx=((a + c) / 2 - ax) * PX)
        s.camera.data.ortho_scale = max(c - a, d - b) * PX
    s.render.image_settings.file_format = "PNG"
    s.render.film_transparent = True
    s.render.filepath = os.path.join(SORTIE, v + ".png")
    bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SORTIE, "cheveux.blend"), compress=True)
print("FINI", flush=True)
