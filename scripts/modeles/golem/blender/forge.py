"""Sculpte les blocs en parallèle et garde le résultat en cache (captures/blender/golem/cache/<bloc>.npz).

Usage : blender --background --factory-startup --python forge.py -- <dossier du cache> <part> <nombre de parts> [bloc ...]
Un bloc déjà en cache avec les mêmes cotes et la même version n'est pas refait.
"""
import hashlib
import os
import sys
import time

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import details  # noqa: E402
import sculpture  # noqa: E402
from atelier import CALAGE, ICI  # noqa: E402
from cotes import BLOCS  # noqa: E402
from roches import plans  # noqa: E402

VERSION = "2"  # fissures à fond plat


def signature(b):
    nom = b[0]
    s = repr((VERSION, b, CALAGE["blocs"].get(nom), details.RUNES.get(nom), details.TRACES.get(nom), details.FENTES.get(nom)))
    if nom in ("crane", "visage", "nez"):
        with open(os.path.join(ICI, "tete.py")) as t:
            s += t.read()
    return hashlib.md5(s.encode()).hexdigest()


def allege(me, cible):
    """Réduit aux triangles utiles : beaucoup sur les arêtes et les fentes, peu sur les plans."""
    o = bpy.data.objects.new("tmp", me)
    bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new("d", "DECIMATE")
    m.ratio = min(1, cible / (2 * len(me.polygons)))
    m.use_collapse_triangulate = True
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    r = bpy.data.meshes.new_from_object(ev)
    bpy.data.objects.remove(o)
    return r


def forge(b, dossier):
    nom, fic = b[0], os.path.join(dossier, b[0] + ".npz")
    sig = signature(b)
    if os.path.exists(fic) and str(np.load(fic)["sig"]) == sig:
        return
    t = time.time()
    c, n, d, s = plans(b, CALAGE["blocs"].get(nom))
    taille = float((s.max(0) - s.min(0)).mean())
    pas = float(np.clip(taille * .0058, .003, .0055))
    if nom in details.RUNES:
        pas = min(pas, .0045)
    if nom in ("visage", "nez", "crane"):
        pas = .003
    pts, q, m = sculpture.sculpte(nom, n, d, pas=pas, sol=-c[2] if s[:, 2].min() < -c[2] else None, **details.options(nom, c, n, d))
    me = sculpture.maillage(nom, pts, q, m)
    e = s.max(0) - s.min(0)
    aire = np.pi * ((e[0] * e[1]) ** 1.6 / 3 + (e[0] * e[2]) ** 1.6 / 3 + (e[1] * e[2]) ** 1.6 / 3) ** (1 / 1.6)
    r = allege(me, 12000 + 28000 * aire + 30000 * (nom in details.RUNES) + 50000 * (nom in ("visage", "crane")))
    p = np.empty(len(r.vertices) * 3, np.float32)
    r.vertices.foreach_get("co", p)
    r.calc_loop_triangles()
    tri = np.empty(len(r.loop_triangles) * 3, np.int32)
    r.loop_triangles.foreach_get("vertices", tri)
    col = np.empty(len(r.vertices) * 4, np.float32)
    r.attributes["masques"].data.foreach_get("color", col)
    np.savez(fic, p=p.reshape(-1, 3), t=tri.reshape(-1, 3), m=col.reshape(-1, 4), c=c, sig=sig)
    print("FORGE", nom, "pas", round(pas * 1000, 1), "mm", len(pts), "->", len(p) // 3, "sommets", round(time.time() - t, 1), "s", flush=True)
    for x in (me, r):
        bpy.data.meshes.remove(x)


if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1:]
    os.makedirs(a[0], exist_ok=True)
    noms = a[3:]
    ordre = sorted(BLOCS, key=lambda b: -(b[2] - b[1]) * (b[4] - b[3]) * b[6])
    for b in [b for b in ordre if not noms or b[0] in noms][int(a[1])::int(a[2])]:
        forge(b, a[0])
