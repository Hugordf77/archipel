"""Charge les pièces en cache, pose matières, studio et caméras ; rend les vues demandées.

Usage : blender -b --factory-startup --python rendu.py -- <échantillons> <échelle %> <vues,…> <modules,…> [argile] [blend=chemin]
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from champ import CACHE, SORTIE, carrure, lit  # noqa: E402

VUES = {  # azimut, hauteur caméra, visée, focale, distance, format
    "face": (0, 1.45, (0, 0, 1.36), 85, 7.6, (900, 1100)),
    "dos": (180, 1.45, (0, 0, 1.36), 85, 7.6, (900, 1100)),
    "profil": (-90, 1.45, (0, 0, 1.36), 85, 7.6, (900, 1100)),
    "heros": (-24, .42, (.21, 0, 1.33), 46, 4.12, (1180, 1130)),
    "tete_face": (0, 2.45, (0, 0, 2.33), 85, 2.9, (900, 1100)),
    "cri": (30, 1.80, (0, -.05, 2.36), 85, 2.7, (1000, 1000)),
    "tete_34": (-28, 2.35, (0, 0, 2.38), 85, 2.9, (1000, 1000)),
    "tete_profil": (-80, 2.35, (0, 0, 2.33), 85, 2.9, (1000, 1000)),
    "buste": (-22, 2.0, (0, 0, 2.0), 85, 4.3, (1100, 1000)),
    "bas": (-22, .9, (0, 0, .65), 85, 4.6, (1100, 1000)),
}
CADRE = 1.138
GRAIN = {"poil": (260, .10, 6), "corne": (180, .10, 1), "cuir": (240, .22, 1), "tissu": (900, .16, 1), "bois": (160, .22, 9),
         "metal": (120, .12, 1), "oeil": (1, 0, 1), "peau": (300, .1, 1), "perle": (120, .10, 4), "sol": (30, .5, 1)}


def matiere(nom):
    m = bpy.data.materials.get("BUF_" + nom)
    if m:
        return m
    m = bpy.data.materials.new("BUF_" + nom)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    b = N["Principled BSDF"]
    c = N.new("ShaderNodeAttribute"); c.attribute_name = "couleur"
    s = N.new("ShaderNodeAttribute"); s.attribute_name = "surface"
    x = N.new("ShaderNodeSeparateColor")
    L.new(s.outputs["Color"], x.inputs[0])
    L.new(c.outputs["Color"], b.inputs["Base Color"])
    L.new(x.outputs[0], b.inputs["Roughness"])
    L.new(x.outputs[1], b.inputs["Metallic"])
    fr, force, etire = GRAIN.get(nom, (200, .15, 1))
    if force:
        g = N.new("ShaderNodeTexCoord")
        mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1, 1, 1 / etire)
        n = N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = fr; n.inputs["Detail"].default_value = 3
        r = N.new("ShaderNodeBump"); r.inputs["Strength"].default_value = force; r.inputs["Distance"].default_value = .004
        L.new(g.outputs["Object"], mp.inputs[0]); L.new(mp.outputs[0], n.inputs["Vector"])
        L.new(n.outputs[0], r.inputs["Height"]); L.new(r.outputs[0], b.inputs["Normal"])
    if nom == "oeil":
        L.new(c.outputs["Color"], b.inputs["Emission Color"]); b.inputs["Emission Strength"].default_value = .85
        b.inputs["Coat Weight"].default_value = 1
    if nom in ("tissu", "poil"):
        b.inputs["Sheen Weight"].default_value = .25 if nom == "tissu" else .18
        b.inputs["Sheen Roughness"].default_value = .45
    return m


def objet(p, col, argile=False):
    f = p["f"]
    t = f[:, 3] < 0
    nb = np.where(t, 3, 4)
    me = bpy.data.meshes.new(p["nom"])
    me.vertices.add(len(p["v"]))
    me.vertices.foreach_set("co", p["v"].astype(np.float32).ravel())
    me.loops.add(int(nb.sum()))
    me.loops.foreach_set("vertex_index", f.ravel()[f.ravel() >= 0].astype(np.int32))
    me.polygons.add(len(f))
    me.polygons.foreach_set("loop_start", np.r_[0, np.cumsum(nb)[:-1]].astype(np.int32))
    me.update(calc_edges=True)
    me.shade_smooth()
    un = np.ones((len(p["v"]), 1), np.float32)
    a = me.attributes.new("couleur", "FLOAT_COLOR", "POINT")
    a.data.foreach_set("color", np.hstack([p["col"] * 0 + .2 if argile else p["col"], un]).astype(np.float32).ravel())
    a = me.attributes.new("surface", "FLOAT_COLOR", "POINT")
    a.data.foreach_set("color", np.stack([p["rug"] * 0 + .8 if argile else p["rug"], p["met"] * (not argile), un[:, 0], un[:, 0]], 1).astype(np.float32).ravel())
    if "machoire" in p:
        a = me.attributes.new("machoire", "FLOAT", "POINT")
        a.data.foreach_set("value", p["machoire"].astype(np.float32))
    o = bpy.data.objects.new(p["nom"], me)
    o["os"] = p["os"]
    me.materials.append(matiere("cuir" if argile else p["mat"]))
    col.objects.link(o)
    return o


def lampe(nom, loc, w, coul, taille, col, vise=(0, 0, 1.6)):
    d = bpy.data.lights.new(nom, "AREA")
    d.energy, d.color, d.size = w, coul, taille
    o = bpy.data.objects.new(nom, d)
    o.location = loc
    o.rotation_euler = (Vector(vise) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    col.objects.link(o)
    return o


def studio():
    sc = bpy.context.scene
    col = bpy.data.collections.new("STUDIO")
    sc.collection.children.link(col)
    piv = bpy.data.objects.new("STUDIO_pivot", None)
    col.objects.link(piv)
    for a in (("cle", (-3.4, -3.6, 5.2), 520, (1, .88, .77), 2.2), ("remplit", (4.5, -4.5, 1.8), 120, (.86, .84, 1), 4),
              ("contre_D", (-3.6, 3.6, 3.6), 260, (.94, .78, .80), 2.4), ("contre_G", (3.8, 3.2, 3.2), 230, (1, .70, .56), 2.4)):
        o_ = lampe(*a, col)
        o_.parent = piv
        o_.data.energy *= CADRE ** 2
    w = bpy.data.worlds.new("MONDE")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (.020, .016, .018, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 1.6
    # fond peint : brume brune en bas, nuit en haut ; vu par la caméra seulement
    N, L = w.node_tree.nodes, w.node_tree.links
    tc, se, ra = N.new("ShaderNodeTexCoord"), N.new("ShaderNodeSeparateXYZ"), N.new("ShaderNodeValToRGB")
    lp, mx = N.new("ShaderNodeLightPath"), N.new("ShaderNodeMix")
    mx.data_type = "RGBA"
    e = ra.color_ramp.elements
    e[0].position, e[0].color, e[1].position, e[1].color = .0, (.052, .038, .040, 1), .55, (.019, .016, .018, 1)
    L.new(tc.outputs["Window"], se.inputs[0]); L.new(se.outputs[1], ra.inputs[0])
    L.new(lp.outputs["Is Camera Ray"], mx.inputs["Factor"])
    mx.inputs[6].default_value = (.020, .016, .018, 1)
    L.new(ra.outputs[0], mx.inputs[7]); L.new(mx.outputs[2], N["Background"].inputs[0])
    sc.world = w
    cam = bpy.data.objects.new("CAM", bpy.data.cameras.new("CAM"))
    col.objects.link(cam)
    sc.camera = cam
    return cam, piv, col


def cadre(cam, piv, vue, ech=100):
    az, h, vise, foc, dist, (rx, ry) = VUES[vue]
    a = math.radians(az)
    h, vise, dist = h * CADRE, [x * CADRE for x in vise], dist * CADRE  # le studio suit la taille du personnage
    piv.scale = (CADRE,) * 3
    cam.location = (vise[0] + dist * math.sin(a), vise[1] - dist * math.cos(a), h)
    cam.rotation_euler = (Vector(vise) - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = foc
    piv.rotation_euler.z = a
    r = bpy.context.scene.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = rx, ry, ech


def reglages(ech):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = ech
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 5
    sc.cycles.sample_clamp_indirect = 2
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
    sc.view_settings.exposure = .18
    try:
        p = bpy.context.preferences.addons["cycles"].preferences
        p.compute_device_type = "METAL"
        p.get_devices()
        for d in p.devices:
            d.use = True
        sc.cycles.device = "GPU"
    except Exception as e:  # noqa: BLE001
        print("GPU indisponible :", e)


def charge(modules, argile=False):
    sc = bpy.context.scene
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    objs = []
    for m in modules:
        if not os.path.exists(os.path.join(CACHE, m + ".npz")):
            print("MANQUE", m)
            continue
        c = bpy.data.collections.new("BUFFLE_" + m)
        sc.collection.children.link(c)
        objs += [objet(carrure(p), c, argile) for p in lit(m)]
    return objs


if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1:]
    argile = "argile" in a
    objs = charge(a[3].split(","), argile)
    for x in a:
        if x.startswith("regard="):  # tourne la tête vers le spectateur, comme sur l'image
            from mathutils import Matrix
            piv_ = Vector((0, .05, 2.2))
            m = Matrix.Translation(piv_) @ Matrix.Rotation(math.radians(float(x[7:])), 4, "Z") @ Matrix.Translation(-piv_)
            for o in objs:
                if o["os"] in ("tete", "machoire"):
                    o.matrix_world = m
    cam, piv, _ = studio()
    reglages(int(a[0]))
    os.makedirs(os.path.join(SORTIE, "vues"), exist_ok=True)
    print("TRIANGLES", sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons))
    for v in a[2].split(","):
        cadre(cam, piv, v, int(a[1]))
        bpy.context.scene.render.filepath = os.path.join(SORTIE, "vues", v + ("_argile" if argile else "") + ".png")
        bpy.ops.render.render(write_still=True)
        print("RENDU", v, flush=True)
    for x in a:
        if x.startswith("blend="):
            bpy.context.preferences.filepaths.save_version = 0
            bpy.ops.wm.save_as_mainfile(filepath=x[6:])
