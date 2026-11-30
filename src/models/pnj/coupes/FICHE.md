# Coupes des PNJ (PNJ-002 à PNJ-007)

Chantier PNJ (étape E3, 29/11/2026). Volumes pleins sur l'os de la tête, sans physique : calotte posée haut et en arrière (son devant passe derrière le visage peint, la lisière du front se dessine d'elle-même), coque de nuque, puis la forme (épis, carré ouvert devant, queue, chignon, boucles, rideau long). Sous un couvre-chef, épis et chignon haut se rangent.

DA : même famille que le héros (`docs/DA.md`) : volumes ronds, couleurs par sommet de la palette pastel
(`entities/pnj/catalogue.js`), jamais de noir ; identifiants de contour propres à chaque PNJ (`kit.js`,
`idsPnj`). Chaque fiche montre la pièce sur le mannequin (adulte, tenue crème et cuir), variantes détaillée,
allégée, sur un enfant, sur un aîné, et les options de la pièce. Statut : brouillon.

## Mesures (`node scripts/modeles/mesure.mjs <id>`, toutes les règles OK)

Triangles de la pièce seule (sa couche : garnitures pour un vêtement, qui colore aussi le corps) et du PNJ complet
sur le mannequin ; détaillée / allégée. Budget 3 000 / 900.

| Fiche | Pièce | Pièce détaillée | Pièce allégée | PNJ détaillé | PNJ allégé |
| --- | --- | --- | --- | --- | --- |
| PNJ-002 | Courte en épis | 374 | 96 | 2 113 | 575 |
| PNJ-003 | Carré | 356 | 120 | 2 015 | 599 |
| PNJ-004 | Queue de cheval | 286 | 106 | 2 025 | 585 |
| PNJ-005 | Chignon | 294 | 96 | 2 033 | 575 |
| PNJ-006 | Boucles | 374 | 120 | 2 113 | 599 |
| PNJ-007 | Longs lâchés | 340 | 120 | 1 999 | 599 |

Vérifier : `/pnj.html#mesures` (banc des PNJ), `/catalogue.html#PNJ-002`, `npx vitest run tests/pnj.test.js`.

## Écarts restants

- Pas de revue Evis-critique ; pas encore de vue en jeu (la foule vient en E5).

## Historique

- 29/11/2026 : création (chantier PNJ, E3).
