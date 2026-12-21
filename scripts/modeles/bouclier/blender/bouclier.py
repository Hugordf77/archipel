"""Bouclier du joueur : cinq rondins de chêne fendus, écorce crevassée devant, bois fendu au dos ; cercle, umbo et clous de
fer. Fait vite le 18/12/2026 ; refait le 21/12/2026 en vrai bois (bois.py, procédural), puis en tronc : le grand relief de
l'écorce est cuit sur une grille fine et sculpté dans le maillage ; la version jeu en garde les bosses et les textures le reste.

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
R, N = 0.28, 5
LARG = 2 * R / N
CLOUS = [(math.cos(k / 12 * math.tau) * (R - 0.035), math.sin(k / 12 * math.tau) * (R - 0.035)) for k in range(12)]
# coups reçus : x, z, angle, longueur, demi-largeur
COUPS = [(-0.125, 0.085, 0.62, 0.115, 0.0021), (-0.105, 0.060, 0.75, 0.060, 0.0013), (0.155, -0.075, -0.95, 0.090, 0.0019),
         (0.060, 0.170, 2.70, 0.070, 0.0015), (-0.060, -0.165, 0.30, 0.082, 0.0017), (0.190, 0.060, 1.15, 0.050, 0.0012)]
NOEUDS = [(-0.145, -0.080, 0.0105), (0.052, -0.190, 0.0070), (0.128, 0.128, 0.0088), (-0.236, 0.030, 0.0050)]
bombe = lambda x, z: 0.035 * (1 - (x * x + z * z) / (R * R))
arrondi = lambda x: 0.0135 * (1 - math.sqrt(max(1 - 0.985 * (((x + R) / LARG % 1) * 2 - 1) ** 2, 0)))  # d'un rondin, en travers
objets = []
COLS, RANGS, PAR_COL, PAR_RANG = 18, 40, 12, 16  # par rondin : grille du jeu, et sa division pour la version sculptée


def objet(nom, me, mat, planche=0.0, centre=0.0, travers=0.0):
    for k, v in (("planche", planche), ("centre", centre), ("travers", travers)):
        a = me.attributes.new(k, "FLOAT", "POINT")
        a.data.foreach_set("value", [v] * len(me.vertices))
    me.materials.append(mat)
    o = bpy.data.objects.new(nom, me)
    sc.collection.objects.link(o)
    objets.append(o)
    return o


def rondin(k, face, fin):
    """Demi-rondin k en grille (u en travers, j le long) ; face 0 : devant, arrondi ; 1 : dos, presque plat."""
    x0 = -R + k * LARG
    nu, m = (3, 8) if face else (COLS * PAR_COL, RANGS * PAR_RANG) if fin else (COLS, RANGS)
    u = np.linspace(-1, 1, nu + 1)
    x = np.clip(x0 + (u + 1) / 2 * LARG, -R * 0.984, R * 0.984)
    H = np.sqrt(np.maximum((R * 0.985) ** 2 - x * x, 0))
    t = np.linspace(-1, 1, m + 1)
    X, Z = np.repeat(x[:, None], m + 1, 1), H[:, None] * t[None, :]
    b = 0.035 * (1 - (X * X + Z * Z) / (R * R))
    rond = 0.0135 * (1 - np.sqrt(np.maximum(1 - 0.985 * u * u, 0)))[:, None]
    Y = -0.012 - b + rond if face == 0 else 0.012 - b * 0.6
    P = np.stack([X, Y, Z], -1).reshape(-1, 3)
    I = np.arange((nu + 1) * (m + 1)).reshape(nu + 1, m + 1)
    q = [I[:-1, :-1], I[1:, :-1], I[1:, 1:], I[:-1, 1:]]
    F = np.stack(q if face == 0 else q[::-1], -1).reshape(-1, 4)
    return P, F, (nu + 1, m + 1), x0 + LARG / 2


def maille(nom, P, F):
    me = bpy.data.meshes.new(nom)
    me.vertices.add(len(P))
    me.vertices.foreach_set("co", P.astype(np.float32).ravel())
    me.loops.add(F.size)
    me.loops.foreach_set("vertex_index", F.astype(np.int32).ravel())
    me.polygons.add(len(F))
    me.polygons.foreach_set("loop_start", np.arange(0, F.size, 4, dtype=np.int32))
    me.update(calc_edges=True)
    me.validate()
    return me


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


CHENE = bois.chene(LARG, R, (), (), NOEUDS)
FER, CLOU = bois.fer_forge(), bois.fer_forge("fer_clou", clair=True)
ECORCE = bois.ecorce(LARG, R, CLOUS, COUPS)
grilles = []
for k in range(N):
    P, F, forme, c = rondin(k, 0, True)
    o = objet("tronc", maille("tronc", P, F), ECORCE, k, c)
    grilles.append((o, P, forme, k, c))
TRONCS = objets[:]
objets.clear()
for k in range(N):
    P, F, forme, c = rondin(k, 1, False)
    objet("dos", maille("dos", P, F), CHENE, k, c)
# cercle : bande de fer à cheval sur le bord ; bosse : plaque puis dôme
objet("cercle", tourne([(R + 0.0125, -0.015), (R + 0.0150, -0.004), (R + 0.0150, 0.010), (R + 0.0120, 0.0185), (R - 0.0120, 0.0190), (R - 0.0150, 0.0150), (R - 0.0150, -0.0140), (R - 0.0105, -0.0200), (R + 0.0060, -0.0200)], 48, True), FER)
objet("umbo", tourne([(0.0960, -0.0360), (0.0955, -0.0478), (0.0905, -0.0500), (0.0770, -0.0508), (0.0735, -0.0560), (0.0660, -0.0695), (0.0510, -0.0815), (0.0290, -0.0890), (0.0, -0.0915)], 32), FER)
for x, z in CLOUS:
    me = tourne([(0.0112, 0.004), (0.0110, 0.0), (0.0088, -0.0040), (0.0048, -0.0064), (0.0, -0.0072)], 10)
    me.transform(__import__("mathutils").Matrix.Translation((x, -0.012 - bombe(x, z) + arrondi(x), z)))
    objet("clou", me, CLOU)
for k in range(8):  # rivets de la plaque
    a = (k + 0.5) / 8 * math.tau
    me = tourne([(0.0052, 0.002), (0.0045, -0.0016), (0.0, -0.0032)], 7)
    me.transform(__import__("mathutils").Matrix.Translation((math.cos(a) * 0.0845, -0.0502, math.sin(a) * 0.0845)))
    objet("clou", me, CLOU)
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1)
bmesh.ops.scale(bm, verts=bm.verts[:], vec=(0.24, 0.026, 0.034))
bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.008, segments=2, profile=0.6, affect="EDGES")
bmesh.ops.translate(bm, verts=bm.verts[:], vec=(0, 0.026, 0))
me = bpy.data.meshes.new("poignee")
bm.to_mesh(me)
objet("poignee", me, CHENE, 6.0, 0.0, 1.0)
for x in (-0.098, 0.098):  # deux tasseaux portent la poignée
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, verts=bm.verts[:], vec=(0.030, 0.034, 0.044))
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.004, segments=1, affect="EDGES")
    bmesh.ops.translate(bm, verts=bm.verts[:], vec=(x, 0.006, 0))
    me = bpy.data.meshes.new("tasseau")
    bm.to_mesh(me)
    objet("tasseau", me, CHENE, 7.0 + x, 0.0, 1.0)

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


def brancher(mat, sortie):
    t = mat.node_tree
    t.links.new(t.nodes[sortie].outputs[0], t.nodes["sortie"].inputs["Surface"])


def flou(h, a, b):
    """Moyenne glissante sur a x b cases, bords répétés."""
    for axe, n in ((0, a), (1, b)):
        p = np.concatenate([np.repeat(np.take(h, [0], axe), n // 2, axe), h, np.repeat(np.take(h, [-1], axe), n - 1 - n // 2, axe)], axe)
        c = np.cumsum(p, axe, dtype=np.float64)
        c = np.concatenate([np.zeros_like(np.take(c, [0], axe)), c], axe)
        h = (np.take(c, range(n, c.shape[axe]), axe) - np.take(c, range(0, c.shape[axe] - n), axe)) / n
    return h


# le grand relief : cuit par la matière sur les sommets de la grille fine, puis sculpté ; le jeu en garde une grille large
brancher(ECORCE, "cuire_profondeur")
sc.cycles.samples = 1
bas = []
for o, P, forme, k, c in grilles:
    a = o.data.color_attributes.new("hauteur", "FLOAT_COLOR", "POINT")
    o.data.color_attributes.active_color = a
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type="EMIT", target="VERTEX_COLORS")
    v = np.empty(len(P) * 4, np.float32)
    a.data.foreach_get("color", v)
    h = ((v[0::4] - 0.5) / 40.0).reshape(forme)
    o.data.color_attributes.remove(a)
    # vers l'extérieur du rondin : normale de la grille lisse, pour que les flancs s'ouvrent comme autour d'un tronc
    G = P.reshape(*forme, 3)
    n = np.cross(np.gradient(G, axis=0), np.gradient(G, axis=1))
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
    n *= np.where(n[..., 1:2] > 0, -1, 1)
    n[..., 0] *= 0.45
    haut = G + n * h[..., None]
    large = (G + n * flou(h, 7, 9)[..., None])[::PAR_COL, ::PAR_RANG]
    o.data.vertices.foreach_set("co", haut.astype(np.float32).ravel())
    o.data.polygons.foreach_set("use_smooth", [True] * len(o.data.polygons))
    o.data.update()
    print("PROFONDEUR rondin", k, "de %.1f à %.1f mm" % (h.min() * 1000, h.max() * 1000))
    I = np.arange((COLS + 1) * (RANGS + 1)).reshape(COLS + 1, RANGS + 1)
    bas.append((large.reshape(-1, 3), np.stack([I[:-1, :-1], I[1:, :-1], I[1:, 1:], I[:-1, 1:]], -1).reshape(-1, 4), k, c))
brancher(ECORCE, "surface")
print("BOUCLIER", len(B.data.polygons), "triangles hors écorce,", N * COLS * RANGS * 2, "d'écorce,", len(ECORCE.node_tree.nodes), "noeuds")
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
    if "pres" in VUES: rendu("pres" + suffixe, (-0.24, -0.34, 0.07), (-0.125, -0.03, 0.010), 62)
    if "dos" in VUES: rendu("dos" + suffixe, (0.45, 1.10, 0.35), (0, 0, 0), 62)
    if "biais" in VUES: rendu("biais" + suffixe, (-0.62, -0.50, 0.22), (-0.02, -0.02, 0), 75)


bpy.ops.wm.save_as_mainfile(filepath=os.path.join(TRAVAIL, "bouclier.blend"))
if "rendus" in ARG:
    vues()

if "jeu" in ARG:
    sortie = os.path.abspath(ARG[ARG.index("jeu") + 1])
    bpy.ops.object.select_all(action="DESELECT")
    B.select_set(True)
    bpy.context.view_layer.objects.active = B
    for m in list(B.modifiers):  # l'adoucissement par angle devient des normales du maillage
        bpy.ops.object.modifier_apply(modifier=m.name)
    # l'écorce du jeu : dépliée à plat, de face (un relief par-dessus un plan n'a pas de repli)
    objets.clear()
    for P, F, k, c in bas:
        o = objet("ecorce", maille("ecorce", P, F), ECORCE, k, c)
        o.data.polygons.foreach_set("use_smooth", [True] * len(F))
        d = o.data.uv_layers.new(name="UVMap").data
        d.foreach_set("uv", np.stack([P[F.ravel(), 0] + 0.5 + k * 0.01, P[F.ravel(), 2] + 0.5], -1).astype(np.float32).ravel())
    # dépliage : la face des planches prend l'essentiel de la texture, le dos et les chants peu
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(58), island_margin=0.002)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    B.data.uv_layers.active.name = "UVMap"
    for o in objets:
        o.select_set(True)
    bpy.ops.object.join()
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    me = B.data
    uv = me.uv_layers.active.data
    for p in me.polygons:
        genre = me.materials[p.material_index].name
        k = 1.0 if genre == "ecorce" else 0.34 if genre.startswith("chene") else 0.50 if p.normal.y < 0.3 else 0.26
        for l in p.loop_indices:
            uv[l].uv = uv[l].uv * k
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method="FRACTION", margin=0.0035)
    bpy.ops.object.mode_set(mode="OBJECT")

    def cuire(nom, genre, sam, sortie="surface", couleur=False):
        """Deux passes dans la même image : les pièces sur elles-mêmes, puis l'écorce sculptée sur celle du jeu."""
        im = bpy.data.images.new(nom, TAILLE, TAILLE, alpha=False, float_buffer=False)
        im.colorspace_settings.name = "sRGB" if couleur else "Non-Color"
        for m in {*B.data.materials, *PEAU.data.materials}:
            n = m.node_tree.nodes.new("ShaderNodeTexImage")
            n.image = im
            m.node_tree.nodes.active = n
            brancher(m, sortie)
        sc.cycles.samples, sc.cycles.use_denoising = sam, False
        for o in TRONCS + [B, PEAU]:
            o.select_set(False)
            o.hide_render = False
        PEAU.hide_render = True  # la sculpture tient sa place dans l'ombre des autres pièces
        B.select_set(True)
        bpy.context.view_layer.objects.active = B
        bpy.ops.object.bake(type=genre, margin=10, use_clear=True)
        B.select_set(False)
        PEAU.hide_render = False
        PEAU.select_set(True)
        for o in TRONCS:
            o.select_set(True)
        bpy.context.view_layer.objects.active = PEAU
        bpy.ops.object.bake(type=genre, margin=10, use_clear=False, use_selected_to_active=True, cage_extrusion=0.006, max_ray_distance=0.016)
        print("CUIT", nom)
        return im

    # l'écorce du jeu, mise à part le temps de la cuisson
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="DESELECT")
    B.active_material_index = [m.name for m in me.materials].index("ecorce")
    bpy.ops.object.material_slot_select()
    bpy.ops.mesh.separate(type="SELECTED")
    bpy.ops.object.mode_set(mode="OBJECT")
    PEAU = next(o for o in bpy.context.selected_objects if o is not B)
    couleur = cuire("couleur", "EMIT", 8, "cuire_couleur", True)
    masques = cuire("masques", "EMIT", 8, "cuire_masques")
    relief = cuire("relief", "NORMAL", 8)
    w.light_settings.distance = 0.03
    ombre = cuire("ombre", "AO", 48)
    for o in TRONCS:
        o.hide_render = True
        o.select_set(False)
    PEAU.select_set(True)
    B.select_set(True)
    bpy.context.view_layer.objects.active = B
    bpy.ops.object.join()
    me = B.data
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
    vues("_jeu")
    print("JEU", sum(len(q.vertices) - 2 for q in me.polygons), "triangles")
    bpy.ops.object.select_all(action="DESELECT")
    B.select_set(True)
    bpy.ops.export_scene.gltf(filepath=sortie, export_format="GLB", use_selection=True, export_apply=True, export_image_format="WEBP", export_image_quality=86)
    print("ECRIT", sortie, os.path.getsize(sortie))
