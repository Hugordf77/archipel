"""Aigle, étape 1 : maillages, plumes, dépliage, cuisson et peinture.

blender -b --factory-startup --python construit.py -- <dossier> [taille]
Écrit base.blend (aigle_corps, aigle_plumes et leurs versions lointaines, poids compris), corps_*.png et plumes_*.png (couleur, relief,
masques : occlusion, rugosité, métal). Le corps est cuit d'un seul côté, l'autre en est le miroir ; ses petites plumes sont de vraies
plumes modélisées puis cuites ; celles des ailes, de la queue, de la nuque et des épaules restent en volume dans le jeu."""
import hashlib
import os
import sys
import time

import bmesh
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
import anatomie as an  # noqa: E402
import plumes as pl  # noqa: E402
from anatomie import F, NOMS, ch, lisse  # noqa: E402
from champ import bruit  # noqa: E402

a = sys.argv[sys.argv.index("--") + 1:]
SORTIE, TAILLE = os.path.abspath(a[0]), int(a[1]) if len(a) > 1 else 2048
os.makedirs(SORTIE, exist_ok=True)
T0 = time.time()
sc = bpy.context.scene
MATIERES = ["peau", "bec", "oeil", "paupiere", "patte", "griffe"]
R = np.random.default_rng(12)


def dit(*x):
    print("AIGLE %4.0f s" % (time.time() - T0), *x, flush=True)


def objet(nom, p, faces, mat=None):
    me = bpy.data.meshes.new(nom)
    p = np.asarray(p, float)
    me.from_pydata(np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1).tolist(), [], faces)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    o = bpy.data.objects.new(nom, me)
    sc.collection.objects.link(o)
    if mat:
        me.attributes.new("matiere", "FLOAT", "FACE").data.foreach_set("value", [MATIERES.index(mat)] * len(me.polygons))
    return o


def choisit(objs, actif=None):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = actif or objs[0]


def places(o):
    p = np.empty(len(o.data.vertices) * 3, F)
    o.data.vertices.foreach_get("co", p)
    return p.reshape(-1, 3)[:, [0, 2, 1]] * np.array([1, 1, -1], F)


def dehors(o):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()


def moitie(o):
    """Garde x >= 0, bord collé au plan."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_inner=True)
    for v in bm.verts:
        if v.co.x < 1e-4:
            v.co.x = 0
    bm.to_mesh(o.data)
    bm.free()


def allege(o, cible, fin=None):
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    choisit([o])
    m = o.modifiers.new("d", "DECIMATE" if n > cible else "TRIANGULATE")
    if n > cible:
        m.ratio, m.use_collapse_triangulate = cible / n, True
        if fin is not None:
            g = o.vertex_groups.new(name="fin")
            w = fin(places(o))
            for k in np.unique(w):
                g.add(np.flatnonzero(w == k).tolist(), float(k), "REPLACE")
            m.vertex_group, m.vertex_group_factor = "fin", .8
    bpy.ops.object.modifier_apply(modifier="d")
    o.vertex_groups.clear()
    # le milieu reste au milieu
    for v in o.data.vertices:
        if abs(v.co.x) < .004 and fin is not None:
            v.co.x = 0


for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)

# ---- peau fine ----
cle = hashlib.md5(open(os.path.join(ICI, "anatomie.py"), "rb").read()).hexdigest()
cache = os.path.join(SORTIE, "peau_fine.npz")
if os.path.exists(cache) and str(np.load(cache)["cle"]) == cle:
    d = np.load(cache)
    p, q = d["p"], d["q"]
else:
    p, q = ch.maille(an.FORMES, an.BAS, an.HAUT, an.PAS, None, 2)
    q = np.asarray(q)
    if (np.cross(p[q[:, 1]] - p[q[:, 0]], p[q[:, 2]] - p[q[:, 0]]) * p[q[:, 0]]).sum() < 0:
        q = q[:, ::-1]
    np.savez(cache, p=p, q=q, cle=cle)
tri = np.concatenate([q[:, :3], q[:, [0, 2, 3]]])
nf = np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]])
nf /= np.maximum(np.linalg.norm(nf, axis=1), 1e-12)[:, None]
arbre = BVHTree.FromPolygons(p.tolist(), q.tolist())
dit("peau fine", len(p), "dos à", p[(np.abs(p[:, 0]) < .1) & (np.abs(p[:, 2]) < .1), 1].max().round(3))
peau_hd = objet("peau_hd", p, q.tolist(), "peau")


# ---- petites plumes du corps ----
def grille_plumes(racines, normales, L, W, sorte, t, u, leve, bas):
    """Plumes posées sur la peau : (n, nt, nu, 3) ; leve : pente de la pointe ; bas : hauteur de la racine."""
    d = pl.flux(racines.astype(F))
    d = d - normales * (d * normales).sum(1)[:, None]
    d = d / np.maximum(np.linalg.norm(d, axis=1), 1e-6)[:, None]
    d += R.normal(0, .07, d.shape)
    e = np.cross(d, normales)
    e /= np.linalg.norm(e, axis=1)[:, None]
    t, u = np.asarray(t, float), np.asarray(u, float)
    lg = pl.largeur(sorte, t)
    r = np.empty((len(racines), len(t), len(u), 3))
    for i, tt in enumerate(t):
        for j, uu in enumerate(u):
            r[:, i, j] = racines + d * (tt * L)[:, None] + e * (uu * W * lg[i])[:, None]
    g = r.reshape(-1, 3)
    h = np.broadcast_to((bas + (leve * L)[:, None] * t[None] ** 1.25)[:, :, None] - .10 * W[:, None, None] * np.asarray(u)[None, None] ** 2, r.shape[:3]).ravel()
    for i, pt in enumerate(g.tolist()):
        c, n, _, _ = arbre.find_nearest(pt)
        g[i] = (c[0] + n[0] * h[i], c[1] + n[1] * h[i], c[2] + n[2] * h[i])
    return g.reshape(r.shape)


def libre(q):
    """Sans plume : œil, bec et bout de la patte."""
    ax = np.abs(q[:, 0])
    o = np.linalg.norm(np.stack([ax, q[:, 1], q[:, 2]], 1) - (an.OEIL + an.REGARD * .03), axis=1)
    return (o < an.R_OEIL * 1.02) | (q[:, 2] - 1.6 * np.maximum(q[:, 1] - .865, 0) > 2.115) | (q[:, 1] < -.90)


c = p[tri].mean(1)
g = (c[:, 0] > -.10) & ~libre(c)
rac, nor = pl.semis(p, tri[g], nf[g], lambda x: .40 * pl.taille(x), R)
L = pl.taille(rac.astype(F)) * R.uniform(.9, 1.1, len(rac))
T_, U_ = np.array([0, .2, .4, .6, .78, .92, 1]), np.linspace(-1, 1, 7)
G = grille_plumes(rac, nor, L, L * .36, "C", T_, U_, np.full(len(L), .085), .0035)
FOND, BORD, TRAIT, PART, _ = pl.teintes(rac.astype(F), nor.astype(F), R)
n, nt, nu = G.shape[:3]
i = np.arange(n * nt * nu).reshape(n, nt, nu)
fq = np.stack([i[:, :-1, :-1], i[:, :-1, 1:], i[:, 1:, 1:], i[:, 1:, :-1]], -1).reshape(-1, 4)
plumes_hd = objet("plumes_hd", G.reshape(-1, 3), fq.tolist())
at = plumes_hd.data.attributes.new("place", "FLOAT_VECTOR", "POINT")
v = np.stack([np.broadcast_to(U_[None, None], (n, nt, nu)), np.broadcast_to(T_[None, :, None], (n, nt, nu)), np.broadcast_to(np.arange(1, n + 1)[:, None, None], (n, nt, nu))], -1)
at.data.foreach_set("vector", v.astype(F).ravel())
dit("petites plumes", n)

# ---- maillage de jeu du corps ----
hd, bas = {"peau": peau_hd}, {}


def visage(p):
    q = np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1)
    return np.round(1 - .45 * (p[:, 2] > 1.55) - .35 * (np.linalg.norm(q - an.OEIL, axis=1) < .20), 2)


for nom, f, mat, cible in (("bec_haut", an.bec_haut, "bec", 900), ("bec_bas", an.bec_bas, "bec", 320), ("oeil", an.oeil, "oeil", 420), ("paupiere", an.paupiere, "paupiere", 220),
                           ("pattes", an.pattes, "patte", 1300), ("griffes", an.griffes, "griffe", 420)):
    hd[nom] = objet(nom + "_hd", *f(), mat)
    dehors(hd[nom])
for nom, cible in (("peau", 5200), ("bec_haut", 760), ("bec_bas", 200), ("oeil", 420), ("paupiere", 220), ("pattes", 1300), ("griffes", 400)):
    o = hd[nom].copy()
    o.data = hd[nom].data.copy()
    o.name = nom
    sc.collection.objects.link(o)
    milieu = nom in ("peau", "bec_haut", "bec_bas")
    if milieu:
        moitie(o)
    allege(o, cible, visage if nom == "peau" else (lambda p: np.ones(len(p))) if milieu else None)
    bas[nom] = o
dit("jeu, un côté :", {k: len(o.data.polygons) for k, o in bas.items()})

# ---- dépliage : densité par pièce ----
DENS = dict(peau=1, bec_haut=1.7, bec_bas=1.4, oeil=2.2, paupiere=1.5, pattes=1.0, griffes=.9)
bm = bmesh.new()
bm.from_mesh(bas["peau"].data)
zone = {v: (0 if v.co.x > .72 else 1 if -v.co.y > 1.50 else 2 if v.co.z < -.60 and v.co.x > .09 else 3) for v in bm.verts}
for e in bm.edges:
    f = [max(zone[v] for v in g.verts) for g in e.link_faces]
    e.seam = len(f) == 2 and f[0] != f[1]
bm.to_mesh(bas["peau"].data)
bm.free()
for nom, o in bas.items():
    choisit([o])
    o.data.uv_layers.new(name="UVMap")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=np.radians(62), island_margin=.002, area_weight=.3)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    me = o.data
    uv = np.empty(len(me.loops) * 2, F)
    me.uv_layers[0].data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 3, 2)
    co = places(o)[np.array([t.vertices for t in me.polygons])]
    aire = np.linalg.norm(np.cross(co[:, 1] - co[:, 0], co[:, 2] - co[:, 0]), axis=1)
    d1, d2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    k = np.sqrt(aire.sum() / np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum())
    if nom == "peau":  # tête deux fois plus détaillée : par îlot
        idx = np.array([t.vertices for t in me.polygons])
        par = np.arange(len(idx))

        def racine(i):
            while par[i] != i:
                par[i] = par[par[i]]
                i = par[i]
            return i
        vus = {}
        for i, t in enumerate(idx):
            for j in range(3):
                b = (j + 1) % 3
                c_ = tuple(sorted(((int(t[j]), *np.round(uv[i, j], 5)), (int(t[b]), *np.round(uv[i, b], 5)))))
                if c_ in vus:
                    par[racine(i)] = racine(vus[c_])
                vus[c_] = i
        rr = np.array([racine(i) for i in range(len(idx))])
        z = co.mean(1)[:, 2]
        for i in np.unique(rr):
            g = rr == i
            uv[g] *= k * (1.7 if z[g].mean() > 1.5 else 1)
    else:
        uv *= k * DENS[nom]
    me.uv_layers[0].data.foreach_set("uv", uv.ravel())
tous = list(bas.values())
choisit(tous)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.select_all(action="SELECT")
bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method="FRACTION", margin=.0022, shape_method="CONCAVE")
bpy.ops.object.mode_set(mode="OBJECT")
# l'autre côté : même place dans la texture, décalée d'une case pendant la cuisson
for nom, o in bas.items():
    bm = bmesh.new()
    bm.from_mesh(o.data)
    uvl = bm.loops.layers.uv[0]
    d = bmesh.ops.duplicate(bm, geom=[*bm.verts, *bm.edges, *bm.faces])["geom"]
    fd = [x for x in d if isinstance(x, bmesh.types.BMFace)]
    for x in d:
        if isinstance(x, bmesh.types.BMVert):
            x.co.x = -x.co.x
    for f in fd:
        for l in f.loops:
            l[uvl].uv.x += 1
    bmesh.ops.reverse_faces(bm, faces=fd)
    bmesh.ops.remove_doubles(bm, verts=[v for v in bm.verts if abs(v.co.x) < 1e-6], dist=1e-5)
    bm.to_mesh(o.data)
    bm.free()
dit("dépliage fait")

# ---- cuisson ----
sc.render.engine = "CYCLES"
pr = bpy.context.preferences.addons["cycles"].preferences
pr.compute_device_type = "METAL"
pr.get_devices()
for d in pr.devices:
    d.use = True
sc.cycles.device = "GPU"


def matiere_de_cuisson(nom, source):
    m = bpy.data.materials.new("cuit_" + nom)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    em, so, im = (t.nodes.new(n) for n in ("ShaderNodeEmission", "ShaderNodeOutputMaterial", "ShaderNodeTexImage"))
    t.links.new(em.outputs[0], so.inputs[0])
    im.image = bpy.data.images.new("c_" + nom, TAILLE, TAILLE, alpha=True, float_buffer=True)
    im.image.colorspace_settings.name = "Non-Color"
    im.image.generated_color = (0, 0, 0, 0)
    t.nodes.active = im
    if source == "matiere":
        n = t.nodes.new("ShaderNodeAttribute")
        n.attribute_name = "matiere"
        t.links.new(n.outputs["Fac"], em.inputs[0])
    elif source:
        n = t.nodes.new("ShaderNodeNewGeometry")
        t.links.new(n.outputs[source], em.inputs[0])
    return m, im.image


def pose(objs, m):
    for o in objs:
        o.data.materials.clear()
        o.data.materials.append(m)


def lit(im):
    r = np.empty(TAILLE * TAILLE * 4, F)
    im.pixels.foreach_get(r)
    return r.reshape(TAILLE, TAILLE, 4)


gris = bpy.data.materials.new("gris")
place = bpy.data.materials.new("place")
place.use_nodes = True
t = place.node_tree
t.nodes.clear()
at, em, so = (t.nodes.new(x) for x in ("ShaderNodeAttribute", "ShaderNodeEmission", "ShaderNodeOutputMaterial"))
at.attribute_name = "place"
t.links.new(at.outputs["Vector"], em.inputs[0])
t.links.new(em.outputs[0], so.inputs[0])
sources = [*hd.values(), plumes_hd]
pose(sources, gris)
for o in sources:
    o.hide_render = True
cartes = {}
for nom, src in (("position", "Position"), ("normale", "Normal"), ("matiere", "matiere")):
    m, im = matiere_de_cuisson(nom, src)
    pose(tous, m)
    choisit(tous)
    sc.cycles.samples = 1
    bpy.ops.object.bake(type="EMIT", use_clear=False, margin=0)
    cartes[nom] = lit(im)
# place dans la plume (U, T, numéro)
m, im = matiere_de_cuisson("place", None)
pose([bas["peau"]], m)
pose([plumes_hd], place)
noir = bpy.data.materials.new("noir")
noir.use_nodes = True
noir.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0, 0, 0, 1)
pose([peau_hd], noir)
peau_hd.hide_render = plumes_hd.hide_render = False
choisit([peau_hd, plumes_hd, bas["peau"]], bas["peau"])
bpy.ops.object.bake(type="EMIT", use_selected_to_active=True, use_clear=False, cage_extrusion=.045, max_ray_distance=.12, margin=0)
cartes["place"] = lit(im)
pose([peau_hd, plumes_hd], gris)
m, im = matiere_de_cuisson("relief", None)
m2, im2 = matiere_de_cuisson("occlusion", None)
w = bpy.data.worlds.new("m")
sc.world = w
w.light_settings.distance = .16
for nom, o in bas.items():
    src = [hd[nom]] + ([plumes_hd] if nom == "peau" else [])
    for k in sources:
        k.hide_render = k not in src
    e, dmax = (.045, .12) if nom == "peau" else (.006, .016)
    for typ, mm, ech in (("NORMAL", m, 4), ("AO", m2, 40)):
        if typ == "AO" and nom != "peau":
            continue
        pose([o], mm)
        choisit([*src, o], o)
        sc.cycles.samples = ech
        bpy.ops.object.bake(type=typ, use_selected_to_active=True, use_clear=False, cage_extrusion=e, max_ray_distance=dmax, margin=0)
for k in sources:
    k.hide_render = True
autres = [o for n, o in bas.items() if n != "peau"]
pose(tous, m2)
choisit(autres)
bpy.ops.object.bake(type="AO", use_clear=False, margin=0)
cartes["relief"], cartes["occlusion"] = lit(im), lit(im2)
dit("cuisson faite")

# ---- peinture ----
couvert = cartes["position"][..., 3] > .5
ij = np.flatnonzero(couvert)


def carte(nom, n=3):
    return cartes[nom].reshape(-1, 4)[ij, :n].astype(F)


P = carte("position")[:, [0, 2, 1]] * np.array([1, 1, -1], F)
N = carte("normale")[:, [0, 2, 1]] * np.array([1, 1, -1], F)
M = np.round(carte("matiere", 1)[:, 0]).astype(int)
AO, REL, PL = carte("occlusion", 1)[:, 0], carte("relief") * 2 - 1, carte("place")
C, H, RUG = np.zeros((len(P), 3), F), np.zeros(len(P), F), np.full(len(P), .7, F)
x, y, z = P.T
fondu = pl.fondu
g = np.flatnonzero(M == 0)
k = np.round(PL[g, 2]).astype(int)
nu_ = (k < 1) | (k > n)
k = np.clip(k, 1, n) - 1
U, T, ll = PL[g, 0], PL[g, 1], L[k].astype(F)
au = np.abs(U)
c = FOND[k].astype(F)
c = fondu(c, TRAIT[k], PART[k] * lisse(.62, .06, au) * lisse(1.0, .55, T))
c = fondu(c, BORD[k], .90 * lisse(.62, .95, np.maximum(au * lisse(.1, .5, T), lisse(.45, 1, T))))
s = T * ll - au * ll * .30 + .0012 * bruit(P[g], 60, 3)
barbe, lot = np.sin(2 * np.pi * s / .0058), bruit(np.stack([s * 110, k % 97 + .5 * (U > 0), k // 97], 1), 1, 4)
tige = lisse(.075, .025, au)
c = fondu(c, BORD[k], .30 * tige * lisse(1, .7, T))
c = c * (1 + (.045 * barbe + .10 * lot) * (1 - tige))[:, None]
c[nu_] = pl.teintes(P[g][nu_], N[g][nu_], R)[0]
H[g] = np.where(nu_, 0, .0004 * tige + .00012 * barbe + .0004 * lot)
RUG[g] = .68 + .06 * lot
# peau nue : tour du bec et commissure jaunes, paupière sombre
q = P[g]
a0, b0 = np.array([.070, .676, 2.27], F), np.array([.182, .728, 1.97], F)
t = np.clip(((q - a0) @ (b0 - a0)) / ((b0 - a0) @ (b0 - a0)), 0, 1)
d = np.linalg.norm(q - a0 - t[:, None] * (b0 - a0), axis=1)
JAUNE, JAUNE_F = pl.hexa("#f4b731"), pl.hexa("#d98a1f")
com = lisse(.034, .020, d)
c = fondu(c, JAUNE, com)
c = fondu(c, pl.hexa("#8f5a2a"), .75 * lisse(.007, .003, d - .001) * (t > .05))
cire = lisse(2.125, 2.160, z[g] - 1.6 * np.maximum(y[g] - .865, 0) + .008 * bruit(q, 30, 5))
c = fondu(c, JAUNE, cire)
o = np.linalg.norm(q - (an.OEIL + an.REGARD * .02).astype(F), axis=1)
c = fondu(c, pl.BRUN_F, lisse(.120, .110, o))
RUG[g] = np.where((com > .5) | (cire > .5), .42, RUG[g])
C[g] = c
AO[g] = np.clip(AO[g] * 1.12, .25, 1)
# bec : jaune, pointe de corne foncée, fil de croissance
g = np.flatnonzero(M == 1)
q = P[g]
f1, f2 = bruit(q * np.array([1, 1, .35], F), 70, 6), bruit(q, 22, 7)
c = fondu(np.tile(JAUNE, (len(g), 1)), JAUNE_F, .30 + .30 * f2 + .15 * f1)
corne = lisse(2.44, 2.545, z[g] - .55 * (y[g] - .70) * (y[g] < .70) + .012 * f1)
c = fondu(c, pl.hexa("#4a3a36"), .92 * corne)
c = fondu(c, pl.hexa("#ffd86a"), .45 * lisse(2.24, 2.17, z[g]) * (y[g] > .72))
c = fondu(c, pl.hexa("#3c2a1c"), .9 * lisse(.62, .25, AO[g]))
C[g], H[g], RUG[g] = c, .00025 * f1, .34 + .08 * f1
# œil : iris d'ambre, pupille large tournée un peu vers l'avant, cerne sombre
g = np.flatnonzero(M == 2)
v = (P[g] - an.OEIL.astype(F)) / an.R_OEIL
axe = an.REGARD + np.array([-.10, -.03, .12])
axe /= np.linalg.norm(axe)
e = np.arccos(np.clip(v @ axe.astype(F), -1, 1))
hu = np.cross([0, 1, 0], axe)
an_ = np.arctan2(v @ np.cross(axe, hu).astype(F), v @ hu.astype(F))
rais = bruit(np.stack([np.cos(an_) * 9, np.sin(an_) * 9, e * 1.2], 1), 1, 8)
c = fondu(np.tile(pl.hexa("#f3a51f"), (len(g), 1)), pl.hexa("#ffd35a"), lisse(.0, -1, v[:, 1]) * .9 + .25 * rais)
c = fondu(c, pl.hexa("#a3520f"), lisse(.72, .98, e) * .85 + .15 * rais)
c = fondu(c, pl.hexa("#140b0a"), np.maximum(lisse(.61, .56, e), lisse(1.00, 1.08, e)))
C[g], RUG[g], AO[g] = c, .05, np.clip(.35 + 1.0 * AO[g], 0, 1)
g = np.flatnonzero(M == 3)
C[g] = fondu(np.tile(pl.BRUN, (len(g), 1)), pl.ROUX_F, .5 + .4 * bruit(P[g], 60, 9))
RUG[g] = .6
# pattes : écailles jaunes ; griffes de corne
g = np.flatnonzero(M == 4)
q = P[g]
ec = np.abs(np.sin(np.where(y[g] > an.PIED[1] + .05, y[g] * 95, np.hypot(q[:, 0] - an.PIED[0], q[:, 2] - an.PIED[2]) * 105) + .5 * bruit(q, 24, 10)))
c = fondu(np.tile(JAUNE, (len(g), 1)), JAUNE_F, .25 + .4 * bruit(q, 16, 11) + .5 * lisse(.35, .05, ec))
c = fondu(c, pl.hexa("#9a5a1c"), .6 * lisse(.75, .3, AO[g]))
C[g], H[g], RUG[g] = c, .0022 * lisse(.0, .5, ec), .5
g = np.flatnonzero(M == 5)
C[g] = fondu(np.tile(pl.hexa("#3a3036"), (len(g), 1)), pl.hexa("#6d5a52"), .3 + .4 * bruit(P[g], 40, 12))
RUG[g] = .32


def pente(axe):
    k = np.zeros(TAILLE * TAILLE, F)
    k[ij] = H
    k = k.reshape(TAILLE, TAILLE)
    pos = np.zeros((TAILLE * TAILLE, 3), F)
    pos[ij] = P
    pos = pos.reshape(TAILLE, TAILLE, 3)
    l = np.linalg.norm(np.roll(pos, -1, axe) - np.roll(pos, 1, axe), axis=2)
    ok = np.roll(couvert, -1, axe) & np.roll(couvert, 1, axe) & (l < .03)
    return np.where(ok, (np.roll(k, -1, axe) - np.roll(k, 1, axe)) / np.maximum(l, 3e-4), 0).ravel()[ij]


REL[:, 2] = np.maximum(REL[:, 2], .25)
REL[:, 0] -= np.clip(pente(1), -.7, .7)
REL[:, 1] -= np.clip(pente(0), -.7, .7)
REL /= np.linalg.norm(REL, axis=1)[:, None]


def ecrit(nom, im):
    h, l = im.shape[:2]
    b = bpy.data.images.new(nom, l, h, alpha=False)
    b.colorspace_settings.name = "Non-Color"
    b.pixels.foreach_set(np.concatenate([np.clip(im, 0, 1), np.ones((h, l, 1), F)], 2).astype(F).ravel())
    b.filepath_raw, b.file_format = os.path.join(SORTIE, nom + ".png"), "PNG"
    b.save()


def remplit(v):
    im = np.zeros((TAILLE * TAILLE, 3), F)
    im[ij] = np.clip(v, 0, 1)
    pyr = [(im.reshape(TAILLE, TAILLE, 3), couvert[..., None].astype(F))]
    while pyr[-1][0].shape[0] > 4:
        c, w = pyr[-1]
        k = c.shape[0] // 2
        pyr.append((c.reshape(k, 2, k, 2, 3).sum((1, 3)), w.reshape(k, 2, k, 2, 1).sum((1, 3))))
    r = pyr[-1][0] / np.maximum(pyr[-1][1], 1e-6)
    for c, w in pyr[-2::-1]:
        r = np.where(w > 0, c / np.maximum(w, 1e-6), r.repeat(2, 0).repeat(2, 1))
    return r


ecrit("corps_couleur", remplit(C))
ecrit("corps_relief", remplit(REL * .5 + .5))
ecrit("corps_masques", remplit(np.stack([AO, RUG, 0 * AO], 1)))
for nom, im in zip(("couleur", "relief", "masques"), pl.atlas()):
    ecrit("plumes_" + nom, im)
dit("textures écrites, couverture", round(float(couvert.mean()), 3))


# ---- plumes en volume ----
def panache(Pg, loin):
    """Plumes de la nuque, du manteau, des épaules, de la poitrine, de la culotte et du croupion : posées sur la peau, des deux côtés."""
    if loin:
        return
    c = p[tri].mean(1)
    zones = [  # (où, écart, longueur, largeur, forme, pente, hauteur)
        (lambda x, y, z, ax: (z > .92) & (z < 1.44) & (ax < .55), .086, .270, .235, "H", .085, .015),           # collerette
        (lambda x, y, z, ax: (z > 1.40) & (z < 1.64) & (y < .90), .060, .175, .25, "H", .07, .010),           # haut du cou, plus petites
        (lambda x, y, z, ax: (z > 1.40) & (z < 1.78) & (y > .84), .060, .190, .24, "H", .20, .008),           # huppe basse
        (lambda x, y, z, ax: (y > .14) & (ax > .30) & (ax < .86) & (z > .02) & (z < .74), .110, .330, .30, "C", .10, .020),  # épaules
        (lambda x, y, z, ax: (y > .20) & (ax <= .34) & (z > -.9) & (z < .92), .135, .250, .32, "C", .06, .010),              # manteau et dos
        (lambda x, y, z, ax: (y < .14) & (z > .30) & (z < 1.05) & (ax < .60), .115, .270, .25, "H", .07, .008),              # poitrine
        (lambda x, y, z, ax: (y < -.42) & (y > -.84) & (abs(z + .38) < .30) & (ax > .08), .105, .220, .30, "H", .22, .010),  # culotte
        (lambda x, y, z, ax: (z < -.80) & (z > -1.40), .110, .270, .30, "C", .10, .012),                                    # croupion
    ]
    t, u = np.array(pl.PAS_T["H"]), np.array([-1., 0, 1])
    for ou, ecart, l, w, sorte, leve, h in zones:
        g = ou(c[:, 0], c[:, 1], c[:, 2], np.abs(c[:, 0])) & ~libre(c)
        r0, n0 = pl.semis(p, tri[g], nf[g], lambda x: np.full(len(x), ecart, F), R, 9000)
        lg = l * R.uniform(.85, 1.15, len(r0))
        G = grille_plumes(r0, n0, lg, lg * w, sorte, t, u, np.full(len(lg), leve) * R.uniform(.7, 1.3, len(lg)), h)
        fond, _, _, _, dos = pl.teintes(r0.astype(F), n0.astype(F), R)
        W = an.poids_peau(r0.astype(F))
        for i in range(len(r0)):
            roux = dos[i] > .5
            teinte = np.clip(fond[i] / (pl.ROUX if roux else pl.CREME), .55, 1.35)
            Pg.feuille(G[i], ("RX%d" if roux else "CR%d") % (i % 2), t, u, teinte, np.broadcast_to(W[i], (len(t), 3, len(NOMS))))
    dit("plumes en volume du corps", len(Pg.v))


def pese(o, W):
    for i, nom in enumerate(NOMS):
        g = o.vertex_groups.new(name=nom)
        for v in np.unique(np.round(W[:, i], 3)):
            if v > 0:
                g.add(np.flatnonzero(np.round(W[:, i], 3) == v).tolist(), float(v), "REPLACE")


for suffixe in ("", "_loin"):
    Pg = pl.Plumage(bool(suffixe))
    pl.ailes(Pg)
    pl.queue(Pg)
    panache(Pg, bool(suffixe))
    v, f, uv, coul, W = Pg.fini()
    o = objet("aigle_plumes" + suffixe, v, f)
    me = o.data
    ld = np.empty(len(me.loops), int)
    me.loops.foreach_get("vertex_index", ld)
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", uv[ld].ravel())
    me.color_attributes.new("Color", "FLOAT_COLOR", "POINT").data.foreach_set("color", np.concatenate([coul, np.ones((len(coul), 1), F)], 1).ravel())
    pese(o, W)
    # triangles : la face haute d'une plume cambrée doit se couper partout pareil
    choisit([o])
    o.modifiers.new("t", "TRIANGULATE")
    bpy.ops.object.modifier_apply(modifier="t")
    dit(o.name, len(me.polygons), "triangles", len(me.vertices), "sommets")

# ---- corps d'un seul tenant, poids compris ----
for nom, o in bas.items():
    q = places(o)
    G_ = q[:, 0] >= 0
    if nom == "peau":
        W = an.poids_peau(q)
    elif nom == "bec_haut":
        W = an.rigide(len(q), "tete")
    elif nom == "bec_bas":
        W = an.rigide(len(q), "bec")
    else:
        W = np.zeros((len(q), len(NOMS)), F)
        for s, g in (("G", G_), ("D", ~G_)):
            W[g] = {"oeil": lambda m: an.rigide(m, "tete"), "paupiere": lambda m: an.rigide(m, "paupiere_" + s), "pattes": lambda m: an.poids_patte(q[g], s),
                    "griffes": lambda m: an.rigide(m, "serre_" + s)}[nom](int(g.sum()))
    pese(o, W)
    uvl = o.data.uv_layers[0].data
    uv = np.empty(len(uvl) * 2, F)
    uvl.foreach_get("uv", uv)
    uv[::2] -= uv[::2] > 1
    uvl.foreach_set("uv", uv)
    o.data.materials.clear()
    o.data.attributes.remove(o.data.attributes["matiere"])
choisit(tous, bas["peau"])
bpy.ops.object.join()
corps = bas["peau"]
corps.name = corps.data.name = "aigle_corps"
loin = corps.copy()
loin.data = corps.data.copy()
loin.name = loin.data.name = "aigle_corps_loin"
sc.collection.objects.link(loin)
choisit([loin])
m = loin.modifiers.new("d", "DECIMATE")
m.ratio = .17
bpy.ops.object.modifier_apply(modifier="d")
dit("aigle_corps", len(corps.data.polygons), "loin", len(loin.data.polygons))
for o in [*[h for h in hd.values()], plumes_hd]:
    bpy.data.objects.remove(o)
for im in list(bpy.data.images):
    bpy.data.images.remove(im)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SORTIE, "base.blend"))
dit("fini")
