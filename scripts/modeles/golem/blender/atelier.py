"""Golem : scène, studio, caméras et contrôles communs à toutes les étapes (Blender)."""
import json
import math
import os

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from cotes import PX

ICI = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(ICI, "calage.json")) as f:
    CALAGE = json.load(f)  # écrit par calage.py


def collection(nom, parent):
    c = bpy.data.collections.new(nom)
    parent.children.link(c)
    return c


def argile():
    m = bpy.data.materials.new("MAT_argile_etape1")
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (.147, .102, .073, 1)
    b.inputs["Roughness"].default_value = .85
    return m


def lumiere(col, nom, loc, energie, couleur, taille):
    d = bpy.data.lights.new(nom, "AREA")
    d.energy, d.color, d.size = energie, couleur, taille
    o = bpy.data.objects.new(nom, d)
    o.location = loc
    o.rotation_euler = (Vector((0, 0, 2)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    col.objects.link(o)
    return o


def cameras(col):
    """Par vue : REF_ orthographique, calée sur la case de l'image (comparaison), et CAM_ de 85 mm (rendus)."""
    dist = 85 / 36 * 768 / PX * 1.04
    res = {}
    for nom, (az, ax, sol) in CALAGE["vues"].items():
        a = math.radians(az)
        for pre in ("REF_", "CAM_"):
            d = bpy.data.cameras.new(pre + nom)
            if pre == "REF_":
                d.type, d.ortho_scale = "ORTHO", 768 / PX
                d.shift_x, d.shift_y = -(ax - 384) / 768, (sol - 2 * PX - 256) / 768
            else:
                d.lens = 85
            o = bpy.data.objects.new(pre + nom, d)
            o.location = (dist * math.sin(a), -dist * math.cos(a), 2)
            o.rotation_euler = (math.pi / 2, 0, a)
            col.objects.link(o)
            res[pre + nom] = o
    return res


def studio(rig, pivot):
    for l in (lumiere(rig, "LUM_cle", (-3.6, -5.4, 8.6), 2900, (1, .82, .61), 2.6),  # 4 500 K, en haut à gauche
              lumiere(rig, "LUM_contre_D", (-5.5, 4.2, 3.2), 1700, (1, .46, .16), 1.4),  # 2 800 K
              lumiere(rig, "LUM_contre_G", (5.5, 4.2, 3.2), 3300, (1, .46, .16), 1.4),
              lumiere(rig, "LUM_remplissage", (3.5, -8, 1.6), 430, (1, .86, .70), 4)):
        l.parent = pivot  # les lampes suivent la caméra : même éclairage dans les 4 vues, comme sur l'image


def etalonnage(sc, halo=.55, saturation=1.34):
    """Halo léger, AgX, puis saturation : AgX seul délave l'ambre des runes et des yeux en rose pâle."""
    t = bpy.data.node_groups.get("COMP_golem")
    if t:
        bpy.data.node_groups.remove(t)
    t = bpy.data.node_groups.new("COMP_golem", "CompositorNodeTree")
    t.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    N = t.nodes.new
    rl, gl, ag, hs, cs, so = (N(n) for n in ("CompositorNodeRLayers", "CompositorNodeGlare", "CompositorNodeConvertToDisplay", "CompositorNodeHueSat",
                                             "CompositorNodeConvertColorSpace", "NodeGroupOutput"))
    gl.inputs["Type"].default_value, gl.inputs["Quality"].default_value = "Bloom", "High"
    gl.inputs["Threshold"].default_value, gl.inputs["Strength"].default_value, gl.inputs["Size"].default_value = .75, halo, .35
    gl.inputs["Saturation"].default_value = 1.0
    ag.view_settings.view_transform = "AgX"
    ag.view_settings.look = "AgX - Punchy"
    hs.inputs["Saturation"].default_value = saturation
    cs.from_color_space, cs.to_color_space = "sRGB", "Linear Rec.709"
    for a, b in zip((rl, gl, ag, hs, cs), (gl, ag, hs, cs, so)):
        t.links.new(a.outputs[0], b.inputs[0])
    sc.compositing_node_group = t
    sc.render.use_compositing = True
    sc.view_settings.view_transform, sc.view_settings.look = "Standard", "None"  # déjà fait dans le compositing


def reglages(ech):
    sc = bpy.context.scene
    r = sc.render
    r.engine = "CYCLES"
    r.resolution_x, r.resolution_y, r.resolution_percentage = 768, 512, 100
    r.film_transparent = True
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGBA"
    etalonnage(sc)
    sc.cycles.samples = ech
    sc.cycles.use_denoising = True
    try:
        p = bpy.context.preferences.addons["cycles"].preferences
        p.compute_device_type = "METAL"
        p.get_devices()
        for d in p.devices:
            d.use = True
        sc.cycles.device = "GPU"
    except Exception as e:  # noqa: BLE001
        print("GPU indisponible :", e)


def scene(ech):
    """Fichier neuf : collections GOLEM, studio et réglages Cycles. Rend (hd, studio, caméras, pivot des lampes)."""
    sc = bpy.context.scene
    for o in list(bpy.data.objects):  # seuls le cube, la lampe et la caméra d'usine
        bpy.data.objects.remove(o)
    sc.unit_settings.system, sc.unit_settings.scale_length = "METRIC", 1
    racine = collection("GOLEM", sc.collection)
    hd = collection("GOLEM_HD", racine)
    rig = collection("GOLEM_STUDIO", racine)
    cams = cameras(rig)
    pivot = bpy.data.objects.new("STUDIO_pivot", None)
    rig.objects.link(pivot)
    studio(rig, pivot)
    w = bpy.data.worlds.new("MONDE_golem")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[1].default_value = 0
    sc.world = w
    reglages(ech)
    return hd, rig, cams, pivot


def rend_vues(cams, pivot, sortie):
    sc = bpy.context.scene
    os.makedirs(sortie, exist_ok=True)
    for nom, (az, _, _) in CALAGE["vues"].items():
        sc.camera = cams["REF_" + nom]
        pivot.rotation_euler.z = math.radians(az)
        sc.render.filepath = os.path.join(sortie, nom + ".png")
        bpy.ops.render.render(write_still=True)


def enregistre(cams, pivot, chemin):
    bpy.context.scene.camera = cams["CAM_face"]
    pivot.rotation_euler.z = 0
    bpy.context.scene.render.filepath = "//"
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=chemin)


def controle(objets, racine):
    """Encombrement et blocs flottants : tout bloc doit toucher `racine`, de proche en proche."""
    bpy.context.view_layer.update()
    b = np.array([o.matrix_world @ v.co for o in objets for v in o.data.vertices])
    print("ENCOMBREMENT", b.min(0).round(3), b.max(0).round(3))
    arbres = {o.name: BVHTree.FromPolygons([o.matrix_world @ v.co for v in o.data.vertices], [tuple(p.vertices) for p in o.data.polygons])
              for o in objets}
    vus, pile = {racine}, [racine]
    while pile:
        n = pile.pop()
        for k in set(arbres) - vus:
            if arbres[n].overlap(arbres[k]):
                vus.add(k)
                pile.append(k)
    print("BLOCS", len(objets), "FLOTTANTS", sorted(set(arbres) - vus),
          "TRIANGLES", sum(len(p.vertices) - 2 for o in objets for p in o.data.polygons))
