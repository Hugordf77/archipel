"""Objets de la taverne : rendus d'étude et fichiers du jeu, avec les outils du bar (scripts/modeles/bar/blender). Usage : taverne.sh."""
import math
import os
import sys

sys.dont_write_bytecode = True
ICI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [ICI, os.path.join(ICI, "../../bar/blender")]
import bpy  # noqa: E402

import atelier as T  # noqa: E402
import cuisson  # noqa: E402
import etoffes as E  # noqa: E402
import matieres as M  # noqa: E402
import temoins as P  # noqa: E402

# lot du jeu : {objet : finesse de l'image}
LOTS = {
    "temoins": {"lanterne": 1.55, "potence": 1.1, "chainon": 1.1, "bougie": 2.3, "bougie_haute": 2.2, "bougie_basse": 2.2, "tonneau": 0.80, "tabouret_rouge": 0.95},
    "tissus": {"banniere_rouge": 1.0, "banniere_rouge_dos": 0.25},
}
# soudés après cuisson, et pièces sans image (lueur calculée dans le jeu)
SOUDER = {"banniere_rouge_dos": "banniere_rouge"}
SANS_IMAGE = {"temoins": [P.lanterne_verre]}


def studio(k, chaud):
    """chaud : la lumière de l'image (feu orangé d'un côté, jour violet de l'autre) ; sinon le studio neutre du bar."""
    if not chaud:
        return T.studio(k)
    T.studio(k, fond="5b3a30")
    for o in list(T.sc.objects):
        if o.type == "LIGHT" and o.name.startswith("lampe"):
            bpy.data.objects.remove(o)
    b = T.sc.world.node_tree.nodes["Background"]
    b.inputs[0].default_value, b.inputs[1].default_value = (0.36, 0.22, 0.34, 1), 0.55
    c = (0, 0, 0.45 * k)
    T.lampe((-1.9 * k, -1.2 * k, 1.3 * k), c, 0.8 * k, 95 * k * k, (1.0, 0.55, 0.24))
    T.lampe((2.1 * k, -0.8 * k, 1.5 * k), c, 1.4 * k, 20 * k * k, (0.62, 0.56, 1.0))
    T.lampe((0.8 * k, 1.9 * k, 1.7 * k), c, 0.8 * k, 50 * k * k, (1.0, 0.62, 0.34))


def monter(nom):
    f = P.OBJETS[nom][0]
    return f(feu=True) if nom.startswith("bougie") else f()


# cadrages calés sur les agrandissements : (œil, visée) en parts de la taille, focale, largeur / hauteur
VUE = {
    "lanterne": ((0.25, -2.6, -0.90), (0, 0, -0.47), 80, 0.8), "bougie": ((-0.10, -3.0, 0.95), (0, 0, 0.42), 88, 0.9),
    "tonneau": ((0.25, -2.35, 1.05), (0, 0, 0.36), 72, 1.0), "tabouret_rouge": ((-0.25, -2.7, 0.80), (0, 0, 0.42), 80, 0.9),
    "banniere_rouge": ((0.10, -2.3, -0.62), (0, 0, -0.49), 72, 0.62),
}


def rendus(noms, dos, ech, cote, chaud, pres):
    for nom in noms:
        T.ouvrir()
        P._mat.clear()
        o = monter(nom)
        k = P.OBJETS[nom][1]
        pend = nom in ("lanterne", "banniere_rouge", "potence")
        if nom == "tabouret_rouge":
            o.rotation_euler.z = math.radians(24)
        studio(k, chaud)
        if pend:
            for q in T.sc.objects:
                if q.type == "LIGHT" and q.name.startswith("lampe"):
                    q.location.z -= 0.9 * k
                if q.get("studio"):
                    q.location.z = -1.15 * k
        e, v, foc, ra = VUE.get(nom, VUE["bougie"])
        ec = lambda p: tuple(k * c for c in p)
        s = "-chaud" if chaud else ""
        T.rendu(f"{dos}/{nom}{s}.png", ec(e), ec(v), foc, ech, round(cote * ra), cote)
        if pres:
            z = {"lanterne": -0.55, "banniere_rouge": -0.30}.get(nom, 0.70)
            T.rendu(f"{dos}/{nom}-pres.png", (-0.40 * k, -0.95 * k, (z + 0.32) * k), (0, -0.12 * k, z * k), 62, ech, cote, cote)
        silhouette(o, f"{dos}/{nom}-ombre.png", ec(e), ec(v), foc, round(cote * ra * 0.6), round(cote * 0.6))


def silhouette(o, fichier, p, v, foc, l, h):
    """Forme noire sur blanc, au même cadrage que le rendu."""
    noir, blanc = M.lueur("000000", 0.0), M.lueur("ffffff", 1.0)
    for q in list(T.sc.objects):
        if q.type == "MESH":
            if q.get("studio"):
                q.hide_render = True
                continue
            q.data.materials.clear()
            q.data.materials.append(noir)
        elif q.type == "LIGHT":
            q.hide_render = True
    b = T.sc.world.node_tree.nodes["Background"]
    b.inputs[0].default_value, b.inputs[1].default_value = (1, 1, 1, 1), 1.0
    T.sc.view_settings.view_transform, T.sc.view_settings.look = "Standard", "None"
    T.rendu(fichier, p, v, foc, 4, l, h)


def groupe(dos, ech, cote):
    """Les pièces ensemble, à la lumière de l'image : feu à gauche, jour violet derrière."""
    import salle
    T.ouvrir()
    P._mat.clear()
    m = {k: M.interieur(k) for k in ("plancher", "lambris", "poutre")}
    salle.boite("plancher", m["plancher"], (-3, -3.2, -0.05), (3, 1.2, 0), "x")
    salle.boite("lambris", m["lambris"], (-3, 1.2, 0), (3, 1.3, 3.4), "z")
    salle.boite("poutre", m["poutre"], (0.92, 0.95, 0), (1.18, 1.21, 3.4), "z")
    salle.boite("poutre", m["poutre"], (-3, 0.98, 2.62), (3, 1.21, 2.86), "x")
    t = P.tonneau()
    t.location, t.rotation_euler = (-0.62, 0.30, 0), (0, 0, 0.5)
    s = P.tabouret_rouge()
    s.location, s.rotation_euler = (0.28, 0.05, 0), (0, 0, 0.35)
    b = monter("bougie")
    b.location = (-0.70, 0.18, P.TH - 0.034)
    h = monter("bougie_haute")
    h.location = (-0.50, 0.34, P.TH - 0.034)
    f = P.banniere()
    f.location, f.scale = (-0.02, 1.14, 2.56), (0.72, 0.72, 0.72)
    q = P.potence()
    q.location = (1.05, 0.95, 1.98)
    l = P.lanterne()
    l.location = (1.05, 0.95 - P.PORTEE, 1.985)
    sc = T.sc
    sc.view_settings.view_transform, sc.view_settings.look = "AgX", "AgX - Medium High Contrast"
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value, w.node_tree.nodes["Background"].inputs[1].default_value = (0.36, 0.22, 0.36, 1), 0.22
    T.lampe((-2.6, -1.5, 0.75), (0, 0.4, 0.7), 0.8, 120, (1.0, 0.50, 0.20))
    T.lampe((2.6, -0.6, 3.2), (0, 0.5, 0.6), 1.2, 60, (0.60, 0.56, 1.0))
    T.lampe((0.2, -1.2, 3.3), (0, 0.6, 0.5), 0.7, 45, (1.0, 0.66, 0.36))
    e = T.lampe((1.05, 0.95 - P.PORTEE, 1.68), (0, 0, 0), 0.1, 9, (1.0, 0.60, 0.24))
    e.data.type = "POINT"
    e.data.shadow_soft_size = 0.13
    T.rendu(f"{dos}/groupe.png", (0.10, -3.75, 1.35), (0.08, 0.5, 1.06), 40, ech, cote * 3 // 2, cote)


def ecrire(lot, objs):
    """Remplace celle du bar : autre dossier, dos soudés, pièces sans image ajoutées."""
    par = {o.name: o for o in objs}
    for a, b in SOUDER.items():
        if a in par:
            bpy.ops.object.select_all(action="DESELECT")
            par[a].select_set(True)
            par[b].select_set(True)
            bpy.context.view_layer.objects.active = par[b]
            bpy.ops.object.join()
            del par[a]
    out = list(par.values())
    for f in SANS_IMAGE.get(lot, []):
        o = f()
        for a in ("local", "piece", "bout"):
            o.data.attributes.remove(o.data.attributes[a])
        o.data.materials.clear()
        out.append(o)
    bpy.ops.object.select_all(action="DESELECT")
    for o in out:
        o.select_set(True)
        print("OBJET", o.name, sum(len(p.vertices) - 2 for p in o.data.polygons), "triangles")
    f = os.path.abspath(f"public/modeles/taverne/{lot}.glb")
    bpy.ops.export_scene.gltf(filepath=f, export_format="GLB", use_selection=True, export_apply=True, export_image_format="WEBP", export_image_quality=88)
    print("ECRIT", f, os.path.getsize(f))


if __name__ == "__main__":
    ARG = sys.argv[sys.argv.index("--") + 1:]
    DOS, ORDRE, NOMS = ARG[0], ARG[1], [a for a in ARG[2:] if "=" not in a]
    opt = dict(a.split("=") for a in ARG[2:] if "=" in a)
    ech, cote = int(opt.get("ech", 40)), int(opt.get("cote", 900))
    if ORDRE == "rendus":
        if "groupe" in NOMS:
            groupe(DOS, ech, cote)
        rendus([n for n in NOMS if n != "groupe"], DOS, ech, cote, "chaud" in opt, "pres" in opt)
    if ORDRE == "compte":  # triangles de la version du jeu, sans rien cuire
        T.ouvrir()
        T.LEGER[0] = True
        for nom in NOMS:
            P.OBJETS[nom][0]()
    if ORDRE == "jeu":
        cuisson.LOTS.update(LOTS)
        cuisson.ecrire = ecrire
        OBJ = {**P.OBJETS, "banniere_rouge": (lambda: P.banniere(dos=False), 1), "banniere_rouge_dos": (P.banniere_dos, 1), "lanterne": (lambda: P.lanterne(verre=False), 1)}
        for lot in NOMS:
            T.ouvrir()
            T.LEGER[0] = True
            P._mat.clear()
            cuisson.cuire(lot, OBJ, DOS, int(opt.get("taille", 2048)))
            if "garder" not in opt:  # images intermédiaires : elles sont dans le fichier du jeu
                for n in ("couleur", "masques", "relief"):
                    os.remove(os.path.join(DOS, f"{lot}-{n}.png"))
