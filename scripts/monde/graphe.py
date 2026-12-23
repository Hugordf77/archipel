"""Met à jour tout le graphe du projet : le code de src, puis les assets en place dans la carte (scripts/monde/assets.mjs).

Usage, depuis la racine du projet : python3 scripts/monde/graphe.py   (≈ 30 s)
Écrit src/graphify-out/ et graphify-out/ (graph.json, GRAPH_REPORT.md) et deux vues : graphify-out/graph.html (tout, par
groupes) et graphify-out/assets.html (les assets seuls). Écrit aussi
docs/carte-assets.html : le schéma trié par famille et par niveau (modèle : scripts/monde/schema.html, versionné). Les nœuds d'assets portent _origin = "assets" : un simple
« graphify update src » en garde la plupart, sans rien recompter ; relancer ce script après un changement de la carte.

Mémoire graphique : chaque asset porte son niveau (1 à 5) et son prochain pas. Le niveau se calcule sur des preuves (niveau()) :
le fichier 3D pour ce qu'il montre, scripts/monde/niveaux.json pour le reste. Un niveau qui baisse arrête le script.
"""
import json
import datetime
import os
import struct
import subprocess
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parents[2]
SORTIE = RACINE / "graphify-out"
PYTHON = (SORTIE / ".graphify_python").read_text().strip() if (SORTIE / ".graphify_python").exists() else sys.executable
if not os.environ.get("GRAPHE_RELANCE"):
    # graphify vit dans son propre Python : on s'y relance
    sys.exit(subprocess.run([PYTHON, __file__], env={**os.environ, "GRAPHE_RELANCE": "1"}).returncode)

from graphify.analyze import god_nodes, suggest_questions, surprising_connections  # noqa: E402
from graphify.build import build_from_json  # noqa: E402
from graphify.cluster import cluster, score_all  # noqa: E402
from graphify.detect import detect  # noqa: E402
from graphify.export import to_html, to_json  # noqa: E402
from graphify.report import generate  # noqa: E402

FAMILLES = {
    "arbres": "Arbres", "plantes": "Plantes et fleurs", "rochers": "Rochers", "batiments": "Bâtiments",
    "ouvrages": "Ouvrages et mobilier", "monuments": "Monuments, ruines et ciel", "bateaux": "Bateaux et dirigeables",
    "animaux": "Animaux", "personnages": "Personnages", "objets": "Objets",
}
NIVEAUX = "scripts/monde/niveaux.json"
INVENTAIRE = "src/world/World.js"  # fichier de rattachement des nœuds qui n'ont pas de code à eux


def inventaire():
    r = subprocess.run(["node", "scripts/monde/assets.mjs"], cwd=RACINE, capture_output=True, text=True)
    if r.returncode or not r.stdout:
        sys.exit(f"inventaire impossible :\n{r.stderr[-2000:]}")
    return json.loads(r.stdout)


def preuves_glb(chemin):
    """Ce qu'un .glb montre : textures, relief (dans le fichier ou en .webp à côté), version lointaine."""
    b = chemin.read_bytes()
    j = json.loads(b[20:20 + struct.unpack("<I", b[12:16])[0]])
    a_cote = [f.name for f in chemin.parent.glob("*.webp")] if chemin.parent.name != "modeles" else []
    return {"matiere": bool(j.get("images") or a_cote),
            "relief": any("normalTexture" in m for m in j.get("materials", [])) or any("relief" in f for f in a_cote),
            "loin": "_loin" in chemin.name or any(str(m.get("name", "")).endswith(("_loin", "_1", "_2")) for m in j["meshes"])}


def niveau(p, valide):
    """Niveau 1 à 5 d'après les preuves ; le 5 demande en plus la validation de l'utilisateur en jeu."""
    if p["forme"] == "sculpte" and p["matiere"] and p["relief"] and p["loin"]:
        return 5 if valide else 4
    if p["forme"] == "sculpte" or (p["forme"] == "detail" and p["matiere"]):
        return 3
    return 2 if p["forme"] == "detail" or p["matiere"] else 1


def evaluer(inv):
    """Ajoute niveau, preuves et prochain pas aux assets ; arrête tout si un niveau baisse."""
    memoire = json.loads(Path(NIVEAUX).read_text())
    for a in inv["assets"]:
        m = memoire["assets"].get(a["id"], {})
        # les fichiers proches comptent tous (le moins abouti fixe le niveau) ; une version lointaine suffit
        vus = [preuves_glb(Path("public/modeles") / f) for f in a["fichiers"] if "_loin" not in f]
        p = {"forme": "sculpte" if a["blender"] else "simple",
             "matiere": bool(vus) and all(v["matiere"] for v in vus), "relief": bool(vus) and all(v["relief"] for v in vus),
             "loin": any(v["loin"] for v in vus) or any("_loin" in f for f in a["fichiers"])}
        p.update({k: v for k, v in m.get("preuves", {}).items() if k != "source"})
        a.update(preuves=p, niveau=niveau(p, m.get("valide")), valide=m.get("valide"),
                 prochain=m.get("prochain", f"À ÉVALUER : ajouter {a['id']} dans {NIVEAUX}."))
    for z in memoire["paysage"]:
        z.update(niveau=niveau(z["preuves"], z.get("valide")))
    inv.update(regle=memoire["regle"], echelle=memoire["echelle"], paysage=memoire["paysage"])
    suivis = inv["assets"] + inv["paysage"]
    ancien = Path("src/graphify-out/graph.json")
    avant = {n["id"]: n["niveau"] for n in json.loads(ancien.read_text())["nodes"] if n.get("niveau")} if ancien.exists() else {}
    baisses = [f"{a['nom']} : {avant[c]} -> {a['niveau']}" for a in suivis
               if avant.get(c := f"asset_{a['id']}", 0) > a["niveau"] and not memoire["assets"].get(a["id"], a).get("baisse")]
    if baisses:
        sys.exit("un niveau graphique baisse, rien n'est écrit : " + " ; ".join(baisses)
                 + f"\nCorriger l'asset ; si l'utilisateur a voulu cette baisse, l'écrire dans {NIVEAUX} (\"baisse\": \"date et raison\").")
    oublies = sorted(set(memoire["assets"]) - {a["id"] for a in inv["assets"]})
    a_evaluer = [a["id"] for a in inv["assets"] if a["id"] not in memoire["assets"]]
    if oublies or a_evaluer:
        print(f"ATTENTION, {NIVEAUX} : à évaluer {a_evaluer} ; absents de la carte {oublies}")
    return suivis


def nombre(a):
    return a["note"] if a["nb"] is None else f"{a['nb']:,}".replace(",", " ")


def couche(inv, fichiers):
    """Nœuds et liens des assets ; fichiers : chemin source -> identifiant du nœud de ce fichier."""
    noeuds, liens = {}, []

    def noeud(i, label, source=INVENTAIRE, **plus):
        noeuds.setdefault(i, {"id": i, "label": label, "file_type": "concept", "source_file": source,
                              "source_location": "L1", "_origin": "assets", **plus})
        return i

    def lien(a, b, relation, source=INVENTAIRE, **plus):
        liens.append({"source": a, "target": b, "relation": relation, "confidence": "EXTRACTED", "confidence_score": 1.0,
                      "weight": 1.0, "source_file": source, "source_location": "L1", "_origin": "assets", **plus})

    carte = noeud("asset_carte", "Assets en place dans la carte")
    lien(carte, fichiers[INVENTAIRE], "decrit")
    iles = {"mer": "La mer et le fleuve", "ciel": "Le ciel", "terres": "Terres ajoutées (Atelier du monde)", **{i["id"]: i["nom"] for i in inv["iles"]}}
    # îlots de même nom : l'identifiant les distingue, sinon graphify les fusionne
    noms = list(iles.values())
    iles = {i: n if noms.count(n) == 1 else f"{n} [{i}]" for i, n in iles.items()}
    for a in inv["assets"]:
        codes = [f"src/{c}" for c in a["code"]]
        famille = noeud(f"asset_famille_{a['famille']}", f"Assets : {FAMILLES[a['famille']]}")
        lien(carte, famille, "contient")
        i = noeud(f"asset_{a['id']}", f"{a['nom']} ({nombre(a)})", codes[0], nombre=a["nb"], note=a["note"],
                  modele=a["modele"], places=a["ou"], blender=a["blender"])
        lien(famille, i, "contient", codes[0])
        for c in codes:
            lien(fichiers[c], i, "place_ou_dessine", c)
        if a["blender"] and not a["fichiers"]:  # géométrie écrite dans le code (rochers)
            lien(i, noeud(f"blender_{a['blender'].replace('/', '_')}", a["blender"], codes[0]), "fabrique_par", codes[0])
        for f in a["fichiers"]:
            g = noeud(f"glb_{f.replace('/', '_').replace('.', '_')}", f, codes[0], chemin=f"public/modeles/{f}")
            lien(i, g, "charge", codes[0])
            if a["blender"]:
                b = noeud(f"blender_{a['blender'].replace('/', '_')}", a["blender"], codes[0])
                lien(g, b, "fabrique_par", codes[0])
        for ile, n in a["ou"].items():
            if n > 0:
                z = noeud(f"asset_ile_{ile}", f"Île : {iles[ile]}" if ile not in ("mer", "ciel", "terres") else iles[ile])
                lien(i, z, "place_sur", codes[0], nombre=n)
    # mémoire graphique : la règle, l'échelle, puis le niveau et le prochain pas de chaque asset
    regle = noeud("graphisme_regle", f"RÈGLE GRAPHIQUE : {inv['regle']}", NIVEAUX)
    lien(carte, regle, "suit", NIVEAUX)
    for k, texte in inv["echelle"].items():
        lien(regle, noeud(f"graphisme_niveau_{k}", f"Niveau graphique {k} sur 5 : {texte}", NIVEAUX), "definit", NIVEAUX)
    if inv["paysage"]:
        paysage = noeud("asset_famille_paysage", "Assets : Paysage")
        lien(carte, paysage, "contient")
        for z in inv["paysage"]:
            i = noeud(f"asset_{z['id']}", z["nom"], z["code"])
            lien(paysage, i, "contient", z["code"])
            lien(fichiers[z["code"]], i, "place_ou_dessine", z["code"])
    pas = {}
    for a in inv["assets"] + inv["paysage"]:
        i = f"asset_{a['id']}"
        noeuds[i].update(niveau=a["niveau"], preuves=a["preuves"], valide=a.get("valide"))
        lien(i, f"graphisme_niveau_{a['niveau']}", "a_pour_niveau", NIVEAUX)
        p = pas.setdefault(a["prochain"], f"graphisme_pas_{a['id']}")  # un même pas sert à plusieurs assets
        lien(i, noeud(p, f"Prochain pas graphique, {a['nom']} (niveau {a['niveau']} sur 5) : {a['prochain']}", NIVEAUX),
             "prochain_pas", NIVEAUX)
    hors = noeud("asset_hors_carte", "Modèles du catalogue absents de la carte")
    lien(carte, hors, "exclut")
    for f in inv["fichesHorsCarte"]:
        i = noeud(f"asset_hors_{f['id']}", f"{f['nom']} ({f['id']}, pas dans la carte)", f["source"], nombre=0)
        lien(hors, i, "contient", f["source"])
        lien(fichiers[f["source"]], i, "definit", f["source"])
    return list(noeuds.values()), liens


GROUPES = {"sousbois": "Sous-bois des sapins", "fleur": "Fleurs des prés", "navire": "Navires médiévaux", "pont": "Ponts de pierre", "espece": "Rochers et rochers moussus"}


def schema(inv, noms_iles):
    """docs/carte-assets.html : une ligne par famille, une colonne par niveau ; les assets au même pas partagent une carte."""
    groupes = {}
    for a in inv["assets"] + inv["paysage"]:
        groupes.setdefault((a.get("famille", "paysage"), a["niveau"], a["prochain"]), []).append(a)
    cartes = []
    for (famille, n, prochain), m in groupes.items():
        ou, un = {}, m[0]
        for a in m:
            for i, k in a.get("ou", {}).items():
                ou[i] = ou.get(i, 0) + k
        lieux = [f"{noms_iles[i][0].upper()}{noms_iles[i][1:]} : {k:,}".replace(",", " ") for i, k in sorted(ou.items(), key=lambda x: -x[1]) if k > 0]
        lieux = lieux[:4] + ([f"et {len(lieux) - 4} autres lieux"] if len(lieux) > 4 else [])
        prefixe = un["id"].split("-")[0]
        cartes.append({
            "famille": famille, "niveau": n, "prochain": prochain, "membres": [a["nom"] for a in m],
            "titre": GROUPES[prefixe] if len(m) > 1 and prefixe in GROUPES else ", ".join(a["nom"] if k == 0 else a["nom"][0].lower() + a["nom"][1:] for k, a in enumerate(m)),
            "nombre": sum(a.get("nb") or 0 for a in m) or None, "preuves": un["preuves"], "valide": un.get("valide"),
            "code": list(dict.fromkeys(f"src/{c}" for a in m for c in a["code"])) if "code" in un and isinstance(un["code"], list) else [un["code"]],
            "fichiers": list(dict.fromkeys(f for a in m for f in a.get("fichiers", []))),
            "blender": list(dict.fromkeys(a["blender"] for a in m if a.get("blender"))),
            "lieux": lieux or [un.get("note") or "partout dans la carte"], "depart": un["id"] == "chenes"})
    donnees = {"echelle": inv["echelle"], "familles": [*FAMILLES.items(), ("paysage", "Paysage")], "groupes": cartes,
               "hors": sorted(f["nom"] for f in inv["fichesHorsCarte"]), "date": datetime.date.today().strftime("%d/%m/%Y")}
    modele = Path("scripts/monde/schema.html").read_text()
    Path("docs/carte-assets.html").write_text(modele.replace("/*DONNEES*/", json.dumps(donnees, ensure_ascii=False).replace("</", "<\\/")))


def nommer(G, groupes):
    """Nom d'un groupe : son nœud le plus relié, jamais deux fois le même (les anciens noms citaient des modèles retirés)."""
    noms, pris = {}, set()
    for c, membres in groupes.items():
        for n in sorted(membres, key=lambda n: (-G.degree(n), n)):
            nom = G.nodes[n].get("label") or n
            if nom not in pris:
                break
        else:
            nom = f"{nom} ({c})"
        pris.add(nom)
        noms[c] = nom
    return noms


def main():
    os.chdir(RACINE)
    inv = inventaire()
    suivis = evaluer(inv)  # avant toute écriture
    r = subprocess.run([PYTHON, "-m", "graphify", "update", "src", "--force"], capture_output=True, text=True)
    if r.returncode:
        sys.exit(r.stdout[-1500:] + r.stderr[-1500:])
    brut = json.loads(Path("src/graphify-out/graph.json").read_text())
    noeuds = [n for n in brut["nodes"] if n.get("_origin") != "assets"]
    connus = {n["id"] for n in noeuds}
    aretes = [e for e in brut["links"] if e["source"] in connus and e["target"] in connus]
    fichiers = {n["source_file"]: n["id"] for n in noeuds
                if n.get("source_location") == "L1" and n["label"].split("/")[-1] == os.path.basename(n["source_file"])}
    absents = sorted({n["source_file"] for n in noeuds if n.get("source_file") and not os.path.exists(n["source_file"])})
    if absents:
        sys.exit(f"le graphe cite des fichiers disparus : {absents[:5]}")
    nn, ll = couche(inv, fichiers)
    G = build_from_json({"nodes": noeuds + nn, "edges": aretes + ll, "hyperedges": brut.get("hyperedges", [])}, root=RACINE)
    perdus = [n["label"] for n in nn if n["id"] not in G]
    if perdus:
        sys.exit(f"assets perdus par le graphe (noms en double ?) : {perdus}")
    groupes = cluster(G)
    noms = nommer(G, groupes)
    commit = brut.get("built_at_commit")
    rapport = generate(G, groupes, score_all(G, groupes), noms, god_nodes(G), surprising_connections(G, groupes),
                       detect(Path("src")), {"input": 0, "output": 0}, "src",
                       suggested_questions=suggest_questions(G, groupes, noms), built_at_commit=commit)
    echelle = " ; ".join(f"{k} = {v}" for k, v in inv["echelle"].items())
    memoire = ["## Mémoire graphique : à lire avant tout travail visible", "", f"**{inv['regle']}**", "",
               f"Échelle : {echelle}. Du plus bas au plus haut :", "", "| Niveau | Asset | Prochain pas |", "| --- | --- | --- |"]
    lignes = {}
    for a in sorted(suivis, key=lambda a: a["niveau"]):
        lignes.setdefault((a["niveau"], a["prochain"]), []).append(a["nom"])
    memoire += [f"| {n} | {', '.join(noms_)} | {p} |" for (n, p), noms_ in lignes.items()]
    rapport = rapport.replace("- Run `graphify update .` after code changes (no API cost).",
                              "- Après un changement : `python3 scripts/monde/graphe.py` (sans coût).")
    rapport = rapport.replace("## Corpus Check", "\n".join(memoire) + "\n\n## Corpus Check", 1)
    table = ["", "## Assets en place dans la carte", "",
             "Relevé par `python3 scripts/monde/graphe.py` dans les données du jeu.", "",
             "| Famille | Asset | Nombre | Où | Fichiers |", "| --- | --- | --- | --- | --- |"]
    noms_iles = {"mer": "mer et fleuve", "ciel": "ciel", "terres": "terres ajoutées", **{i["id"]: i["nom"] for i in inv["iles"]}}
    for a in sorted(inv["assets"], key=lambda a: (list(FAMILLES).index(a["famille"]), -(a["nb"] or 0))):
        ou = sorted(((n, i) for i, n in a["ou"].items() if n > 0), reverse=True)
        lieux = ", ".join(noms_iles[i] for _, i in ou[:2]) + (f" et {len(ou) - 2} autre{'s' * (len(ou) > 3)}" if len(ou) > 2 else "")
        table.append(f"| {FAMILLES[a['famille']]} | {a['nom']} | {nombre(a)} | {lieux} | {', '.join(a['fichiers']) or next((c for c in a['code'] if c.startswith('models/')), a['code'][0])} |")
    schema(inv, noms_iles)
    if inv["posesSansModele"]:
        table.append(f"\nPoses dont le modèle n'existe plus : {inv['posesSansModele']}")
    table.append(f"\nFichiers 3D hors de la carte : {', '.join(inv['glbHorsCarte']) or 'aucun'}.")
    for d in (Path("src/graphify-out"), SORTIE):
        if not to_json(G, groupes, str(d / "graph.json"), force=True, built_at_commit=commit, community_labels=noms):
            sys.exit(f"{d}/graph.json non écrit")
        (d / "GRAPH_REPORT.md").write_text(rapport.rstrip() + "\n" + "\n".join(table) + "\n")
        (d / ".graphify_labels.json").write_text(json.dumps({str(k): v for k, v in noms.items()}, ensure_ascii=False))
    # vues : l'ensemble par groupes, puis les assets seuls (sans les fichiers de code)
    export = subprocess.Popen([PYTHON, "-m", "graphify", "export", "html"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    H = G.subgraph([n["id"] for n in nn if n["id"] in G]).copy()
    vues = cluster(H)
    to_html(H, vues, str(SORTIE / "assets.html"), community_labels=nommer(H, vues))
    if export.wait():
        sys.exit("graphify-out/graph.html non écrit")
    print(f"{G.number_of_nodes()} nœuds, {G.number_of_edges()} liens, {len(groupes)} groupes ; "
          f"{len(inv['assets'])} assets en place, {len(nn)} nœuds et {len(ll)} liens d'assets")
    print("niveaux graphiques : " + ", ".join(f"{sum(a['niveau'] == k for a in suivis)} au niveau {k}" for k in range(1, 6)))


main()
