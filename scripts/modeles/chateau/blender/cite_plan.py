"""CHÂTEAU-CITÉ : plan des deux feuilles d'images partagées par toute la cité (2048 × 2048). Lu par cite_matieres.py (cuisson) et
cite_leger.py (formes du jeu). Une bande se répète en largeur : 8 m = 2048 pixels ; MARGE pixels au-dessus et au-dessous.
Les murs se répètent aussi en hauteur, par rangs de geometrie (une rangée de faces par hauteur de bande)."""
PX, LARGE, DENS, MARGE = 2048, 8.0, 256, 8
# feuille 0, maçonnerie et toits : nom -> hauteur en mètres
BANDES = [('pierre', 3.0), ('taille', .5), ('ardoise', 1.125), ('tuile', 1.2), ('pave', .875), ('crepi', .25), ('poutre', .25), ('pastilles', .25)]
PASTILLES = ['tissu', 'or', 'fer', 'verre', 'bois', 'volet', 'neutre', 'pot']  # huit carrés d'un mètre de large
# feuille 1, façades : nom -> (x, y en pixels depuis le haut, largeur, hauteur en pixels, largeur, hauteur en mètres, tournée)
CASES = {
    'etage1': (0, 0, 1016, 704, 4.0, 2.75, False), 'etage2': (1032, 0, 1016, 704, 4.0, 2.75, False),
    'rdc_porte': (0, 720, 1016, 832, 4.0, 3.3, False), 'rdc_fenetre': (1032, 720, 1016, 832, 4.0, 3.3, False),
    'pignon': (0, 1568, 640, 480, 8.0, 6.0, False), 'lancette': (656, 1568, 1178, 384, 4.6, 1.5, True),
}
_y, BORD = 0, {}
for _n, _h in BANDES:
    BORD[_n] = (_y + MARGE, round(_h * DENS))  # haut et hauteur, en pixels
    _y += round(_h * DENS) + 2 * MARGE
assert _y <= PX, _y


def v_bande(nom, t):
    """v (0 en bas de l'image, comme Blender) à la hauteur t (0 à 1) de la bande."""
    y, h = BORD[nom]
    return 1 - (y + h * (1 - t)) / PX


def uv_case(nom, a, b):
    """uv (Blender) du point (a, b), 0 à 1, dans la case."""
    x, y, w, h, _, _, tour = CASES[nom]
    if tour:  # le haut de l'objet est à droite dans l'image
        a, b = b, 1 - a
    return (x + 1 + (w - 2) * a) / PX, 1 - (y + 1 + (h - 2) * (1 - b)) / PX
