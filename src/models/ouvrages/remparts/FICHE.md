# Remparts de ville — STR-038 à STR-040

Pièces de rempart posables en mode Création (touche K, outil Pose), aimantées à la grille de 1 m et tournées
par quarts de tour, réglables en taille et en hauteur ; l'outil « Ligne de rempart » (L) trace une enceinte
en deux clics par côté. Sans planche de référence (demande du 30/11/2026 : « un moteur pour construire des
murs de château, rempart pour les villes, tu peux régler la taille et hauteur »).

| N° | Pièce | Type de lieu | Réglages | Triangles (pire cas) | Physique |
| --- | --- | --- | --- | --- | --- |
| STR-038 | Courtine | `rempart_courtine` | l 1 ou 2 m ; h 4 à 12 m ; e 1,2 à 2,4 m | 1 760 (240 combinaisons) | cercles le long des faces et des bouts, 100 %, débord 0,37 m |
| STR-039 | Tour | `rempart_tour` | d 3 à 6 m ; h 6 à 12 m ; ronde ou carrée ; terrasse ou poivrière | 2 824 (384) | ronde : un cercle (débord 0,25 m) ; carrée : cercles des faces |
| STR-040 | Porte | `rempart_porte` | h 6 à 10 m ; e 1,2 à 2,4 m | 2 842 (72) | de part et d'autre du passage, 100 %, débord 0,37 m |

Communs : `v` 1 pierre de taille, 2 moellons ; `c` sommet (0 parapet plein, 1 créneaux, 2 créneaux sur
mâchicoulis) ; couleurs `cb` pierres, `cj` joints, `cc` toit de la tour ; `lod` 1 version allégée (62 à 402
triangles), montrée par le mode Création au-delà de 120 m. Budget des ouvrages (3 000) tenu par toutes les
combinaisons.

## DA retenue

- Grand appareil en vraie géométrie : motifs du kit de murs (`../murs/appareils.js`) agrandis (pierre de
  taille : blocs de 1 m × 50 cm, période 2 m ; moellons : assises d'environ 62 cm), blocs chanfreinés plus
  saillants ; tour : assises de 80 cm, blocs décalés d'une assise à l'autre, un bloc par pan (ronde) ou deux à
  quatre (carrée).
- Parapet : allège de 60 cm, merlons de 60 × 80 cm tous les mètres (créneau à cheval sur le raccord : deux
  courtines bout à bout se raccordent sans joint), garde-corps bas côté ville, cordon, consoles à deux
  ressauts des mâchicoulis (parapet en surplomb de 32 cm).
- Face extérieure (créneaux, mâchicoulis) vers +Z local : à droite du sens du tracé de la ligne, ou à gauche.
- Porte : arc en plein cintre de 1,2 m de rayon, neuf claveaux en éventail jusqu'au rectangle de l'arc
  (extrados en escalier), intrados en demi-cylindre, vantaux de bois ouverts côté ville.
- Fondation de 60 cm sous le sol ; bouts et piédroits découpés en bandes (la mesure d'emprise lit les
  sommets entre 5 cm et 1,8 m).

## Écarts restants

- Chemin de ronde décoratif : pas encore de plancher marchable (les planchers des poses demandent une
  retouche de la navigation).
- Pas d'escalier d'accès au chemin de ronde ; pas de revue Evis-critique.
- Une tour posée par la ligne a la hauteur de la courtine + 2 m (au plus 12 m) et un diamètre de 4 m (5 m
  pour un mur de 2 m d'épaisseur et plus).

## Historique

- 30/11/2026 : création des trois pièces, réglages et ligne de rempart du mode Création.
