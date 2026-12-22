"""Cotes du Château du Sommet givré, en mètres (Blender : Z vers le haut, portail vers −Y).

Origine : centre de la plate-forme, au niveau de la cour d'entrée (l'avant-cour, devant l'escalier d'honneur).
La cour intérieure est plus haute (COUR), on y monte par l'escalier d'honneur ; le logis est sur un socle (SOCLE).
Toutes les pièces partagent ces cotes : la version lointaine reprend exactement les mêmes contours.
"""
import math

MARCHE, GIRON = .17, .30          # une marche : 17 cm de haut, 30 cm de giron
TALUS = math.radians(12)          # fruit du soubassement et des bases de tours
FOND = -30.0                      # pied du soubassement, enterré dans la pente

# Enceinte octogonale : un côté face à −Y (le portail), les tours aux angles.
APOTHEME = 38.0                   # axe des courtines : 76 m de large d'un côté à l'autre
RAYON_ANGLE = APOTHEME / math.cos(math.pi / 8)
COTE = 2 * APOTHEME * math.tan(math.pi / 8)
EP_MUR = 3.0
H_MUR = 16.0                      # chemin de ronde
SOUB = APOTHEME + EP_MUR / 2 + 1.0  # bord haut du soubassement (apothème)

COUR = 16 * MARCHE                # cour intérieure : 16 marches au-dessus de l'avant-cour
SOCLE = COUR + 50 * MARCHE        # socle du logis : 50 marches au-dessus de la cour

# Tours d'angle, numérotées dans le sens trigonométrique depuis celle à droite du portail (vue de face).
# Angle de l'angle d'octogone : −90° ± 22,5°, puis tous les 45°.
ANGLES_TOURS = [-90 + 22.5 + 45 * k for k in range(8)]
# (rayon du fût, hauteur du fût au départ de la corniche) : portail le plus haut, arrière le plus bas
TOURS = [(6.2, 40.0), (5.8, 36.0), (5.6, 33.0), (5.4, 30.0), (5.4, 30.0), (5.6, 33.0), (5.8, 36.0), (6.2, 40.0)]
SEG_TOUR = 24
CONE = 1.6                        # hauteur du cône = 1,6 × son diamètre

# Logis sur son socle
SOCLE_X, SOCLE_Y0, SOCLE_Y1 = 22.0, -18.5, 24.0
LOGIS_X, LOGIS_Y0, LOGIS_Y1 = 15.0, -9.0, 15.0
LOGIS_H = SOCLE + 22.0            # haut des murs du logis
LOGIS_TOIT = LOGIS_H + 18.0       # faîte du toit en pavillon
TOURELLE_R, TOURELLE_H = 2.4, SOCLE + 44.0  # quatre tourelles fines de 44 m aux angles du logis

# Grande tour centrale : trois étages qui rétrécissent, puis la flèche
GT_X, GT_Y = 0.0, 3.0
ETAGES = [(8.5, SOCLE, 84.0), (6.3, 84.0, 108.0), (4.6, 108.0, 126.0)]  # (rayon, bas, haut)
FLECHE_R, FLECHE_BAS, FLECHE_HAUT = 5.0, 129.0, 165.5
POINTE = 170.0

# Portail
PORTAIL_L, PORTAIL_H = 6.0, 9.5   # ouverture de l'arc
PORTE_L, PORTE_H = 5.0, 6.0       # vantaux de bois (double battant)
ESC_L = 10.0                      # largeur de l'escalier d'honneur


def polaire(angle_deg, r, z=0.0):
    a = math.radians(angle_deg)
    return (r * math.cos(a), r * math.sin(a), z)
