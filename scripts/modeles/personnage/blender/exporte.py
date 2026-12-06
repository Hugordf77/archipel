"""Du modèle sculpté (tete.py, corps.py) au jeu : chaque pièce est allégée, reprend les normales du modèle détaillé,
reçoit une occlusion ambiante par sommet, puis part dans un module JS lu par models/personnage/corps/sculpte.js.

Positions exportées : mètres affichés, repère du jeu, pose de liaison (bras à la verticale). Par sommet :
position (3 × u16 dans la boîte de la pièce), normale (3 × i8), occlusion (u8), ton (u8 : 0 couleur de la pièce,
255 seconde couleur) ; indices u16.
"""
import base64
import json

import bmesh
import bpy
import numpy as np

import atelier as A
import corps as C
import tete as T

# pièce : (triangles visés, 0 : telle quelle ; symétrie en x)
BUDGET = {
    "Tete": (5300, True), "Cou": (160, False), "Mains": (2200, True), "Torse": (900, False), "Manches": (2000, False),
    "Poignets": (1000, True), "Pantalon": (4800, False), "Revers": (1700, True), "Chevilles": (200, False),
    "Salopette": (0, False), "FilJean": (0, False), "Boutons": (800, False), "Ceinture": (700, False),
    "Passants": (0, False), "PassantsJean": (0, False), "BoucleCeinture": (460, False), "FilCeinture": (0, False),
    "Bottes": (3400, True), "Semelles": (1500, True), "Oeillets": (560, False), "Lacets": (1200, False),
    "FilCuir": (0, False), "Echarpe": (2500, False), "Bague": (380, False),
}
BRAS = ("Manches", "Poignets", "Mains")


def copie(nom):
    o = bpy.data.objects[nom]
    A.retire("X" + nom)
    c = bpy.data.objects.new("X" + nom, o.data.copy())
    A.collection("Export").objects.link(c)
    return c


def garde_faces(o, masque):
    b = bmesh.new()
    b.from_mesh(o.data)
    b.faces.ensure_lookup_table()
    bmesh.ops.delete(b, geom=[b.faces[int(i)] for i in np.nonzero(~masque)[0]], context="FACES")
    b.to_mesh(o.data)
    b.free()
    o.data.update()


def centres(o):
    c = np.empty(len(o.data.polygons) * 3, A.F32)
    o.data.polygons.foreach_get("center", c)
    return A.vers_jeu(c.reshape(-1, 3))


def visible(o, nom):
    """Faces à garder : sans celles qu'une autre pièce cache toujours, quelle que soit la pose."""
    c = centres(o)
    x, y, z = c.T
    if nom == "Torse":
        # (entier sous la bavette : le pull se porte aussi sans salopette)
        return y > 0.768
    if nom == "Manches":
        return ~((np.abs(x) < 0.108) & (y > 0.86))
    if nom == "Mains":
        return y < 0.664
    if nom == "Pantalon":
        return y < 0.796
    return np.ones(len(c), bool)


def decime(o, n, sym, poids=None):
    o.data.calc_loop_triangles()
    nt = len(o.data.loop_triangles)
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new("Tri", "TRIANGULATE")
    if n and nt > n:
        d = o.modifiers.new("Dec", "DECIMATE")
        d.ratio = n / nt
        if sym:
            d.use_symmetry = True
            d.symmetry_axis = "X"
        if poids is not None:
            g = o.vertex_groups.new(name="Fin")
            q = np.round(poids * 20) / 20
            for v in np.unique(q):
                if v > 0:
                    g.add(np.nonzero(q == v)[0].tolist(), float(v), "REPLACE")
            d.vertex_group = "Fin"
            d.invert_vertex_group = True
            d.vertex_group_factor = 1.0
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = bpy.data.meshes.new_from_object(ev)
    o.modifiers.clear()
    o.vertex_groups.clear()
    old = o.data
    o.data = me
    bpy.data.meshes.remove(old)
    return o


def coupe_bandes(V, F, h, bandes, bord=0):
    """Coupe les triangles le long des niveaux de h (bords des rayures) ; rend V, F, ton par triangle. bord : la rayure
    du haut s'arrête net à |x| = bord (couture de l'emmanchure)."""
    b = bmesh.new()
    P = b.verts.layers.float_vector.new("p")
    vs = [b.verts.new((v[0], k, v[2])) for v, k in zip(V, h)]
    for v, p in zip(vs, V):
        v[P] = p.tolist()
    for f in F:
        try:
            b.faces.new([vs[i] for i in f])
        except ValueError:
            pass
    for y in sorted({y for ab in bandes for y in ab}):
        bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], dist=2e-4, plane_co=(0, y, 0), plane_no=(0, 1, 0))
    for k in (-bord, bord) if bord else ():
        bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], dist=2e-4, plane_co=(k, 0, 0), plane_no=(1, 0, 0))
    bmesh.ops.triangulate(b, faces=b.faces[:])
    b.verts.index_update()
    V2 = np.array([tuple(v[P]) for v in b.verts])
    h2 = np.array([v.co.y for v in b.verts])
    F2 = np.array([[v.index for v in f.verts] for f in b.faces])
    b.free()
    m = h2[F2].mean(1)
    ton = np.zeros(len(F2))
    for a, c in bandes:
        ton[(m > a) & (m < c)] = 1
    if bord:
        ton[(np.abs(V2[F2].mean(1)[:, 0]) > bord) & (m > 0.91)] = 0
    return V2, F2, ton


def direction(n):
    i = np.arange(n) + 0.5
    ph = np.arccos(1 - 2 * i / n)
    th = np.pi * (1 + 5 ** 0.5) * i
    return np.stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)], 1)


def occlusion(V, N, arbres, n=64, portee=0.11):
    """Part de ciel proche visible de chaque sommet (1 : dégagé), pondérée par le cosinus."""
    from mathutils import Vector
    D = direction(n)
    out = np.empty(len(V))
    for i, (p, nn) in enumerate(zip(V, N)):
        k = D @ nn
        o = p + nn * 0.0016
        s = t = 0.0
        for d, c in zip(D[k > 0.08], k[k > 0.08]):
            t += c
            plus = portee
            for a in arbres:
                q = a.ray_cast(Vector(o), Vector(d), plus)
                if q[0] is not None:
                    plus = q[3]
            s += c * min(plus / portee, 1) ** 0.7
        out[i] = s / max(t, 1e-6)
    return out


def degage(F, ao, seuil=0.3):
    """Un bord enfoui dans la pièce voisine n'est pas vu, mais son noir coulerait sur le triangle : il prend les trois
    quarts de la clarté de ses voisins dégagés."""
    s, n = np.zeros(len(ao)), np.zeros(len(ao))
    for i in range(3):
        for j in range(3):
            if i != j:
                b = ao[F[:, j]]
                np.add.at(s, F[:, i], np.where(b > seuil, b, 0))
                np.add.at(n, F[:, i], b > seuil)
    return np.where((ao < seuil) & (n > 0), np.maximum(ao, 0.75 * s / np.maximum(n, 1)), ao)


def prepare():
    """Remet la pose de liaison et refait les pièces dans leur version pour le jeu (coutures légères, tête sans cou)."""
    for n in C.BRAS if hasattr(C, "BRAS") else BRAS:
        if bpy.data.objects[n].data.attributes.get("repos"):
            C.bras(0)
            break
    C.LEGER = True
    C.salopette()
    C.ceinture()
    C.bottes()
    C.LEGER = False
    T.construit(avec_cou=False)
    g = A.Grille((-0.06, 0.975, -0.07), (0.06, 1.165, 0.05), 0.004)
    A.peint(g.maille(T.champ_cou(g), "Cou", 2), T.PEAU)


def allege(nom):
    """Pièce allégée : dict V, F, N, ton (par triangle), et la pièce de Blender « X… » pour les images de contrôle."""
    src = bpy.data.objects[nom]
    n, sym = BUDGET[nom]
    sup = C.Support(src)
    o = copie(nom)
    g = visible(o, nom)
    if not g.all():
        garde_faces(o, g)
    poids = None
    if nom == "Tete":
        p = A.vers_jeu(A.sommets(o.data))
        # le crâne sous les cheveux n'a besoin que de sa forme ; nez, bouche, yeux et oreilles gardent leur finesse
        face = A.lisse(0.05, 0.12, p[:, 2]) * A.lisse(1.275, 1.235, p[:, 1])
        fin = np.maximum(A.cloche(np.hypot(p[:, 0], p[:, 1] - 1.128), 0.045), 0.75 * A.cloche(np.abs(T.oeil_e(p[:, 0], p[:, 1]) - 1.05), 0.25))
        oreille = A.lisse(0.138, 0.148, np.abs(p[:, 0])) * A.lisse(1.235, 1.22, p[:, 1])
        poids = np.clip(np.maximum(face * (0.35 + 0.65 * fin), 0.75 * oreille), 0.0, 1)
    decime(o, n, sym, poids)
    V = A.vers_jeu(A.sommets(o.data)).astype(float)
    F = A.triangles(o.data)
    ton = np.zeros(len(F))
    if nom in ("Torse", "Manches"):
        if nom == "Manches":
            hs = C.hauteur(src)
            h = np.empty(len(V))
            for i, p in enumerate(V):
                _, _, t, _ = sup.arbre.find_nearest(p.tolist())
                h[i] = hs[sup.T[t]].mean()
            # la moyenne du petit triangle voisin suffit (maille du modèle : 1,7 mm)
            V, F, ton = coupe_bandes(V, F, h, C.BANDES_BRAS)
        else:
            V, F, ton = coupe_bandes(V, F, V[:, 1], C.BANDES_TORSE, 0.116)
    if nom.startswith("Fil"):
        N = A.vers_jeu(A.normales(o.data)).astype(float)
    else:
        _, N = sup.proche(V)
        # une pièce mince a deux faces proches : la normale doit rester du côté de ses triangles
        fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
        vn = np.zeros_like(V)
        for k in range(3):
            np.add.at(vn, F[:, k], fn)
        vn /= np.linalg.norm(vn, axis=1)[:, None] + 1e-12
        faux = (vn * N).sum(1) < 0.2
        N[faux] = vn[faux]
    if nom in ("Bottes", "Ceinture", "Passants"):
        # seconde couleur : dedans de la botte, dos de jean de la ceinture, empiècements clairs
        c = np.empty(len(src.data.vertices) * 4, A.F32)
        src.data.color_attributes["Col"].data.foreach_get("color", c)
        c = c.reshape(-1, 4)[:, :3]
        ref = A.hexa({"Bottes": "#4a2c1c", "Ceinture": C.JEAN, "Passants": "#b9742f"}[nom])
        base = A.hexa({"Bottes": C.CUIR, "Ceinture": C.ROUGE_C, "Passants": C.PASSANT}[nom])
        for i, f in enumerate(F):
            _, _, t, _ = sup.arbre.find_nearest(V[f].mean(0).tolist())
            q = c[sup.T[t]].mean(0)
            ton[i] = np.linalg.norm(q - ref) < np.linalg.norm(q - base)
    return dict(V=V, F=F, N=N, ton=ton)


def soude(p):
    """Sommets distincts par (place, ton) : le bord d'une rayure reste net."""
    cle = p["F"] * 2 + p["ton"][:, None].astype(int)
    u, inv = np.unique(cle, return_inverse=True)
    i, t = u // 2, u % 2
    return dict(V=p["V"][i], N=p["N"][i], ao=p["ao"][i], ton=t, F=inv.reshape(-1, 3))


def exporte(chemin, pieces=None, rayons=64):
    from mathutils.bvhtree import BVHTree
    P = pieces or {n: allege(n) for n in BUDGET}
    arbre = {n: BVHTree.FromPolygons(p["V"].tolist(), p["F"].tolist()) for n, p in P.items() if not n.startswith("Fil")}
    ch = bpy.data.objects.get("JeuCheveux")
    cheveux = BVHTree.FromPolygons(A.vers_jeu(A.sommets(ch.data)).tolist(), A.triangles(ch.data).tolist()) if ch else None
    sortie, bilan = {}, {}
    for n, p in P.items():
        # bras et corps bougent l'un par rapport à l'autre : chacun ne s'ombre que lui-même ; l'écharpe est en option,
        # elle n'ombre que ce qui la touche (tête et cou)
        if n in BRAS:
            a = [arbre[k] for k in BRAS]
        elif n == "Tete":
            a = [arbre["Tete"]] + ([cheveux] if cheveux else [])
        else:
            a = [v for k, v in arbre.items() if k not in BRAS and k != "Tete" and (k != "Echarpe" or n in ("Echarpe", "Cou", "Bague"))]
        p["ao"] = degage(p["F"], occlusion(p["V"], p["N"], a, rayons))
        q = soude(p)
        lo, hi = q["V"].min(0), q["V"].max(0)
        pos = np.round((q["V"] - lo) / (hi - lo) * 65535).astype("<u2")
        nor = np.round(np.clip(q["N"], -1, 1) * 127).astype(np.int8)
        aot = np.stack([np.round(np.clip(q["ao"], 0, 1) * 255), q["ton"] * 255], 1).astype(np.uint8)
        assert len(pos) < 65536
        brut = pos.tobytes() + q["F"].astype("<u2").tobytes() + nor.tobytes() + aot.tobytes()
        sortie[n] = dict(n=len(pos), t=len(q["F"]), lo=[round(float(v), 6) for v in lo], hi=[round(float(v), 6) for v in hi], d=base64.b64encode(brut).decode())
        bilan[n] = [len(pos), len(q["F"]), round(float(p["ao"].mean()), 2)]
    with open(chemin, "w") as f:
        f.write("// Généré par scripts/modeles/personnage/blender/exporte.py : ne pas modifier à la main.\n")
        f.write("// Pièces du personnage sculptées dans Blender ; format et lecture : ./sculpte.js\n")
        f.write("export default {\n")
        for n, s in sortie.items():
            f.write(f"  {n}: {json.dumps(s, separators=(',', ':'))},\n")
        f.write("};\n")
    return P, bilan


def montre(P):
    """Remplace dans la scène les pièces détaillées par celles du jeu (normales et couleurs comprises)."""
    for n, p in P.items():
        src = bpy.data.objects[n]
        A.retire("X" + n)
        me = bpy.data.meshes.new("X" + n)
        me.from_pydata(A.vers_blender(p["V"]).tolist(), [], p["F"].tolist())
        me.shade_smooth()
        me.normals_split_custom_set_from_vertices(A.vers_blender(p["N"]).tolist())
        o = bpy.data.objects.new("X" + n, me)
        A.collection("Export").objects.link(o)
        sup = C.Support(src)
        c = np.empty(len(src.data.vertices) * 4, A.F32)
        src.data.color_attributes["Col"].data.foreach_get("color", c)
        c = c.reshape(-1, 4)[:, :3]
        if n in ("Torse", "Manches"):
            col = np.where(np.repeat(p["ton"], 3)[:, None] > 0, A.hexa(C.CREME), A.hexa(C.ROUGE))
        else:
            col = np.array([c[sup.T[sup.arbre.find_nearest(v.tolist())[2]]].mean(0) for v in p["V"]])[p["F"].ravel()]
        ao = p["ao"][p["F"].ravel()][:, None] if "ao" in p else 1
        a = me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
        a.data.foreach_set("color", np.concatenate([col * ao, np.ones((len(col), 1))], 1).astype(A.F32).ravel())
        if src.data.materials:
            me.materials.append(src.data.materials[0])
        src.hide_render = True


def remontre():
    for n in BUDGET:
        A.retire("X" + n)
        bpy.data.objects[n].hide_render = False
