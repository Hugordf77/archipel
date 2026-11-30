# Hauts des PNJ (PNJ-008 à PNJ-015)

Chantier PNJ (étape E3, 29/11/2026). Chaque haut fixe la couleur du buste et des bras (manche longue, roulée, courte) puis dessine ses garnitures : cols, boutons (laiton ou couleur2), torchon, gilet ouvert, mètre ruban et pelote de couturière, châle, col relevé et poches du blouson, pans, boutons croisés, cape et étoiles du manteau, capuche et brandebourgs du ciré, bavette et tablier (os SKIRT, qui suit la jambe avancée).

DA : même famille que le héros (`docs/DA.md`) : volumes ronds, couleurs par sommet de la palette pastel
(`entities/pnj/catalogue.js`), jamais de noir ; identifiants de contour propres à chaque PNJ (`kit.js`,
`idsPnj`). Chaque fiche montre la pièce sur le mannequin (adulte, tenue crème et cuir), variantes détaillée,
allégée, sur un enfant, sur un aîné, et les options de la pièce. Statut : brouillon.

## Mesures (`node scripts/modeles/mesure.mjs <id>`, toutes les règles OK)

Triangles de la pièce seule (sa couche : garnitures pour un vêtement, qui colore aussi le corps) et du PNJ complet
sur le mannequin ; détaillée / allégée. Budget 3 000 / 900.

| Fiche | Pièce | Pièce détaillée | Pièce allégée | PNJ détaillé | PNJ allégé |
| --- | --- | --- | --- | --- | --- |
| PNJ-008 | T-shirt | 0 | 0 | 2 113 | 575 |
| PNJ-009 | Chemise | 200 | 0 | 2 209 | 555 |
| PNJ-010 | Marinière | 0 | 0 | 2 209 | 687 |
| PNJ-011 | Gilet | 260 | 28 | 2 309 | 583 |
| PNJ-012 | Blouson | 160 | 48 | 2 169 | 603 |
| PNJ-013 | Manteau | 200 | 24 | 2 373 | 593 |
| PNJ-014 | Ciré | 160 | 48 | 2 293 | 617 |
| PNJ-015 | Tablier | 136 | 40 | 2 185 | 595 |

Vérifier : `/pnj.html#mesures` (banc des PNJ), `/catalogue.html#PNJ-008`, `npx vitest run tests/pnj.test.js`.

## Écarts restants

- Pas de revue Evis-critique ; pas encore de vue en jeu (la foule vient en E5).

## Historique

- 29/11/2026 : création (chantier PNJ, E3).
