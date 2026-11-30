# Accessoires des PNJ (PNJ-038 à PNJ-045)

Chantier PNJ (étape E3, 29/11/2026). En main droite (os HAND_R) avec une pose du bras (balancement réduit, coude plié : `pose`), ou au visage (os HEAD : lunettes rondes, d'aviateur relevées, pipe ; jamais dessinés au loin). Le sac de farine se porte sur l'épaule (os TORSO). Le génome limite à deux les accessoires parmi couvre-chef, main et visage.

DA : même famille que le héros (`docs/DA.md`) : volumes ronds, couleurs par sommet de la palette pastel
(`entities/pnj/catalogue.js`), jamais de noir ; identifiants de contour propres à chaque PNJ (`kit.js`,
`idsPnj`). Chaque fiche montre la pièce sur le mannequin (adulte, tenue crème et cuir), variantes détaillée,
allégée, sur un enfant, sur un aîné, et les options de la pièce. Statut : brouillon.

## Mesures (`node scripts/modeles/mesure.mjs <id>`, toutes les règles OK)

Triangles de la pièce seule (sa couche : garnitures pour un vêtement, qui colore aussi le corps) et du PNJ complet
sur le mannequin ; détaillée / allégée. Budget 3 000 / 900.

| Fiche | Pièce | Pièce détaillée | Pièce allégée | PNJ détaillé | PNJ allégé |
| --- | --- | --- | --- | --- | --- |
| PNJ-038 | Cerf-volant | 276 | 54 | 2 389 | 629 |
| PNJ-039 | Seau | 188 | 96 | 2 301 | 671 |
| PNJ-040 | Panier | 288 | 96 | 2 401 | 671 |
| PNJ-041 | Bâton | 152 | 20 | 2 265 | 595 |
| PNJ-042 | Lanterne | 364 | 132 | 2 477 | 707 |
| PNJ-043 | Arrosoir | 288 | 120 | 2 401 | 695 |
| PNJ-044 | Objet porté | 80 | 34 | 2 193 | 609 |
| PNJ-045 | Objet du visage | 256 | 0 | 2 369 | 575 |

Vérifier : `/pnj.html#mesures` (banc des PNJ), `/catalogue.html#PNJ-038`, `npx vitest run tests/pnj.test.js`.

## Écarts restants

- Pas de revue Evis-critique ; pas encore de vue en jeu (la foule vient en E5).
- Objets tenus dans la pose du bras droit au repos : pas encore de prise ajustée par objet (E7).

## Historique

- 29/11/2026 : création (chantier PNJ, E3).
