"""Golem, étape 1 : volumes simples et silhouette dans les 4 vues.

Usage : blender --background --factory-startup --python volumes.py -- <dossier de sortie> [echantillons]
Chaque bloc est l'enveloppe convexe de points irréguliers posés sur une superellipsoïde (graine propre au bloc).
"""
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atelier as at  # noqa: E402
from atelier import CALAGE  # noqa: E402
from cotes import BLOCS  # noqa: E402
from roches import points  # noqa: E402

ARGS = sys.argv[sys.argv.index("--") + 1:]
SORTIE = os.path.abspath(ARGS[0])
ECH = int(ARGS[1]) if len(ARGS) > 1 else 32


def rocher(p):
    """Maillage convexe à grands plans inégaux passant par les points `p`."""
    bm = bmesh.new()
    for q in p:
        bm.verts.new(q)
    res = bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.delete(bm, geom=[g for g in res["geom_interior"] if isinstance(g, bmesh.types.BMVert)], context="VERTS")
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(9), verts=bm.verts, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def pose(bloc, col, mat):
    nom = bloc[0]
    c, p = points(bloc)
    d = CALAGE["blocs"].get(nom, [0] * 6)
    c = Vector(c + np.array(d[:3]))
    bm = rocher(p * (1 + np.array(d[3:])))
    if c.z + min(v.co.z for v in bm.verts) < 0:  # pieds : coupe nette au sol
        g = bm.verts[:] + bm.edges[:] + bm.faces[:]
        cut = bmesh.ops.bisect_plane(bm, geom=g, plane_co=(0, 0, -c.z), plane_no=(0, 0, -1), clear_outer=True)
        bmesh.ops.holes_fill(bm, edges=[e for e in cut["geom_cut"] if isinstance(e, bmesh.types.BMEdge)])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("ROC_" + nom)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    o = bpy.data.objects.new("ROC_" + nom, me)
    o.location = c
    col.objects.link(o)
    return o


hd, rig, cams, pivot = at.scene(ECH)
mat = at.argile()
for b in BLOCS:
    pose(b, hd, mat)
at.rend_vues(cams, pivot, SORTIE)
at.enregistre(cams, pivot, os.path.join(SORTIE, "golem_01_volumes.blend"))
at.controle(list(hd.objects), "ROC_noyau_torse")
