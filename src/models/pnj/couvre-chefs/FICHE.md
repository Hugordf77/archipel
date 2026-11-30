# Couvre-chefs des PNJ (PNJ-032 à PNJ-037)

Chantier PNJ (étape E3, 29/11/2026). Sur l'os de la tête, au-dessus de la calotte des cheveux ; leur bas passe derrière le visage peint. Options : bonnet rayé, chapeau fleuri, casquette trop grande.

DA : même famille que le héros (`docs/DA.md`) : volumes ronds, couleurs par sommet de la palette pastel
(`entities/pnj/catalogue.js`), jamais de noir ; identifiants de contour propres à chaque PNJ (`kit.js`,
`idsPnj`). Chaque fiche montre la pièce sur le mannequin (adulte, tenue crème et cuir), variantes détaillée,
allégée, sur un enfant, sur un aîné, et les options de la pièce. Statut : brouillon.

## Mesures (`node scripts/modeles/mesure.mjs <id>`, toutes les règles OK)

Triangles de la pièce seule (sa couche : garnitures pour un vêtement, qui colore aussi le corps) et du PNJ complet
sur le mannequin ; détaillée / allégée. Budget 3 000 / 900.

| Fiche | Pièce | Pièce détaillée | Pièce allégée | PNJ détaillé | PNJ allégé |
| --- | --- | --- | --- | --- | --- |
| PNJ-032 | Bob | 232 | 84 | 2 145 | 635 |
| PNJ-033 | Toque | 200 | 104 | 2 113 | 655 |
| PNJ-034 | Bonnet | 240 | 72 | 2 153 | 623 |
| PNJ-035 | Chapeau de paille | 216 | 112 | 2 129 | 663 |
| PNJ-036 | Casquette | 252 | 72 | 2 165 | 623 |
| PNJ-037 | Foulard | 344 | 48 | 2 257 | 599 |

Vérifier : `/pnj.html#mesures` (banc des PNJ), `/catalogue.html#PNJ-032`, `npx vitest run tests/pnj.test.js`.

## Écarts restants

- Pas de revue Evis-critique ; pas encore de vue en jeu (la foule vient en E5).

## Historique

- 29/11/2026 : création (chantier PNJ, E3).
