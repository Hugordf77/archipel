"""Derniers réglages des modèles du personnage avant le jeu, sans Blender :

    python3 scripts/modeles/personnage/blender/pour_le_jeu.py

Lit captures/blender/cuisson/{perso,perso_loin}.glb (cuisson.py, mode sort) et écrit public/modeles/{perso,perso_loin}.glb :
  - cheveux : pour chaque sommet, sa mèche et sa place le long d'elle (_MECHE : index, t), relues dans l'atlas (meches.json) ;
  - pans de l'écharpe : pour chaque sommet, son pan et sa place dans l'étoffe (_PAN : pan, s en travers, t le long) ;
  - extras : axes des mèches (7 nœuds) et leur groupe, forme de repos des pans (9 × 3 points), teintes de référence.
Mètres affichés, repère du jeu.
"""
import json
import os
import struct
import sys
from unittest.mock import MagicMock

import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.abspath(os.path.join(ICI, "../../../.."))
CUISSON = os.path.join(RACINE, "captures/blender/cuisson")
# cheveux.py et vetements.py ne servent ici que par leurs tracés (numpy) : les modules de Blender sont des leurres
for m in ("bpy", "bmesh", "mathutils", "mathutils.bvhtree", "mathutils.kdtree", "bpy_extras", "openvdb", "gpu"):
    sys.modules.setdefault(m, MagicMock())
sys.path.insert(0, ICI)
import cheveux as H  # noqa: E402

NOEUDS = 7
LIGNES, COLONNES = 9, 3
GENRE = {5121: "u1", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
TAILLE = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def lit(f):
    d = open(f, "rb").read()
    n = struct.unpack("<I", d[12:16])[0]
    j = json.loads(d[20:20 + n])
    return j, bytearray(d[28 + n:28 + n + struct.unpack("<I", d[20 + n:24 + n])[0]])


def valeurs(j, b, i):
    a = j["accessors"][i]
    v = j["bufferViews"][a["bufferView"]]
    k = TAILLE[a["type"]]
    q = np.frombuffer(bytes(b), GENRE[a["componentType"]], a["count"] * k, v.get("byteOffset", 0) + a.get("byteOffset", 0))
    return q.reshape(-1, k) if k > 1 else q


def ajoute(j, b, prim, nom, q):
    q = np.ascontiguousarray(q, "<f4")
    while len(b) % 4:
        b.append(0)
    j["bufferViews"].append({"buffer": 0, "byteOffset": len(b), "byteLength": q.nbytes, "target": 34962})
    b += q.tobytes()
    j["accessors"].append({"bufferView": len(j["bufferViews"]) - 1, "componentType": 5126, "count": len(q), "type": f"VEC{q.shape[1]}"})
    prim["attributes"][nom] = len(j["accessors"]) - 1


def place_meches(uv, tables):
    """Mèche et place (t) de chaque sommet, d'après la bande de l'atlas où il tombe."""
    v = np.column_stack([uv[:, 0], 1 - uv[:, 1]])
    out = np.full((len(uv), 2), -1.0)
    reste = np.full(len(uv), np.inf)
    for k, (ts, large, long, M) in tables.items():
        ts, large, long, M = (np.array(q) for q in (ts, large, long, M))
        q = (v - M[2]) @ np.linalg.inv(M[:2])
        t = np.interp(q[:, 1], long, ts)
        # hors de la bande : dépassement en long et en large (m de bande)
        d = np.maximum(np.maximum(-q[:, 1], q[:, 1] - long[-1]), 0) + np.maximum(np.abs(q[:, 0]) - np.interp(t, ts, large) * 0.56, 0)
        l = d < reste
        out[l] = np.column_stack([np.full(l.sum(), int(k)), t[l]])
        reste[l] = d[l]
    return out, reste


def axes():
    """Nœuds de chaque mèche, à pas régulier le long d'elle, et son groupe."""
    t = np.linspace(0, 1, NOEUDS)
    l = H.toutes()
    return [dict(nom=m[0], groupe=m[1], axe=np.round(H.axe(m, t)[0], 5).ravel().tolist()) for m in l]


def pans_repos():
    """Nappe moyenne de chaque pan (sans ses godets) : la trame que le jeu simule."""
    import vetements as V

    out = []
    for dep, mil, ha, ba, g in V.PANS:
        dep, mil, ha, ba = (np.array(v, float) for v in (dep, mil, ha, ba))
        fin, cote1 = (ha + ba) / 2, (ha - ba) / 2
        L = V.C.courbe([dep, dep * 0.5 + mil * 0.5 + [0, 0.005, 0], mil, fin], 161)
        t = np.gradient(L, axis=0)
        t /= np.linalg.norm(t, axis=1)[:, None]
        T = np.linspace(0, 1, 161)
        cote = cote1[None] - (t @ cote1)[:, None] * t
        cote /= np.linalg.norm(cote, axis=1)[:, None]
        larg = np.linalg.norm(cote1) * (0.36 + 0.64 * V.A.lisse(0.02, 0.62, T))
        out.append((L, cote, larg))
    return out


def place_pans(p, repos):
    """Pan, place en travers (s) et le long (t ; au-delà de 1 pour les franges) du point de la nappe le plus proche."""
    best, out = np.full(len(p), np.inf), np.zeros((len(p), 3))
    for g, (L, cote, larg) in enumerate(repos):
        d = p[:, None] - L[None]
        s = np.einsum("nkj,kj->nk", d, cote)
        s1 = np.clip(s, -larg * 1.03, larg * 1.03)
        e = np.linalg.norm(d - s1[..., None] * cote[None], axis=2)
        i = e.argmin(1)
        r = np.arange(len(p))
        # au-delà du bout : les franges prolongent l'étoffe
        tb = L[-1] - L[-2]
        pas = np.linalg.norm(tb)
        plus = np.where(i == len(L) - 1, np.maximum(d[:, -1] @ (tb / pas), 0) / (pas * (len(L) - 1)), 0)
        hors = np.where(i == len(L) - 1, np.sqrt(np.maximum(e[r, i] ** 2 - np.maximum(d[:, -1] @ (tb / pas), 0) ** 2, 0)), e[r, i])
        l = hors < best
        out[l] = np.column_stack([np.full(l.sum(), g), (s1[r, i] / larg[i])[l], (i / (len(L) - 1) + plus)[l]])
        best[l] = hors[l]
    return out, best


def composantes(idx, p):
    """Numéro de morceau de chaque sommet (sommets au même endroit confondus)."""
    _, u = np.unique(np.round(p, 5), axis=0, return_inverse=True)
    u = u.ravel()
    a = np.arange(u.max() + 1)

    def r(x):
        while a[x] != x:
            a[x] = a[a[x]]
            x = a[x]
        return x
    for t in u[idx.reshape(-1, 3)]:
        x = r(t[0])
        a[r(t[1])] = x
        a[r(t[2])] = x
    return np.array([r(x) for x in u])


def main():
    tables = json.load(open(os.path.join(CUISSON, "meches.json")))
    teintes = {k: [v["teinte"], v["seconde"]] for k, v in json.load(open(os.path.join(CUISSON, "teintes-hex.json"))).items()}
    repos = pans_repos()
    extras = dict(
        meches=axes(), teintes=teintes,
        pans=[[round(float(x), 5) for i in np.round(np.linspace(0, 160, LIGNES)).astype(int) for s in (-1, 0, 1) for x in L[i] + cote[i] * s * larg[i]] for L, cote, larg in repos])
    os.makedirs(os.path.join(RACINE, "public/modeles"), exist_ok=True)
    for nom in ("perso", "perso_loin"):
        j, b = lit(os.path.join(CUISSON, nom + ".glb"))
        for m in j["meshes"]:
            m["name"] = m["name"].split(".")[0]
            pr = m["primitives"][0]
            at = pr["attributes"]
            if m["name"] == "Cheveux":
                q, r = place_meches(valeurs(j, b, at["TEXCOORD_0"]), tables)
                # une mèche est d'un seul morceau : les sommets pris au bord d'une bande voisine sont rendus à la leur
                c = composantes(valeurs(j, b, pr["indices"]), valeurs(j, b, at["POSITION"]).astype(float))
                rendus = 0
                for k in np.unique(c):
                    l = c == k
                    g = np.bincount(q[l, 0].astype(int)).argmax()
                    faux = l & (q[:, 0] != g)
                    if faux.any():
                        rendus += faux.sum()
                        q[faux], r[faux] = place_meches(valeurs(j, b, at["TEXCOORD_0"])[faux], {g: tables[str(g)]})
                print(nom, "cheveux :", len(np.unique(c)), "morceaux,", rendus, "sommets rendus à leur mèche")
                print(nom, "cheveux : écart à l'atlas au plus", round(float(r.max()), 5), "m ;", len(np.unique(q[:, 0])), "mèches")
                ajoute(j, b, pr, "_MECHE", q)
            if m["name"] == "Pans":
                p = valeurs(j, b, at["POSITION"]).astype(float)
                q, r = place_pans(p, repos)
                # un morceau (nappe, fil de frange) tient à un seul pan
                c = composantes(valeurs(j, b, pr["indices"]), p)
                for k in np.unique(c):
                    l = c == k
                    g = round(float(np.median(q[l, 0])))
                    if (q[l, 0] != g).any():
                        q[l] = np.column_stack([np.full(l.sum(), g), place_pans(p[l], [repos[g]])[0][:, 1:]])
                print(nom, "pans : écart à la nappe au plus", round(float(r.max()), 4), "m ;", len(np.unique(c)), "morceaux ; t au plus", round(float(q[:, 2].max()), 3))
                ajoute(j, b, pr, "_PAN", q)
        for n in j["nodes"]:
            n["name"] = n["name"].split(".")[0]
        j["asset"]["extras"] = extras if nom == "perso" else {}
        while len(b) % 4:
            b.append(0)
        j["buffers"] = [{"byteLength": len(b)}]
        t = json.dumps(j, separators=(",", ":")).encode()
        t += b" " * (-len(t) % 4)
        f = os.path.join(RACINE, "public/modeles", nom + ".glb")
        with open(f, "wb") as s:
            s.write(struct.pack("<III", 0x46546C67, 2, 28 + len(t) + len(b)) + struct.pack("<II", len(t), 0x4E4F534A) + t + struct.pack("<II", len(b), 0x004E4942) + bytes(b))
        print(f, round(os.path.getsize(f) / 1e6, 2), "Mo")


if __name__ == "__main__":
    main()
