"""Rendus de contrôle du château (Cycles) : quatre vues sur fond noir, caméra à 300 m, lumière dorée rasante,
puis ombres chinoises de la version proche et de la version lointaine, et leur superposition.

Usage : blender --background <dossier>/chateau_jeu.blend --python rendu.py -- <dossier de travail> [échantillons]
Écrit <dossier>/rendus/{face,trois_quarts_gauche,trois_quarts_droit,arriere}.png, planche_4_vues.png,
silhouettes_<vue>.png (proche | lointaine | superposition) et le recouvrement (IoU) de chaque vue.
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

ARG = sys.argv[sys.argv.index("--") + 1:]
DOSSIER = os.path.abspath(ARG[0])
ECH = int(ARG[1]) if len(ARG) > 1 else 96
OUT = os.path.join(DOSSIER, "rendus")
os.makedirs(OUT, exist_ok=True)
sc = bpy.context.scene
VUES = {"face": -90, "trois_quarts_gauche": -135, "trois_quarts_droit": -45, "arriere": 90}
CIBLE, DIST, HAUT = Vector((0, 0, 68)), 300.0, 38.0


def dit(*a):
    print("RENDU", *a, flush=True)


def gpu():
    sc.render.engine = "CYCLES"
    try:
        pr = bpy.context.preferences.addons["cycles"].preferences
        pr.compute_device_type = "METAL"
        pr.get_devices()
        for d in pr.devices:
            d.use = True
        sc.cycles.device = "GPU"
    except Exception:
        sc.cycles.device = "CPU"


def monde():
    """Fond noir pour la caméra ; ciel lavande faible pour l'éclairage d'ambiance (ombres lavande)."""
    w = bpy.data.worlds.new("noir")
    sc.world = w
    nt = w.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputWorld")
    mix = nt.nodes.new("ShaderNodeMixShader")
    lp = nt.nodes.new("ShaderNodeLightPath")
    ciel = nt.nodes.new("ShaderNodeBackground")
    ciel.inputs["Color"].default_value = (.42, .40, .62, 1)
    ciel.inputs["Strength"].default_value = .55
    noir = nt.nodes.new("ShaderNodeBackground")
    noir.inputs["Color"].default_value = (0, 0, 0, 1)
    nt.links.new(lp.outputs["Is Camera Ray"], mix.inputs[0])
    nt.links.new(ciel.outputs[0], mix.inputs[1])
    nt.links.new(noir.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs[0])


def camera():
    cd = bpy.data.cameras.new("cam")
    cd.lens, cd.sensor_fit, cd.sensor_height, cd.clip_end = 50, "VERTICAL", 36, 2000
    c = bpy.data.objects.new("cam", cd)
    sc.collection.objects.link(c)
    sc.camera = c
    sd = bpy.data.lights.new("soleil", "SUN")
    sd.energy, sd.color, sd.angle = 4.5, (1.0, .74, .46), math.radians(1.5)
    s = bpy.data.objects.new("soleil", sd)
    sc.collection.objects.link(s)
    return c, s


def place(c, s, az):
    a = math.radians(az)
    p = Vector((DIST * math.cos(a), DIST * math.sin(a), HAUT))
    c.location = p
    c.rotation_euler = (CIBLE - p).to_track_quat("-Z", "Y").to_euler()
    b = a - math.radians(40)   # soleil rasant (14° au-dessus de l'horizon), à 40° sur la gauche de la caméra
    d = Vector((math.cos(b), math.sin(b), math.tan(math.radians(14)))).normalized()
    s.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()


def visibles(noms):
    for coll in bpy.data.collections:
        if coll.name in ("CHA_proche", "CHA_lointain", "CHA_assemblage", "COL"):
            for o in coll.objects:
                o.hide_render = coll.name not in noms


def rendu(chemin, l, h, ech):
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = l, h, 100
    sc.cycles.samples = ech
    sc.render.filepath = chemin
    sc.render.image_settings.file_format = "PNG"
    bpy.ops.render.render(write_still=True)


def lit(chemin):
    im = bpy.data.images.load(chemin)
    a = np.array(im.pixels[:], np.float32).reshape(im.size[1], im.size[0], im.channels)
    bpy.data.images.remove(im)
    return a


def ecrit(chemin, a):
    h, w = a.shape[:2]
    im = bpy.data.images.new("tmp", w, h, alpha=True)
    rgba = a if a.shape[2] == 4 else np.concatenate([a, np.ones((h, w, 1), np.float32)], -1)
    im.pixels.foreach_set(rgba.astype(np.float32).ravel())
    im.filepath_raw = chemin
    im.file_format = "PNG"
    im.save()
    bpy.data.images.remove(im)


def main():
    gpu()
    monde()
    sc.view_settings.view_transform = "AgX"
    sc.cycles.use_denoising = True
    c, s = camera()
    visibles({"CHA_proche"})
    sc.render.film_transparent = False
    images = []
    for nom, az in VUES.items():
        place(c, s, az)
        p = os.path.join(OUT, f"{nom}.png")
        rendu(p, 800, 1200, ECH)
        images.append(lit(p))
        dit("vue", nom)
    ecrit(os.path.join(OUT, "planche_4_vues.png"), np.concatenate([im[..., :3] for im in images], 1))
    sc.render.film_transparent = True       # ombres chinoises : alpha seul, même caméra
    sc.cycles.use_denoising = False
    for nom in ("face", "trois_quarts_droit"):
        place(c, s, VUES[nom])
        masques = {}
        for v, coll in (("proche", "CHA_proche"), ("loin", "CHA_lointain")):
            visibles({coll})
            p = os.path.join(OUT, f"_masque_{nom}_{v}.png")
            rendu(p, 600, 900, 4)
            masques[v] = lit(p)[..., 3] > .5
            os.remove(p)
        a, b = masques["proche"], masques["loin"]
        iou = (a & b).sum() / max(1, (a | b).sum())
        sup = np.zeros(a.shape + (3,), np.float32)
        sup[a & b] = (.95, .95, .95)
        sup[a & ~b] = (1, .2, .15)           # proche seule : rouge
        sup[b & ~a] = (.2, .5, 1)            # lointaine seule : bleu
        m3 = lambda x: np.repeat(x[..., None], 3, -1).astype(np.float32)  # noqa: E731
        ecrit(os.path.join(OUT, f"silhouettes_{nom}.png"), np.concatenate([m3(a), m3(b), sup], 1))
        dit("silhouette", nom, "IoU", round(float(iou), 4), "proche seule", int((a & ~b).sum()), "lointaine seule", int((b & ~a).sum()))
    sc.render.film_transparent = False      # version lointaine en couleur, à côté de la proche
    sc.cycles.use_denoising = True
    place(c, s, VUES["trois_quarts_droit"])
    visibles({"CHA_lointain"})
    p = os.path.join(OUT, "loin_trois_quarts_droit.png")
    rendu(p, 800, 1200, max(16, ECH // 2))
    ecrit(os.path.join(OUT, "proche_et_loin.png"), np.concatenate([images[2][..., :3], lit(p)[..., :3]], 1))
    dit("FINI")


main()
