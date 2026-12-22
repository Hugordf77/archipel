"""Chêne : studio commun à toutes les étapes (fond gris sans raccord, lumière douce en haut à droite, 4 vues).

Le studio (caméra, lumières, fond) pivote autour de l'arbre : l'éclairage est donc le même dans les 4 vues, comme sur l'image.
"""
import math
import bpy
import cotes as C


def lineaire(hexa):
    f = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(f(int(hexa[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1,)


def collection(nom, parent=None):
    c = bpy.data.collections.new(nom)
    (parent or bpy.context.scene.collection).children.link(c)
    return c


def matiere(nom, hexa, rugosite=.9):
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = lineaire(hexa)
    b.inputs['Roughness'].default_value = rugosite
    m.diffuse_color = lineaire(hexa)
    return m


def maillage(nom, sommets, faces, col, mat=None, lisse=True):
    me = bpy.data.meshes.new(nom)
    me.from_pydata(sommets, [], faces)
    me.polygons.foreach_set('use_smooth', [lisse] * len(me.polygons))
    if mat:
        me.materials.append(mat)
    o = bpy.data.objects.new(nom, me)
    col.objects.link(o)
    return o


def studio():
    sc = bpy.context.scene
    col = collection('Studio')
    pivot = bpy.data.objects.new('Studio_pivot', None)
    col.objects.link(pivot)

    # Fond : sol, grand congé, mur
    profil = [(-120, 0)] + [(30 + 25 * math.sin(a), 25 - 25 * math.cos(a)) for a in (math.radians(d) for d in range(0, 91, 5))] + [(55, 90)]
    s = [(x, y, z) for x in (-140, 140) for y, z in profil]
    n = len(profil)
    mat = matiere('Studio_fond', '#DCDCDC', 1)
    mat.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0
    fond = maillage('Studio_fond', s, [(i, n + i, n + i + 1, i + 1) for i in range(n - 1)], col, mat)
    fond.parent = pivot

    cam = bpy.data.cameras.new('Studio_camera')
    cam.lens, cam.sensor_fit, cam.sensor_height = C.FOCALE, 'VERTICAL', C.CAPTEUR
    cam.clip_end = 500
    camera = bpy.data.objects.new('Studio_camera', cam)
    camera.location, camera.rotation_euler = (0, -C.DISTANCE, C.MI_HAUTEUR), (math.pi / 2, 0, 0)
    camera.parent = pivot
    col.objects.link(camera)
    sc.camera = camera

    from mathutils import Vector
    for nom, pos, taille, watts in (('cle', (17, -17, 24), 11, 7000), ('appoint', (-22, -24, 12), 20, 2300)):
        l = bpy.data.lights.new('Studio_' + nom, 'AREA')
        l.size, l.energy = taille, watts
        o = bpy.data.objects.new('Studio_' + nom, l)
        o.location = pos
        o.rotation_euler = (Vector((0, 0, 6)) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
        o.parent = pivot
        col.objects.link(o)

    w = bpy.data.worlds.new('Studio_monde')
    w.use_nodes = True
    f = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
    f.inputs['Color'].default_value, f.inputs['Strength'].default_value = (1, 1, 1, 1), .95
    sc.world = w
    sc.view_settings.view_transform, sc.view_settings.look = 'Standard', 'None'
    return pivot


def cycles(echantillons):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.seed = echantillons, True, 1
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        sc.cycles.device = 'GPU'
    except TypeError:
        print('GPU indisponible : rendu sur le processeur')


def rendre(pivot, dossier, echantillons, ppm=90):
    """Les 4 vues (<vue>.png) et leur détourage sans sol (<vue>_masque.png), au même cadrage."""
    sc = bpy.context.scene
    r = sc.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = round(C.CADRE_L * ppm), round(C.CADRE_H * ppm), 100
    r.image_settings.file_format, r.image_settings.color_mode = 'PNG', 'RGBA'
    fond = bpy.data.objects['Studio_fond']
    for vue, (_, _, _, angle) in C.VUES.items():
        pivot.rotation_euler.z = math.radians(angle)
        for suffixe, masque in (('', False), ('_masque', True)):
            cycles(8 if masque else echantillons)
            fond.is_holdout = r.film_transparent = masque  # le sol découpe ce qui est enterré
            r.filepath = f'{dossier}/{vue}{suffixe}.png'
            bpy.ops.render.render(write_still=True)
    pivot.rotation_euler.z, fond.is_holdout, r.film_transparent = 0, False, False


# Gros plans : (position de la caméra, point visé, focale)
GROS = {'racines': ((4.2, -13, 2.6), (0, 0, .75), 110), 'branche_A': ((-6.5, -15, 5.6), (-.95, -.1, 4.95), 150), 'rosette': ((-9, -14, 7.4), (-3.0, -1.6, 6.3), 420), 'houppier': ((3, -26, 7.5), (.4, 0, 8.6), 130), 'fourche': ((2.5, -17, 8.2), (.25, 0, 8.6), 150)}


def gros_plans(dossier, echantillons, noms, cote=(1200, 1000)):
    from mathutils import Vector
    sc = bpy.context.scene
    avant = sc.camera
    col = bpy.data.collections['Studio']
    for nom in noms:
        pos, vise, focale = GROS[nom]
        c = bpy.data.cameras.new('Studio_gros_' + nom)
        c.lens, c.clip_end = focale, 500
        o = bpy.data.objects.new(c.name, c)
        o.location = pos
        o.rotation_euler = (Vector(vise) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
        col.objects.link(o)
        sc.camera = o
        cycles(echantillons)
        sc.render.resolution_x, sc.render.resolution_y = cote
        sc.render.filepath = f'{dossier}/gros_{nom}.png'
        bpy.ops.render.render(write_still=True)
    sc.camera = avant


def lumieres(cle=62000, monde=.60):
    """Éclairage final : grande source douce en haut à droite, assez loin pour éclairer le sol et le mur pareillement."""
    from mathutils import Vector
    pos = Vector((46, -50, 50))
    o = bpy.data.objects['Studio_cle']
    o.location, o.data.size, o.data.energy = pos, 24, cle
    o.rotation_euler = (Vector((0, 0, 6)) - pos).to_track_quat('-Z', 'Y').to_euler()
    bpy.data.objects['Studio_appoint'].data.energy = 700
    bpy.context.scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = monde
