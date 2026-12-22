"""Golem, étape 2 : découpage complet en blocs taillés, noyau sombre et éclats dans les joints.

Usage : blender --background --factory-startup --python decoupe.py -- <dossier de sortie> [echantillons]
"""
import os
import sys

import bmesh
import bpy
import numpy as np
import openvdb
from mathutils import Euler, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atelier as at  # noqa: E402
from cotes import AXE, BLOCS, PX, SOL  # noqa: E402
from roches import plans  # noqa: E402

# articulation de chaque groupe de blocs : (x, y) sur la vue de face et Y en mètres ; c'est l'origine des objets
ARTICULATIONS = [
    (("crane", "visage", "nez"), (417, 86, .0)),
    (("epaule_D", "epaule_arriere_D"), (330, 112, .20)),
    (("epaule_G", "epaule_externe_G"), (508, 112, .20)),
    (("bras_D",), (284, 168, .24)),
    (("bras_G",), (532, 172, .20)),
    (("avant_bras_D", "poignet_D"), (264, 214, .26)),
    (("avant_bras_G",), (556, 224, .24)),
    (("main_D",), (214, 306, .24)),
    (("main_G",), (616, 300, .22)),
    (("pouce_D",), (246, 312, .0)),
    (("pouce_G",), (592, 300, .0)),
    (("bassin", "hanche", "lombaire"), (412, 236, .10)),
    (("cuisse_D",), (374, 262, .08)),
    (("cuisse_G",), (458, 268, .06)),
    (("genou_D", "genou_bas_D", "tibia_D"), (354, 340, .0)),
    (("genou_G", "tibia_G"), (484, 344, .0)),
    (("pied_D", "talon_D", "talon_ext_D", "orteil_D"), (340, 436, .10)),
    (("pied_G", "talon_G", "talon_ext_G", "orteil_G"), (484, 436, .10)),
    (("",), (412, 200, .10)),  # torse, dos, trapèzes : la taille
]


def articulation(nom, centre, demi_z):
    if nom.startswith("doigt"):  # chaque phalange tourne autour de sa base
        return Vector(centre) + Vector((0, 0, demi_z * .8))
    for noms, (x, z, y) in ARTICULATIONS:
        if nom.startswith(noms):
            return Vector(((x - AXE) / PX, y, (SOL - z) / PX))


def polyedre(pts, sol=None):
    bm = bmesh.new()
    for p in pts:
        bm.verts.new(p)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.002)
    res = bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.delete(bm, geom=list({g for g in res["geom_interior"] + res["geom_unused"] if isinstance(g, bmesh.types.BMVert) and g.is_valid}), context="VERTS")
    bmesh.ops.dissolve_limit(bm, angle_limit=.03, verts=bm.verts, edges=bm.edges)
    if sol is not None and min(v.co.z for v in bm.verts) < sol:
        cut = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, sol), plane_no=(0, 0, -1), clear_outer=True)
        bmesh.ops.holes_fill(bm, edges=[e for e in cut["geom_cut"] if isinstance(e, bmesh.types.BMEdge)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def objet(nom, bm, loc, origine, col, mat):
    bm.transform(__import__("mathutils").Matrix.Translation(Vector(loc) - origine))
    me = bpy.data.meshes.new(nom)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    o = bpy.data.objects.new(nom, me)
    o.location = origine
    col.objects.link(o)
    return o


def noyau(corps, pas=.02, k=.035, retrait=.055):
    """Réunion lissée de tous les blocs, en retrait : bouche le fond des joints sans dépasser des pierres."""
    mini, maxi = np.array([-2.2, -1.0, 0.0]), np.array([2.2, 1.15, 4.1])
    dim = np.ceil((maxi - mini) / pas).astype(int) + 1
    som = np.zeros(dim, np.float64)
    for c, n, d, s in corps:
        a = np.maximum(((c + s.min(0) - .22 - mini) / pas).astype(int), 0)
        b = np.minimum(((c + s.max(0) + .22 - mini) / pas).astype(int) + 1, dim)
        g = [mini[i] + np.arange(a[i], b[i]) * pas - c[i] for i in range(3)]
        x, y, z = np.meshgrid(*g, indexing="ij", sparse=True)
        f = np.full([len(v) for v in g], -9.0)
        for nn, dd in zip(n, d):
            f = np.maximum(f, nn[0] * x + nn[1] * y + nn[2] * z - dd)
        som[tuple(slice(a[i], b[i]) for i in range(3))] += np.exp(-np.maximum(f, -.4) / k)
    champ = -k * np.log(np.maximum(som, 1e-9)) + retrait
    champ[:, :, 0] = np.maximum(champ[:, :, 0], .01)
    vdb = openvdb.FloatGrid(.2)
    vdb.copyFromArray(np.clip(champ, -.2, .2).astype(np.float32))
    p, q = vdb.convertToQuads(0.0)
    return p * pas + mini, q[:, ::-1]


def distance(corps, p):
    f = np.full(len(p), 9.0)
    for c, n, d, _ in corps:
        f = np.minimum(f, ((p - c) @ n.T - d).max(1))
    return f


def eclats(corps, pts, col, mat, nb=260):
    """Petites pierres de 2 à 8 cm calées dans les creux, là où le noyau affleure."""
    r = np.random.default_rng(7)
    moules = []
    for i in range(16):
        bloc = ("eclat%d" % i, 0, PX * .05, 0, PX * .05 * r.uniform(.6, 1), 0, .025 * r.uniform(.6, 1), 0, 2.6)
        bm = polyedre(plans(bloc)[3])
        me = bpy.data.meshes.new("ECLAT_%02d" % i)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(mat)
        moules.append(me)
    f = distance(corps, pts)
    c = pts[(f > -.034) & (pts[:, 2] > .04)]
    c = c[r.permutation(len(c))]
    pris = []
    for p in c:
        if all((p - q) @ (p - q) > (.06 + .5 * t) ** 2 for q, t in pris):
            pris.append((p, float(r.beta(2, 2) * .05 + .03)))
            if len(pris) >= nb:
                break
    for i, (p, t) in enumerate(pris):
        o = bpy.data.objects.new("ECLAT_%03d" % i, moules[int(r.integers(16))])
        o.location, o.scale = p, [t / .05] * 3
        o.rotation_euler = Euler(r.uniform(0, 6.28, 3))
        col.objects.link(o)
    print("ECLATS", len(pris), "sur", len(c), "points a nu")


def construit(hd, mat, sombre):
    corps = []
    for b in BLOCS:
        c, n, d, s = plans(b, at.CALAGE["blocs"].get(b[0]))
        corps.append((c, n, d, s))
        objet("ROC_" + b[0], polyedre(s, -c[2]), c, articulation(b[0], c, s[:, 2].max()), hd, mat)
    p, q = noyau([c for c, b in zip(corps, BLOCS) if not b[0].startswith(("crane", "visage", "nez"))])
    me = bpy.data.meshes.new("NOYAU_sombre")
    me.from_pydata(p.tolist(), [], q.tolist())
    me.materials.append(sombre)
    o = bpy.data.objects.new("NOYAU_sombre", me)
    hd.objects.link(o)
    ce = bpy.data.collections.new("GOLEM_HD_ECLATS")
    hd.children.link(ce)
    eclats(corps, p, ce, mat)
    return corps


def matiere_sombre():
    m = bpy.data.materials.new("MAT_noyau")
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (.023, .015, .011, 1)  # #2A211B
    b.inputs["Roughness"].default_value = .95
    return m


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1:]
    sortie = os.path.abspath(args[0])
    hd, rig, cams, pivot = at.scene(int(args[1]) if len(args) > 1 else 32)
    construit(hd, at.argile(), matiere_sombre())
    at.controle([o for o in hd.objects if o.name.startswith("ROC_")], "ROC_noyau_torse")
    at.rend_vues(cams, pivot, sortie)
    at.enregistre(cams, pivot, os.path.join(sortie, "golem_02_blocs.blend"))
