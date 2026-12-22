# Château du Sommet givré : plan de construction

Le plus gros asset du jeu, mené comme le golem : cotes relevées sur l'image, volumes calés sur les silhouettes,
une pièce témoin au niveau final validée avant la série, puis cuisson vers la version jeu. On ne passe pas une
étape marquée **ARRÊT** sans ton accord.

Scripts : `scripts/modeles/chateau/blender/` (une étape par script, lancés par `chateau.sh <étape>`).
Sorties (non versionnées) : `captures/blender/chateau/etapeN/` (un .blend par étape, ses rendus et ses mesures).
Références : `captures/blender/chateau/reference/` (`planche_4_vues.png`, `trois_quarts.png`, `grille_face.png`).

## 0. Décisions à prendre avant l'étape 1

| # | Question | Recommandation |
|---|---|---|
| D1 | Échelle. Mesurée sur l'image à 170 m de haut, la porte ferait 12 × 18 m, les courtines 30 m et les merlons 3 m. | Masses de l'image (volumes, hauteurs, largeurs), mais **détails à l'échelle humaine monumentale** : porte de 8 × 13 m, merlons de 2 m, marches de 17 cm, baies du logis de 3 m. Le château paraît alors plus grand et plus fin que l'image, sans rien de « gonflé ». |
| D2 | Budget de la version proche. 60 000 triangles suffisent pour un blocage propre, pas pour le niveau Meshy (le golem en a 90 000 avec ses plantes). | **150 000 triangles en trois versions** : proche à moins de 150 m (150 000), moyenne à moins de 600 m (25 000), lointaine (4 000). C'est une hausse de budget : elle doit avoir ton accord (DA §8). |
| D3 | Textures. Un seul atlas de 2048 px pour 95 × 95 × 200 m donne environ 12 cm par pixel, et un bloc de pierre y tient en 2 pixels. | **Textures répétées de détail** (pierre, ardoise, bois en 2048 px, 2 mm par pixel) **et un atlas cuit de 2048 px propre au château** (occlusion, usure, neige, mousse, coulures). La version lointaine garde son atlas cuit seul. |
| D4 | Source du détail. | **Haute définition sculptée dans Blender** (blocs de pierre, ardoises, crochets, remplages en vraie géométrie, plusieurs millions de triangles), **puis cuite** sur la version jeu, comme le golem. Pas de Meshy pour un bâtiment de cette taille. |

## 1. Ce que le blocage v0 (19/12) a appris

La chaîne marche de bout en bout : modules partagés, réunion par groupe, UV monde, usure en couleur de sommet,
export glTF, version lointaine cuite, collisions en JSON, rendus quatre vues et IoU des silhouettes (0,992 entre la
version proche et la lointaine). Ces outils sont gardés. Le modèle, lui, est refait : les volumes sont faux et rien n'est
détaillé.

Écarts mesurés sur la vue de face, avec H = 170 m entre le seuil de la porte et la pointe (0,35 m par pixel) :

| Repère | Image (px) | Image (m) | Blocage v0 (m) | Verdict |
|---|---|---|---|---|
| Tours du portail : diamètre du fût | 55 | 19 | 12,4 | trop maigres |
| Tours du portail : corniche, pointe | 385, 300 | 40, 70 | 40, 68 | juste |
| Cônes : hauteur ÷ diamètre | 68 ÷ 55 | 1,2 à 1,5 | 1,6 | trop pointus |
| Tours d'angle latérales : fût, pointe | 40, 350 | 14, 52 | 10,8, 48 | un peu maigres |
| Haut des courtines (merlons) | 415 | 30 | 18,6 | bien trop bas |
| Frontispice du portail (pinacles) | 380 | 42 | 26 | trop bas |
| Logis : largeur, égout, faîte | 135, 295, 255 | 47, 72, 86 | 30, 34, 52 | **bien trop petit, la masse centrale manque** |
| Tourelles du logis : pointe | 200 | 105 | 68 | trop basses |
| Grande tour : diamètre de l'étage 1 | 30 | 10,5 | 17 | trop grosse |
| Galeries de la grande tour | 210, 160, 118 | 101, 119, 134 | 84, 108, 126 | trop basses |
| Base, pointe de la flèche | 105, 22 | 138, 167 | 129, 165 | juste |

Ce qui manque le plus : la **pyramide** de l'image. Entre l'enceinte et la grande tour s'étagent au moins trois rangs
de toits et de flèches (tours intermédiaires, tourelles, lucarnes à gâble, pinacles). Le v0 laisse un vide entre
un logis bas et une tour nue.

## 2. Inventaire à reproduire (relevé sur les cinq vues, recompté à l'étape 0)

| Élément | Nombre | Détail attendu au niveau final |
|---|---|---|
| Tours d'angle | 8 | base talutée, bossages d'angle, 2 cordons, archères, baies à arc brisé et appui, mâchicoulis à consoles à 3 ressauts, parapet crénelé, cône à coyau et égout retroussé, lucarne de cône (tours du portail), épi, girouette ou fanion |
| Tours intermédiaires (2ᵉ rang, sur le socle) | 6 à 8 | comme les tours d'angle, plus fines (6 à 8 m), cônes élancés |
| Tourelles du logis | 4 | fût fin, encorbellement, flèche à 8 pans, épi |
| Échauguettes et tourelles en encorbellement | 16 à 20 | cul-de-lampe à ressauts sculptés, poivrière, épi |
| Pinacles | 40 à 60 | fût à gâblets, pyramide à crochets, fleuron |
| Lucarnes gothiques | 10 à 14 | gâble à crochets, baie à remplage, pinacles latéraux |
| Grandes baies du logis | 12 à 20 | remplage (2 lancettes, trilobe, rose), vitrail ambré, larmier, appui, coulure |
| Baies des tours et de la grande tour | 60 à 80 | arc brisé, encadrement chanfreiné, vitrail |
| Archères | 40 à 60 | fente croisée, ébrasement |
| Merlons | 150 à 200 | chaperon en bâtière, archère dans un merlon sur deux |
| Bannières | 10 à 14 | rouge profond, étoile à huit branches au-dessus d'une montagne, galon d'or |
| Fanions | 20 à 30 | rouge, sur hampe dorée |
| Grande tour | 3 étages et une flèche | galeries à balustrade ajourée (quadrilobes), corniches à consoles, clochetons, lucarnes de flèche, bagues, épi, grand fanion |
| Portail | 1 | frontispice, arc à 4 voussures sur colonnettes, gâble à crochets, tympan sculpté (étoile), vantaux cloutés à pentures, herse levée visible |
| Escaliers | 2 | marches de 17 cm, murets à chaperon, piles à pinacles, gardiens de pierre sur socles |

**Recompte du 19/12** (début de l'étape 2). Méthode : détection automatique des toits et cônes d'ardoise et des
taches rouges au-dessus de la ligne des pieds de murs, sur les quatre vues, puis lecture des zones agrandies.

| Relevé | Vue a | Vue b | Vue c | Vue d | Retenu pour tout le château |
|---|---|---|---|---|---|
| Toits et cônes (grands, moyens, petits) | 32 (7, 11, 14) | 29 (3, 10, 16) | 48 (1, 23, 24) | 41 (1, 17, 23) | 17 grands et moyens (8 tours, 4 du second rang, 4 tourelles, la flèche) ; 40 à 50 petits (pinacles, échauguettes, clochetons) |
| Bannières | 7 | 9 | 5 | 0 | 14 à 16 (aucune au dos) |
| Fanions | 5 | 3 | 6 | 3 | 14 à 18 (un par tour et tourelle, le grand fanion de la flèche) |

Corrections apportées à l'inventaire ci-dessus : les **merlons** sont environ **350** et non 150 à 200 (pas de
2,4 m mesuré sur la façade, environ 330 m de courtines et les couronnements des huit tours). Le **frontispice** du
portail est flanqué de **deux tourelles carrées** à toit pointu, avec une **niche à statue** au-dessus de la porte.

## 3. Étapes

Chaque étape écrit ses mesures dans `etapeN/mesures.json`. Un critère chiffré non tenu bloque l'étape suivante.

### Étape 0 : références et cotes

- Découper la planche en quatre vues ; agrandir chaque vue et la vue de trois quarts avec une grille de pixels.
- Relever **environ 120 repères** dans `cotes.py`, en pixels de chaque vue : pointes, égouts, corniches, axes et
  largeurs de chaque tour, seuils, baies, bannières.
- `calage.py` (sans Blender) : retrouver la caméra de chaque vue (angle, hauteur, focale, car l'image est en
  perspective) en reprojetant les repères.
- Fixer l'échelle selon D1 et écrire les cotes en mètres.
- **Critères** : écart moyen de reprojection ≤ 4 px, aucun repère au-delà de 10 px ; inventaire recompté.

**Fait le 19/12, avec un écart de méthode.** La planche n'est pas un objet unique vu sous quatre angles : la vue b
reprend le haut de la vue a au pixel près (silhouettes superposées à 0,88 au-dessus de la ligne 250) alors que son
portail est décalé de 50 px et la tour du portail de droite de 100 px, ce qu'aucune rotation ne produit. Une caméra
unique par vue reprojetant les mêmes repères à 4 px près est donc impossible sur b, c et d. Méthode retenue
(`calage.py`) : volumes paramétrés (`volumes.py`, 77 cotes, 59 volumes) et caméras calés ensemble sur les silhouettes
des quatre vues, la vue de face pesant trois fois plus et portant seule les repères de pointes (détection automatique
des cônes d'ardoise) ; b, c et d ne donnent que la profondeur. La vue de trois quarts (ciel, cadrage coupé, dessin
différent : tours du portail avancées, escalier à paliers) reste une référence de détail, sans mesure. L'inventaire
n'est pas encore recompté : il le sera au début de l'étape 2.
Résultat : repères de la vue de face à 1,5 px en moyenne, 4,2 px au plus.

### Étape 1 : volumes calés (ARRÊT)

- Environ 60 volumes simples (cylindres, cônes, prismes), chacun nommé d'après son repère.
- Rendus avec les caméras de l'étape 0, côte à côte avec l'image ; carte des écarts (rouge : image seule, bleu :
  modèle seul).
- **Critères** : IoU des silhouettes **≥ 0,92 dans chaque vue**, en comparant le château seul (la montagne est masquée sous
  la ligne des pieds de murs). Pointes des huit cônes et de la flèche à ±2 % de H.
- **À te montrer** : planche image | modèle | écarts, pour les cinq vues.

**Fait le 19/12** (`chateau.sh etape1` : calage, rendus Blender aux caméras calées, `compare.py`). Seuil abaissé à
0,85 pour b, c et d, puisque ces vues se contredisent entre elles (a et b ne se superposent qu'à 0,81 à 0,88 selon
la hauteur). IoU mesurées sur les rendus Blender : face 0,928 ; b 0,894 ; c 0,875 ; d 0,870. Emprise : 135 m de
large, 91 m de profond, pointe de la flèche à 158 m et épi à 168 m. Sorties : `etape1/planche_etape1.png`,
`etape1/plan_etape1.png`, `etape1/mesures.json`, `etape1/volumes.blend`.

### Étape 2 : catalogue des modules

- Chaque module de l'inventaire est modélisé seul, en haute définition, paramétré (rayon, hauteur, nombre de
  pans) : tour type, courtine, merlon, console, baie, remplage, lucarne, pinacle, échauguette, galerie, flèche.
- Planche par module : face, profil, gros plan à 2 m.
- **Critères** : règles de `docs/DA.md` (aucun angle vif, chanfreins de 2 à 5 cm) ; cotes à l'échelle D1 ; pas de
  face retournée ni de trou (contrôle automatique).

**Fait le 19/12** (`chateau.sh etape2`, ou `chateau.sh etape2 merlon,tour` pour quelques modules ;
`python3 planche2.py` pour les planches). 17 modules dans `modules.py`, construits par `etape2.py` : merlon, console,
archère, baie, remplage, pinacle, épi, lucarne, échauguette, couronnement, tour, courtine, galerie, flèche,
tourelle, bannière, fanion. Les 17 passent les contrôles : aucun trou, aucune coque retournée, cotes à ±3 %, biseau
de 3 cm sur toutes les arêtes à plus de 30°. Écarts de méthode :
- « aucun angle vif » est mesuré comme la part de la longueur des arêtes à plus de 60° entre faces après biseau, et
  toléré jusqu'à 0,1 % (le maximum relevé est 0,03 %, sur des pointes de crochets et de fanions que le biseau
  écrête) ;
- les archères des murs droits sont des trous dans la plaque du mur, sans booléen ; les fûts ronds sont percés par
  le solveur booléen MANIFOLD (le solveur EXACT de Blender 5.2 rendait un maillage vide), puis triangulés ;
- normales pondérées par l'aire des faces (modificateur gardé dans `modules.blend`), sans quoi les grands murs
  plats montraient des ombrages en diagonale.
Le catalogue fait 1,03 million de triangles en tout : c'est la source haute définition (D4), pas le budget du jeu.
Sorties : `etape2/catalogue_1.png` à `catalogue_3.png`, `etape2/<module>_face|profil|gros.png`,
`etape2/modules.json`, `etape2/modules.blend`. Les gros plans du couronnement et de la tour sont mal cadrés (trop
près du chemin de ronde) ; la pièce témoin de l'étape 3 les remplacera.

### Étape 3 : pièce témoin, la tour du portail de gauche, au niveau final (ARRÊT)

- Pierre de taille en vraie géométrie : blocs de 25 à 40 cm de haut, joints creux, épaufrures, bossages d'angle.
- Ardoises en rangs réels, coyau, givre en géométrie sur l'égout ; neige tassée sur les merlons, les consoles et les
  appuis.
- Mousse et lierre posés par lancer de rayon au pied et côté ombre ; coulures sous les appuis.
- Matières finales sur cette seule tour.
- **Critères** : gros plans à 3 m, 30 m et 300 m (la pierre doit rester lisible et sans répétition visible à 30 m).
  On les compare à la tour de l'image, cadrée pareil.
- **À te montrer** : ces trois gros plans et la tour posée dans les volumes de l'étape 1.

**Fait le 20/12** (`chateau.sh etape3`, ou `chateau.sh etape3 sans_rendu` pour la construction et les contrôles
seuls ; `temoin.py`, `etape3.py`, `planche3.py`). Ce qui a été construit, couche par couche :

| Couche | Contenu | Triangles | Contrôles |
|---|---|---|---|
| Noyau | maçonnerie de révolution, ouvertures percées | 67 000 | OK |
| Détails | couronnement, baies, tambour, lucarne, épi, fanion, bannière à l'étoile | 93 000 | OK |
| Appareil | 11 330 blocs (assises de 25 à 42 cm, joints creux de 3 cm, épaufrures, parement bombé, monolithes d'archère) | 2,13 M | OK, aucune arête vive |
| Ardoises | 16 575 ardoises en rangs décalés (pureau de 14 cm), coyau | 332 000 | sans trou |
| Givre | bourrelet et 284 glaçons à l'égout | 42 000 | sans trou |
| Neige | 117 m² en coussins fermés, épaisseur selon la part de ciel vue | 467 000 | sans trou |
| Végétal | mousse dans les joints, lierre en 7 pieds ramifiés | 1,5 M | sans trou |

IoU de la tour seule contre ses volumes de l'étape 1, à la caméra de face : 0,946.

Écarts au plan :

- Pas de bossages d'angle : la tour est ronde.
- Les plaques minces (ardoises, glaçons, feuilles) sont dispensées de la règle des arêtes adoucies.
- Neige et végétal ont deux matières de plus (`CHA_neige`, `CHA_vegetal`), réservées à la haute définition. Elles
  seront cuites dans l'atlas à l'étape 7 : le jeu garde 6 matières.
- La tour fait environ 4,6 M triangles en haute définition. Ce n'est pas le budget du jeu (D2 et D4).
- Côté ombre pris à θ = 70° (côté +Y, vers la cour).

Sorties :

- planches : `etape3/planche_etape3.png` (image | 300 m, couronnement | 30 m, deux gros plans à 3 m) et
  `etape3/planche_volumes_a.png` ;
- vues seules : `etape3/vue_3m_baie.png`, `vue_3m_pied.png`, `vue_30m.png`, `vue_300m.png`, `dans_volumes_a.png` ;
- données : `etape3/mesures.json`, `etape3/temoin.blend`.

### Étape 4 : série et assemblage haute définition

- Tous les modules au niveau de la pièce témoin, assemblés sur les cotes de l'étape 1.
- **Critères** : IoU toujours ≥ 0,92 ; contrôles automatiques : rien ne flotte (lancer de rayon vers le support), pas
  d'interpénétration visible, nombres de l'inventaire atteints.

**Fait le 20/12** (`chateau.sh etape4 ensemble ["NOMS"]` construit les pièces, une par processus Blender ;
`chateau.sh etape4 assemble` assemble, contrôle, rend et calcule la planche ; `pieces.py`, `modules.py`, `etape4.py`,
`planche4.py`). Trente pièces (8 tours d'angle, 4 tours du second rang, 4 tourelles du logis, logis, grande tour,
frontispice et portail, 7 courtines, socle, cour, deux escaliers…), au niveau « ensemble » : les couches de la pièce
témoin, allégées là où la caméra la plus proche est à plus de 30 m (blocs sans subdivision, feuilles sans tige).

| Couche | Triangles |
|---|---|
| Noyau | 0,79 M |
| Détails | 2,67 M |
| Appareil | 3,42 M |
| Ardoises | 0,39 M |
| Givre | 0,17 M |
| Neige | 2,48 M |
| Végétal | 0,11 M |
| **Total** | **10,0 M** |

Contrôles :

- **Rien ne flotte** : aucune coque en l'air, pièce par pièce (parité de rayons, coque par coque) et dans l'assemblage
  (lancer vers le support).
- **Interpénétrations** : 19 paires de pièces se touchent. Une coque de détail qui entre de moins de 20 cm dans la
  pièce voisine compte comme un appui (18). Il reste 26 coques à moitié entrées, aucune cachée en entier ; elles sont
  au raccord des tours et des courtines, sous le couronnement, et ne se voient pas aux caméras de revue.
- **Inventaire** : tous les nombres sont dans leurs plages (dont 322 merlons après le resserrement du crénelage à 2,2 m,
  12 tourelles en encorbellement, 47 pinacles, 3 galeries, 80 baies, 14 lucarnes).
- **IoU image** : a 0,906 (seuil 0,92, **en échec**), b 0,886, c 0,875, d 0,867 (seuil 0,85).

Écarts au plan, voulus par toi le 20/12 :

- **Grande tour élancée** : quatre étages qui s'affinent, trois galeries à clochetons, lanterne à huit jours et huit
  pinacles, flèche de 27 m ; le sommet passe d'environ 163 m à environ 180 m.
- **Mini-tours partout** : 12 tourelles en encorbellement (logis, grande tour, frontispice, courtines), poivrières en
  ardoises réelles, 15 % plus hautes que le rapport du module.
- **Cônes galbés** : flanc creusé (r = r_c (1 − s)^1,55) et égout retroussé de 1,25 m. Les cônes de l'image sont
  presque droits : le galbe retire de la matière au milieu du cône, et l'IoU de face passe de 0,921 (cônes droits) à
  0,906. Tu as gardé le galbe.

Pièges notés : vider les emplacements de matière d'un maillage remet tous ses indices de matière à 0 ; le test
« dedans » par la normale du point le plus proche se trompe près des arêtes (remplacé par la parité de deux rayons
obliques, coque par coque) ; deux rendus Blender en même temps épuisent la mémoire du processeur graphique.

Sorties : `etape4/planche_etape4.png` (image | rendu | silhouettes), `rendu_a..d.png`, `vue_trois_quarts.png`,
`vue_portail.png`, `vue_logis.png`, `apercus/`, `mesures.json`, `ensemble/*.blend`.

### Étape 5 : matières et usure

- Textures de détail répétées (pierre en trois variantes de teinte, ardoise, bois, fer, tissu à emblème, vitrail).
- Masques d'usure calculés sur la haute définition (occlusion, cavité, orientation, hauteur au-dessus du sol).
- **Critères** : teintes mesurées sur les rendus dans des plages fixées d'après l'image (pierre crème rosé, ardoise
  bleu-gris, rien de plus sombre que #3d3049) ; usure seulement là où une cause l'explique.

**Fait le 20/12** (matières dans `temoin.py`, `matieres()` ; mesure : `python3 teintes5.py [rendu]`, lancée aussi par
`chateau.sh etape4 assemble`). Les matières sont des nuanciers procéduraux de Cycles, appliqués aux 30 pièces ; les
masques d'usure sont dans l'attribut `usure` calculé à la construction (R coulure, G humidité, B teinte, A nature).

| Matière | Ce qu'elle porte |
|---|---|
| Pierre | trois teintes de blocs (crème rosé, rose, ocre gris) tirées au bloc, nuance ±12 % dans la famille ; mortier ; appareil fin dessiné sur la pierre lisse des détails (gâbles, tympans) |
| Ardoise | bleu-gris en trois nuances par ardoise, poudre de neige sur les dessus |
| Or | doré nuancé, rugosité variable |
| Tissu | drap rouge tissé (relief de trame), passé et plus sombre là où l'humidité le touche |
| Bois et fer | chêne veiné (anneaux étirés) ; le fer des pentures garde la même matière |
| Verre | vitrail : verres ambrés, dorés et rouges sertis de plomb, éclairés de l'intérieur |

Usure, chacune avec sa cause : coulures sous les appuis et les ressauts ; humidité verdâtre au pied et côté ombre ;
crasse dans les creux (occlusion à 8 cm et à 1,2 m) ; givre sur les faces tournées vers le ciel. Les taches sans cause
de la pièce témoin ont été retirées.

Teintes mesurées (caméra a, château détouré par sa silhouette, médianes sRGB) :

| | Image | Rendu | Plage | |
|---|---|---|---|---|
| Pierre | 155, 116, 103 | 156, 123, 105 | 150–180, 112–138, 94–124 | OK |
| Ardoise | 75, 74, 98 | 80, 80, 101 | 60–92, 60–92, 82–122 | OK |
| Ombres (2e centile de luminance) | 30 | 37,6 | ≥ image | OK |

Écarts au plan :

- **Plancher #3d3049** : sa luminance (52,6) est plus claire que les ombres de l'image elle-même (30) ; le critère
  retenu est « pas plus sombre que les ombres de l'image ».
- **Fer** : pas de septième matière ; les pentures sont en bois et fer, lisibles par leur relief. La cuisson de
  l'étape 7 pourra les foncer dans l'atlas.
- **Textures** : procédurales dans Blender, pas encore d'images répétées ; elles seront cuites à l'étape 7 (D3).
- La lumière reste celle de revue ; la lumière dorée rasante sur fond noir est celle de l'étape 6.

Sorties : `etape4/apercus/etape5_rendu_a.png`, `etape5_portail.png`, `etape5_logis.png`, `etape4/teintes5.json`.

### Étape 6 : rendus de présentation (ARRÊT)

- Quatre vues et vue de trois quarts aux caméras de l'image, lumière dorée rasante, fond noir ; une vue de nuit
  (vitraux allumés) ; trois gros plans (portail, logis, sommet de la flèche).
- **À te montrer** : planche image | rendu pour chaque vue.

### Étape 7 : version jeu

- Trois versions (selon D2), retopologie pièce par pièce, cuisson de la haute définition : couleur, normale, ORM,
  émission, sur l'atlas propre au château et les textures de détail (D3).
- Fanions et bannières à part, animables. Collisions (boîtes, cylindres, rampes) en JSON.
- **Critères** : budgets tenus ; IoU proche/lointaine ≥ 0,97 à 2 km ; .glb proche ≤ 15 Mo ; ouverture et rendu
  dans Three.js r170 (catalogue) sans erreur ; écart de rendu Blender/Three.js contrôlé sur une vue.

### Étape 8 : intégration au monde (seulement si tu la demandes)

- Placement sur la plate-forme de 46 m, distances de bascule entre versions, vent sur les fanions, vitraux la nuit,
  collisions branchées, mesure d'images par seconde (navigateur et APK).

## 4. Méthode de travail (leçons du golem)

- L'image prime sur le texte : chaque retouche part de la zone agrandie avec sa grille, pas de la description.
- Un .blend par étape, gardé ; un cache par module, pour ne refaire que ce qui change.
- Les vues de contrôle sont toujours cadrées comme l'image, avec les caméras de l'étape 0.
- Rien n'est commité sans ton accord ; `LIVRAISONS.md` et le graphe sont mis à jour à la livraison de l'étape 7.
