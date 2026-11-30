# Kit de murs modulaires — STR-030 à STR-037

Famille de pièces de mur posables en mode Création (touche K, outil Pose), aimantées à la grille de 1 m et
tournées par quarts de tour, pour bâtir façades, enceintes et clôtures de village sans jour entre les pièces.
Sans planche de référence (demande du 30/11/2026 : « bibliothèque de matériaux 3D en relief pour le sol et
les murs »).

| N° | Pièce | Type de lieu | Triangles (défaut · pire cas) | Physique |
| --- | --- | --- | --- | --- |
| STR-030 | Pan de mur (1 ou 2 m) | `mur_pan` | 2 336 · 2 720 (brique, 3 m) | cercles le long du pan, 100 %, débord 0,21 m |
| STR-031 | Angle de mur | `mur_angle` | 1 254 · 1 464 | quatre cercles, 100 %, débord 0,14 m |
| STR-032 | Bout de mur | `mur_bout` | 1 074 · 1 264 | quatre cercles, 100 %, débord 0,13 m |
| STR-033 | Pan de mur à fenêtre (2 m) | `mur_fenetre` | 2 592 · 2 868 (brique, 3 m) | mur plein, 100 %, débord 0,21 m |
| STR-034 | Pan de mur à porte (2 m) | `mur_porte` | 1 782 · 2 190 | de part et d'autre du passage, 100 % |
| STR-035 | Muret (1 ou 2 m, 0,6 à 1,2 m) | `muret` | 824 · 1 076 | 100 %, débord 0,22 m |
| STR-036 | Chaperon seul | `mur_chaperon` | 188 au plus | aucun (porté en hauteur) |
| STR-037 | Pilier (1 à 3 m) | `pilier` | 1 294 · 1 840 | quatre cercles, 100 %, débord 0,2 m |

Budget de la catégorie ouvrages (3 000) tenu par toutes les combinaisons de paramètres (matériau ×
hauteur × chaperon × longueur). Version allégée (`lod: 1`, 32 à 116 triangles) montrée par le mode
Création au-delà de 120 m : 16 pièces (≈ 30 m de mur) coûtent 24 836 triangles de près, 966 au loin.

## Paramètres

- `v` matériau : 0 brique (33 × 15 cm, assises calées sur la hauteur), 1 pierre de taille (assises de 25 cm,
  blocs de 50 cm, chanfrein large), 2 moellons (assises réglées de 26 cm, longueurs inégales, deux coins
  abattus), 3 colombages sur soubassement de moellons (sablières, poteaux à chaque mètre, entretoise,
  décharges ; torchis en âme), 4 planches (lames de 20 cm, couvre-joints, lisses), 5 pisé enduit (banchées
  de 50 cm, enduit écaillé çà et là qui montre le pisé et ses galets).
- `l` longueur (1 ou 2 m), `h` hauteur (2, 2,5, 3 m ; muret 0,8 m ; pilier 2 m).
- `c` chaperon : −1 celui du matériau, 0 aucun, 1 tuiles canal, 2 dalles de pierre, 3 planche, 4 enduit arrondi.
- Couleurs (facultatives) : `cb` blocs (briques, pierres, poutres, lames, enduit), `cj` joints / âme
  (mortier, torchis, pisé), `cc` chaperon, `cv` volets. Une couleur choisie est adoucie (clarté ≥ 0,3 : rien
  sous `#3d3049`) et déclinée en nuances voisines, une par bloc.
- `lod` 1 : version allégée.

## DA retenue

- Relief en vraie géométrie, sans texture : chaque bloc est chanfreiné (dessus décalé, facettes planes qui
  redescendent jusqu'à l'âme, normales plates lues par le rendu toon), joints en creux de 1 à 2 cm.
- Teinte de chaque bloc tirée d'un hasard reproductible ; un bloc à cheval sur un mètre entier prend la teinte
  de son rang : deux pièces voisines en font un bloc entier de la même couleur.
- Motifs de période 1 m en coordonnées du mur : deux pans bout à bout sur la grille se raccordent sans joint.
- Repère : pans de 0 à l le long de +X, épaisseur centrée sur z = 0 (brique 30 cm, taille 32, moellons 36,
  colombages 26, planches 16, pisé 40) ; angle, bout, pilier centrés sur leur nœud, 10 cm plus larges que le
  mur (pilastre). Fondation de 45 cm sous le sol (pierre de soubassement) pour les pentes douces.
- Code : `appareils.js` (géométrie, motifs, matériaux, chaperons), `index.js` (pièces, baies, fiches),
  `physique.js` (cotes, obstacles). Découpe et décalage des polygones partagés avec les chemins
  (`polygones.js`, repris par `src/world/chemins/autotile.js`).

## Écarts restants

- Pas de revue Evis-critique.
- Une pièce posée suit la hauteur du sol à son pivot : sur une forte pente, l'autre bout s'enterre ou montre
  sa fondation.
- Toutes les poses d'un même réglage partagent leur géométrie : deux pans identiques ont le même tirage de
  teintes (la répétition se voit sur une longue ligne d'un seul réglage).
- Le pan à porte laisse un passage ouvert (pas de vantail).

## Historique

- 30/11/2026 : création des huit pièces, six matériaux, chaperons, couleurs personnalisables, version allégée ;
  mode Création : aimant à la grille, réglages dans l'outil Pose et sur une pièce sélectionnée, outil
  « Ligne de mur » (L).
