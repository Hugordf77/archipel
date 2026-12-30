"""Construit l'extérieur de la taverne (dehors.py) et l'écrit.
  exterieur.py -- <dossier> croquis   quatre vues comme l'image de référence (formes et couleurs seules)
  exterieur.py -- <dossier> jeu       public/modeles/taverne/{dehors,jardin,dehors-bistrot}.glb et src/essais/taverne/dehors.json
  exterieur.py -- <dossier> bistrot   dehors-bistrot.glb seul (tables et chaises de fer forgé), quelques secondes"""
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

import bistrot  # noqa: E402
import dehors as D  # noqa: E402
import jardin as J  # noqa: E402
import maillage as K  # noqa: E402
import parure  # noqa: E402
import trattoria  # noqa: E402

t0 = time.time()
dit = lambda *a: print("SALLE", f"{time.time() - t0:.0f}s", *a, flush=True)
DOS, ORDRE = sys.argv[sys.argv.index("--") + 1:][:2]
RACINE = os.path.abspath(os.path.join(ICI, "../../../.."))


def bistrot_():
    garde, K.S.lots = K.S.lots, {}
    bistrot.modeler()
    dit("bistrot", K.S.triangles())
    dit("ECRIT dehors-bistrot.glb", K.ecrire(f"{RACINE}/public/modeles/taverne/dehors-bistrot.glb", K.creux(portee=0.12, ech=24, sans=("coussin_bistrot",))[0], (0.5, 0.5, 0.5)))
    K.S.lots = garde


if ORDRE == "bistrot":
    bistrot_()
    sys.exit(0)
D.batir_dehors()
parure.parer()
TABLES = trattoria.dresser()
T = K.S.triangles()
dit("dehors", sum(T.values()), T)
MAISON = K.S.lots
JARDIN = J.modeler()
G = {k.split("-")[0]: v for k, v in K.S.triangles().items()}
manque = set(D.PLANTES) - set(G)
assert not manque, manque
dit("jardin", sum(G.values()), "modelés,", sum(len(p) for p in D.PLANTES.values()), "plantes,", sum(G[n] * len(p) for n, p in D.PLANTES.items()), "triangles semés", {n: (len(p), G[n] * len(p)) for n, p in D.PLANTES.items()})

if ORDRE == "croquis":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    TON = {"bois": (0.60, 0.36, 0.20), "pierre": (0.70, 0.62, 0.55), "tuile": (0.42, 0.48, 0.72), "enduit": (0.93, 0.87, 0.78), "fer": (0.25, 0.25, 0.26), "dalle": (0.66, 0.58, 0.50), "peint": (0.40, 0.60, 0.95), "ardoise": (0.1, 0.1, 0.1)}
    GEO = {}
    for nom, l in [*MAISON.items(), *JARDIN.items()]:
        a = K.fondre(l)
        me = bpy.data.meshes.new(nom)
        me.from_pydata(K.VERS(a["P"]).tolist(), [], a["F"].tolist())
        c = me.color_attributes.new("c", "FLOAT_COLOR", "POINT")
        rgb = np.ones((len(a["P"]), 4), np.float32)
        rgb[:, :3] = (np.clip(a["C"], 0, 1) * np.array(TON.get(nom.split("-")[-1], (1, 1, 1)))) ** 2.2
        c.data.foreach_set("color", rgb.ravel())
        me.color_attributes.active_color = c
        if l is JARDIN.get(nom):
            GEO[nom.split("-")[0]] = me
        else:
            sc.collection.objects.link(bpy.data.objects.new(nom, me))
    for nom, P in D.PLANTES.items():
        for x, y, z, cap, k in P:
            o = bpy.data.objects.new(nom, GEO[nom])
            o.location, o.rotation_euler, o.scale = (x, -z, y), (0, 0, cap), (k, k, k)
            sc.collection.objects.link(o)
    for nom, P in D.POSES.items():
        for x, y, z, cap, k in P:
            if nom in ("tonneau", "lanterne"):
                d = 0.8 if nom == "tonneau" else 0.43
                bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=(0.4 if nom == "tonneau" else 0.12) * k, depth=d * k, location=(x, -z, y + (d * k / 2 if nom == "tonneau" else -d * k / 2)))
    sc.render.engine = "BLENDER_WORKBENCH"
    s = sc.display.shading
    s.light, s.color_type, s.show_cavity, s.cavity_type, s.show_shadows = "STUDIO", "VERTEX", True, "BOTH", True
    s.shadow_intensity = 0.35
    sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x, sc.render.resolution_y = 960, 640
    c = bpy.data.cameras.new("c")
    c.lens = 50
    o = bpy.data.objects.new("c", c)
    sc.collection.objects.link(o)
    sc.camera = o
    VUES = ((-1.6, 5, 42), (-24, 9, 34), (33, 9, 22), (-26, 11, -36))
    for i, (x, y, z) in enumerate(VUES):
        o.location = (x, -z, y)
        o.rotation_euler = (Vector((-1.8, 4.5, 7.3)) - Vector(o.location)).to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = f"{DOS}/dehors-{i}.png"
        bpy.ops.render.render(write_still=True)
    dit("RENDU croquis")
    sys.exit(0)

n = K.ecrire(f"{RACINE}/public/modeles/taverne/jardin.glb", {})
dit("ECRIT jardin.glb", n)
K.S.lots = MAISON
ao, _ = K.creux(portee=0.9, ech=24, sans=("feuille", "vitre", "terre", "ardoise"))
dit("creux")
n = K.ecrire(f"{RACINE}/public/modeles/taverne/dehors.glb", ao, (0.62, 0.55, 0.55))
json.dump({"boites": D.BOITES, "poses": D.POSES, "plantes": D.PLANTES, "tables": TABLES}, open(f"{RACINE}/src/essais/taverne/dehors.json", "w"), separators=(",", ":"))
dit("ECRIT dehors.glb", n, "boites", len(D.BOITES))
bistrot_()
