"""Salle d'essai des rendus (24/12/2026) : un coin de taverne aux matières du catalogue d'intérieur (plancher, lambris, enduit, poutre),
deux fenêtres à petits carreaux et des bougies. Un verre n'est beau que par ce qu'il reflète : ses reflets sont ces fenêtres-là."""
import math

import bpy

import atelier as T
import matieres as M

TUILES = {"plancher": (1.26, 3.6), "lambris": (1.12, 2.4), "poutre": (0.8, 3.2), "enduit": (1.8, 1.8)}


def boite(nom, mat, a, b, fil="z", dec=(0.0, 0.0)):
    """Boîte de a à b ; fil : axe du bois ; UV en mètres / tuile, face par face"""
    P = [(x, y, z) for x in (a[0], b[0]) for y in (a[1], b[1]) for z in (a[2], b[2])]
    F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    N = "xxyyzz"
    me = bpy.data.meshes.new(nom)
    me.from_pydata(P, [], F)
    uv = me.uv_layers.new(name="UVMap").data
    w, h = TUILES.get(nom, (1, 1))
    for f in me.polygons:
        plan = [k for k in "xyz" if k != N[f.index]]
        v = fil if fil in plan else plan[1]
        u = next(k for k in plan if k != v)
        for l in f.loop_indices:
            p = me.vertices[me.loops[l].vertex_index].co
            uv[l].uv = (p["xyz".index(u)] / w + dec[0], p["xyz".index(v)] / h + dec[1])
    me.materials.append(mat)
    o = bpy.data.objects.new(nom, me)
    T.sc.collection.objects.link(o)
    return o


def salle(X=(-3.4, 3.4), Y=(-4.2, 2.36), H=3.0, jour=1.0):
    m = {k: M.interieur(k) for k in TUILES}
    x0, x1, y0, y1 = *X, *Y
    boite("plancher", m["plancher"], (x0, y0, -0.05), (x1, y1, 0), "x")
    boite("enduit", m["enduit"], (x0, y0, H), (x1, y1, H + 0.1), "y")
    L = 1.12  # haut du lambris
    ciel = M.lueur("e6eef8", 34.0 * jour)

    def mur(axe, c0, c1, a0, a1, trous=()):
        """mur le long de axe (x ou y), épaisseur c0..c1 (c0 : dedans) ; trous : [(centre, largeur, bas, haut)]"""
        s = 1 if c1 > c0 else -1
        def b(nom, p, q, z0, z1, e0, e1, fil="z", dec=(0, 0)):
            lo, hi = sorted((c0 + s * e0, c0 + s * e1))
            A, B = ((p, lo, z0), (q, hi, z1)) if axe == "x" else ((lo, p, z0), (hi, q, z1))
            boite(nom, m[nom], A, B, fil, dec)
        bords = sorted({a0, a1, *[t[0] + k * t[1] / 2 for t in trous for k in (-1, 1)]})
        for p, q in zip(bords, bords[1:]):
            t = next((t for t in trous if abs((p + q) / 2 - t[0]) < t[1] / 2), None)
            b("lambris", p, q, 0, min(L, t[2]) if t else L, -0.022, 0.2)
            if t:
                b("enduit", p, q, L, t[2], 0, 0.2) if t[2] > L else None
                b("enduit", p, q, t[3], H, 0, 0.2)
            else:
                b("enduit", p, q, L, H, 0, 0.2)
        b("poutre", a0, a1, 0, 0.13, -0.040, 0, axe, (0.3, 0))  # plinthe
        b("poutre", a0, a1, L, L + 0.055, -0.052, 0, axe, (0.6, 0.4)) if not trous else None  # cimaise
        for t in trous:  # fenêtre : cadre, croisillons, ciel derrière
            p, q = t[0] - t[1] / 2, t[0] + t[1] / 2
            for (u0, u1, z0, z1, f) in ((p - 0.07, p + 0.03, t[2] - 0.07, t[3] + 0.07, "z"), (q - 0.03, q + 0.07, t[2] - 0.07, t[3] + 0.07, "z"), (p, q, t[2] - 0.07, t[2] + 0.03, axe), (p, q, t[3] - 0.03, t[3] + 0.07, axe)):
                b("poutre", u0, u1, z0, z1, -0.035, 0.12, f)
            for k in range(1, 3):
                u = p + (q - p) * k / 3
                b("poutre", u - 0.014, u + 0.014, t[2], t[3], 0.05, 0.08)
            for k in range(1, 4):
                z = t[2] + (t[3] - t[2]) * k / 4
                b("poutre", p, q, z - 0.014, z + 0.014, 0.05, 0.08, axe)
            lo, hi = sorted((c0 + s * 0.16, c0 + s * 0.17))
            A, B = ((p, lo, t[2]), (q, hi, t[3])) if axe == "x" else ((lo, p, t[2]), (hi, q, t[3]))
            boite("ciel", ciel, A, B)

    mur("x", y1, y1 + 0.2, x0, x1)
    mur("x", y0, y0 - 0.2, x0, x1, [(1.2, 1.3, 0.95, 2.35)])
    mur("y", x0, x0 - 0.2, y0, y1, [(-0.6, 1.3, 0.95, 2.35)])
    mur("y", x1, x1 + 0.2, y0, y1)
    for x in (x0 + 0.13, x1 - 0.13):  # poteaux du fond
        boite("poutre", m["poutre"], (x - 0.13, y1 - 0.10, 0), (x + 0.13, y1, H), "z", (0.2 * x, 0.1))
    for k in range(5):
        x = x0 + 0.7 + k * (x1 - x0 - 1.4) / 4
        boite("poutre", m["poutre"], (x - 0.09, y0, H - 0.2), (x + 0.09, y1, H), "y", (0.37 * k, 0.21 * k))
    # le soleil n'entre pas : la lumière des fenêtres et trois bougies
    sc = T.sc
    sc.view_settings.view_transform, sc.view_settings.look = "AgX", "AgX - Medium High Contrast"
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.7, 0.8, 1.0, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.0
    # la même lumière que les vitres, sans leur bruit : invisible, au ras des carreaux, dedans
    T.lampe((x0 + 0.06, -0.6, 1.65), (0.3, 0.2, 0.7), 1.25, 190 * jour, (0.90, 0.95, 1.0)).visible_glossy = False
    T.lampe((1.2, y0 + 0.06, 1.65), (0.3, 0.4, 0.8), 1.25, 150 * jour, (0.90, 0.95, 1.0)).visible_glossy = False
    for p in ((2.2, 1.9, 2.25), (-2.2, 1.9, 2.25), (0.3, 0.3, 2.45)):
        f = T.lampe(p, (p[0], p[1] - 0.3, 0), 0.07, 30, (1.0, 0.66, 0.36))
        f.data.type = "POINT"
        f.data.shadow_soft_size = 0.05
