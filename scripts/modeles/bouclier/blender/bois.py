"""Chêne ancien, matière entièrement procédurale (21/12/2026, demande : « travaille la matière du bois dans Blender pour
avoir un hyper réalisme »). Aucune image : tout vient de la position dans la planche, comme dans une vraie bille.

  - chaque planche est sciée dans un tronc : son cœur est derrière elle, un peu de travers ; les cernes sont les couches de
    ce tronc coupées par la planche, d'où les flammes au milieu et les lignes droites sur les bords ;
  - un cerne : bois de printemps clair et poreux, puis bois d'été sombre et dur, arrêt net ; chaque année a sa largeur ;
  - un nœud écarte les cernes autour de lui ; son cœur est sombre et fendu ;
  - fibres, pores allongés (seulement au printemps), mailles claires ;
  - le temps : patine, crasse aux joints et contre le fer, fentes dans le fil, taches bleu-noir et rouille autour des clous
    (le tanin du chêne réagit au fer), coups d'épée au bois plus clair ;
  - relief : le printemps, tendre, s'est creusé ; l'été dépasse.

Repère : planche dans le plan XZ, fil selon Z, face vers −Y, en mètres. Attributs du maillage lus : « planche » (numéro),
« centre » (x du milieu de la planche), « travers » (1 : pièce dont le fil suit X, la poignée).
"""
import math

from noeuds import Atelier, hypot

CERNE = 0.0026  # largeur moyenne d'une année
CLAIR, MIEL, BRUN, SOMBRE = "b4835c", "8b5a3b", "5d3826", "2e1b12"


def chene(largeur, rayon, clous=(), coups=(), noeuds=(), anneau=0.095):
    """largeur : d'une planche ; rayon : du disque de bois ; clous : [(x, z)] ; coups : [(x, z, angle, longueur, largeur)] ;
    noeuds : [(x, z, taille)] ; anneau : rayon de la plaque de fer du centre."""
    A = Atelier("chene_ancien")
    X, Y, Z = A.position()
    i, centre, travers = A.attribut("planche"), A.attribut("centre"), A.attribut("travers")
    h = [A.hasard(i * 7.13 + 1.7 + 3.1 * k) for k in range(8)]
    # repère du fil : x en travers, z le long (échangés pour la poignée), un léger biais propre à chaque planche
    x = (X - centre) * (1.0 - travers) + Z * travers
    z = Z * (1.0 - travers) + X * travers
    x = x + z * (h[0] - 0.5) * 0.09
    s = i * 3.7 + 11.0  # décalage des bruits : aucune planche ne ressemble à une autre

    # --- cernes ---
    onde = A.bruit(x * 9.0 + s, Y * 9.0, z * 2.6 + s, 3.0) - 0.5
    fil = A.bruit(x * 45.0 + s, Y * 45.0, z * 7.0, 2.0) - 0.5
    cx = (h[1] - 0.5) * 0.07
    cy = 0.03 + h[2] * 0.09
    r = hypot(x - cx + onde * 0.02, Y - cy + z * (0.035 + 0.06 * h[3]) + onde * 0.020) + fil * 0.0016
    # --- grain fin ---
    fibre = A.bruit(x * 1500.0, Y * 1500.0, z * 22.0 + s, 3.0, 0.6)
    faisceau = A.bruit(x * 330.0 + s, Y * 330.0, z * 6.0, 3.0, 0.6)
    brin = A.bruit(x * 720.0 + s, Y * 720.0, z * 11.0 + s, 2.0, 0.6)
    r = r + (faisceau - 0.5) * 0.0013 + (brin - 0.5) * 0.0011  # le bord d'un cerne s'effiloche dans le fil
    coeur = 0.0
    fente_noeud = 0.0
    for nx, nz, t in noeuds:
        dx, dz = X - nx, (Z - nz) * 0.62
        d = hypot(dx, dz) + (A.bruit(X * 120.0, 3.0, Z * 120.0, 2.0) - 0.5) * t * 0.35
        r = r + (-(d * d) / (t * t * 5.5)).exp() * t * 1.7  # les cernes contournent le nœud et se referment autour
        coeur = d.pas(t * 1.05, t * 0.7) + coeur
        fente_noeud = (dx * 0.8 + dz * 0.6 + (A.bruit(X * 260.0, 1.0, Z * 260.0) - 0.5) * 0.004).abs().pas(0.0007, 0.0) * d.pas(t * 0.8, t * 0.45) + fente_noeud
    annees = r / CERNE + (A.bruit(r * 60.0, s, 0.0, 1.0) - 0.5) * 2.6  # bonnes et mauvaises années
    a = annees.fract()
    annee = A.hasard(annees.plancher() + s * 13.0)
    ete = a.pas(0.22, 0.80) * a.pas(1.0, 0.84) * (0.55 + annee * 0.45)
    printemps = a.pas(0.48, 0.12) + a.pas(0.92, 1.0)

    pore = A.cellules(x * 1500.0 + fil * 2.0, Y * 1500.0, z * 105.0 + s).pas(0.44, 0.20) * (0.12 + printemps.borne() * 0.95)
    maille = A.cellules(x * 210.0 + s, Y * 210.0, z * 46.0).pas(0.26, 0.10) * A.bruit(x * 30.0, s, z * 12.0).pas(0.52, 0.66)

    # --- âge ---
    nappe = A.bruit(X * 7.0 + s, 2.0, Z * 4.0 + s, 4.0, 0.6)
    tache = A.bruit(X * 26.0, 5.0 + s, Z * 15.0, 4.0, 0.65)
    # fentes de séchage : dans le fil, longues, par endroits seulement
    trait = (A.bruit(x * 24.0 + s * 2.0 + fil * 0.5, 9.0, z * 1.1 + s, 1.0) - 0.5).abs()
    fente = trait.pas(0.0085, 0.0015) * A.bruit(x * 10.0 + s, 7.0, z * 5.0 + s, 2.0).pas(0.54, 0.62)
    gerce = (A.bruit(x * 120.0 + s, 4.0, z * 5.0 + s, 1.0) - 0.5).abs().pas(0.02, 0.004) * A.bruit(x * 16.0, 6.0 + s, z * 9.0, 2.0).pas(0.52, 0.64)
    # joints entre planches, cercle du bord, plaque du centre : la crasse s'y tient
    rr = hypot(X, Z)
    joint = (largeur * 0.5 - (X - centre).abs()) * (1.0 - travers) + travers
    sali = joint.pas(0.0105, 0.0) * (0.35 + tache) + rr.pas(rayon - 0.050, rayon - 0.012) * (0.25 + tache * 0.9) + (rr - anneau).abs().pas(0.030, 0.0) * (0.2 + tache)
    noir = 0.0
    rouille = 0.0
    for px, pz in clous:
        d = hypot(X - px, Z - pz) + (tache - 0.5) * 0.014
        noir = d.pas(0.024, 0.009) + noir
        # la pluie a tiré la rouille vers le bas
        rouille = (X - px + (tache - 0.5) * 0.006).abs().pas(0.008, 0.001) * (pz - Z).pas(0.050, 0.008) * (pz - Z).pas(-0.002, 0.004) + rouille
    entaille = 0.0
    levre = 0.0
    for px, pz, an, lon, lar in coups:
        c, q = math.cos(an), math.sin(an)
        u, v = (X - px) * c + (Z - pz) * q, (Z - pz) * c - (X - px) * q
        v = v + (faisceau - 0.5) * 0.0012
        w = 1.0 - (u / (lon * 0.5)) ** 2.0  # plus large au milieu, nul aux bouts
        larg = w.max(0.0).racine() * lar
        entaille = (1.0 - v.abs() / larg.max(1e-5)).borne() * w.pas(0.0, 0.05) + entaille
        levre = (1.0 - v.abs() / (larg * 2.6).max(1e-5)).borne() * w.pas(0.0, 0.05) + levre
    entaille, levre = entaille.borne(), levre.borne()

    # --- relief (m) ---
    ondule = A.bruit(X * 21.0 + s, 1.0, Z * 9.0, 1.0) - 0.5  # traces du rabot à main
    relief = (ete * 0.00016 + fibre * 0.00022 + brin * 0.00030 + faisceau * 0.00042 + ondule * 0.0018 - pore * 0.00026 - fente * 0.0019 - gerce * 0.0005
              - entaille * 0.0026 + (levre - entaille).max(0.0) * 0.0005 + coeur * 0.0007 - fente_noeud * 0.0014)

    # --- couleur ---
    ton = (ete * 0.46 + (annee - 0.5) * 0.16 + (faisceau - 0.5) * 0.75 + (brin - 0.5) * 0.70 + (fibre - 0.5) * 0.80 + (nappe - 0.5) * 0.85 + (h[4] - 0.5) * 0.30 + 0.27).borne()
    c = A.melange(CLAIR, MIEL, ton.pas(0.02, 0.45))
    c = A.melange(c, BRUN, ton.pas(0.36, 0.95) * 0.92)
    c = A.melange(c, "c89a72", maille * 0.42)
    c = A.melange(c, "857468", nappe.pas(0.48, 0.74) * (0.25 + brin * 0.5))  # bois grisé par le soleil et la pluie
    c = A.melange(c, SOMBRE, (coeur * (0.62 + 0.3 * ete)).borne())
    c = A.melange(c, SOMBRE, pore * 0.55)
    c = A.melange(c, "cc9c7a", (levre * 0.35 + entaille * 0.55).borne())  # bois frais dans les coups
    c = A.melange(c, "2a1a10", (sali * 0.72).borne())
    c = A.melange(c, "1c1a1e", (noir * 0.66).borne())
    c = A.melange(c, "7c3a17", (rouille * 0.50).borne())
    c = A.melange(c, "140c07", (fente * 0.94 + gerce * 0.55 + fente_noeud * 0.9 + entaille.pas(0.72, 1.0) * 0.45).borne())
    # huile de lin : satinée sur les fibres d'été polies par la main, mate dans les creux
    rugosite = (0.60 - ete * 0.13 + pore * 0.18 + sali * 0.16 + (tache - 0.5) * 0.24 + (levre + fente) * 0.22 + (fibre - 0.5) * 0.12).max(0.34).min(0.95)
    return A.finir(c, rugosite, 0.0, relief)


def fer_forge(nom="fer_forge", clair=False):
    """Fer battu à la main, rouille dans les creux : le bois ne paraît vrai qu'à côté d'un vrai fer."""
    A = Atelier(nom)
    X, Y, Z = A.position()
    onde = A.bruit(X * 35.0, Y * 35.0, Z * 35.0, 2.0)
    martel = A.cellules(X * 78.0 + onde, Y * 78.0, Z * 78.0 + onde, 0.35)
    grain = A.bruit(X * 900.0, Y * 900.0, Z * 900.0, 4.0, 0.65)
    tache = A.bruit(X * 60.0, Y * 60.0, Z * 60.0, 5.0, 0.65)
    raye = (A.bruit(X * 420.0 + Z * 160.0, Y * 60.0, Z * 34.0 - X * 20.0, 1.0) - 0.5).abs().pas(0.012, 0.0) * tache.pas(0.40, 0.60)
    roux = (tache.pas(0.50, 0.66) * (0.35 + 0.65 * martel.pas(0.62, 0.30)) * (0.5 if clair else 1.0)).borne()
    c = A.melange("5d5f64" if not clair else "85888d", "34343a", martel.pas(0.15, 0.7) * 0.7 + tache * 0.25)
    c = A.melange(c, "a9adb3", raye * 0.6)
    c = A.melange(c, "5b2b14", roux * 0.85)
    c = A.melange(c, "8a4620", roux * grain.pas(0.52, 0.7) * 0.6)
    return A.finir(c, (0.50 + (grain - 0.5) * 0.22 + roux * 0.42 + tache * 0.10 - raye * 0.12).max(0.26).min(0.95), 1.0 - roux * 0.9,
                   (0.0 - martel * 0.00055) + grain * 0.00010 + roux * grain * 0.00035 - raye * 0.00012)
