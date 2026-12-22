"""Golem, version jeu : pierre et mousse allégées à textures cuites, plantes colorées par sommet, silhouette lointaine.

Usage : blender --background etape6/golem_06_vegetation.blend --python jeu.py -- <dossier de travail>
rig.py pose ensuite le squelette et écrit le .glb, qui porte trois maillages : golem_corps (couleur, relief, masques), golem_plantes (COLOR_0 en sRVB, comme les
modèles du jeu) et golem_loin (silhouette : vue lointaine et ombre portée). Masques : R rune, V halo, B occlusion.
"""
import os
import sys
import time

import bmesh
import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atelier as at  # noqa: E402
import champ  # noqa: E402
from matieres import hexa  # noqa: E402

F = np.float32
SORTIE = os.path.abspath(sys.argv[sys.argv.index("--") + 1])
TAILLE = 4096  # cuisson ; réduit à l'export
BUDGET_PIERRE, BUDGET_MOUSSE, BUDGET_LOIN = 56000, 13000, 9000
FIXES = {"ROC_visage": 4200, "ROC_crane": 2600, "ROC_nez": 500}
os.makedirs(SORTIE, exist_ok=True)
sc = bpy.context.scene
T0 = time.time()


def dit(*a):
    print("JEU %5.0f s" % (time.time() - T0), *a, flush=True)


def choisit(objs, actif):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = actif


def lit(me, nom, n=1, dom="vertices"):
    cle = {1: "value", 3: "vector", 4: "color"}[n]
    v = np.empty(len(getattr(me, dom)) * n, F)
    me.attributes[nom].data.foreach_get(cle, v)
    return v if n == 1 else v.reshape(-1, n)


def points(me, mat=None):
    p = np.empty(len(me.vertices) * 3, F)
    me.vertices.foreach_get("co", p)
    p = p.reshape(-1, 3)
    if mat is not None:
        m = np.array(mat, F)
        p = p @ m[:3, :3].T + m[:3, 3]
    return p


def evalue(o):
    """Maillage évalué, instances réalisées : (points du monde, triangles, normales des faces, attributs, matériaux)."""
    for md in o.modifiers:
        if md.type == "NODES":
            t = md.node_group
            s = next(n for n in t.nodes if n.type == "GROUP_OUTPUT")
            l = s.inputs[0].links[0].from_socket
            re = t.nodes.new("GeometryNodeRealizeInstances")
            t.links.new(l, re.inputs[0])
            t.links.new(re.outputs[0], s.inputs[0])
    bpy.context.view_layer.update()
    return bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))


def allege(me, cible):
    """Décimation par effondrement d'arêtes jusqu'à `cible` triangles."""
    o = bpy.data.objects.new("tmp", me)
    sc.collection.objects.link(o)
    n = sum(len(p.vertices) - 2 for p in me.polygons)
    if n > cible:
        d = o.modifiers.new("d", "DECIMATE")
        d.ratio, d.use_collapse_triangulate = cible / n, True
    else:
        o.modifiers.new("t", "TRIANGULATE")
    bpy.context.view_layer.update()
    r = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    return r


def retire(me, garde):
    """Ne garde que les faces retenues par garde(indices des sommets de chaque face)."""
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not garde([v.index for v in f.verts])], context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(me)
    bm.free()


# ---- matériaux de cuisson : la sortie devient une émission de la couleur, puis des masques ---------------------
def sortie_de(m):
    return next(n for n in m.node_tree.nodes if n.type == "OUTPUT_MATERIAL" and n.is_active_output)


def prepare(m):
    """Pour un matériau du golem HD : renvoie la fonction qui branche « couleur », « masques » ou l'original."""
    m.cycles.emission_sampling = "NONE"  # sinon chaque triangle devient une lampe : cuisson cent fois plus lente
    t = m.node_tree
    b = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
    s = sortie_de(m)
    orig = s.inputs[0].links[0].from_socket
    for n in t.nodes:
        if n.type == "ATTRIBUTE" and n.attribute_type == "INSTANCER":
            n.attribute_type = "GEOMETRY"
    ec, em = t.nodes.new("ShaderNodeEmission"), t.nodes.new("ShaderNodeEmission")
    e = b.inputs["Base Color"]
    if e.links:
        t.links.new(e.links[0].from_socket, ec.inputs[0])
    else:
        ec.inputs[0].default_value = e.default_value
    co = t.nodes.new("ShaderNodeCombineColor")
    if m.name.startswith("MAT_roche"):
        a = t.nodes.new("ShaderNodeAttribute")
        a.attribute_name = "masques"
        sp = t.nodes.new("ShaderNodeSeparateColor")
        t.links.new(a.outputs["Color"], sp.inputs[0])
        t.links.new(sp.outputs[2], co.inputs[0])
        t.links.new(a.outputs["Alpha"], co.inputs[1])
    elif m.name.startswith("MAT_oeil"):
        a = t.nodes.new("ShaderNodeAttribute")
        a.attribute_name = "coeur"
        mr = t.nodes.new("ShaderNodeMapRange")
        t.links.new(a.outputs["Fac"], mr.inputs[0])
        mr.inputs[3].default_value, mr.inputs[4].default_value = .6, 1
        t.links.new(mr.outputs[0], co.inputs[0])
        co.inputs[1].default_value = 1
    t.links.new(co.outputs[0], em.inputs[0])

    def branche(quoi):
        t.links.new({"couleur": ec.outputs[0], "masques": em.outputs[0], "relief": orig}[quoi], s.inputs[0])
    return branche


def image(nom, couleur, fond):
    i = bpy.data.images.new(nom, TAILLE, TAILLE, alpha=True, float_buffer=False)
    i.colorspace_settings.name = "sRGB" if couleur else "Non-Color"
    i.generated_color = (*fond, 0)
    return i


def combles(im, taille, chemin):
    """Réduit l'image, remplit le vide entre les îlots de proche en proche (mip-maps sans liseré) et l'enregistre."""
    v = np.empty(TAILLE * TAILLE * 4, F)
    im.pixels.foreach_get(v)
    v = v.reshape(TAILLE, TAILLE, 4)
    k = TAILLE // taille
    a = (v[..., 3:] > .5).astype(F)
    c = (v[..., :3] * a).reshape(taille, k, taille, k, 3).sum((1, 3))
    w = a.reshape(taille, k, taille, k, 1).sum((1, 3))
    pyr = [(c, w)]
    while pyr[-1][0].shape[0] > 4:
        c, w = pyr[-1]
        n = c.shape[0] // 2
        pyr.append((c.reshape(n, 2, n, 2, 3).sum((1, 3)), w.reshape(n, 2, n, 2, 1).sum((1, 3))))
    bas = pyr[-1][0] / np.maximum(pyr[-1][1], 1e-6)
    for c, w in pyr[-2::-1]:
        haut = bas.repeat(2, 0).repeat(2, 1)
        bas = np.where(w > 0, c / np.maximum(w, 1e-6), haut)
    r = bpy.data.images.new(os.path.basename(chemin)[:-4], taille, taille, alpha=False)
    r.colorspace_settings.name = im.colorspace_settings.name
    r.pixels.foreach_set(np.concatenate([bas, np.ones((taille, taille, 1), F)], 2).ravel())
    r.filepath_raw, r.file_format = chemin, "PNG"
    r.save()
    return bas


# ---- 1. allègement ------------------------------------------------------------------------------------------------
cps = champ.corps(at.CALAGE)
hd = {o.name: o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith(("ROC_", "OEIL_", "NOYAU", "MOUSSE_coque", "ECLAT_"))}
roc = [n for n in hd if n.startswith("ROC_")]
for o in hd.values():  # la sculpture sort d'OpenVDB faces vers l'intérieur : sans effet sous Cycles, invisible en jeu
    me = o.data
    c, nf, ar = (np.empty(len(me.polygons) * k, F) for k in (3, 3, 1))
    me.polygons.foreach_get("center", c), me.polygons.foreach_get("normal", nf), me.polygons.foreach_get("area", ar)
    if ((c * nf).reshape(-1, 3).sum(1) * ar).sum() < 0:  # volume signé
        me.flip_normals()
jeu = bpy.data.collections.new("GOLEM_JEU")
sc.collection.children.link(jeu)
aires = {n: sum(p.area for p in hd[n].data.polygons) for n in roc}
tot = sum(a for n, a in aires.items() if n not in FIXES)
reste = BUDGET_PIERRE - sum(FIXES.values())
bas, source = [], {}


def ajoute(nom, me, o, src):
    b = bpy.data.objects.new("BAS_" + nom, me)
    b.matrix_world = o.matrix_world.copy()
    jeu.objects.link(b)
    bas.append(b)
    source[b.name] = src


for n in roc:
    me = allege(hd[n].data.copy(), FIXES.get(n) or max(140, int(reste * aires[n] / tot)))
    d = champ.distances(cps, points(me, hd[n].matrix_world), sauf=n[4:])
    retire(me, lambda f: min(d[i] for i in f) > -.05 or max(d[i] for i in f) > -.02)  # faces noyées dans un voisin
    ajoute(n, me, hd[n], [hd[n]])
n = "NOYAU_sombre"
ajoute(n, allege(hd[n].data.copy(), 2600), hd[n], [hd[n]])
for n in ("OEIL_D", "OEIL_G"):
    ajoute(n, allege(hd[n].data.copy(), 999), hd[n], [hd[n]])
ecl = [o for n, o in hd.items() if n.startswith("ECLAT_")]
dit("pierre", sum(len(b.data.polygons) for b in bas), "triangles ; éclats", sum(len(o.data.polygons) for o in ecl))

# mousse : la coque seule devient le volume, les brins HD lui donnent couleur et relief
cq = hd["MOUSSE_coque"]
nue = cq.data.copy()
e = lit(nue, "pousse")
retire(nue, lambda f: max(e[i] for i in f) > .04)
brins = []
for nom in ("MOUSSE_velours", "MOUSSE_rameaux", "MOUSSE_frange"):
    o = bpy.data.objects[nom]
    me = evalue(o)
    r = bpy.data.objects.new("REEL_" + nom, me)
    sc.collection.objects.link(r)
    brins.append(r)
    dit(nom, len(me.polygons), "faces réalisées")
for md in list(cq.modifiers):
    cq.modifiers.remove(md)
ajoute("MOUSSE", allege(nue, BUDGET_MOUSSE), cq, [cq] + brins)
dit("mousse allégée")

# ---- 2. dépliage commun ---------------------------------------------------------------------------------------------
mj = bpy.data.materials.new("MAT_golem")
mj.use_nodes = True
noeuds = {}
for nom, coul, fond in (("couleur", True, (.1, .08, .06)), ("relief", False, (.5, .5, 1)), ("masques", False, (0, 0, 1)), ("occlusion", False, (1, 1, 1))):
    x = mj.node_tree.nodes.new("ShaderNodeTexImage")
    x.image = image("golem_" + nom, coul, fond)
    noeuds[nom] = x
for b in bas:
    b.data.materials.clear()
    b.data.materials.append(mj)
    b.data.polygons.foreach_set("material_index", np.zeros(len(b.data.polygons), np.int32))
    b.data.polygons.foreach_set("use_smooth", np.ones(len(b.data.polygons), bool))
    for a in [a.name for a in b.data.attributes if a.name in ("masques", "lieu", "pousse", "crete", "roux", "coeur")]:
        b.data.attributes.remove(b.data.attributes[a])
    b.data.uv_layers.new(name="UVMap")
    if b.name.startswith("BAS_ROC"):
        b.data.set_sharp_from_angle(angle=np.radians(58))


def deplie(me):
    """Six projections droites par bloc : les pierres sont presque convexes, chaque face du dé donne un grand îlot."""
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    uv = bm.loops.layers.uv.active or bm.loops.layers.uv.new("UVMap")
    nf = np.array([f.normal[:] for f in bm.faces])
    vois = [[g.index for a in f.edges for g in a.link_faces if g is not f] for f in bm.faces]
    li = nf.copy()
    for _ in range(4):  # normales lissées de proche en proche : les creux suivent leur entourage
        li = li + np.array([li[v].sum(0) if v else li[k] for k, v in enumerate(vois)])
        li /= np.maximum(np.linalg.norm(li, axis=1), 1e-9)[:, None]
    six = np.array([(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)], float)
    lab, pente = (li @ six.T).argmax(1), nf @ six.T
    for _ in range(6):  # vote des voisins, sauf pour une face qui se présenterait de dos ou trop de biais
        voix = np.zeros((len(lab), 6))
        for k, v in enumerate(vois):
            np.add.at(voix[k], lab[v], 1)
        voix[np.arange(len(lab)), lab] += 1.1
        voix[pente < .22] = -1
        lab = np.where(voix.max(1) > 0, voix.argmax(1), pente.argmax(1))
    cotes = [((0, 1, 0), (0, 0, 1)), ((0, -1, 0), (0, 0, 1)), ((-1, 0, 0), (0, 0, 1)), ((1, 0, 0), (0, 0, 1)), ((1, 0, 0), (0, 1, 0)), ((-1, 0, 0), (0, 1, 0))]
    vu, ilots = np.full(len(lab), -1), 0
    for k in range(len(lab)):
        if vu[k] >= 0:
            continue
        pile, vu[k] = [k], ilots
        while pile:
            for g in vois[pile.pop()]:
                if vu[g] < 0 and lab[g] == lab[k]:
                    vu[g] = ilots
                    pile.append(g)
        ilots += 1
    for f in bm.faces:
        a, b = cotes[lab[f.index]]
        for l in f.loops:  # chaque îlot à sa place, loin des autres : le rangement les distingue
            co = l.vert.co
            l[uv].uv = (co.x * a[0] + co.y * a[1] + co.z * a[2] + 10 * vu[f.index], co.x * b[0] + co.y * b[1] + co.z * b[2])
    bm.to_mesh(me)
    bm.free()
    return ilots


dit("îlots", sum(deplie(b.data) for b in bas))
for b in bas:  # le noyau, brun uni au fond des joints, ne mérite presque pas de texture
    if b.name == "BAS_NOYAU_sombre":
        for l in b.data.uv_layers[0].data:
            l.uv = (l.uv[0] * .1 + 900, l.uv[1] * .1)
choisit(bas, bas[0])
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.select_all(action="SELECT")
bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method="FRACTION", margin=.002, shape_method="CONVEX")
bpy.ops.object.mode_set(mode="OBJECT")
d = np.concatenate([np.array([l.uv[:] for l in b.data.uv_layers[0].data]) for b in bas])
dit("déplié : étendue", d.min(0).round(3), d.max(0).round(3))

# ---- 3. cuisson, dans une scène à part ----------------------------------------------------------------------------------
# Des blocs voisins se masqueraient l'un l'autre : on cuit ensemble ceux qui ne se touchent pas (coloration gloutonne).
branches = [prepare(m) for m in bpy.data.materials if m.use_nodes and any(n.type == "BSDF_PRINCIPLED" for n in m.node_tree.nodes) and m is not mj and m.name.startswith("MAT_")]


def fige(o, i):
    """Écrit dans le bloc HD ses coordonnées propres et son tirage : il pourra être fusionné avec d'autres."""
    me = o.data
    p = np.empty(len(me.vertices) * 3, F)
    me.vertices.foreach_get("co", p)
    me.attributes.new("bloc_co", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", p)
    me.attributes.new("bloc_alea", "FLOAT", "POINT").data.foreach_set("value", np.full(len(me.vertices), (i * .6180339887 + .31) % 1, F))


for i, n in enumerate(roc):
    fige(hd[n], i)
t = bpy.data.materials["MAT_roche"].node_tree
for typ, sort, att, res in (("OBJECT_INFO", "Random", "bloc_alea", "Fac"), ("TEX_COORD", "Object", "bloc_co", "Vector")):
    for x in [x for x in t.nodes if x.type == typ]:
        a = t.nodes.new("ShaderNodeAttribute")
        a.attribute_name = att
        for l in list(x.outputs[sort].links):
            t.links.new(a.outputs[res], l.to_socket)


def boite(o):
    p = points(o.data, o.matrix_world)
    return p.min(0) - .07, p.max(0) + .07


groupes = []
for b in sorted(bas, key=lambda b: -len(b.data.polygons)):
    a0, a1 = boite(b)
    if b.name in ("BAS_MOUSSE", "BAS_NOYAU_sombre"):
        groupes.append([(b, a0 - 99, a1 + 99)])
        continue
    for g in groupes:
        if all((a0 > c1).any() or (a1 < c0).any() for _, c0, c1 in g):
            g.append((b, a0, a1))
            break
    else:
        groupes.append([(b, a0, a1)])
dit(len(groupes), "groupes de cuisson")
four = bpy.data.scenes.new("cuisson")
bpy.context.window.scene = four
four.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"
prefs.get_devices()
for d in prefs.devices:
    d.use = True
four.cycles.device = "GPU"
four.cycles.use_denoising = False
four.cycles.use_auto_tile = False
four.world = bpy.data.worlds.new("cuisson")
bk = four.render.bake
bk.margin, bk.margin_type = 3, "EXTEND"
lots = []
for g in groupes:
    bs = [b for b, _, _ in g]
    src = [o for b in bs for o in source[b.name]]
    mou = bs[0].name == "BAS_MOUSSE"
    for b in bs:
        four.collection.objects.link(b)
    if len(bs) > 1:
        choisit(bs, bs[0])
        bpy.ops.object.join()
    four.collection.objects.unlink(bs[0])
    if len(src) > 1 and not mou:  # une seule source par lot : Cycles ouvre une session par objet source
        for o in src:
            four.collection.objects.link(o)
            o.hide_render = False
        choisit(src, src[0])
        bpy.ops.object.join()
        four.collection.objects.unlink(src[0])
        src = src[:1]
    lots.append((bs[0], src, mou))
for quoi in ("couleur", "masques", "relief"):
    for f in branches:
        f(quoi)
    four.cycles.samples = 4
    mj.node_tree.nodes.active = noeuds[quoi]
    for b, src, mou in lots:
        if mou and quoi == "relief":
            src = src[:1]  # les brins ont deux faces : leurs normales partent au hasard, la coque suffit
        for o in src + [b]:
            four.collection.objects.link(o)
            o.hide_render = False
        bpy.context.view_layer.update()
        choisit(src + [b], b)
        bpy.ops.object.bake(type="NORMAL" if quoi == "relief" else "EMIT", use_selected_to_active=True, use_clear=False,
                            cage_extrusion=.06 if mou else .025, max_ray_distance=.16 if mou else .06, margin=3)
        for o in src + [b]:
            four.collection.objects.unlink(o)
        dit("cuit", quoi, b.name, len(src))

# ---- 4. réunion, occlusion --------------------------------------------------------------------------------------------
bas = [b for b, _, _ in lots]
for b in bas:
    four.collection.objects.link(b)
choisit(bas, bas[0])
bpy.ops.object.join()
corps = bpy.context.view_layer.objects.active
corps.name = corps.data.name = "golem_corps"
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
corps.hide_render = False
choisit([corps], corps)
mj.node_tree.nodes.active = noeuds["occlusion"]
four.cycles.samples = 48
four.world.light_settings.distance = .45
bpy.ops.object.bake(type="AO", use_clear=False, margin=3)
dit("occlusion cuite")

combles(noeuds["couleur"].image, 4096, os.path.join(SORTIE, "golem_couleur.png"))
combles(noeuds["relief"].image, 2048, os.path.join(SORTIE, "golem_relief.png"))
mas = combles(noeuds["masques"].image, 2048, os.path.join(SORTIE, "golem_m0.png"))
occ = combles(noeuds["occlusion"].image, 2048, os.path.join(SORTIE, "golem_ao.png"))
mas[..., 2] = occ[..., 0]
im = bpy.data.images.new("golem_masques", 2048, 2048, alpha=False)
im.colorspace_settings.name = "Non-Color"
im.pixels.foreach_set(np.concatenate([mas, np.ones((2048, 2048, 1), F)], 2).ravel())
im.filepath_raw, im.file_format = os.path.join(SORTIE, "golem_masques.png"), "PNG"
im.save()

bpy.context.window.scene = sc
bpy.data.scenes.remove(four)  # sinon l'export écrit la pierre deux fois
# ---- 5. plantes : couleurs par sommet (valeurs sRVB, lues telles quelles par le toonMaterial) ---------------------------
rvb = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], F)
pl = lambda x, a, b: champ.lisse(a, b, x)[:, None]
RAMPES = {"MAT_mousse": ("#2E3A0E", "#75801C", "#B9B534", "#8A4E28"), "MAT_lierre": ("#33501A", "#4E6A20", "#78882E", "#7A3B22"), "MAT_fougere": ("#41621A", "#6F8C26", "#9CA836", None)}
UNIS = {"MAT_tige_fleur": "#4F6A24", "MAT_coquelicot": "#C8361E", "MAT_coeur_sombre": "#1C1414", "MAT_creme": "#E9DFC2", "MAT_coeur_jaune": "#D9A52A", "MAT_coeur_rose": "#C9707A", "MAT_campanule": "#6A5BC0", "MAT_tige_lierre": "#5A3222"}
P, N, C, T = [], [], [], []
k0 = 0


def verse(p, n, c, t, nom):
    global k0
    P.append(p), N.append(n), C.append(c), T.append(t + k0)
    k0 += len(p)
    dit("plantes", nom, len(t), "triangles")


def plante(o, cible=None):
    me = evalue(o)
    if cible:
        me = allege(me, cible)
    me.calc_loop_triangles()
    t = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get("vertices", t)
    mi = np.empty(len(me.loop_triangles), np.int32)
    me.loop_triangles.foreach_get("material_index", mi)
    t = t.reshape(-1, 3)
    p = points(me, o.matrix_world)
    n = np.empty(len(p) * 3, F)
    me.vertex_normals.foreach_get("vector", n)
    h = lit(me, "haut") if "haut" in me.attributes else np.ones(len(p), F)
    te = lit(me, "teinte") if "teinte" in me.attributes else np.full(len(p), .5, F)
    c = np.zeros((len(p), 3), F)
    for k, m in enumerate(me.materials):
        s = np.unique(t[mi == k])
        if not len(s) or m is None:
            continue
        nom = m.name.split(".")[0]
        if nom in UNIS:
            c[s] = rvb(UNIS[nom]) * (.82 + .18 * h[s])[:, None]
            continue
        b, mil, hau, roux = RAMPES[nom]
        x = rvb(b) + (rvb(mil) - rvb(b)) * pl(h[s], 0, .5)
        x = x + (rvb(hau) - x) * pl(h[s], .45, 1) * (np.minimum(te[s], 1) * .75 + .25)[:, None]
        if roux:
            x = np.where(te[s, None] > 1, x * .15 + rvb(roux) * .85, x)
        c[s] = x
    verse(p, n.reshape(-1, 3), c, t, o.name)


for o in [o for o in bpy.data.collections["GOLEM_HD_VEGETATION"].objects if o.name.startswith(("LIERRE_", "FOUGERE_", "FLEURS_"))]:
    if o.type == "CURVE":
        o.data.bevel_resolution, o.data.resolution_u = 0, 1
    plante(o, {"LIERRE_tiges": 3500, "LIERRE_feuilles": 17000, "FOUGERE_pied": 1800, "FLEURS_campanules": 4200, "FLEURS_cremes": 3000, "FLEURS_grappe_coude": 1800}.get(o.name))

# frange : brins d'un seul triangle, semés sur la mousse allégée, pour une silhouette duveteuse
r = np.random.default_rng(5)
me = corps.data
uvp = points(me)
mo = cq.data
pc = points(mo, cq.matrix_world)
nc = np.empty(len(pc) * 3, F)
mo.vertex_normals.foreach_get("vector", nc)
nc = nc.reshape(-1, 3)
e, cr, rx = lit(mo, "pousse"), lit(mo, "crete"), lit(mo, "roux")
poids = np.where(e > .3, 1 + 2.5 * (e < .95) + 1.5 * (cr > .6), 0)
ch = r.choice(len(pc), 11000, p=poids / poids.sum())
nn = nc[ch]
d = np.array([0, 0, -1.0]) - 0 * nn
d = d - (d * nn).sum(1)[:, None] * nn + .42 * nn + r.normal(0, .28, nn.shape)
d /= np.linalg.norm(d, axis=1)[:, None]
lat = np.cross(d, nn)
lat /= np.maximum(np.linalg.norm(lat, axis=1), 1e-6)[:, None]
lo = (r.uniform(.04, .085, len(ch)) * (1 + .7 * (e[ch] < .9)))[:, None]
la = r.uniform(.005, .009, len(ch))[:, None]
o = pc[ch] - nn * .006
tri = np.stack([o - lat * la, o + lat * la, o + d * lo], 1)
g = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
inv = (g * nn).sum(1) < 0
tri[inv] = tri[inv][:, [1, 0, 2]]
roux = (rx[ch] > .5) & (r.random(len(ch)) < .6)
pied = np.where(roux[:, None], rvb("#5E3318"), rvb("#4A5712"))
bout = np.where(roux[:, None], rvb("#9A5C30"), rvb("#8E9226") + (rvb("#B9B534") - rvb("#8E9226")) * r.random(len(ch))[:, None])
verse(tri.reshape(-1, 3).astype(F), np.repeat(nn, 3, 0), np.stack([pied, pied, bout], 1).reshape(-1, 3).astype(F), np.arange(len(ch) * 3).reshape(-1, 3), "brins")

P, N, C, T = np.concatenate(P), np.concatenate(N), np.concatenate(C), np.concatenate(T)
me = bpy.data.meshes.new("golem_plantes")
me.from_pydata(P.tolist(), [], T.tolist())
me.validate()
me.attributes.new("Color", "FLOAT_COLOR", "POINT").data.foreach_set("color", np.concatenate([C, np.ones((len(C), 1), F)], 1).ravel())
me.color_attributes.active_color_index = me.color_attributes.render_color_index = 0
me.polygons.foreach_set("use_smooth", np.ones(len(T), bool))
me.normals_split_custom_set_from_vertices(N.tolist())
mp = bpy.data.materials.new("MAT_golem_plantes")
me.materials.append(mp)
plantes = bpy.data.objects.new("golem_plantes", me)
jeu.objects.link(plantes)

# ---- 6. silhouette lointaine ---------------------------------------------------------------------------------------
loin = bpy.data.objects.new("golem_loin", allege(corps.data.copy(), BUDGET_LOIN))
loin.data.name = "golem_loin"
jeu.objects.link(loin)
t = mj.node_tree
for x in list(t.nodes):
    if x.type == "TEX_IMAGE":
        t.nodes.remove(x)
b = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
for fich, nc_, ent in (("golem_couleur", False, "Base Color"), ("golem_masques", True, "Emission Color"), ("golem_relief", True, None)):
    x = t.nodes.new("ShaderNodeTexImage")
    x.image = bpy.data.images.load(os.path.join(SORTIE, fich + ".png"))
    x.image.name = fich
    if nc_:
        x.image.colorspace_settings.name = "Non-Color"
    if ent:
        t.links.new(x.outputs[0], b.inputs[ent])
    else:
        nm = t.nodes.new("ShaderNodeNormalMap")
        t.links.new(x.outputs[0], nm.inputs[1])
        t.links.new(nm.outputs[0], b.inputs["Normal"])
b.inputs["Emission Strength"].default_value = 1
# 3 072 px suffisent à la couleur en jeu ; le 4 096 reste dans le dossier de travail
x = next(n for n in t.nodes if n.type == "TEX_IMAGE" and n.image.name.startswith("golem_couleur"))
x.image.scale(3072, 3072)
choisit([corps, plantes, loin], corps)
dit("triangles", {o.name: len(o.data.polygons) for o in (corps, plantes, loin)})
for o in list(bpy.data.objects):
    if o.name.startswith("REEL_"):
        bpy.data.objects.remove(o)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SORTIE, "golem_08_jeu.blend"), compress=True)
dit("enregistré ; squelette et export : rig.py")
