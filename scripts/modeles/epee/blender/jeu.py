"""Version jeu : épée allégée, une seule matière, textures cuites depuis la sculpture.

Usage : blender --background <épée construite .blend> --python jeu.py -- <dossier de travail> <dossier des .glb> [epee ou epee_loin : une seule version]
Écrit epee.glb (12 000 triangles au plus, 2048 px) et epee_loin.glb (1 500 au plus, 1024 px).
Textures : couleur, relief, occlusion + rugosité + métal (rouge, vert, bleu), émission du cœur de l'ambre.
"""
import os
import sys
import time

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import matieres  # noqa: E402
from atelier import objet  # noqa: E402
from cotes import AMBRE, FEUILLES, PANNEAU, PX, pt, z  # noqa: E402
from feuilles import limbe  # noqa: E402
from lame import demi_epaisseur  # noqa: E402
from panneau import demi_largeur  # noqa: E402

F = np.float32
ARG = sys.argv[sys.argv.index("--") + 1:]
TRAVAIL, SORTIE = (os.path.abspath(a) for a in ARG[:2])
PIECES = {"lame": "epee_lame", "panneau_avant": "epee_panneau_avant", "panneau_arriere": "epee_panneau_arriere", "bois": "epee_bois", "poignee": "epee_poignee", "griffes": "epee_griffes"}
# triangles par pièce ; les feuilles et l'ambre sont construites exprès, en (anneaux) et (méridiens, parallèles)
VERSIONS = {"epee": {"lame": 2200, "panneau_avant": 900, "panneau_arriere": 650, "bois": 5000, "poignee": 1000, "griffes": 750, "feuilles": 7, "ambre": (20, 11), "taille": 2048, "max": 12000},
            "epee_loin": {"lame": 390, "panneau_avant": 50, "panneau_arriere": 50, "bois": 610, "poignee": 100, "griffes": 110, "feuilles": 3, "ambre": (8, 5), "taille": 1024, "max": 1500}}
if len(ARG) > 2:
    VERSIONS_VOULUES = {ARG[2]: VERSIONS[ARG[2]]}
else:
    VERSIONS_VOULUES = VERSIONS
DENSITE = {"lame": 1.0, "panneau_avant": 1.6, "panneau_arriere": 1.5, "bois": 1.0, "poignee": 1.1, "griffes": 1.05, "feuilles": 1.25, "ambre": 1.25}
PORTEE = {"epee": {"feuilles": .0030, "bois": .0035, "lame": .0025}, "epee_loin": {"feuilles": .0045, "bois": .0065, "lame": .0050, "poignee": .0055, "griffes": .0050, "ambre": .0060}}  # décollement des rayons de cuisson, en mètres
ANGLE = {"lame": 55, "bois": 78, "griffes": 78}  # dépliage : angle au-delà duquel une pièce se découpe
COUPES = {"lame": 268, "panneau_avant": 366, "panneau_arriere": 366}  # lignes où une longue pièce se coupe en deux dans la texture : sans cela, elle impose son échelle à tout le reste
sc, T0 = bpy.context.scene, time.time()


def dit(*a):
    print("JEU %5.0f s" % (time.time() - T0), *a, flush=True)


def choisit(objs, actif):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = actif


def triangles(me):
    return int(sum(len(p.vertices) - 2 for p in me.polygons)) if len(me.polygons) < 2e5 else len(me.loops) - 2 * len(me.polygons)


def allege(me, cible, nom):
    """Copie réduite à « cible » triangles."""
    o = bpy.data.objects.new(nom, me)
    col.objects.link(o)
    d = o.modifiers.new("d", "DECIMATE")
    d.ratio, d.use_collapse_triangulate = min(1, cible / triangles(me)), True
    r = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    for a in [a.name for a in r.attributes if a.name in ("fin", "large", "relief", "veine", "bord", "fil_u", "fil_v", "fil_s", "couture")]:
        r.attributes.remove(r.attributes[a])
    r.name = nom
    return r


def cache(mailles):
    """Retire les faces qu'aucun regard extérieur n'atteint (logement du panneau, bois dans le cuir, dos des griffes)."""
    al = np.random.default_rng(2)
    d = al.normal(size=(72, 3))
    d /= np.linalg.norm(d, axis=1)[:, None]
    d = [Vector(v) for v in d]
    P, T = [], []
    for me in mailles.values():
        v = np.empty(len(me.vertices) * 3, F)
        me.vertices.foreach_get("co", v)
        b = len(P)
        P += [tuple(q) for q in v.reshape(-1, 3).tolist()]
        T += [tuple(b + i for i in p.vertices) for p in me.polygons]
    arbre = BVHTree.FromPolygons(P, T)
    for nom, me in mailles.items():
        bm = bmesh.new()
        bm.from_mesh(me)
        vus = set()
        for f in bm.faces:
            c = f.calc_center_median()
            for q in (c, *(c.lerp(v.co, .7) for v in f.verts)):
                o = q + f.normal * .0002
                if any(k.dot(f.normal) > .05 and arbre.ray_cast(o, k)[0] is None for k in d):
                    vus.add(f)
                    break
        garde = vus if nom == "lame" else vus | {g for f in vus for v in f.verts for g in v.link_faces}  # (lame : le fond des logements part en entier)
        n = len(bm.faces)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in garde], context="FACES")
        bm.to_mesh(me)
        bm.free()
        dit("visible", nom, len(me.polygons), "/", n)


def feuilles_basses(m):
    """Limbe à quatre lignes : deux bords, nervure dessus, nervure dessous. Même contour que la feuille sculptée."""
    pts, tri = [], []
    for i, f in enumerate(FEUILLES.values()):
        a = limbe(*f, graine=i, n=3, m=41)[0][:, ::-1]  # anneaux : dessus (3), dessous (3) à l'envers
        k = np.unique(np.round(np.linspace(0, 1, m) ** .9 * 40).astype(int))
        a = a[k]
        g, c, dr, b = (a[:, 0] + a[:, 5]) / 2, a[:, 1], (a[:, 2] + a[:, 3]) / 2, a[:, 4]
        e = len(pts)
        for j in range(1, len(k) - 1):
            pts += [g[j], c[j], dr[j], b[j]] if m > 3 else [g[j], (c[j] + b[j]) / 2 + (c[j] - b[j]) * .6, dr[j], (c[j] + b[j]) / 2 - (c[j] - b[j]) * .6]
        pts += [a[0].mean(0), a[-1].mean(0)]
        n, p0, p1 = len(k) - 2, e + 4 * (len(k) - 2), e + 4 * (len(k) - 2) + 1
        for q in range(4):
            r = (q + 1) % 4
            tri += [(p0, e + r, e + q), (p1, e + 4 * (n - 1) + q, e + 4 * (n - 1) + r)]
            for j in range(n - 1):
                u, v = e + 4 * j, e + 4 * (j + 1)
                tri += [(u + q, u + r, v + r), (u + q, v + r, v + q)]
    return maille("feuilles", pts, tri)


def ambre_bas(n, m):
    x0, y0, r = AMBRE
    la, lo = np.linspace(-np.pi / 2, np.pi / 2, m)[1:-1], np.linspace(0, 2 * np.pi, n, endpoint=False)
    r = r / np.cos(np.pi / n) ** .5  # facettes à cheval sur la sphère
    pts = [pt(x0, y0) + r / PX * np.array([np.cos(a) * np.cos(o), np.cos(a) * np.sin(o), np.sin(a)]) for a in la for o in lo]
    pts += [pt(x0, y0) - [0, 0, r / PX], pt(x0, y0) + [0, 0, r / PX]]
    k, tri = len(la), []
    for j in range(n):
        s = (j + 1) % n
        tri += [(n * k, s, j), (n * k + 1, (k - 1) * n + j, (k - 1) * n + s)]
        for i in range(k - 1):
            tri += [(i * n + j, i * n + s, (i + 1) * n + s), (i * n + j, (i + 1) * n + s, (i + 1) * n + j)]
    return maille("ambre", pts, tri)


def manche_bas(me, n=8, k=6):
    """Poignée lointaine : un tube fermé au rayon de la poignée sculptée (l'allègement seul y fait des trous)."""
    v = np.empty(len(me.vertices) * 3, F)
    me.vertices.foreach_get("co", v)
    v = v.reshape(-1, 3)
    lo, pts, tri = np.linspace(0, 2 * np.pi, n, endpoint=False), [], []
    hs = np.linspace(v[:, 2].min(), v[:, 2].max(), k)
    for h in hs:
        a = np.abs(v[v[:, 2] - h < .012][:, :2]) if h == hs[0] else np.abs(v[np.abs(v[:, 2] - h) < .012][:, :2])
        rx, ry = np.percentile(a[:, 0], 99), np.percentile(a[:, 1], 99)
        pts += [(rx * 1.03 * np.cos(t), ry * 1.03 * np.sin(t), h) for t in lo]
    for i in range(k - 1):
        for j in range(n):
            q = (j + 1) % n
            tri += [(i * n + j, i * n + q, (i + 1) * n + q), (i * n + j, (i + 1) * n + q, (i + 1) * n + j)]
    return maille("poignee", pts, tri)


def panneau_bas(s):
    """Panneau lointain : une plaque plate, un peu plus large que son logement pour n'y laisser aucun jour."""
    P = PANNEAU
    y = np.array([P["haut"] + .6, P["haut"] + 7, P["haut"] + 16, P["epaules"], 366, P["bas_droit"], P["bas"] - 8, P["bas"] - .6])
    w, t = demi_largeur(y, jeu=-1.1), demi_epaisseur(y) - P["creux"] + .7
    pts = [(c * a / PX, s * e / PX, float(z(b))) for a, b, e in zip(w, y, t) for c in (-1, 1)]
    tri = []
    for i in range(len(y) - 1):
        q = [(2 * i, 2 * i + 2, 2 * i + 3), (2 * i, 2 * i + 3, 2 * i + 1)]
        tri += q if s < 0 else [t[::-1] for t in q]
    me = bpy.data.meshes.new("panneau")
    me.from_pydata(pts, [], tri)
    return me


def maille(nom, pts, tri):
    me = bpy.data.meshes.new(nom)
    me.from_pydata([tuple(map(float, p)) for p in pts], [], tri)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    return me


def deplie(objs):
    """Dépliage commun aux pièces ; les arêtes vives suivent les coutures."""
    L = list(objs.values())
    for nom, o in objs.items():
        if nom in COUPES:
            bm = bmesh.new()
            bm.from_mesh(o.data)
            bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=pt(0, COUPES[nom]), plane_no=(0, 0, 1), dist=1e-5)
            bmesh.ops.triangulate(bm, faces=bm.faces)
            bm.to_mesh(o.data)
            bm.free()
        choisit([o], o)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=np.radians(ANGLE.get(nom, 64)), island_margin=.001, area_weight=.3)
        bpy.ops.object.mode_set(mode="OBJECT")
    choisit(L, L[0])
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    for nom, o in objs.items():
        uv = o.data.uv_layers.active.uv
        v = np.empty(len(uv) * 2, F)
        uv.foreach_get("vector", v)
        v *= F(DENSITE[nom])
        if nom in COUPES:
            haut = np.repeat([p.center.z > pt(0, COUPES[nom])[2] for p in o.data.polygons], 3)
            v.reshape(-1, 2)[haut] += 20
        uv.foreach_set("vector", v)
    choisit(L, L[0])
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method="FRACTION", margin=.0022, shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")
    aire = 0
    for o in L:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        uv = bm.loops.layers.uv.active
        for e in bm.edges:
            e.smooth = True
            if len(e.link_loops) == 2 and e.calc_face_angle(0) > np.radians(48):
                a, b = e.link_loops
                e.smooth = (a[uv].uv - b.link_loop_next[uv].uv).length < 1e-5 and (a.link_loop_next[uv].uv - b[uv].uv).length < 1e-5
        for f in bm.faces:
            f.smooth = True
            a, b, c = (q[uv].uv for q in f.loops)
            aire += abs((b - a).cross(c - a)) / 2
        bm.to_mesh(o.data)
        bm.free()
    dit(f"dépliage : {aire:.0%} de la texture occupée")


def ambre_opaque():
    """L'ambre du jeu ne laisse rien passer : couleur de miel et voiles en surface, cœur lumineux en légère émission."""
    N = matieres.Noeuds("MAT_ambre_opaque")
    q = N.n("ShaderNodeVectorMath", {0: N.objet(), 1: tuple(pt(AMBRE[0], AMBRE[1]))}, operation="SUBTRACT").outputs[0]
    voile = N.plage(N.bruit(q, 62, 4, .62, 1.6), .42, .74)
    fond = N.plage(N.bruit(N.echelle(q, (.6, .6, .6)), 62, 3, .6, 1.6), .40, .70)  # les mêmes voiles, vus plus en profondeur
    bas = N.plage(N.n("ShaderNodeSeparateXYZ", {0: q}).outputs[2], .024, -.020)
    v = N.m("ADD", N.m("MULTIPLY", voile, .35), N.m("ADD", N.m("MULTIPLY", fond, .30), N.m("MULTIPLY", bas, .40)), borne=True)
    c = N.degrade(v, (.10, (.200, .038, .003)), (.45, (.480, .135, .010)), (.85, (.860, .400, .040)))
    em = N.degrade(v, (.20, (.030, .004, .0)), (.60, (.300, .070, .003)), (.95, (.800, .330, .030)))
    return N.fin(Base_Color=c, Roughness=.10, Emission_Color=em, Emission_Strength=1.0)


def variante(mt, quoi):
    """La même matière, qui émet sa couleur, ses masques ou sa lumière au lieu de réagir au studio."""
    v = mt.copy()
    t = v.node_tree
    p = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
    s = next(n for n in t.nodes if n.type == "OUTPUT_MATERIAL")
    e = t.nodes.new("ShaderNodeEmission")

    def relie(nom, vers):
        i = p.inputs[nom]
        if i.is_linked:
            t.links.new(i.links[0].from_socket, vers)
        else:
            vers.default_value = i.default_value
    if quoi == "masques":
        c = t.nodes.new("ShaderNodeCombineColor")
        relie("Roughness", c.inputs[1])
        relie("Metallic", c.inputs[2])
        t.links.new(c.outputs[0], e.inputs["Color"])
    elif quoi == "ombre":
        ao = t.nodes.new("ShaderNodeAmbientOcclusion")
        ao.samples, ao.only_local, ao.inputs["Distance"].default_value = 16, True, .022
        t.links.new(ao.outputs["AO"], e.inputs["Color"])
    else:
        relie({"couleur": "Base Color", "lumiere": "Emission Color"}[quoi], e.inputs["Color"])
    t.links.new(e.outputs[0], s.inputs["Surface"])
    for l in list(s.inputs["Volume"].links):
        t.links.remove(l)
    return v


def image(nom, taille, fond, couleur):
    im = bpy.data.images.new(nom, taille, taille, alpha=False)
    im.colorspace_settings.name = "sRGB" if couleur else "Non-Color"
    im.pixels.foreach_set(np.tile(np.array([*fond, 1], F), taille * taille))
    return im


def toiles(taille):
    return {"couleur": image("epee_couleur", taille, (.35, .24, .15), True), "masques": image("epee_masques", taille, (1, .6, 0), False),
            "relief": image("epee_relief", taille, (.5, .5, 1), False), "lumiere": image("epee_lumiere", taille, (0, 0, 0), True),
            "ombre": image("epee_ombre", taille, (1, 1, 1), False)}


def bouche(ims):
    """Répare les texels ratés, depuis leurs voisins, et range l'occlusion dans le rouge des masques.

    Deux ratés : un rayon sans réponse laisse du noir pur ; au bord d'une pièce mince, il touche l'envers et le relief pointe à l'opposé."""
    P = {}
    for k, im in ims.items():
        P[k] = np.empty(len(im.pixels), F)
        im.pixels.foreach_get(P[k])
        P[k] = P[k].reshape(im.size[1], im.size[0], 4)
    vide = P["couleur"][..., :3].max(2) < 1e-4
    envers = P["relief"][..., 2] < .60
    for trou, noms in ((vide, list(P)), (vide | envers, ["relief", "ombre"])):
        trou = trou.copy()
        for _ in range(60):
            if not trou.any():
                break
            som, nb = {k: np.zeros_like(P[k]) for k in noms}, np.zeros(trou.shape, F)
            for a, d in ((0, 1), (0, -1), (1, 1), (1, -1)):
                bon = np.roll(~trou, d, a)
                nb += bon
                for k in noms:
                    som[k] += np.roll(P[k], d, a) * bon[..., None]
            ici = trou & (nb > 0)
            for k in noms:
                P[k][ici] = som[k][ici] / nb[ici][:, None]
            trou &= ~ici
    P["masques"][..., 0] = P.pop("ombre")[..., 0]
    bpy.data.images.remove(ims.pop("ombre"))
    for k, im in ims.items():
        im.pixels.foreach_set(P[k].ravel())
    return vide.mean(), envers.mean()


def cuit(nom, o, ims, hauts, voisins, portee):
    """Cuit une pièce dans les textures communes. Les voisins, allégés, ne servent qu'à l'occlusion.

    L'épée allégée, qui doit rester visible pour la cuisson, frôle la sculpture et lui ferait de l'ombre : l'occlusion ne compte donc
    que l'objet lui-même (only_local), une copie de la sculpture à laquelle ses voisins sont joints."""
    bk = sc.render.bake
    bk.use_selected_to_active, bk.use_cage, bk.use_clear = True, True, False
    bk.margin, bk.margin_type, bk.normal_space = 4, "EXTEND", "TANGENT"
    sc.cycles.use_denoising, sc.cycles.use_adaptive_sampling = False, False
    origine = {h.name: h.data.materials[0] for h in hauts}
    variantes = {(m.name, q): variante(m, q) for m in set(origine.values()) for q in ims if q != "relief"}
    for v in variantes.values():
        v.cycles.emission_sampling = "NONE"  # ces faces n'éclairent rien : inutile d'en faire des lampes
    cible = bpy.data.materials.new("cuisson")
    cible.use_nodes = True
    n = cible.node_tree.nodes.new("ShaderNodeTexImage")
    cible.node_tree.nodes.active = n
    o.data.materials.clear()
    o.data.materials.append(cible)
    for quoi, im in ims.items():
        if quoi == "lumiere" and nom != "ambre":
            continue
        n.image = im
        for h in hauts:
            h.data.materials[0] = origine[h.name] if quoi == "relief" else variantes[origine[h.name].name, quoi]
        source = hauts
        for h in hauts:
            h.hide_render = False
        if quoi == "ombre":
            copies = []
            for h in [*hauts, *voisins]:
                c = h.copy()
                c.data = h.data.copy()
                col.objects.link(c)
                c.hide_render = False
                c.data.materials.clear()
                c.data.materials.append(variantes[origine[hauts[0].name].name, "ombre"])
                copies.append(c)
            choisit(copies, copies[0])
            bpy.ops.object.join()
            source = [copies[0]]
            for h in hauts:
                h.hide_render = True
        o.hide_render = False
        sc.cycles.samples = {"couleur": 10, "masques": 14, "relief": 10, "lumiere": 10, "ombre": 14}[quoi]
        choisit([*source, o], o)
        bpy.ops.object.bake(type="NORMAL" if quoi == "relief" else "EMIT", use_selected_to_active=True, use_cage=True, use_clear=False, cage_extrusion=portee, max_ray_distance=.03, margin=4)
        if quoi == "ombre":
            me = source[0].data
            bpy.data.objects.remove(source[0])
            bpy.data.meshes.remove(me)
    for h in hauts:
        h.data.materials[0] = origine[h.name]
    for v in variantes.values():
        bpy.data.materials.remove(v)
    bpy.data.materials.remove(cible)
    o.hide_render = True


def matiere_finale(ims, nom):
    mt = bpy.data.materials.new(nom)
    mt.use_nodes = True
    t = mt.node_tree
    p = t.nodes["Principled BSDF"]
    tex = {}
    for k, im in ims.items():
        tex[k] = t.nodes.new("ShaderNodeTexImage")
        tex[k].image = im
    sep, nm = t.nodes.new("ShaderNodeSeparateColor"), t.nodes.new("ShaderNodeNormalMap")
    g = bpy.data.node_groups.get("glTF Material Output") or bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
    if not g.interface.items_tree:
        g.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    occ = t.nodes.new("ShaderNodeGroup")
    occ.node_tree = g
    for a, b in ((tex["couleur"].outputs[0], p.inputs["Base Color"]), (tex["masques"].outputs[0], sep.inputs[0]), (sep.outputs[0], occ.inputs[0]), (sep.outputs[1], p.inputs["Roughness"]),
                 (sep.outputs[2], p.inputs["Metallic"]), (tex["relief"].outputs[0], nm.inputs["Color"]), (nm.outputs[0], p.inputs["Normal"]), (tex["lumiere"].outputs[0], p.inputs["Emission Color"])):
        t.links.new(a, b)
    p.inputs["Emission Strength"].default_value = 1.0
    mt.use_backface_culling = True
    return mt


os.makedirs(TRAVAIL, exist_ok=True)
bpy.context.preferences.edit.use_global_undo = False
matieres.pose_tout()
bpy.data.objects.remove(bpy.data.objects["epee_inclusions"])
p = bpy.context.preferences.addons["cycles"].preferences
p.compute_device_type = "METAL"
p.get_devices()
for d in p.devices:
    d.use = True
sc.cycles.device = "GPU"
col = bpy.data.collections.new("EPEE_JEU")
bpy.data.collections["EPEE"].children.link(col)
HD = [o for o in bpy.data.collections["EPEE_HD"].objects if o.type == "MESH"]
bpy.data.objects["epee_ambre"].data.materials[0] = ambre_opaque()
HAUTS = {n: [h] for n, h in PIECES.items()}
HAUTS["feuilles"], HAUTS["ambre"] = [h.name for h in HD if h.name.startswith("epee_feuille")], ["epee_ambre"]
moyens = {}
for nom, h in PIECES.items():
    moyens[nom] = allege(bpy.data.objects[h].data, 9 * VERSIONS["epee"][nom], "moyen_" + nom)
    dit("allégé", nom, triangles(moyens[nom]))
moyens["ambre"] = ambre_bas(32, 17)
cache(moyens)
# la sculpture entière ne tient pas en mémoire avec la cuisson : chaque pièce attend son tour dans un fichier
for nom, noms in HAUTS.items():
    bpy.data.libraries.write(os.path.join(TRAVAIL, f"haut_{nom}.blend"), {bpy.data.objects[h] for h in noms})
for h in HD:
    bpy.data.objects.remove(h)
VOISINS = {n: bpy.data.objects.new("voisin_" + n, m) for n, m in {**moyens, "feuilles": feuilles_basses(7)}.items()}
for o in VOISINS.values():
    col.objects.link(o)
    o.hide_render = True
bpy.data.orphans_purge(do_recursive=True)
moyens.pop("ambre")

BAS, TOILES = {}, {}
for version, V in VERSIONS_VOULUES.items():
    mailles = {n: allege(m, V[n], f"{version}_{n}") for n, m in moyens.items()}
    mailles["feuilles"], mailles["ambre"] = feuilles_basses(V["feuilles"]), ambre_bas(*V["ambre"])
    if version == "epee_loin":
        mailles.update(poignee=manche_bas(moyens["poignee"]), panneau_avant=panneau_bas(-1), panneau_arriere=panneau_bas(1))
    objs = BAS[version] = {}
    for n, me in mailles.items():
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        bmesh.ops.dissolve_degenerate(bm, dist=1e-6, edges=bm.edges)
        bm.to_mesh(me)
        bm.free()
        objs[n] = bpy.data.objects.new(f"{version}_{n}", me)
        objs[n].hide_render = True
        col.objects.link(objs[n])
    dit(version, {n: triangles(o.data) for n, o in objs.items()})
    deplie(objs)
    n = sum(triangles(o.data) for o in objs.values())  # (les coupes du dépliage ajoutent des triangles)
    assert n <= V["max"], (version, n)
    TOILES[version] = toiles(V["taille"])
    for im in TOILES[version].values():
        im.use_fake_user = True

for nom, noms in HAUTS.items():
    chemin = os.path.join(TRAVAIL, f"haut_{nom}.blend")
    with bpy.data.libraries.load(chemin) as (_, d):
        d.objects = noms
    hauts = list(d.objects)
    for h in hauts:
        col.objects.link(h)
    for version in VERSIONS_VOULUES:
        cuit(nom, BAS[version][nom], TOILES[version], hauts, [v for n, v in VOISINS.items() if n != nom], PORTEE[version].get(nom, .002 if version == "epee" else .003))
        dit("cuit", nom, version)
    for h in hauts:
        bpy.data.objects.remove(h)
    bpy.data.orphans_purge(do_recursive=True)
    os.remove(chemin)

for version, V in VERSIONS_VOULUES.items():
    ims = TOILES[version]
    dit(version, "texels réparés : sans réponse {:.2%}, envers {:.2%}".format(*bouche(ims)))
    for im in ims.values():
        im.use_fake_user = False
        im.update()
    ims["lumiere"].scale(V["taille"] // 2, V["taille"] // 2)
    for im in ims.values():
        im.pack()
    mt = matiere_finale(ims, "MAT_" + version)
    L = list(BAS[version].values())
    for o in L:
        o.hide_render = False
        o.data.materials.clear()
        o.data.materials.append(mt)
    choisit(L, L[0])
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = version
    n = triangles(o.data)
    assert n <= V["max"], (version, n)
    choisit([o], o)
    chemin = os.path.join(SORTIE, version + ".glb")
    bpy.ops.export_scene.gltf(filepath=chemin, export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_image_format="WEBP", export_image_quality=90, export_animations=False)
    o.hide_render = True
    dit("EXPORTÉ", version, n, "triangles", round(os.path.getsize(chemin) / 1e6, 2), "Mo")
for o in VOISINS.values():
    bpy.data.objects.remove(o)
# fichier de travail : les versions jeu seules, sans la sculpture
bpy.data.orphans_purge(do_recursive=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(TRAVAIL, "epee_05_jeu.blend"), compress=True)
dit("FINI")
