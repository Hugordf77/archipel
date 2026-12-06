# Détail des bâtiments et de l'environnement

Grille de détail tirée des images de référence apportées par l'utilisateur le 05/12/2026
(`docs/direction/references/`, non versionnées : captures d'autres jeux, à regarder, jamais à copier). Elle
complète `docs/DA.md` sans le remplacer : style réaliste coloré (décision du 05/12/2026), budgets et palette
restent la loi.

**Ce qu'on reprend des références : une méthode de détail** (couches, usure, vie, lumière). **Ce qu'on ne
reprend jamais** : leurs personnages, leurs symboles et blasons, leurs créatures, leurs bâtiments
reconnaissables, l'agencement de leurs places et de leurs rues (`docs/DA.md` §1).

## Les références

| Fichier | Ce qu'on y regarde |
| --- | --- |
| `ref-01-place-maison-enseigne.jpg` | maison enduite à chaînes d'angle et soubassement de pierre, volets à pentures, enseigne suspendue à pictogramme, toit d'ardoises épaisses, auvent en appentis, lanterne, poteaux cerclés de corde sur plots de pierre, dallage irrégulier moussu |
| `ref-02-interieur-comptoir.jpg` | intérieur habité : étagère chargée (livres, coffret, encadré), cartes et avis épinglés, lanterne, comptoir à sonnette et registre, mur enduit à relief, fenêtre en embrasure profonde ; contraste chaud dedans, bleu froid dehors |
| `ref-03-combat-entrepot.jpg` | lisibilité d'un combat : traînée d'arme lumineuse, gerbe d'étincelles, éclats de sol, flash à l'impact ; décor « réserve » (meules empilées, caisses, tente, tabourets) |
| `ref-04-ville-etagee-quai.jpg` | ville étagée contre une falaise : escaliers, maisons en terrasses, platelage bois usé à garde-corps, quai de pierre, eau claire, barque ; tour ronde enduite à lierre, chaise à bascule, pots de fleurs, étals à auvents colorés |
| `ref-05-foret-maison-souche.webp` | sous-bois : chemin en pas japonais, brume et rayons, lucioles, maison creusée dans une souche géante à racines, panneau de bois, fougères en crosse |
| `ref-06-rue-marche-repere.webp` | rue de marché : façades à étages, auvents, tonneaux et sacs, arbre au milieu de la chaussée, fontaine-nœud, **repère lointain cadré au bout de la rue** |
| `ref-07-place-fontaine.webp` | place : colombages, étages en encorbellement, balcons fleuris, guirlandes de fanions entre façades, foule en petits groupes, fontaine de pierre |

## 1. Les sept couches d'un bâtiment

Un bâtiment se juge couche par couche, de la plus grande à la plus petite (principe des trois niveaux de forme,
`SOCLE.md` §6). On ne passe pas à une couche tant que la précédente ne tient pas.

| Couche | Ce qu'on attend | Dans les références | Outils de l'Archipel |
| --- | --- | --- | --- |
| **1. Silhouette** | masse lisible à 15 m : toit dominant (≥ 35 % de la hauteur), une avancée (pignon, tourelle, appentis, balcon), jamais une boîte nue | toits très présents, pignons, tours rondes | `docs/DA.md` §1 ; capture « de loin » (`scripts/modeles/jeu.js`) |
| **2. Assise** | le bâtiment pose sur un **soubassement** plus sombre et plus rugueux que le mur (moellons, 0,4 à 0,9 m), ou sur des plots s'il est en bois | soubassement de pierre sous l'enduit (réf. 01) | kit de murs `src/models/ouvrages/murs/` (colombages sur soubassement, moellons) |
| **3. Structure lisible** | ce qui tient la maison se voit : **chaînes d'angle** en pierre irrégulière sur l'enduit, colombages, poteaux, consoles sous les avancées, chevrons et rives qui débordent | chaînes d'angle (réf. 01), encorbellements et colombages (réf. 07) | kit de murs (pierre de taille, colombages) ; `src/gameplay/faces.js` pour habiller une face |
| **4. Ouvertures** | chaque baie a un **encadrement** (pierre ou bois), un appui qui dépasse, des **volets** à pentures, une profondeur (embrasure ≥ 0,15 m) ; une porte a un seuil et une ferrure | volets à pentures, appuis, embrasures (réf. 01, 02) | `kit/interieur.js` (`contourBaie`, `percer`, `vantail`), vitres à pièce simulée (`marquerVitres`) |
| **5. Toit vivant** | tuiles ou ardoises **épaisses** en rangs légèrement irréguliers, faîtage, cheminée, lucarne ou épi ; rive avec épaisseur visible | ardoises épaisses à bords arrondis (réf. 01, 04) | pièces de toit des fiches `src/models/batiments/*` |
| **6. Métier et habitant** | une **enseigne** qui dit la fonction (potence de fer, panneau ou bannière à pictogramme simple et original) ; objets de l'habitant devant la porte (chaise, outils, caisses, barque) | enseigne à pictogramme (réf. 01), chaise à bascule (réf. 04) | décor `src/models/decor/`, objets `src/models/objets/`, étals `BAT-026`, `STR-028/029` |
| **7. Vie et temps** | **végétation qui s'installe** (lierre sur un angle, mousse au pied du mur et dans les joints, fleurs aux fenêtres, pots au seuil), **usure** là où on passe et où l'eau coule, **lumière** (lanterne en applique, fenêtre chaude) | lierre, pots, mousse dans les dalles, lanternes (réf. 01, 04, 07) | plantes `src/models/plantes/`, lampadaire `src/models/ouvrages/lampadaire/`, vitres |

### Règles de répartition

- **Le détail va au regard** : seuil, angles, fenêtres basses, enseigne, entre 0 et 3 m de haut. Les grands pans
  d'enduit et de toit restent calmes (une ou deux variations, pas plus).
- **L'usure suit une cause** : bas des murs (rejaillissement, mousse), seuils et marches (pierre polie, bois
  plus clair), angles (pierre épaufrée), sous les appuis (coulure), côté nord ou à l'ombre (mousse). Jamais
  d'usure au hasard.
- **Irrégularité dosée** : rien d'aligné au millimètre. Pierres, tuiles, planches varient de quelques degrés et
  de ± 10 % de taille, tirées d'une graine (génération déterministe). Assez pour vivre, pas assez pour
  paraître cassé.
- **Une couleur vive par façade** (volets, enseigne ou fleurs), le reste dans la palette chaude de
  `src/models/kit/palette.js` (`SOCLE.md` §6, 60 / 30 / 10).
- **Relief en géométrie, nuances en couleurs de sommets** : le relief se fait en géométrie (blocs chanfreinés
  du kit de murs, faces habillées) ; chaque pierre, ardoise ou planche a sa nuance, et salissures, mousse et
  usure se peignent là où une cause les explique ; jamais d'ombre ni de reflet peints (`docs/DA.md` §1).
- **Budget** : bâtiment 4 000 triangles, version allégée au-delà (`docs/DA.md` §8). Les couches 6 et 7 se font
  avec des petits objets **posés à côté** (instanciés, partagés entre maisons), pas fondus dans le bâtiment : ils
  ne coûtent qu'une fois et disparaissent au loin. Toute hausse de budget se demande à l'utilisateur.

## 2. La rue et la place

| Élément | Attendu | Références |
| --- | --- | --- |
| **Repère au bout de la rue** | chaque rue principale cadre un repère (tour, phare, moulin, beffroi) à son extrémité | réf. 06 ; `SOCLE.md` §2 |
| **Place-nœud** | une place par bourg, avec un centre (fontaine, puits, arbre, kiosque) et des bords occupés (étals, bancs, terrasses) | réf. 06, 07 ; `ouvrages/fontaine-place`, `ouvrages/puits` |
| **Sol qui raconte** | dallage irrégulier sur les places, pavés dans les rues, terre battue aux abords ; mousse et herbe dans les joints, plus près des murs | réf. 01, 06 ; `ouvrages/chemins` |
| **Liens au-dessus de la rue** | guirlandes de fanions, cordes à linge, enseignes en potence : elles referment la rue par le haut et donnent l'échelle | réf. 07 |
| **Seuils entre maisons et rue** | marches, bancs, pots, caisses de légumes, tonneaux : une bande de 1 à 1,5 m de vie le long des façades | réf. 01, 04, 06 |
| **Étagement** | quand le relief monte, la ville monte : terrasses, escaliers, murs de soutènement, maisons décalées en hauteur | réf. 04 |
| **Bord d'eau** | quai de pierre à rebord, platelage bois à planches de largeur variable, garde-corps, barque amarrée | réf. 04 ; `ouvrages/jetee`, `ouvrages/ponton` |
| **Habitants** | groupes de 2 ou 3 qui font quelque chose (discuter, porter, marchander), pas une foule uniforme | réf. 06, 07 ; PNJ `src/models/pnj/` |

## 3. La nature autour

| Élément | Attendu | Références |
| --- | --- | --- |
| **Chemin en pas japonais** | dalles plates espacées dans l'herbe, qui guident sans tracer un trait | réf. 05 |
| **Profondeur atmosphérique** | brume qui éclaircit et refroidit le lointain ; rayons de lumière en sous-bois | réf. 05 ; banc de rendu (`docs/RENDU.md`) |
| **Petites lumières vivantes** | lucioles, pollen, poussière dans les rayons, en petit nombre | réf. 05 |
| **Habitat dans la nature** | une maison creusée ou adossée à un arbre géant, une souche ou un rocher, porte ronde, racines qui l'enserrent (design original) | réf. 05 |
| **Bordures végétales** | fougères, buissons et fleurs au pied des murs, des rochers et des troncs, jamais un sol nu qui rencontre un objet net | réf. 04, 05 ; `plantes/sous-bois`, `plantes/buissons` |

## 4. L'intérieur habité

D'après la réf. 02, à appliquer aux maisons visitables (`kit/interieur.js`, `kit/salle.js`) :

- **Un meuble principal** qui dit le métier (comptoir, établi, four, métier à tisser), placé face à la porte.
- **Un mur chargé** (étagère pleine, cartes et avis épinglés, outils accrochés) et un mur calme.
- **Une source chaude** (lanterne, bougie, âtre) et **une fenêtre froide** : le contraste chaud dedans,
  froid dehors fait l'ambiance.
- **Des petits objets à hauteur de main** sur les surfaces (registre, sonnette, tasse, pot) : trois à cinq
  par surface, pas plus.
- **Murs et sols en relief** : enduit bosselé, plancher de lames, plinthe, solives au plafond (déjà dans
  `salle`).

## 5. Le combat lisible

D'après la réf. 03, à appliquer au coup d'épée (voir `SOCLE.md` §4) :

- **Traînée** de la lame, claire et courte, de la couleur de l'arme.
- **Gerbe d'étincelles** et **éclats de sol** au contact ; gel bref de l'image ; petite secousse de caméra.
- **Silhouettes nettes** des ennemis sur le sol : ombre portée nette, valeur différente du sol.
- **Le décor du combat** reste en périphérie (caisses, tentes) pour dégager l'aire de jeu.

## 6. Grille de revue (proposition, à valider par l'utilisateur)

Chaque couche se note **0** (absente), **1** (présente mais plate ou mécanique) ou **2** (lisible, causée,
vivante). Un bâtiment de bourg vise **au moins 10 sur 14**, sans aucun 0 sur les couches 1 à 4. Une maison
isolée ou de fond peut s'arrêter à 8 sur 14.

| Couche | 0 | 1 | 2 |
| --- | --- | --- | --- |
| 1. Silhouette | boîte | toit marqué | toit + avancée, reconnaissable à 15 m |
| 2. Assise | mur posé au sol | soubassement uniforme | soubassement rugueux, plus sombre, moussu au pied |
| 3. Structure | rien | chaînes ou colombages réguliers | structure irrégulière, débords et consoles visibles |
| 4. Ouvertures | trous plats | encadrements ou volets | encadrement, appui, volet, embrasure, vitre vivante |
| 5. Toit | surface lisse | rangs réguliers | rangs irréguliers, épaisseur de rive, cheminée ou lucarne |
| 6. Métier | rien | objet générique | enseigne et objets qui disent qui vit là |
| 7. Vie et temps | rien | plantes posées au hasard | lierre, mousse, usure et lumière là où la cause l'exige |

Archipel-Critique et Evis-critique s'en servent dans leurs relectures ; Evis s'en sert pour annoncer les
couches qu'il traite dans son compte rendu.
