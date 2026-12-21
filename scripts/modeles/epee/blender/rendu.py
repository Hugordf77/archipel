"""Pose les matières sur l'épée construite et sort les rendus.

Usage : blender --background <épée.blend> --python rendu.py -- <dossier> <échantillons> <échelle : 1 = 4K> <fichier .blend ou -> [rendus, séparés par des virgules]
"""
import math
import os
import sys
import time

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atelier  # noqa: E402
import matieres  # noqa: E402
from cotes import CADRE, PX, VUES, Y_ORIGINE, pt  # noqa: E402


def studio():
    """Grandes boîtes à lumière et fond gris neutre ; tout tourne avec la caméra, l'éclairage est le même dans chaque vue."""
    col, sc = bpy.data.collections["EPEE_STUDIO"], bpy.context.scene
    pivot = bpy.data.objects["STUDIO_pivot"]
    for o in list(col.objects):
        if o.type == "LIGHT":
            bpy.data.objects.remove(o)
    for nom, loc, e, t, c in (("cle", (-1.5, -1.25, 1.05), 32, (.75, 1.7), (1.0, .975, .94)), ("appoint", (1.5, -1.6, .35), 4.5, (1.1, 1.7), (.90, .95, 1.0)),
                              ("contre_g", (-1.0, 1.35, .9), 17, (.35, 1.7), (.95, .98, 1.0)), ("contre_d", (1.15, 1.15, .7), 18, (.35, 1.7), (1.0, .96, .90)),
                              ("bas", (.2, -1.0, -.95), 2.2, (.9, .5), (1.0, .95, .88))):
        o = atelier.lumiere(col, "LUM_" + nom, loc, e, t[0], (0, 0, .25 if nom != "bas" else 0))
        o.data.shape, o.data.size_y, o.data.color, o.parent = "ELLIPSE", t[1], c, pivot
        o.visible_glossy = nom != "bas"
    # ce que voit la caméra : un gris neutre ; ce que reflète le métal : un studio sombre en bas, clair en haut
    t = sc.world.node_tree
    t.nodes.clear()
    n = lambda g, **k: next((x, [setattr(x, a, b) for a, b in k.items()])[0] for x in [t.nodes.new(g)])  # noqa: E731
    co, sep, deg = n("ShaderNodeTexCoord"), n("ShaderNodeSeparateXYZ"), n("ShaderNodeValToRGB")
    t.links.new(co.outputs["Generated"], sep.inputs[0])
    add = n("ShaderNodeMath", operation="MULTIPLY_ADD")
    add.inputs[1].default_value = add.inputs[2].default_value = .5
    t.links.new(sep.outputs[2], add.inputs[0])
    t.links.new(add.outputs[0], deg.inputs[0])
    e = deg.color_ramp.elements
    e[0].position, e[0].color, e[1].position, e[1].color = .25, (.05, .052, .056, 1), .95, (.42, .43, .45, 1)
    e.new(.55).color = (.12, .125, .135, 1)
    fond, gris, choix, vue, out = n("ShaderNodeBackground"), n("ShaderNodeBackground"), n("ShaderNodeMixShader"), n("ShaderNodeLightPath"), n("ShaderNodeOutputWorld")
    t.links.new(deg.outputs[0], fond.inputs[0])
    gris.inputs[0].default_value = (.095, .095, .095, 1)
    for a, b in ((vue.outputs["Is Camera Ray"], choix.inputs[0]), (fond.outputs[0], choix.inputs[1]), (gris.outputs[0], choix.inputs[2]), (choix.outputs[0], out.inputs[0])):
        t.links.new(a, b)
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
    sc.view_settings.exposure = .35
    c = sc.cycles
    c.max_bounces, c.transmission_bounces, c.volume_bounces, c.transparent_max_bounces = 10, 10, 1, 8
    c.sample_clamp_indirect, c.caustics_reflective, c.caustics_refractive = 6, False, True
    c.use_adaptive_sampling, c.adaptive_threshold = True, .02
    return pivot


# gros plans : centre (pixels de l'image), azimut, hauteur cadrée en mètres, site
GROS = {"oiseau": ((0, 284, 0), -14, .118, 6), "noeud": ((-4, 478, 0), -16, .19, 8), "pommeau": ((0, 664, 0), -20, .125, 6), "feuilles": ((-88, 492, 0), -14, .115, 10),
        "pointe": ((0, 110, 0), -22, .24, 6), "spirale": ((0, 390, 0), 28, .25, 6), "cuir": ((0, 592, 0), -25, .20, 6), "dos": ((0, 420, 0), 168, .30, 6)}

if __name__ == "__main__":
    arg = sys.argv[sys.argv.index("--") + 1:]
    sortie, ech, k, fichier = arg[0], int(arg[1]), float(arg[2]), arg[3]
    choix = arg[4].split(",") if len(arg) > 4 else None
    t0 = time.time()
    matieres.pose_tout()
    pivot, sc = studio(), bpy.context.scene
    sc.cycles.samples, sc.cycles.use_denoising, sc.render.film_transparent = ech, True, False
    sc.render.image_settings.color_mode = "RGB"
    p = bpy.context.preferences.addons["cycles"].preferences
    p.compute_device_type = "METAL"
    p.get_devices()
    for d in p.devices:
        d.use = True
    sc.cycles.device = "GPU"
    if fichier != "-":
        atelier.enregistre(os.path.join(sortie, fichier), bpy.data.objects["REF_face"])
    vues = {"face": (0, 0), "trois_quarts": (-45, 4), "profil": (90, 0), "dos": (180, 0)}
    for nom, (az, site) in vues.items():
        if choix and nom not in choix:
            continue
        atelier.gros_plan(bpy.data.collections["EPEE_STUDIO"], pivot, "VUE_" + nom, pt(0, 370, 0), az, 1.07, os.path.join(sortie, f"rendu_{nom}.png"), site, (round(2160 * k), round(3840 * k)))
        print("RENDU", nom, f"{time.time() - t0:.0f} s")
    for nom, (c, az, h, site) in GROS.items():
        if choix and nom not in choix:
            continue
        atelier.gros_plan(bpy.data.collections["EPEE_STUDIO"], pivot, nom, pt(*c), az, h, os.path.join(sortie, f"gros_{nom}.png"), site, (round(2160 * k), round(2160 * k)))
        print("RENDU", nom, f"{time.time() - t0:.0f} s")
    if not choix or "image" in choix:  # mêmes cadrages que l'image, pour la comparaison
        sc.render.film_transparent, sc.render.image_settings.color_mode = True, "RGBA"
        for nom, (az, *_) in VUES.items():
            atelier.rend(bpy.data.objects["REF_" + nom], pivot, az, os.path.join(sortie, nom + ".png"), (2 * CADRE[0] * 3, (CADRE[2] - CADRE[1]) * 3))
        print("RENDU image", f"{time.time() - t0:.0f} s")
