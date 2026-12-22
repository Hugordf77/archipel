"""Golem sculpté : charge les blocs du cache, calcule les masques de lieu, pose matériaux et yeux (étapes 3 à 5)."""
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atelier as at  # noqa: E402
import champ  # noqa: E402
import decoupe  # noqa: E402
import details  # noqa: E402
import matieres  # noqa: E402
import tete  # noqa: E402
from cotes import BLOCS  # noqa: E402

CACHE = os.path.join(at.ICI, "../../../../captures/blender/golem/cache")
F = np.float32


def maillage(nom, p, tri, lisse=True):
    me = bpy.data.meshes.new(nom)
    me.vertices.add(len(p))
    me.vertices.foreach_set("co", np.asarray(p, F).ravel())
    k = tri.shape[1]
    me.loops.add(tri.size)
    me.loops.foreach_set("vertex_index", tri.astype(np.int32).ravel())
    me.polygons.add(len(tri))
    me.polygons.foreach_set("loop_start", np.arange(0, tri.size, k, dtype=np.int32))
    me.polygons.foreach_set("use_smooth", np.full(len(tri), lisse))
    me.update(calc_edges=True)
    return me


def normales(me):
    n = np.empty(len(me.vertices) * 3, F)
    me.vertex_normals.foreach_get("vector", n)
    return n.reshape(-1, 3)


def attribut(me, nom, v):
    a = me.attributes.new(nom, "FLOAT_COLOR", "POINT")
    a.data.foreach_set("color", np.asarray(v, F).ravel())


def blocs(hd, mat):
    cps = champ.corps(at.CALAGE)
    # distance aux tracés de runes, tous blocs confondus : la mousse les laisse libres
    traces = []
    for nom in details.RUNES:
        c, n, d, _ = cps[nom]
        t = details.rune(nom, c, n, d)[0] + c
        cache = champ.distances(cps, t, sauf=nom)
        print("RUNE", nom, "points", len(t), "recouverts par un voisin :", int((cache < 0).sum()), "centre", t.mean(0).round(2))
        traces.append(t)
    objets = []
    for b in BLOCS:
        nom = b[0]
        z = np.load(os.path.join(CACHE, nom + ".npz"))
        c = z["c"]
        me = maillage("ROC_" + nom, z["p"], z["t"])
        p, n = z["p"] + c, normales(me)
        j = champ.distances(cps, p, sauf=nom)
        loin = libre(p, traces)
        m = champ.mousse(p, n, j) * loin
        if nom in champ.TETE:
            m = .75 * champ.lisse(.62, .9, n[:, 2] + .25 * champ.bruit(p.astype(F), 9, 3)) * (nom == "crane")
        v = np.clip(m * 1.5 + .35 * np.clip(1 - j / .06, 0, 1) * (n[:, 2] > -.2), 0, 1) * loin
        terre = champ.lisse(.17, .02, p[:, 2])
        mas = z["m"].copy()
        if nom in ("visage", "nez"):
            mas[:, 3] = np.maximum(mas[:, 3], tete.halo_yeux(p))
        attribut(me, "masques", mas)
        creux = np.clip(1 - np.maximum(j, 0) / .035, 0, 1)
        if nom in ("visage", "nez"):  # la suie s'accumule sous l'arcade et sous le nez
            creux = np.maximum(creux, .9 * champ.lisse(champ.px(0, 54)[1], champ.px(0, 47)[1], p[:, 2]))
            creux = np.maximum(creux, .8 * (nom == "nez") * champ.lisse(-.55, -.85, n[:, 2]))
        attribut(me, "lieu", np.stack([creux, m, v, terre], 1))
        ori = decoupe.articulation(nom, c, (b[4] - b[3]) / 240)
        me.transform(__import__("mathutils").Matrix.Translation(Vector(c) - ori))
        me.materials.append(mat)
        o = bpy.data.objects.new("ROC_" + nom, me)
        o.location = ori
        hd.objects.link(o)
        objets.append(o)
    return cps, traces, objets


def libre(p, traces, rayon=.10):
    """0 sur une rune, 1 au-delà de `rayon`."""
    e = np.full(len(p), 9.0)
    for t in traces:
        pres = np.flatnonzero(((p - t.mean(0)) ** 2).sum(1) < .6 ** 2)
        for a, b in zip(t[:-1], t[1:]):
            q, ab = p[pres] - a, b - a
            s = np.clip(q @ ab / (ab @ ab), 0, 1)
            e[pres] = np.minimum(e[pres], np.linalg.norm(q - s[:, None] * ab, axis=1))
    return champ.lisse(.03, rayon, e)


def yeux(hd):
    """Deux braises rondes, à peine étirées, au fond des orbites."""
    mat = matieres.oeil()
    for nom, (x, y) in zip("DG", tete.YEUX_PX):
        k, t = 32, np.linspace(0, 2 * np.pi, 32, endpoint=False)
        anneaux = [(1.0, 0.0, 0.0), (.72, -.014, .55), (.40, -.022, .9)]
        pts = np.concatenate([np.stack([np.cos(t) * .037 * e, np.full(k, dy), np.sin(t) * .034 * e], 1) for e, dy, _ in anneaux] + [[[0, -.025, 0]]])
        pts = pts + tete.m(x, y, tete.AVANT_VISAGE + .088)
        tri = []
        for b in range(2):
            tri += [(b * k + i, b * k + (i + 1) % k, b * k + k + i) for i in range(k)] + [(b * k + (i + 1) % k, b * k + k + (i + 1) % k, b * k + k + i) for i in range(k)]
        tri += [(2 * k + i, 2 * k + (i + 1) % k, 3 * k) for i in range(k)]
        me = maillage("OEIL_" + nom, pts, np.array(tri))
        me.attributes.new("coeur", "FLOAT", "POINT").data.foreach_set("value", np.concatenate([np.full(k, c) for _, _, c in anneaux] + [[1.0]]).astype(F))
        me.materials.append(mat)
        hd.objects.link(bpy.data.objects.new("OEIL_" + nom, me))


def pierre(hd):
    mat, sombre = matieres.roche(), matieres.simple("MAT_noyau", "#2A211B", .95)
    cps, traces, objets = blocs(hd, mat)
    liste = [cps[b[0]] for b in BLOCS if b[0] not in champ.TETE]
    p, q = decoupe.noyau(liste)
    me = maillage("NOYAU_sombre", p, q)
    me.materials.append(sombre)
    hd.objects.link(bpy.data.objects.new("NOYAU_sombre", me))
    ce = bpy.data.collections.new("GOLEM_HD_ECLATS")
    hd.children.link(ce)
    decoupe.eclats(liste, p, ce, mat)
    for me in bpy.data.meshes:
        if me.name.startswith("ECLAT_"):
            attribut(me, "masques", np.zeros((len(me.vertices), 4)))
            attribut(me, "lieu", np.tile([.45, 0, .25, 0], (len(me.vertices), 1)))
    yeux(hd)
    return cps, traces, objets


def gros_plan(rig, pivot, sortie, nom, cible, az, haut, dist, taille=900):
    import math
    sc = bpy.context.scene
    cam = bpy.data.objects.get("GP_" + nom) or bpy.data.objects.new("GP_" + nom, bpy.data.cameras.new("GP_" + nom))
    if not cam.users_collection:
        rig.objects.link(cam)
    cam.data.lens = 85
    a, h, v = math.radians(az), math.radians(haut), Vector(cible)
    cam.location = v + Vector((math.sin(a) * math.cos(h), -math.cos(a) * math.cos(h), math.sin(h))) * dist
    cam.rotation_euler = (v - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.camera, pivot.rotation_euler.z = cam, a
    rx, ry = sc.render.resolution_x, sc.render.resolution_y
    sc.render.resolution_x = sc.render.resolution_y = taille
    sc.render.filepath = os.path.join(sortie, "gp_" + nom + ".png")
    bpy.ops.render.render(write_still=True)
    sc.render.resolution_x, sc.render.resolution_y = rx, ry


if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1:]
    sortie = os.path.abspath(a[0])
    hd, rig, cams, pivot = at.scene(int(a[1]))
    bpy.context.scene.render.resolution_percentage = 150
    cps, traces, objets = pierre(hd)
    at.controle(objets, "ROC_noyau_torse")
    at.rend_vues(cams, pivot, sortie)
    bpy.context.scene.render.resolution_percentage = 100
    gros_plan(rig, pivot, sortie, "visage", (.07, -.4, 3.62), -8, 0, 2.6)
    gros_plan(rig, pivot, sortie, "pectoral", (.2, -.5, 3.05), -12, 4, 3.4)
    at.enregistre(cams, pivot, os.path.join(sortie, "golem_05_pierre.blend"))
