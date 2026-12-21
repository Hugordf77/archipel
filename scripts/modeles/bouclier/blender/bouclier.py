"""Bouclier du joueur : disque de chêne à six planches, cerclé de fer, umbo au centre, clous. Fait vite le 18/12/2026 ;
refait le 21/12/2026 avec un vrai bois (bois.py, procédural), cuit ici dans des textures pour le jeu.

Repère du fichier exporté (glTF, Y en haut) : disque dans le plan XY, face bombée vers +Z, origine au centre, 0,56 m de
diamètre. Dans Blender : disque dans XZ, face vers −Y.
Usage : Blender --background --factory-startup --python bouclier.py -- <dossier de travail> [rendus] [jeu <sortie .glb>] [taille=2048]
  rendus : face.png, pres.png, dos.png avec la matière procédurale ; jeu : textures cuites et .glb
  bouclier.blend (matière éditable) est toujours écrit dans le dossier de travail.
"""
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import bois  # noqa: E402

ARG = sys.argv[sys.argv.index("--") + 1:]
TRAVAIL = os.path.abspath(ARG[0])
TAILLE = next((int(a.split("=")[1]) for a in ARG if a.startswith("taille=")), 2048)
COTE = 1100 if "fin" in ARG else 800
os.makedirs(TRAVAIL, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
R, N = 0.28, 6
LARG = 2 * R / N
CLOUS = [(math.cos(k / 12 * math.tau) * (R - 0.035), math.sin(k / 12 * math.tau) * (R - 0.035)) for k in range(12)]
# coups reçus : x, z, angle, longueur, demi-largeur
COUPS = [(-0.125, 0.085, 0.62, 0.115, 0.0021), (-0.105, 0.060, 0.75, 0.060, 0.0013), (0.155, -0.075, -0.95, 0.090, 0.0019),
         (0.060, 0.170, 2.70, 0.070, 0.0015), (-0.060, -0.165, 0.30, 0.082, 0.0017), (0.190, 0.060, 1.15, 0.050, 0.0012)]
NOEUDS = [(-0.145, -0.080, 0.0105), (0.052, -0.190, 0.0070), (0.128, 0.128, 0.0088), (-0.236, 0.030, 0.0050)]
bombe = lambda x, z: 0.035 * (1 - (x * x + z * z) / (R * R))
objets = []


def objet(nom, me, mat, planche=0.0, centre=0.0, travers=0.0):
    for k, v in (("planche", planche), ("centre", centre), ("travers", travers)):
        a = me.attributes.new(k, "FLOAT", "POINT")
        a.data.foreach_set("value", [v] * len(me.vertices))
    me.materials.append(mat)
    o = bpy.data.objects.new(nom, me)
    sc.collection.objects.link(o)
    objets.append(o)
    return o


def planche(k):
    """Planche à arêtes adoucies, un peu cintrée, jamais tout à fait au niveau de ses voisines."""
    al = random.Random(k + 5)
    x0, x1 = -R + k * LARG + 0.0011, -R + (k + 1) * LARG - 0.0011
    xs = [x0, x0 + 0.0022, x0 + LARG * 0.27, (x0 + x1) / 2, x1 - LARG * 0.27, x1 - 0.0022, x1]
    recul = [0.0026, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0026]
    niveau, penche = al.uniform(-0.0010, 0.0010), al.uniform(-0.012, 0.012)
    m = 14
    bm = bmesh.new()
    G = []
    for face in (0, 1):
        g = []
        for x, e in zip(xs, recul):
            if face == 1:  # languette : le dos touche ses voisines, aucun jour entre les planches
                x += {0: -0.0012, len(xs) - 1: 0.0012}.get(len(g), 0.0) * (0.0 if abs(x) > R - 0.004 else 1.0)
            H = math.sqrt(max(R * R - x * x, 0)) * 0.985
            col = []
            for j in range(m + 1):
                z = -H + 2 * H * j / m
                b = bombe(x, z)
                y = -0.012 - b + e + niveau + penche * (x - (x0 + x1) / 2) if face == 0 else 0.012 - b * 0.6
                col.append(bm.verts.new((x, y, z)))
            g.append(col)
        G.append(g)
    A, B = G
    n = len(xs)
    for i in range(n - 1):
        for j in range(m):
            bm.faces.new([A[i][j], A[i + 1][j], A[i + 1][j + 1], A[i][j + 1]])
            bm.faces.new([B[i][j], B[i][j + 1], B[i + 1][j + 1], B[i + 1][j]])
        for j in (0, m):
            f = [A[i][j], B[i][j], B[i + 1][j], A[i + 1][j]]
            bm.faces.new(f if j == 0 else f[::-1])
    for j in range(m):
        bm.faces.new([A[0][j], A[0][j + 1], B[0][j + 1], B[0][j]])
        bm.faces.new([A[-1][j], B[-1][j], B[-1][j + 1], A[-1][j + 1]])
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new("planche")
    bm.to_mesh(me)
    bm.free()
    return me, (x0 + x1) / 2


def tourne(profil, n, ferme=False):
    """Solide de révolution autour de Y ; profil : [(rayon, y)] ; un rayon nul fait un pôle."""
    bm = bmesh.new()
    L = [[bm.verts.new((0, y, 0))] if r < 1e-6 else [bm.verts.new((r * math.cos(a / n * math.tau), y, r * math.sin(a / n * math.tau))) for a in range(n)] for r, y in profil]
    for p, q in zip(L, L[1:] + L[:1] if ferme else L[1:]):
        for a in range(n):
            b = (a + 1) % n
            f = [p[a % len(p)], p[b % len(p)], q[b % len(q)], q[a % len(q)]]
            bm.faces.new(list(dict.fromkeys(f)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new("tourne")
    bm.to_mesh(me)
    bm.free()
    return me


CHENE = bois.chene(LARG, R, CLOUS, COUPS, NOEUDS)
FER, CLOU = bois.fer_forge(), bois.fer_forge("fer_clou", clair=True)
for k in range(N):
    me, c = planche(k)
    objet("planche", me, CHENE, k, c)
# cercle : bande de fer à cheval sur le bord ; bosse : plaque puis dôme
objet("cercle", tourne([(R + 0.0125, -0.015), (R + 0.0150, -0.004), (R + 0.0150, 0.010), (R + 0.0120, 0.0185), (R - 0.0120, 0.0190), (R - 0.0150, 0.0150), (R - 0.0150, -0.0140), (R - 0.0105, -0.0200), (R + 0.0060, -0.0200)], 48, True), FER)
objet("umbo", tourne([(0.0960, -0.0380), (0.0950, -0.0452), (0.0905, -0.0470), (0.0770, -0.0478), (0.0735, -0.0530), (0.0660, -0.0665), (0.0510, -0.0785), (0.0290, -0.0860), (0.0, -0.0885)], 32), FER)
for x, z in CLOUS:
    me = tourne([(0.0112, 0.004), (0.0110, 0.0), (0.0088, -0.0040), (0.0048, -0.0064), (0.0, -0.0072)], 10)
    me.transform(__import__("mathutils").Matrix.Translation((x, -0.012 - bombe(x, z), z)))
    objet("clou", me, CLOU)
for k in range(8):  # rivets de la plaque
    a = (k + 0.5) / 8 * math.tau
    me = tourne([(0.0052, 0.002), (0.0045, -0.0016), (0.0, -0.0032)], 7)
    me.transform(__import__("mathutils").Matrix.Translation((math.cos(a) * 0.0845, -0.0472, math.sin(a) * 0.0845)))
    objet("clou", me, CLOU)
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1)
bmesh.ops.scale(bm, verts=bm.verts[:], vec=(0.24, 0.026, 0.034))
bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.008, segments=2, profile=0.6, affect="EDGES")
bmesh.ops.translate(bm, verts=bm.verts[:], vec=(0, 0.026, 0))
me = bpy.data.meshes.new("poignee")
bm.to_mesh(me)
objet("poignee", me, CHENE, 6.0, 0.0, 1.0)

bpy.ops.object.select_all(action="DESELECT")
for o in objets:
    for p in o.data.polygons:
        p.use_smooth = True
    o.select_set(True)
bpy.context.view_layer.objects.active = objets[0]
bpy.ops.object.join()
B = bpy.context.view_layer.objects.active
B.name = "bouclier"
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.mesh.quads_convert_to_tris(quad_method="BEAUTY")
bpy.ops.object.mode_set(mode="OBJECT")
bpy.ops.object.shade_auto_smooth(angle=math.radians(50)) if hasattr(bpy.ops.object, "shade_auto_smooth") else None
print("BOUCLIER", len(B.data.polygons), "triangles", len(CHENE.node_tree.nodes), "noeuds")

# --- Cycles ---
sc.render.engine = "CYCLES"
pr = bpy.context.preferences.addons["cycles"].preferences
try:
    pr.compute_device_type = "METAL"
    pr.get_devices()
    for d in pr.devices:
        d.use = True
    sc.cycles.device = "GPU"
except Exception as e:
    print("sans carte graphique", e)
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"
w = bpy.data.worlds.new("w")
sc.world = w
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.42, 0.50, 0.62, 1)
w.node_tree.nodes["Background"].inputs[1].default_value = 0.35


def lampe(p, vers, taille, force, c):
    l = bpy.data.lights.new("l", "AREA")
    l.size, l.energy, l.color = taille, force, c
    o = bpy.data.objects.new("l", l)
    o.location = p
    o.rotation_euler = (Vector(vers) - Vector(p)).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(o)


lampe((-0.95, -0.55, 0.75), (0, 0, 0), 0.22, 26, (1.0, 0.90, 0.76))  # soleil rasant : le relief se lit
lampe((1.2, -1.1, 0.2), (0, 0, 0), 1.0, 7, (0.72, 0.82, 1.0))
lampe((0.7, 1.0, 0.9), (0, 0, 0), 0.5, 18, (1.0, 0.92, 0.82))


def rendu(nom, p, vers, focale, sam=0):
    sam = sam or (128 if COTE > 800 else 32)
    c = bpy.data.cameras.new("c")
    c.lens, c.clip_start = focale, 0.01
    o = bpy.data.objects.new("c", c)
    o.location = p
    o.rotation_euler = (Vector(vers) - Vector(p)).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(o)
    sc.camera = o
    sc.render.resolution_x = sc.render.resolution_y = COTE
    sc.cycles.samples, sc.cycles.use_denoising = sam, True
    sc.render.filepath = os.path.join(TRAVAIL, nom + ".png")
    bpy.ops.render.render(write_still=True)
    print("RENDU", nom)


def vues(suffixe=""):
    VUES = [a[4:] for a in ARG if a.startswith("vue=")] or ["face", "pres", "dos"]
    if "face" in VUES: rendu("face" + suffixe, (0.10, -1.25, 0.12), (0, 0, 0), 68)
    if "pres" in VUES: rendu("pres" + suffixe, (-0.20, -0.36, 0.05), (-0.115, -0.03, 0.005), 62)
    if "dos" in VUES: rendu("dos" + suffixe, (0.45, 1.10, 0.35), (0, 0, 0), 62)


bpy.ops.wm.save_as_mainfile(filepath=os.path.join(TRAVAIL, "bouclier.blend"))
if "rendus" in ARG:
    vues()

if "jeu" in ARG:
    sortie = os.path.abspath(ARG[ARG.index("jeu") + 1])
    for m in list(B.modifiers):  # l'adoucissement par angle devient des normales du maillage
        bpy.ops.object.modifier_apply(modifier=m.name)
    # dépliage : la face des planches prend l'essentiel de la texture, le dos et les chants peu
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(58), island_margin=0.002)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    me = B.data
    uv = me.uv_layers.active.data
    for p in me.polygons:
        est_bois = me.materials[p.material_index].name.startswith("chene")
        k = (1.0 if p.normal.y < -0.5 else 0.42) if est_bois else (0.62 if p.normal.y < 0.3 else 0.3)
        for l in p.loop_indices:
            uv[l].uv = uv[l].uv * k
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method="FRACTION", margin=0.0035)
    bpy.ops.object.mode_set(mode="OBJECT")

    def cuire(nom, genre, sam, brancher=None, couleur=False):
        im = bpy.data.images.new(nom, TAILLE, TAILLE, alpha=False, float_buffer=False)
        im.colorspace_settings.name = "sRGB" if couleur else "Non-Color"
        for m in me.materials:
            t = m.node_tree
            n = t.nodes.new("ShaderNodeTexImage")
            n.image = im
            t.nodes.active = n
            t.links.new(t.nodes[brancher or "surface"].outputs[0], t.nodes["sortie"].inputs["Surface"])
        sc.cycles.samples, sc.cycles.use_denoising = sam, False
        bpy.ops.object.bake(type=genre, margin=12, use_clear=True)
        print("CUIT", nom)
        return im

    bpy.ops.object.select_all(action="DESELECT")
    B.select_set(True)
    bpy.context.view_layer.objects.active = B
    couleur = cuire("couleur", "EMIT", 16, "cuire_couleur", True)
    masques = cuire("masques", "EMIT", 16, "cuire_masques")
    relief = cuire("relief", "NORMAL", 16)
    w.light_settings.distance = 0.05
    ombre = cuire("ombre", "AO", 96)
    px, ao = np.empty(TAILLE * TAILLE * 4, np.float32), np.empty(TAILLE * TAILLE * 4, np.float32)
    masques.pixels.foreach_get(px)
    ombre.pixels.foreach_get(ao)
    px[0::4] = ao[0::4]
    masques.pixels.foreach_set(px)
    for im in (couleur, masques, relief):
        im.filepath_raw, im.file_format = os.path.join(TRAVAIL, im.name + ".png"), "PNG"
        im.save()

    # une seule matière, à textures : occlusion (rouge), rugosité (vert), métal (bleu), comme l'épée
    M = bpy.data.materials.new("bouclier")
    M.use_nodes = True
    t = M.node_tree
    p = t.nodes["Principled BSDF"]

    def image(im):
        n = t.nodes.new("ShaderNodeTexImage")
        n.image = im
        return n.outputs[0]

    t.links.new(image(couleur), p.inputs["Base Color"])
    s = t.nodes.new("ShaderNodeSeparateColor")
    t.links.new(image(masques), s.inputs[0])
    t.links.new(s.outputs[1], p.inputs["Roughness"])
    t.links.new(s.outputs[2], p.inputs["Metallic"])
    nm = t.nodes.new("ShaderNodeNormalMap")
    t.links.new(image(relief), nm.inputs["Color"])
    t.links.new(nm.outputs[0], p.inputs["Normal"])
    me.materials.clear()
    me.materials.append(M)
    for q in me.polygons:
        q.material_index = 0
    for a in ("planche", "centre", "travers"):
        me.attributes.remove(me.attributes[a])
    if "rendus" in ARG:
        rendu("face_jeu", (0.10, -1.25, 0.12), (0, 0, 0), 68, 64)
    bpy.ops.object.select_all(action="DESELECT")
    B.select_set(True)
    bpy.ops.export_scene.gltf(filepath=sortie, export_format="GLB", use_selection=True, export_apply=True, export_image_format="WEBP", export_image_quality=88)
    print("ECRIT", sortie, os.path.getsize(sortie))
