"""Pièces sculptées du manoir BAT-024 : moellons, pierres de taille, ardoises et bois équarris à la main. Chacune est
sculptée en haute définition (boîte arrondie, cassures planes, bruit), allégée, puis reçoit les normales de la version
fine et son occlusion. Le constructeur (src/models/batiments/manoir-tourelles/pieces.js) les étire aux cotes voulues.
Repères : moellon et taille : x le long du mur, y en haut, z vers le dehors (mur en z = 0) ; ardoise : x le long du
rang, y sort du toit, z descend la pente ; bois : y le long du fil, dos en z = 0 (plaque) ou plein (barre).
    sculpte()          toutes les pièces, dans la collection « Pieces »
    exporte(chemin)    écrit pieces.gen.js (triangles non indexés, base64)
"""
import base64
import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

# mesures de dessin (m) : largeur, hauteur, saillie
MOELLONS = [(0.62, 0.34, 0.10)] * 6 + [(0.42, 0.34, 0.10)] * 5 + [(0.86, 0.36, 0.10)] * 5
TAILLES = [(0.60, 0.34, 0.12)] * 4 + [(0.34, 0.34, 0.12)] * 4


def collection():
    c = bpy.data.collections.get("Pieces")
    if not c:
        c = bpy.data.collections.new("Pieces")
        bpy.context.scene.collection.children.link(c)
    return c


def objet(nom, bm):
    o = bpy.data.objects.get(nom)
    if o:
        bpy.data.objects.remove(o)
    me = bpy.data.meshes.new(nom)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(nom, me)
    collection().objects.link(o)
    return o


def pierre(nom, dim, graine, cible, ep, casse, jeu, bosse, coupe, usure):
    """boîte arrondie (exposant ep) dont on casse les angles par des plans ; moitié avant seule"""
    r = np.random.default_rng(graine)
    w, h, d = dim
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=23, use_grid_fill=True)
    # contour irrégulier : chaque coin a sa place
    coin = {(sx, sy): (r.uniform(-jeu, jeu), r.uniform(-jeu, jeu)) for sx in (-1, 1) for sy in (-1, 1)}
    plans = []
    for _ in range(casse):
        a = r.uniform(0, 2 * math.pi)
        n = Vector((math.cos(a), math.sin(a) * 1.2, r.uniform(0.5, 1.5))).normalized()
        # distance telle que le plan n'enlève qu'un angle ou un bord
        s = abs(n.x) * w / 2 + abs(n.y) * h / 2 + abs(n.z) * d
        plans.append((n, s * r.uniform(*coupe)))
    o3 = Vector(r.uniform(-50, 50, 3))
    for v in bm.verts:
        p = v.co.copy()
        q = (abs(p.x) ** ep + abs(p.y) ** ep + abs(p.z) ** ep) ** (1 / ep)
        p /= max(q, 1e-6)
        x, y = p.x, p.y
        fx, fy = (x + 1) / 2, (y + 1) / 2
        dx = dy = 0
        for (sx, sy), (jx, jy) in coin.items():
            k = (fx if sx > 0 else 1 - fx) * (fy if sy > 0 else 1 - fy)
            dx += k * jx
            dy += k * jy
        c = Vector((x * w / 2 + dx, y * h / 2 + dy, p.z * d))
        for n, s in plans:
            e = c.dot(n) - s
            if e > 0:
                c -= n * e * 0.94
        nz = noise.fractal(c * 5.5 + o3, 1.0, 2.0, 4) * bosse
        dirn = Vector((c.x / w, c.y / h, c.z / d)).normalized()
        v.co = c + dirn * nz
    # moitié avant : le dos est dans le mur
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0), plane_no=(0, 0, -1), clear_outer=True)
    return finit(nom, bm, cible, d, usure)


def finit(nom, bm, cible, d, usure):
    bm.normal_update()
    haut = objet(nom + " fin", bm)
    haut.hide_render = True
    o = haut.copy()
    o.data = haut.data.copy()
    o.name = nom
    vieux = bpy.data.objects.get(nom)
    if vieux and vieux != o:
        bpy.data.objects.remove(vieux)
    o.name = nom
    collection().objects.link(o)
    m = o.modifiers.new("Allege", "DECIMATE")
    m.ratio = cible / sum(len(p.vertices) - 2 for p in o.data.polygons)
    m.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear()
    o.data = me
    # normales de la version fine, lissées sur `usure` mètres : la matière porte le détail
    fin = haut.data
    P = np.empty(len(fin.vertices) * 3, np.float32)
    fin.vertices.foreach_get("co", P)
    P = P.reshape(-1, 3)
    N = np.empty(len(fin.vertices) * 3, np.float32)
    fin.vertices.foreach_get("normal", N)
    N = N.reshape(-1, 3)
    nor = []
    for v in me.vertices:
        k = np.exp(-((P - np.array(v.co)) ** 2).sum(1) / (2 * usure ** 2))
        n = (N * k[:, None]).sum(0)
        nor.append(n / max(np.linalg.norm(n), 1e-9))
    me["nor"] = [float(x) for n in nor for x in n]
    # occlusion : le bord enfoncé dans le joint est sombre
    me["occ"] = [float(min(1, max(0, v.co.z / (d * 0.62)))) ** 0.7 for v in me.vertices]
    bpy.data.objects.remove(haut)
    return o


def facettes_lisses(nom, sommets, faces, occ, angle=62):
    """pièce à peu de faces : normales pesées par l'aire des faces voisines à moins de `angle` degrés (arête usée)"""
    tri = [(f[0], f[i], f[i + 1]) for f in faces for i in range(1, len(f) - 1)]
    de = [k for k, f in enumerate(faces) for _ in range(len(f) - 2)]
    P = np.array(sommets, float)
    fn, fa = [], []
    for f in faces:
        n = sum((np.cross(P[f[i]] - P[f[0]], P[f[i + 1]] - P[f[0]]) for i in range(1, len(f) - 1)), np.zeros(3))
        a = np.linalg.norm(n)
        fn.append(n / max(a, 1e-12))
        fa.append(a)
    au = {}
    for k, f in enumerate(faces):
        for s in f:
            au.setdefault(s, []).append(k)
    c = math.cos(math.radians(angle))
    pos, nor, oc = [], [], []
    for t, k in zip(tri, de):
        for s in t:
            n = sum((fn[j] * fa[j] for j in au[s] if fn[j] @ fn[k] > c), np.zeros(3))
            pos.append(P[s])
            nor.append(n / max(np.linalg.norm(n), 1e-12))
            oc.append(occ[s])
    return {"nom": nom, "pos": np.array(pos), "nor": np.array(nor), "occ": np.array(oc)}


def ardoise(i):
    """ardoise clivée 1 × 1 : bord bas rongé, coins épaufrés, dessus gauchi ; épaisseur 1 en bas, 0,25 en haut"""
    r = np.random.default_rng(300 + i)
    xs = [-0.5, r.uniform(-0.3, -0.12), r.uniform(0.1, 0.3), 0.5]
    zs = [1 - r.uniform(0.0, 0.05) - (r.uniform(0.05, 0.16) if r.random() < 0.35 else 0)] + [1 - r.uniform(0, 0.06) for _ in range(2)]
    zs.append(1 - r.uniform(0.0, 0.05) - (r.uniform(0.05, 0.16) if r.random() < 0.35 else 0))
    g = r.uniform(-0.14, 0.14)
    S = [(-0.5, 0.25, 0), (0.5, 0.25, 0)]
    S += [(x, 1 + g * x * 2 + r.uniform(-0.1, 0.1), z) for x, z in zip(xs, zs)]
    S += [(x, 0, z - 0.02) for x, z in zip(xs, zs)]
    S += [(-0.5, 0, 0), (0.5, 0, 0)]
    F = [(0, 2, 3), (0, 3, 4, 1), (1, 4, 5)]
    F += [(2 + k, 6 + k, 7 + k, 3 + k) for k in range(3)]
    F += [(0, 6, 2), (1, 5, 9)]
    O = [0.45, 0.45] + [1.0] * 4 + [0.6] * 4 + [0.4] * 2
    return facettes_lisses(f"ardoise{i}", S, F, O, 40)


def bois(i, plein):
    """bois équarri 1 × 1 × 1 : arêtes abattues à l'herminette, section qui varie en trois endroits"""
    r = np.random.default_rng(500 + i + 50 * plein)
    ys = [-0.5, r.uniform(-0.12, 0.12), 0.5]
    S, O = [], []
    for k, y in enumerate(ys):
        j = 0.035 if k == 1 else 0.018
        c = r.uniform(0.1, 0.2, 4)
        e = r.uniform(-j, j, 4)
        x0, x1 = -0.5 + e[0], 0.5 + e[1]
        if plein:
            z0, z1 = -0.5 + e[2], 0.5 + e[3]
            p = [(x1, z0 + c[0]), (x1, z1 - c[1]), (x1 - c[1], z1), (x0 + c[2], z1), (x0, z1 - c[2]), (x0, z0 + c[3]), (x0 + c[3], z0), (x1 - c[0], z0)]
            o = [0.92, 1, 1, 1, 1, 0.92, 0.85, 0.85]
        else:
            z1 = 1 + e[3] * 1.6
            p = [(x1, 0), (x1, z1 - c[1] * 1.6), (x1 - c[1], z1), (x0 + c[2], z1), (x0, z1 - c[2] * 1.6), (x0, 0)]
            o = [0.5, 0.95, 1, 1, 0.95, 0.5]
        S += [(x, y, z) for x, z in p]
        O += o
    n = len(p)
    F = []
    for k in range(2):
        for a in range(n if plein else n - 1):
            b = (a + 1) % n
            F.append((k * n + a, (k + 1) * n + a, (k + 1) * n + b, k * n + b))
    F.append(tuple(range(2 * n, 3 * n)))  # bouts, orientés plus bas
    F.append(tuple(range(n - 1, -1, -1)))
    # faces vers le dehors
    P = np.array(S)
    cz = 0 if plein else 0.5
    G = []
    for f in F:
        q = P[list(f)]
        nn = np.cross(q[1] - q[0], q[2] - q[0])
        m = q.mean(0) - np.array([0, 0, cz])
        if abs(nn[1]) < 0.9 * np.linalg.norm(nn):
            m[1] = 0
        G.append(f if nn @ m > 0 else f[::-1])
    return facettes_lisses(("barre" if plein else "plaque") + str(i), S, G, O, 62)


PETITES = []


def sculpte():
    for i, d in enumerate(MOELLONS):
        pierre(f"moellon{i}", d, 100 + i, 34, 6.5, 8, 0.02, 0.012, (0.74, 0.9), 0.009)
    for i, d in enumerate(TAILLES):
        pierre(f"taille{i}", d, 200 + i, 30, 16, 3, 0.004, 0.003, (0.89, 0.95), 0.007)
    PETITES.clear()
    for i in range(10):
        PETITES.append(ardoise(i))
    for i in range(5):
        PETITES.append(bois(i, False))
        PETITES.append(bois(i, True))
    return {o.name: len(o.data.polygons) for o in collection().objects}


def exporte(chemin):
    P = []
    dims = {**{f"moellon{i}": d for i, d in enumerate(MOELLONS)}, **{f"taille{i}": d for i, d in enumerate(TAILLES)}}
    for nom, d in dims.items():
        me = bpy.data.objects[nom].data
        nor = np.array(me["nor"]).reshape(-1, 3)
        occ = np.array(me["occ"])
        pos, no, oc = [], [], []
        for f in me.polygons:
            vs = list(f.vertices)
            for k in range(1, len(vs) - 1):
                for s in (vs[0], vs[k], vs[k + 1]):
                    c = me.vertices[s].co
                    # unités : largeur et hauteur 1, saillie 1 ; la normale suit l'étirement inverse
                    pos.append((c.x / d[0], c.y / d[1], max(0, c.z) / d[2]))
                    m = nor[s] * np.array(d)
                    no.append(m / np.linalg.norm(m))
                    oc.append(occ[s])
        P.append({"nom": nom, "pos": np.array(pos), "nor": np.array(no), "occ": np.array(oc), "r": round(d[0] / d[1], 2)})
    P += PETITES
    L = []
    tot = {}
    for p in P:
        n = len(p["pos"])
        b = np.round(np.clip(p["pos"] / 2, -1, 1) * 32767).astype("<i2").tobytes()
        b += np.round(p["nor"] * 127).astype("i1").tobytes() + np.round(np.clip(p["occ"], 0, 1) * 255).astype("u1").tobytes()
        L.append(f"  {p['nom']}: {{ n: {n}, r: {p.get('r', 1)}, d: '{base64.b64encode(b).decode()}' }},")
        tot[p["nom"]] = n // 3
    with open(chemin, "w") as f:
        f.write("// Généré par scripts/modeles/manoir/blender/pieces.py (exporte) : ne pas modifier à la main.\n")
        f.write("// n sommets non indexés ; d (base64) : positions i16 × 3 (moitié de la valeur), normales i8 × 3, occlusion u8 ; r :\n// largeur / hauteur de dessin\n")
        f.write("export default {\n" + "\n".join(L) + "\n};\n")
    return tot
