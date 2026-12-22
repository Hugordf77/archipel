"""Version pour le jeu : pièces allégées, dépliées dans trois atlas, détail de la sculpture cuit dans les textures (étape 5).

  blender --background <finitions légère .blend> --python cuisson.py -- base  <dossier>            pièces allégées et UV (base.blend)
  blender --background <dossier>/base.blend     --python cuisson.py -- cuit  <dossier> [pièces]   textures (<atlas>_<carte>.png)
  blender --background <dossier>/base.blend     --python cuisson.py -- sort  <dossier>            jeu.blend, loin.blend, .glb, cotes
Trois cartes par atlas, neutres et teintables :
  couleur  rapport à la teinte de la pièce, divisé par deux (teinte × carte × 2 = couleur) ;
  masques  rouge : occlusion, vert : rugosité, bleu : part de la seconde teinte (fils, rayures, toile) ;
  relief   normales tangentes.
"""
import json
import os
import sys
import time

import bmesh
import bpy
import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atelier as A  # noqa: E402
import corps as C  # noqa: E402
import exporte as E  # noqa: E402
import tete as T  # noqa: E402
import vetements as V  # noqa: E402
import visage  # noqa: E402

F = np.float32
ARG = sys.argv[sys.argv.index("--") + 1:]
MODE, TRAVAIL = ARG[0], os.path.abspath(ARG[1])
CAPTURES = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../../captures/blender"))
HAUT, CHEVEUX = os.path.join(CAPTURES, "finitions/final/finitions.blend"), os.path.join(CAPTURES, "cheveux/s6/cheveux.blend")
CHEVEUX_BAS = {k: os.path.join(CAPTURES, "cheveux", d, "cheveux.blend") for k, d in (("jeu", "legere"), ("loin", "lointaine"))}
ATLAS = {
    "corps": (2048, ["Pantalon", "Salopette", "PassantsJean", "Repli", "Revers", "Torse", "Manches", "Poignets", "Echarpe", "Pans", "Serre", "Bague", "BoucleBretelle", "Boutons",
                     "Ceinture", "Passants", "BoucleCeinture", "Bottes", "Semelles", "Oeillets", "Lacets", "Chevilles", "Mains", "Cou"]),
    "tete": (1024, ["Tete"]),
    "cheveux": (1024, ["Cheveux", "CheveuxCalotte"]),
}
CARTES = {"couleur": True, "masques": False, "relief": False}
# pièces refaites depuis la sculpture (les rayures du pull sont dans la carte, plus dans les triangles)
REFAITES = {"Tete": 5000, "Manches": 3000, "Torse": 1100, "CheveuxCalotte": 420}
MOBILES = ("Yeux", "Cils", "Sourcils", "Levres")
SUR = 2   # cuisson au double, puis réduite : Blender ne lit la sculpture qu'au centre de chaque texel
PEAU, CUIR = ("Tete", "Cou", "Mains"), ("Bottes", "Ceinture", "Passants", "Bague")
VISAGE_JEU = 3200   # pièces mobiles du visage, tracées par le jeu (yeuxVolume.js, visageMobile.js)
FILS = {"Pantalon": ("FilJean", "FilPlus"), "Salopette": ("FilJean", "FilPlus"), "Revers": ("FilRevers",), "Repli": ("FilRepli",), "Ceinture": ("FilCeinture",), "Bottes": ("FilCuir",), "Semelles": ("FilCuir",)}
# part de la couleur propre gardée dans la carte (le reste n'est que clair et sombre, pour les teintes du miroir)
CHROMA = {"Tete": 1.0, "Cou": 1.0, "Mains": 1.0, "Bottes": 0.6, "Ceinture": 0.6, "Passants": 0.6, "Cheveux": 0.45}
DENSITE = {"Semelles": 0.7, "Oeillets": 0.8, "Lacets": 0.75, "Chevilles": 0.5, "CheveuxCalotte": 0.35, "Cou": 0.5, "Mains": 1.25, "Ceinture": 1.1, "BoucleCeinture": 1.2, "Bague": 1.1}
PORTEE = {"Cheveux": (0.0060, 0.016), "CheveuxCalotte": (0.004, 0.02), "Revers": (0.0045, 0.014), "Semelles": (0.0035, 0.012), "Oeillets": (0.0025, 0.007), "Lacets": (0.0028, 0.009),
          "Boutons": (0.0015, 0.006), "BoucleCeinture": (0.0015, 0.006), "BoucleBretelle": (0.0015, 0.006), "Tete": (0.0022, 0.008), "Mains": (0.0020, 0.008)}
# voisins qui font de l'ombre (jamais deux pièces qui bougent l'une contre l'autre : bras et corps, écharpe et pull)
BRAS, BAS_DU_CORPS = ("Manches", "Poignets", "Mains"), ("Pantalon", "Salopette", "PassantsJean", "Repli", "Revers", "Torse", "BoucleBretelle", "Boutons", "Ceinture", "Passants", "BoucleCeinture")
PIED = ("Revers", "Bottes", "Semelles", "Oeillets", "Lacets", "Chevilles")
GROUPES = (BRAS, BAS_DU_CORPS, PIED, ("Echarpe", "Pans", "Serre", "Bague"), ("Tete", "Cou", "Cheveux", "CheveuxCalotte"), ("Cou", "Echarpe"))
METAL = ("Boutons", "BoucleBretelle", "BoucleCeinture", "Oeillets")
sc, T0 = bpy.context.scene, time.time()
ou = lambda n: os.path.join(TRAVAIL, n)   # noqa: E731


def dit(*a):
    print("CUI %5.0f s" % (time.time() - T0), *a, flush=True)


def choisit(objs, actif):
    bpy.context.view_layer.update()
    for o in bpy.context.view_layer.objects:
        if o:
            o.select_set(False)
    for o in objs:
        o.hide_set(False)
        o.select_set(True)
    bpy.context.view_layer.objects.active = actif


def amene(fichier, noms, col="Haut"):
    with bpy.data.libraries.load(fichier) as (src, dst):
        dst.objects = [n for n in noms if n in src.objects]
        pris = list(dst.objects)
    c = A.collection(col)
    for o in dst.objects:
        c.objects.link(o)
    return dict(zip(pris, dst.objects))


def tri(o):
    return len(A.triangles(o.data))


def attr(me, nom, vals, genre="FLOAT_COLOR"):
    a = me.color_attributes.get(nom) or me.color_attributes.new(nom, genre, "POINT")
    a.data.foreach_set("color", np.column_stack([vals, np.ones(len(vals))]).astype(F).ravel())


def lit(me, nom="Col"):
    c = np.empty(len(me.vertices) * 4, F)
    me.color_attributes[nom].data.foreach_get("color", c)
    return c.reshape(-1, 4)[:, :3]


# ---- pièces légères et dépliage ------------------------------------------------------------------------------------------------
def finesse_tete(o):
    p = A.vers_jeu(A.sommets(o.data))
    face = A.lisse(0.05, 0.12, p[:, 2]) * A.lisse(1.275, 1.235, p[:, 1])
    fin = np.maximum(A.cloche(np.hypot(p[:, 0], p[:, 1] - 1.128), 0.045), 0.8 * A.cloche(np.abs(T.oeil_e(p[:, 0], p[:, 1]) - 1.05), 0.25))
    oreille = A.lisse(0.138, 0.148, np.abs(p[:, 0])) * A.lisse(1.235, 1.22, p[:, 1])
    return np.clip(np.maximum(face * (0.35 + 0.65 * fin), 0.8 * oreille), 0, 1)


def refait():
    for n, k in REFAITES.items():
        A.retire(n)
        o = amene(CHEVEUX if n.startswith("Cheveux") else HAUT, [n], "Personnage")[n]
        o.name = n
        if n == "Manches":
            E.garde_faces(o, ~((np.abs(E.centres(o)[:, 0]) < 0.108) & (E.centres(o)[:, 1] > 0.86)))
        E.decime(o, k, n in ("Tete", "CheveuxCalotte"), finesse_tete(o) if n == "Tete" else None)
        if n == "CheveuxCalotte":   # (simplifiée, elle perçait au fond de l'oreille)
            q = A.sommets(o.data)
            g = A.vers_jeu(q)
            q[:, 0] -= np.sign(q[:, 0]) * 0.007 * A.lisse(0.115, 0.130, np.abs(g[:, 0])) * A.lisse(1.240, 1.215, g[:, 1]) * A.lisse(-0.065, -0.040, g[:, 2])
            A.pose_sommets(o.data, q)
        dit("refait", n, tri(o))
    o = bpy.data.objects["Pantalon"]
    E.garde_faces(o, E.centres(o)[:, 1] < 0.796)
    E.decime(o, 5800, False)
    # le poignet caché dans la manche
    o = bpy.data.objects["Mains"]
    h = V.points(bpy.data.objects["Poignets"])[:, 1].min() + 0.030
    E.garde_faces(o, E.centres(o)[:, 1] < h)
    A.retire("Cheveux")
    amene(CHEVEUX_BAS["jeu"], ["Cheveux"], "Personnage")["Cheveux"].name = "Cheveux"
    for n in [o.name for o in bpy.data.objects if o.name.split(".")[0] not in (*[p for _, (_, l) in ATLAS.items() for p in l], *MOBILES)]:
        A.retire(n)
    visage.traits()
    visage.matieres()


def region_tete(o):
    """0 : visage, 1 : crâne sous les cheveux, 2 : oreilles."""
    c = E.centres(o)
    x, y, z = np.abs(c[:, 0]), c[:, 1], c[:, 2]
    r = np.where((z < -0.005) | (y > 1.318), 1, 0)
    return np.where((x > 0.141) & (y > 1.105) & (y < 1.236) & (z > -0.07) & (z < 0.03), 2, r)


def plie(o, faces, mode, angle=66):
    """Déplie seulement ces faces."""
    choisit([o], o)
    for p, k in zip(o.data.polygons, faces):
        p.select = bool(k)
    bpy.context.tool_settings.mesh_select_mode = (False, False, True)
    bpy.ops.object.mode_set(mode="EDIT")
    if mode == "etale":   # (peu d'étirement ; les sommets lourds du groupe « Place » reçoivent plus de texture)
        bpy.ops.uv.unwrap(method="MINIMUM_STRETCH", margin=0.001, iterations=60, use_weights=True, weight_group="Place", weight_factor=1.0)
    elif mode == "unwrap":
        bpy.ops.uv.unwrap(method="ANGLE_BASED", margin=0.001)
    else:
        bpy.ops.uv.smart_project(angle_limit=np.radians(angle), island_margin=0.001, area_weight=0.3)
    bpy.ops.object.mode_set(mode="OBJECT")


def ilots(o, petit=14):
    """Découpe une pièce en grands îlots : direction dominante (6 faces d'un cube) de la normale adoucie, miettes fondues dans
    leurs voisines ; puis dépliage à plat de chaque îlot."""
    b = bmesh.new()
    b.from_mesh(o.data)
    b.faces.ensure_lookup_table()
    n = len(b.faces)
    N = np.array([f.normal[:] for f in b.faces])
    air = np.array([f.calc_area() for f in b.faces])
    paires = np.array([[e.link_faces[0].index, e.link_faces[1].index] for e in b.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) < 1.9])
    S = N * air[:, None]
    for _ in range(5):
        Q = S.copy()
        np.add.at(Q, paires[:, 0], 0.5 * S[paires[:, 1]])
        np.add.at(Q, paires[:, 1], 0.5 * S[paires[:, 0]])
        S = Q / 2
    S /= np.linalg.norm(S, axis=1)[:, None] + 1e-12
    D = np.concatenate([np.eye(3), -np.eye(3)])
    k = (S @ D.T + 0.35 * (N @ D.T)).argmax(1)
    for _ in range(40):
        # composantes d'un même côté
        g = np.arange(n)
        mm = paires[k[paires[:, 0]] == k[paires[:, 1]]]
        while True:
            h = g.copy()
            np.minimum.at(h, mm[:, 0], g[mm[:, 1]])
            np.minimum.at(h, mm[:, 1], g[mm[:, 0]])
            h = h[h]
            if (h == g).all():
                break
            g = h
        nb = np.bincount(g, minlength=n)
        bord = paires[g[paires[:, 0]] != g[paires[:, 1]]]
        pour = {}
        for a, c in np.concatenate([bord, bord[:, ::-1]]):
            if nb[g[a]] < petit and nb[g[c]] >= nb[g[a]]:
                pour.setdefault(g[a], []).append(k[c])
        if not pour:
            break
        for a, l in pour.items():
            k[g == a] = np.bincount(l).argmax()
    for e in b.edges:
        e.seam = bool(len(e.link_faces) != 2 or g[e.link_faces[0].index] != g[e.link_faces[1].index])
    b.to_mesh(o.data)
    b.free()
    plie(o, np.ones(n, bool), "unwrap")
    return len(np.unique(g))


def uv_tete(o):
    r = region_tete(o)
    # (une face isolée dans la région voisine ferait un îlot à elle seule)
    for _ in range(3):
        v = np.array([p.vertices[:] for p in o.data.polygons])
        s = np.zeros((len(o.data.vertices), 3))
        for k in range(3):
            np.add.at(s, (v[:, k], r), 1)
        r = s[v].sum(1).argmax(1)
    b = bmesh.new()
    b.from_mesh(o.data)
    b.faces.ensure_lookup_table()
    for e in b.edges:
        e.seam = bool(len(e.link_faces) == 2 and r[e.link_faces[0].index] != r[e.link_faces[1].index])
        # le visage fait presque une demi-boule : deux entailles au front et au menton évitent de l'étirer
        x, y = (e.verts[0].co.x + e.verts[1].co.x) / 2, (e.verts[0].co.z + e.verts[1].co.z) / 2
        e.seam = e.seam or (abs(e.verts[0].co.x) < 1e-4 and abs(e.verts[1].co.x) < 1e-4 and (y > 1.262 or y < 1.080))
    b.to_mesh(o.data)
    b.free()
    p = A.vers_jeu(A.sommets(o.data))
    x, y = np.abs(p[:, 0]), p[:, 1]
    g = o.vertex_groups.new(name="Place")
    w = np.maximum(A.lisse(0.075, 0.02, np.hypot(x / 1.2, y - 1.125)), 0.75 * A.lisse(0.075, 0.045, np.hypot(x - 0.070, y - 1.190))) * (p[:, 2] > 0.06)
    for i, q in enumerate(w):
        g.add([i], float(0.12 + 0.88 * q), "REPLACE")
    plie(o, r == 0, "etale")
    o.vertex_groups.clear()
    plie(o, r == 1, "unwrap")
    plie(o, r == 2, "smart", 70)
    return np.array([1.25, 0.32, 0.85])[r]


def uv_cheveux(o, tables=None):
    """Une bande par mèche : en large le tour (fendue derrière), en long de la racine à la pointe ; la largeur suit le tour."""
    me = o.data
    n = len(me.vertices)
    q = np.empty(n * 3, F)
    me.attributes["place"].data.foreach_get("vector", q)
    u, t, i = q.reshape(-1, 3).T
    i = np.round(i).astype(int)
    p = A.sommets(me).astype(float)
    tables = {} if tables is None else tables
    neuf = not tables
    uv = np.empty((len(me.loops), 2))
    lv = np.array([l.vertex_index for l in me.loops])
    lp = np.repeat(np.arange(len(me.polygons)), [len(f.vertices) for f in me.polygons])
    U = u[lv]
    haut = np.zeros(len(me.polygons))
    np.maximum.at(haut, lp, U)
    U = np.where((haut[lp] > 0.65) & (U < 0.35), U + 1, U)
    for k in np.unique(i):
        s = i == k
        l = s[lv]
        if not neuf:
            ts, large, long, M = (np.array(q) for q in tables[str(k)])
            q = np.column_stack([(U[l] - 0.5) * np.interp(t[lv][l], ts, large), np.interp(t[lv][l], ts, long), np.ones(l.sum())])
            uv[l] = q @ M
            continue
        ts = np.unique(np.round(t[s], 4))
        tour, mil = [], []
        for a in ts:
            g = p[s & (np.abs(t - a) < 1e-3)][np.argsort(u[s & (np.abs(t - a) < 1e-3)])]
            tour.append(np.linalg.norm(g - np.roll(g, 1, 0), axis=1).sum())
            mil.append(g.mean(0))
        mil = np.array(mil)
        long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(mil, axis=0), axis=1))])
        large = 1.7 * np.maximum(np.array(tour), 0.55 * max(tour))   # (les sillons courent en long : le détail est en large)
        tables[str(k)] = [ts.tolist(), large.tolist(), long.tolist()]
        uv[l, 0] = (U[l] - 0.5) * np.interp(t[lv][l], ts, large) + 10 * k
        uv[l, 1] = np.interp(t[lv][l], ts, long)
    c = me.uv_layers.active or me.uv_layers.new()
    c.data.foreach_set("uv", uv.astype(F).ravel())
    return tables, uv, i[lv]


def deplie(nom, objs):
    fact = {}
    for n, o in objs.items():
        b = bmesh.new()
        b.from_mesh(o.data)
        bmesh.ops.triangulate(b, faces=b.faces)
        if n != "Cheveux":
            bmesh.ops.dissolve_degenerate(b, dist=1e-6, edges=b.edges)
        b.to_mesh(o.data)
        b.free()
        while o.data.uv_layers:
            o.data.uv_layers.remove(o.data.uv_layers[0])
        if n == "Cheveux":
            meches = uv_cheveux(o)
        elif n == "Tete":
            o.data.uv_layers.new()
            fact[n] = uv_tete(o)
        else:
            o.data.uv_layers.new()
            ilots(o)
    L = list(objs.values())
    choisit(L, L[0])
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale(scale_uv=False, shear=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    for n, o in objs.items():
        c = o.data.uv_layers.active
        v = np.empty(len(o.data.loops) * 2, F)
        c.data.foreach_get("uv", v)
        v = v.reshape(-1, 2) * DENSITE.get(n, 1.0)
        if n in fact:
            r = np.repeat(fact[n], 3)
            v = v * r[:, None] + r[:, None] * 50
        c.data.foreach_set("uv", v.astype(F).ravel())
    choisit(L, L[0])
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, rotate_method="CARDINAL" if nom == "cheveux" else "ANY", scale=True, margin_method="FRACTION", margin=3 / ATLAS[nom][0], shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")
    if nom == "cheveux":   # où chaque bande est rangée dans l'atlas (la version lointaine s'y repère)
        tables, brut, i = meches
        v = np.empty(len(brut) * 2, F)
        objs["Cheveux"].data.uv_layers.active.data.foreach_get("uv", v)
        v = v.reshape(-1, 2)
        for k in tables:
            l = i == int(k)
            q = np.column_stack([brut[l, 0] - 10 * int(k), brut[l, 1], np.ones(l.sum())])
            M = np.linalg.lstsq(q, v[l], rcond=None)[0]
            assert np.abs(q @ M - v[l]).max() < 2e-3, k
            tables[k].append(M.tolist())
        json.dump(tables, open(ou("meches.json"), "w"))
    tot = 0
    for n, o in objs.items():
        b = bmesh.new()
        b.from_mesh(o.data)
        uv = b.loops.layers.uv.active
        air = 0
        for e in b.edges:
            e.smooth = True
            if n not in ("Tete", "Cheveux") and len(e.link_loops) == 2 and e.calc_face_angle(0) > np.radians(50):
                p, q = e.link_loops
                e.smooth = (p[uv].uv - q.link_loop_next[uv].uv).length < 1e-5 and (p.link_loop_next[uv].uv - q[uv].uv).length < 1e-5
        for f in b.faces:
            f.smooth = True
            p, q, r = (l[uv].uv for l in f.loops)
            air += abs((q - p).cross(r - p)) / 2
        b.to_mesh(o.data)
        b.free()
        tot += air
    dit(f"atlas {nom} : {tot:.0%} occupé")


def base():
    refait()
    tot = VISAGE_JEU
    for nom, (_, l) in ATLAS.items():
        objs = {n: bpy.data.objects[n] for n in l}
        deplie(nom, objs)
        for n, o in objs.items():
            tot += tri(o)
            dit("leger", nom, n, tri(o))
    dit("TOTAL triangles (visage mobile compris)", tot)
    bpy.data.orphans_purge(do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=ou("base.blend"), compress=True)


# ---- cuisson -----------------------------------------------------------------------------------------------------------------
def neutre(nom, hauts):
    """Couleur par sommet de la sculpture → rapport à la teinte, seconde teinte à part. Rend les teintes (linéaires)."""
    o = hauts[nom]
    c = lit(o.data)
    p = A.vers_jeu(A.sommets(o.data))
    k = np.zeros(len(c))
    if nom in ("Manches", "Torse"):
        a, b = A.hexa(C.ROUGE), A.hexa(C.CREME)
        k = A.lisse(0.25, 0.75, ((c - a) @ (b - a)) / ((b - a) ** 2).sum())
    elif nom == "Ceinture":
        k = (p[:, 2] < -0.020).astype(float)
    lum = np.array([0.2126, 0.7152, 0.0722])
    t1 = c[k < 0.02].mean(0)
    sec = [c[k > 0.98]] if (k > 0.98).any() else []
    fils = [q for m, q in hauts.items() if m != nom]
    if not sec and fils:
        sec = [lit(q.data) for q in fils]
    t2 = np.concatenate(sec).mean(0) if sec else t1
    for m, q in hauts.items():
        cc, kk = (c, k) if m == nom else (lit(q.data), np.ones(len(q.data.vertices)))
        if m != nom and nom == "Ceinture":   # (le fil de la ceinture reste dans la teinte du cuir, plus clair)
            kk = kk * 0
        t = t1 * (1 - kk[:, None]) + t2 * kk[:, None]
        r = cc / np.maximum(t, 1e-3)
        g = ((cc @ lum) / np.maximum(t @ lum, 1e-3))[:, None]
        ch = CHROMA.get(nom, 0.2)
        attr(q.data, "Col", np.clip((r * ch + g * (1 - ch)) / 2, 0.004, 1))
        attr(q.data, "Seconde", np.repeat(kk[:, None], 3, 1))
    return t1, t2


def variante(mt, quoi, ombre, varie=0.11):
    """La même matière, qui émet sa couleur ou ses masques."""
    v = mt.copy()
    t = v.node_tree
    b = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
    s = next(n for n in t.nodes if n.type == "OUTPUT_MATERIAL")
    e = t.nodes.new("ShaderNodeEmission")
    if quoi == "couleur":
        for n in [n for n in t.nodes if n.type == "AMBIENT_OCCLUSION"]:
            for l in list(n.outputs["AO"].links):
                i = l.to_socket
                t.links.remove(l)
                i.default_value = 1.0
        i = b.inputs["Base Color"]
        for l in list(i.links):   # (les cheveux multiplient par l'occlusion : on prend la couleur nue)
            t.links.new(l.from_socket if mt.name.split(".")[0] != "Cheveux" else t.nodes["ColS"].outputs["Color"], e.inputs["Color"])
    else:
        m = t.nodes.new("ShaderNodeCombineColor")
        ao = t.nodes.new("ShaderNodeAmbientOcclusion")
        ao.samples, ao.inputs["Distance"].default_value = 16, ombre
        t.links.new(ao.outputs["AO"], m.inputs[0])
        # rugosité : les creux du grain sont plus mats, les bosses un peu polies
        rug = b.inputs["Roughness"].default_value
        tex = next((n for n in t.nodes if n.type == "TEX_IMAGE"), None)
        if tex:
            p = t.nodes.new("ShaderNodeMapRange")
            p.inputs["To Min"].default_value, p.inputs["To Max"].default_value = min(1, rug + varie), rug - varie
            t.links.new(tex.outputs["Color"], p.inputs["Value"])
            t.links.new(p.outputs["Result"], m.inputs[1])
        else:
            m.inputs[1].default_value = rug
        a = t.nodes.new("ShaderNodeVertexColor")
        a.layer_name = "Seconde"
        x = t.nodes.new("ShaderNodeSeparateColor")
        t.links.new(a.outputs["Color"], x.inputs[0])
        t.links.new(x.outputs[0], m.inputs[2])
        t.links.new(m.outputs[0], e.inputs["Color"])
    t.links.new(e.outputs[0], s.inputs["Surface"])
    v.cycles.emission_sampling = "NONE"
    return v


def toile(nom, carte):
    """Image de l'atlas, reprise du disque s'il y en a une ; noire là où rien n'est cuit."""
    t = ATLAS[nom][0] * SUR
    im = bpy.data.images.new(f"{nom}_{carte}", t, t, alpha=False)
    im.colorspace_settings.name = "sRGB" if CARTES[carte] else "Non-Color"
    f = ou(f"brut_{nom}_{carte}.npy")
    px = (np.load(f).astype(F) / 255) if os.path.exists(f) else np.zeros((t, t, 4), F)
    px[..., 3] = 1
    im.pixels.foreach_set(px.ravel())
    im.use_fake_user = True   # (sinon la purge entre deux pièces l'emporte)
    return im


def cuit_un(o, hauts, im, carte, portee, marge=2):
    n = o.data.materials[0].node_tree.nodes["Cible"]
    n.image = im
    o.data.materials[0].node_tree.nodes.active = n
    sc.cycles.samples = {"couleur": 4, "masques": 8, "relief": 4}[carte]
    o.hide_render = False
    choisit([*hauts, o], o)
    bpy.ops.object.bake(type="NORMAL" if carte == "relief" else "EMIT", use_selected_to_active=True, use_cage=True, use_clear=False, cage_extrusion=portee[0], max_ray_distance=portee[1], margin=marge)


def ecarte_meches(o, pas=0.6):
    """Écarte les mèches les unes des autres (la cuisson d'une mèche ne doit pas toucher sa voisine) ; rend les positions d'avant."""
    q = np.empty(len(o.data.vertices) * 3, F)
    o.data.attributes["place"].data.foreach_get("vector", q)
    i = np.round(q.reshape(-1, 3)[:, 2]).astype(int)
    p = A.sommets(o.data).copy()
    A.pose_sommets(o.data, p + np.column_stack([pas * (i % 10), pas * (i // 10), 0 * i]))
    return p


def cuit():
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.use_denoising = sc.cycles.use_adaptive_sampling = False
    bk = sc.render.bake
    bk.use_selected_to_active, bk.use_cage, bk.use_clear, bk.margin_type, bk.normal_space = True, True, False, "EXTEND", "TANGENT"
    teintes = json.load(open(ou("teintes.json"))) if os.path.exists(ou("teintes.json")) else {}
    cible = bpy.data.materials.new("cuisson")
    cible.use_fake_user = True
    cible.use_nodes = True
    cible.node_tree.nodes.new("ShaderNodeTexImage").name = "Cible"
    bas = {n: bpy.data.objects[n] for _, l in ATLAS.values() for n in l}
    for o in bpy.data.objects:
        o.hide_render = True
    for o in bas.values():
        o.data.materials.clear()
        o.data.materials.append(cible)
    for nom, (_, l) in ATLAS.items():
        faire = [n for n in l if len(ARG) < 3 or n in ARG[2].split(",") or nom in ARG[2].split(",")]
        if not faire:
            continue
        ims = {c: toile(nom, c) for c in CARTES}
        for n in faire:
            src = CHEVEUX if n.startswith("Cheveux") else HAUT
            hauts = amene(src, [n, *FILS.get(n, ())])
            for q in hauts.values():
                q.hide_render = False
                if q.data.attributes.get("repos") is None:
                    q.data.attributes.new("repos", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", A.sommets(q.data).astype(F).ravel())
            t1, t2 = neutre(n, hauts)
            teintes[n] = {"teinte": t1.tolist(), "seconde": t2.tolist()}
            voisins = {m for g in GROUPES if n in g for m in g} - {n}
            origine = {k: [m for m in q.data.materials] for k, q in hauts.items()}
            for m in {m.name: m for ms in origine.values() for m in ms}.values():
                # la peau y est entière : les fentes des yeux se découpent dans le jeu
                f = m.node_tree.nodes.get("Fentes")
                if f:
                    m.node_tree.links.new(next(k for k in m.node_tree.nodes if k.type == "BSDF_PRINCIPLED").outputs[0], next(k for k in m.node_tree.nodes if k.type == "OUTPUT_MATERIAL").inputs["Surface"])
            o = bas[n]
            for a in ("visible_shadow", "visible_diffuse", "visible_glossy", "visible_transmission"):
                setattr(o, a, False)
            portee = PORTEE.get(n, (0.0035, 0.012))
            if n == "Cheveux":
                ou_etaient = [(q, ecarte_meches(q)) for q in (o, hauts[n])]
            for c in ("couleur", "relief", "masques"):
                if c == "masques":
                    if n == "Cheveux":
                        for q, p in ou_etaient:
                            A.pose_sommets(q.data, p)
                    for m in voisins:
                        bas[m].hide_render = False
                faits = {}
                for k, q in hauts.items():
                    for i, m in enumerate(origine[k]):
                        if c != "relief" and m.name not in faits:
                            faits[m.name] = variante(m, c, 0.008 if n == "Lacets" else 0.030 if n in ("Tete", "Mains", "Cheveux", *METAL) else 0.045, 0.03 if n in PEAU else 0.05 if n in CUIR else 0.11)
                        q.data.materials[i] = m if c == "relief" else faits[m.name]
                cuit_un(o, list(hauts.values()), ims[c], c, portee)
                for v in faits.values():
                    bpy.data.materials.remove(v)
            o.hide_render = True
            for m in voisins:
                bas[m].hide_render = True
            for a in ("visible_shadow", "visible_diffuse", "visible_glossy", "visible_transmission"):
                setattr(o, a, True)
            for q in hauts.values():
                me = q.data
                bpy.data.objects.remove(q)
                bpy.data.meshes.remove(me)
            bpy.data.orphans_purge(do_recursive=True)
            dit("cuit", n)
        for c, im in ims.items():
            t = im.size[0]
            px = np.empty(t * t * 4, F)
            im.pixels.foreach_get(px)
            np.save(ou(f"brut_{nom}_{c}.npy"), np.round(px.reshape(t, t, 4).clip(0, 1) * 255).astype(np.uint8))
        json.dump(teintes, open(ou("teintes.json"), "w"), indent=1)


# ---- sortie ------------------------------------------------------------------------------------------------------------------
def bouche(P):
    """Remplit les texels vides (fonds et rayons ratés) depuis leurs voisins, du plus fin au plus large."""
    manque = P["couleur"][..., :3].max(2) < 2e-3
    envers = P["relief"][..., 2] < 0.56
    for c, trou in (("couleur", manque), ("masques", manque | (P["masques"][..., 1] < 0.02)), ("relief", manque | envers)):
        x, w = P[c][..., :3] * ~trou[..., None], (~trou).astype(F)
        h = x.shape[0] // SUR
        x, w = x.reshape(h, SUR, h, SUR, 3).sum((1, 3)), w.reshape(h, SUR, h, SUR).sum((1, 3))
        x, w = x / np.maximum(w, 1e-6)[..., None], (w > 0).astype(F)
        etages = [(x, w)]
        while x.shape[0] > 1:
            h = x.shape[0] // 2
            x, w = x.reshape(h, 2, h, 2, 3).sum((1, 3)), w.reshape(h, 2, h, 2).sum((1, 3))
            d = np.maximum(w, 1e-6)[..., None]
            x, w = x / d * (w > 0)[..., None], (w > 0).astype(F)
            etages.append((x, w))
        fond = etages[-1][0]
        for x, w in etages[-2::-1]:
            fond = np.where(w[..., None] > 0, x, fond.repeat(2, 0).repeat(2, 1))
        if c == "relief":
            q = fond * 2 - 1
            fond = q / np.maximum(np.linalg.norm(q, axis=2), 1e-6)[..., None] / 2 + 0.5
        P[c] = np.concatenate([fond, np.ones((*fond.shape[:2], 1))], 2).astype(F)
    return manque.mean(), (envers & ~manque).mean()


def matiere_vue(nom, t, ims, metal, occ=1.5):
    """Ce que fera la matière du jeu : teinte × carte × 2, seconde teinte, occlusion, relief."""
    mt = bpy.data.materials.new("Vue" + nom)
    mt.use_nodes = True
    nt = mt.node_tree
    b = nt.nodes["Principled BSDF"]
    n = lambda k, **a: (lambda q: ([setattr(q, x, y) for x, y in a.items()], q)[1])(nt.nodes.new(k))   # noqa: E731
    tex = {c: n("ShaderNodeTexImage", image=im) for c, im in ims.items()}
    s = n("ShaderNodeSeparateColor")
    nt.links.new(tex["masques"].outputs[0], s.inputs[0])
    m = n("ShaderNodeMix", data_type="RGBA")
    m.inputs["A"].default_value, m.inputs["B"].default_value = (*t["teinte"], 1), (*t["seconde"], 1)
    m.inputs[6].default_value, m.inputs[7].default_value = (*t["teinte"], 1), (*t["seconde"], 1)
    nt.links.new(s.outputs[2], m.inputs[0])
    p = n("ShaderNodeMath", operation="POWER")
    p.inputs[1].default_value = occ
    nt.links.new(s.outputs[0], p.inputs[0])
    d = n("ShaderNodeMath", operation="MULTIPLY")
    d.inputs[1].default_value = 2
    nt.links.new(p.outputs[0], d.inputs[0])
    x, y = n("ShaderNodeVectorMath", operation="MULTIPLY"), n("ShaderNodeVectorMath", operation="SCALE")
    nt.links.new(m.outputs[2], x.inputs[0])
    nt.links.new(tex["couleur"].outputs[0], x.inputs[1])
    nt.links.new(x.outputs[0], y.inputs[0])
    nt.links.new(d.outputs[0], y.inputs["Scale"])
    nt.links.new(y.outputs[0], b.inputs["Base Color"])
    nt.links.new(s.outputs[1], b.inputs["Roughness"])
    r = n("ShaderNodeNormalMap")
    nt.links.new(tex["relief"].outputs[0], r.inputs["Color"])
    nt.links.new(r.outputs[0], b.inputs["Normal"])
    b.inputs["Metallic"].default_value = metal
    b.inputs["Specular IOR Level"].default_value = 0.32
    return mt


def ecrit_glb(nom, images):
    """GLB : une maille par pièce, une matière par atlas (couleur, relief, masques)."""
    L, garde = [], {}
    for a, (_, l) in ATLAS.items():
        mt = bpy.data.materials.new("perso_" + a)
        mt.use_nodes = True
        nt = mt.node_tree
        b = nt.nodes["Principled BSDF"]
        if images:
            q = {c: nt.nodes.new("ShaderNodeTexImage") for c in CARTES}
            for c in CARTES:
                q[c].image = bpy.data.images[f"{a}_{c}"]
            r = nt.nodes.new("ShaderNodeNormalMap")
            nt.links.new(q["couleur"].outputs[0], b.inputs["Base Color"])
            nt.links.new(q["masques"].outputs[0], b.inputs["Emission Color"])   # (repris comme masques par le jeu)
            b.inputs["Emission Strength"].default_value = 1
            nt.links.new(q["relief"].outputs[0], r.inputs["Color"])
            nt.links.new(r.outputs[0], b.inputs["Normal"])
        for n in [n for n in l if n in bpy.data.objects]:
            o = bpy.data.objects[n]
            garde[n] = o.data.materials[0]
            o.data.materials[0] = mt
            L.append(o)
    choisit(L, L[0])
    f = ou(nom + ".glb")
    bpy.ops.export_scene.gltf(filepath=f, export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_image_format="WEBP", export_image_quality=88, export_animations=False,
                              export_vertex_color="NONE", export_attributes=False)
    for n, m in garde.items():
        bpy.data.objects[n].data.materials[0] = m
    dit("GLB", nom, sum(tri(o) for o in L), "triangles,", round(os.path.getsize(f) / 1e6, 2), "Mo")


LOIN = {"Tete": 1250, "Cou": 60, "Mains": 620, "Pantalon": 1150, "Salopette": 420, "PassantsJean": 60, "Repli": 60, "Revers": 520, "Torse": 330, "Manches": 760, "Poignets": 260, "Echarpe": 800, "Pans": 560,
        "Serre": 60, "Bague": 80, "BoucleBretelle": 60, "Boutons": 90, "Ceinture": 260, "Passants": 180, "BoucleCeinture": 80, "Bottes": 1050, "Semelles": 420, "Lacets": 520, "Chevilles": 60,
        "CheveuxCalotte": 160}


def sort():
    teintes = json.load(open(ou("teintes.json")))
    ims = {}
    for a, (t, _) in ATLAS.items():
        P = {c: np.load(ou(f"brut_{a}_{c}.npy")).astype(F) / 255 for c in CARTES}
        dit(a, "vides {:.1%}, relief à l'envers {:.2%}".format(*bouche(P)))
        ims[a] = {}
        for c, x in P.items():
            im = ims[a][c] = bpy.data.images.new(f"{a}_{c}", t, t, alpha=False)
            im.colorspace_settings.name = "sRGB" if CARTES[c] else "Non-Color"
            im.pixels.foreach_set(x.ravel())
            im.filepath_raw, im.file_format = ou(f"{a}_{c}.png"), "PNG"
            im.save()
            im.pack()
    for a, (_, l) in ATLAS.items():
        for n in l:
            o = bpy.data.objects[n]
            o.data.materials.clear()
            m = matiere_vue(n, teintes[n], ims[a], 0.7 if n in METAL else 0.0, 0.8 if n in PEAU else 1.5)
            o.data.materials.append(visage.perce(m) if n == "Tete" else m)
    for n in MOBILES:
        bpy.data.objects[n].hide_render = False
    bpy.ops.wm.save_as_mainfile(filepath=ou("jeu.blend"), compress=True, copy=True)
    ecrit_glb("perso", True)
    json.dump({n: {k: "#%02x%02x%02x" % tuple(int(round(255 * (12.92 * q if q < 0.0031308 else 1.055 * q ** (1 / 2.4) - 0.055))) for q in np.clip(v, 0, 1)) for k, v in t.items()} for n, t in teintes.items()},
              open(ou("teintes-hex.json"), "w"), indent=1)
    # version lointaine : la même, réduite ; mêmes UV, mêmes textures
    for n, k in LOIN.items():
        E.decime(bpy.data.objects[n], k, False)
    mt = bpy.data.objects["Cheveux"].data.materials[0]
    A.retire("Cheveux")
    h = amene(CHEVEUX_BAS["loin"], ["Cheveux"], "Personnage")["Cheveux"]
    h.name = "Cheveux"
    b = bmesh.new()
    b.from_mesh(h.data)
    bmesh.ops.triangulate(b, faces=b.faces)
    b.to_mesh(h.data)
    b.free()
    h.data.materials.clear()
    h.data.materials.append(mt)
    uv_cheveux(h, json.load(open(ou("meches.json"))))
    h.data.shade_smooth()
    # (les œillets ne se voient plus de loin)
    A.retire("Oeillets")
    tot = sum(tri(bpy.data.objects[n]) for _, l in ATLAS.values() for n in l if n in bpy.data.objects)
    dit("LOINTAINE", tot, "triangles, sans le visage mobile")
    bpy.ops.wm.save_as_mainfile(filepath=ou("loin.blend"), compress=True, copy=True)
    ecrit_glb("perso_loin", False)


os.makedirs(TRAVAIL, exist_ok=True)
bpy.context.preferences.edit.use_global_undo = False
bpy.context.preferences.filepaths.save_version = 0
{"base": base, "cuit": cuit, "sort": sort}[MODE]()
dit("FINI", MODE)
