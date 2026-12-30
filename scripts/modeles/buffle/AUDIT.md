# Audit du buffle face à l'image de référence (30/12/2026)

Mesures rapportées à la hauteur du sommet du crâne (`blender/audit.py`, image relevée à l'œil, à ±0,02 près).
Planches : `captures/blender/buffle/audit/` (`corps34`, `tours`, `tetes`, `cri`). L'image se contredit : ses petites vues
ont une tête plus petite et des épaules plus étroites que la grande ; la grande vue fait foi.

| Rang | Zone | Image | Modèle | Correction |
|---|---|---|---|---|
| 1 | Largeur aux bras (trois quarts / face) | 0,59 / 0,60 | 0,67 / 0,73 | rapprocher les bras, allonger le bras |
| 2 | Épaisseur de profil, écharpe comprise | 0,31 | 0,50 | amincir l'écharpe derrière, garder la bosse |
| 3 | Poitrine crème visible (trois quarts) | 0,17 | 0,07 | remonter l'écharpe, dégager le torse |
| 4 | Clarté de la mante / jupe / cornes | 41 / 37 / 98 | 66 / 59 / 133 | assombrir ; rouge plus violacé |
| 5 | Lame, étendue horizontale | 0,28 | 0,41 | réduire la lame, épaissir le manche |
| 6 | Mante | cuir drapé, souple, bord rouge | coque rigide | refaire en drapé |
| 7 | Manches | sombre, bande crème en biais, coudière de cuir | crème, sans coudière | refaire |
| 8 | Jupe, largeur en bas | 0,45, pans évasés, galon en coin | 0,41, tube | évaser et fendre |
| 9 | Pattes | trois gros doigts, poil ras | poil long, doigts mous | resculpter |
| 10 | Chevilles | bandes crème croisées | anneaux rouge et ocre | refaire |
| 11 | Cape | lanières, bas à 0,13 | un seul pan, bas à 0,18 | découper et allonger |
| 12 | Tête | poil peint en grandes mèches, yeux en fente, mufle large | poil en brosse, yeux ouverts, mufle étroit | corriger |
| 13 | Cri | œil visible, tête plus renversée | yeux cachés par la joue | corriger |
| 14 | Hanche | crochet courbe, lanières | absent | ajouter |
| 15 | Lumière | halo brun en bas, contre-jour doux | fond uni | ajouter |

Défauts propres au modèle : traits clairs verticaux sur la joue en vue trois quarts, morceau de cuir visible dans le col,
bout du collier qui flotte au-dessus de l'épaule gauche.
Ajouts voulus par Hugo, hors image : boucles d'oreille, collier gravé (médaillon, crocs), dos massif, mâchoire carrée.

## Après correction (30/12/2026, `buffle_05.blend`)

Corrigés : 1 à 11, 14 et 15, traits clairs de la joue. Tête : yeux en fente et mufle élargi ; le poil reste plus en relief que sur l'image.
Demandes ajoutées : plus grand (2,95 m au crâne, `carrure` dans `champ.py`), torse bombé et taille fine, cornes refaites et descendues de 4 cm.
Reste : 13 (dans le cri, les yeux sont toujours cachés vus d'en bas), et un modèle à presque 10 millions de triangles à alléger.
