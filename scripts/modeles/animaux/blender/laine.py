"""Matière de laine : un carré de vraie toison, brin par brin (courbes de poil de Blender), qui se raccorde à lui-même, vu de dessus.

blender -b --factory-startup --python laine.py -- <dossier> [taille] [échantillons]
Mèches bouclées (brins serrés qui s'enroulent vers la pointe), brins fous et sous-poil. Écrit laine_teinte.png (lumière du ciel sur les
brins, donc ombres entre les mèches, et nuance de chaque brin), laine_hauteur.png (0 : peau, 1 : pointe la plus haute) et
laine_relief.png (normale des brins). Le jeu en tire des coques (AnimauxModeles.js), la peinture la toison vue de loin."""
import os
import sys
import time

import bpy
import numpy as np

a = sys.argv[sys.argv.index("--") + 1:]
S, TAILLE, ECH = os.path.abspath(a[0]), int(a[1]) if len(a) > 1 else 1024, int(a[2]) if len(a) > 2 else 48
T0 = time.time()
COTE, HAUT, N = .110, .026, 36  # côté du carré et plus haute mèche (m), points par brin
r = np.random.default_rng(5)
u = np.linspace(0, 1, N)
brins, rayons, nuance = [], [], []


def lisse(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


# ---- mèches : 16 × 16, un peu bougées ----
M = 16
for i in range(M):
    for j in range(M):
        o = (np.array([i + (j % 2) * .5, j]) + .5 + r.uniform(-.32, .32, 2)) / M * COTE
        l = r.uniform(.72, 1.0) * HAUT
        penche = r.normal(0, .30, 2)
        tours, sens, ph, gros = r.uniform(1.15, 1.9), r.choice([-1, 1]), r.uniform(0, 6.28), r.uniform(.0026, .0040)
        ton = r.uniform(-1, 1)
        w = ph + sens * 2 * np.pi * tours * u ** 1.25
        R = gros * lisse(u * 1.5)
        axe = np.stack([o[0] + penche[0] * l * u ** 1.4 + R * np.cos(w), o[1] + penche[1] * l * u ** 1.4 + R * np.sin(w), l * (u - .22 * u ** 2.4) / .78], 1)
        for k in range(92):
            q, s = np.sqrt(r.uniform()) * .0062, r.uniform(0, 6.28)
            fou = r.uniform() < .13
            serre = 1 - (.35 if fou else .60) * lisse(u * 1.25)
            tour = s + sens * 1.8 * u  # les brins se tordent ensemble
            f = r.uniform(5, 8)
            c = (.00055 if not fou else .0012) * lisse(u * 3)
            p = axe + np.stack([q * serre * np.cos(tour) + c * np.sin(2 * np.pi * f * u + s), q * serre * np.sin(tour) + c * np.cos(2 * np.pi * f * u + 1.7 * s),
                                -(q / .0062) ** 2 * .0028 * u + (.0022 * u if fou else 0) * r.uniform(0, 1)], 1)
            brins.append(p[: N])
            rayons.append((.00016 if not fou else .00011) * (1 - .55 * u ** 2))
            nuance.append(.5 + .22 * ton + r.normal(0, .12))
# ---- sous-poil : brins courts et frisés qui bouchent les creux ----
for k in range(9000):
    o, l, s, f = r.uniform(0, COTE, 2), r.uniform(.009, .017), r.uniform(0, 6.28), r.uniform(2, 4)
    d = r.normal(0, .45, 2) * l
    p = np.stack([o[0] + d[0] * u + .0012 * np.sin(2 * np.pi * f * u + s) * u, o[1] + d[1] * u + .0012 * np.cos(2 * np.pi * f * u + s) * u, l * u], 1)
    brins.append(p)
    rayons.append(.00018 * (1 - .5 * u))
    nuance.append(.40 + r.normal(0, .10))
P, W, V = np.array(brins, np.float32), np.array(rayons, np.float32), np.clip(np.array(nuance, np.float32), 0, 1)
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
sc = bpy.context.scene
co = bpy.data.hair_curves.new("laine")
co.add_curves([N] * len(P))
co.points.foreach_set("position", P.ravel())
co.points.foreach_set("radius", W.ravel())
at = co.attributes.new("nuance", "FLOAT", "CURVE")
at.data.foreach_set("value", V)
hm = co.attributes.new("long", "FLOAT", "POINT")
hm.data.foreach_set("value", np.tile(u, len(P)).astype(np.float32))
print("LAINE", len(P), "brins", round(time.time() - T0, 1), "s")
for i in (-1, 0, 1):  # neuf copies : le carré se raccorde
    for j in (-1, 0, 1):
        b = bpy.data.objects.new("l%d%d" % (i, j), co)
        b.location = (i * COTE, j * COTE, 0)
        sc.collection.objects.link(b)
bpy.ops.mesh.primitive_plane_add(size=.5, location=(COTE / 2, COTE / 2, 0))
sol = bpy.context.object


def matiere(nom):
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    return m, t, t.nodes.new("ShaderNodeOutputMaterial")


def emission(nom, faire):
    m, t, s = matiere(nom)
    e = t.nodes.new("ShaderNodeEmission")
    t.links.new(faire(t), e.inputs[0])
    t.links.new(e.outputs[0], s.inputs[0])
    m.cycles.emission_sampling = "NONE"
    return m


def calc(t, op, x, y):
    n = t.nodes.new("ShaderNodeVectorMath")
    n.operation = op
    t.links.new(x, n.inputs[0])
    n.inputs[1].default_value = y
    return n.outputs[0]


def hauteur(t):
    g, s = t.nodes.new("ShaderNodeNewGeometry"), t.nodes.new("ShaderNodeSeparateXYZ")
    t.links.new(g.outputs["Position"], s.inputs[0])
    m = t.nodes.new("ShaderNodeMath")
    m.operation, m.inputs[1].default_value = "DIVIDE", HAUT * 1.12
    t.links.new(s.outputs[2], m.inputs[0])
    return m.outputs[0]


def relief(t):
    g = t.nodes.new("ShaderNodeNewGeometry")
    return calc(t, "ADD", calc(t, "MULTIPLY", g.outputs["Normal"], (.5, .5, .5)), (.5, .5, .5))


m_h, m_n = emission("hauteur", hauteur), emission("relief", relief)
m_t, t, s = matiere("teinte")
b = t.nodes.new("ShaderNodeBsdfPrincipled")
b.inputs["Roughness"].default_value = .75
b.inputs["Subsurface Weight"].default_value = 0
n, l = t.nodes.new("ShaderNodeAttribute"), t.nodes.new("ShaderNodeAttribute")
n.attribute_name, l.attribute_name = "nuance", "long"
mix = t.nodes.new("ShaderNodeMath")
mix.operation, mix.inputs[1].default_value, mix.inputs[2].default_value = "MULTIPLY_ADD", .30, .62
t.links.new(n.outputs["Fac"], mix.inputs[0])
c = t.nodes.new("ShaderNodeCombineColor")
for k in range(3):
    t.links.new(mix.outputs[0], c.inputs[k])
t.links.new(c.outputs[0], b.inputs["Base Color"])
t.links.new(b.outputs[0], s.inputs[0])
w = bpy.data.worlds.new("ciel")
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
sc.world = w
x = sc.render
x.engine = "CYCLES"
pr = bpy.context.preferences.addons["cycles"].preferences
pr.compute_device_type = "METAL"
pr.get_devices()
for d in pr.devices:
    d.use = True
sc.cycles.device = "GPU"
sc.cycles.max_bounces = sc.cycles.diffuse_bounces = 3
sc.cycles_curves.shape = "THICK"
sc.cycles.pixel_filter_type = "BOX"
sc.cycles.filter_width = 1
x.resolution_x = x.resolution_y = TAILLE
sc.view_settings.view_transform = "Raw"
x.image_settings.file_format, x.image_settings.color_mode, x.image_settings.color_depth = "PNG", "RGB", "16"
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
sc.collection.objects.link(cam)
cam.data.type, cam.data.ortho_scale = "ORTHO", COTE
cam.data.clip_start, cam.data.clip_end = .001, 2
cam.location = (COTE / 2, COTE / 2, .2)
sc.camera = cam
for nom, m, e, monde in (("hauteur", m_h, 12, 0), ("relief", m_n, 12, 0), ("teinte", m_t, ECH, 1)):
    co.materials.clear()
    co.materials.append(m)
    sol.data.materials.clear()
    sol.data.materials.append(m)
    w.node_tree.nodes["Background"].inputs[1].default_value = monde
    sc.cycles.samples, sc.cycles.use_denoising = e, nom == "teinte"
    x.filepath = os.path.join(S, "laine_" + nom + ".png")
    bpy.ops.render.render(write_still=True)
    print("LAINE", nom, round(time.time() - T0, 1), "s")
