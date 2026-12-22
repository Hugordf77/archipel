"""Aigle : rendus Cycles de contrôle. blender -b base.blend --python apercu.py -- <dossier> <échantillons> [vues] [pose]
Pose « vol » : pattes repliées sous la queue (lue dans jeu.blend, qui a le squelette)."""
import os
import sys

import bpy
from mathutils import Euler, Vector

a = sys.argv[sys.argv.index("--") + 1:]
S, ech = os.path.abspath(a[0]), int(a[1])
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sc = bpy.context.scene
VUES = dict(trois_quarts=((6.4, -8.6, 3.4), (0, -.2, .1), 50), dessus=((0, .2, 15), (0, .1, 0), 50), profil=((11, -.4, .8), (0, -.2, .1), 62), face=((0, -11, 1.0), (0, 0, .1), 50),
            tete=((1.75, -3.55, 1.25), (0, -1.86, .72), 62), tete_profil=((3.0, -2.0, .95), (0, -1.85, .72), 75), dessous=((3.4, -4.6, -6.8), (.4, .1, 0), 42), dos=((-2.2, 7.0, 4.4), (0, -.1, .1), 50),
            aile=((3.4, 1.4, 4.4), (2.6, .1, .3), 50))
vues = a[2].split(",") if len(a) > 2 and a[2] else list(VUES)


def matiere(nom):
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes["Principled BSDF"]
    im = []
    for n in ("couleur", "relief", "masques"):
        x = t.nodes.new("ShaderNodeTexImage")
        x.image = bpy.data.images.load(os.path.join(S, nom + "_" + n + ".png"))
        x.image.colorspace_settings.name = "sRGB" if n == "couleur" else "Non-Color"
        im.append(x)
    k = t.nodes.new("ShaderNodeSeparateColor")
    t.links.new(im[2].outputs[0], k.inputs[0])
    x = t.nodes.new("ShaderNodeMix")
    x.data_type, x.blend_type, x.inputs[0].default_value = "RGBA", "MULTIPLY", 1
    t.links.new(im[0].outputs[0], x.inputs[6])
    if nom == "plumes":
        c = t.nodes.new("ShaderNodeVertexColor")
        c.layer_name = "Color"
        t.links.new(c.outputs[0], x.inputs[7])
    else:
        x.inputs[7].default_value = (1, 1, 1, 1)
    y = t.nodes.new("ShaderNodeMix")
    y.data_type, y.blend_type, y.inputs[0].default_value = "RGBA", "MULTIPLY", .7
    t.links.new(x.outputs[2], y.inputs[6])
    t.links.new(k.outputs[0], y.inputs[7])
    t.links.new(y.outputs[2], b.inputs["Base Color"])
    t.links.new(k.outputs[1], b.inputs["Roughness"])
    nm = t.nodes.new("ShaderNodeNormalMap")
    t.links.new(im[1].outputs[0], nm.inputs[1])
    t.links.new(nm.outputs[0], b.inputs["Normal"])
    return m


mats = {n: matiere(n) for n in ("corps", "plumes")}
for o in bpy.data.objects:
    if o.type == "MESH":
        o.data.materials.clear()
        o.data.materials.append(mats["plumes" if "plumes" in o.name else "corps"])
        o.hide_render = o.name.endswith("_loin")
if len(a) > 3 and "squelette" in bpy.data.objects:
    import json
    B = bpy.data.objects["squelette"].pose.bones
    for n, (x, y, z) in json.loads(a[3]).items():
        B[n].rotation_mode = "QUATERNION"
        # angles du jeu (Y en haut) : x reste x, y devient z, z devient -y ; os dressés, donc repère de l'os = celui du jeu
        B[n].rotation_quaternion = Euler((x, y, z), "XYZ").to_quaternion()
w = bpy.data.worlds.new("ciel")
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (.45, .66, 1, 1)
w.node_tree.nodes["Background"].inputs[1].default_value = .8
sc.world = w
l = bpy.data.objects.new("soleil", bpy.data.lights.new("soleil", "SUN"))
l.data.energy, l.data.angle, l.data.color = 3.6, .05, (1, .93, .80)
l.rotation_euler = (.65, .25, .75)
sc.collection.objects.link(l)
r = sc.render
r.engine = "CYCLES"
p = bpy.context.preferences.addons["cycles"].preferences
p.compute_device_type = "METAL"
p.get_devices()
for d in p.devices:
    d.use = True
sc.cycles.device, sc.cycles.samples, sc.cycles.use_denoising = "GPU", ech, True
r.use_persistent_data = True
sc.view_settings.view_transform = "Standard"
r.resolution_x, r.resolution_y = 900, 620
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
sc.collection.objects.link(cam)
sc.camera = cam
for nom in vues:
    pos, vise, f = VUES[nom]
    cam.location, cam.data.lens = pos, f
    cam.rotation_euler = (Vector(vise) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    r.filepath = os.path.join(S, "vue_" + nom + ".png")
    bpy.ops.render.render(write_still=True)
