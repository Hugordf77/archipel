"""Cuisson des objets du bar pour le jeu : tout un lot partage les mêmes trois images (couleur ; occlusion, rugosité, métal ; relief).
Écrit public/modeles/bar/<lot>.glb, un nœud par objet, origine et axes gardés."""
import math
import os

import bmesh
import bpy
import numpy as np

import atelier as T
import matieres

# lot : {objet : finesse de l'image par rapport aux autres}
LOTS = {
    "tables": {"table": 1.0, "table_haute": 1.0, "table_echecs": 0.85},
    "sieges": {"chaise": 1.0, "tabouret": 1.0, "tabouret_bas": 0.9},
    "porte": {"porte": 1.0, "porte_cadre": 0.7},
    "jeux": {"echiquier": 1.0, "cible": 1.25, "flechette": 2.6, **{f"{k}{c}": 2.2 for k in "PTCFDR" for c in (0, 1)}},
}


def cuire(lot, OBJETS, dos, N):
    sc = T.sc
    if lot == "pinte":
        return pinte(OBJETS)
    matieres.JEU[0] = True
    poids, noms, objs = LOTS[lot], list(LOTS[lot]), []
    for k, nom in enumerate(noms):
        o = OBJETS[nom][0]()
        me = o.data
        a = me.attributes.new("objet", "FLOAT", "POINT")
        a.data.foreach_set("value", [float(k)] * len(me.vertices))
        me.transform(T.pose(3.0 * k))  # écartés : aucun ne fait d'ombre à l'autre
        objs.append(o)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    B = bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    me = B.data
    for u in list(me.uv_layers):
        me.uv_layers.remove(u)
    me.uv_layers.new(name="UVMap")

    def edition(*ops):
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.select_all(action="SELECT")
        for f, kw in ops:
            f(**kw)
        bpy.ops.object.mode_set(mode="OBJECT")

    edition((bpy.ops.uv.smart_project, dict(angle_limit=math.radians(60), island_margin=0.001)), (bpy.ops.uv.average_islands_scale, {}))
    # moins d'image pour les dessous et les dos, que personne ne regarde
    uv = me.uv_layers.active.data
    ob = me.attributes["objet"].data
    for p in me.polygons:
        nom = noms[round(ob[p.vertices[0]].value)]
        cache = p.normal.y > 0.95 if nom == "cible" else p.normal.z < -0.95
        vu = lot != "jeux" and p.normal.z > 0.90  # dessus de table et assises : ce que l'on regarde
        k = poids[nom] * (0.22 if cache else 1.9 if vu else 1.0)
        for l in p.loop_indices:
            uv[l].uv = uv[l].uv * k
    edition((bpy.ops.uv.pack_islands, dict(rotate=True, scale=True, margin_method="FRACTION", margin=0.0014)))
    print("LOT", lot, sum(len(p.vertices) - 2 for p in me.polygons), "triangles", flush=True)

    w = bpy.data.worlds.new("w")
    sc.world = w
    w.light_settings.distance = 0.12

    def passe(nom, genre, ech, sortie="surface", couleur=False):
        im = bpy.data.images.new(nom, N, N, alpha=False)
        im.colorspace_settings.name = "sRGB" if couleur else "Non-Color"
        for m in me.materials:
            t = m.node_tree
            n = t.nodes.new("ShaderNodeTexImage")
            n.image = im
            t.nodes.active = n
            t.links.new(t.nodes[sortie].outputs[0], t.nodes["sortie"].inputs["Surface"])
        sc.cycles.samples, sc.cycles.use_denoising = ech, False
        bpy.ops.object.bake(type=genre, margin=6, use_clear=True)
        print("CUIT", nom, flush=True)
        return im

    couleur = passe("couleur", "EMIT", 6, "cuire_couleur", True)
    masques = passe("masques", "EMIT", 4, "cuire_masques")
    relief = passe("relief", "NORMAL", 6)
    if lot != "jeux":  # creux accentués : pentes multipliées, puis remises à la longueur 1
        r = np.empty(N * N * 4, np.float32)
        relief.pixels.foreach_get(r)
        v = r.reshape(-1, 4)
        n = v[:, :3] * 2 - 1
        n[:, :2] *= 2.1
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
        v[:, :3] = n * 0.5 + 0.5
        relief.pixels.foreach_set(r)
    ombre = passe("ombre", "AO", 24)
    px, ao = np.empty(N * N * 4, np.float32), np.empty(N * N * 4, np.float32)
    masques.pixels.foreach_get(px)
    ombre.pixels.foreach_get(ao)
    px[0::4] = ao[0::4]
    masques.pixels.foreach_set(px)
    masques.scale(N // 2, N // 2)
    for im in (couleur, masques, relief):
        im.filepath_raw, im.file_format = os.path.join(dos, f"{lot}-{im.name}.png"), "PNG"
        im.save()

    M = bpy.data.materials.new("bar_" + lot)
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
    # un nœud par objet, remis à sa place
    sortie = []
    for k, nom in enumerate(noms):
        bm = bmesh.new()
        bm.from_mesh(me)
        c = bm.verts.layers.float["objet"]
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if round(v[c]) != k], context="VERTS")
        m2 = bpy.data.meshes.new(nom)
        bm.to_mesh(m2)
        bm.free()
        m2.transform(T.pose(-3.0 * k))
        for a in ("local", "piece", "bout", "objet"):
            m2.attributes.remove(m2.attributes[a])
        m2.materials.clear()
        m2.materials.append(M)
        o = bpy.data.objects.new(nom + "_", m2)
        sc.collection.objects.link(o)
        sortie.append(o)
    bpy.data.objects.remove(B)
    for o in sortie:
        o.name = o.name[:-1]
    ecrire(lot, sortie)


def ecrire(lot, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
        print("OBJET", o.name, sum(len(p.vertices) - 2 for p in o.data.polygons), "triangles")
    f = os.path.abspath(f"public/modeles/bar/{lot}.glb")
    bpy.ops.export_scene.gltf(filepath=f, export_format="GLB", use_selection=True, export_apply=True, export_image_format="WEBP", export_image_quality=90)
    print("ECRIT", f, os.path.getsize(f))


def pinte(OBJETS):
    """La pinte n'a pas d'images : sa matière est calculée dans le jeu (src/essais/bar/pinte.js). Le dehors du verre et la mousse
    seulement : le jeu dessine un objet plein."""
    o = OBJETS["pinte"][0]()
    noms = [m.name.split(".")[0] for m in o.data.materials]

    def garde(nom, f):
        c = f.calc_center_median()
        if nom == "mousse":
            return c.z > 0.1475
        dehors = c.x * f.normal.x + c.y * f.normal.y > 0 or (f.normal.z < 0 and c.z < 0.01)
        return dehors or c.z > 0.146

    out = []
    for nom in ("verre", "mousse"):
        bm = bmesh.new()
        bm.from_mesh(o.data)
        i = noms.index(nom)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index != i or not garde(nom, f)], context="FACES")
        me = bpy.data.meshes.new(nom)
        bm.to_mesh(me)
        bm.free()
        for a in ("local", "piece", "bout"):
            me.attributes.remove(me.attributes[a])
        q = bpy.data.objects.new(nom, me)
        T.sc.collection.objects.link(q)
        out.append(q)
    bpy.data.objects.remove(o)
    ecrire("pinte", out)
