"""Hache du joueur, faite vite (18/12/2026, demande : « créer une hache vite fait pour pouvoir créer le switch d'arme »).
Hache à double tranchant : manche de frêne, poignée de cuir, pommeau et tête d'acier. Provisoire, sans textures :
une matière par partie, lue par src/entities/character/hacheModele.js.

Repère du fichier exporté (glTF, Y en haut) : tête vers +Y, tranchants selon ±X, origine au milieu de la poignée,
1 m de long.
Usage : Blender --background --factory-startup --python hache.py -- <sortie .glb>
"""
import sys
import math
import bpy
import bmesh

sortie = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene


def matiere(nom, couleur, metal=0.0, rugo=0.7):
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*couleur, 1)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rugo
    return m


def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


BOIS = matiere("bois", srgb("6e4428"), rugo=0.8)
CUIR = matiere("cuir", srgb("5a3424"), rugo=0.85)
ACIER = matiere("acier", srgb("8d949e"), metal=0.6, rugo=0.55)
FER = matiere("fer", srgb("6c6f78"), metal=0.8, rugo=0.45)
objets = []


def cylindre(nom, r0, r1, z0, z1, mat, n=16):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r0, radius2=r1, depth=z1 - z0)
    me = bpy.data.meshes.new(nom)
    bm.to_mesh(me)
    o = bpy.data.objects.new(nom, me)
    o.location.z = (z0 + z1) / 2
    o.data.materials.append(mat)
    sc.collection.objects.link(o)
    objets.append(o)
    return o


cylindre("manche", 0.021, 0.018, -0.1, 0.86, BOIS)
cylindre("poignee", 0.026, 0.025, -0.08, 0.17, CUIR)
for z in (-0.08, 0.17):
    cylindre("bague", 0.029, 0.029, z - 0.008, z + 0.008, FER)
pom = bpy.data.objects.new("pommeau", bpy.data.meshes.new("pommeau"))
bm = bmesh.new()
bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=0.034)
bm.to_mesh(pom.data)
pom.location.z = -0.115
pom.scale.z = 0.8
pom.data.materials.append(FER)
sc.collection.objects.link(pom)
objets.append(pom)
# douille de la tête
dou = bpy.data.objects.new("douille", bpy.data.meshes.new("douille"))
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1)
bm.to_mesh(dou.data)
dou.location.z = 0.75
dou.scale = (0.075, 0.056, 0.15)
dou.data.materials.append(FER)
sc.collection.objects.link(dou)
objets.append(dou)


def lame(signe):
    """Un fer en croissant : profil dans le plan XZ, épais à la douille, fin au tranchant."""
    bm = bmesh.new()
    n = 14
    pts = []
    # bord intérieur, contre la douille
    pts.append((0.03, 0.69))
    # courbe du dessous jusqu'à la pointe basse du tranchant
    for i in range(1, 5):
        t = i / 4
        pts.append((0.03 + 0.16 * t, 0.69 - 0.13 * t ** 1.6))
    # tranchant en arc
    zc, r = 0.75, 0.21
    a0, a1 = math.asin((0.56 - zc) / r), math.asin((0.94 - zc) / r)
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n
        pts.append((0.19 - r + r * math.cos(a) + 0.02, zc + r * math.sin(a)))
    # courbe du dessus, retour à la douille
    for i in range(3, 0, -1):
        t = i / 4
        pts.append((0.03 + 0.16 * t, 0.81 + 0.13 * t ** 1.6))
    pts.append((0.03, 0.81))
    ep = 0.02
    haut, bas = [], []
    for x, z in pts:
        e = ep * max(0.12, 1 - (x - 0.03) / 0.19) ** 0.8
        haut.append(bm.verts.new((signe * x, e / 2, z)))
        bas.append(bm.verts.new((signe * x, -e / 2, z)))
    k = len(pts)
    f1 = bm.faces.new(haut if signe > 0 else haut[::-1])
    f2 = bm.faces.new(bas[::-1] if signe > 0 else bas)
    for i in range(k):
        j = (i + 1) % k
        q = [haut[i], bas[i], bas[j], haut[j]]
        bm.faces.new(q if signe > 0 else q[::-1])
    bmesh.ops.triangulate(bm, faces=[f1, f2])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("fer")
    bm.to_mesh(me)
    o = bpy.data.objects.new("fer", me)
    o.data.materials.append(ACIER)
    sc.collection.objects.link(o)
    objets.append(o)


lame(1)
lame(-1)
# un seul objet, une primitive par matière
bpy.ops.object.select_all(action="DESELECT")
for o in objets:
    o.select_set(True)
bpy.context.view_layer.objects.active = objets[0]
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.join()
h = bpy.context.view_layer.objects.active
h.name = "hache"
for p in h.data.polygons:
    p.use_smooth = h.data.materials[p.material_index].name != "acier"
bpy.ops.object.shade_auto_smooth() if hasattr(bpy.ops.object, "shade_auto_smooth") else None
tri = sum(len(p.vertices) - 2 for p in h.data.polygons)
print("HACHE", tri, "triangles")
bpy.ops.export_scene.gltf(filepath=sortie, export_format="GLB", use_selection=True, export_apply=True)
print("ECRIT", sortie)
