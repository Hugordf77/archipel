"""Épée : scène, studio gris, caméras calées sur l'image et contrôles communs à toutes les étapes."""
import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from cotes import CADRE, PX, VUES, Y_ORIGINE


def matiere(nom, couleur, rugosite=.75, metal=0.0):
    mt = bpy.data.materials.get(nom)
    if not mt:
        mt = bpy.data.materials.new(nom)
        mt.use_nodes = True
        b = mt.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = (*couleur, 1)
        b.inputs["Roughness"].default_value = rugosite
        b.inputs["Metallic"].default_value = metal
    return mt


def objet(col, nom, pts, quads, mat, tris=None, doux=True):
    """Objet à partir de tableaux numpy : faces à quatre côtés, et triangles à part."""
    q = np.asarray(quads, np.int32).reshape(-1, 4)
    t = np.asarray(tris if tris is not None else [], np.int32).reshape(-1, 3)
    me = bpy.data.meshes.new(nom)
    me.vertices.add(len(pts))
    me.vertices.foreach_set("co", np.asarray(pts, np.float32).ravel())
    me.loops.add(q.size + t.size)
    me.loops.foreach_set("vertex_index", np.r_[q.ravel(), t.ravel()])
    me.polygons.add(len(q) + len(t))
    me.polygons.foreach_set("loop_start", np.r_[np.arange(0, q.size, 4), q.size + np.arange(0, t.size, 3)].astype(np.int32))
    me.polygons.foreach_set("use_smooth", [doux] * len(me.polygons))
    me.update(calc_edges=True)
    me.validate()
    o = bpy.data.objects.new(nom, me)
    o.data.materials.append(mat)
    col.objects.link(o)
    return o


def tour(anneaux, ferme_bas=True, ferme_haut=True):
    """Coud une pile d'anneaux (k, n, 3), du bas vers le haut, sens trigonométrique vu de dessus."""
    a = np.asarray(anneaux, float)
    k, n, _ = a.shape
    i, j = np.meshgrid(np.arange(k - 1), np.arange(n), indexing="ij")
    j2 = (j + 1) % n
    f = np.stack([i * n + j, i * n + j2, (i + 1) * n + j2, (i + 1) * n + j], -1).reshape(-1, 4)
    p = a.reshape(-1, 3)
    t = []
    if ferme_bas:
        p = np.vstack([p, a[0].mean(0)])
        t += [((q + 1) % n, q, len(p) - 1) for q in range(n)]
    if ferme_haut:
        p = np.vstack([p, a[-1].mean(0)])
        b = (k - 1) * n
        t += [(b + q, b + (q + 1) % n, len(p) - 1) for q in range(n)]
    return p, f, t


def lumiere(col, nom, loc, energie, taille, cible=(0, 0, .3)):
    d = bpy.data.lights.new(nom, "AREA")
    d.energy, d.size = energie, taille
    o = bpy.data.objects.new(nom, d)
    o.location = loc
    o.rotation_euler = (Vector(cible) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    col.objects.link(o)
    return o


def scene(ech):
    sc = bpy.context.scene
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    sc.unit_settings.system = "METRIC"
    racine = bpy.data.collections.new("EPEE")
    sc.collection.children.link(racine)
    hd, studio = bpy.data.collections.new("EPEE_HD"), bpy.data.collections.new("EPEE_STUDIO")
    racine.children.link(hd)
    racine.children.link(studio)
    cams = {}
    larg, y0, y1 = CADRE
    for nom, (az, _, site) in VUES.items():
        a, s = math.radians(az), math.radians(site)
        d = bpy.data.cameras.new("REF_" + nom)
        d.type, d.ortho_scale = "ORTHO", (y1 - y0) / PX
        o = bpy.data.objects.new("REF_" + nom, d)
        o.location = (2 * math.sin(a) * math.cos(s), -2 * math.cos(a) * math.cos(s), (Y_ORIGINE - (y0 + y1) / 2) / PX + 2 * math.sin(s))
        o.rotation_euler = (math.pi / 2 - s, 0, a)
        studio.objects.link(o)
        cams[nom] = o
    pivot = bpy.data.objects.new("STUDIO_pivot", None)
    studio.objects.link(pivot)
    for l in (lumiere(studio, "LUM_cle", (-1.5, -1.6, 1.5), 34, .7), lumiere(studio, "LUM_appoint", (1.7, -1.5, .4), 9, 1.2),
              lumiere(studio, "LUM_contre", (.9, 1.6, 1.2), 30, .6)):
        l.parent = pivot  # les lampes suivent la caméra : même éclairage dans toutes les vues
    w = bpy.data.worlds.new("MONDE_epee")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (.5, .5, .5, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = .35
    sc.world = w
    r = sc.render
    r.engine = "CYCLES"
    r.resolution_x, r.resolution_y = 2 * larg * 3, (y1 - y0) * 3
    r.film_transparent = True
    r.image_settings.file_format, r.image_settings.color_mode = "PNG", "RGBA"
    sc.view_settings.view_transform = "Standard"
    sc.cycles.samples = max(ech, 2)
    sc.cycles.use_denoising = ech > 0
    try:
        p = bpy.context.preferences.addons["cycles"].preferences
        p.compute_device_type = "METAL"
        p.get_devices()
        for d in p.devices:
            d.use = True
        sc.cycles.device = "GPU"
    except Exception as e:  # noqa: BLE001
        print("GPU indisponible :", e)
    return hd, studio, cams, pivot


def rend(cam, pivot, az, chemin, taille=None):
    sc = bpy.context.scene
    sc.camera = cam
    pivot.rotation_euler.z = math.radians(az)
    if taille:
        sc.render.resolution_x, sc.render.resolution_y = taille
    sc.render.filepath = chemin
    bpy.ops.render.render(write_still=True)


def gros_plan(studio, pivot, nom, centre, az, hauteur, chemin, site=0, taille=(1200, 1200)):
    """Gros plan orthographique : centre (m), azimut et site en degrés, hauteur cadrée (m)."""
    d = bpy.data.cameras.new("GP_" + nom)
    d.type, d.ortho_scale = "ORTHO", hauteur * max(1, taille[0] / taille[1])
    o = bpy.data.objects.new("GP_" + nom, d)
    a, s = math.radians(az), math.radians(site)
    o.location = Vector(centre) + 1.5 * Vector((math.sin(a) * math.cos(s), -math.cos(a) * math.cos(s), math.sin(s)))
    o.rotation_euler = (math.pi / 2 - s, 0, a)
    studio.objects.link(o)
    rend(o, pivot, az, chemin, taille)


def controle(objets, racine):
    """Encombrement, pièces flottantes (contact de proche en proche), faces retournées, bords ouverts."""
    bpy.context.view_layer.update()
    tout = np.vstack([np.array([v.co for v in o.data.vertices]) for o in objets])
    print("ENCOMBREMENT mini", tout.min(0).round(4), "maxi", tout.max(0).round(4), "taille", np.ptp(tout, 0).round(4))
    arbres = {}
    for o in objets:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        ouverts = sum(1 for e in bm.edges if not e.is_manifold)
        vol = bm.calc_volume(signed=True)
        arbres[o.name] = BVHTree.FromBMesh(bm)
        print(f"PIECE {o.name:22s} triangles {sum(len(f.verts) - 2 for f in bm.faces):8d}  bords non fermés {ouverts:5d}  volume {vol * 1e6:9.2f} cm3{'  RETOURNEE' if vol < 0 else ''}")
        bm.free()
    vus, pile = {racine}, [racine]
    while pile:
        n = pile.pop()
        for k in set(arbres) - vus:
            if arbres[n].overlap(arbres[k]):
                vus.add(k)
                pile.append(k)
    print("FLOTTANTS", sorted(set(arbres) - vus) or "aucun")


def enregistre(chemin, cam):
    bpy.context.scene.camera = cam
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(chemin))
