"""Rochers sculptés (21/12/2026, audit du réalisme : « le rocher du premier plan est une bulle lisse »). Deux blocs de granit
des prés du Nord, construits par le calcul, sans sculpture à la main :
  - rocher (ROC-001) : bloc éclaté par le gel, bas et large (références : plaine du remake d'Ocarina of Time, blocs
    couchés dans l'herbe), plans de fracture nets, une fissure qui le traverse, un éclat tombé à son pied, des cailloux ;
  - rocher_mousse (ROC-002) : vieux bloc arrondi, à moitié enterré, dessus plus plat où la mousse prend.

Sculpture (bloc) : une sphère fine étirée, gauchie par un bruit ; des plans de fracture coupent la matière (les sommets
au-delà d'un plan y sont ramenés : faces planes, arêtes vives) ; des fissures creusent un sillon en V ; des strates
rayent la pierre ; un lissage léger use les arêtes ; le pied est aplati et enfoncé dans le sol.

Deux versions du même bloc :
  - fine (rendus Cycles) : environ 80 000 faces, grain de la pierre en relief ;
  - jeu : la version fine réduite (Decimate) sous 800 triangles en tout, arêtes franches gardées par des normales coupées
    à 38°, occlusion ambiante calculée par rayons (sol compris) et posée en gris dans la couleur des sommets. La matière
    (teinte du biome, grain, lichen, mousse) reste peinte par le shader ROCHE du jeu (shaders/materials.js).
    Écrit src/models/rochers/blocs/sculptes.js (triangles à plat, Y en haut, millimètres).

Usage (voir rochers.sh) : Blender --background --factory-startup --python rochers.py -- <dossier> [rendus] [vue=pre|gros|jeu]
                          [jeu <sortie .json>]
"""
import json
import math
import os
import random
import sys

import bpy
import bmesh
import numpy as np
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

ARG = sys.argv[sys.argv.index("--") + 1:]
TRAVAIL = os.path.abspath(ARG[0])
os.makedirs(TRAVAIL, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene


# --------------------------------------------------------------------------- sculpture
def lisse(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def bruit(P, echelle, graine):
    o = Vector((graine * 7.31, graine * -3.17, graine * 5.03))
    return np.array([noise.noise(Vector(p) * echelle + o) for p in P])


def bloc(nom, graine, demi, fin, fractures=9, arrondi=0.35, fissures=2, enfoui=0.25, plat=0.0, detail=None, carre=3.0, encoches=3, coupe=(0.45, 0.75)):
    """Un bloc de granit : demi-axes (x, y, z) en mètres ; renvoie l'objet Blender, posé sur z = 0 (pied enfoui)."""
    g = random.Random(graine)
    me = bpy.data.meshes.new(nom)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail or (6 if fin else 5), radius=1.0)
    bm.to_mesh(me)
    bm.free()
    P = np.array([v.co[:] for v in me.vertices])
    R = P / np.linalg.norm(P, axis=1)[:, None]  # direction radiale (sert de normale approchée)
    # base en « super-ellipsoïde » : flancs plus droits qu'une boule (carre = 2 : ellipsoïde ; 4 : presque un pavé)
    P = R / (np.abs(R) ** carre).sum(1)[:, None] ** (1 / carre)
    P *= np.array(demi)
    # 1. masse gauchie : bosses larges, jamais une ellipse
    P += R * (bruit(P / min(demi), 0.9, graine) * 0.12 + bruit(P / min(demi), 2.3, graine + 1) * 0.04)[:, None] * min(demi)
    # 2. plans de fracture : les sommets au-delà d'un plan y sont ramenés (faces planes, arêtes vives)
    for k in range(fractures):
        a = g.uniform(0, 2 * math.pi)
        e = g.uniform(-0.15, 0.85) if k else 0.95  # le premier plan coupe le dessus
        n = np.array([math.cos(a) * math.sqrt(1 - e * e), math.sin(a) * math.sqrt(1 - e * e), e])
        s = P @ n
        d = s.max() * g.uniform(*coupe)
        au = s > d
        if not au.any():
            continue
        # la face de fracture n'est pas un miroir : légère ondulation et petites marches
        q = P[au] / min(demi)
        ond = (bruit(q, 3.1, graine + 10 + k) * 0.012 + np.floor(bruit(q, 1.7, graine + 30 + k) * 3) * 0.006) * min(1.0, min(demi) * 2)
        P[au] -= n * (s[au] - d - ond)[:, None] * 0.97
    # 2b. encoches : un coin arraché (la coupe ne vaut que d'un côté d'un second plan) : marches et angles rentrants
    for k in range(encoches):
        a = g.uniform(0, 2 * math.pi)
        e = g.uniform(0.1, 0.7)
        n1 = np.array([math.cos(a) * math.sqrt(1 - e * e), math.sin(a) * math.sqrt(1 - e * e), e])
        a2 = a + g.choice((-1, 1)) * g.uniform(1.1, 1.9)
        n2 = np.array([math.cos(a2), math.sin(a2), g.uniform(-0.3, 0.6)])
        n2 /= np.linalg.norm(n2)
        s1, s2 = P @ n1, P @ n2
        d1 = s1.max() * g.uniform(0.55, 0.8)
        d2 = s2.max() * g.uniform(0.15, 0.5)
        au = (s1 > d1) & (s2 > d2)
        if not au.any():
            continue
        # on ramène sur le plus proche des deux plans : un coin rentrant net
        u1, u2 = s1[au] - d1, s2[au] - d2
        un = u1 < u2
        P[np.where(au)[0][un]] -= n1 * u1[un][:, None] * 0.97
        P[np.where(au)[0][~un]] -= n2 * u2[~un][:, None] * 0.97
    # 3. fissures : sillon en V le long d'un plan qui traverse le bloc
    for k in range(fissures):
        a = g.uniform(0, math.pi)
        n = np.array([math.cos(a), math.sin(a), g.uniform(-0.5, 0.5)])
        n /= np.linalg.norm(n)
        d = g.uniform(-0.25, 0.25) * min(demi[:2])
        w = 0.035 + bruit(P, 4.0, graine + 50 + k) * 0.012
        x = np.abs(P @ n - d)
        creux = np.clip(1 - x / np.maximum(w, 0.01), 0, 1) ** 1.6 * 0.07 * (0.6 + 0.4 * bruit(P, 2.0, graine + 60 + k))
        P -= R * creux[:, None]
    # 4. strates : fines rayures inclinées, plus marquées sur les flancs
    if min(demi) > 0.2:
        t = np.array([g.uniform(-0.2, 0.2), g.uniform(-0.2, 0.2), 1.0])
        t /= np.linalg.norm(t)
        ph = P @ t * 22.0 + bruit(P, 1.5, graine + 70) * 3.0
        P -= R * (lisse(0.75, 0.95, np.sin(ph) * 0.5 + 0.5) * 0.006 * (1 - np.abs(R[:, 2])))[:, None]
    for v, p in zip(me.vertices, P):
        v.co = p
    me.update()
    o = bpy.data.objects.new(nom, me)
    sc.collection.objects.link(o)
    # 5. arêtes usées : lissage léger (le gel casse, la pluie arrondit)
    if arrondi > 0:
        m = o.modifiers.new("use", "SMOOTH")
        m.factor, m.iterations = 0.5, max(1, int(arrondi * 10))
        appliquer(o, m)
    P = np.array([v.co[:] for v in me.vertices])
    # 6. dessus plus plat (vieux bloc moussu) et pied aplati puis enfoui
    if plat > 0:
        zt = np.percentile(P[:, 2], 92)
        au = P[:, 2] > zt - 0.1
        P[au, 2] = P[au, 2] - (P[au, 2] - (zt - 0.1)) * plat
    h = P[:, 2].max() - P[:, 2].min()
    z0 = P[:, 2].min() + h * 0.12
    P[:, 2] = np.maximum(P[:, 2], z0 - h * 0.03 * (1 + bruit(P / min(demi), 3, graine + 80)))
    P[:, 2] -= z0 + enfoui
    # 7. grain de la pierre (version fine seulement) : cristaux de 1 à 2 cm
    me.update()
    if fin and min(demi) > 0.2:
        for v, p in zip(me.vertices, P):
            v.co = p
        me.update()
        Rn = np.array([v.normal[:] for v in me.vertices])
        P += Rn * (bruit(P, 38, graine + 90) * 0.0035 + bruit(P, 11, graine + 91) * 0.004)[:, None]
    for v, p in zip(me.vertices, P):
        v.co = p
    me.update()
    return o


def appliquer(o, m):
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=m.name)


def deplacer(o, x, y, z, rz=0.0, s=1.0):
    o.location, o.rotation_euler, o.scale = (x, y, z), (0, 0, rz), (s, s, s)
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.select_set(False)


def joindre(nom, objets):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objets:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objets[0]
    bpy.ops.object.join()
    objets[0].name = objets[0].data.name = nom
    return objets[0]


def rocher(fin):
    """ROC-001 : bloc éclaté, un éclat tombé à son pied, quelques cailloux."""
    a = bloc("rocher_bloc", 11, (1.0, 0.78, 0.5), fin, fractures=13, arrondi=0.12, fissures=2, enfoui=0.14, carre=3.4, encoches=4)
    b = bloc("rocher_eclat", 23, (0.46, 0.34, 0.2), fin, fractures=7, arrondi=0.1, fissures=0, enfoui=0.06, detail=5, carre=3.6, encoches=1)
    deplacer(b, 0.8, 0.45, 0.0, 0.6)
    parts = [a, b]
    g = random.Random(5)
    for k in range(5):
        c = bloc(f"caillou{k}", 40 + k, (g.uniform(0.07, 0.13), g.uniform(0.05, 0.1), g.uniform(0.04, 0.08)), fin, fractures=4, arrondi=0.3, fissures=0, enfoui=0.015, detail=3)
        ang = g.uniform(-1.2, 2.4)
        r = g.uniform(0.95, 1.3)
        deplacer(c, math.cos(ang) * r, math.sin(ang) * r * 0.85, 0.0, g.uniform(0, 6.3))
        parts.append(c)
    return joindre("rocher", parts)


def rocher_mousse(fin):
    """ROC-002 : vieux bloc arrondi, à moitié enterré, dessus plat."""
    a = bloc("mousse_bloc", 37, (0.8, 0.72, 0.64), fin, fractures=9, arrondi=0.4, fissures=1, enfoui=0.14, plat=0.45, carre=3.0, encoches=2, coupe=(0.5, 0.78))
    parts = [a]
    g = random.Random(9)
    for k in range(3):
        c = bloc(f"mcaillou{k}", 70 + k, (g.uniform(0.08, 0.14), g.uniform(0.06, 0.1), g.uniform(0.04, 0.07)), fin, fractures=4, arrondi=0.4, fissures=0, enfoui=0.02, detail=3)
        ang = g.uniform(0, 6.3)
        deplacer(c, math.cos(ang) * 0.82, math.sin(ang) * 0.78, 0.0, g.uniform(0, 6.3))
        parts.append(c)
    return joindre("rocher_mousse", parts)


FABRIQUES = {"rocher": rocher, "rocher_mousse": rocher_mousse}


# --------------------------------------------------------------------------- version jeu
def triangles(o):
    o.data.calc_loop_triangles()
    return len(o.data.loop_triangles)


def alleger(o, cible):
    """Réduit sous `cible` triangles en gardant la silhouette (Decimate), puis triangule."""
    m = o.modifiers.new("tri", "TRIANGULATE")
    appliquer(o, m)
    n = triangles(o)
    m = o.modifiers.new("reduit", "DECIMATE")
    m.ratio = min(1.0, cible / n * 0.98)
    appliquer(o, m)
    m = o.modifiers.new("tri", "TRIANGULATE")
    appliquer(o, m)
    while triangles(o) > cible:
        m = o.modifiers.new("reduit", "DECIMATE")
        m.ratio = 0.97
        appliquer(o, m)
    return o


def occlusion(o, rayons=64):
    """Occlusion ambiante par sommet (0 : fermé, 1 : ciel ouvert) ; le sol (z = 0) arrête les rayons."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    arbre = BVHTree.FromBMesh(bm)
    bm.free()
    g = np.random.default_rng(3)
    D = g.normal(size=(rayons, 3))
    D /= np.linalg.norm(D, axis=1)[:, None]
    out = []
    for v in o.data.vertices:
        n = v.normal
        p = v.co + n * 0.004
        if p.z < -0.01:
            out.append(0.0)  # dans la terre
            continue
        vu = poids = 0.0
        for d in D:
            d = Vector(d)
            c = d.dot(n)
            if c <= 0:
                d, c = -d, -c
            poids += c
            if d.z < 0 and -p.z / d.z < 3.0:
                continue  # le sol arrête le rayon
            if arbre.ray_cast(p, d, 3.0)[0] is None:
                vu += c
        out.append(vu / max(poids, 1e-6))
    return np.array(out)


def ecrire_jeu(sortie):
    data = {}
    for nom, fab in FABRIQUES.items():
        o = fab(True)
        alleger(o, 780)
        ao = occlusion(o)
        me = o.data
        me.set_sharp_from_angle(angle=math.radians(38))  # arêtes franches au-delà de 38°, lisse en deçà
        me.calc_loop_triangles()
        cn = me.corner_normals
        p, n, a = [], [], []
        X = np.array([v.co[:] for v in me.vertices])
        for t in me.loop_triangles:
            for vi, li in zip(t.vertices, t.loops):
                v = me.vertices[vi].co
                q = cn[li].vector
                # Blender (Z haut) → jeu (Y haut) : (x, z, -y)
                p += [round(v.x * 1000), round(v.z * 1000), round(-v.y * 1000)]
                n += [round(q.x * 1000), round(q.z * 1000), round(-q.y * 1000)]
                a.append(round(float(np.clip(0.72 + 0.28 * ao[vi], 0, 1)) * 100))  # creux assombris sans noircir
        data[nom] = {"p": p, "n": n, "ao": a}
        dim = X.max(0) - X.min(0)
        print("JEU", nom, len(me.loop_triangles), "triangles ;", "%.2f × %.2f × %.2f m (L × H × P) ; occlusion moyenne %.2f" % (dim[0], X[:, 2].max(), dim[1], ao.mean()))
        bpy.data.objects.remove(o)
    with open(sortie, "w") as f:
        f.write("// Rochers sculptés : écrit par scripts/modeles/rochers/blender/rochers.py (rochers.sh jeu), ne pas modifier à la main.\n")
        f.write("// Triangles à plat : p (mm), n (normale × 1000), ao (occlusion, %), Y en haut.\n")
        f.write("export default " + json.dumps(data, separators=(",", ":")) + ";\n")
    print("ECRIT", sortie, os.path.getsize(sortie))


# --------------------------------------------------------------------------- Cycles, lumière, matières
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
try:
    sc.view_settings.look = "AgX - Medium High Contrast"
except TypeError:
    pass
monde = bpy.data.worlds.new("ciel")
sc.world = monde
monde.use_nodes = True
fond = monde.node_tree.nodes["Background"]
fond.inputs[0].default_value = (0.42, 0.52, 0.66, 1)
fond.inputs[1].default_value = 0.45


def soleil(force=3.2, elev=28, az=210):
    l = bpy.data.lights.new("soleil", "SUN")
    l.energy, l.angle, l.color = force, math.radians(1.2), (1.0, 0.93, 0.82)
    o = bpy.data.objects.new("soleil", l)
    o.rotation_euler = (math.radians(90 - elev), 0, math.radians(az))
    sc.collection.objects.link(o)


def camera(nom, p, vers, focale, ouverture=0.0, l=1600, h=900):
    c = bpy.data.cameras.new(nom)
    c.lens, c.clip_start = focale, 0.01
    if ouverture:
        c.dof.use_dof, c.dof.aperture_fstop = True, ouverture
        c.dof.focus_distance = (Vector(vers) - Vector(p)).length
    o = bpy.data.objects.new(nom, c)
    o.location = p
    o.rotation_euler = (Vector(vers) - Vector(p)).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(o)
    sc.camera = o
    sc.render.resolution_x, sc.render.resolution_y = l, h


def rendre(nom, sam=128):
    sc.cycles.samples, sc.cycles.use_denoising = sam, True
    sc.render.filepath = os.path.join(TRAVAIL, nom + ".png")
    bpy.ops.render.render(write_still=True)
    print("RENDU", nom)


def noeud(t, genre, **k):
    n = t.nodes.new(genre)
    for a, v in k.items():
        setattr(n, a, v)
    return n


def granit(nom, mousse):
    """Granit gris chaud : cristaux, nuances larges, lichen ocre, mousse sur le dessus (rendus seulement)."""
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    t = m.node_tree
    p = t.nodes["Principled BSDF"]
    L = t.links.new
    pos = noeud(t, "ShaderNodeTexCoord").outputs["Object"]
    geo = noeud(t, "ShaderNodeNewGeometry")
    vo = noeud(t, "ShaderNodeTexVoronoi")
    vo.inputs["Scale"].default_value = 70
    L(pos, vo.inputs["Vector"])
    nu = noeud(t, "ShaderNodeTexNoise")
    nu.inputs["Scale"].default_value, nu.inputs["Detail"].default_value = 2.2, 6
    L(pos, nu.inputs["Vector"])
    r1 = noeud(t, "ShaderNodeValToRGB")
    r1.color_ramp.elements[0].color, r1.color_ramp.elements[1].color = (0.19, 0.18, 0.17, 1), (0.42, 0.40, 0.37, 1)
    L(nu.outputs["Fac"], r1.inputs[0])
    # cristaux : chaque cellule a sa valeur (feldspath clair, quartz gris, mica sombre), jamais une couleur
    nb = noeud(t, "ShaderNodeRGBToBW")
    L(vo.outputs["Color"], nb.inputs[0])
    r2 = noeud(t, "ShaderNodeValToRGB")
    r2.color_ramp.elements[0].color, r2.color_ramp.elements[1].color = (0.35, 0.34, 0.33, 1), (1.0, 0.98, 0.95, 1)
    L(nb.outputs[0], r2.inputs[0])
    mx = noeud(t, "ShaderNodeMix", data_type="RGBA", blend_type="MULTIPLY")
    mx.inputs["Factor"].default_value = 0.55
    L(r1.outputs[0], mx.inputs[6])
    L(r2.outputs[0], mx.inputs[7])
    li = noeud(t, "ShaderNodeTexNoise")
    li.inputs["Scale"].default_value, li.inputs["Detail"].default_value = 9, 8
    L(pos, li.inputs["Vector"])
    rl = noeud(t, "ShaderNodeMapRange")
    rl.inputs["From Min"].default_value, rl.inputs["From Max"].default_value = 0.62, 0.68
    L(li.outputs["Fac"], rl.inputs["Value"])
    ml = noeud(t, "ShaderNodeMix", data_type="RGBA")
    ml.inputs[7].default_value = (0.55, 0.45, 0.22, 1)
    L(rl.outputs["Result"], ml.inputs["Factor"])
    L(mx.outputs[2], ml.inputs[6])
    sep = noeud(t, "ShaderNodeSeparateXYZ")
    L(geo.outputs["Normal"], sep.inputs[0])
    mn = noeud(t, "ShaderNodeTexNoise")
    mn.inputs["Scale"].default_value, mn.inputs["Detail"].default_value = 6, 10
    L(pos, mn.inputs["Vector"])
    ad = noeud(t, "ShaderNodeMath", operation="ADD")
    L(sep.outputs["Z"], ad.inputs[0])
    L(mn.outputs["Fac"], ad.inputs[1])
    rm = noeud(t, "ShaderNodeMapRange")
    rm.inputs["From Min"].default_value = 1.15 if mousse else 1.32
    rm.inputs["From Max"].default_value = 1.3 if mousse else 1.42
    L(ad.outputs[0], rm.inputs["Value"])
    mv = noeud(t, "ShaderNodeMix", data_type="RGBA")
    mv.inputs[7].default_value = (0.10, 0.17, 0.035, 1)
    L(rm.outputs["Result"], mv.inputs["Factor"])
    L(ml.outputs[2], mv.inputs[6])
    L(mv.outputs[2], p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = 0.78
    bu = noeud(t, "ShaderNodeBump")
    bu.inputs["Strength"].default_value, bu.inputs["Distance"].default_value = 0.4, 0.004
    L(vo.outputs["Distance"], bu.inputs["Height"])
    L(bu.outputs["Normal"], p.inputs["Normal"])
    return m


def herbe(rayon, n, graine=3, haut=(0.1, 0.32), trou=None):
    """Pré des rendus : brins effilés et courbés sur une terre sombre ; pas de brins dans les rochers."""
    g = np.random.default_rng(graine)
    m = bpy.data.materials.new("herbe")
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    att = m.node_tree.nodes.new("ShaderNodeAttribute")
    att.attribute_name = "teinte"
    rampe = m.node_tree.nodes.new("ShaderNodeValToRGB")
    rampe.color_ramp.elements[0].color = (0.05, 0.14, 0.02, 1)
    rampe.color_ramp.elements[1].color = (0.30, 0.46, 0.07, 1)
    m.node_tree.links.new(att.outputs["Fac"], rampe.inputs[0])
    m.node_tree.links.new(rampe.outputs[0], p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = 0.55
    sol = bpy.data.meshes.new("sol")
    sol.from_pydata([(-40, -40, 0), (40, -40, 0), (40, 40, 0), (-40, 40, 0)], [], [(0, 1, 2, 3)])
    ms = bpy.data.materials.new("terre")
    ms.use_nodes = True
    ms.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.05, 0.06, 0.02, 1)
    ms.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 1.0
    sol.materials.append(ms)
    sc.collection.objects.link(bpy.data.objects.new("sol", sol))
    V, F, teinte = [], [], []
    for _ in range(n):
        r, a = rayon * math.sqrt(g.random()), g.random() * 6.283
        x, y = r * math.cos(a), r * math.sin(a)
        if trou and trou(x, y):
            continue
        hgt, w, b = g.uniform(*haut), g.uniform(0.003, 0.006), g.random() * 6.283
        lean = g.uniform(0.1, 0.6)
        d = np.array([math.cos(b), math.sin(b)])
        k = len(V)
        t0 = g.random()
        for t in (0, 0.35, 0.7, 1):
            off = d * lean * hgt * t * t
            ww = w * (1 - t ** 1.5) + 0.0003
            zz = hgt * t * (1 - lean * 0.3 * t)
            V += [(x + off[0] - d[1] * ww, y + off[1] + d[0] * ww, zz), (x + off[0] + d[1] * ww, y + off[1] - d[0] * ww, zz)]
            teinte += [t0 * 0.5 + t * 0.5] * 2
        for j in range(3):
            F.append((k + 2 * j, k + 2 * j + 1, k + 2 * j + 3, k + 2 * j + 2))
    me = bpy.data.meshes.new("pre")
    me.from_pydata(V, [], F)
    at = me.attributes.new("teinte", "FLOAT", "POINT")
    at.data.foreach_set("value", teinte)
    me.materials.append(m)
    sc.collection.objects.link(bpy.data.objects.new("pre", me))


def lisser(o):
    for poly in o.data.polygons:
        poly.use_smooth = True


# --------------------------------------------------------------------------- rendus
VUES = [a[4:] for a in ARG if a.startswith("vue=")] or ["pre"]
if "rendus" in ARG:
    soleil()
    trou = lambda x, y: (x * x / 0.55 + y * y / 0.32 < 1.0) or ((x + 2.4) ** 2 + (y - 1.6) ** 2 < 0.35)  # noqa: E731
    if "jeu" in VUES:
        # contrôle de la version jeu : silhouette et facettes, matière grise unie
        gris = bpy.data.materials.new("gris")
        gris.use_nodes = True
        gris.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.4, 0.39, 0.37, 1)
        for nom in FABRIQUES:
            o = FABRIQUES[nom](True)
            alleger(o, 780)
            o.data.set_sharp_from_angle(angle=math.radians(38))
            lisser(o)
            o.data.materials.append(gris)
            if nom == "rocher_mousse":
                deplacer(o, -2.4, 1.6, 0.0, 0.8, 1.1)
            print("JEU", nom, triangles(o), "triangles")
    else:
        a = rocher(True)
        b = rocher_mousse(True)
        lisser(a), lisser(b)
        a.data.materials.append(granit("granit", False))
        b.data.materials.append(granit("granit_moussu", True))
        deplacer(b, -2.4, 1.6, 0.0, 0.8, 1.1)
    herbe(9, 240000, trou=trou)
    if "pre" in VUES or "jeu" in VUES:
        camera("pre", (3.2, -4.6, 1.55), (-0.6, 0.4, 0.35), 40, ouverture=0 if "jeu" in VUES else 5.6)
        rendre("jeu_silhouettes" if "jeu" in VUES else "pre", 64 if "jeu" in VUES else 128)
    if "gros" in VUES:
        camera("gros", (1.2, -1.9, 0.75), (0.1, 0.0, 0.25), 50, ouverture=4)
        rendre("gros_rocher")
        camera("gros2", (-1.0, -0.4, 1.0), (-2.4, 1.6, 0.3), 50, ouverture=4)
        rendre("gros_mousse")

if "jeu" in ARG:
    ecrire_jeu(os.path.abspath(ARG[ARG.index("jeu") + 1]))
