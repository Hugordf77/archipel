# Chaussures des PNJ (PNJ-026 à PNJ-031)

Chantier PNJ (étape E3, 29/11/2026). Elles dessinent les pieds (os FOOT) et les tiges (os SHIN), mêmes repères que les bottes du héros (pied rond à 0,068 m, semelle à 0,024 m). Au loin, sans semelle ni brides.

DA : même famille que le héros (`docs/DA.md`) : volumes ronds, couleurs par sommet de la palette pastel
(`entities/pnj/catalogue.js`), jamais de noir ; identifiants de contour propres à chaque PNJ (`kit.js`,
`idsPnj`). Chaque fiche montre la pièce sur le mannequin (adulte, tenue crème et cuir), variantes détaillée,
allégée, sur un enfant, sur un aîné, et les options de la pièce. Statut : brouillon.

## Mesures (`node scripts/modeles/mesure.mjs <id>`, toutes les règles OK)

Triangles de la pièce seule (sa couche : garnitures pour un vêtement, qui colore aussi le corps) et du PNJ complet
sur le mannequin ; détaillée / allégée. Budget 3 000 / 900.

| Fiche | Pièce | Pièce détaillée | Pièce allégée | PNJ détaillé | PNJ allégé |
| --- | --- | --- | --- | --- | --- |
| PNJ-026 | Bottines | 320 | 96 | 2 113 | 575 |
| PNJ-027 | Sabots | 440 | 96 | 2 233 | 575 |
| PNJ-028 | Sandales | 320 | 96 | 2 113 | 575 |
| PNJ-029 | Bottes | 400 | 96 | 2 193 | 575 |
| PNJ-030 | Espadrilles | 240 | 48 | 2 033 | 527 |
| PNJ-031 | Souliers à boucle | 320 | 48 | 2 113 | 527 |

Vérifier : `/pnj.html#mesures` (banc des PNJ), `/catalogue.html#PNJ-026`, `npx vitest run tests/pnj.test.js`.

## Écarts restants

- Pas de revue Evis-critique ; pas encore de vue en jeu (la foule vient en E5).

## Historique

- 29/11/2026 : création (chantier PNJ, E3).
