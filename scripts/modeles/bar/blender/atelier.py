"""Atelier des objets du bar (24/12/2026) : tour à bois, planches, assemblage, éclairage, rendu.
Repère Blender : mètres, Z en haut, sol à 0, l'avant du meuble vers −Y (donc +Z dans le jeu).
Chaque pièce garde l'attribut « local » : sa position dans sa propre bille de bois (fil selon Z local). La matière lit cet
attribut, pas la position dans le meuble : le fil suit la pièce, penchée ou non, et le bois debout apparaît aux bouts.
« piece » : un numéro par pièce, pour qu'aucune ne ressemble à une autre.
"""
import math
import os

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

sc = None
_n = [0]
CADRE = [None]  # part de l'image à calculer (essais rapides)
LEGER = [False]  # version du jeu : moins de facettes, le relief fin reste dans les textures


def ouvrir():
    global sc
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    try:
        pr = bpy.context.preferences.addons["cycles"].preferences
        pr.compute_device_type = "METAL"
        pr.get_devices()
        for d in pr.devices:
            d.use = True
        sc.cycles.device = "GPU"
    except Exception as e:  # noqa: BLE001
        print("sans carte graphique", e)
    return sc


class Meuble:
    """Une liste de pièces, soudées à la fin en un seul maillage."""

    def __init__(self, nom):
        self.nom, self.pieces = nom, []

    def piece(self, bm, mat, place=None, lisse=True, sol=False):
        """bm : pièce dans son repère (fil selon Z) ; place : matrice ; sol : les pieds sont coupés à plat."""
        _n[0] += 1
        me = bpy.data.meshes.new(mat.name)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        bm.to_mesh(me)
        bm.free()
        a = me.attributes.new("local", "FLOAT_VECTOR", "POINT")
        a.data.foreach_set("vector", [c for v in me.vertices for c in v.co])
        p = me.attributes.new("piece", "FLOAT", "POINT")
        p.data.foreach_set("value", [float(_n[0])] * len(me.vertices))
        b = me.attributes.new("bout", "FLOAT", "FACE")  # 1 : bout de la planche, le fil arrive de face
        b.data.foreach_set("value", [abs(f.normal.z) for f in me.polygons])
        if place is not None:
            me.transform(place)
        if sol:
            for v in me.vertices:
                v.co.z = max(v.co.z, 0.0)
        me.materials.append(mat)
        for f in me.polygons:
            f.use_smooth = lisse
        o = bpy.data.objects.new(self.nom, me)
        sc.collection.objects.link(o)
        self.pieces.append(o)
        return o

    def fini(self, angle=42):
        bpy.ops.object.select_all(action="DESELECT")
        for o in self.pieces:
            o.select_set(True)
        bpy.context.view_layer.objects.active = self.pieces[0]
        if len(self.pieces) > 1:
            bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active
        o.name = self.nom
        bpy.ops.object.shade_auto_smooth(angle=math.radians(angle))
        for m in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=m.name)
        d = o.dimensions
        print("OBJET", self.nom, sum(len(f.vertices) - 2 for f in o.data.polygons), "triangles", [round(x, 3) for x in d])
        return o


def tour(profil, n=16, ovale=0.0):
    """Pièce tournée autour de Z ; profil [(rayon, z)] du bas vers le haut ; rayon nul : bout fermé en pointe."""
    if LEGER[0]:
        n = max(6, round(n * 0.7))
    bm = bmesh.new()
    L = []
    for r, z in profil:
        if r < 1e-6:
            L.append([bm.verts.new((0, 0, z))])
        else:
            L.append([bm.verts.new((r * (1 + ovale) * math.cos(k / n * math.tau), r * math.sin(k / n * math.tau), z)) for k in range(n)])
    for p, q in zip(L, L[1:]):
        for k in range(n):
            j = (k + 1) % n
            f = list(dict.fromkeys([p[k % len(p)], p[j % len(p)], q[j % len(q)], q[k % len(q)]]))
            if len(f) > 2:
                bm.faces.new(f)
    for b in (L[0], L[-1]):
        if len(b) > 1:
            bm.faces.new(b)
    return bm


def adoucir(profil, pas=0.006):
    """Profil au trait (points clés) -> courbe douce : Catmull-Rom, sauf aux arêtes vives (3e valeur vraie)."""
    if LEGER[0]:
        pas *= 1.9
    P = [(p[0], p[1], len(p) > 2 and p[2]) for p in profil]
    out = []
    for i in range(len(P) - 1):
        a, b = P[i], P[i + 1]
        z0 = P[i - 1] if i and not a[2] else a
        z1 = P[i + 2] if i + 2 < len(P) and not b[2] else b
        n = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) / pas))
        for k in range(n):
            t = k / n
            q = [0.5 * (2 * a[j] + (b[j] - z0[j]) * t + (2 * z0[j] - 5 * a[j] + 4 * b[j] - z1[j]) * t * t + (3 * a[j] - z0[j] - 3 * b[j] + z1[j]) * t ** 3) for j in (0, 1)]
            out.append((max(q[0], 0.0), q[1]))
    out.append(P[-1][:2])
    return out


def contour(points, epaisseur, chanfrein=0.004, seg=2):
    """Planche découpée : points [(x, z)] du contour, épaisseur selon Y, arêtes rabattues."""
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new((x, -epaisseur / 2, z)) for x, z in points])
    e = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, verts=[v for v in e["geom"] if isinstance(v, bmesh.types.BMVert)], vec=(0, epaisseur, 0))
    ar = [e for e in bm.edges if abs(e.verts[0].co.y - e.verts[1].co.y) < 1e-6]
    if chanfrein:
        bmesh.ops.bevel(bm, geom=ar, offset=chanfrein, segments=1 if LEGER[0] else seg, profile=0.5, affect="EDGES", clamp_overlap=True)
    return bm


def bloc(x, y, z, chanfrein=0.004, seg=2, coupes=0):
    """Pièce sciée x × y, longue de z (fil), centrée ; coupes : divisions dans la longueur (pour la courber)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, verts=bm.verts[:], vec=(x, y, z))
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=chanfrein, segments=1 if LEGER[0] else seg, profile=0.5, affect="EDGES", clamp_overlap=True)
    for k in range(coupes):
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, -z / 2 + z * (k + 1) / (coupes + 1)), plane_no=(0, 0, 1))
    return bm


def deformer(bm, f):
    for v in bm.verts:
        v.co = Vector(f(*v.co))
    return bm


def entre(a, b):
    """Matrice : l'axe Z de la pièce (longueur 1 unité = 1 m, origine en a) va de a vers b."""
    a, b = Vector(a), Vector(b)
    return Matrix.Translation(a) @ (b - a).to_track_quat("Z", "Y").to_matrix().to_4x4()


def pose(x=0, y=0, z=0, rx=0, ry=0, rz=0):
    return Matrix.Translation((x, y, z)) @ Euler((math.radians(rx), math.radians(ry), math.radians(rz))).to_matrix().to_4x4()


def lampe(p, vers, taille, force, c, vue=False):
    l = bpy.data.lights.new("lampe", "AREA")
    l.size, l.energy, l.color = taille, force, c
    o = bpy.data.objects.new("lampe", l)
    o.location = p
    o.rotation_euler = (Vector(vers) - Vector(p)).to_track_quat("-Z", "Y").to_euler()
    o.visible_camera = vue
    sc.collection.objects.link(o)
    return o


def studio(k=1.0, sol=True, fond="8f8a84"):
    """Studio neutre : une grande fenêtre de côté, un rappel froid, un contre-jour. k : taille du sujet (m)."""
    from noeuds import lineaire
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    b = w.node_tree.nodes["Background"]
    b.inputs[0].default_value, b.inputs[1].default_value = (0.55, 0.60, 0.68, 1), 0.35
    c = (0, 0, 0.45 * k)
    lampe((-1.7 * k, -1.5 * k, 2.0 * k), c, 0.9 * k, 70 * k * k, (1.0, 0.93, 0.84))
    lampe((2.2 * k, -1.2 * k, 0.9 * k), c, 1.6 * k, 16 * k * k, (0.78, 0.87, 1.0))
    lampe((0.9 * k, 2.0 * k, 1.8 * k), c, 0.8 * k, 45 * k * k, (1.0, 0.95, 0.88))
    if sol:
        me = bpy.data.meshes.new("fond")
        n, P = 24, []
        for i in range(n + 1):  # sol qui remonte en arrière, sans coin
            a = min(1.0, max(0.0, (i - 8) / 10)) * math.pi / 2
            y, z = (-6 + i, 0) if i <= 8 else (2 + 3 * math.sin(a), 3 - 3 * math.cos(a)) if i <= 18 else (5, 3 + (i - 18))
            P += [(-9 * k, y * k, z * k), (9 * k, y * k, z * k)]
        me.from_pydata(P, [], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)])
        m = bpy.data.materials.new("fond")
        m.use_nodes = True
        p = m.node_tree.nodes["Principled BSDF"]
        p.inputs["Base Color"].default_value = (*lineaire(fond), 1)
        p.inputs["Roughness"].default_value = 0.9
        me.materials.append(m)
        for f in me.polygons:
            f.use_smooth = True
        o = bpy.data.objects.new("fond", me)
        o["studio"] = True
        sc.collection.objects.link(o)


def rendu(fichier, p, vers, focale, ech=48, l=900, h=900, net=0.0):
    c = bpy.data.cameras.new("c")
    c.lens, c.clip_start = focale, 0.01
    if net:
        c.dof.use_dof, c.dof.aperture_fstop = True, net
        c.dof.focus_distance = (Vector(vers) - Vector(p)).length
    o = bpy.data.objects.new("c", c)
    o.location = p
    o.rotation_euler = (Vector(vers) - Vector(p)).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(o)
    sc.camera = o
    sc.render.resolution_x, sc.render.resolution_y = l, h
    sc.cycles.samples, sc.cycles.use_denoising = ech, True
    sc.cycles.max_bounces = 12
    sc.cycles.sample_clamp_indirect = 0  # sinon les fenêtres pâlissent dans le verre
    sc.cycles.blur_glossy = 0
    if CADRE[0]:
        sc.render.use_border = sc.render.use_crop_to_border = True
        sc.render.border_min_x, sc.render.border_max_x, sc.render.border_min_y, sc.render.border_max_y = CADRE[0]
    sc.render.filepath = fichier
    bpy.ops.render.render(write_still=True)
    print("RENDU", os.path.basename(fichier))
