# Robes des PNJ (PNJ-022 à PNJ-025)

Chantier PNJ (étape E3, 29/11/2026). Une robe remplace haut et bas (validation du génome : jamais les deux) : corsage, manches bouffantes ou longues, jupe sur l'os SKIRT, tablier noué, combinaison et ses écailles en relief.

DA : même famille que le héros (`docs/DA.md`) : volumes ronds, couleurs par sommet de la palette pastel
(`entities/pnj/catalogue.js`), jamais de noir ; identifiants de contour propres à chaque PNJ (`kit.js`,
`idsPnj`). Chaque fiche montre la pièce sur le mannequin (adulte, tenue crème et cuir), variantes détaillée,
allégée, sur un enfant, sur un aîné, et les options de la pièce. Statut : brouillon.

## Mesures (`node scripts/modeles/mesure.mjs <id>`, toutes les règles OK)

Triangles de la pièce seule (sa couche : garnitures pour un vêtement, qui colore aussi le corps) et du PNJ complet
sur le mannequin ; détaillée / allégée. Budget 3 000 / 900.

| Fiche | Pièce | Pièce détaillée | Pièce allégée | PNJ détaillé | PNJ allégé |
| --- | --- | --- | --- | --- | --- |
| PNJ-022 | Robe simple | 0 | 0 | 2 197 | 565 |
| PNJ-023 | Robe longue | 40 | 24 | 2 173 | 569 |
| PNJ-024 | Robe à tablier | 72 | 40 | 2 229 | 605 |
| PNJ-025 | Combinaison | 40 | 24 | 2 129 | 555 |

Vérifier : `/pnj.html#mesures` (banc des PNJ), `/catalogue.html#PNJ-022`, `npx vitest run tests/pnj.test.js`.

## Écarts restants

- Pas de revue Evis-critique ; pas encore de vue en jeu (la foule vient en E5).
- Jupes et pans sur l'os SKIRT (sans tissu simulé) : un genou peut effleurer l'étoffe au plus fort du pas.

## Historique

- 29/11/2026 : création (chantier PNJ, E3).
