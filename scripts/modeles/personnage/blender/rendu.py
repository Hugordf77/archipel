"""Rendus de contrôle : fond et éclairage de la planche, caméra parallèle à l'échelle de la planche, pour poser le
rendu à côté d'elle (ou dessus) au même nombre de pixels par mètre."""
import math

import bpy
from mathutils import Vector

import atelier as A


def matiere(nom, rugosite=0.6, sss=0.0, metal=0.0, coul=None, vernis=0.0):
    m = bpy.data.materials.get(nom) or bpy.data.materials.new(nom)
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Roughness"].default_value = rugosite
    b.inputs["Metallic"].default_value = metal
    b.inputs["Subsurface Weight"].default_value = sss
    b.inputs["Subsurface Radius"].default_value = (0.012, 0.005, 0.003)
    b.inputs["Subsurface Scale"].default_value = 1.0
    b.inputs["Coat Weight"].default_value = vernis
    if coul is None:
        a = nt.nodes.get("ColS") or nt.nodes.new("ShaderNodeVertexColor")
        a.name = "ColS"
        a.layer_name = "Col"
        nt.links.new(a.outputs["Color"], b.inputs["Base Color"])
    else:
        b.inputs["Base Color"].default_value = (*A.hexa(coul), 1)
    return m


def donne(o, m):
    o.data.materials.clear()
    o.data.materials.append(m)


def scene():
    s = bpy.context.scene
    for n in ("Cube", "Light", "Camera"):
        o = bpy.data.objects.get(n)
        if o:
            o.hide_render = True
            o.hide_set(True)
    s.render.engine = "BLENDER_EEVEE"
    s.eevee.taa_render_samples = 32
    s.view_settings.view_transform = "Standard"
    s.render.film_transparent = False
    w = s.world or bpy.data.worlds.new("Monde")
    s.world = w
    w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (0.045, 0.048, 0.062, 1)
    bg.inputs[1].default_value = 1.0
    c = bpy.data.objects.get("CamPlanche")
    if not c:
        c = bpy.data.objects.new("CamPlanche", bpy.data.cameras.new("CamPlanche"))
        s.collection.objects.link(c)
    c.data.type = "ORTHO"
    s.camera = c
    # éclairage attaché à la caméra : la planche garde la même lumière dans ses quatre vues
    for nom, loc, e, taille, teinte in (
        ("Principale", (-1.1, 1.0, 2.2), 60, 1.4, (1, 0.93, 0.85)),
        ("Appoint", (1.6, 0.0, 1.8), 26, 1.8, (0.8, 0.87, 1)),
        ("Bord", (1.2, 1.0, -1.6), 45, 0.8, (1, 0.85, 0.72)),
        ("BordG", (-1.4, 0.6, -1.4), 30, 0.8, (0.75, 0.83, 1)),
    ):
        o = bpy.data.objects.get(nom)
        if not o:
            o = bpy.data.objects.new(nom, bpy.data.lights.new(nom, "AREA"))
            s.collection.objects.link(o)
        o.parent = c
        o.location = (loc[0], loc[1], loc[2] - 4)
        o.data.energy = e
        o.data.size = taille
        o.data.color = teinte
        o.rotation_euler = Vector((-loc[0], -loc[1], -loc[2])).to_track_quat("-Z", "Y").to_euler()
    return c


def cadre(angle, y, hauteur, l, h, dx=0.0, pente=0.0):
    """angle : 0 de face, 180 de dos, ± 90 de profil ; y : hauteur visée (m) ; hauteur : mètres vus ; dx : décalage
    du point visé vers la droite de l'image."""
    c = scene()
    s = bpy.context.scene
    s.render.resolution_x, s.render.resolution_y = l, h
    s.render.resolution_percentage = 100
    c.data.ortho_scale = hauteur * max(l / h, 1)
    a = math.radians(angle)
    ca, sa = math.cos(a), math.sin(a)
    cp, sp = math.cos(pente), math.sin(pente)
    # direction de la caméra depuis le personnage (jeu) : (sin a, 0, cos a)
    d = (sa * cp, sp, ca * cp)
    vise = (dx * ca, y, -dx * sa)
    p = [vise[i] + 4 * d[i] for i in range(3)]
    c.location = (p[0], -p[2], p[1])
    c.rotation_euler = (math.pi / 2 - pente, 0, a)


def rend(chemin, angle=0, y=0.78, hauteur=1.68, l=512, h=1024, dx=0.0, pente=0.0):
    cadre(angle, y, hauteur, l, h, dx, pente)
    s = bpy.context.scene
    s.render.image_settings.file_format = "PNG"
    s.render.filepath = chemin
    bpy.ops.render.render(write_still=True)
