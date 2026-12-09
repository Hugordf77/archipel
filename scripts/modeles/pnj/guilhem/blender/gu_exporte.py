"""Du modèle sculpté au jeu (même méthode que scripts/modeles/pnj/vieux-villageois/blender/vv_exporte.py) : chaque pièce est
allégée, reprend les normales et les couleurs du modèle détaillé, reçoit une occlusion par sommet, ses os et leurs poids,
puis part dans src/models/pnj/guilhem/pieces.gen.js (lu par src/models/pnj/sculpte.js). Deux versions : « pres » (30 000
triangles au plus) et « loin » (900 au plus, au-delà de 20 m)."""
import base64
import json
import os

import bmesh
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

import gu_cotes as K
import gu_decor as D
import gu_habits as H
import gu_poids as W
import gu_poils as P
import gu_tete as T
import atelier as A
import corps as C
import exporte as E

SORTIE = os.path.join(K.RACINE, "src/models/pnj/guilhem/pieces.gen.js")

# codes de matière : 1 à 9, ceux du joueur ; 10 à 15, PNJ sculptés ; + 20 : même matière avec le décor de Guilhem
# (broderies, surpiqûres, gaufrage : gu_decor.py, render/shaders/materials.js, DECOR)
PEAU, CUIR, LAITON, GOMME, FIL, FEUTRE, TOILE, OEIL, BOIS, MECHE, POIL = 6, 5, 7, 8, 9, 10, 11, 15, 16, 17, 18
ORNE = 20
BUDGET = {  # pièce : triangles visés (0 : telle quelle), symétrie, matière
    "GTete": (6300, True, PEAU), "GBarbe": (1500, True, POIL), "GFondCheveux": (300, False, 0), "GMains": (2100, True, PEAU),
    "GManteau": (1700, False, FEUTRE), "GRevers": (360, False, FEUTRE), "GCorail": (240, False, FEUTRE), "GCol": (420, False, FEUTRE), "GManches": (760, True, FEUTRE), "GCape": (1200, False, FEUTRE),
    "GChemise": (320, False, TOILE), "GLacet": (160, False, CUIR), "GPoignet": (120, False, TOILE), "GPantalon": (620, False, TOILE), "GBracelet": (300, False, FIL),
    "GBottes": (960, True, CUIR), "GReversBottes": (400, True, CUIR), "GSemelles": (280, True, GOMME), "GSanglesBottes": (300, True, CUIR), "GBouclesBottes": (220, True, LAITON),
    "GEpauliere": (560, False, CUIR), "GBourrelets": (320, False, CUIR), "GRivets": (72, False, LAITON), "GSangle": (60, False, CUIR), "GBrassards": (480, True, CUIR), "GLacages": (320, True, CUIR),
    "GCeintures": (380, False, CUIR), "GLanieres": (140, False, CUIR), "GBoucle": (220, False, LAITON), "GFermoirs": (220, False, LAITON),
    "GDague": (380, False, LAITON), "GFourreau": (260, False, CUIR), "GAttache": (40, False, CUIR), "GCheval": (440, False, BOIS), "GSelle": (170, False, CUIR),
    "GBroches": (440, False, LAITON), "GChaines": (300, False, LAITON),
}
BRAS = ("GManches", "GBrassards", "GLacages", "GPoignet", "GBracelet", "GMains")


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
    if nom == "GTete":
        dev = A.lisse(0.06, 0.10, z)
        nez = A.cloche(np.sqrt(x ** 2 + (y - 1.440) ** 2 + (z - 0.165) ** 2), 0.026)
        oeil = A.cloche(T.ouverture(ax, y), 0.0105) * dev
        bouche = A.cloche(np.hypot(ax * 0.35, y - T.trait_bouche(x)), 0.010) * A.lisse(0.066, 0.056, ax) * dev
        d, _ = __import__("gu_outils").segment(ax, y, T.SOURIRE)
        pli = 0.85 * A.cloche(d, 0.011) * dev
        oreille = 0.75 * A.lisse(0.094, 0.102, ax) * A.lisse(1.515, 1.505, y) * A.lisse(1.415, 1.425, y)
        return np.clip(np.maximum.reduce([0.8 * nez, oeil, bouche, pli, oreille, 0.22 * dev * (y > 1.34)]), 0.02, 1)
    if nom == "GBarbe":
        d = T.zone_barbe(x, y, z)
        return np.clip(0.25 + 0.75 * A.cloche(d, 0.004) * A.lisse(0.05, 0.10, z), 0.02, 1)
    if nom == "GMains":
        return 0.35 + 0.65 * A.lisse(0.755, 0.700, y)
    if nom == "GManteau":
        import gu_corps as V
        return np.where(y < 0.86, 0.10 + 0.9 * A.lisse(0.016, 0.006, V.dist_bords(x, y, z)), 0.16)
    return None


def allege(nom):
    """Pièce allégée : V, F, N, col (linéaire, par sommet)."""
    src = bpy.data.objects[nom]
    n, sym, _ = BUDGET[nom]
    sup = C.Support(src)
    cs = couleur(src)
    o = E.copie(src.name)
    f = finesse(nom, A.vers_jeu(A.sommets(o.data)).astype(float))
    E.decime(o, n, sym, None if f is None else np.clip(f, 0, 0.9))
    Q = A.vers_jeu(A.sommets(o.data)).astype(float)
    F = A.triangles(o.data)
    uv = D.uv_de(o) if nom in D.DECOREES else None
    A.retire("X" + src.name)
    _, N = sup.proche(Q)
    vn = normales(Q, F)
    faux = (vn * N).sum(1) < 0.25
    N[faux] = vn[faux]
    nul = np.linalg.norm(N, axis=1) < 0.5
    N[nul] = [0, 1, 0]
    col = np.array([cs[sup.T[sup.arbre.find_nearest(v.tolist())[2]]].mean(0) for v in Q])
    p = dict(V=Q, F=F, N=N, col=teinte(nom, col))
    if nom in D.DECOREES:
        p["fil"] = D.place(nom, Q, uv) * 300
        p = decoud(p)
    return p


# le rendu du jeu sature : couleurs rompues d'avance (part de saturation gardée, clarté), jugées en jeu
_CUIR, _LAINE, _BOTTE = (0.80, (0.86, 0.84, 0.88)), (0.70, (1.02, 1.0, 0.98)), (0.74, (0.92, 0.88, 0.96))
TEINTES = {
    "GManteau": _LAINE, "GCol": _LAINE, "GManches": _LAINE, "GRevers": _LAINE, "GCorail": (0.82, (0.96, 0.94, 1.0)), "GCape": (0.76, (0.98, 0.90, 0.92)),
    **{n: _CUIR for n in ("GEpauliere", "GBourrelets", "GSangle", "GBrassards", "GLacages", "GCeintures", "GLanieres", "GFourreau", "GAttache", "GSelle")},
    "GBottes": _BOTTE, "GReversBottes": _BOTTE, "GSanglesBottes": _BOTTE, "GPantalon": (0.80, (0.94, 0.92, 0.96)), "GCheval": (0.80, (0.98, 0.94, 1.0)), "GBracelet": (0.85, (0.96, 0.96, 1.0)),
    "GTete": (0.98, (1.04, 0.95, 0.99)), "GMains": (0.98, (1.04, 0.95, 0.99)), "GPaupieres": (0.98, (1.04, 0.95, 0.99)), "GCheveux": (0.88, (1.04, 1.0, 1.02)),
}


def teinte(nom, c):
    s, k = TEINTES.get(nom, (1.0, 1.0))
    l = c @ np.array([0.299, 0.587, 0.114])
    return np.clip((l[:, None] + (c - l[:, None]) * s) * np.asarray(k), 0, 1)


def decoud(p, saut=60):
    """Manteau : les triangles à cheval sur la couture du dos passent dans la marge droite de la case (sommets dédoublés)."""
    F, f = p["F"].copy(), p["fil"]
    x = f[F][..., 0]
    mauvais = x.max(1) - x.min(1) > saut
    if not mauvais.any():
        return p
    tour, neufs, rang = 300 * D.CASES["GManteau"][2] / D.L / D.TOUR, [], {}
    for t in np.nonzero(mauvais)[0]:
        for k in range(3):
            if x[t, k] < (x[t].max() + x[t].min()) / 2:
                i = F[t, k]
                if i not in rang:
                    rang[i] = len(f) + len(neufs)
                    neufs.append(i)
                F[t, k] = rang[i]
    q = {k: np.concatenate([v, v[neufs]]) for k, v in p.items() if k != "F"}
    q["fil"][len(f):, 0] += tour
    return {**q, "F": F}


def triangules(F):
    F = np.asarray(F)
    return F if F.shape[1] == 3 else np.concatenate([F[:, [0, 1, 2]], F[F[:, 2] != F[:, 3]][:, [0, 2, 3]]])


def joint(*ps):
    n, F = 0, []
    for p in ps:
        F.append(p["F"] + n)
        n += len(p["V"])
    return {**{k: np.concatenate([p[k] for p in ps]) for k in ps[0] if k != "F"}, "F": np.concatenate(F)}


def meche(m):
    """Même surface que la mèche sculptée, échantillonnée plus large, avec ses normales exactes."""
    nu, nv = m.finesse
    # mèche couchée sur les autres : sans son dessous
    u = np.linspace(-0.45, np.pi + 0.45, nu) if m.couchee else None
    # lisse : gouttières et stries se dessinent dans le shader (fil : rang de la sous-mèche, longueur en mm)
    P_, N, uv, g = m.surface(nu, nv, u=u)
    v = np.linspace(0, 1, nv)
    v = v - 0.045 * np.sin(2 * np.pi * v)
    c = np.cos(np.linspace(0, 2 * np.pi, nu, endpoint=False) if u is None else u)
    rang = (c[None] * 0.5 + 0.5) * m.brins + 0.22 * np.sin(v * 4 + m.graine * 1.7)[:, None] + 8 * (m.graine % 40)
    F = triangules(C.grille_faces(nu, nv, not m.couchee))
    Q, N, uv, g = P_.reshape(-1, 3), N.reshape(-1, 3), uv.reshape(-1, 2), g.ravel()
    n = np.cross(Q[F[:, 1]] - Q[F[:, 0]], Q[F[:, 2]] - Q[F[:, 0]])
    if (n * N[F].mean(1)).sum() < 0:
        F = F[:, ::-1]
    F = F[np.linalg.norm(n, axis=1) > 1e-9]
    return dict(V=Q, F=F, N=N, col=teinte("GCheveux", m.couleur(uv, 0 * g)), fil=np.column_stack([rang.ravel(), uv[:, 1]]))


def yeux(seg=16):
    L = []
    for s in (1, -1):
        q, f, c = T.globe(s, seg)
        F = triangules(f)
        o = np.array([s * K.OEIL["x"], K.OEIL["y"], K.OEIL["z"]])
        n = np.cross(q[F[:, 1]] - q[F[:, 0]], q[F[:, 2]] - q[F[:, 0]])
        faux = (n * (q[F].mean(1) - o)).sum(1) < 0
        F = F.copy()
        F[faux] = F[faux][:, ::-1]
        F = F[np.linalg.norm(n, axis=1) > 1e-10]
        N = q - o
        L.append(dict(V=q, F=F, N=N / np.linalg.norm(N, axis=1)[:, None], col=np.array(c, float)))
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
        L.append(dict(V=q, F=F, N=N, col=teinte("GPaupieres", np.array(c, float))))
    return joint(*L)


def sourcils():
    P.sourcils(14, 6)
    o = bpy.data.objects["GSourcils"]
    p = dict(V=A.vers_jeu(A.sommets(o.data)).astype(float), F=A.triangles(o.data), col=np.tile(A.hexa(K.SOURCILS), (len(o.data.vertices), 1)))
    p["N"] = normales(p["V"], p["F"])
    # stries en biais : place en travers du poil (mm)
    x, y = np.abs(p["V"][:, 0]), p["V"][:, 1]
    p["fil"] = np.stack([(x * 0.75 + y * 0.9) * 1000 % 300, (y * 0.6 - x * 0.4) * 1000], 1)
    P.sourcils()
    return p


def pieces():
    """Version proche, pièce par pièce (avant occlusion)."""
    for n in BUDGET:
        repos(bpy.data.objects[n])
    out = {n: allege(n) for n in BUDGET}
    out["GYeux"], out["GPaupieres"], out["GSourcils"] = yeux(), paupieres(), sourcils()
    brut = lambda n: dict(V=A.vers_jeu(A.sommets(bpy.data.objects[n].data)).astype(float), F=A.triangles(bpy.data.objects[n].data))
    tete, fond, barbe = (arbre(brut(n)) for n in ("GTete", "GFondCheveux", "GBarbe"))
    L = []
    for m in P.meches():
        p = meche(m)
        # triangles enfouis sous la peau ou le fond : jamais vus
        d = np.maximum(profondeur(tete, p["V"]), profondeur(fond, p["V"]))
        L.append(garde(p, ~(d[p["F"]] > 0.0020).all(1)))
    out["GCheveux"] = joint(*L)
    q = brut("GCils")
    out["GCils"] = {**q, "N": normales(q["V"], q["F"]), "col": couleur(bpy.data.objects["GCils"])}

    def ote(nom, a, seuil):
        p = out[nom]
        out[nom] = garde(p, ~(profondeur(a, p["V"])[p["F"]] > seuil).all(1))
    ote("GTete", fond, 0.0030)
    ote("GTete", barbe, 0.0022)
    ote("GFondCheveux", tete, 0.0020)
    ote("GBarbe", tete, 0.0006)
    man = arbre(brut("GManteau"))
    ote("GTete", man, 0.0060)
    ote("GPantalon", arbre(brut("GBottes")), 0.0100)
    # poils de la barbe : place en travers du poil (mm)
    b = out["GBarbe"]
    d = T.sens_poil(b["V"])
    d -= (d * b["N"]).sum(1)[:, None] * b["N"]
    d /= np.linalg.norm(d, axis=1)[:, None] + 1e-9
    az = np.arctan2(b["V"][:, 0], b["V"][:, 2] - 0.02)
    b["fil"] = np.stack([az * 110, b["V"][:, 1] * 1000 - 1300], 1)
    # cheval : fil du bois dans la longueur des pattes
    c = out["GCheval"]
    c["fil"] = np.column_stack([(c["V"] - H.CH_O) @ H.CH_U * 1000 + (c["V"] - H.CH_O) @ H.CH_N * 600, c["V"][:, 1] * 1000 - 800])
    for n in ("GChemise", "GPoignet"):
        p = out[n]
        x, y, z = p["V"].T
        p["fil"] = np.stack([np.arctan2(x, z) * 26, y * 260], 1)
    return out


def ombre(ps, rayons=64):
    """Occlusion : les bras (verticaux en pose de liaison) ne s'ombrent qu'entre eux, le reste s'ombre ensemble."""
    ecarte = ("GPaupieres", "GCheval", "GSelle", "GDague", "GFourreau")
    corps = arbre(*[p for n, p in ps.items() if n not in BRAS + ecarte])
    tout = arbre(*[p for n, p in ps.items() if n not in BRAS + ("GPaupieres",)])
    bras = arbre(*[p for n, p in ps.items() if n in BRAS])
    for n, p in ps.items():
        ao = E.degage(p["F"], E.occlusion(p["V"], p["N"], [bras if n in BRAS else tout if n in ecarte else corps], rayons, 0.075))
        if n in ("GYeux", "GPaupieres"):
            ao = 0.80 + 0.20 * ao if n == "GPaupieres" else 0.55 + 0.45 * np.clip(ao * 1.3, 0, 1)
        if n in ("GTete", "GMains", "GBarbe"):  # peau : occlusion adoucie, sans taches
            for _ in range(3):
                s, k = np.zeros(len(ao)), np.zeros(len(ao))
                for i, j in ((0, 1), (1, 2), (2, 0), (1, 0), (2, 1), (0, 2)):
                    np.add.at(s, p["F"][:, i], ao[p["F"][:, j]])
                    np.add.at(k, p["F"][:, i], 1)
                ao = 0.4 * ao + 0.6 * s / np.maximum(k, 1)
        if n == "GCils":
            ao = 0 * ao + 1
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
    n = p["N"] / (np.linalg.norm(p["N"], axis=1)[:, None] + 1e-12)
    nor = np.round(n * 127).astype(np.int8)
    assert (np.abs(nor.astype(int)).sum(1) > 60).all(), f"normale nulle : {nom}"
    # jamais plus sombre que l'encre des yeux (#3d3049, scripts/modeles/mesure.mjs)
    l = p["col"] @ np.array([0.2126, 0.7152, 0.0722])
    col = np.round(srgb(p["col"] * np.maximum(1, 0.0350 / np.maximum(l, 1e-4))[:, None]) * 255).astype(np.uint8)
    ao = np.round(p["ao"] * 255).astype(np.uint8)
    fil = np.round(np.clip(p.get("fil", np.zeros((len(q), 2))) * 100, -32767, 32767)).astype("<i2")
    b, w = p["os"] if "os" in p else os_poids(nom, q)
    brut = pos.tobytes() + p["F"].astype("<u2").tobytes() + fil.tobytes() + nor.tobytes() + col.tobytes() + ao.tobytes() + b.tobytes() + w.tobytes()
    return dict(n=len(q), t=len(p["F"]), m=mat, lo=[round(float(v), 6) for v in lo], hi=[round(float(v), 6) for v in hi], d=base64.b64encode(brut).decode())


# ---- version lointaine -------------------------------------------------------------------------------------------------
LOIN = [  # nom, pièces réunies, triangles, gonflement (m)
    ("Tete", ("GTete", "GBarbe", "GSourcils"), 150, 0), ("Cheveux", ("GCheveux", "GFondCheveux"), 120, 0), ("Manteau", ("GManteau", "GCol", "GRevers", "GCorail", "GChemise", "GCeintures", "GSangle"), 196, 0.002),
    ("Cape", ("GCape",), 84, 0.003), ("Epauliere", ("GEpauliere", "GBourrelets"), 36, 0.002), ("Manches", ("GManches",), 48, 0), ("Brassards", ("GBrassards",), 32, 0), ("Mains", ("GMains",), 44, 0),
    ("Pantalon", ("GPantalon",), 44, 0), ("Bottes", ("GBottes", "GReversBottes", "GSemelles"), 84, 0), ("Dague", ("GDague", "GFourreau"), 18, 0.002), ("Cheval", ("GCheval", "GSelle"), 30, 0),
]


def loin():
    out = {}
    for nom, src, n, gonfle in LOIN:
        A.retire("TmpL")
        L = [(A.vers_jeu(A.sommets(bpy.data.objects[s].data)), A.triangles(bpy.data.objects[s].data), bpy.data.objects[s]) for s in src]
        o = C.assemble("TmpL", [(q, f, "#ffffff") for q, f, _ in L], "#ffffff")
        cs = np.concatenate([teinte(b.name, couleur(b)) for _, _, b in L])
        A.peint(o, cs)
        sup = C.Support(o)
        orig = np.concatenate([np.full(len(f), i) for i, (_, f, _) in enumerate(L)])
        x = E.copie("TmpL")
        if nom == "Brassards":  # un tronc de cône ouvert et creux ne s'allège pas : son enveloppe, un côté puis l'autre
            q, enveloppe = A.vers_jeu(A.sommets(x.data)), []
            for s in (1, -1):
                b = bmesh.new()
                for v in q[q[:, 0] * s > 0][::7]:
                    b.verts.new(A.vers_blender(v[None])[0].tolist())
                bmesh.ops.convex_hull(b, input=b.verts)
                bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context="VERTS")
                bmesh.ops.triangulate(b, faces=b.faces)
                b.verts.index_update()
                enveloppe.append((A.vers_jeu(np.array([v.co[:] for v in b.verts])), np.array([[v.index for v in f.verts] for f in b.faces]), "#ffffff"))
                b.free()
            A.retire("XTmpL")
            x = C.assemble("XTmpL", enveloppe, "#ffffff")
        if gonfle:
            q = A.vers_jeu(A.sommets(x.data))
            A.pose_sommets(x.data, A.vers_blender(q + A.vers_jeu(A.normales(x.data)) * gonfle))
        if nom != "Brassards":
            m = x.modifiers.new("R", "REMESH")
            m.mode, m.voxel_size = "VOXEL", 0.0050
            x.data = bpy.data.meshes.new_from_object(x.evaluated_get(bpy.context.evaluated_depsgraph_get()))
            x.modifiers.clear()
        E.decime(x, n, False)
        Q, F = A.vers_jeu(A.sommets(x.data)).astype(float), A.triangles(x.data)
        A.retire("XTmpL")
        N = normales(Q, F)
        N[np.linalg.norm(N, axis=1) < 0.5] = [0, 1, 0]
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
    # l'œil au loin : une pastille sombre dans un losange clair
    L = []
    for s in (1, -1):
        c = np.array([s * K.OEIL["x"], K.OEIL["y"], K.OEIL["z"] + K.OEIL["r"] + 0.005])
        for r, (a, h), t in ((0, (0.023, 0.012), "#e6ddd2"), (0.002, (0.013, 0.012), "#4f3a24")):
            q = c + np.array([[-a, 0, r - 0.005], [0, -h, r], [a, 0, r - 0.005], [0, h, r]])
            L.append(dict(V=q, F=np.array([[0, 1, 2], [0, 2, 3]]), N=np.tile([0, 0, 1.0], (4, 1)), col=np.tile(A.hexa(t), (4, 1))))
    p = joint(*L)
    out["Yeux"] = {**p, "os": os_poids("GCheveux", p["V"])}
    ecart = ("Manches", "Brassards", "Mains", "Yeux", "Cheval", "Dague")
    corps = arbre(*[p for n, p in out.items() if n not in ecart])
    for n, p in out.items():
        p["ao"] = np.full(len(p["V"]), 0.9) if n in ecart else np.clip(0.25 + 0.75 * E.occlusion(p["V"], p["N"], [corps], 48, 0.075), 0, 1)
    return out


def exporte(chemin=SORTIE, rayons=64):
    ps = ombre(pieces(), rayons)
    mats = {**{n: b[2] + ORNE * (n in D.DECOREES) for n, b in BUDGET.items()}, "GYeux": OEIL, "GCils": 0, "GPaupieres": PEAU, "GCheveux": MECHE, "GSourcils": POIL}
    pres = {n[1:]: code(p, n, mats[n]) for n, p in ps.items()}
    far = {n: code(p, n, 0) for n, p in loin().items()}
    os.makedirs(os.path.dirname(chemin), exist_ok=True)
    with open(chemin, "w") as f:
        f.write("// Généré par scripts/modeles/pnj/guilhem/blender/gu_exporte.py : ne pas modifier à la main.\n")
        f.write("// Guilhem (PNJ-052) : pièces, squelette et cotes ; format et lecture : ../sculpte.js\n")
        rest = {int(b): [round(float(v), 5) for v in p] for b, p in K.REST.items()}
        f.write(f"export const REST = {json.dumps(rest, separators=(',', ':'))};\n")
        f.write(f"export const PAUPIERE = {json.dumps(dict(ouverte=T.PAUPIERE_OUVERTE, fermee=T.PAUPIERE_FERMEE))};\n")
        for nom, d in (("PRES", pres), ("LOIN", far)):
            f.write(f"export const {nom} = {{\n")
            for n, s in d.items():
                f.write(f"  {n}: {json.dumps(s, separators=(',', ':'))},\n")
            f.write("};\n")
    return ps, {n: s["t"] for n, s in pres.items()}, {n: s["t"] for n, s in far.items()}
