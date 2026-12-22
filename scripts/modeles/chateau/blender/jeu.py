"""Version jeu du château : chateau.glb (60 000 triangles au plus) et chateau_loin.glb (4 000 au plus).

Usage : blender --background <dossier>/chateau.blend --python jeu.py -- <dossier de travail> <dossier des .glb>
1. Chaque pose de CHA_assemblage : modificateurs appliqués, transformation appliquée (échelle 1, rotation 0).
2. UV projetées dans le monde (les joints de pierre se suivent d'une pièce à l'autre) : pierre en plans ou en
   cylindre autour de sa tour, ardoise en rangs autour de chaque cône ; UV imposées pour vitraux, portes, tissus.
3. Couleur de sommet « Col » (multipliée par la texture, comme COLOR_0 en glTF) : teinte crème rosé, mousse au
   pied des murs et sur les faces à l'ombre (+Y, le dos du château), lierre sur les tours côté ombre, coulures
   sous les appuis, neige tassée sur les dessus (créneaux, corniches, appuis), givre au faîte et aux rebords des
   toits d'ardoise.
4. Réunion par groupe : CHA_soubassement, CHA_enceinte, CHA_tour_01 à 08, CHA_portail, CHA_logis,
   CHA_grande_tour, CHA_fleche, CHA_vitraux (tout le verre), CHA_bannieres, CHA_fanions.
5. Version lointaine (loin.py), dépliée, textures cuites depuis la version proche (couleur, émission).
6. Collisions de la collection COL (non exportée) écrites en JSON, axes du glTF.
"""
import json
import math
import os
import sys
import time

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cotes import APOTHEME, COUR, EP_MUR, SOCLE, SOCLE_X, SOCLE_Y0, SOCLE_Y1  # noqa: E402
from geo import A, COULURE, NEIGE_NON, P, V  # noqa: E402
from textures import TUILE  # noqa: E402

ARG = sys.argv[sys.argv.index("--") + 1:]
TRAVAIL, SORTIE = (os.path.abspath(a) for a in ARG[:2])
T0 = time.time()
GROUPES = ["CHA_soubassement", "CHA_enceinte"] + [f"CHA_tour_{k:02d}" for k in range(1, 9)] + \
    ["CHA_portail", "CHA_logis", "CHA_grande_tour", "CHA_fleche", "CHA_vitraux", "CHA_bannieres", "CHA_fanions"]


def dit(*a):
    print("JEU %5.0f s" % (time.time() - T0), *a, flush=True)


def lin(c):
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)


# Couleurs de sommet (linéaires) = couleur voulue ÷ moyenne de la texture, la texture étant claire et neutre.
TEX_P, TEX_A = lin((.92, .92, .90)), lin((.68, .71, .79))


def div(c, t):
    return tuple(min(1.0, a / b) for a, b in zip(lin(c), t))


PIERRE = div((.90, .79, .73), TEX_P)        # crème rosé
NEIGE = div((.95, .96, .99), TEX_P)
MOUSSE = div((.42, .48, .28), TEX_P)
LIERRE = div((.24, .33, .17), TEX_P)
TERRE = div((.55, .47, .42), TEX_P)
ARDOISE = div((.36, .41, .52), TEX_A)        # bleu-gris ardoise
GIVRE = div((.80, .85, .93), TEX_A)


def mel(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def lisse(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def bruit(p, f=.08):
    """Bruit lisse et déterministe dans [0, 1]."""
    x, y, z = p[0] * f, p[1] * f, p[2] * f
    v = math.sin(x * 1.7 + math.sin(y * 1.3 + z * .7)) + math.sin(y * 2.1 + math.sin(z * 1.9 + x * .5)) + math.sin(z * 1.1 + math.sin(x * 2.3 + y * .9))
    return .5 + v / 6


def sol(p):
    """Niveau du sol sous un point : avant-cour (0), cour intérieure, terrasse du socle."""
    if abs(p.x) < SOCLE_X + .5 and SOCLE_Y0 - .5 < p.y < SOCLE_Y1 + .5:
        return SOCLE
    if math.hypot(p.x, p.y) < APOTHEME - EP_MUR / 2:
        return COUR
    return 0.0


def couleur(mat, p, n, usure, coin_haut, inst):
    """Couleur de sommet d'un coin de face. coin_haut : coin du haut d'une coulure."""
    if mat == P:
        c = PIERRE
        h = p.z - sol(p)
        nb = bruit(p)
        if h < -.5:
            return mel(c, TERRE, .6) + (1.0,)
        if n.z < .7:
            m = lisse(2.6, 0, h) * (.45 + .45 * nb)                      # mousse au pied des murs
            m = max(m, lisse(7, 1, h) * max(0.0, n.y) * .55 * nb)         # plus haut sur les faces à l'ombre
            c = mel(c, MOUSSE, m)
            if inst.get("cyl") and n.y > .2 and h < 14 and bruit(p, .05) > .6:   # lierre, côté ombre des tours
                c = mel(c, LIERRE, (bruit(p, .05) - .6) * 3.5 * lisse(14, 4, h))
        if usure == COULURE:
            c = mel(c, (c[0] * .62, c[1] * .6, c[2] * .6), .85 if coin_haut else 0.0)
        if n.z > .55 and usure != NEIGE_NON and h > 1.5:
            c = mel(c, NEIGE, (.65 + .35 * nb) * lisse(.55, .8, n.z))
        return c + (1.0,)
    if mat == A:
        t = inst.get("toit")
        if t:
            r = (p.z - t[2]) / max(1e-3, t[3] - t[2])
            g = .9 * lisse(.6, .97, r) + .75 * lisse(.25, 0, p.z - t[2])
        else:
            g = .3
        return mel(ARDOISE, GIVRE, g * (.75 + .25 * bruit(p, .3))) + (1.0,)
    return (1.0, 1.0, 1.0, 1.0)


def deplie(bm, inst, uv, col, att_u, att_fix, att_uvi):
    """UV monde et couleurs de sommet d'une pose déjà placée dans le monde."""
    cyl, toit = inst.get("cyl"), inst.get("toit")
    cone = toit is not None and inst["module"] != "logis"
    if cone:
        r_toit = max((math.hypot(v.co.x - toit[0], v.co.y - toit[1]) for f in bm.faces if f.material_index == A for v in f.verts), default=1.0)
        nb = max(8, round(2 * math.pi * r_toit / .25 / 8) * 8)   # ardoises de 25 cm, rangs fermés sans couture
        pente = math.hypot(1, r_toit / max(toit[3] - toit[2], 1e-3))
    for f in bm.faces:
        n, mat, c = f.normal, f.material_index, f.calc_center_median()
        if f[att_fix]:
            for lp in f.loops:
                lp[uv].uv = lp[att_uvi].uv
        elif mat == A and cone:
            T = TUILE["ardoise"]
            tc = math.atan2(c.y - toit[1], c.x - toit[0])
            for lp in f.loops:
                p = lp.vert.co
                d = math.hypot(p.x - toit[0], p.y - toit[1])
                t = tc if d < 1e-4 else tc + math.remainder(math.atan2(p.y - toit[1], p.x - toit[0]) - tc, 2 * math.pi)
                lp[uv].uv = (t / (2 * math.pi) * nb * .25 / T, (p.z - toit[2]) * pente / T)
        else:
            T = TUILE["ardoise"] if mat == A else TUILE["pierre"]
            nh = Vector((n.x, n.y))
            if abs(n.z) > .7:
                for lp in f.loops:
                    lp[uv].uv = (lp.vert.co.x / T, lp.vert.co.y / T)
            elif cyl and nh.length > 1e-3 and (Vector((c.x - cyl[0], c.y - cyl[1])).length > 1e-3) and \
                    abs(nh.normalized().dot(Vector((c.x - cyl[0], c.y - cyl[1])).normalized())) > .85:
                tc = math.atan2(c.y - cyl[1], c.x - cyl[0])
                for lp in f.loops:
                    p = lp.vert.co
                    t = tc + math.remainder(math.atan2(p.y - cyl[1], p.x - cyl[0]) - tc, 2 * math.pi)
                    lp[uv].uv = (t * cyl[2] / T, p.z / T)
            else:
                t = Vector((-nh.y, nh.x)).normalized() if nh.length > 1e-4 else Vector((1, 0))
                s = n.cross(Vector((t.x, t.y, 0)))
                s = s if s.z > 0 else -s
                for lp in f.loops:
                    p = lp.vert.co
                    lp[uv].uv = ((p.x * t.x + p.y * t.y) / T, (p.dot(s) if mat == A else p.z) / T)
        zmax = max(v.co.z for v in f.verts)
        for lp in f.loops:
            lp[col] = couleur(mat, lp.vert.co, n, f[att_u], lp.vert.co.z > zmax - .05, inst)


def reunit():
    """Applique, place, déplie et peint chaque pose, puis réunit par groupe (le verre à part)."""
    dg = bpy.context.evaluated_depsgraph_get()
    sacs = {g: bmesh.new() for g in GROUPES}
    for o in bpy.data.collections["CHA_assemblage"].objects:
        inst = {"cyl": tuple(o["cyl"]) if "cyl" in o else None, "toit": tuple(o["toit"]) if "toit" in o else None,
                "module": o.data.name.replace("CHA_mod_", "").replace("CHA_", "")}
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        me.transform(o.matrix_world)
        bm = bmesh.new()
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
        bm.normal_update()
        uv = bm.loops.layers.uv.new("UVMap")
        col = bm.loops.layers.float_color.new("Col")
        att_uvi = bm.loops.layers.uv["uv_impose"]          # un FLOAT2 de coin est une carte UV pour Blender
        deplie(bm, inst, uv, col, bm.faces.layers.int["usure"], bm.faces.layers.int["uv_fixe"], att_uvi)
        for cible, garde in ((o["groupe"], lambda f: f.material_index != V), ("CHA_vitraux", lambda f: f.material_index == V)):
            b2 = bm.copy()
            bmesh.ops.delete(b2, geom=[f for f in b2.faces if not garde(f)], context="FACES")
            if b2.faces:
                tmp = bpy.data.meshes.new("tmp")
                b2.to_mesh(tmp)
                sacs[cible].from_mesh(tmp)
                bpy.data.meshes.remove(tmp)
            b2.free()
        bm.free()
    coll = bpy.data.collections.new("CHA_proche")
    bpy.context.scene.collection.children.link(coll)
    mats = [bpy.data.materials[n] for n in ("CHA_pierre", "CHA_ardoise", "CHA_or", "CHA_tissu", "CHA_bois_fer", "CHA_verre")]
    objs = []
    for g in GROUPES:
        bm = sacs[g]
        if not bm.faces:
            continue
        me = bpy.data.meshes.new(g)
        bm.to_mesh(me)
        bm.free()
        for a in ("usure", "uv_fixe", "uv_impose"):
            if a in me.attributes:
                me.attributes.remove(me.attributes[a])
        for mt in mats:
            me.materials.append(mt)
        me.color_attributes.active_color = me.color_attributes["Col"]
        me.color_attributes.render_color_index = me.color_attributes.active_color_index
        o = bpy.data.objects.new(g, me)
        coll.objects.link(o)
        nettoie_slots(o)
        objs.append(o)
    return objs


def nettoie_slots(o):
    """Ne garde que les matières utilisées (indices recompactés)."""
    me = o.data
    utiles = sorted({p.material_index for p in me.polygons})
    garde = [me.materials[i] for i in utiles]
    remap = {old: new for new, old in enumerate(utiles)}
    idx = [remap[p.material_index] for p in me.polygons]
    me.materials.clear()
    for m in garde:
        me.materials.append(m)
    me.polygons.foreach_set("material_index", idx)


def triangles(objs):
    t = 0
    for o in objs:
        o.data.calc_loop_triangles()
        t += len(o.data.loop_triangles)
    return t


def exporte(objs, chemin):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    props = {p.identifier for p in bpy.ops.export_scene.gltf.get_rna_type().properties}
    voulu = dict(filepath=chemin, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                 export_image_format="JPEG", export_image_quality=88, export_jpeg_quality=88,
                 export_draco_mesh_compression_enable=False, export_vertex_color="ACTIVE", export_all_vertex_colors=False,
                 export_materials="EXPORT", export_extras=False, export_cameras=False, export_lights=False,
                 export_animations=False, export_tangents=False, export_texcoords=True, export_normals=True)
    bpy.ops.export_scene.gltf(**{k: v for k, v in voulu.items() if k in props})


def collisions(chemin):
    """Collisions (collection COL) en axes glTF : x, y = haut, z = −y de Blender (le portail regarde +Z)."""
    out = []
    for o in bpy.data.collections["COL"].objects:
        loc, rot, sc = o.matrix_world.decompose()
        c = [round(loc.x, 3), round(loc.z, 3), round(-loc.y, 3)]
        if o["forme"] == "cylindre":
            out.append({"nom": o.name[4:], "forme": "cylindre", "centre": c, "rayon": round(o.dimensions.x / 2, 3), "hauteur": round(o.dimensions.z, 3)})
        else:
            e = rot.to_euler("XYZ")
            out.append({"nom": o.name[4:], "forme": "boite", "centre": c, "taille": [round(sc.x, 3), round(sc.z, 3), round(sc.y, 3)],
                        "rotation_y": round(e.z, 5), "inclinaison_x": round(e.x, 5)})
    with open(chemin, "w") as f:
        json.dump({"repere": "glTF (Y vers le haut, portail vers +Z), mètres ; rotation_y puis inclinaison_x, en radians",
                   "formes": out}, f, ensure_ascii=False, indent=1)
    return len(out)


def gpu():
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    try:
        pr = bpy.context.preferences.addons["cycles"].preferences
        pr.compute_device_type = "METAL"
        pr.get_devices()
        for d in pr.devices:
            d.use = True
        sc.cycles.device = "GPU"
    except Exception:
        sc.cycles.device = "CPU"


def version_loin(proche):
    """Version lointaine : géométrie de loin.py, une matière, textures cuites depuis la version proche."""
    from loin import loin
    me = loin().maillage("CHA_loin")
    for a in ("usure", "uv_fixe", "uv_impose"):
        if a in me.attributes:
            me.attributes.remove(me.attributes[a])
    me.materials.clear()
    mat = bpy.data.materials.new("CHA_loin")
    me.materials.append(mat)
    me.polygons.foreach_set("material_index", [0] * len(me.polygons))
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.set_sharp_from_angle(angle=math.radians(40))
    o = bpy.data.objects.new("CHA_loin", me)
    coll = bpy.data.collections.new("CHA_lointain")
    bpy.context.scene.collection.children.link(coll)
    coll.objects.link(o)
    for x in bpy.context.view_layer.objects:
        x.select_set(False)
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.004, area_weight=1.0, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    gpu()
    bpy.context.scene.cycles.samples = 4
    mat.use_nodes = True
    nt = mat.node_tree
    ims = {"couleur": bpy.data.images.new("CHA_loin_couleur", 1024, 1024, alpha=False),
           "emission": bpy.data.images.new("CHA_loin_emission", 512, 512, alpha=False)}
    tex = nt.nodes.new("ShaderNodeTexImage")
    for x in bpy.context.view_layer.objects:
        x.select_set(False)
    for x in proche:
        x.select_set(True)
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    em = next(n for n in bpy.data.materials["CHA_verre"].node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Emission Strength"]
    force = em.default_value
    for nom, kind in (("couleur", "DIFFUSE"), ("emission", "EMIT")):
        tex.image = ims[nom]
        nt.nodes.active = tex
        em.default_value = 1.0 if kind == "EMIT" else force
        bpy.ops.object.bake(type=kind, pass_filter={"COLOR"} if kind == "DIFFUSE" else set(), use_selected_to_active=True,
                            cage_extrusion=2.5, max_ray_distance=6.0, margin=6, use_clear=True)
        ims[nom].filepath_raw = os.path.join(TRAVAIL, "textures", f"loin_{nom}.jpg")
        ims[nom].file_format = "JPEG"
        ims[nom].save()
        dit("cuit", nom)
    em.default_value = force
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs[0], out.inputs[0])
    tc = nt.nodes.new("ShaderNodeTexImage")
    tc.image = ims["couleur"]
    nt.links.new(tc.outputs["Color"], bsdf.inputs["Base Color"])
    te = nt.nodes.new("ShaderNodeTexImage")
    te.image = ims["emission"]
    nt.links.new(te.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = force
    bsdf.inputs["Roughness"].default_value = .85
    mat.use_backface_culling = False   # fanions d'un seul triangle, vus des deux côtés
    return o


def main():
    os.makedirs(SORTIE, exist_ok=True)
    proche = reunit()
    tp = triangles(proche)
    dit("proche", tp, "triangles,", len(proche), "objets")
    assert tp <= 60000, tp
    exporte(proche, os.path.join(SORTIE, "chateau.glb"))
    lo = version_loin(proche)
    tl = triangles([lo])
    dit("loin", tl, "triangles")
    assert tl <= 4000, tl
    exporte([lo], os.path.join(SORTIE, "chateau_loin.glb"))
    nc = collisions(os.path.join(SORTIE, "chateau_collisions.json"))
    for o in bpy.data.collections["CHA_assemblage"].objects:
        o.hide_render = o.hide_viewport = True
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(TRAVAIL, "chateau_jeu.blend"))
    rapport = {"proche": {"triangles": tp, "objets": [o.name for o in proche],
                          "matieres": sorted({m.name for o in proche for m in o.data.materials})},
               "loin": {"triangles": tl, "matieres": ["CHA_loin"]}, "collisions": nc,
               "octets": {n: os.path.getsize(os.path.join(SORTIE, n)) for n in ("chateau.glb", "chateau_loin.glb")}}
    with open(os.path.join(TRAVAIL, "rapport.json"), "w") as f:
        json.dump(rapport, f, ensure_ascii=False, indent=1)
    dit("FINI", json.dumps(rapport, ensure_ascii=False))


main()
