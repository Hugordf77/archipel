"""Aperçu Cycles de la vache peinte : blender -b vache_base.blend --python apercu.py -- <dossier> <échantillons> [vues] [teinte]"""
import os
import sys

import bpy
from mathutils import Vector

a = sys.argv[sys.argv.index("--") + 1:]
S, ech, vues = os.path.abspath(a[0]), int(a[1]), a[2].split(",") if len(a) > 2 else None
teinte = a[3] if len(a) > 3 else "#8a5a3c"
sc = bpy.context.scene
m = bpy.data.materials.new("vache")
m.use_nodes = True
t = m.node_tree
b = t.nodes["Principled BSDF"]


def image(nom, coul):
    n = t.nodes.new("ShaderNodeTexImage")
    n.image = bpy.data.images.load(os.path.join(S, nom + ".png"))
    n.image.colorspace_settings.name = "sRGB" if coul else "Non-Color"
    return n


c, r, k, ro = image("couleur", True), image("relief", False), image("masques", False), image("robe", False)
sk, sr = t.nodes.new("ShaderNodeSeparateColor"), t.nodes.new("ShaderNodeSeparateColor")
t.links.new(k.outputs[0], sk.inputs[0])
t.links.new(ro.outputs[0], sr.inputs[0])
h = [((int(teinte[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (1, 3, 5)]
v = t.nodes.new("ShaderNodeVectorMath")
v.operation, v.inputs[1].default_value = "SCALE", h
v.inputs[0].default_value = h
g = t.nodes.new("ShaderNodeMath")
g.operation, g.inputs[1].default_value = "POWER", 2.2
g2 = t.nodes.new("ShaderNodeMath")
g2.operation, g2.inputs[1].default_value = "MULTIPLY", 4.6
t.links.new(sr.outputs[1], g.inputs[0])
t.links.new(g.outputs[0], g2.inputs[0])
t.links.new(g2.outputs[0], v.inputs["Scale"])
x = t.nodes.new("ShaderNodeMix")
x.data_type = "RGBA"
t.links.new(sr.outputs[0], x.inputs[0])
t.links.new(c.outputs[0], x.inputs[6])
t.links.new(v.outputs[0], x.inputs[7])
t.links.new(x.outputs[2], b.inputs["Base Color"])
t.links.new(sk.outputs[1], b.inputs["Roughness"])
t.links.new(sk.outputs[2], b.inputs["Metallic"])
nm = t.nodes.new("ShaderNodeNormalMap")
t.links.new(r.outputs[0], nm.inputs[1])
t.links.new(nm.outputs[0], b.inputs["Normal"])
b.inputs["Sheen Weight"].default_value = .15
for o in bpy.data.objects:
    if o.type == "MESH":
        o.data.materials.clear()
        o.data.materials.append(m)
bpy.ops.mesh.primitive_plane_add(size=14)
s = bpy.data.materials.new("sol")
s.use_nodes = True
s.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.30, .36, .22, 1)
bpy.context.object.data.materials.append(s)
w = bpy.data.worlds.new("ciel")
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (.62, .76, 1, 1)
w.node_tree.nodes["Background"].inputs[1].default_value = .75
sc.world = w
l = bpy.data.objects.new("soleil", bpy.data.lights.new("soleil", "SUN"))
l.data.energy, l.data.angle, l.data.color = 3.6, .05, (1, .93, .80)
l.rotation_euler = (.75, .15, .75)
sc.collection.objects.link(l)
r = sc.render
r.engine = "CYCLES"
p = bpy.context.preferences.addons["cycles"].preferences
p.compute_device_type = "METAL"
p.get_devices()
for d in p.devices:
    d.use = True
sc.cycles.device, sc.cycles.samples, sc.cycles.use_denoising = "GPU", ech, True
sc.view_settings.view_transform = "Standard"
r.resolution_x, r.resolution_y = 1000, 820
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
sc.collection.objects.link(cam)
sc.camera = cam
cam.data.lens = 85
for nom, pos, vise in (("profil", (-4.4, 0, .8), (0, 0, .53)), ("trois_quarts", (2.4, -3.2, 1.1), (0, -.05, .55)), ("dos", (1.7, 3.6, 1.4), (0, 0, .5)),
                       ("tete", (.95, -1.9, 1.05), (.02, -.5, .90)), ("oeil", (.75, -1.25, 1.0), (.09, -.55, .92)), ("flanc", (-1.5, -.1, .85), (-.1, 0, .62))):
    if vues and nom not in vues:
        continue
    cam.location = pos
    cam.rotation_euler = (Vector(vise) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    r.filepath = os.path.join(S, "vue_" + nom + ".png")
    bpy.ops.render.render(write_still=True)
