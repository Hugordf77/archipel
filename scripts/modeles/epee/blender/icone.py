# Rend l'épée du jeu (public/modeles/epee.glb) détourée, en diagonale, pour la roulette d'armes (18/12/2026).
# Usage : Blender --background --factory-startup --python icone.py -- <arme .glb> <sortie .png> <taille> [tete] [expo=-3]
# puis réduire à 256 px dans public/textures/interface/arme-epee.png (ui/rouletteArmes.js).
import bpy, sys, math
from mathutils import Vector, Matrix
args = sys.argv[sys.argv.index("--") + 1:]
glb, sortie, taille = args[:3]
# 4e argument « tete » : le bout le plus large en haut (hache), sinon le plus fin (pointe de l'épée)
tete = "tete" in args[3:]
# « expo=-3 » : exposition (diaphragmes) ; les matières unies d'une arme sans textures brûlent sous les lampes de l'épée
expo = next((float(a[5:]) for a in args[3:] if a.startswith("expo=")), 0.0)
taille = int(taille)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=glb)
objs = [o for o in sc.objects if o.type == "MESH"]
pts = [o.matrix_world @ v.co for o in objs for v in o.data.vertices]
mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
print("BORNES", mn, mx)
ext = mx - mn
axe = max(range(3), key=lambda i: ext[i])
centre = (mn + mx) / 2
piv = bpy.data.objects.new("pivot", None)
sc.collection.objects.link(piv)
piv.location = centre
for o in objs:
    if o.parent is None:
        o.parent = piv
        o.matrix_parent_inverse = piv.matrix_world.inverted()
# longueur selon Z du monde, lame vers le haut (pointe : bout le plus fin, réglé par argument plus bas)
rot = {0: Matrix.Rotation(math.radians(90), 4, 'Y'), 1: Matrix.Rotation(math.radians(-90), 4, 'X'), 2: Matrix.Identity(4)}[axe]
piv.matrix_world = Matrix.Translation(centre) @ rot @ Matrix.Translation(-centre) @ Matrix.Translation(centre)
piv.location = (0, 0, 0)
bpy.context.view_layer.update()
pts = [o.matrix_world @ v.co for o in objs for v in o.data.vertices]
zs = [p.z for p in pts]; z0, z1 = min(zs), max(zs)
# la pointe est le bout le moins large
def largeur(zc):
    xs = [abs(p.x) + abs(p.y) for p in pts if abs(p.z - zc) < (z1 - z0) * 0.06]
    return max(xs) if xs else 0
if (largeur(z0 + (z1 - z0) * 0.04) < largeur(z1 - (z1 - z0) * 0.04)) != tete:
    piv.rotation_euler.rotate(Matrix.Rotation(math.pi, 3, 'Y'))
bpy.context.view_layer.update()
# face la plus large vers la caméra (axe -Y) : tourner autour de Z
best, ba = -1, 0
for a in range(0, 180, 5):
    R = Matrix.Rotation(math.radians(a), 4, 'Z')
    xs = [(R @ (o.matrix_world @ v.co)).x for o in objs for v in list(o.data.vertices)[::7]]
    w = max(xs) - min(xs)
    if w > best: best, ba = w, a
piv.rotation_euler.rotate(Matrix.Rotation(math.radians(ba), 3, 'Z'))
# diagonale : pointe en haut à droite
piv.rotation_euler.rotate(Matrix.Rotation(math.radians(-45), 3, 'Y'))
bpy.context.view_layer.update()
pts = [o.matrix_world @ v.co for o in objs for v in o.data.vertices]
mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
c = (mn + mx) / 2
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'
cam.data.ortho_scale = max(mx.x - mn.x, mx.z - mn.z) * 1.08
cam.location = (c.x, mn.y - 3, c.z)
cam.rotation_euler = (math.radians(90), 0, 0)
def lampe(nom, e, rot, taille_l=2.0, coul=(1, 1, 1)):
    l = bpy.data.objects.new(nom, bpy.data.lights.new(nom, 'AREA'))
    l.data.energy = e; l.data.size = taille_l; l.data.color = coul
    l.rotation_euler = [math.radians(a) for a in rot]
    d = l.rotation_euler.to_matrix() @ Vector((0, 0, 1))
    l.location = c + d * 4
    sc.collection.objects.link(l)
lampe("cle", 900, (65, 0, -35), 3, (1, 0.96, 0.9))
lampe("douce", 350, (80, 0, 40), 4, (0.85, 0.92, 1))
lampe("contre", 700, (-60, 0, 180), 2, (1, 0.95, 0.85))
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.55, 0.6, 1)
w.node_tree.nodes["Background"].inputs[1].default_value = 0.6
sc.render.engine = 'CYCLES'
sc.cycles.samples = 96
sc.cycles.device = 'CPU'
sc.render.film_transparent = True
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'
sc.render.resolution_x = sc.render.resolution_y = taille
sc.view_settings.view_transform = 'Standard'
sc.view_settings.exposure = expo
sc.render.filepath = sortie
bpy.ops.render.render(write_still=True)
print("ECRIT", sortie)
