"""Matières des fleurs des prés (21/12/2026, demande : « les plus belles fleurs existantes sur Terre, sur mesure, sur
Blender, partout, très vivant, très Vinland paradise »). Toutes procédurales, sans image, écrites dans le repère de la
pièce (couche de texture « local », de 0 à 1) : x de −1 à 1 en travers, y de 0 (pied) à 1 (pointe).
Chacune rend une matière avec sa découpe (alpha) : le contour d'un pétale vient de la texture, pas des triangles.
Cuites ensuite dans une seule image (fleurs.py, mode jeu). Outils de nœuds : ../../bouclier/blender/noeuds.py."""
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../bouclier/blender"))
from noeuds import Atelier, hypot  # noqa: E402

PI = math.pi


def repere(nom):
    A = Atelier(nom)
    u, v = A.uv("local")
    return A, u * 2.0 - 1.0, v


def contour(largeur, x, bord=0.012):
    """Découpe : 1 dedans, 0 dehors, bord adouci (largeur : demi-largeur au même y)."""
    return (largeur - x.abs()).pas(-bord, bord)


def translucide(m, part=0.35, velours=0.25):
    """Pétale fin : la lumière passe au travers (rendus de près seulement) ; velours : reflet doux des pétales (pas des feuilles)."""
    p = m.node_tree.nodes["surface"]
    p.inputs["Subsurface Weight"].default_value = part
    p.inputs["Subsurface Radius"].default_value = (1.0, 0.25, 0.1)
    p.inputs["Subsurface Scale"].default_value = 0.002
    if "Sheen Weight" in p.inputs:
        p.inputs["Sheen Weight"].default_value = velours
    return m


# --------------------------------------------------------------------------- coquelicot
def coquelicot_petale():
    """Soie rouge froissée, veines en éventail, tache noire au pied, bord ondulé et un peu orangé à contre-jour."""
    A, x, y = repere("coquelicot_petale")
    onde = A.bruit(x * 2.2, y * 3.0, 1.0, 3.0) - 0.5
    frise = A.bruit(x * 9.0, y * 7.0, 4.0, 2.0) - 0.5
    a = (y / 0.58).borne().racine()
    b = (1.0 - ((y - 0.58).max(0.0) / 0.42) ** 2.0).max(0.0).racine()
    larg = (0.16 + 0.84 * a) * b * (0.97 + onde * 0.12) + frise * 0.035
    alpha = contour(larg, x)
    # veines : lignes qui partent du pied en éventail
    t = x / (y + 0.12)
    veine = ((t * 7.0 + (A.bruit(x * 3.0, y * 4.0, 2.0) - 0.5) * 1.4).fract() - 0.5).abs().pas(0.16, 0.0) * y.pas(0.04, 0.35)
    fine = ((t * 23.0 + (A.bruit(x * 6.0, y * 9.0, 3.0) - 0.5) * 2.0).fract() - 0.5).abs().pas(0.2, 0.0)
    plis = A.bruit(t * 4.0, y * 26.0, 7.0, 3.0, 0.6)  # soie froissée : plis serrés dans le sens des veines
    bordure = (larg - x.abs()).pas(0.14, 0.0)
    tache = (0.24 + (A.bruit(x * 5.0, y * 5.0, 9.0) - 0.5) * 0.08 - y - x.abs() * 0.12).pas(-0.025, 0.02)
    lisere = (0.29 - y - x.abs() * 0.12).pas(-0.03, 0.0) * (1.0 - tache)
    c = A.melange("d61a0d", "e8341a", (plis * 1.3 - 0.15).borne())
    c = A.melange(c, "a30d08", (veine * 0.45 + fine * 0.18).borne())
    c = A.melange(c, "ff5a22", bordure * 0.35)
    c = A.melange(c, "f1e2d6", lisere * 0.25)
    c = A.melange(c, "140408", tache)
    m = A.finir(c, 0.42 + plis * 0.12, 0.0, plis * 0.00012 - veine * 0.00006, alpha=alpha)
    return translucide(m, 0.45)


def coquelicot_capsule():
    """Dessus de la capsule : disque gris-vert, étoile de 8 rayons violet sombre."""
    A, x, y = repere("coquelicot_capsule")
    yy = y * 2.0 - 1.0
    r = hypot(x, yy)
    ang = yy.atan2(x)
    rayon = ((ang * (8.0 / (2 * PI)) + 0.5).fract() - 0.5).abs().pas(0.09, 0.02) * r.pas(0.08, 0.25)
    c = A.melange("8b9a6c", "6d7a54", r)
    c = A.melange(c, "3a2440", rayon * 0.9)
    return A.finir(c, 0.55, 0.0, rayon * 0.0002, alpha=r.pas(1.0, 0.96))


def etamines(nom="etamines", fil="1c1622", tete="2a2540", pollen="474068", densite=70.0):
    """Couronne d'étamines (u autour, y vers le haut) : filaments sombres, anthères au bout."""
    A, x, y = repere(nom)
    u = x * 0.5 + 0.5
    k = u * densite + (A.bruit(u * 30.0, y * 3.0, 2.0) - 0.5) * 0.8
    filament = ((k.fract() - 0.5).abs().pas(0.16, 0.05)) * y.pas(0.8, 0.7)
    anthere = (hypot((k.fract() - 0.5) * 1.6, (y - 0.82) * 6.0)).pas(0.65, 0.4)
    alpha = (filament + anthere).borne() * y.pas(0.0, 0.04)
    c = A.melange(fil, tete, anthere)
    c = A.melange(c, pollen, anthere * A.bruit(u * 200.0, y * 30.0, 3.0).pas(0.55, 0.75))
    return A.finir(c, 0.6, 0.0, 0.0, alpha=alpha)


def bouton_velu(nom="bouton_velu", vert="6b8a40", poil="c9d3a6"):
    """Bouton ou capsule : vert doux, poils clairs couchés."""
    A, x, y = repere(nom)
    poils = ((A.bruit(x * 30.0, y * 3.0, 5.0) + y * 9.0).fract() - 0.5).abs().pas(0.06, 0.0) * A.bruit(x * 8.0, y * 8.0, 1.0).pas(0.4, 0.7)
    c = A.melange(vert, "4f6b2c", (A.bruit(x * 4.0, y * 6.0, 3.0) - 0.3).borne())
    c = A.melange(c, poil, poils * 0.6)
    return A.finir(c, 0.6, 0.0, poils * 0.00005)


# --------------------------------------------------------------------------- tiges et feuilles
def tige(nom="tige", vert="557a2d", clair="8aa457", poilu=0.4):
    """Tige : côtes claires dans la longueur, poils fins (x : autour, y : le long)."""
    A, x, y = repere(nom)
    cote = ((x * 3.0 + 0.5).fract() - 0.5).abs().pas(0.12, 0.0)
    poils = ((A.bruit(x * 40.0, y * 2.0, 1.0) + y * 60.0).fract() - 0.5).abs().pas(0.05, 0.0) * poilu
    c = A.melange(vert, "45642a", A.bruit(x * 2.0, y * 20.0, 2.0) * 0.6)
    c = A.melange(c, clair, (cote * 0.35 + poils * 0.5).borne())
    return A.finir(c, 0.55, 0.0, cote * 0.00004)


def feuille(nom, forme, vert="4c7a2a", nervure="98b36a", dents=0.0, lobes=0.0, argent=0.0):
    """Feuille à nervure centrale ; forme : « lance » (étroite), « spatule » (large au bout) ; lobes : découpes
    profondes (coquelicot) ; dents : dentelure du bord ; argent : poils soyeux du bord (lupin)."""
    A, x, y = repere(nom)
    if forme == "spatule":
        larg = (y * PI).sin().max(0.0) ** 0.6 * (0.35 + 0.65 * y.pas(0.1, 0.75))
    else:
        larg = (y * PI).sin().max(0.0) ** 0.8
    if lobes:
        dec = ((y * 7.0 + 0.25).fract() - 0.5).abs() * 2.0  # sept paires de lobes
        larg = larg * (1.0 - lobes + lobes * dec.pas(0.15, 0.85))
    if dents:
        larg = larg - (((y * 22.0).fract() - 0.5).abs() * dents)
    larg = larg * 0.96 + (A.bruit(x * 4.0, y * 9.0, 6.0) - 0.5) * 0.04
    alpha = contour(larg, x, 0.02)
    mil = x.abs().pas(0.07, 0.0) * y.pas(0.98, 0.9)
    lat = ((y * 9.0 - x.abs() * 2.2).fract() - 0.5).abs().pas(0.08, 0.0) * x.abs().pas(0.05, 0.12)
    c = A.melange(vert, "3a6020", A.bruit(x * 3.0, y * 5.0, 8.0) * 0.7)
    c = A.melange(c, nervure, (mil * 0.8 + lat * 0.25).borne())
    if argent:
        c = A.melange(c, "c7d0c3", (larg - x.abs()).pas(0.08, 0.0) * argent)
    c = A.melange(c, "9a8a3a", (A.bruit(x * 6.0, y * 6.0, 11.0).pas(0.72, 0.85)) * 0.4)  # pointes jaunies, mordues
    m = A.finir(c, 0.62, 0.0, lat * 0.00004 - mil * 0.00004, alpha=alpha)
    return translucide(m, 0.12, 0.0)


# --------------------------------------------------------------------------- bleuet
def bleuet_fleuron():
    """Fleuron du bord : entonnoir vu de face, bleu profond veiné, cinq à six dents au bout."""
    A, x, y = repere("bleuet_fleuron")
    larg = 0.12 + 0.88 * y.pas(0.0, 0.8) ** 1.3
    dent = (x * 2.8 + 0.5).fract()
    bout = 0.8 + 0.2 * (1.0 - (dent - 0.5).abs() * 2.0) ** 0.7
    alpha = contour(larg, x) * (bout - y).pas(-0.015, 0.015)
    veine = (((x / (y + 0.2)) * 6.0).fract() - 0.5).abs().pas(0.12, 0.0) * y.pas(0.2, 0.6)
    c = A.melange("dfe6fb", "3d63dd", y.pas(0.05, 0.4))
    c = A.melange(c, "2647c4", (A.bruit(x * 4.0, y * 6.0, 2.0) - 0.35).borne())
    c = A.melange(c, "182c8a", veine * 0.55)
    c = A.melange(c, "6f8af0", (bout - y).pas(0.06, 0.0) * 0.35)
    m = A.finir(c, 0.5, 0.0, veine * 0.00004, alpha=alpha)
    return translucide(m, 0.35)


def bleuet_coeur():
    """Cœur : petits fleurons violets serrés, anthères sombres."""
    A, x, y = repere("bleuet_coeur")
    yy = y * 2.0 - 1.0
    r = hypot(x, yy)
    grain = A.cellules(x * 9.0, yy * 9.0, 3.0)
    c = A.melange("5a2f9b", "8c5ad9", grain.pas(0.5, 0.1))
    c = A.melange(c, "2a1747", grain.pas(0.15, 0.0) * 0.8)
    return A.finir(c, 0.6, 0.0, (0.5 - grain) * 0.0002, alpha=r.pas(1.0, 0.95))


def involucre():
    """Coupe d'écailles vertes bordées d'une frange brune (x autour, y du pied au bord)."""
    A, x, y = repere("involucre")
    u = x * 0.5 + 0.5
    rang = y * 5.0 + (u * 9.0).fract() * 0.5
    ecaille = hypot(((u * 9.0 + (rang.plancher() * 0.5)).fract() - 0.5) * 1.4, rang.fract() - 0.7)
    frange = ecaille.pas(0.36, 0.48)
    c = A.melange("7f9c56", "a6b67a", ecaille.pas(0.3, 0.0))
    c = A.melange(c, "3d3423", frange * 0.85)
    c = A.melange(c, "d8d6c6", frange * ((u * 120.0).fract() - 0.5).abs().pas(0.15, 0.0) * 0.5)
    return A.finir(c, 0.6, 0.0, -frange * 0.0001)


# --------------------------------------------------------------------------- marguerite
def marguerite_rayon():
    """Pétale blanc, long et étroit, bout à trois crans, fines veines grises, pied verdâtre."""
    A, x, y = repere("marguerite_rayon")
    larg = (0.5 + 0.5 * y.pas(0.0, 0.18)) * (1.0 - y.pas(0.86, 1.0) * 0.25)
    cran = 0.955 - 0.06 * ((x * 1.5 + 0.5).fract() - 0.5).abs().pas(0.12, 0.0) - 0.04 * x.abs()
    alpha = contour(larg * 0.92, x) * (cran - y).pas(-0.012, 0.012)
    veine = ((x * 3.0 + 0.5).fract() - 0.5).abs().pas(0.06, 0.0)
    c = A.melange("dfe4b6", "f7f6f1", y.pas(0.0, 0.2))
    c = A.melange(c, "d9dbe0", veine * 0.35 * y.pas(0.1, 0.4))
    c = A.melange(c, "ece6da", A.bruit(x * 3.0, y * 12.0, 5.0).pas(0.6, 0.8) * 0.4)
    m = A.finir(c, 0.55, 0.0, -veine * 0.00003, alpha=alpha)
    return translucide(m, 0.3)


def marguerite_disque():
    """Disque jaune bombé : fleurons en spirale, le centre encore fermé et vert-jaune."""
    A, x, y = repere("marguerite_disque")
    yy = y * 2.0 - 1.0
    r = hypot(x, yy)
    grain = A.cellules(x * 13.0, yy * 13.0, 7.0)
    c = A.melange("d99a12", "f6c830", grain.pas(0.45, 0.1))
    c = A.melange(c, "b8b443", r.pas(0.35, 0.0) * 0.7)
    c = A.melange(c, "8a5a08", grain.pas(0.12, 0.0) * 0.5)
    return A.finir(c, 0.65, 0.0, (0.45 - grain) * 0.0003, alpha=r.pas(1.0, 0.96))


# --------------------------------------------------------------------------- lupin
def lupin_etendard():
    """Étendard (pétale dressé) : rond, violet, tache claire piquetée au centre ; la teinte change en jeu (rose, lilas)."""
    A, x, y = repere("lupin_etendard")
    yy = y * 2.0 - 1.0
    r = hypot(x * 1.05, yy * 1.1) + (A.bruit(x * 3.0, yy * 3.0, 4.0) - 0.5) * 0.06
    alpha = r.pas(1.0, 0.95)
    tache = hypot(x * 1.6, yy + 0.15).pas(0.55, 0.3)
    point = A.cellules(x * 10.0, yy * 10.0, 4.0).pas(0.18, 0.08) * tache
    c = A.melange("5b3fb0", "7a5fd0", (A.bruit(x * 3.0, yy * 3.0, 8.0) - 0.3).borne())
    c = A.melange(c, "efeaf7", tache * 0.85)
    c = A.melange(c, "3a1f78", point * 0.8)
    c = A.melange(c, "3f2a86", r.pas(0.75, 1.0) * 0.4)
    m = A.finir(c, 0.5, 0.0, 0.0, alpha=alpha)
    return translucide(m, 0.35)


def lupin_aile():
    """Ailes et carène : ovale bombé, violet plus clair au bord."""
    A, x, y = repere("lupin_aile")
    yy = y * 2.0 - 1.0
    r = hypot(x, yy * 1.25)
    c = A.melange("5c3db6", "a690e2", r.pas(0.3, 0.95))
    c = A.melange(c, "efe9fa", (yy + 0.6).pas(0.1, -0.1) * x.abs().pas(0.4, 0.1) * 0.5)
    m = A.finir(c, 0.5, 0.0, 0.0, alpha=r.pas(1.0, 0.95))
    return translucide(m, 0.35)


def lupin_bouton():
    """Boutons du haut de l'épi : violet sombre, pointes encore vertes, poils argentés."""
    A, x, y = repere("lupin_bouton")
    c = A.melange("5e4a8f", "8ba06a", y.pas(0.6, 1.0) * 0.7)
    c = A.melange(c, "c9c3d9", A.bruit(x * 30.0, y * 30.0, 1.0).pas(0.6, 0.75) * 0.4)
    return A.finir(c, 0.55, 0.0, 0.0)


# --------------------------------------------------------------------------- bouton d'or
def bouton_or_petale():
    """Pétale rond, jaune laqué : il brille comme un vernis, plus sombre au pied (nectar)."""
    A, x, y = repere("bouton_or_petale")
    yy = y * 2.0 - 1.0
    r = hypot(x, (yy - 0.05) * 1.05) + (A.bruit(x * 3.0, yy * 3.0, 5.0) - 0.5) * 0.05
    alpha = r.pas(1.0, 0.95)
    c = A.melange("cf8e06", "f7cc12", y.pas(0.08, 0.45))
    c = A.melange(c, "fff07a", (A.bruit(x * 2.0, yy * 2.0, 3.0) - 0.55).borne() * 0.6)
    m = A.finir(c, 0.12, 0.0, 0.0, alpha=alpha)
    return translucide(m, 0.25)


def bouton_or_coeur():
    """Cœur : boule verte entourée d'étamines jaunes."""
    A, x, y = repere("bouton_or_coeur")
    yy = y * 2.0 - 1.0
    r = hypot(x, yy)
    grain = A.cellules(x * 14.0, yy * 14.0, 2.0)
    c = A.melange("e4b315", "f4d23d", grain.pas(0.4, 0.1))
    c = A.melange(c, "86a838", r.pas(0.45, 0.2))
    return A.finir(c, 0.5, 0.0, (0.4 - grain) * 0.0002, alpha=r.pas(1.0, 0.95))


# nom de cellule de l'image commune → fabrique
TOUTES = {
    "coquelicot_petale": coquelicot_petale,
    "coquelicot_capsule": coquelicot_capsule,
    "coquelicot_etamines": lambda: etamines("coquelicot_etamines"),
    "coquelicot_bouton": lambda: bouton_velu("coquelicot_bouton"),
    "tige": lambda: tige("tige"),
    "tige_glauque": lambda: tige("tige_glauque", "6f8a5c", "a3b593", 0.1),
    "feuille_coquelicot": lambda: feuille("feuille_coquelicot", "lance", "4f7d2c", "93ad62", lobes=0.75),
    "feuille_lance": lambda: feuille("feuille_lance", "lance", "5f7f4a", "a4b78c"),
    "feuille_marguerite": lambda: feuille("feuille_marguerite", "spatule", "3f6b26", "86a35a", dents=0.22),
    "foliole_lupin": lambda: feuille("foliole_lupin", "lance", "4d7633", "8aa865", argent=0.6),
    "feuille_bouton_or": lambda: feuille("feuille_bouton_or", "spatule", "3d6d25", "7c9f52", lobes=0.55, dents=0.12),
    "bleuet_fleuron": bleuet_fleuron,
    "bleuet_coeur": bleuet_coeur,
    "involucre": involucre,
    "marguerite_rayon": marguerite_rayon,
    "marguerite_disque": marguerite_disque,
    "lupin_etendard": lupin_etendard,
    "lupin_aile": lupin_aile,
    "lupin_bouton": lupin_bouton,
    "bouton_or_petale": bouton_or_petale,
    "bouton_or_coeur": bouton_or_coeur,
    "bouton_or_etamines": lambda: etamines("bouton_or_etamines", "d9a514", "f2c82a", "fbe27a", 45.0),
}
