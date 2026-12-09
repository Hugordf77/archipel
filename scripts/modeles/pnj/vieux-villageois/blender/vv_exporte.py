"""Du modèle sculpté au jeu : chaque pièce est allégée, reprend les normales et les couleurs du modèle détaillé, reçoit
une occlusion par sommet, ses os et leurs poids, puis part dans src/models/pnj/vieux-villageois/pieces.gen.js (lu par
./maillage.js). Deux versions : « pres » (25 000 triangles au plus) et « loin » (900 au plus, au-delà de 20 m).

Par sommet : position (3 × u16 dans la boîte), normale (3 × i8), couleur (3 × u8, sRGB), occlusion (u8), fil (2 × i16,
centièmes : place dans l'étoffe en mailles, ou dans la mèche en millimètres), os (4 × u8), poids (4 × u8) ; indices u16.
"""
import base64
import json
import os

import bmesh
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

import vv_cotes as K
import vv_corps as V
import vv_poids as W
import vv_poils as P
import vv_tete as T
import atelier as A
import corps as C
import exporte as E

SORTIE = os.path.join(K.RACINE, "src/models/pnj/vieux-villageois/pieces.gen.js")

# codes de matière : 1 à 9, ceux du joueur (models/personnage/commun.js, MAT) ; 10 et plus : render/shaders/materials.js,
# SCULPTE
PEAU, CUIR, LAITON, GOMME, FIL, FEUTRE, TOILE, COTES, MAILLE, POIL, OEIL = 6, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15
BUDGET = {  # pièce : triangles visés (0 : telle quelle), symétrie, matière
    "VTete": (5200, True, PEAU), "VMains": (2400, True, PEAU), "VFondCheveux": (260, True, POIL), "VFondBarbe": (260, True, POIL),
    "VCape": (1700, False, FEUTRE), "VCapuche": (760, True, FEUTRE), "VTunique": (620, False, MAILLE), "VOurlet": (280, False, COTES),
    "VManches": (760, False, MAILLE), "VPoignets": (240, False, COTES), "VPantalon": (620, False, MAILLE), "VBandes": (0, False, TOILE),
    "VBottines": (960, True, CUIR), "VRevers": (320, True, CUIR), "VSemelles": (440, True, GOMME), "VCeinture": (240, False, CUIR),
    "VLanieres": (180, False, CUIR), "VTrous": (40, False, CUIR), "VSacoche": (420, False, CUIR), "VPiece": (90, False, CUIR), "VFil": (190, False, FIL),
    "VBoucle": (300, False, LAITON), "VBroche": (220, False, LAITON), "VBouton": (44, False, LAITON),
}
# étoffes enroulées : axe (x du côté x > 0, z), mailles par tour, hauteur d'une maille (m), par côté ou non
TOURS = {"VTunique": (0.0, 0.05, 196, 0.0052, False), "VOurlet": (0.0, 0.05, 150, 0.0052, False), "VManches": (V.SX, V.SZ, 66, 0.0052, True),
         "VPoignets": (V.SX, V.SZ, 46, 0.0052, True), "VPantalon": (0.105, 0.008, 92, 0.0050, True), "VBandes": (0.106, -0.006, 150, 0.0024, True)}
BRAS = ("VManches", "VPoignets", "VMains")


def couleur(o):
    c = np.empty(len(o.data.vertices) * 4, A.F32)
    o.data.color_attributes["Col"].data.foreach_get("color", c)
    return c.reshape(-1, 4)[:, :3].astype(float)


def repos(o):
    """Remet la pièce dans la pose de liaison."""
    a = o.data.attributes.get("repos")
    if a:
        q = np.empty(len(o.data.vertices) * 3, A.F32)
        a.data.foreach_get("vector", q)
        A.pose_sommets(o.data, q.reshape(-1, 3))


def arbre(*pieces):
    v, f, n = [], [], 0
    for p in pieces:
        v.append(p["V"])
        f.append(p["F"] + n)
        n += len(p["V"])
    return BVHTree.FromPolygons(np.concatenate(v).tolist(), np.concatenate(f).tolist())


def profondeur(a, pts):
    """Distance sous la surface fermée a (> 0 : dedans)."""
    out = np.empty(len(pts))
    for i, p in enumerate(pts):
        q, n, _, d = a.find_nearest(p.tolist())
        out[i] = -d if (np.array(p) - q) @ np.array(n) > 0 else d
    return out


def garde(p, masque):
    """Garde les triangles du masque et les sommets qu'ils portent."""
    F = p["F"][masque]
    u, inv = np.unique(F, return_inverse=True)
    return {**{k: v[u] for k, v in p.items() if k != "F"}, "F": inv.reshape(-1, 3)}


def normales(V, F):
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    vn = np.zeros_like(V)
    for k in range(3):
        np.add.at(vn, F[:, k], fn)
    return vn / (np.linalg.norm(vn, axis=1)[:, None] + 1e-12)


def finesse(nom, p):
    """Part de finesse à garder par sommet (1 : le plus fin), ou rien."""
    x, y, z = p.T
    ax = np.abs(x)
    if nom == "VTete":
        dev = A.lisse(0.06, 0.12, z)
        nez = A.cloche(np.sqrt(x ** 2 + (y - 1.112) ** 2 + (z - 0.215) ** 2), 0.045)
        oeil = A.cloche(T.ouverture(ax, y), 0.010) * dev
        bouche = A.cloche(np.hypot(x * 0.7, y - 1.060), 0.016) * dev
        rides = 0.45 * A.cloche(y - 1.283, 0.013) * A.lisse(0.075, 0.055, ax) * dev + 0.4 * A.cloche(np.hypot(ax - 0.118, y - 1.186), 0.018) * dev
        oreille = 0.85 * A.lisse(0.140, 0.152, ax) * A.lisse(1.235, 1.22, y)
        return np.clip(np.maximum.reduce([0.8 * nez, oeil, 0.9 * bouche, rides, oreille, 0.22 * dev]), 0.02, 1)
    if nom == "VMains":
        return 0.35 + 0.65 * A.lisse(0.49, 0.44, y)
    if nom == "VCape":
        # le bord entaillé d'abord
        h = y - __import__("vv_habits").bas_cape(x, z)
        return 0.06 + 0.94 * A.lisse(0.034, 0.020, h)
    return None


def allege(nom):
    """Pièce allégée : V, F, N, col (linéaire, par sommet)."""
    src = bpy.data.objects[nom]
    n, sym, _ = BUDGET[nom]
    sup = C.Support(src)
    cs = couleur(src)
    o = E.copie(src.name)
    f = finesse(nom, A.vers_jeu(A.sommets(o.data)))
    # (à 1, Blender ne toucherait plus du tout au sommet : le budget ne serait pas tenu)
    E.decime(o, n, sym, None if f is None else np.clip(f, 0, 0.9))
    Q = A.vers_jeu(A.sommets(o.data)).astype(float)
    F = A.triangles(o.data)
    A.retire("X" + src.name)
    _, N = sup.proche(Q)
    vn = normales(Q, F)
    faux = (vn * N).sum(1) < 0.25
    N[faux] = vn[faux]
    col = np.array([cs[sup.T[sup.arbre.find_nearest(v.tolist())[2]]].mean(0) for v in Q])
    return dict(V=Q, F=F, N=N, col=col)


def triangules(F):
    F = np.asarray(F)
    return F if F.shape[1] == 3 else np.concatenate([F[:, [0, 1, 2]], F[F[:, 2] != F[:, 3]][:, [0, 2, 3]]])


def meche(m, nu, nv, ouverte):
    """Même surface que la mèche sculptée, plus large ; ouverte : sans le dessous, couché sur le crâne."""
    if ouverte:
        pas = 4
        Q, N, uv = m.surface(40, nv)
        i = np.unique(np.round(np.linspace(-3, 23, nu)).astype(int)) % 40
        Q, N, uv = Q[:, i], N[:, i], uv[:, i]
        F = C.grille_faces(len(i), nv)
    else:
        Q, N, uv = m.surface(nu, nv)
        F = C.grille_faces(nu, nv, True)
    Q, N, uv, F = Q.reshape(-1, 3), N.reshape(-1, 3), uv.reshape(-1, 2), triangules(F)
    n = np.cross(Q[F[:, 1]] - Q[F[:, 0]], Q[F[:, 2]] - Q[F[:, 0]])
    if (n * N[F].mean(1)).sum() < 0:
        F = F[:, ::-1]
    F = F[np.linalg.norm(n, axis=1) > 1e-9]
    return dict(V=Q, F=F, N=N, col=np.tile(A.hexa(P.TONS[m.graine % 4]), (len(Q), 1)), fil=uv * 1000)


def finesse_meche(m):
    if m.graine < 40:
        return 7, 9, True
    if m.graine < 80:
        return (14, 12, False) if m.large > 0.05 else (9, 10, False)
    if m.graine < 90:
        return (12, 15, False) if m.large > 0.02 else (8, 8, False)
    return 8, 9, False


def joint(*ps):
    n, F = 0, []
    for p in ps:
        F.append(p["F"] + n)
        n += len(p["V"])
    return {**{k: np.concatenate([p[k] for p in ps]) for k in ps[0] if k != "F"}, "F": np.concatenate(F)}


def enroule(nom, p):
    """fil : colonnes et rangs de mailles autour du membre ; sommets doublés le long de la couture."""
    xc, zc, n, h, cote = TOURS[nom]
    x, y, z = p["V"].T
    s = np.where(x > 0, 1.0, -1.0) if cote else 1.0
    a = np.arctan2(z - zc, s * x - xc) if cote else np.arctan2(x, z - zc)
    u = a / (2 * np.pi) * n
    p["fil"] = np.stack([u, y / h], 1)
    t = u[p["F"]]
    croise = t.max(1) - t.min(1) > n / 2
    F = p["F"].copy()
    k = croise[:, None] & (t < 0)
    vieux, inv = np.unique(F[k], return_inverse=True)
    if len(vieux):
        F[k] = len(x) + inv
        p = {**{c: np.concatenate([v, v[vieux]]) for c, v in p.items() if c != "F"}, "F": F}
        p["fil"][len(x):, 0] += n
    return p


def yeux(seg=18):
    o = [T.globe(s, seg) for s in (1, -1)]
    L = [dict(V=q, F=triangules(f), col=c) for q, f, c in o]
    for p, s in zip(L, (1, -1)):
        n = np.cross(p["V"][p["F"][:, 1]] - p["V"][p["F"][:, 0]], p["V"][p["F"][:, 2]] - p["V"][p["F"][:, 0]])
        c = np.array([s * K.OEIL["x"], K.OEIL["y"], K.OEIL["z"]])
        faux = (n * (p["V"][p["F"]].mean(1) - c)).sum(1) < 0
        p["F"][faux] = p["F"][faux][:, ::-1]
        p["F"] = p["F"][np.linalg.norm(n, axis=1) > 1e-10]
        N = p["V"] - c
        p["N"] = N / np.linalg.norm(N, axis=1)[:, None]
    return joint(*L)


def paupieres():
    L = []
    for s in (1, -1):
        q, f, c = T.paupiere(s, 11, 5)
        F = triangules(f)
        N = q - [s * K.OEIL["x"], K.OEIL["y"], K.OEIL["z"]]
        N /= np.linalg.norm(N, axis=1)[:, None]
        n = np.cross(q[F[:, 1]] - q[F[:, 0]], q[F[:, 2]] - q[F[:, 0]])
        if (n * N[F[:, 0]]).sum() < 0:
            F = F[:, ::-1]
        L.append(dict(V=q, F=F, N=N, col=np.array(c, float)))
    return joint(*L)


def pieces():
    """Version proche, pièce par pièce (avant occlusion)."""
    for n in BUDGET:
        repos(bpy.data.objects[n])
    # bandes et chaussette redessinées à la bonne finesse
    V.bandes(18, 5)
    out = {n: allege(n) for n in BUDGET}
    V.bandes()
    out["VYeux"], out["VPaupieres"] = yeux(), paupieres()
    tete, fc, fb = (arbre(dict(V=A.vers_jeu(A.sommets(o.data)), F=A.triangles(o.data))) for o in (bpy.data.objects[n] for n in ("VTete", "VFondCheveux", "VFondBarbe")))
    ms = P.meches()
    for g in ("Cheveux", "Barbe"):
        L = []
        for m in ms:
            if m.groupe != g:
                continue
            p = meche(m, *finesse_meche(m))
            # triangles enfouis sous la peau ou le fond : jamais vus
            d = np.maximum(profondeur(tete, p["V"]), np.maximum(profondeur(fc, p["V"]), profondeur(fb, p["V"])))
            L.append(garde(p, ~(d[p["F"]] > 0.0015).all(1)))
        out["V" + g] = joint(*L)

    def ote(nom, a, seuil):
        p = out[nom]
        out[nom] = garde(p, ~(profondeur(a, p["V"])[p["F"]] > seuil).all(1))
    ote("VTete", fc, 0.0020)
    ote("VTete", fb, 0.0120)
    ote("VFondCheveux", tete, 0.0)
    ote("VFondBarbe", tete, 0.0060)
    c = lambda p: p["V"][p["F"]].mean(1)
    for n, f in (("VTete", lambda q: q[:, 1] > 0.955), ("VTunique", lambda q: q[:, 1] < 0.905), ("VPantalon", lambda q: q[:, 1] < 0.530), ("VMains", lambda q: True | (q[:, 1] > 0))):
        out[n] = garde(out[n], f(c(out[n])))
    for n in TOURS:
        out[n] = enroule(n, out[n])
    return out


def ombre(ps, rayons=64):
    """Occlusion : les bras (verticaux en pose de liaison) ne s'ombrent qu'entre eux, le reste s'ombre ensemble."""
    corps = arbre(*[p for n, p in ps.items() if n not in BRAS + ("VFil", "VPaupieres")])
    bras = arbre(*[p for n, p in ps.items() if n in BRAS])
    for n, p in ps.items():
        ao = E.degage(p["F"], E.occlusion(p["V"], p["N"], [bras if n in BRAS else corps], rayons, 0.075))
        if n == "VManches":
            ao = ao * (1 - 0.5 * A.lisse(0.790, 0.870, p["V"][:, 1]))
        if n in ("VYeux", "VPaupieres"):
            ao = 0.80 + 0.20 * ao if n == "VPaupieres" else 0.55 + 0.45 * np.clip(ao * 1.3, 0, 1)
        p["ao"] = np.clip(ao, 0, 1)
    return ps


def os_poids(nom, p):
    w = W.poids(nom, p)
    ids = np.array(list(w))
    m = np.stack([np.broadcast_to(np.asarray(w[b], float), len(p)) for b in w], 1)
    if m.shape[1] < 4:
        m = np.concatenate([m, np.zeros((len(p), 4 - m.shape[1]))], 1)
        ids = np.concatenate([ids, np.zeros(4 - len(ids), int)])
    k = np.argsort(-m, axis=1, kind="stable")[:, :4]
    v = np.take_along_axis(m, k, 1)
    v = v / v.sum(1)[:, None]
    q = np.round(v * 255).astype(int)
    q[:, 0] += 255 - q.sum(1)
    b = ids[k]
    b[q == 0] = 0
    return b.astype(np.uint8), q.astype(np.uint8)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def code(p, nom, mat):
    q = p["V"]
    lo, hi = q.min(0), q.max(0)
    pos = np.round((q - lo) / np.maximum(hi - lo, 1e-9) * 65535).astype("<u2")
    nor = np.round(np.clip(p["N"], -1, 1) * 127).astype(np.int8)
    col = np.round(srgb(p["col"]) * 255).astype(np.uint8)
    ao = np.round(p["ao"] * 255).astype(np.uint8)
    fil = np.round(np.clip(p.get("fil", np.zeros((len(q), 2))) * 100, -32767, 32767)).astype("<i2")
    b, w = p["os"] if "os" in p else os_poids(nom, q)
    assert len(q) < 65536
    brut = pos.tobytes() + p["F"].astype("<u2").tobytes() + fil.tobytes() + nor.tobytes() + col.tobytes() + ao.tobytes() + b.tobytes() + w.tobytes()
    return dict(n=len(q), t=len(p["F"]), m=mat, lo=[round(float(v), 6) for v in lo], hi=[round(float(v), 6) for v in hi], d=base64.b64encode(brut).decode())


# ---- version lointaine -------------------------------------------------------------------------------------------------
LOIN = [  # nom, pièces réunies, triangles
    ("Tete", ("VTete",), 184), ("Cheveux", ("VCheveux", "VFondCheveux"), 90), ("Barbe", ("VBarbe", "VFondBarbe"), 150), ("Cape", ("VCape", "VCapuche"), 120),
    ("Tunique", ("VTunique", "VOurlet", "VCeinture"), 96), ("Manches", ("VManches", "VPoignets"), 56), ("Mains", ("VMains",), 48), ("Pantalon", ("VPantalon",), 48), 
    ("Bottines", ("VBottines", "VRevers", "VSemelles"), 56), ("Sacoche", ("VSacoche",), 14),
]


def loin():
    out = {}
    for nom, src, n in LOIN:
        A.retire("TmpL")
        L = [(A.vers_jeu(A.sommets(bpy.data.objects[s].data)), A.triangles(bpy.data.objects[s].data), bpy.data.objects[s]) for s in src]
        o = C.assemble("TmpL", [(q, f, "#ffffff") for q, f, _ in L], "#ffffff")
        cs = np.concatenate([couleur(b) for _, _, b in L])
        A.peint(o, cs)
        sup = C.Support(o)
        orig = np.concatenate([np.full(len(f), i) for i, (_, f, _) in enumerate(L)])
        # enveloppe d'un seul tenant, puis allégée
        x = E.copie("TmpL")
        if nom == "Cape":
            # feutre mince : épaissi, l'enveloppe ne se troue pas
            q = A.vers_jeu(A.sommets(x.data))
            A.pose_sommets(x.data, A.vers_blender(q + A.vers_jeu(A.normales(x.data)) * 0.0030))
        m = x.modifiers.new("R", "REMESH")
        m.mode, m.voxel_size = "VOXEL", 0.0055
        x.data = bpy.data.meshes.new_from_object(x.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        x.modifiers.clear()
        E.decime(x, n, False)
        Q, F = A.vers_jeu(A.sommets(x.data)).astype(float), A.triangles(x.data)
        A.retire("XTmpL")
        N = normales(Q, F)
        col, piece = np.empty((len(Q), 3)), np.empty(len(Q), int)
        for i, q in enumerate(Q):
            _, _, t, _ = sup.arbre.find_nearest(q.tolist())
            col[i], piece[i] = cs[sup.T[t]].mean(0), orig[t]
        b, w = np.zeros((len(Q), 4), np.uint8), np.zeros((len(Q), 4), np.uint8)
        for i, s in enumerate(src):
            k = piece == i
            if k.any():
                b[k], w[k] = os_poids(s, Q[k])
        out[nom] = dict(V=Q, F=F, N=N, col=col, os=(b, w))
    A.retire("TmpL")
    # mollets : un tube par jambe
    L = []
    for s in (1, -1):
        U, Y = np.meshgrid(np.linspace(0, 2 * np.pi, 7, endpoint=False), [0.150, 0.295])
        q = V.mollet(Y, U, 0.004).reshape(-1, 3) * [s, 1, 1]
        F = triangules(C.grille_faces(7, 2, True))
        N = normales(q, F)
        if (N * (q - [s * 0.106, 0, 0]) * [1, 0, 1]).sum() < 0:
            F, N = F[:, ::-1], -N
        L.append(dict(V=q, F=F, N=N, col=np.tile(A.hexa(K.BANDES), (len(q), 1))))
    p = joint(*L)
    out["Bandes"] = {**p, "os": os_poids("VBandes", p["V"])}
    # l'œil au loin : une pastille sombre dans un losange clair
    L = []
    for s in (1, -1):
        c = np.array([s * K.OEIL["x"], K.OEIL["y"], K.OEIL["z"] + K.OEIL["r"] + 0.004])
        for r, (a, h), t in ((0, (0.030, 0.018), "#e6ddd2"), (0.002, (0.017, 0.018), "#4f3a24")):
            q = c + np.array([[-a, 0, r - 0.006], [0, -h, r], [a, 0, r - 0.006], [0, h, r]])
            L.append(dict(V=q, F=np.array([[0, 1, 2], [0, 2, 3]]), N=np.tile([0, 0, 1.0], (4, 1)), col=np.tile(A.hexa(t), (4, 1))))
    p = joint(*L)
    out["Yeux"] = {**p, "os": os_poids("VCheveux", p["V"])}
    corps = arbre(*[p for n, p in out.items() if n not in ("Manches", "Mains", "Yeux")])
    for n, p in out.items():
        p["ao"] = np.full(len(p["V"]), 0.9) if n in ("Manches", "Mains", "Yeux") else np.clip(0.25 + 0.75 * E.occlusion(p["V"], p["N"], [corps], 48, 0.075), 0, 1)
    return out


def exporte(chemin=SORTIE, rayons=64):
    ps = ombre(pieces(), rayons)
    mats = {**{n: b[2] for n, b in BUDGET.items()}, "VYeux": OEIL, "VPaupieres": PEAU, "VCheveux": POIL, "VBarbe": POIL}
    pres = {n[1:]: code(p, n, mats[n]) for n, p in ps.items()}
    far = {n: code(p, n, 0) for n, p in loin().items()}
    os.makedirs(os.path.dirname(chemin), exist_ok=True)
    with open(chemin, "w") as f:
        f.write("// Généré par scripts/modeles/pnj/vieux-villageois/blender/vv_exporte.py : ne pas modifier à la main.\n")
        f.write("// Vieux villageois (PNJ-051) : pièces, squelette et cotes ; format et lecture : ./maillage.js\n")
        rest = {int(b): [round(float(v), 5) for v in p] for b, p in K.REST.items()}
        f.write(f"export const REST = {json.dumps(rest, separators=(',', ':'))};\n")
        f.write(f"export const PAUPIERE = {json.dumps(dict(ouverte=T.PAUPIERE_OUVERTE, fermee=T.PAUPIERE_FERMEE))};\n")
        for nom, d in (("PRES", pres), ("LOIN", far)):
            f.write(f"export const {nom} = {{\n")
            for n, s in d.items():
                f.write(f"  {n}: {json.dumps(s, separators=(',', ':'))},\n")
            f.write("};\n")
    return ps, {n: s["t"] for n, s in pres.items()}, {n: s["t"] for n, s in far.items()}
