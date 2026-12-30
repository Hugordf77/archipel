"""Buffle, version jeu : pièces allégées, un seul atlas de textures cuit depuis la sculpture (couleur, relief, occlusion /
rugosité / métal, lueur des yeux), deux têtes (calme et cri) échangées en jeu, silhouette lointaine.

Usage : b.sh jeu.py   → captures/blender/buffle/jeu/buffle_jeu.blend et ses textures ; rig.py pose ensuite le squelette.
"""
import os
import sys
import time

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from champ import F, SORTIE, carrure, lit, rot  # noqa: E402

D = os.path.join(SORTIE, "jeu")
os.makedirs(D, exist_ok=True)
TAILLE, BANDE = 4096, .03  # atlas ; bande du haut : dégradé des mèches
T0 = time.time()
sc = bpy.context.scene
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)


def dit(*a):
    print("JEU %4.0f s" % (time.time() - T0), *a, flush=True)


# triangles visés par pièce (les absentes ne sont pas gardées) ; densité de texture de quelques-unes
BUDGET = dict(tete=9000, corne=1100, oreille=500, boucles=520, oeil=260, langue=160, dents=260, torse=1500, chemise=2200, gilet=2800, echarpe_haut=2600,
              echarpe_bas=2800, pointe=2600, drap_D=2000, mante_D=2800, drap_G=1300, epauliere0_G=1800, epauliere1_G=1800, pointe_G=120, perles=5200, bagues=1200,
              bronze_collier=2800, crocs=480, avantbras=700, manche_creme=900, manche=1400, brassard=900, sangle=220, poing=3200, ongles=100, lame=3000, hampe=600,
              pantalon=4500, pied=1800, bandes=900, cape=5500, ceinture=700, boucle=1800, corde=2200, pan=380, jupe=2200, laniere=300, crochet=200, tablier=2200,
              liens_poing=260, lien=260, pommeau=300, douille=900, ligature=160)
DENSITE = dict(tete=1.9, oeil=2.2, langue=1.2, dents=1.6, corne=1.3, oreille=1.2, tablier=1.5, boucle=1.7, lame=1.4, bronze_collier=1.5, perles=1.25, torse=.7, chemise=.9)
POILS = {"poil_torse": 700, "poil_avantbras": 260, "frange": 90, "poil_main": 230, "poil_patte": 200, "criniere": 1500, "barbiche": 70}
HOTE = {"poil_torse": "torse", "poil_avantbras": "avantbras", "frange": "avantbras", "poil_main": "poing", "poil_patte": "pied", "criniere": "tete", "barbiche": "tete"}


def cle(nom, table):
    c = [k for k in table if nom == k or nom.startswith(k)]
    return max(c, key=len) if c else None


# ---- pièces ----------------------------------------------------------------------------------------------------------
pieces = []
for groupe, mods in (("corps", "torse,bras,poings,jambes,arme,etoffes,cape,ceinture,collier,poil"), ("tete", "tete"), ("cri", "cri")):
    for m in mods.split(","):
        for p in lit(m):
            if groupe == "cri":  # la tête est sculptée renversée : remise droite, c'est l'os qui la bascule
                piv = np.array([0, .05, 2.18])
                p = {**p, "v": (p["v"] - piv) @ rot((1, 0, 0), -27) + piv}
            q = carrure(p)
            pieces.append({"g": groupe, "nom": p["nom"], "os": p["os"], "mat": p["mat"], "v": q["v"], "f": p["f"], "col": p["col"], "rug": p["rug"], "met": p["met"]})
dit(len(pieces), "pièces")


def maille(nom, v, f):
    t = f[:, 3] < 0
    me = bpy.data.meshes.new(nom)
    me.vertices.add(len(v))
    me.vertices.foreach_set("co", v.astype(F).ravel())
    nb = np.where(t, 3, 4)
    me.loops.add(int(nb.sum()))
    me.loops.foreach_set("vertex_index", f.ravel()[f.ravel() >= 0].astype(np.int32))
    me.polygons.add(len(f))
    me.polygons.foreach_set("loop_start", np.r_[0, np.cumsum(nb)[:-1]].astype(np.int32))
    me.update(calc_edges=True)
    me.shade_smooth()
    return me


def objet(nom, me, scene=None):
    o = bpy.data.objects.new(nom, me)
    (scene or sc).collection.objects.link(o)
    return o


def triangles(me):
    me.calc_loop_triangles()
    t = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get("vertices", t)
    return t.reshape(-1, 3)


def points(me):
    p = np.empty(len(me.vertices) * 3, F)
    me.vertices.foreach_get("co", p)
    return p.reshape(-1, 3)


def allege(me, cible):
    n = sum(len(p.vertices) - 2 for p in me.polygons)
    o = objet("tmp", me)
    if n > cible:
        d = o.modifiers.new("d", "DECIMATE")
        d.ratio, d.use_collapse_triangulate = cible / n, True
    else:
        o.modifiers.new("t", "TRIANGULATE")
    bpy.context.view_layer.update()
    r = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    return r


# ---- mèches choisies : lames de six triangles ----------------------------------------------------------------------------
def lames(p, nb, graine):
    a = p["f"] // 4
    lie = np.zeros(len(p["v"]) // 4 + 1, bool)
    lo, hi = a.min(1), a.max(1)
    lie[lo[hi == lo + 1]] = True
    fin = np.flatnonzero(~lie[:-1])
    deb = np.r_[0, fin[:-1] + 1]
    ok = fin - deb >= 2
    deb, fin = deb[ok], fin[ok]
    R = p["v"].reshape(-1, 4, 3)
    C = p["col"].reshape(-1, 4, 3).mean(1)
    lon = np.linalg.norm(R[fin].mean(1) - R[deb].mean(1), axis=1)
    lar = np.linalg.norm(R[deb, 0] - R[deb, 2], axis=1)
    r = np.random.default_rng(graine)
    w = lon * lar + 1e-9
    k = r.choice(len(deb), min(nb, len(deb)), replace=False, p=w / w.sum())
    deb, fin = deb[k], fin[k]
    mi = (deb + fin) // 2
    V, K = [], []
    for ring, g in ((deb, 1.9), (mi, 1.9)):
        c = R[ring].mean(1, keepdims=True)
        V.append((c + (R[ring] - c) * g)[:, [0, 1, 2]])
        K.append(np.repeat(C[ring][:, None], 3, 1))
    V.append(R[fin].mean(1, keepdims=True))
    K.append(C[fin][:, None])
    V, K = np.concatenate(V, 1), np.concatenate(K, 1)
    t = np.array([[0, 3, 4], [0, 4, 1], [1, 4, 5], [1, 5, 2], [3, 6, 4], [4, 6, 5]])
    T = np.arange(len(V))[:, None, None] * 7 + t[None]
    n = np.cross(V[:, 3] - V[:, 0], V[:, 4] - V[:, 0])
    dos = V[:, 1] - (V[:, 0] + V[:, 2]) / 2
    inv = np.einsum("ij,ij->i", n, dos) < 0
    T[inv] = T[inv][:, :, ::-1]
    return V.reshape(-1, 3), T.reshape(-1, 3), K.reshape(-1, 3)


bas, pi = [], 0
meches = []
os_noms = sorted({p["os"] for p in pieces})
for p in pieces:
    k = cle(p["nom"], POILS)
    if k:
        v, t, c = lames(p, POILS[k], len(p["nom"]) + 3)
        meches.append((p, v, t, c))
        continue
    k = cle(p["nom"], BUDGET)
    assert k, p["nom"]
    p["bas"] = allege(maille(p["nom"], p["v"], p["f"]), int(BUDGET[k] * (.72 if p["g"] == "corps" else 1)))
    p["poils"] = [q for q in pieces if q["g"] == p["g"] and (h := cle(q["nom"], HOTE)) and p["nom"].startswith(HOTE[h]) and (p["nom"][-2:] == q["nom"][-2:] or p["nom"][-2:] not in ("_D", "_G"))]
    p["dens"] = DENSITE.get(cle(p["nom"], DENSITE), 1.) * (.8 if p["g"] == "cri" and p["nom"] != "tete" else 1)
    p["lot"] = "poil" if p["poils"] else "net"
    bas.append(p)
dit("allégé :", {g: sum(len(p["bas"].polygons) for p in bas if p["g"] == g) for g in ("corps", "tete", "cri")}, "mèches", sum(len(t) for _, _, t, _ in meches))

# ---- dépliage commun ----------------------------------------------------------------------------------------------------
im = {}
mj = bpy.data.materials.new("MAT_buffle")
mj.use_nodes = True
for nom, fond in (("couleur", (.02, .015, .015)), ("relief", (.5, .5, 1)), ("surface", (1, .9, 0)), ("ao", (1, 1, 1)), ("lueur", (0, 0, 0))):
    i = bpy.data.images.new("b_" + nom, TAILLE, TAILLE, alpha=True)
    i.colorspace_settings.name = "sRGB" if nom in ("couleur", "lueur") else "Non-Color"
    i.generated_color = (*fond, 0)
    x = mj.node_tree.nodes.new("ShaderNodeTexImage")
    x.image = i
    im[nom] = x
obj = []
for n, p in enumerate(bas):
    me = p["bas"]
    me.materials.clear()
    me.materials.append(mj)
    me.polygons.foreach_set("material_index", np.zeros(len(me.polygons), np.int32))
    me.attributes.new("piece", "INT", "POINT").data.foreach_set("value", np.full(len(me.vertices), n, np.int32))
    me.uv_layers.new(name="UVMap")
    me.shade_smooth()
    p["o"] = objet("BAS_%03d" % n, me)
    obj.append(p["o"])


def choisit(objs, actif=None):
    bpy.context.view_layer.update()
    for o in bpy.context.view_layer.objects:
        if o:
            o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = actif or objs[0]


choisit(obj)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=np.radians(70), island_margin=0, area_weight=.6)
bpy.ops.uv.select_all(action="SELECT")
bpy.ops.uv.average_islands_scale()
bpy.ops.object.mode_set(mode="OBJECT")
for p in bas:
    u = p["bas"].uv_layers[0].data
    a = np.empty(len(u) * 2, F)
    u.foreach_get("uv", a)
    u.foreach_set("uv", a * F(p["dens"]))
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.uv.select_all(action="SELECT")
bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method="FRACTION", margin=.0012, shape_method="AABB")
bpy.ops.object.mode_set(mode="OBJECT")
aire = 0
for p in bas:
    u = p["bas"].uv_layers[0].data
    a = np.empty(len(u) * 2, F)
    u.foreach_get("uv", a)
    a = a.reshape(-1, 2) * [1, 1 - BANDE]
    u.foreach_set("uv", a.astype(F).ravel())
    t = a.reshape(-1, 3, 2)
    e, g = t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]
    aire += np.abs(e[:, 0] * g[:, 1] - e[:, 1] * g[:, 0]).sum() / 2
dit("déplié, atlas rempli à %.0f %%" % (aire * 100))

# ---- cuisson : chaque pièce écartée des autres, avec sa sculpture -----------------------------------------------------------
four = bpy.data.scenes.new("cuisson")
bpy.context.window.scene = four
four.render.engine = "CYCLES"
pr = bpy.context.preferences.addons["cycles"].preferences
pr.compute_device_type = "METAL"
pr.get_devices()
for d in pr.devices:
    d.use = True
four.cycles.device = "GPU"
four.cycles.use_denoising = False
four.cycles.use_auto_tile = False
four.world = bpy.data.worlds.new("cuisson")
mh = bpy.data.materials.new("MAT_hd")
mh.use_nodes = True
mh.cycles.emission_sampling = "NONE"
N, L = mh.node_tree.nodes, mh.node_tree.links
src = {}
for nom in ("couleur", "surface", "lueur"):
    a, e = N.new("ShaderNodeAttribute"), N.new("ShaderNodeEmission")
    a.attribute_name = nom
    L.new(a.outputs["Color"], e.inputs[0])
    src[nom] = e.outputs[0]
so, bs = next(n for n in N if n.type == "OUTPUT_MATERIAL"), next(n for n in N if n.type == "BSDF_PRINCIPLED")
place = {n: np.array([(n % 11) * 4., (n // 11) * 4., 0], F) for n in range(len(bas))}
for lot, extr, ray in (("net", .008, .018), ("poil", .028, .06)):
    ps = [(n, p) for n, p in enumerate(bas) if p["lot"] == lot]
    V, Q, C, S, G, k0 = [], [], [], [], [], 0
    for n, p in ps:
        for q in [p] + p["poils"]:
            m = len(q["v"])
            V.append(q["v"] + place[n])
            Q.append(np.where(q["f"] < 0, -1, q["f"] + k0))
            C.append(q["col"].astype(F))
            S.append(np.stack([np.ones(m), q["rug"], q["met"]], 1).astype(F))
            G.append(q["col"].astype(F) * F(.55 if q["mat"] == "oeil" else 0))
            k0 += m
    me = maille("HD", np.concatenate(V), np.concatenate(Q))
    for nom, x in (("couleur", C), ("surface", S), ("lueur", G)):
        x = np.concatenate(x)
        me.attributes.new(nom, "FLOAT_COLOR", "POINT").data.foreach_set("color", np.hstack([x, np.ones((len(x), 1), F)]).ravel())
    del V, Q, C, S, G
    me.materials.append(mh)
    hd = objet("HD_" + lot, me, four)
    lo = []
    for n, p in ps:
        c = objet("CUIT_%03d" % n, p["bas"].copy(), four)
        c.data.vertices.foreach_set("co", (points(c.data) + place[n]).ravel())
        c.data.update()
        lo.append(c)
    bpy.context.view_layer.update()
    choisit(lo)
    bpy.ops.object.join()
    cible = bpy.context.view_layer.objects.active
    dit("lot", lot, len(ps), "pièces,", len(me.polygons), "faces")
    for quoi in ("couleur", "surface", "lueur", "relief"):
        if quoi == "lueur" and lot == "poil":
            continue
        L.new(src.get(quoi, bs.outputs[0]), so.inputs[0])
        mj.node_tree.nodes.active = im[quoi]
        four.cycles.samples = 6 if quoi != "relief" else 8
        choisit([hd, cible], cible)
        bpy.ops.object.bake(type="NORMAL" if quoi == "relief" else "EMIT", use_selected_to_active=True, use_clear=False, cage_extrusion=extr, max_ray_distance=ray, margin=4, margin_type="EXTEND")
        dit("cuit", quoi, lot)
    for o in (hd, cible):
        m = o.data
        bpy.data.objects.remove(o)
        bpy.data.meshes.remove(m)

# occlusion, en place : le corps avec la tête calme, puis le cri à son tour
mj.node_tree.nodes.active = im["ao"]
four.cycles.samples = 40
four.world.light_settings.distance = .30
for groupes, cuits in ((("corps", "tete"), ("corps", "tete")), (("corps", "cri"), ("cri",))):
    lo, fixe = [], []
    for p in bas:
        if p["g"] in groupes:
            (lo if p["g"] in cuits else fixe).append(objet("AO", p["bas"].copy(), four))
    choisit(lo)
    bpy.ops.object.join()
    cible = bpy.context.view_layer.objects.active
    choisit([cible])
    bpy.ops.object.bake(type="AO", use_clear=False, margin=4, margin_type="EXTEND")
    dit("occlusion", cuits)
    for o in [cible] + fixe:
        bpy.data.objects.remove(o)


def pixels(i):
    v = np.empty(TAILLE * TAILLE * 4, F)
    i.pixels.foreach_get(v)
    return v.reshape(TAILLE, TAILLE, 4)


def comble(v, taille):
    """Réduit et remplit le vide entre les îlots, de proche en proche."""
    k = TAILLE // taille
    a = (v[..., 3:] > .5).astype(F)
    c = (v[..., :3] * a).reshape(taille, k, taille, k, 3).sum((1, 3))
    w = a.reshape(taille, k, taille, k, 1).sum((1, 3))
    pyr = [(c, w)]
    while pyr[-1][0].shape[0] > 4:
        c, w = pyr[-1]
        n = c.shape[0] // 2
        pyr.append((c.reshape(n, 2, n, 2, 3).sum((1, 3)), w.reshape(n, 2, n, 2, 1).sum((1, 3))))
    r = pyr[-1][0] / np.maximum(pyr[-1][1], 1e-6)
    for c, w in pyr[-2::-1]:
        h = r.repeat(2, 0).repeat(2, 1)
        r = np.where(w > 0, c / np.maximum(w, 1e-6), h)
    return r


def ecrit(nom, a, srgb=False):
    h, l = a.shape[:2]
    i = bpy.data.images.new("buffle_" + nom, l, h, alpha=False)
    i.colorspace_settings.name = "sRGB" if srgb else "Non-Color"
    i.pixels.foreach_set(np.concatenate([a, np.ones((h, l, 1), F)], 2).astype(F).ravel())
    i.filepath_raw, i.file_format = os.path.join(D, "buffle_%s.png" % nom), "PNG"
    i.save()


# bande des mèches : dégradé du plus sombre au plus clair, couleurs relevées sur les mèches
C = np.concatenate([c for *_, c in meches])
lum = C @ np.array([.3, .59, .11])
q0, q1 = np.percentile(lum, 2), np.percentile(lum, 98)
x = np.clip((lum - q0) / (q1 - q0), 0, 1)
ramp = np.stack([np.interp(np.linspace(0, 1, 2048), np.linspace(.03, .97, 16), [C[np.abs(x - m) < .06, k].mean() if (np.abs(x - m) < .06).any() else C[:, k].mean() for m in np.linspace(.03, .97, 16)]) for k in range(3)], 1)
srgb = np.where(ramp < .0031308, ramp * 12.92, 1.055 * np.maximum(ramp, 1e-6) ** (1 / 2.4) - .055)
b = int(2048 * BANDE) - 6
coul = comble(pixels(im["couleur"].image), 2048)
coul[-b:] = srgb[None].astype(F)
ecrit("couleur", coul, True)
rel = comble(pixels(im["relief"].image), 2048)
rel[-b:] = [.5, .5, 1]
ecrit("relief", rel)
sur = comble(pixels(im["surface"].image), 2048)
sur[..., 0] = comble(pixels(im["ao"].image), 2048)[..., 0]
sur[-b:] = [.85, .8, 0]
ecrit("masques", sur)
lu = pixels(im["lueur"].image)
lu[..., :3] *= lu[..., 3:] > .5
ecrit("lueur", lu[..., :3].reshape(1024, 4, 1024, 4, 3).mean((1, 3)), True)
dit("textures écrites")

# ---- réunion : corps, tête, cri, silhouette ---------------------------------------------------------------------------------
bpy.context.window.scene = sc
bpy.data.scenes.remove(four)
n0 = len(bas)
for j, (p, v, t, c) in enumerate(meches):
    me = maille("meche", v, np.hstack([t, -np.ones((len(t), 1), int)]))
    me.materials.append(mj)
    me.attributes.new("piece", "INT", "POINT").data.foreach_set("value", np.full(len(v), n0 + j, np.int32))
    xm = np.clip((c @ np.array([.3, .59, .11]) - q0) / (q1 - q0), .02, .98)
    yy = 1 - BANDE * (.25 + .4 * (np.arange(len(v)) % 7 / 6))
    uv = np.stack([xm, yy], 1)[t.ravel()]
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", uv.astype(F).ravel())
    obj.append(objet("MECHE_%02d" % j, me))
    p["o"] = obj[-1]
fin = {}
for g in ("corps", "tete", "cri"):
    lo = [p["o"] for p in pieces if p["g"] == g and "o" in p]
    choisit(lo)
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = "buffle_" + g
    fin[g] = o
sc["pieces"] = [p["nom"] + "|" + p["os"] for p in bas] + [p["nom"] + "|" + p["os"] for p, *_ in meches]
cp = []
for g in ("corps", "tete"):
    c = objet("loin", fin[g].data.copy())
    cp.append(c)
choisit(cp)
bpy.ops.object.join()
o = bpy.context.view_layer.objects.active
loin = objet("buffle_loin", allege(o.data, 9000))
loin.data.name = "buffle_loin"
if o.name in bpy.data.objects:
    bpy.data.objects.remove(o)
t = mj.node_tree
for x in list(t.nodes):
    if x.type == "TEX_IMAGE":
        t.nodes.remove(x)
b = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")


def tex(nom, nc=True):
    x = t.nodes.new("ShaderNodeTexImage")
    x.image = bpy.data.images["buffle_" + nom]
    return x


t.links.new(tex("couleur").outputs[0], b.inputs["Base Color"])
s, m = t.nodes.new("ShaderNodeSeparateColor"), tex("masques")
t.links.new(m.outputs[0], s.inputs[0])
t.links.new(s.outputs[1], b.inputs["Roughness"])
t.links.new(s.outputs[2], b.inputs["Metallic"])
nm = t.nodes.new("ShaderNodeNormalMap")
t.links.new(tex("relief").outputs[0], nm.inputs[1])
t.links.new(nm.outputs[0], b.inputs["Normal"])
t.links.new(tex("lueur").outputs[0], b.inputs["Emission Color"])
b.inputs["Emission Strength"].default_value = 1
dit("triangles", {o.name: len(o.data.polygons) for o in (*fin.values(), loin)})
for i in [i for i in bpy.data.images if i.name.startswith("b_")]:
    bpy.data.images.remove(i)
for i in bpy.data.images:
    if i.name.startswith("buffle_"):
        i.pack()
bpy.data.orphans_purge(do_recursive=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(D, "buffle_jeu.blend"), compress=True)
dit("enregistré")
