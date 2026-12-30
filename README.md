# Archipel

Un jeu d'exploration 3D en Three.js où l'on découvre un monde ouvert, « L'archipel des souvenirs »
(6 × 4 km, une grande île et une quarantaine d'îles et d'îlots), récolte des ressources, aménage son île et navigue entre des paysages peints. Le rendu pastel et les formes
douces gardent une ambiance chaleureuse et contemplative.

## Lancer le jeu

```bash
npm install
npm run dev
```

Puis ouvrir http://localhost:5173 (Chrome, Safari ou Firefox récents, WebGL2 requis).

Version de production : `npm run build` puis `npm run preview`.

Catalogue des modèles 3D : `npm run catalogue` (ouvre http://localhost:5173/catalogue.html).

## Commandes

| Action | Clavier | Manette (DualSense, DualShock, Xbox) |
| --- | --- | --- |
| Courir | ZQSD (AZERTY) / WASD (QWERTY) / flèches | stick gauche à fond |
| Marcher | Alt + direction | stick gauche à moitié |
| Sprinter | Maj | L3 (un clic, jusqu'à ce qu'on lâche le stick) |
| Sauter | Espace (maintenu : plus haut) | ✕ quand rien n'est à portée |
| Roulade | C | ◯ |
| Épée (répéter pour enchaîner ; en l'air : saut vertical) | V | □ (sauf cible de récolte visée : l'outil) |
| Exploit contre le buffle (point doré) | B | △ |
| Garde | X maintenu | L2 maintenu, à pied |
| Esquive de côté, en garde | Espace + gauche ou droite | ✕ + stick à gauche ou à droite |
| Salto arrière, en garde | Espace + arrière | ✕ + stick vers l'arrière |
| Saut vertical, en garde | Espace + V | ✕ + □ |
| Interagir avec l'objet proche | E ou Entrée | ✕ |
| Utiliser l'outil tenu | E | □ |
| Aller quelque part | clic gauche | — |
| Tourner la caméra | glisser la souris · molette pour zoomer | stick droit · R2 : trois distances à tour de rôle (à la voile : L2 / R2) |
| Changer de tenue (onglet « Tenue » de l'inventaire) | H | — |
| Barre rapide | 1 à 8 | L1 / R1, croix ← → |
| Naviguer / déplacer le bateau | commandes affichées dans le jeu | |

## Déplacements

Le personnage a une vraie locomotion physique, pensée comme dans Zelda ou Mario : on sent son poids,
son élan et l'effort qu'il fait.

- **Trois allures** : marche (jusqu'à 2,6 m/s), course (5,4 m/s), sprint (8,2 m/s). L'accélération
  est forte au départ puis s'adoucit : la course est atteinte en 0,5 s, le sprint en 1 s environ.
- **Inertie de rotation** : le cap tourne par un ressort amorti, avec une vitesse de rotation limitée
  par l'adhérence. En pleine course, un léger coup de stick engage le corps dans une courbe qui
  s'élargit avec la vitesse (≈ 0,4 m en marche, ≈ 1,8 m en course, ≈ 5 m au sprint). Le corps se penche
  vers l'intérieur, dépasse d'environ 1° l'angle visé puis se stabilise. Au sprint, une petite glisse
  latérale accompagne les virages serrés.
- **Dérapage et demi-tour** : en inversant la direction à pleine course, il freine pieds en avant
  (poussière, bruit de frottement, vibration), pivote d'un bond puis repart avec une petite relance.
  Lâcher le stick en plein sprint donne un court dérapage d'arrêt ; en marche, il fait demi-tour sur
  place.
- **Roulade** : elle donne de l'élan (au moins 5,2 m/s, +1,8 m/s). La relancer juste au moment où la
  précédente se termine (fenêtre parfaite de 0,36 à 0,52 s) ajoute +1,2 m/s, jusqu'à 11,5 m/s. La
  vitesse gagnée s'étiole doucement ensuite. Contre un obstacle, il rebondit, sonné, sans dégât.
- **Épée** : quatre coups s'enchaînent en répétant l'appui (diagonal, latéral, diagonal inverse, latéral
  ample), chacun avec un pas en avant. Un appui pendant un coup est gardé et lance le suivant. Saut,
  roulade et esquives coupent le retour d'un coup, jamais sa frappe. En l'air, l'attaque devient un saut
  vertical à deux mains. La lame fauche l'herbe là où elle passe. L'épée retourne dans le dos après 3 s
  sans attaque, ou dès le sprint.
- **Garde et esquives** : en garde, le personnage garde son cap et se déplace dans toutes les directions
  (2,4 m/s). Saut et côté : 2,4 m en 0,56 s. Saut et arrière : 2,5 m en 0,8 s. Six figures de kung-fu, à tour de
  rôle, finies dans une posture (`figures.js`). Courte fenêtre d'invincibilité (`player.invincible`).
- **Saut et chute** : saut d'environ 1 m, plus court si on relâche tôt. Le saut est encore accordé
  juste après avoir quitté un rebord, et un appui juste avant l'atterrissage est retenu. Au sprint, on
  fait un saut long. Les rebords de plus de 35 cm font tomber pour de vrai ; les petites marches (40 cm)
  se montent seules. Une chute rapide se termine par une roulade de réception.
- **Trébucher** : au sprint (au-delà de 6,4 m/s), un obstacle bas percuté de face fait basculer
  par-dessus. Ça concerne les buissons, les rochers moyens, les souches, les troncs morts et la
  lavande. Le personnage atterrit à plat ventre, glisse un peu, puis se relève. Saut ou roulade le
  relèvent plus vite. En simple course, l'obstacle arrête sans faire tomber ; les arbres et les
  maisons arrêtent toujours.
- **Pentes et sols** : on ralentit en montée et l'on accélère un peu en descente. On glisse là où l'on
  ne pourrait pas grimper (au-delà de 55°). Le sable freine, l'eau peu profonde éclabousse.
- **Animation** : les pas suivent la distance parcourue. Au sprint, le buste se penche d'environ 24°,
  les avant-bras pompent, les genoux montent et le visage montre l'effort. La tête annonce les virages,
  et les cheveux comme l'écharpe réagissent aux accélérations. La tête suit la course : elle
  accompagne la penchée, hoche à chaque appui et roule avec les hanches. Le champ de vision s'élargit
  un peu au sprint.
- **Chaque pas se sent** : la caméra balance légèrement, et la manette donne une petite vibration
  alternée gauche / droite. Les deux croissent avec la vitesse et se coupent dans les réglages.

**Architecture** :
- `src/entities/locomotion/` :
  - `tuning.js` : tous les réglages, en unités SI, avec un profil « Élan réaliste » et un profil
    « Réactif » ;
  - `motor.js` : physique pure, déterministe, au pas fixe de 1/120 s ;
  - `pose.js` : poses pures ;
  - `figures.js` : les six acrobaties de l'esquive et leurs postures d'arrivée (pur) ;
  - `combatPose.js` : poses clés de l'épée et des esquives, appuis des pieds (pur) ;
  - `arcLame.js` : arc de la lame entre deux images, cibles touchées (pur) ;
  - `rig.js` : os, cinématique inverse des bras et des jambes ;
  - `feedback.js` : sons, bouffées, vibrations et caméra.
- `Player.js` fournit au moteur le sol, l'eau et les collisions, et gère le clic pour aller et les
  sièges.
- `Character.js` applique les poses et lisse les changements de famille de pose par
  inertialisation ; `character/epeeEnMain.js` pose les mains, la lame et les pieds des coups.
- `gameplay/Combat.js` : traînée, herbe fauchée, cibles touchées (`game.combat.cibles`, vide : pas encore
  d'ennemis).

**Réglages** :
- **Réglages → Déplacements** : profil de sensation et secousses de caméra (« Caméra stable » coupe aussi
  l'arrêt sur image des coups).
- **Réglages → Manette** : vibrations, inversion de l'axe vertical, sensibilité.

Tests : `tests/locomotion.test.js` (moteur et poses), `tests/combat.test.js` (épée, garde, esquives) et
`tests/gamepad.test.js`.

## Archipel

Le monde est un monde ouvert, « L'archipel des souvenirs » : un rectangle de 6 × 4 km tracé d'après la
carte de référence (4 m par pixel), l'île de départ en (0, 0) au sud de la Grande Île, nord = −Z.
`src/world/archipel.js` est la seule source de vérité : 42 îles (17 îles et 25 îlots, pitons et bancs)
avec leur silhouette et leurs reliefs tracés à la main, 24 zones nommées (biome, part de forêt, arbres,
décor), 5 Îles célestes flottantes et la limite du monde. Détail et état d'avancement : `LIVRAISONS.md`.

- **Génération** : la chaîne de `src/world/islands/gen/` (dans un Web Worker) produit relief, côtes,
  eau douce, zones et végétation de chaque île (`forme.js`, `plan.js`). Les îles de plus de 420 m de
  rayon sont découpées en sections de 512 m (`sections.js`). Lieux, villages, chemins et faune
  (`pois.js`, `paths.js`, `spawns.js`) ne tournent que pour une île qui décrit ses lieux (`lieux` :
  recette, accostage, noms, troupeaux) ; aucune zone du jeu n'en décrit encore (étape « bases »).
- **Niveaux de détail** : silhouettes de toutes les îles au démarrage, puis l'île (ou la section) à 4 m
  à moins de 600 m et les tuiles au mètre à moins de 220 m.
- **Mer** : éléments à positions fixes (`ARCHIPEL.marine`), vides à l'étape « bases ».
- **Limite du monde** : brume du large dès 100 m avant le bord de l'emprise, courant qui ramène le
  bateau (et l'albatros) au-delà du bord, demi-tour automatique 250 m plus loin (`worldLimit`). Le
  radeau va jusqu'à 600 m du départ, la barque jusqu'à 1 050 m, voilier et goélette jusqu'à la limite.
- **Carte et journal** : la carte est bornée à l'emprise, les zones y sont nommées (pâles tant qu'on ne
  les a pas découvertes), les îles inconnues en pointillés ; un bandeau annonce chaque zone en jeu.
- **Migration** (`GEN_VERSION` 4) : une ancienne partie se charge, le monde repart de zéro (brouillard,
  îles notées, lieux, récoltes, terrassements, épingles) ; inventaire, maison et bateaux sont gardés,
  joueur et bateau ramenés au départ.

Tests : `tests/world.test.js` (archipel, sections, limite du large avec le vrai bateau, migration,
budget du Worker, et la passe des lieux sur l'île d'essai `tests/fixtures/ile-essai.js` et ses 5
variantes), `tests/ciel.test.js`, `tests/marine.test.js`, tests de zone `tests/zones/`.

## Catalogue des modèles

`npm run catalogue` ouvre le catalogue numéroté de tous les modèles 3D du jeu (196 aujourd'hui), pour
les voir, les comparer et les retravailler.

- **Un dossier par modèle** : `src/models/<catégorie>/<modèle>/` (ou un dossier par famille pour les
  objets en série). On y trouve `index.js` (le constructeur et la fiche du registre, en export par
  défaut), `physique.js` (encombrement, obstacles et planchers : données pures, lisibles par le
  Worker), `FICHE.md` (DA retenue, écarts restants, historique) et, s'il y en a une, la planche de
  référence `reference.png`. Les aides partagées et testées sont dans `src/models/kit/` (formes
  lisses, laine, collier et sabots, pièces de créature, lieux, végétal, fabriques de fiches). Table
  de correspondance avec l'ancien rangement : `docs/modeles-arborescence.md`.
- **Registre** : `src/models/registry.js` lit les fiches de tous les dossiers (`index.gen.js`). Chaque
  modèle a un identifiant stable (préfixe de catégorie et trois chiffres, jamais réattribué ; un
  modèle retiré passe au statut « retiré »), son constructeur, ses variantes et paramètres, sa taille
  mesurée, les îles qui l'emploient et un statut. Préfixes : ARB arbres, PLA plantes, ROC rochers et
  minerais, BAT bâtiments, STR ouvrages, MON ruines et monuments, NAV bateaux et épaves, DEC décor
  achetable, OBJ objets, ANI animaux, PER personnage.
- **Règle** : tout constructeur de modèle vit dans son dossier ; le jeu et le catalogue l'importent
  depuis le même endroit, avec les mêmes réglages de matériaux (`src/models/kit/materials.js`). Le jeu
  passe par l'API de chaque catégorie (`animaux/index.js` pour `SPECIES`, `bateaux/index.js` pour
  `BOATS`…) et par les tables `src/models/lieux.js` (lieux des îles) et `src/models/vegetation.js`.
- **Site** : barre latérale (catégories, recherche, filtres de statut), grille de vignettes peintes
  (un seul renderer partagé, rendu paresseux, cache IndexedDB par empreinte du code source).
- **Fiche** : vue 3D en orbite, grille au mètre, silhouette de 1,4 m, lumière jour / soir / nuit,
  rendu du jeu ou rendu brut, fil de fer, boîte cotée, statistiques (triangles, sommets, matériaux,
  appels de dessin), variantes, paramètres et animations. « Copier l'id », « Ouvrir la source »
  (VS Code, à la ligne du constructeur).
- **Travail** : statut et notes de chaque modèle, enregistrés dans `catalogue/notes.json`
  (versionné) par le serveur de dev ; comparaison de 2 à 4 modèles à la même échelle ; exports CSV
  et JSON de l'inventaire, planche contact PNG d'une catégorie (rangée aussi dans `captures/`).
  Modifier un constructeur met la fiche et les vignettes à jour sans recharger la page.
- **Commandes** :
  - `npm run modeles:index` : après l'ajout ou le renommage d'un dossier, réécrit `index.gen.js` (les
    fiches) et `physique.gen.js` (l'encombrement de chaque espèce, lu par la génération des îles) ;
  - `npm run modeles:releve` : après un changement voulu d'un modèle, remesure les tailles et recense
    l'usage de chaque modèle par zone du monde ouvert (`releves.gen.js`) ;
  - `npm run modeles:empreinte` : vérifie que chaque modèle et chaque variante gardent exactement leur
    géométrie, leur physique et leur fiche (`-- --ecrire` après un changement voulu) ;
  - `npm run modeles:fiches` : crée le `FICHE.md` des dossiers qui n'en ont pas.

Tests : `tests/models.test.js` (identifiants, constructions, tailles à ±25 %, recensement de tout
ce que le jeu construit, dossiers et index générés, chargement sans cycle d'import),
`tests/empreintes.test.js` (empreinte de chaque modèle), `tests/kit.test.js` (aides du kit) et
`tests/catalogue-notes.test.js`.

## Créer ou reprendre un modèle avec Evis

Evis (`.claude/agents/evis.md`) modélise ; Evis-critique (`.claude/agents/evis-critique.md`) examine en lecture seule. La procédure de référence est `.claude/skills/modele-3d/SKILL.md` : elle définit le contexte minimal par modèle, les mesures JSON, les contrôles visuels sélectifs et les garde-fous. Pour une tâche, les agents consultent la fiche, le constructeur, la référence et les règles de DA nécessaires au modèle concerné, sans charger le README, le catalogue ni les fiches sans lien.

La boucle reste limitée à trois tours de critique. La commande de mesure structurée est `node scripts/modeles/mesure.mjs <id> --json` ; les défauts visuels reçoivent au plus trois corrections prioritaires par tour. Les captures ne sont demandées que si le changement peut influer sur l'apparence ou le rendu en jeu, et seules les vues utiles sont produites. Les échecs des mesures et les contrôles non exécutés restent explicitement rapportés.

## Production de l’open world

Tableau de bord : `/dashboard.html` (section « Chantier ») avec la carte de chantier des 19 zones, leur
checklist, les tâches des quatre agents, les validations et les assets. Ligne de commande :
`npm run prod -- etat`, `npm run prod -- chantier ZONE-ILE-VERTE`, `npm run prod -- verifier`. Source de vérité :
le journal `production/journal.jsonl` ; définitions : `production/zones.json`, `production/agents.json`.
Référence complète : `docs/PRODUCTION.md`.

## Rendu (shaders GLSL sur mesure)

1. **Toon** : rampe douce à 4 paliers, ombres teintées violet/bleu (jamais noires), rim light chaude,
   ombres portées (PCF matériel), lanternes ponctuelles la nuit.
2. **Peinture** : tenseur de structure → Kuwahara anisotrope 8 secteurs (poids polynomiaux) en
   demi-résolution, traînées de pinceau orientées, accumulation de pigment aux bords, grain de papier.
3. **Contours** : détection sur profondeur, normales et identifiant d'objet (MRT), épaisseur variable,
   encre teintée par la couleur de l'objet, léger tremblement animé.
4. **Monde courbé** : l'horizon plonge comme un rouleau ; ciel et nuages suivent l'horizon courbé.
5. **Eau** : dégradé de profondeur (carte de hauteurs), écume animée, reflets peints, vagues.
6. **Végétation** : herbe instanciée pliée par le vent et le joueur, feuillages en touffes de
   billboards à normales sphériques.
7. **Ciel** : dégradé brossé, nuages billboard, soleil, lune, étoiles ; cycle jour/nuit calé sur
   l'heure réelle et la saison.
8. **Météo** : pluie fine ou neige légère de temps en temps (ou forcée dans les réglages).

Qualités **Bas / Moyen / Haut** dans les réglages, avec une résolution adaptative qui vise 60 images/s.

## Arborescence

```
src/
  app/        point d'entrée, réglages de départ, Game (orchestration), caméra
  core/       globales et uniforms, aléatoire, bruit, sauvegarde, clavier, manette
  world/      archipel.js, navigation, mer, brouillard de la carte
    home/     île de départ : relief, aménagements, détails, fleurs
    env/      eau, ciel, météo, journée, saisons, rivières
    islands/  îles de l'archipel : descriptions, LOD, Worker
      gen/    relief, érosion, hydrologie, zones, lieux, chemins, végétation, faune
  entities/   joueur, personnage, locomotion, faune, bateau, hibou, vol
  gameplay/   récolte, interactions, inventaire, trésors, décor posé
  models/     un dossier par modèle, rangés par catégorie (arbres, plantes, rochers, batiments,
              ouvrages, monuments, bateaux, decor, objets, animaux, personnage) ; kit/ d'aides
              partagées ; registre, tables des lieux et de la végétation, index générés
  render/     pipeline de peinture, builder, feuillage, herbe, textures, shaders
  ui/         interface du jeu et panneaux
  audio/      moteur audio procédural
  data/       objets, recettes
catalogue/    site du catalogue des modèles (catalogue.html à la racine), notes.json
production/   suivi de production de l’open world : zones.json, agents.json, journal.jsonl, fiches/, assets/, integration/, rapports/
scripts/      modèles : index, relevés (tailles, usage), empreintes, fiches
docs/         arborescence des modèles
tests/        Vitest
```

## Sauvegarde

La progression est enregistrée automatiquement dans le navigateur. La sauvegarde contient les
différences persistantes du joueur (récoltes, terrassements, découvertes), rangées par identifiant
d'île, plutôt que la géométrie des îles. Les données de génération sont versionnées pour appliquer les migrations nécessaires au
chargement d'une ancienne sauvegarde.

Three.js est épinglé en version 0.170.0, Vite en 5.4.11, polices Fredoka et Nunito embarquées.
