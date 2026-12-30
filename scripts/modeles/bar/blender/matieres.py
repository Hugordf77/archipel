"""Matières des objets du bar, toutes procédurales (nœuds : scripts/modeles/bouclier/blender/noeuds.py) ; aucune photo.
Le bois est un volume : les cernes sont ceux d'un tronc que la pièce découpe, d'où les flammes à plat, les lignes sur chant et les
ronds aux bouts. L'usure suit la forme : les arêtes frottées s'éclaircissent, la crasse reste dans les creux et les assemblages."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../bouclier/blender"))
from noeuds import V, Atelier, hypot, lineaire  # noqa: E402

TEINTES = {  # clair, moyen, brun, sombre, bois frais des arêtes
    "chene": ("a98660", "7c5738", "4d3221", "23160e", "b98f66"),
    "noyer": ("6f4c33", "4a2f1f", "2e1c12", "150c07", "8a6244"),
    "buis": ("d2b07a", "b98f58", "8f683c", "5a3d22", "dcbf8e"),
    "vieux": ("a08e76", "75614a", "4a3b2c", "1f1811", "b79c78"),  # chêne resté dehors : gris, fendu
    "ebene": ("3a2a22", "281b15", "17100c", "0a0706", "4c382d"),
}


def vecteur(A, nom):
    n, s = A.noeud("ShaderNodeAttribute"), A.noeud("ShaderNodeSeparateXYZ")
    n.attribute_name = nom
    A.t.links.new(n.outputs["Vector"], s.inputs[0])
    return [V(A.t, o) for o in s.outputs]


def occlusion(A, distance, dedans=False, ech=8):
    n = A.noeud("ShaderNodeAmbientOcclusion")
    n.samples, n.inside = ech, dedans
    n.inputs["Distance"].default_value = distance
    return V(A.t, n.outputs["AO"])


JEU = [False]  # cuisson pour le jeu : creux plus sombres et plus larges, une image de 2 048 points les adoucit


def bois(nom="chene", cerne=0.0024, usure=1.0, vernis=0.5, coeur=0.05, relief=1.0, fin=1.0, fentes=1.0, grave=1.0):
    """cerne : largeur d'une année (m) ; coeur : distance moyenne du cœur de l'arbre ; vernis : 0 mat, 1 ciré brillant ;
    fin : échelle des creux et des arêtes (petits objets : 0,3) ; grave : profondeur du fil creusé (bois brossé)"""
    CLAIR, MOYEN, BRUN, SOMBRE, FRAIS = TEINTES[nom]
    A = Atelier("bois_" + nom + ("" if fin == 1 else "_fin"))
    x0, y0, z = vecteur(A, "local")
    X, Y, Z = A.position()
    i = A.attribut("piece")
    h = [A.hasard(i * 7.13 + 1.7 + 3.1 * k) for k in range(8)]
    s = i * 3.7 + 11.0
    x = x0 + z * (h[0] - 0.5) * 0.07
    y = y0 + z * (h[5] - 0.5) * 0.05
    # --- cernes : distance au cœur du tronc ---
    onde = A.bruit(x * 9.0 + s, y * 9.0, z * 2.6 + s, 3.0) - 0.5
    fil = A.bruit(x * 45.0 + s, y * 45.0, z * 7.0, 2.0) - 0.5
    r = hypot(x - (h[1] - 0.5) * coeur * 1.6 + onde * 0.020, y - coeur * (0.4 + h[2]) + onde * 0.018 + z * (h[3] - 0.3) * 0.07) + fil * 0.0016
    faisceau = A.bruit(x * 330.0 + s, y * 330.0, z * 6.0, 3.0, 0.6)
    brin = A.bruit(x * 720.0 + s, y * 720.0, z * 11.0 + s, 2.0, 0.6)
    fibre = A.bruit(x * 1500.0, y * 1500.0, z * 22.0 + s, 3.0, 0.6)
    r = r + (faisceau - 0.5) * 0.0011 + (brin - 0.5) * 0.0008
    annees = r / cerne + (A.bruit(r * 60.0, s, 0.0, 1.0) - 0.5) * 2.6
    a = annees.fract()
    annee = A.hasard(annees.plancher() + s * 13.0)
    ete = a.pas(0.22, 0.80) * a.pas(1.0, 0.84) * (0.55 + annee * 0.45)
    printemps = (a.pas(0.48, 0.12) + a.pas(0.92, 1.0)).borne()
    poreux = 1.0 if nom in ("chene", "noyer", "vieux") else 0.15
    pore = A.cellules(x * 1500.0 + fil * 2.0, y * 1500.0, z * 105.0 + s).pas(0.44, 0.20) * (0.12 + printemps * 0.95) * poreux
    maille = A.cellules(x * 210.0 + s, y * 210.0, z * 46.0).pas(0.26, 0.10) * A.bruit(x * 30.0, s, z * 12.0).pas(0.52, 0.66)
    # --- gravure : le bois tendre est creusé entre les cernes, à bord franc d'un côté ; rainures longues dans le fil ---
    force = A.bruit(x * 14.0 + s, y * 14.0, z * 5.0 + s, 3.0).pas(0.34, 0.58) * 0.65 + 0.35
    veine = a.pas(0.60, 0.28) * a.pas(0.0, 0.07) * force * min(1.0, grave)
    rain = A.bruit(x * 210.0 + s, y * 210.0, z * 5.5 + s, 2.0, 0.5).pas(*((0.53, 0.60) if JEU[0] else (0.56, 0.66))) * A.bruit(x * 34.0, y * 34.0 + s, z * 8.0, 2.0).pas(0.42, 0.56) * min(1.0, grave)
    travers = 1.0 - A.attribut("bout").pas(0.30, 0.62)  # en bout, pas de rainures : les cernes seuls, à peine creusés
    rain = rain * travers
    veine = veine * (travers * 0.7 + 0.3)
    # --- vie du meuble ---
    nappe = A.bruit(X * 7.0 + s, Y * 7.0, Z * 5.0 + s, 4.0, 0.6)
    tache = A.bruit(X * 26.0 + s, Y * 26.0, Z * 20.0, 4.0, 0.65)
    grain = A.bruit(X * 420.0, Y * 420.0, Z * 420.0, 3.0, 0.6)
    trait = (A.bruit(x * 30.0 + s * 2.0 + fil * 0.5, y * 30.0, z * 1.4 + s, 1.0) - 0.5).abs()
    fente = trait.pas(0.0080, 0.0012) * A.bruit(x * 11.0 + s, y * 11.0, z * 5.0 + s, 2.0).pas(0.60, 0.68) * fentes
    # rayures : traits fins en tous sens, par endroits
    raye = 0.0
    for k, (p, q) in enumerate(((0.8, 0.6), (-0.5, 0.86), (0.97, -0.2))):
        u, v = X * p + Y * q, Y * p - X * q
        raye = (A.bruit(u * 9.0 + k * 7.0, v * 520.0, Z * 60.0, 1.0) - 0.5).abs().pas(0.016, 0.002) * A.bruit(u * 13.0, v * 24.0 + k * 5.0, 3.0, 2.0).pas(0.56, 0.64) + raye
    raye = raye.borne() * usure
    creux = (1.0 - occlusion(A, 0.022 * fin)).pas(0.18, 0.72)
    arete = (1.0 - occlusion(A, 0.0042 * fin, True)).pas(0.40, 0.78)
    frotte = (arete * (tache + 0.30).pas(0.42, 0.80) * usure).borne()
    # --- couleur ---
    ton = (ete * 0.42 + (annee - 0.5) * 0.16 + (faisceau - 0.5) * 0.60 + (brin - 0.5) * 0.50 + (fibre - 0.5) * 0.55 + (nappe - 0.5) * 0.70 + (h[4] - 0.5) * 0.34 + 0.34).borne()
    c = A.melange(CLAIR, MOYEN, ton.pas(0.02, 0.45))
    c = A.melange(c, BRUN, ton.pas(0.36, 0.95) * 0.90)
    c = A.melange(c, FRAIS, maille * 0.30)
    c = A.melange(c, SOMBRE, pore * 0.55)
    c = A.melange(c, FRAIS, frotte * 0.62)
    c = A.melange(c, FRAIS, raye * 0.32)
    c = A.melange(c, SOMBRE, (creux * (0.45 + tache * 0.7)).borne() * 0.80 * min(1.0, 0.4 + usure))
    c = A.melange(c, SOMBRE, (tache.pas(0.60, 0.72) * nappe.pas(0.45, 0.60) * 0.34 * usure).borne())
    c = A.melange(c, SOMBRE, veine * (0.86 if JEU[0] else 0.62))  # ombre et crasse au fond des traits
    c = A.melange(c, "1a0f08" if JEU[0] else SOMBRE, rain * (0.88 if JEU[0] else 0.80))
    c = A.melange(c, FRAIS, (1.0 - veine) * ete * frotte * 0.30)
    c = A.melange(c, "0d0805", fente * 0.92)
    # --- brillance : cire polie par les mains, mate dans les creux ---
    base = 0.66 - 0.30 * vernis
    rugosite = (base - ete * 0.08 + pore * 0.20 + veine * 0.16 + rain * 0.18 + creux * 0.26 + (tache - 0.5) * 0.22 + raye * 0.20 + fente * 0.25 - frotte * 0.06 + (fibre - 0.5) * 0.10).max(0.20).min(0.95)
    ondule = A.bruit(x * 24.0 + s, y * 24.0, z * 9.0, 1.0) - 0.5
    haut = (ete * 0.00010 + fibre * 0.00012 + brin * 0.00016 + faisceau * 0.00022 + ondule * 0.0011 - pore * 0.00022 - fente * 0.0016 - raye * 0.00016 + (tache - 0.5) * frotte * 0.0007 - (veine * 0.0013 + rain * 0.0012) * grave) * relief
    return A.finir(c, rugosite, 0.0, haut)


def fer(nom="fer_forge", rouille=0.35):
    """Fer battu, noirci à la cire ; la rouille tient dans les creux."""
    A = Atelier(nom)
    X, Y, Z = A.position()
    onde = A.bruit(X * 35.0, Y * 35.0, Z * 35.0, 2.0)
    martel = A.cellules(X * 95.0 + onde, Y * 95.0, Z * 95.0 + onde, 0.35)
    grain = A.bruit(X * 900.0, Y * 900.0, Z * 900.0, 4.0, 0.65)
    tache = A.bruit(X * 40.0, Y * 40.0, Z * 40.0, 5.0, 0.65)
    arete = (1.0 - occlusion(A, 0.0035, True)).pas(0.40, 0.8)
    creux = (1.0 - occlusion(A, 0.012)).pas(0.25, 0.8)
    roux = ((tache.pas(0.50, 0.66) * 0.7 + creux * 0.6) * rouille).borne()
    c = A.melange("4a4b50", "26262a", martel.pas(0.15, 0.7) * 0.7 + tache * 0.25)
    c = A.melange(c, "8d9096", arete * 0.55)
    c = A.melange(c, "5b2b14", roux * 0.85)
    return A.finir(c, (0.48 + (grain - 0.5) * 0.22 + roux * 0.42 + tache * 0.10 - arete * 0.14).max(0.26).min(0.95), 1.0 - roux * 0.9,
                   (0.0 - martel * 0.00045) + grain * 0.00008 + roux * grain * 0.0003)


def cheville_bois():
    """Bout de cheville : bois debout, plus sombre que la planche."""
    return bois("chene", cerne=0.0012, usure=0.3, vernis=0.35, fentes=0.0, relief=0.5, fin=0.6, grave=0.0)


def metal(nom, clair, sombre, rugosite=0.25, poli=0.5):
    """Laiton, acier : métal manipulé, terni dans les creux."""
    A = Atelier(nom)
    X, Y, Z = A.position()
    tache = A.bruit(X * 160.0, Y * 160.0, Z * 160.0, 4.0, 0.6)
    raye = (A.bruit(X * 900.0, Y * 900.0, Z * 120.0, 2.0) - 0.5)
    creux = (1.0 - occlusion(A, 0.0012)).pas(0.15, 0.7)
    c = A.melange(clair, sombre, (tache.pas(0.35, 0.75) * (1.0 - poli) + creux * 0.8).borne())
    return A.finir(c, (rugosite + raye * 0.25 + creux * 0.3 + (tache - 0.5) * 0.25).max(0.12).min(0.9), 1.0, raye * 0.00002)


def plume(couleur="8e2418", bord="d9cdb8"):
    """Ailette de plume : barbes serrées en biais, bord clair, un peu mâchée."""
    A = Atelier("plume_" + couleur)
    x, y, z = vecteur(A, "local")
    r = hypot(x, y)
    t = z + r * 0.9
    barbe = A.bruit(t * 2600.0, r * 90.0, 1.0, 2.0, 0.6)
    large = A.bruit(t * 420.0, r * 30.0, 4.0, 3.0, 0.6)
    c = A.melange(couleur, "3a0d09", ((barbe - 0.5) * 1.4 + (large - 0.5) * 1.6 + 0.25).borne())
    c = A.melange(c, bord, (r + (large - 0.5) * 0.004).pas(0.0135, 0.0150) * 0.85)
    c = A.melange(c, bord, r.pas(0.0032, 0.0022) * 0.7)
    return A.finir(c, 0.82 + (barbe - 0.5) * 0.2, 0.0, barbe * 0.00025 + large * 0.0002)


def sisal(R):
    """Cible en fibres de sisal vues par le bout : secteurs noirs et crème, doubles et triples rouges et verts, usés par les pointes.
    Repère de la pièce : disque dans XZ, face vers −Y."""
    A = Atelier("sisal")
    x, y, z = vecteur(A, "local")
    r = hypot(x, z)
    ondul = (A.bruit(x * 90.0, 2.0, z * 90.0, 3.0) - 0.5) * 0.0012
    a = x.atan2(z) / 6.2831853 + 1.0 + 0.025 + ondul * 0.4  # part de tour, 20 en haut
    pair = ((a * 20.0).plancher() * 0.5).fract().pas(0.2, 0.3)  # 0 : noir et rouge (20), 1 : crème et vert
    grain = A.bruit(x * 1500.0, 1.0, z * 1500.0, 3.0, 0.65)
    fibre = A.cellules(x * 1250.0, 3.0, z * 1250.0).pas(0.55, 0.12)
    nappe = A.bruit(x * 24.0, 5.0, z * 24.0, 4.0, 0.6)
    botte = A.bruit(x * 190.0, 7.0, z * 190.0, 3.0, 0.6)
    q = r + ondul * 0.5
    anneau = lambda a0, a1: q.pas(a0 - 0.0002, a0 + 0.0002) * q.pas(a1 + 0.0002, a1 - 0.0002)
    couleurs = (anneau(0.162, 0.170) + anneau(0.099, 0.107)).borne()
    simple = A.melange("1b1917", "cdb98c", pair)
    marque = A.melange("8c1f17", "1f5a33", pair)
    c = A.melange(simple, marque, couleurs)
    c = A.melange(c, "1b1917", q.pas(0.1702, 0.1706))
    c = A.melange(c, "1f5a33", q.pas(0.0163, 0.0159))
    c = A.melange(c, "8c1f17", q.pas(0.0067, 0.0063))
    # usure : trous serrés autour du triple 20, du centre et du triple 19
    trous = 0.0
    for px, pz, large, dose in ((0.0, 0.103, 0.030, 1.0), (0.0, 0.0, 0.028, 0.8), (-0.032, -0.098, 0.028, 0.6), (0.0, 0.0, 0.17, 0.25)):
        zone = hypot(x - px, z - pz).pas(large, large * 0.2) * dose
        trous = (zone + trous)
    semis = A.cellules(x * 260.0, 9.0, z * 260.0)
    trou = semis.pas(0.17, 0.09) * A.bruit(x * 70.0, 3.0, z * 70.0, 1.0).pas(0.62 , 0.52) * trous.borne()
    c = A.eclat(c, 0.74 + fibre * 0.26 + (grain - 0.5) * 0.55 + (botte - 0.5) * 0.55 + (nappe - 0.5) * 0.35)
    c = A.melange(c, "9a8460", (trous.borne() * botte.pas(0.45, 0.7) * 0.30).borne())
    c = A.melange(c, "0c0a08", trou * 0.85)
    return A.finir(c, 0.93 + (grain - 0.5) * 0.1, 0.0, fibre * 0.00025 + botte * 0.0005 + grain * 0.0002 - trou * 0.0016)


def email(nom, couleur, rugosite=0.5):
    """Tôle peinte : numéros et ceinture de la cible, écaillés aux arêtes."""
    A = Atelier(nom)
    X, Y, Z = A.position()
    grain = A.bruit(X * 300.0, Y * 300.0, Z * 300.0, 4.0, 0.6)
    use = (1.0 - occlusion(A, 0.0012, True)).pas(0.45, 0.8) * grain.pas(0.40, 0.55)
    c = A.eclat(A.melange(couleur, "55504a", use * 0.7), 0.86 + grain * 0.28)
    return A.finir(c, rugosite + (grain - 0.5) * 0.2, use * 0.6, grain * 0.00006)


def verre():
    A = Atelier("verre")
    X, Y, Z = A.position()
    g, s, b = A.noeud("ShaderNodeBsdfGlass"), A.noeud("ShaderNodeOutputMaterial"), A.noeud("ShaderNodeBump")
    trace = A.bruit(X * 60.0, Y * 60.0, Z * 25.0, 3.0, 0.6)
    g.inputs["IOR"].default_value = 1.5
    g.inputs["Color"].default_value = (0.985, 0.995, 0.99, 1)
    A.relie(trace.pas(0.66, 0.80) * 0.018, g.inputs["Roughness"])
    b.inputs["Distance"].default_value = 1.0
    A.relie(A.bruit(X * 38.0, Y * 38.0, Z * 22.0, 1.0) * 0.00010, b.inputs["Height"])
    A.t.links.new(b.outputs[0], g.inputs["Normal"])
    A.t.links.new(g.outputs[0], s.inputs["Surface"])
    return A.m


def biere(teinte=(0.97, 0.60, 0.06), densite=30.0):
    """Ale ambrée : liquide clair, l'épaisseur donne la couleur."""
    A = Atelier("biere")
    g, s, v = A.noeud("ShaderNodeBsdfGlass"), A.noeud("ShaderNodeOutputMaterial"), A.noeud("ShaderNodeVolumeAbsorption")
    g.inputs["IOR"].default_value, g.inputs["Roughness"].default_value = 1.34, 0.0
    v.inputs["Color"].default_value, v.inputs["Density"].default_value = (*teinte, 1), densite
    A.t.links.new(g.outputs[0], s.inputs["Surface"])
    A.t.links.new(v.outputs[0], s.inputs["Volume"])
    return A.m


def mousse():
    """Mousse serrée : bulles de deux tailles, crème, la lumière entre dedans."""
    A = Atelier("mousse")
    X, Y, Z = A.position()
    o = A.bruit(X * 130.0, Y * 130.0, Z * 130.0, 2.0) * 0.6
    grosses = A.cellules(X * 430.0 + o, Y * 430.0, Z * 430.0 + o, 0.12).pas(0.62, 0.05) * A.bruit(X * 95.0, Y * 95.0, Z * 95.0, 2.0).pas(0.50, 0.62)
    fines = A.cellules(X * 1150.0 + o, Y * 1150.0, Z * 1150.0, 0.1).pas(0.60, 0.10)
    vague = A.bruit(X * 60.0, Y * 60.0, Z * 60.0, 3.0)
    trou = grosses.pas(0.80, 0.97)
    c = A.melange("fbf3df", "efdcb4", (vague.pas(0.4, 0.75) * 0.6 + trou * 0.7).borne())
    m = A.finir(c, 0.55 + fines * 0.2, 0.0, grosses * 0.0007 + fines * 0.00022 + vague * 0.0012 - trou * 0.0009)
    p = A.t.nodes["surface"]
    p.inputs["Subsurface Weight"].default_value = 0.7
    p.inputs["Subsurface Radius"].default_value = (1.0, 0.75, 0.45)
    p.inputs["Subsurface Scale"].default_value = 0.004
    return m


def eau():
    """Buée : gouttes sur le verre froid."""
    A = Atelier("eau")
    g, s = A.noeud("ShaderNodeBsdfGlass"), A.noeud("ShaderNodeOutputMaterial")
    g.inputs["IOR"].default_value = 1.33
    A.t.links.new(g.outputs[0], s.inputs["Surface"])
    return A.m


def interieur(nom, relief=1.0):
    """Matière d'intérieur du catalogue (scripts/matieres/interieur.py), en images qui se répètent ; UV : mètres / tuile."""
    A = Atelier("interieur_" + nom)
    base = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../../public/textures/matieres/interieur")
    p, s = A.noeud("ShaderNodeBsdfPrincipled"), A.noeud("ShaderNodeOutputMaterial")
    import bpy

    def image(quoi, couleur):
        n = A.noeud("ShaderNodeTexImage")
        n.image = bpy.data.images.load(os.path.abspath(f"{base}/{nom}-{quoi}.jpg"), check_existing=True)
        n.image.colorspace_settings.name = "sRGB" if couleur else "Non-Color"
        return n.outputs[0]

    A.t.links.new(image("couleur", True), p.inputs["Base Color"])
    x = A.noeud("ShaderNodeSeparateColor")
    A.t.links.new(image("masques", False), x.inputs[0])
    A.t.links.new(x.outputs[1], p.inputs["Roughness"])
    nm = A.noeud("ShaderNodeNormalMap")
    nm.inputs["Strength"].default_value = relief
    A.t.links.new(image("relief", False), nm.inputs["Color"])
    A.t.links.new(nm.outputs[0], p.inputs["Normal"])
    A.t.links.new(p.outputs[0], s.inputs["Surface"])
    return A.m


def lueur(couleur, force):
    A = Atelier("lueur")
    e, s = A.noeud("ShaderNodeEmission"), A.noeud("ShaderNodeOutputMaterial")
    e.inputs["Color"].default_value, e.inputs["Strength"].default_value = (*lineaire(couleur), 1), force
    A.t.links.new(e.outputs[0], s.inputs["Surface"])
    return A.m
