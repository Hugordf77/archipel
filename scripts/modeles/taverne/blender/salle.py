"""Toute la salle de la taverne : la construit, calcule ses creux et la portée de ses feux, écrit les fichiers du jeu.
  salle.py -- <dossier> croquis   vue rapide au cadrage de la référence (forme seule)
  salle.py -- <dossier> forme     la salle seule, la lumière calculée gardée (assez quand la lumière ne change pas)
  salle.py -- <dossier> jeu       public/modeles/taverne/salle.glb, lueurs.bin et src/essais/taverne/salle.json"""
import json
import math
import os
import sys
import time

sys.dont_write_bytecode = True
ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

import batir  # noqa: E402
import maillage as K  # noqa: E402
import meubler as Q  # noqa: E402

t0 = time.time()
dit = lambda *a: print("SALLE", f"{time.time() - t0:.0f}s", *a, flush=True)
DOS, ORDRE = sys.argv[sys.argv.index("--") + 1:][:2]
RACINE = os.path.abspath(os.path.join(ICI, "../../../.."))
MECHE = {"bougie": 0.104, "bougie_haute": 0.134, "bougie_basse": 0.062}

batir.batir()
Q.meubler()
dit("triangles", sum(K.S.triangles().values()), K.S.triangles())


def camera(o, l=1254, h=706):
    sc = bpy.context.scene
    c = bpy.data.cameras.new("c")
    c.sensor_width, c.lens, c.clip_start = 36, 36 * 950 / 1672, 0.05
    c.shift_y = (632 - 470.5) / 1672  # l'horizon de l'image est bas, ses verticales restent droites
    q = bpy.data.objects.new("c", c)
    q.location = (0, 0, 1.25)
    a = math.radians(35)
    q.rotation_euler = Vector((-math.sin(a), math.cos(a), 0)).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(q)
    sc.camera = q
    sc.render.resolution_x, sc.render.resolution_y = l, h
    sc.render.filepath = o
    bpy.ops.render.render(write_still=True)


if ORDRE == "croquis":
    K.ecrire(f"{DOS}/croquis.glb", {})
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    couleurs = {"bois": (0.42, 0.25, 0.15), "pierre": (0.70, 0.65, 0.56), "fer": (0.2, 0.2, 0.2), "dalle": (0.62, 0.55, 0.50), "ardoise": (0.06, 0.06, 0.07), "tissu": (0.6, 0.1, 0.14)}
    for nom, l in K.S.lots.items():
        if nom == "ombre":
            continue
        a = K.fondre(l)
        me = bpy.data.meshes.new(nom)
        me.from_pydata(K.VERS(a["P"]).tolist(), [], a["F"].tolist())
        c = me.color_attributes.new("c", "FLOAT_COLOR", "POINT")
        rgb = np.ones((len(a["P"]), 4), np.float32)
        rgb[:, :3] = (np.clip(a["C"], 0, 1) * np.array(couleurs.get(nom, (1, 1, 1)))) ** 2.2
        c.data.foreach_set("color", rgb.ravel())
        me.color_attributes.active_color = c
        sc.collection.objects.link(bpy.data.objects.new(nom, me))
    for nom, P in Q.POSES.items():
        for x, y, z, cap, k in P:
            if nom == "chainon":
                continue
            bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius={"tonneau": 0.4, "tabouret_rouge": 0.23, "lanterne": 0.12, "banniere_rouge": 0.02}.get(nom, 0.04), depth=(d := {"tonneau": 0.85, "tabouret_rouge": 0.76, "lanterne": 0.43, "banniere_rouge": 2.2}.get(nom, 0.12)),
                                                location=(x, -z, y + (-d / 2 if nom in ("lanterne", "banniere_rouge") else d / 2)))
    sc.render.engine = "BLENDER_WORKBENCH"
    s = sc.display.shading
    s.light, s.color_type, s.show_cavity, s.cavity_type, s.show_shadows = "STUDIO", "VERTEX", True, "BOTH", False
    sc.view_settings.view_transform = "Standard"
    camera(f"{DOS}/croquis.png")
    dit("RENDU croquis")
    sys.exit(0)

ao, _ = K.creux(ech=32)
dit("creux", {k: round(float(v.mean()), 2) for k, v in ao.items()})
# ---------------------------------------------------------------- portée des feux : grille de 0,4 m, rayons contre la vraie salle
PV, PF, ALB, m = [], [], [], 0
MOY = {"bois": (0.42, 0.25, 0.15), "pierre": (0.70, 0.65, 0.56), "dalle": (0.70, 0.65, 0.56), "tissu": (0.5, 0.12, 0.14)}
for nom, l in K.S.lots.items():
    if nom in ("feuille", "verre", "fer", "braise"):
        continue
    a = K.fondre(l)
    PV.append(K.VERS(a["P"]))
    PF.append(a["F"] + m)
    c = a["C"][a["F"][:, 0]] * np.array(MOY.get(nom, (0.6, 0.6, 0.6))) if nom != "ombre" else np.full((len(a["F"]), 3), 0.3)
    ALB.append((np.clip(c, 0, 1) ** 2.2).mean(1))
    m += len(a["P"])
arbre = BVHTree.FromPolygons(np.concatenate(PV).tolist(), np.concatenate(PF).tolist(), all_triangles=True)
ALB = np.concatenate(ALB)

# un sommet pris dans une autre pièce (bout d'une planche sous un cadre) assombrirait toute sa face : on y lit le creux du milieu de la face
VOI = [(math.cos(i * 2.4) * math.sqrt((i + 0.5) / 14), math.sin(i * 2.4) * math.sqrt((i + 0.5) / 14)) for i in range(14)]
nb = 0
for nom, v in ao.items():
    if nom in ("feuille", "braise", "ombre"):
        continue
    a = K.fondre(K.S.lots[nom])
    P, F_ = K.VERS(a["P"]), a["F"]
    nf = np.cross(P[F_[:, 1]] - P[F_[:, 0]], P[F_[:, 2]] - P[F_[:, 0]])
    aire = np.linalg.norm(nf, axis=1)
    grand = np.full(len(P), -1)
    for f in np.argsort(aire):
        grand[F_[f]] = f
    memo = {}
    for i in np.nonzero(v < 0.14)[0]:
        f = grand[i]
        if f < 0 or aire[f] < 2e-5:
            continue
        if f not in memo:
            n_ = Vector(nf[f] / aire[f])
            c = Vector(P[F_[f]].mean(0)) + n_ * 0.004
            t_ = n_.orthogonal().normalized()
            b_ = n_.cross(t_)
            memo[f] = sum(arbre.ray_cast(c, t_ * x + b_ * y + n_ * math.sqrt(max(0.02, 1 - x * x - y * y)), 0.7)[0] is None for x, y in VOI) / len(VOI)
        v[i] = max(v[i], 0.85 * memo[f])
        nb += 1
dit("creux repris", nb, {k: round(float(v.mean()), 2) for k, v in ao.items()})
n = K.ecrire(f"{RACINE}/public/modeles/taverne/salle.glb", ao)
dit("ECRIT salle.glb", n)


def plan(lueurs):
    json.dump({"salle": dict(x0=batir.X0, xr=batir.XR, x1=batir.X1, z0=batir.Z0, zr=batir.ZR, z1=batir.Z1, egout=batir.EGOUT, faite=batir.FAITE, zc=batir.ZC, galerie=batir.GAL),
               "lueurs": lueurs, "fenetres": batir.FENETRES, "boites": batir.BOITES, "poses": Q.POSES}, open(JSON, "w"), separators=(",", ":"))


JSON = f"{RACINE}/src/essais/taverne/salle.json"
if ORDRE == "forme":
    plan(json.load(open(JSON))["lueurs"])
    dit("ECRIT salle.json", "boites", len(batir.BOITES))
    sys.exit(0)

PAS = 0.4
A, B = np.array([batir.XR - 0.2, -0.2, batir.Z0 - 0.2]), np.array([batir.X1 + 0.2, 11.8, batir.Z1 + 0.2])
D = np.ceil((B - A) / PAS).astype(int) + 1  # nœuds en x, y, z
G = np.stack(np.meshgrid(*[A[i] + np.arange(D[i]) * PAS for i in range(3)], indexing="ij"), -1).reshape(-1, 3)
R = K.VERS(G)
toit = np.array([batir.toit(z) for z in G[:, 2]])
vif = (G[:, 0] > batir.XR) & (G[:, 0] < batir.X1) & (G[:, 2] > batir.Z0) & (G[:, 2] < batir.Z1) & (G[:, 1] > 0) & (G[:, 1] < toit) & ~((G[:, 0] < batir.X0) & (G[:, 2] > batir.ZR))
for i in np.nonzero(vif)[0]:  # un nœud dans la matière ne compte pas
    p, no, _, d = arbre.find_nearest(R[i])
    if d < 0.3 and (Vector(R[i]) - p).dot(no) < 0:
        vif[i] = False
VIF = np.nonzero(vif)[0]
dit("grille", D.tolist(), len(VIF), "noeuds")
F = {k: np.zeros((len(G), 4)) for k in ("lampes", "feu", "ciel")}


def source(champ, p, force, portee, recul, n=None, aire=0.0):
    """p dans le repère du jeu ; n : normale d'une fenêtre."""
    q = K.VERS(np.array([p], float))[0]
    d = q - R[VIF]
    dd = (d * d).sum(1)
    e = force / (dd + recul)
    if n is not None:
        c = -(d @ K.VERS(np.array([n], float))[0]) / np.sqrt(dd + 1e-6)
        e = force * np.maximum(c, 0) * aire / (math.pi * dd + aire)
    e = e * np.clip(1 - dd / portee**2, 0, 1) ** 2
    s = Vector(q)
    lon = np.sqrt(dd)
    dirs = d / np.maximum(lon, 1e-6)[:, None]
    for j in np.nonzero(e > 0.004)[0]:
        if lon[j] > 0.3 and arbre.ray_cast(s, Vector(-dirs[j]), lon[j] - 0.12)[0] is not None:
            continue
        i = VIF[j]
        champ[i, :3] += d[j] / max(lon[j], 1e-6) * e[j]
        champ[i, 3] += e[j]


for x, y, z, cap, k in Q.POSES["lanterne"]:
    source(F["lampes"], (x, y - 0.31, z), 1.0, 9.0, 0.42)
dit("lanternes", len(Q.POSES["lanterne"]))
bougies = [(x, y + MECHE[nom] * k + 0.03 * k, z) for nom in MECHE for x, y, z, cap, k in Q.POSES[nom]]
lustre = [b for b in bougies if b[1] > 3.5 and math.hypot(b[0] + 4.2, b[2] + 5.58) < 1.8]
for b in lustre:
    source(F["lampes"], b, 0.80, 15.0, 0.45)
for b in bougies:
    if b not in lustre:
        source(F["lampes"], b, 0.34, 6.0, 0.30)
dit("bougies", len(bougies), "dont lustre", len(lustre))
for y, z, f in ((1.04, -3.45, 2.6), (1.24, -3.68, 1.7), (1.24, -3.22, 1.7)):
    source(F["feu"], (-7.72, y, z), f, 15.0, 0.75)
for f in batir.FENETRES:
    c, t, no = (np.array(f[k]) for k in "ctn")
    for i in (-1, 1):
        for j in (-1, 0, 1):
            source(F["ciel"], c + t * i * f["l"] * 0.25 + np.array([0, j * f["h"] * 0.3, 0]) + no * 0.62, 1.0, 40, 0, no, f["l"] * f["h"] / 6)
dit("feu et ciel")

# ce que murs, bois et dalles se renvoient : deux rebonds, 32 rayons par nœud
ND = 20
i = np.arange(ND) + 0.5
ph, th = np.arccos(1 - 2 * i / ND), math.pi * (1 + 5**0.5) * i
W = np.column_stack([np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)])
WB = [Vector(v) for v in K.VERS(W)]
HI, HN, HA, HP = [], [], [], []
vide = (0, 0, 0)
for i in VIF:
    o = Vector(R[i])
    for w in WB:
        p, no, f, d = arbre.ray_cast(o, w, 30.0)
        if p is None:
            HP.append(vide), HN.append(vide), HA.append(0.0)
        else:
            if no.dot(w) > 0:
                no = -no
            HP.append((p.x + no.x * 0.22, p.y + no.y * 0.22, p.z + no.z * 0.22)), HN.append(no[:]), HA.append(ALB[f])
JEU = lambda P: np.column_stack([P[:, 0], P[:, 2], -P[:, 1]])
HP, HN, HA = JEU(np.array(HP)), JEU(np.array(HN)), np.array(HA)
dit("rebonds", len(HA), "rayons")


def combler(c):
    """Les nœuds pris dans la matière prennent la valeur de leurs voisins : aucun bord noir contre les murs."""
    a, ok = c.reshape(*D, 4).copy(), vif.reshape(D).copy()
    for _ in range(4):
        s, n = np.zeros_like(a), np.zeros(D)
        for ax in range(3):
            for g in (-1, 1):
                b, o = np.roll(a, g, ax), np.roll(ok, g, ax)
                s += b * o[..., None]
                n += o
        neuf = ~ok & (n > 0)
        a[neuf] = s[neuf] / n[neuf][:, None]
        ok |= neuf
    return a.reshape(-1, 4)


def lire(c, P):
    q = np.clip((P - A) / PAS, 0, np.array(D) - 1.001)
    b = q.astype(int)
    f = q - b
    a, o = c.reshape(*D, 4), 0
    for k in range(8):
        e = [(k >> j) & 1 for j in range(3)]
        w = np.prod([f[:, j] if e[j] else 1 - f[:, j] for j in range(3)], axis=0)
        o = o + a[b[:, 0] + e[0], b[:, 1] + e[1], b[:, 2] + e[2]] * w[:, None]
    return o


for nom, c in F.items():
    direct = c.copy()
    total = c.copy()
    for _ in range(3):
        e = lire(combler(total), HP)
        E = np.maximum(0.2 * e[:, 3] + 0.8 * (e[:, :3] * HN).sum(1), 0) * HA * 1.9  # bois et pierre réels, un peu généreux : la salle baigne
        L = (E * (4 / ND)).reshape(-1, ND)
        r = np.zeros_like(c)
        r[VIF, :3] = L @ W
        r[VIF, 3] = L.sum(1)
        total = direct + r
    F[nom] = combler(total)
    dit(nom, "direct", round(float(direct[VIF, 3].mean()), 3), "avec rebonds", round(float(total[VIF, 3].mean()), 3))
# x le plus rapide, puis y, puis z ; trois champs à la suite, demi-précision
b = np.concatenate([F[k].reshape(*D, 4).transpose(2, 1, 0, 3).ravel() for k in ("lampes", "feu", "ciel")]).astype("<f2")
b.tofile(f"{RACINE}/public/modeles/taverne/lueurs.bin")
plan(dict(origine=A.tolist(), pas=PAS, noeuds=D.tolist()))
dit("ECRIT lueurs.bin", b.nbytes, "boites", len(batir.BOITES))
