"""Golem, étape 3 : un seul bloc sculpté, l'épaule droite, pour valider la pierre avant de généraliser.

Usage : blender --background --factory-startup --python epaule.py -- <dossier de sortie> [echantillons] [taille px]
"""
import math
import os
import sys
import time

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atelier as at  # noqa: E402
import decoupe  # noqa: E402
import sculpture  # noqa: E402
from cotes import BLOCS  # noqa: E402
from roches import plans  # noqa: E402

args = sys.argv[sys.argv.index("--") + 1:]
sortie, ech, px = os.path.abspath(args[0]), int(args[1]), int(args[2]) if len(args) > 2 else 900
os.makedirs(sortie, exist_ok=True)
hd, rig, cams, pivot = at.scene(ech)
mat = at.argile()
decoupe.construit(hd, mat, decoupe.matiere_sombre())

# relief fin du matériau : grain et piqûres sous la maille de 4 mm
nt = mat.node_tree
co = nt.nodes.new("ShaderNodeTexCoord")
gr = nt.nodes.new("ShaderNodeTexNoise")
gr.inputs["Scale"].default_value, gr.inputs["Detail"].default_value, gr.inputs["Roughness"].default_value = 150, 8, .78
pq = nt.nodes.new("ShaderNodeTexNoise")  # piqûres rares et inégales : seuls les creux d'un bruit fin comptent
pq.inputs["Scale"].default_value, pq.inputs["Detail"].default_value = 60, 3
cr = nt.nodes.new("ShaderNodeMapRange")
cr.inputs["From Min"].default_value, cr.inputs["From Max"].default_value = .30, .40
ad = nt.nodes.new("ShaderNodeMath")
ad.operation = "MULTIPLY_ADD"
ad.inputs[1].default_value = .7
bp = nt.nodes.new("ShaderNodeBump")
bp.inputs["Strength"].default_value, bp.inputs["Distance"].default_value = .6, .003
for a, b in ((co.outputs["Object"], gr.inputs["Vector"]), (co.outputs["Object"], pq.inputs["Vector"]),
             (pq.outputs[0], cr.inputs["Value"]), (cr.outputs["Result"], ad.inputs[0]), (gr.outputs[0], ad.inputs[2]),
             (ad.outputs[0], bp.inputs["Height"]), (bp.outputs["Normal"], nt.nodes["Principled BSDF"].inputs["Normal"])):
    nt.links.new(a, b)
# aperçu de lecture : creux plus sombres, arêtes un peu plus claires (le vrai matériau vient à l'étape 4)
ge = nt.nodes.new("ShaderNodeNewGeometry")
ra = nt.nodes.new("ShaderNodeValToRGB")
for e, (pos, c) in zip((ra.color_ramp.elements[0], ra.color_ramp.elements.new(.5), ra.color_ramp.elements[-1]),
                       ((.40, (.035, .022, .015, 1)), (.5, (.147, .102, .073, 1)), (.60, (.30, .225, .165, 1)))):
    e.position, e.color = pos, c
nt.links.new(ge.outputs["Pointiness"], ra.inputs[0])
nt.links.new(ra.outputs[0], nt.nodes["Principled BSDF"].inputs["Base Color"])

bloc = next(b for b in BLOCS if b[0] == "epaule_D")
c, n, d, s = plans(bloc, at.CALAGE["blocs"].get("epaule_D"))
bpy.data.objects.remove(bpy.data.objects["ROC_epaule_D"])
t = time.time()
o = sculpture.objet("ROC_epaule_D", n, d, hd, mat, c, decoupe.articulation("epaule_D", c, 0), pas=.004, nb_fissures=3)
print("BLOCS epaule", len(o.data.vertices), "sommets", round(time.time() - t, 1), "s")

# clé rasante, en haut à gauche, pour lire le relief
cle = bpy.data.objects["LUM_cle"]
cle.location = (-6.5, -4.5, 6.5)
cle.rotation_euler = (Vector((0, 0, 2.6)) - cle.location).to_track_quat("-Z", "Y").to_euler()
cle.data.size = 1.6
for x in ("LUM_contre_D", "LUM_contre_G"):
    bpy.data.objects[x].data.energy = 600
bpy.data.objects["LUM_remplissage"].data.energy = 420
# gros plans de 85 mm : même azimut que les vues, cadrés sur le bloc
sc = bpy.context.scene
sc.render.resolution_x = sc.render.resolution_y = px


def gros_plan(nom, az, haut, dist, seul):
    cam = bpy.data.objects.new("GP_" + nom, bpy.data.cameras.new("GP_" + nom))
    cam.data.lens = 85
    cible, a, h = Vector(c), math.radians(az), math.radians(haut)
    cam.location = cible + Vector((math.sin(a) * math.cos(h), -math.cos(a) * math.cos(h), math.sin(h))) * dist
    cam.rotation_euler = (cible - cam.location).to_track_quat("-Z", "Y").to_euler()
    rig.objects.link(cam)
    sc.camera = cam
    pivot.rotation_euler.z = a
    caches = [x for x in hd.all_objects if x != o] if seul else []
    for x in caches:
        x.hide_render = True
    sc.render.filepath = os.path.join(sortie, "gp_" + nom + ".png")
    bpy.ops.render.render(write_still=True)
    for x in caches:
        x.hide_render = False


gros_plan("face", 0, 4, 3.6, True)
gros_plan("exterieur", -60, 8, 3.6, True)
gros_plan("dessous", 35, -28, 3.6, True)
gros_plan("detail", -14, 4, 1.5, True)
gros_plan("contexte", -14, 2, 5.6, False)
sc.render.resolution_x, sc.render.resolution_y = 768, 512
at.enregistre(cams, pivot, os.path.join(sortie, "golem_03_epaule.blend"))
