# Bas des PNJ (PNJ-016 à PNJ-021)

Chantier PNJ (étape E3, 29/11/2026). Chaque bas fixe la couleur du bassin et des jambes (longue, roulée au mollet, courte, nue) et la jupe éventuelle (os SKIRT) ; garnitures : ceinture, bavette et bretelles de la salopette (posées point par point sur la surface du buste, croisées dans le dos).

DA : même famille que le héros (`docs/DA.md`) : volumes ronds, couleurs par sommet de la palette pastel
(`entities/pnj/catalogue.js`), jamais de noir ; identifiants de contour propres à chaque PNJ (`kit.js`,
`idsPnj`). Chaque fiche montre la pièce sur le mannequin (adulte, tenue crème et cuir), variantes détaillée,
allégée, sur un enfant, sur un aîné, et les options de la pièce. Statut : brouillon.

## Mesures (`node scripts/modeles/mesure.mjs <id>`, toutes les règles OK)

Triangles de la pièce seule (sa couche : garnitures pour un vêtement, qui colore aussi le corps) et du PNJ complet
sur le mannequin ; détaillée / allégée. Budget 3 000 / 900.

| Fiche | Pièce | Pièce détaillée | Pièce allégée | PNJ détaillé | PNJ allégé |
| --- | --- | --- | --- | --- | --- |
| PNJ-016 | Pantalon | 40 | 24 | 2 113 | 575 |
| PNJ-017 | Pantalon roulé | 40 | 24 | 2 257 | 595 |
| PNJ-018 | Short | 40 | 24 | 2 257 | 595 |
| PNJ-019 | Salopette | 256 | 76 | 2 493 | 659 |
| PNJ-020 | Jupe | 0 | 0 | 2 197 | 565 |
| PNJ-021 | Jupe longue | 40 | 24 | 2 237 | 589 |

Vérifier : `/pnj.html#mesures` (banc des PNJ), `/catalogue.html#PNJ-016`, `npx vitest run tests/pnj.test.js`.

## Écarts restants

- Pas de revue Evis-critique ; pas encore de vue en jeu (la foule vient en E5).
- Jupes et pans sur l'os SKIRT (sans tissu simulé) : un genou peut effleurer l'étoffe au plus fort du pas.

## Historique

- 29/11/2026 : création (chantier PNJ, E3).
