"""Maçon et charpentier de la salle (25/12/2026) : pièces écrites directement en triangles, dans le repère du JEU (x, y vers le haut, z).
Une matière = un maillage. Le grain vient d'images qui se répètent, à l'échelle vraie (scripts/matieres) ; la nuance de chaque pièce et ses creux
(occlusion calculée par Blender) sont dans la couleur des sommets. Aucune lumière cuite."""
import json
import math
import random
import struct

import bpy
import numpy as np
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

TUILES = {"bois": (0.8, 2.4), "pierre": (1.0, 1.0), "fer": (0.5, 0.5)}
rd = random.Random(12)
V = lambda *p: np.array(p, float)


def unit(v):
    return v / max(np.linalg.norm(v), 1e-9)


class Chantier:
    def __init__(s):
        s.lots, s.pile = {}, []

    def ajoute(s, mat, P, N, UV, C, F):
        l = s.lots.setdefault(mat, dict(P=[], N=[], UV=[], C=[], F=[], n=0))
        P, N = np.asarray(P, float), np.asarray(N, float)
        for R, t in reversed(s.pile):  # du meuble vers la salle
            P, N = P @ R.T + t, N @ R.T
        F = np.asarray(F, int)
        N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
        # sens des faces : celui des normales données
        g = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
        envers = (g * (N[F[:, 0]] + N[F[:, 1]] + N[F[:, 2]])).sum(1) < 0
        F[envers] = F[envers][:, [0, 2, 1]]
        F = F[np.linalg.norm(g, axis=1) > 1e-10]
        C = np.asarray(C, float)
        l["P"].append(P)
        l["N"].append(N)
        l["UV"].append(np.asarray(UV, float))
        l["C"].append(np.broadcast_to(C, P.shape) if C.ndim == 1 else C)
        l["F"].append(F + l["n"])
        l["n"] += len(P)

    def triangles(s):
        return {k: sum(len(f) for f in l["F"]) for k, l in s.lots.items()}


S = Chantier()


class a:
    """with a(x, y, z, cap) : ce qui suit est construit autour de ce point, tourné de cap (rad) autour de la verticale (0 : face à +z)."""

    def __init__(s, x=0, y=0, z=0, cap=0.0, rx=0.0, rz=0.0, k=1.0):
        c, i = math.cos(cap), math.sin(cap)
        R = np.array([[c, 0, i], [0, 1, 0], [-i, 0, c]])
        c, i = math.cos(rx), math.sin(rx)
        R = R @ np.array([[1, 0, 0], [0, c, -i], [0, i, c]])
        c, i = math.cos(rz), math.sin(rz)
        s.m = (R @ np.array([[c, -i, 0], [i, c, 0], [0, 0, 1]]) * k, np.array([x, y, z], float))

    def __enter__(s):
        S.pile.append(s.m)

    def __exit__(s, *_):
        S.pile.pop()


def nuance(c, e=0.10, chaud=0.04):
    """La même couleur, un peu autre à chaque pièce."""
    k, w = 1 + rd.uniform(-e, e), rd.uniform(-chaud, chaud)
    return np.clip(np.array(c[:3]) * k * V(1 + w, 1, 1 - w), 0, 1)


def balaye(P, w, h, mat="bois", c=(0.66, 0.66, 0.66), cote=None, ch=0.012, ech=1.0, bouts=True, pas=0.9, libre=0.004, effile=None, clair=1.12):
    """Pièce de section w × h, arêtes abattues, menée le long des points P. cote : direction (constante) de la largeur. effile(t) : échelle."""
    P = [np.array(p, float) for p in P]
    if len(P) == 2:
        n = max(1, int(math.ceil(np.linalg.norm(P[1] - P[0]) / pas)))
        P = [P[0] + (P[1] - P[0]) * i / n for i in range(n + 1)]
    P = np.array(P)
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    if cote is None:
        cote = np.cross(T[0], V(0, 1, 0))
        if np.linalg.norm(cote) < 0.05:
            cote = V(1, 0, 0)
    cote = unit(np.array(cote, float))
    a, b, q = w / 2, h / 2, min(ch, w * 0.3, h * 0.3)
    pr = np.array([(a, -b + q), (a, b - q), (a - q, b), (-a + q, b), (-a, b - q), (-a, -b + q), (-a + q, -b), (a - q, -b), (a, -b + q)])
    no = np.array([(1, 0), (1, 0), (0, 1), (0, 1), (-1, 0), (-1, 0), (0, -1), (0, -1), (1, 0)], float)
    per = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pr, axis=0), axis=1))])
    lon = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    tu, tv = TUILES.get(mat, (1, 1))
    ou, ov = rd.random(), rd.random()
    pp, nn, uu = [], [], []
    for i, p in enumerate(P):
        x = unit(cote - T[i] * np.dot(cote, T[i]))
        y = np.cross(x, T[i])
        k = effile(lon[i] / lon[-1]) if effile else 1.0
        d = x * rd.uniform(-libre, libre) + y * rd.uniform(-libre, libre) if 0 < i < len(P) - 1 else 0
        k *= 1 + rd.uniform(-libre, libre) * 2
        pp.append(p + d + (pr[:, :1] * x + pr[:, 1:] * y) * k)
        nn.append(no[:, :1] * x + no[:, 1:] * y)
        uu.append(np.column_stack([ou + per * ech / tu, np.full(9, ov + lon[i] * ech / tv)]))
    n = len(P)
    F = []
    for i in range(n - 1):
        for j in range(8):
            A, B, C2, D = i * 9 + j, i * 9 + j + 1, (i + 1) * 9 + j + 1, (i + 1) * 9 + j
            F += [(A, B, C2), (A, C2, D)]
    c = nuance(c)
    S.ajoute(mat, np.concatenate(pp), np.concatenate(nn), np.concatenate(uu), c, F)
    if bouts:
        for i, s in ((0, -1), (n - 1, 1)):
            q8 = pp[i][:8]
            S.ajoute(mat, q8, np.tile(T[i] * s, (8, 1)), np.column_stack([ou + pr[:8, 0] * ech / tu, ov + pr[:8, 1] * ech * 0.35 / tv]), np.clip(c * clair, 0, 1), [(0, j, j + 1) for j in range(1, 7)])


def boite(x0, x1, y0, y1, z0, z1, mat="bois", c=(0.66, 0.66, 0.66), fil=None, **k):
    """Pièce droite ; le fil suit la plus grande longueur."""
    d = [x1 - x0, y1 - y0, z1 - z0]
    m = V((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    f = d.index(max(d)) if fil is None else fil
    u = np.eye(3)[f] * d[f] / 2
    cote = [V(0, 0, 1), V(1, 0, 0), V(1, 0, 0)][f]
    w, h = [(d[2], d[1]), (d[0], d[2]), (d[0], d[1])][f]
    balaye([m - u, m + u], w, h, mat, c, cote, **k)


def tour(prof, n=20, mat="uni", c=(0.6, 0.6, 0.6), O=(0, 0, 0), axe=(0, 1, 0), pli=38, ech=1.0, ovale=0.0, arc=None, couleurs=None):
    """Pièce tournée : profil [(rayon, hauteur)] le long de l'axe ; pli : angle au-delà duquel l'arête reste vive."""
    prof = np.array(prof, float)
    d = np.diff(prof, axis=0)
    L = np.linalg.norm(d, axis=1)
    g = np.column_stack([d[:, 1], -d[:, 0]]) / L[:, None]  # normale de chaque pan (dehors)
    R = []  # anneaux : (r, y, normale, longueur, pan)
    s = np.concatenate([[0], np.cumsum(L)])
    for i in range(len(prof)):
        if 0 < i < len(prof) - 1 and np.dot(g[i - 1], g[i]) > math.cos(math.radians(pli)):
            R.append((i, unit(g[i - 1] + g[i]), "deux"))
        else:
            if i > 0:
                R.append((i, g[i - 1], "fin"))
            if i < len(prof) - 1:
                R.append((i, g[i], "debut"))
    y = unit(np.array(axe, float))
    x = unit(np.cross(y, V(0, 0, 1)) if abs(y[2]) < 0.9 else np.cross(y, V(1, 0, 0)))
    z = np.cross(x, y)
    a0, a1 = arc or (0, math.tau)
    A = np.linspace(a0, a1, n + 1)
    dirs = np.cos(A)[:, None] * x * (1 + ovale) + np.sin(A)[:, None] * z
    tu, tv = TUILES.get(mat, (1, 1))
    ou, ov, rm = rd.random(), rd.random(), prof[:, 0].max()
    PP, NN, UU, CC = [], [], [], []
    c = nuance(c)
    for i, no, _ in R:
        r, h = prof[i]
        PP.append(np.array(O) + dirs * r + y * h)
        NN.append(dirs * no[0] + y * no[1])
        UU.append(np.column_stack([ou + A * rm * ech / tu, np.full(n + 1, ov + s[i] * ech / tv)]))
        CC.append(np.tile(c if couleurs is None else np.array(couleurs[i]) * (c / max(c.max(), 1e-3)), (n + 1, 1)))
    F = []
    for k in range(len(R) - 1):
        if R[k][2] == "fin":
            continue
        for j in range(n):
            a, b = k * (n + 1) + j, (k + 1) * (n + 1) + j
            F += [(a, a + 1, b + 1), (a, b + 1, b)]
    S.ajoute(mat, np.concatenate(PP), np.concatenate(NN), np.concatenate(UU), np.concatenate(CC), F)


def lisse(P, k=5, ferme=False):
    """Courbe douce par les points P."""
    P = [np.array(p, float) for p in P]
    N, o = len(P), []
    for i in range(N if ferme else N - 1):
        a, b, c, d = (P[(i + j) % N] if ferme else P[min(max(i + j, 0), N - 1)] for j in (-1, 0, 1, 2))
        for q in range(k):
            t = q / k
            o.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
    o.append(P[0] if ferme else P[-1])
    return np.array(o)


def tube(P, r, n=8, mat="fer", c=(0.6, 0.6, 0.6), ech=1.0, bouts=True, cb=None):
    """Barre ronde ; r : rayon ou fonction de la part parcourue ; cb : couleur des bouts."""
    P = np.array(P, float)
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    u = unit(np.cross(T[0], V(0, 1, 0)) if abs(T[0][1]) < 0.9 else np.cross(T[0], V(1, 0, 0)))
    lon = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    tu, tv = TUILES.get(mat, (1, 1))
    ou, ov = rd.random(), rd.random()
    A = np.linspace(0, math.tau, n + 1)
    pp, nn, uu = [], [], []
    for i, p in enumerate(P):
        u = unit(u - T[i] * np.dot(u, T[i]))
        w = np.cross(T[i], u)
        d = np.cos(A)[:, None] * u + np.sin(A)[:, None] * w
        R = r(lon[i] / lon[-1]) if callable(r) else r
        pp.append(p + d * R)
        nn.append(d)
        uu.append(np.column_stack([ou + A * R * ech / tu, np.full(n + 1, ov + lon[i] * ech / tv)]))
    F = []
    for i in range(len(P) - 1):
        for j in range(n):
            a, b = i * (n + 1) + j, (i + 1) * (n + 1) + j
            F += [(a, a + 1, b + 1), (a, b + 1, b)]
    c = nuance(c)
    S.ajoute(mat, np.concatenate(pp), np.concatenate(nn), np.concatenate(uu), c, F)
    if bouts:
        for i, s in ((0, -1), (-1, 1)):
            q = pp[i][:n]
            S.ajoute(mat, q, np.tile(T[i] * s, (n, 1)), uu[i][:n] * 0.3, c if cb is None else nuance(cb), [(0, j, j + 1) for j in range(1, n - 1)])


def contour(pts, O, U, W, ep, mat="bois", c=(0.6, 0.6, 0.6), ch=0.006, ech=1.0, dos=False, fil=1):
    """Plaque découpée : pts dans le plan (U, W), épaisseur ep vers N = U × W ; le devant est à O + ep N. fil : 1 selon W, 0 selon U."""
    p = np.array(pts, float)
    if np.dot(p[:, 0], np.roll(p[:, 1], -1)) - np.dot(p[:, 1], np.roll(p[:, 0], -1)) < 0:
        p = p[::-1]
    U, W, O = unit(np.array(U, float)), unit(np.array(W, float)), np.array(O, float)
    N = np.cross(U, W)
    e = np.roll(p, -1, 0) - p
    e /= np.maximum(np.linalg.norm(e, axis=1, keepdims=True), 1e-9)
    no = np.column_stack([e[:, 1], -e[:, 0]])
    m = no + np.roll(no, 1, 0)
    m /= np.maximum((m * m).sum(1, keepdims=True) / 2, 0.35)
    q = p - m * ch
    tri = tessellate_polygon([[Vector((x, y, 0)) for x, y in q]])
    tu, tv = TUILES.get(mat, (1, 1))
    ou, ov = rd.random(), rd.random()
    c = nuance(c)
    uv = lambda a: np.column_stack([ou + a[:, 1 - fil] * ech / tu, ov + a[:, fil] * ech / tv])
    d = lambda a, h: O + a[:, :1] * U + a[:, 1:] * W + N * h
    S.ajoute(mat, d(q, ep), np.tile(N, (len(q), 1)), uv(q), c, tri)
    if dos:
        S.ajoute(mat, d(p, 0), np.tile(-N, (len(p), 1)), uv(p), c, tri)
    k = len(p)
    lo = np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(p, -1, 0) - p, axis=1))])
    P, NN, UU, F = [], [], [], []
    for i in range(k):
        j = (i + 1) % k
        nn = no[i][0] * U + no[i][1] * W
        a = len(P)
        P += [d(p[[i]], 0)[0], d(p[[j]], 0)[0], d(p[[j]], ep - ch)[0], d(p[[i]], ep - ch)[0], d(q[[j]], ep)[0], d(q[[i]], ep)[0]]
        NN += [nn, nn, nn, nn, N, N]
        for h, s in ((0, i), (0, i + 1), (ep, i + 1), (ep, i), (ep + ch, i + 1), (ep + ch, i)):
            UU.append((ou + h * ech / tu, ov + lo[s] * ech / tv))
        F += [(a, a + 1, a + 2), (a, a + 2, a + 3), (a + 3, a + 2, a + 4), (a + 3, a + 4, a + 5)]
    S.ajoute(mat, P, NN, UU, c * 0.94, F)


def carreau(q, N, mat, c, ep=0.03, b=0.02, ech=1.0, bombe=0.22, uv=None, tourne=False):
    """Pierre ou planche posée sur un fond : quatre coins q (sur le fond), face avancée de ep, bords arrondis de b."""
    q = np.array(q, float)
    N = unit(np.array(N, float))
    m = q.mean(0)
    # bord rentré de b le long de chaque côté
    e1, e2 = unit(q[1] - q[0]), unit(q[3] - q[0])
    s = np.array([(1, 1), (-1, 1), (-1, -1), (1, -1)], float)
    f = q + (s[:, :1] * e1 + s[:, 1:] * e2) * b + N * ep
    f += N * np.array([[rd.uniform(-0.12, 0.12) * ep] for _ in range(4)])
    d = np.array([unit(v) for v in (q - m)])
    tu, tv = TUILES.get(mat, (1, 1))
    ou, ov = (rd.random(), rd.random()) if uv is None else uv
    P = np.concatenate([f, q])
    st = np.column_stack([(P - q[0]) @ e1, (P - q[0]) @ e2])
    if tourne:
        st = st[:, ::-1]
    S.ajoute(mat, P, np.concatenate([N + d * bombe, d + N * 0.55]), np.column_stack([ou + st[:, 0] * ech / tu, ov + st[:, 1] * ech / tv]), nuance(c, 0.13, 0.03),
             [(0, 1, 2), (0, 2, 3)] + [t for i in range(4) for t in ((i, (i + 1) % 4, 4 + (i + 1) % 4), (i, 4 + (i + 1) % 4, 4 + i))])


def plat(q, N, mat, c, ech=1.0, uv=None):
    q = np.array(q, float)
    e1 = unit(q[1] - q[0])
    e2 = unit(np.cross(N, e1))
    tu, tv = TUILES.get(mat, (1, 1))
    st = np.column_stack([(q - q[0]) @ e1 / tu, (q - q[0]) @ e2 / tv]) * ech if uv is None else np.array(uv, float)
    S.ajoute(mat, q, np.tile(np.array(N, float), (4, 1)), st, c, [(0, 1, 2), (0, 2, 3)])


def grille(f, nu, nv, mat, c, uv, deux=False):
    """Surface f(u, v) → point, u et v de 0 à 1 ; uv(u, v) → place dans l'image."""
    u, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1))
    u, v = u.ravel(), v.ravel()
    P = np.array([f(a, b) for a, b in zip(u, v)], float)
    G = P.reshape(nv + 1, nu + 1, 3)
    N = np.cross(np.gradient(G, axis=1), np.gradient(G, axis=0)).reshape(-1, 3)
    F = []
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i
            F += [(a, a + 1, a + nu + 2), (a, a + nu + 2, a + nu + 1)]
    UV = np.array([uv(a, b) for a, b in zip(u, v)])
    S.ajoute(mat, P, N, UV, c, F)
    if deux:
        S.ajoute(mat, P - N / np.linalg.norm(N, axis=1, keepdims=True) * 0.004, -N, UV, np.array(c) * 0.8, F)


def parement(p00, p10, p11, p01, N, mat="pierre", c=(0.66, 0.56, 0.62), rang=0.44, large=(0.46, 1.20), joint=0.006, ep=0.035, b=0.022, trous=(), fond=(0.54, 0.45, 0.50), bout=0.0):
    """Mur de pierres : quadrilatère (bas gauche, bas droite, haut droite, haut gauche), rangs inégaux, joints croisés.
    trous : fonctions h (m, en hauteur) -> (u0, u1) en mètres ou None. Le fond de mortier est découpé rang par rang."""
    p = [np.array(q, float) for q in (p00, p10, p11, p01)]
    N = unit(np.array(N, float))
    H = (np.linalg.norm(p[3] - p[0]) + np.linalg.norm(p[2] - p[1])) / 2
    nr = max(1, round(H / rang))
    hs = np.cumsum([0] + [rd.uniform(0.68, 1.36) for _ in range(nr)])
    hs = hs / hs[-1]
    at = lambda u, v: (p[0] * (1 - u) + p[1] * u) * (1 - v) + (p[3] * (1 - u) + p[2] * u) * v
    for r in range(nr):
        v0, v1 = hs[r], hs[r + 1]
        L = np.linalg.norm(at(1, (v0 + v1) / 2) - at(0, (v0 + v1) / 2))
        vides = sorted(t for t in (f((v0 + v1) / 2 * H) for f in trous) if t)
        x, pleins = 0.0, []
        for a, z in vides:
            if a > x:
                pleins.append((x, min(a, L)))
            x = max(x, z)
        if x < L:
            pleins.append((x, L))
        for a, z in pleins:
            if z - a < 0.03:
                continue
            plat([at(a / L, v0), at(z / L, v0), at(z / L, v1), at(a / L, v1)], N, mat, fond)
            x = a - (rd.uniform(0, large[0]) if z - a > large[1] else 0)
            while x < z - 1e-6:
                w = rd.uniform(*large)
                y = x + w
                if z - y < large[0] * 0.6:
                    y = z
                q0, q1 = max(x, a), min(y, z)
                if q1 - q0 > 0.05:
                    j = joint
                    ja, jh = j / L, j / H
                    t = lambda: rd.uniform(0, 0.007)
                    Q = [at((q0 + j + t()) / L, v0 + jh), at((q1 - j - t()) / L, v0 + jh + t() / H), at((q1 - j - t()) / L, v1 - jh), at((q0 + j + t()) / L, v1 - jh - t() / H)]
                    carreau(Q, N, mat, c, ep * rd.uniform(0.6, 1.5), b * rd.uniform(0.8, 1.3))
                x = y


# ---------------------------------------------------------------- Blender : creux des sommets, rayons
VERS = lambda P: np.column_stack([P[:, 0], -P[:, 2], P[:, 1]])  # jeu -> Blender


def fondre(l):
    return {k: np.concatenate(l[k]) for k in ("P", "N", "UV", "C", "F")}


def creux(portee=0.7, ech=48, sans=("feuille", "braise")):
    """Occlusion de chaque sommet par toute la salle (Cycles) : rend {matière: valeurs de 0 à 1}."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    try:
        pr = bpy.context.preferences.addons["cycles"].preferences
        pr.compute_device_type = "METAL"
        pr.get_devices()
        for d in pr.devices:
            d.use = True
        sc.cycles.device = "GPU"
    except Exception as e:  # noqa: BLE001
        print("sans carte graphique", e)
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.light_settings.distance = portee
    m = bpy.data.materials.new("m")
    m.use_nodes = True
    obs = {}
    for nom, l in S.lots.items():
        a = fondre(l)
        me = bpy.data.meshes.new(nom)
        me.vertices.add(len(a["P"]))
        me.vertices.foreach_set("co", VERS(a["P"]).astype(np.float32).ravel())
        n = len(a["F"])
        me.loops.add(n * 3)
        me.loops.foreach_set("vertex_index", a["F"].astype(np.int32).ravel())
        me.polygons.add(n)
        me.polygons.foreach_set("loop_start", np.arange(0, n * 3, 3, dtype=np.int32))
        me.polygons.foreach_set("use_smooth", np.ones(n, bool))
        me.update(calc_edges=True)
        me.normals_split_custom_set_from_vertices(VERS(a["N"]).astype(np.float32))
        me.materials.append(m)
        me.color_attributes.new("ao", "FLOAT_COLOR", "POINT")
        o = bpy.data.objects.new(nom, me)
        sc.collection.objects.link(o)
        obs[nom] = o
    sc.cycles.samples = ech
    sc.render.bake.target = "VERTEX_COLORS"
    out = {}
    for nom, o in obs.items():
        if nom in sans:
            out[nom] = np.ones(len(o.data.vertices))
            continue
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        o.data.color_attributes.active_color_index = 0
        bpy.ops.object.bake(type="AO")
        v = np.empty(len(o.data.vertices) * 4, np.float32)
        o.data.color_attributes[0].data.foreach_get("color", v)
        out[nom] = v[0::4]
    return out, obs


# ---------------------------------------------------------------- fichier du jeu (glTF binaire, normales et couleurs sur un octet)
def ecrire(fichier, ao, sombre=(0.34, 0.24, 0.29)):
    buf, vues, acc, mails, noeuds, mats = bytearray(), [], [], [], [], []

    def vue(b, cible, pas=None):
        while len(buf) % 4:
            buf.append(0)
        vues.append({"buffer": 0, "byteOffset": len(buf), "byteLength": len(b), "target": cible, **({"byteStride": pas} if pas else {})})
        buf.extend(b)
        return len(vues) - 1

    # morceaux de 65 000 sommets au plus : indices sur deux octets, et le jeu n'affiche pas ceux qui sont hors du champ
    morceaux = []
    for nom, l in S.lots.items():
        a, bornes, m = fondre(l), [0], 0
        for q in l["P"]:
            if m + len(q) - bornes[-1] > 65000:
                bornes.append(m)
            m += len(q)
        bornes.append(m)
        k = np.clip(ao[nom], 0, 1)[:, None] if nom in ao else 1.0
        C = np.clip(a["C"], 0, 1) * (np.array(sombre) + (1 - np.array(sombre)) * k)
        for i, (u, v) in enumerate(zip(bornes, bornes[1:])):
            f = a["F"][(a["F"][:, 0] >= u) & (a["F"][:, 0] < v)] - u
            morceaux.append((nom if not i else f"{nom}~{i}", nom, a["P"][u:v], a["N"][u:v], C[u:v], a["UV"][u:v], f))
    for titre, nom, P, N, C, UV, F in morceaux:
        n = len(P)
        o = P.min(0)
        e = float(max(np.ptp(P, axis=0).max(), 1e-3))  # place au 65 000e de la pièce : moins d'un demi-millimètre
        Q = np.round((P - o) / e * 65535).astype("<u2")
        u0 = UV.min(0)
        ue = float(max(np.ptp(UV, axis=0).max(), 1e-6))  # place dans l'image, sur deux octets aussi : remise à l'échelle par salle.js
        at = {}
        for cle, b, type_, comp, pas, plus in (
            ("POSITION", np.pad(Q, ((0, 0), (0, 1))).tobytes(), "VEC3", 5123, 8, {"normalized": True, "min": Q.min(0).tolist(), "max": Q.max(0).tolist()}),
            ("NORMAL", np.pad(np.round(N * 127).astype("i1"), ((0, 0), (0, 1))).tobytes(), "VEC3", 5120, 4, {"normalized": True}),
            ("COLOR_0", np.pad(np.round(C * 255).astype("u1"), ((0, 0), (0, 1))).tobytes(), "VEC3", 5121, 4, {"normalized": True}),
            ("TEXCOORD_0", np.round((UV - u0) / ue * 65535).astype("<u2").tobytes(), "VEC2", 5123, None, {"normalized": True}),
        ):
            if cle == "TEXCOORD_0" and nom.split("-")[-1] in ("uni", "verre", "feuille", "braise", "ombre", "toile", "vitre", "terre"):
                continue  # sans image
            acc.append({"bufferView": vue(b, 34962, pas), "componentType": comp, "count": n, "type": type_, **plus})
            at[cle] = len(acc) - 1
        F = F.ravel().astype("<u2")
        acc.append({"bufferView": vue(F.tobytes(), 34963), "componentType": 5123, "count": len(F), "type": "SCALAR"})
        mats.append({"name": nom})
        mails.append({"name": titre, "primitives": [{"attributes": at, "indices": len(acc) - 1, "material": len(mats) - 1}]})
        noeuds.append({"name": titre, "mesh": len(mails) - 1, "translation": o.tolist(), "scale": [e, e, e], "extras": {"uv": [*u0.tolist(), ue]}})
    while len(buf) % 4:
        buf.append(0)
    j = {"asset": {"version": "2.0", "generator": "taverne/maillage.py"}, "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"],
         "scene": 0, "scenes": [{"nodes": list(range(len(noeuds)))}], "nodes": noeuds, "meshes": mails, "materials": mats, "accessors": acc, "bufferViews": vues, "buffers": [{"byteLength": len(buf)}]}
    t = json.dumps(j, separators=(",", ":")).encode()
    t += b" " * (-len(t) % 4)
    with open(fichier, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(t) + len(buf)) + struct.pack("<I4s", len(t), b"JSON") + t + struct.pack("<I4s", len(buf), b"BIN\0") + bytes(buf))
    return 28 + len(t) + len(buf)
