# Formes d'yeux des PNJ (PNJ-046 à PNJ-050)

Chantier PNJ (étape E3, 29/11/2026). Peintes, sans géométrie propre : `entities/pnj/visage.js` (FORMES) sur la calotte sculptée du héros, dans un atlas à la disposition de celui du héros (cases yeux ouverts, fermés, bouche ; 128 px). Seize iris en dégradé, cinq sourcils, cinq bouches, rides (0 à 2), taches de rousseur (0 à 2), joues ; texture partagée entre PNJ aux mêmes traits. La colonne « pièce » donne la calotte du visage peint.

DA : même famille que le héros (`docs/DA.md`) : volumes ronds, couleurs par sommet de la palette pastel
(`entities/pnj/catalogue.js`), jamais de noir ; identifiants de contour propres à chaque PNJ (`kit.js`,
`idsPnj`). Chaque fiche montre la pièce sur le mannequin (adulte, tenue crème et cuir), variantes détaillée,
allégée, sur un enfant, sur un aîné, et les options de la pièce. Statut : brouillon.

## Mesures (`node scripts/modeles/mesure.mjs <id>`, toutes les règles OK)

Triangles de la pièce seule (sa couche : garnitures pour un vêtement, qui colore aussi le corps) et du PNJ complet
sur le mannequin ; détaillée / allégée. Budget 3 000 / 900.

| Fiche | Pièce | Pièce détaillée | Pièce allégée | PNJ détaillé | PNJ allégé |
| --- | --- | --- | --- | --- | --- |
| PNJ-046 | Yeux en amande | 240 | 60 | 2 113 | 575 |
| PNJ-047 | Yeux ronds | 240 | 60 | 2 113 | 575 |
| PNJ-048 | Yeux tombants | 240 | 60 | 2 113 | 575 |
| PNJ-049 | Yeux rieurs | 240 | 60 | 2 113 | 575 |
| PNJ-050 | Yeux mi-clos | 240 | 60 | 2 113 | 575 |

Vérifier : `/pnj.html#mesures` (banc des PNJ), `/catalogue.html#PNJ-046`, `npx vitest run tests/pnj.test.js`.

## Écarts restants

- Pas de revue Evis-critique ; pas encore de vue en jeu (la foule vient en E5).
- Une texture par jeu de traits (cache) : pour la foule (E5), un atlas commun avec l'iris teinté par instance.

## Historique

- 29/11/2026 : création (chantier PNJ, E3).
