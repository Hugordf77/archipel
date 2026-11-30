# Corps et âges des PNJ (PNJ-001)

Chantier PNJ (étape E3, 29/11/2026). Corps de base : crâne et visage sculpté du héros (`personnage/tete.js`, triangles cachés retirés : sous le visage, sous la calotte des cheveux), oreilles, cou, buste et bassin tournés (profils du héros), bras et jambes en tubes, mains ; couleurs fixées par le plan de la tenue (`kit.js`, `planDeBase`). Barbe et moustache (`dessinerBarbe`). Âges et corpulences : `entities/pnj/ossature.js` (échelles d'os seulement, même squelette, mêmes animations).

DA : même famille que le héros (`docs/DA.md`) : volumes ronds, couleurs par sommet de la palette pastel
(`entities/pnj/catalogue.js`), jamais de noir ; identifiants de contour propres à chaque PNJ (`kit.js`,
`idsPnj`). Chaque fiche montre la pièce sur le mannequin (adulte, tenue crème et cuir), variantes détaillée,
allégée, sur un enfant, sur un aîné, et les options de la pièce. Statut : brouillon.

## E0 : audit du héros (29/11/2026)

- **Pièces** (`models/personnage/`) : un seul maillage skinné à liaison rigide (un Builder par os et par
  identifiant de contour, `commun.js`, `Parts`), visage peint à part (calotte sculptée, atlas 1 024 × 1 280).
- **Os** : 24 (`B`, `PARENT`, `REST` du gabarit aventurier réduit) ; cheveux, écharpe, sac et jupe sur des os à
  ressort, physique de tissu (`tissuSim.js`, `jupeTissu.js`, `echarpeTissu.js`) et de cheveux (`cheveux.js`).
- **Triangles** (look par défaut, mesurés) : 8 177 skinnés + 880 visage = 9 057 ; tête 849, cheveux 2 160 (4 os),
  buste 1 796 (pull rayé, salopette, écharpe), bras 2 × 530, jambes et bottes 2 × 828.
- **Matériau** : un `toonMaterial` (couleurs par sommet, `aId`, `character`, cheveux et plis animés) + celui du
  visage.
- **Partagé avec les PNJ, sans le modifier** : squelette (`B`, `PARENT`, `REST`, `GABARIT`), `Parts`, crâne et
  calotte du visage (`craneGeometry`, `visageGeometry`, `sousVisage`), disposition de l'atlas (`cellUV`), poses
  (`locomotionPose`, `applyJoints`, `strideLength`), matériau toon. **Propre au héros** : mèches en lame,
  physique des cheveux et des tissus, atlas d'expressions, écharpe et sac.

## Budgets (validés par l'utilisateur le 29/11/2026)

| Version | Budget | Mesuré (fiches) | Mesuré (génomes tirés, 1 500) |
| --- | --- | --- | --- |
| Détaillée (< 20 m) | ≈ 3 000 | 1 999 à 2 765 | médiane 2 611, 99 % ≤ 3 211, pire 3 393 |
| Allégée (au-delà) | ≈ 900 | 527 à 707 | médiane 701, 99 % ≤ 897, pire 963 |
| Imposteur (foule, E5) | ≈ 150 | à faire | |

Seuils tenus par `tests/pnj.test.js` : fiches ≤ 3 000 / 900 ; génomes tirés 99 % ≤ 3 300 et aucun au-delà de
3 450 (détaillé), 99 % ≤ 920 et aucun au-delà de 1 000 (allégé). Plafond de catégorie `pnj: 3000`
(`kit/budgets.js`).

## Proportions des âges (`entities/pnj/ossature.js`)

Hauteur au sommet du crâne rapportée au héros (1,35 m) : enfant 0,62 (tête × 0,84 : 41 % de la hauteur, contre
31 % pour l'adulte), ado 0,85, adulte 1, aîné 0,95 voûté compris (dos 0,45 rad au plus, réparti buste, cou, tête
qui se relève). Corpulences : fine, moyenne, ronde (ventre), trapue (jambes courtes, membres épais). Tenu à 1 %
près par les tests.

## Mesures (`node scripts/modeles/mesure.mjs <id>`, toutes les règles OK)

Triangles de la pièce seule (sa couche : garnitures pour un vêtement, qui colore aussi le corps) et du PNJ complet
sur le mannequin ; détaillée / allégée. Budget 3 000 / 900.

| Fiche | Pièce | Pièce détaillée | Pièce allégée | PNJ détaillé | PNJ allégé |
| --- | --- | --- | --- | --- | --- |
| PNJ-001 | Corps et âges | 1 139 | 299 | 2 113 | 575 |

Vérifier : `/pnj.html#mesures` (banc des PNJ), `/catalogue.html#PNJ-001`, `npx vitest run tests/pnj.test.js`.

## Écarts restants

- Pas de revue Evis-critique ; pas encore de vue en jeu (la foule vient en E5).

## Historique

- 29/11/2026 : création (chantier PNJ, E3).
